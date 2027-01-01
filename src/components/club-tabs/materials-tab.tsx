'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Badge } from '@/components/badge';
import { QuizzesPanel } from '@/components/quizzes-panel';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import {
  MATERIAL_PROGRESS_CLASS,
  MATERIAL_PROGRESS_LABEL,
  MATERIAL_STATUS_CLASS,
  MATERIAL_STATUS_LABEL,
  TARGET_LEVEL_CLASS,
  TARGET_LEVEL_LABEL,
  VISIBILITY_LABEL,
} from '@/lib/format';
import { uploadFileTwoPhase } from '@/lib/upload';
import type {
  ClubMaterialProgressSummary,
  ClubModule,
  MaterialItem,
  TargetLevel,
  Visibility,
} from '@/lib/types';

export function ClubMaterialsTab({
  clubId,
  isArchived,
  isStudent,
  isActiveMember = true,
  canManageModules,
  canUploadMaterial,
  canPublishMaterial,
  canApproveMaterial,
  canDeleteMaterial,
  canManageQuizzes = false,
  canDraftQuizzes = false,
  onLevelChanged,
}: {
  clubId: string;
  isArchived: boolean;
  isStudent: boolean;
  isActiveMember?: boolean;
  canManageModules: boolean;
  canUploadMaterial: boolean;
  canPublishMaterial: boolean;
  canApproveMaterial: boolean;
  canDeleteMaterial: boolean;
  canManageQuizzes?: boolean;
  canDraftQuizzes?: boolean;
  onLevelChanged?: () => void;
}) {
  const [modules, setModules] = useState<ClubModule[]>([]);
  const [materials, setMaterials] = useState<MaterialItem[]>([]);
  const [progressSummary, setProgressSummary] = useState<ClubMaterialProgressSummary | null>(null);
  const [completingMatId, setCompletingMatId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Module form
  const [modTitle, setModTitle] = useState('');
  const [modDesc, setModDesc] = useState('');

  // Gjendja e editimit per nje modul ekzistues (PATCH /api/v1/modules/:moduleId)
  const [editingModId, setEditingModId] = useState<string | null>(null);
  const [editModTitle, setEditModTitle] = useState('');
  const [editModDesc, setEditModDesc] = useState('');
  const [editModOrder, setEditModOrder] = useState('0');

  // Gjendja e editimit per nje material ekzistues (PATCH /api/v1/materials/:materialId)
  const [editingMatId, setEditingMatId] = useState<string | null>(null);
  const [editMatModuleId, setEditMatModuleId] = useState('');
  const [editMatTitle, setEditMatTitle] = useState('');
  const [editMatDesc, setEditMatDesc] = useState('');
  const [editMatVis, setEditMatVis] = useState<Visibility>('club_only');
  const [editMatTargetVis, setEditMatTargetVis] = useState<'club_only' | 'school_public'>('club_only');
  const [editMatPublishAt, setEditMatPublishAt] = useState('');
  const [editMatExtUrl, setEditMatExtUrl] = useState('');
  const [editMatTargetLevel, setEditMatTargetLevel] = useState<TargetLevel>('easy');
  const [editMatRequired, setEditMatRequired] = useState(false);

  // Material form
  const [showUpload, setShowUpload] = useState(false);
  const [matModuleId, setMatModuleId] = useState('');
  const [matTitle, setMatTitle] = useState('');
  const [matDesc, setMatDesc] = useState('');
  // Pa lejen material.publish, parazgjedhja detyrohet ne 'draft' per perputhje me backend-in
  const [matVis, setMatVis] = useState<Visibility>(canPublishMaterial ? 'club_only' : 'draft');
  // Dukshmeria e synuar pas publikimit automatik per materialet 'scheduled'
  const [matTargetVis, setMatTargetVis] = useState<'club_only' | 'school_public'>('club_only');
  const [matPublishAt, setMatPublishAt] = useState('');
  const [matExtUrl, setMatExtUrl] = useState('');
  // Fushat e Shtreses 2 per gamification (Easy -> Medium -> Hard -> Legendary)
  const [matTargetLevel, setMatTargetLevel] = useState<TargetLevel>('easy');
  const [matRequired, setMatRequired] = useState(false);
  const [matFile, setMatFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<number>(0);
  const [uploading, setUploading] = useState(false);

  // Gjendja e shqyrtimit departamental te materialit school_public (Shef_Departamenti / Admin)
  const [rejectingMatId, setRejectingMatId] = useState<string | null>(null);
  const [rejectMatNote, setRejectMatNote] = useState('');
  const [reviewingMatId, setReviewingMatId] = useState<string | null>(null);

  // Sinkronizo vleren e dukshmerise nese leja material.publish ndryshon pas ngarkimit
  useEffect(() => {
    if (!canPublishMaterial && matVis !== 'draft') {
      setMatVis('draft');
    }
  }, [canPublishMaterial, matVis]);

  // Gjurmimi i progresit dhe kuizet vlejne vetem per nxenesit anetare aktive te ketij klubi
  const isTrackedStudent = isStudent && isActiveMember;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [mRes, matRes, progRes] = await Promise.all([
        apiRequest<{ modules: ClubModule[] }>(`/clubs/${clubId}/modules`),
        apiRequest<{ materials: MaterialItem[] }>(`/clubs/${clubId}/materials`),
        isTrackedStudent
          ? apiRequest<ClubMaterialProgressSummary>(
              `/clubs/${clubId}/materials/progress?target_level=easy`,
            ).catch(() => null)
          : Promise.resolve(null),
      ]);
      setModules(mRes.modules);
      setMaterials(matRes.materials);
      setProgressSummary(progRes);
      if (mRes.modules.length > 0) {
        setMatModuleId((prev) => prev || mRes.modules[0].id);
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Nuk u ngarkuan materialet.',
      });
    } finally {
      setLoading(false);
    }
  }, [clubId, isTrackedStudent]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleAddModule(e: React.FormEvent) {
    e.preventDefault();
    if (!modTitle.trim()) return;
    setFeedback(null);
    try {
      await apiRequest(`/clubs/${clubId}/modules`, {
        method: 'POST',
        body: JSON.stringify({
          title: modTitle.trim(),
          description: modDesc.trim(),
          sort_order: modules.length,
        }),
      });
      setModTitle('');
      setModDesc('');
      setFeedback({ type: 'ok', text: 'Moduli u shtua.' });
      await load();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi shtimi i modulit.',
      });
    }
  }

  async function handleCreateMaterial(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setUploading(true);
    setProgress(0);

    try {
      const effectiveVis: Visibility = canPublishMaterial ? matVis : 'draft';
      const created = await apiRequest<{ material: MaterialItem }>(`/clubs/${clubId}/materials`, {
        method: 'POST',
        body: JSON.stringify({
          module_id: matModuleId,
          title: matTitle.trim(),
          description: matDesc.trim(),
          visibility: effectiveVis,
          // Dergo target_visibility vetem per materialet e planifikuara (scheduled)
          ...(effectiveVis === 'scheduled' ? { target_visibility: matTargetVis } : {}),
          publish_at:
            effectiveVis === 'scheduled' && matPublishAt
              ? new Date(matPublishAt).toISOString()
              : null,
          external_url: matExtUrl.trim() || null,
          target_level: matTargetLevel,
          is_required_for_level_up: matRequired,
        }),
      });

      if (matFile) {
        await uploadFileTwoPhase({
          clubId,
          ownerType: 'material',
          ownerId: created.material.id,
          file: matFile,
          onProgress: setProgress,
        });
      }

      setMatTitle('');
      setMatDesc('');
      setMatExtUrl('');
      setMatPublishAt('');
      setMatTargetVis('club_only');
      setMatTargetLevel('easy');
      setMatRequired(false);
      setMatFile(null);
      setShowUpload(false);
      setFeedback({
        type: 'ok',
        text:
          created.material.status === 'pending_approval'
            ? 'Materiali school_public u dërgua te Shefi i Departamentit për miratim.'
            : 'Materiali u ruajt dhe u publikua sipas dukshmërisë.',
      });
      await load();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Dështoi ngarkimi i materialit.',
      });
    } finally {
      setUploading(false);
    }
  }

  async function handleDownload(materialId: string) {
    setFeedback(null);
    try {
      const res = await apiRequest<{ download_url: string }>(
        `/materials/${materialId}/download`,
      );
      window.open(res.download_url, '_blank', 'noopener,noreferrer');
      // Rifresko qe gjendja e leximit (in_progress) te pasqyrohet menjehere vetem per anetaret
      if (isTrackedStudent) {
        void load();
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Nuk u arrit shkarkimi.',
      });
    }
  }

  // Regjistron hapjen e nje linku te jashtem (status = 'in_progress') vetem per anetaret e klubit
  async function handleTrackOpen(materialId: string) {
    if (!isTrackedStudent) return;
    await apiRequest(`/materials/${materialId}/open`, { method: 'POST' }).catch(() => undefined);
    void load();
  }

  // Hapi 2 i gjurmimit: konfirmimi eksplicit "Sheno si te lexuar" (status = 'completed')
  async function handleMarkComplete(mat: MaterialItem) {
    setFeedback(null);
    setCompletingMatId(mat.id);
    try {
      const res = await apiRequest<{
        promoted_to_level?: string | null;
        member_only_tracking?: boolean;
      }>(`/materials/${mat.id}/complete`, { method: 'POST' });
      if (res.member_only_tracking) {
        setFeedback({
          type: 'ok',
          text: 'Progresi i leximit dhe avancimi i nivelit regjistrohen vetëm për anëtarët aktivë të klubit.',
        });
      } else {
        setFeedback({
          type: 'ok',
          text: res.promoted_to_level
            ? `Materiali "${mat.title}" u përfundua! Urime — u ngjitët automatikisht në nivelin ${res.promoted_to_level.toUpperCase()}!`
            : `Materiali "${mat.title}" u shënua si i lexuar / i përfunduar.`,
        });
      }
      await load();
      if (res.promoted_to_level) {
        onLevelChanged?.();
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'Nuk u arrit shënimi i materialit si i lexuar.',
      });
    } finally {
      setCompletingMatId(null);
    }
  }

  // Konverton nje timestamp ISO ne vleren qe pret input type="datetime-local"
  function toDateTimeLocal(iso: string | null): string {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  // Hap formularin e editimit per nje modul
  function startEditModule(mod: ClubModule) {
    setEditingModId(mod.id);
    setEditModTitle(mod.title);
    setEditModDesc(mod.description ?? '');
    setEditModOrder(String(mod.sort_order));
    setFeedback(null);
  }

  // Ruan ndryshimet e modulit (PATCH /api/v1/modules/:moduleId)
  async function handleUpdateModule(e: React.FormEvent) {
    e.preventDefault();
    if (!editingModId || !editModTitle.trim()) return;
    setFeedback(null);
    try {
      await apiRequest(`/modules/${editingModId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: editModTitle.trim(),
          description: editModDesc.trim(),
          sort_order: Math.max(0, Number(editModOrder) || 0),
        }),
      });
      setEditingModId(null);
      setFeedback({ type: 'ok', text: 'Moduli u përditësua.' });
      await load();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi përditësimi i modulit.',
      });
    }
  }

  // Fshin nje modul (bllokohet me 409 MODULE_NOT_EMPTY nese ka materiale aktive)
  async function handleDeleteModule(mod: ClubModule) {
    if (
      !window.confirm(
        `Jeni i sigurt që dëshironi të fshini modulin "${mod.title}"? (Moduli duhet të mos ketë materiale aktive.)`,
      )
    ) {
      return;
    }
    setFeedback(null);
    try {
      await apiRequest(`/modules/${mod.id}`, { method: 'DELETE' });
      if (editingModId === mod.id) setEditingModId(null);
      setFeedback({ type: 'ok', text: `Moduli "${mod.title}" u fshi.` });
      await load();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi fshirja e modulit.',
      });
    }
  }

  // Hap formularin e editimit per nje material ekzistues
  function startEditMaterial(mat: MaterialItem) {
    setEditingMatId(mat.id);
    setEditMatModuleId(mat.module_id);
    setEditMatTitle(mat.title);
    setEditMatDesc(mat.description ?? '');
    setEditMatVis(mat.visibility);
    setEditMatTargetVis(mat.target_visibility ?? 'club_only');
    setEditMatPublishAt(toDateTimeLocal(mat.publish_at));
    setEditMatExtUrl(mat.external_url ?? '');
    setEditMatTargetLevel(mat.target_level ?? 'easy');
    setEditMatRequired(Boolean(mat.is_required_for_level_up));
    setFeedback(null);
  }

  // Ruan ndryshimet e materialit (PATCH /api/v1/materials/:materialId)
  async function handleUpdateMaterial(e: React.FormEvent) {
    e.preventDefault();
    if (!editingMatId || !editMatTitle.trim()) return;
    setFeedback(null);
    try {
      const updatedRes = await apiRequest<{ material: MaterialItem }>(`/materials/${editingMatId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          module_id: editMatModuleId,
          title: editMatTitle.trim(),
          description: editMatDesc.trim(),
          // Pa material.publish mos dergo fushat e publikimit qe PATCH te kalojne me material.upload
          ...(canPublishMaterial
            ? {
                visibility: editMatVis,
                ...(editMatVis === 'scheduled'
                  ? {
                      target_visibility: editMatTargetVis,
                      publish_at: editMatPublishAt
                        ? new Date(editMatPublishAt).toISOString()
                        : null,
                    }
                  : { publish_at: null }),
              }
            : {}),
          external_url: editMatExtUrl.trim() || null,
          target_level: editMatTargetLevel,
          is_required_for_level_up: editMatRequired,
        }),
      });
      setEditingMatId(null);
      setFeedback({
        type: 'ok',
        text:
          updatedRes.material.status === 'pending_approval'
            ? 'Materiali u përditësua dhe u dërgua për miratim te Shefi i Departamentit.'
            : 'Materiali u përditësua.',
      });
      await load();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi përditësimi i materialit.',
      });
    }
  }

  // Aprovimi ose kthimi per rishikim i materialit school_public nga Shef_Departamenti / Admin
  async function handleReviewMaterial(
    mat: MaterialItem,
    decision: 'approve' | 'reject',
    note?: string,
  ) {
    setFeedback(null);
    setReviewingMatId(mat.id);
    try {
      await apiRequest(`/materials/${mat.id}/review`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          ...(note && note.trim() ? { review_note: note.trim() } : {}),
        }),
      });
      setRejectingMatId(null);
      setRejectMatNote('');
      setFeedback({
        type: 'ok',
        text:
          decision === 'approve'
            ? `Materiali "${mat.title}" u aprovua.`
            : `Materiali "${mat.title}" u kthye për rishikim.`,
      });
      await load();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi shqyrtimi i materialit.',
      });
    } finally {
      setReviewingMatId(null);
    }
  }

  // Arkivon/fshin (soft-delete) nje material; skedaret ne MinIO ruhen per audit/backup
  async function handleDeleteMaterial(mat: MaterialItem) {
    if (
      !window.confirm(
        `Jeni i sigurt që dëshironi të fshini materialin "${mat.title}"?`,
      )
    ) {
      return;
    }
    setFeedback(null);
    try {
      await apiRequest(`/materials/${mat.id}`, { method: 'DELETE' });
      if (editingMatId === mat.id) setEditingMatId(null);
      setFeedback({ type: 'ok', text: `Materiali "${mat.title}" u fshi.` });
      await load();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi fshirja e materialit.',
      });
    }
  }

  if (loading) {
    return <div className="py-6 text-sm text-slate-500">Duke ngarkuar materialet...</div>;
  }

  const progCompleted = progressSummary?.my_progress?.completed_total ?? 0;
  const progTotal = progressSummary?.total_active ?? 0;
  const progReqCompleted = progressSummary?.my_progress?.required_completed ?? 0;
  const progReqTotal = progressSummary?.required_total ?? 0;
  const progPct = progTotal > 0 ? Math.min(100, Math.round((progCompleted / progTotal) * 100)) : 0;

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

      {/* Shiriti i progresit te leximit per nxenesin anetar aktiv (Shtresa 2 — Niveli Easy) */}
      {isTrackedStudent && progressSummary && progTotal > 0 && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-emerald-950">
              Progresi juaj i leximit në klub (Niveli Easy)
            </span>
            <span className="font-medium text-emerald-900">
              {progCompleted} / {progTotal} materiale ({progPct}%)
              {progReqTotal > 0
                ? ` · Të detyrueshme: ${progReqCompleted} / ${progReqTotal}`
                : ''}
            </span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-emerald-200/70">
            <div
              className="h-full rounded-full bg-emerald-600 transition-all"
              style={{ width: `${progPct}%` }}
            />
          </div>
        </div>
      )}

      {(canManageModules || canUploadMaterial) && !isArchived && (
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">Menaxhimi i kurrikulës & materialeve</h3>
            {canUploadMaterial && modules.length > 0 && (
              <button
                type="button"
                onClick={() => setShowUpload((v) => !v)}
                className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
              >
                {showUpload ? 'Mbyll' : '+ Ngarko material'}
              </button>
            )}
          </div>

          {canManageModules && (
            <form onSubmit={handleAddModule} className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <input
                value={modTitle}
                onChange={(e) => setModTitle(e.target.value)}
                placeholder="Modul i ri (p.sh. Java 1: Hyrje)"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                value={modDesc}
                onChange={(e) => setModDesc(e.target.value)}
                placeholder="Përshkrim i shkurtër"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
              >
                + Shto modul
              </button>
            </form>
          )}

          {canUploadMaterial && showUpload && (
            <form
              onSubmit={handleCreateMaterial}
              className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 md:grid-cols-2"
            >
              <select
                required
                value={matModuleId}
                onChange={(e) => setMatModuleId(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {modules.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title}
                  </option>
                ))}
              </select>
              <input
                required
                value={matTitle}
                onChange={(e) => setMatTitle(e.target.value)}
                placeholder="Titulli i materialit"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <select
                value={matVis}
                onChange={(e) => setMatVis(e.target.value as Visibility)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="draft">Draft</option>
                <option value="club_only" disabled={!canPublishMaterial}>
                  Vetëm klubi (Club_Only)
                </option>
                <option value="school_public" disabled={!canPublishMaterial}>
                  Publik për shkollën (School_Public)
                </option>
                <option value="scheduled" disabled={!canPublishMaterial}>
                  I planifikuar (Scheduled)
                </option>
              </select>
              {!canPublishMaterial && (
                <p className="md:col-span-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  Ju keni leje vetëm për ngarkimin e materialeve si <strong>Draft</strong>. Publikimi ose planifikimi kërkon lejen <code>material.publish</code> nga mësuesi i klubit.
                </p>
              )}
              {matVis === 'scheduled' ? (
                <input
                  required
                  type="datetime-local"
                  value={matPublishAt}
                  onChange={(e) => setMatPublishAt(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              ) : (
                <input
                  type="url"
                  value={matExtUrl}
                  onChange={(e) => setMatExtUrl(e.target.value)}
                  placeholder="Link i jashtëm opsional (https://...)"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              )}
              {matVis === 'scheduled' && (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Dukshmëria pas publikimit automatik
                    </label>
                    <select
                      value={matTargetVis}
                      onChange={(e) =>
                        setMatTargetVis(e.target.value as 'club_only' | 'school_public')
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    >
                      <option value="club_only">Vetëm anëtarët e klubit</option>
                      <option value="school_public">Publik për shkollën</option>
                    </select>
                  </div>
                  <div className="flex flex-col justify-end">
                    <input
                      type="url"
                      value={matExtUrl}
                      onChange={(e) => setMatExtUrl(e.target.value)}
                      placeholder="Link i jashtëm opsional (https://...)"
                      className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </>
              )}
              <textarea
                rows={2}
                value={matDesc}
                onChange={(e) => setMatDesc(e.target.value)}
                placeholder="Përshkrimi..."
                className="md:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Niveli i materialit
                </label>
                <select
                  value={matTargetLevel}
                  onChange={(e) => setMatTargetLevel(e.target.value as TargetLevel)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {(Object.keys(TARGET_LEVEL_LABEL) as TargetLevel[]).map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {TARGET_LEVEL_LABEL[lvl]}
                    </option>
                  ))}
                </select>
              </div>
              <label className="flex items-center gap-2 self-end rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={matRequired}
                  onChange={(e) => setMatRequired(e.target.checked)}
                />
                E detyrueshme për kalim niveli
              </label>
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-700">
                  Skedari (deri 100 MB — ngarkohet direkt në MinIO)
                </label>
                <input
                  type="file"
                  onChange={(e) => setMatFile(e.target.files?.[0] ?? null)}
                  className="mt-1 block w-full text-sm text-slate-700"
                />
              </div>

              {uploading && matFile && (
                <div className="md:col-span-2">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full bg-blue-600 transition-all"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                  <div className="mt-1 text-xs text-slate-500">Duke ngarkuar: {progress}%</div>
                </div>
              )}

              <div className="md:col-span-2 flex justify-end">
                <button
                  type="submit"
                  disabled={uploading}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {uploading ? 'Duke ruajtur...' : 'Ruaj materialin'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {modules.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
          Ky klub nuk ka ende module ose materiale mësimore.
        </div>
      ) : (
        modules.map((mod) => {
          const modMaterials = materials.filter((m) => m.module_id === mod.id);
          return (
            <section key={mod.id} className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">{mod.title}</h3>
                  {mod.description && (
                    <p className="mt-1 text-xs text-slate-500">{mod.description}</p>
                  )}
                </div>
                {canManageModules && !isArchived && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => startEditModule(mod)}
                      className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Ndrysho
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteModule(mod)}
                      className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                    >
                      Fshi
                    </button>
                  </div>
                )}
              </div>

              {editingModId === mod.id && canManageModules && !isArchived && (
                <form
                  onSubmit={handleUpdateModule}
                  className="mt-3 grid grid-cols-1 gap-2 rounded-lg border border-blue-200 bg-blue-50/50 p-3 sm:grid-cols-4"
                >
                  <input
                    required
                    value={editModTitle}
                    onChange={(e) => setEditModTitle(e.target.value)}
                    placeholder="Titulli i modulit"
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  />
                  <input
                    value={editModDesc}
                    onChange={(e) => setEditModDesc(e.target.value)}
                    placeholder="Përshkrimi"
                    className="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  />
                  <input
                    type="number"
                    min={0}
                    value={editModOrder}
                    onChange={(e) => setEditModOrder(e.target.value)}
                    placeholder="Renditja"
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  />
                  <div className="sm:col-span-4 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingModId(null)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700"
                    >
                      Anulo
                    </button>
                    <button
                      type="submit"
                      className="rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      Ruaj modulin
                    </button>
                  </div>
                </form>
              )}

              {modMaterials.length === 0 ? (
                <p className="mt-3 text-xs text-slate-400">Asnjë material në këtë modul.</p>
              ) : (
                <ul className="mt-4 divide-y divide-slate-100">
                  {modMaterials.map((mat) => (
                    <li key={mat.id} className="space-y-3 py-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-medium text-slate-900">{mat.title}</span>
                            <Badge className="bg-slate-100 text-slate-700">
                              {VISIBILITY_LABEL[mat.visibility]}
                            </Badge>
                            {mat.target_level && (
                              <Badge className={TARGET_LEVEL_CLASS[mat.target_level]}>
                                {TARGET_LEVEL_LABEL[mat.target_level]}
                              </Badge>
                            )}
                            {mat.is_required_for_level_up && (
                              <Badge className="bg-amber-50 text-amber-800">
                                E detyrueshme
                              </Badge>
                            )}
                            {isTrackedStudent && mat.my_progress && (
                              <Badge className={MATERIAL_PROGRESS_CLASS[mat.my_progress.status]}>
                                {MATERIAL_PROGRESS_LABEL[mat.my_progress.status]}
                              </Badge>
                            )}
                            {mat.status !== 'active' && (
                              <Badge className={MATERIAL_STATUS_CLASS[mat.status]}>
                                {MATERIAL_STATUS_LABEL[mat.status]}
                              </Badge>
                            )}
                          </div>
                          {mat.description && (
                            <p className="mt-0.5 text-xs text-slate-600">{mat.description}</p>
                          )}
                          {mat.status === 'pending_approval' && (
                            <p className="mt-1 text-[11px] text-amber-800">
                              Pret miratimin e Shefit të Departamentit për t&apos;u publikuar për gjithë shkollën.
                            </p>
                          )}
                          {mat.status === 'rejected' && mat.review_note && (
                            <p className="mt-1 rounded border border-red-200 bg-red-50 px-2 py-1 text-[11px] text-red-800">
                              Komenti i Shefit të Departamentit: {mat.review_note}
                            </p>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {mat.external_url && (
                            <a
                              href={mat.external_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => void handleTrackOpen(mat.id)}
                              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              Hap linkun
                            </a>
                          )}
                          {mat.latest_file_id && (
                            <button
                              type="button"
                              onClick={() => void handleDownload(mat.id)}
                              className="rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                            >
                              Shkarko
                            </button>
                          )}
                          {isTrackedStudent &&
                            mat.status === 'active' &&
                            mat.my_progress?.status !== 'completed' && (
                              <button
                                type="button"
                                disabled={completingMatId === mat.id}
                                onClick={() => void handleMarkComplete(mat)}
                                className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                              >
                                {completingMatId === mat.id
                                  ? 'Duke ruajtur...'
                                  : 'Shëno si të lexuar'}
                              </button>
                            )}
                          {canApproveMaterial && !isArchived && mat.status === 'pending_approval' && (
                            <>
                              <button
                                type="button"
                                disabled={reviewingMatId === mat.id}
                                onClick={() => void handleReviewMaterial(mat, 'approve')}
                                className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                              >
                                Aprovo
                              </button>
                              <button
                                type="button"
                                disabled={reviewingMatId === mat.id}
                                onClick={() => {
                                  setRejectingMatId(mat.id);
                                  setRejectMatNote('');
                                }}
                                className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-60"
                              >
                                Refuzo
                              </button>
                            </>
                          )}
                          {canUploadMaterial && !isArchived && (
                            <button
                              type="button"
                              onClick={() => startEditMaterial(mat)}
                              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              Ndrysho
                            </button>
                          )}
                          {canDeleteMaterial && !isArchived && (
                            <button
                              type="button"
                              onClick={() => void handleDeleteMaterial(mat)}
                              className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                            >
                              Fshi
                            </button>
                          )}
                        </div>
                      </div>

                      {rejectingMatId === mat.id && canApproveMaterial && !isArchived && (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (!rejectMatNote.trim()) return;
                            void handleReviewMaterial(mat, 'reject', rejectMatNote);
                          }}
                          className="space-y-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs"
                        >
                          <div className="font-semibold text-red-900">
                            Kthe për rishikim materialin &quot;{mat.title}&quot;
                          </div>
                          <textarea
                            required
                            rows={2}
                            value={rejectMatNote}
                            onChange={(e) => setRejectMatNote(e.target.value)}
                            placeholder="Shkruani komentin e refuzimit (i detyrueshëm)..."
                            className="w-full rounded border border-red-200 bg-white px-3 py-1.5 text-xs"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setRejectingMatId(null);
                                setRejectMatNote('');
                              }}
                              className="rounded border border-slate-300 bg-white px-3 py-1 text-xs text-slate-700"
                            >
                              Anulo
                            </button>
                            <button
                              type="submit"
                              disabled={!rejectMatNote.trim() || reviewingMatId === mat.id}
                              className="rounded bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                            >
                              Konfirmo refuzimin
                            </button>
                          </div>
                        </form>
                      )}

                      {editingMatId === mat.id && canUploadMaterial && !isArchived && (
                        <form
                          onSubmit={handleUpdateMaterial}
                          className="grid grid-cols-1 gap-2 rounded-lg border border-blue-200 bg-blue-50/50 p-3 md:grid-cols-2"
                        >
                          <select
                            required
                            value={editMatModuleId}
                            onChange={(e) => setEditMatModuleId(e.target.value)}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                          >
                            {modules.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.title}
                              </option>
                            ))}
                          </select>
                          <input
                            required
                            value={editMatTitle}
                            onChange={(e) => setEditMatTitle(e.target.value)}
                            placeholder="Titulli i materialit"
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                          />
                          <select
                            value={editMatVis}
                            disabled={!canPublishMaterial}
                            onChange={(e) => setEditMatVis(e.target.value as Visibility)}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs disabled:bg-slate-100 disabled:text-slate-500"
                          >
                            <option value="draft">Draft</option>
                            <option value="club_only" disabled={!canPublishMaterial}>
                              Vetëm klubi (Club_Only)
                            </option>
                            <option value="school_public" disabled={!canPublishMaterial}>
                              Publik për shkollën (School_Public)
                            </option>
                            <option value="scheduled" disabled={!canPublishMaterial}>
                              I planifikuar (Scheduled)
                            </option>
                          </select>
                          {!canPublishMaterial && (
                            <p className="md:col-span-2 text-[11px] text-amber-800">
                              Ndryshimi i dukshmërisë ose planifikimit kërkon lejen <code>material.publish</code>.
                            </p>
                          )}
                          {editMatVis === 'scheduled' ? (
                            <input
                              required={canPublishMaterial}
                              disabled={!canPublishMaterial}
                              type="datetime-local"
                              value={editMatPublishAt}
                              onChange={(e) => setEditMatPublishAt(e.target.value)}
                              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs disabled:bg-slate-100 disabled:text-slate-500"
                            />
                          ) : (
                            <input
                              type="url"
                              value={editMatExtUrl}
                              onChange={(e) => setEditMatExtUrl(e.target.value)}
                              placeholder="Link i jashtëm opsional (https://...)"
                              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                            />
                          )}
                          {editMatVis === 'scheduled' && (
                            <>
                              <select
                                value={editMatTargetVis}
                                disabled={!canPublishMaterial}
                                onChange={(e) =>
                                  setEditMatTargetVis(e.target.value as 'club_only' | 'school_public')
                                }
                                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs disabled:bg-slate-100 disabled:text-slate-500"
                              >
                                <option value="club_only">Vetëm anëtarët e klubit</option>
                                <option value="school_public">Publik për shkollën</option>
                              </select>
                              <input
                                type="url"
                                value={editMatExtUrl}
                                onChange={(e) => setEditMatExtUrl(e.target.value)}
                                placeholder="Link i jashtëm opsional (https://...)"
                                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                              />
                            </>
                          )}
                          <textarea
                            rows={2}
                            value={editMatDesc}
                            onChange={(e) => setEditMatDesc(e.target.value)}
                            placeholder="Përshkrimi..."
                            className="md:col-span-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                          />
                          <select
                            value={editMatTargetLevel}
                            onChange={(e) => setEditMatTargetLevel(e.target.value as TargetLevel)}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                          >
                            {(Object.keys(TARGET_LEVEL_LABEL) as TargetLevel[]).map((lvl) => (
                              <option key={lvl} value={lvl}>
                                {TARGET_LEVEL_LABEL[lvl]}
                              </option>
                            ))}
                          </select>
                          <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800">
                            <input
                              type="checkbox"
                              checked={editMatRequired}
                              onChange={(e) => setEditMatRequired(e.target.checked)}
                            />
                            E detyrueshme për kalim niveli
                          </label>
                          <div className="md:col-span-2 flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingMatId(null)}
                              className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700"
                            >
                              Anulo
                            </button>
                            <button
                              type="submit"
                              className="rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700"
                            >
                              Ruaj materialin
                            </button>
                          </div>
                        </form>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })
      )}

      {/* SHTRESA 2 — TESTET: Testet e Klubit (vetem per anetaret aktive dhe stafin) */}
      {(isActiveMember || canManageQuizzes || canDraftQuizzes) && (
        <QuizzesPanel
          scope="club"
          clubId={clubId}
          title="Testet e Klubit"
          subtitle="Kalimi i testeve të detyrueshme Easy (së bashku me materialet) ju ngre automatikisht në nivelin Medium (Viti 2)."
          isStudent={isTrackedStudent}
          canManage={canManageQuizzes && !isArchived}
          canDraft={canDraftQuizzes && !isArchived}
          onPromoted={() => {
            void load();
            onLevelChanged?.();
          }}
        />
      )}
    </div>
  );
}
