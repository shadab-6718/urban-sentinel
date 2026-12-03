import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Save, UserCircle2 } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { ThemeMode, useTheme } from '../context/ThemeContext';

export function CitizenProfilePage() {
  const { user, refreshUser, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const saveMutation = useMutation({
    mutationFn: async () => {
      await api.patch('/auth/me', {
        fullName: fullName.trim(),
        phone: phone.trim() || null,
        themePreference: theme,
      });
      await refreshUser();
    },
    onSuccess: () => {
      setError(null);
      setMessage('Profile updated successfully.');
    },
    onError: (err: unknown) => {
      const apiErr = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error;
      setMessage(null);
      setError(apiErr?.message || 'Failed to update profile.');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    saveMutation.mutate();
  };

  return (
    <div className="max-w-2xl mx-auto flex flex-col gap-5">
      <div>
        <h1 className="font-headline text-headline-lg flex items-center gap-2">
          <UserCircle2 className="w-6 h-6 text-light-primary" />
          <span>Citizen Profile</span>
        </h1>
        <p className="font-body text-body-md text-light-muted dark:text-dark-muted">
          Manage your Urban Sentinel citizen account details and appearance preferences.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-6 flex flex-col gap-4"
      >
        {message && (
          <div role="status" className="p-3 rounded bg-verified/15 border border-verified/30 text-verified-text text-body-sm">
            {message}
          </div>
        )}
        {error && (
          <div role="alert" className="p-3 rounded bg-critical/15 border border-critical/30 text-critical-text text-body-sm">
            {error}
          </div>
        )}

        <div>
          <label className="block font-label text-label-md mb-1">Email Address</label>
          <input
            type="email"
            disabled
            value={user?.email ?? ''}
            className="w-full h-10 px-3 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-md opacity-70"
          />
        </div>

        <div>
          <label className="block font-label text-label-md mb-1">Account Role</label>
          <input
            type="text"
            disabled
            value={user?.role ?? 'CITIZEN'}
            className="w-full h-10 px-3 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border font-mono text-mono-md opacity-70"
          />
        </div>

        <div>
          <label className="block font-label text-label-md mb-1">Full Name</label>
          <input
            type="text"
            required
            minLength={2}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full h-10 px-3 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-md"
          />
        </div>

        <div>
          <label className="block font-label text-label-md mb-1">Phone (+91 format, e.g., +91-9848012345)</label>
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+91-9848012345"
            className="w-full h-10 px-3 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-md"
          />
        </div>

        <div>
          <label className="block font-label text-label-md mb-1">Theme Preference</label>
          <div className="grid grid-cols-3 gap-2">
            {(['light', 'dark', 'system'] as ThemeMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setTheme(mode)}
                className={`py-2 px-3 rounded border font-label text-label-md capitalize ${
                  theme === mode
                    ? 'bg-light-primary/15 border-light-primary text-light-primary dark:text-info-text'
                    : 'bg-light-surface-secondary dark:bg-dark-surface-secondary border-light-border dark:border-dark-border'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        <div className="pt-3 border-t border-light-border dark:border-dark-border flex items-center justify-between">
          <button
            type="button"
            onClick={() => void logout()}
            className="px-4 py-2 rounded border border-critical/40 text-critical-text font-label text-label-md hover:bg-critical/10"
          >
            Sign Out
          </button>
          <button
            type="submit"
            disabled={saveMutation.isPending}
            className="inline-flex items-center gap-2 px-4 py-2 rounded bg-light-primary text-white font-label text-label-md hover:opacity-90"
          >
            <Save className="w-4 h-4" />
            <span>{saveMutation.isPending ? 'Saving...' : 'Save Profile'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
