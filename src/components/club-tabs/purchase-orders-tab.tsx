'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Badge } from '@/components/badge';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import {
  formatBytes,
  formatDateTime,
  PROJECT_TIER_LABEL,
  PURCHASE_ORDER_STATUS_CLASS,
  PURCHASE_ORDER_STATUS_LABEL,
} from '@/lib/format';
import { uploadFileTwoPhase } from '@/lib/upload';
import type {
  CurrencyCode,
  ProjectItem,
  PurchaseOrder,
  PurchaseOrderItem,
  PurchaseOrderStatus,
  StoredFileItem,
} from '@/lib/types';

type DraftLineItem = {
  item_name: string;
  technical_spec: string;
  quantity: string;
  unit: string;
  estimated_unit_price: string;
  source_url: string;
  supplier_name: string;
};

const EMPTY_LINE: DraftLineItem = {
  item_name: '',
  technical_spec: '',
  quantity: '1',
  unit: 'copë',
  estimated_unit_price: '0',
  source_url: '',
  supplier_name: '',
};

/**
 * Tab-i "Fletë-Porositë" per Bazen Materiale per Blerje (te ndara nga didaktika):
 *  - Zinxhiri: draft -> submitted -> teacher_verified -> approved -> ordered -> delivered.
 *  - Ngarkim faturash/preventivash ne MinIO (owner_type = 'purchase_order', club-materials).
 *  - Lidhje opsionale me projekt Hard/Legendary (ose porosi e pergjithshme klubi per Mesues_Primar/Admin).
 */
