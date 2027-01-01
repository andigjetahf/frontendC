'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/components/auth-provider';
import { Badge } from '@/components/badge';
import { ClubEquipmentTab } from '@/components/club-tabs/equipment-tab';
import { ClubMaterialsTab } from '@/components/club-tabs/materials-tab';
import { ClubMembersTab } from '@/components/club-tabs/members-tab';
import { ClubProjectsTab } from '@/components/club-tabs/projects-tab';
import { ClubPurchaseOrdersTab } from '@/components/club-tabs/purchase-orders-tab';
import { ClubReportsTab } from '@/components/club-tabs/reports-tab';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import {
  CLUB_REPORT_STATUS_LABEL,
  CLUB_STATUS_CLASS,
  CLUB_STATUS_LABEL,
  ENROLLMENT_MODE_LABEL,
  LEVEL_REQUEST_STATUS_CLASS,
  LEVEL_REQUEST_STATUS_LABEL,
  STUDENT_LEVEL_CLASS,
  STUDENT_LEVEL_LABEL,
} from '@/lib/format';
import type {
  AcademicYear,
  ClubItem,
  ClubMember,
  ClubPermissionsMap,
  ClubPermissionsResponse,
  DepartmentItem,
  DepartmentsListResponse,
  EnrollmentMode,
  MemberRole,
  StudentLevelResponse,
} from '@/lib/types';

type TabKey = 'materials' | 'projects' | 'equipment' | 'purchase_orders' | 'reports' | 'members';

