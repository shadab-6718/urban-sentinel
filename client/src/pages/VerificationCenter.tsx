import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Flag, XCircle } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { formatISTDateTime, severityBadgeClass, statusBadgeClass } from '../lib/formatters';

interface QueueIncident {
  id: string;
  incidentCode: string;
  title: string;
  description: string;
  locality: string;
  districtName: string;
  incidentAt: string;
  sourceName: string;
  latitude: number;
  longitude: number;
  severity: string;
  verificationStatus: string;
}

export function VerificationCenter() {
  const { hasPerm } = useAuth();
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notes, setNotes] = useState('Cross-checked locality coordinates and source log.');

  const { data: queue, isLoading } = useQuery({
    queryKey: ['verification-queue'],
    queryFn: async () => (await api.get('/verification/queue')).data.data as QueueIncident[],
  });

  const { data: history } = useQuery({
    queryKey: ['verification-history'],
    queryFn: async () => (await api.get('/verification/history')).data.data,
  });

  const reviewMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: 'VERIFIED' | 'FLAGGED' | 'REJECTED' }) =>
      (
        await api.post(`/verification/${id}/review`, {
          status,
          notes,
          evidenceChecked: true,
          sourceValidated: status === 'VERIFIED',
        })
      ).data.data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['verification-queue'] });
      queryClient.invalidateQueries({ queryKey: ['verification-history'] });
      queryClient.invalidateQueries({ queryKey: ['incidents'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const list = queue ?? [];
  const active = list.find((i) => i.id === selectedId) ?? list[0] ?? null;

  return (
    <div className="flex flex-col gap-gutter-lg">
      <div>
        <h1 className="font-headline text-headline-lg">Verification Center</h1>
        <p className="font-body text-body-md text-light-muted dark:text-dark-muted">
          Review pending reports, inspect source provenance, and record auditable verification decisions.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
        <div className="lg:col-span-5 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
          <div className="px-gutter-lg py-gutter-md border-b border-light-border dark:border-dark-border flex items-center justify-between">
            <h2 className="font-headline text-headline-sm">Analyst Review Queue</h2>
            <span className="font-mono text-mono-sm text-moderate">{list.length} pending</span>
          </div>
          <div className="divide-y divide-light-border dark:divide-dark-border max-h-[560px] overflow-y-auto">
            {isLoading ? (
              <div className="p-6 text-center text-light-muted dark:text-dark-muted">Loading queue...</div>
            ) : (
              list.map((inc) => (
                <button
                  key={inc.id}
                  type="button"
                  onClick={() => setSelectedId(inc.id)}
                  className={`w-full text-left px-gutter-lg py-gutter-md hover:bg-light-surface-secondary dark:hover:bg-dark-surface-secondary ${
                    active?.id === inc.id ? 'bg-light-primary/10 dark:bg-dark-primary/15' : ''
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-mono text-mono-sm text-secondary-accent">{inc.incidentCode}</span>
                    <span className={`px-1.5 py-0.5 rounded-sm border font-mono text-mono-sm ${severityBadgeClass(inc.severity)}`}>
                      {inc.severity}
                    </span>
                  </div>
                  <div className="font-label text-label-md">{inc.title}</div>
                  <div className="font-mono text-mono-sm text-light-muted dark:text-dark-muted mt-0.5">
                    {inc.locality}, {inc.districtName}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-7 flex flex-col gap-gutter-lg">
          <div className="rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-gutter-lg flex flex-col gap-4">
            {active ? (
              <>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-mono-sm text-secondary-accent">{active.incidentCode}</span>
                  <span className={`px-2 py-0.5 rounded-sm border font-mono text-mono-sm ${statusBadgeClass(active.verificationStatus)}`}>
                    {active.verificationStatus}
                  </span>
                </div>
                <h2 className="font-headline text-headline-md">{active.title}</h2>
                <p className="font-body text-body-md">{active.description}</p>
                <div className="grid grid-cols-2 gap-2 p-3 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary font-mono text-mono-sm">
                  <div>Time: {formatISTDateTime(active.incidentAt)}</div>
                  <div>Source: {active.sourceName}</div>
                  <div>District: {active.districtName}</div>
                  <div>Coords: {active.latitude}, {active.longitude}</div>
                </div>

                {hasPerm('incidents:verify') ? (
                  <>
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Reviewer notes..."
                      className="px-3 py-2 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-md"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => reviewMutation.mutate({ id: active.id, status: 'VERIFIED' })}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-verified/15 border border-verified/30 text-verified-text font-label text-label-md"
                      >
                        <Check className="w-4 h-4" />
                        <span>Approve &amp; Verify</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => reviewMutation.mutate({ id: active.id, status: 'FLAGGED' })}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-high/15 border border-high/30 text-high-text font-label text-label-md"
                      >
                        <Flag className="w-4 h-4" />
                        <span>Flag for Follow-up</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => reviewMutation.mutate({ id: active.id, status: 'REJECTED' })}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-critical/15 border border-critical/30 text-critical-text font-label text-label-md"
                      >
                        <XCircle className="w-4 h-4" />
                        <span>Reject</span>
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="font-mono text-mono-sm text-light-muted dark:text-dark-muted">
                    Read-only mode: Verification actions require Verification Officer or Administrator role.
                  </div>
                )}
              </>
            ) : (
              <div className="py-10 text-center text-light-muted dark:text-dark-muted">Queue is empty.</div>
            )}
          </div>

          <div className="rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-gutter-lg">
            <h3 className="font-headline text-headline-sm mb-3">Recent Verification Audit Trail</h3>
            <div className="divide-y divide-light-border dark:divide-dark-border max-h-48 overflow-y-auto text-body-sm">
              {(history ?? []).slice(0, 8).map((v: { id: string; incidentId: string; reviewerName: string; newStatus: string; notes: string; createdAt: string }) => (
                <div key={v.id} className="py-2">
                  <div className="flex items-center justify-between font-mono text-mono-sm">
                    <span>{v.reviewerName} → {v.newStatus}</span>
                    <span className="text-light-muted dark:text-dark-muted">{formatISTDateTime(v.createdAt)}</span>
                  </div>
                  <div className="text-light-muted dark:text-dark-muted">{v.notes}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
