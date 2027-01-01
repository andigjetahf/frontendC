'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/components/auth-provider';
import { Badge } from '@/components/badge';
import { QuizzesPanel } from '@/components/quizzes-panel';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import {
  MATERIAL_PROGRESS_CLASS,
  MATERIAL_PROGRESS_LABEL,
  TARGET_LEVEL_CLASS,
  TARGET_LEVEL_LABEL,
} from '@/lib/format';
import { uploadFileTwoPhase } from '@/lib/upload';
import type {
  ClubItem,
  SchoolDidacticMaterial,
  SchoolDidacticModule,
  SchoolMaterialProgressSummary,
  TargetLevel,
} from '@/lib/types';

/**
 * Faqja qendrore /materials:
 *  - Shtresa 1: Bazat Didaktike te Pergjithshme (te vlefshme neper vite per te gjitha klubet).
 *    * Admin / Shef_Departamenti / Zyra_Mesimore kane CRUD te plote (module + materiale + MinIO).
 *    * Nxenesit shohin shiritin e progresit dhe kane butonin "Sheno si te lexuar / te perfunduar".
 *  - Shtresa 2: Lidhje te shpejta drejt materialeve didaktike te secilit klub.
 */
export default function MaterialsPage() {
  const { school_role } = useAuth();
  const canManageSchoolMaterials =
    school_role === 'Admin' ||
    school_role === 'Shef_Departamenti' ||
    school_role === 'Zyra_Mesimore';
  const isStudent = school_role === 'Nxenes';

  const [clubs, setClubs] = useState<ClubItem[]>([]);
  const [modules, setModules] = useState<SchoolDidacticModule[]>([]);
  const [materials, setMaterials] = useState<SchoolDidacticMaterial[]>([]);
  const [progressSummary, setProgressSummary] = useState<SchoolMaterialProgressSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [seedingDefaults, setSeedingDefaults] = useState(false);
  const [quizzesReloadKey, setQuizzesReloadKey] = useState(0);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [expandedMatId, setExpandedMatId] = useState<string | null>(null);

  // Formular shtimi moduli (Shtresa 1)
  const [modTitle, setModTitle] = useState('');
  const [modDesc, setModDesc] = useState('');
  const [modLevel, setModLevel] = useState<TargetLevel>('easy');

  // Formular editimi moduli (Shtresa 1)
  const [editingModId, setEditingModId] = useState<string | null>(null);
  const [editModTitle, setEditModTitle] = useState('');
  const [editModDesc, setEditModDesc] = useState('');
  const [editModOrder, setEditModOrder] = useState('0');
  const [editModLevel, setEditModLevel] = useState<TargetLevel>('easy');

  // Formular krijimi materiali (Shtresa 1)
  const [showCreateMat, setShowCreateMat] = useState(false);
  const [matModuleId, setMatModuleId] = useState('');
  const [matTitle, setMatTitle] = useState('');
  const [matDesc, setMatDesc] = useState('');
  const [matBody, setMatBody] = useState('');
  const [matExtUrl, setMatExtUrl] = useState('');
  const [matLevel, setMatLevel] = useState<TargetLevel>('easy');
  const [matRequired, setMatRequired] = useState(true);
  const [matVis, setMatVis] = useState<'published' | 'draft'>('published');
  const [matFile, setMatFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);

  // Formular editimi materiali (Shtresa 1)
  const [editingMatId, setEditingMatId] = useState<string | null>(null);
  const [editMatModuleId, setEditMatModuleId] = useState('');
  const [editMatTitle, setEditMatTitle] = useState('');
  const [editMatDesc, setEditMatDesc] = useState('');
  const [editMatBody, setEditMatBody] = useState('');
  const [editMatExtUrl, setEditMatExtUrl] = useState('');
  const [editMatLevel, setEditMatLevel] = useState<TargetLevel>('easy');
  const [editMatRequired, setEditMatRequired] = useState(true);
  const [editMatVis, setEditMatVis] = useState<'published' | 'draft'>('published');
  const [editMatFile, setEditMatFile] = useState<File | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [clubsRes, modRes, matRes, progRes] = await Promise.all([
        apiRequest<{ items: ClubItem[] }>('/clubs?limit=50').catch(() => ({
          items: [] as ClubItem[],
        })),
        apiRequest<{ modules: SchoolDidacticModule[] }>('/school-materials/modules').catch(() => ({
          modules: [] as SchoolDidacticModule[],
        })),
        apiRequest<{ items: SchoolDidacticMaterial[] }>('/school-materials').catch(() => ({
          items: [] as SchoolDidacticMaterial[],
        })),
        apiRequest<SchoolMaterialProgressSummary>(
          '/school-materials/progress/summary?target_level=easy',
        ).catch(() => null),
      ]);
      setClubs(clubsRes.items);
      setModules(modRes.modules);
      setMaterials(matRes.items);
      setProgressSummary(progRes);
      if (modRes.modules.length > 0) {
        setMatModuleId((prev) => prev || modRes.modules[0].id);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Ngarkon ne menyre idempotente paketen fillestare (3 module/materiale + kuizin Easy me 5 pyetje)
  async function handleSeedDefaults() {
    setFeedback(null);
    setSeedingDefaults(true);
    try {
      const res = await apiRequest<{
        created: { modules: number; materials: number; quizzes: number; questions: number };
        skipped: { modules: number; materials: number; quizzes: number };
        summary: string;
      }>('/school-materials/seed-defaults', { method: 'POST' });
      setFeedback({ type: 'ok', text: res.summary });
      await loadAll();
      // Detyro rifreskimin e <QuizzesPanel /> qe kuizi i sapokrijuar te shfaqet menjehere
      setQuizzesReloadKey((k) => k + 1);
    } catch (err) {
      setFeedback({
        type: 'err',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'Dështoi ngarkimi i paketës fillestare didaktike.',
      });
    } finally {
      setSeedingDefaults(false);
    }
  }

  // Krijim i nje moduli te ri te Shtreses 1
  async function handleAddModule(e: React.FormEvent) {
    e.preventDefault();
    if (!modTitle.trim()) return;
    setFeedback(null);
    setBusy(true);
    try {
      await apiRequest('/school-materials/modules', {
        method: 'POST',
        body: JSON.stringify({
          title: modTitle.trim(),
          description: modDesc.trim(),
          sort_order: modules.length,
          target_level: modLevel,
        }),
      });
      setModTitle('');
      setModDesc('');
      setModLevel('easy');
      setFeedback({ type: 'ok', text: 'Moduli i Bazave Didaktike u shtua.' });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi shtimi i modulit.',
      });
    } finally {
      setBusy(false);
    }
  }

  function startEditModule(mod: SchoolDidacticModule) {
    setEditingModId(mod.id);
    setEditModTitle(mod.title);
    setEditModDesc(mod.description ?? '');
    setEditModOrder(String(mod.sort_order));
    setEditModLevel(mod.target_level);
    setFeedback(null);
  }

  async function handleUpdateModule(e: React.FormEvent) {
    e.preventDefault();
    if (!editingModId || !editModTitle.trim()) return;
    setFeedback(null);
    setBusy(true);
    try {
      await apiRequest(`/school-materials/modules/${editingModId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: editModTitle.trim(),
          description: editModDesc.trim(),
          sort_order: Math.max(0, Number(editModOrder) || 0),
          target_level: editModLevel,
        }),
      });
      setEditingModId(null);
      setFeedback({ type: 'ok', text: 'Moduli u përditësua.' });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi përditësimi i modulit.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleArchiveModule(mod: SchoolDidacticModule) {
    if (!window.confirm(`Të arkivohet moduli "${mod.title}"? (Duhet të mos ketë materiale aktive.)`)) {
      return;
    }
    setFeedback(null);
    setBusy(true);
    try {
      await apiRequest(`/school-materials/modules/${mod.id}`, { method: 'DELETE' });
      if (editingModId === mod.id) setEditingModId(null);
      setFeedback({ type: 'ok', text: `Moduli "${mod.title}" u arkivua.` });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi arkivimi i modulit.',
      });
    } finally {
      setBusy(false);
    }
  }

  // Krijon material te ri te Shtreses 1 (me skedar opsional ne MinIO pa club_id)
  async function handleCreateMaterial(e: React.FormEvent) {
    e.preventDefault();
    if (!matModuleId || !matTitle.trim()) return;
    setFeedback(null);
    setBusy(true);
    setUploadProgress(0);
    try {
      const created = await apiRequest<{ material: SchoolDidacticMaterial }>('/school-materials', {
        method: 'POST',
        body: JSON.stringify({
          module_id: matModuleId,
          title: matTitle.trim(),
          description: matDesc.trim(),
          content_body: matBody,
          external_url: matExtUrl.trim() || null,
          target_level: matLevel,
          is_required_for_level_up: matRequired,
          visibility: matVis,
        }),
      });

      if (matFile) {
        await uploadFileTwoPhase({
          ownerType: 'school_material',
          ownerId: created.material.id,
          file: matFile,
          onProgress: setUploadProgress,
        });
      }

      setMatTitle('');
      setMatDesc('');
      setMatBody('');
      setMatExtUrl('');
      setMatLevel('easy');
      setMatRequired(true);
      setMatVis('published');
      setMatFile(null);
      setShowCreateMat(false);
      setFeedback({ type: 'ok', text: 'Materiali i Bazave Didaktike u ruajt me sukses.' });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Dështoi ruajtja e materialit.',
      });
    } finally {
      setBusy(false);
    }
  }

  function startEditMaterial(mat: SchoolDidacticMaterial) {
    setEditingMatId(mat.id);
    setEditMatModuleId(mat.module_id);
    setEditMatTitle(mat.title);
    setEditMatDesc(mat.description ?? '');
    setEditMatBody(mat.content_body ?? '');
    setEditMatExtUrl(mat.external_url ?? '');
    setEditMatLevel(mat.target_level);
    setEditMatRequired(Boolean(mat.is_required_for_level_up));
    setEditMatVis(mat.visibility);
    setEditMatFile(null);
    setFeedback(null);
  }

  async function handleUpdateMaterial(e: React.FormEvent) {
    e.preventDefault();
    if (!editingMatId || !editMatTitle.trim()) return;
    setFeedback(null);
    setBusy(true);
    setUploadProgress(0);
    try {
      await apiRequest(`/school-materials/${editingMatId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          module_id: editMatModuleId,
          title: editMatTitle.trim(),
          description: editMatDesc.trim(),
          content_body: editMatBody,
          external_url: editMatExtUrl.trim() || null,
          target_level: editMatLevel,
          is_required_for_level_up: editMatRequired,
          visibility: editMatVis,
        }),
      });

      if (editMatFile) {
        await uploadFileTwoPhase({
          ownerType: 'school_material',
          ownerId: editingMatId,
          file: editMatFile,
          onProgress: setUploadProgress,
        });
      }

      setEditingMatId(null);
      setEditMatFile(null);
      setFeedback({ type: 'ok', text: 'Materiali u përditësua.' });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Dështoi përditësimi i materialit.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleArchiveMaterial(mat: SchoolDidacticMaterial) {
    if (!window.confirm(`Të arkivohet materiali "${mat.title}"?`)) return;
    setFeedback(null);
    setBusy(true);
    try {
      await apiRequest(`/school-materials/${mat.id}`, { method: 'DELETE' });
      if (editingMatId === mat.id) setEditingMatId(null);
      setFeedback({ type: 'ok', text: `Materiali "${mat.title}" u arkivua.` });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi arkivimi i materialit.',
      });
    } finally {
      setBusy(false);
    }
  }

  // Hapja e tekstit udhezues ose linkut regjistron automatikisht in_progress per nxenesin
  async function handleOpenGuide(mat: SchoolDidacticMaterial) {
    const nextOpen = expandedMatId === mat.id ? null : mat.id;
    setExpandedMatId(nextOpen);
    if (nextOpen && isStudent && mat.visibility === 'published') {
      await apiRequest(`/school-materials/${mat.id}/open`, { method: 'POST' }).catch(
        () => undefined,
      );
      void loadAll();
    }
  }

  async function handleDownload(mat: SchoolDidacticMaterial) {
    setFeedback(null);
    try {
      const res = await apiRequest<{ download_url: string }>(
        `/school-materials/${mat.id}/download`,
      );
      window.open(res.download_url, '_blank', 'noopener,noreferrer');
      if (isStudent) void loadAll();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi shkarkimi i skedarit.',
      });
    }
  }

  async function handleMarkComplete(mat: SchoolDidacticMaterial) {
    setFeedback(null);
    setBusy(true);
    try {
      await apiRequest(`/school-materials/${mat.id}/complete`, { method: 'POST' });
      setFeedback({
        type: 'ok',
        text: `Materiali "${mat.title}" u shënua si i lexuar / i përfunduar.`,
      });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi shënimi i përfundimit.',
      });
    } finally {
      setBusy(false);
    }
  }

  const progCompleted = progressSummary?.completed_total ?? 0;
  const progTotal = progressSummary?.total_published ?? 0;
  const progReqCompleted = progressSummary?.required_completed ?? 0;
  const progReqTotal = progressSummary?.required_total ?? 0;
  const progPct = progTotal > 0 ? Math.min(100, Math.round((progCompleted / progTotal) * 100)) : 0;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Materialet Mësimore</h1>
        <p className="mt-1 text-sm text-slate-600">
          Bazat didaktike të përbashkëta të shkollës (Niveli Easy) dhe materialet specifike të çdo klubi.
        </p>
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

      {/* SHTRESA 1: Bazat Didaktike te Pergjithshme (Niveli Easy) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Bazat Didaktike të Përgjithshme (Niveli Easy)
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Udhëzuesit e përbashkët të shkollës (si funksionojnë klubet, projektet dhe rregullat). Vlejnë për të gjithë nxënësit nëpër vite.
            </p>
          </div>
          {canManageSchoolMaterials && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={seedingDefaults || busy}
                onClick={() => void handleSeedDefaults()}
                className="rounded-lg border border-indigo-300 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 disabled:opacity-60"
              >
                {seedingDefaults
                  ? 'Duke ngarkuar paketën...'
                  : 'Ngarko Paketën Fillestare (Easy)'}
              </button>
              {modules.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowCreateMat((v) => !v)}
                  className="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  {showCreateMat ? 'Mbyll formularin' : '+ Shto material bazë'}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Banner orientues per stafin kur Shtresa 1 eshte ende bosh */}
        {canManageSchoolMaterials && !loading && modules.length === 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50/80 p-4">
            <div className="max-w-2xl text-xs text-indigo-950">
              <div className="font-semibold">
                Shtresa 1 (Bazat Didaktike) është ende bosh
              </div>
              <p className="mt-0.5 text-indigo-900">
                Me një klikim mund të ngarkoni 3 modulet dhe materialet bazë (Rregullorja &amp; Easy→Legendary, Metodologjia SMART / G1–G6 / 3+n, Siguria &amp; Etika / AI) bashkë me Testin e Përgjithshëm Orientues (5 pyetje). Veprimi është 100% idempotent dhe nuk krijon dublikate.
              </p>
            </div>
            <button
              type="button"
              disabled={seedingDefaults || busy}
              onClick={() => void handleSeedDefaults()}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {seedingDefaults
                ? 'Duke ngarkuar...'
                : 'Ngarko Paketën Fillestare Didaktike & Testin Bazë (Easy)'}
            </button>
          </div>
        )}

        {/* Shiriti i progresit te nxenesit per Shtresen 1 */}
        {progressSummary && progTotal > 0 && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-emerald-950">
                Progresi në Bazat Didaktike (Niveli Easy)
              </span>
              <span className="font-medium text-emerald-900">
                {progCompleted} / {progTotal} të përfunduara ({progPct}%)
                {progReqTotal > 0
                  ? ` · Të detyrueshme: ${progReqCompleted} / ${progReqTotal}`
                  : ''}
              </span>
            </div>
            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-emerald-200/80">
              <div
                className="h-full rounded-full bg-emerald-600 transition-all"
                style={{ width: `${progPct}%` }}
              />
            </div>
          </div>
        )}

        {/* Paneli i menaxhimit CRUD per Admin, Shef_Departamenti & Zyra_Mesimore */}
        {canManageSchoolMaterials && (
          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
            <form onSubmit={handleAddModule} className="grid grid-cols-1 gap-2 sm:grid-cols-4">
              <input
                required
                value={modTitle}
                onChange={(e) => setModTitle(e.target.value)}
                placeholder="Modul i ri (p.sh. Hyrje në Klubet)"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                value={modDesc}
                onChange={(e) => setModDesc(e.target.value)}
                placeholder="Përshkrim i shkurtër"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <select
                value={modLevel}
                onChange={(e) => setModLevel(e.target.value as TargetLevel)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {(Object.keys(TARGET_LEVEL_LABEL) as TargetLevel[]).map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {TARGET_LEVEL_LABEL[lvl]}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60"
              >
                + Shto modul
              </button>
            </form>

            {showCreateMat && modules.length > 0 && (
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
                  placeholder="Titulli i materialit bazë"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <select
                  value={matLevel}
                  onChange={(e) => setMatLevel(e.target.value as TargetLevel)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {(Object.keys(TARGET_LEVEL_LABEL) as TargetLevel[]).map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {TARGET_LEVEL_LABEL[lvl]}
                    </option>
                  ))}
                </select>
                <select
                  value={matVis}
                  onChange={(e) => setMatVis(e.target.value as 'published' | 'draft')}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="published">I publikuar (direkt)</option>
                  <option value="draft">Draft</option>
                </select>
                <input
                  type="url"
                  value={matExtUrl}
                  onChange={(e) => setMatExtUrl(e.target.value)}
                  placeholder="Link i jashtëm opsional (https://...)"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800">
                  <input
                    type="checkbox"
                    checked={matRequired}
                    onChange={(e) => setMatRequired(e.target.checked)}
                  />
                  E detyrueshme për kalim niveli (Easy → Medium)
                </label>
                <input
                  value={matDesc}
                  onChange={(e) => setMatDesc(e.target.value)}
                  placeholder="Përshkrim i shkurtër..."
                  className="md:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <textarea
                  rows={4}
                  value={matBody}
                  onChange={(e) => setMatBody(e.target.value)}
                  placeholder="Tekst udhëzues (opsional)..."
                  className="md:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Skedar opsional (ngarkohet direkt në MinIO)
                  </label>
                  <input
                    type="file"
                    onChange={(e) => setMatFile(e.target.files?.[0] ?? null)}
                    className="mt-1 block w-full text-sm text-slate-700"
                  />
                </div>
                {busy && matFile && (
                  <div className="md:col-span-2">
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full bg-blue-600 transition-all"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                  </div>
                )}
                <div className="md:col-span-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCreateMat(false)}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-700"
                  >
                    Anulo
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                  >
                    {busy ? 'Duke ruajtur...' : 'Ruaj materialin'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {loading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
            Duke ngarkuar bazat didaktike...
          </div>
        ) : modules.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
            Nuk ka ende module të publikuara te Bazat Didaktike të Përgjithshme.
          </div>
        ) : (
          <div className="space-y-4">
            {modules.map((mod) => {
              const modMaterials = materials.filter((m) => m.module_id === mod.id);
              return (
                <div key={mod.id} className="rounded-xl border border-slate-200 bg-white p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-semibold text-slate-900">{mod.title}</h3>
                        <Badge className={TARGET_LEVEL_CLASS[mod.target_level]}>
                          {TARGET_LEVEL_LABEL[mod.target_level]}
                        </Badge>
                      </div>
                      {mod.description && (
                        <p className="mt-1 text-xs text-slate-500">{mod.description}</p>
                      )}
                    </div>
                    {canManageSchoolMaterials && (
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
                          disabled={busy}
                          onClick={() => void handleArchiveModule(mod)}
                          className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-60"
                        >
                          Arkivo
                        </button>
                      </div>
                    )}
                  </div>

                  {editingModId === mod.id && canManageSchoolMaterials && (
                    <form
                      onSubmit={handleUpdateModule}
                      className="mt-3 grid grid-cols-1 gap-2 rounded-lg border border-blue-200 bg-blue-50/50 p-3 sm:grid-cols-4"
                    >
                      <input
                        required
                        value={editModTitle}
                        onChange={(e) => setEditModTitle(e.target.value)}
                        className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                      <input
                        value={editModDesc}
                        onChange={(e) => setEditModDesc(e.target.value)}
                        placeholder="Përshkrimi"
                        className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                      <select
                        value={editModLevel}
                        onChange={(e) => setEditModLevel(e.target.value as TargetLevel)}
                        className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      >
                        {(Object.keys(TARGET_LEVEL_LABEL) as TargetLevel[]).map((lvl) => (
                          <option key={lvl} value={lvl}>
                            {TARGET_LEVEL_LABEL[lvl]}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={0}
                        value={editModOrder}
                        onChange={(e) => setEditModOrder(e.target.value)}
                        className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                      <div className="sm:col-span-4 flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingModId(null)}
                          className="rounded border border-slate-300 bg-white px-3 py-1 text-xs text-slate-700"
                        >
                          Anulo
                        </button>
                        <button
                          type="submit"
                          disabled={busy}
                          className="rounded bg-blue-600 px-3 py-1 text-xs font-semibold text-white"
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
                        <li key={mat.id} className="space-y-2 py-3">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-medium text-slate-900">
                                  {mat.title}
                                </span>
                                <Badge className={TARGET_LEVEL_CLASS[mat.target_level]}>
                                  {TARGET_LEVEL_LABEL[mat.target_level]}
                                </Badge>
                                {mat.is_required_for_level_up && (
                                  <Badge className="bg-amber-50 text-amber-800">
                                    E detyrueshme
                                  </Badge>
                                )}
                                {mat.visibility === 'draft' && (
                                  <Badge className="bg-slate-200 text-slate-700">Draft</Badge>
                                )}
                                {mat.my_progress && (
                                  <Badge className={MATERIAL_PROGRESS_CLASS[mat.my_progress.status]}>
                                    {MATERIAL_PROGRESS_LABEL[mat.my_progress.status]}
                                  </Badge>
                                )}
                              </div>
                              {mat.description && (
                                <p className="mt-0.5 text-xs text-slate-600">{mat.description}</p>
                              )}
                            </div>

                            <div className="flex flex-wrap gap-2">
                              {mat.content_body && (
                                <button
                                  type="button"
                                  onClick={() => void handleOpenGuide(mat)}
                                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                                >
                                  {expandedMatId === mat.id ? 'Fshih tekstin' : 'Lexo udhëzuesin'}
                                </button>
                              )}
                              {mat.external_url && (
                                <a
                                  href={mat.external_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={() => {
                                    if (isStudent && mat.visibility === 'published') {
                                      void apiRequest(`/school-materials/${mat.id}/open`, {
                                        method: 'POST',
                                      })
                                        .then(() => void loadAll())
                                        .catch(() => undefined);
                                    }
                                  }}
                                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                                >
                                  Hap linkun
                                </a>
                              )}
                              {mat.latest_file_id && (
                                <button
                                  type="button"
                                  onClick={() => void handleDownload(mat)}
                                  className="rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                                >
                                  Shkarko
                                </button>
                              )}
                              {isStudent &&
                                mat.visibility === 'published' &&
                                mat.my_progress?.status !== 'completed' && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleMarkComplete(mat)}
                                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                                  >
                                    Shëno si të lexuar / të përfunduar
                                  </button>
                                )}
                              {canManageSchoolMaterials && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => startEditMaterial(mat)}
                                    className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                                  >
                                    Ndrysho
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleArchiveMaterial(mat)}
                                    className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-60"
                                  >
                                    Arkivo
                                  </button>
                                </>
                              )}
                            </div>
                          </div>

                          {expandedMatId === mat.id && mat.content_body && (
                            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-800 whitespace-pre-wrap">
                              {mat.content_body}
                            </div>
                          )}

                          {editingMatId === mat.id && canManageSchoolMaterials && (
                            <form
                              onSubmit={handleUpdateMaterial}
                              className="grid grid-cols-1 gap-2 rounded-lg border border-blue-200 bg-blue-50/50 p-3 md:grid-cols-2"
                            >
                              <select
                                required
                                value={editMatModuleId}
                                onChange={(e) => setEditMatModuleId(e.target.value)}
                                className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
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
                                className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                              />
                              <select
                                value={editMatLevel}
                                onChange={(e) => setEditMatLevel(e.target.value as TargetLevel)}
                                className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                              >
                                {(Object.keys(TARGET_LEVEL_LABEL) as TargetLevel[]).map((lvl) => (
                                  <option key={lvl} value={lvl}>
                                    {TARGET_LEVEL_LABEL[lvl]}
                                  </option>
                                ))}
                              </select>
                              <select
                                value={editMatVis}
                                onChange={(e) =>
                                  setEditMatVis(e.target.value as 'published' | 'draft')
                                }
                                className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                              >
                                <option value="published">I publikuar</option>
                                <option value="draft">Draft</option>
                              </select>
                              <input
                                type="url"
                                value={editMatExtUrl}
                                onChange={(e) => setEditMatExtUrl(e.target.value)}
                                placeholder="Link i jashtëm (https://...)"
                                className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                              />
                              <label className="flex items-center gap-2 rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800">
                                <input
                                  type="checkbox"
                                  checked={editMatRequired}
                                  onChange={(e) => setEditMatRequired(e.target.checked)}
                                />
                                E detyrueshme për kalim niveli
                              </label>
                              <input
                                value={editMatDesc}
                                onChange={(e) => setEditMatDesc(e.target.value)}
                                placeholder="Përshkrimi..."
                                className="md:col-span-2 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                              />
                              <textarea
                                rows={3}
                                value={editMatBody}
                                onChange={(e) => setEditMatBody(e.target.value)}
                                placeholder="Tekst udhëzues..."
                                className="md:col-span-2 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                              />
                              <div className="md:col-span-2">
                                <input
                                  type="file"
                                  onChange={(e) => setEditMatFile(e.target.files?.[0] ?? null)}
                                  className="text-xs text-slate-700"
                                />
                              </div>
                              <div className="md:col-span-2 flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setEditingMatId(null)}
                                  className="rounded border border-slate-300 bg-white px-3 py-1 text-xs text-slate-700"
                                >
                                  Anulo
                                </button>
                                <button
                                  type="submit"
                                  disabled={busy}
                                  className="rounded bg-blue-600 px-3 py-1 text-xs font-semibold text-white"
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
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* SHTRESA 1 — TESTET: Testet e Pergjithshme (Niveli Easy) */}
      <section className="space-y-4">
        <QuizzesPanel
          key={quizzesReloadKey}
          scope="school"
          title="Testet e Përgjithshme (Niveli Easy)"
          subtitle="Plotësoni testet e përbashkëta të shkollës (mjafton një herë dhe vlejnë në çdo klub ku regjistroheni)."
          isStudent={isStudent}
          canManage={canManageSchoolMaterials}
          canDraft={canManageSchoolMaterials}
        />
      </section>

      {/* SHTRESA 2: Materialet Didaktike sipas Klubit */}
      <section className="space-y-4 border-t border-slate-200 pt-6">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Materialet Didaktike të Klubeve</h2>
          <p className="mt-0.5 text-xs text-slate-600">
            Zgjidhni një klub për të shfletuar modulet dhe shkarkuar materialet specifike të tij.
          </p>
        </div>

        {loading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Duke ngarkuar klubet...
          </div>
        ) : clubs.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Nuk ka klube të disponueshme.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {clubs.map((club) => (
              <Link
                key={club.id}
                href={`/clubs/${club.id}`}
                className="rounded-xl border border-slate-200 bg-white p-5 transition hover:border-blue-300"
              >
                <div className="text-base font-semibold text-slate-900">{club.name}</div>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
                  {club.department_name && (
                    <Badge className="bg-indigo-50 text-indigo-800">{club.department_name}</Badge>
                  )}
                  <span className="text-slate-500">{club.category}</span>
                </div>
                <div className="mt-3 text-xs font-medium text-blue-600">
                  Shiko materialet →
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