export default function ClubDetailPage() {
  const { clubId } = useParams<{ clubId: string }>();
  const router = useRouter();
  const { user, school_role } = useAuth();
  const [club, setClub] = useState<ClubItem | null>(null);
  const [myClubRole, setMyClubRole] = useState<MemberRole | null>(null);
  const [permissions, setPermissions] = useState<Partial<ClubPermissionsMap>>({});
  const [permissionsError, setPermissionsError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabKey>('materials');
  const [initialPoProjectId, setInitialPoProjectId] = useState<string | undefined>(undefined);

  // Mbështet hapjen direkte te tab-it nga query params (?tab=purchase_orders&project_id=...)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const reqTab = params.get('tab');
    const reqProj = params.get('project_id');
    if (
      reqTab === 'materials' ||
      reqTab === 'projects' ||
      reqTab === 'equipment' ||
      reqTab === 'purchase_orders' ||
      reqTab === 'reports' ||
      reqTab === 'members'
    ) {
      setTab(reqTab);
    }
    if (reqProj) {
      setInitialPoProjectId(reqProj);
    }
  }, []);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );
  const [reviewNote, setReviewNote] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  // Gjendja e modalit/formularit "Ndrysho klubin" (PATCH /api/v1/clubs/:clubId)
  const [showEditClub, setShowEditClub] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editDepartmentId, setEditDepartmentId] = useState('');
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [editEnrollmentMode, setEditEnrollmentMode] = useState<EnrollmentMode>('approval');
  const [editMaxMembers, setEditMaxMembers] = useState('');

  // Gjendja e bartjes se klubit (Rollover) ne nje vit shkollor 'planned'
  const [plannedYears, setPlannedYears] = useState<AcademicYear[]>([]);
  const [showRollover, setShowRollover] = useState(false);
  const [rolloverYearId, setRolloverYearId] = useState('');
  const [rolloverNote, setRolloverNote] = useState('');

  // Niveli Gamification i nxenesit + Formulari i motivimit Medium -> Hard
  const [myLevel, setMyLevel] = useState<StudentLevelResponse | null>(null);
  const [showMotivationForm, setShowMotivationForm] = useState(false);
  const [motivationText, setMotivationText] = useState('');
  const [achievementsSummary, setAchievementsSummary] = useState('');
  const [goalsForHard, setGoalsForHard] = useState('');
  const [evidenceProjectId, setEvidenceProjectId] = useState('');

  const loadClub = useCallback(async () => {
    if (!clubId) return;
    setLoading(true);
    setError(null);
    try {
      // Ngarko detajet e klubit dhe lejet reale efektive nga routeC (pa fshehur gabimet e /my-permissions)
      const [res, permOutcome] = await Promise.all([
        apiRequest<{ club: ClubItem }>(`/clubs/${clubId}`),
        apiRequest<ClubPermissionsResponse>(`/clubs/${clubId}/my-permissions`).then(
          (data) => ({ ok: true as const, data }),
          (err: unknown) => ({
            ok: false as const,
            message:
              err instanceof ApiClientError
                ? err.message
                : 'Nuk u arrit leximi i lejeve tuaja në këtë klub.',
          }),
        ),
      ]);
      setClub(res.club);
      if (permOutcome.ok) {
        setPermissions(permOutcome.data.permissions ?? {});
        setPermissionsError(null);
      } else {
        // Fail-closed: mos shfaq butona menaxhimi, por informo qarte perdoruesin
        setPermissions({});
        setPermissionsError(permOutcome.message);
      }

      if (user) {
        const [mRes, yRes, dRes] = await Promise.all([
          apiRequest<{ members: ClubMember[] }>(`/clubs/${clubId}/members`).catch(() => ({
            members: [] as ClubMember[],
          })),
          apiRequest<{ items: AcademicYear[] }>('/academic-years').catch(() => ({
            items: [] as AcademicYear[],
          })),
          school_role === 'Admin'
            ? apiRequest<DepartmentsListResponse>('/departments').catch(() => ({
                items: [] as DepartmentItem[],
              }))
            : Promise.resolve({ items: [] as DepartmentItem[] }),
        ]);
        setDepartments(dRes.items);
        const self = mRes.members.find((m) => m.user_id === user.id);
        setMyClubRole(self?.member_role ?? null);
        // Ngarko nivelin aktual & checklist-in Easy->Medium per nxenesit anetare
        if (school_role === 'Nxenes' && self) {
          const lvl = await apiRequest<StudentLevelResponse>(
            `/clubs/${clubId}/my-level`,
          ).catch(() => null);
          setMyLevel(lvl);
          if (lvl?.completed_medium_projects?.length) {
            setEvidenceProjectId((prev) => prev || lvl.completed_medium_projects[0].id);
          }
        } else {
          setMyLevel(null);
        }
        const planned = yRes.items.filter(
          (y) => y.status === 'planned' && y.id !== res.club.academic_year_id,
        );
        setPlannedYears(planned);
        if (planned.length > 0) {
          setRolloverYearId((prev) => prev || planned[0].id);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Klubi nuk u gjet.');
    } finally {
      setLoading(false);
    }
  // Shto school_role ne dependency array qe loadClub te mos perdore vlere te vjeter gjate role switch
  }, [clubId, user, school_role]);

  useEffect(() => {
    void loadClub();
  }, [loadClub]);

  // Dergon ose ridergon klubin draft/rejected per miratim te Shefi i Departamentit
  async function handleSubmitForApproval() {
    if (!club) return;
    setActionFeedback(null);
    setActionBusy(true);
    try {
      await apiRequest(`/clubs/${club.id}/submit-for-approval`, { method: 'POST' });
      setActionFeedback({
        type: 'ok',
        text: 'Klubi u dërgua me sukses te Shefi i Departamentit për miratim.',
      });
      await loadClub();
    } catch (err) {
      setActionFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi dërgimi për miratim.',
      });
    } finally {
      setActionBusy(false);
    }
  }

  // Aprovimi ose kthimi per rishikim direkt nga pamja e detajuar e klubit
  async function handleReview(decision: 'approved' | 'rejected') {
    if (!club) return;
    if (decision === 'rejected' && !reviewNote.trim()) {
      setActionFeedback({
        type: 'err',
        text: 'Shkruani komentin e rishikimit përpara se ta ktheni klubin.',
      });
      return;
    }
    setActionFeedback(null);
    setActionBusy(true);
    try {
      await apiRequest(`/clubs/${club.id}/review`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          ...(reviewNote.trim() ? { review_note: reviewNote.trim() } : {}),
        }),
      });
      setReviewNote('');
      setActionFeedback({
        type: 'ok',
        text:
          decision === 'approved'
            ? 'Klubi u aprovua dhe tani është aktiv për nxënësit.'
            : 'Klubi u kthye për rishikim me komentin tuaj.',
      });
      await loadClub();
    } catch (err) {
      setActionFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi shqyrtimi i klubit.',
      });
    } finally {
      setActionBusy(false);
    }
  }

  // Pergatit formularin e editimit me vlerat aktuale te klubit
  function openEditClub() {
    if (!club) return;
    setEditName(club.name);
    setEditDesc(club.description ?? '');
    setEditCategory(club.category);
    setEditDepartmentId(club.department_id);
    setEditEnrollmentMode(club.enrollment_mode);
    setEditMaxMembers(club.max_members !== null ? String(club.max_members) : '');
    setShowEditClub(true);
    setActionFeedback(null);
  }

  // Ruan ndryshimet e klubit (PATCH /api/v1/clubs/:clubId)
  async function handleUpdateClub(e: React.FormEvent) {
    e.preventDefault();
    if (!club) return;
    setActionFeedback(null);
    setActionBusy(true);
    try {
      await apiRequest(`/clubs/${club.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editName.trim(),
          description: editDesc.trim(),
          category: editCategory.trim(),
          // Vetem Admin lejohet te ndryshoje departamentin e nje klubi ekzistues
          ...(school_role === 'Admin' && editDepartmentId && editDepartmentId !== club.department_id
            ? { department_id: editDepartmentId }
            : {}),
          enrollment_mode: editEnrollmentMode,
          max_members: editMaxMembers.trim() ? Number(editMaxMembers) : null,
        }),
      });
      setShowEditClub(false);
      setActionFeedback({
        type: 'ok',
        text:
          club.status === 'rejected'
            ? 'Klubi u përditësua. Tani mund ta ridërgoni për miratim.'
            : 'Ndryshimet e klubit u ruajtën.',
      });
      await loadClub();
    } catch (err) {
      setActionFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi përditësimi i klubit.',
      });
    } finally {
      setActionBusy(false);
    }
  }

  // Bart klubin ekzistues ne vitin e ri shkollor 'planned' (POST /api/v1/clubs/:clubId/rollover)
  async function handleRolloverClub(e: React.FormEvent) {
    e.preventDefault();
    if (!club || !rolloverYearId) return;
    setActionFeedback(null);
    setActionBusy(true);
    try {
      const res = await apiRequest<{
        club: ClubItem;
        copied: { staff: number; modules: number; materials: number; file_refs: number };
      }>(`/clubs/${club.id}/rollover`, {
        method: 'POST',
        body: JSON.stringify({
          target_academic_year_id: rolloverYearId,
          rollover_note: rolloverNote.trim(),
        }),
      });
      setShowRollover(false);
      setRolloverNote('');
      router.push(`/clubs/${res.club.id}`);
    } catch (err) {
      setActionFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi bartja e klubit në vitin e ri.',
      });
      setActionBusy(false);
    }
  }

  // Dergon formularin e kerkeses dhe motivimit Medium -> Hard
  async function handleSubmitMotivation(e: React.FormEvent) {
    e.preventDefault();
    if (!club) return;
    setActionFeedback(null);
    setActionBusy(true);
    try {
      await apiRequest(`/clubs/${club.id}/level-requests`, {
        method: 'POST',
        body: JSON.stringify({
          motivation_text: motivationText.trim(),
          achievements_summary: achievementsSummary.trim(),
          goals_for_hard: goalsForHard.trim(),
          ...(evidenceProjectId ? { evidence_project_id: evidenceProjectId } : {}),
        }),
      });
      setShowMotivationForm(false);
      setMotivationText('');
      setAchievementsSummary('');
      setGoalsForHard('');
      setActionFeedback({
        type: 'ok',
        text: 'Kërkesa e motivimit Medium → Hard u dërgua te Mësuesi Primar.',
      });
      await loadClub();
    } catch (err) {
      setActionFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi dërgimi i kërkesës.',
      });
    } finally {
      setActionBusy(false);
    }
  }

  // Anulon kerkesen pending Medium -> Hard te vete nxenesit (POST /level-requests/:requestId/cancel)
  async function handleCancelLevelRequest(requestId: string) {
    if (
      !window.confirm(
        'Jeni i sigurt që dëshironi të anuloni kërkesën tuaj të motivimit Medium → Hard?',
      )
    ) {
      return;
    }
    setActionFeedback(null);
    setActionBusy(true);
    try {
      await apiRequest(`/level-requests/${requestId}/cancel`, { method: 'POST' });
      setActionFeedback({
        type: 'ok',
        text: 'Kërkesa e motivimit Medium → Hard u anulua.',
      });
      await loadClub();
    } catch (err) {
      setActionFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi anulimi i kërkesës.',
      });
    } finally {
      setActionBusy(false);
    }
  }

  // Fshirje fizike e klubit (vetem pa historik ose para aprovimit) + ridrejtim te /clubs
  async function handleDeleteClub() {
    if (!club) return;
    if (
      !window.confirm(
        `Jeni i sigurt që dëshironi të fshini klubin "${club.name}"? Kjo fshin përgjithmonë klubin nëse nuk ka aktivitet/dorëzime.`,
      )
    ) {
      return;
    }
    setActionFeedback(null);
    setActionBusy(true);
    try {
      await apiRequest(`/clubs/${club.id}`, { method: 'DELETE' });
      router.push('/clubs');
    } catch (err) {
      setActionFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi fshirja e klubit.',
      });
      setActionBusy(false);
    }
  }

  if (loading) {
    return <div className="py-8 text-sm text-slate-500">Duke ngarkuar klubin...</div>;
  }

  if (error || !club) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        {error ?? 'Klubi nuk u gjet.'}{' '}
        <Link href="/clubs" className="underline">
          Kthehu te klubet
        </Link>
      </div>
    );
  }

  const isArchived = club.status === 'archived';
  const isPendingApproval = club.status === 'pending_approval';
  const isRejected = club.status === 'rejected';
  const isPrimaryTeacher =
    myClubRole === 'primary_teacher' || club.created_by === user?.id;
  // Leje granulare reale nga routeC (koordinatori sheh vetem veprimet me override allow)
  const canManageModules = Boolean(permissions['module.manage']);
  const canUploadMaterial = Boolean(permissions['material.upload']);
  const canPublishMaterial = Boolean(permissions['material.publish']);
  const canApproveMaterial = Boolean(permissions['material.approve']);
  const canDeleteMaterial = Boolean(permissions['material.delete']);
  const canApproveRequests = Boolean(permissions['member.approve']);
  const canManageMembers = Boolean(permissions['member.manage']);
  const canAssignCoordinator = Boolean(permissions['coordinator.assign']);
  const canArchiveClub = Boolean(permissions['club.manage']);
  const canApproveClub = Boolean(permissions['club.approve']);
  const canRolloverClub =
    Boolean(permissions['club.rollover']) &&
    (club.status === 'active' || club.status === 'archived') &&
    plannedYears.length > 0;
  const canManageEquipment = Boolean(permissions['equipment.manage']);
  const canUpdateEquipmentStatus = Boolean(permissions['equipment.update_status']);
  const canReserveEquipment = Boolean(permissions['equipment.reserve']);
  const canReviewReservations = Boolean(permissions['equipment.reservation_review']);
  const canReturnReservations = Boolean(permissions['equipment.reservation_return']);
  const canCreatePurchaseOrder = Boolean(permissions['purchase_order.create']);
  const canVerifyPurchaseOrder = Boolean(permissions['purchase_order.verify']);
  const canDeptApprovePurchaseOrder = Boolean(permissions['purchase_order.dept_approve']);
  const canOrderPurchaseOrder = Boolean(permissions['purchase_order.order']);
  const canConfirmPurchaseOrderDelivery = Boolean(permissions['purchase_order.confirm_delivery']);
  const canManageQuizzes = Boolean(permissions['club_quiz.manage']);
  const canDraftQuizzes = Boolean(permissions['club_quiz.draft']);
  const canPromoteLevel = Boolean(permissions['level.promote']);
  const canReadLevels = Boolean(permissions['level.read_all']);
  const canDraftReport = Boolean(permissions['club_report.draft']);
  const canSubmitReport = Boolean(permissions['club_report.submit']);
  const canReviewReport = Boolean(permissions['club_report.review']);
  const isOversightRole =
    school_role === 'Admin' ||
    school_role === 'Drejtoria' ||
    school_role === 'Zyra_Mesimore' ||
    school_role === 'Shef_Departamenti';
  const canViewReportsTab = canDraftReport || canSubmitReport || canReviewReport || isOversightRole;
  const canDeleteClub =
    !isArchived &&
    canArchiveClub &&
    (school_role === 'Admin' || club.status !== 'active');
  // Krijimi i projektit lejohet vetem kur klubi eshte aktiv (perputhje me backend #37A)
  const canCreateProject =
    club.status === 'active' && (school_role === 'Admin' || myClubRole !== null);

  return (
    <div className="space-y-6">
      {actionFeedback && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            actionFeedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          {actionFeedback.text}
        </div>
      )}

      {/* Paralajmerim i qarte nese leximi i lejeve efektive (/my-permissions) deshton */}
      {permissionsError && (
        <div
          role="alert"
          className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          Nuk u arrit verifikimi i lejeve tuaja për këtë klub ({permissionsError}). Veprimet e menaxhimit janë të kufizuara përkohësisht derisa të rifreskoni faqen.
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <Link href="/clubs" className="text-xs font-medium text-blue-600 hover:underline">
              ← Të gjitha klubet
            </Link>
            <h1 className="mt-2 text-2xl font-semibold text-slate-900">{club.name}</h1>
            <p className="mt-1 text-sm text-slate-600">{club.description || 'Pa përshkrim.'}</p>
            {club.department_limits && (
              <div className="mt-2 text-xs text-slate-500">
                Kufijtë e departamentit{club.department_name ? ` (${club.department_name})` : ''}:{' '}
                max <strong>{club.department_limits.max_clubs_per_student}</strong> klube/nxënës · max{' '}
                <strong>{club.department_limits.max_projects_per_student}</strong> projekte aktive/nxënës · ekipe{' '}
                <strong>
                  {club.department_limits.default_team_min}–{club.department_limits.default_team_max}
                </strong>{' '}
                (Medium/Hard)
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge className={CLUB_STATUS_CLASS[club.status]}>
              {CLUB_STATUS_LABEL[club.status]}
            </Badge>
            {club.department_name && (
              <Badge className="bg-indigo-50 text-indigo-800">{club.department_name}</Badge>
            )}
            <Badge className="bg-blue-50 text-blue-700">{club.category}</Badge>
            <Badge className="bg-slate-100 text-slate-600">
              {ENROLLMENT_MODE_LABEL[club.enrollment_mode]}
            </Badge>
            {club.is_rollover && (
              <Badge className="bg-violet-100 text-violet-800">Bartur</Badge>
            )}
            {canRolloverClub && (
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => setShowRollover((v) => !v)}
                className="rounded-lg border border-violet-300 bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-800 hover:bg-violet-100 disabled:opacity-60"
              >
                {showRollover ? 'Mbyll bartjen' : 'Barte në vitin e ri'}
              </button>
            )}
            {!isArchived && canArchiveClub && (
              <button
                type="button"
                disabled={actionBusy}
                onClick={openEditClub}
                className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                Ndrysho klubin
              </button>
            )}
            {canDeleteClub && (
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => void handleDeleteClub()}
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-1 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-60"
              >
                Fshi klubin
              </button>
            )}
          </div>
        </div>

        {/* Formular editimi i klubit (emri, pershkrimi, kategoria, regjistrimi, max_members) */}
        {showEditClub && !isArchived && canArchiveClub && (
          <form
            onSubmit={handleUpdateClub}
            className="mt-4 grid grid-cols-1 gap-3 rounded-lg border border-blue-200 bg-blue-50/50 p-4 sm:grid-cols-2"
          >
            <div className="sm:col-span-2 text-xs font-semibold text-blue-900">
              Përditëso të dhënat e klubit
            </div>
            <input
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              placeholder="Emri i klubit"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            />
            <input
              required
              value={editCategory}
              onChange={(e) => setEditCategory(e.target.value)}
              placeholder="Kategoria (p.sh. teknologji)"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            />
            {school_role === 'Admin' && departments.length > 0 && (
              <select
                value={editDepartmentId}
                onChange={(e) => setEditDepartmentId(e.target.value)}
                className="sm:col-span-2 rounded-lg border border-indigo-300 bg-white px-3 py-2 text-sm"
                aria-label="Departamenti i klubit (vetëm Admin)"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    Departamenti: {d.name}
                  </option>
                ))}
              </select>
            )}
            <select
              value={editEnrollmentMode}
              onChange={(e) => setEditEnrollmentMode(e.target.value as EnrollmentMode)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="approval">Me miratim</option>
              <option value="open">Hapur (vetëregjistrim)</option>
              <option value="closed">Mbyllur</option>
            </select>
            <input
              type="number"
              min={1}
              value={editMaxMembers}
              onChange={(e) => setEditMaxMembers(e.target.value)}
              placeholder="Max nxënës (bosh = pa kufi)"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            />
            <textarea
              rows={2}
              value={editDesc}
              onChange={(e) => setEditDesc(e.target.value)}
              placeholder="Përshkrimi i klubit..."
              className="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            />
            <div className="sm:col-span-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowEditClub(false)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Anulo
              </button>
              <button
                type="submit"
                disabled={actionBusy}
                className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {actionBusy ? 'Duke ruajtur...' : 'Ruaj ndryshimet'}
              </button>
            </div>
          </form>
        )}

        {/* Formular per bartjen e klubit ne vitin e ri shkollor (planned) */}
        {showRollover && canRolloverClub && (
          <form
            onSubmit={handleRolloverClub}
            className="mt-4 grid grid-cols-1 gap-3 rounded-lg border border-violet-200 bg-violet-50/60 p-4 sm:grid-cols-2"
          >
            <div className="sm:col-span-2 text-xs text-violet-950">
              <strong>Bartja e klubit në vitin e ri:</strong> kopjon stafin (Mësues Primar &amp; Mentorët),
              modulet dhe materialet didaktike (pa nxënësit). Klubi i ri nis si{' '}
              <strong>Në pritje miratimi</strong> me draft të Raportit të Fillimit të Vitit.
            </div>
            <select
              required
              value={rolloverYearId}
              onChange={(e) => setRolloverYearId(e.target.value)}
              className="rounded-lg border border-violet-300 bg-white px-3 py-2 text-sm"
            >
              {plannedYears.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.code} (I planifikuar)
                </option>
              ))}
            </select>
            <input
              value={rolloverNote}
              onChange={(e) => setRolloverNote(e.target.value)}
              placeholder="Shënim për vitin e ri / përmbledhje e shkurtër..."
              className="rounded-lg border border-violet-300 bg-white px-3 py-2 text-sm"
            />
            <div className="sm:col-span-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowRollover(false)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700"
              >
                Anulo
              </button>
              <button
                type="submit"
                disabled={actionBusy}
                className="rounded-lg bg-violet-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-60"
              >
                {actionBusy ? 'Duke bartur...' : 'Konfirmo bartjen'}
              </button>
            </div>
          </form>
        )}

        {/* Baner udhezues per klubet e bartura qe presin Raportin e Fillimit te Vitit */}
        {club.is_rollover && club.start_of_year_report_status !== 'approved' && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-violet-200 bg-violet-50 px-4 py-3 text-xs text-violet-950">
            <div>
              <div className="font-semibold">
                Klub i bartur nga viti i kaluar — Raporti i Fillimit të Vitit:{' '}
                {club.start_of_year_report_status
                  ? CLUB_REPORT_STATUS_LABEL[club.start_of_year_report_status]
                  : 'Ende i padorëzuar'}
              </div>
              <p className="mt-0.5 text-violet-800">
                Përpara se Shefi i Departamentit të aprovojë riaktivizimin e klubit, plotësoni dhe dorëzoni Raportin e Fillimit të Vitit te tab-i <strong>Raportet</strong>.
              </p>
            </div>
            {canViewReportsTab && (
              <button
                type="button"
                onClick={() => setTab('reports')}
                className="rounded-lg bg-violet-600 px-3 py-1.5 font-semibold text-white hover:bg-violet-700"
              >
                Hap tab-in Raportet
              </button>
            )}
          </div>
        )}

        {/* Baner per statusin Draft me buton "Dërgo për miratim" */}
        {club.status === 'draft' && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700">
            <span>
              Ky klub është ende <strong>Draft</strong> dhe nuk është i dukshëm për nxënësit.
            </span>
            {(isPrimaryTeacher || school_role === 'Admin') && (
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => void handleSubmitForApproval()}
                className="rounded-lg bg-blue-600 px-3 py-1.5 font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                Dërgo për miratim
              </button>
            )}
          </div>
        )}

        {/* Baner dhe panel shqyrtimi per statusin pending_approval */}
        {isPendingApproval && (
          <div className="mt-4 space-y-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
            <div className="font-semibold">
              Ky klub është në pritje të miratimit nga Shefi i Departamentit.
            </div>
            {canApproveClub && (
              <div className="space-y-2 border-t border-amber-200 pt-3">
                <textarea
                  rows={2}
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value)}
                  placeholder="Shënim miratimi (opsional) ose arsyeja e kthimit për rishikim (e detyrueshme)..."
                  className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs text-slate-800"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => void handleReview('approved')}
                    className="rounded-lg bg-emerald-600 px-3.5 py-1.5 font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                  >
                    Aprovo klubin
                  </button>
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => void handleReview('rejected')}
                    className="rounded-lg border border-red-300 bg-white px-3.5 py-1.5 font-medium text-red-700 hover:bg-red-50 disabled:opacity-60"
                  >
                    Refuzo / Kthe me koment
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Baner per statusin rejected me komentin e Shefit te Departamentit */}
        {isRejected && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900">
            <div className="space-y-1">
              <div className="font-semibold">
                Ky klub u kthye për rishikim nga Shefi i Departamentit.
              </div>
              {club.review_note && <div>Komenti: {club.review_note}</div>}
            </div>
            {(isPrimaryTeacher || school_role === 'Admin') && (
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => void handleSubmitForApproval()}
                className="rounded-lg bg-blue-600 px-3 py-1.5 font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                Ridërgo për miratim
              </button>
            )}
          </div>
        )}

        {/* Karta e Nivelit te Nxenesit (Easy -> Medium -> Hard -> Legendary) */}
        {school_role === 'Nxenes' && myLevel && (
          <div className="mt-4 space-y-3 rounded-lg border border-indigo-200 bg-indigo-50/50 p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-indigo-950">Niveli juaj në këtë klub:</span>
                <Badge className={STUDENT_LEVEL_CLASS[myLevel.current_level]}>
                  {STUDENT_LEVEL_LABEL[myLevel.current_level]}
                </Badge>
              </div>
              {myLevel.current_level === 'medium' &&
                !isArchived &&
                myLevel.latest_request?.status !== 'pending' && (
                  <button
                    type="button"
                    onClick={() => setShowMotivationForm((v) => !v)}
                    className="rounded-lg bg-amber-600 px-3 py-1.5 font-semibold text-white hover:bg-amber-700"
                  >
                    {showMotivationForm ? 'Mbyll formularin' : 'Kërko kalimin në Hard (Viti 3)'}
                  </button>
                )}
            </div>

            {myLevel.current_level === 'easy' && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
                <div className="rounded border border-slate-200 bg-white p-2">
                  <div className="text-[11px] text-slate-500">Bazat e Shkollës</div>
                  <div className="font-semibold text-slate-900">
                    {myLevel.readiness.school_required_materials_completed} /{' '}
                    {myLevel.readiness.school_required_materials_total}
                  </div>
                </div>
                <div className="rounded border border-slate-200 bg-white p-2">
                  <div className="text-[11px] text-slate-500">Materialet e Klubit</div>
                  <div className="font-semibold text-slate-900">
                    {myLevel.readiness.club_required_materials_completed} /{' '}
                    {myLevel.readiness.club_required_materials_total}
                  </div>
                </div>
                <div className="rounded border border-slate-200 bg-white p-2">
                  <div className="text-[11px] text-slate-500">Testet e Shkollës</div>
                  <div className="font-semibold text-slate-900">
                    {myLevel.readiness.school_required_quizzes_passed} /{' '}
                    {myLevel.readiness.school_required_quizzes_total}
                  </div>
                </div>
                <div className="rounded border border-slate-200 bg-white p-2">
                  <div className="text-[11px] text-slate-500">Testet e Klubit</div>
                  <div className="font-semibold text-slate-900">
                    {myLevel.readiness.club_required_quizzes_passed} /{' '}
                    {myLevel.readiness.club_required_quizzes_total}
                  </div>
                </div>
                <div className="rounded border border-slate-200 bg-white p-2">
                  <div className="text-[11px] text-slate-500">Min. 1 Kuiz Easy kaluar</div>
                  <div className="font-semibold text-slate-900">
                    {myLevel.readiness.total_passed_easy_quizzes >= 1 ? 'Po ✓' : 'Ende jo'}
                  </div>
                </div>
              </div>
            )}

            {myLevel.latest_request && myLevel.current_level === 'medium' && (
              <div className="flex flex-wrap items-center gap-2 text-slate-700">
                <span>Kërkesa e fundit Medium → Hard:</span>
                <Badge className={LEVEL_REQUEST_STATUS_CLASS[myLevel.latest_request.status]}>
                  {LEVEL_REQUEST_STATUS_LABEL[myLevel.latest_request.status]}
                </Badge>
                {myLevel.latest_request.review_note && (
                  <span>· Koment: {myLevel.latest_request.review_note}</span>
                )}
                {!isArchived && myLevel.latest_request.status === 'pending' && (
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => void handleCancelLevelRequest(myLevel.latest_request!.id)}
                    className="rounded border border-red-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-red-700 hover:bg-red-50 disabled:opacity-60"
                  >
                    Anulo kërkesën
                  </button>
                )}
              </div>
            )}

            {showMotivationForm && myLevel.current_level === 'medium' && (
              <form
                onSubmit={handleSubmitMotivation}
                className="space-y-2.5 rounded-lg border border-amber-200 bg-white p-3.5"
              >
                <div className="font-semibold text-slate-900">
                  Formulari i Kërkesës &amp; Motivimit (Medium → Hard)
                </div>
                {myLevel.completed_medium_projects.length === 0 ? (
                  <p className="text-red-700">
                    Për të dërguar kërkesën, duhet të keni të paktën 1 projekt të nivelit Medium të aprovuar ose të vlerësuar.
                  </p>
                ) : (
                  <>
                    <select
                      required
                      value={evidenceProjectId}
                      onChange={(e) => setEvidenceProjectId(e.target.value)}
                      className="w-full rounded border border-slate-300 px-3 py-1.5"
                    >
                      {myLevel.completed_medium_projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          Projekti dëshmi: {p.title} ({p.current_status})
                        </option>
                      ))}
                    </select>
                    <textarea
                      required
                      minLength={20}
                      rows={2}
                      value={motivationText}
                      onChange={(e) => setMotivationText(e.target.value)}
                      placeholder="Pse jeni i motivuar të kaloni në projektet shkollore Hard? (min. 20 karaktere)"
                      className="w-full rounded border border-slate-300 px-3 py-1.5"
                    />
                    <textarea
                      required
                      minLength={10}
                      rows={2}
                      value={achievementsSummary}
                      onChange={(e) => setAchievementsSummary(e.target.value)}
                      placeholder="Çfarë keni arritur deri tani në nivelin Medium?"
                      className="w-full rounded border border-slate-300 px-3 py-1.5"
                    />
                    <textarea
                      rows={2}
                      value={goalsForHard}
                      onChange={(e) => setGoalsForHard(e.target.value)}
                      placeholder="Çfarë synoni të realizoni në Vitin 3 (Hard)?"
                      className="w-full rounded border border-slate-300 px-3 py-1.5"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowMotivationForm(false)}
                        className="rounded border border-slate-300 px-3 py-1 text-slate-700"
                      >
                        Anulo
                      </button>
                      <button
                        type="submit"
                        disabled={actionBusy}
                        className="rounded bg-amber-600 px-3.5 py-1 font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
                      >
                        Dërgo kërkesën
                      </button>
                    </div>
                  </>
                )}
              </form>
            )}
          </div>
        )}

        {isArchived && (
          <div className="mt-4 rounded-lg border border-slate-200 bg-slate-100 px-4 py-2.5 text-xs text-slate-700">
            Ky klub është i arkivuar (read-only). Nuk lejohen ndryshime, ngarkime ose dorëzime të reja.
          </div>
        )}

        <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
          {(
            [
              { key: 'materials', label: 'Kurrikula', visible: true },
              { key: 'projects', label: 'Projektet', visible: true },
              { key: 'equipment', label: 'Pajisjet', visible: true },
              { key: 'purchase_orders', label: 'Fletë-Porositë', visible: myClubRole !== null || isOversightRole },
              { key: 'reports', label: 'Raportet', visible: canViewReportsTab },
              { key: 'members', label: 'Anëtarët & Kërkesat', visible: true },
            ] as const
          )
            .filter((item) => item.visible)
            .map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                  tab === item.key
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {item.label}
              </button>
            ))}
        </div>
      </div>

      {tab === 'materials' && (
        <ClubMaterialsTab
          clubId={club.id}
          isArchived={isArchived}
          isStudent={school_role === 'Nxenes'}
          isActiveMember={myClubRole !== null}
          canManageModules={canManageModules}
          canUploadMaterial={canUploadMaterial}
          canPublishMaterial={canPublishMaterial}
          canApproveMaterial={canApproveMaterial}
          canDeleteMaterial={canDeleteMaterial}
          canManageQuizzes={canManageQuizzes}
          canDraftQuizzes={canDraftQuizzes}
          onLevelChanged={() => void loadClub()}
        />
      )}
      {tab === 'projects' && (
        <ClubProjectsTab
          clubId={club.id}
          isArchived={isArchived}
          isActiveClub={club.status === 'active'}
          canCreateProject={canCreateProject}
          myLevel={school_role === 'Nxenes' ? myLevel?.current_level : undefined}
          departmentLimits={club.department_limits}
          departmentName={club.department_name}
        />
      )}
      {tab === 'equipment' && (
        <ClubEquipmentTab
          clubId={club.id}
          currentUserId={user?.id ?? ''}
          isArchived={isArchived}
          isActiveClub={club.status === 'active'}
          isStudent={school_role === 'Nxenes'}
          canManageEquipment={canManageEquipment}
          canUpdateEquipmentStatus={canUpdateEquipmentStatus}
          canReserveEquipment={canReserveEquipment}
          canReviewReservations={canReviewReservations}
          canReturnReservations={canReturnReservations}
          canSeeArchived={canManageEquipment || isOversightRole}
        />
      )}
      {tab === 'purchase_orders' && (
        <ClubPurchaseOrdersTab
          clubId={club.id}
          currentUserId={user?.id ?? ''}
          isAdmin={school_role === 'Admin'}
          isPrimaryTeacher={myClubRole === 'primary_teacher'}
          isArchived={isArchived}
          isActiveClub={club.status === 'active'}
          isStudent={school_role === 'Nxenes'}
          canCreate={canCreatePurchaseOrder}
          canVerify={canVerifyPurchaseOrder}
          canDeptApprove={canDeptApprovePurchaseOrder}
          canOrder={canOrderPurchaseOrder}
          canConfirmDelivery={canConfirmPurchaseOrderDelivery}
          initialProjectId={initialPoProjectId}
        />
      )}
      {tab === 'reports' && canViewReportsTab && (
        <ClubReportsTab
          clubId={club.id}
          canDraftReport={canDraftReport}
          canSubmitReport={canSubmitReport}
          canReviewReport={canReviewReport}
          onReportChanged={() => void loadClub()}
        />
      )}
      {tab === 'members' && (
        <ClubMembersTab
          clubId={club.id}
          isArchived={isArchived}
          canApproveRequests={canApproveRequests}
          canManageMembers={canManageMembers}
          canAssignCoordinator={canAssignCoordinator}
          canArchiveClub={canArchiveClub}
          canReadLevels={canReadLevels}
          canPromoteLevel={canPromoteLevel}
          isAdmin={school_role === 'Admin'}
          onArchived={() => void loadClub()}
        />
      )}
    </div>
  );
}
