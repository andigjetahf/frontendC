'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/components/auth-provider';
import { Badge } from '@/components/badge';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import {
  PROFESSIONAL_FIELD_LABEL,
  PROJECT_ORIGIN_LABEL,
  PROJECT_TIER_CLASS,
  PROJECT_TIER_LABEL,
  SUBMISSION_STATUS_CLASS,
  SUBMISSION_STATUS_LABEL,
} from '@/lib/format';
import type {
  ClubItem,
  ContinuationCandidate,
  DepartmentItem,
  DepartmentsListResponse,
  ProfessionalField,
  ProjectItem,
  ProjectOriginType,
  ProjectTier,
  ProjectType,
  StudentLevel,
  StudentLevelResponse,
} from '@/lib/types';

type ProjectsTab = 'mine' | 'showcase';

const TIER_RANK: Record<StudentLevel, number> = {
  easy: 1,
  medium: 2,
  hard: 3,
  legendary: 4,
};

/**
 * Faqja qendrore /projects:
 *  - Tab "Projektet e mia": projektet e dukshme nga klubet + krijimi me project_tier & origin_type.
 *  - Tab "Vitrinë Edukative (Projekte Hard)": i dukshem per te gjithe nxenesit (perfshire Easy/Medium)
 *    si model frymezimi nga GET /api/v1/projects/showcase.
 */
