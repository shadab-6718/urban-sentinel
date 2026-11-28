# DATABASE SCHEMA — URBAN SENTINEL

## 1. Engine & Extensions
- **Database**: Supabase PostgreSQL 15+
- **Spatial Extension**: `PostGIS` (`CREATE EXTENSION IF NOT EXISTS postgis;`)
- **ORM**: Prisma ORM (`server/prisma/schema.prisma`)

## 2. Core Normalized Entities (20 Tables)
1. **Roles** (`roles`): `id`, `name` (`SUPER_ADMIN`, `POLICE_ADMIN`, `INTELLIGENCE_ANALYST`, `VERIFICATION_OFFICER`, `READ_ONLY_VIEWER`), `description`, `permissions` (JSONB).
2. **Users** (`users`): `id`, `supabaseAuthId`, `email`, `fullName`, `badgeNumber`, `phone` (`+91...`), `roleId`, `assignedDistrictId`, `isActive`, `themePreference`, `createdAt`, `updatedAt`.
3. **Districts** (`districts`): `id`, `name`, `code`, `state`, `headquarters`, `centerLat`, `centerLng`, `boundaryGeoJson` (JSONB), `population`.
4. **Mandals** (`mandals`): `id`, `name`, `districtId`, `centerLat`, `centerLng`.
5. **PoliceStations** (`police_stations`): `id`, `name`, `code`, `districtId`, `mandalId`, `phone`, `latitude`, `longitude`.
6. **Areas** (`areas`): `id`, `name`, `districtId`, `mandalId`, `policeStationId`, `latitude`, `longitude`, `zoneType`.
7. **CrimeCategories** (`crime_categories`): `id`, `name`, `code`, `description`, `defaultSeverityWeight`, `isSensitive`, `isActive`.
8. **Incidents** (`incidents`): `id`, `incidentCode` (`TS-HYD-2026-0001`), `firNumber`, `categoryId`, `title`, `description`, `incidentAt`, `reportedAt`, `districtId`, `mandalId`, `policeStationId`, `areaId`, `locality`, `latitude`, `longitude`, `geom` (`Unsupported("geometry(Point, 4326)")`), `severity` (`LOW|MEDIUM|HIGH|CRITICAL`), `verificationStatus` (`PENDING|UNDER_REVIEW|VERIFIED|REJECTED|FLAGGED`), `dataSourceType` (`DEMO_DATA|OFFICIAL_VERIFIED|IMPORTED_VERIFIED|UNVERIFIED_REPORT`), `isDemo`, `sourceName`, `assignedOfficerId`, `createdById`, `createdAt`, `updatedAt`.
9. **IncidentEvidence** (`incident_evidence`): `id`, `incidentId`, `fileName`, `fileType`, `storageUrl`, `checksum`, `uploadedById`, `createdAt`.
10. **IncidentVerifications** (`incident_verifications`): `id`, `incidentId`, `reviewerId`, `previousStatus`, `newStatus`, `notes`, `evidenceChecked`, `sourceValidated`, `createdAt`.
11. **CrimeReports** (`crime_reports`): `id`, `title`, `reportType`, `districtId`, `generatedById`, `parameters` (JSONB), `summary`, `isDemo`, `createdAt`.
12. **NewsArticles** (`news_articles`): `id`, `externalId`, `title`, `summary`, `url`, `sourceName`, `publishedAt`, `districtId`, `locality`, `categoryId`, `relevanceScore`, `trustLevel`, `isCorroborated`, `linkedIncidentId`, `contentHash`, `isDemo`, `createdAt`.
13. **CrimePatterns** (`crime_patterns`): `id`, `patternType`, `districtId`, `categoryId`, `locality`, `timeWindow`, `incidentCount`, `baselineCount`, `percentageChange`, `description`, `isDemo`, `detectedAt`.
14. **RiskZones** (`risk_zones`): `id`, `name`, `districtId`, `areaId`, `centerLat`, `centerLng`, `radiusMeters`, `riskScore`, `riskLevel` (`LOW|MODERATE|HIGH|CRITICAL`), `contributingFactors` (JSONB), `confidence`, `dataSource`, `calculatedAt`.
15. **EarlyWarnings** (`early_warnings`): `id`, `alertCode`, `title`, `location`, `districtId`, `categoryId`, `riskScore`, `riskLevel`, `status` (`ACTIVE|ACKNOWLEDGED|RESOLVED|DISMISSED`), `explanation`, `recommendedAction`, `supportingIncidentIds` (JSONB), `baselineCount`, `currentCount`, `percentageChange`, `confidence`, `isDemo`, `detectedAt`, `updatedAt`.
16. **Notifications** (`notifications`): `id`, `userId`, `type`, `priority`, `title`, `message`, `relatedEntityType`, `relatedEntityId`, `isRead`, `createdAt`.
17. **AuditLogs** (`audit_logs`): `id`, `userId`, `action`, `entityType`, `entityId`, `details` (JSONB), `ipAddress`, `createdAt`.
18. **OfficialStatistics** (`official_statistics`): `id`, `sourceName`, `publicationYear`, `districtId`, `categoryId`, `reportedCount`, `chargeSheetedCount`, `convictionRate`, `sourceUrl`, `importedAt`, `isOfficial`, `notes`.
19. **SavedFilters** (`saved_filters`): `id`, `userId`, `name`, `module`, `filterConfig` (JSONB), `createdAt`.
20. **SystemSettings** (`system_settings`): `id`, `key`, `value` (JSONB), `description`, `updatedById`, `updatedAt`.

## 3. Indexes
- Spatial: `GIST (geom)` on `incidents` for `ST_DWithin` / `ST_ClusterDBSCAN` queries.
- Temporal: B-tree indexes on `incidents(incident_at DESC)`, `news_articles(published_at DESC)`, `early_warnings(detected_at DESC)`.
- Composite: `(district_id, category_id, severity, verification_status)` on `incidents`.
