import crypto from 'crypto';
import { Prisma, PrismaClient } from '@prisma/client';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { CrimeCategoryRecord, DistrictRecord, NewsArticleRecord, OfficialStatisticRecord } from '../types';
import { parseCsvRecords } from './cleanedDatasetImport';
import { newsContentHash } from './newsIdentity';

export interface NewsSyncResult {
  provider: string;
  liveConnected: boolean;
  fetchedCount: number;
  insertedCount: number;
  deduplicatedCount: number;
  rejectedCount: number;
  note: string;
}

interface GNewsArticle {
  title?: unknown;
  description?: unknown;
  url?: unknown;
  publishedAt?: unknown;
  source?: { name?: unknown };
}

function safeGNewsFailure(error: unknown): string {
  const message = error instanceof Error ? error.message : '';
  const httpStatus = message.match(/^GNews HTTP (\d{3})$/);
  return httpStatus ? `HTTP ${httpStatus[1]}` : error instanceof Error ? error.name : 'Unknown error';
}

export function mapGNewsArticle(
  item: GNewsArticle
): NewsArticleRecord | null {
  const title = typeof item.title === 'string' ? item.title.trim() : '';
  const summary = typeof item.description === 'string' ? item.description.trim() : '';
  const url = typeof item.url === 'string' ? item.url.trim() : '';
  const publishedAt = typeof item.publishedAt === 'string' ? item.publishedAt.trim() : '';
  const sourceName = typeof item.source?.name === 'string' ? item.source.name.trim() : '';

  if (!title || !summary || !sourceName || !validPublicationDate(publishedAt)) return null;
  try {
    const parsedUrl = new URL(url);
    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') return null;
  } catch {
    return null;
  }

  const hash = newsContentHash(url);
  return {
    id: `news-${crypto.randomUUID().slice(0, 8)}`,
    externalId: hash,
    title,
    summary,
    url,
    sourceName,
    publishedAt: /^\d{4}-\d{2}-\d{2}$/.test(publishedAt)
      ? `${publishedAt}T00:00:00.000Z`
      : new Date(publishedAt).toISOString(),
    districtId: null,
    districtName: null,
    districtLabel: null,
    stateCode: null,
    stateBasis: null,
    locality: null,
    categoryId: null,
    categoryName: null,
    categoryLabel: null,
    relevanceScore: 0.5,
    trustLevel: 'UNVERIFIED_REPORT',
    isCorroborated: false,
    linkedIncidentId: null,
    contentHash: hash,
    isDemo: false,
    datePrecision: /^\d{4}-\d{2}-\d{2}$/.test(publishedAt) ? 'DATE' : 'DATETIME',
    createdAt: new Date().toISOString(),
  };
}

/**
 * News Intelligence Adapter:
 * Uses GNews when its API key is configured; NewsAPI is not yet implemented.
 * Never simulates a live API connection when keys are absent; clearly reports demo fallback.
 */
