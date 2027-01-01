'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/components/auth-provider';
import { Badge } from '@/components/badge';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import {
  CATALOG_MATCH_STATUS_CLASS,
  CATALOG_MATCH_STATUS_LABEL,
  CATALOG_TOPIC_STATUS_CLASS,
  CATALOG_TOPIC_STATUS_LABEL,
  formatDateTime,
  PROJECT_TIER_CLASS,
  PROJECT_TIER_LABEL,
} from '@/lib/format';
import type {
  CatalogMatch,
  CatalogTopic,
  ClubItem,
  ClubMember,
  DepartmentItem,
  DepartmentsListResponse,
  StudentLevel,
  StudentLevelResponse,
} from '@/lib/types';

const DOMAINS = [
  'Robotikë',
  'Elektronikë',
  'Software / Web',
  'CNC / Prodhim',
  'AI / Shkencë të Dhënash',
  'IoT / Automatizim',
  'Të tjera',
];

/**
 * Faqja /catalog — Katalogu Publik i Projekteve & Mekanizmi "Match" (Legendary / Viti 4):
 *  - Lexohet nga te gjithe perdoruesit e autentikuar (edhe Easy/Medium si frymezim).
 *  - Stafi publikon direkt temat; nxenesit Hard/Legendary dërgojne propozim ne pending_approval.
 *  - Rrjedha Match: nxenesi Hard/Legendary aplikon me 1+ mentorë -> mentor-review -> dept-review
 *    (ku krijohet automatikisht projekti Legendary dhe hapet lidhja /projects/[created_project_id]).
 */
