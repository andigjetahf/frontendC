'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/components/auth-provider';
import { Badge } from '@/components/badge';
import { SCHOOL_ROLE_LABEL } from '@/lib/format';
import type { SchoolRole } from '@/lib/types';

const BASE_NAV = [
  { href: '/dashboard', label: 'Përmbledhje' },
  { href: '/clubs', label: 'Klubet' },
  { href: '/projects', label: 'Projektet' },
  { href: '/catalog', label: 'Katalogu i Projekteve' },
  { href: '/materials', label: 'Materialet' },
  { href: '/notifications', label: 'Njoftimet' },
];

// Ikone kompakte rifreskimi per butonin "Sinkronizo me AD" (pa varesi te jashtme)
function RefreshIcon({ spinning }: { spinning: boolean }) {
  return (
    <svg
      className={`h-3.5 w-3.5 ${spinning ? 'animate-spin' : ''}`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 12a9 9 0 1 1-2.64-6.36" />
      <path d="M21 3v6h-6" />
    </svg>
  );
}

export default function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const pathname = usePathname();
  const {
    user,
    school_role,
    availableRoles,
    unreadCount,
    loading,
    switchingRole,
    syncingAd,
    switchRole,
    syncAdSelf,
    logout,
  } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [adFeedback, setAdFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Rolet mbikqyrese (Admin, Drejtoria, Zyra_Mesimore, Shef_Departamenti) shohin panelin Administrimi/Raporte
  const navItems =
    school_role === 'Admin' ||
    school_role === 'Drejtoria' ||
    school_role === 'Zyra_Mesimore' ||
    school_role === 'Shef_Departamenti'
      ? [...BASE_NAV, { href: '/admin', label: 'Administrimi' }]
      : BASE_NAV;

  // Ekzekuton sinkronizimin manual te profilit dhe shfaq rezultatin ne header
  async function handleSyncAd() {
    setAdFeedback(null);
    const result = await syncAdSelf();
    setAdFeedback({ ok: result.ok, text: result.message });
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 print:bg-white md:flex-row">
      {/* Sidebar desktop / drawer mobile (fshehur gjate Print/PDF) */}
      <aside
        className={`${
          menuOpen ? 'block' : 'hidden'
        } w-full border-b border-slate-200 bg-white print:hidden md:block md:w-64 md:shrink-0 md:border-b-0 md:border-r`}
      >
        <div className="flex h-full flex-col p-5">
          <div className="hidden md:block">
            <div className="flex items-center gap-2.5">
              <div className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-xs font-bold text-white">
                KS
              </div>
              <div>
                <div className="text-sm font-semibold text-slate-900">Klubet e Shkollës</div>
                <div className="text-xs text-slate-500">Viti 2026–2027</div>
              </div>
            </div>
          </div>

          <nav className="mt-2 space-y-1 md:mt-7">
            {navItems.map((item) => {
              const active =
                pathname === item.href ||
                (item.href !== '/dashboard' && pathname.startsWith(`${item.href}/`));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMenuOpen(false)}
                  className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition ${
                    active
                      ? 'bg-blue-50 text-blue-700'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.href === '/notifications' && unreadCount > 0 && (
                    <span className="rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-semibold text-white">
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          <div className="mt-auto hidden border-t border-slate-100 pt-4 md:block">
            {user && (
              <div className="space-y-2.5">
                <div className="truncate text-sm font-medium text-slate-900">
                  {user.full_name}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge className="bg-blue-100 text-blue-800">
                    {SCHOOL_ROLE_LABEL[user.school_role]}
                  </Badge>
                  {user.ad_ou && (
                    <Badge className="bg-slate-100 text-slate-600">{user.ad_ou}</Badge>
                  )}
                </div>

                {/* Ndërruesi i roleve per perdoruesit Multi-Group ne Active Directory */}
                {availableRoles.length > 1 && (
                  <div className="pt-1">
                    <label
                      htmlFor="sidebar-role-switcher"
                      className="block text-[11px] font-medium text-slate-500"
                    >
                      Roli aktiv {switchingRole ? '(duke kaluar...)' : ''}
                    </label>
                    <select
                      id="sidebar-role-switcher"
                      value={user.school_role}
                      disabled={switchingRole || syncingAd}
                      onChange={(e) => void switchRole(e.target.value as SchoolRole)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-blue-500 disabled:opacity-60"
                    >
                      {availableRoles.map((role) => (
                        <option key={role} value={role}>
                          {SCHOOL_ROLE_LABEL[role]}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Buton kompakt per sinkronizim manual te grupeve AD te vete perdoruesit */}
                <button
                  type="button"
                  disabled={syncingAd || switchingRole}
                  onClick={() => void handleSyncAd()}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
                >
                  <RefreshIcon spinning={syncingAd} />
                  <span>{syncingAd ? 'Duke sinkronizuar...' : 'Sinkronizo me AD'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void logout()}
                  className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                >
                  Dil nga llogaria
                </button>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3 print:hidden md:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 md:hidden"
            >
              Menu
            </button>
            <span className="text-sm font-semibold text-slate-900 md:hidden">
              Klubet e Shkollës
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {/* Role Switcher i dukshem edhe ne header (mobile / qasje e shpejte) */}
            {user && availableRoles.length > 1 && (
              <div className="flex items-center gap-1.5 md:hidden">
                <label htmlFor="header-role-switcher" className="sr-only">
                  Ndrysho rolin aktiv
                </label>
                <select
                  id="header-role-switcher"
                  value={user.school_role}
                  disabled={switchingRole || syncingAd}
                  onChange={(e) => void switchRole(e.target.value as SchoolRole)}
                  className="rounded-lg border border-blue-200 bg-blue-50 px-2 py-1.5 text-xs font-medium text-blue-800 disabled:opacity-60"
                >
                  {availableRoles.map((role) => (
                    <option key={role} value={role}>
                      {SCHOOL_ROLE_LABEL[role]}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Buton kompakt AD Sync ne header per pajisjet mobile */}
            {user && (
              <button
                type="button"
                disabled={syncingAd || switchingRole}
                onClick={() => void handleSyncAd()}
                title="Sinkronizo grupet me Active Directory"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 md:hidden"
              >
                <RefreshIcon spinning={syncingAd} />
                <span className="sr-only sm:not-sr-only">AD</span>
              </button>
            )}

            <Link
              href="/notifications"
              className="relative inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
            >
              <span>Njoftimet</span>
              {unreadCount > 0 && (
                <span className="rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </Link>
            <div className="hidden text-right sm:block">
              <div className="text-xs font-medium text-slate-900">
                {user ? user.full_name : loading ? 'Duke ngarkuar...' : '—'}
              </div>
              <div className="text-[11px] text-slate-500">
                {user ? SCHOOL_ROLE_LABEL[user.school_role] : ''}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void logout()}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 md:hidden"
            >
              Dil
            </button>
          </div>
        </header>

        {/* Mesazh feedback per sinkronizimin manual me AD */}
        {adFeedback && (
          <div
            className={`mx-4 mt-4 flex items-center justify-between gap-2 rounded-lg border px-4 py-2.5 text-xs print:hidden md:mx-8 ${
              adFeedback.ok
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-red-200 bg-red-50 text-red-800'
            }`}
          >
            <span>{adFeedback.text}</span>
            <button
              type="button"
              onClick={() => setAdFeedback(null)}
              className="font-semibold opacity-70 hover:opacity-100"
            >
              ×
            </button>
          </div>
        )}

        <main className="flex-1 p-4 print:p-0 md:p-8">
          {loading ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Duke verifikuar sesionin tuaj...
            </div>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  );
}