export default function ProjectsPage() {
  const { school_role, active_clubs } = useAuth();
  const [activeTab, setActiveTab] = useState<ProjectsTab>('mine');
  const [clubs, setClubs] = useState<ClubItem[]>([]);
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [showcaseProjects, setShowcaseProjects] = useState<ProjectItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Krijimi i projektit me project_tier sipas nivelit te nxenesit ne klubin e zgjedhur
  const [showCreate, setShowCreate] = useState(false);
  const [createClubId, setCreateClubId] = useState('');
  const [clubLevel, setClubLevel] = useState<StudentLevel | null>(null);
  const [continuationCandidates, setContinuationCandidates] = useState<ContinuationCandidate[]>([]);
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [projectType, setProjectType] = useState<ProjectType>('individual');
  const [projectTier, setProjectTier] = useState<ProjectTier>('medium');
  const [professionalField, setProfessionalField] = useState<ProfessionalField>('tjeter');
  const [originType, setOriginType] = useState<ProjectOriginType>('standard');
  const [continuedFromId, setContinuedFromId] = useState('');
  const [catalogRef, setCatalogRef] = useState('');
  const [minTeam, setMinTeam] = useState('2');
  const [maxTeam, setMaxTeam] = useState('5');
  const [visibility, setVisibility] = useState<'club_only' | 'school_public'>('club_only');
  const [creating, setCreating] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [clubsRes, showcaseRes, deptsRes] = await Promise.all([
        apiRequest<{ items: ClubItem[] }>('/clubs?limit=50').catch(() => ({
          items: [] as ClubItem[],
        })),
        apiRequest<{ projects: ProjectItem[] }>('/projects/showcase?tier=hard&limit=24').catch(
          () => ({ projects: [] as ProjectItem[] }),
        ),
        apiRequest<DepartmentsListResponse>('/departments').catch(() => ({
          items: [] as DepartmentItem[],
        })),
      ]);
      setClubs(clubsRes.items);
      setShowcaseProjects(showcaseRes.projects);
      setDepartments(deptsRes.items);

      const all = await Promise.all(
        clubsRes.items.map((c) =>
          apiRequest<{ projects: ProjectItem[] }>(`/clubs/${c.id}/projects`)
            .then((r) => r.projects.map((p) => ({ ...p, club_name: c.name })))
            .catch(() => [] as ProjectItem[]),
        ),
      );
      setProjects(all.flat());

      if (clubsRes.items.length > 0) {
        const defaultClub =
          active_clubs[0]?.id ??
          clubsRes.items.find((c) => c.status === 'active')?.id ??
          clubsRes.items[0].id;
        setCreateClubId((prev) => prev || defaultClub);
      }
    } finally {
      setLoading(false);
    }
  }, [active_clubs]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Lexon nivelin aktual te nxenesit ne klubin e zgjedhur qe te kufizoje project_tier
  useEffect(() => {
    if (!createClubId || school_role !== 'Nxenes') {
      setClubLevel(null);
      return;
    }
    let cancelled = false;
    apiRequest<StudentLevelResponse>(`/clubs/${createClubId}/my-level`)
      .then((res) => {
        if (!cancelled) {
          setClubLevel(res.current_level);
          if (res.current_level === 'medium') setProjectTier('medium');
        }
      })
      .catch(() => {
        if (!cancelled) setClubLevel(null);
      });
    return () => {
      cancelled = true;
    };
  }, [createClubId, school_role]);

  // Kufijte efektive te departamentit per klubin e zgjedhur gjate krijimit te projektit
  const selectedCreateClub = clubs.find((c) => c.id === createClubId) ?? null;
  const selectedDepartment = selectedCreateClub
    ? departments.find((d) => d.id === selectedCreateClub.department_id) ?? null
    : null;
  const deptLimits = selectedDepartment?.effective_limits ?? {
    max_clubs_per_student: 3,
    max_projects_per_student: 2,
    default_team_min: 2,
    default_team_max: 5,
  };

  // Pershtat kufijte e ekipit kur zgjidhet klubi ose niveli (Legendary 1-6 vs Medium/Hard sipas departamentit 1-6)
  useEffect(() => {
    if (projectType === 'group') {
      if (projectTier === 'legendary') {
        setMinTeam('1');
        setMaxTeam('6');
      } else {
        setMinTeam(String(deptLimits.default_team_min));
        setMaxTeam(String(deptLimits.default_team_max));
      }
    }
  }, [projectTier, projectType, deptLimits.default_team_min, deptLimits.default_team_max]);

  const isTierUnlocked = (tier: ProjectTier): boolean => {
    if (school_role !== 'Nxenes' || !clubLevel) return school_role !== 'Nxenes';
    return TIER_RANK[clubLevel] >= TIER_RANK[tier];
  };

  // Vendim (#37A): projektet krijohen vetem ne klube me status 'active' (edhe per Admin)
  const creatableClubs =
    school_role === 'Admin'
      ? clubs.filter((c) => c.status === 'active')
      : clubs.filter(
          (c) => c.status === 'active' && active_clubs.some((ac) => ac.id === c.id),
        );

  // Ngarkon projektet Hard te aprovuara/vleresuara nder vite per club_lineage_id te klubit te zgjedhur
  useEffect(() => {
    if (originType !== 'continuation' || !showCreate || !createClubId) {
      return;
    }
    let cancelled = false;
    setLoadingCandidates(true);
    apiRequest<{ projects: ContinuationCandidate[] }>(
      `/clubs/${createClubId}/continuation-candidates`,
    )
      .then((res) => {
        if (!cancelled) {
          setContinuationCandidates(res.projects);
        }
      })
      .catch(() => {
        if (!cancelled) setContinuationCandidates([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingCandidates(false);
      });
    return () => {
      cancelled = true;
    };
  }, [createClubId, originType, showCreate]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!createClubId) return;
    if (originType === 'continuation' && !continuedFromId) {
      setFeedback({
        type: 'err',
        text: 'Zgjidhni projektin burimor Hard që do të vazhdohet.',
      });
      return;
    }
    if (originType === 'public_catalog' && !catalogRef.trim()) {
      setFeedback({
        type: 'err',
        text: 'Plotësoni referencën nga Katalogu Publik i Projekteve.',
      });
      return;
    }
    setFeedback(null);
    setCreating(true);
    try {
      await apiRequest(`/clubs/${createClubId}/projects`, {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          project_type: projectType,
          project_tier: projectTier,
          professional_field: professionalField,
          origin_type: originType,
          ...(originType === 'continuation' && continuedFromId
            ? { continued_from_project_id: continuedFromId }
            : {}),
          ...(originType === 'public_catalog' && catalogRef.trim()
            ? { catalog_reference_text: catalogRef.trim() }
            : {}),
          ...(projectType === 'group'
            ? { min_team_size: Number(minTeam), max_team_size: Number(maxTeam) }
            : {}),
          visibility,
        }),
      });
      setTitle('');
      setDescription('');
      setProfessionalField('tjeter');
      setOriginType('standard');
      setContinuedFromId('');
      setCatalogRef('');
      setShowCreate(false);
      setFeedback({ type: 'ok', text: 'Projekti u krijua me sukses.' });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi krijimi i projektit.',
      });
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Projektet</h1>
          <p className="mt-1 text-sm text-slate-600">
            Projektet tuaja sipas nivelit (Medium, Hard, Legendary) dhe Vitrina Edukative e projekteve të Vitit 3.
          </p>
        </div>
        {creatableClubs.length > 0 && (
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            {showCreate ? 'Mbyll formularin' : '+ Krijo projekt'}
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

      {/* Formulari i krijimit te projektit me project_tier & origin_type */}
      {showCreate && creatableClubs.length > 0 && (
        <form
          onSubmit={handleCreate}
          className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-5 md:grid-cols-2"
        >
          <h2 className="md:col-span-2 text-base font-semibold text-slate-900">
            Projekt i ri
          </h2>
          <select
            required
            value={createClubId}
            onChange={(e) => setCreateClubId(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            {creatableClubs.map((c) => (
              <option key={c.id} value={c.id}>
                Klubi: {c.name}
              </option>
            ))}
          </select>
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Titulli i projektit"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <select
            value={projectTier}
            onChange={(e) => setProjectTier(e.target.value as ProjectTier)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="medium" disabled={!isTierUnlocked('medium')}>
              {PROJECT_TIER_LABEL.medium}
            </option>
            <option value="hard" disabled={!isTierUnlocked('hard')}>
              {PROJECT_TIER_LABEL.hard}
            </option>
            <option value="legendary" disabled={!isTierUnlocked('legendary')}>
              {PROJECT_TIER_LABEL.legendary}
            </option>
          </select>
          <select
            value={professionalField}
            onChange={(e) => setProfessionalField(e.target.value as ProfessionalField)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            aria-label="Drejtimi profesional"
          >
            {(Object.keys(PROFESSIONAL_FIELD_LABEL) as ProfessionalField[]).map((pf) => (
              <option key={pf} value={pf}>
                Drejtimi: {PROFESSIONAL_FIELD_LABEL[pf]}
              </option>
            ))}
          </select>
          <select
            value={originType}
            onChange={(e) => setOriginType(e.target.value as ProjectOriginType)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            {(Object.keys(PROJECT_ORIGIN_LABEL) as ProjectOriginType[]).map((orig) => (
              <option key={orig} value={orig}>
                Origjina: {PROJECT_ORIGIN_LABEL[orig]}
              </option>
            ))}
          </select>
          {school_role === 'Nxenes' && clubLevel === 'easy' && (
            <p className="md:col-span-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              Në klubin e zgjedhur jeni në nivelin <strong>Easy (Viti 1)</strong>. Përfundoni Bazat Didaktike dhe testet Easy për të zhbllokuar projektet Medium.
            </p>
          )}
          {originType === 'continuation' && (
            <div className="md:col-span-2 space-y-1">
              <select
                required
                value={continuedFromId}
                onChange={(e) => setContinuedFromId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">
                  {loadingCandidates
                    ? 'Duke ngarkuar projektet Hard ndër vite...'
                    : 'Zgjidh projektin burimor Hard (i detyrueshëm)...'}
                </option>
                {continuationCandidates.map((hp) => (
                  <option key={hp.id} value={hp.id}>
                    {hp.title} ({hp.academic_year_code} · {hp.current_status})
                  </option>
                ))}
              </select>
              {!loadingCandidates && continuationCandidates.length === 0 && (
                <p className="text-[11px] text-amber-800">
                  Nuk u gjet asnjë projekt Hard i aprovuar/vlerësuar në historikun e këtij klubi.
                </p>
              )}
            </div>
          )}
          {originType === 'public_catalog' && (
            <input
              required
              value={catalogRef}
              onChange={(e) => setCatalogRef(e.target.value)}
              placeholder="Referenca / titulli nga Katalogu Publik (e detyrueshme)..."
              className="md:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          )}
          <select
            value={projectType}
            onChange={(e) => setProjectType(e.target.value as ProjectType)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="individual">Individual</option>
            <option value="group">
              {projectTier === 'legendary'
                ? 'Në grup (1–6 nxënës)'
                : `Në grup (${deptLimits.default_team_min}–${deptLimits.default_team_max} parazgjedhje, 1–6 max)`}
            </option>
          </select>
          <select
            value={visibility}
            onChange={(e) => setVisibility(e.target.value as 'club_only' | 'school_public')}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="club_only">Vetëm klubi</option>
            <option value="school_public">Vitrinë publike e shkollës</option>
          </select>
          {projectType === 'group' && (
            <>
              <input
                type="number"
                min={1}
                max={6}
                value={minTeam}
                onChange={(e) => setMinTeam(e.target.value)}
                placeholder="Min anëtarë"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="number"
                min={1}
                max={6}
                value={maxTeam}
                onChange={(e) => setMaxTeam(e.target.value)}
                placeholder="Max anëtarë"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </>
          )}
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Përshkrimi i projektit..."
            className="md:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          {selectedDepartment && (
            <p className="md:col-span-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs text-indigo-900">
              Departamenti <strong>{selectedDepartment.name}</strong>: një nxënës mund të ketë maksimumi{' '}
              <strong>{deptLimits.max_projects_per_student}</strong> projekte aktive (draft / submitted / needs_revision)
              njëkohësisht në këtë departament (si lider ose anëtar).
            </p>
          )}
          {projectTier === 'legendary' && (
            <p className="md:col-span-2 rounded-lg border border-purple-200 bg-purple-50 px-3 py-2 text-xs text-purple-900">
              Projektet <strong>Legendary (Viti 4)</strong> kërkojnë detyrimisht të paktën 1 <strong>Mësues Mentor</strong> të caktuar para dorëzimit (Submit).
            </p>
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
              disabled={creating || (school_role === 'Nxenes' && clubLevel === 'easy')}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {creating ? 'Duke krijuar...' : 'Krijo projektin'}
            </button>
          </div>
        </form>
      )}

      {/* Ndarje e qarte: Projektet e mia vs Vitrina Edukative (Hard) */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('mine')}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
            activeTab === 'mine'
              ? 'bg-blue-600 text-white'
              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          Projektet e dukshme ({projects.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('showcase')}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
            activeTab === 'showcase'
              ? 'bg-amber-600 text-white'
              : 'border border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100'
          }`}
        >
          Vitrinë Edukative — Projekte Hard ({showcaseProjects.length})
        </button>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Duke ngarkuar projektet...
        </div>
      ) : activeTab === 'showcase' ? (
        showcaseProjects.length === 0 ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-8 text-center text-sm text-slate-600">
            Ende nuk ka projekte shkollore të nivelit <strong>Hard</strong> të aprovuara në vitrinën edukative.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {showcaseProjects.map((p) => (
              <article
                key={p.id}
                className="rounded-xl border border-amber-200 bg-white p-5"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge className="bg-amber-100 text-amber-800">
                    Vitrinë Edukative (Hard)
                  </Badge>
                  {p.professional_field && p.professional_field !== 'tjeter' && (
                    <Badge className="bg-sky-50 text-sky-800">
                      {PROFESSIONAL_FIELD_LABEL[p.professional_field]}
                    </Badge>
                  )}
                  {p.academic_year_code && (
                    <Badge className="bg-slate-100 text-slate-600">
                      {p.academic_year_code}
                    </Badge>
                  )}
                </div>
                <Link
                  href={`/projects/${p.id}`}
                  className="mt-2 block text-base font-semibold text-slate-900 hover:text-blue-600"
                >
                  {p.title}
                </Link>
                <div className="mt-0.5 text-xs text-slate-500">
                  {p.club_name ?? ''}
                  {p.club_category ? ` · ${p.club_category}` : ''}
                </div>
                <p className="mt-2 line-clamp-3 text-sm text-slate-600">
                  {p.description || 'Pa përshkrim.'}
                </p>
                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                  <span>
                    Ekip: {p.team_size ?? 1} · Mentorë: {p.mentor_count ?? 0}
                  </span>
                  <Link href={`/projects/${p.id}`} className="font-semibold text-amber-700 hover:underline">
                    Shiko modelin →
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )
      ) : projects.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Asnjë projekt i disponueshëm.{' '}
          <Link href="/clubs" className="text-blue-600 hover:underline">
            Hapni një klub
          </Link>{' '}
          për të krijuar projektin tuaj.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {projects.map((p) => (
            <article key={p.id} className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-start justify-between gap-2">
                <Link
                  href={`/projects/${p.id}`}
                  className="text-base font-semibold text-slate-900 hover:text-blue-600"
                >
                  {p.title}
                </Link>
                <Badge className={SUBMISSION_STATUS_CLASS[p.current_status]}>
                  {SUBMISSION_STATUS_LABEL[p.current_status]}
                </Badge>
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {p.project_tier && (
                  <Badge className={PROJECT_TIER_CLASS[p.project_tier]}>
                    {PROJECT_TIER_LABEL[p.project_tier]}
                  </Badge>
                )}
                {p.professional_field && p.professional_field !== 'tjeter' && (
                  <Badge className="bg-sky-50 text-sky-800">
                    {PROFESSIONAL_FIELD_LABEL[p.professional_field]}
                  </Badge>
                )}
                {p.visibility === 'school_public' && p.project_tier === 'hard' && (
                  <Badge className="bg-amber-50 text-amber-800">Vitrinë Edukative</Badge>
                )}
              </div>
              <div className="mt-1.5 text-xs text-slate-500">{p.club_name ?? ''}</div>
              <p className="mt-2 line-clamp-2 text-sm text-slate-600">
                {p.description || 'Pa përshkrim.'}
              </p>
              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                <span>
                  {p.project_type === 'group' ? 'Në grup' : 'Individual'} · {p.submission_count ?? 0} dorëzime
                </span>
                <Link href={`/projects/${p.id}`} className="font-semibold text-blue-600 hover:underline">
                  Shiko →
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