export default function CatalogPage() {
  const { user, school_role } = useAuth();
  const [activeTab, setActiveTab] = useState<'topics' | 'matches'>('topics');
  const [topics, setTopics] = useState<CatalogTopic[]>([]);
  const [matches, setMatches] = useState<CatalogMatch[]>([]);
  const [clubs, setClubs] = useState<ClubItem[]>([]);
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Filtrat e katalogut
  const [search, setSearch] = useState('');
  const [filterTier, setFilterTier] = useState<'hard' | 'legendary' | ''>('');
  const [filterDomain, setFilterDomain] = useState('');
  const [filterDepartmentId, setFilterDepartmentId] = useState('');

  // Formular krijimi / propozimi te nje teme te re
  const [showCreateTopic, setShowCreateTopic] = useState(false);
  const [topicDepartmentId, setTopicDepartmentId] = useState('');
  const [topicTitle, setTopicTitle] = useState('');
  const [topicSummary, setTopicSummary] = useState('');
  const [topicDesc, setTopicDesc] = useState('');
  const [topicDomain, setTopicDomain] = useState('Robotikë');
  const [topicTier, setTopicTier] = useState<'hard' | 'legendary'>('legendary');
  const [topicSkills, setTopicSkills] = useState('');
  const [topicMaxTeam, setTopicMaxTeam] = useState('4');
  const [topicMaxParallel, setTopicMaxParallel] = useState('1');
  const [publishNow, setPublishNow] = useState(true);

  // Gjendja e modalit/formularit "Apliko / Match"
  const [matchTopic, setMatchTopic] = useState<CatalogTopic | null>(null);
  const [matchClubId, setMatchClubId] = useState('');
  const [clubMembers, setClubMembers] = useState<ClubMember[]>([]);
  const [myClubLevel, setMyClubLevel] = useState<StudentLevel | null>(null);
  const [selectedMentors, setSelectedMentors] = useState<string[]>([]);
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);
  const [memberSearch, setMemberSearch] = useState('');
  const [matchMotivation, setMatchMotivation] = useState('');
  const [matchPlan, setMatchPlan] = useState('');

  // Shenime per refuzime / shqyrtime
  const [reviewNote, setReviewNote] = useState('');
  const [rejectTopicId, setRejectTopicId] = useState<string | null>(null);
  const [rejectMatchTarget, setRejectMatchTarget] = useState<{
    id: string;
    mode: 'mentor' | 'dept';
  } | null>(null);

  // Gjendja e editimit inline te nje teme katalogu (PATCH /catalog-topics/:topicId)
  const [editingTopicId, setEditingTopicId] = useState<string | null>(null);
  const [editTopicDepartmentId, setEditTopicDepartmentId] = useState('');
  const [editTopicTitle, setEditTopicTitle] = useState('');
  const [editTopicSummary, setEditTopicSummary] = useState('');
  const [editTopicDesc, setEditTopicDesc] = useState('');
  const [editTopicDomain, setEditTopicDomain] = useState('Robotikë');
  const [editTopicTier, setEditTopicTier] = useState<'hard' | 'legendary'>('legendary');
  const [editTopicSkills, setEditTopicSkills] = useState('');
  const [editTopicMaxTeam, setEditTopicMaxTeam] = useState('4');
  const [editTopicMaxParallel, setEditTopicMaxParallel] = useState('1');
  const [editTopicStatus, setEditTopicStatus] = useState<'draft' | 'published' | 'archived'>('draft');

  const isStaff =
    school_role === 'Admin' ||
    school_role === 'Shef_Departamenti' ||
    school_role === 'Mesues';
  const isDeptOrAdmin =
    school_role === 'Admin' || school_role === 'Shef_Departamenti';
  const isStudent = school_role === 'Nxenes';

  // Per Shef_Departamenti kufizo dropdown-in e krijimit vetem te departamentet ku eshte head_user_id
  const creatableDepartments = useMemo(() => {
    if (school_role === 'Shef_Departamenti' && user) {
      return departments.filter((d) => d.head_user_id === user.id);
    }
    return departments;
  }, [departments, school_role, user]);

  const headedDepartmentIds = useMemo(
    () => new Set(departments.filter((d) => user && d.head_user_id === user.id).map((d) => d.id)),
    [departments, user],
  );

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (filterTier) qs.set('target_tier', filterTier);
      if (filterDomain) qs.set('domain_category', filterDomain);
      if (filterDepartmentId) qs.set('department_id', filterDepartmentId);
      const query = qs.toString() ? `?${qs.toString()}` : '';

      const [tRes, mRes, cRes, dRes] = await Promise.all([
        apiRequest<{ items: CatalogTopic[] }>(`/catalog-topics${query}`),
        apiRequest<{ items: CatalogMatch[] }>('/catalog-matches').catch(() => ({
          items: [] as CatalogMatch[],
        })),
        // Per nxenesit ngarko vetem klubet aktive ku jane anetare (?mine=true) qe te shmanget 403 NOT_CLUB_MEMBER
        apiRequest<{ items: ClubItem[] }>(
          isStudent ? '/clubs?mine=true&status=active&limit=50' : '/clubs?status=active&limit=50',
        ).catch(() => ({
          items: [] as ClubItem[],
        })),
        apiRequest<DepartmentsListResponse>('/departments').catch(() => ({
          items: [] as DepartmentItem[],
        })),
      ]);
      setTopics(tRes.items);
      setMatches(mRes.items);
      setClubs(cRes.items);
      setDepartments(dRes.items);
      if (dRes.items.length > 0) {
        const defaultDept =
          school_role === 'Shef_Departamenti' && user
            ? dRes.items.find((d) => d.head_user_id === user.id)?.id ?? ''
            : dRes.items[0].id;
        setTopicDepartmentId((prev) => prev || defaultDept);
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Nuk u ngarkua Katalogu Publik.',
      });
    } finally {
      setLoading(false);
    }
  }, [filterTier, filterDomain, filterDepartmentId, isStudent, school_role, user]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Kur nxenesi zgjedh klubin ne formularin Match, ngarko anetaret (mentoret & nxenesit) + nivelin e tij
  useEffect(() => {
    if (!matchTopic || !matchClubId) {
      setClubMembers([]);
      setMyClubLevel(null);
      return;
    }
    let cancelled = false;
    Promise.all([
      apiRequest<{ members: ClubMember[] }>(`/clubs/${matchClubId}/members`).catch(() => ({
        members: [] as ClubMember[],
      })),
      isStudent
        ? apiRequest<StudentLevelResponse>(`/clubs/${matchClubId}/my-level`).catch(() => null)
        : Promise.resolve(null),
    ]).then(([memRes, lvl]) => {
      if (cancelled) return;
      setClubMembers(memRes.members);
      setMyClubLevel(lvl?.current_level ?? null);
      setSelectedMentors([]);
      setSelectedMembers([]);
    });
    return () => {
      cancelled = true;
    };
  }, [matchTopic, matchClubId, isStudent]);

  const filteredTopics = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return topics;
    return topics.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.code.toLowerCase().includes(q) ||
        t.summary.toLowerCase().includes(q) ||
        t.required_skills.some((s) => s.toLowerCase().includes(q)),
    );
  }, [topics, search]);

  const mentorOptions = clubMembers.filter(
    (m) => m.member_role === 'mentor' || m.member_role === 'primary_teacher',
  );
  const studentOptions = clubMembers
    .filter(
      (m) =>
        (m.member_role === 'student' || m.member_role === 'coordinator') &&
        m.user_id !== user?.id,
    )
    .filter((m) => {
      const q = memberSearch.trim().toLowerCase();
      if (!q) return true;
      return (
        m.user?.full_name.toLowerCase().includes(q) ||
        m.user?.username.toLowerCase().includes(q)
      );
    });

  // Krijim / propozim teme te re
  async function handleCreateTopic(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    if (!topicDepartmentId) {
      setFeedback({ type: 'err', text: 'Zgjidhni departamentin e temës.' });
      return;
    }
    setBusy(true);
    try {
      await apiRequest('/catalog-topics', {
        method: 'POST',
        body: JSON.stringify({
          department_id: topicDepartmentId,
          title: topicTitle.trim(),
          summary: topicSummary.trim(),
          description: topicDesc.trim(),
          domain_category: topicDomain,
          target_tier: topicTier,
          required_skills: topicSkills
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          max_team_size: Math.min(topicTier === 'hard' ? 5 : 6, Math.max(1, Number(topicMaxTeam) || 4)),
          max_parallel_teams: Math.max(1, Number(topicMaxParallel) || 1),
          publish_immediately: isStaff ? publishNow : false,
        }),
      });
      setTopicTitle('');
      setTopicSummary('');
      setTopicDesc('');
      setTopicSkills('');
      setShowCreateTopic(false);
      setFeedback({
        type: 'ok',
        text: isStaff
          ? publishNow
            ? 'Tema u publikua në Katalogun Publik.'
            : 'Tema u ruajt si draft.'
          : 'Propozimi juaj u dërgua për miratim te Shefi i Departamentit.',
      });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi krijimi i temës.',
      });
    } finally {
      setBusy(false);
    }
  }

  // Hap formularin inline te editimit per nje teme te lejuar sipas rolit dhe statusit
  function startEditTopic(topic: CatalogTopic) {
    setEditingTopicId(topic.id);
    setEditTopicDepartmentId(topic.department_id);
    setEditTopicTitle(topic.title);
    setEditTopicSummary(topic.summary ?? '');
    setEditTopicDesc(topic.description ?? '');
    setEditTopicDomain(topic.domain_category);
    setEditTopicTier(topic.target_tier);
    setEditTopicSkills((topic.required_skills ?? []).join(', '));
    setEditTopicMaxTeam(String(topic.max_team_size));
    setEditTopicMaxParallel(String(topic.max_parallel_teams));
    setEditTopicStatus(
      topic.status === 'published' || topic.status === 'archived' ? topic.status : 'draft',
    );
    setFeedback(null);
  }

  // Ruan ndryshimet e temes (PATCH /catalog-topics/:topicId)
  async function handleUpdateTopic(e: React.FormEvent) {
    e.preventDefault();
    if (!editingTopicId) return;
    setFeedback(null);
    setBusy(true);
    try {
      await apiRequest(`/catalog-topics/${editingTopicId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          // Vetem Admin mund ta zhvendose temen ne nje departament tjeter
          ...(school_role === 'Admin' && editTopicDepartmentId
            ? { department_id: editTopicDepartmentId }
            : {}),
          title: editTopicTitle.trim(),
          summary: editTopicSummary.trim(),
          description: editTopicDesc.trim(),
          domain_category: editTopicDomain,
          target_tier: editTopicTier,
          required_skills: editTopicSkills
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          max_team_size: Math.min(
            editTopicTier === 'hard' ? 5 : 6,
            Math.max(1, Number(editTopicMaxTeam) || 4),
          ),
          max_parallel_teams: Math.max(1, Number(editTopicMaxParallel) || 1),
          // Vetem Shef_Departamenti / Admin mund te ndryshojne statusin e temes
          ...(isDeptOrAdmin ? { status: editTopicStatus } : {}),
        }),
      });
      setEditingTopicId(null);
      setFeedback({ type: 'ok', text: 'Tema e katalogut u përditësua.' });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi përditësimi i temës.',
      });
    } finally {
      setBusy(false);
    }
  }

  // Arkivon (soft-delete) nje teme katalogu (DELETE /catalog-topics/:topicId)
  async function handleArchiveTopic(topic: CatalogTopic) {
    if (!window.confirm(`Jeni i sigurt që dëshironi të arkivoni temën "${topic.title}"?`)) {
      return;
    }
    setFeedback(null);
    setBusy(true);
    try {
      await apiRequest(`/catalog-topics/${topic.id}`, { method: 'DELETE' });
      if (editingTopicId === topic.id) setEditingTopicId(null);
      setFeedback({ type: 'ok', text: `Tema "${topic.title}" u arkivua.` });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi arkivimi i temës.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleTopicReview(topicId: string, decision: 'approve' | 'reject', note = '') {
    setFeedback(null);
    setBusy(true);
    try {
      await apiRequest(`/catalog-topics/${topicId}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision, review_note: note }),
      });
      setRejectTopicId(null);
      setReviewNote('');
      setFeedback({
        type: 'ok',
        text: decision === 'approve' ? 'Tema u aprovua dhe u publikua.' : 'Tema u refuzua.',
      });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi shqyrtimi i temës.',
      });
    } finally {
      setBusy(false);
    }
  }

  // Dergon aplikimin Match per temen e zgjedhur
  async function handleApplyMatch(e: React.FormEvent) {
    e.preventDefault();
    if (!matchTopic) return;
    setFeedback(null);
    if (selectedMentors.length === 0) {
      setFeedback({
        type: 'err',
        text: 'Zgjidhni të paktën 1 Mësues Mentor nga klubi i zgjedhur.',
      });
      return;
    }
    setBusy(true);
    try {
      await apiRequest(`/catalog-topics/${matchTopic.id}/matches`, {
        method: 'POST',
        body: JSON.stringify({
          club_id: matchClubId,
          proposed_mentor_ids: selectedMentors,
          proposed_member_ids: selectedMembers,
          motivation_text: matchMotivation.trim(),
          implementation_plan: matchPlan.trim(),
        }),
      });
      setMatchTopic(null);
      setMatchMotivation('');
      setMatchPlan('');
      setSelectedMentors([]);
      setSelectedMembers([]);
      setFeedback({
        type: 'ok',
        text: 'Aplikimi Match u dërgua! Mentorët e propozuar u njoftuan për konfirmim.',
      });
      setActiveTab('matches');
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi dërgimi i aplikimit Match.',
      });
    } finally {
      setBusy(false);
    }
  }

  // Veprimet mbi Match: mentor-review, dept-review, cancel
  async function handleMatchAction(
    matchId: string,
    endpoint: 'mentor-review' | 'dept-review' | 'cancel',
    body: Record<string, unknown>,
    okMsg: string,
  ) {
    setFeedback(null);
    setBusy(true);
    try {
      const res = await apiRequest<{ created_project_id?: string | null }>(
        `/catalog-matches/${matchId}/${endpoint}`,
        { method: 'POST', body: JSON.stringify(body) },
      );
      setRejectMatchTarget(null);
      setReviewNote('');
      setFeedback({
        type: 'ok',
        text: res.created_project_id
          ? `${okMsg} Projekti u krijua automatikisht.`
          : okMsg,
      });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Veprimi mbi Match dështoi.',
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">
            Katalogu Publik i Projekteve &amp; Match
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Banka e strukturuar e temave të shkollës (Hard / Legendary). Nxënësit Hard dhe Legendary mund të bëjnë Match me 1+ mentorë.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreateTopic((v) => !v)}
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
        >
          {showCreateTopic
            ? 'Mbyll'
            : isStaff
              ? '+ Publiko temë të re'
              : '+ Propozo temë (Hard+)'}
        </button>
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

      {/* Formulari i krijimit / propozimit te temes */}
      {showCreateTopic && (
        <form
          onSubmit={handleCreateTopic}
          className="space-y-3 rounded-xl border border-blue-200 bg-white p-5"
        >
          <h2 className="text-sm font-semibold text-slate-900">
            {isStaff
              ? 'Krijo / Publiko temë në Katalogun Publik'
              : 'Propozo një temë të re (dërgohet për miratim te Shefi i Departamentit)'}
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input
              required
              minLength={4}
              value={topicTitle}
              onChange={(e) => setTopicTitle(e.target.value)}
              placeholder="Titulli i temës *"
              className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <select
              required
              value={topicDepartmentId}
              onChange={(e) => setTopicDepartmentId(e.target.value)}
              className="rounded-lg border border-indigo-300 px-3 py-2 text-sm"
              aria-label="Departamenti i temës"
            >
              <option value="">Zgjidh departamentin *</option>
              {creatableDepartments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
            <select
              value={topicDomain}
              onChange={(e) => setTopicDomain(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {DOMAINS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <select
              value={topicTier}
              onChange={(e) => setTopicTier(e.target.value as 'hard' | 'legendary')}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="legendary">Legendary (Viti 4)</option>
              <option value="hard">Hard (Viti 3)</option>
            </select>
          </div>
          {school_role === 'Shef_Departamenti' && creatableDepartments.length === 0 && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              Nuk jeni caktuar ende si Shef i asnjë departamenti aktiv; kontaktoni Admin-in përpara se të publikoni tema.
            </p>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input
              value={topicSummary}
              onChange={(e) => setTopicSummary(e.target.value)}
              placeholder="Përmbledhje e shkurtër (1 fjali)"
              className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="number"
              min={1}
              max={topicTier === 'hard' ? 5 : 6}
              value={topicMaxTeam}
              onChange={(e) => setTopicMaxTeam(e.target.value)}
              placeholder="Max ekipi"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              title="Numri maksimal i nxënësve në ekip"
            />
            <input
              type="number"
              min={1}
              max={50}
              value={topicMaxParallel}
              onChange={(e) => setTopicMaxParallel(e.target.value)}
              placeholder="Ekipe paralele"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              title="Sa ekipe mund ta marrin këtë temë paralelisht"
            />
            <input
              value={topicSkills}
              onChange={(e) => setTopicSkills(e.target.value)}
              placeholder="Aftësitë e kërkuara (të ndara me presje, p.sh. CAD, C++, PCB)"
              className="sm:col-span-2 lg:col-span-4 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <textarea
              rows={3}
              value={topicDesc}
              onChange={(e) => setTopicDesc(e.target.value)}
              placeholder="Përshkrimi i plotë teknik, objektivat dhe rezultati i pritur..."
              className="sm:col-span-2 lg:col-span-4 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            {isStaff ? (
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={publishNow}
                  onChange={(e) => setPublishNow(e.target.checked)}
                />
                Publiko menjëherë
              </label>
            ) : (
              <span className="text-xs text-slate-500">
                Do të shënohet si &ldquo;Në pritje miratimi&rdquo; derisa të aprovohet.
              </span>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowCreateTopic(false)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-700"
              >
                Anulo
              </button>
              <button
                type="submit"
                disabled={busy || (school_role === 'Shef_Departamenti' && creatableDepartments.length === 0)}
                className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {busy ? 'Duke ruajtur...' : 'Ruaj temën'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Switcher Temat vs Aplikimet Match */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('topics')}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
            activeTab === 'topics'
              ? 'bg-blue-600 text-white'
              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          Temat e Katalogut ({topics.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('matches')}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
            activeTab === 'matches'
              ? 'bg-blue-600 text-white'
              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          Aplikimet Match ({matches.length})
        </button>
      </div>

      {/* Formulari/Modal per "Apliko / Match" */}
      {matchTopic && (
        <form
          onSubmit={handleApplyMatch}
          className="space-y-4 rounded-xl border-2 border-purple-300 bg-purple-50/40 p-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-purple-950">
                Apliko / Match: {matchTopic.code} — {matchTopic.title}
              </h2>
              <p className="text-xs text-purple-900">
                Kërkon të paktën nivelin <strong>Hard</strong> në klubin e zgjedhur dhe të paktën 1 Mësues Mentor.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setMatchTopic(null)}
              className="rounded border border-purple-200 bg-white px-2.5 py-1 text-xs text-purple-900"
            >
              Mbyll
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block text-xs font-medium text-slate-700">
              Klubi aktiv *
              <select
                required
                value={matchClubId}
                onChange={(e) => setMatchClubId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              >
                <option value="">Zgjidh klubin...</option>
                {clubs.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex items-end text-xs">
              {matchClubId && isStudent && myClubLevel && (
                <div
                  className={`w-full rounded-lg border px-3 py-2 ${
                    myClubLevel === 'hard' || myClubLevel === 'legendary'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : 'border-red-200 bg-red-50 text-red-900'
                  }`}
                >
                  Niveli juaj në këtë klub: <strong>{myClubLevel}</strong>
                  {myClubLevel !== 'hard' && myClubLevel !== 'legendary' && (
                    <span> — kërkohet të paktën Hard për Match.</span>
                  )}
                </div>
              )}
            </div>
          </div>

          {matchClubId && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <div className="text-xs font-semibold text-slate-800">
                  Zgjidh Mentorët (min. 1) *
                </div>
                {mentorOptions.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">Nuk u gjetën mentorë në këtë klub.</p>
                ) : (
                  <ul className="mt-2 max-h-40 space-y-1.5 overflow-y-auto text-xs">
                    {mentorOptions.map((m) => (
                      <li key={m.user_id}>
                        <label className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={selectedMentors.includes(m.user_id)}
                            onChange={(e) =>
                              setSelectedMentors((prev) =>
                                e.target.checked
                                  ? [...prev, m.user_id]
                                  : prev.filter((id) => id !== m.user_id),
                              )
                            }
                          />
                          <span>
                            {m.user?.full_name ?? m.user_id} ({m.member_role === 'primary_teacher' ? 'Mësues Primar' : 'Mentor'})
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800">
                    Fto anëtarët e ekipit (opsionale, max {Math.max(0, matchTopic.max_team_size - 1)})
                  </span>
                </div>
                <input
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="Kërko nxënës..."
                  className="mt-2 w-full rounded border border-slate-300 px-2.5 py-1 text-xs"
                />
                <ul className="mt-2 max-h-32 space-y-1.5 overflow-y-auto text-xs">
                  {studentOptions.map((s) => (
                    <li key={s.user_id}>
                      <label className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={selectedMembers.includes(s.user_id)}
                          disabled={
                            !selectedMembers.includes(s.user_id) &&
                            selectedMembers.length >= Math.max(0, matchTopic.max_team_size - 1)
                          }
                          onChange={(e) =>
                            setSelectedMembers((prev) =>
                              e.target.checked
                                ? [...prev, s.user_id]
                                : prev.filter((id) => id !== s.user_id),
                            )
                          }
                        />
                        <span>{s.user?.full_name ?? s.user_id}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          <textarea
            required
            minLength={10}
            rows={2}
            value={matchMotivation}
            onChange={(e) => setMatchMotivation(e.target.value)}
            placeholder="Motivimi i ekipit për këtë temë (min. 10 karaktere) *"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
          />
          <textarea
            rows={2}
            value={matchPlan}
            onChange={(e) => setMatchPlan(e.target.value)}
            placeholder="Plani fillestar i zbatimit dhe fazave..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
          />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setMatchTopic(null)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700"
            >
              Anulo
            </button>
            <button
              type="submit"
              disabled={busy || !matchClubId || selectedMentors.length === 0}
              className="rounded-lg bg-purple-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-purple-800 disabled:opacity-50"
            >
              {busy ? 'Duke dërguar...' : 'Dërgo aplikimin Match'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Duke ngarkuar Katalogun Publik...
        </div>
      ) : activeTab === 'topics' ? (
        <div className="space-y-4">
          {/* Filtrat e temave */}
          <div className="flex flex-wrap gap-2">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Kërko temë, kod ose aftësi..."
              className="min-w-[220px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            />
            <select
              value={filterDepartmentId}
              onChange={(e) => setFilterDepartmentId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">Të gjitha departamentet</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
            <select
              value={filterTier}
              onChange={(e) => setFilterTier(e.target.value as 'hard' | 'legendary' | '')}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">Të gjitha nivelet</option>
              <option value="legendary">Legendary</option>
              <option value="hard">Hard</option>
            </select>
            <select
              value={filterDomain}
              onChange={(e) => setFilterDomain(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">Të gjitha kategoritë</option>
              {DOMAINS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          {filteredTopics.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Nuk ka tema që përputhen me filtrat aktualë.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {filteredTopics.map((topic) => {
                const slotsLeft =
                  topic.slots_remaining ??
                  Math.max(0, topic.max_parallel_teams - (topic.approved_matches_count ?? 0));
                // Propozuesi editon vetem draft/rejected; Admin ose Shefi i ketij departamenti kane akses te plote
                const isTopicDeptManager =
                  school_role === 'Admin' ||
                  (school_role === 'Shef_Departamenti' && headedDepartmentIds.has(topic.department_id));
                const canEditTopic =
                  isTopicDeptManager ||
                  Boolean(
                    user &&
                      topic.proposed_by === user.id &&
                      (topic.status === 'draft' || topic.status === 'rejected'),
                  );
                const canArchiveTopic = isTopicDeptManager && topic.status !== 'archived';
                return (
                  <article
                    key={topic.id}
                    className="flex flex-col rounded-xl border border-slate-200 bg-white p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-500">
                        {topic.code} · {topic.domain_category}
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {topic.department_name && (
                          <Badge className="bg-indigo-50 text-indigo-800">
                            {topic.department_name}
                          </Badge>
                        )}
                        <Badge className={PROJECT_TIER_CLASS[topic.target_tier]}>
                          {PROJECT_TIER_LABEL[topic.target_tier]}
                        </Badge>
                        <Badge className={CATALOG_TOPIC_STATUS_CLASS[topic.status]}>
                          {CATALOG_TOPIC_STATUS_LABEL[topic.status]}
                        </Badge>
                      </div>
                    </div>
                    <h3 className="mt-2 text-base font-semibold text-slate-900">{topic.title}</h3>
                    <p className="mt-1 text-xs text-slate-600">
                      {topic.summary || topic.description || 'Pa përshkrim të shkurtër.'}
                    </p>
                    {topic.required_skills.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1">
                        {topic.required_skills.map((skill) => (
                          <Badge key={skill} className="bg-slate-100 text-slate-700">
                            {skill}
                          </Badge>
                        ))}
                      </div>
                    )}
                    <div className="mt-auto pt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 text-xs">
                      <span className="text-slate-600">
                        Ekipi: max <strong>{topic.max_team_size}</strong> · Vende të lira:{' '}
                        <strong>
                          {slotsLeft} / {topic.max_parallel_teams}
                        </strong>
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {isTopicDeptManager && topic.status === 'pending_approval' && (
                          <>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleTopicReview(topic.id, 'approve')}
                              className="rounded bg-emerald-600 px-2.5 py-1 font-semibold text-white"
                            >
                              Aprovo
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                setRejectTopicId(topic.id);
                                setReviewNote('');
                              }}
                              className="rounded border border-red-200 bg-red-50 px-2.5 py-1 text-red-700"
                            >
                              Refuzo
                            </button>
                          </>
                        )}
                        {canEditTopic && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => startEditTopic(topic)}
                            className="rounded border border-slate-200 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Ndrysho
                          </button>
                        )}
                        {canArchiveTopic && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleArchiveTopic(topic)}
                            className="rounded border border-red-200 px-2.5 py-1 font-medium text-red-700 hover:bg-red-50 disabled:opacity-60"
                          >
                            Arkivo
                          </button>
                        )}
                        {/* Vetem nxenesit mund te aplikojne si lead_student_id ne Match (Admin bllokohet ne backend) */}
                        {topic.status === 'published' && slotsLeft > 0 && isStudent && (
                          <button
                            type="button"
                            onClick={() => {
                              setMatchTopic(topic);
                              setMatchClubId(clubs[0]?.id ?? '');
                            }}
                            className="rounded-lg bg-purple-700 px-3 py-1.5 font-semibold text-white hover:bg-purple-800"
                          >
                            Apliko / Match
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Formular inline per editimin e temes se katalogut */}
                    {editingTopicId === topic.id && canEditTopic && (
                      <form
                        onSubmit={handleUpdateTopic}
                        className="mt-3 space-y-2.5 rounded-lg border border-blue-200 bg-blue-50/50 p-3 text-xs"
                      >
                        <div className="font-semibold text-blue-950">
                          Përditëso temën: {topic.code}
                        </div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <input
                            required
                            minLength={4}
                            value={editTopicTitle}
                            onChange={(e) => setEditTopicTitle(e.target.value)}
                            placeholder="Titulli *"
                            className="sm:col-span-2 rounded border border-slate-300 bg-white px-2.5 py-1.5"
                          />
                          <select
                            value={editTopicDomain}
                            onChange={(e) => setEditTopicDomain(e.target.value)}
                            className="rounded border border-slate-300 bg-white px-2.5 py-1.5"
                          >
                            {DOMAINS.map((d) => (
                              <option key={d} value={d}>
                                {d}
                              </option>
                            ))}
                          </select>
                          <select
                            value={editTopicTier}
                            onChange={(e) => setEditTopicTier(e.target.value as 'hard' | 'legendary')}
                            className="rounded border border-slate-300 bg-white px-2.5 py-1.5"
                          >
                            <option value="legendary">Legendary (Viti 4)</option>
                            <option value="hard">Hard (Viti 3)</option>
                          </select>
                          <input
                            type="number"
                            min={1}
                            max={editTopicTier === 'hard' ? 5 : 6}
                            value={editTopicMaxTeam}
                            onChange={(e) => setEditTopicMaxTeam(e.target.value)}
                            placeholder="Max ekipi"
                            className="rounded border border-slate-300 bg-white px-2.5 py-1.5"
                          />
                          <input
                            type="number"
                            min={1}
                            max={50}
                            value={editTopicMaxParallel}
                            onChange={(e) => setEditTopicMaxParallel(e.target.value)}
                            placeholder="Ekipe paralele"
                            className="rounded border border-slate-300 bg-white px-2.5 py-1.5"
                          />
                          {school_role === 'Admin' && (
                            <select
                              value={editTopicDepartmentId}
                              onChange={(e) => setEditTopicDepartmentId(e.target.value)}
                              className="sm:col-span-2 rounded border border-indigo-300 bg-white px-2.5 py-1.5"
                            >
                              {departments.map((d) => (
                                <option key={d.id} value={d.id}>
                                  Departamenti: {d.name}
                                </option>
                              ))}
                            </select>
                          )}
                          {isTopicDeptManager && (
                            <select
                              value={editTopicStatus}
                              onChange={(e) =>
                                setEditTopicStatus(e.target.value as 'draft' | 'published' | 'archived')
                              }
                              className="sm:col-span-2 rounded border border-slate-300 bg-white px-2.5 py-1.5"
                            >
                              <option value="draft">Draft</option>
                              <option value="published">E publikuar</option>
                              <option value="archived">E arkivuar</option>
                            </select>
                          )}
                          <input
                            value={editTopicSummary}
                            onChange={(e) => setEditTopicSummary(e.target.value)}
                            placeholder="Përmbledhje e shkurtër"
                            className="sm:col-span-2 rounded border border-slate-300 bg-white px-2.5 py-1.5"
                          />
                          <input
                            value={editTopicSkills}
                            onChange={(e) => setEditTopicSkills(e.target.value)}
                            placeholder="Aftësitë (të ndara me presje)"
                            className="sm:col-span-2 rounded border border-slate-300 bg-white px-2.5 py-1.5"
                          />
                          <textarea
                            rows={3}
                            value={editTopicDesc}
                            onChange={(e) => setEditTopicDesc(e.target.value)}
                            placeholder="Përshkrimi i plotë..."
                            className="sm:col-span-2 rounded border border-slate-300 bg-white px-2.5 py-1.5"
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingTopicId(null)}
                            className="rounded border border-slate-300 bg-white px-2.5 py-1 text-slate-700"
                          >
                            Anulo
                          </button>
                          <button
                            type="submit"
                            disabled={busy}
                            className="rounded bg-blue-600 px-3 py-1 font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                          >
                            Ruaj temën
                          </button>
                        </div>
                      </form>
                    )}

                    {rejectTopicId === topic.id && (
                      <div className="mt-3 flex gap-2 border-t border-slate-100 pt-3">
                        <input
                          value={reviewNote}
                          onChange={(e) => setReviewNote(e.target.value)}
                          placeholder="Arsyeja e refuzimit..."
                          className="flex-1 rounded border border-red-200 px-2.5 py-1 text-xs"
                        />
                        <button
                          type="button"
                          disabled={busy || !reviewNote.trim()}
                          onClick={() => void handleTopicReview(topic.id, 'reject', reviewNote)}
                          className="rounded bg-red-600 px-3 py-1 text-xs font-semibold text-white disabled:opacity-50"
                        >
                          Dërgo
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {matches.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Nuk ka ende aplikime Match për të shfaqur.
            </div>
          ) : (
            matches.map((m) => {
              const isInvitedMentor =
                school_role === 'Admin' ||
                (user && m.proposed_mentor_ids.includes(user.id));
              const isApplicant =
                school_role === 'Admin' || (user && m.lead_student_id === user.id);

              return (
                <div
                  key={m.id}
                  className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-slate-900">
                          {m.topic_code} — {m.topic_title}
                        </h3>
                        {m.topic_department_name && (
                          <Badge className="bg-indigo-50 text-indigo-800">
                            Tema: {m.topic_department_name}
                          </Badge>
                        )}
                        {m.club_department_name &&
                          m.club_department_id !== m.topic_department_id && (
                            <Badge className="bg-slate-100 text-slate-700">
                              Klubi: {m.club_department_name} (CC)
                            </Badge>
                          )}
                        <Badge className={CATALOG_MATCH_STATUS_CLASS[m.status]}>
                          {CATALOG_MATCH_STATUS_LABEL[m.status]}
                        </Badge>
                      </div>
                      <div className="mt-1 text-xs text-slate-500">
                        Klubi: <strong>{m.club_name}</strong> · Lideri:{' '}
                        {m.lead_student?.full_name ?? m.lead_student_id} ·{' '}
                        {formatDateTime(m.created_at)}
                      </div>
                    </div>
                    {m.created_project_id && (
                      <Link
                        href={`/projects/${m.created_project_id}`}
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        Hap Projektin →
                      </Link>
                    )}
                  </div>

                  <p className="text-xs text-slate-700">
                    <strong>Motivimi:</strong> {m.motivation_text}
                  </p>
                  {m.implementation_plan && (
                    <p className="text-xs text-slate-600">
                      <strong>Plani:</strong> {m.implementation_plan}
                    </p>
                  )}
                  <div className="text-xs text-slate-500">
                    <strong>Mentorët:</strong>{' '}
                    {(m.proposed_mentors ?? []).map((u) => u.full_name).join(', ') || '—'}
                    {m.proposed_members && m.proposed_members.length > 0 && (
                      <>
                        {' '}
                        · <strong>Ekipi:</strong>{' '}
                        {m.proposed_members.map((u) => u.full_name).join(', ')}
                      </>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                    {m.status === 'pending_mentor' && isInvitedMentor && (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void handleMatchAction(
                              m.id,
                              'mentor-review',
                              { decision: 'confirm', note: '' },
                              'Mentorimi u konfirmua dhe Match-i kaloi te Shefi i Departamentit.',
                            )
                          }
                          className="rounded bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          Konfirmo Mentorimin
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setRejectMatchTarget({ id: m.id, mode: 'mentor' });
                            setReviewNote('');
                          }}
                          className="rounded border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-700"
                        >
                          Refuzo
                        </button>
                      </>
                    )}

                    {m.status === 'pending_dept' &&
                      (m.can_dept_review !== undefined ? m.can_dept_review : isDeptOrAdmin) && (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void handleMatchAction(
                              m.id,
                              'dept-review',
                              { decision: 'approve', note: '' },
                              'Match-i u aprovua!',
                            )
                          }
                          className="rounded bg-purple-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-purple-800"
                        >
                          Aprovo Match (Krijo Projektin)
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setRejectMatchTarget({ id: m.id, mode: 'dept' });
                            setReviewNote('');
                          }}
                          className="rounded border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-700"
                        >
                          Refuzo
                        </button>
                      </>
                    )}

                    {(m.status === 'pending_mentor' || m.status === 'pending_dept') && isApplicant && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          if (window.confirm('Ta anulojmë këtë aplikim Match?')) {
                            void handleMatchAction(m.id, 'cancel', {}, 'Aplikimi Match u anulua.');
                          }
                        }}
                        className="rounded border border-slate-300 px-3 py-1.5 text-xs text-slate-700"
                      >
                        Anulo
                      </button>
                    )}
                  </div>

                  {rejectMatchTarget?.id === m.id && (
                    <div className="flex gap-2 border-t border-slate-100 pt-2">
                      <input
                        value={reviewNote}
                        onChange={(e) => setReviewNote(e.target.value)}
                        placeholder="Arsyeja e refuzimit..."
                        className="flex-1 rounded border border-red-200 px-2.5 py-1 text-xs"
                      />
                      <button
                        type="button"
                        disabled={busy || !reviewNote.trim()}
                        onClick={() =>
                          void handleMatchAction(
                            m.id,
                            rejectMatchTarget.mode === 'mentor' ? 'mentor-review' : 'dept-review',
                            { decision: 'reject', note: reviewNote },
                            'Aplikimi Match u refuzua.',
                          )
                        }
                        className="rounded bg-red-600 px-3 py-1 text-xs font-semibold text-white disabled:opacity-50"
                      >
                        Konfirmo
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
