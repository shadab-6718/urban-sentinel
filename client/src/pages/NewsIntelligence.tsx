import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, RefreshCw, Search } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { formatISTDateTime } from '../lib/formatters';

interface NewsArticle {
  id: string;
  title: string;
  summary: string;
  url: string;
  sourceName: string;
  publishedAt: string;
  districtName?: string;
  locality?: string;
  categoryName?: string;
  relevanceScore: number;
  trustLevel: string;
  isCorroborated: boolean;
  isDemo: boolean;
}

export function NewsIntelligence({ selectedDistrict }: { selectedDistrict: string }) {
  const { hasPerm } = useAuth();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [district, setDistrict] = useState(selectedDistrict);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  const { data: articles, isLoading } = useQuery({
    queryKey: ['news', search, district],
    queryFn: async () =>
      (await api.get(`/news?search=${encodeURIComponent(search)}&district=${encodeURIComponent(district)}`)).data.data as NewsArticle[],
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
  });

  const corroborateMutation = useMutation({
    mutationFn: async (id: string) => (await api.post(`/news/${id}/corroborate`)).data.data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['news'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const list = articles ?? [];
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
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search headlines, localities, sources..."
            className="w-full pl-9 pr-3 py-1.5 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-md"
          />
        </div>
        <select
          value={district}
          onChange={(e) => setDistrict(e.target.value)}
          className="h-9 px-2 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-label-md"
        >
          <option value="ALL">All Telangana</option>
          <option value="Hyderabad">Hyderabad</option>
          <option value="Rangareddy">Rangareddy</option>
          <option value="Warangal">Warangal</option>
          <option value="Karimnagar">Karimnagar</option>
        </select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
        <div className="lg:col-span-5 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border flex flex-col">
          <div className="px-gutter-lg py-gutter-md border-b border-light-border dark:border-dark-border flex items-center justify-between">
            <h2 className="font-headline text-headline-sm">Regional Media &amp; Bulletin Feed</h2>
            <span className="font-mono text-mono-sm text-light-muted dark:text-dark-muted">{list.length} items</span>
          </div>
          <div className="divide-y divide-light-border dark:divide-dark-border max-h-[580px] overflow-y-auto">
            {isLoading ? (
              <div className="p-6 text-center text-light-muted dark:text-dark-muted">Loading news...</div>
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
                    {a.locality} · Relevance {Math.round(a.relevanceScore * 100)}%
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-7 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-gutter-lg flex flex-col gap-4">
          {active ? (
            <>
              <div className="flex items-center justify-between">
                <span className="font-mono text-mono-sm text-secondary-accent">{active.trustLevel}</span>
                <span className="font-mono text-mono-sm text-light-muted dark:text-dark-muted">
                  {formatISTDateTime(active.publishedAt)}
                </span>
              </div>
              <h2 className="font-headline text-headline-md">{active.title}</h2>
              <p className="font-body text-body-md">{active.summary}</p>
              <div className="grid grid-cols-3 gap-3 p-3 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary font-mono text-mono-sm">
                <div>District: {active.districtName || 'Telangana'}</div>
                <div>Category: {active.categoryName || 'General'}</div>
                <div>Relevance: {Math.round(active.relevanceScore * 100)}%</div>
              </div>
              {hasPerm('incidents:verify') && !active.isCorroborated && (
                <div>
                  <button
                    type="button"
                    onClick={() => corroborateMutation.mutate(active.id)}
                    className="inline-flex items-center gap-2 px-3 py-2 rounded bg-verified/15 border border-verified/30 text-verified-text font-label text-label-md"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Mark Corroborated by Analyst</span>
                  </button>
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
