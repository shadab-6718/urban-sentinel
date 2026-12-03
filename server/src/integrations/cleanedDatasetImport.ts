import { createHash } from 'crypto';
import { readFile } from 'fs/promises';
import path from 'path';
import { DataImportRowStatus, Prisma, PrismaClient } from '@prisma/client';
import { newsContentHash } from './newsIdentity';

export type CleanedDatasetKind =
  | 'OFFICIAL_STATISTICS'
  | 'NEWS_ARTICLES'
  | 'NEWS_EVENT_CLUSTERS'
  | 'MANIFEST';

export type CleanedDatasetRowStatus =
  | 'STAGED'
  | 'VALIDATED'
  | 'OUT_OF_SCOPE'
  | 'REJECTED'
  | 'METADATA_ONLY';

export interface CleanedDatasetRow {
  sourceRowNumber: number;
  sourceRecordKey: string | null;
  rawRow: Record<string, string>;
  status: CleanedDatasetRowStatus;
  outcomeReason: string | null;
}

export interface PreparedCleanedDataset {
  fileName: string;
  datasetKind: CleanedDatasetKind;
  fileSha256: string;
  rowCount: number;
  publisher: string | null;
  sourceUrl: string | null;
  geographicalCoverage: string | null;
  yearDateCoverage: string | null;
  transformations: string | null;
  rows: CleanedDatasetRow[];
}

export interface PreparedCleanedDatasetBatch {
  batchSha256: string;
  datasets: PreparedCleanedDataset[];
  summary: Record<CleanedDatasetKind, Record<CleanedDatasetRowStatus, number>>;
}

export interface PersistedCleanedDatasetBatch {
  batchId: string;
  status: 'COMPLETED' | 'PARTIAL';
  insertedCount: number;
  skippedCount: number;
  rejectedCount: number;
  outOfScopeCount: number;
  alreadyImported: boolean;
}

interface DatasetSpec {
  fileName: string;
  datasetKind: CleanedDatasetKind;
  headers: string[];
}

const DATASET_SPECS: DatasetSpec[] = [
  {
    fileName: 'ncrb_official_statistics.csv',
    datasetKind: 'OFFICIAL_STATISTICS',
    headers: [
      'district', 'category', 'year', 'reported_count', 'charge_sheeted', 'conviction_rate',
      'chargesheeting_rate', 'crime_rate_per_lakh', 'population_lakhs', 'geography_level',
      'state_code', 'original_dataset', 'source_url', 'notes',
    ],
  },
  {
    fileName: 'crime_news_records.csv',
    datasetKind: 'NEWS_ARTICLES',
    headers: [
      'id', 'external_id', 'title', 'summary', 'url', 'source_name', 'published_at',
      'district_id', 'district_name', 'locality', 'category_id', 'category_name',
      'relevance_score', 'trust_level', 'is_corroborated', 'linked_incident_id',
      'content_hash', 'is_demo', 'data_source_type', 'is_official', 'incident_date',
      'publisher', 'source_feed', 'archive_url', 'state_code', 'state_basis',
      'district_source', 'place', 'victim_group', 'cluster_id', 'labeller',
      'geo_scope', 'raw_category',
    ],
  },
  {
    fileName: 'crime_distinct_events.csv',
    datasetKind: 'NEWS_EVENT_CLUSTERS',
    headers: [
      'cluster_id', 'first_published', 'last_published', 'publication_start_date',
      'publication_end_date', 'incident_date', 'category', 'category_id',
      'category_name', 'state_code', 'district_source', 'district_id',
      'district_name', 'locality', 'victim_group', 'n_articles', 'n_publishers',
      'publishers', 'example_url', 'relevance_score', 'trust_level',
      'is_corroborated', 'is_demo', 'data_source_type', 'is_official', 'notes',
    ],
  },
  {
    fileName: 'data_source_manifest.csv',
    datasetKind: 'MANIFEST',
    headers: [
      'original_dataset', 'publisher', 'source_url', 'geographical_coverage',
      'year_date_coverage', 'transformations',
    ],
  },
];

export function parseCsvRecords(csvText: string): string[][] {
  const text = csvText.replace(/^\uFEFF/, '');
  const records: string[][] = [];
  let record: string[] = [];
  let field = '';
  let inQuotes = false;
  let closedQuote = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];

    if (inQuotes) {
      if (character === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          inQuotes = false;
          closedQuote = true;
        }
      } else {
        field += character;
      }
      continue;
    }

    if (closedQuote && character !== ',' && character !== '\r' && character !== '\n') {
      throw new Error(`Unexpected character after a quoted CSV field at character ${index + 1}.`);
    }

    if (character === '"' && field.length === 0) {
      inQuotes = true;
    } else if (character === ',') {
      record.push(field);
      field = '';
      closedQuote = false;
    } else if (character === '\r' || character === '\n') {
      if (character === '\r' && text[index + 1] === '\n') index += 1;
      record.push(field);
      if (record.some((value) => value.length > 0)) records.push(record);
      record = [];
      field = '';
      closedQuote = false;
    } else if (character === '"') {
      throw new Error(`Unexpected quote outside a quoted CSV field at character ${index + 1}.`);
    } else {
      field += character;
    }
  }

  if (inQuotes) {
    throw new Error('CSV ends inside a quoted field.');
  }
  if (field.length > 0 || record.length > 0) {
    record.push(field);
    if (record.some((value) => value.length > 0)) records.push(record);
  }
  return records;
}

