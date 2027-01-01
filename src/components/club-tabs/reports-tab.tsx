'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Badge } from '@/components/badge';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import {
  CLUB_REPORT_STATUS_CLASS,
  CLUB_REPORT_STATUS_LABEL,
  CLUB_REPORT_TYPE_LABEL,
  EQUIPMENT_CONDITION_LABEL,
  formatBytes,
  formatDateTime,
} from '@/lib/format';
import { uploadFileTwoPhase } from '@/lib/upload';
import type {
  ClubReportItem,
  ClubReportType,
  EquipmentConditionStatus,
  StoredFileItem,
} from '@/lib/types';

/**
 * Tab-i "Raportet" per raportet periodike te klubit drejt Shef_Departamenti.
 * Vini re: sipas Archived Guard, raportet lejohen te krijohen/dorezohen/miratohen
 * edhe per klubet e arkivuara (p.sh. Raporti Perfundimtar ne mbyllje te vitit).
 */
export function ClubReportsTab({
  clubId,
  canDraftReport,
  canSubmitReport,
  canReviewReport,
  onReportChanged,
}: {
  clubId: string;
  canDraftReport: boolean;
  canSubmitReport: boolean;
  canReviewReport: boolean;
  onReportChanged?: () => void;
}) {
  const [reports, setReports] = useState<ClubReportItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Detajet e raportit te zgjedhur + shtojcat MinIO (PDF/DOCX/XLSX)
  const [selectedReport, setSelectedReport] = useState<ClubReportItem | null>(null);
  const [selectedFiles, setSelectedFiles] = useState<StoredFileItem[]>([]);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploading, setUploading] = useState(false);

  // Formular krijimi draft
  const [showCreate, setShowCreate] = useState(false);
  const [reportType, setReportType] = useState<ClubReportType>('mid_year');
  const [periodLabel, setPeriodLabel] = useState('');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [achievements, setAchievements] = useState('');
  const [challenges, setChallenges] = useState('');
  const [nextSteps, setNextSteps] = useState('');

  // Formular editimi draft/rejected
  const [editingReportId, setEditingReportId] = useState<string | null>(null);
  const [editPeriodLabel, setEditPeriodLabel] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editSummary, setEditSummary] = useState('');
  const [editAchievements, setEditAchievements] = useState('');
  const [editChallenges, setEditChallenges] = useState('');
  const [editNextSteps, setEditNextSteps] = useState('');

  // Komenti per shqyrtimin nga Shef_Departamenti / Admin
  const [reviewNote, setReviewNote] = useState('');

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ items: ClubReportItem[] }>(`/clubs/${clubId}/reports`);
      setReports(res.items);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Nuk u ngarkuan raportet e klubit.',
      });
    } finally {
      setLoading(false);
    }
  }, [clubId]);

  const loadReportDetail = useCallback(
    async (reportId: string) => {
      try {
        const res = await apiRequest<{ report: ClubReportItem; files: StoredFileItem[] }>(
          `/clubs/${clubId}/reports/${reportId}`,
        );
        setSelectedReport(res.report);
        setSelectedFiles(res.files);
      } catch (err) {
        setFeedback({
          type: 'err',
          text: err instanceof Error ? err.message : 'Nuk u ngarkuan detajet e raportit.',
        });
      }
    },
    [clubId],
  );

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  // Krijon nje draft-raport te ri me preview te stats_snapshot & equipment_snapshot
  async function handleCreateReport(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    try {
      const res = await apiRequest<{ report: ClubReportItem }>(`/clubs/${clubId}/reports`, {
        method: 'POST',
        body: JSON.stringify({
          report_type: reportType,
          period_label: periodLabel.trim(),
          title: title.trim(),
          summary: summary.trim(),
          achievements: achievements.trim(),
          challenges: challenges.trim(),
          next_steps: nextSteps.trim(),
        }),
      });
      setShowCreate(false);
      setPeriodLabel('');
      setTitle('');
      setSummary('');
      setAchievements('');
      setChallenges('');
      setNextSteps('');
      setFeedback({ type: 'ok', text: 'Draft-raporti u krijua me sukses.' });
      await loadReports();
      await loadReportDetail(res.report.id);
      onReportChanged?.();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi krijimi i raportit.',
      });
    } finally {
      setBusy(false);
    }
  }

  function startEdit(rep: ClubReportItem) {
    setEditingReportId(rep.id);
    setEditPeriodLabel(rep.period_label ?? '');
    setEditTitle(rep.title);
    setEditSummary(rep.summary ?? '');
    setEditAchievements(rep.achievements ?? '');
    setEditChallenges(rep.challenges ?? '');
    setEditNextSteps(rep.next_steps ?? '');
    setFeedback(null);
  }

  async function handleUpdateReport(e: React.FormEvent) {
    e.preventDefault();
    if (!editingReportId) return;
    setFeedback(null);
    setBusy(true);
    try {
      await apiRequest(`/clubs/${clubId}/reports/${editingReportId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          period_label: editPeriodLabel.trim(),
          title: editTitle.trim(),
          summary: editSummary.trim(),
          achievements: editAchievements.trim(),
          challenges: editChallenges.trim(),
          next_steps: editNextSteps.trim(),
        }),
      });
      const updatedId = editingReportId;
      setEditingReportId(null);
      setFeedback({ type: 'ok', text: 'Ndryshimet e raportit u ruajtën.' });
      await loadReports();
      await loadReportDetail(updatedId);
      onReportChanged?.();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi përditësimi i raportit.',
      });
    } finally {
      setBusy(false);
    }
  }

  // Ngarkon nje shtojce PDF/DOCX/XLSX direkt ne MinIO per raportin e zgjedhur
  async function handleUploadAttachment(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedReport || !uploadFile) return;
    setFeedback(null);
    setUploading(true);
    setUploadProgress(0);
    try {
      await uploadFileTwoPhase({
        clubId,
        ownerType: 'club_report',
        ownerId: selectedReport.id,
        file: uploadFile,
        onProgress: setUploadProgress,
      });
      setUploadFile(null);
      setFeedback({ type: 'ok', text: 'Shtojca u ngarkua me sukses në storage.' });
      await Promise.all([loadReports(), loadReportDetail(selectedReport.id)]);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Dështoi ngarkimi i shtojcës.',
      });
    } finally {
      setUploading(false);
    }
  }

  async function handleDownloadFile(fileId: string) {
    try {
      const res = await apiRequest<{ download_url: string }>(`/files/${fileId}/download`);
      window.open(res.download_url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi shkarkimi i shtojcës.',
      });
    }
  }

  async function handleDeleteFile(fileId: string) {
    if (!selectedReport || !window.confirm('Të fshihet kjo shtojcë nga raporti?')) return;
    try {
      await apiRequest(`/files/${fileId}`, { method: 'DELETE' });
      setFeedback({ type: 'ok', text: 'Shtojca u hoq nga raporti.' });
      await Promise.all([loadReports(), loadReportDetail(selectedReport.id)]);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi fshirja e shtojcës.',
      });
    }
  }

  // Fshin nje draft-raport periodik dhe shtojcat e tij (vetem kur status='draft')
  async function handleDeleteDraftReport(rep: ClubReportItem) {
    if (
      !window.confirm(
        `Jeni i sigurt që dëshironi të fshini draft-raportin "${rep.title}" dhe shtojcat e tij?`,
      )
    ) {
      return;
    }
    setFeedback(null);
    setBusy(true);
    try {
      await apiRequest(`/clubs/${clubId}/reports/${rep.id}`, { method: 'DELETE' });
      if (selectedReport?.id === rep.id) {
        setSelectedReport(null);
        setSelectedFiles([]);
      }
      if (editingReportId === rep.id) {
        setEditingReportId(null);
      }
      setFeedback({ type: 'ok', text: `Draft-raporti "${rep.title}" u fshi.` });
      await loadReports();
      onReportChanged?.();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi fshirja e draft-raportit.',
      });
    } finally {
      setBusy(false);
    }
  }

  // Dorezim zyrtar te Shef_Departamenti (ngrin snapshot-in e statistikave dhe pajisjeve)
  async function handleSubmitReport(rep: ClubReportItem) {
    if (
      !window.confirm(
        `Jeni i sigurt që dëshironi të dorëzoni "${rep.title}" te Shefi i Departamentit? Snapshot-i i statistikave dhe pajisjeve do të ngrihet në këtë moment.`,
      )
    ) {
      return;
    }
    setFeedback(null);
    setBusy(true);
    try {
      await apiRequest(`/clubs/${clubId}/reports/${rep.id}/submit`, { method: 'POST' });
      setFeedback({
        type: 'ok',
        text: 'Raporti u dorëzua me sukses te Shefi i Departamentit.',
      });
      await loadReports();
      await loadReportDetail(rep.id);
      onReportChanged?.();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi dorëzimi i raportit.',
      });
    } finally {
      setBusy(false);
    }
  }

  // Aprovimi ose refuzimi i raportit nga Shef_Departamenti / Admin
  async function handleReviewReport(rep: ClubReportItem, decision: 'approved' | 'rejected') {
    if (decision === 'rejected' && !reviewNote.trim()) {
      setFeedback({
        type: 'err',
        text: 'Shkruani komentin e rishikimit përpara se ta ktheni raportin.',
      });
      return;
    }
    setFeedback(null);
    setBusy(true);
    try {
      await apiRequest(`/clubs/${clubId}/reports/${rep.id}/review`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          ...(reviewNote.trim() ? { review_note: reviewNote.trim() } : {}),
        }),
      });
      setReviewNote('');
      setFeedback({
        type: 'ok',
        text:
          decision === 'approved'
            ? 'Raporti u aprovua me sukses.'
            : 'Raporti u kthye për rishikim me komentin tuaj.',
      });
      await loadReports();
      await loadReportDetail(rep.id);
      onReportChanged?.();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi shqyrtimi i raportit.',
      });
    } finally {
      setBusy(false);
    }
  }

  const statEntries = selectedReport?.stats_snapshot ?? {};
  const equipEntries = Array.isArray(selectedReport?.equipment_snapshot)
    ? selectedReport.equipment_snapshot
    : [];

  return (
    <div className="space-y-5">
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

      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Raportet periodike të klubit
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Raport Fillimi Viti (1 për vit), Raporte të Mesit të Vitit (pa kufi) dhe Raport Përfundimtar (1 për vit) drejt Shefit të Departamentit.
            </p>
          </div>
          {canDraftReport && (
            <button
              type="button"
              onClick={() => setShowCreate((v) => !v)}
              className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
            >
              {showCreate ? 'Mbyll' : '+ Krijo draft raporti'}
            </button>
          )}
        </div>

        {showCreate && canDraftReport && (
          <form
            onSubmit={handleCreateReport}
            className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2"
          >
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value as ClubReportType)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="start_of_year">Raport Fillimi Viti</option>
              <option value="mid_year">Raport i Mesit të Vitit</option>
              <option value="final">Raport Përfundimtar</option>
            </select>
            <input
              value={periodLabel}
              onChange={(e) => setPeriodLabel(e.target.value)}
              placeholder="Etiketa e periudhës (p.sh. S1, Tremujori 2)"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Titulli i raportit"
              className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <textarea
              rows={2}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Përmbledhja e përgjithshme..."
              className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <textarea
              rows={2}
              value={achievements}
              onChange={(e) => setAchievements(e.target.value)}
              placeholder="Arritjet kryesore..."
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <textarea
              rows={2}
              value={challenges}
              onChange={(e) => setChallenges(e.target.value)}
              placeholder="Sfidat / pengesat..."
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <textarea
              rows={2}
              value={nextSteps}
              onChange={(e) => setNextSteps(e.target.value)}
              placeholder="Hapat e radhës / nevojat për pajisje..."
              className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="sm:col-span-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-700"
              >
                Anulo
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {busy ? 'Duke ruajtur...' : 'Ruaj draftin'}
              </button>
            </div>
          </form>
        )}

        {loading ? (
          <div className="mt-4 text-sm text-slate-500">Duke ngarkuar raportet...</div>
        ) : reports.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">
            Nuk ka ende raporte periodike për këtë klub.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-slate-100">
            {reports.map((rep) => (
              <li
                key={rep.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900">{rep.title}</span>
                    <Badge className="bg-slate-100 text-slate-700">
                      {CLUB_REPORT_TYPE_LABEL[rep.report_type]}
                    </Badge>
                    <Badge className={CLUB_REPORT_STATUS_CLASS[rep.status]}>
                      {CLUB_REPORT_STATUS_LABEL[rep.status]}
                    </Badge>
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500">
                    {rep.period_label ? `${rep.period_label} · ` : ''}
                    Shtojca: {rep.attachments_count ?? 0}
                    {rep.submitted_at ? ` · Dorëzuar: ${formatDateTime(rep.submitted_at)}` : ''}
                  </div>
                  {rep.status === 'rejected' && rep.review_note && (
                    <div className="mt-1 rounded border border-red-200 bg-red-50 px-2 py-1 text-[11px] text-red-800">
                      Komenti i Shefit të Departamentit: {rep.review_note}
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void loadReportDetail(rep.id)}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Hap detajet
                  </button>
                  {canDraftReport && (rep.status === 'draft' || rep.status === 'rejected') && (
                    <button
                      type="button"
                      onClick={() => {
                        void loadReportDetail(rep.id);
                        startEdit(rep);
                      }}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Ndrysho
                    </button>
                  )}
                  {canSubmitReport && (rep.status === 'draft' || rep.status === 'rejected') && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSubmitReport(rep)}
                      className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                    >
                      Dorëzo te Shefi
                    </button>
                  )}
                  {canDraftReport && rep.status === 'draft' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDeleteDraftReport(rep)}
                      className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-60"
                    >
                      Fshi draftin
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Detajet e raportit te zgjedhur + Snapshot-et JSONB + Shtojcat MinIO */}
      {selectedReport && (
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-base font-semibold text-slate-900">{selectedReport.title}</h4>
                <Badge className="bg-slate-100 text-slate-700">
                  {CLUB_REPORT_TYPE_LABEL[selectedReport.report_type]}
                </Badge>
                <Badge className={CLUB_REPORT_STATUS_CLASS[selectedReport.status]}>
                  {CLUB_REPORT_STATUS_LABEL[selectedReport.status]}
                </Badge>
              </div>
              {selectedReport.review_note && (
                <p className="mt-1 text-xs text-slate-600">
                  Shënim shqyrtimi: {selectedReport.review_note}
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {canDraftReport && selectedReport.status === 'draft' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleDeleteDraftReport(selectedReport)}
                  className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-60"
                >
                  Fshi draftin
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setSelectedReport(null);
                  setEditingReportId(null);
                }}
                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-50"
              >
                Mbyll
              </button>
            </div>
          </div>

          {editingReportId === selectedReport.id &&
          canDraftReport &&
          (selectedReport.status === 'draft' || selectedReport.status === 'rejected') ? (
            <form
              onSubmit={handleUpdateReport}
              className="grid grid-cols-1 gap-3 rounded-lg border border-blue-200 bg-blue-50/50 p-4 sm:grid-cols-2"
            >
              <input
                value={editPeriodLabel}
                onChange={(e) => setEditPeriodLabel(e.target.value)}
                placeholder="Etiketa e periudhës"
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              />
              <input
                required
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                placeholder="Titulli"
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              />
              <textarea
                rows={2}
                value={editSummary}
                onChange={(e) => setEditSummary(e.target.value)}
                placeholder="Përmbledhja..."
                className="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              />
              <textarea
                rows={2}
                value={editAchievements}
                onChange={(e) => setEditAchievements(e.target.value)}
                placeholder="Arritjet..."
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              />
              <textarea
                rows={2}
                value={editChallenges}
                onChange={(e) => setEditChallenges(e.target.value)}
                placeholder="Sfidat..."
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              />
              <textarea
                rows={2}
                value={editNextSteps}
                onChange={(e) => setEditNextSteps(e.target.value)}
                placeholder="Hapat e radhës..."
                className="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              />
              <div className="sm:col-span-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingReportId(null)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs text-slate-700"
                >
                  Anulo
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  Ruaj ndryshimet
                </button>
              </div>
            </form>
          ) : (
            <div className="grid grid-cols-1 gap-3 text-xs text-slate-700 sm:grid-cols-2">
              <div className="rounded-lg bg-slate-50 p-3 sm:col-span-2">
                <div className="font-semibold text-slate-800">Përmbledhja</div>
                <p className="mt-1 whitespace-pre-wrap">{selectedReport.summary || '—'}</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <div className="font-semibold text-slate-800">Arritjet</div>
                <p className="mt-1 whitespace-pre-wrap">{selectedReport.achievements || '—'}</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <div className="font-semibold text-slate-800">Sfidat</div>
                <p className="mt-1 whitespace-pre-wrap">{selectedReport.challenges || '—'}</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3 sm:col-span-2">
                <div className="font-semibold text-slate-800">Hapat e radhës</div>
                <p className="mt-1 whitespace-pre-wrap">{selectedReport.next_steps || '—'}</p>
              </div>
            </div>
          )}

          {/* Fotografia e statistikave (stats_snapshot) */}
          <div className="border-t border-slate-100 pt-4">
            <h5 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Snapshot i statistikave {statEntries.academic_year_code ? `(${String(statEntries.academic_year_code)})` : ''}
            </h5>
            <div className="mt-2 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
              <div className="rounded-lg border border-slate-200 p-2.5">
                <div className="text-slate-500">Nxënës aktivë</div>
                <div className="mt-1 text-base font-semibold text-slate-900">
                  {String(statEntries.active_students ?? 0)}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 p-2.5">
                <div className="text-slate-500">Mësues</div>
                <div className="mt-1 text-base font-semibold text-slate-900">
                  {String(statEntries.active_teachers ?? 0)}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 p-2.5">
                <div className="text-slate-500">Materiale aktive</div>
                <div className="mt-1 text-base font-semibold text-slate-900">
                  {String(statEntries.active_materials_count ?? 0)}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 p-2.5">
                <div className="text-slate-500">Projekte / Vlerësime</div>
                <div className="mt-1 text-base font-semibold text-slate-900">
                  {String(statEntries.projects_total ?? 0)} / {String(statEntries.projects_approved_or_evaluated ?? 0)}
                </div>
              </div>
            </div>
          </div>

          {/* Fotografia e pajisjeve (equipment_snapshot) */}
          <div className="border-t border-slate-100 pt-4">
            <h5 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Snapshot i pajisjeve ({equipEntries.length})
            </h5>
            {equipEntries.length === 0 ? (
              <p className="mt-1 text-xs text-slate-500">Asnjë pajisje aktive në momentin e snapshot-it.</p>
            ) : (
              <div className="mt-2 overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-2.5 py-1.5 font-medium">Pajisja</th>
                      <th className="px-2.5 py-1.5 font-medium">Sasia</th>
                      <th className="px-2.5 py-1.5 font-medium">Gjendja</th>
                      <th className="px-2.5 py-1.5 font-medium">Vendndodhja</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {equipEntries.map((eq, idx) => (
                      <tr key={String(eq.id ?? idx)}>
                        <td className="px-2.5 py-1.5 font-medium text-slate-800">
                          {String(eq.name ?? '—')}
                        </td>
                        <td className="px-2.5 py-1.5">
                          {String(eq.quantity ?? 1)} {String(eq.unit ?? 'copë')}
                        </td>
                        <td className="px-2.5 py-1.5">
                          {EQUIPMENT_CONDITION_LABEL[
                            (eq.condition_status as EquipmentConditionStatus) ?? 'functional'
                          ] ?? String(eq.condition_status ?? '—')}
                        </td>
                        <td className="px-2.5 py-1.5">{String(eq.location ?? '—')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Shtojcat PDF / DOCX / XLSX ne MinIO */}
          <div className="border-t border-slate-100 pt-4">
            <h5 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Shtojcat (PDF / DOCX / XLSX)
            </h5>
            {selectedFiles.length === 0 ? (
              <p className="mt-1 text-xs text-slate-500">Asnjë skedar i bashkangjitur.</p>
            ) : (
              <ul className="mt-2 divide-y divide-slate-100 text-xs">
                {selectedFiles.map((f) => (
                  <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <div>
                      <span className="font-medium text-slate-800">{f.original_filename}</span>
                      <span className="ml-2 text-slate-500">({formatBytes(f.size_bytes)})</span>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => void handleDownloadFile(f.id)}
                        className="rounded bg-blue-50 px-2.5 py-1 font-semibold text-blue-700 hover:bg-blue-100"
                      >
                        Shkarko
                      </button>
                      {canDraftReport &&
                        (selectedReport.status === 'draft' ||
                          selectedReport.status === 'rejected') && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteFile(f.id)}
                            className="rounded border border-red-200 px-2.5 py-1 font-medium text-red-700 hover:bg-red-50"
                          >
                            Hiq
                          </button>
                        )}
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {canDraftReport &&
              (selectedReport.status === 'draft' || selectedReport.status === 'rejected') && (
                <form
                  onSubmit={handleUploadAttachment}
                  className="mt-3 flex flex-wrap items-center gap-2"
                >
                  <input
                    type="file"
                    accept=".pdf,.docx,.xlsx"
                    onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
                    className="text-xs text-slate-700"
                  />
                  <button
                    type="submit"
                    disabled={!uploadFile || uploading}
                    className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-900 disabled:opacity-60"
                  >
                    {uploading ? `Duke ngarkuar (${uploadProgress}%)...` : 'Ngarko shtojcën'}
                  </button>
                </form>
              )}
          </div>

          {/* Paneli i shqyrtimit per Shef_Departamenti / Admin */}
          {canReviewReport && selectedReport.status === 'submitted' && (
            <div className="space-y-2 border-t border-amber-200 bg-amber-50 p-4 rounded-lg text-xs">
              <div className="font-semibold text-amber-900">
                Shqyrtimi i raportit nga Shefi i Departamentit
              </div>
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
                  disabled={busy}
                  onClick={() => void handleReviewReport(selectedReport, 'approved')}
                  className="rounded-lg bg-emerald-600 px-3.5 py-1.5 font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  Aprovo raportin
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleReviewReport(selectedReport, 'rejected')}
                  className="rounded-lg border border-red-300 bg-white px-3.5 py-1.5 font-medium text-red-700 hover:bg-red-50 disabled:opacity-60"
                >
                  Refuzo / Kthe me koment
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
