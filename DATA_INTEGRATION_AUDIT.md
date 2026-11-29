# Urban Sentinel — Data Integration Compatibility Audit

**Status:** Audit and recommendations only. No application code, schema, migration, configuration, or cleaned CSV was modified for this audit.

## Executive summary

The project has an official-statistics CSV endpoint and a Prisma `OfficialStatistic` model, but the endpoint imports into the process-local `DataStoreState`; it does not persist to Prisma. The prepared `ncrb_official_statistics.csv` matches the current importer’s expected headers and all 216 current rows parse with the expected year and reported count. It is therefore compatible with the existing statistics UI/endpoint as an in-memory import, subject to the limitations below.

The application has a Prisma `NewsArticle` model and a GNews sync path, but no local CSV news importer. The cleaned news CSV cannot be imported through existing functionality. There is no model for the distinct event clusters or source manifest. None of the four files should be converted into `Incident` records: news reports lack required incident facts and are not police-verified.

The production-oriented integration path should use validated staging, explicit provenance, database-backed repositories, and a separate event-cluster representation. Keep official aggregates, articles, clusters, and verified incidents as separate record classes.

## 1. Current implementation

### Official statistics

- `POST /statistics/import` is authenticated and requires the `statistics:import` permission. Zod validates only `sourceName` (3–150 characters) and `csvContent` (at least 10 characters); it does not validate the CSV header or row values. See [statistics.routes.ts](server/src/routes/statistics.routes.ts#L106) and [schemas.ts](server/src/validators/schemas.ts#L101).
- The route calls `parseOfficialStatisticsCsv(...)`, prepends the returned objects to `dataStore.getState().officialStatistics`, records an in-memory audit entry, and returns the rows. It never calls `dataStore.prisma` or a Prisma model. See [statistics.routes.ts](server/src/routes/statistics.routes.ts#L106).
- `DataStoreState` is initialized from `generateTelanganaDemoDataset()` on server startup; `resetDemoData()` recreates that initial state. Prisma is constructed only when configured and is used in this repository for a spatial raw query, not for CRUD hydration or these imports. See [dataStore.ts](server/src/repositories/dataStore.ts#L50) and [dataStore.ts](server/src/repositories/dataStore.ts#L96).
- The UI’s import affordance is a textarea and posts its contents; it is not a file-upload flow. See [OfficialStatistics.tsx](client/src/pages/OfficialStatistics.tsx#L31).

### Incidents and verification

`Incident` requires a category, incident and report timestamps, district, locality, coordinates, severity, and source name. It has a verification status and `DataSourceType`; its district and category are required foreign keys. The create validator also restricts coordinates to the Telangana region and requires a severity. See [schema.prisma](server/prisma/schema.prisma#L197), [schemas.ts](server/src/validators/schemas.ts#L18), and [incidents.routes.ts](server/src/routes/incidents.routes.ts#L163).

The existing incident creation route creates a `PENDING` record in memory and recomputes incident-based intelligence. It is not a generic import route. An article or an event cluster cannot safely become an incident without fabricating required location, coordinate, incident-time, and severity values.

### News

`NewsArticle` has optional relations to `District`, `CrimeCategory`, and `Incident`; the linked incident is optional. `externalId` and `contentHash` are individually unique. Article title, summary, URL, source name, publication date, and content hash are required. The model also has `isCorroborated` and `isDemo`, but no incident-verification status or `dataSourceType`. See [schema.prisma](server/prisma/schema.prisma#L288).

The existing news routes provide read/list, sync, and analyst corroboration operations. `/news/sync` uses the GNews adapter and appends articles to the in-memory state. It does not import local CSVs or persist to Prisma. Sync deduplicates against in-memory `contentHash` values. See [news.routes.ts](server/src/routes/news.routes.ts#L44), [externalServices.ts](server/src/integrations/externalServices.ts#L18), and [scheduler.ts](server/src/jobs/scheduler.ts#L18).

The demo bundle itself includes 50 synthetic news articles and source-attributed statistics. Prisma seeding upserts demonstration rows; this is separate from the runtime import routes. See [demoDataset.ts](server/src/repositories/demoDataset.ts#L352) and [seed.ts](server/prisma/seed.ts#L151).

## 2. Official-statistics parser: exact issues and this file’s result

`parseOfficialStatisticsCsv()` currently:

1. Splits on line breaks and commas, not using a standards-compliant CSV parser. Quoted commas, escaped quotes, and embedded newlines are not handled.
2. Lowercases and trims headers but does not handle a UTF-8 BOM, check for required headers, reject unexpected columns, or ensure row width matches the header.
3. Silently skips rows with fewer than three split columns, but accepts other malformed row shapes.
4. Uses `Number(value) || fallback`: invalid/missing years silently become 2024; invalid/missing reported counts become 0. Negative, fractional, and non-finite numeric values are not properly rejected before model construction.
5. Allows invalid numeric values in optional fields to become `NaN`; it does not enforce integer counts or valid rate ranges.
6. Does not reject duplicate records or provide row-level errors. It creates a random ID for every import, so repeated submissions create duplicates.
7. Performs exact case-insensitive name matching against the application’s existing Telangana `District` and `CrimeCategory` lookup arrays. Unmatched text is retained in the in-memory TypeScript record but gets a null foreign key.
8. Always sets `isOfficial: true` and a generic notes value for every parsed row; it does not verify the source or provenance.

**Current cleaned file verification:** The file has the expected seven headers:

`district, category, year, reported_count, charge_sheeted, conviction_rate, source_url`

It has 216 data rows; all numeric fields required by this parser are populated, all 216 rows are seven columns when read as CSV, and a simulation of the current parser’s comma splitting returned all 216 original years and reported counts correctly. Thus, none of the general quoted-comma risks appears in the current prepared file. The file contains 36 jurisdiction labels, the `Overall Crime` and `Murder` categories, and years 2020–2022. `charge_sheeted`, `conviction_rate`, and `source_url` are blank for all 216 rows.

**Import limitations for these rows:** `Telangana` is a state-level label, not a matching city district, and the current categories do not include `Overall Crime` or `Murder`. As a result, these names do not resolve to the existing district/category foreign keys. The in-memory record type preserves the names as display fields, but the Prisma model does not have scalar `districtName` or `categoryName` fields to preserve unmatched labels. The source name is supplied separately in the UI, not in this CSV. The import operation is temporary in memory and non-idempotent.

## 3. Dataset-to-database mapping

| Prepared file | Plausible target | Mapping and blockers |
|---|---|---|
| `ncrb_official_statistics.csv` (216 rows) | `OfficialStatistic` | `year` → `publicationYear`; `reported_count` → `reportedCount`; `charge_sheeted` → `chargeSheetedCount`; `conviction_rate` → `convictionRate`; `source_url` → `sourceUrl`; caller-supplied source name → `sourceName`. `district` is currently a mixture of state/UT jurisdiction labels, not the project’s District records. `category` labels are not present in the project’s categories. The Prisma model lacks text fields for these labels and has no geography level. Do not attach state-level rows to a Telangana district or map categories to an unrelated category. |
| `crime_news_records.csv` (7,944 rows) | `NewsArticle` | Direct conceptual mapping exists for URL, publisher/source name, publication date, title, summary, locality, mapped district/category IDs, content hash, and nullable linked incident. But there is no CSV importer. 878 titles and 3,263 summaries are missing; Prisma requires both. There are 7,739 null district IDs and 6,065 null category IDs in the prepared file. The table does not store many prepared fields, including state code/basis, source feed, archive URL, victim group, cluster ID, and labeller. Preserve them in staging/provenance or add an approved storage mechanism rather than dropping them silently. |
| `crime_distinct_events.csv` (6,041 rows) | No current model | `first_published`, `last_published`, category, state/district labels, article/publisher counts, publisher list, and example URL describe an aggregate news event. There is no event-cluster Prisma model or importer. `n_articles` sums to 7,944, tying event groups to the article corpus; it is not a count of verified crimes. |
| `data_source_manifest.csv` (4 rows) | No current model | This is dataset/import provenance, not an article, incident, or statistic. The current schema has no import-batch/source manifest model. The NCRB source URL entries are blank; parquet article URLs are retained at record level rather than as one manifest URL. Keep the manifest in the dataset package and/or persist it in an approved import-batch/provenance table. |

### Geography and category coverage

The official file represents 28 states and 8 union territories, with no city-level Hyderabad records. Existing `District` rows are Telangana districts. The model’s `District.state` defaults to Telangana, so creating state/UT records as current District rows would misrepresent their geography.

The news file has 458 `TS` state-code rows and 150 rows with exact Hyderabad district names in the cleaned mapping. Only 205 rows map to an existing district ID and 1,879 map to an existing category ID across the entire corpus. Missing, unmatched, and non-Telangana geography should remain unresolved labels—not be assigned a Telangana district or locality by inference. The event file has 385 `TS` rows, 125 with exact Hyderabad district labels, and 167 rows mapped to a current district ID. Its incident date field is empty for every row.

The news file’s `published_at` values are publication dates. They must not be copied to `Incident.incidentAt`. The separate `incident_date` columns are empty for all news records and events.

## 4. Duplicate handling

- The prepared news file has 7,944 unique URLs and 7,944 unique `content_hash` values. Its `external_id` field has 7,873 distinct values: **71 extra occurrences** beyond unique values (134 rows are involved in repeated values). These repeated IDs are candidates for review, not proof that the corresponding articles are identical.
- `cluster_id` repeats across news article rows because multiple articles belong to the same event. There are 6,041 distinct clusters; repeated cluster membership is expected and is not an article-level duplicate signal.
- All 6,041 event rows have distinct cluster IDs. Their total `n_articles` is 7,944.
- The GNews adapter hashes `title|url`; the prepared file’s `content_hash` was generated from URL alone. These algorithms do not match, so the existing sync’s `existingHashes` check will not reliably deduplicate imported records against subsequent GNews syncs.
- Prisma uniqueness is enforced independently for `externalId` and `contentHash`. Reusing repeated prepared `external_id` values in a database insert would violate the unique constraint. `contentHash` is a better article identity candidate here because the URLs are unique, but an import strategy must use one documented canonicalization/hash algorithm across initial import and future sync.
- Use a dry-run to classify exact canonical URL duplicates, hash duplicates, repeated source IDs, and likely near-duplicates. Preserve all original rows in staging and report skip/merge decisions. Do not silently drop records. Do not use an upsert that updates existing demonstration rows.
- `OfficialStatistic` has no unique natural key. Define an idempotency key such as source/import batch + jurisdiction level/name + category label + reporting year, while preserving distinct sources and revisions.

## 5. Synthetic data and verification risk

The current statistics import prepends records to the in-memory official-statistics list. It does not modify `incidents`, but aggregate statistics endpoints can combine imported records with the bundle’s existing historical/demo statistics, and repeated imports can inflate totals. Restarting or resetting the data store discards runtime imports.

Appending news to `newsArticles` does not directly create or alter incidents or incident intelligence. It does put imported articles into the same in-memory news list as the 50 synthetic demo articles; the news list route does not filter by `isDemo`. Use `isDemo: false`, `isCorroborated: false`, and `linkedIncidentId: null` for imported public reports, and make provenance visible to API/UI consumers. A news article corroboration action is not the same as a police verification of an incident.

For database persistence, inserts using distinct stable IDs and `isDemo: false` should not alter demonstration incidents. Unique-key collisions can block inserts; an unsafe upsert could overwrite or conflate data. The seed script’s news upsert is keyed by `contentHash` and has an empty update clause, but that behavior is not a substitute for an import-specific policy.

## 6. Recommended integration architecture

### Staging and persistence

1. Accept each source as an immutable import batch with source filename, checksum, importer/version, import timestamp, supplied publisher/source attribution, and row-level source identifiers. Keep original values and parse/mapping errors.
2. Validate and preview the complete batch before writes: headers, row widths, types/ranges, required fields, mapping coverage, duplicate candidates, and expected inserts/updates/rejections. Require an explicit confirmation for the reviewed preview.
3. Persist in a database transaction with idempotent keys, explicit conflict handling, row-level outcomes, and a durable audit record. Never use process-local arrays as the authoritative persisted dataset.
4. Load reads through a repository that selects persistent records and does not silently blend the import with synthetic records. Preserve the existing demo mode and make data provenance/classification explicit in API results and UI.
5. Keep `data_source_manifest.csv` with the source package; if the application must expose provenance, add a dedicated import-batch/source model rather than overloading an incident or news record.

### Proposed record relationships

- **Official aggregates:** Keep as `OfficialStatistic`, optionally related to a valid dimension record only when the geography/category semantics match. Add an explicit jurisdiction label/geography level and category label or appropriate general jurisdiction/category dimensions before storing national state/UT rows. Do not create fictitious district FKs.
- **Articles:** Store in `NewsArticle`; use optional valid district/category links, `isDemo: false`, `isCorroborated: false`, and `linkedIncidentId: null` on ingestion. Do not set incident verification. Preserve publication time and original URL/publisher. A separate provenance record or approved metadata storage is needed for fields not represented by the model.
- **Distinct events:** Add a distinct event-cluster entity if these are to be persisted/queryable. Store the source `cluster_id` as a stable unique key, publication date range, category/geography labels, publisher/article counts, example URL, and provenance. Relate it to the article records through an explicit relation (one-to-many only if the source guarantees one cluster per article; otherwise a join table). Do not reuse `CrimePattern`: that model represents detected patterns, not a publisher-grouped event.
- **Verified incidents:** Keep only actual incident records in `Incident`, with valid required geography, coordinates, incident time, severity, and verification workflow. Link articles only after an authorized analyst/police review and never infer verification from a news cluster.

### Required backend changes (for a later approved implementation)

- Replace the ad-hoc CSV split with a quote-aware parser and strict schema validation. Return row-numbered errors instead of coercing invalid years/counts to defaults.
- Add a preview/commit import service and persistent Prisma repositories/transactions for statistics and news; add idempotency and audit logging with accurate inserted/skipped/rejected counts.
- Model jurisdiction levels and labels so state/UT aggregates can be represented without false district relations; preserve category labels where no existing category FK applies.
- Add an event-cluster model and article relation if event records are to be stored by the application.
- Define storage for source fields currently absent from `NewsArticle`; do not discard provenance during mapping.
- Reconcile the news hashing strategy across import and GNews sync. Handle external IDs only when unique and semantically stable.
- Make reads and analytics distinguish official aggregate statistics, news articles, event clusters, verified incidents, and demo records.

### Required frontend changes (for a later approved implementation)

- Replace or supplement the statistics textarea with a file-backed import workflow: source attribution, preview, geography level, validation results, duplicate/mapping report, explicit commit, and completion summary.
- Provide a separate news/event import path only if approved; do not route these files through the statistics importer.
- Label public news as unverified, show publication date distinctly from any known incident date, and expose publisher/source links and event-cluster grouping.
- Show data-source and demo/official classifications in filters and results so imported records are not presented as verified incidents or mixed invisibly with synthetic examples.
- Surface unresolved geography/category values and import errors rather than coercing them to the nearest district/category.

## 7. Verification and provenance

- Preserve original URL, publisher, publication date, archive URL, source feed, and any source identifier available; retain raw row data for columns that have no target field.
- Record the NCRB publisher/source attribution and original dataset filename. The prepared NCRB rows currently have no source URL, so source URL must remain null until supplied from a verifiable source.
- Mark articles as uncorroborated/unverified at ingestion. Do not create a verification record or set an incident status from article text or event grouping.
- Distinguish source-level “official aggregate” from row-level source verification. The existing parser unconditionally sets `isOfficial: true`; later backend changes should require explicit source metadata and retain verification state rather than treating this flag as proof.
- Keep original article and event datasets immutable; write imports into separate staging/target records and preserve rejected rows with reasons.

## 8. Testing strategy

1. **Parser unit tests:** quoted commas/quotes/newlines, BOM, CRLF, missing/extra headers, empty and malformed rows, invalid/fractional/negative/non-finite counts and years, null optional values, duplicate keys, and row-numbered errors.
2. **Prepared-file regression test:** assert 216 official rows, expected 2020–2022 years and reported counts, nullable unsupported columns, and explicit state/UT geography classification.
3. **News mapping tests:** missing title/summary behavior, URL/date parsing, category/district match and no-match cases, repeated `external_id`, unique content hash, all-false verification flags, and `linkedIncidentId` null by default.
4. **Event relation tests:** 6,041 unique cluster keys, 7,944 article memberships in aggregate, preserved publication ranges, and no incident creation.
5. **Database integration tests:** transaction rollback on FK/unique failure, valid optional relations, idempotent re-run, no update/deletion of demo rows, and correct persistent read-after-write.
6. **Safety regression tests:** importing official statistics/news/events leaves incident counts and incident IDs unchanged; news does not enter incident-driven risk calculations; repeated imports do not inflate aggregates.
7. **API/UI tests:** permission checks, preview/commit behavior, error reporting, data classification badges, non-demo filters, source provenance links, and separation of article publication date from incident date.

## 9. Recommended implementation sequence

1. Approve scope, source provenance, geography model, and policy for missing article titles/summaries.
2. Define target semantics and schema for aggregate jurisdictions, import batches/provenance, and event clusters before any database migration.
3. Build strict parsing, staging, deduplication preview, and dry-run reports; validate every input file and preserve rejects.
4. Implement transactional, idempotent persistence and backend read paths behind a feature flag or isolated import mode.
5. Add frontend preview/commit and clear separation of source classifications.
6. Run unit, database, regression, and UI tests against a backup/staging database; verify demo incident records and counts remain unchanged.
7. Import only after explicit approval and backup; reconcile inserted, skipped, and rejected counts and retain the import manifest/audit report.

## Audit conclusion

Only the official statistics CSV is structurally compatible with the current CSV importer, and its 216 rows parse correctly in the current code. That import remains in-memory, lacks database-grade idempotency, and cannot persist state/category labels through the current Prisma schema without losing their meaning. The news CSV has no import endpoint and includes required-field gaps and duplicate `external_id` values. Event clusters and the manifest have no current Prisma target. A safe, persistent integration requires the backend/data-model work above; news-derived records must remain separate from police-verified incidents.
