import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bar } from 'react-chartjs-2';
import { ExternalLink, Upload } from 'lucide-react';
import '../lib/chartSetup';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { formatISTDateTime } from '../lib/formatters';

interface OfficialStat {
  id: string;
  sourceName: string;
  originalAttribution?: string | null;
  sourceDate?: string | null;
  reportingPeriod?: string | null;
  dataClassification?: string | null;
  verificationState?: string | null;
  percentageChange?: number | null;
  publicationYear: number;
  districtName: string;
  jurisdictionLevel?: string | null;
  categoryName: string;
  reportedCount: number;
  chargeSheetedCount?: number | null;
  convictionRate?: number | null;
  chargesheetingRate?: number | null;
  crimeRatePerLakh?: number | null;
  populationLakhs?: number | null;
  originalDataset?: string | null;
  sourceUrl?: string | null;
  importedAt: string;
  isOfficial: boolean;
  notes?: string | null;
}

interface HistoricalComparisonItem {
  id: string;
  label: string;
  jurisdiction: string;
  category: string;
  period2023_24: number | null;
  period2025_26: number | null;
  percentageChange: number;
}

export function OfficialStatistics() {
  const { hasPerm } = useAuth();
  const queryClient = useQueryClient();
  const [importOpen, setImportOpen] = useState(false);
  const [sourceName, setSourceName] = useState('');
  const [csvContent, setCsvContent] = useState('');
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const [geoLevelFilter, setGeoLevelFilter] = useState('ALL');
  const [yearFilter, setYearFilter] = useState('ALL');

  const { data: stats, isLoading, isError } = useQuery({
    queryKey: ['official-statistics', geoLevelFilter, yearFilter],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (geoLevelFilter !== 'ALL') params.set('geographyLevel', geoLevelFilter);
      if (yearFilter !== 'ALL') params.set('year', yearFilter);
      return (await api.get(`/statistics?${params.toString()}`)).data.data as OfficialStat[];
    },
  });

  const { data: histComp } = useQuery({
    queryKey: ['official-statistics-historical'],
    queryFn: async () => (await api.get('/statistics/historical-comparison')).data.data,
  });

  const { data: reconciliation } = useQuery({
    queryKey: ['official-statistics-reconciliation'],
    queryFn: async () => (await api.get('/statistics/reconciliation')).data.data,
  });

  const comparisons: HistoricalComparisonItem[] = histComp?.comparisons ?? [];
  const overallItem = comparisons.find((c) => c.id === 'ts-overall');
  const narcoticsItems = comparisons.filter((c) => c.category === 'Narcotics' && c.period2023_24 !== null);
  const reconSummary = reconciliation?.summary;
  const reconDistricts: Array<{
    districtId: string;
    districtName: string;
    verified: number;
    openSource: number;
    pendingOrDisputed: number;
    total: number;
    reconciliationPct: number;
  }> = reconciliation?.districts ?? [];

  const importMutation = useMutation({
    mutationFn: async () => (await api.post('/statistics/import', { sourceName, csvContent })).data.data,
    onSuccess: (result) => {
      setImportMessage(`Imported ${result.importedCount}; skipped ${result.skippedCount} duplicate rows.`);
      setImportOpen(false);
      queryClient.invalidateQueries({ queryKey: ['official-statistics'] });
    },
    onError: () => setImportMessage('Statistics import failed. Review the CSV and try again.'),
  });

  return (
    <div className="flex flex-col gap-gutter-lg">
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg">Official Statistics &amp; Provenance</h1>
          <p className="font-body text-body-md text-light-muted dark:text-dark-muted">
            Source-attributed reference datasets (NCRB / Telangana Open Data), strictly separated from synthetic demonstration incidents.
          </p>
        </div>
        {hasPerm('statistics:import') && (
          <button
            type="button"
            onClick={() => setImportOpen((v) => !v)}
            className="inline-flex items-center gap-2 px-3 py-2 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md"
          >
            <Upload className="w-4 h-4" />
            <span>Import Authorized CSV</span>
          </button>
        )}
      </div>

      {importMessage && (
        <p role="status" className="font-body text-body-sm text-light-muted dark:text-dark-muted">
          {importMessage}
        </p>
      )}

      {importOpen && (
        <div className="rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-gutter-lg flex flex-col gap-3">
          <input
            value={sourceName}
            onChange={(e) => setSourceName(e.target.value)}
            placeholder="Publisher/source attribution"
            className="px-3 py-2 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-md"
          />
          <textarea
            rows={4}
            value={csvContent}
            onChange={(e) => setCsvContent(e.target.value)}
            placeholder="district,category,year,reported_count,charge_sheeted,conviction_rate,source_url"
            className="px-3 py-2 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border font-mono text-mono-sm"
          />
          <button
            type="button"
            onClick={() => importMutation.mutate()}
            disabled={importMutation.isPending || !sourceName.trim() || !csvContent.trim()}
            className="self-start px-4 py-2 rounded bg-verified/20 border border-verified/40 text-verified-text font-label text-label-md"
          >
            {importMutation.isPending ? 'Importing...' : 'Import Dataset'}
          </button>
        </div>
      )}

      {/* 3-KPI Reconciliation Summary (Stitch Official Statistics) */}
      {reconSummary && (
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
          <div className="p-gutter-lg rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
            <div className="font-label text-label-sm text-light-muted dark:text-dark-muted uppercase">
              Officially Verified (Synthetic)
            </div>
            <div className="font-headline text-headline-lg font-mono tabular-nums text-verified dark:text-verified-text mt-1">
              {reconSummary.verifiedTotal}
            </div>
            <div className="font-body text-body-sm text-light-muted dark:text-dark-muted mt-1">
              {reconSummary.verifiedPct}% of {reconSummary.totalIncidents} demo records
            </div>
          </div>
          <div className="p-gutter-lg rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
            <div className="font-label text-label-sm text-light-muted dark:text-dark-muted uppercase">
              Corroborated / Open-Source
            </div>
            <div className="font-headline text-headline-lg font-mono tabular-nums text-info-text mt-1">
              {reconSummary.corroboratedTotal}
            </div>
            <div className="font-body text-body-sm text-light-muted dark:text-dark-muted mt-1">
              Matched across regional media feeds
            </div>
          </div>
          <div className="p-gutter-lg rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
            <div className="font-label text-label-sm text-light-muted dark:text-dark-muted uppercase">
              Pending / Disputed Variance
            </div>
            <div className="font-headline text-headline-lg font-mono tabular-nums text-moderate mt-1">
              {reconSummary.varianceTotal}
            </div>
            <div className="font-body text-body-sm text-light-muted dark:text-dark-muted mt-1">
              {reconSummary.pendingTotal} pending · {reconSummary.disputedTotal} flagged/rejected
            </div>
          </div>
        </section>
      )}

      {/* Verified vs Open-Source Volume by District + Reconciliation Table */}
      {reconDistricts.length > 0 && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
          <div className="lg:col-span-6 p-gutter-lg rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
            <div className="flex items-center justify-between mb-gutter-md">
              <div>
                <h2 className="font-headline text-headline-sm">Verified vs. Open-Source Volume by District</h2>
                <p className="font-body text-body-sm text-light-muted dark:text-dark-muted">
                  Reconciling verified records against open-source media feeds
                </p>
              </div>
              <span className="font-mono text-mono-sm text-light-muted dark:text-dark-muted">SYNTHETIC</span>
            </div>
            <div className="h-64">
              <Bar
                data={{
                  labels: reconDistricts.slice(0, 7).map((d) => d.districtName),
                  datasets: [
                    {
                      label: 'Officially Verified',
                      data: reconDistricts.slice(0, 7).map((d) => d.verified),
                      backgroundColor: '#16A34A',
                    },
                    {
                      label: 'Open-Source / Media',
                      data: reconDistricts.slice(0, 7).map((d) => d.openSource),
                      backgroundColor: '#38BDF8',
                    },
                  ],
                }}
                options={{ responsive: true, maintainAspectRatio: false }}
              />
            </div>
          </div>

          <div className="lg:col-span-6 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border overflow-hidden">
            <div className="px-gutter-lg py-gutter-md border-b border-light-border dark:border-dark-border flex items-center justify-between">
              <h2 className="font-headline text-headline-sm">District Reconciliation Summary</h2>
              <span className="font-mono text-mono-sm text-light-muted dark:text-dark-muted">DEMO BASELINE</span>
            </div>
            <div className="overflow-x-auto max-h-72">
              <table className="w-full text-left border-collapse">
                <thead className="bg-light-surface-secondary dark:bg-dark-surface-secondary border-b border-light-border dark:border-dark-border font-mono text-mono-sm uppercase text-light-muted dark:text-dark-muted">
                  <tr>
                    <th className="px-4 py-2">District</th>
                    <th className="px-4 py-2 text-right">Verified</th>
                    <th className="px-4 py-2 text-right">Open-Source</th>
                    <th className="px-4 py-2 text-right">Pending/Disp</th>
                    <th className="px-4 py-2 text-right">Recon %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-border dark:divide-dark-border text-body-sm">
                  {reconDistricts.map((d) => (
                    <tr key={d.districtId}>
                      <td className="px-4 py-2 font-label">{d.districtName}</td>
                      <td className="px-4 py-2 text-right font-mono text-verified-text">{d.verified}</td>
                      <td className="px-4 py-2 text-right font-mono text-secondary-accent">{d.openSource}</td>
                      <td className="px-4 py-2 text-right font-mono text-moderate">{d.pendingOrDisputed}</td>
                      <td className="px-4 py-2 text-right font-mono">{d.reconciliationPct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* Published Historical Comparison (2023-24 vs 2025-26) */}
      {histComp && (
        <section className="rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-gutter-lg flex flex-col gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-light-border dark:border-dark-border">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="px-2 py-0.5 rounded-sm bg-light-primary/15 dark:bg-dark-primary/15 text-light-primary dark:text-info-text font-mono text-mono-sm">
                  {histComp.dataClassification}
                </span>
                <span className="px-2 py-0.5 rounded-sm bg-moderate/15 text-moderate font-mono text-mono-sm">
                  {histComp.verificationState}
                </span>
              </div>
              <h2 className="font-headline text-headline-md">
                Telangana Historical Crime Comparison (2023–24 vs 2025–26)
              </h2>
              <p className="font-body text-body-sm text-light-muted dark:text-dark-muted mt-0.5">
                {histComp.disclaimer}
              </p>
            </div>
            <div className="text-right font-mono text-mono-sm text-light-muted dark:text-dark-muted">
              <div>Attribution: {histComp.originalAttribution} · Date: {histComp.sourceDate}</div>
              <a
                href={histComp.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-light-primary dark:text-info-text hover:underline mt-0.5"
              >
                <span>NewKerala Source Reference</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
            <div className="p-4 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary">
              <div className="flex items-center justify-between mb-3">
                <span className="font-label text-label-md">Telangana Overall Registered Crime</span>
                <span className="font-mono text-mono-sm text-high-text">+{overallItem?.percentageChange ?? 7.15}%</span>
              </div>
              <div className="h-48">
                <Bar
                  data={{
                    labels: ['2023–24', '2025–26'],
                    datasets: [
                      {
                        label: 'Reported Cases',
                        data: [overallItem?.period2023_24 ?? 265377, overallItem?.period2025_26 ?? 284363],
                        backgroundColor: ['#64748B', '#3B82F6'],
                      },
                    ],
                  }}
                  options={{ responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }}
                />
              </div>
            </div>

            <div className="p-4 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary">
              <div className="flex items-center justify-between mb-3">
                <span className="font-label text-label-md">Narcotics Cases Comparison (2023–24 vs 2025–26)</span>
                <span className="font-mono text-mono-sm text-critical-text">Warangal +142.31% · Cyberabad +90.98%</span>
              </div>
              <div className="h-48">
                <Bar
                  data={{
                    labels: narcoticsItems.map((n) => n.jurisdiction),
                    datasets: [
                      {
                        label: '2023–24',
                        data: narcoticsItems.map((n) => n.period2023_24 ?? 0),
                        backgroundColor: '#64748B',
                      },
                      {
                        label: '2025–26',
                        data: narcoticsItems.map((n) => n.period2025_26 ?? 0),
                        backgroundColor: '#F97316',
                      },
                    ],
                  }}
                  options={{ responsive: true, maintainAspectRatio: false }}
                />
              </div>
            </div>
          </div>
        </section>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by Geography Level"
            value={geoLevelFilter}
            onChange={(e) => setGeoLevelFilter(e.target.value)}
            className="h-9 px-3 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-label-md"
          >
            <option value="ALL">All Geography Levels (State &amp; City)</option>
            <option value="STATE">Telangana State Aggregates</option>
            <option value="CITY">Hyderabad Metropolitan City</option>
            <option value="DISTRICT">District Level</option>
          </select>
          <select
            aria-label="Filter by Year"
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className="h-9 px-3 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-label-md"
          >
            <option value="ALL">All Years</option>
            <option value="2024">2024</option>
            <option value="2023">2023</option>
            <option value="2022">2022</option>
            <option value="2021">2021</option>
            <option value="2020">2020</option>
          </select>
        </div>
        <span className="font-mono text-mono-sm text-light-muted dark:text-dark-muted">
          {(stats ?? []).length} official aggregate records
        </span>
      </div>

      <div className="rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-light-border dark:border-dark-border font-mono text-mono-sm text-light-muted dark:text-dark-muted uppercase">
              <th className="py-2.5 px-4">Source Attribution</th>
              <th className="py-2.5 px-4">Year</th>
              <th className="py-2.5 px-4">Jurisdiction (Level)</th>
              <th className="py-2.5 px-4">Category</th>
              <th className="py-2.5 px-4 text-right">Reported</th>
              <th className="py-2.5 px-4 text-right">Rate / Lakh</th>
              <th className="py-2.5 px-4 text-right">Chargesheet %</th>
              <th className="py-2.5 px-4">Classification</th>
              <th className="py-2.5 px-4">Imported (IST)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-light-border dark:divide-dark-border text-body-sm">
            {isLoading ? (
              <tr>
                <td colSpan={9} className="py-8 text-center text-light-muted dark:text-dark-muted">Loading...</td>
              </tr>
            ) : isError ? (
              <tr>
                <td colSpan={9} role="alert" className="py-8 text-center text-critical-text">
                  Statistics could not be loaded. Check the API connection and retry.
                </td>
              </tr>
            ) : (stats ?? []).length === 0 ? (
              <tr>
                <td colSpan={9} className="py-8 text-center text-light-muted dark:text-dark-muted">
                  No source-attributed official statistics are available.
                </td>
              </tr>
            ) : (
              (stats ?? []).map((s) => (
                <tr key={s.id}>
                  <td className="py-2.5 px-4 font-label">
                    <div>{s.sourceName}</div>
                    {(s.originalDataset || s.originalAttribution) && (
                      <div className="font-mono text-mono-sm text-light-muted dark:text-dark-muted">
                        {s.originalDataset ? `File: ${s.originalDataset}` : `By ${s.originalAttribution}`}
                      </div>
                    )}
                  </td>
                  <td className="py-2.5 px-4 font-mono">{s.reportingPeriod || s.publicationYear}</td>
                  <td className="py-2.5 px-4">
                    <span>{s.districtName}</span>
                    {s.jurisdictionLevel && (
                      <span className="ml-1.5 px-1.5 py-0.5 rounded-sm bg-light-surface-secondary dark:bg-dark-surface-secondary font-mono text-mono-sm">
                        {s.jurisdictionLevel}
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-4">{s.categoryName}</td>
                  <td className="py-2.5 px-4 text-right font-mono">{s.reportedCount > 0 ? s.reportedCount.toLocaleString('en-IN') : 'Rate Only'}</td>
                  <td className="py-2.5 px-4 text-right font-mono">{s.crimeRatePerLakh != null ? s.crimeRatePerLakh : '—'}</td>
                  <td className="py-2.5 px-4 text-right font-mono">{s.chargesheetingRate != null ? `${s.chargesheetingRate}%` : s.convictionRate != null ? `${s.convictionRate}%` : '—'}</td>
                  <td className="py-2.5 px-4 font-mono text-mono-sm">
                    {s.dataClassification || s.verificationState || 'OFFICIAL_AGGREGATE'}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-mono-sm">{formatISTDateTime(s.importedAt)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
