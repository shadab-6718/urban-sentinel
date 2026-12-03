import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, Lock, Mail, MapPin, Phone, Shield, User } from 'lucide-react';
import { api, formatApiError } from '../lib/api';
import { useAuth } from '../context/AuthContext';

export function CitizenAuthPage({ initialMode = 'login' }: { initialMode?: 'login' | 'register' }) {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [assignedDistrictId, setAssignedDistrictId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const { data: options } = useQuery({
    queryKey: ['public-options'],
    queryFn: async () => (await api.get('/public/options')).data.data as {
      districts: Array<{ id: string; name: string }>;
    },
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const logged = await login(email, password);
        navigate(logged.role === 'CITIZEN' ? '/citizen/dashboard' : '/', { replace: true });
      } else {
        await register({
          fullName,
          email,
          password,
          phone: phone.trim() || undefined,
          assignedDistrictId: assignedDistrictId || null,
        });
        navigate('/citizen/dashboard', { replace: true });
      }
    } catch (err: unknown) {
      setError(formatApiError(err, mode === 'login' ? 'Sign in failed' : 'Registration failed'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center items-center bg-light-background dark:bg-dark-background px-4 py-8">
      <div className="w-full max-w-md rounded-lg bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-6 shadow-xl">
        <div className="flex items-center justify-between gap-3 mb-5 pb-4 border-b border-light-border dark:border-dark-border">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded bg-light-primary text-white flex items-center justify-center">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-headline text-headline-md">URBAN SENTINEL</h1>
              <p className="font-mono text-mono-sm text-light-muted dark:text-dark-muted uppercase">
                Citizen Safety Portal
              </p>
            </div>
          </Link>
          <Link to="/" className="font-label text-label-md text-light-primary hover:underline">
            Public Home
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary mb-4">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`py-1.5 rounded font-label text-label-md ${
              mode === 'login'
                ? 'bg-light-surface dark:bg-dark-surface shadow-sm text-light-primary dark:text-info-text'
                : 'text-light-muted dark:text-dark-muted'
            }`}
          >
            Citizen Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`py-1.5 rounded font-label text-label-md ${
              mode === 'register'
                ? 'bg-light-surface dark:bg-dark-surface shadow-sm text-light-primary dark:text-info-text'
                : 'text-light-muted dark:text-dark-muted'
            }`}
          >
            Create Account
          </button>
        </div>

        {error && (
          <div role="alert" className="mb-4 px-3 py-2 rounded bg-critical/15 border border-critical/30 text-critical-text flex items-center gap-2 text-body-sm">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          {mode === 'register' && (
            <div>
              <label htmlFor="citizen-full-name" className="block font-label text-label-md mb-1">Full Name</label>
              <div className="relative">
                <User className="w-4 h-4 absolute left-3 top-2.5 text-light-muted dark:text-dark-muted" />
                <input
                  id="citizen-full-name"
                  name="fullName"
                  type="text"
                  autoComplete="name"
                  required
                  minLength={2}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full pl-9 pr-3 py-2 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-md"
                />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="citizen-email" className="block font-label text-label-md mb-1">Email Address</label>
            <div className="relative">
              <Mail className="w-4 h-4 absolute left-3 top-2.5 text-light-muted dark:text-dark-muted" />
              <input
                id="citizen-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="citizen@example.com"
                className="w-full pl-9 pr-3 py-2 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-md"
              />
            </div>
          </div>

          <div>
            <label htmlFor="citizen-password" className="block font-label text-label-md mb-1">Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 absolute left-3 top-2.5 text-light-muted dark:text-dark-muted" />
              <input
                id="citizen-password"
                name="password"
                type="password"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                required
                minLength={mode === 'register' ? 8 : 6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter password'}
                className="w-full pl-9 pr-3 py-2 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-md"
              />
            </div>
          </div>

          {mode === 'register' && (
            <>
              <div>
                <label htmlFor="citizen-phone" className="block font-label text-label-md mb-1">Phone (Optional, +91 format)</label>
                <div className="relative">
                  <Phone className="w-4 h-4 absolute left-3 top-2.5 text-light-muted dark:text-dark-muted" />
                  <input
                    id="citizen-phone"
                    name="phone"
                    type="tel"
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91-9848012345"
                    className="w-full pl-9 pr-3 py-2 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-md"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="citizen-district" className="block font-label text-label-md mb-1">Home District (Optional)</label>
                <div className="relative">
                  <MapPin className="w-4 h-4 absolute left-3 top-2.5 text-light-muted dark:text-dark-muted" />
                  <select
                    id="citizen-district"
                    name="assignedDistrictId"
                    value={assignedDistrictId}
                    onChange={(e) => setAssignedDistrictId(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-md"
                  >
                    <option value="">Select Telangana District</option>
                    {(options?.districts ?? []).map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="mt-2 w-full py-2.5 rounded bg-light-primary text-white font-label text-label-lg hover:opacity-90 disabled:opacity-50"
          >
            {submitting
              ? mode === 'login'
                ? 'Signing In...'
                : 'Creating Account...'
              : mode === 'login'
                ? 'Sign In to Citizen Portal'
                : 'Register as Citizen'}
          </button>
        </form>

        <div className="mt-5 pt-4 border-t border-light-border dark:border-dark-border flex items-center justify-between text-body-sm text-light-muted dark:text-dark-muted">
          <span>Authorized Officer / Admin?</span>
          <Link to="/login" className="font-label text-light-primary hover:underline">
            Officer Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
