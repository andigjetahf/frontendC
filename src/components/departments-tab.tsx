'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Badge } from '@/components/badge';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import {
  DEPARTMENT_STATUS_CLASS,
  DEPARTMENT_STATUS_LABEL,
  SCHOOL_ROLE_LABEL,
} from '@/lib/format';
import type {
  DepartmentEffectiveLimits,
  DepartmentItem,
  DepartmentsListResponse,
  UserSearchResult,
} from '@/lib/types';

type SelectedHead = {
  id: string;
  name: string;
  username: string;
  school_role: string;
};

/**
 * Tab-i "Departamentet" ne /admin (Perditesimi #44):
 *  - Lexohet nga Admin dhe te gjitha rolet mbikqyrese (Drejtoria, Zyra_Mesimore, Shef_Departamenti).
 *  - CRUD i plote vetem per Admin: krijim, editim, caktim i head_user_id (me paralajmerim
 *    nese nuk ka ende rolin AD Shef_Departamenti), kufij dinamike opsionale (fallback te
 *    core.system_settings) dhe arkivim/fshirje.
 */
export function DepartmentsTab({ isAdmin }: { isAdmin: boolean }) {
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [globalDefaults, setGlobalDefaults] = useState<DepartmentEffectiveLimits>({
    max_clubs_per_student: 3,
    max_projects_per_student: 2,
    default_team_min: 2,
    default_team_max: 5,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'warn' | 'err'; text: string } | null>(
    null,
  );

  // Gjendja e formularit te krijimit/editimit
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [code, setCode] = useState('');
  const [slug, setSlug] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [maxClubs, setMaxClubs] = useState('');
  const [maxProjects, setMaxProjects] = useState('');
  const [teamMin, setTeamMin] = useState('');
  const [teamMax, setTeamMax] = useState('');
  const [isActive, setIsActive] = useState(true);

  // Kerkimi i stafit per head_user_id (/auth/users/search)
  const [selectedHead, setSelectedHead] = useState<SelectedHead | null>(null);
  const [headQuery, setHeadQuery] = useState('');
  const [headResults, setHeadResults] = useState<UserSearchResult[]>([]);
  const [searchingHead, setSearchingHead] = useState(false);
  const [showHeadDropdown, setShowHeadDropdown] = useState(false);
  const headBoxRef = useRef<HTMLDivElement | null>(null);

  const loadDepartments = useCallback(async () => {
    setLoading(true);
    try {
      const qs = isAdmin ? '?include_archived=true' : '';
      const res = await apiRequest<DepartmentsListResponse>(`/departments${qs}`);
      setDepartments(res.items);
      if (res.global_defaults) {
        setGlobalDefaults(res.global_defaults);
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'Nuk u arrit ngarkimi i departamenteve.',
      });
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    void loadDepartments();
  }, [loadDepartments]);

  // Mbyll dropdown-in e kerkimit kur klikohet jashte fushes
  useEffect(() => {
    function handleOutside(event: MouseEvent) {
      if (headBoxRef.current && !headBoxRef.current.contains(event.target as Node)) {
        setShowHeadDropdown(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Kerkim me debounce (250ms) vetem per stafin (jo Nxenes); prioritizon Shef_Departamenti
  useEffect(() => {
    if (!isAdmin || !showForm || selectedHead) {
      setHeadResults([]);
      setSearchingHead(false);
      return;
    }
    const q = headQuery.trim();
    if (q.length < 2) {
      setHeadResults([]);
      setSearchingHead(false);
      return;
    }

    let cancelled = false;
    setSearchingHead(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await apiRequest<{ users: UserSearchResult[] }>(
          `/auth/users/search?q=${encodeURIComponent(q)}&limit=20`,
        );
        if (!cancelled) {
          const staffOnly = res.users.filter((u) => u.school_role !== 'Nxenes');
          staffOnly.sort((a, b) => {
            if (a.school_role === 'Shef_Departamenti' && b.school_role !== 'Shef_Departamenti') {
              return -1;
            }
            if (a.school_role !== 'Shef_Departamenti' && b.school_role === 'Shef_Departamenti') {
              return 1;
            }
            return a.name.localeCompare(b.name);
          });
          setHeadResults(staffOnly);
          setShowHeadDropdown(true);
        }
      } catch {
        if (!cancelled) setHeadResults([]);
      } finally {
        if (!cancelled) setSearchingHead(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [headQuery, selectedHead, isAdmin, showForm]);

  function resetForm() {
    setEditingId(null);
    setCode('');
    setSlug('');
    setName('');
    setDescription('');
    setMaxClubs('');
    setMaxProjects('');
    setTeamMin('');
    setTeamMax('');
    setIsActive(true);
    setSelectedHead(null);
    setHeadQuery('');
    setHeadResults([]);
    setShowHeadDropdown(false);
  }

  function startCreate() {
    resetForm();
    setShowForm(true);
    setFeedback(null);
  }

  function startEdit(dept: DepartmentItem) {
    setEditingId(dept.id);
    setCode(dept.code);
    setSlug(dept.slug);
    setName(dept.name);
    setDescription(dept.description ?? '');
    setMaxClubs(dept.max_clubs_per_student !== null ? String(dept.max_clubs_per_student) : '');
    setMaxProjects(
      dept.max_projects_per_student !== null ? String(dept.max_projects_per_student) : '',
    );
    setTeamMin(dept.default_team_min !== null ? String(dept.default_team_min) : '');
    setTeamMax(dept.default_team_max !== null ? String(dept.default_team_max) : '');
    setIsActive(dept.is_active);
    setSelectedHead(
      dept.head_user_id
        ? {
            id: dept.head_user_id,
            name: dept.head_user?.full_name ?? dept.head_user_id,
            username: dept.head_user?.username ?? '',
            school_role: dept.head_user?.school_role ?? '—',
          }
        : null,
    );
    setHeadQuery('');
    setHeadResults([]);
    setShowForm(true);
    setFeedback(null);
  }

  function parseNullableInt(raw: string): number | null {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    return Number(trimmed);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    const parsedMaxClubs = parseNullableInt(maxClubs);
    const parsedMaxProjects = parseNullableInt(maxProjects);
    const parsedTeamMin = parseNullableInt(teamMin);
    const parsedTeamMax = parseNullableInt(teamMax);

    if (
      parsedTeamMin !== null &&
      parsedTeamMax !== null &&
      parsedTeamMin > parsedTeamMax
    ) {
      setFeedback({
        type: 'err',
        text: 'Numri minimal i anëtarëve të ekipit nuk mund të jetë më i madh se maksimumi.',
      });
      return;
    }

    setSaving(true);
    try {
      if (editingId) {
        const res = await apiRequest<{ department: DepartmentItem; warning?: string | null }>(
          `/departments/${editingId}`,
          {
            method: 'PATCH',
            body: JSON.stringify({
              name: name.trim(),
              description: description.trim(),
              head_user_id: selectedHead ? selectedHead.id : null,
              max_clubs_per_student: parsedMaxClubs,
              max_projects_per_student: parsedMaxProjects,
              default_team_min: parsedTeamMin,
              default_team_max: parsedTeamMax,
              is_active: isActive,
            }),
          },
        );
        setShowForm(false);
        resetForm();
        setFeedback({
          type: res.warning ? 'warn' : 'ok',
          text: res.warning
            ? `Departamenti "${res.department.name}" u përditësua. ${res.warning}`
            : `Departamenti "${res.department.name}" u përditësua me sukses.`,
        });
      } else {
        const normalizedCode = code.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
        const normalizedSlug =
          slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-') ||
          normalizedCode.replace(/_/g, '-');
        const res = await apiRequest<{ department: DepartmentItem; warning?: string | null }>(
          '/departments',
          {
            method: 'POST',
            body: JSON.stringify({
              code: normalizedCode,
              slug: normalizedSlug,
              name: name.trim(),
              description: description.trim(),
              head_user_id: selectedHead ? selectedHead.id : null,
              max_clubs_per_student: parsedMaxClubs,
              max_projects_per_student: parsedMaxProjects,
              default_team_min: parsedTeamMin,
              default_team_max: parsedTeamMax,
            }),
          },
        );
        setShowForm(false);
        resetForm();
        setFeedback({
          type: res.warning ? 'warn' : 'ok',
          text: res.warning
            ? `Departamenti "${res.department.name}" u krijua. ${res.warning}`
            : `Departamenti "${res.department.name}" u krijua me sukses.`,
        });
      }
      await loadDepartments();
    } catch (err) {
      setFeedback({
        type: 'err',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'Dështoi ruajtja e departamentit.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteOrArchive(dept: DepartmentItem) {
    const willProbablyDelete =
      (dept.clubs_count ?? 0) === 0 && (dept.topics_count ?? 0) === 0;
    const message = willProbablyDelete
      ? `Jeni i sigurt që dëshironi të fshini departamentin "${dept.name}"?`
      : `Departamenti "${dept.name}" ka histori të lidhur. Do të arkivohet (bëhet jo-aktiv) nëse nuk ka klube/tema aktive. Vazhdojmë?`;
    if (!window.confirm(message)) return;

    setFeedback(null);
    try {
      const res = await apiRequest<{ ok: true; mode: 'deleted' | 'archived' }>(
        `/departments/${dept.id}`,
        { method: 'DELETE' },
      );
      setFeedback({
        type: 'ok',
        text:
          res.mode === 'deleted'
            ? `Departamenti "${dept.name}" u fshi përgjithmonë.`
            : `Departamenti "${dept.name}" u arkivua.`,
      });
      if (editingId === dept.id) {
        setShowForm(false);
        resetForm();
      }
      await loadDepartments();
    } catch (err) {
      setFeedback({
        type: 'err',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'Dështoi arkivimi/fshirja e departamentit.',
      });
    }
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white p-5">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Departamentet e Shkollës</h2>
          <p className="mt-1 text-xs text-slate-600">
            Caktoni Shefin e Departamentit (<code>head_user_id</code>) dhe kufijtë dinamikë. Fushat e lëna bosh marrin automatikisht vlerat globale nga{' '}
            <strong>Cilësimet e Sistemit</strong>:{' '}
            <strong>{globalDefaults.max_clubs_per_student}</strong> klube/nxënës ·{' '}
            <strong>{globalDefaults.max_projects_per_student}</strong> projekte aktive/nxënës · ekipe{' '}
            <strong>
              {globalDefaults.default_team_min}–{globalDefaults.default_team_max}
            </strong>
            .
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={() => {
              if (showForm && !editingId) {
                setShowForm(false);
                resetForm();
              } else {
                startCreate();
              }
            }}
            className="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            {showForm && !editingId ? 'Mbyll formularin' : '+ Krijo departament'}
          </button>
        )}
      </div>

      {feedback && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : feedback.type === 'warn'
                ? 'border-amber-200 bg-amber-50 text-amber-900'
                : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {isAdmin && showForm && (
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-xl border border-blue-200 bg-blue-50/40 p-5"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-blue-950">
              {editingId ? `Ndrysho departamentin: ${code}` : 'Departament i ri'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
              className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-700"
            >
              Mbyll
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {!editingId && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Kodi unik *</label>
                  <input
                    required
                    minLength={2}
                    maxLength={32}
                    pattern="^[a-z0-9_]+$"
                    value={code}
                    onChange={(e) => setCode(e.target.value.toLowerCase())}
                    placeholder="p.sh. energjetike"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Slug (opsional)</label>
                  <input
                    maxLength={64}
                    pattern="^[a-z0-9-]*$"
                    value={slug}
                    onChange={(e) => setSlug(e.target.value.toLowerCase())}
                    placeholder="p.sh. energjetike"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs"
                  />
                </div>
              </>
            )}
            <div className={editingId ? 'md:col-span-2' : ''}>
              <label className="block text-xs font-medium text-slate-700">Emri i departamentit *</label>
              <input
                required
                minLength={2}
                maxLength={160}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="p.sh. Energjetikë & Sistemet Diellore"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>

            {editingId && (
              <label className="flex items-end gap-2 pb-2 text-xs font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                />
                Departament aktiv
              </label>
            )}

            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-slate-700">Përshkrimi</label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Fusha dhe laboratori i mbuluar nga ky departament..."
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>

            {/* Kerkimi i stafit per Shefin e Departamentit (Opsioni A: prioritizon Shef_Departamenti AD) */}
            <div ref={headBoxRef} className="relative md:col-span-3">
              <label className="block text-xs font-medium text-slate-700">
                Shefi i Departamentit (opsional — nëse lihet bosh, miratimet bien fallback te Admin)
              </label>
              {selectedHead ? (
                <div className="mt-1 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-300 bg-white px-3 py-2 text-xs">
                  <div>
                    <span className="font-semibold text-slate-900">{selectedHead.name}</span>{' '}
                    {selectedHead.username && (
                      <span className="text-slate-500">@{selectedHead.username}</span>
                    )}{' '}
                    <Badge
                      className={
                        selectedHead.school_role === 'Shef_Departamenti'
                          ? 'ml-1 bg-emerald-100 text-emerald-800'
                          : 'ml-1 bg-amber-100 text-amber-800'
                      }
                    >
                      {selectedHead.school_role in SCHOOL_ROLE_LABEL
                        ? SCHOOL_ROLE_LABEL[selectedHead.school_role as keyof typeof SCHOOL_ROLE_LABEL]
                        : selectedHead.school_role}
                    </Badge>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedHead(null);
                      setHeadQuery('');
                    }}
                    className="rounded border border-slate-200 px-2 py-0.5 text-slate-600 hover:bg-slate-50"
                  >
                    Hiq / Ndrysho
                  </button>
                </div>
              ) : (
                <>
                  <input
                    value={headQuery}
                    onChange={(e) => setHeadQuery(e.target.value)}
                    onFocus={() => headResults.length > 0 && setShowHeadDropdown(true)}
                    placeholder="Kërko staf me emër ose username (min. 2 shkronja)..."
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                  {searchingHead && (
                    <div className="mt-1 text-[11px] text-slate-500">Duke kërkuar në AD...</div>
                  )}
                  {showHeadDropdown && headResults.length > 0 && (
                    <ul className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
                      {headResults.map((u) => (
                        <li key={u.id}>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedHead({
                                id: u.id,
                                name: u.name,
                                username: u.username,
                                school_role: u.school_role,
                              });
                              setShowHeadDropdown(false);
                              setHeadQuery('');
                            }}
                            className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-blue-50"
                          >
                            <span>
                              <strong className="text-slate-900">{u.name}</strong>{' '}
                              <span className="text-slate-500">@{u.username}</span>
                            </span>
                            <Badge
                              className={
                                u.school_role === 'Shef_Departamenti'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-slate-100 text-slate-700'
                              }
                            >
                              {SCHOOL_ROLE_LABEL[u.school_role]}
                            </Badge>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
              {selectedHead && selectedHead.school_role !== 'Shef_Departamenti' && (
                <p className="mt-1 text-[11px] text-amber-800">
                  Kujdes: ky përdorues nuk ka ende rolin AD <strong>Shef_Departamenti</strong>. Që të marrë miratimet, duhet shtuar në grupin AD <code>Shefa_Departamenti</code> (përndryshe miratimet bien fallback te Admin).
                </p>
              )}
            </div>

            {/* Kufijte dinamike opsionale (bosh = fallback global) */}
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Max klube / nxënës (në këtë departament)
              </label>
              <input
                type="number"
                min={1}
                max={20}
                value={maxClubs}
                onChange={(e) => setMaxClubs(e.target.value)}
                placeholder={`Global: ${globalDefaults.max_clubs_per_student}`}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Max projekte aktive / nxënës
              </label>
              <input
                type="number"
                min={1}
                max={20}
                value={maxProjects}
                onChange={(e) => setMaxProjects(e.target.value)}
                placeholder={`Global: ${globalDefaults.max_projects_per_student}`}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-700">Min ekip (1–6)</label>
                <input
                  type="number"
                  min={1}
                  max={6}
                  value={teamMin}
                  onChange={(e) => setTeamMin(e.target.value)}
                  placeholder={`Global: ${globalDefaults.default_team_min}`}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Max ekip (1–6)</label>
                <input
                  type="number"
                  min={1}
                  max={6}
                  value={teamMax}
                  onChange={(e) => setTeamMax(e.target.value)}
                  placeholder={`Global: ${globalDefaults.default_team_max}`}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs text-slate-700"
            >
              Anulo
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {saving ? 'Duke ruajtur...' : editingId ? 'Ruaj ndryshimet' : 'Krijo departamentin'}
            </button>
          </div>
        </form>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-3">Departamenti</th>
              <th className="px-4 py-3">Shefi i Departamentit</th>
              <th className="px-4 py-3">Kufijte efektivë</th>
              <th className="px-4 py-3">Klube / Tema</th>
              <th className="px-4 py-3">Statusi</th>
              {isAdmin && <th className="px-4 py-3 text-right">Veprime</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={isAdmin ? 6 : 5} className="px-4 py-6 text-center text-slate-500">
                  Duke ngarkuar departamentet...
                </td>
              </tr>
            ) : departments.length === 0 ? (
              <tr>
                <td colSpan={isAdmin ? 6 : 5} className="px-4 py-6 text-center text-slate-500">
                  Nuk ka departamente të regjistruara.
                </td>
              </tr>
            ) : (
              departments.map((dept) => {
                const eff = dept.effective_limits;
                return (
                  <tr key={dept.id} className={!dept.is_active ? 'bg-slate-50/70 text-slate-500' : ''}>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{dept.name}</div>
                      <div className="font-mono text-[11px] text-slate-500">{dept.code}</div>
                      {dept.description && (
                        <div className="mt-0.5 max-w-xs text-[11px] text-slate-500 line-clamp-1">
                          {dept.description}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {!dept.head_user_id ? (
                        <Badge className="bg-amber-100 text-amber-800">
                          Pa shef (Fallback: Admin)
                        </Badge>
                      ) : (
                        <div className="space-y-1">
                          <div className="font-medium text-slate-900">
                            {dept.head_user?.full_name ?? dept.head_user_id.slice(0, 8)}
                          </div>
                          {dept.head_is_effective ? (
                            <Badge className="bg-emerald-100 text-emerald-800">
                              Shef Departamenti (AD OK)
                            </Badge>
                          ) : (
                            <Badge className="bg-red-100 text-red-800">
                              Fallback: Admin (rol AD: {dept.head_user?.school_role ?? 'jo-aktiv'})
                            </Badge>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div>
                        Klube: <strong>{eff.max_clubs_per_student}</strong>{' '}
                        <span className="text-[11px] text-slate-400">
                          ({dept.max_clubs_per_student !== null ? 'dept' : 'global'})
                        </span>
                      </div>
                      <div>
                        Projekte: <strong>{eff.max_projects_per_student}</strong>{' '}
                        <span className="text-[11px] text-slate-400">
                          ({dept.max_projects_per_student !== null ? 'dept' : 'global'})
                        </span>
                      </div>
                      <div>
                        Ekipi: <strong>{eff.default_team_min}–{eff.default_team_max}</strong>{' '}
                        <span className="text-[11px] text-slate-400">
                          ({dept.default_team_min !== null || dept.default_team_max !== null ? 'dept' : 'global'})
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div>
                        {dept.active_clubs_count ?? 0} aktive / {dept.clubs_count ?? 0} klube
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {dept.published_topics_count ?? 0} publike / {dept.topics_count ?? 0} tema
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        className={
                          dept.is_active
                            ? DEPARTMENT_STATUS_CLASS.active
                            : DEPARTMENT_STATUS_CLASS.archived
                        }
                      >
                        {dept.is_active
                          ? DEPARTMENT_STATUS_LABEL.active
                          : DEPARTMENT_STATUS_LABEL.archived}
                      </Badge>
                    </td>
                    {isAdmin && (
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => startEdit(dept)}
                            className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Ndrysho
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteOrArchive(dept)}
                            className="rounded border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-100"
                          >
                            {(dept.clubs_count ?? 0) === 0 && (dept.topics_count ?? 0) === 0
                              ? 'Fshi'
                              : 'Arkivo'}
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