export async function syncTelanganaCrimeNews(
  existingHashes: Set<string>,
  districts: Array<Pick<DistrictRecord, 'id' | 'name'>> = [],
  categories: Array<Pick<CrimeCategoryRecord, 'id' | 'name'>> = []
): Promise<{ articles: NewsArticleRecord[]; result: NewsSyncResult }> {
  const keywords = ['Hyderabad crime', 'Telangana cybercrime', 'Hyderabad police', 'Telangana theft'];
  const newsDataKey = env.NEWSDATA_API_KEY || (env.GNEWS_API_KEY?.startsWith('pub_') ? env.GNEWS_API_KEY : undefined);

  if (newsDataKey) {
    try {
      const q = encodeURIComponent('Hyderabad crime OR Telangana theft OR Hyderabad police');
      const url = `https://newsdata.io/api/1/latest?apikey=${newsDataKey}&q=${q}&country=in&language=en`;
      const resp = await fetch(url);
      if (!resp.ok) {
        throw new Error(`NewsData HTTP ${resp.status}`);
      }
      const json = (await resp.json()) as {
        results?: Array<{
          article_id?: string;
          title?: string;
          description?: string;
          link?: string;
          pubDate?: string;
          source_name?: string;
          source_id?: string;
        }>;
      };
      const mapped: NewsArticleRecord[] = [];
      let dedup = 0;
      let rejected = 0;

      for (const item of json.results ?? []) {
        if (!item.title || !item.link) {
          rejected += 1;
          continue;
        }
        const hash = crypto.createHash('sha256').update(`${item.title}|${item.link}`).digest('hex').slice(0, 24);
        if (existingHashes.has(hash)) {
          dedup += 1;
          continue;
        }
        existingHashes.add(hash);
        const text = `${item.title} ${item.description ?? ''}`.toLowerCase();
        const matchedDist = districts.find((d) => text.includes(d.name.toLowerCase())) ?? districts[0];
        const matchedCat = categories.find((c) => text.includes(c.name.toLowerCase()));
        const parsedDate = item.pubDate ? new Date(item.pubDate.replace(' ', 'T') + 'Z') : new Date();
        mapped.push({
          id: `news-${crypto.randomUUID().slice(0, 8)}`,
          externalId: item.article_id || hash,
          title: item.title,
          summary: item.description || item.title,
          url: item.link,
          sourceName: item.source_name || item.source_id || 'NewsData India',
          publishedAt: isNaN(parsedDate.getTime()) ? new Date().toISOString() : parsedDate.toISOString(),
          districtId: matchedDist?.id ?? null,
          districtName: matchedDist?.name ?? 'Hyderabad',
          locality: matchedDist?.name ?? 'Hyderabad',
          categoryId: matchedCat?.id ?? null,
          categoryName: matchedCat?.name ?? 'Public Safety',
          relevanceScore: 0.85,
          trustLevel: 'REGIONAL_MEDIA',
          isCorroborated: false,
          linkedIncidentId: null,
          contentHash: hash,
          isDemo: false,
          createdAt: new Date().toISOString(),
        });
      }

      return {
        articles: mapped,
        result: {
          provider: 'NewsData.io',
          liveConnected: true,
          fetchedCount: (json.results ?? []).length,
          insertedCount: mapped.length,
          deduplicatedCount: dedup,
          rejectedCount: rejected,
          note: 'Synchronized from NewsData.io API. News articles remain unverified until manually reviewed.',
        },
      };
    } catch (err) {
      logger.warn('NewsData.io sync failed, returning graceful error status', { error: (err as Error).message });
      return {
        articles: [],
        result: {
          provider: 'NewsData.io',
          liveConnected: false,
          fetchedCount: 0,
          insertedCount: 0,
          deduplicatedCount: 0,
          rejectedCount: 0,
          note: `NewsData.io request failed: ${(err as Error).message}`,
        },
      };
    }
  }

  if (env.GNEWS_API_KEY) {
    try {
      const q = encodeURIComponent('Hyderabad crime OR Telangana cybercrime OR Hyderabad police');
      const url = `https://gnews.io/api/v4/search?q=${q}&lang=en&country=in&max=10&apikey=${env.GNEWS_API_KEY}`;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10_000);
      let resp: Response;
      try {
        resp = await fetch(url, { signal: controller.signal });
      } finally {
        clearTimeout(timeout);
      }
      if (!resp.ok) {
        throw new Error(`GNews HTTP ${resp.status}`);
      }
      const json = (await resp.json()) as { articles?: GNewsArticle[] };
      const mapped: NewsArticleRecord[] = [];
      const seenHashes = new Set(existingHashes);
      let dedup = 0;
      let rejected = 0;

      for (const item of json.articles ?? []) {
        const article = mapGNewsArticle(item);
        if (!article) {
          rejected += 1;
          continue;
        }
        if (seenHashes.has(article.contentHash)) {
          dedup += 1;
          continue;
        }
        seenHashes.add(article.contentHash);
        mapped.push(article);
      }

      if (rejected > 0) {
        logger.warn('GNews sync skipped articles with missing or invalid required source fields', { rejectedCount: rejected });
      }
      return {
        articles: mapped,
        result: {
          provider: 'GNews',
          liveConnected: true,
          fetchedCount: (json.articles ?? []).length,
          insertedCount: mapped.length,
          deduplicatedCount: dedup,
          rejectedCount: rejected,
          note: `Synchronized from GNews. ${rejected} incomplete or invalid records were rejected; retained reports remain unverified.`,
        },
      };
    } catch (err) {
      const failure = safeGNewsFailure(err);
      logger.warn('GNews sync failed, returning graceful error status', { failure });
      return {
        articles: [],
        result: {
          provider: 'GNews',
          liveConnected: false,
          fetchedCount: 0,
          insertedCount: 0,
          deduplicatedCount: 0,
          rejectedCount: 0,
          note: `GNews request failed (${failure}). Check server configuration and provider status.`,
        },
      };
    }
  }

  return {
    articles: [],
    result: {
      provider: 'GNews unavailable (GNEWS_API_KEY not configured)',
      liveConnected: false,
      fetchedCount: 0,
      insertedCount: 0,
      deduplicatedCount: 0,
      rejectedCount: 0,
      note: `Configure GNEWS_API_KEY in server/.env to enable live synchronization for keywords: ${keywords.join(', ')}. NewsAPI synchronization is not implemented.`,
    },
  };
}

