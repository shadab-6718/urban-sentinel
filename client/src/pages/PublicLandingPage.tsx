import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  ExternalLink,
  FilePlus2,
  MapPin,
  Newspaper,
  PhoneCall,
  Shield,
  ShieldCheck,
} from 'lucide-react';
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
    geoScope?: string | null;
  }>;
  activeAlerts: Array<{
    id: string;
    alertCode: string;
    title: string;
    location: string;
    districtName: string;
    riskLevel: string;
    explanation: string;
  }>;
}

export function PublicLandingPage({ embeddedInPortal = false }: { embeddedInPortal?: boolean }) {
  const { user, isCitizen } = useAuth();

  const { data: overview, isLoading } = useQuery({
    queryKey: ['public-overview'],
    queryFn: async () => (await api.get('/public/overview')).data.data as PublicOverview,
  });

  const ncrbHighlights = (overview?.officialStatistics ?? []).filter(
    (s) =>
      (s.districtName === 'Telangana' && s.publicationYear === 2022) ||
      (s.districtName === 'Hyderabad' && s.publicationYear === 2024)
  );

  return (
    <div className="min-h-screen flex flex-col bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background">
      {!embeddedInPortal && (
        <>
          <div className="bg-light-primary text-white px-4 py-1.5 text-body-sm">
            <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <PhoneCall className="w-3.5 h-3.5" />
                Emergency: <strong>112</strong> / Police <strong>100</strong> · Cybercrime <strong>1930</strong> · Women Helpline <strong>181</strong>
              </span>
              <span className="font-mono text-mono-sm opacity-90">TELANGANA &amp; HYDERABAD PUBLIC SAFETY</span>
            </div>
          </div>

          <header className="sticky top-0 z-30 bg-light-surface dark:bg-dark-surface border-b border-light-border dark:border-dark-border">
            <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
              <Link to="/" className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-md bg-light-primary text-white flex items-center justify-center">
                  <Shield className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-headline text-title-md">URBAN SENTINEL</div>
                  <div className="font-mono text-mono-sm text-light-muted dark:text-dark-muted uppercase">
                    Public Safety Network
                  </div>
                </div>
              </Link>

              <nav aria-label="Public Navigation" className="hidden md:flex items-center gap-4 text-label-lg">
                <Link to="/public/map" className="text-light-muted dark:text-dark-muted hover:text-light-primary">
                  Crime Map
                </Link>
                <Link to="/public/news" className="text-light-muted dark:text-dark-muted hover:text-light-primary">
                  News &amp; Updates
                </Link>
                <Link to="/public/resources" className="text-light-muted dark:text-dark-muted hover:text-light-primary">
                  Safety Resources
                </Link>
              </nav>

              <div className="flex items-center gap-2">
                {user && isCitizen ? (
                  <Link
                    to="/citizen/dashboard"
                    className="px-3.5 py-2 rounded bg-light-primary text-white font-label text-label-md hover:opacity-90"
                  >
                    Open Citizen Dashboard
                  </Link>
                ) : (
                  <>
                    <Link
                      to="/citizen/login"
                      className="px-3 py-1.5 rounded border border-light-border dark:border-dark-border bg-light-surface-secondary dark:bg-dark-surface-secondary font-label text-label-md hover:border-light-primary"
                    >
                      Citizen Sign In
                    </Link>
                    <Link
                      to="/register"
                      className="px-3.5 py-1.5 rounded bg-light-primary text-white font-label text-label-md hover:opacity-90"
                    >
                      Register
                    </Link>
                    <Link
                      to="/login"
                      className="hidden sm:inline-block ml-1 font-mono text-mono-sm text-light-muted dark:text-dark-muted hover:text-light-primary underline"
                    >
                      Officer Portal
                    </Link>
                  </>
                )}
              </div>
            </div>
          </header>
        </>
      )}

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 py-8 flex flex-col gap-8">
        {/* Hero Section */}
        <section className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-6 md:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 flex flex-col gap-4">
            <div className="inline-flex items-center gap-2 self-start px-2.5 py-1 rounded-full bg-light-primary/10 text-light-primary dark:text-info-text font-mono text-mono-sm">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>VERIFIED OFFICIAL STATISTICS · TRANSPARENT MEDIA INTELLIGENCE</span>
            </div>
            <h1 className="font-headline text-3xl md:text-4xl font-semibold tracking-tight">
              Public Safety Intelligence &amp; Citizen Reporting for Hyderabad &amp; Telangana
            </h1>
            <p className="font-body text-base text-light-muted dark:text-dark-muted max-w-2xl">
              Explore official NCRB crime statistics, track verified public safety updates across Telangana districts, view regional media intelligence with clear source attribution, and submit incident reports directly for review.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                to={user && isCitizen ? '/citizen/report' : '/register'}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded bg-light-primary text-white font-label text-label-lg hover:opacity-90"
              >
                <FilePlus2 className="w-4 h-4" />
                <span>Report an Incident</span>
              </Link>
              <Link
                to={user && isCitizen ? '/citizen/map' : '/public/map'}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded border border-light-border dark:border-dark-border bg-light-surface-secondary dark:bg-dark-surface-secondary font-label text-label-lg hover:border-light-primary"
              >
                <MapPin className="w-4 h-4" />
                <span>Explore Public Crime Map</span>
              </Link>
              {!user && (
                <Link
                  to="/citizen/login"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 font-label text-label-lg text-light-primary dark:text-info-text hover:underline"
                >
                  <span>Track My Reports</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              )}
            </div>
          </div>

          {/* Live Public Telemetry Cards */}
          <div className="lg:col-span-5 grid grid-cols-2 gap-3">
            <div className="p-4 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border">
              <div className="font-mono text-mono-sm text-light-muted dark:text-dark-muted uppercase">Telangana News Reports</div>
              <div className="font-data text-data-xl mt-1 tabular-nums">
                {isLoading ? '—' : overview?.metrics.telanganaNewsArticlesCount ?? 0}
              </div>
              <div className="font-body text-body-sm text-light-muted dark:text-dark-muted mt-0.5">
                {overview?.metrics.telanganaEventClustersCount ?? 0} clustered events (unverified media)
              </div>
            </div>

            <div className="p-4 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border">
              <div className="font-mono text-mono-sm text-light-muted dark:text-dark-muted uppercase">Hyderabad District Media</div>
              <div className="font-data text-data-xl mt-1 tabular-nums text-light-primary dark:text-info-text">
                {isLoading ? '—' : overview?.metrics.hyderabadNewsArticlesCount ?? 0}
              </div>
              <div className="font-body text-body-sm text-light-muted dark:text-dark-muted mt-0.5">
                Distinct from Telangana state totals
              </div>
            </div>

            <div className="p-4 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border">
              <div className="font-mono text-mono-sm text-light-muted dark:text-dark-muted uppercase">Verified Incidents</div>
              <div className="font-data text-data-xl mt-1 tabular-nums text-verified-text">
                {isLoading ? '—' : overview?.metrics.verifiedIncidentsCount ?? 0}
              </div>
              <div className="font-body text-body-sm text-light-muted dark:text-dark-muted mt-0.5">
                Officer-confirmed records only
              </div>
            </div>

            <div className="p-4 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border">
              <div className="font-mono text-mono-sm text-light-muted dark:text-dark-muted uppercase">NCRB Official Rows</div>
              <div className="font-data text-data-xl mt-1 tabular-nums">
                {isLoading ? '—' : overview?.metrics.officialStatisticsCount ?? 0}
              </div>
              <div className="font-body text-body-sm text-light-muted dark:text-dark-muted mt-0.5">
                State &amp; Hyderabad city aggregates
              </div>
            </div>
          </div>
        </section>

        {/* Active Safety Advisories */}
        {(overview?.activeAlerts ?? []).length > 0 && (
          <section className="rounded-lg bg-critical/10 border border-critical/30 p-5 flex flex-col gap-3">
            <div className="flex items-center gap-2 font-headline text-headline-sm text-critical-text">
              <AlertTriangle className="w-5 h-5" />
              <span>Important Public Safety Advisories</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {overview!.activeAlerts.map((alert) => (
                <div key={alert.id} className="p-3 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
                  <div className="font-mono text-mono-sm text-critical-text">{alert.districtName} · {alert.riskLevel}</div>
                  <div className="font-label text-label-lg mt-0.5">{alert.title}</div>
                  <p className="font-body text-body-sm text-light-muted dark:text-dark-muted mt-1">{alert.explanation}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Official NCRB Statistics Snapshot */}
        <section className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-6 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-headline text-headline-md flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-light-primary dark:text-info-text" />
                <span>Official NCRB Crime Statistics (Source-Attributed)</span>
              </h2>
              <p className="font-body text-body-sm text-light-muted dark:text-dark-muted mt-0.5">
                Official National Crime Records Bureau aggregates. Telangana state figures and Hyderabad city figures are strictly separated.
              </p>
            </div>
            <span className="px-2 py-0.5 rounded-sm bg-verified/15 text-verified-text font-mono text-mono-sm">
              OFFICIAL NCRB AGGREGATE
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {ncrbHighlights.map((stat) => (
              <div key={stat.id} className="p-4 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-mono-sm text-light-primary dark:text-info-text">
                    {stat.districtName} · {stat.jurisdictionLevel}
                  </span>
                  <span className="font-mono text-mono-sm text-light-muted dark:text-dark-muted">
                    {stat.publicationYear}
                  </span>
                </div>
                <div className="font-label text-label-lg mt-1">{stat.categoryName}</div>
                <div className="font-data text-data-xl mt-1 tabular-nums">
                  {stat.reportedCount.toLocaleString('en-IN')}
                </div>
                <div className="font-mono text-mono-sm text-light-muted dark:text-dark-muted mt-1">
                  {stat.crimeRatePerLakh != null ? `Rate: ${stat.crimeRatePerLakh}/lakh` : ''}
                  {stat.chargesheetingRate != null ? ` · Chargesheeting: ${stat.chargesheetingRate}%` : ''}
                </div>
                <div className="font-mono text-mono-sm text-light-muted dark:text-dark-muted mt-0.5">
                  Source: {stat.sourceName} ({stat.originalDataset ?? 'NCRB'})
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Recent News & Emergency Quick Info */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-headline text-headline-md flex items-center gap-2">
                  <Newspaper className="w-5 h-5 text-secondary-accent" />
                  <span>Recent Telangana Safety &amp; Crime News</span>
                </h2>
                <p className="font-body text-body-sm text-light-muted dark:text-dark-muted">
                  Published regional media reports (unverified — not police-confirmed incidents).
                </p>
              </div>
              <Link
                to={user && isCitizen ? '/citizen/news' : '/public/news'}
                className="font-label text-label-md text-light-primary dark:text-info-text hover:underline"
              >
                View All News
              </Link>
            </div>

            <div className="divide-y divide-light-border dark:divide-dark-border">
              {(overview?.recentNews ?? []).map((n) => (
                <div key={n.id} className="py-3 flex flex-col gap-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-mono-sm">
                    <span className="text-light-primary dark:text-info-text">{n.sourceName}</span>
                    <span className="text-light-muted dark:text-dark-muted">{formatISTDate(n.publishedAt)}</span>
                  </div>
                  <a
                    href={n.url}
                    target="_blank"
                    rel="noreferrer"
                    className="font-label text-label-lg hover:text-light-primary inline-flex items-start gap-1.5"
                  >
                    <span>{n.title}</span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  </a>
                  <div className="flex flex-wrap items-center gap-2 font-mono text-mono-sm text-light-muted dark:text-dark-muted">
                    <span>{n.districtName || n.locality || 'Telangana (Statewide)'}</span>
                    <span>·</span>
                    <span>{n.categoryName || 'Public Safety'}</span>
                    <span>·</span>
                    <span className="px-1.5 py-0.5 rounded-sm bg-moderate/15 text-moderate">UNVERIFIED MEDIA REPORT</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-6 flex flex-col gap-4">
            <h2 className="font-headline text-headline-md">Hyderabad &amp; Telangana Emergency Assistance</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                { num: '112', label: 'National Emergency (ERSS)', note: 'Police, Fire & Medical' },
                { num: '100', label: 'Telangana Police', note: '24x7 Control Room' },
                { num: '1930', label: 'Cybercrime Helpline', note: 'cybercrime.gov.in' },
                { num: '181', label: 'Women Helpline', note: 'SHE Teams & Support' },
                { num: '1098', label: 'Childline India', note: 'Child Protection' },
                { num: '108', label: 'Emergency Ambulance', note: 'Medical Dispatch' },
              ].map((h) => (
                <div key={h.num} className="p-3 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border">
                  <div className="font-data text-headline-lg text-light-primary dark:text-info-text">{h.num}</div>
                  <div className="font-label text-label-md">{h.label}</div>
                  <div className="font-body text-body-sm text-light-muted dark:text-dark-muted">{h.note}</div>
                </div>
              ))}
            </div>
            <Link
              to={user && isCitizen ? '/citizen/resources' : '/public/resources'}
              className="mt-auto inline-flex items-center justify-center gap-2 px-4 py-2 rounded border border-light-border dark:border-dark-border bg-light-surface-secondary dark:bg-dark-surface-secondary font-label text-label-md hover:border-light-primary"
            >
              <span>View Full Safety Guidelines &amp; Official Portals</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
