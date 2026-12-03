import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, RefreshCw, Search } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { formatISTDate, formatISTDateTime } from '../lib/formatters';

interface NewsArticle {
  id: string;
  title: string;
  summary: string;
  url: string;
  sourceName: string;
  publishedAt: string;
  datePrecision?: string | null;
  districtName?: string;
  districtLabel?: string | null;
  locality?: string;
  categoryName?: string;
  relevanceScore: number;
  trustLevel: string;
  isCorroborated: boolean;
  isDemo: boolean;
}

interface CrimeEventCluster {
  id: string;
  firstPublishedAt: string;
  lastPublishedAt: string;
  datePrecision: string;
  categoryLabel: string;
  districtLabel?: string | null;
  geography?: string | null;
  locality?: string | null;
  sourceArticleCount: number;
  linkedArticleCount: number;
  sourcePublisherCount: number;
  publishers: string[];
  exampleUrl: string;
}

interface PageResult<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export function NewsIntelligence({ selectedDistrict }: { selectedDistrict: string }) {
  const { hasPerm } = useAuth();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [district, setDistrict] = useState(selectedDistrict);
  const [category, setCategory] = useState('ALL');
  const [geoScope, setGeoScope] = useState('ALL');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [articlePage, setArticlePage] = useState(1);
  const [eventPage, setEventPage] = useState(1);

  useEffect(() => {
    setDistrict(selectedDistrict);
    setArticlePage(1);
    setEventPage(1);
  }, [selectedDistrict]);

  const { data: metaOptions } = useQuery({
    queryKey: ['incident-options'],
    queryFn: async () => (await api.get('/incidents/meta/options')).data.data as {
      districts?: Array<{ id: string; name: string }>;
      categories?: Array<{ id: string; name: string }>;
    },
  });
  const districtOptions = Array.isArray(metaOptions?.districts) ? metaOptions.districts : [];
  const categoryOptions = Array.isArray(metaOptions?.categories) ? metaOptions.categories : [];

  const {
    data: articles,
    isLoading,
    isError: articlesError,
  } = useQuery({
    queryKey: ['news', search, district, category, geoScope, articlePage],
    queryFn: async () => {
      const params = new URLSearchParams({
        search,
        district,
        category,
        geoScope,
        page: String(articlePage),
        limit: '50',
      });
      const response = (await api.get(`/news?${params.toString()}`)).data;
      return {
        items: response.data as NewsArticle[],
        page: response.meta.page as number,
        limit: response.meta.limit as number,
        total: response.meta.total as number,
        totalPages: response.meta.totalPages as number,
      } satisfies PageResult<NewsArticle>;
    },
  });

  const {
    data: events,
    isLoading: eventsLoading,
    isError: eventsError,
  } = useQuery({
    queryKey: ['news-events', district, eventPage],
    queryFn: async () => {
      const response = (await api.get(
        `/news/events?district=${encodeURIComponent(district)}&page=${eventPage}&limit=50`
      )).data;
      return {
        items: response.data as CrimeEventCluster[],
        page: response.meta.page as number,
        limit: response.meta.limit as number,
        total: response.meta.total as number,
        totalPages: response.meta.totalPages as number,
      } satisfies PageResult<CrimeEventCluster>;
    },
  });