export async function persistSyncedNewsArticles(
  prisma: PrismaClient,
  articles: NewsArticleRecord[]
): Promise<number> {
  if (articles.length === 0) return 0;
  const created = await prisma.newsArticle.createMany({
    data: articles.map((article) => ({
      id: article.id,
      externalId: article.externalId ?? null,
      title: article.title,
      summary: article.summary,
      url: article.url,
      sourceName: article.sourceName,
      publishedAt: new Date(article.publishedAt),
      datePrecision: article.datePrecision ?? null,
      districtId: article.districtId ?? null,
      districtLabel: article.districtLabel ?? article.districtName ?? null,
      stateCode: article.stateCode ?? null,
      stateBasis: article.stateBasis ?? null,
      locality: article.locality ?? null,
      categoryId: article.categoryId ?? null,
      categoryLabel: article.categoryLabel ?? article.categoryName ?? null,
      relevanceScore: article.relevanceScore,
      trustLevel: article.trustLevel,
      isCorroborated: false,
      linkedIncidentId: article.linkedIncidentId ?? null,
      contentHash: article.contentHash,
      isDemo: false,
      sourceMetadata: { provider: 'GNews' } satisfies Prisma.InputJsonObject,
    })),
    skipDuplicates: true,
  });
  return created.count;
}

/**
 * Supplementary Weather Context Adapter (Open-Meteo).
 * Explicitly marked as environmental context only — never implies weather causes crime.
 */