function parseCsvObjects(csvText: string, expectedHeaders: string[], fileName: string): Record<string, string>[] {
  const records = parseCsvRecords(csvText);
  const headers = records.shift();
  if (!headers || headers.length !== expectedHeaders.length || headers.some((header, index) => header.trim() !== expectedHeaders[index])) {
    throw new Error(`${fileName} has an unexpected or missing CSV header.`);
  }

  return records.map((record, index) => {
    if (record.length !== headers.length) {
      throw new Error(`${fileName} row ${index + 2} has ${record.length} fields; expected ${headers.length}.`);
    }
    return Object.fromEntries(headers.map((header, column) => [header, record[column].trim()]));
  });
}

function parseNonNegativeInteger(value: string): number | null {
  if (!/^\d+$/.test(value)) return null;
  const number = Number(value);
  return Number.isSafeInteger(number) ? number : null;
}

function validateStatisticsRow(row: Record<string, string>): string | null {
  if (!row.district.trim() || !row.category.trim()) return 'Jurisdiction and category are required.';
  if (!/^\d{4}$/.test(row.year) || Number(row.year) < 1900) return 'Year must be a four-digit year.';
  if (parseNonNegativeInteger(row.reported_count) === null) return 'Reported count must be a non-negative integer.';
  if (row.charge_sheeted && parseNonNegativeInteger(row.charge_sheeted) === null) {
    return 'Charge-sheeted count must be a non-negative integer when present.';
  }
  if (row.conviction_rate) {
    const rate = Number(row.conviction_rate);
    if (!Number.isFinite(rate) || rate < 0 || rate > 100) return 'Conviction rate must be between 0 and 100 when present.';
  }
  if (row.chargesheeting_rate) {
    const rate = Number(row.chargesheeting_rate);
    if (!Number.isFinite(rate) || rate < 0 || rate > 100) return 'Chargesheeting rate must be between 0 and 100 when present.';
  }
  if (row.crime_rate_per_lakh) {
    const rate = Number(row.crime_rate_per_lakh);
    if (!Number.isFinite(rate) || rate < 0) return 'Crime rate per lakh must be non-negative when present.';
  }
  if (row.population_lakhs) {
    const pop = Number(row.population_lakhs);
    if (!Number.isFinite(pop) || pop <= 0) return 'Population in lakhs must be positive when present.';
  }
  return null;
}

function validHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

function validSourceDate(value: string): boolean {
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  if (dateOnly) return validCalendarDate(value);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i.test(value)) return false;
  return validCalendarDate(value.slice(0, 10)) && Number.isFinite(Date.parse(value));
}

function validCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function validateNewsRow(row: Record<string, string>): string | null {
  if (!row.title) return 'Required article title is missing; the source value is retained in staging.';
  if (!validHttpUrl(row.url)) return 'Article URL must be an absolute HTTP(S) URL.';
  if (!row.publisher && !row.source_name) return 'Publisher/source name is missing.';
  if (!validSourceDate(row.published_at)) return 'Publication date is missing or invalid.';
  if (!/^[a-f0-9]{24}$/i.test(row.content_hash)) return 'Source content hash is not a 24-character hexadecimal value.';
  if (row.content_hash.toLowerCase() !== newsContentHash(row.url)) return 'Source content hash does not match the article URL.';
  return null;
}

function validateEventRow(row: Record<string, string>): string | null {
  if (!row.cluster_id) return 'Source cluster ID is missing.';
  if (!validSourceDate(row.first_published) || !validSourceDate(row.last_published)) {
    return 'Publication range contains a missing or invalid date.';
  }
  if (Date.parse(row.first_published) > Date.parse(row.last_published)) {
    return 'First publication date is after the last publication date.';
  }
  if (!row.category) return 'Source category label is missing.';
  if (parseNonNegativeInteger(row.n_articles) === null || Number(row.n_articles) < 1) {
    return 'Article count must be a positive integer.';
  }
  if (parseNonNegativeInteger(row.n_publishers) === null) return 'Publisher count must be a non-negative integer.';
  if (!validHttpUrl(row.example_url)) return 'Example URL must be an absolute HTTP(S) URL.';
  return null;
}

