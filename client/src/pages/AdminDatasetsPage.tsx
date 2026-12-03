import { useQuery } from '@tanstack/react-query';
import { Database, FileSpreadsheet } from 'lucide-react';
import { api } from '../lib/api';
import { formatISTDateTime } from '../lib/formatters';

interface DatasetBatchPayload {
  counts: {
    officialStatistics: number;
    newsArticles: number;
    hyderabadNews?: number;
    eventClusters: number;
    incidents: number;
    citizenReports: number;
  };
  batches: Array<{
    id: string;
    status: string;
    startedAt: string;
    finishedAt: string | null;
    sourceRowCount: number;
    insertedCount: number;
    skippedCount: number;
    rejectedCount: number;
    outOfScopeCount: number;
    sourceBundleSha256: string;
    errorSummary: string | null;
    files: Array<{
      id: string;
      fileName: string;
      datasetKind: string;
      publisher: string | null;
      geographicalCoverage: string | null;
      yearDateCoverage: string | null;
      transformations: string | null;
      rowCount: number;
      statusBreakdown: Record<string, number>;
    }>;
  }>;
}

export function AdminDatasetsPage() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['admin-datasets-batches'],
    queryFn: async () => (await api.get('/datasets/batches')).data.data as DatasetBatchPayload,
  });

  if (isLoading) {
    return <div className="p-8 text-center text-light-muted dark:text-dark-muted">Loading dataset ingestion audit...</div>;
  }
  if (isError || !data) {
    return <div role="alert" className="p-8 text-center text-critical-text">Failed to load dataset audit metadata.</div>;
  }

  return (
    <div className="flex flex-col gap-gutter-lg">
      <div>
        <h1 className="font-headline text-headline-lg flex items-center gap-2">
          <Database className="w-6 h-6 text-light-primary dark:text-info-text" />
          <span>Dataset Management &amp; Provenance Audit</span>
        </h1>
        <p className="font-body text-body-md text-light-muted dark:text-dark-muted">
          PostgreSQL staging batches, source manifests, row-level validation outcomes, and strict record-class separation.
        </p>
      </div>

      {/* Database Inventory Strip */}
      <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-gutter-md">
        {[
          { label: 'NCRB Official Stats', val: data.counts.officialStatistics },
          { label: 'Telangana News', val: data.counts.newsArticles },
          { label: 'Hyderabad News', val: data.counts.hyderabadNews ?? 0 },
          { label: 'Event Clusters (TS)', val: data.counts.eventClusters },
          { label: 'Verified Incidents', val: data.counts.incidents },
          { label: 'Citizen Reports', val: data.counts.citizenReports },
        ].map((card) => (
          <div key={card.label} className="p-4 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
            <div className="font-mono text-mono-sm text-light-muted dark:text-dark-muted uppercase">{card.label}</div>
            <div className="font-data text-data-xl mt-1 tabular-nums">{card.val.toLocaleString('en-IN')}</div>
          </div>
        ))}
      </section>

      {/* Import Batches */}
      <div className="flex flex-col gap-gutter-lg">
        {data.batches.map((batch) => (
          <section key={batch.id} className="rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-gutter-lg flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-light-border dark:border-dark-border">
              <div>
                <div className="font-mono text-mono-sm text-secondary-accent">BATCH {batch.id}</div>
                <div className="font-headline text-headline-sm mt-0.5">
                  Imported {batch.finishedAt ? formatISTDateTime(batch.finishedAt) : formatISTDateTime(batch.startedAt)}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 font-mono text-mono-sm">
                <span className="px-2 py-0.5 rounded bg-verified/15 text-verified-text">Inserted: {batch.insertedCount}</span>
                <span className="px-2 py-0.5 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary">Skipped Dup: {batch.skippedCount}</span>
                <span className="px-2 py-0.5 rounded bg-moderate/15 text-moderate">Out of Scope: {batch.outOfScopeCount}</span>
                <span className="px-2 py-0.5 rounded bg-critical/15 text-critical-text">Rejected: {batch.rejectedCount}</span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-body-sm">
                <thead className="bg-light-surface-secondary dark:bg-dark-surface-secondary border-b border-light-border dark:border-dark-border font-mono text-mono-sm uppercase text-light-muted dark:text-dark-muted">
                  <tr>
                    <th className="py-2 px-3">File</th>
                    <th className="py-2 px-3">Kind</th>
                    <th className="py-2 px-3">Publisher</th>
                    <th className="py-2 px-3">Coverage</th>
                    <th className="py-2 px-3 text-right">Source Rows</th>
                    <th className="py-2 px-3">Outcomes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-border dark:divide-dark-border">
                  {batch.files.map((f) => (
                    <tr key={f.id}>
                      <td className="py-2.5 px-3 font-mono text-mono-sm inline-flex items-center gap-1.5">
                        <FileSpreadsheet className="w-3.5 h-3.5 text-light-primary" />
                        <span>{f.fileName}</span>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-mono-sm">{f.datasetKind}</td>
                      <td className="py-2.5 px-3">{f.publisher || '—'}</td>
                      <td className="py-2.5 px-3 text-light-muted dark:text-dark-muted">{f.geographicalCoverage || '—'}</td>
                      <td className="py-2.5 px-3 text-right font-mono">{f.rowCount.toLocaleString('en-IN')}</td>
                      <td className="py-2.5 px-3 font-mono text-mono-sm">
                        {Object.entries(f.statusBreakdown)
                          .map(([k, v]) => `${k}: ${v}`)
                          .join(' · ')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
