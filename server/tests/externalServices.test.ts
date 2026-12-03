import type { PrismaClient } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { env } from '../src/config/env';
import {
  OfficialStatisticsCsvError,
  mapGNewsArticle,
  officialStatisticNaturalKey,
  parseOfficialStatisticsCsv,
  persistSyncedNewsArticles,
  syncTelanganaCrimeNews,
} from '../src/integrations/externalServices';
import { logger } from '../src/config/logger';

describe('external data parsing and mapping', () => {
  it('accepts a header-only statistics CSV as an empty dataset', () => {
    expect(parseOfficialStatisticsCsv(
      'district,category,year,reported_count',
      'NCRB',
      [],
      []
    )).toEqual([]);
  });

  it('preserves explicit zeroes and leaves unsupported official statistics null', () => {
    const [record] = parseOfficialStatisticsCsv(
      'district,category,year,reported_count,charge_sheeted,conviction_rate,source_url\nTelangana,"Overall, reported",2022,0,,,https://ncrb.gov.in/source',
      'NCRB',
      [],
      []
    );

    expect(record.reportedCount).toBe(0);
    expect(record.chargeSheetedCount).toBeNull();
    expect(record.convictionRate).toBeNull();
    expect(record.jurisdictionLevel).toBe('STATE');
    expect(record.districtId).toBeNull();
    expect(record.isOfficial).toBe(false);
    expect(record.dataClassification).toBeUndefined();
    expect(officialStatisticNaturalKey(record)).toBe('ncrb-cleaned|telangana|overall, reported|2022');
  });

  it('rejects missing headers, malformed numeric fields, and invalid source URLs', () => {
    expect(() =>
      parseOfficialStatisticsCsv('district,year\nTelangana,2022', 'NCRB', [], [])
    ).toThrow(OfficialStatisticsCsvError);
    expect(() =>
      parseOfficialStatisticsCsv('district,category,year,reported_count\n"Telangana"x,Murder,2022,10', 'NCRB', [], [])
    ).toThrow(/Malformed CSV/);
    expect(() =>
      parseOfficialStatisticsCsv(
        'district,category,year,reported_count\nTelangana,Murder,2022,not-a-count',
        'NCRB',
        [],
        []
      )
    ).toThrow(/invalid reported_count/);
    expect(() =>
      parseOfficialStatisticsCsv(
        'district,category,year,reported_count,source_url\nTelangana,Murder,2022,10,file:///private',
        'NCRB',
        [],
        []
      )
    ).toThrow(/invalid source_url/);
    expect(() =>
      parseOfficialStatisticsCsv(
        'district,category,year,reported_count\nMaharashtra,Murder,2022,10',
        'NCRB',
        [],
        []
      )
    ).toThrow(/unresolved or out-of-scope jurisdiction/);
  });

  it('does not fill missing GNews fields or infer geography from headline text', () => {
    expect(mapGNewsArticle({
      title: 'Hyderabad Theft Report',
      description: '',
      url: 'https://news.example/article',
      publishedAt: '',
      source: { name: 'Example News' },
    })).toBeNull();

    const article = mapGNewsArticle({
      title: 'Hyderabad Theft Report',
      description: 'Publisher supplied description.',
      url: 'https://news.example/article',
      publishedAt: '2025-01-02T03:04:05Z',
      source: { name: 'Example News' },
    });

    expect(article).toMatchObject({
      summary: 'Publisher supplied description.',
      districtId: null,
      districtName: null,
      locality: null,
      stateCode: null,
      categoryId: null,
      isCorroborated: false,
      trustLevel: 'UNVERIFIED_REPORT',
      datePrecision: 'DATETIME',
    });

    const dateOnlyArticle = mapGNewsArticle({
      title: 'Theft Report',
      description: 'Publisher supplied description.',
      url: 'https://news.example/date-only',
      publishedAt: '2025-01-02',
      source: { name: 'Example News' },
    });
    expect(dateOnlyArticle?.publishedAt).toBe('2025-01-02T00:00:00.000Z');
    expect(dateOnlyArticle?.datePrecision).toBe('DATE');
    expect(mapGNewsArticle({
      title: 'Theft Report',
      description: 'Publisher supplied description.',
      url: 'https://news.example/invalid-date',
      publishedAt: '2025',
      source: { name: 'Example News' },
    })).toBeNull();
  });

  it('persists news as unverified, geography-unresolved records and surfaces database failures', async () => {
    const article = mapGNewsArticle({
      title: 'Hyderabad Theft Report',
      description: 'Publisher supplied description.',
      url: 'https://news.example/persistence',
      publishedAt: '2025-01-02T03:04:05Z',
      source: { name: 'Example News' },
    });
    if (!article) throw new Error('Expected the complete GNews source record to be accepted.');

    const createMany = vi.fn().mockResolvedValue({ count: 1 });
    const prisma = { newsArticle: { createMany } } as unknown as PrismaClient;
    await expect(persistSyncedNewsArticles(prisma, [article])).resolves.toBe(1);
    expect(createMany).toHaveBeenCalledWith(expect.objectContaining({
      skipDuplicates: true,
      data: [expect.objectContaining({
        isCorroborated: false,
        districtId: null,
        stateCode: null,
        datePrecision: 'DATETIME',
        sourceMetadata: { provider: 'GNews' },
      })],
    }));

    const failingPrisma = {
      newsArticle: { createMany: vi.fn().mockRejectedValue(new Error('database unavailable')) },
    } as unknown as PrismaClient;
    await expect(persistSyncedNewsArticles(failingPrisma, [article])).rejects.toThrow('database unavailable');
  });

  it('does not expose the GNews API key when an external request fails', async () => {
    const previousKey = env.GNEWS_API_KEY;
    env.GNEWS_API_KEY = 'fixture-only-key';
    const warning = vi.spyOn(logger, 'warn');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(
      new Error('Request failed for https://gnews.io/api?apikey=fixture-only-key')
    ));

    try {
      const { result } = await syncTelanganaCrimeNews(new Set());
      expect(result.liveConnected).toBe(false);
      expect(result.note).not.toContain('fixture-only-key');
      expect(warning).toHaveBeenCalledWith(
        'GNews sync failed, returning graceful error status',
        { failure: 'Error' }
      );
    } finally {
      env.GNEWS_API_KEY = previousKey;
      vi.unstubAllGlobals();
      warning.mockRestore();
    }
  });
});
