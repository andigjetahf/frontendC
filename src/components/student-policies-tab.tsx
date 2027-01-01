'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Badge } from '@/components/badge';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import {
  ACADEMIC_YEAR_STATUS_LABEL,
  formatDateTime,
  SCHOOL_ROLE_LABEL,
  STUDENT_ELIGIBILITY_CLASS,
  STUDENT_ELIGIBILITY_LABEL,
} from '@/lib/format';
import type {
  AcademicYear,
  StudentClubPolicy,
  StudentEligibilityStatus,
  StudentPoliciesResponse,
  UserSearchResult,
} from '@/lib/types';

/**
 * Tab-i i dedikuar per Zyren Mesimore & Admin:
 * Menaxhon politikat individuale (eligible / suspended) dhe kuotat (max_clubs_override 0-10)
 * per nxenesit sipas vitit shkollor (GET/PUT /api/v1/student-policies).
 */
export function StudentPoliciesTab({ years }: { years: AcademicYear[] }) {
  const activeYear = useMemo(
    () => years.find((y) => y.status === 'active') ?? years[0] ?? null,
    [years],
  );
  const [selectedYearId, setSelectedYearId] = useState<string>('');
  const [eligibilityFilter, setEligibilityFilter] = useState<'' | StudentEligibilityStatus>('');
  const [listSearch, setListSearch] = useState('');

  const [policies, setPolicies] = useState<StudentClubPolicy[]>([]);
  const [globalMaxClubs, setGlobalMaxClubs] = useState<number>(3);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Gjendja e Search & Select per perzgjedhjen e nxenesit (GET /api/v1/auth/users/search)
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<UserSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<{
    id: string;
    name: string;
    username: string;
    ad_ou: string | null;
  } | null>(null);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  // Fushat e formularit PUT /api/v1/student-policies/:userId
  const [eligibilityStatus, setEligibilityStatus] = useState<StudentEligibilityStatus>('eligible');
  const [maxClubsOverride, setMaxClubsOverride] = useState<string>('');
  const [note, setNote] = useState<string>('');

  useEffect(() => {
    if (!selectedYearId && activeYear) {
      setSelectedYearId(activeYear.id);
    }
  }, [activeYear, selectedYearId]);

  const loadPolicies = useCallback(async () => {
    if (!selectedYearId) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({
        academic_year_id: selectedYearId,
        page: '1',
        limit: '100',
      });
      if (eligibilityFilter) {
        params.set('eligibility_status', eligibilityFilter);
      }
      const res = await apiRequest<StudentPoliciesResponse>(
        `/student-policies?${params.toString()}`,
      );
      setPolicies(res.items);
      setGlobalMaxClubs(res.global_max_clubs_per_student);
    } catch (err) {
      setFeedback({
        type: 'err',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'Dështoi ngarkimi i politikave të nxënësve.',
      });
    } finally {
      setLoading(false);
    }
  }, [selectedYearId, eligibilityFilter]);

  useEffect(() => {
    void loadPolicies();
  }, [loadPolicies]);

  // Mbyll dropdown-in e kerkimit kur klikohet jashte fushes
  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (searchBoxRef.current && !searchBoxRef.current.contains(event.target as Node)) {
        setShowDropdown(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Kerkim me debounce (250ms) te nxenesve ne authC
  useEffect(() => {
    if (selectedStudent) {
      setSearchResults([]);
      setSearching(false);
      return;
    }
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      setSearching(false);
      return;
    }

    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await apiRequest<{ users: UserSearchResult[] }>(
          `/auth/users/search?q=${encodeURIComponent(q)}&limit=20`,
        );
        if (!cancelled) {
          // Prioritizo llogarite Nxenes ne listen e rezultateve
          const sorted = [...res.users].sort((a, b) => {
            if (a.school_role === 'Nxenes' && b.school_role !== 'Nxenes') return -1;
            if (a.school_role !== 'Nxenes' && b.school_role === 'Nxenes') return 1;
            return a.name.localeCompare(b.name);
          });
          setSearchResults(sorted);
          setShowDropdown(true);
        }
      } catch {
        if (!cancelled) setSearchResults([]);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchQuery, selectedStudent]);

  // Ngarkon ne formular nje politike ekzistuese per perditesim te shpejte
  function handleEditExisting(policy: StudentClubPolicy) {
    setSelectedStudent({
      id: policy.user_id,
      name: policy.user?.full_name ?? policy.user_id,
      username: policy.user?.username ?? '',
      ad_ou: policy.user?.ad_ou ?? null,
    });
    setSearchQuery(policy.user?.username ?? '');
    setEligibilityStatus(policy.eligibility_status);
    setMaxClubsOverride(
      policy.max_clubs_override !== null ? String(policy.max_clubs_override) : '',
    );
    setNote(policy.note ?? '');
    setFeedback(null);
  }

  function resetForm() {
    setSelectedStudent(null);
    setSearchQuery('');
    setSearchResults([]);
    setShowDropdown(false);
    setEligibilityStatus('eligible');
    setMaxClubsOverride('');
    setNote('');
  }

  async function handleSavePolicy(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    if (!selectedYearId) {
      setFeedback({ type: 'err', text: 'Zgjidhni një vit shkollor.' });
      return;
    }
    if (!selectedStudent) {
      setFeedback({
        type: 'err',
        text: 'Kërkoni dhe zgjidhni një nxënës nga lista përpara se të ruani politikën.',
      });
      return;
    }

    let parsedOverride: number | null = null;
    if (maxClubsOverride.trim() !== '') {
      const n = Number(maxClubsOverride.trim());
      if (!Number.isInteger(n) || n < 0 || n > 10) {
        setFeedback({
          type: 'err',
          text: 'Kuota individuale duhet të jetë një numër i plotë nga 0 deri në 10 (ose bosh).',
        });
        return;
      }
      parsedOverride = n;
    }

    setSaving(true);
    try {
      await apiRequest(`/student-policies/${encodeURIComponent(selectedStudent.id)}`, {
        method: 'PUT',
        body: JSON.stringify({
          academic_year_id: selectedYearId,
          eligibility_status: eligibilityStatus,
          max_clubs_override: parsedOverride,
          note: note.trim(),
        }),
      });
      setFeedback({
        type: 'ok',
        text: `Politika për "${selectedStudent.name}" u ruajt dhe nxënësi u njoftua in-app.`,
      });
      resetForm();
      await loadPolicies();
    } catch (err) {
      setFeedback({
        type: 'err',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'Dështoi ruajtja e politikës së nxënësit.',
      });
    } finally {
      setSaving(false);
    }
  }

  const filteredPolicies = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    if (!q) return policies;
    return policies.filter((p) => {
      const haystack = [
        p.user?.full_name ?? '',
        p.user?.username ?? '',
        p.user?.ad_ou ?? '',
        p.note ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [policies, listSearch]);

  return (
    <section className="space-y-6">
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

      {/* Formular Search & Select per caktimin / perditesimin e politikes se nxenesit */}
      <form
        onSubmit={handleSavePolicy}
        className="space-y-4 rounded-xl border border-slate-200 bg-white p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Cakto ose përditëso kuotën dhe lejen e nxënësit
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Kuota standarde globale e shkollës është{' '}
              <strong>{globalMaxClubs} klube</strong> aktive për vitin shkollor. Çdo ndryshim i dërgon nxënësit njoftim in-app automatikisht.
            </p>
            <p className="mt-1 rounded-md border border-indigo-100 bg-indigo-50 px-2.5 py-1.5 text-[11px] text-indigo-900">
              <strong>Shënim (modeli kumulativ):</strong> kuota individuale (<code>max_clubs_override</code>) kontrollon kufirin <strong>total në të gjithë shkollën</strong> dhe zbatohet <strong>kumulativisht</strong> krahas kufirit <code>max_clubs_per_student</code> të secilit departament (të dy kufijtë duhet të respektohen).
            </p>
          </div>
          {selectedStudent && (
            <button
              type="button"
              onClick={resetForm}
              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Pastro formularin
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <div ref={searchBoxRef} className="relative md:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Nxënësi (Search & Select)
            </label>
            {selectedStudent ? (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-blue-300 bg-blue-50 px-3 py-2 text-sm">
                <div className="min-w-0 truncate">
                  <span className="font-medium text-slate-900">{selectedStudent.name}</span>{' '}
                  <span className="text-xs text-slate-600">
                    {selectedStudent.username ? `@${selectedStudent.username}` : ''}
                    {selectedStudent.ad_ou ? ` · ${selectedStudent.ad_ou}` : ''}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedStudent(null);
                    setSearchQuery('');
                    setSearchResults([]);
                  }}
                  aria-label="Hiq përzgjedhjen"
                  className="rounded px-1.5 py-0.5 text-xs font-semibold text-slate-600 hover:bg-blue-100"
                >
                  ×
                </button>
              </div>
            ) : (
              <>
                <input
                  value={searchQuery}
                  onFocus={() => {
                    if (searchResults.length > 0) setShowDropdown(true);
                  }}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setShowDropdown(true);
                  }}
                  placeholder="Kërko sipas emrit ose username-it (min. 2 shkronja)..."
                  autoComplete="off"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
                {showDropdown && searchQuery.trim().length >= 2 && (
                  <div className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
                    {searching ? (
                      <div className="px-3 py-2 text-xs text-slate-500">Duke kërkuar...</div>
                    ) : searchResults.length === 0 ? (
                      <div className="px-3 py-2 text-xs text-slate-500">
                        Nuk u gjet asnjë përdorues për &quot;{searchQuery.trim()}&quot;.
                      </div>
                    ) : (
                      <ul className="divide-y divide-slate-100">
                        {searchResults.map((u) => (
                          <li key={u.id}>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedStudent({
                                  id: u.id,
                                  name: u.name,
                                  username: u.username,
                                  ad_ou: u.ad_ou,
                                });
                                setSearchQuery(u.username);
                                setShowDropdown(false);
                                // Nese ky nxenes ka tashme nje politike ne vitin e zgjedhur, para-ploteso fushat
                                const existing = policies.find((p) => p.user_id === u.id);
                                if (existing) {
                                  setEligibilityStatus(existing.eligibility_status);
                                  setMaxClubsOverride(
                                    existing.max_clubs_override !== null
                                      ? String(existing.max_clubs_override)
                                      : '',
                                  );
                                  setNote(existing.note ?? '');
                                }
                              }}
                              className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-blue-50"
                            >
                              <div className="min-w-0">
                                <div className="truncate font-medium text-slate-900">{u.name}</div>
                                <div className="truncate text-xs text-slate-500">
                                  @{u.username}
                                  {u.ad_ou ? ` · ${u.ad_ou}` : ''}
                                </div>
                              </div>
                              <Badge className="bg-blue-50 text-blue-700">
                                {SCHOOL_ROLE_LABEL[u.school_role]}
                              </Badge>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Statusi i pjesëmarrjes
            </label>
            <select
              value={eligibilityStatus}
              onChange={(e) => setEligibilityStatus(e.target.value as StudentEligibilityStatus)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="eligible">I lejuar (eligible)</option>
              <option value="suspended">I pezulluar për klube të reja</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Kuota individuale (0–10)
            </label>
            <input
              type="number"
              min={0}
              max={10}
              value={maxClubsOverride}
              onChange={(e) => setMaxClubsOverride(e.target.value)}
              placeholder={`Bosh = standard (${globalMaxClubs})`}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="md:col-span-3">
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Shënim shpjegues (i dërgohet nxënësit si njoftim in-app)
            </label>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="P.sh. Për arsye të ngarkesës mësimore ose leje e veçantë për pjesëmarrje shtesë..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex items-end justify-end">
            <button
              type="submit"
              disabled={saving || !selectedStudent}
              className="w-full rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? 'Duke ruajtur...' : 'Ruaj politikën'}
            </button>
          </div>
        </div>
      </form>

      {/* Lista e politikave ekzistuese per vitin shkollor */}
      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Politikat e regjistruara ({filteredPolicies.length})
            </h2>
            <p className="text-xs text-slate-500">
              Pezullimi bllokon vetëm regjistrimin në klube të reja; nxënësi vazhdon projektet ekzistuese.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              value={listSearch}
              onChange={(e) => setListSearch(e.target.value)}
              placeholder="Filtro listën..."
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            />
            <select
              value={eligibilityFilter}
              onChange={(e) => setEligibilityFilter(e.target.value as '' | StudentEligibilityStatus)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            >
              <option value="">Të gjithë statuset</option>
              <option value="eligible">Vetëm të lejuar</option>
              <option value="suspended">Vetëm të pezulluar</option>
            </select>
            <select
              value={selectedYearId}
              onChange={(e) => setSelectedYearId(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            >
              {years.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.code} ({ACADEMIC_YEAR_STATUS_LABEL[y.status]})
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="py-6 text-center text-xs text-slate-500">Duke ngarkuar politikat...</div>
        ) : filteredPolicies.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-500">
            Nuk ka politika të veçanta të regjistruara për këtë filtër.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-3 py-2.5">Nxënësi</th>
                  <th className="px-3 py-2.5">Statusi</th>
                  <th className="px-3 py-2.5">Kuota efektive</th>
                  <th className="px-3 py-2.5">Klube aktive</th>
                  <th className="px-3 py-2.5">Shënimi</th>
                  <th className="px-3 py-2.5">Përditësuar</th>
                  <th className="px-3 py-2.5 text-right">Veprime</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPolicies.map((p) => (
                  <tr key={`${p.user_id}-${p.academic_year_id}`}>
                    <td className="px-3 py-2.5">
                      <div className="font-medium text-slate-900">
                        {p.user?.full_name ?? p.user_id}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {p.user?.username ? `@${p.user.username}` : ''}
                        {p.user?.ad_ou ? ` · ${p.user.ad_ou}` : ''}
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge className={STUDENT_ELIGIBILITY_CLASS[p.eligibility_status]}>
                        {STUDENT_ELIGIBILITY_LABEL[p.eligibility_status]}
                      </Badge>
                    </td>
                    <td className="px-3 py-2.5">
                      {p.max_clubs_override !== null
                        ? `${p.max_clubs_override} (individuale)`
                        : `${globalMaxClubs} (standarde)`}
                    </td>
                    <td className="px-3 py-2.5">{p.active_clubs_count ?? 0}</td>
                    <td className="max-w-xs px-3 py-2.5 text-slate-600">{p.note || '—'}</td>
                    <td className="px-3 py-2.5 text-slate-500">
                      <div>{formatDateTime(p.updated_at)}</div>
                      {p.updated_by_user && (
                        <div className="text-[11px]">{p.updated_by_user.full_name}</div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleEditExisting(p)}
                        className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Ndrysho
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
