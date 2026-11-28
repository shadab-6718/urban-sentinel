import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Save } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { ThemeMode, useTheme } from '../context/ThemeContext';

export function SettingsPage() {
  const { user, hasPerm } = useAuth();
  const { theme, setTheme } = useTheme();
  const queryClient = useQueryClient();

  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const { data: settingsData } = useQuery({
    queryKey: ['settings'],
    queryFn: async () => (await api.get('/settings')).data.data,
  });

  const saveProfile = useMutation({
    mutationFn: async () => (await api.patch('/auth/me', { fullName, themePreference: theme })).data.data,
    onSuccess: () => {
      setSavedMsg('Profile & theme preference saved.');
      setTimeout(() => setSavedMsg(null), 3000);
    },
  });

  const updateThreshold = useMutation({
    mutationFn: async (settings: Array<{ key: string; value: number }>) =>
      (await api.patch('/settings', { settings })).data.data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['settings'] });
      setSavedMsg('System intelligence thresholds updated.');
      setTimeout(() => setSavedMsg(null), 3000);
    },
  });

  const sysSettings: Array<{ key: string; value: string | number; description?: string }> =
    settingsData?.systemSettings ?? [];

  return (
    <div className="flex flex-col gap-gutter-lg max-w-4xl">
      <div>
        <h1 className="font-headline text-headline-lg">Settings &amp; Personalization</h1>
        <p className="font-body text-body-md text-light-muted dark:text-dark-muted">
          Configure theme mode, profile details, and deterministic intelligence engine thresholds.
        </p>
      </div>

      {savedMsg && (
        <div className="p-3 rounded bg-verified/15 border border-verified/30 text-verified-text font-mono text-mono-sm">
          {savedMsg}
        </div>
      )}

      <div className="rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-gutter-lg flex flex-col gap-4">
        <h2 className="font-headline text-headline-sm">User Profile &amp; Appearance</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block font-label text-label-md mb-1">Full Name</label>
            <input
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3 py-2 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-md"
            />
          </div>
          <div>
            <label className="block font-label text-label-md mb-1">Theme Preference</label>
            <select
              value={theme}
              onChange={(e) => setTheme(e.target.value as ThemeMode)}
              className="w-full px-3 py-2 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-md"
            >
              <option value="dark">Dark Mode</option>
              <option value="light">Light Mode</option>
              <option value="system">System Default</option>
            </select>
          </div>
        </div>
        <button
          type="button"
          onClick={() => saveProfile.mutate()}
          className="self-start inline-flex items-center gap-2 px-4 py-2 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md"
        >
          <Save className="w-4 h-4" />
          <span>Save Preferences</span>
        </button>
      </div>

      <div className="rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-gutter-lg flex flex-col gap-3">
        <h2 className="font-headline text-headline-sm">Intelligence Engine Configuration</h2>
        {sysSettings.map((s) => (
          <div key={s.key} className="flex flex-wrap items-center justify-between gap-3 py-2 border-b border-light-border dark:border-dark-border last:border-0">
            <div>
              <div className="font-mono text-mono-md">{s.key}</div>
              <div className="font-body text-body-sm text-light-muted dark:text-dark-muted">{s.description}</div>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-mono-md px-2.5 py-1 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary">
                {String(s.value)}
              </span>
              {hasPerm('settings:manage') && typeof s.value === 'number' && (
                <button
                  type="button"
                  onClick={() => updateThreshold.mutate([{ key: s.key, value: Number(s.value) }])}
                  className="px-2 py-1 rounded border border-light-border dark:border-dark-border font-mono text-mono-sm"
                >
                  Re-apply
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