  const syncMutation = useMutation({
    mutationFn: async () => (await api.post('/news/sync')).data.data,
    onSuccess: (res) => {
      setSyncMessage(
        `${res.provider}: ${res.insertedCount} new articles synced, ${res.createdIncidentsCount ?? 0} theft/crime incidents queued. ${res.note}`
      );
      queryClient.invalidateQueries({ queryKey: ['news'] });
      queryClient.invalidateQueries({ queryKey: ['incidents'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['geo-incidents'] });
      queryClient.invalidateQueries({ queryKey: ['verification-queue'] });
    },
    onError: () => setSyncMessage('News synchronization failed. Check service status and retry.'),
  });

  const corroborateMutation = useMutation({
    mutationFn: async (id: string) => (await api.post(`/news/${id}/corroborate`)).data.data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['news'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const list = articles?.items ?? [];
  const eventList = events?.items ?? [];
  const active = list.find((a) => a.id === selectedId) ?? list[0] ?? null;

  return (
    <div className="flex flex-col gap-gutter-lg">
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg">News Intelligence</h1>
          <p className="font-body text-body-md text-light-muted dark:text-dark-muted">
            Public safety media &amp; bulletin feed. Articles remain unverified until manually corroborated.
          </p>
        </div>
        {hasPerm('news:sync') && (
          <button
            type="button"
            onClick={() => syncMutation.mutate()}
            disabled={syncMutation.isPending}
            className="inline-flex items-center gap-2 px-3 py-2 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md"
          >
            <RefreshCw className={`w-4 h-4 ${syncMutation.isPending ? 'animate-spin' : ''}`} />
            <span>Sync News Feeds</span>
          </button>
        )}
      </div>

      {syncMessage && (
        <div className="p-3 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border font-mono text-mono-sm text-secondary-accent">
          {syncMessage}
        </div>
      )}

      <div className="rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-gutter-md flex flex-wrap gap-gutter-sm">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-light-muted dark:text-dark-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setArticlePage(1);
            }}
            placeholder="Search headlines, localities, sources..."
            className="w-full pl-9 pr-3 py-1.5 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-md"
          />
        </div>
        <select
          value={district}
          onChange={(e) => {
            setDistrict(e.target.value);
            setArticlePage(1);
            setEventPage(1);
          }}
          className="h-9 px-2 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-label-md"
        >
          <option value="ALL">All Telangana</option>
          {districtOptions.map((d) => (
            <option key={d.id} value={d.name}>
              {d.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter News Category"
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setArticlePage(1);
          }}
          className="h-9 px-2 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-label-md"
        >
          <option value="ALL">All Categories</option>
          {categoryOptions.map((c) => (
            <option key={c.id} value={c.name}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter News Scope"
          value={geoScope}
          onChange={(e) => {
            setGeoScope(e.target.value);
            setArticlePage(1);
          }}
          className="h-9 px-2 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-label-md"
        >
          <option value="ALL">All Geographic Scopes</option>
          <option value="HYDERABAD_DISTRICT">Hyderabad District</option>
          <option value="HYDERABAD_METRO">Hyderabad Metro</option>
          <option value="TELANGANA_DISTRICT">Other Telangana Districts</option>
          <option value="TELANGANA_UNRESOLVED">Telangana Unresolved</option>
        </select>
      </div>

      <section className="rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-gutter-lg">
        <div className="mb-3">
          <h2 className="font-headline text-headline-sm">Distinct News Event Clusters</h2>
          <p className="font-body text-body-sm text-light-muted dark:text-dark-muted">
            Grouped reporting coverage only; these clusters are not police-confirmed incidents. Dates show article publication coverage, not incident dates.
          </p>
        </div>
        {eventsLoading ? (
          <div className="py-4 text-light-muted dark:text-dark-muted">Loading event clusters...</div>
        ) : eventsError ? (
          <div role="alert" className="py-4 text-critical-text">
            Event clusters could not be loaded. Check the API connection and retry.
          </div>
        ) : eventList.length === 0 ? (
          <div className="py-4 text-light-muted dark:text-dark-muted">No imported event clusters match this geography.</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {eventList.map((event) => {
              const formatDate = event.datePrecision === 'DATE' ? formatISTDate : formatISTDateTime;
              return (
                <article key={event.id} className="rounded border border-light-border dark:border-dark-border p-3">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-label text-label-md">{event.categoryLabel}</h3>
                    <a
                      href={event.exampleUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="font-mono text-mono-sm text-secondary-accent underline"
                    >
                      Example source
                    </a>
                  </div>
                  <div className="font-mono text-mono-sm text-light-muted dark:text-dark-muted mt-1">
                    Publication range: {formatDate(event.firstPublishedAt)} – {formatDate(event.lastPublishedAt)}
                  </div>
                  <div className="font-mono text-mono-sm mt-2">
                    Geography: {event.districtLabel || event.locality || event.geography || 'Unresolved'}
                    {' · '}Source articles: {event.sourceArticleCount} ({event.linkedArticleCount} linked)
                    {' · '}Publishers: {event.sourcePublisherCount}
                  </div>
                </article>
              );
            })}
          </div>
        )}
        {!eventsLoading && !eventsError && (events?.totalPages ?? 0) > 1 && (
          <div className="mt-4 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setEventPage((page) => Math.max(1, page - 1))}
              disabled={eventPage <= 1}
              className="rounded border border-light-border dark:border-dark-border px-3 py-1 disabled:opacity-50"
            >
              Previous events
            </button>
            <span className="font-mono text-mono-sm">Page {eventPage} of {events?.totalPages}</span>
            <button
              type="button"
              onClick={() => setEventPage((page) => Math.min(events?.totalPages ?? page, page + 1))}
              disabled={eventPage >= (events?.totalPages ?? 0)}
              className="rounded border border-light-border dark:border-dark-border px-3 py-1 disabled:opacity-50"
            >
              Next events
            </button>
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
        <div className="lg:col-span-5 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border flex flex-col">
          <div className="px-gutter-lg py-gutter-md border-b border-light-border dark:border-dark-border flex items-center justify-between">
            <h2 className="font-headline text-headline-sm">Regional Media &amp; Bulletin Feed</h2>
            <span className="font-mono text-mono-sm text-light-muted dark:text-dark-muted">
              {articles?.total ?? list.length} items
            </span>
          </div>
          <div className="divide-y divide-light-border dark:divide-dark-border max-h-[580px] overflow-y-auto">
            {isLoading ? (
              <div className="p-6 text-center text-light-muted dark:text-dark-muted">Loading news...</div>
            ) : articlesError ? (
              <div role="alert" className="p-6 text-center text-critical-text">
                News could not be loaded. Check the API connection and retry.
              </div>
            ) : list.length === 0 ? (
              <div className="p-6 text-center text-light-muted dark:text-dark-muted">
                No news reports match these filters.
              </div>
            ) : (
              list.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setSelectedId(a.id)}
                  className={`w-full text-left px-gutter-lg py-gutter-md hover:bg-light-surface-secondary dark:hover:bg-dark-surface-secondary ${
                    active?.id === a.id ? 'bg-light-primary/10 dark:bg-dark-primary/15' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="font-mono text-mono-sm text-secondary-accent">{a.sourceName}</span>
                    {a.isCorroborated && (
                      <span className="px-1.5 py-0.5 rounded-sm bg-verified/15 text-verified-text font-mono text-mono-sm">
                        CORROBORATED
                      </span>
                    )}
                  </div>
                  <div className="font-label text-label-md line-clamp-2">{a.title}</div>
                  <div className="font-mono text-mono-sm text-light-muted dark:text-dark-muted mt-1">
                    {a.locality || a.districtName || a.districtLabel || 'Geography unresolved'} · Relevance {Math.round(a.relevanceScore * 100)}%
                  </div>
                </button>
              ))
            )}
          </div>
          {!isLoading && !articlesError && (articles?.totalPages ?? 0) > 1 && (
            <div className="flex items-center justify-between gap-2 border-t border-light-border dark:border-dark-border px-gutter-lg py-gutter-md">
              <button
                type="button"
                onClick={() => setArticlePage((page) => Math.max(1, page - 1))}
                disabled={articlePage <= 1}
                className="rounded border border-light-border dark:border-dark-border px-3 py-1 disabled:opacity-50"
              >
                Previous
              </button>
              <span className="font-mono text-mono-sm">Page {articlePage} of {articles?.totalPages}</span>
              <button
                type="button"
                onClick={() => setArticlePage((page) => Math.min(articles?.totalPages ?? page, page + 1))}
                disabled={articlePage >= (articles?.totalPages ?? 0)}
                className="rounded border border-light-border dark:border-dark-border px-3 py-1 disabled:opacity-50"
              >
                Next
              </button>
            </div>
          )}
        </div>

        <div className="lg:col-span-7 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-gutter-lg flex flex-col gap-4">
          {active ? (
            <>
              <div className="flex items-center justify-between">
                <span className="font-mono text-mono-sm text-secondary-accent">{active.trustLevel}</span>
                <span className="font-mono text-mono-sm text-light-muted dark:text-dark-muted">
                  {active.datePrecision === 'DATE'
                    ? formatISTDate(active.publishedAt)
                    : formatISTDateTime(active.publishedAt)}
                </span>
              </div>
              <h2 className="font-headline text-headline-md">{active.title}</h2>
              <p className="font-body text-body-md">{active.summary}</p>
              <a href={active.url} target="_blank" rel="noreferrer" className="font-label text-label-md text-secondary-accent underline">
                Open original report
              </a>
              <div className="grid grid-cols-3 gap-3 p-3 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary font-mono text-mono-sm">
                <div>District: {active.districtName || 'Unresolved'}</div>
                <div>Category: {active.categoryName || 'Unclassified'}</div>
                <div>Relevance: {Math.round(active.relevanceScore * 100)}%</div>
              </div>
              {active.districtLabel && !active.districtName && (
                <div className="font-mono text-mono-sm text-light-muted dark:text-dark-muted">
                  Unmapped source geography label: {active.districtLabel}
                </div>
              )}
              {hasPerm('incidents:verify') && !active.isCorroborated && (
                <div>
                  <button
                    type="button"
                    onClick={() => corroborateMutation.mutate(active.id)}
                    disabled={corroborateMutation.isPending}
                    className="inline-flex items-center gap-2 px-3 py-2 rounded bg-verified/15 border border-verified/30 text-verified-text font-label text-label-md"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{corroborateMutation.isPending ? 'Saving...' : 'Mark Corroborated by Analyst'}</span>
                  </button>
                  {corroborateMutation.isError && (
                    <p role="alert" className="mt-2 text-critical-text text-body-sm">
                      Corroboration could not be saved. Please retry.
                    </p>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="py-12 text-center text-light-muted dark:text-dark-muted">Select an article to inspect.</div>
          )}
        </div>
      </div>
    </div>
  );
}
