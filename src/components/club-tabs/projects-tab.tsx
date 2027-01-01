'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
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
  ContinuationCandidate,
  DepartmentEffectiveLimits,
  ProfessionalField,
  ProjectItem,
  ProjectOriginType,
  ProjectTier,
  ProjectType,
  StudentLevel,
} from '@/lib/types';

const TIER_RANK: Record<StudentLevel, number> = {
  easy: 1,
  medium: 2,
  hard: 3,
  legendary: 4,
};

export function ClubProjectsTab({
  clubId,
  isArchived,
  isActiveClub = true,
  canCreateProject,
  myLevel,
  departmentLimits,
  departmentName,
}: {
  clubId: string;
  isArchived: boolean;
  isActiveClub?: boolean;
  canCreateProject: boolean;
  myLevel?: StudentLevel;
  departmentLimits?: DepartmentEffectiveLimits;
  departmentName?: string;
}) {
  const effectiveTeamMin = departmentLimits?.default_team_min ?? 2;
  const effectiveTeamMax = departmentLimits?.default_team_max ?? 5;
  const maxProjectsPerStudent = departmentLimits?.max_projects_per_student ?? 2;
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [continuationCandidates, setContinuationCandidates] = useState<ContinuationCandidate[]>([]);
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [projectType, setProjectType] = useState<ProjectType>('individual');
  const [projectTier, setProjectTier] = useState<ProjectTier>('medium');
  const [professionalField, setProfessionalField] = useState<ProfessionalField>('tjeter');
  const [originType, setOriginType] = useState<ProjectOriginType>('standard');
  const [continuedFromId, setContinuedFromId] = useState('');
  const [catalogRef, setCatalogRef] = useState('');
  const [minTeam, setMinTeam] = useState(String(effectiveTeamMin));
  const [maxTeam, setMaxTeam] = useState(String(effectiveTeamMax));
  const [visibility, setVisibility] = useState<'club_only' | 'school_public'>('club_only');

  const isTierUnlocked = (tier: ProjectTier): boolean => {
    if (!myLevel) return true; // Stafi / Admin nuk kufizohen nga niveli
    return TIER_RANK[myLevel] >= TIER_RANK[tier];
  };

  // Kur zgjidhet origin_type='continuation', ngarko projektet Hard te aprovuara/vleresuara
  // neper te gjitha vitet e club_lineage_id nga GET /clubs/:clubId/continuation-candidates
  useEffect(() => {
    if (originType !== 'continuation' || !showCreate) {
      return;
    }
    let cancelled = false;
    setLoadingCandidates(true);
    apiRequest<{ projects: ContinuationCandidate[] }>(
      `/clubs/${clubId}/continuation-candidates`,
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
  }, [clubId, originType, showCreate]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ projects: ProjectItem[] }>(`/clubs/${clubId}/projects`);
      setProjects(res.projects);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Nuk u ngarkuan projektet.',
      });
    } finally {
      setLoading(false);
    }
  }, [clubId]);

  useEffect(() => {
    void load();
  }, [load]);

  // Pershtat kufijte e ekipit kur kalon te Legendary (1-6) vs Medium/Hard (sipas departamentit, brenda 1-6)
  useEffect(() => {
    if (projectType === 'group') {
      if (projectTier === 'legendary') {
        setMinTeam('1');
        setMaxTeam('6');
      } else {
        setMinTeam(String(effectiveTeamMin));
        setMaxTeam(String(effectiveTeamMax));
      }
    }
  }, [projectTier, projectType, effectiveTeamMin, effectiveTeamMax]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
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
    try {
      await apiRequest(`/clubs/${clubId}/projects`, {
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
      await load();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi krijimi i projektit.',
      });
    }
  }

  return (
    <div className="space-y-4">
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

      {!isActiveClub && !isArchived && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          Krijimi i projekteve të reja aktivizohet vetëm pasi klubi të jetë në statusin <strong>Aktiv</strong>.
        </div>
      )}

      {myLevel === 'easy' && isActiveClub && !isArchived && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
          Aktualisht jeni në nivelin <strong>Easy (Viti 1)</strong>. Përfundoni Bazat Didaktike dhe testet Easy në tab-in <strong>Kurrikula</strong> për të zhbllokuar krijimin e projekteve <strong>Medium</strong>.
        </div>
      )}

      {canCreateProject && isActiveClub && !isArchived && myLevel !== 'easy' && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            {showCreate ? 'Mbyll' : '+ Projekt i ri'}
          </button>
        </div>
      )}

      {showCreate && isActiveClub && !isArchived && (
        <form
          onSubmit={handleCreate}
          className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-5 md:grid-cols-2"
        >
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
            value={projectType}
            onChange={(e) => setProjectType(e.target.value as ProjectType)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="individual">Individual</option>
            <option value="group">
              {projectTier === 'legendary'
                ? 'Në grup (1–6 nxënës)'
                : `Në grup (${effectiveTeamMin}–${effectiveTeamMax} parazgjedhje, 1–6 max)`}
            </option>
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
                  Nuk u gjet asnjë projekt Hard i aprovuar/vlerësuar në historikun e këtij klubi (përfshirë vitet e kaluara).
                </p>
              )}
            </div>
          )}
          {originType === 'public_catalog' && (
            <input
              required
              value={catalogRef}
              onChange={(e) => setCatalogRef(e.target.value)}
              placeholder="Referenca / titulli nga Katalogu Publik i Projekteve (e detyrueshme)..."
              className="md:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          )}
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
          <select
            value={visibility}
            onChange={(e) => setVisibility(e.target.value as 'club_only' | 'school_public')}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="club_only">Vetëm klubi</option>
            <option value="school_public">Vitrinë publike e shkollës</option>
          </select>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Përshkrimi i projektit..."
            className="md:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <p className="md:col-span-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs text-indigo-900">
            Kufiri i departamentit{departmentName ? ` (${departmentName})` : ''}: maksimumi{' '}
            <strong>{maxProjectsPerStudent}</strong> projekte aktive (draft / submitted / needs_revision)
            për nxënës në vitin shkollor aktual (si lider ose anëtar; mentorët nuk numërohen).
          </p>
          {projectTier === 'legendary' && (
            <p className="md:col-span-2 rounded-lg border border-purple-200 bg-purple-50 px-3 py-2 text-xs text-purple-900">
              Projektet <strong>Legendary (Viti 4)</strong> kërkojnë detyrimisht të paktën 1 <strong>Mësues Mentor</strong> të caktuar përpara dorëzimit (Submit).
            </p>
          )}
          <div className="md:col-span-2 flex justify-end">
            <button
              type="submit"
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              Krijo projektin
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="py-6 text-sm text-slate-500">Duke ngarkuar projektet...</div>
      ) : projects.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
          Nuk ka projekte në këtë klub ende.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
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
              <div className="mt-2 flex flex-wrap gap-1.5">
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
                {p.origin_type && p.origin_type !== 'standard' && (
                  <Badge className="bg-slate-100 text-slate-700">
                    {PROJECT_ORIGIN_LABEL[p.origin_type]}
                  </Badge>
                )}
              </div>
              <p className="mt-2 line-clamp-2 text-sm text-slate-600">
                {p.description || 'Pa përshkrim.'}
              </p>
              <div className="mt-4 flex items-center justify-between text-xs text-slate-500">
                <span>
                  {p.project_type === 'group' ? `Grup (${p.team_size ?? 1}/${p.max_team_size})` : 'Individual'} ·{' '}
                  {p.submission_count ?? 0} dorëzime
                </span>
                <Link
                  href={`/projects/${p.id}`}
                  className="font-semibold text-blue-600 hover:underline"
                >
                  Hap projektin →
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
