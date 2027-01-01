'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/auth-provider';
import { Badge } from '@/components/badge';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import {
  CLUB_STATUS_CLASS,
  CLUB_STATUS_LABEL,
  ENROLLMENT_MODE_LABEL,
} from '@/lib/format';
import type {
  AcademicYear,
  ClubItem,
  DepartmentItem,
  DepartmentsListResponse,
  EnrollmentMode,
} from '@/lib/types';

type ClubsViewTab = 'all' | 'pending_approval';

export default function ClubsPage() {
  const router = useRouter();
  const { user, school_role, active_clubs, refreshAuth } = useAuth();
  const myActiveClubIds = useMemo(
    () => new Set(active_clubs.map((c) => c.id)),
    [active_clubs],
  );
  const myPrimaryClubIds = useMemo(
    () =>
      new Set(
        active_clubs
          .filter((c) => c.member_role === 'primary_teacher')
          .map((c) => c.id),
      ),
    [active_clubs],
  );
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [clubs, setClubs] = useState<ClubItem[]>([]);
  const [pendingClubs, setPendingClubs] = useState<ClubItem[]>([]);
  const [activeTab, setActiveTab] = useState<ClubsViewTab>('all');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Filters
  const [yearFilter, setYearFilter] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [search, setSearch] = useState('');

  // Create club modal
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('teknologji');
  const [createDepartmentId, setCreateDepartmentId] = useState('');
  const [enrollmentMode, setEnrollmentMode] = useState<EnrollmentMode>('approval');
  const [maxMembers, setMaxMembers] = useState('25');
  const [createYearId, setCreateYearId] = useState('');
  // Per Mesues: default dergohet direkt per miratim (true); mund te ruhet edhe si Draft (false)
  const [submitForApproval, setSubmitForApproval] = useState(true);
  const [creating, setCreating] = useState(false);

  // Modal/formular i shpejte per refuzimin/kthimin me koment (review_note i detyrueshem)
  const [rejectTarget, setRejectTarget] = useState<ClubItem | null>(null);
  const [rejectNote, setRejectNote] = useState('');
  const [reviewingClubId, setReviewingClubId] = useState<string | null>(null);

  // Bartja e klubit (Rollover) nga katalogu kur ekziston nje vit shkollor 'planned'
  const [rolloverTarget, setRolloverTarget] = useState<ClubItem | null>(null);
  const [rolloverYearId, setRolloverYearId] = useState('');
  const [rolloverNote, setRolloverNote] = useState('');
  const [rolloverBusy, setRolloverBusy] = useState(false);

  const canApproveClubs = school_role === 'Admin' || school_role === 'Shef_Departamenti';
  const plannedYears = useMemo(
    () => years.filter((y) => y.status === 'planned'),
    [years],
  );

  const loadClubs = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: '50' });
      if (yearFilter) params.set('academic_year_id', yearFilter);
      if (departmentFilter) params.set('department_id', departmentFilter);
      if (categoryFilter.trim()) params.set('category', categoryFilter.trim());
      if (search.trim()) params.set('q', search.trim());

      const res = await apiRequest<{ items: ClubItem[] }>(`/clubs?${params.toString()}`);
      setClubs(res.items);

      // Ngarko listen e klubeve ne pritje miratimi per Shef_Departamenti & Admin
      if (canApproveClubs) {
        const pRes = await apiRequest<{ items: ClubItem[] }>(
          '/clubs?status=pending_approval&limit=50',
        ).catch(() => ({ items: [] as ClubItem[] }));
        setPendingClubs(pRes.items);
      } else {
        setPendingClubs([]);
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Nuk u ngarkuan klubet.',
      });
    } finally {
      setLoading(false);
    }
  }, [yearFilter, departmentFilter, categoryFilter, search, canApproveClubs]);

  useEffect(() => {
    Promise.all([
      apiRequest<{ items: AcademicYear[] }>('/academic-years').catch(() => ({
        items: [] as AcademicYear[],
      })),
      apiRequest<DepartmentsListResponse>('/departments').catch(() => ({
        items: [] as DepartmentItem[],
      })),
    ]).then(([yRes, dRes]) => {
      setYears(yRes.items);
      const activeYear = yRes.items.find((y) => y.status === 'active') ?? yRes.items[0];
      if (activeYear) {
        setCreateYearId(activeYear.id);
      }
      setDepartments(dRes.items);
      if (dRes.items.length > 0) {
        setCreateDepartmentId((prev) => prev || dRes.items[0].id);
      }
    });
  }, []);

  useEffect(() => {
    void loadClubs();
  }, [loadClubs]);

  async function handleJoin(club: ClubItem) {
    setFeedback(null);
    try {
      const res = await apiRequest<{ mode: 'joined' | 'pending_approval' }>(
        `/clubs/${club.id}/join`,
        {
          method: 'POST',
          body: JSON.stringify({}),
        },
      );
      setFeedback({
        type: 'ok',
        text:
          res.mode === 'joined'
            ? `U regjistruat me sukses në klubin "${club.name}".`
            : `Kërkesa për klubin "${club.name}" u dërgua për miratim te mësuesi.`,
      });
      await Promise.all([loadClubs(), refreshAuth()]);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Nuk u arrit regjistrimi.',
      });
    }
  }

  async function handleCreateClub(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setCreating(true);
    try {
      const normalizedSlug =
        slug.trim() ||
        name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '');

      if (!createDepartmentId) {
        setFeedback({ type: 'err', text: 'Zgjidhni departamentin e klubit.' });
        setCreating(false);
        return;
      }

      await apiRequest('/clubs', {
        method: 'POST',
        body: JSON.stringify({
          academic_year_id: createYearId,
          department_id: createDepartmentId,
          slug: normalizedSlug,
          name: name.trim(),
          description: description.trim(),
          category: category.trim() || 'general',
          enrollment_mode: enrollmentMode,
          max_members: maxMembers ? Number(maxMembers) : null,
          ...(school_role === 'Mesues' ? { submit_for_approval: submitForApproval } : {}),
        }),
      });
      setShowCreate(false);
      setName('');
      setSlug('');
      setDescription('');
      setSubmitForApproval(true);
      setFeedback({
        type: 'ok',
        text:
          school_role === 'Admin'
            ? 'Klubi i ri u krijua dhe u aktivizua menjëherë.'
            : submitForApproval
              ? 'Klubi u krijua dhe u dërgua te Shefi i Departamentit për miratim.'
              : 'Klubi u ruajt si Draft. Mund ta dërgoni për miratim nga faqja e klubit.',
      });
      await Promise.all([loadClubs(), refreshAuth()]);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi krijimi i klubit.',
      });
    } finally {
      setCreating(false);
    }
  }

  // Aprovimi ose refuzimi/kthimi i klubit nga Shef_Departamenti ose Admin
  async function handleRolloverSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!rolloverTarget || !rolloverYearId) return;
    setFeedback(null);
    setRolloverBusy(true);
    try {
      const res = await apiRequest<{ club: ClubItem }>(
        `/clubs/${rolloverTarget.id}/rollover`,
        {
          method: 'POST',
          body: JSON.stringify({
            target_academic_year_id: rolloverYearId,
            rollover_note: rolloverNote.trim(),
          }),
        },
      );
      setRolloverTarget(null);
      setRolloverNote('');
      router.push(`/clubs/${res.club.id}`);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi bartja e klubit.',
      });
      setRolloverBusy(false);
    }
  }

  async function handleReviewClub(
    club: ClubItem,
    decision: 'approved' | 'rejected',
    note?: string,
  ) {
    setFeedback(null);
    setReviewingClubId(club.id);
    try {
      await apiRequest(`/clubs/${club.id}/review`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          ...(note && note.trim() ? { review_note: note.trim() } : {}),
        }),
      });
      setRejectTarget(null);
      setRejectNote('');
      setFeedback({
        type: 'ok',
        text:
          decision === 'approved'
            ? `Klubi "${club.name}" u aprovua dhe tani është aktiv.`
            : `Klubi "${club.name}" u kthye për rishikim me koment.`,
      });
      await loadClubs();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi shqyrtimi i klubit.',
      });
    } finally {
      setReviewingClubId(null);
    }
  }

  const canCreate = school_role === 'Admin' || school_role === 'Mesues';
  const displayedClubs = activeTab === 'pending_approval' ? pendingClubs : clubs;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Klubet e Shkollës</h1>
          <p className="mt-1 text-sm text-slate-600">
            Eksploroni klubet aktive, filtroni sipas kategorisë ose regjistrohuni.
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={() => setShowCreate((prev) => !prev)}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            {showCreate ? 'Mbyll formularin' : '+ Krijo klub'}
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

      {showCreate && canCreate && (
        <form
          onSubmit={handleCreateClub}
          className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-6 md:grid-cols-2"
        >
          <h2 className="md:col-span-2 text-base font-semibold text-slate-900">Klub i ri</h2>
          <div>
            <label className="block text-xs font-medium text-slate-700">Emri i klubit</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Klubi i Robotikës"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Slug (opsional)</label>
            <input
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="klubi-i-robotikes"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Viti shkollor</label>
            <select
              required
              value={createYearId}
              onChange={(e) => setCreateYearId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {years.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.code} ({y.status})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Departamenti *</label>
            <select
              required
              value={createDepartmentId}
              onChange={(e) => setCreateDepartmentId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Zgjidh departamentin...</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Kategoria (etiketë dytësore)</label>
            <input
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Mënyra e regjistrimit</label>
            <select
              value={enrollmentMode}
              onChange={(e) => setEnrollmentMode(e.target.value as EnrollmentMode)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="approval">Me miratim</option>
              <option value="open">Vetëregjistrim i lirë</option>
              <option value="closed">I mbyllur</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Kapaciteti max (opsional)</label>
            <input
              type="number"
              min={1}
              value={maxMembers}
              onChange={(e) => setMaxMembers(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-700">Përshkrimi</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          {school_role === 'Mesues' && (
            <div className="md:col-span-2 space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <div className="font-semibold">
                Rrjedha e miratimit: klubi i krijuar nga mësuesi dërgohet te Shefi i Departamentit për miratim përpara se të bëhet aktiv për nxënësit.
              </div>
              <label className="flex items-center gap-2 font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={submitForApproval}
                  onChange={(e) => setSubmitForApproval(e.target.checked)}
                />
                Dërgo direkt për miratim (çaktivizoni për ta ruajtur fillimisht si Draft)
              </label>
            </div>
          )}
          <div className="md:col-span-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700"
            >
              Anulo
            </button>
            <button
              type="submit"
              disabled={creating}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {creating ? 'Duke krijuar...' : 'Ruaj klubin'}
            </button>
          </div>
        </form>
      )}

      {/* Tab-i i dedikuar per miratimin e klubeve (Shef_Departamenti & Admin) */}
      {canApproveClubs && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('all')}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
              activeTab === 'all'
                ? 'bg-blue-600 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            Të gjitha klubet ({clubs.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('pending_approval')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
              activeTab === 'pending_approval'
                ? 'bg-amber-600 text-white'
                : 'border border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100'
            }`}
          >
            <span>Në pritje miratimi</span>
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                activeTab === 'pending_approval'
                  ? 'bg-white/25 text-white'
                  : 'bg-amber-200 text-amber-900'
              }`}
            >
              {pendingClubs.length}
            </span>
          </button>
        </div>
      )}

      {/* Formular i shpejte per refuzimin/kthimin e klubit me koment te detyrueshem */}
      {rejectTarget && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!rejectNote.trim()) return;
            void handleReviewClub(rejectTarget, 'rejected', rejectNote);
          }}
          className="space-y-3 rounded-xl border border-red-200 bg-red-50 p-5"
        >
          <div className="text-sm font-semibold text-red-900">
            Kthe për rishikim klubin: {rejectTarget.name}
          </div>
          <textarea
            required
            rows={2}
            value={rejectNote}
            onChange={(e) => setRejectNote(e.target.value)}
            placeholder="Shkruani arsyen ose ndryshimet që duhen bërë (i detyrueshëm)..."
            className="w-full rounded-lg border border-red-200 bg-white px-3 py-2 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setRejectTarget(null);
                setRejectNote('');
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700"
            >
              Anulo
            </button>
            <button
              type="submit"
              disabled={!rejectNote.trim() || reviewingClubId === rejectTarget.id}
              className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
            >
              Konfirmo kthimin
            </button>
          </div>
        </form>
      )}

      {/* Formular i shpejte per bartjen e klubit ekzistues ne nje vit shkollor 'planned' */}
      {rolloverTarget && (
        <form
          onSubmit={handleRolloverSubmit}
          className="space-y-3 rounded-xl border border-violet-200 bg-violet-50 p-5"
        >
          <div className="text-sm font-semibold text-violet-950">
            Barte klubin në vitin e ri: {rolloverTarget.name}
          </div>
          <p className="text-xs text-violet-900">
            Kopjon stafin (Mësues Primar &amp; Mentorët), modulet dhe materialet (pa nxënësit). Klubi i ri nis në status <strong>Në pritje miratimi</strong> me draft të Raportit të Fillimit të Vitit.
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <select
              required
              value={rolloverYearId}
              onChange={(e) => setRolloverYearId(e.target.value)}
              className="rounded-lg border border-violet-300 bg-white px-3 py-2 text-sm"
            >
              {plannedYears
                .filter((y) => y.id !== rolloverTarget.academic_year_id)
                .map((y) => (
                  <option key={y.id} value={y.id}>
                    {y.code} (I planifikuar)
                  </option>
                ))}
            </select>
            <input
              value={rolloverNote}
              onChange={(e) => setRolloverNote(e.target.value)}
              placeholder="Shënim për vitin e ri (opsional)..."
              className="rounded-lg border border-violet-300 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setRolloverTarget(null);
                setRolloverNote('');
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700"
            >
              Anulo
            </button>
            <button
              type="submit"
              disabled={rolloverBusy || !rolloverYearId}
              className="rounded-lg bg-violet-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-60"
            >
              {rolloverBusy ? 'Duke bartur...' : 'Konfirmo bartjen'}
            </button>
          </div>
        </form>
      )}

      {/* Filters */}
      {activeTab === 'all' && (
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Kërko klub..."
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">Të gjitha departamentet</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <select
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">Të gjitha vitet shkollore</option>
            {years.map((y) => (
              <option key={y.id} value={y.id}>
                {y.code}
              </option>
            ))}
          </select>
          <input
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            placeholder="Kategoria (p.sh. teknologji)"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Duke ngarkuar klubet...
        </div>
      ) : displayedClubs.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          {activeTab === 'pending_approval'
            ? 'Nuk ka klube në pritje miratimi.'
            : 'Nuk u gjet asnjë klub me këto filtra.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {displayedClubs.map((club) => (
            <article
              key={club.id}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <Link
                    href={`/clubs/${club.id}`}
                    className="text-base font-semibold text-slate-900 hover:text-blue-600"
                  >
                    {club.name}
                  </Link>
                  <Badge className={CLUB_STATUS_CLASS[club.status]}>
                    {CLUB_STATUS_LABEL[club.status]}
                  </Badge>
                </div>
                <p className="mt-2 line-clamp-2 text-sm text-slate-600">
                  {club.description || 'Pa përshkrim.'}
                </p>
                {club.status === 'rejected' && club.review_note && (
                  <div className="mt-2 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs text-red-800">
                    Koment: {club.review_note}
                  </div>
                )}
                <div className="mt-3 flex flex-wrap gap-1.5 text-xs">
                  {club.department_name && (
                    <Badge className="bg-indigo-50 text-indigo-800">{club.department_name}</Badge>
                  )}
                  <Badge className="bg-blue-50 text-blue-700">{club.category}</Badge>
                  <Badge className="bg-slate-100 text-slate-600">
                    {ENROLLMENT_MODE_LABEL[club.enrollment_mode]}
                  </Badge>
                  {club.academic_year_code && (
                    <Badge className="bg-slate-100 text-slate-600">
                      {club.academic_year_code}
                    </Badge>
                  )}
                  {club.is_rollover && (
                    <Badge className="bg-violet-100 text-violet-800">Bartur</Badge>
                  )}
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                <span className="text-xs text-slate-500">
                  Nxënës: {club.active_student_count ?? 0}
                  {club.max_members ? ` / ${club.max_members}` : ''}
                </span>
                <div className="flex flex-wrap gap-2">
                  {(club.status === 'active' || club.status === 'archived') &&
                    plannedYears.some((y) => y.id !== club.academic_year_id) &&
                    (school_role === 'Admin' ||
                      myPrimaryClubIds.has(club.id) ||
                      (club.status === 'archived' && club.created_by === user?.id)) && (
                      <button
                        type="button"
                        onClick={() => {
                          const firstPlanned = plannedYears.find(
                            (y) => y.id !== club.academic_year_id,
                          );
                          setRolloverTarget(club);
                          setRolloverYearId(firstPlanned?.id ?? '');
                          setRolloverNote('');
                        }}
                        className="rounded-lg border border-violet-300 bg-violet-50 px-2.5 py-1.5 text-xs font-medium text-violet-800 hover:bg-violet-100"
                      >
                        Barte
                      </button>
                    )}
                  {canApproveClubs && club.status === 'pending_approval' && (
                    <>
                      <button
                        type="button"
                        disabled={reviewingClubId === club.id}
                        onClick={() => void handleReviewClub(club, 'approved')}
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                      >
                        Aprovo
                      </button>
                      <button
                        type="button"
                        disabled={reviewingClubId === club.id}
                        onClick={() => {
                          setRejectTarget(club);
                          setRejectNote('');
                        }}
                        className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-60"
                      >
                        Refuzo
                      </button>
                    </>
                  )}
                  {school_role === 'Nxenes' && club.status === 'active' && (
                    myActiveClubIds.has(club.id) ? (
                      <Badge className="bg-emerald-100 text-emerald-800">
                        Anëtar aktiv
                      </Badge>
                    ) : club.enrollment_mode !== 'closed' ? (
                      <button
                        type="button"
                        onClick={() => void handleJoin(club)}
                        className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                      >
                        {club.enrollment_mode === 'open' ? 'Regjistrohu' : 'Dërgo kërkesë'}
                      </button>
                    ) : null
                  )}
                  <Link
                    href={`/clubs/${club.id}`}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Hap
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
