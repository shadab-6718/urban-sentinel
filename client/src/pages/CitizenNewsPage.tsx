import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink, Search } from 'lucide-react';
import { api } from '../lib/api';
import { formatISTDate } from '../lib/formatters';

interface NewsItem {
  id: string;
  title: string;
  summary: string;
  url: string;
  sourceName: string;
  publishedAt: string;
  districtName?: string | null;
  districtLabel?: string | null;
  locality?: string | null;
  categoryName?: string | null;
  geoScope?: string | null;
  isCorroborated: boolean;
}

export function CitizenNewsPage() {
  const [search, setSearch] = useState('');
  const [district, setDistrict] = useState('ALL');
  const [category, setCategory] = useState('ALL');
  const [geoScope, setGeoScope] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);

  const { data: options } = useQuery({
    queryKey: ['public-options'],
    queryFn: async () => (await api.get('/public/options')).data.data as {
      districts: Array<{ id: string; name: string }>;
      categories: Array<{ id: string; name: string }>;
    },
  });

  const { data, isLoading, isError } = useQuery({
    queryKey: ['public-news', search, district, category, geoScope, fromDate, toDate, page],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (search.trim()) params.set('search', search.trim());
      if (district !== 'ALL') params.set('district', district);
      if (category !== 'ALL') params.set('category', category);
      if (geoScope !== 'ALL') params.set('geoScope', geoScope);
      if (fromDate) params.set('from', fromDate);
      if (toDate) params.set('to', toDate);
      return (await api.get(`/public/news?${params.toString()}`)).data;
    },
  });

  const items: NewsItem[] = data?.data ?? [];
  const meta = data?.meta ?? { page: 1, totalPages: 1, total: 0 };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-headline text-headline-lg">Telangana Safety News &amp; Updates</h1>
          <p className="font-body text-body-md text-light-muted dark:text-dark-muted">
            Public regional crime media reports with source attribution and publication dates. News reports are unverified media coverage, not police-confirmed incidents.
          </p>
        </div>
        <span className="font-mono text-mono-sm px-3 py-1.5 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
          {meta.total} articles
        </span>
      </div>

      {/* Filters */}
      <div className="rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-light-muted dark:text-dark-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search headlines, locations, publisher..."
            className="w-full pl-9 pr-3 py-1.5 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-md"
          />
        </div>

        <select
          aria-label="District"
          value={district}
          onChange={(e) => {
            setDistrict(e.target.value);
            setPage(1);
          }}
          className="h-9 px-2.5 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-label-md"
        >
          <option value="ALL">All Telangana Districts</option>
          {(options?.districts ?? []).map((d) => (
            <option key={d.id} value={d.name}>
              {d.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Category"
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setPage(1);
          }}
          className="h-9 px-2.5 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-label-md"
        >
          <option value="ALL">All Categories</option>
          {(options?.categories ?? []).map((c) => (
            <option key={c.id} value={c.name}>
              {c.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Geographic Scope"
          value={geoScope}
          onChange={(e) => {
            setGeoScope(e.target.value);
            setPage(1);
          }}
          className="h-9 px-2.5 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-label-md"
        >
          <option value="ALL">All Geographic Scopes</option>
          <option value="HYDERABAD_DISTRICT">Hyderabad District Only</option>
          <option value="HYDERABAD_METRO">Hyderabad Metro (Rangareddy/Medchal/Cyberabad)</option>
          <option value="TELANGANA_DISTRICT">Other Telangana Districts</option>
          <option value="TELANGANA_UNRESOLVED">Telangana Statewide / Unresolved</option>
        </select>

        <input
          type="date"
          aria-label="Published From Date"
          value={fromDate}
          onChange={(e) => {
            setFromDate(e.target.value);
            setPage(1);
          }}
          className="h-9 px-2.5 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-sm"
        />

        <input
          type="date"
          aria-label="Published To Date"
          value={toDate}
          onChange={(e) => {
            setToDate(e.target.value);
            setPage(1);
          }}
          className="h-9 px-2.5 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-sm"
        />
      </div>

      {/* News List */}
      <div className="rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border divide-y divide-light-border dark:divide-dark-border">
        {isLoading ? (
          <div className="p-8 text-center text-light-muted dark:text-dark-muted">Loading news updates...</div>
        ) : isError ? (
          <div role="alert" className="p-8 text-center text-critical-text">Failed to load news updates.</div>
        ) : items.length === 0 ? (
          <div className="p-8 text-center text-light-muted dark:text-dark-muted">No news articles match your current filters.</div>
        ) : (
          items.map((n) => (
            <article key={n.id} className="p-4 flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-mono-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-light-primary dark:text-info-text font-medium">{n.sourceName}</span>
                  <span>·</span>
                  <span>{formatISTDate(n.publishedAt)}</span>
                  <span>·</span>
                  <span>{n.districtName || n.locality || 'Telangana (Unresolved District)'}</span>
                </div>
                <span className={`px-2 py-0.5 rounded-sm font-mono text-mono-sm ${n.isCorroborated ? 'bg-verified/15 text-verified-text' : 'bg-moderate/15 text-moderate'}`}>
                  {n.isCorroborated ? 'CORROBORATED MEDIA' : 'UNVERIFIED MEDIA REPORT'}
                </span>
              </div>

              <a
                href={n.url}
                target="_blank"
                rel="noreferrer"
                className="font-headline text-headline-sm hover:text-light-primary inline-flex items-start gap-1.5"
              >
                <span>{n.title}</span>
                <ExternalLink className="w-4 h-4 shrink-0 mt-0.5" />
              </a>

              {n.summary && (
                <p className="font-body text-body-md text-light-muted dark:text-dark-muted">{n.summary}</p>
              )}

              <div className="flex flex-wrap items-center gap-2 font-mono text-mono-sm text-light-muted dark:text-dark-muted pt-1">
                <span>Category: {n.categoryName || 'General'}</span>
                {n.geoScope && <span>· Scope: {n.geoScope.replace(/_/g, ' ')}</span>}
              </div>
            </article>
          ))
        )}
      </div>

      {/* Pagination */}
      {meta.totalPages > 1 && (
        <div className="flex items-center justify-between">
          <span className="font-mono text-mono-sm text-light-muted dark:text-dark-muted">
            Page {meta.page} of {meta.totalPages} ({meta.total} total)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 rounded border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= meta.totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1.5 rounded border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
