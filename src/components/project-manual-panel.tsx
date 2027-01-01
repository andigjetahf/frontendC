'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Badge } from '@/components/badge';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import {
  CERTIFICATION_DECISION_CLASS,
  CERTIFICATION_DECISION_LABEL,
  CERTIFICATION_FORM_LABEL,
  CHAPTER_STATUS_CLASS,
  CHAPTER_STATUS_LABEL,
  COMMISSION_ROLE_LABEL,
  formatDateTime,
  GATE_AUTHORIZED_ROLE_LABEL,
  GATE_STATUS_CLASS,
  GATE_STATUS_LABEL,
  PROJECT_PHASE_LABEL,
} from '@/lib/format';
import type {
  CertificationDecision,
  CertificationForm,
  CertificationFormType,
  ChapterTeamCompletion,
  ClubPermissionsMap,
  CommissionResponse,
  CommissionRole,
  GateCode,
  IndividualChapter,
  ProjectChaptersResponse,
  ProjectGate,
  ProjectGatesResponse,
  ProjectItem,
  ProjectMember,
  SchoolRole,
  UserSearchResult,
  WeeklyLogEntry,
} from '@/lib/types';

type ManualSubTab = 'gates' | 'certifications' | 'chapters' | 'weekly' | 'commission';

// Checklist-et e strukturuara zyrtare sipas Kreut V te Manualit "Harry Fultz"
const CERTIFICATION_CHECKLISTS: Record<
  CertificationFormType,
  Array<{ key: string; label: string }>
> = {
  alfa: [
    { key: 'architecture_clear', label: 'Arkitektura e sistemit (harduer/softuer) është e qartë dhe e dokumentuar.' },
    { key: 'components_selected', label: 'Komponentët kryesorë dhe teknologjitë janë përzgjedhur dhe justifikuar.' },
    { key: 'feasibility_verified', label: 'Zbatueshmëria teknike dhe afatet në Gantt/4W janë reale.' },
    { key: 'risks_identified', label: 'Rreziqet teknike kryesore dhe plani i zbutjes janë identifikuar.' },
  ],
  beta: [
    { key: 'prototype_working', label: 'Prototipi kryesor funksionon në nivel bazë (end-to-end).' },
    { key: 'core_modules_tested', label: 'Modulet kryesore janë testuar me të dhëna reale/simulime.' },
    { key: 'bugs_tracked', label: 'Gabimet/kufizimet kryesore janë evidentuar dhe po trajtohen.' },
    { key: 'docs_in_progress', label: 'Dokumentimi teknik dhe regjistri javor janë të përditësuar.' },
  ],
  release: [
    { key: 'smart_achieved', label: 'Objektivat SMART të përcaktuara në G1 janë përmbushur.' },
    { key: 'system_integrated', label: 'Të gjitha komponentët janë integruar në një sistem të qëndrueshëm.' },
    { key: 'chapters_ready', label: 'Kapitujt Individualë 3+n dhe Deklaratat e Autorësisë janë gati.' },
    { key: 'presentation_ready', label: 'Demo dhe materialet e prezantimit për Komisionin janë të gatshme.' },
  ],
};

// Parapamje e notes zyrtare shqiptare (0-100 -> 4-10, identike me clubC scoreToGrade)
function previewGrade(score: number): number {
  const s = Math.max(0, Math.min(100, Number(score) || 0));
  if (s >= 90) return 10;
  if (s >= 80) return 9;
  if (s >= 70) return 8;
  if (s >= 60) return 7;
  if (s >= 50) return 6;
  if (s >= 40) return 5;
  return 4;
}

const EMPTY_CHAPTER_FORM = {
  role_and_responsibilities: '',
  personal_objectives: '',
  theoretical_basis: '',
  practical_implementation: '',
  steps_documentation: '',
  problems_and_solutions: '',
  testing_notes: '',
  system_integration: '',
  measurable_contributions: '',
  external_contributions: '',
  apa_references: '',
  authorship_declaration_accepted: false,
};

/**
 * Paneli i plote i Manualit Zyrtar te Projekteve "Harry Fultz" (projektet Hard & Legendary):
 *   A. Ecuria 7-Fazore & Portat G1–G6
 *   B. Formularët Digjitalë Alfa – Beta – Release
 *   C. Kapitulli Individual 3+n & Deklarata e Autorësisë
 *   D. Regjistri Javor "Di – Bën – Reklamon"
 *   E. Komisioni Vlerësues & Vlerësimi i Dyfishtë (A + B)
 */
