import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, CheckCircle2, ClipboardCheck, Eye, Search, XCircle } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { formatISTDateTime } from '../lib/formatters';

interface AdminCitizenReport {
  id: string;
  reportCode: string;
  reporterName: string;
  reporterEmail: string;
  categoryName: string;
  title: string;
  description: string;
  incidentAt: string;
  districtName?: string | null;
  locality: string;
  latitude?: number | null;
  longitude?: number | null;
  contactPhone?: string | null;
  contactEmail?: string | null;
  evidenceFiles?: Array<{ fileName: string; fileType: string; sizeBytes?: number; dataUrl?: string }>;
  status: 'SUBMITTED' | 'UNDER_REVIEW' | 'VERIFIED' | 'REJECTED' | 'RESOLVED';
  adminNotes?: string | null;
  reviewedByName?: string | null;
  reviewedAt?: string | null;
  duplicateOf?: { id: string; reportCode: string; title: string } | null;
  promotedIncidentId?: string | null;
  reviews?: Array<{ id: string; previousStatus: string; newStatus: string; notes: string; reviewerName: string; createdAt: string }>;
  potentialDuplicates?: Array<{ id: string; reportCode: string; title: string; locality: string; status: string; incidentAt: string }>;
  createdAt: string;
}

function statusPill(status: string): string {
  switch (status) {
    case 'VERIFIED':
    case 'RESOLVED':
      return 'bg-verified/15 text-verified-text border-verified/30';
    case 'UNDER_REVIEW':
      return 'bg-light-primary/15 text-light-primary dark:text-info-text border-light-primary/30';
    case 'REJECTED':
      return 'bg-critical/15 text-critical-text border-critical/30';
    default:
      return 'bg-moderate/15 text-moderate border-moderate/30';
  }
}

