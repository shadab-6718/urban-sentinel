import React, { useState } from 'react';
import { Shield, Lock, Mail, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const DEMO_ACCOUNTS = [
  { label: 'Super Admin', email: 'admin@urbansentinel.ts.demo', role: 'SUPER_ADMIN' },
  { label: 'Police Admin', email: 'police@urbansentinel.ts.demo', role: 'POLICE_ADMIN' },
  { label: 'Intelligence Analyst', email: 'analyst@urbansentinel.ts.demo', role: 'INTELLIGENCE_ANALYST' },
  { label: 'Verification Officer', email: 'verifier@urbansentinel.ts.demo', role: 'VERIFICATION_OFFICER' },
  { label: 'Read-Only Viewer', email: 'viewer@urbansentinel.ts.demo', role: 'READ_ONLY_VIEWER' },
];

export function LoginPage() {
  const { login } = useAuth();
  const demoMode = import.meta.env.VITE_DEMO_MODE === 'true';
  const [email, setEmail] = useState(demoMode ? 'analyst@urbansentinel.ts.demo' : '');
  const [password, setPassword] = useState(demoMode ? 'Sentinel@2026' : '');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email, password);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message || 'Authentication failed';
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-light-background dark:bg-dark-background px-4">
      <div className="w-full max-w-md rounded-md bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-6 shadow-xl">
        <div className="flex items-center gap-3 mb-5 pb-4 border-b border-light-border dark:border-dark-border">
          <div className="w-9 h-9 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-headline text-headline-md">URBAN SENTINEL</h1>
            <p className="font-mono text-mono-sm text-light-muted dark:text-dark-muted uppercase">
              Telangana Crime Intelligence Network
            </p>
          </div>
        </div>

        {demoMode ? (
          <div className="mb-4 px-3 py-2 rounded bg-moderate/10 border border-moderate/30 font-mono text-mono-sm text-moderate">
            DEMO ENVIRONMENT — SYNTHETIC TELANGANA DATASET
          </div>
        ) : (
          <div className="mb-4 px-3 py-2 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary font-mono text-mono-sm text-light-muted dark:text-dark-muted">
            Authorized personnel only
          </div>
        )}

        {error && (
          <div className="mb-4 px-3 py-2 rounded bg-critical/15 border border-critical/30 text-critical-text flex items-center gap-2 text-body-sm">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <div>
            <label className="block font-label text-label-md mb-1">Email Address</label>
            <div className="relative">
              <Mail className="w-4 h-4 absolute left-3 top-2.5 text-light-muted dark:text-dark-muted" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full pl-9 pr-3 py-2 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-md"
              />
            </div>
          </div>

          <div>
            <label className="block font-label text-label-md mb-1">Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 absolute left-3 top-2.5 text-light-muted dark:text-dark-muted" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-9 pr-3 py-2 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-md"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="mt-2 w-full py-2 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 disabled:opacity-50"
          >
            {submitting ? 'Authenticating...' : 'Sign In to Command Grid'}
          </button>
        </form>

        {demoMode && (
          <div className="mt-5 pt-4 border-t border-light-border dark:border-dark-border">
            <div className="font-mono text-mono-sm text-light-muted dark:text-dark-muted uppercase mb-2">
              Quick Demo Role Switch (Password: Sentinel@2026)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword('Sentinel@2026');
                  }}
                  className={`px-2 py-1 rounded-sm font-mono text-mono-sm border ${
                    email === acc.email
                      ? 'bg-light-primary/15 dark:bg-dark-primary/20 border-light-primary dark:border-dark-primary text-light-primary dark:text-info-text'
                      : 'bg-light-surface-secondary dark:bg-dark-surface-secondary border-light-border dark:border-dark-border text-light-muted dark:text-dark-muted'
                  }`}
                >
                  {acc.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-5 pt-4 border-t border-light-border dark:border-dark-border flex items-center justify-between text-body-sm text-light-muted dark:text-dark-muted">
          <span>Member of the public?</span>
          <a href="/citizen/login" className="font-label text-light-primary dark:text-info-text hover:underline">
            Go to Citizen Safety Portal
          </a>
        </div>
      </div>
    </div>
  );
}