export function ClubPurchaseOrdersTab({
  clubId,
  currentUserId = '',
  isAdmin = false,
  isPrimaryTeacher = false,
  isArchived,
  isActiveClub,
  isStudent,
  canCreate,
  canVerify,
  canDeptApprove,
  canOrder,
  canConfirmDelivery,
  initialProjectId,
}: {
  clubId: string;
  currentUserId?: string;
  isAdmin?: boolean;
  isPrimaryTeacher?: boolean;
  isArchived: boolean;
  isActiveClub: boolean;
  isStudent: boolean;
  canCreate: boolean;
  canVerify: boolean;
  canDeptApprove: boolean;
  canOrder: boolean;
  canConfirmDelivery: boolean;
  initialProjectId?: string;
}) {
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<PurchaseOrderStatus | ''>('');
  const [projectFilter, setProjectFilter] = useState<string>(initialProjectId ?? '');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Detajet e Flete-Porosise se zgjedhur
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailOrder, setDetailOrder] = useState<PurchaseOrder | null>(null);
  const [detailItems, setDetailItems] = useState<PurchaseOrderItem[]>([]);
  const [detailFiles, setDetailFiles] = useState<StoredFileItem[]>([]);
  const [isLinkedProjectMember, setIsLinkedProjectMember] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Gjendja e editimit inline te metadatave te Flete-Porosise (PATCH /purchase-orders/:orderId)
  const [editingOrderMeta, setEditingOrderMeta] = useState(false);
  const [editPoTitle, setEditPoTitle] = useState('');
  const [editPoJustification, setEditPoJustification] = useState('');
  const [editPoCurrency, setEditPoCurrency] = useState<CurrencyCode>('ALL');
  const [editPoNeededBy, setEditPoNeededBy] = useState('');

  // Gjendja e editimit inline per nje rresht artikulli (PATCH .../items/:itemId)
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editItemDraft, setEditItemDraft] = useState<DraftLineItem>({ ...EMPTY_LINE });

  // Formular krijimi te Flete-Porosise se re
  const [showCreate, setShowCreate] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newJustification, setNewJustification] = useState('');
  const [newCurrency, setNewCurrency] = useState<CurrencyCode>('ALL');
  const [newProjectId, setNewProjectId] = useState('');
  const [newNeededBy, setNewNeededBy] = useState('');
  const [draftLines, setDraftLines] = useState<DraftLineItem[]>([{ ...EMPTY_LINE }]);

  // Shtim artikulli ne Flete-Porosine ekzistuese (draft / returned)
  const [newItem, setNewItem] = useState<DraftLineItem>({ ...EMPTY_LINE });

  // Ngarkimi i fatures/preventives ne MinIO
  const [attachFile, setAttachFile] = useState<File | null>(null);
  const [attachProgress, setAttachProgress] = useState(0);
  const [attaching, setAttaching] = useState(false);

  // Shenime per veprimet e zinxhirit (verify, dept-review, procurement)
  const [reviewNote, setReviewNote] = useState('');
  const [procRef, setProcRef] = useState('');
  const [procNote, setProcNote] = useState('');

  // Projektet e pranueshme per Flete-Porosi: vetem Hard dhe Legendary
  const eligibleProjects = useMemo(
    () =>
      projects.filter((p) => p.project_tier === 'hard' || p.project_tier === 'legendary'),
    [projects],
  );

  // Llogaritje live e totalit te perafërt per rreshtat e formularit te krijimit
  const liveCreateTotal = useMemo(() => {
    return draftLines.reduce((sum, line) => {
      const qty = Number(line.quantity) || 0;
      const price = Number(line.estimated_unit_price) || 0;
      return sum + Math.max(0, qty) * Math.max(0, price);
    }, 0);
  }, [draftLines]);

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (statusFilter) qs.set('status', statusFilter);
      if (projectFilter) qs.set('project_id', projectFilter);
      const query = qs.toString() ? `?${qs.toString()}` : '';
      const [poRes, projRes] = await Promise.all([
        apiRequest<{ items: PurchaseOrder[] }>(`/clubs/${clubId}/purchase-orders${query}`),
        apiRequest<{ projects: ProjectItem[] }>(`/clubs/${clubId}/projects`).catch(() => ({
          projects: [] as ProjectItem[],
        })),
      ]);
      setOrders(poRes.items);
      setProjects(projRes.projects);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Nuk u ngarkuan Fletë-Porositë.',
      });
    } finally {
      setLoading(false);
    }
  }, [clubId, statusFilter, projectFilter]);

  const loadDetail = useCallback(async (orderId: string) => {
    setLoadingDetail(true);
    try {
      const res = await apiRequest<{
        order: PurchaseOrder;
        items: PurchaseOrderItem[];
        attachments: StoredFileItem[];
      }>(`/purchase-orders/${orderId}`);
      setDetailOrder(res.order);
      setDetailItems(res.items);
      setDetailFiles(res.attachments);
      setEditingOrderMeta(false);
      setEditingItemId(null);
      setProcRef(res.order.procurement_reference ?? '');
      setProcNote(res.order.procurement_note ?? '');

      // Kontrollo anetaresine e ekipit ne projektin e lidhur qe UI te perputhet me pronesine ne backend
      if (
        res.order.project_id &&
        currentUserId &&
        !isAdmin &&
        !isPrimaryTeacher &&
        res.order.created_by !== currentUserId
      ) {
        const projDetail = await apiRequest<{ team_members: Array<{ user_id: string }> }>(
          `/projects/${res.order.project_id}`,
        ).catch(() => null);
        setIsLinkedProjectMember(
          Boolean(projDetail?.team_members.some((m) => m.user_id === currentUserId)),
        );
      } else {
        setIsLinkedProjectMember(false);
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Nuk u ngarkuan detajet e Fletë-Porosisë.',
      });
    } finally {
      setLoadingDetail(false);
    }
  }, [currentUserId, isAdmin, isPrimaryTeacher]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  useEffect(() => {
    if (selectedId) {
      void loadDetail(selectedId);
    }
  }, [selectedId, loadDetail]);

  function updateDraftLine(idx: number, field: keyof DraftLineItem, value: string) {
    setDraftLines((prev) =>
      prev.map((line, i) => (i === idx ? { ...line, [field]: value } : line)),
    );
  }

  // Krijon nje Flete-Porosi te re draft me rreshta inline
  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    if (isStudent && !newProjectId) {
      setFeedback({
        type: 'err',
        text: 'Nxënësit duhet ta lidhin Fletë-Porosinë me një projekt Hard ose Legendary.',
      });
      return;
    }

    const validItems = draftLines
      .filter((l) => l.item_name.trim().length >= 2)
      .map((l, idx) => ({
        item_name: l.item_name.trim(),
        technical_spec: l.technical_spec.trim(),
        quantity: Number(l.quantity) > 0 ? Number(l.quantity) : 1,
        unit: l.unit.trim() || 'copë',
        estimated_unit_price: Math.max(0, Number(l.estimated_unit_price) || 0),
        source_url: l.source_url.trim() || null,
        supplier_name: l.supplier_name.trim(),
        sort_order: idx,
      }));

    setBusy(true);
    try {
      const res = await apiRequest<{ order: PurchaseOrder }>(`/clubs/${clubId}/purchase-orders`, {
        method: 'POST',
        body: JSON.stringify({
          project_id: newProjectId || null,
          title: newTitle.trim(),
          justification: newJustification.trim(),
          currency: newCurrency,
          needed_by_date: newNeededBy || null,
          ...(validItems.length > 0 ? { items: validItems } : {}),
        }),
      });
      setNewTitle('');
      setNewJustification('');
      setNewProjectId('');
      setNewNeededBy('');
      setDraftLines([{ ...EMPTY_LINE }]);
      setShowCreate(false);
      setFeedback({ type: 'ok', text: `Fletë-Porosia ${res.order.order_code} u krijua si draft.` });
      await loadList();
      setSelectedId(res.order.id);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi krijimi i Fletë-Porosisë.',
      });
    } finally {
      setBusy(false);
    }
  }

  // Shton nje rresht artikulli ne Flete-Porosine e hapur (draft/returned)
  async function handleAddItem(e: React.FormEvent) {
    e.preventDefault();
    if (!detailOrder) return;
    setFeedback(null);
    setBusy(true);
    try {
      await apiRequest(`/purchase-orders/${detailOrder.id}/items`, {
        method: 'POST',
        body: JSON.stringify({
          item_name: newItem.item_name.trim(),
          technical_spec: newItem.technical_spec.trim(),
          quantity: Number(newItem.quantity) > 0 ? Number(newItem.quantity) : 1,
          unit: newItem.unit.trim() || 'copë',
          estimated_unit_price: Math.max(0, Number(newItem.estimated_unit_price) || 0),
          source_url: newItem.source_url.trim() || null,
          supplier_name: newItem.supplier_name.trim(),
        }),
      });
      setNewItem({ ...EMPTY_LINE });
      setFeedback({ type: 'ok', text: 'Artikulli u shtua dhe totali u rillogarit.' });
      await Promise.all([loadDetail(detailOrder.id), loadList()]);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi shtimi i artikullit.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteItem(itemId: string) {
    if (!detailOrder) return;
    setBusy(true);
    try {
      await apiRequest(`/purchase-orders/${detailOrder.id}/items/${itemId}`, {
        method: 'DELETE',
      });
      await Promise.all([loadDetail(detailOrder.id), loadList()]);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi fshirja e artikullit.',
      });
    } finally {
      setBusy(false);
    }
  }

  // Ngarkon preventiven ose faturen direkt ne MinIO permes rrjedhes 2-fazore
  async function handleUploadAttachment(e: React.FormEvent) {
    e.preventDefault();
    if (!detailOrder || !attachFile) return;
    setFeedback(null);
    setAttaching(true);
    setAttachProgress(0);
    try {
      await uploadFileTwoPhase({
        clubId,
        ownerType: 'purchase_order',
        ownerId: detailOrder.id,
        file: attachFile,
        onProgress: setAttachProgress,
      });
      setAttachFile(null);
      setAttachProgress(0);
      setFeedback({ type: 'ok', text: 'Shtojca (faturë/preventivë) u ngarkua me sukses.' });
      await Promise.all([loadDetail(detailOrder.id), loadList()]);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Dështoi ngarkimi i shtojcës.',
      });
    } finally {
      setAttaching(false);
    }
  }

  async function handleDownloadFile(fileId: string) {
    try {
      const res = await apiRequest<{ download_url: string }>(`/files/${fileId}/download`);
      window.open(res.download_url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi shkarkimi i skedarit.',
      });
    }
  }

  async function handleDeleteFile(fileId: string) {
    if (!detailOrder || !window.confirm('Ta fshijmë këtë shtojcë nga Fletë-Porosia?')) return;
    setBusy(true);
    try {
      await apiRequest(`/files/${fileId}`, { method: 'DELETE' });
      await Promise.all([loadDetail(detailOrder.id), loadList()]);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi fshirja e shtojcës.',
      });
    } finally {
      setBusy(false);
    }
  }

  // Veprimet e zinxhirit te miratimit (submit, verify, dept-review, procurement, cancel, delete)
  async function runOrderAction(
    path: string,
    method: 'POST' | 'DELETE',
    body: Record<string, unknown> | undefined,
    okMessage: string,
    clearSelection = false,
  ) {
    if (!detailOrder) return;
    setFeedback(null);
    setBusy(true);
    try {
      await apiRequest(path, {
        method,
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      setReviewNote('');
      setFeedback({ type: 'ok', text: okMessage });
      if (clearSelection) {
        setSelectedId(null);
        setDetailOrder(null);
        await loadList();
      } else {
        await Promise.all([loadDetail(detailOrder.id), loadList()]);
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Veprimi dështoi.',
      });
    } finally {
      setBusy(false);
    }
  }

  // Hap formularin inline te editimit te metadatave te Flete-Porosise
  function startEditOrderMeta() {
    if (!detailOrder) return;
    setEditPoTitle(detailOrder.title);
    setEditPoJustification(detailOrder.justification ?? '');
    setEditPoCurrency(detailOrder.currency);
    setEditPoNeededBy(detailOrder.needed_by_date ? detailOrder.needed_by_date.slice(0, 10) : '');
    setEditingOrderMeta(true);
    setFeedback(null);
  }

  // Ruan ndryshimet e Flete-Porosise (PATCH /purchase-orders/:orderId)
  async function handleUpdateOrderMeta(e: React.FormEvent) {
    e.preventDefault();
    if (!detailOrder) return;
    setFeedback(null);
    setBusy(true);
    try {
      await apiRequest(`/purchase-orders/${detailOrder.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: editPoTitle.trim(),
          justification: editPoJustification.trim(),
          currency: editPoCurrency,
          needed_by_date: editPoNeededBy || null,
        }),
      });
      setEditingOrderMeta(false);
      setFeedback({ type: 'ok', text: 'Fletë-Porosia u përditësua.' });
      await Promise.all([loadDetail(detailOrder.id), loadList()]);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi përditësimi i Fletë-Porosisë.',
      });
    } finally {
      setBusy(false);
    }
  }

  // Hap formularin inline te editimit per nje rresht artikulli
  function startEditItem(it: PurchaseOrderItem) {
    setEditingItemId(it.id);
    setEditItemDraft({
      item_name: it.item_name,
      technical_spec: it.technical_spec ?? '',
      quantity: String(it.quantity),
      unit: it.unit ?? 'copë',
      estimated_unit_price: String(it.estimated_unit_price),
      source_url: it.source_url ?? '',
      supplier_name: it.supplier_name ?? '',
    });
    setFeedback(null);
  }

  // Ruan ndryshimet e rreshtit te artikullit (PATCH .../items/:itemId)
  async function handleUpdateItem(e: React.FormEvent) {
    e.preventDefault();
    if (!detailOrder || !editingItemId) return;
    setFeedback(null);
    setBusy(true);
    try {
      await apiRequest(`/purchase-orders/${detailOrder.id}/items/${editingItemId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          item_name: editItemDraft.item_name.trim(),
          technical_spec: editItemDraft.technical_spec.trim(),
          quantity: Number(editItemDraft.quantity) > 0 ? Number(editItemDraft.quantity) : 1,
          unit: editItemDraft.unit.trim() || 'copë',
          estimated_unit_price: Math.max(0, Number(editItemDraft.estimated_unit_price) || 0),
          source_url: editItemDraft.source_url.trim() || null,
          supplier_name: editItemDraft.supplier_name.trim(),
        }),
      });
      setEditingItemId(null);
      setFeedback({ type: 'ok', text: 'Artikulli u përditësua dhe totali u rillogarit.' });
      await Promise.all([loadDetail(detailOrder.id), loadList()]);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi përditësimi i artikullit.',
      });
    } finally {
      setBusy(false);
    }
  }

  // Pronesia e rrepte (perputhje me backend-in #40A): krijuesi, anetar aktiv i projektit te lidhur, Mesues_Primar ose Admin
  const canEditSelected = Boolean(
    detailOrder &&
      !isArchived &&
      canCreate &&
      (detailOrder.status === 'draft' || detailOrder.status === 'returned') &&
      (isAdmin ||
        isPrimaryTeacher ||
        detailOrder.created_by === currentUserId ||
        isLinkedProjectMember),
  );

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
              Fletë-Porositë (Baza Materiale për Blerje)
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Kërkesa për blerje komponentësh/materialesh (të ndara nga materialet didaktike): Ekip → Mësues Primar → Shef Departamenti → Furnizim.
            </p>
          </div>
          {canCreate && isActiveClub && (
            <button
              type="button"
              onClick={() => setShowCreate((v) => !v)}
              className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
            >
              {showCreate ? 'Mbyll' : '+ Fletë-Porosi e re'}
            </button>
          )}
        </div>

        {/* Filtra sipas statusit dhe projektit */}
        <div className="mt-4 flex flex-wrap gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as PurchaseOrderStatus | '')}
            className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
          >
            <option value="">Të gjitha statuset</option>
            {(Object.keys(PURCHASE_ORDER_STATUS_LABEL) as PurchaseOrderStatus[]).map((st) => (
              <option key={st} value={st}>
                {PURCHASE_ORDER_STATUS_LABEL[st]}
              </option>
            ))}
          </select>
          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
          >
            <option value="">Të gjitha projektet / klubi</option>
            {eligibleProjects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title} ({p.project_tier ? PROJECT_TIER_LABEL[p.project_tier] : ''})
              </option>
            ))}
          </select>
        </div>

        {/* Formulari i krijimit te Flete-Porosise se re */}
        {showCreate && canCreate && isActiveClub && (
          <form
            onSubmit={handleCreate}
            className="mt-4 space-y-4 rounded-xl border border-blue-200 bg-blue-50/40 p-4"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <input
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Titulli i Fletë-Porosisë"
                className="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              />
              <select
                required={isStudent}
                value={newProjectId}
                onChange={(e) => setNewProjectId(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              >
                <option value="">
                  {isStudent
                    ? 'Zgjidh projektin (Hard/Legendary) *'
                    : 'Porosi e përgjithshme e klubit'}
                </option>
                {eligibleProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title} ({p.project_tier})
                  </option>
                ))}
              </select>
              <div className="flex gap-2">
                <select
                  value={newCurrency}
                  onChange={(e) => setNewCurrency(e.target.value as CurrencyCode)}
                  className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                >
                  <option value="ALL">ALL</option>
                  <option value="EUR">EUR</option>
                  <option value="USD">USD</option>
                </select>
                <input
                  type="date"
                  value={newNeededBy}
                  onChange={(e) => setNewNeededBy(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                  title="Afati i nevojshëm"
                />
              </div>
              <textarea
                rows={2}
                value={newJustification}
                onChange={(e) => setNewJustification(e.target.value)}
                placeholder="Arsyetimi teknik / pedagogjik për blerjen..."
                className="sm:col-span-2 lg:col-span-4 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800">
                  Artikujt e kërkuar
                </span>
                <button
                  type="button"
                  onClick={() => setDraftLines((prev) => [...prev, { ...EMPTY_LINE }])}
                  className="rounded border border-blue-300 bg-white px-2.5 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-50"
                >
                  + Shto rresht
                </button>
              </div>
              {draftLines.map((line, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-white p-2.5 sm:grid-cols-6"
                >
                  <input
                    required={idx === 0}
                    value={line.item_name}
                    onChange={(e) => updateDraftLine(idx, 'item_name', e.target.value)}
                    placeholder="Emri i komponentit *"
                    className="sm:col-span-2 rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={line.quantity}
                    onChange={(e) => updateDraftLine(idx, 'quantity', e.target.value)}
                    placeholder="Sasia"
                    className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                  <input
                    value={line.unit}
                    onChange={(e) => updateDraftLine(idx, 'unit', e.target.value)}
                    placeholder="Njësia"
                    className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={line.estimated_unit_price}
                    onChange={(e) => updateDraftLine(idx, 'estimated_unit_price', e.target.value)}
                    placeholder={`Çmimi (${newCurrency})`}
                    className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <span className="text-[11px] font-semibold text-slate-700">
                      {((Number(line.quantity) || 0) * (Number(line.estimated_unit_price) || 0)).toFixed(2)}
                    </span>
                    {draftLines.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setDraftLines((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-xs text-red-600 hover:underline"
                      >
                        ×
                      </button>
                    )}
                  </div>
                  <input
                    value={line.technical_spec}
                    onChange={(e) => updateDraftLine(idx, 'technical_spec', e.target.value)}
                    placeholder="Specifikim teknik (opsional)"
                    className="sm:col-span-2 rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                  <input
                    value={line.supplier_name}
                    onChange={(e) => updateDraftLine(idx, 'supplier_name', e.target.value)}
                    placeholder="Furnitori (opsional)"
                    className="sm:col-span-2 rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="url"
                    value={line.source_url}
                    onChange={(e) => updateDraftLine(idx, 'source_url', e.target.value)}
                    placeholder="Link burimi https://..."
                    className="sm:col-span-2 rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
              ))}
              <div className="flex items-center justify-between pt-1 text-xs">
                <span className="font-semibold text-slate-900">
                  Totali i përafërt: {liveCreateTotal.toFixed(2)} {newCurrency}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCreate(false)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-slate-700"
                  >
                    Anulo
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-lg bg-blue-600 px-4 py-1.5 font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                  >
                    {busy ? 'Duke ruajtur...' : 'Ruaj si draft'}
                  </button>
                </div>
              </div>
            </div>
          </form>
        )}

        {/* Lista e Flete-Porosive */}
        {loading ? (
          <div className="mt-4 text-sm text-slate-500">Duke ngarkuar Fletë-Porositë...</div>
        ) : orders.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">Nuk ka Fletë-Porosi për filtrin aktual.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-3 py-2 font-medium">Kodi / Titulli</th>
                  <th className="px-3 py-2 font-medium">Projekti</th>
                  <th className="px-3 py-2 font-medium">Artikuj</th>
                  <th className="px-3 py-2 font-medium">Totali</th>
                  <th className="px-3 py-2 font-medium">Statusi</th>
                  <th className="px-3 py-2 text-right font-medium">Veprim</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((po) => (
                  <tr
                    key={po.id}
                    className={selectedId === po.id ? 'bg-blue-50/50' : ''}
                  >
                    <td className="px-3 py-2.5">
                      <div className="font-semibold text-slate-900">{po.order_code}</div>
                      <div className="text-slate-600">{po.title}</div>
                    </td>
                    <td className="px-3 py-2.5">
                      {po.project_id ? (
                        <Link
                          href={`/projects/${po.project_id}`}
                          className="text-blue-600 hover:underline"
                        >
                          {po.project_title ?? 'Projekt'}
                        </Link>
                      ) : (
                        <span className="text-slate-500">Klub (e përgjithshme)</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      {po.items_count ?? 0} rreshta · {po.attachments_count ?? 0} shtojca
                    </td>
                    <td className="px-3 py-2.5 font-medium">
                      {Number(po.estimated_total).toFixed(2)} {po.currency}
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge className={PURCHASE_ORDER_STATUS_CLASS[po.status]}>
                        {PURCHASE_ORDER_STATUS_LABEL[po.status]}
                      </Badge>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedId(po.id)}
                        className="rounded border border-slate-300 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Hap
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Paneli i detajit te Flete-Porosise */}
      {selectedId && (
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          {loadingDetail || !detailOrder ? (
            <div className="text-sm text-slate-500">Duke ngarkuar detajet...</div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-base font-semibold text-slate-900">
                      {detailOrder.order_code} — {detailOrder.title}
                    </h4>
                    <Badge className={PURCHASE_ORDER_STATUS_CLASS[detailOrder.status]}>
                      {PURCHASE_ORDER_STATUS_LABEL[detailOrder.status]}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    {detailOrder.justification || 'Pa arsyetim shtesë.'}
                  </p>
                  <div className="mt-1.5 text-[11px] text-slate-500">
                    Totali i përafërt:{' '}
                    <strong className="text-slate-900">
                      {Number(detailOrder.estimated_total).toFixed(2)} {detailOrder.currency}
                    </strong>
                    {detailOrder.needed_by_date && ` · Afati: ${detailOrder.needed_by_date}`}
                    {detailOrder.procurement_reference &&
                      ` · Ref. furnizimi: ${detailOrder.procurement_reference}`}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {canEditSelected && !editingOrderMeta && (
                    <button
                      type="button"
                      onClick={startEditOrderMeta}
                      className="rounded border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100"
                    >
                      Ndrysho
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(null);
                      setDetailOrder(null);
                      setEditingOrderMeta(false);
                      setEditingItemId(null);
                    }}
                    className="rounded border border-slate-300 px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-50"
                  >
                    Mbyll
                  </button>
                </div>
              </div>

              {/* Formulari inline i editimit te metadatave te Flete-Porosise */}
              {editingOrderMeta && canEditSelected && (
                <form
                  onSubmit={handleUpdateOrderMeta}
                  className="grid grid-cols-1 gap-3 rounded-lg border border-blue-200 bg-blue-50/40 p-4 sm:grid-cols-2 lg:grid-cols-4"
                >
                  <input
                    required
                    value={editPoTitle}
                    onChange={(e) => setEditPoTitle(e.target.value)}
                    placeholder="Titulli i Fletë-Porosisë *"
                    className="sm:col-span-2 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  />
                  <select
                    value={editPoCurrency}
                    onChange={(e) => setEditPoCurrency(e.target.value as CurrencyCode)}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="ALL">ALL</option>
                    <option value="EUR">EUR</option>
                    <option value="USD">USD</option>
                  </select>
                  <input
                    type="date"
                    value={editPoNeededBy}
                    onChange={(e) => setEditPoNeededBy(e.target.value)}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    title="Afati i nevojshëm"
                  />
                  <textarea
                    rows={2}
                    value={editPoJustification}
                    onChange={(e) => setEditPoJustification(e.target.value)}
                    placeholder="Arsyetimi teknik / pedagogjik..."
                    className="sm:col-span-2 lg:col-span-4 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  />
                  <div className="sm:col-span-2 lg:col-span-4 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingOrderMeta(false)}
                      className="rounded border border-slate-300 bg-white px-3 py-1 text-xs text-slate-700"
                    >
                      Anulo
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded bg-blue-600 px-3.5 py-1 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                    >
                      Ruaj ndryshimet
                    </button>
                  </div>
                </form>
              )}

              {/* Shenimet e auditimit te zinxhirit */}
              {(detailOrder.teacher_verify_note || detailOrder.dept_review_note) && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {detailOrder.teacher_verify_note && (
                    <div className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900">
                      <strong>Shënim i Mësuesit Primar:</strong> {detailOrder.teacher_verify_note}
                    </div>
                  )}
                  {detailOrder.dept_review_note && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                      <strong>Shënim i Shefit të Departamentit:</strong> {detailOrder.dept_review_note}
                    </div>
                  )}
                </div>
              )}

              {/* Rreshtat e artikujve */}
              <div>
                <h5 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Artikujt ({detailItems.length})
                </h5>
                <div className="mt-2 overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-2.5 py-2">Artikulli</th>
                        <th className="px-2.5 py-2">Sasia</th>
                        <th className="px-2.5 py-2">Çmimi/njësi</th>
                        <th className="px-2.5 py-2">Shuma</th>
                        <th className="px-2.5 py-2">Burimi / Furnitori</th>
                        {canEditSelected && <th className="px-2.5 py-2 text-right">Veprime</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {detailItems.map((it) => (
                        <tr key={it.id}>
                          <td className="px-2.5 py-2">
                            <div className="font-medium text-slate-900">{it.item_name}</div>
                            {it.technical_spec && (
                              <div className="text-[11px] text-slate-500">{it.technical_spec}</div>
                            )}
                          </td>
                          <td className="px-2.5 py-2">
                            {it.quantity} {it.unit}
                          </td>
                          <td className="px-2.5 py-2">
                            {Number(it.estimated_unit_price).toFixed(2)} {detailOrder.currency}
                          </td>
                          <td className="px-2.5 py-2 font-medium">
                            {Number(it.line_total).toFixed(2)} {detailOrder.currency}
                          </td>
                          <td className="px-2.5 py-2">
                            {it.supplier_name || '—'}{' '}
                            {it.source_url && (
                              <a
                                href={it.source_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-blue-600 underline"
                              >
                                Link
                              </a>
                            )}
                          </td>
                          {canEditSelected && (
                            <td className="px-2.5 py-2 text-right whitespace-nowrap">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => startEditItem(it)}
                                className="mr-2 text-blue-600 hover:underline"
                              >
                                Ndrysho
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleDeleteItem(it.id)}
                                className="text-red-600 hover:underline"
                              >
                                Hiq
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Formulari inline i editimit te nje rreshti artikulli ekzistues */}
                {editingItemId && canEditSelected && (
                  <form
                    onSubmit={handleUpdateItem}
                    className="mt-3 grid grid-cols-1 gap-2 rounded-lg border border-blue-200 bg-blue-50/50 p-3 sm:grid-cols-6"
                  >
                    <div className="sm:col-span-6 text-[11px] font-semibold text-blue-900">
                      Përditëso artikullin e zgjedhur
                    </div>
                    <input
                      required
                      value={editItemDraft.item_name}
                      onChange={(e) => setEditItemDraft((p) => ({ ...p, item_name: e.target.value }))}
                      placeholder="Emri i artikullit *"
                      className="sm:col-span-2 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={editItemDraft.quantity}
                      onChange={(e) => setEditItemDraft((p) => ({ ...p, quantity: e.target.value }))}
                      placeholder="Sasia"
                      className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <input
                      value={editItemDraft.unit}
                      onChange={(e) => setEditItemDraft((p) => ({ ...p, unit: e.target.value }))}
                      placeholder="Njësia"
                      className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={editItemDraft.estimated_unit_price}
                      onChange={(e) =>
                        setEditItemDraft((p) => ({ ...p, estimated_unit_price: e.target.value }))
                      }
                      placeholder="Çmimi"
                      className="sm:col-span-2 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <input
                      value={editItemDraft.technical_spec}
                      onChange={(e) =>
                        setEditItemDraft((p) => ({ ...p, technical_spec: e.target.value }))
                      }
                      placeholder="Specifikim teknik"
                      className="sm:col-span-2 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <input
                      value={editItemDraft.supplier_name}
                      onChange={(e) =>
                        setEditItemDraft((p) => ({ ...p, supplier_name: e.target.value }))
                      }
                      placeholder="Furnitori"
                      className="sm:col-span-2 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="url"
                      value={editItemDraft.source_url}
                      onChange={(e) => setEditItemDraft((p) => ({ ...p, source_url: e.target.value }))}
                      placeholder="Link burimi https://..."
                      className="sm:col-span-2 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <div className="sm:col-span-6 flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingItemId(null)}
                        className="rounded border border-slate-300 bg-white px-3 py-1 text-xs text-slate-700"
                      >
                        Anulo
                      </button>
                      <button
                        type="submit"
                        disabled={busy}
                        className="rounded bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                      >
                        Ruaj artikullin
                      </button>
                    </div>
                  </form>
                )}

                {canEditSelected && (
                  <form
                    onSubmit={handleAddItem}
                    className="mt-3 grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-6"
                  >
                    <input
                      required
                      value={newItem.item_name}
                      onChange={(e) => setNewItem((p) => ({ ...p, item_name: e.target.value }))}
                      placeholder="+ Emri i artikullit"
                      className="sm:col-span-2 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={newItem.quantity}
                      onChange={(e) => setNewItem((p) => ({ ...p, quantity: e.target.value }))}
                      className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <input
                      value={newItem.unit}
                      onChange={(e) => setNewItem((p) => ({ ...p, unit: e.target.value }))}
                      placeholder="Njësia"
                      className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={newItem.estimated_unit_price}
                      onChange={(e) =>
                        setNewItem((p) => ({ ...p, estimated_unit_price: e.target.value }))
                      }
                      placeholder="Çmimi"
                      className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                    >
                      Shto
                    </button>
                  </form>
                )}
              </div>

              {/* Shtojcat MinIO (fatura / preventiva) */}
              <div>
                <h5 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Fatura / Preventiva ({detailFiles.length})
                </h5>
                {detailFiles.length === 0 ? (
                  <p className="mt-1.5 text-xs text-slate-500">Nuk ka ende skedarë të bashkëngjitur.</p>
                ) : (
                  <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
                    {detailFiles.map((f) => (
                      <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
                        <div>
                          <span className="font-medium text-slate-900">{f.original_filename}</span>{' '}
                          <span className="text-slate-500">
                            ({formatBytes(f.size_bytes)} · {formatDateTime(f.created_at)})
                          </span>
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => void handleDownloadFile(f.id)}
                            className="text-blue-600 hover:underline"
                          >
                            Shkarko
                          </button>
                          {canEditSelected && (
                            <button
                              type="button"
                              onClick={() => void handleDeleteFile(f.id)}
                              className="text-red-600 hover:underline"
                            >
                              Fshi
                            </button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                {canEditSelected && (
                  <form onSubmit={handleUploadAttachment} className="mt-2 flex flex-wrap items-center gap-2">
                    <input
                      type="file"
                      accept=".pdf,.docx,.xlsx,.png,.jpg,.jpeg,.webp"
                      onChange={(e) => setAttachFile(e.target.files?.[0] ?? null)}
                      className="text-xs"
                    />
                    <button
                      type="submit"
                      disabled={!attachFile || attaching}
                      className="rounded border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      {attaching ? `Duke ngarkuar ${attachProgress}%...` : 'Ngarko shtojcën'}
                    </button>
                  </form>
                )}
              </div>

              {/* Butonat e zinxhirit te miratimit sipas rolit dhe statusit */}
              <div className="space-y-3 border-t border-slate-100 pt-4">
                {/* Draft / Returned -> Submit / Cancel / Delete */}
                {canEditSelected && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy || detailItems.length === 0}
                      onClick={() =>
                        void runOrderAction(
                          `/purchase-orders/${detailOrder.id}/submit`,
                          'POST',
                          {},
                          'Fletë-Porosia u dorëzua për verifikim teknik te Mësuesi Primar.',
                        )
                      }
                      className="rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                      Dorëzo për verifikim
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm('Ta anulojmë këtë Fletë-Porosi?')) {
                          void runOrderAction(
                            `/purchase-orders/${detailOrder.id}/cancel`,
                            'POST',
                            {},
                            'Fletë-Porosia u anulua.',
                          );
                        }
                      }}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-700"
                    >
                      Anulo
                    </button>
                    {detailOrder.status === 'draft' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          if (window.confirm('Ta fshijmë këtë draft Fletë-Porosi?')) {
                            void runOrderAction(
                              `/purchase-orders/${detailOrder.id}`,
                              'DELETE',
                              undefined,
                              'Draft Fletë-Porosia u fshi.',
                              true,
                            );
                          }
                        }}
                        className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700"
                      >
                        Fshi draftin
                      </button>
                    )}
                  </div>
                )}

                {/* Verifikimi teknik nga Mesues_Primar / Admin */}
                {!isArchived && canVerify && detailOrder.status === 'submitted' && (
                  <div className="space-y-2 rounded-lg border border-blue-200 bg-blue-50/50 p-3">
                    <div className="text-xs font-semibold text-blue-900">
                      Verifikimi teknik (Mësues Primar)
                    </div>
                    <input
                      value={reviewNote}
                      onChange={(e) => setReviewNote(e.target.value)}
                      placeholder="Shënim (i detyrueshëm për kthim)..."
                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void runOrderAction(
                            `/purchase-orders/${detailOrder.id}/verify`,
                            'POST',
                            { decision: 'verify', note: reviewNote },
                            'Fletë-Porosia u verifikua teknikisht dhe iu dërgua Shefit të Departamentit.',
                          )
                        }
                        className="rounded bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        Verifiko teknikisht
                      </button>
                      <button
                        type="button"
                        disabled={busy || !reviewNote.trim()}
                        onClick={() =>
                          void runOrderAction(
                            `/purchase-orders/${detailOrder.id}/verify`,
                            'POST',
                            { decision: 'return', note: reviewNote },
                            'Fletë-Porosia u kthye për rishikim.',
                          )
                        }
                        className="rounded border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 disabled:opacity-50"
                      >
                        Kthe për rishikim
                      </button>
                    </div>
                  </div>
                )}

                {/* Miratimi buxhetor nga Shef_Departamenti / Admin */}
                {!isArchived && canDeptApprove && detailOrder.status === 'teacher_verified' && (
                  <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50/50 p-3">
                    <div className="text-xs font-semibold text-amber-900">
                      Miratimi i buxhetit (Shef Departamenti)
                    </div>
                    <input
                      value={reviewNote}
                      onChange={(e) => setReviewNote(e.target.value)}
                      placeholder="Shënim (i detyrueshëm për kthim/refuzim)..."
                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void runOrderAction(
                            `/purchase-orders/${detailOrder.id}/dept-review`,
                            'POST',
                            { decision: 'approve', note: reviewNote },
                            'Buxheti i Fletë-Porosisë u aprovua.',
                          )
                        }
                        className="rounded bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        Aprovo buxhetin
                      </button>
                      <button
                        type="button"
                        disabled={busy || !reviewNote.trim()}
                        onClick={() =>
                          void runOrderAction(
                            `/purchase-orders/${detailOrder.id}/dept-review`,
                            'POST',
                            { decision: 'return', note: reviewNote },
                            'Fletë-Porosia u kthye për rishikim.',
                          )
                        }
                        className="rounded border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-amber-800 disabled:opacity-50"
                      >
                        Kthe
                      </button>
                      <button
                        type="button"
                        disabled={busy || !reviewNote.trim()}
                        onClick={() =>
                          void runOrderAction(
                            `/purchase-orders/${detailOrder.id}/dept-review`,
                            'POST',
                            { decision: 'reject', note: reviewNote },
                            'Fletë-Porosia u refuzua.',
                          )
                        }
                        className="rounded border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 disabled:opacity-50"
                      >
                        Refuzo
                      </button>
                    </div>
                  </div>
                )}

                {/* Furnizimi: approved -> ordered (Shef/Admin) | ordered -> delivered (Shef/Admin/Mesues_Primar) */}
                {((canOrder && detailOrder.status === 'approved') ||
                  (canConfirmDelivery && detailOrder.status === 'ordered')) && (
                  <div className="space-y-2 rounded-lg border border-indigo-200 bg-indigo-50/50 p-3">
                    <div className="text-xs font-semibold text-indigo-900">
                      Gjurmimi i furnizimit
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        value={procRef}
                        onChange={(e) => setProcRef(e.target.value)}
                        placeholder="Referenca e porosisë / faturës"
                        className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                      <input
                        value={procNote}
                        onChange={(e) => setProcNote(e.target.value)}
                        placeholder="Shënim furnizimi (opsional)"
                        className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div className="flex gap-2">
                      {canOrder && detailOrder.status === 'approved' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void runOrderAction(
                              `/purchase-orders/${detailOrder.id}/procurement`,
                              'POST',
                              {
                                status: 'ordered',
                                procurement_reference: procRef,
                                procurement_note: procNote,
                              },
                              'Fletë-Porosia u shënua si e porositur (ordered).',
                            )
                          }
                          className="rounded bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                        >
                          Shëno të porositur
                        </button>
                      )}
                      {canConfirmDelivery && detailOrder.status === 'ordered' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void runOrderAction(
                              `/purchase-orders/${detailOrder.id}/procurement`,
                              'POST',
                              {
                                status: 'delivered',
                                procurement_reference: procRef,
                                procurement_note: procNote,
                              },
                              'Mbërritja e mallit në laborator u konfirmua (delivered).',
                            )
                          }
                          className="rounded bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
                        >
                          Konfirmo dorëzimin në laborator
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
