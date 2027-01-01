'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/components/auth-provider';
import { Badge } from '@/components/badge';
import { ProjectManualPanel } from '@/components/project-manual-panel';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import {
  DEPT_APPROVAL_STATUS_CLASS,
  DEPT_APPROVAL_STATUS_LABEL,
  formatBytes,
  formatDateTime,
  PROFESSIONAL_FIELD_LABEL,
  PROJECT_ORIGIN_LABEL,
  PROJECT_PHASE_LABEL,
  PROJECT_TEAM_ROLE_CLASS,
  PROJECT_TEAM_ROLE_LABEL,
  PROJECT_TIER_CLASS,
  PROJECT_TIER_LABEL,
  SUBMISSION_STATUS_CLASS,
  SUBMISSION_STATUS_LABEL,
} from '@/lib/format';
import { uploadFileTwoPhase } from '@/lib/upload';
import type {
  ClubMember,
  ClubPermissionsMap,
  ClubPermissionsResponse,
  EvaluationItem,
  LinkType,
  ProfessionalField,
  ProjectItem,
  ProjectLink,
  ProjectMember,
  ProjectSubmission,
  StoredFileItem,
} from '@/lib/types';

type SubmissionDetail = {
  submission: ProjectSubmission;
  files: StoredFileItem[];
  links: ProjectLink[];
  evaluations: EvaluationItem[];
};

