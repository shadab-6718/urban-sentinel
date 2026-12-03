import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Bar } from 'react-chartjs-2';
import { AlertTriangle, ClipboardList, ExternalLink, FilePlus2, Map as MapIcon, ShieldCheck } from 'lucide-react';
import '../lib/chartSetup';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { formatISTDate } from '../lib/formatters';

interface PublicOverview {
  metrics: {
    verifiedIncidentsCount: number;
    telanganaNewsArticlesCount: number;
    hyderabadNewsArticlesCount: number;
    telanganaEventClustersCount: number;
    officialStatisticsCount: number;
    activePublicAlertsCount: number;
  };
  officialStatistics: Array<{
    id: string;
    sourceName: string;
    publicationYear: number;
    districtName: string | null;
    jurisdictionLevel: string | null;
    categoryName: string | null;
    reportedCount: number;
    chargesheetingRate?: number | null;
    crimeRatePerLakh?: number | null;
    populationLakhs?: number | null;
    originalDataset?: string | null;
  }>;
  recentNews: Array<{
    id: string;
    title: string;
    url: string;
    sourceName: string;
    publishedAt: string;
    districtName?: string | null;
    locality?: string | null;
    categoryName?: string | null;
  }>;
  topNewsCategories: Array<{ name: string; count: number }>;
  districtNewsDistribution: Array<{ name: string; count: number }>;
  activeAlerts: Array<{
    id: string;
    alertCode: string;
    title: string;
    districtName: string;
    riskLevel: string;
    explanation: string;
  }>;
}

