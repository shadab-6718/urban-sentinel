import { describe, expect, it } from 'vitest';
import path from 'path';
import {
  parseCsvRecords,
  prepareCleanedDatasetBatch,
} from '../src/integrations/cleanedDatasetImport';
import { newsContentHash } from '../src/integrations/newsIdentity';

describe('cleaned dataset import preparation', () => {
  it('parses quoted commas, escaped quotes, and embedded newlines', () => {
    expect(parseCsvRecords('name,notes\r\n"Hyderabad","line one,\nline ""two"""')).toEqual([
      ['name', 'notes'],
      ['Hyderabad', 'line one,\nline "two"'],
    ]);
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
    expect(batch.batchSha256).toMatch(/^[a-f0-9]{64}$/);

    for (const dataset of batch.datasets) {
      expect(dataset.rows).toHaveLength(dataset.rowCount);
      expect(dataset.fileSha256).toMatch(/^[a-f0-9]{64}$/);
    }
  });
});
