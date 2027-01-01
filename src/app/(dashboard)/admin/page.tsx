'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { Badge } from '@/components/badge';
import { DepartmentsTab } from '@/components/departments-tab';
import { StudentPoliciesTab } from '@/components/student-policies-tab';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import {
  ACADEMIC_YEAR_STATUS_CLASS,
  ACADEMIC_YEAR_STATUS_LABEL,
  CLUB_STATUS_CLASS,
  CLUB_STATUS_LABEL,
  formatBytes,
  formatDateTime,
  SYSTEM_SETTING_FALLBACK_NOTE,
} from '@/lib/format';
import type {
  AcademicYear,
  AcademicYearReportResponse,
  AdGroupMapping,
  AdSyncResponse,
  AuditLogItem,
  BackupRunItem,
  ClubReportRow,
  ReportsClubsResponse,
  SystemSettingItem,
} from '@/lib/types';

type AdminTab = 'years' | 'departments' | 'reports' | 'policies' | 'settings' | 'ad' | 'backups' | 'audit';

export default function AdminPage() {
  const { school_role } = useAuth();
  const isAdmin = school_role === 'Admin';
  const canReadAudit = isAdmin || school_role === 'Drejtoria';
  const canManagePolicies = isAdmin || school_role === 'Zyra_Mesimore';
  // Zyra_Mesimore dhe Shef_Departamenti kane akses te Raportet, Vitet shkollore (dhe Kuotat per Zyren Mesimore)
  const isAllowed =
    canReadAudit ||
    school_role === 'Zyra_Mesimore' ||
    school_role === 'Shef_Departamenti';

  // Tab-i i parazgjedhur per Zyra_Mesimore eshte "Kuotat & Lejet e Nxenesve"
  const [tab, setTab] = useState<AdminTab>(
    isAdmin
      ? 'years'
      : school_role === 'Zyra_Mesimore'
        ? 'policies'
        : canReadAudit
          ? 'audit'
          : 'reports',
  );
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [years, setYears] = useState<AcademicYear[]>([]);
  const [settings, setSettings] = useState<SystemSettingItem[]>([]);
  const [settingDrafts, setSettingDrafts] = useState<Record<string, string>>({});
  const [mappings, setMappings] = useState<AdGroupMapping[]>([]);
  const [backups, setBackups] = useState<BackupRunItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);

  // Gjendja e raporteve te detajuara (Admin & Drejtoria)
  const [reportYearFilter, setReportYearFilter] = useState('');
  const [clubsReport, setClubsReport] = useState<ClubReportRow[]>([]);
  const [clubsReportStatus, setClubsReportStatus] = useState<string>('ok');
  const [selectedYearReportId, setSelectedYearReportId] = useState('');
  const [yearReport, setYearReport] = useState<AcademicYearReportResponse | null>(null);
  const [reportsLoading, setReportsLoading] = useState(false);
  const [syncingAllAd, setSyncingAllAd] = useState(false);

  // New academic year form
  const [newYearCode, setNewYearCode] = useState('');
  const [newYearStart, setNewYearStart] = useState('2027-09-01');
  const [newYearEnd, setNewYearEnd] = useState('2028-06-30');

  // Gjendja e editimit per nje vit shkollor 'planned'
  const [editingYearId, setEditingYearId] = useState<string | null>(null);
  const [editYearCode, setEditYearCode] = useState('');
  const [editYearStart, setEditYearStart] = useState('');
  const [editYearEnd, setEditYearEnd] = useState('');

  const loadAll = useCallback(async () => {
    if (!isAllowed) return;
    try {
      const yRes = await apiRequest<{ items: AcademicYear[] }>('/academic-years');
      setYears(yRes.items);
      if (yRes.items.length > 0) {
        const active = yRes.items.find((y) => y.status === 'active') ?? yRes.items[0];
        setSelectedYearReportId((prev) => prev || active.id);
      }

      if (canReadAudit) {
        const aRes = await apiRequest<{ items: AuditLogItem[] }>('/core/audit-logs?page=1&limit=40');
        setAuditLogs(aRes.items);
      }

      if (isAdmin) {
        const [sRes, mRes, bRes] = await Promise.all([
          apiRequest<{ settings: SystemSettingItem[] }>('/core/settings'),
          apiRequest<{ mappings: AdGroupMapping[] }>('/auth/ad-mappings'),
          apiRequest<{ items: BackupRunItem[] }>('/core/backups?page=1&limit=30'),
        ]);
        setSettings(sRes.settings);
        const drafts: Record<string, string> = {};
        for (const s of sRes.settings) {
          drafts[s.key] = JSON.stringify(s.value);
        }
        setSettingDrafts(drafts);
        setMappings(mRes.mappings);
        setBackups(bRes.items);
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi ngarkimi i panelit admin.',
      });
    }
  }, [isAllowed, isAdmin, canReadAudit]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Ngarkon raportin e detajuar te klubeve dhe raportin e vitit shkollor te zgjedhur
  const loadReports = useCallback(async () => {
    if (!isAllowed) return;
    setReportsLoading(true);
    try {
      const qs = reportYearFilter
        ? `?academic_year_id=${encodeURIComponent(reportYearFilter)}`
        : '';
      const cRes = await apiRequest<ReportsClubsResponse>(`/core/reports/clubs${qs}`);
      setClubsReport(cRes.clubs);
      setClubsReportStatus(cRes.source_status);

      if (selectedYearReportId) {
        const yRep = await apiRequest<AcademicYearReportResponse>(
          `/core/reports/academic-years/${encodeURIComponent(selectedYearReportId)}`,
        );
        setYearReport(yRep);
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi ngarkimi i raporteve.',
      });
    } finally {
      setReportsLoading(false);
    }
  }, [isAllowed, reportYearFilter, selectedYearReportId]);

  useEffect(() => {
    if (tab === 'reports') {
      void loadReports();
    }
  }, [tab, loadReports]);

  if (!isAllowed) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        Nuk keni leje për të hyrë në panelin e administrimit.
      </div>
    );
  }

  async function handleCreateYear(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiRequest('/academic-years', {
        method: 'POST',
        body: JSON.stringify({
          code: newYearCode.trim(),
          starts_on: newYearStart,
          ends_on: newYearEnd,
        }),
      });
      setNewYearCode('');
      setFeedback({ type: 'ok', text: 'Viti shkollor u krijua.' });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof ApiClientError ? err.message : 'Gabim.' });
    }
  }

  async function handleYearAction(id: string, action: 'activate' | 'archive') {
    setFeedback(null);
    try {
      await apiRequest(`/academic-years/${id}/${action}`, { method: 'POST' });
      setFeedback({
        type: 'ok',
        text: action === 'activate' ? 'Viti shkollor u aktivizua.' : 'Viti shkollor u arkivua.',
      });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof ApiClientError ? err.message : 'Gabim.' });
    }
  }

  // Hap formularin e editimit per nje vit shkollor 'planned'
  function startEditYear(year: AcademicYear) {
    setEditingYearId(year.id);
    setEditYearCode(year.code);
    setEditYearStart(year.starts_on);
    setEditYearEnd(year.ends_on);
    setFeedback(null);
  }

  // Ruan ndryshimet e vitit shkollor 'planned' (PATCH /api/v1/academic-years/:id)
  async function handleUpdateYear(e: React.FormEvent) {
    e.preventDefault();
    if (!editingYearId) return;
    setFeedback(null);
    try {
      await apiRequest(`/academic-years/${editingYearId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          code: editYearCode.trim(),
          starts_on: editYearStart,
          ends_on: editYearEnd,
        }),
      });
      setEditingYearId(null);
      setFeedback({ type: 'ok', text: 'Viti shkollor u përditësua me sukses.' });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi përditësimi i vitit shkollor.',
      });
    }
  }

  // Fshin nje vit shkollor 'planned' qe nuk ka klube ose projekte te lidhura
  async function handleDeleteYear(year: AcademicYear) {
    if (
      !window.confirm(
        `Jeni i sigurt që dëshironi të fshini vitin shkollor "${year.code}"? Kjo lejohet vetëm për vitet "planned" pa klube apo projekte.`,
      )
    ) {
      return;
    }
    setFeedback(null);
    try {
      await apiRequest(`/academic-years/${year.id}`, { method: 'DELETE' });
      if (editingYearId === year.id) {
        setEditingYearId(null);
      }
      setFeedback({ type: 'ok', text: `Viti shkollor "${year.code}" u fshi.` });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi fshirja e vitit shkollor.',
      });
    }
  }

  async function handleSaveSetting(key: string) {
    setFeedback(null);
    try {
      const parsedValue = JSON.parse(settingDrafts[key] ?? 'null');
      await apiRequest(`/core/settings/${key}`, {
        method: 'PATCH',
        body: JSON.stringify({ value: parsedValue }),
      });
      setFeedback({ type: 'ok', text: `Cilësimi "${key}" u përditësua.` });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Vlera JSON nuk është e vlefshme.',
      });
    }
  }

  function handleAddMappingRow() {
    setMappings((prev) => [
      ...prev,
      {
        ad_group_name: '',
        ad_group_dn: null,
        env_var_key: null,
        mapped_school_role: 'Nxenes',
        priority: 1,
        is_active: true,
      },
    ]);
  }

  function handleRemoveMappingRow(idx: number) {
    if (mappings.length <= 1) {
      setFeedback({
        type: 'err',
        text: 'Duhet të mbetet të paktën 1 mapim i grupit AD.',
      });
      return;
    }
    setMappings((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleSaveMappings() {
    setFeedback(null);
    const hasEmpty = mappings.some((m) => !m.ad_group_name.trim());
    if (hasEmpty) {
      setFeedback({
        type: 'err',
        text: 'Emri i grupit AD nuk mund të jetë bosh.',
      });
      return;
    }
    try {
      await apiRequest('/auth/ad-mappings', {
        method: 'PUT',
        body: JSON.stringify({
          mappings: mappings.map((m) => ({
            ad_group_name: m.ad_group_name.trim(),
            ad_group_dn: m.ad_group_dn ?? null,
            env_var_key: m.env_var_key ?? null,
            mapped_school_role: m.mapped_school_role,
            priority: Number(m.priority),
            is_active: m.is_active,
          })),
        }),
      });
      setFeedback({ type: 'ok', text: 'Mapimet e grupeve AD u ruajtën.' });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof ApiClientError ? err.message : 'Gabim.' });
    }
  }

  const tabs: Array<{ key: AdminTab; label: string }> = isAdmin
    ? [
        { key: 'years', label: 'Vitet shkollore' },
        { key: 'departments', label: 'Departamentet' },
        { key: 'reports', label: 'Raportet' },
        { key: 'policies', label: 'Kuotat & Lejet e Nxënësve' },
        { key: 'settings', label: 'Cilësimet' },
        { key: 'ad', label: 'AD Mappings' },
        { key: 'backups', label: 'Backup-et' },
        { key: 'audit', label: 'Audit Log' },
      ]
    : canReadAudit
      ? [
          { key: 'years', label: 'Vitet shkollore' },
          { key: 'departments', label: 'Departamentet' },
          { key: 'reports', label: 'Raportet' },
          { key: 'audit', label: 'Audit Log' },
        ]
      : canManagePolicies
        ? [
            { key: 'policies', label: 'Kuotat & Lejet e Nxënësve' },
            { key: 'departments', label: 'Departamentet' },
            { key: 'reports', label: 'Raportet' },
            { key: 'years', label: 'Vitet shkollore' },
          ]
        : [
            { key: 'reports', label: 'Raportet' },
            { key: 'departments', label: 'Departamentet' },
            { key: 'years', label: 'Vitet shkollore' },
          ];

  // Sinkronizon te gjithe perdoruesit me Active Directory (vetem Admin)
  async function handleSyncAllAd() {
    setFeedback(null);
    setSyncingAllAd(true);
    try {
      const res = await apiRequest<AdSyncResponse>('/auth/sync-ad', {
        method: 'POST',
        body: JSON.stringify({ scope: 'all' }),
      });
      const adOffline = res.results.some((r) => r.status === 'ad_unavailable');
      setFeedback({
        type: adOffline ? 'err' : 'ok',
        text: adOffline
          ? `Sinkronizimi u ndërpre (Active Directory i paarritshëm). Të sinkronizuar deri tani: ${res.synced_count}.`
          : `Sinkronizimi me AD përfundoi: ${res.synced_count} të sinkronizuar, ${res.role_changed_count} me rol të përditësuar, ${res.disabled_count} të çaktivizuar.`,
      });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'err',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'Dështoi sinkronizimi i plotë me Active Directory.',
      });
    } finally {
      setSyncingAllAd(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Administrimi</h1>
          <p className="mt-1 text-sm text-slate-600">
            {isAdmin
              ? 'Menaxhimi i viteve shkollore, raporteve, cilësimeve, grupeve AD, backup-eve dhe audit log.'
              : school_role === 'Drejtoria'
                ? 'Pamje me lexim (Drejtoria) për vitet shkollore, raportet dhe audit log.'
                : school_role === 'Shef_Departamenti'
                  ? 'Pamje me lexim (Shef Departamenti) për raportet e shkollës dhe vitet shkollore.'
                  : 'Menaxhimi i kuotave dhe lejeve të nxënësve (Zyra Mësimore), raportet dhe vitet shkollore.'}
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            disabled={syncingAllAd}
            onClick={() => void handleSyncAllAd()}
            className="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-100 disabled:opacity-60"
          >
            <svg
              className={`h-3.5 w-3.5 ${syncingAllAd ? 'animate-spin' : ''}`}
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
            <span>
              {syncingAllAd ? 'Duke sinkronizuar me AD...' : 'Sinkronizo të gjithë me AD'}
            </span>
          </button>
        )}
      </div>

      {feedback && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`rounded-lg px-4 py-2 text-sm font-medium ${
              tab === t.key
                ? 'bg-blue-600 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'years' && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          {isAdmin && (
            <form onSubmit={handleCreateYear} className="grid grid-cols-1 gap-2 sm:grid-cols-4">
              <input
                required
                value={newYearCode}
                onChange={(e) => setNewYearCode(e.target.value)}
                placeholder="2027-2028"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                required
                type="date"
                value={newYearStart}
                onChange={(e) => setNewYearStart(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                required
                type="date"
                value={newYearEnd}
                onChange={(e) => setNewYearEnd(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white"
              >
                + Krijo vit
              </button>
            </form>
          )}

          <ul className="divide-y divide-slate-100">
            {years.map((y) => (
              <li key={y.id} className="space-y-3 py-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="font-semibold text-slate-900">{y.code}</span>{' '}
                    <span className="text-xs text-slate-500">
                      ({y.starts_on} → {y.ends_on})
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge className={ACADEMIC_YEAR_STATUS_CLASS[y.status]}>
                      {ACADEMIC_YEAR_STATUS_LABEL[y.status]}
                    </Badge>
                    {isAdmin && y.status === 'planned' && (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleYearAction(y.id, 'activate')}
                          className="rounded border border-emerald-300 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-50"
                        >
                          Aktivizo
                        </button>
                        <button
                          type="button"
                          onClick={() => startEditYear(y)}
                          className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Ndrysho
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteYear(y)}
                          className="rounded border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                        >
                          Fshi
                        </button>
                      </>
                    )}
                    {isAdmin && y.status === 'active' && (
                      <button
                        type="button"
                        onClick={() => void handleYearAction(y.id, 'archive')}
                        className="rounded border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                      >
                        Arkivo
                      </button>
                    )}
                  </div>
                </div>

                {isAdmin && editingYearId === y.id && (
                  <form
                    onSubmit={handleUpdateYear}
                    className="grid grid-cols-1 gap-2 rounded-lg border border-blue-200 bg-blue-50/50 p-3 sm:grid-cols-5"
                  >
                    <input
                      required
                      value={editYearCode}
                      onChange={(e) => setEditYearCode(e.target.value)}
                      placeholder="Kodi (p.sh. 2027-2028)"
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                    />
                    <input
                      required
                      type="date"
                      value={editYearStart}
                      onChange={(e) => setEditYearStart(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                    />
                    <input
                      required
                      type="date"
                      value={editYearEnd}
                      onChange={(e) => setEditYearEnd(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      Ruaj
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingYearId(null)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Anulo
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {tab === 'departments' && <DepartmentsTab isAdmin={isAdmin} />}

      {tab === 'policies' && canManagePolicies && <StudentPoliciesTab years={years} />}

      {tab === 'reports' && (
        <section className="space-y-6">
          {clubsReportStatus !== 'ok' && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
              Shërbimi i klubeve (clubC) nuk është momentan online; raportet mund të jenë jo të plota.
            </div>
          )}

          {/* Raporti i detajuar i klubeve */}
          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Raporti i Klubeve</h2>
                <p className="text-xs text-slate-500">
                  Pjesëmarrja, kapaciteti, kërkesat, materialet dhe projektet sipas klubit.
                </p>
              </div>
              <select
                value={reportYearFilter}
                onChange={(e) => setReportYearFilter(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              >
                <option value="">Të gjitha vitet shkollore</option>
                {years.map((y) => (
                  <option key={y.id} value={y.id}>
                    {y.code} ({ACADEMIC_YEAR_STATUS_LABEL[y.status]})
                  </option>
                ))}
              </select>
            </div>

            {reportsLoading ? (
              <div className="py-4 text-xs text-slate-500">Duke ngarkuar raportet...</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-3 py-2.5">Klubi</th>
                      <th className="px-3 py-2.5">Viti</th>
                      <th className="px-3 py-2.5">Përgjegjësi</th>
                      <th className="px-3 py-2.5">Nxënës</th>
                      <th className="px-3 py-2.5">Kërkesa</th>
                      <th className="px-3 py-2.5">Materiale</th>
                      <th className="px-3 py-2.5">Projekte</th>
                      <th className="px-3 py-2.5">Kuize / Pajisje</th>
                      <th className="px-3 py-2.5">Raporte / Nivele</th>
                      <th className="px-3 py-2.5">PO / Rezervime</th>
                      <th className="px-3 py-2.5">Statusi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {clubsReport.length === 0 ? (
                      <tr>
                        <td colSpan={11} className="px-3 py-6 text-center text-slate-500">
                          Nuk ka të dhëna për filtrin e zgjedhur.
                        </td>
                      </tr>
                    ) : (
                      clubsReport.map((c) => (
                        <tr key={c.id}>
                          <td className="px-3 py-2.5">
                            <div className="font-medium text-slate-900">{c.name}</div>
                            {c.department_name && (
                              <div className="text-[11px] text-indigo-700">{c.department_name}</div>
                            )}
                          </td>
                          <td className="px-3 py-2.5">{c.academic_year_code}</td>
                          <td className="px-3 py-2.5">{c.owner?.full_name ?? '—'}</td>
                          <td className="px-3 py-2.5">
                            {c.active_student_count}
                            {c.max_members ? ` / ${c.max_members}` : ''}
                          </td>
                          <td className="px-3 py-2.5">{c.pending_requests_count}</td>
                          <td className="px-3 py-2.5">{c.materials_count}</td>
                          <td className="px-3 py-2.5">
                            {c.projects_count} ({c.evaluated_projects_count} vlerësuar)
                          </td>
                          {/* Metrikat e shtuara #37/#38 per kuize, pajisje, raporte, kerkesa niveli, PO dhe rezervime */}
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            {c.quizzes_count ?? 0} kuize · {c.equipment_count ?? 0} pajisje
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            {c.pending_reports_count ?? 0} rap. · {c.pending_level_requests_count ?? 0} niv.
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            {c.open_purchase_orders_count ?? 0} PO · {c.active_reservations_count ?? 0} rez.
                          </td>
                          <td className="px-3 py-2.5">
                            <Badge className={CLUB_STATUS_CLASS[c.status]}>
                              {CLUB_STATUS_LABEL[c.status]}
                            </Badge>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Raporti historik/permbledhes per nje vit shkollor */}
          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Raporti sipas Vitit Shkollor
                </h2>
                <p className="text-xs text-slate-500">
                  Përmbledhje historike dhe krahasuese për vitin e zgjedhur.
                </p>
              </div>
              <select
                value={selectedYearReportId}
                onChange={(e) => setSelectedYearReportId(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              >
                {years.map((y) => (
                  <option key={y.id} value={y.id}>
                    {y.code} ({ACADEMIC_YEAR_STATUS_LABEL[y.status]})
                  </option>
                ))}
              </select>
            </div>

            {yearReport?.report ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[11px] text-slate-500">Klube gjithsej</div>
                  <div className="mt-1 text-lg font-semibold text-slate-900">
                    {yearReport.report.summary.club_count}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Arkivuar: {yearReport.report.summary.archived_club_count}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[11px] text-slate-500">Nxënës unikë</div>
                  <div className="mt-1 text-lg font-semibold text-slate-900">
                    {yearReport.report.summary.unique_students}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Anëtarësime: {yearReport.report.summary.student_memberships}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[11px] text-slate-500">Materiale aktive</div>
                  <div className="mt-1 text-lg font-semibold text-slate-900">
                    {yearReport.report.summary.materials_count}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[11px] text-slate-500">Projekte</div>
                  <div className="mt-1 text-lg font-semibold text-slate-900">
                    {yearReport.report.summary.projects_count}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Vlerësuar: {yearReport.report.summary.evaluated_projects_count}
                  </div>
                </div>
                {/* Kartat shtese #37/#38 nga /internal/stats/academic-years/:yearId */}
                {yearReport.report.summary.quizzes && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <div className="text-[11px] text-slate-500">Kuize &amp; Tentativa</div>
                    <div className="mt-1 text-lg font-semibold text-slate-900">
                      {yearReport.report.summary.quizzes.total_active}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Shkollë: {yearReport.report.summary.quizzes.school_published} · Klub:{' '}
                      {yearReport.report.summary.quizzes.club_published} · Tentativa:{' '}
                      {yearReport.report.summary.quizzes.total_attempts}
                    </div>
                  </div>
                )}
                {yearReport.report.summary.levels && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <div className="text-[11px] text-slate-500">Nivelet e Nxënësve</div>
                    <div className="mt-1 text-sm font-semibold text-slate-900">
                      M: {yearReport.report.summary.levels.medium} · H:{' '}
                      {yearReport.report.summary.levels.hard} · L:{' '}
                      {yearReport.report.summary.levels.legendary}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Kërkesa në pritje: {yearReport.report.summary.levels.pending_requests}
                    </div>
                  </div>
                )}
                {yearReport.report.summary.reports && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <div className="text-[11px] text-slate-500">Raporte Periodike</div>
                    <div className="mt-1 text-lg font-semibold text-slate-900">
                      {yearReport.report.summary.reports.total}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Në pritje: {yearReport.report.summary.reports.pending_review} · Aprovuar:{' '}
                      {yearReport.report.summary.reports.approved}
                    </div>
                  </div>
                )}
                {yearReport.report.summary.equipment && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <div className="text-[11px] text-slate-500">Inventari i Pajisjeve</div>
                    <div className="mt-1 text-lg font-semibold text-slate-900">
                      {yearReport.report.summary.equipment.active_items}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Mirëmbajtje: {yearReport.report.summary.equipment.needs_maintenance} · Jashtë përdor.:{' '}
                      {yearReport.report.summary.equipment.out_of_service}
                    </div>
                  </div>
                )}
                {yearReport.report.summary.purchase_orders && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <div className="text-[11px] text-slate-500">Fletë-Porositë</div>
                    <div className="mt-1 text-lg font-semibold text-slate-900">
                      {yearReport.report.summary.purchase_orders.total}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Pritje dept: {yearReport.report.summary.purchase_orders.pending_dept} · Porositur:{' '}
                      {yearReport.report.summary.purchase_orders.ordered} · Dorëzuar:{' '}
                      {yearReport.report.summary.purchase_orders.delivered}
                    </div>
                  </div>
                )}
                {yearReport.report.summary.equipment_reservations && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <div className="text-[11px] text-slate-500">Rezervime Pajisjesh</div>
                    <div className="mt-1 text-sm font-semibold text-slate-900">
                      Pritje: {yearReport.report.summary.equipment_reservations.pending} · Konfirm.:{' '}
                      {yearReport.report.summary.equipment_reservations.confirmed}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Në përdorim (checked_out):{' '}
                      {yearReport.report.summary.equipment_reservations.checked_out}
                    </div>
                  </div>
                )}
                {yearReport.report.summary.catalog && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <div className="text-[11px] text-slate-500">Katalogu Publik &amp; Match</div>
                    <div className="mt-1 text-lg font-semibold text-slate-900">
                      {yearReport.report.summary.catalog.published_topics} tema
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Tema pritje: {yearReport.report.summary.catalog.pending_topics} · Match pritje:{' '}
                      {yearReport.report.summary.catalog.pending_matches} · Aprov.:{' '}
                      {yearReport.report.summary.catalog.approved_matches}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="text-xs text-slate-500">
                Zgjidhni një vit shkollor për të parë përmbledhjen.
              </div>
            )}
          </div>
        </section>
      )}

      {tab === 'settings' && isAdmin && (
        <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
          {settings.map((s) => (
            <div key={s.key} className="grid grid-cols-1 items-center gap-2 border-b border-slate-100 pb-3 md:grid-cols-3">
              <div>
                <div className="flex flex-wrap items-center gap-1.5 text-sm font-medium text-slate-900">
                  <span>{s.key}</span>
                  {s.key in SYSTEM_SETTING_FALLBACK_NOTE && (
                    <Badge className="bg-indigo-50 text-indigo-700">Fallback global</Badge>
                  )}
                </div>
                <div className="text-xs text-slate-500">
                  {SYSTEM_SETTING_FALLBACK_NOTE[s.key] ?? s.description}
                </div>
              </div>
              <input
                value={settingDrafts[s.key] ?? ''}
                onChange={(e) =>
                  setSettingDrafts((prev) => ({ ...prev, [s.key]: e.target.value }))
                }
                className="rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => void handleSaveSetting(s.key)}
                  className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  Ruaj
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      {tab === 'ad' && isAdmin && (
        <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
            <p className="text-xs text-slate-600">
              Mapimi i grupeve Active Directory me rolin bazë të shkollës (prioriteti më i lartë fiton).
            </p>
            <button
              type="button"
              onClick={handleAddMappingRow}
              className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
            >
              + Shto grup
            </button>
          </div>
          {mappings.map((m, idx) => (
            <div key={m.id ?? `new-${idx}`} className="grid grid-cols-1 items-center gap-2 sm:grid-cols-5">
              <input
                value={m.ad_group_name}
                placeholder="Emri i grupit AD"
                onChange={(e) =>
                  setMappings((prev) =>
                    prev.map((item, i) => (i === idx ? { ...item, ad_group_name: e.target.value } : item)),
                  )
                }
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
              <select
                value={m.mapped_school_role}
                onChange={(e) =>
                  setMappings((prev) =>
                    prev.map((item, i) =>
                      i === idx ? { ...item, mapped_school_role: e.target.value as AdGroupMapping['mapped_school_role'] } : item,
                    ),
                  )
                }
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              >
                <option value="Admin">Admin</option>
                <option value="Drejtoria">Drejtoria</option>
                <option value="Zyra_Mesimore">Zyra Mësimore</option>
                <option value="Shef_Departamenti">Shef Departamenti</option>
                <option value="Mesues">Mësues</option>
                <option value="Nxenes">Nxënës</option>
              </select>
              <input
                type="number"
                min={1}
                value={m.priority}
                onChange={(e) =>
                  setMappings((prev) =>
                    prev.map((item, i) => (i === idx ? { ...item, priority: Number(e.target.value) } : item)),
                  )
                }
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={m.is_active}
                  onChange={(e) =>
                    setMappings((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, is_active: e.target.checked } : item)),
                    )
                  }
                />
                Aktiv
              </label>
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={mappings.length <= 1}
                  onClick={() => handleRemoveMappingRow(idx)}
                  className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Fshi
                </button>
              </div>
            </div>
          ))}
          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={() => void handleSaveMappings()}
              className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white"
            >
              Ruaj mapimet AD
            </button>
          </div>
        </section>
      )}

      {tab === 'backups' && isAdmin && (
        <section className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3">Target</th>
                <th className="px-4 py-3">Statusi</th>
                <th className="px-4 py-3">Madhësia</th>
                <th className="px-4 py-3">Përfunduar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {backups.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                    Nuk ka ende raporte backup-i.
                  </td>
                </tr>
              ) : (
                backups.map((b) => (
                  <tr key={b.id}>
                    <td className="px-4 py-3 font-medium text-slate-900">{b.target}</td>
                    <td className="px-4 py-3">
                      <Badge className={b.status === 'ok' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}>
                        {b.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">{formatBytes(b.size_bytes)}</td>
                    <td className="px-4 py-3">{formatDateTime(b.finished_at)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </section>
      )}

      {tab === 'audit' && (
        <section className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3">Koha</th>
                <th className="px-4 py-3">Shërbimi</th>
                <th className="px-4 py-3">Veprimi</th>
                <th className="px-4 py-3">Përdoruesi</th>
                <th className="px-4 py-3">Resursi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                    Nuk ka evente në audit log.
                  </td>
                </tr>
              ) : (
                auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="px-4 py-3 text-slate-500">{formatDateTime(log.created_at)}</td>
                    <td className="px-4 py-3">{log.service}</td>
                    <td className="px-4 py-3 font-mono text-slate-900">{log.action}</td>
                    <td className="px-4 py-3">{log.actor?.full_name ?? log.actor_id ?? 'Sistem'}</td>
                    <td className="px-4 py-3">
                      {log.resource_type} {log.resource_id ? `(${log.resource_id.slice(0, 8)})` : ''}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