export function AdminCitizenReportsPage({ selectedDistrict }: { selectedDistrict: string }) {
  const { hasPerm } = useAuth();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState('ALL');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [duplicateOfId, setDuplicateOfId] = useState('');
  const [promoteToIncident, setPromoteToIncident] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);

  const { data: listResp, isLoading } = useQuery({
    queryKey: ['admin-citizen-reports', status, selectedDistrict, search],
    queryFn: async () => {
      const params = new URLSearchParams({ status, district: selectedDistrict, limit: '50' });
      if (search.trim()) params.set('search', search.trim());
      return (await api.get(`/admin/citizen-reports?${params.toString()}`)).data;
    },
  });

  const reports: AdminCitizenReport[] = listResp?.data ?? [];
  const countsByStatus: Record<string, number> = listResp?.meta?.countsByStatus ?? {};
  const activeId = selectedId ?? reports[0]?.id ?? null;

  const { data: detail } = useQuery({
    queryKey: ['admin-citizen-report-detail', activeId],
    enabled: Boolean(activeId),
    queryFn: async () => (await api.get(`/admin/citizen-reports/${activeId}`)).data.data as AdminCitizenReport,
  });

  const reviewMutation = useMutation({
    mutationFn: async (targetStatus: 'UNDER_REVIEW' | 'VERIFIED' | 'REJECTED' | 'RESOLVED') => {
      if (notes.trim().length < 3) {
        throw new Error('Please enter at least 3 characters of review notes.');
      }
      return (
        await api.patch(`/admin/citizen-reports/${activeId}/review`, {
          status: targetStatus,
          notes: notes.trim(),
          duplicateOfId: duplicateOfId || null,
          promoteToIncident: targetStatus === 'VERIFIED' ? promoteToIncident : false,
        })
      ).data.data;
    },
    onSuccess: (res) => {
      setReviewError(null);
      setFeedback(`Updated ${res.reportCode} to ${res.status}${res.promotedIncidentId ? ' and promoted to verified Incident.' : '.'}`);
      setNotes('');
      setDuplicateOfId('');
      setPromoteToIncident(false);
      queryClient.invalidateQueries({ queryKey: ['admin-citizen-reports'] });
      queryClient.invalidateQueries({ queryKey: ['admin-citizen-report-detail', activeId] });
      queryClient.invalidateQueries({ queryKey: ['incidents'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err: unknown) => {
      const apiMsg = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      setReviewError(apiMsg || (err instanceof Error ? err.message : 'Review update failed.'));
    },
  });

  return (
    <div className="flex flex-col gap-gutter-lg">
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg flex items-center gap-2">
            <ClipboardCheck className="w-6 h-6 text-light-primary dark:text-info-text" />
            <span>Citizen Incident Reports · Moderation Queue</span>
          </h1>
          <p className="font-body text-body-md text-light-muted dark:text-dark-muted">
            Review citizen-submitted reports, flag potential duplicates, update review statuses, and optionally promote verified reports into official incidents.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-mono-sm">
          <span className="px-2.5 py-1 rounded bg-moderate/15 text-moderate">Submitted: {countsByStatus.SUBMITTED ?? 0}</span>
          <span className="px-2.5 py-1 rounded bg-light-primary/15 text-light-primary dark:text-info-text">Under Review: {countsByStatus.UNDER_REVIEW ?? 0}</span>
          <span className="px-2.5 py-1 rounded bg-verified/15 text-verified-text">Verified: {countsByStatus.VERIFIED ?? 0}</span>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-gutter-md flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-light-muted dark:text-dark-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search report code, title, locality..."
            className="w-full pl-9 pr-3 py-1.5 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-md"
          />
        </div>
        <select
          aria-label="Filter Citizen Reports by Status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="h-9 px-3 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-label-md"
        >
          <option value="ALL">All Statuses</option>
          <option value="SUBMITTED">Submitted</option>
          <option value="UNDER_REVIEW">Under Review</option>
          <option value="VERIFIED">Verified</option>
          <option value="REJECTED">Rejected</option>
          <option value="RESOLVED">Resolved</option>
        </select>
      </div>

      {feedback && (
        <div role="status" className="p-3 rounded bg-verified/15 border border-verified/30 text-verified-text font-body text-body-sm">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
        {/* Queue */}
        <div className="lg:col-span-5 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border overflow-hidden">
          <div className="px-gutter-lg py-gutter-md border-b border-light-border dark:border-dark-border flex items-center justify-between">
            <h2 className="font-headline text-headline-sm">Incoming Citizen Reports</h2>
            <span className="font-mono text-mono-sm text-light-muted dark:text-dark-muted">{reports.length} listed</span>
          </div>
          <div className="divide-y divide-light-border dark:divide-dark-border max-h-[600px] overflow-y-auto">
            {isLoading ? (
              <div className="p-6 text-center text-light-muted dark:text-dark-muted">Loading reports...</div>
            ) : reports.length === 0 ? (
              <div className="p-6 text-center text-light-muted dark:text-dark-muted">No citizen reports match this filter.</div>
            ) : (
              reports.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(r.id);
                    setFeedback(null);
                    setReviewError(null);
                    setNotes('');
                    setDuplicateOfId('');
                    setPromoteToIncident(false);
                  }}
                  className={`w-full text-left px-gutter-lg py-gutter-md hover:bg-light-surface-secondary dark:hover:bg-dark-surface-secondary ${
                    activeId === r.id ? 'bg-light-primary/10 dark:bg-dark-primary/15' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="font-mono text-mono-sm text-secondary-accent">{r.reportCode}</span>
                    <span className={`px-1.5 py-0.5 rounded-sm border font-mono text-mono-sm ${statusPill(r.status)}`}>
                      {r.status}
                    </span>
                  </div>
                  <div className="font-label text-label-md">{r.title}</div>
                  <div className="font-mono text-mono-sm text-light-muted dark:text-dark-muted mt-0.5">
                    {r.categoryName} · {r.locality}{r.districtName ? `, ${r.districtName}` : ''} · {r.reporterName}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Review Detail */}
        <div className="lg:col-span-7 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-gutter-lg flex flex-col gap-4">
          {detail ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-light-border dark:border-dark-border">
                <div>
                  <div className="font-mono text-mono-sm text-secondary-accent">{detail.reportCode}</div>
                  <h2 className="font-headline text-headline-md mt-0.5">{detail.title}</h2>
                </div>
                <span className={`px-2 py-0.5 rounded-sm border font-mono text-mono-sm ${statusPill(detail.status)}`}>
                  {detail.status}
                </span>
              </div>

              <p className="font-body text-body-md">{detail.description}</p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-3 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary font-mono text-mono-sm">
                <div>Reporter: {detail.reporterName} ({detail.reporterEmail})</div>
                <div>Phone: {detail.contactPhone || 'Not provided'}</div>
                <div>Category: {detail.categoryName}</div>
                <div>District: {detail.districtName || 'Unspecified'}</div>
                <div>Locality: {detail.locality}</div>
                <div>Incident Time: {formatISTDateTime(detail.incidentAt)}</div>
                <div>Coordinates: {detail.latitude ?? '—'}, {detail.longitude ?? '—'}</div>
                <div>Promoted Incident: {detail.promotedIncidentId || 'None'}</div>
              </div>

              {detail.evidenceFiles && detail.evidenceFiles.length > 0 && (
                <div>
                  <div className="font-label text-label-sm uppercase text-light-muted dark:text-dark-muted mb-1">
                    Supporting Attachments
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {detail.evidenceFiles.map((f, i) => (
                      <div key={i} className="px-2.5 py-1 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border font-mono text-mono-sm">
                        {f.fileName} ({f.fileType})
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Potential Duplicates */}
              {(detail.potentialDuplicates ?? []).length > 0 && (
                <div className="p-3 rounded bg-moderate/10 border border-moderate/30">
                  <div className="font-label text-label-md text-moderate mb-1">
                    Potential Duplicate Citizen Submissions Detected
                  </div>
                  <select
                    aria-label="Link Duplicate Report"
                    value={duplicateOfId}
                    onChange={(e) => setDuplicateOfId(e.target.value)}
                    className="w-full h-9 px-2 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-body-sm"
                  >
                    <option value="">No duplicate link</option>
                    {detail.potentialDuplicates!.map((dup) => (
                      <option key={dup.id} value={dup.id}>
                        {dup.reportCode} — {dup.title} ({dup.locality}, {dup.status})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {hasPerm('citizen_reports:manage') && (
                <div className="border-t border-light-border dark:border-dark-border pt-3 flex flex-col gap-3">
                  <label className="font-label text-label-md">Administrator Review Notes *</label>
                  {reviewError && (
                    <div role="alert" className="p-2.5 rounded bg-critical/15 border border-critical/30 text-critical-text text-body-sm">
                      {reviewError}
                    </div>
                  )}
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Enter verification findings or response message visible to the citizen..."
                    className="p-2.5 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-md"
                  />

                  {detail.districtName && !detail.promotedIncidentId && (
                    <label className="inline-flex items-center gap-2 font-body text-body-sm cursor-pointer">
                      <input
                        type="checkbox"
                        checked={promoteToIncident}
                        onChange={(e) => setPromoteToIncident(e.target.checked)}
                      />
                      <span>When verifying, also promote into an officially verified Telangana Incident record</span>
                    </label>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={reviewMutation.isPending}
                      onClick={() => reviewMutation.mutate('UNDER_REVIEW')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-light-primary/15 border border-light-primary/30 text-light-primary dark:text-info-text font-label text-label-md"
                    >
                      <Eye className="w-4 h-4" />
                      <span>Mark Under Review</span>
                    </button>
                    <button
                      type="button"
                      disabled={reviewMutation.isPending}
                      onClick={() => reviewMutation.mutate('VERIFIED')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-verified/15 border border-verified/30 text-verified-text font-label text-label-md"
                    >
                      <Check className="w-4 h-4" />
                      <span>Verify</span>
                    </button>
                    <button
                      type="button"
                      disabled={reviewMutation.isPending}
                      onClick={() => reviewMutation.mutate('RESOLVED')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-verified/15 border border-verified/30 text-verified-text font-label text-label-md"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Resolve</span>
                    </button>
                    <button
                      type="button"
                      disabled={reviewMutation.isPending}
                      onClick={() => reviewMutation.mutate('REJECTED')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-critical/15 border border-critical/30 text-critical-text font-label text-label-md"
                    >
                      <XCircle className="w-4 h-4" />
                      <span>Reject</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Audit Trail */}
              <div className="border-t border-light-border dark:border-dark-border pt-3">
                <div className="font-headline text-headline-sm mb-2">Review Audit History</div>
                {(detail.reviews ?? []).length === 0 ? (
                  <p className="font-body text-body-sm text-light-muted dark:text-dark-muted">No review actions recorded yet.</p>
                ) : (
                  <div className="space-y-2 max-h-40 overflow-y-auto">
                    {detail.reviews!.map((rev) => (
                      <div key={rev.id} className="p-2 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary text-body-sm">
                        <div className="flex items-center justify-between font-mono text-mono-sm">
                          <span>{rev.reviewerName}: {rev.previousStatus} → {rev.newStatus}</span>
                          <span className="text-light-muted dark:text-dark-muted">{formatISTDateTime(rev.createdAt)}</span>
                        </div>
                        <div className="mt-0.5 text-light-muted dark:text-dark-muted">{rev.notes}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="py-12 text-center text-light-muted dark:text-dark-muted">
              Select a citizen report from the queue to inspect and moderate.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