export default function ProjectDetailPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const router = useRouter();
  const { user, school_role } = useAuth();

  const [project, setProject] = useState<ProjectItem | null>(null);
  const [team, setTeam] = useState<ProjectMember[]>([]);
  const [clubMembers, setClubMembers] = useState<ClubMember[]>([]);
  const [permissions, setPermissions] = useState<Partial<ClubPermissionsMap>>({});
  const [permissionsError, setPermissionsError] = useState<string | null>(null);
  const [links, setLinks] = useState<ProjectLink[]>([]);
  const [submissions, setSubmissions] = useState<ProjectSubmission[]>([]);
  const [selectedSubId, setSelectedSubId] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<SubmissionDetail | null>(null);
  const [fileVersions, setFileVersions] = useState<{ fileId: string; versions: StoredFileItem[] } | null>(null);

  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Team add & mentor assignment
  const [addMemberUserId, setAddMemberUserId] = useState('');
  const [addMentorUserId, setAddMentorUserId] = useState('');

  // Miratimi departamental (Shef_Departamenti / Admin)
  const [deptReviewNote, setDeptReviewNote] = useState('');
  const [deptReviewBusy, setDeptReviewBusy] = useState(false);

  // Gjendja e editimit te projektit (PATCH /api/v1/projects/:projectId)
  const [showEditProject, setShowEditProject] = useState(false);
  const [editProjTitle, setEditProjTitle] = useState('');
  const [editProjDesc, setEditProjDesc] = useState('');
  const [editProjVis, setEditProjVis] = useState<'club_only' | 'school_public'>('club_only');
  const [editProjField, setEditProjField] = useState<ProfessionalField>('tjeter');
  const [editProjDueAt, setEditProjDueAt] = useState('');

  // Link form
  const [linkType, setLinkType] = useState<LinkType>('github');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkLabel, setLinkLabel] = useState('');

  // Gjendja e editimit te nje linku ekzistues (PATCH /api/v1/projects/:projectId/links/:linkId)
  const [editingLinkId, setEditingLinkId] = useState<string | null>(null);
  const [editLinkType, setEditLinkType] = useState<LinkType>('github');
  const [editLinkUrl, setEditLinkUrl] = useState('');
  const [editLinkLabel, setEditLinkLabel] = useState('');

  // Gjendja e editimit te summary_note per dorezimin Draft
  const [editingSubNoteId, setEditingSubNoteId] = useState<string | null>(null);
  const [editSubNoteText, setEditSubNoteText] = useState('');

  // Submission draft & upload
  const [summaryNote, setSummaryNote] = useState('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [progress, setProgress] = useState(0);
  const [uploading, setUploading] = useState(false);

  // Ngarkimi i nje versioni te ri (v2, v3, ...) mbi te njejtin logical_file_key
  const [versionTarget, setVersionTarget] = useState<{
    logicalFileKey: string;
    filename: string;
  } | null>(null);
  const [versionFile, setVersionFile] = useState<File | null>(null);
  const [versionProgress, setVersionProgress] = useState(0);
  const [versionUploading, setVersionUploading] = useState(false);

  // Evaluation form
  const [evalDecision, setEvalDecision] = useState<'needs_revision' | 'approved' | 'evaluated'>('evaluated');
  const [evalScore, setEvalScore] = useState('');
  const [evalMaxScore, setEvalMaxScore] = useState('100');
  const [evalLevel, setEvalLevel] = useState('');
  const [evalFeedback, setEvalFeedback] = useState('');

  const loadSubmissionDetail = useCallback(async (submissionId: string) => {
    try {
      const detail = await apiRequest<SubmissionDetail>(`/submissions/${submissionId}`);
      setSelectedDetail(detail);
    } catch {
      setSelectedDetail(null);
    }
  }, []);

  const loadProject = useCallback(async (preferredSubId?: string | null) => {
    if (!projectId) return;
    setLoading(true);
    try {
      const [pRes, subRes] = await Promise.all([
        apiRequest<{
          project: ProjectItem;
          team_members: ProjectMember[];
          links: ProjectLink[];
        }>(`/projects/${projectId}`),
        apiRequest<{ submissions: ProjectSubmission[] }>(`/projects/${projectId}/submissions`),
      ]);
      setProject(pRes.project);
      setTeam(pRes.team_members);
      setLinks(pRes.links);
      setSubmissions(subRes.submissions);

      const [mRes, permOutcome] = await Promise.all([
        apiRequest<{ members: ClubMember[] }>(`/clubs/${pRes.project.club_id}/members`).catch(
          () => ({ members: [] as ClubMember[] }),
        ),
        apiRequest<ClubPermissionsResponse>(`/clubs/${pRes.project.club_id}/my-permissions`).then(
          (data) => ({ ok: true as const, data }),
          (err: unknown) => ({
            ok: false as const,
            message:
              err instanceof ApiClientError
                ? err.message
                : 'Nuk u arrit leximi i lejeve në këtë klub.',
          }),
        ),
      ]);
      setClubMembers(mRes.members);
      if (permOutcome.ok) {
        setPermissions(permOutcome.data.permissions ?? {});
        setPermissionsError(null);
      } else {
        // Fail-closed: mos shfaq kontrolle te paautorizuara dhe paralajmero perdoruesin
        setPermissions({});
        setPermissionsError(permOutcome.message);
      }

      const targetSubId = preferredSubId ?? subRes.submissions[0]?.id ?? null;
      setSelectedSubId((prev) => preferredSubId ?? prev ?? subRes.submissions[0]?.id ?? null);
      if (targetSubId) {
        await loadSubmissionDetail(targetSubId);
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Projekti nuk u gjet.',
      });
    } finally {
      setLoading(false);
    }
  }, [projectId, loadSubmissionDetail]);

  useEffect(() => {
    void loadProject();
  }, [loadProject]);

  // Nese perdoruesi nuk ka project.evaluate_final (Mesues_Mentor), kufizo vendimin te 'needs_revision'
  useEffect(() => {
    if (!permissions['project.evaluate_final'] && evalDecision !== 'needs_revision') {
      setEvalDecision('needs_revision');
    }
  }, [permissions, evalDecision]);

  // Cakton nje mentor aktiv te klubit ne kete projekt specifik (Mesues_Primar / Admin)
  async function handleAssignMentor(e: React.FormEvent) {
    e.preventDefault();
    if (!project || !addMentorUserId) return;
    setFeedback(null);
    try {
      await apiRequest(`/projects/${project.id}/mentors`, {
        method: 'POST',
        body: JSON.stringify({ user_id: addMentorUserId }),
      });
      setAddMentorUserId('');
      setFeedback({ type: 'ok', text: 'Mentori u caktua në këtë projekt.' });
      await loadProject(selectedSubId);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi caktimi i mentorit.',
      });
    }
  }

  // Heq nje mentor nga ky projekt (pa e hequr nga klubi)
  async function handleRemoveMentor(userId: string) {
    if (!project) return;
    setFeedback(null);
    try {
      await apiRequest(`/projects/${project.id}/mentors/${userId}`, { method: 'DELETE' });
      setFeedback({ type: 'ok', text: 'Mentori u hoq nga ky projekt.' });
      await loadProject(selectedSubId);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi heqja e mentorit.',
      });
    }
  }

  // Shqyrtimi departamental i projektit te vleresuar nga Shef_Departamenti / Admin
  async function handleDeptReview(decision: 'approve' | 'reject') {
    if (!project) return;
    if (decision === 'reject' && !deptReviewNote.trim()) {
      setFeedback({
        type: 'err',
        text: 'Shkruani komentin e shqyrtimit departamental përpara se ta refuzoni projektin.',
      });
      return;
    }
    setFeedback(null);
    setDeptReviewBusy(true);
    try {
      await apiRequest(`/projects/${project.id}/dept-review`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          ...(deptReviewNote.trim() ? { review_note: deptReviewNote.trim() } : {}),
        }),
      });
      setDeptReviewNote('');
      setFeedback({
        type: 'ok',
        text:
          decision === 'approve'
            ? 'Projekti u aprovua nga Departamenti.'
            : 'Projekti u kthye nga Departamenti me koment.',
      });
      await loadProject(selectedSubId);
    } catch (err) {
      setFeedback({
        type: 'err',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'Dështoi shqyrtimi departamental i projektit.',
      });
    } finally {
      setDeptReviewBusy(false);
    }
  }

  async function handleAddTeamMember(e: React.FormEvent) {
    e.preventDefault();
    if (!project || !addMemberUserId) return;
    setFeedback(null);
    // Kur projekti u krijua nga stafi (pa asnje nxenes ende), nxenesi i pare merr rolin 'leader'
    const currentStudentCount = team.filter((m) => m.team_role !== 'mentor').length;
    const assignedRole: 'leader' | 'member' = currentStudentCount === 0 ? 'leader' : 'member';
    try {
      await apiRequest(`/projects/${project.id}/members`, {
        method: 'POST',
        body: JSON.stringify({ user_id: addMemberUserId, team_role: assignedRole }),
      });
      setAddMemberUserId('');
      setFeedback({
        type: 'ok',
        text:
          assignedRole === 'leader'
            ? 'Anëtari u shtua si Lider i projektit.'
            : 'Anëtari u shtua në ekip.',
      });
      await loadProject();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi shtimi në ekip.',
      });
    }
  }

  async function handleRemoveTeamMember(userId: string) {
    if (!project) return;
    setFeedback(null);
    try {
      await apiRequest(`/projects/${project.id}/members/${userId}`, { method: 'DELETE' });
      setFeedback({ type: 'ok', text: 'Anëtari u hoq nga ekipi.' });
      await loadProject();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi heqja nga ekipi.',
      });
    }
  }

  // Ndryshon rolin e anetarit ne ekip (leader <-> member)
  async function handleToggleTeamRole(userId: string, nextRole: 'leader' | 'member') {
    if (!project) return;
    setFeedback(null);
    try {
      await apiRequest(`/projects/${project.id}/members/${userId}`, {
        method: 'PATCH',
        body: JSON.stringify({ team_role: nextRole }),
      });
      setFeedback({
        type: 'ok',
        text:
          nextRole === 'leader'
            ? 'Anëtari u promovua në Lider i projektit.'
            : 'Roli u kthye në Anëtar.',
      });
      await loadProject(selectedSubId);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi ndryshimi i rolit në ekip.',
      });
    }
  }

  // Konverton nje timestamp ISO ne vleren datetime-local per formularin e editimit
  function toDateTimeLocal(iso: string | null): string {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  // Hap formularin "Ndrysho projektin" me vlerat aktuale
  function openEditProject() {
    if (!project) return;
    setEditProjTitle(project.title);
    setEditProjDesc(project.description ?? '');
    setEditProjVis(project.visibility);
    setEditProjField(project.professional_field ?? 'tjeter');
    setEditProjDueAt(toDateTimeLocal(project.due_at));
    setShowEditProject(true);
    setFeedback(null);
  }

  // Ruan ndryshimet e projektit (PATCH /api/v1/projects/:projectId)
  async function handleUpdateProject(e: React.FormEvent) {
    e.preventDefault();
    if (!project || !editProjTitle.trim()) return;
    setFeedback(null);
    try {
      await apiRequest(`/projects/${project.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: editProjTitle.trim(),
          description: editProjDesc.trim(),
          professional_field: editProjField,
          visibility: editProjVis,
          due_at: editProjDueAt ? new Date(editProjDueAt).toISOString() : null,
        }),
      });
      setShowEditProject(false);
      setFeedback({ type: 'ok', text: 'Projekti u përditësua me sukses.' });
      await loadProject(selectedSubId);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi përditësimi i projektit.',
      });
    }
  }

  // Fshin fizikisht projektin (vetem kur nuk ka dorezime jo-draft) dhe ridrejton te klubi
  async function handleDeleteProject() {
    if (!project) return;
    if (
      !window.confirm(
        `Jeni i sigurt që dëshironi të fshini projektin "${project.title}"?`,
      )
    ) {
      return;
    }
    setFeedback(null);
    try {
      await apiRequest(`/projects/${project.id}`, { method: 'DELETE' });
      router.push(`/clubs/${project.club_id}`);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi fshirja e projektit.',
      });
    }
  }

  // Hap formularin e editimit per nje link te projektit
  function startEditLink(link: ProjectLink) {
    setEditingLinkId(link.id);
    setEditLinkType(link.link_type);
    setEditLinkUrl(link.url);
    setEditLinkLabel(link.label ?? '');
    setFeedback(null);
  }

  // Ruan ndryshimet e linkut (PATCH /api/v1/projects/:projectId/links/:linkId)
  async function handleUpdateLink(e: React.FormEvent) {
    e.preventDefault();
    if (!project || !editingLinkId) return;
    setFeedback(null);
    try {
      await apiRequest(`/projects/${project.id}/links/${editingLinkId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          link_type: editLinkType,
          url: editLinkUrl.trim(),
          label: editLinkLabel.trim(),
        }),
      });
      setEditingLinkId(null);
      setFeedback({ type: 'ok', text: 'Linku u përditësua.' });
      await loadProject(selectedSubId);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi përditësimi i linkut.',
      });
    }
  }

  // Fshin nje link te palidhur ose nga nje dorezim Draft
  async function handleDeleteLink(linkId: string) {
    if (!project) return;
    if (!window.confirm('Jeni i sigurt që dëshironi të fshini këtë link?')) return;
    setFeedback(null);
    try {
      await apiRequest(`/projects/${project.id}/links/${linkId}`, { method: 'DELETE' });
      if (editingLinkId === linkId) setEditingLinkId(null);
      setFeedback({ type: 'ok', text: 'Linku u fshi.' });
      await loadProject(selectedSubId);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi fshirja e linkut.',
      });
    }
  }

  // Ruan summary_note per nje dorezim Draft (PATCH /api/v1/submissions/:submissionId)
  async function handleUpdateSubmissionNote(e: React.FormEvent) {
    e.preventDefault();
    if (!editingSubNoteId) return;
    setFeedback(null);
    try {
      await apiRequest(`/submissions/${editingSubNoteId}`, {
        method: 'PATCH',
        body: JSON.stringify({ summary_note: editSubNoteText.trim() }),
      });
      setEditingSubNoteId(null);
      setFeedback({ type: 'ok', text: 'Shënimi i draft-it u përditësua.' });
      await loadProject(selectedSubId);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi përditësimi i shënimit.',
      });
    }
  }

  // Fshin nje dorezim Draft (+ skedaret e bashkangjitur ne MinIO)
  async function handleDeleteDraftSubmission(submissionId: string, versionNumber: number) {
    if (
      !window.confirm(
        `Jeni i sigurt që dëshironi të fshini draft-in v${versionNumber} dhe skedarët e tij?`,
      )
    ) {
      return;
    }
    setFeedback(null);
    try {
      await apiRequest(`/submissions/${submissionId}`, { method: 'DELETE' });
      setEditingSubNoteId(null);
      setSelectedDetail(null);
      setSelectedSubId(null);
      setFeedback({ type: 'ok', text: `Draft-i v${versionNumber} u fshi.` });
      await loadProject(null);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi fshirja e draft-it.',
      });
    }
  }

  // Fshin nje skedar te ngarkuar ne nje dorezim Draft (DELETE /api/v1/files/:fileId)
  async function handleDeleteFile(fileId: string, filename: string) {
    if (!selectedDetail) return;
    if (!window.confirm(`Jeni i sigurt që dëshironi të hiqni skedarin "${filename}"?`)) {
      return;
    }
    setFeedback(null);
    try {
      await apiRequest(`/files/${fileId}`, { method: 'DELETE' });
      setFeedback({ type: 'ok', text: `Skedari "${filename}" u hoq nga draft-i.` });
      await loadSubmissionDetail(selectedDetail.submission.id);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi heqja e skedarit.',
      });
    }
  }

  async function handleAddLink(e: React.FormEvent) {
    e.preventDefault();
    if (!project) return;
    setFeedback(null);
    try {
      await apiRequest(`/projects/${project.id}/links`, {
        method: 'POST',
        body: JSON.stringify({
          submission_id:
            selectedDetail?.submission.status === 'draft' ? selectedDetail.submission.id : null,
          link_type: linkType,
          url: linkUrl.trim(),
          label: linkLabel.trim(),
        }),
      });
      setLinkUrl('');
      setLinkLabel('');
      setFeedback({ type: 'ok', text: 'Linku u shtua.' });
      await loadProject();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi shtimi i linkut.',
      });
    }
  }

  async function handleCreateSubmission(e: React.FormEvent) {
    e.preventDefault();
    if (!project) return;
    setFeedback(null);
    try {
      const res = await apiRequest<{ submission: ProjectSubmission }>(
        `/projects/${project.id}/submissions`,
        {
          method: 'POST',
          body: JSON.stringify({ summary_note: summaryNote.trim() }),
        },
      );
      setSummaryNote('');
      setSelectedSubId(res.submission.id);
      setFeedback({
        type: 'ok',
        text: `U krijua draft-i i versionit v${res.submission.version_number}.`,
      });
      await loadProject(res.submission.id);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi krijimi i versionit.',
      });
    }
  }

  async function handleUploadToSubmission(e: React.FormEvent) {
    e.preventDefault();
    if (!project || !selectedDetail || !uploadFile) return;
    setFeedback(null);
    setUploading(true);
    setProgress(0);
    try {
      await uploadFileTwoPhase({
        clubId: project.club_id,
        ownerType: 'submission',
        ownerId: selectedDetail.submission.id,
        file: uploadFile,
        onProgress: setProgress,
      });
      setUploadFile(null);
      setFeedback({ type: 'ok', text: 'Skedari u ngarkua dhe u verifikua në MinIO.' });
      await loadSubmissionDetail(selectedDetail.submission.id);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Dështoi ngarkimi i skedarit.',
      });
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmitVersion() {
    if (!selectedDetail) return;
    setFeedback(null);
    try {
      await apiRequest(`/submissions/${selectedDetail.submission.id}/submit`, {
        method: 'POST',
        body: JSON.stringify({ expected_status: 'draft' }),
      });
      setFeedback({ type: 'ok', text: 'Dorëzimi u kalua në statusin "I dorëzuar".' });
      await loadProject(selectedDetail.submission.id);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Nuk u arrit dorëzimi.',
      });
    }
  }

  async function handleEvaluate(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedDetail) return;
    setFeedback(null);
    const canSubmitFinal = Boolean(permissions['project.evaluate_final']);
    try {
      await apiRequest(`/submissions/${selectedDetail.submission.id}/evaluations`, {
        method: 'POST',
        body: JSON.stringify({
          // Mesues_Mentor dergon vetem needs_revision + feedback_text (pa pike/nivel)
          decision: canSubmitFinal ? evalDecision : 'needs_revision',
          score: canSubmitFinal && evalScore ? Number(evalScore) : null,
          max_score: canSubmitFinal && evalMaxScore ? Number(evalMaxScore) : null,
          level: canSubmitFinal ? evalLevel.trim() || null : null,
          feedback_text: evalFeedback.trim(),
        }),
      });
      setEvalFeedback('');
      setEvalScore('');
      setEvalLevel('');
      setFeedback({
        type: 'ok',
        text: canSubmitFinal
          ? 'Vlerësimi u regjistrua; projekti u dërgua për miratim departamental (nëse është vlerësim final).'
          : 'Komenti dhe kërkesa për rishikim u dërguan te ekipi.',
      });
      await loadProject(selectedDetail.submission.id);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi vlerësimi.',
      });
    }
  }

  async function handleShowVersions(fileId: string) {
    try {
      const res = await apiRequest<{ versions: StoredFileItem[] }>(`/files/${fileId}/versions`);
      setFileVersions({ fileId, versions: res.versions });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Nuk u lexuan versionet.',
      });
    }
  }

  async function handleDownloadFile(fileId: string, versionId?: string | null) {
    try {
      const qs = versionId ? `?versionId=${encodeURIComponent(versionId)}` : '';
      const res = await apiRequest<{ download_url: string }>(`/files/${fileId}/download${qs}`);
      window.open(res.download_url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Nuk u arrit shkarkimi.',
      });
    }
  }

  /**
   * Ngarkon nje version te ri (v2, v3, ...) mbi te njejtin dokument duke derguar
   * logical_file_key ekzistues te POST /api/v1/uploads/initiate (permes draft-it aktiv).
   */
  async function handleUploadNewVersion(e: React.FormEvent, targetSubmissionId: string) {
    e.preventDefault();
    if (!project || !versionTarget || !versionFile) return;
    setFeedback(null);
    setVersionUploading(true);
    setVersionProgress(0);
    try {
      const uploaded = await uploadFileTwoPhase({
        clubId: project.club_id,
        ownerType: 'submission',
        ownerId: targetSubmissionId,
        logicalFileKey: versionTarget.logicalFileKey,
        file: versionFile,
        onProgress: setVersionProgress,
      });
      setVersionTarget(null);
      setVersionFile(null);
      setFeedback({
        type: 'ok',
        text: `Versioni i ri v${uploaded.version_seq} i "${versionTarget.filename}" u ngarkua dhe u verifikua në MinIO.`,
      });
      await loadProject(targetSubmissionId);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Dështoi ngarkimi i versionit të ri.',
      });
    } finally {
      setVersionUploading(false);
    }
  }

  if (loading) {
    return <div className="py-8 text-sm text-slate-500">Duke ngarkuar projektin...</div>;
  }

  if (!project) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        Projekti nuk u gjet.
      </div>
    );
  }

  const isArchived = project.club_status === 'archived';
  // Ndaj ekipin e nxenesve (leader/member) nga mentoret e caktuar ne projekt (mentor)
  const studentTeam = team.filter((m) => m.team_role !== 'mentor');
  const projectMentors = team.filter((m) => m.team_role === 'mentor');
  const isTeamMember = studentTeam.some((m) => m.user_id === user?.id);
  const isTeamLeader = studentTeam.some((m) => m.user_id === user?.id && m.team_role === 'leader');
  const leaderCount = studentTeam.filter((m) => m.team_role === 'leader').length;
  const isPrimaryTeacher = clubMembers.some(
    (cm) => cm.user_id === user?.id && cm.member_role === 'primary_teacher',
  );
  // Lejet autoritative nga routeC (project.evaluate vs project.evaluate_final vs project.dept_approve)
  const canEvaluate = Boolean(permissions['project.evaluate']);
  const canEvaluateFinal = Boolean(permissions['project.evaluate_final']);
  const canDeptApprove = Boolean(permissions['project.dept_approve']);
  const canManageMentors =
    !isArchived && (school_role === 'Admin' || isPrimaryTeacher || Boolean(permissions['club.manage']));
  // Rregulla strikte per Leader_Projekti: vetem leader, Mesues_Primar ose Admin menaxhojne ekipin,
  // klikojne Submit perfundimtar dhe fshijne projektin ose draft-in
  const canManageTeam = !isArchived && (isTeamLeader || isPrimaryTeacher || school_role === 'Admin');
  const canSubmitOrDeleteDraft =
    !isArchived && (isTeamLeader || isPrimaryTeacher || school_role === 'Admin');
  // Kontrolli strikt (#37B): edhe editimi i projektit (titulli, pershkrimi, visibility, afati)
  // lejohet vetem per Leader_Projekti (team_role='leader'), Mesues_Primar dhe Admin
  const canEditProject = !isArchived && (isTeamLeader || isPrimaryTeacher || school_role === 'Admin');
  const hasLockedSubmissions = submissions.some((s) => s.status !== 'draft');
  const canDeleteProject =
    !isArchived &&
    !hasLockedSubmissions &&
    (isTeamLeader || isPrimaryTeacher || school_role === 'Admin');
  // Perjashto te gjitha rolet e stafit (jo vetem Mesues) nga dropdown i ekipit te nxenesve
  const availableClubStudents = clubMembers.filter(
    (cm) =>
      cm.member_role !== 'primary_teacher' &&
      cm.member_role !== 'mentor' &&
      (!cm.user || cm.user.school_role === 'Nxenes') &&
      !studentTeam.some((tm) => tm.user_id === cm.user_id),
  );
  // Mesuesit aktive te klubit qe mund te caktohen si mentor te ketij projekti
  const availableClubMentors = clubMembers.filter(
    (cm) =>
      (cm.member_role === 'mentor' || cm.member_role === 'primary_teacher') &&
      !projectMentors.some((pm) => pm.user_id === cm.user_id),
  );
  // Draft-i i synuar per ngarkimin e versioneve te reja (v2, v3, ...)
  const targetDraftSubmissionId =
    selectedDetail?.submission.status === 'draft'
      ? selectedDetail.submission.id
      : (submissions.find((s) => s.status === 'draft')?.id ?? null);

  // Kontrollon nese nje link eshte i zhbllokuar dhe mund te editohet/fshihet
  // (anetaret e ekipit, Admin dhe Mesues_Primar i ketij klubi)
  const isLinkEditable = (link: ProjectLink) => {
    if (isArchived || (!isTeamMember && school_role !== 'Admin' && !isPrimaryTeacher)) {
      return false;
    }
    if (!link.submission_id) return true;
    const ownerSub = submissions.find((s) => s.id === link.submission_id);
    return ownerSub?.status === 'draft';
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <Link
              href={`/clubs/${project.club_id}`}
              className="text-xs font-medium text-blue-600 hover:underline"
            >
              ← Kthehu te {project.club_name ?? 'klubi'}
            </Link>
            <h1 className="mt-2 text-2xl font-semibold text-slate-900">{project.title}</h1>
            <p className="mt-1 text-sm text-slate-600">{project.description || 'Pa përshkrim.'}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge className={SUBMISSION_STATUS_CLASS[project.current_status]}>
              {SUBMISSION_STATUS_LABEL[project.current_status]}
            </Badge>
            {project.project_tier && (
              <Badge className={PROJECT_TIER_CLASS[project.project_tier]}>
                {PROJECT_TIER_LABEL[project.project_tier]}
              </Badge>
            )}
            {project.professional_field && (
              <Badge className="bg-sky-50 text-sky-800">
                {PROFESSIONAL_FIELD_LABEL[project.professional_field]}
              </Badge>
            )}
            {(project.project_tier === 'hard' || project.project_tier === 'legendary') &&
              project.current_phase && (
                <Badge className="bg-indigo-50 text-indigo-800">
                  Faza {project.current_phase}: {PROJECT_PHASE_LABEL[project.current_phase] ?? ''}
                </Badge>
              )}
            {project.origin_type && project.origin_type !== 'standard' && (
              <Badge className="bg-slate-100 text-slate-700">
                {PROJECT_ORIGIN_LABEL[project.origin_type]}
              </Badge>
            )}
            {project.dept_approval_status && project.dept_approval_status !== 'not_required' && (
              <Badge className={DEPT_APPROVAL_STATUS_CLASS[project.dept_approval_status]}>
                {DEPT_APPROVAL_STATUS_LABEL[project.dept_approval_status]}
              </Badge>
            )}
            <Badge className="bg-slate-100 text-slate-700">
              {project.project_type === 'group'
                ? `Grup (${project.min_team_size}–${project.max_team_size})`
                : 'Individual'}
            </Badge>
            {canEditProject && (
              <button
                type="button"
                onClick={openEditProject}
                className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Ndrysho projektin
              </button>
            )}
            {canDeleteProject && (
              <button
                type="button"
                onClick={() => void handleDeleteProject()}
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-1 text-xs font-medium text-red-700 hover:bg-red-100"
              >
                Fshi projektin
              </button>
            )}
          </div>
        </div>

        {/* Formular editimi i projektit (titull, pershkrim, dukshmeri, afat) */}
        {showEditProject && canEditProject && (
          <form
            onSubmit={handleUpdateProject}
            className="mt-4 grid grid-cols-1 gap-3 rounded-lg border border-blue-200 bg-blue-50/50 p-4 md:grid-cols-2"
          >
            <div className="md:col-span-2 text-xs font-semibold text-blue-900">
              Përditëso të dhënat e projektit
            </div>
            <input
              required
              value={editProjTitle}
              onChange={(e) => setEditProjTitle(e.target.value)}
              placeholder="Titulli i projektit"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            />
            <select
              value={editProjVis}
              onChange={(e) => setEditProjVis(e.target.value as 'club_only' | 'school_public')}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="club_only">Vetëm klubi</option>
              <option value="school_public">Vitrinë publike e shkollës</option>
            </select>
            <select
              value={editProjField}
              onChange={(e) => setEditProjField(e.target.value as ProfessionalField)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              aria-label="Drejtimi profesional"
            >
              {(Object.keys(PROFESSIONAL_FIELD_LABEL) as ProfessionalField[]).map((pf) => (
                <option key={pf} value={pf}>
                  Drejtimi: {PROFESSIONAL_FIELD_LABEL[pf]}
                </option>
              ))}
            </select>
            <input
              type="datetime-local"
              value={editProjDueAt}
              onChange={(e) => setEditProjDueAt(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            />
            <textarea
              rows={2}
              value={editProjDesc}
              onChange={(e) => setEditProjDesc(e.target.value)}
              placeholder="Përshkrimi i projektit..."
              className="md:col-span-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            />
            <div className="md:col-span-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowEditProject(false)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
              >
                Anulo
              </button>
              <button
                type="submit"
                className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Ruaj ndryshimet
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Paralajmerim i qarte per projektet Legendary pa asnje Mesues_Mentor te caktuar */}
      {project.project_tier === 'legendary' && projectMentors.length === 0 && (
        <div
          role="alert"
          className="rounded-xl border border-purple-300 bg-purple-50 px-4 py-3 text-sm text-purple-950"
        >
          <strong>Kujdes (Projekt Legendary — Viti 4):</strong> Ky projekt kërkon detyrimisht të paktën <strong>1 Mësues Mentor</strong> të caktuar përpara se të mund të dorëzohet (Submit).
          {canManageMentors
            ? ' Caktoni një mentor te seksioni "Mentorët e Projektit" më poshtë.'
            : ' Kontaktoni Mësuesin Primar të klubit për të caktuar një mentor.'}
        </div>
      )}

      {project.origin_type === 'public_catalog' && project.catalog_reference_text && (
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-700">
          <strong>Referenca nga Katalogu Publik:</strong> {project.catalog_reference_text}
        </div>
      )}

      {/* Paralajmerim nese leximi i lejeve efektive (/my-permissions) deshton */}
      {permissionsError && (
        <div
          role="alert"
          className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          Nuk u arrit verifikimi i lejeve tuaja për këtë klub ({permissionsError}). Kontrollet e vlerësimit dhe miratimit janë të kufizuara përkohësisht.
        </div>
      )}

      {/* Baneri & paneli i miratimit departamental te projektit te vleresuar */}
      {project.dept_approval_status && project.dept_approval_status !== 'not_required' && (
        <section
          className={`space-y-3 rounded-xl border p-5 text-xs ${
            project.dept_approval_status === 'approved'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : project.dept_approval_status === 'rejected'
                ? 'border-red-200 bg-red-50 text-red-900'
                : 'border-amber-200 bg-amber-50 text-amber-900'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-semibold">
              Miratimi Departamental: {DEPT_APPROVAL_STATUS_LABEL[project.dept_approval_status]}
            </div>
            {project.dept_reviewed_at && (
              <span className="opacity-80">{formatDateTime(project.dept_reviewed_at)}</span>
            )}
          </div>
          {project.dept_review_note && (
            <div>Komenti i Shefit të Departamentit: {project.dept_review_note}</div>
          )}
          {project.dept_approval_status === 'pending' && canDeptApprove && !isArchived && (
            <div className="space-y-2 border-t border-amber-200 pt-3">
              <textarea
                rows={2}
                value={deptReviewNote}
                onChange={(e) => setDeptReviewNote(e.target.value)}
                placeholder="Shënim miratimi (opsional) ose arsyeja e refuzimit (e detyrueshme)..."
                className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs text-slate-800"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={deptReviewBusy}
                  onClick={() => void handleDeptReview('approve')}
                  className="rounded-lg bg-emerald-600 px-3.5 py-1.5 font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  Aprovo Projektin
                </button>
                <button
                  type="button"
                  disabled={deptReviewBusy}
                  onClick={() => void handleDeptReview('reject')}
                  className="rounded-lg border border-red-300 bg-white px-3.5 py-1.5 font-medium text-red-700 hover:bg-red-50 disabled:opacity-60"
                >
                  Refuzo / Kthe me koment
                </button>
              </div>
            </div>
          )}
        </section>
      )}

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

      {/* Paneli i plote i Manualit Zyrtar te Projekteve "Harry Fultz" per projektet Hard dhe Legendary */}
      {(project.project_tier === 'hard' || project.project_tier === 'legendary') && (
        <ProjectManualPanel
          project={project}
          team={team}
          currentUserId={user?.id ?? ''}
          schoolRole={school_role}
          isArchived={isArchived}
          isPrimaryTeacher={isPrimaryTeacher}
          isTeamLeader={isTeamLeader}
          isTeamStudent={isTeamMember}
          permissions={permissions}
          onProjectUpdated={() => loadProject(selectedSubId)}
        />
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Team + External Links */}
        <div className="space-y-6">
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-slate-900">
              Ekipi ({studentTeam.length}/{project.max_team_size})
            </h2>
            <ul className="mt-3 divide-y divide-slate-100">
              {studentTeam.map((m) => {
                const isOnlyLeader = m.team_role === 'leader' && leaderCount <= 1;
                return (
                  <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-medium text-slate-900">
                          {m.user?.full_name ?? m.user_id}
                        </span>
                        <Badge className={PROJECT_TEAM_ROLE_CLASS[m.team_role]}>
                          {PROJECT_TEAM_ROLE_LABEL[m.team_role]}
                        </Badge>
                      </div>
                    </div>
                    {canManageTeam && (
                      <div className="flex items-center gap-2">
                        {project.project_type === 'group' && (
                          <button
                            type="button"
                            disabled={isOnlyLeader}
                            title={
                              isOnlyLeader
                                ? 'Ekipi duhet të ruajë të paktën 1 lider aktiv.'
                                : undefined
                            }
                            onClick={() =>
                              void handleToggleTeamRole(
                                m.user_id,
                                m.team_role === 'leader' ? 'member' : 'leader',
                              )
                            }
                            className="rounded border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            {m.team_role === 'leader' ? 'Bëj Anëtar' : 'Bëj Lider'}
                          </button>
                        )}
                        {studentTeam.length > 1 && (
                          <button
                            type="button"
                            disabled={isOnlyLeader}
                            title={
                              isOnlyLeader
                                ? 'Promovoni një anëtar tjetër si Lider përpara se të hiqni liderin.'
                                : undefined
                            }
                            onClick={() => void handleRemoveTeamMember(m.user_id)}
                            className="text-xs text-red-600 hover:underline disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            Hiq
                          </button>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>

            {canManageTeam && project.project_type === 'group' && availableClubStudents.length > 0 && (
              <form onSubmit={handleAddTeamMember} className="mt-3 flex gap-2">
                <select
                  value={addMemberUserId}
                  onChange={(e) => setAddMemberUserId(e.target.value)}
                  className="min-w-0 flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                >
                  <option value="">Shto anëtar klubi...</option>
                  {availableClubStudents.map((cm) => (
                    <option key={cm.user_id} value={cm.user_id}>
                      {cm.user?.full_name ?? cm.user_id}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  Shto
                </button>
              </form>
            )}
          </section>

          {/* Seksioni i dedikuar per mentoret e caktuar ne kete projekt specifik */}
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-slate-900">
              Mentorët e Projektit ({projectMentors.length})
            </h2>
            {projectMentors.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">
                Asnjë mentor i caktuar ende për këtë projekt.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100">
                {projectMentors.map((m) => (
                  <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                    <div className="flex items-center gap-1.5">
                      <span className="font-medium text-slate-900">
                        {m.user?.full_name ?? m.user_id}
                      </span>
                      <Badge className={PROJECT_TEAM_ROLE_CLASS.mentor}>
                        {PROJECT_TEAM_ROLE_LABEL.mentor}
                      </Badge>
                    </div>
                    {canManageMentors && (
                      <button
                        type="button"
                        onClick={() => void handleRemoveMentor(m.user_id)}
                        className="text-xs text-red-600 hover:underline"
                      >
                        Hiq
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {canManageMentors && availableClubMentors.length > 0 && (
              <form onSubmit={handleAssignMentor} className="mt-3 flex gap-2">
                <select
                  value={addMentorUserId}
                  onChange={(e) => setAddMentorUserId(e.target.value)}
                  className="min-w-0 flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                >
                  <option value="">Cakto mentor nga klubi...</option>
                  {availableClubMentors.map((cm) => (
                    <option key={cm.user_id} value={cm.user_id}>
                      {cm.user?.full_name ?? cm.user_id}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  Cakto
                </button>
              </form>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-slate-900">Linqe të jashtme</h2>
            {links.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">Asnjë link i shtuar.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {links.map((l) => (
                  <li key={l.id} className="space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <a
                        href={l.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-w-0 truncate font-medium text-blue-600 hover:underline"
                      >
                        [{l.link_type}] {l.label || l.url}
                      </a>
                      {isLinkEditable(l) && (
                        <div className="flex shrink-0 gap-1.5">
                          <button
                            type="button"
                            onClick={() => startEditLink(l)}
                            className="text-[11px] font-medium text-slate-600 hover:text-slate-900 hover:underline"
                          >
                            Ndrysho
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteLink(l.id)}
                            className="text-[11px] font-medium text-red-600 hover:underline"
                          >
                            Fshi
                          </button>
                        </div>
                      )}
                    </div>

                    {editingLinkId === l.id && isLinkEditable(l) && (
                      <form
                        onSubmit={handleUpdateLink}
                        className="space-y-1.5 rounded-lg border border-blue-200 bg-blue-50/50 p-2.5"
                      >
                        <select
                          value={editLinkType}
                          onChange={(e) => setEditLinkType(e.target.value as LinkType)}
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                        >
                          <option value="github">GitHub</option>
                          <option value="figma">Figma</option>
                          <option value="gdrive">Google Drive</option>
                          <option value="youtube">YouTube</option>
                          <option value="other">Tjetër</option>
                        </select>
                        <input
                          required
                          type="url"
                          value={editLinkUrl}
                          onChange={(e) => setEditLinkUrl(e.target.value)}
                          placeholder="https://..."
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                        />
                        <input
                          value={editLinkLabel}
                          onChange={(e) => setEditLinkLabel(e.target.value)}
                          placeholder="Etiketë (opsionale)"
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                        />
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingLinkId(null)}
                            className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] text-slate-700"
                          >
                            Anulo
                          </button>
                          <button
                            type="submit"
                            className="rounded bg-blue-600 px-2.5 py-0.5 text-[11px] font-semibold text-white"
                          >
                            Ruaj
                          </button>
                        </div>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            )}

            {!isArchived && isTeamMember && (
              <form onSubmit={handleAddLink} className="mt-4 space-y-2 border-t border-slate-100 pt-3">
                <select
                  value={linkType}
                  onChange={(e) => setLinkType(e.target.value as LinkType)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                >
                  <option value="github">GitHub</option>
                  <option value="figma">Figma</option>
                  <option value="gdrive">Google Drive</option>
                  <option value="youtube">YouTube</option>
                  <option value="other">Tjetër</option>
                </select>
                <input
                  required
                  type="url"
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <input
                  value={linkLabel}
                  onChange={(e) => setLinkLabel(e.target.value)}
                  placeholder="Etiketë (opsionale)"
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
                >
                  + Shto link
                </button>
              </form>
            )}
          </section>
        </div>

        {/* Submissions & Evaluation */}
        <div className="space-y-6 lg:col-span-2">
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-slate-900">Versionet e dorëzimit (v1, v2, ...)</h2>

            {!isArchived && isTeamMember && (
              <form onSubmit={handleCreateSubmission} className="mt-3 flex flex-wrap gap-2">
                <input
                  value={summaryNote}
                  onChange={(e) => setSummaryNote(e.target.value)}
                  placeholder="Shënim i shkurtër për versionin e ri..."
                  className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  + Krijo version Draft
                </button>
              </form>
            )}

            <div className="mt-4 flex flex-wrap gap-2">
              {submissions.length === 0 ? (
                <p className="text-xs text-slate-500">Nuk ka ende asnjë version dorëzimi.</p>
              ) : (
                submissions.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => {
                      setSelectedSubId(sub.id);
                      void loadSubmissionDetail(sub.id);
                    }}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                      selectedSubId === sub.id
                        ? 'border-blue-600 bg-blue-50 text-blue-800'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    v{sub.version_number} · {SUBMISSION_STATUS_LABEL[sub.status]}
                  </button>
                ))
              )}
            </div>
          </section>

          {selectedDetail && (
            <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    Versioni v{selectedDetail.submission.version_number}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {selectedDetail.submission.summary_note || 'Pa shënim.'} ·{' '}
                    {selectedDetail.submission.submitted_at
                      ? `Dorëzuar: ${formatDateTime(selectedDetail.submission.submitted_at)}`
                      : 'Ende Draft'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className={SUBMISSION_STATUS_CLASS[selectedDetail.submission.status]}>
                    {SUBMISSION_STATUS_LABEL[selectedDetail.submission.status]}
                  </Badge>
                  {!isArchived && selectedDetail.submission.status === 'draft' && (
                    <>
                      {isTeamMember && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSubNoteId(selectedDetail.submission.id);
                            setEditSubNoteText(selectedDetail.submission.summary_note ?? '');
                          }}
                          className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Ndrysho shënimin
                        </button>
                      )}
                      {/* Fshirja e draft-it dhe Submit perfundimtar: vetem Leader_Projekti, Mesues_Primar ose Admin */}
                      {canSubmitOrDeleteDraft && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              void handleDeleteDraftSubmission(
                                selectedDetail.submission.id,
                                selectedDetail.submission.version_number,
                              )
                            }
                            className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100"
                          >
                            Fshi draftin
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleSubmitVersion()}
                            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            Dorëzo tani
                          </button>
                        </>
                      )}
                    </>
                  )}
                </div>
              </div>

              {!isArchived &&
                selectedDetail.submission.status === 'draft' &&
                isTeamMember &&
                !isTeamLeader &&
                !isPrimaryTeacher &&
                school_role !== 'Admin' && (
                  <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                    Si anëtar i ekipit mund të shtoni skedarë, linqe dhe shënime në draft. Dorëzimi përfundimtar (<strong>Submit</strong>) dhe fshirja e draft-it kryhen vetëm nga <strong>Lideri i Projektit</strong>, Mësuesi Primar ose Admin.
                  </p>
                )}

              {editingSubNoteId === selectedDetail.submission.id &&
                selectedDetail.submission.status === 'draft' && (
                  <form
                    onSubmit={handleUpdateSubmissionNote}
                    className="space-y-2 rounded-lg border border-blue-200 bg-blue-50/50 p-3 text-xs"
                  >
                    <textarea
                      rows={2}
                      value={editSubNoteText}
                      onChange={(e) => setEditSubNoteText(e.target.value)}
                      placeholder="Shënimi përmbledhës i draft-it..."
                      className="w-full rounded border border-slate-300 bg-white px-3 py-1.5 text-xs"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingSubNoteId(null)}
                        className="rounded border border-slate-300 bg-white px-3 py-1 text-xs text-slate-700"
                      >
                        Anulo
                      </button>
                      <button
                        type="submit"
                        className="rounded bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700"
                      >
                        Ruaj shënimin
                      </button>
                    </div>
                  </form>
                )}

              {/* Files attached */}
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Skedarët e bashkangjitur
                </h4>
                {selectedDetail.files.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">Asnjë skedar në këtë version.</p>
                ) : (
                  <ul className="mt-2 divide-y divide-slate-100">
                    {selectedDetail.files.map((f) => (
                      <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                        <div>
                          <div className="font-medium text-slate-900">
                            {f.original_filename} (v{f.version_seq})
                          </div>
                          <div className="text-slate-500">{formatBytes(f.size_bytes)}</div>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {!isArchived && isTeamMember && targetDraftSubmissionId && (
                            <button
                              type="button"
                              onClick={() => {
                                setVersionTarget({
                                  logicalFileKey: f.logical_file_key,
                                  filename: f.original_filename,
                                });
                                setVersionFile(null);
                                setVersionProgress(0);
                              }}
                              className="rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-medium text-emerald-700 hover:bg-emerald-100"
                            >
                              Ngarko version të ri
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleShowVersions(f.id)}
                            className="rounded border border-slate-200 px-2.5 py-1 text-slate-700 hover:bg-slate-50"
                          >
                            Versionet
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDownloadFile(f.id, f.storage_version_id)}
                            className="rounded bg-blue-50 px-2.5 py-1 font-semibold text-blue-700 hover:bg-blue-100"
                          >
                            Shkarko
                          </button>
                          {!isArchived &&
                            selectedDetail.submission.status === 'draft' &&
                            (isTeamMember || isPrimaryTeacher || school_role === 'Admin') && (
                              <button
                                type="button"
                                onClick={() => void handleDeleteFile(f.id, f.original_filename)}
                                className="rounded border border-red-200 bg-red-50 px-2.5 py-1 font-medium text-red-700 hover:bg-red-100"
                              >
                                Hiq skedarin
                              </button>
                            )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                {versionTarget && targetDraftSubmissionId && (
                  <form
                    onSubmit={(e) => void handleUploadNewVersion(e, targetDraftSubmissionId)}
                    className="mt-3 space-y-2 rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-emerald-900">
                        Ngarko version të ri për: {versionTarget.filename}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setVersionTarget(null);
                          setVersionFile(null);
                        }}
                        className="text-slate-500 hover:text-slate-800"
                      >
                        Anulo
                      </button>
                    </div>
                    <p className="text-[11px] text-emerald-800">
                      Ky skedar do të ruhet me të njëjtin dokument logjik (logical_file_key) dhe do të rrisë automatikisht numrin e versionit në MinIO.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="file"
                        required
                        onChange={(e) => setVersionFile(e.target.files?.[0] ?? null)}
                        className="text-xs text-slate-700"
                      />
                      <button
                        type="submit"
                        disabled={!versionFile || versionUploading}
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        {versionUploading
                          ? `Duke ngarkuar ${versionProgress}%...`
                          : 'Ruaj versionin e ri'}
                      </button>
                    </div>
                    {versionUploading && (
                      <div className="h-2 w-full overflow-hidden rounded-full bg-emerald-200">
                        <div
                          className="h-full bg-emerald-600 transition-all"
                          style={{ width: `${versionProgress}%` }}
                        />
                      </div>
                    )}
                  </form>
                )}

                {fileVersions && (
                  <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                      <span>Historia e versioneve në MinIO</span>
                      <button
                        type="button"
                        onClick={() => setFileVersions(null)}
                        className="text-slate-500 hover:text-slate-800"
                      >
                        Mbyll
                      </button>
                    </div>
                    <ul className="mt-2 space-y-1.5 text-xs">
                      {fileVersions.versions.map((v) => (
                        <li key={v.id} className="flex items-center justify-between">
                          <span>
                            v{v.version_seq} — {v.original_filename} ({formatBytes(v.size_bytes)}) ·{' '}
                            {formatDateTime(v.created_at)}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleDownloadFile(v.id, v.storage_version_id)}
                            className="text-blue-600 hover:underline"
                          >
                            Shkarko
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {!isArchived &&
                  isTeamMember &&
                  selectedDetail.submission.status === 'draft' && (
                    <form onSubmit={handleUploadToSubmission} className="mt-4 space-y-2 border-t border-slate-100 pt-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="file"
                          onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
                          className="text-xs text-slate-700"
                        />
                        <button
                          type="submit"
                          disabled={!uploadFile || uploading}
                          className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                        >
                          {uploading ? `Duke ngarkuar ${progress}%...` : 'Ngarko skedarin'}
                        </button>
                      </div>
                      {uploading && (
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                          <div
                            className="h-full bg-blue-600 transition-all"
                            style={{ width: `${progress}%` }}
                          />
                        </div>
                      )}
                    </form>
                  )}
              </div>

              {/* Evaluations */}
              <div className="border-t border-slate-100 pt-4">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Vlerësimet
                </h4>
                {selectedDetail.evaluations.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">Nuk ka ende vlerësim për këtë version.</p>
                ) : (
                  <ul className="mt-2 space-y-3">
                    {selectedDetail.evaluations.map((ev) => (
                      <li key={ev.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">
                            {ev.evaluator?.full_name ?? 'Vlerësues'}
                          </span>
                          <Badge className={SUBMISSION_STATUS_CLASS[ev.decision]}>
                            {SUBMISSION_STATUS_LABEL[ev.decision]}
                          </Badge>
                        </div>
                        <p className="mt-1 text-xs text-slate-700">{ev.feedback_text}</p>
                        <div className="mt-1.5 text-[11px] text-slate-500">
                          {ev.score !== null && `Pikë: ${ev.score}${ev.max_score ? ` / ${ev.max_score}` : ''} · `}
                          {ev.level && `Niveli: ${ev.level} · `}
                          {formatDateTime(ev.created_at)}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                {!isArchived && canEvaluate && selectedDetail.submission.status !== 'draft' && (
                  <form onSubmit={handleEvaluate} className="mt-4 space-y-3 rounded-lg border border-blue-100 bg-blue-50/60 p-4">
                    <div className="text-xs font-semibold text-slate-900">
                      {canEvaluateFinal
                        ? 'Vlerëso këtë dorëzim'
                        : 'Komento ose kthe për rishikim (Mësues Mentor)'}
                    </div>
                    {!canEvaluateFinal && (
                      <p className="rounded border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-[11px] text-indigo-900">
                        Si <strong>Mësues Mentor</strong> mund të jepni vetëm komente dhe vendimin{' '}
                        <strong>Kërkon rishikim</strong>. Vendimet përfundimtare (I miratuar / I vlerësuar) dhe pikët/nota jepen vetëm nga Mësuesi Primar ose Admin.
                      </p>
                    )}
                    <div className={`grid grid-cols-1 gap-2 ${canEvaluateFinal ? 'sm:grid-cols-3' : ''}`}>
                      <select
                        value={canEvaluateFinal ? evalDecision : 'needs_revision'}
                        disabled={!canEvaluateFinal}
                        onChange={(e) =>
                          setEvalDecision(e.target.value as 'needs_revision' | 'approved' | 'evaluated')
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs disabled:bg-slate-100 disabled:text-slate-600"
                      >
                        <option value="needs_revision">Kërkon rishikim (Needs_Revision)</option>
                        {canEvaluateFinal && (
                          <>
                            <option value="evaluated">I vlerësuar (Evaluated)</option>
                            <option value="approved">I miratuar (Approved)</option>
                          </>
                        )}
                      </select>
                      {canEvaluateFinal && (
                        <>
                          <input
                            type="number"
                            step="0.5"
                            min={0}
                            value={evalScore}
                            onChange={(e) => setEvalScore(e.target.value)}
                            placeholder="Pikët (opsionale)"
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                          <input
                            type="number"
                            min={1}
                            value={evalMaxScore}
                            onChange={(e) => setEvalMaxScore(e.target.value)}
                            placeholder="Max pikë"
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                        </>
                      )}
                    </div>
                    {canEvaluateFinal && (
                      <input
                        value={evalLevel}
                        onChange={(e) => setEvalLevel(e.target.value)}
                        placeholder="Niveli (p.sh. Shkëlqyeshëm / Shumë mirë)"
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                    )}
                    <textarea
                      required
                      rows={3}
                      value={evalFeedback}
                      onChange={(e) => setEvalFeedback(e.target.value)}
                      placeholder="Shkruani komentin/feedback-un për ekipin..."
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      {canEvaluateFinal ? 'Ruaj vlerësimin' : 'Dërgo komentin / Kthe për rishikim'}
                    </button>
                  </form>
                )}
              </div>
            </section>
          )}

          {/* Lidhje e shpejte drejt Flete-Porosive dhe Rezervimit te Pajisjeve per projektet Hard/Legendary */}
          {(project.project_tier === 'hard' || project.project_tier === 'legendary') && (
            <section className="rounded-xl border border-amber-200 bg-amber-50/50 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-amber-950">
                    Baza materiale &amp; Pajisjet e laboratorit
                  </h2>
                  <p className="mt-0.5 text-xs text-amber-900">
                    Për projektet <strong>{project.project_tier}</strong> mund të hartoni Fletë-Porosi për blerje ose të rezervoni pajisjet teknike të klubit (CNC, Printer 3D, PC).
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link
                    href={`/clubs/${project.club_id}?tab=purchase_orders&project_id=${project.id}`}
                    className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                  >
                    Fletë-Porositë e projektit
                  </Link>
                  <Link
                    href={`/clubs/${project.club_id}?tab=equipment`}
                    className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-50"
                  >
                    Rezervo pajisje
                  </Link>
                </div>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
