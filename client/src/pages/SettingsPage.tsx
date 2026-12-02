import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Save } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { ThemeMode, useTheme } from '../context/ThemeContext';

interface SettingsPageProps {
  selectedDistrict?: string;
  onDefaultDistrictChange?: (district: string) => void;
}

export function SettingsPage({ selectedDistrict = 'Hyderabad', onDefaultDistrictChange }: SettingsPageProps) {
  const { user, hasPerm } = useAuth();
  const { theme, setTheme } = useTheme();
  const queryClient = useQueryClient();

  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [defaultCity, setDefaultCity] = useState(selectedDistrict);
  const [alertThreshold, setAlertThreshold] = useState(45);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const { data: settingsData } = useQuery({
    queryKey: ['settings'],
    queryFn: async () => (await api.get('/settings')).data.data,
  });

  useEffect(() => {
    const sys: Array<{ key: string; value: string | number }> = settingsData?.systemSettings ?? [];
    const thresh = sys.find((s) => s.key === 'alert_surge_threshold_pct')?.value;
    const juris = sys.find((s) => s.key === 'default_jurisdiction')?.value;
    if (typeof thresh === 'number') setAlertThreshold(thresh);
    if (typeof juris === 'string') setDefaultCity(juris);
  }, [settingsData]);

  const saveAll = useMutation({
    mutationFn: async () => {
      await api.patch('/auth/me', { fullName, themePreference: theme });
      if (hasPerm('settings:manage')) {
        await api.patch('/settings', {
          settings: [
            { key: 'default_jurisdiction', value: defaultCity },
            { key: 'alert_surge_threshold_pct', value: alertThreshold },
          ],
        });
      }
      if (onDefaultDistrictChange) {
        onDefaultDistrictChange(defaultCity);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['settings'] });
      queryClient.invalidateQueries({ queryKey: ['alerts'] });
      setSavedMsg('Preferences and Telangana grid defaults saved.');
      setTimeout(() => setSavedMsg(null), 3500);
    },
  });

  const themeOptions: Array<{ mode: ThemeMode; label: string }> = [
    { mode: 'dark', label: 'Dark (Obsidian Black)' },
    { mode: 'light', label: 'Light (Daylight)' },
    { mode: 'system', label: 'System Default' },
  ];

  return (
    <div className="flex flex-col gap-gutter-lg max-w-4xl">
      <div>
        <h1 className="font-headline text-headline-lg">Settings</h1>
        <p className="font-body text-body-md text-light-muted dark:text-dark-muted">
          Configure appearance polarity, profile details, and Telangana operational defaults.
        </p>
      </div>

      {/* Appearance & Theme Polarity (Stitch Settings) */}
      <section className="p-gutter-xl rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border flex flex-col gap-gutter-md">
        <div>
          <h2 className="font-headline text-headline-sm">Appearance &amp; Theme Polarity</h2>
          <p className="font-body text-body-sm text-light-muted dark:text-dark-muted">
            Saved in browser storage and applied across all Telangana intelligence views.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
          {themeOptions.map((opt) => (
            <button
              key={opt.mode}
              type="button"
              onClick={() => setTheme(opt.mode)}
              className={`p-gutter-md rounded border text-left font-label text-label-md transition-colors ${
                theme === opt.mode
                  ? 'bg-light-primary/10 dark:bg-dark-primary/15 border-light-primary dark:border-dark-primary text-light-primary dark:text-info-text'
                  : 'bg-light-surface-secondary dark:bg-dark-surface-secondary border-light-border dark:border-dark-border'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </section>

      {/* Operational Defaults (Telangana Grid) */}
      <section className="p-gutter-xl rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border flex flex-col gap-gutter-md">
        <div>
          <h2 className="font-headline text-headline-sm">Operational Defaults (Telangana Grid)</h2>
          <p className="font-body text-body-sm text-light-muted dark:text-dark-muted">
            Configure initial map focus, early-warning surge sensitivity, and operator profile.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
          <div>
            <label className="block font-label text-label-sm text-light-muted dark:text-dark-muted uppercase mb-1">
              Operator Name
            </label>
            <input
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full h-9 px-3 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border font-body text-body-sm"
            />
          </div>

          <div>
            <label htmlFor="default-city" className="block font-label text-label-sm text-light-muted dark:text-dark-muted uppercase mb-1">
              Default Jurisdiction
            </label>
            <select
              id="default-city"
              value={defaultCity}
              onChange={(e) => setDefaultCity(e.target.value)}
              className="w-full h-9 px-3 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border font-body text-body-sm"
            >
              <option value="Hyderabad">Hyderabad Metro</option>
              <option value="Warangal">Warangal Urban</option>
              <option value="Karimnagar">Karimnagar</option>
              <option value="Rangareddy">Rangareddy</option>
              <option value="ALL">Statewide Telangana</option>
            </select>
          </div>

          <div>
            <label htmlFor="alert-threshold" className="block font-label text-label-sm text-light-muted dark:text-dark-muted uppercase mb-1">
              Early-Warning Trigger
            </label>
            <select
              id="alert-threshold"
              value={alertThreshold}
              onChange={(e) => setAlertThreshold(Number(e.target.value))}
              disabled={!hasPerm('settings:manage')}
              className="w-full h-9 px-3 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border font-body text-body-sm disabled:opacity-60"
            >
              <option value={45}>+45% above 90-day avg (Standard)</option>
              <option value={25}>+25% above 90-day avg (High Sensitivity)</option>
              <option value={75}>+75% above 90-day avg (Elevated Only)</option>
              <option value={100}>+100% above 90-day avg (Critical Only)</option>
            </select>
          </div>
        </div>

        <div className="pt-gutter-md border-t border-light-border dark:border-dark-border flex flex-wrap items-center justify-between gap-3">
          <span className="font-mono text-mono-sm text-verified-text">
            {savedMsg ?? 'Timezone: Asia/Kolkata (IST)'}
          </span>
          <button
            type="button"
            onClick={() => saveAll.mutate()}
            disabled={saveAll.isPending}
            className="inline-flex items-center gap-2 px-4 py-2 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-90"
          >
            <Save className="w-4 h-4" />
            <span>{saveAll.isPending ? 'Saving...' : 'Save Preferences'}</span>
          </button>
        </div>
      </section>
    </div>
  );
}