function classifyRow(
  datasetKind: CleanedDatasetKind,
  row: Record<string, string>
): Pick<CleanedDatasetRow, 'status' | 'outcomeReason'> {
  if (datasetKind === 'MANIFEST') {
    return { status: 'METADATA_ONLY', outcomeReason: 'Manifest row retained as import provenance.' };
  }

  if (datasetKind === 'OFFICIAL_STATISTICS') {
    const validationError = validateStatisticsRow(row);
    if (validationError) return { status: 'REJECTED', outcomeReason: validationError };
    const jurisdiction = row.district.trim().toLocaleLowerCase('en');
    const level = (row.geography_level || '').trim().toUpperCase();
    const stateCode = (row.state_code || '').trim().toUpperCase();
    const isTelanganaState = jurisdiction === 'telangana' && (!level || level === 'STATE');
    const isHyderabadCity = jurisdiction === 'hyderabad' && (level === 'CITY' || stateCode === 'TS');
    if (!isTelanganaState && !isHyderabadCity) {
      return { status: 'OUT_OF_SCOPE', outcomeReason: 'Only Telangana state and Hyderabad city NCRB aggregate rows are operationally in scope.' };
    }
    return { status: 'VALIDATED', outcomeReason: null };
  }

  if (datasetKind === 'NEWS_ARTICLES') {
    if (row.state_code.trim().toUpperCase() !== 'TS') {
      return { status: 'OUT_OF_SCOPE', outcomeReason: 'Only rows with source state_code TS are operationally in scope.' };
    }
    const validationError = validateNewsRow(row);
    return validationError
      ? { status: 'REJECTED', outcomeReason: validationError }
      : { status: 'VALIDATED', outcomeReason: null };
  }

  if (row.state_code.trim().toUpperCase() !== 'TS') {
    return { status: 'OUT_OF_SCOPE', outcomeReason: 'Only rows with source state_code TS are operationally in scope.' };
  }
  const validationError = validateEventRow(row);
  return validationError
    ? { status: 'REJECTED', outcomeReason: validationError }
    : { status: 'VALIDATED', outcomeReason: null };
}

function sourceKey(datasetKind: CleanedDatasetKind, row: Record<string, string>): string | null {
  if (datasetKind === 'OFFICIAL_STATISTICS') return `${row.district}|${row.category}|${row.year}`;
  if (datasetKind === 'NEWS_ARTICLES') return row.id || null;
  if (datasetKind === 'NEWS_EVENT_CLUSTERS') return row.cluster_id || null;
  return row.original_dataset || null;
}

