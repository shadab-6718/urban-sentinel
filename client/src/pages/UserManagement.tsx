import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Search, UserPlus } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { formatISTDateTime } from '../lib/formatters';

interface UserItem {
  id: string;
  email: string;
  fullName: string;
  badgeNumber?: string | null;
  phone?: string | null;
  role: string;
  assignedDistrictName?: string;
  isActive: boolean;
  updatedAt?: string;
}

export function UserManagement() {
  const { hasPerm } = useAuth();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    email: '',
    fullName: '',
    password: '',
    role: 'INTELLIGENCE_ANALYST',
    phone: '',
  });

  const { data: users, isLoading } = useQuery({
    queryKey: ['users', search, roleFilter],
    queryFn: async () =>
      (await api.get(`/users?search=${encodeURIComponent(search)}&role=${encodeURIComponent(roleFilter)}`)).data.data as UserItem[],
  });

  const createUser = useMutation({
    mutationFn: async () => (await api.post('/users', {
      ...form,
      phone: form.phone.trim() || null,
    })).data.data,
    onSuccess: () => {
      setCreateOpen(false);
      setForm({ email: '', fullName: '', password: '', role: 'INTELLIGENCE_ANALYST', phone: '' });
      queryClient.invalidateQueries({ queryKey: ['users'] });
    },
  });

  const toggleActive = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) =>
      (await api.patch(`/users/${id}`, { isActive })).data.data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['users'] }),
  });

  const changeRole = useMutation({
    mutationFn: async ({ id, role }: { id: string; role: string }) =>
      (await api.patch(`/users/${id}/role`, { role })).data.data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['users'] }),
  });

  return (
    <div className="flex flex-col gap-gutter-lg">
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg">User Management &amp; RBAC</h1>
          <p className="font-body text-body-md text-light-muted dark:text-dark-muted">
            Search operators, filter by role, assign permissions, and manage active status.
          </p>
        </div>
        {hasPerm('users:manage') && (
          <button
            type="button"
            onClick={() => setCreateOpen((v) => !v)}
            className="inline-flex items-center gap-2 px-3 py-2 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md"
          >
            <UserPlus className="w-4 h-4" />
            <span>Add User</span>
          </button>
        )}
      </div>

      {/* Search & Role Filter Bar (Stitch User Management) */}
      <div className="flex flex-wrap items-center gap-gutter-sm">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-light-muted dark:text-dark-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search analyst name, badge ID, or jurisdiction..."
            className="w-full h-9 pl-9 pr-3 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border font-body text-body-sm"
          />
        </div>
        <select
          aria-label="Filter by Role"
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="h-9 px-3 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border font-label text-label-md"
        >
          <option value="ALL">All Roles</option>
          <option value="SUPER_ADMIN">SUPER_ADMIN</option>
          <option value="POLICE_ADMIN">POLICE_ADMIN</option>
          <option value="INTELLIGENCE_ANALYST">INTELLIGENCE_ANALYST</option>
          <option value="VERIFICATION_OFFICER">VERIFICATION_OFFICER</option>
          <option value="READ_ONLY_VIEWER">READ_ONLY_VIEWER</option>
          <option value="CITIZEN">CITIZEN</option>
        </select>
      </div>

      {createOpen && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createUser.mutate();
          }}
          className="rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-gutter-lg grid grid-cols-1 md:grid-cols-5 gap-3"
        >
          <input
            required
            placeholder="Full Name"
            value={form.fullName}
            onChange={(e) => setForm({ ...form, fullName: e.target.value })}
            className="px-3 py-2 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-md"
          />
          <input
            required
            type="email"
            placeholder="Email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            className="px-3 py-2 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-md"
          />
          <input
            required
            type="password"
            minLength={12}
            autoComplete="new-password"
            placeholder="Temporary password (12+ characters)"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            className="px-3 py-2 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-md"
          />
          <select
            value={form.role}
            onChange={(e) => setForm({ ...form, role: e.target.value })}
            className="px-2 py-2 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-md"
          >
            <option value="SUPER_ADMIN">SUPER_ADMIN</option>
            <option value="POLICE_ADMIN">POLICE_ADMIN</option>
            <option value="INTELLIGENCE_ANALYST">INTELLIGENCE_ANALYST</option>
            <option value="VERIFICATION_OFFICER">VERIFICATION_OFFICER</option>
            <option value="READ_ONLY_VIEWER">READ_ONLY_VIEWER</option>
          </select>
          <button
            type="submit"
            disabled={createUser.isPending}
            className="px-3 py-2 rounded bg-verified/20 border border-verified/40 text-verified-text font-label text-label-md"
          >
            {createUser.isPending ? 'Creating...' : 'Create Account'}
          </button>
          {createUser.isError && (
            <p role="alert" className="md:col-span-5 text-critical-text text-body-sm">
              User could not be created. Check the details and try again.
            </p>
          )}
        </form>
      )}

      <div className="rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-secondary dark:bg-dark-surface-secondary border-b border-light-border dark:border-dark-border font-label text-label-sm uppercase text-light-muted dark:text-dark-muted">
              <tr>
                <th className="px-gutter-lg py-2.5">Operator ID</th>
                <th className="px-gutter-lg py-2.5">Name &amp; Email</th>
                <th className="px-gutter-lg py-2.5">Role</th>
                <th className="px-gutter-lg py-2.5">Jurisdiction</th>
                <th className="px-gutter-lg py-2.5">Updated (IST)</th>
                <th className="px-gutter-lg py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-border dark:divide-dark-border text-body-sm">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center">Loading users...</td>
                </tr>
              ) : (users ?? []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-light-muted dark:text-dark-muted">No matching operators found.</td>
                </tr>
              ) : (
                (users ?? []).map((u) => (
                  <tr key={u.id}>
                    <td className="px-gutter-lg py-2.5 font-mono text-mono-sm text-secondary-accent">{u.badgeNumber || u.id}</td>
                    <td className="px-gutter-lg py-2.5">
                      <div className="font-label">{u.fullName}</div>
                      <div className="font-mono text-mono-sm text-light-muted dark:text-dark-muted">{u.email}</div>
                    </td>
                    <td className="px-gutter-lg py-2.5">
                      {u.role === 'CITIZEN' ? (
                        <span className="inline-block px-2 py-0.5 rounded-sm bg-info/15 border border-info/30 text-info-text font-mono text-mono-sm">
                          CITIZEN
                        </span>
                      ) : hasPerm('users:manage') ? (
                        <select
                          aria-label={`Role for ${u.fullName}`}
                          value={u.role}
                          onChange={(e) => changeRole.mutate({ id: u.id, role: e.target.value })}
                          className="px-2 py-1 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border font-mono text-mono-sm"
                        >
                          <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                          <option value="POLICE_ADMIN">POLICE_ADMIN</option>
                          <option value="INTELLIGENCE_ANALYST">INTELLIGENCE_ANALYST</option>
                          <option value="VERIFICATION_OFFICER">VERIFICATION_OFFICER</option>
                          <option value="READ_ONLY_VIEWER">READ_ONLY_VIEWER</option>
                        </select>
                      ) : (
                        <span className="font-mono text-mono-sm">{u.role}</span>
                      )}
                    </td>
                    <td className="px-gutter-lg py-2.5">{u.assignedDistrictName || 'All Telangana'}</td>
                    <td className="px-gutter-lg py-2.5 font-mono text-mono-sm">
                      {u.updatedAt ? formatISTDateTime(u.updatedAt) : '—'}
                    </td>
                    <td className="px-gutter-lg py-2.5">
                      <button
                        type="button"
                        disabled={!hasPerm('users:manage')}
                        onClick={() => toggleActive.mutate({ id: u.id, isActive: !u.isActive })}
                        className={`px-2 py-0.5 rounded-sm border font-mono text-mono-sm ${
                          u.isActive
                            ? 'bg-verified/15 text-verified-text border-verified/30'
                            : 'bg-critical/15 text-critical-text border-critical/30'
                        }`}
                      >
                        {u.isActive ? 'ACTIVE' : 'DISABLED'}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
