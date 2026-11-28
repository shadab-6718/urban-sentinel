import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Play, ShieldAlert } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { formatISTDateTime, severityBadgeClass, statusBadgeClass } from '../lib/formatters';

interface EarlyWarning {
  id: string;
  alertCode: string;
  title: string;
  location: string;
  districtName: string;
  categoryName: string;
  riskScore: number;
  riskLevel: string;
  status: string;
  explanation: string;
  recommendedAction: string;
  supportingIncidentIds: string[];
  baselineCount: number;
  currentCount: number;
  percentageChange: number;
  confidence: number;
  detectedAt: string;
}

export function EarlyWarningCenter({ selectedDistrict }: { selectedDistrict: string }) {
  const { hasPerm } = useAuth();
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const { data: alerts, isLoading } = useQuery({
    queryKey: ['alerts', selectedDistrict],
    queryFn: async () =>
      (await api.get(`/alerts?district=${encodeURIComponent(selectedDistrict)}`)).data.data as EarlyWarning[],
  });

  const { data: riskAssessment } = useQuery({
    queryKey: ['risk-assessment', selectedDistrict],
    queryFn: async () =>
      (await api.get(`/alerts/risk-assessment?district=${encodeURIComponent(selectedDistrict)}`)).data.data,
  });

  const runEngineMutation = useMutation({
    mutationFn: async () => (await api.post('/alerts')).data.data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['alerts'] });
      queryClient.invalidateQueries({ queryKey: ['alerts-badge'] });
      queryClient.invalidateQueries({ queryKey: ['risk-assessment'] });
    },
  });

  const statusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) =>
      (await api.patch(`/alerts/${id}/status`, { status })).data.data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['alerts'] });
      queryClient.invalidateQueries({ queryKey: ['alerts-badge'] });
    },
  });

  const list = alerts ?? [];
  const active = list.find((w) => w.id === selectedId) ?? list[0] ?? null;

  return (
    <div className="flex flex-col gap-gutter-lg">
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg">Early Warning Center</h1>
          <p className="font-body text-body-md text-light-muted dark:text-dark-muted">
            {riskAssessment?.methodologyNote || 'Explainable threshold-based surge detection across Telangana.'}
          </p>
        </div>
        {hasPerm('alerts:create') && (
          <button
            type="button"
            onClick={() => runEngineMutation.mutate()}
            disabled={runEngineMutation.isPending}
            className="inline-flex items-center gap-2 px-3 py-2 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md"
          >
            <Play className="w-4 h-4" />
            <span>{runEngineMutation.isPending ? 'Evaluating...' : 'Run Intelligence Engine'}</span>
          </button>
        )}
      </div>

      {riskAssessment?.historicalContext && (
        <div className="rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-gutter-md flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-label text-label-md text-secondary-accent">
              {riskAssessment.historicalContext.title}
            </span>
            <span className="font-mono text-mono-sm text-moderate">
              {riskAssessment.historicalContext.originalAttribution} · {riskAssessment.historicalContext.sourceDate} · {riskAssessment.historicalContext.verificationState}
            </span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
            {riskAssessment.historicalContext.summary}
          </p>
          <div className="font-mono text-mono-sm text-light-muted dark:text-dark-muted">
            {riskAssessment.historicalContext.disclaimer}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
        {/* Left Signals List */}
        <div className="lg:col-span-5 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border flex flex-col">
          <div className="px-gutter-lg py-gutter-md border-b border-light-border dark:border-dark-border">
            <h2 className="font-headline text-headline-sm">Detected Risk Signals ({list.length})</h2>
          </div>
          <div className="divide-y divide-light-border dark:divide-dark-border max-h-[600px] overflow-y-auto">
            {isLoading ? (
              <div className="p-6 text-center text-light-muted dark:text-dark-muted">Calculating signals...</div>
            ) : (
              list.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => setSelectedId(w.id)}
                  className={`w-full text-left px-gutter-lg py-gutter-md hover:bg-light-surface-secondary dark:hover:bg-dark-surface-secondary ${
                    active?.id === w.id ? 'bg-light-primary/10 dark:bg-dark-primary/15' : ''
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-mono text-mono-sm text-secondary-accent">{w.alertCode}</span>
                    <span className={`px-1.5 py-0.5 rounded-sm border font-mono text-mono-sm ${statusBadgeClass(w.status)}`}>
                      {w.status}
                    </span>
                  </div>
                  <div className="font-label text-label-md">{w.title}</div>
                  <div className="flex items-center justify-between mt-1 font-mono text-mono-sm text-light-muted dark:text-dark-muted">
                    <span>Score: {w.riskScore}/100</span>
                    <span className="text-high-text">+{w.percentageChange}%</span>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Right Signal Detail */}
        <div className="lg:col-span-7 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-gutter-lg flex flex-col gap-gutter-md">
          {active ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-light-border dark:border-dark-border">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-mono text-mono-sm text-secondary-accent">{active.alertCode}</span>
                    <span className={`px-2 py-0.5 rounded-sm border font-mono text-mono-sm ${severityBadgeClass(active.riskLevel)}`}>
                      {active.riskLevel} · {active.riskScore}
                    </span>
                    <span className={`px-2 py-0.5 rounded-sm border font-mono text-mono-sm ${statusBadgeClass(active.status)}`}>
                      {active.status}
                    </span>
                  </div>
                  <h2 className="font-headline text-headline-md">{active.title}</h2>
                </div>
                {hasPerm('alerts:manage') && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => statusMutation.mutate({ id: active.id, status: 'ACKNOWLEDGED' })}
                      className="px-2.5 py-1 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border font-label text-label-sm"
                    >
                      Acknowledge
                    </button>
                    <button
                      type="button"
                      onClick={() => statusMutation.mutate({ id: active.id, status: 'RESOLVED' })}
                      className="px-2.5 py-1 rounded bg-verified/15 border border-verified/30 text-verified-text font-label text-label-sm"
                    >
                      Resolve
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-md">
                <div className="p-3 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary">
                  <div className="font-mono text-mono-sm text-light-muted dark:text-dark-muted">90d Weekly Baseline</div>
                  <div className="font-data text-headline-md mt-0.5">{active.baselineCount}</div>
                </div>
                <div className="p-3 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary">
                  <div className="font-mono text-mono-sm text-light-muted dark:text-dark-muted">Current 7d Count</div>
                  <div className="font-data text-headline-md mt-0.5">{active.currentCount}</div>
                </div>
                <div className="p-3 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary">
                  <div className="font-mono text-mono-sm text-light-muted dark:text-dark-muted">Surge Delta</div>
                  <div className="font-data text-headline-md text-high-text mt-0.5">+{active.percentageChange}%</div>
                </div>
                <div className="p-3 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary">
                  <div className="font-mono text-mono-sm text-light-muted dark:text-dark-muted">Data Confidence</div>
                  <div className="font-data text-headline-md mt-0.5">{Math.round(active.confidence * 100)}%</div>
                </div>
              </div>

              <div className="p-4 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border">
                <div className="font-label text-label-md mb-1 flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-high-text" />
                  <span>Explainable Assessment</span>
                </div>
                <p className="font-body text-body-md">{active.explanation}</p>
                <div className="mt-3 pt-3 border-t border-light-border dark:border-dark-border font-body text-body-sm text-light-muted dark:text-dark-muted">
                  <strong>Recommended Review Action:</strong> {active.recommendedAction}
                </div>
              </div>

              <div className="font-mono text-mono-sm text-light-muted dark:text-dark-muted">
                Supporting Incident IDs ({active.supportingIncidentIds.length}): {active.supportingIncidentIds.join(', ')}
                <div className="mt-1">Detected: {formatISTDateTime(active.detectedAt)}</div>
              </div>
            </>
          ) : (
            <div className="py-12 text-center text-light-muted dark:text-dark-muted">No active alerts for this filter.</div>
          )}
        </div>
      </div>
    </div>
  );
}