function stableUuid(namespace: string, key: string): string {
  const hash = createHash('sha256').update(`${namespace}\u0000${key}`).digest('hex').slice(0, 32).split('');
  hash[12] = '5';
  hash[16] = ['8', '9', 'a', 'b'][parseInt(hash[16], 16) % 4];
  const hex = hash.join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function normalizedLabel(value: string): string {
  return value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('en');
}

export function resolveTelanganaDistrictId(
  label: string | null,
  districtByName: ReadonlyMap<string, string>
): string | null {
  return label ? districtByName.get(normalizedLabel(label)) ?? null : null;
}

function sourceDate(value: string): Date {
  return new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00.000Z` : value);
}

function datePrecision(value: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? 'DATE' : 'DATETIME';
}

function rawJson(value: Record<string, string>): Prisma.InputJsonValue {
  return value as Prisma.InputJsonValue;
}

function originalDatasetForRow(dataset: PreparedCleanedDataset, row: CleanedDatasetRow): string {
  if (dataset.datasetKind === 'OFFICIAL_STATISTICS') {
    if (row.rawRow.original_dataset) return row.rawRow.original_dataset;
    return normalizedLabel(row.rawRow.category) === 'murder' ? 'table_014.csv' : 'table_011.csv';
  }
  if (dataset.datasetKind === 'NEWS_ARTICLES') return 'news.parquet';
  if (dataset.datasetKind === 'NEWS_EVENT_CLUSTERS') return 'news_events.parquet';
  return 'data_source_manifest.csv';
}

async function createRowsInChunks(
  transaction: Prisma.TransactionClient,
  rows: Prisma.DataImportRowCreateManyInput[]
): Promise<void> {
  const chunkSize = 3000;
  for (let offset = 0; offset < rows.length; offset += chunkSize) {
    await transaction.dataImportRow.createMany({
      data: rows.slice(offset, offset + chunkSize),
    });
  }
}

function importedStatus(status: CleanedDatasetRowStatus): DataImportRowStatus {
  if (status === 'VALIDATED') return 'IMPORTED';
  return status;
}

export async function prepareCleanedDatasetBatch(directory: string): Promise<PreparedCleanedDatasetBatch> {
  const manifestPath = path.join(directory, 'data_source_manifest.csv');
  const manifestText = await readFile(manifestPath, 'utf8');
  const manifestRecords = parseCsvObjects(
    manifestText,
    DATASET_SPECS[3].headers,
    DATASET_SPECS[3].fileName
  );
  const manifestBySource = new Map(manifestRecords.map((record) => [record.original_dataset, record]));
  const datasets: PreparedCleanedDataset[] = [];

  for (const spec of DATASET_SPECS) {
    const filePath = path.join(directory, spec.fileName);
    const fileBytes = await readFile(filePath);
    const fileSha256 = createHash('sha256').update(fileBytes).digest('hex');
    const csvText = fileBytes.toString('utf8');
    const records = parseCsvObjects(csvText, spec.headers, spec.fileName);
    const sourceNamesByFile: Record<string, string[]> = {
      'ncrb_official_statistics.csv': ['table_011.csv', 'table_014.csv', 'table_011.txt'],
      'crime_news_records.csv': ['news.parquet'],
      'crime_distinct_events.csv': ['news_events.parquet'],
    };
    const sourceNames = sourceNamesByFile[spec.fileName];
    const manifests = spec.datasetKind === 'MANIFEST' || !sourceNames
      ? []
      : sourceNames
        .map((sourceName) => manifestBySource.get(sourceName))
        .filter((entry): entry is Record<string, string> => entry !== undefined);
    const manifest = manifests[0] ?? null;

    datasets.push({
      fileName: spec.fileName,
      datasetKind: spec.datasetKind,
      fileSha256,
      rowCount: records.length,
      publisher: manifest?.publisher || null,
      sourceUrl: manifest?.source_url || null,
      geographicalCoverage: manifest?.geographical_coverage || null,
      yearDateCoverage: manifest?.year_date_coverage || null,
      transformations: manifests.map((entry) => `${entry.original_dataset}: ${entry.transformations}`).join(' | ') || null,
      rows: records.map((rawRow, index) => ({
        sourceRowNumber: index + 2,
        sourceRecordKey: sourceKey(spec.datasetKind, rawRow),
        rawRow,
        ...classifyRow(spec.datasetKind, rawRow),
      })),
    });
  }

  const summary = Object.fromEntries(
    datasets.map((dataset) => {
      const counts: Record<CleanedDatasetRowStatus, number> = {
        STAGED: 0,
        VALIDATED: 0,
        OUT_OF_SCOPE: 0,
        REJECTED: 0,
        METADATA_ONLY: 0,
      };
      for (const row of dataset.rows) counts[row.status] += 1;
      return [dataset.datasetKind, counts];
    })
  ) as Record<CleanedDatasetKind, Record<CleanedDatasetRowStatus, number>>;

  const batchSha256 = createHash('sha256')
    .update(datasets.map(({ fileName, fileSha256 }) => `${fileName}:${fileSha256}`).join('\n'))
    .digest('hex');

  return { batchSha256, datasets, summary };
}

export async function persistCleanedDatasetBatch(
  prisma: PrismaClient,
  batch: PreparedCleanedDatasetBatch
): Promise<PersistedCleanedDatasetBatch> {
  return prisma.$transaction(async (transaction) => {
    const existingBatch = await transaction.dataImportBatch.findUnique({
      where: { sourceBundleSha256: batch.batchSha256 },
    });
    if (existingBatch) {
      return {
        batchId: existingBatch.id,
        status: existingBatch.status === 'COMPLETED' ? 'COMPLETED' : 'PARTIAL',
        insertedCount: existingBatch.insertedCount,
        skippedCount: existingBatch.skippedCount,
        rejectedCount: existingBatch.rejectedCount,
        outOfScopeCount: existingBatch.outOfScopeCount,
        alreadyImported: true,
      };
    }

    const batchRecord = await transaction.dataImportBatch.create({
      data: {
        status: 'IMPORTING',
        sourceBundleSha256: batch.batchSha256,
        sourceRowCount: batch.datasets.reduce((total, dataset) => total + dataset.rowCount, 0),
      },
    });
    const fileRecords = new Map<string, string>();
    for (const dataset of batch.datasets) {
      const file = await transaction.dataImportFile.create({
        data: {
          batchId: batchRecord.id,
          fileName: dataset.fileName,
          datasetKind: dataset.datasetKind,
          fileSha256: dataset.fileSha256,
          publisher: dataset.publisher,
          sourceUrl: dataset.sourceUrl,
          geographicalCoverage: dataset.geographicalCoverage,
          yearDateCoverage: dataset.yearDateCoverage,
          transformations: dataset.transformations,
          rowCount: dataset.rowCount,
        },
      });
      fileRecords.set(dataset.fileName, file.id);
    }

    const state = await transaction.telanganaGeography.upsert({
      where: { canonicalKey: 'telangana' },
      create: {
        name: 'Telangana',
        normalizedName: 'telangana',
        level: 'STATE',
        canonicalKey: 'telangana',
      },
      update: {},
    });
    const hyderabadCityGeo = await transaction.telanganaGeography.upsert({
      where: { canonicalKey: 'telangana:hyderabad-city' },
      create: {
        name: 'Hyderabad',
        normalizedName: 'hyderabad',
        level: 'CITY',
        parentId: state.id,
        canonicalKey: 'telangana:hyderabad-city',
      },
      update: {},
    });
    const geographies = typeof transaction.telanganaGeography.findMany === 'function'
      ? await transaction.telanganaGeography.findMany({ select: { id: true, normalizedName: true, level: true } })
      : [];
    const [districts, categories] = await Promise.all([
      transaction.district.findMany({ select: { id: true, name: true, state: true } }),
      transaction.crimeCategory.findMany({ select: { id: true, name: true } }),
    ]);
    const districtByName = new Map(
      districts
        .filter((district) => normalizedLabel(district.state) === 'telangana')
        .map((district) => [normalizedLabel(district.name), district.id])
    );
    const categoryByName = new Map(categories.map((category) => [normalizedLabel(category.name), category.id]));
    const districtGeoByName = new Map(
      geographies
        .filter((geo) => geo.level === 'DISTRICT')
        .map((geo) => [normalizedLabel(geo.normalizedName), geo.id])
    );

    if (typeof transaction.officialStatistic.findUnique === 'function') {
      // Repair legacy mislabeled NCRB "Overall Crime" rows from table_011.csv (which is Violent Crimes)
      for (const year of [2020, 2021, 2022]) {
        const legacyKey = `ncrb-cleaned|telangana|overall crime|${year}`;
        const correctedKey = `ncrb-cleaned|telangana|violent crimes|${year}`;
        const legacy = await transaction.officialStatistic.findUnique({ where: { naturalKey: legacyKey } });
        if (legacy) {
          const alreadyCorrected = await transaction.officialStatistic.findUnique({ where: { naturalKey: correctedKey } });
          if (!alreadyCorrected) {
            await transaction.officialStatistic.update({
              where: { id: legacy.id },
              data: { categoryLabel: 'Violent Crimes', naturalKey: correctedKey },
            });
          }
        }
      }
    }
    const datasetByName = new Map(batch.datasets.map((dataset) => [dataset.fileName, dataset]));
    const statistics = datasetByName.get('ncrb_official_statistics.csv');
    const news = datasetByName.get('crime_news_records.csv');
    const events = datasetByName.get('crime_distinct_events.csv');
    if (!statistics || !news || !events) {
      throw new Error('A required cleaned dataset is missing from the prepared batch.');
    }
    const rowOutcomes = new Map<string, {
      status: DataImportRowStatus;
      outcomeReason: string | null;
      officialStatisticId?: string;
      newsArticleId?: string;
      eventClusterId?: string;
    }>();
    const statisticCandidates: Array<{ row: CleanedDatasetRow; id: string; naturalKey: string; data: Prisma.OfficialStatisticCreateManyInput }> = [];
    const articleCandidates: Array<{ row: CleanedDatasetRow; id: string; contentHash: string; data: Prisma.NewsArticleCreateManyInput }> = [];
    const eventCandidates: Array<{ row: CleanedDatasetRow; id: string; sourceClusterId: string; data: Prisma.CrimeEventClusterCreateManyInput }> = [];
    const rowKey = (fileName: string, sourceRowNumber: number) => `${fileName}:${sourceRowNumber}`;

    for (const dataset of batch.datasets) {
      if (dataset.datasetKind !== 'MANIFEST') continue;
      for (const row of dataset.rows) {
        rowOutcomes.set(rowKey(dataset.fileName, row.sourceRowNumber), {
          status: importedStatus(row.status),
          outcomeReason: row.outcomeReason,
        });
      }
    }

    for (const row of statistics.rows) {
      const source = row.rawRow;
      if (row.status !== 'VALIDATED') {
        rowOutcomes.set(rowKey('ncrb_official_statistics.csv', row.sourceRowNumber), {
          status: importedStatus(row.status),
          outcomeReason: row.outcomeReason,
        });
        continue;
      }
      const jurisdiction = source.district.trim();
      const geoLevel = (source.geography_level || '').trim().toUpperCase() === 'CITY' ? 'CITY' : 'STATE';
      const naturalKey = `ncrb-cleaned|${normalizedLabel(jurisdiction)}|${normalizedLabel(source.category)}|${source.year}`;
      const id = stableUuid('official-statistic', naturalKey);
      const hyderabadDistrictId = geoLevel === 'CITY' ? resolveTelanganaDistrictId(jurisdiction, districtByName) : null;
      statisticCandidates.push({
        row,
        id,
        naturalKey,
        data: {
          id,
          sourceName: statistics.publisher || 'NCRB',
          publicationYear: Number(source.year),
          districtId: hyderabadDistrictId,
          geographyId: geoLevel === 'CITY' ? hyderabadCityGeo.id : state.id,
          jurisdictionLabel: jurisdiction,
          geographyLevel: geoLevel,
          categoryId: categoryByName.get(normalizedLabel(source.category)) ?? null,
          categoryLabel: source.category,
          reportingYear: Number(source.year),
          reportedCount: Number(source.reported_count),
          chargeSheetedCount: source.charge_sheeted ? Number(source.charge_sheeted) : null,
          convictionRate: source.conviction_rate ? Number(source.conviction_rate) : null,
          chargesheetingRate: source.chargesheeting_rate ? Number(source.chargesheeting_rate) : null,
          crimeRatePerLakh: source.crime_rate_per_lakh ? Number(source.crime_rate_per_lakh) : null,
          populationLakhs: source.population_lakhs ? Number(source.population_lakhs) : null,
          originalDataset: source.original_dataset || originalDatasetForRow(statistics, row),
          stateCode: source.state_code || 'TS',
          sourceUrl: source.source_url || statistics.sourceUrl,
          isOfficial: true,
          classification: 'OFFICIAL_AGGREGATE',
          naturalKey,
          notes: source.notes || 'Source row and attribution are retained in import provenance.',
        },
      });
    }

    for (const row of news.rows) {
      const source = row.rawRow;
      if (row.status !== 'VALIDATED') {
        rowOutcomes.set(rowKey('crime_news_records.csv', row.sourceRowNumber), {
          status: importedStatus(row.status),
          outcomeReason: row.outcomeReason,
        });
        continue;
      }
      const id = stableUuid('news-article', source.content_hash);
      const normalizedDistrict = source.district_name || null;
      const districtLabel = normalizedDistrict || source.district_source || null;
      const districtId = resolveTelanganaDistrictId(normalizedDistrict, districtByName)
        ?? resolveTelanganaDistrictId(source.district_source || null, districtByName);
      const geographyId = (normalizedDistrict && districtGeoByName.get(normalizedLabel(normalizedDistrict))) || state.id;
      const categoryLabel = source.category_name || null;
      const relevanceScore = source.relevance_score ? Number(source.relevance_score) : null;
      articleCandidates.push({
        row,
        id,
        contentHash: source.content_hash,
        data: {
          id,
          title: source.title,
          summary: source.summary || '',
          url: source.url,
          sourceName: source.publisher || source.source_name,
          publishedAt: sourceDate(source.published_at),
          districtId,
          geographyId,
          districtLabel,
          stateCode: source.state_code,
          stateBasis: source.state_basis || null,
          geoScope: source.geo_scope || null,
          locality: source.place || source.locality || null,
          categoryId: categoryLabel ? categoryByName.get(normalizedLabel(categoryLabel)) ?? null : null,
          categoryLabel,
          relevanceScore:
            relevanceScore !== null && Number.isFinite(relevanceScore) && relevanceScore >= 0 && relevanceScore <= 1
              ? relevanceScore
              : undefined,
          trustLevel: source.trust_level || 'UNSPECIFIED',
          isCorroborated: false,
          contentHash: source.content_hash,
          isDemo: false,
          datePrecision: datePrecision(source.published_at),
          sourceMetadata: rawJson(source),
        },
      });
    }

    for (const row of events.rows) {
      const source = row.rawRow;
      if (row.status !== 'VALIDATED') {
        rowOutcomes.set(rowKey('crime_distinct_events.csv', row.sourceRowNumber), {
          status: importedStatus(row.status),
          outcomeReason: row.outcomeReason,
        });
        continue;
      }
      const id = stableUuid('crime-event-cluster', source.cluster_id);
      const normalizedDistrict = source.district_name || null;
      const districtLabel = normalizedDistrict || source.district_source || null;
      const districtId = resolveTelanganaDistrictId(normalizedDistrict, districtByName)
        ?? resolveTelanganaDistrictId(source.district_source || null, districtByName);
      const geographyId = (normalizedDistrict && districtGeoByName.get(normalizedLabel(normalizedDistrict))) || state.id;
      const categoryLabel = source.category_name || source.category;
      const publisherNames = source.publishers
        .split(',')
        .map((publisher) => publisher.trim())
        .filter(Boolean);
      eventCandidates.push({
        row,
        id,
        sourceClusterId: source.cluster_id,
        data: {
          id,
          sourceNamespace: 'cleaned_news',
          sourceClusterId: source.cluster_id,
          firstPublishedAt: sourceDate(source.first_published),
          lastPublishedAt: sourceDate(source.last_published),
          datePrecision:
            datePrecision(source.first_published) === 'DATE' && datePrecision(source.last_published) === 'DATE'
              ? 'DATE'
              : 'DATETIME',
          categoryLabel,
          categoryId: categoryByName.get(normalizedLabel(categoryLabel)) ?? null,
          stateCode: source.state_code,
          districtLabel,
          districtId,
          geographyId,
          locality: source.locality || null,
          victimGroup: source.victim_group || null,
          sourceArticleCount: Number(source.n_articles),
          sourcePublisherCount: Number(source.n_publishers),
          publishers: publisherNames,
          exampleUrl: source.example_url,
          sourceMetadata: rawJson(source),
          isDemo: false,
        },
      });
    }

    const existingStatisticKeys = new Map(
      (await transaction.officialStatistic.findMany({
        where: { naturalKey: { in: statisticCandidates.map((candidate) => candidate.naturalKey) } },
        select: { id: true, naturalKey: true },
      })).flatMap((record) => record.naturalKey ? [[record.naturalKey, record.id] as const] : [])
    );
    const existingArticleHashes = new Map(
      (await transaction.newsArticle.findMany({
        where: { contentHash: { in: articleCandidates.map((candidate) => candidate.contentHash) } },
        select: { id: true, contentHash: true },
      })).map((record) => [record.contentHash, record.id])
    );
    const existingEventKeys = new Map(
      (await transaction.crimeEventCluster.findMany({
        where: {
          sourceNamespace: 'cleaned_news',
          sourceClusterId: { in: eventCandidates.map((candidate) => candidate.sourceClusterId) },
        },
        select: { id: true, sourceClusterId: true },
      })).map((record) => [record.sourceClusterId, record.id])
    );

    const seenStatistics = new Map<string, string>();
    for (const candidate of statisticCandidates) {
      const targetId = existingStatisticKeys.get(candidate.naturalKey) ?? seenStatistics.get(candidate.naturalKey);
      if (targetId) {
        rowOutcomes.set(rowKey('ncrb_official_statistics.csv', candidate.row.sourceRowNumber), {
          status: 'SKIPPED_DUPLICATE',
          outcomeReason: 'An official statistic with the same natural key already exists.',
          officialStatisticId: targetId,
        });
      } else {
        seenStatistics.set(candidate.naturalKey, candidate.id);
        rowOutcomes.set(rowKey('ncrb_official_statistics.csv', candidate.row.sourceRowNumber), {
          status: 'IMPORTED',
          outcomeReason: null,
          officialStatisticId: candidate.id,
        });
      }
    }
    const seenArticles = new Map<string, string>();
    for (const candidate of articleCandidates) {
      const targetId = existingArticleHashes.get(candidate.contentHash) ?? seenArticles.get(candidate.contentHash);
      if (targetId) {
        rowOutcomes.set(rowKey('crime_news_records.csv', candidate.row.sourceRowNumber), {
          status: 'SKIPPED_DUPLICATE',
          outcomeReason: 'An article with the same source content hash already exists.',
          newsArticleId: targetId,
        });
      } else {
        seenArticles.set(candidate.contentHash, candidate.id);
        rowOutcomes.set(rowKey('crime_news_records.csv', candidate.row.sourceRowNumber), {
          status: 'IMPORTED',
          outcomeReason: null,
          newsArticleId: candidate.id,
        });
      }
    }
    const seenEvents = new Map<string, string>();
    for (const candidate of eventCandidates) {
      const targetId = existingEventKeys.get(candidate.sourceClusterId) ?? seenEvents.get(candidate.sourceClusterId);
      if (targetId) {
        rowOutcomes.set(rowKey('crime_distinct_events.csv', candidate.row.sourceRowNumber), {
          status: 'SKIPPED_DUPLICATE',
          outcomeReason: 'An event cluster with the same source namespace and cluster ID already exists.',
          eventClusterId: targetId,
        });
      } else {
        seenEvents.set(candidate.sourceClusterId, candidate.id);
        rowOutcomes.set(rowKey('crime_distinct_events.csv', candidate.row.sourceRowNumber), {
          status: 'IMPORTED',
          outcomeReason: null,
          eventClusterId: candidate.id,
        });
      }
    }

    const newStatistics = statisticCandidates.filter((candidate) =>
      rowOutcomes.get(rowKey('ncrb_official_statistics.csv', candidate.row.sourceRowNumber))?.status === 'IMPORTED'
    );
    const newArticles = articleCandidates.filter((candidate) =>
      rowOutcomes.get(rowKey('crime_news_records.csv', candidate.row.sourceRowNumber))?.status === 'IMPORTED'
    );
    const newEvents = eventCandidates.filter((candidate) =>
      rowOutcomes.get(rowKey('crime_distinct_events.csv', candidate.row.sourceRowNumber))?.status === 'IMPORTED'
    );

    const [statisticsCreated, articlesCreated, eventsCreated] = await Promise.all([
      newStatistics.length
        ? transaction.officialStatistic.createMany({ data: newStatistics.map((candidate) => candidate.data), skipDuplicates: true })
        : { count: 0 },
      newArticles.length
        ? transaction.newsArticle.createMany({ data: newArticles.map((candidate) => candidate.data), skipDuplicates: true })
        : { count: 0 },
      newEvents.length
        ? transaction.crimeEventCluster.createMany({ data: newEvents.map((candidate) => candidate.data), skipDuplicates: true })
        : { count: 0 },
    ]);
    if (
      statisticsCreated.count !== newStatistics.length
      || articlesCreated.count !== newArticles.length
      || eventsCreated.count !== newEvents.length
    ) {
      throw new Error('Concurrent or pre-existing unique-key conflict detected; import transaction was rolled back.');
    }

    // Enrich pre-existing non-demo records with newly resolved district/category/rate metadata
    if (typeof transaction.officialStatistic.update === 'function') {
      for (const candidate of statisticCandidates) {
        const existingId = existingStatisticKeys.get(candidate.naturalKey);
        if (!existingId) continue;
        await transaction.officialStatistic.update({
          where: { id: existingId },
          data: {
            districtId: candidate.data.districtId ?? null,
            geographyId: candidate.data.geographyId ?? null,
            jurisdictionLabel: candidate.data.jurisdictionLabel,
            geographyLevel: candidate.data.geographyLevel,
            categoryId: candidate.data.categoryId ?? null,
            categoryLabel: candidate.data.categoryLabel,
            reportedCount: candidate.data.reportedCount,
            chargesheetingRate: candidate.data.chargesheetingRate ?? null,
            crimeRatePerLakh: candidate.data.crimeRatePerLakh ?? null,
            populationLakhs: candidate.data.populationLakhs ?? null,
            originalDataset: candidate.data.originalDataset ?? null,
            stateCode: candidate.data.stateCode ?? null,
            notes: candidate.data.notes ?? null,
          },
        });
      }
    }

    if (typeof transaction.newsArticle.update === 'function') {
      const existingArticlesToEnrich = articleCandidates.filter((c) => existingArticleHashes.has(c.contentHash));
      for (let i = 0; i < existingArticlesToEnrich.length; i += 40) {
        await Promise.all(
          existingArticlesToEnrich.slice(i, i + 40).map((candidate) =>
            transaction.newsArticle.update({
              where: { id: existingArticleHashes.get(candidate.contentHash)! },
              data: {
                districtId: candidate.data.districtId ?? null,
                geographyId: candidate.data.geographyId ?? null,
                districtLabel: candidate.data.districtLabel ?? null,
                stateCode: candidate.data.stateCode ?? null,
                stateBasis: candidate.data.stateBasis ?? null,
                geoScope: candidate.data.geoScope ?? null,
                locality: candidate.data.locality ?? null,
                categoryId: candidate.data.categoryId ?? null,
                categoryLabel: candidate.data.categoryLabel ?? null,
                sourceMetadata: candidate.data.sourceMetadata,
              },
            })
          )
        );
      }
    }

    if (typeof transaction.crimeEventCluster.update === 'function') {
      const existingEventsToEnrich = eventCandidates.filter((c) => existingEventKeys.has(c.sourceClusterId));
      for (let i = 0; i < existingEventsToEnrich.length; i += 40) {
        await Promise.all(
          existingEventsToEnrich.slice(i, i + 40).map((candidate) =>
            transaction.crimeEventCluster.update({
              where: { id: existingEventKeys.get(candidate.sourceClusterId)! },
              data: {
                districtId: candidate.data.districtId ?? null,
                geographyId: candidate.data.geographyId ?? null,
                districtLabel: candidate.data.districtLabel ?? null,
                stateCode: candidate.data.stateCode ?? null,
                locality: candidate.data.locality ?? null,
                categoryId: candidate.data.categoryId ?? null,
                categoryLabel: candidate.data.categoryLabel,
                sourceMetadata: candidate.data.sourceMetadata,
              },
            })
          )
        );
      }
    }

    const articleIdsBySourceId = new Map<string, string>();
    for (const row of news.rows) {
      if (row.status !== 'VALIDATED') continue;
      const articleId = rowOutcomes.get(rowKey('crime_news_records.csv', row.sourceRowNumber))?.newsArticleId;
      if (articleId) articleIdsBySourceId.set(row.rawRow.id, articleId);
    }
    const clusterIdsBySourceId = new Map<string, string>();
    for (const row of events.rows) {
      if (row.status !== 'VALIDATED') continue;
      const clusterId = rowOutcomes.get(rowKey('crime_distinct_events.csv', row.sourceRowNumber))?.eventClusterId;
      if (clusterId) clusterIdsBySourceId.set(row.rawRow.cluster_id, clusterId);
    }
    // Also resolve clusters already in DB if referenced by newly imported TS articles
    const missingClusterSourceIds = Array.from(
      new Set(
        news.rows
          .filter((row) => row.status === 'VALIDATED' && row.rawRow.cluster_id && !clusterIdsBySourceId.has(row.rawRow.cluster_id))
          .map((row) => row.rawRow.cluster_id)
      )
    );
    if (missingClusterSourceIds.length > 0 && typeof transaction.crimeEventCluster.findMany === 'function') {
      const dbClusters = await transaction.crimeEventCluster.findMany({
        where: { sourceNamespace: 'cleaned_news', sourceClusterId: { in: missingClusterSourceIds } },
        select: { id: true, sourceClusterId: true },
      });
      for (const c of dbClusters) {
        clusterIdsBySourceId.set(c.sourceClusterId, c.id);
      }
    }
    const eventMemberships = new Set<string>();
    const memberships: Prisma.CrimeEventClusterArticleCreateManyInput[] = [];
    for (const row of news?.rows ?? []) {
      if (row.status !== 'VALIDATED') continue;
      const clusterId = clusterIdsBySourceId.get(row.rawRow.cluster_id);
      const newsArticleId = articleIdsBySourceId.get(row.rawRow.id);
      if (!clusterId || !newsArticleId) continue;
      const membershipKey = `${clusterId}:${newsArticleId}`;
      if (eventMemberships.has(membershipKey)) continue;
      eventMemberships.add(membershipKey);
      memberships.push({ clusterId, newsArticleId });
    }
    if (memberships.length) {
      await transaction.crimeEventClusterArticle.createMany({ data: memberships, skipDuplicates: true });
    }

    let skippedCount = 0;
    let rejectedCount = 0;
    let outOfScopeCount = 0;
    for (const dataset of batch.datasets) {
      const sourceFileId = fileRecords.get(dataset.fileName);
      if (!sourceFileId) throw new Error(`Import file record was not created for ${dataset.fileName}.`);
      const rows = dataset.rows.map((row) => {
        const outcome = rowOutcomes.get(rowKey(dataset.fileName, row.sourceRowNumber));
        if (!outcome) throw new Error(`Import outcome was not determined for ${dataset.fileName} row ${row.sourceRowNumber}.`);
        if (outcome.status === 'SKIPPED_DUPLICATE') skippedCount += 1;
        if (outcome.status === 'REJECTED') rejectedCount += 1;
        if (outcome.status === 'OUT_OF_SCOPE') outOfScopeCount += 1;
        return {
          sourceFileId,
          sourceRowNumber: row.sourceRowNumber,
          sourceRecordKey: row.sourceRecordKey,
          rawRow: rawJson(row.rawRow),
          normalizedRow: rawJson({ originalDataset: originalDatasetForRow(dataset, row) }),
          status: outcome.status,
          outcomeReason: outcome.outcomeReason,
          officialStatisticId: outcome.officialStatisticId,
          newsArticleId: outcome.newsArticleId,
          eventClusterId: outcome.eventClusterId,
        };
      });
      if (rows.length) await createRowsInChunks(transaction, rows);
    }

    const insertedCount = statisticsCreated.count + articlesCreated.count + eventsCreated.count;
    const finalStatus = rejectedCount > 0 || outOfScopeCount > 0 ? 'PARTIAL' : 'COMPLETED';
    await transaction.dataImportBatch.update({
      where: { id: batchRecord.id },
      data: {
        status: finalStatus,
        finishedAt: new Date(),
        insertedCount,
        skippedCount,
        rejectedCount,
        outOfScopeCount,
        errorSummary: rejectedCount || outOfScopeCount
          ? 'Rejected and out-of-scope source rows were retained with explicit outcomes.'
          : null,
      },
    });

    return {
      batchId: batchRecord.id,
      status: finalStatus,
      insertedCount,
      skippedCount,
      rejectedCount,
      outOfScopeCount,
      alreadyImported: false,
    };
  }, { maxWait: 10_000, timeout: 120_000 });
}
