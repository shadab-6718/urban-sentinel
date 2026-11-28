import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { UserPlus } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';

interface UserItem {
  id: string;
  email: string;
  fullName: string;
  badgeNumber?: string | null;
  phone?: string | null;
  role: string;
  isActive: boolean;
}

export function UserManagement() {
  const { hasPerm } = useAuth();
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ email: '', fullName: '', role: 'INTELLIGENCE_ANALYST', phone: '+91-9848011099' });

  const { data: users, isLoading } = useQuery({
    queryKey: ['users'],
    queryFn: async () => (await api.get('/users')).data.data as UserItem[],
  });

  const createUser = useMutation({
    mutationFn: async () => (await api.post('/users', form)).data.data,
    onSuccess: () => {
      setCreateOpen(false);
      setForm({ email: '', fullName: '', role: 'INTELLIGENCE_ANALYST', phone: '+91-9848011099' });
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
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-headline text-headline-lg">User Management &amp; RBAC</h1>
          <p className="font-body text-body-md text-light-muted dark:text-dark-muted">
            Role-based access control across Super Admin, Police Admin, Analyst, Verification Officer, and Viewer.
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

      {createOpen && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createUser.mutate();
          }}
          className="rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-gutter-lg grid grid-cols-1 md:grid-cols-4 gap-3"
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
            className="px-3 py-2 rounded bg-verified/20 border border-verified/40 text-verified-text font-label text-label-md"
          >
            Create Account
          </button>
        </form>
      )}

      <div className="rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-light-border dark:border-dark-border font-mono text-mono-sm text-light-muted dark:text-dark-muted uppercase">
              <th className="py-2.5 px-4">Name</th>
              <th className="py-2.5 px-4">Email</th>
              <th className="py-2.5 px-4">Badge</th>
              <th className="py-2.5 px-4">Role</th>
              <th className="py-2.5 px-4">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-light-border dark:divide-dark-border text-body-sm">
            {isLoading ? (
              <tr>
                <td colSpan={5} className="py-6 text-center">Loading users...</td>
              </tr>
            ) : (
              (users ?? []).map((u) => (
                <tr key={u.id}>
                  <td className="py-2.5 px-4 font-label">{u.fullName}</td>
                  <td className="py-2.5 px-4 font-mono text-mono-sm">{u.email}</td>
                  <td className="py-2.5 px-4 font-mono text-mono-sm">{u.badgeNumber || '—'}</td>
                  <td className="py-2.5 px-4">
                    {hasPerm('users:manage') ? (
                      <select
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
                  <td className="py-2.5 px-4">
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
  );
}
