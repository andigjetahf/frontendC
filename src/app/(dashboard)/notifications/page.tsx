'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { Badge } from '@/components/badge';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import {
  formatDateTime,
  NOTIFICATION_CATEGORY_CLASS,
  NOTIFICATION_CATEGORY_LABEL,
} from '@/lib/format';
import type { NotificationItem } from '@/lib/types';

export default function NotificationsPage() {
  const { setUnreadCount } = useAuth();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = unreadOnly ? '?page=1&limit=50&unread_only=true' : '?page=1&limit=50';
      const res = await apiRequest<{
        items: NotificationItem[];
        unread_count: number;
      }>(`/core/notifications${qs}`);
      setItems(res.items);
      setUnreadCount(res.unread_count);
    } finally {
      setLoading(false);
    }
  }, [unreadOnly, setUnreadCount]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleMarkRead(id: string) {
    setFeedback(null);
    await apiRequest(`/core/notifications/${id}/read`, { method: 'PATCH' });
    await load();
  }

  async function handleMarkAllRead() {
    setFeedback(null);
    await apiRequest('/core/notifications/read-all', { method: 'POST' });
    await load();
  }

  // Fshin nje njoftim te vetem dhe rifreskon numrin e njoftimeve te palexuara
  async function handleDeleteOne(id: string) {
    setFeedback(null);
    try {
      await apiRequest(`/core/notifications/${id}`, { method: 'DELETE' });
      setFeedback({ type: 'ok', text: 'Njoftimi u fshi.' });
      await load();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi fshirja e njoftimit.',
      });
    }
  }

  // Fshin te gjitha njoftimet e lexuara (DELETE /api/v1/core/notifications?read_only=true)
  async function handleDeleteRead() {
    if (!window.confirm('Jeni i sigurt që dëshironi të fshini të gjitha njoftimet e lexuara?')) {
      return;
    }
    setFeedback(null);
    try {
      const res = await apiRequest<{ ok: boolean; deleted_count: number }>(
        '/core/notifications?read_only=true',
        { method: 'DELETE' },
      );
      setFeedback({
        type: 'ok',
        text:
          res.deleted_count > 0
            ? `U fshinë ${res.deleted_count} njoftime të lexuara.`
            : 'Nuk kishte njoftime të lexuara për të fshirë.',
      });
      await load();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi fshirja e njoftimeve.',
      });
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Njoftimet</h1>
          <p className="mt-1 text-sm text-slate-600">
            Njoftimet in-app për regjistrimet, dorëzimet, vlerësimet dhe materialet.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setUnreadOnly((v) => !v)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
              unreadOnly
                ? 'border-blue-600 bg-blue-50 text-blue-700'
                : 'border-slate-300 text-slate-700'
            }`}
          >
            {unreadOnly ? 'Shfaq të gjitha' : 'Vetëm të palexuara'}
          </button>
          <button
            type="button"
            onClick={() => void handleMarkAllRead()}
            className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
          >
            Shëno të gjitha si të lexuara
          </button>
          <button
            type="button"
            onClick={() => void handleDeleteRead()}
            className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100"
          >
            Fshi të lexuarat
          </button>
        </div>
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

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Duke ngarkuar njoftimet...
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Nuk ka njoftime për këtë filtrim.
        </div>
      ) : (
        <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
          {items.map((n) => (
            <li
              key={n.id}
              className={`flex flex-wrap items-start justify-between gap-3 p-5 ${
                n.is_read ? '' : 'bg-blue-50/40'
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`text-sm ${n.is_read ? 'text-slate-800' : 'font-semibold text-slate-900'}`}>
                    {n.title}
                  </span>
                  <Badge className={NOTIFICATION_CATEGORY_CLASS[n.category]}>
                    {NOTIFICATION_CATEGORY_LABEL[n.category]}
                  </Badge>
                  {!n.is_read && <Badge className="bg-blue-100 text-blue-800">E re</Badge>}
                </div>
                <p className="mt-1 text-sm text-slate-600">{n.body}</p>
                <div className="mt-1.5 text-xs text-slate-400">
                  {formatDateTime(n.created_at)}
                </div>
              </div>
              <div className="flex shrink-0 gap-2">
                {!n.is_read && (
                  <button
                    type="button"
                    onClick={() => void handleMarkRead(n.id)}
                    className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-white"
                  >
                    Shëno si të lexuar
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleDeleteOne(n.id)}
                  className="rounded-lg border border-red-200 px-3 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                >
                  Fshi
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