export function CitizenDashboard() {
  const { user } = useAuth();
  const [district, setDistrict] = useState('ALL');

  const { data: options } = useQuery({
    queryKey: ['public-options'],
    queryFn: async () => (await api.get('/public/options')).data.data as {
      districts: Array<{ id: string; name: string }>;
    },
  });

  const { data: overview, isLoading } = useQuery({
    queryKey: ['public-overview', district],
    queryFn: async () =>
      (await api.get(`/public/overview?district=${encodeURIComponent(district)}`)).data.data as PublicOverview,
  });

  const { data: myReports } = useQuery({
    queryKey: ['citizen-my-reports-summary'],
    queryFn: async () => (await api.get('/citizen/reports?limit=5')).data,
  });

  const myReportsList: Array<{ id: string; reportCode: string; title: string; status: string; createdAt: string }> =
    myReports?.data ?? [];
  const totalMyReports: number = myReports?.meta?.total ?? 0;

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-lg">
            Welcome, {user?.fullName}
          </h1>
          <p className="font-body text-body-md text-light-muted dark:text-dark-muted">
            Telangana &amp; Hyderabad Public Safety Overview — official NCRB statistics, regional media intelligence, and incident reporting.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by Telangana District"
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
            className="h-9 px-3 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border font-label text-label-md"
          >
            <option value="ALL">All Telangana ({options?.districts.length ?? 0} districts)</option>
            {(options?.districts ?? []).map((d) => (
              <option key={d.id} value={d.name}>
                {d.name}
              </option>
            ))}
          </select>

          <Link
            to="/citizen/report"
            className="inline-flex items-center gap-2 px-4 py-2 rounded bg-light-primary text-white font-label text-label-md hover:opacity-90"
          >
            <FilePlus2 className="w-4 h-4" />
            <span>Report Incident</span>
          </Link>
        </div>
      </div>

      {/* KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
          <div className="font-mono text-mono-sm text-light-muted dark:text-dark-muted uppercase">Telangana Media Reports</div>
          <div className="font-data text-data-xl mt-1 tabular-nums">
            {isLoading ? '—' : overview?.metrics.telanganaNewsArticlesCount ?? 0}
          </div>
          <div className="font-body text-body-sm text-light-muted dark:text-dark-muted mt-0.5">
            {overview?.metrics.telanganaEventClustersCount ?? 0} distinct news clusters (unverified)
          </div>
        </div>

        <div className="p-4 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
          <div className="font-mono text-mono-sm text-light-muted dark:text-dark-muted uppercase">Hyderabad City Media</div>
          <div className="font-data text-data-xl mt-1 tabular-nums text-light-primary dark:text-info-text">
            {isLoading ? '—' : overview?.metrics.hyderabadNewsArticlesCount ?? 0}
          </div>
          <div className="font-body text-body-sm text-light-muted dark:text-dark-muted mt-0.5">
            Exact Hyderabad district coverage
          </div>
        </div>

        <div className="p-4 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
          <div className="font-mono text-mono-sm text-light-muted dark:text-dark-muted uppercase">Verified Incidents</div>
          <div className="font-data text-data-xl mt-1 tabular-nums text-verified-text">
            {isLoading ? '—' : overview?.metrics.verifiedIncidentsCount ?? 0}
          </div>
          <div className="font-body text-body-sm text-light-muted dark:text-dark-muted mt-0.5">
            Officially verified incidents only
          </div>
        </div>

        <div className="p-4 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
          <div className="font-mono text-mono-sm text-light-muted dark:text-dark-muted uppercase">My Submitted Reports</div>
          <div className="font-data text-data-xl mt-1 tabular-nums">{totalMyReports}</div>
          <Link to="/citizen/reports" className="font-label text-label-sm text-light-primary dark:text-info-text hover:underline mt-0.5 inline-block">
            Track report status →
          </Link>
        </div>
      </section>

      {/* Active Public Alerts */}
      {(overview?.activeAlerts ?? []).length > 0 && (
        <section className="rounded bg-critical/10 border border-critical/30 p-4 flex flex-col gap-3">
          <div className="flex items-center gap-2 font-headline text-headline-sm text-critical-text">
            <AlertTriangle className="w-5 h-5" />
            <span>Active Safety Advisories</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {overview!.activeAlerts.map((a) => (
              <div key={a.id} className="p-3 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
                <div className="font-mono text-mono-sm text-critical-text">{a.districtName} · {a.riskLevel}</div>
                <div className="font-label text-label-md mt-0.5">{a.title}</div>
                <p className="font-body text-body-sm text-light-muted dark:text-dark-muted mt-1">{a.explanation}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Charts: Media Categories & Official NCRB Summary */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="font-headline text-headline-sm">Media Crime Categories ({district === 'ALL' ? 'Telangana' : district})</h2>
              <p className="font-body text-body-sm text-light-muted dark:text-dark-muted">
                Published regional news report volume by category (Unverified Media)
              </p>
            </div>
            <span className="px-2 py-0.5 rounded-sm bg-moderate/15 text-moderate font-mono text-mono-sm">UNVERIFIED</span>
          </div>
          <div className="h-64">
            {(overview?.topNewsCategories ?? []).length === 0 ? (
              <div className="h-full flex items-center justify-center text-body-sm text-light-muted dark:text-dark-muted">
                No media reports match this district filter.
              </div>
            ) : (
              <Bar
                data={{
                  labels: overview!.topNewsCategories.map((c) => c.name),
                  datasets: [
                    {
                      label: 'News Reports',
                      data: overview!.topNewsCategories.map((c) => c.count),
                      backgroundColor: '#3B82F6',
                    },
                  ],
                }}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: { legend: { display: false } },
                }}
              />
            )}
          </div>
        </div>

        <div className="lg:col-span-6 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-headline text-headline-sm">Official NCRB Reference Statistics</h2>
              <p className="font-body text-body-sm text-light-muted dark:text-dark-muted">
                State-level Telangana aggregates separated from Hyderabad city data
              </p>
            </div>
            <span className="px-2 py-0.5 rounded-sm bg-verified/15 text-verified-text font-mono text-mono-sm">NCRB OFFICIAL</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-body-sm">
              <thead className="border-b border-light-border dark:border-dark-border font-mono text-mono-sm text-light-muted dark:text-dark-muted uppercase">
                <tr>
                  <th className="py-2 pr-2">Jurisdiction</th>
                  <th className="py-2 px-2">Category</th>
                  <th className="py-2 px-2">Year</th>
                  <th className="py-2 px-2 text-right">Count</th>
                  <th className="py-2 pl-2 text-right">Chargesheet %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-border dark:divide-dark-border">
                {(overview?.officialStatistics ?? []).map((s) => (
                  <tr key={s.id}>
                    <td className="py-2 pr-2 font-label">
                      {s.districtName} <span className="font-mono text-mono-sm text-light-muted dark:text-dark-muted">({s.jurisdictionLevel})</span>
                    </td>
                    <td className="py-2 px-2">{s.categoryName}</td>
                    <td className="py-2 px-2 font-mono">{s.publicationYear}</td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums">{s.reportedCount.toLocaleString('en-IN')}</td>
                    <td className="py-2 pl-2 text-right font-mono">{s.chargesheetingRate != null ? `${s.chargesheetingRate}%` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Recent News + My Recent Reports + Quick Links */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-sm">Latest Public Crime &amp; Safety News</h2>
            <Link to="/citizen/news" className="font-label text-label-md text-light-primary dark:text-info-text hover:underline">
              Browse All
            </Link>
          </div>
          <div className="divide-y divide-light-border dark:divide-dark-border">
            {(overview?.recentNews ?? []).map((n) => (
              <div key={n.id} className="py-2.5">
                <div className="flex items-center justify-between gap-2 font-mono text-mono-sm text-light-muted dark:text-dark-muted">
                  <span className="text-light-primary dark:text-info-text">{n.sourceName}</span>
                  <span>{formatISTDate(n.publishedAt)}</span>
                </div>
                <a href={n.url} target="_blank" rel="noreferrer" className="font-label text-label-md hover:text-light-primary inline-flex items-start gap-1 mt-0.5">
                  <span>{n.title}</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                </a>
                <div className="font-mono text-mono-sm text-light-muted dark:text-dark-muted mt-0.5">
                  {n.districtName || n.locality || 'Telangana'} · {n.categoryName} · Unverified Report
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 flex flex-col gap-4">
          <div className="rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-headline-sm flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-light-primary" />
                <span>My Recent Reports</span>
              </h2>
              <Link to="/citizen/reports" className="font-label text-label-md text-light-primary hover:underline">
                View All
              </Link>
            </div>
            {myReportsList.length === 0 ? (
              <p className="font-body text-body-sm text-light-muted dark:text-dark-muted">
                You have not submitted any incident reports yet.
              </p>
            ) : (
              <div className="divide-y divide-light-border dark:divide-dark-border">
                {myReportsList.map((r) => (
                  <div key={r.id} className="py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono text-mono-sm text-light-muted dark:text-dark-muted">{r.reportCode}</div>
                      <div className="font-label text-label-md truncate">{r.title}</div>
                    </div>
                    <span className="px-2 py-0.5 rounded-sm bg-light-primary/10 text-light-primary dark:text-info-text font-mono text-mono-sm shrink-0">
                      {r.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-5 flex flex-col gap-2">
            <h2 className="font-headline text-headline-sm flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-verified-text" />
              <span>Quick Actions</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-1">
              <Link
                to="/citizen/map"
                className="flex items-center gap-2 p-3 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border hover:border-light-primary font-label text-label-md"
              >
                <MapIcon className="w-4 h-4 text-light-primary" />
                <span>Open Crime Map</span>
              </Link>
              <Link
                to="/citizen/resources"
                className="flex items-center gap-2 p-3 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border hover:border-light-primary font-label text-label-md"
              >
                <ShieldCheck className="w-4 h-4 text-verified-text" />
                <span>Safety Resources</span>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
