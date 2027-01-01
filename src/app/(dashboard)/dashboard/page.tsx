'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/components/auth-provider';
import { Badge } from '@/components/badge';
import { apiRequest } from '@/lib/api-client';
import {
  CLUB_REPORT_TYPE_LABEL,
  CLUB_STATUS_CLASS,
  CLUB_STATUS_LABEL,
  formatDateTime,
  PURCHASE_ORDER_STATUS_CLASS,
  PURCHASE_ORDER_STATUS_LABEL,
  SUBMISSION_STATUS_CLASS,
  SUBMISSION_STATUS_LABEL,
} from '@/lib/format';
import type {
  ActiveClubSummary,
  CatalogMatch,
  CatalogTopic,
  ClubItem,
  ClubReportItem,
  ClubStatus,
  MaterialItem,
  NotificationItem,
  ProjectItem,
  PurchaseOrder,
  ReportsOverview,
} from '@/lib/types';

// Tipe e unifikuar per kartelen "Klubet e mia" ne dashboard (nga /clubs?mine=true ose fallback /auth/me)
type DashboardClubItem = {
  id: string;
  name: string;
  category: string;
  status: ClubStatus;
};

function mapActiveClubToDashboard(club: ActiveClubSummary): DashboardClubItem {
  return {
    id: club.id,
    name: club.name,
    category: club.category,
    // auth/me kthen club_status sipas kontrates /internal/users/:userId/active-clubs
    status: club.club_status,
  };
}

function StatCard({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className="mt-2 text-2xl font-semibold text-slate-900">{value}</div>
      {hint && <div className="mt-1 text-xs text-slate-500">{hint}</div>}
    </div>
  );
}

