import { describe, expect, it, vi } from 'vitest';
import path from 'path';
import type { PrismaClient } from '@prisma/client';
import {
  parseCsvRecords,
  persistCleanedDatasetBatch,
  prepareCleanedDatasetBatch,
  resolveTelanganaDistrictId,
} from '../src/integrations/cleanedDatasetImport';
import { newsContentHash } from '../src/integrations/newsIdentity';

describe('cleaned dataset import preparation', () => {
  it('maps only exact known Telangana district labels and leaves unresolved labels unlinked', () => {
    const districts = new Map([
      ['hyderabad', 'district-hyd'],
      ['medchal-malkajgiri', 'district-mmg'],
    ]);

    expect(resolveTelanganaDistrictId(' Hyderabad ', districts)).toBe('district-hyd');
    expect(resolveTelanganaDistrictId('Medchal', districts)).toBeNull();
    expect(resolveTelanganaDistrictId('Malkajgiri Police', districts)).toBeNull();
    expect(resolveTelanganaDistrictId(null, districts)).toBeNull();
  });

  it('parses quoted commas, escaped quotes, and embedded newlines', () => {
    expect(parseCsvRecords('name,notes\r\n"Hyderabad","line one,\nline ""two"""')).toEqual([
      ['name', 'notes'],
      ['Hyderabad', 'line one,\nline "two"'],
    ]);
  });

  it('rejects malformed characters after a closing quoted field', () => {
    expect(() => parseCsvRecords('name,notes\n"Hyderabad"x,crime')).toThrow(/after a quoted CSV field/);
  });

  it('uses the source URL hash as the shared news identity', () => {
    expect(newsContentHash('https://indianexpress.com/article/cities/bhopal/mp-man-parents-assaulted-over-his-interfaith-relationship-8165320/'))
      .toBe('c1c43b262fced17d8ecf8e59');
  });

  it('validates every supplied dataset row and keeps Telangana scope and rejections explicit', async () => {
    const dataDirectory = path.resolve(__dirname, '..', '..', 'urban_sentinel_cleaned_data');
    const batch = await prepareCleanedDatasetBatch(dataDirectory);
    const datasetsByName = new Map(batch.datasets.map((dataset) => [dataset.fileName, dataset]));

    expect(datasetsByName.get('ncrb_official_statistics.csv')?.rowCount).toBe(216);
    expect(datasetsByName.get('crime_news_records.csv')?.rowCount).toBe(7944);
    expect(datasetsByName.get('crime_distinct_events.csv')?.rowCount).toBe(6041);
    expect(datasetsByName.get('data_source_manifest.csv')?.rowCount).toBe(4);
    expect(batch.summary.OFFICIAL_STATISTICS.VALIDATED).toBe(6);
    expect(batch.summary.OFFICIAL_STATISTICS.OUT_OF_SCOPE).toBe(210);
    expect(batch.summary.NEWS_ARTICLES.VALIDATED + batch.summary.NEWS_ARTICLES.REJECTED).toBe(458);
    expect(batch.summary.NEWS_EVENT_CLUSTERS.VALIDATED + batch.summary.NEWS_EVENT_CLUSTERS.REJECTED).toBe(385);
    expect(batch.summary.MANIFEST.METADATA_ONLY).toBe(4);
    expect(batch.datasets.find((dataset) => dataset.fileName === 'ncrb_official_statistics.csv')?.transformations)
      .toContain('table_014.csv:');
    expect(batch.batchSha256).toMatch(/^[a-f0-9]{64}$/);

    for (const dataset of batch.datasets) {
      expect(dataset.rows).toHaveLength(dataset.rowCount);
      expect(dataset.fileSha256).toMatch(/^[a-f0-9]{64}$/);
    }
  }, 20000);

  it('returns the saved batch summary without writing the same source bundle twice', async () => {
    const batch = await prepareCleanedDatasetBatch(
      path.resolve(__dirname, '..', '..', 'urban_sentinel_cleaned_data')
    );
    const existingBatch = {
      id: 'existing-batch-id',
      status: 'PARTIAL',
      insertedCount: 636,
      skippedCount: 0,
      rejectedCount: 213,
      outOfScopeCount: 13352,
    };
    const findUnique = vi.fn().mockResolvedValue(existingBatch);
    const create = vi.fn();
    const transaction = { dataImportBatch: { findUnique, create } };
    const prisma = {
      $transaction: vi.fn((callback: (tx: unknown) => Promise<unknown>) => callback(transaction)),
    } as unknown as PrismaClient;

    await expect(persistCleanedDatasetBatch(prisma, batch)).resolves.toEqual({
      batchId: 'existing-batch-id',
      status: 'PARTIAL',
      insertedCount: 636,
      skippedCount: 0,
      rejectedCount: 213,
      outOfScopeCount: 13352,
      alreadyImported: true,
    });
    expect(findUnique).toHaveBeenCalledWith({ where: { sourceBundleSha256: batch.batchSha256 } });
    expect(create).not.toHaveBeenCalled();
  }, 20000);

  it('persists manifest rows as metadata-only provenance', async () => {
    const preparedBatch = await prepareCleanedDatasetBatch(
      path.resolve(__dirname, '..', '..', 'urban_sentinel_cleaned_data')
    );
    const batch = {
      ...preparedBatch,
      datasets: preparedBatch.datasets.map((dataset) => ({
        ...dataset,
        rowCount: dataset.datasetKind === 'MANIFEST' ? 1 : 0,
        rows: dataset.datasetKind === 'MANIFEST' ? [dataset.rows[0]] : [],
      })),
    };
    const persistedRows: Array<{ status: string; outcomeReason: string | null }> = [];
    const transaction = {
      dataImportBatch: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ id: 'new-batch-id' }),
        update: vi.fn().mockResolvedValue({}),
      },
      dataImportFile: { create: vi.fn().mockResolvedValue({ id: 'file-id' }) },
      telanganaGeography: { upsert: vi.fn().mockResolvedValue({ id: 'state-id' }) },
      district: { findMany: vi.fn().mockResolvedValue([]) },
      crimeCategory: { findMany: vi.fn().mockResolvedValue([]) },
      officialStatistic: { findMany: vi.fn().mockResolvedValue([]) },
      newsArticle: { findMany: vi.fn().mockResolvedValue([]) },
      crimeEventCluster: { findMany: vi.fn().mockResolvedValue([]) },
      dataImportRow: {
        createMany: vi.fn().mockImplementation(({ data }) => {
          persistedRows.push(...data);
          return Promise.resolve({ count: data.length });
        }),
      },
    };
    const prisma = {
      $transaction: vi.fn((callback: (tx: unknown) => Promise<unknown>) => callback(transaction)),
    } as unknown as PrismaClient;

    await expect(persistCleanedDatasetBatch(prisma, batch)).resolves.toMatchObject({
      batchId: 'new-batch-id',
      status: 'COMPLETED',
      insertedCount: 0,
      rejectedCount: 0,
      outOfScopeCount: 0,
      alreadyImported: false,
    });
    expect(persistedRows).toHaveLength(1);
    expect(persistedRows[0]).toMatchObject({
      status: 'METADATA_ONLY',
      outcomeReason: 'Manifest row retained as import provenance.',
    });
  }, 20000);
});
