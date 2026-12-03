import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ClipboardList, FilePlus2, X } from 'lucide-react';
import { api } from '../lib/api';
import { formatISTDateTime } from '../lib/formatters';

interface CitizenReportItem {
  id: string;
  reportCode: string;
  categoryName: string;
  title: string;
  description: string;
  incidentAt: string;
  districtName?: string | null;
  locality: string;
  status: 'SUBMITTED' | 'UNDER_REVIEW' | 'VERIFIED' | 'REJECTED' | 'RESOLVED';
  adminNotes?: string | null;
  reviewedAt?: string | null;
  evidenceFiles?: Array<{ fileName: string; fileType: string }>;
  reviews?: Array<{
    id: string;
    previousStatus: string;
    newStatus: string;
    notes: string;
    reviewerRole: string;
    createdAt: string;
  }>;
  createdAt: string;
}

function reportStatusBadge(status: string): string {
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

export function CitizenMyReportsPage() {
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['citizen-reports', statusFilter],
    queryFn: async () => (await api.get(`/citizen/reports?status=${encodeURIComponent(statusFilter)}`)).data,
  });

  const { data: detail } = useQuery({
    queryKey: ['citizen-report-detail', selectedId],
    enabled: Boolean(selectedId),
    queryFn: async () => (await api.get(`/citizen/reports/${selectedId}`)).data.data as CitizenReportItem,
  });

  const reports: CitizenReportItem[] = data?.data ?? [];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-lg flex items-center gap-2">
            <ClipboardList className="w-6 h-6 text-light-primary" />
            <span>My Submitted Reports</span>
          </h1>
          <p className="font-body text-body-md text-light-muted dark:text-dark-muted">
            Private view of your submitted incident reports, status updates, and administrator responses.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Filter by Status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 px-3 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-label-md"
          >
            <option value="ALL">All Statuses</option>
            <option value="SUBMITTED">Submitted</option>
            <option value="UNDER_REVIEW">Under Review</option>
            <option value="VERIFIED">Verified</option>
            <option value="REJECTED">Rejected</option>
            <option value="RESOLVED">Resolved</option>
          </select>

          <Link
            to="/citizen/report"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-light-primary text-white font-label text-label-md hover:opacity-90"
          >
            <FilePlus2 className="w-4 h-4" />
            <span>New Report</span>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className={`${selectedId ? 'lg:col-span-7' : 'lg:col-span-12'} rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border overflow-hidden`}>
          {isLoading ? (
            <div className="p-8 text-center text-light-muted dark:text-dark-muted">Loading your reports...</div>
          ) : isError ? (
            <div role="alert" className="p-8 text-center text-critical-text">Failed to load your submitted reports.</div>
          ) : reports.length === 0 ? (
            <div className="p-8 text-center flex flex-col items-center gap-2">
              <p className="font-body text-body-md text-light-muted dark:text-dark-muted">
                No submitted reports found for this filter.
              </p>
              <Link to="/citizen/report" className="font-label text-label-md text-light-primary hover:underline">
                Submit your first report →
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-light-border dark:divide-dark-border">
              {reports.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setSelectedId(r.id)}
                  className={`w-full text-left p-4 hover:bg-light-surface-secondary dark:hover:bg-dark-surface-secondary flex flex-col gap-1.5 ${
                    selectedId === r.id ? 'bg-light-primary/10 dark:bg-dark-primary/15' : ''
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-mono-sm text-light-primary dark:text-info-text">{r.reportCode}</span>
                    <span className={`px-2 py-0.5 rounded-sm border font-mono text-mono-sm ${reportStatusBadge(r.status)}`}>
                      {r.status.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="font-headline text-headline-sm">{r.title}</div>
                  <div className="font-mono text-mono-sm text-light-muted dark:text-dark-muted">
                    {r.categoryName} · {r.locality}{r.districtName ? `, ${r.districtName}` : ''} · Submitted {formatISTDateTime(r.createdAt)}
                  </div>
                  {r.adminNotes && (
                    <div className="text-body-sm text-light-on-surface dark:text-dark-on-surface bg-light-surface-secondary dark:bg-dark-surface-secondary px-2.5 py-1.5 rounded border border-light-border dark:border-dark-border mt-1">
                      <strong>Reviewer Response:</strong> {r.adminNotes}
                    </div>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {selectedId && detail && (
          <aside className="lg:col-span-5 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-5 flex flex-col gap-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-mono text-mono-sm text-light-primary">{detail.reportCode}</div>
                <h2 className="font-headline text-headline-md mt-0.5">{detail.title}</h2>
              </div>
              <button type="button" onClick={() => setSelectedId(null)} aria-label="Close report detail">
                <X className="w-4 h-4" />
              </button>
            </div>

            <span className={`self-start px-2 py-0.5 rounded-sm border font-mono text-mono-sm ${reportStatusBadge(detail.status)}`}>
              {detail.status.replace('_', ' ')}
            </span>

            <p className="font-body text-body-md">{detail.description}</p>

            <div className="border-t border-light-border dark:border-dark-border pt-3 font-mono text-mono-sm text-light-muted dark:text-dark-muted space-y-1">
              <div>Category: {detail.categoryName}</div>
              <div>Location: {detail.locality}{detail.districtName ? `, ${detail.districtName}` : ''}</div>
              <div>Incident Time: {formatISTDateTime(detail.incidentAt)}</div>
              <div>Submitted: {formatISTDateTime(detail.createdAt)}</div>
              {detail.evidenceFiles && detail.evidenceFiles.length > 0 && (
                <div>Attachments: {detail.evidenceFiles.map((f) => f.fileName).join(', ')}</div>
              )}
            </div>

            {detail.adminNotes && (
              <div className="p-3 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border">
                <div className="font-label text-label-sm uppercase text-light-muted dark:text-dark-muted">Latest Administrator Response</div>
                <p className="font-body text-body-md mt-1">{detail.adminNotes}</p>
              </div>
            )}

            <div className="border-t border-light-border dark:border-dark-border pt-3">
              <div className="font-label text-label-md mb-2">Status Timeline</div>
              {(detail.reviews ?? []).length === 0 ? (
                <p className="font-body text-body-sm text-light-muted dark:text-dark-muted">
                  Awaiting initial administrator review.
                </p>
              ) : (
                <div className="space-y-2">
                  {detail.reviews!.map((rev) => (
                    <div key={rev.id} className="p-2.5 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary text-body-sm">
                      <div className="flex items-center justify-between font-mono text-mono-sm">
                        <span>{rev.previousStatus} → {rev.newStatus}</span>
                        <span className="text-light-muted dark:text-dark-muted">{formatISTDateTime(rev.createdAt)}</span>
                      </div>
                      <div className="mt-1">{rev.notes}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
