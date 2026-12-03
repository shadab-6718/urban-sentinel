import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bar, Line } from 'react-chartjs-2';
import '../lib/chartSetup';
import { api } from '../lib/api';

export function CrimeAnalytics({ selectedDistrict }: { selectedDistrict: string }) {
  const [district, setDistrict] = useState(selectedDistrict);

  useEffect(() => {
    setDistrict(selectedDistrict);
  }, [selectedDistrict]);

  const { data: metaOptions } = useQuery({
    queryKey: ['incident-options'],
    queryFn: async () => (await api.get('/incidents/meta/options')).data.data as {
      districts: Array<{ id: string; name: string }>;
    },
  });

  const { data: monthly } = useQuery({
    queryKey: ['analytics', 'monthly', district],
    queryFn: async () =>
      (await api.get(`/analytics/crime-trends?district=${encodeURIComponent(district)}&granularity=monthly`)).data.data,
  });

  const { data: mediaAnalytics } = useQuery({
    queryKey: ['analytics', 'media-intelligence', district],
    queryFn: async () =>
      (await api.get(`/analytics/media-intelligence?district=${encodeURIComponent(district)}`)).data.data as {
        totalArticles: number;
        totalEventClusters: number;
        disclaimer: string;
        monthlySeries: Array<{ month: string; count: number }>;
        byCategory: Array<{ name: string; count: number }>;
        byDistrict: Array<{ name: string; count: number }>;
        byPublisher: Array<{ name: string; count: number }>;
      },
  });

  const { data: timeAnalysis } = useQuery({
    queryKey: ['analytics', 'time', district],
    queryFn: async () =>
      (await api.get(`/analytics/time-analysis?district=${encodeURIComponent(district)}`)).data.data,
  });

  const { data: categories } = useQuery({
    queryKey: ['analytics', 'cat', district],
    queryFn: async () =>
      (await api.get(`/analytics/category-distribution?district=${encodeURIComponent(district)}`)).data.data,
  });

  const { data: hotspots } = useQuery({
    queryKey: ['analytics', 'hotspots', district],
    queryFn: async () =>
      (await api.get(`/analytics/hotspots?district=${encodeURIComponent(district)}`)).data.data,
  });

  const { data: growth } = useQuery({
    queryKey: ['analytics', 'growth', district],
    queryFn: async () =>
      (await api.get(`/analytics/crime-growth?district=${encodeURIComponent(district)}`)).data.data,
  });

  const { data: narcoticsTrends } = useQuery({
    queryKey: ['analytics', 'narcotics-trends'],
    queryFn: async () => (await api.get('/analytics/narcotics-trends')).data.data,
  });

  const monthlySeries: Array<{ month: string; count: number }> = monthly?.series ?? [];
  const hourlySeries: Array<{ label: string; count: number }> = timeAnalysis?.hourly ?? [];

  return (
    <div className="flex flex-col gap-gutter-lg">
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg">Crime Analytics</h1>
          <p className="font-body text-body-md text-light-muted dark:text-dark-muted">
            Backend-calculated temporal trends, 24h IST patterns, category growth, and spatial hotspot clusters.
          </p>
        </div>
        <select
          value={district}
          onChange={(e) => setDistrict(e.target.value)}
          className="h-9 px-3 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border font-label text-label-md"
        >
          <option value="ALL">All Telangana</option>
          {(metaOptions?.districts ?? []).map((d) => (
            <option key={d.id} value={d.name}>
              {d.name}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
        <div className="rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-gutter-lg">
          <h2 className="font-headline text-headline-sm mb-4">12-Month Historical Crime Trajectory</h2>
          <div className="h-60">
            <Line
              data={{
                labels: monthlySeries.map((m) => m.month),
                datasets: [
                  {
                    label: 'Reported Incidents',
                    data: monthlySeries.map((m) => m.count),
                    borderColor: '#38BDF8',
                    backgroundColor: 'rgba(56,189,248,0.15)',
                    fill: true,
                    tension: 0.3,
                  },
                ],
              }}
              options={{ responsive: true, maintainAspectRatio: false }}
            />
          </div>
        </div>

        <div className="rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-gutter-lg">
          <h2 className="font-headline text-headline-sm mb-4">Time-of-Day Pattern (24h IST)</h2>
          <div className="h-60">
            <Bar
              data={{
                labels: hourlySeries.map((h) => h.label.slice(0, 2)),
                datasets: [
                  {
                    label: 'Incidents by Hour (IST)',
                    data: hourlySeries.map((h) => h.count),
                    backgroundColor: '#3B82F6',
                  },
                ],
              }}
              options={{ responsive: true, maintainAspectRatio: false }}
            />
          </div>
        </div>
      </div>

      {/* Category Distribution & Growth Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
        <div className="lg:col-span-7 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border overflow-hidden">
          <div className="px-gutter-lg py-gutter-md border-b border-light-border dark:border-dark-border">
            <h2 className="font-headline text-headline-sm">Category Distribution &amp; 30d Growth</h2>
          </div>
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-light-border dark:border-dark-border font-mono text-mono-sm text-light-muted dark:text-dark-muted uppercase">
                <th className="py-2.5 px-4">Category</th>
                <th className="py-2.5 px-4">Total</th>
                <th className="py-2.5 px-4">Verified</th>
                <th className="py-2.5 px-4">High/Crit</th>
                <th className="py-2.5 px-4">30d Growth</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-border dark:divide-dark-border text-body-sm">
              {(categories ?? []).map((c: { categoryId: string; categoryName: string; count: number; verifiedCount: number; highCriticalCount: number }) => {
                const g = (growth ?? []).find((x: { categoryId: string; growthPct: number }) => x.categoryId === c.categoryId);
                return (
                  <tr key={c.categoryId}>
                    <td className="py-2.5 px-4 font-label">{c.categoryName}</td>
                    <td className="py-2.5 px-4 font-mono">{c.count}</td>
                    <td className="py-2.5 px-4 font-mono text-verified-text">{c.verifiedCount}</td>
                    <td className="py-2.5 px-4 font-mono text-high-text">{c.highCriticalCount}</td>
                    <td className="py-2.5 px-4 font-mono">
                      {g ? `${g.growthPct >= 0 ? '+' : ''}${g.growthPct}%` : '0%'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="lg:col-span-5 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-gutter-lg">
          <h2 className="font-headline text-headline-sm mb-3">Detected Spatial Hotspots</h2>
          <div className="flex flex-col gap-3">
            {(hotspots ?? []).map((h: { locality: string; districtName: string; incidentCount: number; topCategory: string; intensity: string }, idx: number) => (
              <div key={idx} className="p-3 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border">
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-md">
                    {h.locality}, {h.districtName}
                  </span>
                  <span className="font-mono text-mono-sm text-high-text">{h.intensity}</span>
                </div>
                <div className="font-mono text-mono-sm text-light-muted dark:text-dark-muted mt-1">
                  {h.incidentCount} clustered incidents · Primary: {h.topCategory}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Telangana Media & Event Cluster Intelligence (DB-Backed, Unverified Media) */}
      {mediaAnalytics && (
        <section className="rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-gutter-lg flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-light-border dark:border-dark-border">
            <div>
              <h2 className="font-headline text-headline-md">
                Telangana Crime Media Intelligence ({mediaAnalytics.totalArticles} Articles · {mediaAnalytics.totalEventClusters} Event Clusters)
              </h2>
              <p className="font-body text-body-sm text-light-muted dark:text-dark-muted">
                {mediaAnalytics.disclaimer}
              </p>
            </div>
            <span className="px-2 py-0.5 rounded-sm bg-moderate/15 text-moderate font-mono text-mono-sm">
              UNVERIFIED MEDIA REPORTS
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
            <div>
              <h3 className="font-headline text-headline-sm mb-3">Media Publication Volume by Month</h3>
              <div className="h-56">
                <Bar
                  data={{
                    labels: mediaAnalytics.monthlySeries.map((m) => m.month),
                    datasets: [
                      {
                        label: 'Published Reports',
                        data: mediaAnalytics.monthlySeries.map((m) => m.count),
                        backgroundColor: '#38BDF8',
                      },
                    ],
                  }}
                  options={{ responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }}
                />
              </div>
            </div>

            <div>
              <h3 className="font-headline text-headline-sm mb-3">Top Media Crime Categories</h3>
              <div className="h-56">
                <Bar
                  data={{
                    labels: mediaAnalytics.byCategory.slice(0, 10).map((c) => c.name),
                    datasets: [
                      {
                        label: 'Articles',
                        data: mediaAnalytics.byCategory.slice(0, 10).map((c) => c.count),
                        backgroundColor: '#3B82F6',
                      },
                    ],
                  }}
                  options={{ responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }}
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg pt-2">
            <div>
              <h3 className="font-headline text-headline-sm mb-2">Resolved District Media Breakdown</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {mediaAnalytics.byDistrict.slice(0, 9).map((d) => (
                  <div key={d.name} className="p-2.5 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border flex items-center justify-between text-body-sm">
                    <span className="truncate">{d.name}</span>
                    <span className="font-mono font-semibold ml-2">{d.count}</span>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <h3 className="font-headline text-headline-sm mb-2">Publisher Coverage</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {mediaAnalytics.byPublisher.slice(0, 9).map((p) => (
                  <div key={p.name} className="p-2.5 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border flex items-center justify-between text-body-sm">
                    <span className="truncate">{p.name}</span>
                    <span className="font-mono font-semibold ml-2">{p.count}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Published Historical Narcotics Crime Trends (2023-24 vs 2025-26) */}
      {narcoticsTrends && (
        <section className="rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-gutter-lg flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-light-border dark:border-dark-border">
            <div>
              <h2 className="font-headline text-headline-md">
                Published Historical Narcotics Trends ({narcoticsTrends.reportingPeriod})
              </h2>
              <p className="font-body text-body-sm text-light-muted dark:text-dark-muted">
                {narcoticsTrends.disclaimer} Source: {narcoticsTrends.originalAttribution} ({narcoticsTrends.sourceDate})
              </p>
            </div>
            <span className="px-2 py-0.5 rounded-sm bg-moderate/15 text-moderate font-mono text-mono-sm">
              {narcoticsTrends.verificationState}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
            {(narcoticsTrends.highlights ?? []).map((item: { jurisdiction: string; cases2023_24: number | null; cases2025_26: number | null; percentageIncrease: number }) => (
              <div
                key={item.jurisdiction}
                className="p-4 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border"
              >
                <div className="font-label text-label-md">{item.jurisdiction}</div>
                <div className="font-data text-data-xl text-critical-text mt-1">+{item.percentageIncrease}%</div>
                <div className="font-mono text-mono-sm text-light-muted dark:text-dark-muted mt-1">
                  {item.cases2023_24 != null && item.cases2025_26 != null
                    ? `${item.cases2023_24.toLocaleString('en-IN')} (2023–24) → ${item.cases2025_26.toLocaleString('en-IN')} (2025–26)`
                    : 'Reported surge across 2023–24 to 2025–26'}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
