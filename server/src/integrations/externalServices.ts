import crypto from 'crypto';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { NewsArticleRecord, OfficialStatisticRecord } from '../types';
import { newsContentHash } from './newsIdentity';

export interface NewsSyncResult {
  provider: string;
  liveConnected: boolean;
  fetchedCount: number;
  insertedCount: number;
  deduplicatedCount: number;
  note: string;
}

/**
 * News Intelligence Adapter:
 * Uses GNews or NewsAPI when valid API keys are configured in environment variables.
 * Never simulates a live API connection when keys are absent; clearly reports demo fallback.
 */
export async function syncTelanganaCrimeNews(
  existingHashes: Set<string>,
  districtLookup: Array<{ id: string; name: string }>,
  categoryLookup: Array<{ id: string; name: string }>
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

      for (const item of json.results ?? []) {
        if (!item.title || !item.link) continue;
        const hash = crypto.createHash('sha256').update(`${item.title}|${item.link}`).digest('hex').slice(0, 24);
        if (existingHashes.has(hash)) {
          dedup += 1;
          continue;
        }
        existingHashes.add(hash);
        const text = `${item.title} ${item.description ?? ''}`.toLowerCase();
        const matchedDist = districtLookup.find((d) => text.includes(d.name.toLowerCase())) ?? districtLookup[0];
        const matchedCat = categoryLookup.find((c) => text.includes(c.name.toLowerCase()));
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
          note: `NewsData.io request failed: ${(err as Error).message}`,
        },
      };
    }
  }

  if (env.GNEWS_API_KEY) {
    try {
      const q = encodeURIComponent('Hyderabad crime OR Telangana cybercrime OR Hyderabad police');
      const url = `https://gnews.io/api/v4/search?q=${q}&lang=en&country=in&max=10&apikey=${env.GNEWS_API_KEY}`;
      const resp = await fetch(url);
      if (!resp.ok) {
        throw new Error(`GNews HTTP ${resp.status}`);
      }
      const json = (await resp.json()) as { articles?: Array<{ title: string; description: string; url: string; publishedAt: string; source?: { name: string } }> };
      const mapped: NewsArticleRecord[] = [];
      let dedup = 0;

      for (const item of json.articles ?? []) {
        const hash = newsContentHash(item.url);
        if (existingHashes.has(hash)) {
          dedup += 1;
          continue;
        }
        const matchedDist = districtLookup.find((d) => item.title.toLowerCase().includes(d.name.toLowerCase())) ?? districtLookup[0];
        const matchedCat = categoryLookup.find((c) => item.title.toLowerCase().includes(c.name.toLowerCase()));
        mapped.push({
          id: `news-${crypto.randomUUID().slice(0, 8)}`,
          externalId: hash,
          title: item.title,
          summary: item.description || item.title,
          url: item.url,
          sourceName: item.source?.name ?? 'GNews India',
          publishedAt: item.publishedAt || new Date().toISOString(),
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
          provider: 'GNews',
          liveConnected: true,
          fetchedCount: (json.articles ?? []).length,
          insertedCount: mapped.length,
          deduplicatedCount: dedup,
          note: 'Synchronized from GNews API. News articles remain unverified until manually reviewed.',
        },
      };
    } catch (err) {
      logger.warn('GNews sync failed, returning graceful error status', { error: (err as Error).message });
      return {
        articles: [],
        result: {
          provider: 'GNews',
          liveConnected: false,
          fetchedCount: 0,
          insertedCount: 0,
          deduplicatedCount: 0,
          note: `GNews request failed: ${(err as Error).message}`,
        },
      };
    }
  }

  return {
    articles: [],
    result: {
      provider: 'DEMO_FALLBACK (No GNEWS_API_KEY or NEWSAPI_KEY configured)',
      liveConnected: false,
      fetchedCount: 0,
      insertedCount: 0,
      deduplicatedCount: 0,
      note: `Configure GNEWS_API_KEY or NEWSAPI_KEY in server/.env to enable live synchronization for keywords: ${keywords.join(', ')}.`,
    },
  };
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
    const resp = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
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
  const lines = csvText.trim().split(/\r?\n/);
  if (lines.length < 2) return [];
  const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
  const rows: OfficialStatisticRecord[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim());
    if (cols.length < 3) continue;
    const get = (name: string) => {
      const idx = headers.indexOf(name);
      return idx >= 0 ? cols[idx] : '';
    };
    const distName = get('district');
    const catName = get('category');
    const year = Number(get('year')) || 2024;
    const reportedCount = Number(get('reported_count') || get('reported')) || 0;
    const chargeSheetedCount = get('charge_sheeted') ? Number(get('charge_sheeted')) : null;
    const convictionRate = get('conviction_rate') ? Number(get('conviction_rate')) : null;

    const dist = districtLookup.find((d) => d.name.toLowerCase() === distName.toLowerCase());
    const cat = categoryLookup.find((c) => c.name.toLowerCase() === catName.toLowerCase());

    rows.push({
      id: `stat-imp-${crypto.randomUUID().slice(0, 8)}`,
      sourceName,
      publicationYear: year,
      districtId: dist?.id ?? null,
      districtName: dist?.name ?? distName,
      categoryId: cat?.id ?? null,
      categoryName: cat?.name ?? catName,
      reportedCount,
      chargeSheetedCount,
      convictionRate,
      sourceUrl: get('source_url') || null,
      importedAt: new Date().toISOString(),
      isOfficial: true,
      notes: 'Imported via authorized CSV dataset import.',
    });
  }
  return rows;
}
