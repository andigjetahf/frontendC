'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Badge } from '@/components/badge';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import {
  EQUIPMENT_CATEGORY_LABEL,
  EQUIPMENT_CONDITION_CLASS,
  EQUIPMENT_CONDITION_LABEL,
  formatDateTime,
  RESERVATION_STATUS_CLASS,
  RESERVATION_STATUS_LABEL,
  RETURN_CONDITION_LABEL,
} from '@/lib/format';
import type {
  ClubEquipmentItem,
  EquipmentAvailabilitySlot,
  EquipmentCategory,
  EquipmentConditionStatus,
  EquipmentReservation,
  ProjectItem,
  ReservationReturnCondition,
} from '@/lib/types';

/**
 * Tab-i "Pajisjet" me dy seksione:
 *  1) Inventari teknik (i lidhur me club_lineage_id).
 *  2) Rezervimet e Pajisjeve (me orar, anti-double-booking sweep-line, checkout/return).
 */
export function ClubEquipmentTab({
  clubId,
  currentUserId = '',
  isArchived,
  isActiveClub = true,
  isStudent = false,
  canManageEquipment,
  canUpdateEquipmentStatus,
  canReserveEquipment = false,
  canReviewReservations = false,
  canReturnReservations = false,
  canSeeArchived,
}: {
  clubId: string;
  currentUserId?: string;
  isArchived: boolean;
  isActiveClub?: boolean;
  isStudent?: boolean;
  canManageEquipment: boolean;
  canUpdateEquipmentStatus: boolean;
  canReserveEquipment?: boolean;
  canReviewReservations?: boolean;
  canReturnReservations?: boolean;
  canSeeArchived: boolean;
}) {
  const [subTab, setSubTab] = useState<'inventory' | 'reservations'>('inventory');
  const [items, setItems] = useState<ClubEquipmentItem[]>([]);
  const [reservations, setReservations] = useState<EquipmentReservation[]>([]);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Gjendja e formularit te rezervimit me orar
  const [showReserveForm, setShowReserveForm] = useState(false);
  const [resEqId, setResEqId] = useState('');
  const [resProjectId, setResProjectId] = useState('');
  const [resQty, setResQty] = useState('1');
  const [resStartsAt, setResStartsAt] = useState('');
  const [resEndsAt, setResEndsAt] = useState('');
  const [resPurpose, setResPurpose] = useState('');
  const [availabilityInfo, setAvailabilityInfo] = useState<{
    total_quantity: number;
    peak_reserved_quantity: number;
    available_quantity: number;
    slots: EquipmentAvailabilitySlot[];
  } | null>(null);

  // Gjendja e kthimit (return), refuzimit dhe editimit inline (PATCH) te rezervimit
  const [returningRes, setReturningRes] = useState<EquipmentReservation | null>(null);
  const [returnCond, setReturnCond] = useState<ReservationReturnCondition>('functional');
  const [returnNote, setReturnNote] = useState('');
  const [rejectingRes, setRejectingRes] = useState<EquipmentReservation | null>(null);
  const [rejectNote, setRejectNote] = useState('');
  const [editingRes, setEditingRes] = useState<EquipmentReservation | null>(null);
  const [editResQty, setEditResQty] = useState('1');
  const [editResStartsAt, setEditResStartsAt] = useState('');
  const [editResEndsAt, setEditResEndsAt] = useState('');
  const [editResPurpose, setEditResPurpose] = useState('');

  // Formular shtimi (vetem per equipment.manage)
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [assetTag, setAssetTag] = useState('');
  const [category, setCategory] = useState<EquipmentCategory>('printer_3d');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('copë');
  const [conditionStatus, setConditionStatus] = useState<EquipmentConditionStatus>('functional');
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');

  // Formular editimi per nje pajisje ekzistuese
  const [editingItem, setEditingItem] = useState<ClubEquipmentItem | null>(null);
  const [editName, setEditName] = useState('');
  const [editAssetTag, setEditAssetTag] = useState('');
  const [editCategory, setEditCategory] = useState<EquipmentCategory>('other');
  const [editQuantity, setEditQuantity] = useState('1');
  const [editUnit, setEditUnit] = useState('copë');
  const [editCondition, setEditCondition] = useState<EquipmentConditionStatus>('functional');
  const [editLocation, setEditLocation] = useState('');
  const [editNotes, setEditNotes] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = includeArchived ? '?include_archived=true' : '';
      const [eqRes, resList, projRes] = await Promise.all([
        apiRequest<{ items: ClubEquipmentItem[] }>(`/clubs/${clubId}/equipment${qs}`),
        apiRequest<{ items: EquipmentReservation[] }>(`/clubs/${clubId}/equipment-reservations`).catch(
          () => ({ items: [] as EquipmentReservation[] }),
        ),
        apiRequest<{ projects: ProjectItem[] }>(`/clubs/${clubId}/projects`).catch(() => ({
          projects: [] as ProjectItem[],
        })),
      ]);
      setItems(eqRes.items);
      setReservations(resList.items);
      setProjects(projRes.projects);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Nuk u ngarkua inventari i pajisjeve.',
      });
    } finally {
      setLoading(false);
    }
  }, [clubId, includeArchived]);

  // Pajisjet aktive funksionale dhe projektet Hard/Legendary qe lejohen per rezervim
  const reservableEquipment = items.filter(
    (it) => it.status === 'active' && it.condition_status === 'functional',
  );
  const eligibleProjects = projects.filter(
    (p) => p.project_tier === 'hard' || p.project_tier === 'legendary',
  );

  // Kontrollon disponueshmerine permes algoritmit sweep-line ne backend
  async function handleCheckAvailability() {
    setFeedback(null);
    setAvailabilityInfo(null);
    if (!resEqId || !resStartsAt || !resEndsAt) {
      setFeedback({
        type: 'err',
        text: 'Zgjidhni pajisjen, datën/orën e fillimit dhe të mbarimit për të kontrolluar disponueshmërinë.',
      });
      return;
    }
    try {
      const fromIso = new Date(resStartsAt).toISOString();
      const toIso = new Date(resEndsAt).toISOString();
      const res = await apiRequest<{
        total_quantity: number;
        peak_reserved_quantity: number;
        available_quantity: number;
        slots: EquipmentAvailabilitySlot[];
      }>(
        `/clubs/${clubId}/equipment/${resEqId}/availability?from=${encodeURIComponent(fromIso)}&to=${encodeURIComponent(toIso)}`,
      );
      setAvailabilityInfo(res);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Nuk u kontrollua disponueshmëria.',
      });
    }
  }

  // Krijon nje rezervim te ri (pending per nxenesit, confirmed direkt per stafin)
  async function handleCreateReservation(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    if (isStudent && !resProjectId) {
      setFeedback({
        type: 'err',
        text: 'Nxënësit duhet ta lidhin rezervimin me një projekt Hard ose Legendary.',
      });
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest<{ reservation: EquipmentReservation }>(
        `/clubs/${clubId}/equipment-reservations`,
        {
          method: 'POST',
          body: JSON.stringify({
            equipment_id: resEqId,
            project_id: resProjectId || null,
            quantity_reserved: Math.max(1, Number(resQty) || 1),
            starts_at: new Date(resStartsAt).toISOString(),
            ends_at: new Date(resEndsAt).toISOString(),
            purpose: resPurpose.trim(),
          }),
        },
      );
      setShowReserveForm(false);
      setResPurpose('');
      setResQty('1');
      setAvailabilityInfo(null);
      setFeedback({
        type: 'ok',
        text:
          res.reservation.status === 'confirmed'
            ? 'Rezervimi u konfirmua menjëherë.'
            : 'Kërkesa e rezervimit u dërgua për miratim te mësuesi.',
      });
      await load();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi rezervimi i pajisjes.',
      });
    } finally {
      setBusy(false);
    }
  }

  // Konverton timestamp ISO ne formatin e input type="datetime-local"
  function toDateTimeLocal(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  // Hap formularin inline te editimit per nje rezervim pending ose confirmed
  function startEditReservation(r: EquipmentReservation) {
    setEditingRes(r);
    setEditResQty(String(r.quantity_reserved));
    setEditResStartsAt(toDateTimeLocal(r.starts_at));
    setEditResEndsAt(toDateTimeLocal(r.ends_at));
    setEditResPurpose(r.purpose);
    setFeedback(null);
  }

  // Ruan ndryshimet e orarit/sasise/qellimit te rezervimit (PATCH /equipment-reservations/:id)
  async function handleUpdateReservation(e: React.FormEvent) {
    e.preventDefault();
    if (!editingRes) return;
    setFeedback(null);
    setBusy(true);
    try {
      await apiRequest(`/equipment-reservations/${editingRes.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          quantity_reserved: Math.max(1, Number(editResQty) || 1),
          starts_at: new Date(editResStartsAt).toISOString(),
          ends_at: new Date(editResEndsAt).toISOString(),
          purpose: editResPurpose.trim(),
        }),
      });
      setEditingRes(null);
      setFeedback({ type: 'ok', text: 'Rezervimi u përditësua me sukses.' });
      await load();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi përditësimi i rezervimit.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleReservationAction(
    path: string,
    body: Record<string, unknown>,
    okText: string,
  ) {
    setFeedback(null);
    setBusy(true);
    try {
      await apiRequest(path, { method: 'POST', body: JSON.stringify(body) });
      setRejectingRes(null);
      setRejectNote('');
      setReturningRes(null);
      setReturnNote('');
      setReturnCond('functional');
      setFeedback({ type: 'ok', text: okText });
      await load();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Veprimi mbi rezervimin dështoi.',
      });
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    void load();
  }, [load]);

  function startEdit(item: ClubEquipmentItem) {
    setEditingItem(item);
    setEditName(item.name);
    setEditAssetTag(item.asset_tag ?? '');
    setEditCategory(item.category);
    setEditQuantity(String(item.quantity));
    setEditUnit(item.unit);
    setEditCondition(item.condition_status);
    setEditLocation(item.location ?? '');
    setEditNotes(item.notes ?? '');
    setFeedback(null);
  }

  // Shton nje pajisje te re ne inventarin teknik te familjes se klubit
  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    try {
      await apiRequest(`/clubs/${clubId}/equipment`, {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          asset_tag: assetTag.trim() || null,
          category,
          quantity: Math.max(1, Number(quantity) || 1),
          unit: unit.trim() || 'copë',
          condition_status: conditionStatus,
          location: location.trim(),
          notes: notes.trim(),
        }),
      });
      setName('');
      setAssetTag('');
      setQuantity('1');
      setUnit('copë');
      setConditionStatus('functional');
      setLocation('');
      setNotes('');
      setShowAdd(false);
      setFeedback({ type: 'ok', text: 'Pajisja u shtua në inventarin e klubit.' });
      await load();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi shtimi i pajisjes.',
      });
    } finally {
      setBusy(false);
    }
  }

  // Ruan ndryshimet: Mesues_Mentor dergon vetem condition_status & notes per perputhje me RBAC
  async function handleUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!editingItem) return;
    setFeedback(null);
    setBusy(true);
    try {
      const payload = canManageEquipment
        ? {
            name: editName.trim(),
            asset_tag: editAssetTag.trim() || null,
            category: editCategory,
            quantity: Math.max(1, Number(editQuantity) || 1),
            unit: editUnit.trim() || 'copë',
            condition_status: editCondition,
            location: editLocation.trim(),
            notes: editNotes.trim(),
          }
        : {
            condition_status: editCondition,
            notes: editNotes.trim(),
          };

      await apiRequest(`/clubs/${clubId}/equipment/${editingItem.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setEditingItem(null);
      setFeedback({ type: 'ok', text: 'Të dhënat e pajisjes u përditësuan.' });
      await load();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi përditësimi i pajisjes.',
      });
    } finally {
      setBusy(false);
    }
  }

  // Soft-delete (arkivim) qe historiku i raporteve te mos humbase referencen
  async function handleArchive(item: ClubEquipmentItem) {
    if (
      !window.confirm(
        `Jeni i sigurt që dëshironi të arkivoni pajisjen "${item.name}"? (Do të ruhet në historikun e raporteve.)`,
      )
    ) {
      return;
    }
    setFeedback(null);
    setBusy(true);
    try {
      await apiRequest(`/clubs/${clubId}/equipment/${item.id}`, { method: 'DELETE' });
      if (editingItem?.id === item.id) setEditingItem(null);
      setFeedback({ type: 'ok', text: `Pajisja "${item.name}" u arkivua.` });
      await load();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi arkivimi i pajisjes.',
      });
    } finally {
      setBusy(false);
    }
  }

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

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSubTab('inventory')}
          className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
            subTab === 'inventory'
              ? 'bg-blue-600 text-white'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          Inventari ({items.filter((i) => i.status === 'active').length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('reservations')}
          className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
            subTab === 'reservations'
              ? 'bg-blue-600 text-white'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          Rezervimet e Pajisjeve ({reservations.length})
        </button>
      </div>

      {subTab === 'inventory' && (
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Inventari teknik i pajisjeve
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Pajisjet e përhershme të klubit (ruhen automatikisht mes viteve shkollore dhe fotografohen te raportet).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {canSeeArchived && (
              <label className="flex items-center gap-1.5 text-xs text-slate-600">
                <input
                  type="checkbox"
                  checked={includeArchived}
                  onChange={(e) => setIncludeArchived(e.target.checked)}
                />
                Shfaq të arkivuarat
              </label>
            )}
            {canManageEquipment && !isArchived && (
              <button
                type="button"
                onClick={() => setShowAdd((v) => !v)}
                className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
              >
                {showAdd ? 'Mbyll' : '+ Shto pajisje'}
              </button>
            )}
          </div>
        </div>

        {/* Shenim informues per rolin Mesues_Mentor */}
        {!canManageEquipment && canUpdateEquipmentStatus && !isArchived && (
          <div className="mt-3 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900">
            Si <strong>Mësues Mentor</strong>, mund të përditësoni gjendjen teknike dhe shënimet e pajisjeve (p.sh. kur kërkon mirëmbajtje).
          </div>
        )}

        {showAdd && canManageEquipment && !isArchived && (
          <form
            onSubmit={handleCreate}
            className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-3"
          >
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Emri i pajisjes (p.sh. Printer 3D Prusa)"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              value={assetTag}
              onChange={(e) => setAssetTag(e.target.value)}
              placeholder="Kod inventari / Serial (opsional)"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as EquipmentCategory)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {(Object.keys(EQUIPMENT_CATEGORY_LABEL) as EquipmentCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {EQUIPMENT_CATEGORY_LABEL[cat]}
                </option>
              ))}
            </select>
            <div className="flex gap-2">
              <input
                required
                type="number"
                min={1}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-24 rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="Njësia (copë)"
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <select
              value={conditionStatus}
              onChange={(e) => setConditionStatus(e.target.value as EquipmentConditionStatus)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {(Object.keys(EQUIPMENT_CONDITION_LABEL) as EquipmentConditionStatus[]).map((st) => (
                <option key={st} value={st}>
                  {EQUIPMENT_CONDITION_LABEL[st]}
                </option>
              ))}
            </select>
            <input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Vendndodhja (p.sh. Lab 204)"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Shënime teknike / mirëmbajtje..."
              className="sm:col-span-2 lg:col-span-3 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="sm:col-span-2 lg:col-span-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-700"
              >
                Anulo
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {busy ? 'Duke ruajtur...' : 'Ruaj pajisjen'}
              </button>
            </div>
          </form>
        )}

        {editingItem && !isArchived && (canManageEquipment || canUpdateEquipmentStatus) && (
          <form
            onSubmit={handleUpdate}
            className="mt-4 grid grid-cols-1 gap-3 rounded-lg border border-blue-200 bg-blue-50/50 p-4 sm:grid-cols-2 lg:grid-cols-3"
          >
            <div className="sm:col-span-2 lg:col-span-3 text-xs font-semibold text-blue-900">
              {canManageEquipment
                ? `Ndrysho pajisjen: ${editingItem.name}`
                : `Përditëso gjendjen: ${editingItem.name}`}
            </div>
            {canManageEquipment && (
              <>
                <input
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
                <input
                  value={editAssetTag}
                  onChange={(e) => setEditAssetTag(e.target.value)}
                  placeholder="Kod inventari"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
                <select
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value as EquipmentCategory)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                >
                  {(Object.keys(EQUIPMENT_CATEGORY_LABEL) as EquipmentCategory[]).map((cat) => (
                    <option key={cat} value={cat}>
                      {EQUIPMENT_CATEGORY_LABEL[cat]}
                    </option>
                  ))}
                </select>
                <div className="flex gap-2">
                  <input
                    required
                    type="number"
                    min={1}
                    value={editQuantity}
                    onChange={(e) => setEditQuantity(e.target.value)}
                    className="w-20 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  />
                  <input
                    value={editUnit}
                    onChange={(e) => setEditUnit(e.target.value)}
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  />
                </div>
                <input
                  value={editLocation}
                  onChange={(e) => setEditLocation(e.target.value)}
                  placeholder="Vendndodhja"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
              </>
            )}
            <select
              value={editCondition}
              onChange={(e) => setEditCondition(e.target.value as EquipmentConditionStatus)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
            >
              {(Object.keys(EQUIPMENT_CONDITION_LABEL) as EquipmentConditionStatus[]).map((st) => (
                <option key={st} value={st}>
                  {EQUIPMENT_CONDITION_LABEL[st]}
                </option>
              ))}
            </select>
            <textarea
              rows={2}
              value={editNotes}
              onChange={(e) => setEditNotes(e.target.value)}
              placeholder="Shënime mbi gjendjen / mirëmbajtjen..."
              className="sm:col-span-2 lg:col-span-3 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
            />
            <div className="sm:col-span-2 lg:col-span-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs text-slate-700"
              >
                Anulo
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                Ruaj
              </button>
            </div>
          </form>
        )}

        {loading ? (
          <div className="mt-4 text-sm text-slate-500">Duke ngarkuar pajisjet...</div>
        ) : items.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">
            Ky klub nuk ka ende pajisje të regjistruara në inventar.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-3 py-2 font-medium">Pajisja</th>
                  <th className="px-3 py-2 font-medium">Kategoria</th>
                  <th className="px-3 py-2 font-medium">Sasia</th>
                  <th className="px-3 py-2 font-medium">Gjendja</th>
                  <th className="px-3 py-2 font-medium">Vendndodhja</th>
                  <th className="px-3 py-2 font-medium">Shënime</th>
                  {(canManageEquipment || canUpdateEquipmentStatus) && !isArchived && (
                    <th className="px-3 py-2 text-right font-medium">Veprime</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => (
                  <tr
                    key={item.id}
                    className={item.status === 'archived' ? 'bg-slate-50 text-slate-400' : ''}
                  >
                    <td className="px-3 py-2.5">
                      <div className="font-medium text-slate-900">
                        {item.name}
                        {item.status === 'archived' && (
                          <Badge className="ml-2 bg-slate-200 text-slate-600">Arkivuar</Badge>
                        )}
                      </div>
                      {item.asset_tag && (
                        <div className="text-[11px] text-slate-500">Kod: {item.asset_tag}</div>
                      )}
                    </td>
                    <td className="px-3 py-2.5">{EQUIPMENT_CATEGORY_LABEL[item.category]}</td>
                    <td className="px-3 py-2.5">
                      {item.quantity} {item.unit}
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge className={EQUIPMENT_CONDITION_CLASS[item.condition_status]}>
                        {EQUIPMENT_CONDITION_LABEL[item.condition_status]}
                      </Badge>
                    </td>
                    <td className="px-3 py-2.5">{item.location || '—'}</td>
                    <td className="max-w-xs px-3 py-2.5 text-slate-600">
                      {item.notes || '—'}
                    </td>
                    {(canManageEquipment || canUpdateEquipmentStatus) && !isArchived && (
                      <td className="px-3 py-2.5 text-right">
                        {item.status === 'active' && (
                          <div className="flex justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => startEdit(item)}
                              className="rounded border border-slate-200 px-2 py-1 font-medium text-slate-700 hover:bg-slate-50"
                            >
                              {canManageEquipment ? 'Ndrysho' : 'Gjendja'}
                            </button>
                            {canManageEquipment && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleArchive(item)}
                                className="rounded border border-red-200 px-2 py-1 font-medium text-red-700 hover:bg-red-50 disabled:opacity-60"
                              >
                                Arkivo
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      )}

      {subTab === 'reservations' && (
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Rezervimet me orar të pajisjeve
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Mbrojtje automatike anti-double-booking (afat maksimal 14 ditë). Kërkesat e nxënësve kalojnë me miratim të mësuesit.
              </p>
            </div>
            {canReserveEquipment && isActiveClub && reservableEquipment.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setShowReserveForm((v) => !v);
                  if (!resEqId && reservableEquipment[0]) {
                    setResEqId(reservableEquipment[0].id);
                  }
                }}
                className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
              >
                {showReserveForm ? 'Mbyll' : '+ Rezervo pajisje'}
              </button>
            )}
          </div>

          {showReserveForm && canReserveEquipment && isActiveClub && (
            <form
              onSubmit={handleCreateReservation}
              className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/40 p-4"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <select
                  required
                  value={resEqId}
                  onChange={(e) => {
                    setResEqId(e.target.value);
                    setAvailabilityInfo(null);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                >
                  <option value="">Zgjidh pajisjen funksionale *</option>
                  {reservableEquipment.map((eq) => (
                    <option key={eq.id} value={eq.id}>
                      {eq.name} ({eq.quantity} {eq.unit})
                    </option>
                  ))}
                </select>
                <select
                  required={isStudent}
                  value={resProjectId}
                  onChange={(e) => setResProjectId(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                >
                  <option value="">
                    {isStudent ? 'Zgjidh projektin (Hard/Legendary) *' : 'Përdorim klubi / pa projekt'}
                  </option>
                  {eligibleProjects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title} ({p.project_tier})
                    </option>
                  ))}
                </select>
                <input
                  required
                  type="number"
                  min={1}
                  value={resQty}
                  onChange={(e) => setResQty(e.target.value)}
                  placeholder="Sasia e rezervuar"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <label className="block text-[11px] text-slate-600">
                  Fillimi (starts_at)
                  <input
                    required
                    type="datetime-local"
                    value={resStartsAt}
                    onChange={(e) => {
                      setResStartsAt(e.target.value);
                      setAvailabilityInfo(null);
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </label>
                <label className="block text-[11px] text-slate-600">
                  Mbarimi (ends_at, max 14 ditë)
                  <input
                    required
                    type="datetime-local"
                    value={resEndsAt}
                    onChange={(e) => {
                      setResEndsAt(e.target.value);
                      setAvailabilityInfo(null);
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </label>
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() => void handleCheckAvailability()}
                    className="w-full rounded-lg border border-blue-300 bg-white px-3 py-2 text-xs font-medium text-blue-700 hover:bg-blue-50"
                  >
                    Kontrollo disponueshmërinë
                  </button>
                </div>
                <textarea
                  required
                  rows={2}
                  value={resPurpose}
                  onChange={(e) => setResPurpose(e.target.value)}
                  placeholder="Qëllimi i përdorimit (p.sh. Printim prototipi v2 për projektin)..."
                  className="sm:col-span-2 lg:col-span-3 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                />
              </div>

              {availabilityInfo && (
                <div
                  className={`rounded-lg border px-3 py-2 text-xs ${
                    availabilityInfo.available_quantity >= (Number(resQty) || 1)
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : 'border-red-200 bg-red-50 text-red-900'
                  }`}
                >
                  Në këtë orar janë të lira{' '}
                  <strong>{availabilityInfo.available_quantity}</strong> nga{' '}
                  <strong>{availabilityInfo.total_quantity}</strong> njësi (ngarkesa max e zënë:{' '}
                  {availabilityInfo.peak_reserved_quantity}, rezervime që mbivendosen:{' '}
                  {availabilityInfo.slots.length}).
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowReserveForm(false)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700"
                >
                  Anulo
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {busy ? 'Duke ruajtur...' : 'Dërgo rezervimin'}
                </button>
              </div>
            </form>
          )}

          {/* Panel i shpejte per refuzimin e nje rezervimi pending */}
          {rejectingRes && (
            <div className="space-y-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs">
              <div className="font-semibold text-red-900">
                Refuzo rezervimin: {rejectingRes.equipment_name}
              </div>
              <input
                value={rejectNote}
                onChange={(e) => setRejectNote(e.target.value)}
                placeholder="Arsyeja e refuzimit (e detyrueshme)..."
                className="w-full rounded border border-red-200 bg-white px-2.5 py-1.5"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setRejectingRes(null);
                    setRejectNote('');
                  }}
                  className="rounded border border-slate-300 bg-white px-2.5 py-1"
                >
                  Anulo
                </button>
                <button
                  type="button"
                  disabled={busy || !rejectNote.trim()}
                  onClick={() =>
                    void handleReservationAction(
                      `/equipment-reservations/${rejectingRes.id}/review`,
                      { decision: 'reject', review_note: rejectNote },
                      'Rezervimi u refuzua.',
                    )
                  }
                  className="rounded bg-red-600 px-3 py-1 font-semibold text-white disabled:opacity-50"
                >
                  Konfirmo refuzimin
                </button>
              </div>
            </div>
          )}

          {/* Panel inline i editimit te orarit/sasise per rezervimin pending ose confirmed */}
          {editingRes && (
            <form
              onSubmit={handleUpdateReservation}
              className="space-y-3 rounded-lg border border-blue-200 bg-blue-50/50 p-3.5 text-xs"
            >
              <div className="font-semibold text-blue-950">
                Ndrysho rezervimin: {editingRes.equipment_name}
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <label className="block text-[11px] text-slate-600">
                  Sasia
                  <input
                    required
                    type="number"
                    min={1}
                    value={editResQty}
                    onChange={(e) => setEditResQty(e.target.value)}
                    className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </label>
                <label className="block text-[11px] text-slate-600">
                  Fillimi
                  <input
                    required
                    type="datetime-local"
                    value={editResStartsAt}
                    onChange={(e) => setEditResStartsAt(e.target.value)}
                    className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </label>
                <label className="block text-[11px] text-slate-600">
                  Mbarimi
                  <input
                    required
                    type="datetime-local"
                    value={editResEndsAt}
                    onChange={(e) => setEditResEndsAt(e.target.value)}
                    className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </label>
                <textarea
                  required
                  minLength={2}
                  rows={2}
                  value={editResPurpose}
                  onChange={(e) => setEditResPurpose(e.target.value)}
                  placeholder="Qëllimi i përdorimit..."
                  className="sm:col-span-3 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingRes(null)}
                  className="rounded border border-slate-300 bg-white px-2.5 py-1 text-slate-700"
                >
                  Anulo
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded bg-blue-600 px-3 py-1 font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  Ruaj ndryshimet
                </button>
              </div>
            </form>
          )}

          {/* Panel i shpejte per kthimin e pajisjes (return) me raportim gjendjeje */}
          {returningRes && (
            <div className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs">
              <div className="font-semibold text-emerald-950">
                Kthimi i pajisjes: {returningRes.equipment_name} ({returningRes.quantity_reserved}x)
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <select
                  value={returnCond}
                  onChange={(e) => setReturnCond(e.target.value as ReservationReturnCondition)}
                  className="rounded border border-slate-300 bg-white px-2.5 py-1.5"
                >
                  {(Object.keys(RETURN_CONDITION_LABEL) as ReservationReturnCondition[]).map((c) => (
                    <option key={c} value={c}>
                      {RETURN_CONDITION_LABEL[c]}
                    </option>
                  ))}
                </select>
                <input
                  value={returnNote}
                  onChange={(e) => setReturnNote(e.target.value)}
                  placeholder="Shënim mbi gjendjen pas përdorimit..."
                  className="rounded border border-slate-300 bg-white px-2.5 py-1.5"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setReturningRes(null);
                    setReturnNote('');
                  }}
                  className="rounded border border-slate-300 bg-white px-2.5 py-1"
                >
                  Anulo
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void handleReservationAction(
                      `/equipment-reservations/${returningRes.id}/return`,
                      { return_condition: returnCond, return_note: returnNote },
                      'Pajisja u shënua si e kthyer.',
                    )
                  }
                  className="rounded bg-emerald-600 px-3 py-1 font-semibold text-white"
                >
                  Konfirmo kthimin
                </button>
              </div>
            </div>
          )}

          {reservations.length === 0 ? (
            <p className="text-sm text-slate-500">Nuk ka ende rezervime pajisjesh për këtë klub.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2 font-medium">Pajisja / Sasia</th>
                    <th className="px-3 py-2 font-medium">Kërkuesi / Projekti</th>
                    <th className="px-3 py-2 font-medium">Orari</th>
                    <th className="px-3 py-2 font-medium">Statusi</th>
                    <th className="px-3 py-2 text-right font-medium">Veprime</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {reservations.map((r) => (
                    <tr key={r.id}>
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-slate-900">
                          {r.quantity_reserved}x {r.equipment_name}
                        </div>
                        <div className="text-[11px] text-slate-500">{r.purpose}</div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div>{r.requester?.full_name ?? '—'}</div>
                        <div className="text-[11px] text-slate-500">
                          {r.project_title ? `Projekt: ${r.project_title}` : 'Përdorim klubi'}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div>{formatDateTime(r.starts_at)}</div>
                        <div className="text-[11px] text-slate-500">
                          deri {formatDateTime(r.ends_at)}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge className={RESERVATION_STATUS_CLASS[r.status]}>
                          {RESERVATION_STATUS_LABEL[r.status]}
                        </Badge>
                        {r.return_condition && (
                          <div className="mt-1 text-[11px] text-slate-600">
                            Kthyer: {RETURN_CONDITION_LABEL[r.return_condition]}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          {r.status === 'pending' && canReviewReservations && !isArchived && (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void handleReservationAction(
                                    `/equipment-reservations/${r.id}/review`,
                                    { decision: 'approve', review_note: '' },
                                    'Rezervimi u konfirmua.',
                                  )
                                }
                                className="rounded bg-emerald-600 px-2 py-1 font-semibold text-white"
                              >
                                Konfirmo
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => {
                                  setRejectingRes(r);
                                  setRejectNote('');
                                }}
                                className="rounded border border-red-200 bg-red-50 px-2 py-1 text-red-700"
                              >
                                Refuzo
                              </button>
                            </>
                          )}
                          {r.status === 'confirmed' && canReviewReservations && !isArchived && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void handleReservationAction(
                                  `/equipment-reservations/${r.id}/checkout`,
                                  {},
                                  'Pajisja u dorëzua në përdorim (Check-out).',
                                )
                              }
                              className="rounded bg-indigo-600 px-2 py-1 font-semibold text-white"
                            >
                              Check-out
                            </button>
                          )}
                          {r.status === 'checked_out' && (canReturnReservations || canReviewReservations) && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                setReturningRes(r);
                                setReturnCond('functional');
                                setReturnNote('');
                              }}
                              className="rounded bg-teal-600 px-2 py-1 font-semibold text-white"
                            >
                              Kthe (Return)
                            </button>
                          )}
                          {(r.status === 'pending' || r.status === 'confirmed') &&
                            !isArchived &&
                            (r.requested_by === currentUserId || canReviewReservations) && (
                              <>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => startEditReservation(r)}
                                  className="rounded border border-blue-200 bg-blue-50 px-2 py-1 text-blue-700"
                                >
                                  Ndrysho
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => {
                                    if (window.confirm('Ta anulojmë këtë rezervim?')) {
                                      void handleReservationAction(
                                        `/equipment-reservations/${r.id}/cancel`,
                                        {},
                                        'Rezervimi u anulua.',
                                      );
                                    }
                                  }}
                                  className="rounded border border-slate-300 px-2 py-1 text-slate-700"
                                >
                                  Anulo
                                </button>
                              </>
                            )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
