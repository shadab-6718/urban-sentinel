import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Plus, Search, X } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { formatISTDateTime, severityBadgeClass, statusBadgeClass } from '../lib/formatters';

interface IncidentItem {
  id: string;
  incidentCode: string;
  firNumber?: string | null;
  categoryId: string;
  categoryName: string;
  title: string;
  description: string;
  incidentAt: string;
  districtId: string;
  districtName: string;
  locality: string;
  policeStationName?: string;
  latitude: number;
  longitude: number;
  severity: string;
  verificationStatus: string;
  sourceName: string;
  isDemo: boolean;
}

export function IncidentManagement({ selectedDistrict }: { selectedDistrict: string }) {
  const { hasPerm } = useAuth();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [district, setDistrict] = useState(selectedDistrict);
  const [category, setCategory] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<IncidentItem | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  useEffect(() => {
    setDistrict(selectedDistrict);
    setPage(1);
  }, [selectedDistrict]);

  const [form, setForm] = useState({
    title: '',
    categoryId: 'cat-theft',
    districtId: 'dist-hyd',
    locality: 'Madhapur',
    latitude: 17.4483,
    longitude: 78.3915,
    severity: 'MEDIUM',
    description: '',
    firNumber: '',
  });

  const { data: metaOptions } = useQuery({
    queryKey: ['incidents-meta'],
    queryFn: async () => (await api.get('/incidents/meta/options')).data.data,
  });

  const { data: incidentsResp, isLoading } = useQuery({
    queryKey: ['incidents', search, district, category, status, page],
    queryFn: async () =>
      (
        await api.get(
          `/incidents?search=${encodeURIComponent(search)}&district=${encodeURIComponent(district)}&category=${encodeURIComponent(category)}&status=${encodeURIComponent(status)}&page=${page}&limit=12`
        )
      ).data,
  });

  const createMutation = useMutation({
    mutationFn: async () => (await api.post('/incidents', form)).data.data,
    onSuccess: () => {
      setCreateOpen(false);
      setForm({ ...form, title: '', description: '', firNumber: '' });
      queryClient.invalidateQueries({ queryKey: ['incidents'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, verificationStatus }: { id: string; verificationStatus: string }) =>
      (await api.patch(`/incidents/${id}`, { verificationStatus })).data.data,
    onSuccess: (updated) => {
      setSelected(updated);
      queryClient.invalidateQueries({ queryKey: ['incidents'] });
    },
  });

  const handleExportCsv = async () => {
    const resp = await api.get(`/incidents/export?district=${encodeURIComponent(district)}&category=${encodeURIComponent(category)}`, {
      responseType: 'blob',
    });
    const url = URL.createObjectURL(resp.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'urban-sentinel-incidents.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const items: IncidentItem[] = incidentsResp?.data ?? [];
  const meta = incidentsResp?.meta ?? { page: 1, totalPages: 1, total: 0 };

  return (
    <div className="flex flex-col gap-gutter-lg">
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg">Incident Investigation Workspace</h1>
          <p className="font-body text-body-md text-light-muted dark:text-dark-muted">
            Create, search, filter, inspect, and export Telangana incident records.
          </p>
        </div>
        <div className="flex items-center gap-gutter-sm">
          {hasPerm('incidents:export') && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-2 px-3 py-2 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border font-label text-label-md"
            >
              <Download className="w-4 h-4" />
              <span>Export CSV</span>
            </button>
          )}
          {hasPerm('incidents:create') && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-2 px-3 py-2 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md"
            >
              <Plus className="w-4 h-4" />
              <span>New Incident</span>
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-gutter-md flex flex-wrap items-center gap-gutter-sm">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-light-muted dark:text-dark-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search incident code, locality, description..."
            className="w-full pl-9 pr-3 py-1.5 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-md"
          />
        </div>
        <select
          value={district}
          onChange={(e) => {
            setDistrict(e.target.value);
            setPage(1);
          }}
          className="h-9 px-2 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-label-md"
        >
          <option value="ALL">All Districts</option>
          {(metaOptions?.districts ?? []).map((d: { id: string; name: string }) => (
            <option key={d.id} value={d.name}>
              {d.name}
            </option>
          ))}
        </select>
        <select
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setPage(1);
          }}
          className="h-9 px-2 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-label-md"
        >
          <option value="ALL">All Categories</option>
          {(metaOptions?.categories ?? []).map((c: { id: string; name: string }) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          className="h-9 px-2 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-label-md"
        >
          <option value="ALL">All Statuses</option>
          <option value="VERIFIED">Verified</option>
          <option value="PENDING">Pending</option>
          <option value="UNDER_REVIEW">Under Review</option>
          <option value="FLAGGED">Flagged</option>
          <option value="REJECTED">Rejected</option>
        </select>
      </div>

      {/* Table */}
      <div className="rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-light-border dark:border-dark-border font-mono text-mono-sm text-light-muted dark:text-dark-muted uppercase">
                <th className="py-2.5 px-4">Code</th>
                <th className="py-2.5 px-4">Title</th>
                <th className="py-2.5 px-4">Category</th>
                <th className="py-2.5 px-4">Location</th>
                <th className="py-2.5 px-4">Reported (IST)</th>
                <th className="py-2.5 px-4">Severity</th>
                <th className="py-2.5 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-border dark:divide-dark-border text-body-sm">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-light-muted dark:text-dark-muted">
                    Loading incidents...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-light-muted dark:text-dark-muted">
                    No incidents match the selected filters.
                  </td>
                </tr>
              ) : (
                items.map((inc) => (
                  <tr
                    key={inc.id}
                    onClick={() => setSelected(inc)}
                    className="cursor-pointer hover:bg-light-surface-secondary dark:hover:bg-dark-surface-secondary"
                  >
                    <td className="py-2.5 px-4 font-mono text-mono-sm text-secondary-accent">{inc.incidentCode}</td>
                    <td className="py-2.5 px-4 font-label">{inc.title}</td>
                    <td className="py-2.5 px-4">{inc.categoryName}</td>
                    <td className="py-2.5 px-4">
                      {inc.locality}, {inc.districtName}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-mono-sm">{formatISTDateTime(inc.incidentAt)}</td>
                    <td className="py-2.5 px-4">
                      <span className={`px-1.5 py-0.5 rounded-sm border font-mono text-mono-sm ${severityBadgeClass(inc.severity)}`}>
                        {inc.severity}
                      </span>
                    </td>
                    <td className="py-2.5 px-4">
                      <span className={`px-1.5 py-0.5 rounded-sm border font-mono text-mono-sm ${statusBadgeClass(inc.verificationStatus)}`}>
                        {inc.verificationStatus}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="px-4 py-3 border-t border-light-border dark:border-dark-border flex items-center justify-between font-mono text-mono-sm">
          <span>
            Showing {items.length} of {meta.total} records (Page {meta.page} of {meta.totalPages})
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-2.5 py-1 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border disabled:opacity-40"
            >
              Prev
            </button>
            <button
              type="button"
              disabled={page >= meta.totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-2.5 py-1 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Detail Drawer */}
      {selected && (
        <div className="fixed inset-y-0 right-0 w-full max-w-md z-40 bg-light-surface dark:bg-dark-surface border-l border-light-border dark:border-dark-border shadow-2xl p-6 flex flex-col gap-4 overflow-y-auto">
          <div className="flex items-start justify-between">
            <div>
              <div className="font-mono text-mono-sm text-secondary-accent">{selected.incidentCode}</div>
              <h2 className="font-headline text-headline-md mt-0.5">{selected.title}</h2>
            </div>
            <button type="button" onClick={() => setSelected(null)}>
              <X className="w-5 h-5" />
            </button>
          </div>
          <p className="font-body text-body-md">{selected.description}</p>
          <div className="font-mono text-mono-sm text-light-muted dark:text-dark-muted space-y-1 border-t border-light-border dark:border-dark-border pt-3">
            <div>District: {selected.districtName}</div>
            <div>Locality: {selected.locality}</div>
            <div>Police Station: {selected.policeStationName || 'Unassigned'}</div>
            <div>Coords: {selected.latitude}, {selected.longitude}</div>
            <div>Time: {formatISTDateTime(selected.incidentAt)}</div>
            <div>Source: {selected.sourceName}</div>
          </div>
          {hasPerm('incidents:update') && (
            <div className="border-t border-light-border dark:border-dark-border pt-3">
              <label className="block font-label text-label-md mb-1">Update Status</label>
              <div className="flex gap-2">
                <select
                  value={selected.verificationStatus}
                  onChange={(e) => updateMutation.mutate({ id: selected.id, verificationStatus: e.target.value })}
                  className="flex-1 h-9 px-2 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-label-md"
                >
                  <option value="PENDING">PENDING</option>
                  <option value="UNDER_REVIEW">UNDER_REVIEW</option>
                  <option value="VERIFIED">VERIFIED</option>
                  <option value="FLAGGED">FLAGGED</option>
                  <option value="REJECTED">REJECTED</option>
                </select>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Create Incident Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-md bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-headline text-headline-md">Record New Incident (DEMO)</h2>
              <button type="button" onClick={() => setCreateOpen(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createMutation.mutate();
              }}
              className="flex flex-col gap-3"
            >
              <input
                required
                placeholder="Incident Title (e.g., Vehicle Theft near HITEC Metro)"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="px-3 py-2 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-md"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={form.districtId}
                  onChange={(e) => setForm({ ...form, districtId: e.target.value })}
                  className="px-2 py-2 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-md"
                >
                  {(metaOptions?.districts ?? []).map((d: { id: string; name: string }) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
                <select
                  value={form.categoryId}
                  onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                  className="px-2 py-2 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-md"
                >
                  {(metaOptions?.categories ?? []).map((c: { id: string; name: string }) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <input
                  required
                  placeholder="Locality"
                  value={form.locality}
                  onChange={(e) => setForm({ ...form, locality: e.target.value })}
                  className="px-3 py-2 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-md"
                />
                <input
                  type="number"
                  step="0.0001"
                  value={form.latitude}
                  onChange={(e) => setForm({ ...form, latitude: Number(e.target.value) })}
                  className="px-3 py-2 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-md"
                />
                <input
                  type="number"
                  step="0.0001"
                  value={form.longitude}
                  onChange={(e) => setForm({ ...form, longitude: Number(e.target.value) })}
                  className="px-3 py-2 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-md"
                />
              </div>
              <select
                value={form.severity}
                onChange={(e) => setForm({ ...form, severity: e.target.value })}
                className="px-2 py-2 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-md"
              >
                <option value="LOW">LOW</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="HIGH">HIGH</option>
                <option value="CRITICAL">CRITICAL</option>
              </select>
              <textarea
                required
                rows={3}
                placeholder="Incident description (minimum 10 characters)..."
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="px-3 py-2 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-md"
              />
              <button
                type="submit"
                disabled={createMutation.isPending}
                className="py-2 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg"
              >
                {createMutation.isPending ? 'Saving...' : 'Submit Incident'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