export function ProjectManualPanel({
  project,
  team,
  currentUserId,
  schoolRole,
  isArchived,
  isPrimaryTeacher,
  isTeamLeader,
  isTeamStudent,
  permissions,
  onProjectUpdated,
}: {
  project: ProjectItem;
  team: ProjectMember[];
  currentUserId: string;
  schoolRole: SchoolRole | null;
  isArchived: boolean;
  isPrimaryTeacher: boolean;
  isTeamLeader: boolean;
  isTeamStudent: boolean;
  permissions: Partial<ClubPermissionsMap>;
  onProjectUpdated: () => Promise<void>;
}) {
  const [subTab, setSubTab] = useState<ManualSubTab>('gates');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Te dhenat nga clubC
  const [currentPhase, setCurrentPhase] = useState<number>(project.current_phase ?? 1);
  const [gates, setGates] = useState<ProjectGate[]>([]);
  const [certifications, setCertifications] = useState<CertificationForm[]>([]);
  const [chapters, setChapters] = useState<IndividualChapter[]>([]);
  const [teamCompletion, setTeamCompletion] = useState<ChapterTeamCompletion[]>([]);
  const [weeklyLogs, setWeeklyLogs] = useState<WeeklyLogEntry[]>([]);
  const [commission, setCommission] = useState<CommissionResponse | null>(null);

  // Formularët e Portave G1–G6
  const [gateSummaryDraft, setGateSummaryDraft] = useState<Record<string, string>>({});
  const [gateReviewNote, setGateReviewNote] = useState<Record<string, string>>({});

  // Formularët Alfa – Beta – Release
  const [activeCertType, setActiveCertType] = useState<CertificationFormType>('alfa');
  const [certChecks, setCertChecks] = useState<Record<string, boolean>>({});
  const [certRisk, setCertRisk] = useState('');
  const [certStability, setCertStability] = useState('');
  const [certPerformance, setCertPerformance] = useState('');
  const [certSmart, setCertSmart] = useState('');
  const [certComments, setCertComments] = useState('');
  const [certDecision, setCertDecision] = useState<CertificationDecision>('certified');

  // Formular i Kapitullit Individual 3+n
  const [chapterForm, setChapterForm] = useState(EMPTY_CHAPTER_FORM);
  const [chapterFeedbackDraft, setChapterFeedbackDraft] = useState<Record<string, string>>({});

  // Formular i Regjistrit Javor "Di – Bën – Reklamon"
  const [logWeek, setLogWeek] = useState('1');
  const [logDi, setLogDi] = useState('');
  const [logBen, setLogBen] = useState('');
  const [logReklamon, setLogReklamon] = useState('');
  const [logBlockers, setLogBlockers] = useState('');
  const [logVerifyNote, setLogVerifyNote] = useState<Record<string, string>>({});

  // Menaxhimi i Komisionit Vlerësues & Notave A+B
  const [staffSearch, setStaffSearch] = useState('');
  const [staffResults, setStaffResults] = useState<UserSearchResult[]>([]);
  const [draftCommMembers, setDraftCommMembers] = useState<
    Array<{ user_id: string; name: string; username: string; commission_role: CommissionRole }>
  >([]);
  const [scoreProj, setScoreProj] = useState({
    technical_quality: '80',
    functionality_score: '80',
    integration_score: '80',
    documentation_score: '80',
    comments: '',
  });
  const [scoreIndMap, setScoreIndMap] = useState<
    Record<
      string,
      {
        personal_contribution: string;
        technical_depth: string;
        problem_solving: string;
        presentation_score: string;
        comments: string;
      }
    >
  >({});
  const [finalizeNote, setFinalizeNote] = useState('');

  const isAdmin = schoolRole === 'Admin';
  const isDeptHead = schoolRole === 'Shef_Departamenti';
  const isMentor = team.some((m) => m.user_id === currentUserId && m.team_role === 'mentor');
  const canSubmitGate = !isArchived && (isAdmin || isPrimaryTeacher || isTeamLeader);
  const canReviewAnyGate =
    !isArchived && Boolean(permissions['project.gate_review'] || isAdmin || isPrimaryTeacher || isMentor || isDeptHead);
  const canManageCommission =
    !isArchived && Boolean(permissions['project.commission_manage'] || isAdmin || isPrimaryTeacher || isDeptHead);

  // Kontrollon nese aktori ka te drejte te miratoje/nenshkruaje nje porte/formular specifik
  const canActOnGate = useCallback(
    (code: GateCode): boolean => {
      if (isArchived) return false;
      if (isAdmin) return true;
      if (code === 'G3') return isPrimaryTeacher || isDeptHead;
      if (code === 'G6') return isPrimaryTeacher;
      return isPrimaryTeacher || isMentor;
    },
    [isArchived, isAdmin, isPrimaryTeacher, isDeptHead, isMentor],
  );

  const loadAllManual = useCallback(async () => {
    setLoading(true);
    try {
      const [gRes, chRes, wlRes, cRes] = await Promise.all([
        apiRequest<ProjectGatesResponse>(`/projects/${project.id}/gates`),
        apiRequest<ProjectChaptersResponse>(`/projects/${project.id}/chapters`),
        apiRequest<{ logs: WeeklyLogEntry[] }>(`/projects/${project.id}/weekly-logs`),
        apiRequest<CommissionResponse>(`/projects/${project.id}/commission`),
      ]);
      setCurrentPhase(gRes.current_phase);
      setGates(gRes.gates);
      setCertifications(gRes.certifications);
      setChapters(chRes.chapters);
      setTeamCompletion(chRes.team_completion);
      setWeeklyLogs(wlRes.logs);
      setCommission(cRes);

      // Para-ploteso draft-et e portave ekzistuese
      const sumDraft: Record<string, string> = {};
      for (const g of gRes.gates) {
        sumDraft[g.gate_code] = g.deliverable_summary ?? '';
      }
      setGateSummaryDraft(sumDraft);

      // Para-ploteso kapitullin individual te nxenesit aktual nese ekziston
      const ownChap = chRes.chapters.find((c) => c.user_id === currentUserId);
      if (ownChap) {
        setChapterForm({
          role_and_responsibilities: ownChap.role_and_responsibilities ?? '',
          personal_objectives: ownChap.personal_objectives ?? '',
          theoretical_basis: ownChap.theoretical_basis ?? '',
          practical_implementation: ownChap.practical_implementation ?? '',
          steps_documentation: ownChap.steps_documentation ?? '',
          problems_and_solutions: ownChap.problems_and_solutions ?? '',
          testing_notes: ownChap.testing_notes ?? '',
          system_integration: ownChap.system_integration ?? '',
          measurable_contributions: ownChap.measurable_contributions ?? '',
          external_contributions: ownChap.external_contributions ?? '',
          apa_references: ownChap.apa_references ?? '',
          authorship_declaration_accepted: Boolean(ownChap.authorship_declaration_accepted),
        });
      }

      // Para-ploteso anetaret e Komisionit
      setDraftCommMembers(
        cRes.members.map((m) => ({
          user_id: m.user_id,
          name: m.user?.full_name ?? m.user_id,
          username: m.user?.username ?? '',
          commission_role: m.commission_role,
        })),
      );

      // Para-ploteso notat ekzistuese te vete vleresuesit
      const ownProjScore = cRes.scores.find(
        (s) => s.score_scope === 'project' && s.evaluator_id === currentUserId,
      );
      if (ownProjScore) {
        setScoreProj({
          technical_quality: String(ownProjScore.technical_quality ?? 0),
          functionality_score: String(ownProjScore.functionality_score ?? 0),
          integration_score: String(ownProjScore.integration_score ?? 0),
          documentation_score: String(ownProjScore.documentation_score ?? 0),
          comments: ownProjScore.comments ?? '',
        });
      }
      const nextInd: typeof scoreIndMap = {};
      for (const st of cRes.students) {
        const existing = cRes.scores.find(
          (s) =>
            s.score_scope === 'individual' &&
            s.evaluator_id === currentUserId &&
            s.target_user_id === st.user_id,
        );
        nextInd[st.user_id] = existing
          ? {
              personal_contribution: String(existing.personal_contribution ?? 0),
              technical_depth: String(existing.technical_depth ?? 0),
              problem_solving: String(existing.problem_solving ?? 0),
              presentation_score: String(existing.presentation_score ?? 0),
              comments: existing.comments ?? '',
            }
          : {
              personal_contribution: '80',
              technical_depth: '80',
              problem_solving: '80',
              presentation_score: '80',
              comments: '',
            };
      }
      setScoreIndMap(nextInd);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Nuk u ngarkua Manuali Zyrtar i projektit.',
      });
    } finally {
      setLoading(false);
    }
  }, [project.id, currentUserId]);

  useEffect(() => {
    void loadAllManual();
  }, [loadAllManual]);

  // Sinkronizo formularin e certifikimit aktiv (Alfa / Beta / Release)
  useEffect(() => {
    const existing = certifications.find((c) => c.form_type === activeCertType);
    if (existing) {
      const checks: Record<string, boolean> = {};
      for (const item of CERTIFICATION_CHECKLISTS[activeCertType]) {
        checks[item.key] = Boolean(existing.criteria_responses?.[item.key]);
      }
      setCertChecks(checks);
      setCertRisk(existing.technical_risk ?? '');
      setCertStability(existing.stability_status ?? '');
      setCertPerformance(existing.measurable_performance ?? '');
      setCertSmart(existing.smart_fulfillment ?? '');
      setCertComments(existing.mentor_comments ?? '');
      setCertDecision(existing.decision);
    } else {
      const emptyChecks: Record<string, boolean> = {};
      for (const item of CERTIFICATION_CHECKLISTS[activeCertType]) {
        emptyChecks[item.key] = false;
      }
      setCertChecks(emptyChecks);
      setCertRisk('');
      setCertStability('');
      setCertPerformance('');
      setCertSmart('');
      setCertComments('');
      setCertDecision('certified');
    }
  }, [activeCertType, certifications]);

  // Kerkim me debounce per zgjedhjen e anetareve te stafit ne Komision
  useEffect(() => {
    if (!canManageCommission || subTab !== 'commission') return;
    const q = staffSearch.trim();
    if (q.length < 2) {
      setStaffResults([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const res = await apiRequest<{ users: UserSearchResult[] }>(
          `/auth/users/search?q=${encodeURIComponent(q)}&limit=15`,
        );
        if (!cancelled) {
          setStaffResults(res.users.filter((u) => u.school_role !== 'Nxenes'));
        }
      } catch {
        if (!cancelled) setStaffResults([]);
      }
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [staffSearch, canManageCommission, subTab]);

  const myCommissionMember = commission?.members.find((m) => m.user_id === currentUserId) ?? null;
  const isCommissionMember = Boolean(myCommissionMember);
  const isCommissionChair = myCommissionMember?.commission_role === 'chair';
  const myChapter = chapters.find((c) => c.user_id === currentUserId) ?? null;
  const peerChapters = chapters.filter((c) => c.user_id !== currentUserId);

  const liveProjScore = useMemo(() => {
    return (
      Math.round(
        (((Number(scoreProj.technical_quality) || 0) +
          (Number(scoreProj.functionality_score) || 0) +
          (Number(scoreProj.integration_score) || 0) +
          (Number(scoreProj.documentation_score) || 0)) /
          4) *
          100,
      ) / 100
    );
  }, [scoreProj]);

  // --- Veprimet e Portave G1–G6 ---
  async function handleSubmitGate(gateCode: GateCode) {
    const summary = (gateSummaryDraft[gateCode] ?? '').trim();
    if (summary.length < 10) {
      setFeedback({ type: 'err', text: 'Shkruani të paktën 10 karaktere përmbledhje për këtë portë.' });
      return;
    }
    setFeedback(null);
    setBusy(true);
    try {
      await apiRequest(`/projects/${project.id}/gates/${gateCode}/submit`, {
        method: 'POST',
        body: JSON.stringify({ deliverable_summary: summary }),
      });
      setFeedback({ type: 'ok', text: `Porta ${gateCode} u dorëzua për shqyrtim.` });
      await Promise.all([loadAllManual(), onProjectUpdated()]);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi dorëzimi i portës.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleReviewGate(gateCode: GateCode, decision: 'approve' | 'needs_revision') {
    const note = (gateReviewNote[gateCode] ?? '').trim();
    if (decision === 'needs_revision' && !note) {
      setFeedback({ type: 'err', text: 'Komenti është i detyrueshëm kur ktheni portën për rishikim.' });
      return;
    }
    setFeedback(null);
    setBusy(true);
    try {
      await apiRequest(`/projects/${project.id}/gates/${gateCode}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision, review_note: note }),
      });
      setGateReviewNote((p) => ({ ...p, [gateCode]: '' }));
      setFeedback({
        type: 'ok',
        text:
          decision === 'approve'
            ? `Porta ${gateCode} u miratua.`
            : `Porta ${gateCode} u kthye për rishikim.`,
      });
      await Promise.all([loadAllManual(), onProjectUpdated()]);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi shqyrtimi i portës.',
      });
    } finally {
      setBusy(false);
    }
  }

  // --- Veprimet e Formularëve Alfa – Beta – Release ---
  async function handleSaveCertification(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    try {
      await apiRequest(`/projects/${project.id}/certifications/${activeCertType}`, {
        method: 'PUT',
        body: JSON.stringify({
          criteria_responses: certChecks,
          technical_risk: certRisk.trim(),
          stability_status: certStability.trim(),
          measurable_performance: certPerformance.trim(),
          smart_fulfillment: certSmart.trim(),
          mentor_comments: certComments.trim(),
          decision: certDecision,
        }),
      });
      setFeedback({
        type: 'ok',
        text: `Formulari ${activeCertType.toUpperCase()} u nënshkrua dhe u ruajt.`,
      });
      await loadAllManual();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi ruajtja e formularit.',
      });
    } finally {
      setBusy(false);
    }
  }

  // --- Veprimet e Kapitullit Individual 3+n ---
  async function handleSaveChapterDraft(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    try {
      await apiRequest(`/projects/${project.id}/chapters/me`, {
        method: 'PUT',
        body: JSON.stringify(chapterForm),
      });
      setFeedback({ type: 'ok', text: 'Drafti i Kapitullit Individual 3+n u ruajt.' });
      await loadAllManual();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi ruajtja e kapitullit.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitChapter() {
    setFeedback(null);
    setBusy(true);
    try {
      await apiRequest(`/projects/${project.id}/chapters/me`, {
        method: 'PUT',
        body: JSON.stringify(chapterForm),
      });
      await apiRequest(`/projects/${project.id}/chapters/me/submit`, { method: 'POST' });
      setFeedback({ type: 'ok', text: 'Kapitulli Individual 3+n u dorëzua zyrtarisht.' });
      await loadAllManual();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi dorëzimi i kapitullit.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleReviewChapter(studentId: string, decision: 'verify' | 'return') {
    const fb = (chapterFeedbackDraft[studentId] ?? '').trim();
    if (decision === 'return' && !fb) {
      setFeedback({ type: 'err', text: 'Komenti është i detyrueshëm për kthim në rishikim.' });
      return;
    }
    setFeedback(null);
    setBusy(true);
    try {
      await apiRequest(`/projects/${project.id}/chapters/${studentId}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision, mentor_feedback: fb }),
      });
      setFeedback({
        type: 'ok',
        text: decision === 'verify' ? 'Kapitulli u verifikua.' : 'Kapitulli u kthye për rishikim.',
      });
      await loadAllManual();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi shqyrtimi i kapitullit.',
      });
    } finally {
      setBusy(false);
    }
  }

  // --- Veprimet e Regjistrit Javor "Di – Bën – Reklamon" ---
  async function handleSaveWeeklyLog(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    try {
      await apiRequest(`/projects/${project.id}/weekly-logs/${Number(logWeek) || 1}`, {
        method: 'PUT',
        body: JSON.stringify({
          di_theory: logDi.trim(),
          ben_practice: logBen.trim(),
          reklamon_demo: logReklamon.trim(),
          blockers: logBlockers.trim(),
        }),
      });
      setLogDi('');
      setLogBen('');
      setLogReklamon('');
      setLogBlockers('');
      setFeedback({ type: 'ok', text: `Regjistri i javës #${logWeek} u ruajt.` });
      await loadAllManual();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi ruajtja e regjistrit javor.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyWeeklyLog(logId: string) {
    setFeedback(null);
    setBusy(true);
    try {
      await apiRequest(`/projects/${project.id}/weekly-logs/${logId}/verify`, {
        method: 'POST',
        body: JSON.stringify({ mentor_note: (logVerifyNote[logId] ?? '').trim() }),
      });
      setFeedback({ type: 'ok', text: 'Regjistri javor u verifikua.' });
      await loadAllManual();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi verifikimi i regjistrit.',
      });
    } finally {
      setBusy(false);
    }
  }

  // --- Veprimet e Komisionit Vleresues ---
  async function handleSaveCommissionMembers() {
    setFeedback(null);
    setBusy(true);
    try {
      await apiRequest(`/projects/${project.id}/commission/members`, {
        method: 'PUT',
        body: JSON.stringify({
          members: draftCommMembers.map((m) => ({
            user_id: m.user_id,
            commission_role: m.commission_role,
          })),
        }),
      });
      setFeedback({ type: 'ok', text: 'Përbërja e Komisionit Vlerësues u ruajt.' });
      await loadAllManual();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi ruajtja e Komisionit.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveProjectScore(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    try {
      await apiRequest(`/projects/${project.id}/commission/scores/project`, {
        method: 'PUT',
        body: JSON.stringify({
          technical_quality: Number(scoreProj.technical_quality) || 0,
          functionality_score: Number(scoreProj.functionality_score) || 0,
          integration_score: Number(scoreProj.integration_score) || 0,
          documentation_score: Number(scoreProj.documentation_score) || 0,
          comments: scoreProj.comments.trim(),
        }),
      });
      setFeedback({ type: 'ok', text: 'Vlerësimi i Projektit (Komponenti A) u ruajt.' });
      await loadAllManual();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi ruajtja e notës së projektit.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveIndividualScore(studentUserId: string) {
    const form = scoreIndMap[studentUserId];
    if (!form) return;
    setFeedback(null);
    setBusy(true);
    try {
      await apiRequest(`/projects/${project.id}/commission/scores/individual/${studentUserId}`, {
        method: 'PUT',
        body: JSON.stringify({
          personal_contribution: Number(form.personal_contribution) || 0,
          technical_depth: Number(form.technical_depth) || 0,
          problem_solving: Number(form.problem_solving) || 0,
          presentation_score: Number(form.presentation_score) || 0,
          comments: form.comments.trim(),
        }),
      });
      setFeedback({ type: 'ok', text: 'Vlerësimi individual (Komponenti B) u ruajt.' });
      await loadAllManual();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi ruajtja e notës individuale.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleFinalizeCommission() {
    if (!window.confirm('Jeni i sigurt që dëshironi të mbyllni përfundimisht procesverbalin e Komisionit? Pas mbylljes notat nuk ndryshohen më.')) {
      return;
    }
    setFeedback(null);
    setBusy(true);
    try {
      const res = await apiRequest<{ final_project_score: number; final_project_grade: number }>(
        `/projects/${project.id}/commission/finalize`,
        {
          method: 'POST',
          body: JSON.stringify({ final_note: finalizeNote.trim() }),
        },
      );
      setFinalizeNote('');
      setFeedback({
        type: 'ok',
        text: `Procesverbali u mbyll! Rezultati final: ${res.final_project_score}/100 (Nota ${res.final_project_grade}).`,
      });
      await Promise.all([loadAllManual(), onProjectUpdated()]);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi mbyllja e procesverbalit.',
      });
    } finally {
      setBusy(false);
    }
  }

  const linkedGateForForm = (ft: CertificationFormType): GateCode =>
    ft === 'alfa' ? 'G3' : ft === 'beta' ? 'G5' : 'G6';

  return (
    <section className="space-y-4 rounded-xl border border-indigo-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Manuali Zyrtar i Projekteve — &ldquo;Harry Fultz&rdquo;
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Ecuria 7-fazore, portat G1–G6, certifikimet Alfa–Beta–Release, kapitulli 3+n, regjistri &ldquo;Di – Bën – Reklamon&rdquo; dhe Komisioni Vlerësues.
          </p>
        </div>
        <Link
          href={`/projects/${project.id}/dossier`}
          className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
        >
          Hap Dosjen Zyrtare / Printo PDF
        </Link>
      </div>

      {/* Shiriti vizual i progresit 7-fazor */}
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-7">
        {[1, 2, 3, 4, 5, 6, 7].map((phase) => {
          const isCompleted = phase < currentPhase || (phase === 7 && commission?.finalized);
          const isCurrent = phase === currentPhase;
          return (
            <div
              key={phase}
              className={`rounded-lg border px-2 py-2 text-center text-[11px] font-medium ${
                isCompleted
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                  : isCurrent
                    ? 'border-blue-400 bg-blue-50 text-blue-900'
                    : 'border-slate-200 bg-slate-50 text-slate-500'
              }`}
            >
              <div className="font-bold">Faza {phase}</div>
              <div className="truncate text-[10px]">{PROJECT_PHASE_LABEL[phase] ?? `Faza ${phase}`}</div>
            </div>
          );
        })}
      </div>

      {feedback && (
        <div
          className={`rounded-lg border px-4 py-2.5 text-xs ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Sub-tab-et e Manualit Zyrtar */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-100 pb-3">
        {(
          [
            { key: 'gates', label: 'A. Portat G1–G6' },
            { key: 'certifications', label: 'B. Alfa – Beta – Release' },
            { key: 'chapters', label: 'C. Kapitulli 3+n' },
            { key: 'weekly', label: 'D. Di – Bën – Reklamon' },
            { key: 'commission', label: 'E. Komisioni Vlerësues' },
          ] as const
        ).map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setSubTab(t.key)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              subTab === t.key
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="py-6 text-center text-xs text-slate-500">Duke ngarkuar të dhënat e Manualit Zyrtar...</div>
      ) : (
        <>
          {/* A. PORTAT SEKUENCIALE G1–G6 */}
          {subTab === 'gates' && (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {gates.map((gate, idx) => {
                const prevApproved = idx === 0 || gates[idx - 1]?.status === 'approved';
                const canReviewThis = canActOnGate(gate.gate_code) && canReviewAnyGate;
                const reqForm =
                  gate.gate_code === 'G3'
                    ? 'alfa'
                    : gate.gate_code === 'G5'
                      ? 'beta'
                      : gate.gate_code === 'G6'
                        ? 'release'
                        : null;
                const reqFormObj = reqForm
                  ? certifications.find((c) => c.form_type === reqForm)
                  : null;
                return (
                  <div
                    key={gate.id}
                    className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/50 p-4 text-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-slate-900">{gate.title}</div>
                        <div className="text-[11px] text-slate-500">
                          Miratohet nga: <strong>{GATE_AUTHORIZED_ROLE_LABEL[gate.gate_code]}</strong>
                        </div>
                      </div>
                      <Badge className={GATE_STATUS_CLASS[gate.status]}>
                        {GATE_STATUS_LABEL[gate.status]}
                      </Badge>
                    </div>

                    {reqForm && (
                      <div className="text-[11px]">
                        Certifikimi i kërkuar ({reqForm.toUpperCase()}):{' '}
                        {reqFormObj ? (
                          <Badge className={CERTIFICATION_DECISION_CLASS[reqFormObj.decision]}>
                            {CERTIFICATION_DECISION_LABEL[reqFormObj.decision]}
                          </Badge>
                        ) : (
                          <span className="text-amber-700">Ende i pa plotësuar</span>
                        )}
                      </div>
                    )}

                    {gate.review_note && (
                      <div className="rounded border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900">
                        <strong>Shënim shqyrtimi:</strong> {gate.review_note}
                      </div>
                    )}

                    {canSubmitGate && prevApproved && gate.status !== 'approved' && (
                      <div className="space-y-1.5">
                        <textarea
                          rows={2}
                          value={gateSummaryDraft[gate.gate_code] ?? ''}
                          onChange={(e) =>
                            setGateSummaryDraft((p) => ({
                              ...p,
                              [gate.gate_code]: e.target.value,
                            }))
                          }
                          placeholder={`Përmbledhja e dorëzuesit për ${gate.gate_code} (min. 10 karaktere)...`}
                          className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleSubmitGate(gate.gate_code)}
                          className="rounded bg-blue-600 px-3 py-1 font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                        >
                          Dorëzo për Gate ({gate.gate_code})
                        </button>
                      </div>
                    )}

                    {!prevApproved && gate.status === 'pending' && (
                      <p className="text-[11px] text-slate-400">
                        Zhbllokohet pasi të miratohet porta {gates[idx - 1]?.gate_code}.
                      </p>
                    )}

                    {canReviewThis && gate.status === 'submitted' && (
                      <div className="space-y-1.5 border-t border-slate-200 pt-2">
                        <input
                          value={gateReviewNote[gate.gate_code] ?? ''}
                          onChange={(e) =>
                            setGateReviewNote((p) => ({
                              ...p,
                              [gate.gate_code]: e.target.value,
                            }))
                          }
                          placeholder="Koment miratimi / arsyeja e kthimit (e detyrueshme për kthim)..."
                          className="w-full rounded border border-slate-300 bg-white px-2.5 py-1 text-xs"
                        />
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleReviewGate(gate.gate_code, 'approve')}
                            className="rounded bg-emerald-600 px-3 py-1 font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                          >
                            Mirato {gate.gate_code}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleReviewGate(gate.gate_code, 'needs_revision')}
                            className="rounded border border-red-200 bg-red-50 px-3 py-1 font-medium text-red-700 disabled:opacity-60"
                          >
                            Kthe për rishikim
                          </button>
                        </div>
                      </div>
                    )}

                    {gate.reviewed_at && (
                      <div className="text-[10px] text-slate-500">
                        Shqyrtuar nga {gate.reviewer?.full_name ?? '—'} · {formatDateTime(gate.reviewed_at)}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* B. FORMULARËT DIGJITALË ALFA – BETA – RELEASE */}
          {subTab === 'certifications' && (
            <div className="space-y-4 text-xs">
              <div className="flex flex-wrap gap-2">
                {(['alfa', 'beta', 'release'] as CertificationFormType[]).map((ft) => {
                  const found = certifications.find((c) => c.form_type === ft);
                  return (
                    <button
                      key={ft}
                      type="button"
                      onClick={() => setActiveCertType(ft)}
                      className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 font-medium ${
                        activeCertType === ft
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-900'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      <span>{CERTIFICATION_FORM_LABEL[ft]}</span>
                      {found && (
                        <Badge className={CERTIFICATION_DECISION_CLASS[found.decision]}>
                          {CERTIFICATION_DECISION_LABEL[found.decision]}
                        </Badge>
                      )}
                    </button>
                  );
                })}
              </div>

              <form
                onSubmit={handleSaveCertification}
                className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold text-slate-900">
                    {CERTIFICATION_FORM_LABEL[activeCertType]} (lidhur me {linkedGateForForm(activeCertType)})
                  </div>
                  <span className="text-[11px] text-slate-500">
                    Nënshkruhet nga: {GATE_AUTHORIZED_ROLE_LABEL[linkedGateForForm(activeCertType)]}
                  </span>
                </div>

                <div className="space-y-2">
                  {CERTIFICATION_CHECKLISTS[activeCertType].map((item) => (
                    <label key={item.key} className="flex items-start gap-2 rounded border border-slate-200 bg-white p-2.5">
                      <input
                        type="checkbox"
                        disabled={!canActOnGate(linkedGateForForm(activeCertType))}
                        checked={Boolean(certChecks[item.key])}
                        onChange={(e) =>
                          setCertChecks((p) => ({ ...p, [item.key]: e.target.checked }))
                        }
                      />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>

                {activeCertType === 'alfa' && (
                  <textarea
                    rows={2}
                    disabled={!canActOnGate('G3')}
                    value={certRisk}
                    onChange={(e) => setCertRisk(e.target.value)}
                    placeholder="Risku teknik dhe plani i mitigimit (FAZA ALFA)..."
                    className="w-full rounded border border-slate-300 bg-white px-3 py-2"
                  />
                )}
                {activeCertType === 'beta' && (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      disabled={!canActOnGate('G5')}
                      value={certStability}
                      onChange={(e) => setCertStability(e.target.value)}
                      placeholder="Statusi i stabilitetit (p.sh. I qëndrueshëm / Me bug të vegjël)"
                      className="rounded border border-slate-300 bg-white px-3 py-2"
                    />
                    <input
                      disabled={!canActOnGate('G5')}
                      value={certPerformance}
                      onChange={(e) => setCertPerformance(e.target.value)}
                      placeholder="Performanca e matshme (p.sh. 95% saktësi, 120ms)"
                      className="rounded border border-slate-300 bg-white px-3 py-2"
                    />
                  </div>
                )}
                {activeCertType === 'release' && (
                  <textarea
                    rows={2}
                    disabled={!canActOnGate('G6')}
                    value={certSmart}
                    onChange={(e) => setCertSmart(e.target.value)}
                    placeholder="Përputhja me objektivat SMART dhe gatishmëria për Komision (RELEASE)..."
                    className="w-full rounded border border-slate-300 bg-white px-3 py-2"
                  />
                )}

                <textarea
                  rows={2}
                  disabled={!canActOnGate(linkedGateForForm(activeCertType))}
                  value={certComments}
                  onChange={(e) => setCertComments(e.target.value)}
                  placeholder="Komentet e mentorit / vlerësuesit..."
                  className="w-full rounded border border-slate-300 bg-white px-3 py-2"
                />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <select
                    disabled={!canActOnGate(linkedGateForForm(activeCertType))}
                    value={certDecision}
                    onChange={(e) => setCertDecision(e.target.value as CertificationDecision)}
                    className="rounded border border-slate-300 bg-white px-3 py-1.5"
                  >
                    {(Object.keys(CERTIFICATION_DECISION_LABEL) as CertificationDecision[]).map((d) => (
                      <option key={d} value={d}>
                        {CERTIFICATION_DECISION_LABEL[d]}
                      </option>
                    ))}
                  </select>
                  {canActOnGate(linkedGateForForm(activeCertType)) && (
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded bg-indigo-600 px-4 py-1.5 font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                    >
                      Nënshkruaj {activeCertType.toUpperCase()}
                    </button>
                  )}
                </div>

                {certifications.find((c) => c.form_type === activeCertType) && (
                  <div className="text-[11px] text-slate-500">
                    Nënshkruar nga:{' '}
                    <strong>
                      {certifications.find((c) => c.form_type === activeCertType)?.signer?.full_name ?? '—'}
                    </strong>{' '}
                    · {formatDateTime(certifications.find((c) => c.form_type === activeCertType)?.signed_at)}
                  </div>
                )}
              </form>
            </div>
          )}

          {/* C. KAPITULLI INDIVIDUAL 3+n & DEKLARATA E AUTORËSISË */}
          {subTab === 'chapters' && (
            <div className="space-y-4 text-xs">
              <div className="flex flex-wrap gap-2">
                {teamCompletion.map((tc) => (
                  <div
                    key={tc.user_id}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1"
                  >
                    <span className="font-medium text-slate-800">
                      {tc.student?.full_name ?? tc.user_id}
                    </span>
                    <Badge
                      className={
                        tc.has_submitted
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }
                    >
                      {tc.has_submitted ? 'Dorëzuar' : 'Në mungesë'}
                    </Badge>
                  </div>
                ))}
              </div>

              {isTeamStudent && (
                <form
                  onSubmit={handleSaveChapterDraft}
                  className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/30 p-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900">
                      Kapitulli im Individual 3+n
                    </span>
                    {myChapter && (
                      <Badge className={CHAPTER_STATUS_CLASS[myChapter.status]}>
                        {CHAPTER_STATUS_LABEL[myChapter.status]}
                      </Badge>
                    )}
                  </div>
                  {myChapter?.mentor_feedback && (
                    <div className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900">
                      <strong>Feedback i mentorit:</strong> {myChapter.mentor_feedback}
                    </div>
                  )}
                  <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                    {(
                      [
                        ['role_and_responsibilities', 'Roli dhe përgjegjësitë personale *'],
                        ['personal_objectives', 'Objektivat personale'],
                        ['theoretical_basis', 'Baza teorike'],
                        ['practical_implementation', 'Implementimi praktik *'],
                        ['steps_documentation', 'Dokumentimi hap pas hapi'],
                        ['problems_and_solutions', 'Problemet dhe zgjidhjet'],
                        ['testing_notes', 'Shënimet e testimit'],
                        ['system_integration', 'Integrimi në sistem'],
                        ['measurable_contributions', 'Kontributet e matshme *'],
                        ['external_contributions', 'Kontributet e jashtme'],
                        ['apa_references', 'Referencat (stili APA)'],
                      ] as const
                    ).map(([key, label]) => (
                      <label key={key} className="block">
                        <span className="mb-0.5 block font-medium text-slate-700">{label}</span>
                        <textarea
                          rows={2}
                          disabled={isArchived || myChapter?.status === 'verified'}
                          value={chapterForm[key]}
                          onChange={(e) =>
                            setChapterForm((p) => ({ ...p, [key]: e.target.value }))
                          }
                          className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
                        />
                      </label>
                    ))}
                  </div>

                  <label className="flex items-start gap-2 rounded border border-indigo-200 bg-white p-3">
                    <input
                      type="checkbox"
                      disabled={isArchived || myChapter?.status === 'verified'}
                      checked={chapterForm.authorship_declaration_accepted}
                      onChange={(e) =>
                        setChapterForm((p) => ({
                          ...p,
                          authorship_declaration_accepted: e.target.checked,
                        }))
                      }
                    />
                    <span>
                      <strong>Deklarata e Autorësisë (e detyrueshme):</strong> Deklaroj me përgjegjësi se ky kapitull është punë origjinale imja dhe çdo burim/ndihmë e jashtme është cituar saktë.
                    </span>
                  </label>

                  {!isArchived && myChapter?.status !== 'verified' && (
                    <div className="flex justify-end gap-2">
                      <button
                        type="submit"
                        disabled={busy}
                        className="rounded border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-800"
                      >
                        Ruaj Draft
                      </button>
                      <button
                        type="button"
                        disabled={busy || !chapterForm.authorship_declaration_accepted}
                        onClick={() => void handleSubmitChapter()}
                        className="rounded bg-emerald-600 px-3.5 py-1.5 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        Dorëzo Kapitullin 3+n
                      </button>
                    </div>
                  )}
                </form>
              )}

              {/* Kapitujt e dorezuar te shokeve te ekipit (ose te gjithe per stafin) */}
              <div className="space-y-2">
                {(isTeamStudent ? peerChapters : chapters).map((ch) => (
                  <div
                    key={ch.user_id}
                    className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/40 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">
                        {ch.student?.full_name ?? ch.user_id}
                      </span>
                      <Badge className={CHAPTER_STATUS_CLASS[ch.status]}>
                        {CHAPTER_STATUS_LABEL[ch.status]}
                      </Badge>
                    </div>
                    <p><strong>Roli:</strong> {ch.role_and_responsibilities || '—'}</p>
                    <p><strong>Implementimi praktik:</strong> {ch.practical_implementation || '—'}</p>
                    <p><strong>Kontributet e matshme:</strong> {ch.measurable_contributions || '—'}</p>
                    {(isPrimaryTeacher || isMentor || isAdmin) && !isArchived && ch.status === 'submitted' && (
                      <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-2">
                        <input
                          value={chapterFeedbackDraft[ch.user_id] ?? ''}
                          onChange={(e) =>
                            setChapterFeedbackDraft((p) => ({
                              ...p,
                              [ch.user_id]: e.target.value,
                            }))
                          }
                          placeholder="Feedback i mentorit..."
                          className="flex-1 rounded border border-slate-300 bg-white px-2.5 py-1"
                        />
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleReviewChapter(ch.user_id, 'verify')}
                          className="rounded bg-emerald-600 px-3 py-1 font-semibold text-white"
                        >
                          Verifiko
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleReviewChapter(ch.user_id, 'return')}
                          className="rounded border border-red-200 bg-red-50 px-3 py-1 text-red-700"
                        >
                          Kthe
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* D. REGJISTRI JAVOR "DI – BËN – REKLAMON" */}
          {subTab === 'weekly' && (
            <div className="space-y-4 text-xs">
              {isTeamStudent && !isArchived && (
                <form
                  onSubmit={handleSaveWeeklyLog}
                  className="grid grid-cols-1 gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/30 p-4 md:grid-cols-2"
                >
                  <div className="md:col-span-2 flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">
                      Shto / përditëso regjistrin javor &ldquo;Di – Bën – Reklamon&rdquo;
                    </span>
                    <input
                      required
                      type="number"
                      min={1}
                      max={52}
                      value={logWeek}
                      onChange={(e) => setLogWeek(e.target.value)}
                      className="w-24 rounded border border-slate-300 bg-white px-2 py-1"
                      title="Numri i javës"
                    />
                  </div>
                  <textarea
                    required
                    rows={2}
                    value={logDi}
                    onChange={(e) => setLogDi(e.target.value)}
                    placeholder="Çfarë Di (baza teorike / hulumtimi) *"
                    className="rounded border border-slate-300 bg-white px-2.5 py-1.5"
                  />
                  <textarea
                    required
                    rows={2}
                    value={logBen}
                    onChange={(e) => setLogBen(e.target.value)}
                    placeholder="Çfarë Bën (implementimi / puna praktike) *"
                    className="rounded border border-slate-300 bg-white px-2.5 py-1.5"
                  />
                  <textarea
                    required
                    rows={2}
                    value={logReklamon}
                    onChange={(e) => setLogReklamon(e.target.value)}
                    placeholder="Çfarë Reklamon (demo / rezultati i prezantuar) *"
                    className="rounded border border-slate-300 bg-white px-2.5 py-1.5"
                  />
                  <textarea
                    rows={2}
                    value={logBlockers}
                    onChange={(e) => setLogBlockers(e.target.value)}
                    placeholder="Pengesat / çështjet e hapura (opsional)"
                    className="rounded border border-slate-300 bg-white px-2.5 py-1.5"
                  />
                  <div className="md:col-span-2 flex justify-end">
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded bg-emerald-600 px-4 py-1.5 font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      Ruaj Javën #{logWeek}
                    </button>
                  </div>
                </form>
              )}

              {weeklyLogs.length === 0 ? (
                <p className="text-slate-500">Nuk ka ende shënime në regjistrin javor.</p>
              ) : (
                <div className="space-y-2">
                  {weeklyLogs.map((l) => (
                    <div key={l.id} className="space-y-2 rounded-xl border border-slate-200 p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">
                          Java #{l.week_number} — {l.student?.full_name ?? l.user_id}
                        </span>
                        {l.verified_at ? (
                          <Badge className="bg-emerald-100 text-emerald-800">
                            Verifikuar ({l.verifier?.full_name ?? 'Mentor'})
                          </Badge>
                        ) : (
                          <Badge className="bg-slate-100 text-slate-600">Në pritje verifikimi</Badge>
                        )}
                      </div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        <div className="rounded bg-sky-50 p-2"><strong>Di:</strong> {l.di_theory}</div>
                        <div className="rounded bg-amber-50 p-2"><strong>Bën:</strong> {l.ben_practice}</div>
                        <div className="rounded bg-purple-50 p-2"><strong>Reklamon:</strong> {l.reklamon_demo}</div>
                      </div>
                      {l.blockers && <div className="text-slate-600"><strong>Pengesat:</strong> {l.blockers}</div>}
                      {l.mentor_note && <div className="text-emerald-800"><strong>Shënimi i mentorit:</strong> {l.mentor_note}</div>}
                      {(isPrimaryTeacher || isMentor || isAdmin) && !isArchived && !l.verified_at && (
                        <div className="flex gap-2 border-t border-slate-100 pt-2">
                          <input
                            value={logVerifyNote[l.id] ?? ''}
                            onChange={(e) =>
                              setLogVerifyNote((p) => ({ ...p, [l.id]: e.target.value }))
                            }
                            placeholder="Shënim i mentorit (opsional)..."
                            className="flex-1 rounded border border-slate-300 px-2.5 py-1"
                          />
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleVerifyWeeklyLog(l.id)}
                            className="rounded bg-emerald-600 px-3 py-1 font-semibold text-white"
                          >
                            Verifiko
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* E. KOMISIONI VLERËSUES & VLERËSIMI I DYFISHTË (A + B) */}
          {subTab === 'commission' && commission && (
            <div className="space-y-5 text-xs">
              {commission.finalized && (
                <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4">
                  <div className="text-sm font-semibold text-emerald-950">
                    Procesverbali Final u mbyll — Nota e Projektit: {commission.final_project_grade} ({commission.final_project_score}/100)
                  </div>
                  <div className="mt-1 text-emerald-900">
                    Konfirmuar nga {commission.finalized_by?.full_name ?? 'Kryetari'} · {formatDateTime(commission.finalized_at)}
                    {commission.final_note ? ` · ${commission.final_note}` : ''}
                  </div>
                </div>
              )}

              {/* Menaxhimi i anetareve te Komisionit */}
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/50 p-4">
                <div className="font-semibold text-slate-900">
                  Përbërja e Komisionit Vlerësues ({commission.members.length})
                </div>
                {draftCommMembers.length === 0 ? (
                  <p className="text-slate-500">Nuk është caktuar ende Komisioni Vlerësues (min. 2 anëtarë, 1 Kryetar).</p>
                ) : (
                  <ul className="space-y-1.5">
                    {draftCommMembers.map((m) => (
                      <li key={m.user_id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 bg-white px-3 py-1.5">
                        <span>
                          <strong>{m.name}</strong> {m.username ? `@${m.username}` : ''}
                        </span>
                        <div className="flex items-center gap-2">
                          {canManageCommission && (!commission.finalized || isAdmin) ? (
                            <>
                              <select
                                value={m.commission_role}
                                onChange={(e) =>
                                  setDraftCommMembers((prev) =>
                                    prev.map((item) =>
                                      item.user_id === m.user_id
                                        ? { ...item, commission_role: e.target.value as CommissionRole }
                                        : item,
                                    ),
                                  )
                                }
                                className="rounded border border-slate-300 px-2 py-0.5"
                              >
                                <option value="chair">{COMMISSION_ROLE_LABEL.chair}</option>
                                <option value="member">{COMMISSION_ROLE_LABEL.member}</option>
                              </select>
                              <button
                                type="button"
                                onClick={() =>
                                  setDraftCommMembers((prev) =>
                                    prev.filter((item) => item.user_id !== m.user_id),
                                  )
                                }
                                className="text-red-600 hover:underline"
                              >
                                Hiq
                              </button>
                            </>
                          ) : (
                            <Badge className="bg-indigo-100 text-indigo-800">
                              {COMMISSION_ROLE_LABEL[m.commission_role]}
                            </Badge>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                {canManageCommission && (!commission.finalized || isAdmin) && (
                  <div className="space-y-2 border-t border-slate-200 pt-2">
                    <input
                      value={staffSearch}
                      onChange={(e) => setStaffSearch(e.target.value)}
                      placeholder="Kërko staf për Komisionin (emër ose username)..."
                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
                    />
                    {staffResults.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {staffResults
                          .filter((u) => !draftCommMembers.some((d) => d.user_id === u.id))
                          .map((u) => (
                            <button
                              key={u.id}
                              type="button"
                              onClick={() =>
                                setDraftCommMembers((prev) => [
                                  ...prev,
                                  {
                                    user_id: u.id,
                                    name: u.name,
                                    username: u.username,
                                    commission_role: prev.some((p) => p.commission_role === 'chair')
                                      ? 'member'
                                      : 'chair',
                                  },
                                ])
                              }
                              className="rounded border border-blue-200 bg-blue-50 px-2.5 py-1 text-blue-800 hover:bg-blue-100"
                            >
                              + {u.name} ({u.school_role})
                            </button>
                          ))}
                      </div>
                    )}
                    <button
                      type="button"
                      disabled={busy || draftCommMembers.length < 2}
                      onClick={() => void handleSaveCommissionMembers()}
                      className="rounded bg-blue-600 px-3 py-1.5 font-semibold text-white disabled:opacity-50"
                    >
                      Ruaj Komisionin
                    </button>
                  </div>
                )}
              </div>

              {/* Formularët e vlerësimit A + B për anëtarët e Komisionit (lejohet edhe në klub të arkivuar!) */}
              {isCommissionMember && !commission.finalized && (
                <div className="space-y-4">
                  <form
                    onSubmit={handleSaveProjectScore}
                    className="space-y-2.5 rounded-xl border border-indigo-200 bg-indigo-50/40 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-indigo-950">
                        Komponenti A — Vlerësimi i Projektit (0–100)
                      </span>
                      <Badge className="bg-indigo-100 text-indigo-900">
                        Parapamje: {liveProjScore}/100 (Nota {previewGrade(liveProjScore)})
                      </Badge>
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {(
                        [
                          ['technical_quality', 'Cilësia teknike'],
                          ['functionality_score', 'Funksionaliteti'],
                          ['integration_score', 'Integrimi'],
                          ['documentation_score', 'Dokumentimi'],
                        ] as const
                      ).map(([k, lbl]) => (
                        <label key={k} className="block">
                          <span className="text-[11px] text-slate-600">{lbl}</span>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={scoreProj[k]}
                            onChange={(e) =>
                              setScoreProj((p) => ({ ...p, [k]: e.target.value }))
                            }
                            className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1"
                          />
                        </label>
                      ))}
                    </div>
                    <input
                      value={scoreProj.comments}
                      onChange={(e) => setScoreProj((p) => ({ ...p, comments: e.target.value }))}
                      placeholder="Komentet e vlerësimit të projektit..."
                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded bg-indigo-600 px-3.5 py-1.5 font-semibold text-white"
                    >
                      Ruaj Komponentin A
                    </button>
                  </form>

                  <div className="space-y-2.5 rounded-xl border border-purple-200 bg-purple-50/40 p-4">
                    <div className="font-semibold text-purple-950">
                      Komponenti B — Vlerësimi Individual (3+n &amp; Di–Bën–Reklamon)
                    </div>
                    {commission.students.map((st) => {
                      const row = scoreIndMap[st.user_id] ?? {
                        personal_contribution: '80',
                        technical_depth: '80',
                        problem_solving: '80',
                        presentation_score: '80',
                        comments: '',
                      };
                      const indTotal =
                        Math.round(
                          (((Number(row.personal_contribution) || 0) +
                            (Number(row.technical_depth) || 0) +
                            (Number(row.problem_solving) || 0) +
                            (Number(row.presentation_score) || 0)) /
                            4) *
                            100,
                        ) / 100;
                      return (
                        <div key={st.user_id} className="space-y-2 rounded border border-purple-200 bg-white p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900">
                              {st.user?.full_name ?? st.user_id}
                            </span>
                            <Badge className="bg-purple-100 text-purple-900">
                              {indTotal}/100 (Nota {previewGrade(indTotal)})
                            </Badge>
                          </div>
                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                            {(
                              [
                                ['personal_contribution', 'Kontributi personal'],
                                ['technical_depth', 'Thellësia teknike'],
                                ['problem_solving', 'Zgjidhja e probl.'],
                                ['presentation_score', 'Prezantimi'],
                              ] as const
                            ).map(([k, lbl]) => (
                              <label key={k} className="block">
                                <span className="text-[11px] text-slate-600">{lbl}</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={100}
                                  value={row[k]}
                                  onChange={(e) =>
                                    setScoreIndMap((prev) => ({
                                      ...prev,
                                      [st.user_id]: { ...row, [k]: e.target.value },
                                    }))
                                  }
                                  className="mt-0.5 w-full rounded border border-slate-300 px-2 py-1"
                                />
                              </label>
                            ))}
                          </div>
                          <div className="flex gap-2">
                            <input
                              value={row.comments}
                              onChange={(e) =>
                                setScoreIndMap((prev) => ({
                                  ...prev,
                                  [st.user_id]: { ...row, comments: e.target.value },
                                }))
                              }
                              placeholder="Koment individual..."
                              className="flex-1 rounded border border-slate-300 px-2.5 py-1"
                            />
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleSaveIndividualScore(st.user_id)}
                              className="rounded bg-purple-700 px-3 py-1 font-semibold text-white"
                            >
                              Ruaj
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Butoni i mbylljes se procesverbalit per Kryetarin (chair) ose Admin */}
              {(isCommissionChair || isAdmin) && !commission.finalized && commission.members.length >= 2 && (
                <div className="space-y-2 rounded-xl border border-emerald-300 bg-emerald-50/50 p-4">
                  <div className="font-semibold text-emerald-950">
                    Mbyllja e Procesverbalit Final (Kryetari i Komisionit)
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <input
                      value={finalizeNote}
                      onChange={(e) => setFinalizeNote(e.target.value)}
                      placeholder="Shënim përmbyllës i procesverbalit (opsional)..."
                      className="flex-1 rounded border border-slate-300 bg-white px-2.5 py-1.5"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleFinalizeCommission()}
                      className="rounded bg-emerald-700 px-4 py-1.5 font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
                    >
                      Mbyll Procesverbalin Final
                    </button>
                  </div>
                </div>
              )}

              {/* Tabela permbledhese e notave finale */}
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 border border-slate-200 text-left">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-3 py-2">Objekti</th>
                      <th className="px-3 py-2">Vlerësime</th>
                      <th className="px-3 py-2">Mesatarja (0–100)</th>
                      <th className="px-3 py-2">Nota Zyrtare (4–10)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    <tr>
                      <td className="px-3 py-2 font-semibold text-slate-900">Projekti (Komponenti A)</td>
                      <td className="px-3 py-2">{commission.project_average?.evaluator_count ?? 0} / {commission.members.length}</td>
                      <td className="px-3 py-2">{commission.project_average?.total_score ?? '—'}</td>
                      <td className="px-3 py-2 font-bold">{commission.project_average?.grade ?? '—'}</td>
                    </tr>
                    {commission.students.map((st) => {
                      const avg = commission.individual_averages[st.user_id];
                      return (
                        <tr key={st.user_id}>
                          <td className="px-3 py-2">{st.user?.full_name ?? st.user_id} (Komp. B)</td>
                          <td className="px-3 py-2">{avg?.evaluator_count ?? 0} / {commission.members.length}</td>
                          <td className="px-3 py-2">{avg?.total_score ?? '—'}</td>
                          <td className="px-3 py-2 font-bold">{avg?.grade ?? '—'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
