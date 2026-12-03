import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Maximize2, RefreshCw } from 'lucide-react';
import { Line, Doughnut } from 'react-chartjs-2';
import '../lib/chartSetup';
import { api } from '../lib/api';
import { dashboardOverviewQueryOptions } from '../lib/dashboardQueries';
import { GeoIncidentFeature, TelanganaMap } from '../components/TelanganaMap';
import { formatISTDateTime, severityBadgeClass, statusBadgeClass } from '../lib/formatters';

const CITY_FOCUS: Record<string, { center: [number, number]; zoom: number }> = {
  Hyderabad: { center: [17.42, 78.44], zoom: 11 },
  Warangal: { center: [17.98, 79.58], zoom: 12 },
  Karimnagar: { center: [18.438, 79.128], zoom: 12 },
  ALL: { center: [17.85, 79.05], zoom: 7 },
};

export function OverviewDashboard({
  selectedDistrict,
  dateWindow,
}: {
  selectedDistrict: string;
  dateWindow: number;
}) {
  const [mapFocus, setMapFocus] = useState<'Hyderabad' | 'Warangal' | 'Karimnagar' | 'ALL'>('Hyderabad');

  const { data: overview, isLoading, isError, refetch } = useQuery({
    ...dashboardOverviewQueryOptions(selectedDistrict, dateWindow),
    select: (response) => response.data,
  });

  const { data: trends } = useQuery({
    queryKey: ['dashboard', 'trends', selectedDistrict],
    queryFn: async () =>
      (await api.get(`/dashboard/crime-trends?district=${encodeURIComponent(selectedDistrict)}&days=20`)).data.data,
  });

  const {
    data: districtsSummary,
    isLoading: districtsSummaryLoading,
    isError: districtsSummaryError,
  } = useQuery({
    queryKey: ['dashboard', 'districts', dateWindow],
    queryFn: async () => (await api.get(`/dashboard/district-summary?days=${dateWindow}`)).data.data,
  });

  const { data: recentIncidents } = useQuery({
    queryKey: ['dashboard', 'recent', selectedDistrict],
    queryFn: async () =>
      (await api.get(`/dashboard/recent-incidents?district=${encodeURIComponent(selectedDistrict)}&limit=6`)).data.data,
  });

  const {
    data: riskSummary,
    isLoading: riskSummaryLoading,
    isError: riskSummaryError,
  } = useQuery({
    queryKey: ['dashboard', 'risk-summary', selectedDistrict],
    queryFn: async () =>
      (await api.get(`/dashboard/risk-summary?district=${encodeURIComponent(selectedDistrict)}`)).data.data,
  });

  const { data: geoCollection } = useQuery({
    queryKey: ['geo-incidents', 'overview', selectedDistrict],
    queryFn: async () =>
      (await api.get(`/geo/incidents?district=${encodeURIComponent(selectedDistrict)}`)).data.data,
  });

  const { data: catDist } = useQuery({
    queryKey: ['analytics', 'categories', selectedDistrict],
    queryFn: async () =>
      (await api.get(`/analytics/category-distribution?district=${encodeURIComponent(selectedDistrict)}`)).data.data,
  });

  const { data: newsList } = useQuery({
    queryKey: ['news', 'overview', selectedDistrict],
    queryFn: async () =>
      (await api.get(`/news?district=${encodeURIComponent(selectedDistrict)}`)).data.data,
  });

  const kpis = overview?.kpis;
  const mediaSummary = overview?.mediaSummary as {
    telanganaNewsCount?: number;
    hyderabadNewsCount?: number;
    eventClustersCount?: number;
    pendingCitizenReports?: number;
    officialStatsCount?: number;
  } | undefined;
  const features: GeoIncidentFeature[] = geoCollection?.features ?? [];
  const dailySeries: Array<{ date: string; count: number }> = trends?.dailySeries ?? [];
  const topCategories: Array<{ categoryName: string; count: number }> = (catDist ?? []).slice(0, 5);
  const topDistricts: Array<{ districtName: string; count: number }> = (districtsSummary ?? []).slice(0, 6);
  const maxDistrictCount = Math.max(1, ...topDistricts.map((d) => d.count));

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            URBAN SENTINEL · Telangana Crime Intelligence Network
          </h1>
          <p className="font-body text-body-md text-light-muted dark:text-dark-muted mt-0.5">
            Monitor crime activity, identify emerging patterns and understand geographical risks across Telangana.
          </p>
        </div>
        <div className="flex items-center gap-gutter-sm">
          <button
            type="button"
            onClick={() => refetch()}
            className="inline-flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border font-label text-label-md hover:border-light-primary dark:hover:border-dark-primary"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Refresh</span>
          </button>
          <Link
            to="/map"
            className="inline-flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border font-label text-label-md hover:border-light-primary dark:hover:border-dark-primary"
          >
            <Maximize2 className="w-4 h-4" />
            <span>Full GIS Map</span>
          </Link>
          <Link
            to="/warnings"
            className="inline-flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-90"
          >
            <AlertTriangle className="w-4 h-4" />
            <span>Review {kpis?.activeWarnings ?? 0} Warnings</span>
          </Link>
        </div>
      </div>

      {isError && (
        <div className="p-4 rounded bg-critical/10 border border-critical/30 text-critical-text font-body text-body-md">
          Failed to load dashboard telemetry. Ensure the backend API is running and retry.
        </div>
      )}
      {!isLoading && !isError && kpis?.totalReported === 0 && (
        <div
          role="status"
          className="p-4 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border font-body text-body-md"
        >
          No incident records match the current district and date filters. News articles and state-level official statistics
          are shown separately and are not treated as incidents.
        </div>
      )}

      {/* 6-KPI Operational Strip */}
      <section aria-label="Operational Metrics" className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-gutter-md">
        <article className="rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-gutter-md">
          <div className="font-label text-label-sm text-light-muted dark:text-dark-muted uppercase mb-1">Total Reported</div>
          <div className="flex items-baseline justify-between gap-2">
            <div className="font-data text-data-xl tabular-nums">{isLoading ? '—' : kpis?.totalReported ?? 0}</div>
            <span className="font-mono text-mono-sm text-high-text tabular-nums">
              {kpis ? `${kpis.previousPeriodDeltaPct >= 0 ? '+' : ''}${kpis.previousPeriodDeltaPct}%` : ''}
            </span>
          </div>
          <div className="font-body text-body-sm text-light-muted dark:text-dark-muted mt-0.5">Last {dateWindow} days</div>
        </article>

        <article className="rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-gutter-md">
          <div className="font-label text-label-sm text-light-muted dark:text-dark-muted uppercase mb-1">Corroborated</div>
          <div className="flex items-baseline justify-between gap-2">
            <div className="font-data text-data-xl tabular-nums">{isLoading ? '—' : kpis?.corroborated ?? 0}</div>
            <span className="font-mono text-mono-sm text-secondary-accent">NEWS+LOG</span>
          </div>
          <div className="font-body text-body-sm text-light-muted dark:text-dark-muted mt-0.5">Matched across feeds</div>
        </article>

        <article className="rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-gutter-md">
          <div className="font-label text-label-sm text-light-muted dark:text-dark-muted uppercase mb-1">Officially Verified</div>
          <div className="flex items-baseline justify-between gap-2">
            <div className="font-data text-data-xl text-verified-text tabular-nums">{isLoading ? '—' : kpis?.officiallyVerified ?? 0}</div>
            <span className="font-mono text-mono-sm text-verified-text">VERIFIED</span>
          </div>
          <div className="font-body text-body-sm text-light-muted dark:text-dark-muted mt-0.5">Reviewer confirmed</div>
        </article>

        <article className="rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-gutter-md">
          <div className="font-label text-label-sm text-light-muted dark:text-dark-muted uppercase mb-1">Pending Review</div>
          <div className="flex items-baseline justify-between gap-2">
            <div className="font-data text-data-xl text-moderate tabular-nums">{isLoading ? '—' : kpis?.pendingReview ?? 0}</div>
            <span className="font-mono text-mono-sm text-moderate">QUEUE</span>
          </div>
          <div className="font-body text-body-sm text-light-muted dark:text-dark-muted mt-0.5">Needs officer check</div>
        </article>

        <article className="rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-gutter-md">
          <div className="font-label text-label-sm text-light-muted dark:text-dark-muted uppercase mb-1">Active Warnings</div>
          <div className="flex items-baseline justify-between gap-2">
            <div className="font-data text-data-xl text-critical-text tabular-nums">{isLoading ? '—' : kpis?.activeWarnings ?? 0}</div>
            <span className="font-mono text-mono-sm text-critical-text">SURGE</span>
          </div>
          <div className="font-body text-body-sm text-light-muted dark:text-dark-muted mt-0.5">
            {kpis?.criticalWarnings ?? 0} Critical · {kpis?.highWarnings ?? 0} High
          </div>
        </article>

        <article className="rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-gutter-md">
          <div className="font-label text-label-sm text-light-muted dark:text-dark-muted uppercase mb-1">Hotspot Zones</div>
          <div className="flex items-baseline justify-between gap-2">
            <div className="font-data text-data-xl tabular-nums">{isLoading ? '—' : kpis?.hotspotZones ?? 0}</div>
            <span className="font-mono text-mono-sm text-high-text">CLUSTER</span>
          </div>
          <div className="font-body text-body-sm text-light-muted dark:text-dark-muted mt-0.5 truncate">
            {(kpis?.topHotspotNames ?? []).join(', ') || 'No active clusters'}
          </div>
        </article>
      </section>

      {mediaSummary && (
        <section aria-label="Imported Intelligence & Citizen Queue" className="grid grid-cols-2 md:grid-cols-5 gap-gutter-md">
          <Link to="/news" className="rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-gutter-md hover:border-light-primary">
            <div className="font-mono text-mono-sm text-light-muted dark:text-dark-muted uppercase">Telangana News (Unverified)</div>
            <div className="font-data text-headline-md mt-0.5 tabular-nums">{mediaSummary.telanganaNewsCount ?? 0}</div>
          </Link>
          <Link to="/news" className="rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-gutter-md hover:border-light-primary">
            <div className="font-mono text-mono-sm text-light-muted dark:text-dark-muted uppercase">Hyderabad News</div>
            <div className="font-data text-headline-md mt-0.5 tabular-nums text-info-text">{mediaSummary.hyderabadNewsCount ?? 0}</div>
          </Link>
          <Link to="/news" className="rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-gutter-md hover:border-light-primary">
            <div className="font-mono text-mono-sm text-light-muted dark:text-dark-muted uppercase">Event Clusters (TS)</div>
            <div className="font-data text-headline-md mt-0.5 tabular-nums">{mediaSummary.eventClustersCount ?? 0}</div>
          </Link>
          <Link to="/citizen-reports" className="rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-gutter-md hover:border-light-primary">
            <div className="font-mono text-mono-sm text-light-muted dark:text-dark-muted uppercase">Citizen Reports Queue</div>
            <div className="font-data text-headline-md mt-0.5 tabular-nums text-moderate">{mediaSummary.pendingCitizenReports ?? 0}</div>
          </Link>
          <Link to="/statistics" className="rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-gutter-md hover:border-light-primary">
            <div className="font-mono text-mono-sm text-light-muted dark:text-dark-muted uppercase">NCRB Official Rows</div>
            <div className="font-data text-headline-md mt-0.5 tabular-nums text-verified-text">{mediaSummary.officialStatsCount ?? 0}</div>
          </Link>
        </section>
      )}

      {/* Primary Intelligence Grid: Left Map + Right Early Warnings */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
        <div className="lg:col-span-8 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border flex flex-col overflow-hidden">
          <div className="px-gutter-lg py-gutter-md border-b border-light-border dark:border-dark-border flex flex-wrap items-center justify-between gap-gutter-sm">
            <div>
              <h2 className="font-headline text-headline-sm">Telangana Geospatial Activity</h2>
              <p className="font-body text-body-sm text-light-muted dark:text-dark-muted">
                Reported incident coordinates · {features.length} plotted records
              </p>
            </div>
            <div className="flex items-center gap-gutter-xs">
              {(['Hyderabad', 'Warangal', 'Karimnagar', 'ALL'] as const).map((city) => (
                <button
                  key={city}
                  type="button"
                  onClick={() => setMapFocus(city)}
                  className={`px-2 py-1 rounded-sm border font-mono text-mono-sm ${
                    mapFocus === city
                      ? 'bg-light-primary/15 dark:bg-dark-primary/20 border-light-primary dark:border-dark-primary text-light-primary dark:text-info-text'
                      : 'bg-light-surface-secondary dark:bg-dark-surface-secondary border-light-border dark:border-dark-border'
                  }`}
                >
                  {city === 'ALL' ? 'Statewide' : city}
                </button>
              ))}
            </div>
          </div>
          <TelanganaMap
            features={features}
            center={CITY_FOCUS[mapFocus].center}
            zoom={CITY_FOCUS[mapFocus].zoom}
            heightClass="h-[380px]"
          />
        </div>

        <div className="lg:col-span-4 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border flex flex-col">
          <div className="px-gutter-lg py-gutter-md border-b border-light-border dark:border-dark-border flex items-center justify-between gap-2">
            <div>
              <h2 className="font-headline text-headline-sm">Early Warning Signals</h2>
              <p className="font-body text-body-sm text-light-muted dark:text-dark-muted">
                Deterministic anomalies vs. 90d baseline
              </p>
            </div>
            <Link to="/warnings" className="font-label text-label-md text-light-primary dark:text-info-text hover:underline">
              View All
            </Link>
          </div>
          <div className="divide-y divide-light-border dark:divide-dark-border flex-1 overflow-y-auto max-h-[380px]">
            {riskSummaryLoading ? (
              <p className="px-gutter-lg py-gutter-md text-body-sm text-light-muted dark:text-dark-muted">
                Loading warning signals...
              </p>
            ) : riskSummaryError ? (
              <p role="alert" className="px-gutter-lg py-gutter-md text-body-sm text-critical-text">
                Warning signals could not be loaded.
              </p>
            ) : (riskSummary?.activeWarnings ?? []).length === 0 ? (
              <p role="status" className="px-gutter-lg py-gutter-md text-body-sm text-light-muted dark:text-dark-muted">
                No active warnings. Warning generation requires recent matching incident records and a configured surge.
              </p>
            ) : (
              (riskSummary?.activeWarnings ?? []).map((w: { id: string; alertCode: string; title: string; riskLevel: string; riskScore: number; percentageChange: number }) => (
                <Link
                  key={w.id}
                  to="/warnings"
                  className="block px-gutter-lg py-gutter-md hover:bg-light-surface-secondary dark:hover:bg-dark-surface-secondary"
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="font-mono text-mono-sm text-light-muted dark:text-dark-muted">{w.alertCode}</span>
                    <span className={`px-1.5 py-0.5 rounded-sm border font-mono text-mono-sm ${severityBadgeClass(w.riskLevel)}`}>
                      {w.riskLevel} · {w.riskScore}
                    </span>
                  </div>
                  <div className="font-label text-label-md">{w.title}</div>
                  <div className="font-mono text-mono-sm text-high-text mt-0.5">+{w.percentageChange}% vs 90d baseline</div>
                </Link>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Analytical Charts Row */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
        <div className="lg:col-span-5 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-gutter-lg">
          <div className="flex items-center justify-between mb-gutter-md">
            <h2 className="font-headline text-headline-sm">Crime Activity Timeline (20d)</h2>
            <span className="font-mono text-mono-sm text-light-muted dark:text-dark-muted">DAILY INCIDENTS</span>
          </div>
          <div className="h-52">
            <Line
              data={{
                labels: dailySeries.map((d) => d.date.slice(5)),
                datasets: [
                  {
                    label: 'Incidents',
                    data: dailySeries.map((d) => d.count),
                    borderColor: '#3B82F6',
                    backgroundColor: 'rgba(59,130,246,0.15)',
                    fill: true,
                    tension: 0.3,
                  },
                ],
              }}
              options={{ responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }}
            />
          </div>
        </div>

        <div className="lg:col-span-4 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-gutter-lg">
          <div className="flex items-center justify-between mb-gutter-md">
            <h2 className="font-headline text-headline-sm">Category Distribution</h2>
            <span className="font-mono text-mono-sm text-light-muted dark:text-dark-muted">TOP 5</span>
          </div>
          <div className="h-52">
            <Doughnut
              data={{
                labels: topCategories.map((c) => c.categoryName),
                datasets: [
                  {
                    data: topCategories.map((c) => c.count),
                    backgroundColor: ['#3B82F6', '#38BDF8', '#F97316', '#EF4444', '#22C55E'],
                    borderWidth: 0,
                  },
                ],
              }}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { position: 'right', labels: { boxWidth: 10, font: { size: 11 } } } },
              }}
            />
          </div>
        </div>

        <div className="lg:col-span-3 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-gutter-lg">
          <div className="flex items-center justify-between mb-gutter-md">
            <h2 className="font-headline text-headline-sm">District Activity</h2>
            <span className="font-mono text-mono-sm text-light-muted dark:text-dark-muted">TOP 6</span>
          </div>
          <div className="flex flex-col gap-gutter-md">
            {districtsSummaryLoading ? (
              <p className="text-body-sm text-light-muted dark:text-dark-muted">Loading district activity...</p>
            ) : districtsSummaryError ? (
              <p role="alert" className="text-body-sm text-critical-text">District activity could not be loaded.</p>
            ) : topDistricts.length === 0 ? (
              <p role="status" className="text-body-sm text-light-muted dark:text-dark-muted">
                No district master data is configured.
              </p>
            ) : topDistricts.map((d) => (
              <div key={d.districtName}>
                <div className="flex items-center justify-between text-body-sm mb-1">
                  <span>{d.districtName}</span>
                  <span className="font-mono text-mono-sm tabular-nums">{d.count}</span>
                </div>
                <div className="h-1.5 rounded-full bg-light-surface-secondary dark:bg-dark-surface-secondary overflow-hidden">
                  <div
                    className="h-full bg-light-primary dark:bg-dark-primary rounded-full"
                    style={{ width: `${Math.round((d.count / maxDistrictCount) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Bottom Row: Recent Incidents + News Feed */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
        <div className="lg:col-span-8 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border overflow-hidden">
          <div className="px-gutter-lg py-gutter-md border-b border-light-border dark:border-dark-border flex items-center justify-between">
            <h2 className="font-headline text-headline-sm">Recent Incidents</h2>
            <Link to="/incidents" className="font-label text-label-md text-light-primary dark:text-info-text hover:underline">
              Open Workspace
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-light-border dark:border-dark-border font-mono text-mono-sm text-light-muted dark:text-dark-muted uppercase">
                  <th className="py-2.5 px-4">ID</th>
                  <th className="py-2.5 px-4">Incident</th>
                  <th className="py-2.5 px-4">District</th>
                  <th className="py-2.5 px-4">Time (IST)</th>
                  <th className="py-2.5 px-4">Severity</th>
                  <th className="py-2.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-border dark:divide-dark-border text-body-sm">
                {recentIncidents !== undefined && recentIncidents.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-5 px-4 text-center text-light-muted dark:text-dark-muted">
                      No incident records match the current filters.
                    </td>
                  </tr>
                )}
                {(recentIncidents ?? []).map((inc: { id: string; incidentCode: string; title: string; locality: string; districtName: string; incidentAt: string; severity: string; verificationStatus: string }) => (
                  <tr key={inc.id} className="hover:bg-light-surface-secondary dark:hover:bg-dark-surface-secondary">
                    <td className="py-2.5 px-4 font-mono text-mono-sm text-secondary-accent">{inc.incidentCode}</td>
                    <td className="py-2.5 px-4 font-label">{inc.title}</td>
                    <td className="py-2.5 px-4">{inc.districtName}</td>
                    <td className="py-2.5 px-4 font-mono text-mono-sm">{formatISTDateTime(inc.incidentAt)}</td>
                    <td className="py-2.5 px-4">
                      <span className={`px-1.5 py-0.5 rounded-sm border font-mono text-mono-sm ${severityBadgeClass(inc.severity)}`}>
                        {inc.severity}
                      </span>
                    </td>
                    <td className="py-2.5 px-4">
                      <span className={`px-1.5 py-0.5 rounded-sm border font-mono text-mono-sm ${statusBadgeClass(inc.verificationStatus)}`}>
                        {inc.verificationStatus}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-4 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border flex flex-col">
          <div className="px-gutter-lg py-gutter-md border-b border-light-border dark:border-dark-border flex items-center justify-between">
            <h2 className="font-headline text-headline-sm">News Intelligence Feed</h2>
            <Link to="/news" className="font-label text-label-md text-light-primary dark:text-info-text hover:underline">
              Explore
            </Link>
          </div>
          <div className="divide-y divide-light-border dark:divide-dark-border max-h-72 overflow-y-auto">
            {(newsList ?? []).slice(0, 5).map((n: { id: string; title: string; sourceName: string; publishedAt: string }) => (
              <div key={n.id} className="px-gutter-lg py-gutter-md">
                <div className="font-label text-label-md line-clamp-2">{n.title}</div>
                <div className="font-mono text-mono-sm text-light-muted dark:text-dark-muted mt-1">
                  {n.sourceName} · {formatISTDateTime(n.publishedAt)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