export async function fetchHyderabadWeatherContext(): Promise<{
  available: boolean;
  location: string;
  temperatureC?: number;
  windSpeedKmh?: number;
  disclaimer: string;
}> {
  try {
    const url = `${env.OPEN_METEO_BASE_URL}?latitude=17.385&longitude=78.4867&current_weather=true`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    let resp: Response;
    try {
      resp = await fetch(url, { signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = (await resp.json()) as { current_weather?: { temperature: number; windspeed: number } };
    return {
      available: true,
      location: 'Hyderabad, Telangana',
      temperatureC: data.current_weather?.temperature,
      windSpeedKmh: data.current_weather?.windspeed,
      disclaimer: 'Supplementary environmental context from Open-Meteo; weather does not imply crime causation.',
    };
  } catch {
    return {
      available: false,
      location: 'Hyderabad, Telangana',
      disclaimer: 'Open-Meteo environmental context unavailable in offline/sandboxed mode.',
    };
  }
}

export function parseOfficialStatisticsCsv(
  csvText: string,
  sourceName: string,
  districtLookup: Array<{ id: string; name: string }>,
  categoryLookup: Array<{ id: string; name: string }>
): OfficialStatisticRecord[] {
  let records: string[][];
  try {
    records = parseCsvRecords(csvText);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new OfficialStatisticsCsvError(`Malformed CSV: ${message}`);
  }
  if (records.length === 0) return [];
  const headers = records[0].map((header) => header.trim().toLowerCase());
  if (new Set(headers).size !== headers.length) {
    throw new OfficialStatisticsCsvError('CSV header contains duplicate column names.');
  }
  const missingHeaders = ['district', 'category', 'year'].filter((header) => !headers.includes(header));
  if (!headers.includes('reported_count') && !headers.includes('reported')) {
    missingHeaders.push('reported_count');
  }
  if (missingHeaders.length > 0) {
    throw new OfficialStatisticsCsvError(`CSV is missing required columns: ${missingHeaders.join(', ')}.`);
  }

  const rows: OfficialStatisticRecord[] = [];

  for (let i = 1; i < records.length; i++) {
    const cols = records[i];
    if (cols.length !== headers.length) {
      throw new OfficialStatisticsCsvError(`CSV row ${i + 1} has ${cols.length} fields; expected ${headers.length}.`);
    }
    const values = Object.fromEntries(headers.map((header, index) => [header, cols[index].trim()]));
    const get = (name: string) => values[name] ?? '';
    const distName = get('district');
    const catName = get('category');
    if (!distName || !catName) {
      throw new OfficialStatisticsCsvError(`CSV row ${i + 1} must include district and category labels.`);
    }

    const year = parseCsvInteger(get('year'), 'year', i + 1);
    if (year < 1900 || year > 2100) {
      throw new OfficialStatisticsCsvError(`CSV row ${i + 1} has a year outside the supported range.`);
    }
    const reportedText = get('reported_count') || get('reported');
    const reportedCount = parseCsvInteger(reportedText, 'reported_count', i + 1);
    const chargeSheetedCount = get('charge_sheeted')
      ? parseCsvInteger(get('charge_sheeted'), 'charge_sheeted', i + 1)
      : null;
    const convictionRate = get('conviction_rate')
      ? parseCsvDecimal(get('conviction_rate'), 'conviction_rate', i + 1)
      : null;
    if (convictionRate !== null && (convictionRate < 0 || convictionRate > 100)) {
      throw new OfficialStatisticsCsvError(`CSV row ${i + 1} has conviction_rate outside the 0-100 range.`);
    }
    const sourceUrl = get('source_url') || null;
    if (sourceUrl && !isHttpUrl(sourceUrl)) {
      throw new OfficialStatisticsCsvError(`CSV row ${i + 1} has an invalid source_url.`);
    }

    const dist = districtLookup.find((d) => d.name.toLowerCase() === distName.toLowerCase());
    if (!dist && distName.toLowerCase() !== 'telangana') {
      throw new OfficialStatisticsCsvError(
        `CSV row ${i + 1} has an unresolved or out-of-scope jurisdiction; only Telangana or an exact mapped district is accepted.`
      );
    }
    const cat = categoryLookup.find((c) => c.name.toLowerCase() === catName.toLowerCase());

    rows.push({
      id: `stat-imp-${crypto.randomUUID().slice(0, 8)}`,
      sourceName,
      publicationYear: year,
      districtId: dist?.id ?? null,
      districtName: dist?.name ?? distName,
      jurisdictionLevel: dist ? 'DISTRICT' : distName.toLowerCase() === 'telangana' ? 'STATE' : null,
      categoryId: cat?.id ?? null,
      categoryName: cat?.name ?? catName,
      reportedCount,
      chargeSheetedCount,
      convictionRate,
      sourceUrl,
      importedAt: new Date().toISOString(),
      isOfficial: false,
      notes: 'Imported CSV; source attribution was supplied by the uploader and has not been independently verified.',
    });
  }
  return rows;
}

export class OfficialStatisticsCsvError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OfficialStatisticsCsvError';
  }
}

export function officialStatisticNaturalKey(row: OfficialStatisticRecord): string {
  const normalize = (value: string) => value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
  const jurisdiction = normalize(row.districtName ?? '');
  const category = normalize(row.categoryName ?? '');
  const isNcrbTelanganaAggregate = jurisdiction === 'telangana' && normalize(row.sourceName).includes('ncrb');
  const keyPrefix = isNcrbTelanganaAggregate ? 'ncrb-cleaned|telangana' : `manual-csv|${jurisdiction}`;
  return `${keyPrefix}|${category}|${row.publicationYear}`;
}

function parseCsvInteger(value: string, field: string, rowNumber: number): number {
  if (!/^\d+$/.test(value)) {
    throw new OfficialStatisticsCsvError(`CSV row ${rowNumber} has an invalid ${field}; expected a non-negative integer.`);
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) {
    throw new OfficialStatisticsCsvError(`CSV row ${rowNumber} has an unsafe ${field} value.`);
  }
  return parsed;
}

function parseCsvDecimal(value: string, field: string, rowNumber: number): number {
  if (!/^(?:\d+\.?\d*|\.\d+)$/.test(value)) {
    throw new OfficialStatisticsCsvError(`CSV row ${rowNumber} has an invalid ${field}; expected a decimal number.`);
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    throw new OfficialStatisticsCsvError(`CSV row ${rowNumber} has an invalid ${field}.`);
  }
  return parsed;
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function validPublicationDate(value: string): boolean {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return isValidCalendarDate(value);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i.test(value)) return false;
  return isValidCalendarDate(value.slice(0, 10)) && Number.isFinite(Date.parse(value));
}

function isValidCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}