export default function DashboardPage() {
  const { user, school_role, active_clubs } = useAuth();
  const [myClubs, setMyClubs] = useState<DashboardClubItem[]>([]);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [overview, setOverview] = useState<ReportsOverview | null>(null);
  const [pendingClubs, setPendingClubs] = useState<ClubItem[]>([]);
  const [pendingMaterials, setPendingMaterials] = useState<MaterialItem[]>([]);
  const [pendingProjects, setPendingProjects] = useState<ProjectItem[]>([]);
  const [pendingReports, setPendingReports] = useState<ClubReportItem[]>([]);
  const [pendingPurchaseOrders, setPendingPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [pendingTopics, setPendingTopics] = useState<CatalogTopic[]>([]);
  const [pendingMatches, setPendingMatches] = useState<CatalogMatch[]>([]);
  const [pendingRequestsTotal, setPendingRequestsTotal] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reviewFeedback, setReviewFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [reviewBusyKey, setReviewBusyKey] = useState<string | null>(null);
  // Formular i shpejte per refuzimin/kthimin me koment te detyrueshem (material, projekt, raport, teme katalogu ose match)
  const [rejectTarget, setRejectTarget] = useState<{
    kind: 'material' | 'project' | 'report' | 'topic' | 'match';
    id: string;
    clubId?: string;
    title: string;
  } | null>(null);
  const [rejectNote, setRejectNote] = useState('');

  const isOversightRole =
    school_role === 'Admin' ||
    school_role === 'Drejtoria' ||
    school_role === 'Zyra_Mesimore' ||
    school_role === 'Shef_Departamenti';
  const canDeptApprove = school_role === 'Shef_Departamenti' || school_role === 'Admin';

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const notifRes = await apiRequest<{ items: NotificationItem[] }>(
          '/core/notifications?page=1&limit=5',
        );
        if (!cancelled) setNotifications(notifRes.items);

        if (isOversightRole) {
          const ov = await apiRequest<ReportsOverview>('/core/reports/overview');
          if (!cancelled) setOverview(ov);
        }

        // Klubet, materialet school_public, projektet, raportet, Flete-Porosite, temat e katalogut dhe Match-et ne pritje miratimi
        if (canDeptApprove) {
          const [pRes, matRes, projRes, repRes, poRes, topicRes, matchRes] = await Promise.all([
            apiRequest<{ items: ClubItem[] }>(
              '/clubs?status=pending_approval&limit=10',
            ).catch(() => ({ items: [] as ClubItem[] })),
            apiRequest<{ materials: MaterialItem[] }>(
              '/materials/pending-approval',
            ).catch(() => ({ materials: [] as MaterialItem[] })),
            apiRequest<{ projects: ProjectItem[] }>(
              '/projects/pending-dept-approval',
            ).catch(() => ({ projects: [] as ProjectItem[] })),
            apiRequest<{ items: ClubReportItem[] }>(
              '/clubs/pending-reports',
            ).catch(() => ({ items: [] as ClubReportItem[] })),
            apiRequest<{ items: PurchaseOrder[] }>(
              '/purchase-orders/pending-review',
            ).catch(() => ({ items: [] as PurchaseOrder[] })),
            apiRequest<{ items: CatalogTopic[] }>(
              '/catalog-topics?status=pending_approval',
            ).catch(() => ({ items: [] as CatalogTopic[] })),
            apiRequest<{ items: CatalogMatch[] }>(
              '/catalog-matches?status=pending_dept',
            ).catch(() => ({ items: [] as CatalogMatch[] })),
          ]);
          if (!cancelled) {
            setPendingClubs(pRes.items);
            setPendingMaterials(matRes.materials);
            setPendingProjects(projRes.projects);
            setPendingReports(repRes.items);
            setPendingPurchaseOrders(poRes.items);
            setPendingTopics(topicRes.items);
            setPendingMatches(matchRes.items);
          }
        }

        // Ngarko klubet e mia edhe per rolet mbikqyrese (nese drejtojne ose mentorohen ne nje klub)
        if (school_role === 'Nxenes' || school_role === 'Mesues' || isOversightRole) {
          const clubsRes = await apiRequest<{ items: ClubItem[] }>('/clubs?mine=true&limit=20').catch(
            () => ({ items: [] as ClubItem[] }),
          );
          // Nese /clubs?mine=true eshte bosh, perdor fallback-un e sinkronizuar nga /auth/me
          const mine: DashboardClubItem[] =
            clubsRes.items.length > 0
              ? clubsRes.items.map((c) => ({
                  id: c.id,
                  name: c.name,
                  category: c.category,
                  status: c.status,
                }))
              : active_clubs.map(mapActiveClubToDashboard);
          if (!cancelled) setMyClubs(mine);

          if (school_role === 'Nxenes' || school_role === 'Mesues') {
            const projectLists = await Promise.all(
              mine.slice(0, 8).map((c) =>
                apiRequest<{ projects: ProjectItem[] }>(`/clubs/${c.id}/projects`)
                  .then((res) =>
                    res.projects.map((p) => ({ ...p, club_name: c.name })),
                  )
                  .catch(() => [] as ProjectItem[]),
              ),
            );
            if (!cancelled) setProjects(projectLists.flat());

            if (school_role === 'Mesues') {
              const reqCounts = await Promise.all(
                mine.slice(0, 8).map((c) =>
                  apiRequest<{ requests: unknown[] }>(
                    `/clubs/${c.id}/enrollment-requests?status=pending`,
                  )
                    .then((r) => r.requests.length)
                    .catch(() => 0),
                ),
              );
              if (!cancelled) {
                setPendingRequestsTotal(reqCounts.reduce((acc, n) => acc + n, 0));
              }
            }
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Nuk u ngarkuan të dhënat.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [user, school_role, active_clubs, isOversightRole, canDeptApprove]);

  // Rifreskon listat e miratimeve ne pritje (materiale + projekte + raporte + flete-porosi + tema katalogu + match) pas nje veprimi
  async function reloadDeptQueues() {
    if (!canDeptApprove) return;
    const [matRes, projRes, repRes, poRes, topicRes, matchRes] = await Promise.all([
      apiRequest<{ materials: MaterialItem[] }>('/materials/pending-approval').catch(() => ({
        materials: [] as MaterialItem[],
      })),
      apiRequest<{ projects: ProjectItem[] }>('/projects/pending-dept-approval').catch(() => ({
        projects: [] as ProjectItem[],
      })),
      apiRequest<{ items: ClubReportItem[] }>('/clubs/pending-reports').catch(() => ({
        items: [] as ClubReportItem[],
      })),
      apiRequest<{ items: PurchaseOrder[] }>('/purchase-orders/pending-review').catch(() => ({
        items: [] as PurchaseOrder[],
      })),
      apiRequest<{ items: CatalogTopic[] }>('/catalog-topics?status=pending_approval').catch(() => ({
        items: [] as CatalogTopic[],
      })),
      apiRequest<{ items: CatalogMatch[] }>('/catalog-matches?status=pending_dept').catch(() => ({
        items: [] as CatalogMatch[],
      })),
    ]);
    setPendingMaterials(matRes.materials);
    setPendingProjects(projRes.projects);
    setPendingReports(repRes.items);
    setPendingPurchaseOrders(poRes.items);
    setPendingTopics(topicRes.items);
    setPendingMatches(matchRes.items);
  }

  // Aprovimi ose refuzimi i shpejte i nje teme te propozuar nga nxenesit ne Katalogun Publik
  async function handleTopicReview(
    topicId: string,
    title: string,
    decision: 'approve' | 'reject',
    note?: string,
  ) {
    setReviewFeedback(null);
    setReviewBusyKey(`topic:${topicId}`);
    try {
      await apiRequest(`/catalog-topics/${topicId}/review`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          review_note: note?.trim() ?? '',
        }),
      });
      setRejectTarget(null);
      setRejectNote('');
      setReviewFeedback({
        type: 'ok',
        text:
          decision === 'approve'
            ? `Tema "${title}" u aprovua dhe u publikua në Katalog.`
            : `Tema "${title}" u refuzua me koment.`,
      });
      await reloadDeptQueues();
    } catch (err) {
      setReviewFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Dështoi shqyrtimi i temës.',
      });
    } finally {
      setReviewBusyKey(null);
    }
  }

  // Aprovimi ose refuzimi i shpejte i nje Match-i nga dashboard-i (on approve krijon projektin Legendary)
  async function handleMatchReview(
    matchId: string,
    topicTitle: string,
    decision: 'approve' | 'reject',
    note?: string,
  ) {
    setReviewFeedback(null);
    setReviewBusyKey(`match:${matchId}`);
    try {
      const res = await apiRequest<{ created_project_id?: string | null }>(
        `/catalog-matches/${matchId}/dept-review`,
        {
          method: 'POST',
          body: JSON.stringify({ decision, note: note?.trim() ?? '' }),
        },
      );
      setRejectTarget(null);
      setRejectNote('');
      setReviewFeedback({
        type: 'ok',
        text:
          decision === 'approve'
            ? `Match-i për "${topicTitle}" u aprovua${res.created_project_id ? ' dhe projekti u krijua automatikisht.' : '.'}`
            : `Match-i për "${topicTitle}" u refuzua me koment.`,
      });
      await reloadDeptQueues();
    } catch (err) {
      setReviewFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Dështoi shqyrtimi i Match-it.',
      });
    } finally {
      setReviewBusyKey(null);
    }
  }

  // Aprovimi ose refuzimi i shpejte i raportit periodik te klubit nga dashboard-i
  async function handleReportReview(
    clubId: string,
    reportId: string,
    title: string,
    decision: 'approved' | 'rejected',
    note?: string,
  ) {
    setReviewFeedback(null);
    setReviewBusyKey(`report:${reportId}`);
    try {
      await apiRequest(`/clubs/${clubId}/reports/${reportId}/review`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          ...(note && note.trim() ? { review_note: note.trim() } : {}),
        }),
      });
      setRejectTarget(null);
      setRejectNote('');
      setReviewFeedback({
        type: 'ok',
        text:
          decision === 'approved'
            ? `Raporti "${title}" u aprovua.`
            : `Raporti "${title}" u kthye për rishikim.`,
      });
      await reloadDeptQueues();
    } catch (err) {
      setReviewFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Dështoi shqyrtimi i raportit.',
      });
    } finally {
      setReviewBusyKey(null);
    }
  }

  // Aprovimi ose refuzimi i shpejte i materialit school_public nga dashboard-i
  async function handleMaterialReview(
    materialId: string,
    title: string,
    decision: 'approve' | 'reject',
    note?: string,
  ) {
    setReviewFeedback(null);
    setReviewBusyKey(`material:${materialId}`);
    try {
      await apiRequest(`/materials/${materialId}/review`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          ...(note && note.trim() ? { review_note: note.trim() } : {}),
        }),
      });
      setRejectTarget(null);
      setRejectNote('');
      setReviewFeedback({
        type: 'ok',
        text:
          decision === 'approve'
            ? `Materiali "${title}" u aprovua.`
            : `Materiali "${title}" u kthye për rishikim.`,
      });
      await reloadDeptQueues();
    } catch (err) {
      setReviewFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Dështoi shqyrtimi i materialit.',
      });
    } finally {
      setReviewBusyKey(null);
    }
  }

  // Aprovimi ose refuzimi departamental i projektit te vleresuar nga dashboard-i
  async function handleProjectDeptReview(
    projectId: string,
    title: string,
    decision: 'approve' | 'reject',
    note?: string,
  ) {
    setReviewFeedback(null);
    setReviewBusyKey(`project:${projectId}`);
    try {
      await apiRequest(`/projects/${projectId}/dept-review`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          ...(note && note.trim() ? { review_note: note.trim() } : {}),
        }),
      });
      setRejectTarget(null);
      setRejectNote('');
      setReviewFeedback({
        type: 'ok',
        text:
          decision === 'approve'
            ? `Projekti "${title}" u aprovua nga Departamenti.`
            : `Projekti "${title}" u kthye nga Departamenti me koment.`,
      });
      await reloadDeptQueues();
    } catch (err) {
      setReviewFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Dështoi shqyrtimi departamental i projektit.',
      });
    } finally {
      setReviewBusyKey(null);
    }
  }

  const waitingForReview = projects.filter((p) => p.current_status === 'submitted');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">
          Mirë se erdhe, {user?.full_name ?? ''}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          {school_role === 'Nxenes' && 'Përmbledhje e klubeve, projekteve dhe njoftimeve tuaja.'}
          {school_role === 'Mesues' && 'Klubet që drejtoni, statusi i miratimit, kërkesat në pritje dhe projektet për vlerësim.'}
          {school_role === 'Shef_Departamenti' && 'Klubet në pritje miratimi dhe statistikat e shkollës.'}
          {school_role === 'Zyra_Mesimore' && 'Pamje e leximit dhe raporteve globale të klubeve të shkollës.'}
          {(school_role === 'Admin' || school_role === 'Drejtoria') &&
            'Statistikat globale të shkollës, gjendja e klubeve dhe backup-eve.'}
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Duke ngarkuar përmbledhjen...
        </div>
      ) : (
        <>
          {/* Admin / Drejtoria / Zyra_Mesimore / Shef_Departamenti */}
          {isOversightRole && overview && (
            <>
              {overview.source_status !== 'ok' && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                  Shërbimi i klubeve nuk është momentan online; po shfaqen vetëm statistikat bazë.
                </div>
              )}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard
                  label="Klube aktive"
                  value={overview.clubs_summary?.clubs.active ?? '—'}
                  hint={`Total: ${overview.clubs_summary?.clubs.total ?? 0} · Arkivuar: ${overview.clubs_summary?.clubs.archived ?? 0}`}
                />
                <StatCard
                  label="Nxënës aktivë"
                  value={overview.clubs_summary?.participation.unique_active_students ?? '—'}
                  hint={`Anëtarësime: ${overview.clubs_summary?.participation.active_memberships ?? 0}`}
                />
                <StatCard
                  label="Projekte"
                  value={overview.clubs_summary?.content.total_projects ?? '—'}
                  hint={`Të dorëzuara: ${overview.clubs_summary?.content.projects_by_status.submitted ?? 0}`}
                />
                <StatCard
                  label={
                    school_role === 'Shef_Departamenti'
                      ? 'Klube në pritje'
                      : 'Backup i fundit OK'
                  }
                  value={
                    school_role === 'Shef_Departamenti'
                      ? pendingClubs.length
                      : overview.platform.failed_backups_last_7d > 0
                        ? `${overview.platform.failed_backups_last_7d} dështime`
                        : 'OK'
                  }
                  hint={
                    school_role === 'Shef_Departamenti'
                      ? 'Presin shqyrtimin tuaj'
                      : formatDateTime(overview.platform.last_backup_at)
                  }
                />
              </div>

              {/* Lista e shpejte e klubeve, materialeve dhe projekteve ne pritje miratimi */}
              {canDeptApprove && (
                <div className="space-y-4">
                  {reviewFeedback && (
                    <div
                      className={`rounded-lg border px-4 py-3 text-sm ${
                        reviewFeedback.type === 'ok'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-red-200 bg-red-50 text-red-800'
                      }`}
                    >
                      {reviewFeedback.text}
                    </div>
                  )}

                  {rejectTarget && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!rejectNote.trim()) return;
                        if (rejectTarget.kind === 'material') {
                          void handleMaterialReview(
                            rejectTarget.id,
                            rejectTarget.title,
                            'reject',
                            rejectNote,
                          );
                        } else if (rejectTarget.kind === 'report' && rejectTarget.clubId) {
                          void handleReportReview(
                            rejectTarget.clubId,
                            rejectTarget.id,
                            rejectTarget.title,
                            'rejected',
                            rejectNote,
                          );
                        } else if (rejectTarget.kind === 'topic') {
                          void handleTopicReview(
                            rejectTarget.id,
                            rejectTarget.title,
                            'reject',
                            rejectNote,
                          );
                        } else if (rejectTarget.kind === 'match') {
                          void handleMatchReview(
                            rejectTarget.id,
                            rejectTarget.title,
                            'reject',
                            rejectNote,
                          );
                        } else {
                          void handleProjectDeptReview(
                            rejectTarget.id,
                            rejectTarget.title,
                            'reject',
                            rejectNote,
                          );
                        }
                      }}
                      className="space-y-3 rounded-xl border border-red-200 bg-red-50 p-4"
                    >
                      <div className="text-sm font-semibold text-red-900">
                        Kthe për rishikim / refuzo (
                        {rejectTarget.kind === 'material'
                          ? 'Material'
                          : rejectTarget.kind === 'report'
                            ? 'Raport'
                            : rejectTarget.kind === 'topic'
                              ? 'Temë katalogu'
                              : rejectTarget.kind === 'match'
                                ? 'Aplikim Match'
                                : 'Projekt'}
                        ): {rejectTarget.title}
                      </div>
                      <textarea
                        required
                        rows={2}
                        value={rejectNote}
                        onChange={(e) => setRejectNote(e.target.value)}
                        placeholder="Shkruani komentin/arsyen e refuzimit (e detyrueshme)..."
                        className="w-full rounded-lg border border-red-200 bg-white px-3 py-2 text-xs"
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
                          disabled={!rejectNote.trim() || reviewBusyKey !== null}
                          className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                        >
                          Konfirmo refuzimin
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="rounded-xl border border-amber-200 bg-white p-5">
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-semibold text-slate-900">
                        Klube në pritje miratimi ({pendingClubs.length})
                      </h2>
                      <Link href="/clubs" className="text-xs font-medium text-amber-700 hover:underline">
                        Shqyrto te klubet →
                      </Link>
                    </div>
                    {pendingClubs.length === 0 ? (
                      <p className="mt-3 text-sm text-slate-500">
                        Asnjë klub në pritje miratimi aktualisht.
                      </p>
                    ) : (
                      <ul className="mt-3 divide-y divide-slate-100">
                        {pendingClubs.map((club) => (
                          <li key={club.id} className="flex items-center justify-between gap-2 py-2.5">
                            <div>
                              <Link
                                href={`/clubs/${club.id}`}
                                className="text-sm font-medium text-slate-900 hover:text-blue-600"
                              >
                                {club.name}
                              </Link>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                                {club.department_name && (
                                  <Badge className="bg-indigo-50 text-indigo-800">
                                    {club.department_name}
                                  </Badge>
                                )}
                                <span>{club.category}</span>
                              </div>
                            </div>
                            <Link
                              href={`/clubs/${club.id}`}
                              className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100"
                            >
                              Shqyrto
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    {/* Materialet school_public ne pritje miratimi */}
                    <div className="rounded-xl border border-amber-200 bg-white p-5">
                      <h2 className="text-sm font-semibold text-slate-900">
                        Materiale school_public në pritje ({pendingMaterials.length})
                      </h2>
                      {pendingMaterials.length === 0 ? (
                        <p className="mt-3 text-xs text-slate-500">
                          Asnjë material në pritje miratimi aktualisht.
                        </p>
                      ) : (
                        <ul className="mt-3 divide-y divide-slate-100">
                          {pendingMaterials.map((mat) => (
                            <li key={mat.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                              <div className="min-w-0 flex-1">
                                <Link
                                  href={`/clubs/${mat.club_id}`}
                                  className="block truncate text-sm font-medium text-slate-900 hover:text-blue-600"
                                >
                                  {mat.title}
                                </Link>
                                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                                  {mat.department_name && (
                                    <Badge className="bg-indigo-50 text-indigo-800">
                                      {mat.department_name}
                                    </Badge>
                                  )}
                                  <span>
                                    {mat.club_name ?? 'Klub'}
                                    {mat.module_title ? ` · ${mat.module_title}` : ''}
                                    {mat.author?.full_name ? ` · ${mat.author.full_name}` : ''}
                                  </span>
                                </div>
                              </div>
                              <div className="flex shrink-0 gap-1.5">
                                <button
                                  type="button"
                                  disabled={reviewBusyKey === `material:${mat.id}`}
                                  onClick={() => void handleMaterialReview(mat.id, mat.title, 'approve')}
                                  className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                                >
                                  Aprovo
                                </button>
                                <button
                                  type="button"
                                  disabled={reviewBusyKey === `material:${mat.id}`}
                                  onClick={() => {
                                    setRejectTarget({ kind: 'material', id: mat.id, title: mat.title });
                                    setRejectNote('');
                                  }}
                                  className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-60"
                                >
                                  Refuzo
                                </button>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    {/* Projektet e vleresuara ne pritje miratimi departamental */}
                    <div className="rounded-xl border border-amber-200 bg-white p-5">
                      <h2 className="text-sm font-semibold text-slate-900">
                        Projekte në pritje miratimi departamental ({pendingProjects.length})
                      </h2>
                      {pendingProjects.length === 0 ? (
                        <p className="mt-3 text-xs text-slate-500">
                          Asnjë projekt në pritje miratimi departamental aktualisht.
                        </p>
                      ) : (
                        <ul className="mt-3 divide-y divide-slate-100">
                          {pendingProjects.map((p) => (
                            <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                              <div className="min-w-0 flex-1">
                                <Link
                                  href={`/projects/${p.id}`}
                                  className="block truncate text-sm font-medium text-slate-900 hover:text-blue-600"
                                >
                                  {p.title}
                                </Link>
                                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                                  {p.department_name && (
                                    <Badge className="bg-indigo-50 text-indigo-800">
                                      {p.department_name}
                                    </Badge>
                                  )}
                                  <span>
                                    {p.club_name ?? 'Klub'} · {SUBMISSION_STATUS_LABEL[p.current_status]}
                                  </span>
                                </div>
                              </div>
                              <div className="flex shrink-0 gap-1.5">
                                <button
                                  type="button"
                                  disabled={reviewBusyKey === `project:${p.id}`}
                                  onClick={() => void handleProjectDeptReview(p.id, p.title, 'approve')}
                                  className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                                >
                                  Aprovo
                                </button>
                                <button
                                  type="button"
                                  disabled={reviewBusyKey === `project:${p.id}`}
                                  onClick={() => {
                                    setRejectTarget({ kind: 'project', id: p.id, title: p.title });
                                    setRejectNote('');
                                  }}
                                  className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-60"
                                >
                                  Refuzo
                                </button>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>

                  {/* Raportet periodike te klubeve ne pritje miratimi */}
                  <div className="rounded-xl border border-violet-200 bg-white p-5">
                    <h2 className="text-sm font-semibold text-slate-900">
                      Raporte klubesh në pritje miratimi ({pendingReports.length})
                    </h2>
                    {pendingReports.length === 0 ? (
                      <p className="mt-3 text-xs text-slate-500">
                        Asnjë raport periodik në pritje miratimi aktualisht.
                      </p>
                    ) : (
                      <ul className="mt-3 divide-y divide-slate-100">
                        {pendingReports.map((rep) => (
                          <li key={rep.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                            <div className="min-w-0 flex-1">
                              <Link
                                href={`/clubs/${rep.club_id}`}
                                className="block truncate text-sm font-medium text-slate-900 hover:text-blue-600"
                              >
                                {rep.title}
                              </Link>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                                {rep.department_name && (
                                  <Badge className="bg-indigo-50 text-indigo-800">
                                    {rep.department_name}
                                  </Badge>
                                )}
                                <span>
                                  {rep.club_name ?? 'Klub'} · {CLUB_REPORT_TYPE_LABEL[rep.report_type]}
                                  {rep.academic_year_code ? ` · ${rep.academic_year_code}` : ''}
                                  {rep.submitter?.full_name ? ` · ${rep.submitter.full_name}` : ''}
                                </span>
                              </div>
                            </div>
                            <div className="flex shrink-0 gap-1.5">
                              <button
                                type="button"
                                disabled={reviewBusyKey === `report:${rep.id}`}
                                onClick={() =>
                                  void handleReportReview(rep.club_id, rep.id, rep.title, 'approved')
                                }
                                className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                              >
                                Aprovo
                              </button>
                              <button
                                type="button"
                                disabled={reviewBusyKey === `report:${rep.id}`}
                                onClick={() => {
                                  setRejectTarget({
                                    kind: 'report',
                                    id: rep.id,
                                    clubId: rep.club_id,
                                    title: rep.title,
                                  });
                                  setRejectNote('');
                                }}
                                className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-60"
                              >
                                Refuzo
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* Radha e Flete-Porosive ne pritje te miratimit / porositjes */}
                  <div className="rounded-xl border border-slate-200 bg-white p-5">
                    <h2 className="text-sm font-semibold text-slate-900">
                      Fletë-Porosi për miratim / furnizim ({pendingPurchaseOrders.length})
                    </h2>
                    {pendingPurchaseOrders.length === 0 ? (
                      <p className="mt-3 text-xs text-slate-500">
                        Asnjë Fletë-Porosi në pritje aktualisht.
                      </p>
                    ) : (
                      <ul className="mt-3 divide-y divide-slate-100">
                        {pendingPurchaseOrders.slice(0, 8).map((po) => (
                          <li key={po.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                            <div className="min-w-0 flex-1">
                              <Link
                                href={`/clubs/${po.club_id}?tab=purchase_orders`}
                                className="block truncate text-sm font-medium text-slate-900 hover:text-blue-600"
                              >
                                {po.order_code} — {po.title}
                              </Link>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                                {po.department_name && (
                                  <Badge className="bg-indigo-50 text-indigo-800">
                                    {po.department_name}
                                  </Badge>
                                )}
                                <span>
                                  {po.club_name ?? 'Klub'} · {Number(po.estimated_total).toFixed(2)} {po.currency}
                                </span>
                              </div>
                            </div>
                            <Badge className={PURCHASE_ORDER_STATUS_CLASS[po.status]}>
                              {PURCHASE_ORDER_STATUS_LABEL[po.status]}
                            </Badge>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* Radha e temave te katalogut te propozuara nga nxenesit ne pritje miratimi */}
                  <div className="rounded-xl border border-amber-200 bg-white p-5">
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-semibold text-slate-900">
                        Tema katalogu në pritje miratimi ({pendingTopics.length})
                      </h2>
                      <Link href="/catalog" className="text-xs font-medium text-blue-600 hover:underline">
                        Hap katalogun
                      </Link>
                    </div>
                    {pendingTopics.length === 0 ? (
                      <p className="mt-3 text-xs text-slate-500">
                        Asnjë temë katalogu në pritje miratimi aktualisht.
                      </p>
                    ) : (
                      <ul className="mt-3 divide-y divide-slate-100">
                        {pendingTopics.slice(0, 6).map((t) => (
                          <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                            <div className="min-w-0 flex-1">
                              <Link
                                href="/catalog"
                                className="block truncate text-sm font-medium text-slate-900 hover:text-blue-600"
                              >
                                {t.code} — {t.title}
                              </Link>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                                {t.department_name && (
                                  <Badge className="bg-indigo-50 text-indigo-800">
                                    {t.department_name}
                                  </Badge>
                                )}
                                <span>
                                  {t.domain_category} · {t.target_tier.toUpperCase()}
                                  {t.proposer?.full_name ? ` · ${t.proposer.full_name}` : ''}
                                </span>
                              </div>
                            </div>
                            <div className="flex shrink-0 gap-1.5">
                              <button
                                type="button"
                                disabled={reviewBusyKey === `topic:${t.id}`}
                                onClick={() => void handleTopicReview(t.id, t.title, 'approve')}
                                className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                              >
                                Aprovo
                              </button>
                              <button
                                type="button"
                                disabled={reviewBusyKey === `topic:${t.id}`}
                                onClick={() => {
                                  setRejectTarget({ kind: 'topic', id: t.id, title: t.title });
                                  setRejectNote('');
                                }}
                                className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-60"
                              >
                                Refuzo
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* Radha e aplikimeve Match ne pritje te Shefit te Departamentit */}
                  <div className="rounded-xl border border-slate-200 bg-white p-5">
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-semibold text-slate-900">
                        Katalogu Match në pritje ({pendingMatches.length})
                      </h2>
                      <Link href="/catalog" className="text-xs font-medium text-blue-600 hover:underline">
                        Hap katalogun
                      </Link>
                    </div>
                    {pendingMatches.length === 0 ? (
                      <p className="mt-3 text-xs text-slate-500">
                        Asnjë aplikim Match në pritje miratimi departamental.
                      </p>
                    ) : (
                      <ul className="mt-3 divide-y divide-slate-100">
                        {pendingMatches.slice(0, 6).map((m) => (
                          <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                            <div className="min-w-0 flex-1">
                              <Link
                                href="/catalog"
                                className="block truncate text-sm font-medium text-slate-900 hover:text-blue-600"
                              >
                                {m.topic_code} — {m.topic_title}
                              </Link>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                                {m.topic_department_name && (
                                  <Badge className="bg-indigo-50 text-indigo-800">
                                    Tema: {m.topic_department_name}
                                  </Badge>
                                )}
                                {m.club_department_name &&
                                  m.club_department_id !== m.topic_department_id && (
                                    <Badge className="bg-slate-100 text-slate-700">
                                      Klubi: {m.club_department_name}
                                    </Badge>
                                  )}
                                <span>
                                  {m.club_name} · Lideri: {m.lead_student?.full_name ?? '—'}
                                </span>
                              </div>
                            </div>
                            <div className="flex shrink-0 gap-1.5">
                              <button
                                type="button"
                                disabled={reviewBusyKey === `match:${m.id}`}
                                onClick={() =>
                                  void handleMatchReview(m.id, m.topic_title ?? 'Temë', 'approve')
                                }
                                className="rounded-lg bg-purple-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-purple-800 disabled:opacity-60"
                              >
                                Aprovo Match
                              </button>
                              <button
                                type="button"
                                disabled={reviewBusyKey === `match:${m.id}`}
                                onClick={() => {
                                  setRejectTarget({
                                    kind: 'match',
                                    id: m.id,
                                    title: `${m.topic_code ?? ''} — ${m.topic_title ?? 'Match'}`,
                                  });
                                  setRejectNote('');
                                }}
                                className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-60"
                              >
                                Refuzo
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}

              {/* Kartela "Klubet e mia" edhe per rolet mbikqyrese qe drejtojne ose mentorohen ne nje klub */}
              {myClubs.length > 0 && (
                <div className="rounded-xl border border-blue-200 bg-white p-5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-slate-900">
                      Klubet e mia ({myClubs.length})
                    </h2>
                    <Link href="/clubs" className="text-xs font-medium text-blue-600 hover:underline">
                      Shiko të gjitha
                    </Link>
                  </div>
                  <ul className="mt-3 divide-y divide-slate-100">
                    {myClubs.map((club) => (
                      <li key={club.id} className="flex items-center justify-between py-2.5">
                        <div>
                          <Link
                            href={`/clubs/${club.id}`}
                            className="text-sm font-medium text-slate-900 hover:text-blue-600"
                          >
                            {club.name}
                          </Link>
                          <div className="text-xs text-slate-500">{club.category}</div>
                        </div>
                        <Badge className={CLUB_STATUS_CLASS[club.status]}>
                          {CLUB_STATUS_LABEL[club.status]}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-slate-900">Aktiviteti i platformës</h2>
                    <Link href="/admin" className="text-xs font-medium text-blue-600 hover:underline">
                      Hap administrimin
                    </Link>
                  </div>
                  <dl className="mt-4 space-y-2 text-sm">
                    <div className="flex justify-between">
                      <dt className="text-slate-600">Materiale aktive</dt>
                      <dd className="font-medium">{overview.clubs_summary?.content.active_materials ?? '—'}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-600">Mësues aktivë</dt>
                      <dd className="font-medium">{overview.clubs_summary?.participation.unique_active_teachers ?? '—'}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-600">Kërkesa regjistrimi në pritje</dt>
                      <dd className="font-medium">{overview.clubs_summary?.participation.pending_enrollment_requests ?? '—'}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-600">Evente audit (24 orët e fundit)</dt>
                      <dd className="font-medium">{overview.platform.audit_events_last_24h}</dd>
                    </div>
                  </dl>
                </div>

                <NotificationsCard items={notifications} />
              </div>
            </>
          )}

          {/* Nxenes / Mesues */}
          {(school_role === 'Nxenes' || school_role === 'Mesues') && (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <StatCard
                  label={school_role === 'Mesues' ? 'Klubet që drejtoj' : 'Klubet e mia'}
                  value={myClubs.length}
                />
                <StatCard
                  label={school_role === 'Mesues' ? 'Kërkesa në pritje' : 'Projektet e mia'}
                  value={school_role === 'Mesues' ? pendingRequestsTotal : projects.length}
                />
                <StatCard
                  label={school_role === 'Mesues' ? 'Projekte për vlerësim' : 'Njoftime të fundit'}
                  value={school_role === 'Mesues' ? waitingForReview.length : notifications.length}
                />
              </div>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-slate-900">
                      {school_role === 'Mesues' ? 'Klubet që drejtoj' : 'Klubet e mia aktive'}
                    </h2>
                    <Link href="/clubs" className="text-xs font-medium text-blue-600 hover:underline">
                      Shiko të gjitha
                    </Link>
                  </div>
                  {myClubs.length === 0 ? (
                    <p className="mt-4 text-sm text-slate-500">
                      Nuk jeni anëtar në asnjë klub ende.{' '}
                      <Link href="/clubs" className="text-blue-600 hover:underline">
                        Eksploroni klubet
                      </Link>
                      .
                    </p>
                  ) : (
                    <ul className="mt-4 divide-y divide-slate-100">
                      {myClubs.map((club) => (
                        <li key={club.id} className="flex items-center justify-between py-3">
                          <div>
                            <Link
                              href={`/clubs/${club.id}`}
                              className="text-sm font-medium text-slate-900 hover:text-blue-600"
                            >
                              {club.name}
                            </Link>
                            <div className="text-xs text-slate-500">{club.category}</div>
                          </div>
                          <Badge className={CLUB_STATUS_CLASS[club.status]}>
                            {CLUB_STATUS_LABEL[club.status]}
                          </Badge>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <h2 className="text-sm font-semibold text-slate-900">
                    {school_role === 'Mesues'
                      ? 'Projekte të dorëzuara për vlerësim'
                      : 'Projektet e mia'}
                  </h2>
                  {(school_role === 'Mesues' ? waitingForReview : projects).length === 0 ? (
                    <p className="mt-4 text-sm text-slate-500">
                      {school_role === 'Mesues'
                        ? 'Asnjë dorëzim në pritje për vlerësim.'
                        : 'Nuk keni projekte aktive ende.'}
                    </p>
                  ) : (
                    <ul className="mt-4 divide-y divide-slate-100">
                      {(school_role === 'Mesues' ? waitingForReview : projects)
                        .slice(0, 6)
                        .map((project) => (
                          <li key={project.id} className="flex items-center justify-between py-3">
                            <div className="min-w-0 pr-3">
                              <Link
                                href={`/projects/${project.id}`}
                                className="block truncate text-sm font-medium text-slate-900 hover:text-blue-600"
                              >
                                {project.title}
                              </Link>
                              <div className="text-xs text-slate-500">
                                {project.club_name ?? ''}
                              </div>
                            </div>
                            <Badge className={SUBMISSION_STATUS_CLASS[project.current_status]}>
                              {SUBMISSION_STATUS_LABEL[project.current_status]}
                            </Badge>
                          </li>
                        ))}
                    </ul>
                  )}
                </div>
              </div>

              <NotificationsCard items={notifications} />
            </>
          )}
        </>
      )}
    </div>
  );
}

function NotificationsCard({ items }: { items: NotificationItem[] }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-900">Njoftimet e fundit</h2>
        <Link href="/notifications" className="text-xs font-medium text-blue-600 hover:underline">
          Shiko të gjitha
        </Link>
      </div>
      {items.length === 0 ? (
        <p className="mt-4 text-sm text-slate-500">Nuk keni njoftime të reja.</p>
      ) : (
        <ul className="mt-4 divide-y divide-slate-100">
          {items.map((n) => (
            <li key={n.id} className="py-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className={`text-sm ${n.is_read ? 'text-slate-700' : 'font-semibold text-slate-900'}`}>
                  {n.title}
                </span>
                <span className="shrink-0 text-[11px] text-slate-400">
                  {formatDateTime(n.created_at)}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-600">{n.body}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
