'use client';

import React, { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import type { UserProfile } from '@/lib/types';

function mapAuthError(err: unknown): string {
  if (err instanceof ApiClientError) {
    switch (err.code) {
      case 'INVALID_CREDENTIALS':
        return 'Përdoruesi ose fjalëkalimi i Active Directory është i gabuar.';
      case 'ACCOUNT_DISABLED':
        return 'Llogaria juaj është e çaktivizuar. Kontaktoni administratorin IT.';
      case 'FORBIDDEN_NO_ROLE':
        return 'Llogaria juaj nuk i përket asnjë grupi të autorizuar të shkollës (Nxënës/Mësues/Drejtoria/IT).';
      case 'RATE_LIMITED':
        return 'Shumë tentativa hyrjeje. Ju lutem prisni disa minuta dhe provoni përsëri.';
      case 'AD_UNAVAILABLE':
      case 'AD_NOT_CONFIGURED':
        return 'Shërbimi Active Directory nuk është i disponueshëm aktualisht.';
      default:
        return err.message || 'Nuk u arrit hyrja në platformë.';
    }
  }
  return 'Gabim rrjeti. Kontrolloni lidhjen me platformën.';
}

function getSafeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/login')) {
    return '/dashboard';
  }
  return raw;
}

function LoginForm() {
  const searchParams = useSearchParams();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!username.trim() || !password) {
      setError('Ju lutem plotësoni përdoruesin dhe fjalëkalimin.');
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest<{ user: UserProfile; expires_in: number }>('/auth/login', {
        method: 'POST',
        skipAuthRefresh: true,
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const destination = getSafeNextPath(searchParams.get('next'));
      window.location.assign(destination);
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-100 via-blue-50 to-slate-100 p-4">
      <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-6">
          <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 text-sm font-bold text-white">
            KS
          </div>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight text-slate-900">
            Klubet e Shkollës
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Hyni me llogarinë tuaj të shkollës (Active Directory).
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="username" className="block text-sm font-medium text-slate-700">
              Përdoruesi (AD)
            </label>
            <input
              id="username"
              name="username"
              type="text"
              autoComplete="username"
              placeholder="emri.mbiemri"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              disabled={submitting}
              required
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50"
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-medium text-slate-700">
              Fjalëkalimi
            </label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={submitting}
              required
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? 'Duke u verifikuar...' : 'Hyr në platformë'}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-slate-500">
          Viti shkollor 2026–2027 · Autentikim i sigurt LDAPS / JWT
        </p>
      </section>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center p-6 text-sm text-slate-600">
          Duke ngarkuar...
        </main>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
