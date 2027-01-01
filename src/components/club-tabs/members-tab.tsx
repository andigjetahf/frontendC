'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Badge } from '@/components/badge';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import {
  LEVEL_REQUEST_STATUS_CLASS,
  LEVEL_REQUEST_STATUS_LABEL,
  MEMBER_ROLE_LABEL,
  SCHOOL_ROLE_LABEL,
  STUDENT_LEVEL_CLASS,
  STUDENT_LEVEL_LABEL,
} from '@/lib/format';
import type {
  ClubMember,
  ClubMemberLevelSummary,
  EnrollmentRequest,
  LevelPromotionRequest,
  MemberRole,
  StudentLevel,
  UserSearchResult,
} from '@/lib/types';

// Regex per te dalluar kur perdoruesi ka futur manualisht nje UUID ne vend te username-it
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const DELEGABLE_PERMISSIONS = [
  { code: 'material.upload', label: 'Ngarkim materialesh' },
  { code: 'material.publish', label: 'Publikim / Planifikim' },
  { code: 'material.read_draft', label: 'Lexim Draft/Scheduled' },
  { code: 'module.manage', label: 'Menaxhim modulesh' },
  { code: 'member.approve', label: 'Miratim kërkesash' },
];

export function ClubMembersTab({
  clubId,
  isArchived,
  canApproveRequests,
  canManageMembers,
  canAssignCoordinator,
  canArchiveClub,
  canReadLevels = false,
  canPromoteLevel = false,
  isAdmin = false,
  onArchived,
}: {
  clubId: string;
  isArchived: boolean;
  canApproveRequests: boolean;
  canManageMembers: boolean;
  canAssignCoordinator: boolean;
  canArchiveClub: boolean;
  canReadLevels?: boolean;
  canPromoteLevel?: boolean;
  isAdmin?: boolean;
  onArchived: () => void;
}) {
  const [members, setMembers] = useState<ClubMember[]>([]);
  const [requests, setRequests] = useState<EnrollmentRequest[]>([]);
  const [levelMap, setLevelMap] = useState<Record<string, ClubMemberLevelSummary>>({});
  const [levelRequests, setLevelRequests] = useState<LevelPromotionRequest[]>([]);
  const [levelReviewNote, setLevelReviewNote] = useState('');
  const [promoteTarget, setPromoteTarget] = useState<{
    userId: string;
    name: string;
    currentLevel: StudentLevel;
  } | null>(null);
  const [promoteToLevel, setPromoteToLevel] = useState<StudentLevel>('legendary');
  const [promoteNote, setPromoteNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Gjendja e kerkimit dhe perzgjedhjes se perdoruesit (Search & Select)
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<UserSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [selectedUser, setSelectedUser] = useState<UserSearchResult | null>(null);
  const [addRole, setAddRole] = useState<MemberRole>('student');
  const [adding, setAdding] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  const existingMemberIds = useMemo(
    () => new Set(members.map((m) => m.user_id)),
    [members],
  );

  // Numeron mesuesit primare aktive per te zbatuar mbrojtjen LAST_PRIMARY_TEACHER ne UI
  const primaryTeacherCount = useMemo(
    () => members.filter((m) => m.member_role === 'primary_teacher').length,
    [members],
  );

  // Harta code -> etikete ne shqip per shfaqjen e lejeve te deleguara te koordinatorit
  const permLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of DELEGABLE_PERMISSIONS) {
      map.set(p.code, p.label);
    }
    return map;
  }, []);

  // Coordinator overrides modal state (editMode='edit' ruan/para-ploteson lejet ekzistuese)
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [editingCoordMode, setEditingCoordMode] = useState<'promote' | 'edit'>('promote');
  const [selectedPerms, setSelectedPerms] = useState<string[]>(['material.upload']);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const mRes = await apiRequest<{ members: ClubMember[] }>(`/clubs/${clubId}/members`);
      setMembers(mRes.members);
      // Ngarko kerkesat ne pritje vetem nese perdoruesi ka leje reale member.approve
      if (canApproveRequests) {
        const rRes = await apiRequest<{ requests: EnrollmentRequest[] }>(
          `/clubs/${clubId}/enrollment-requests?status=pending`,
        ).catch(() => ({ requests: [] as EnrollmentRequest[] }));
        setRequests(rRes.requests);
      } else {
        setRequests([]);
      }

      // Ngarko nivelet e nxenesve dhe kerkesat Medium -> Hard ne pritje per stafin
      if (canReadLevels || canPromoteLevel) {
        const [lvlRes, lReqRes] = await Promise.all([
          apiRequest<{ students: ClubMemberLevelSummary[] }>(`/clubs/${clubId}/levels`).catch(() => ({
            students: [] as ClubMemberLevelSummary[],
          })),
          apiRequest<{ items: LevelPromotionRequest[] }>(
            `/clubs/${clubId}/level-requests?status=pending`,
          ).catch(() => ({ items: [] as LevelPromotionRequest[] })),
        ]);
        const nextMap: Record<string, ClubMemberLevelSummary> = {};
        for (const row of lvlRes.students) nextMap[row.user_id] = row;
        setLevelMap(nextMap);
        setLevelRequests(lReqRes.items);
      } else {
        setLevelMap({});
        setLevelRequests([]);
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Nuk u ngarkuan anëtarët.',
      });
    } finally {
      setLoading(false);
    }
  }, [clubId, canApproveRequests, canReadLevels, canPromoteLevel]);

  useEffect(() => {
    void load();
  }, [load]);

  // Mbyll dropdown-in e kerkimit kur klikohet jashte fushes
  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (searchBoxRef.current && !searchBoxRef.current.contains(event.target as Node)) {
        setShowDropdown(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Kerkim me debounce (250ms) ne authC GET /api/v1/auth/users/search?q=...
  useEffect(() => {
    if (!canManageMembers || isArchived || selectedUser) {
      setSearchResults([]);
      setSearching(false);
      return;
    }
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      setSearching(false);
      return;
    }

    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await apiRequest<{ users: UserSearchResult[] }>(
          `/auth/users/search?q=${encodeURIComponent(q)}&limit=20`,
        );
        if (!cancelled) {
          setSearchResults(res.users);
          setShowDropdown(true);
        }
      } catch {
        if (!cancelled) {
          setSearchResults([]);
        }
      } finally {
        if (!cancelled) {
          setSearching(false);
        }
      }
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchQuery, selectedUser, canManageMembers, isArchived]);

  async function handleReview(reqId: string, decision: 'approved' | 'rejected') {
    setFeedback(null);
    try {
      await apiRequest(`/clubs/${clubId}/enrollment-requests/${reqId}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      setFeedback({
        type: 'ok',
        text: decision === 'approved' ? 'Kërkesa u miratua.' : 'Kërkesa u refuzua.',
      });
      await load();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi shqyrtimi i kërkesës.',
      });
    }
  }

  async function handleManualAdd(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    const trimmedInput = searchQuery.trim();
    // Pergatit payload-in: user_id (UUID) nga perzgjedhja ose inputi, ose username per zgjidhje nga clubC
    let payload: { user_id?: string; username?: string; member_role: MemberRole };
    if (selectedUser) {
      payload = { user_id: selectedUser.id, member_role: addRole };
    } else if (!trimmedInput) {
      setFeedback({
        type: 'err',
        text: 'Kërkoni dhe zgjidhni një përdorues (ose shkruani username-in e tij).',
      });
      return;
    } else if (UUID_REGEX.test(trimmedInput)) {
      payload = { user_id: trimmedInput, member_role: addRole };
    } else {
      payload = { username: trimmedInput, member_role: addRole };
    }

    setAdding(true);
    try {
      await apiRequest(`/clubs/${clubId}/members`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setSelectedUser(null);
      setSearchQuery('');
      setSearchResults([]);
      setShowDropdown(false);
      setFeedback({ type: 'ok', text: 'Anëtari u shtua me sukses.' });
      await load();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi shtimi manual.',
      });
    } finally {
      setAdding(false);
    }
  }

  async function handleRemove(userId: string) {
    setFeedback(null);
    try {
      await apiRequest(`/clubs/${clubId}/members/${userId}`, { method: 'DELETE' });
      setFeedback({ type: 'ok', text: 'Anëtari u hoq nga klubi.' });
      await load();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi heqja e anëtarit.',
      });
    }
  }

  async function handleRoleChange(userId: string, role: MemberRole, delegatedPermissions?: string[]) {
    setFeedback(null);
    try {
      await apiRequest(`/clubs/${clubId}/members/${userId}/role`, {
        method: 'PATCH',
        body: JSON.stringify({
          member_role: role,
          ...(delegatedPermissions !== undefined
            ? { delegated_permissions: delegatedPermissions }
            : {}),
        }),
      });
      setEditingMemberId(null);
      setFeedback({ type: 'ok', text: 'Roli dhe lejet e anëtarit u përditësuan në routeC.' });
      await load();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi ndryshimi i rolit.',
      });
    }
  }

  // Shqyrtimi i kerkeses Medium -> Hard (POST /clubs/:clubId/level-requests/:requestId/review)
  async function handleLevelRequestReview(
    reqId: string,
    decision: 'approved' | 'rejected',
  ) {
    if (decision === 'rejected' && !levelReviewNote.trim()) {
      setFeedback({
        type: 'err',
        text: 'Shkruani komentin e shqyrtimit përpara se ta refuzoni kërkesën.',
      });
      return;
    }
    setFeedback(null);
    try {
      await apiRequest(`/clubs/${clubId}/level-requests/${reqId}/review`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          ...(levelReviewNote.trim() ? { review_note: levelReviewNote.trim() } : {}),
        }),
      });
      setLevelReviewNote('');
      setFeedback({
        type: 'ok',
        text:
          decision === 'approved'
            ? 'Kërkesa u miratua dhe nxënësi u ngjit në nivelin Hard.'
            : 'Kërkesa e motivimit u refuzua.',
      });
      await load();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi shqyrtimi i kërkesës.',
      });
    }
  }

  // Ngritja manuale Hard -> Legendary (ose Admin override)
  async function handleManualPromote(e: React.FormEvent) {
    e.preventDefault();
    if (!promoteTarget || promoteNote.trim().length < 5) return;
    setFeedback(null);
    try {
      await apiRequest(`/clubs/${clubId}/members/${promoteTarget.userId}/promote-level`, {
        method: 'POST',
        body: JSON.stringify({
          to_level: promoteToLevel,
          note: promoteNote.trim(),
        }),
      });
      setPromoteTarget(null);
      setPromoteNote('');
      setFeedback({
        type: 'ok',
        text: `Niveli i nxënësit u përditësua në ${promoteToLevel.toUpperCase()}.`,
      });
      await load();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi ngritja e nivelit.',
      });
    }
  }

  async function handleArchiveClub() {
    if (!window.confirm('Jeni i sigurt që dëshironi të arkivoni këtë klub? Pas arkivimit bëhet read-only.')) {
      return;
    }
    setFeedback(null);
    try {
      await apiRequest(`/clubs/${clubId}/archive`, { method: 'POST' });
      setFeedback({ type: 'ok', text: 'Klubi u arkivua me sukses.' });
      onArchived();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi arkivimi i klubit.',
      });
    }
  }

  if (loading) {
    return <div className="py-6 text-sm text-slate-500">Duke ngarkuar anëtarët...</div>;
  }

  return (
    <div className="space-y-6">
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

      {canApproveRequests && requests.length > 0 && (
        <section className="rounded-xl border border-amber-200 bg-white p-5">
          <h3 className="text-sm font-semibold text-slate-900">
            Kërkesa regjistrimi në pritje ({requests.length})
          </h3>
          <ul className="mt-3 divide-y divide-slate-100">
            {requests.map((req) => (
              <li key={req.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <div className="text-sm font-medium text-slate-900">
                    {req.user?.full_name ?? req.user_id}
                  </div>
                  <div className="text-xs text-slate-500">
                    {req.user?.ad_ou ?? ''} {req.student_note ? `· "${req.student_note}"` : ''}
                  </div>
                </div>
                {!isArchived && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handleReview(req.id, 'approved')}
                      className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      Mirato
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleReview(req.id, 'rejected')}
                      className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                    >
                      Refuzo
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Kerkesat e motivimit Medium -> Hard ne pritje (Mesues_Primar / Admin) */}
      {(canReadLevels || canPromoteLevel) && levelRequests.length > 0 && (
        <section className="space-y-3 rounded-xl border border-indigo-200 bg-white p-5">
          <h3 className="text-sm font-semibold text-slate-900">
            Kërkesa motivimi Medium → Hard ({levelRequests.length})
          </h3>
          {canPromoteLevel && !isArchived && (
            <input
              value={levelReviewNote}
              onChange={(e) => setLevelReviewNote(e.target.value)}
              placeholder="Shënim shqyrtimi (opsional për aprovim, i detyrueshëm për refuzim)..."
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            />
          )}
          <ul className="divide-y divide-slate-100">
            {levelRequests.map((lreq) => (
              <li key={lreq.id} className="space-y-2 py-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-900">
                      {lreq.user?.full_name ?? lreq.user_id}
                    </span>
                    <Badge className={LEVEL_REQUEST_STATUS_CLASS[lreq.status]}>
                      {LEVEL_REQUEST_STATUS_LABEL[lreq.status]}
                    </Badge>
                    {lreq.evidence_project_title && (
                      <Badge className="bg-sky-50 text-sky-800">
                        Dëshmi: {lreq.evidence_project_title}
                      </Badge>
                    )}
                  </div>
                  {canPromoteLevel && !isArchived && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => void handleLevelRequestReview(lreq.id, 'approved')}
                        className="rounded-lg bg-emerald-600 px-3 py-1 font-semibold text-white hover:bg-emerald-700"
                      >
                        Aprovo → Hard
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleLevelRequestReview(lreq.id, 'rejected')}
                        className="rounded-lg border border-red-200 px-3 py-1 font-medium text-red-700 hover:bg-red-50"
                      >
                        Refuzo
                      </button>
                    </div>
                  )}
                </div>
                <p className="text-slate-700">
                  <strong>Motivimi:</strong> {lreq.motivation_text}
                </p>
                <p className="text-slate-700">
                  <strong>Arritjet:</strong> {lreq.achievements_summary}
                </p>
                {lreq.goals_for_hard && (
                  <p className="text-slate-600">
                    <strong>Synimet në Hard:</strong> {lreq.goals_for_hard}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Formulari i ngritjes manuale Hard -> Legendary (ose Admin override) */}
      {promoteTarget && canPromoteLevel && !isArchived && (
        <form
          onSubmit={handleManualPromote}
          className="space-y-3 rounded-xl border border-purple-200 bg-purple-50 p-4 text-xs"
        >
          <div className="font-semibold text-purple-950">
            Ndryshim manual niveli për: {promoteTarget.name} (aktual:{' '}
            {STUDENT_LEVEL_LABEL[promoteTarget.currentLevel]})
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <select
              value={promoteToLevel}
              disabled={!isAdmin}
              onChange={(e) => setPromoteToLevel(e.target.value as StudentLevel)}
              className="rounded border border-purple-300 bg-white px-2.5 py-1.5"
            >
              {(Object.keys(STUDENT_LEVEL_LABEL) as StudentLevel[]).map((lvl) => (
                <option key={lvl} value={lvl}>
                  {STUDENT_LEVEL_LABEL[lvl]}
                </option>
              ))}
            </select>
            <input
              required
              minLength={5}
              value={promoteNote}
              onChange={(e) => setPromoteNote(e.target.value)}
              placeholder="Arsyetimi i detyrueshëm (min. 5 karaktere)..."
              className="sm:col-span-2 rounded border border-purple-300 bg-white px-2.5 py-1.5"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setPromoteTarget(null);
                setPromoteNote('');
              }}
              className="rounded border border-slate-300 bg-white px-3 py-1 text-slate-700"
            >
              Anulo
            </button>
            <button
              type="submit"
              className="rounded bg-purple-700 px-3.5 py-1 font-semibold text-white hover:bg-purple-800"
            >
              Konfirmo nivelin
            </button>
          </div>
        </form>
      )}

      {canManageMembers && !isArchived && (
        <form
          onSubmit={handleManualAdd}
          className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-4"
        >
          <div ref={searchBoxRef} className="relative sm:col-span-2">
            {selectedUser ? (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-blue-300 bg-blue-50 px-3 py-1.5 text-sm">
                <div className="min-w-0 truncate">
                  <span className="font-medium text-slate-900">{selectedUser.name}</span>{' '}
                  <span className="text-xs text-slate-600">
                    @{selectedUser.username} · {SCHOOL_ROLE_LABEL[selectedUser.school_role]}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedUser(null);
                    setSearchQuery('');
                    setSearchResults([]);
                  }}
                  aria-label="Hiq përzgjedhjen"
                  className="rounded px-1.5 py-0.5 text-xs font-semibold text-slate-600 hover:bg-blue-100 hover:text-slate-900"
                >
                  ×
                </button>
              </div>
            ) : (
              <>
                <input
                  value={searchQuery}
                  onFocus={() => {
                    if (searchResults.length > 0) setShowDropdown(true);
                  }}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setShowDropdown(true);
                  }}
                  placeholder="Kërko sipas emrit ose username-it (min. 2 shkronja)..."
                  autoComplete="off"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
                {showDropdown && searchQuery.trim().length >= 2 && (
                  <div className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
                    {searching ? (
                      <div className="px-3 py-2.5 text-xs text-slate-500">Duke kërkuar...</div>
                    ) : searchResults.length === 0 ? (
                      <div className="px-3 py-2.5 text-xs text-slate-500">
                        Nuk u gjet asnjë përdorues aktiv për &quot;{searchQuery.trim()}&quot;.
                      </div>
                    ) : (
                      <ul className="divide-y divide-slate-100">
                        {searchResults.map((u) => {
                          const alreadyMember = existingMemberIds.has(u.id);
                          return (
                            <li key={u.id}>
                              <button
                                type="button"
                                disabled={alreadyMember}
                                onClick={() => {
                                  setSelectedUser(u);
                                  setSearchQuery(u.username);
                                  setShowDropdown(false);
                                }}
                                className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm ${
                                  alreadyMember
                                    ? 'cursor-not-allowed bg-slate-50 text-slate-400'
                                    : 'hover:bg-blue-50'
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="truncate font-medium text-slate-900">
                                    {u.name}
                                  </div>
                                  <div className="truncate text-xs text-slate-500">
                                    @{u.username}
                                    {u.ad_ou ? ` · ${u.ad_ou}` : ''}
                                  </div>
                                </div>
                                <div className="shrink-0">
                                  {alreadyMember ? (
                                    <Badge className="bg-slate-200 text-slate-600">
                                      Anëtar aktiv
                                    </Badge>
                                  ) : (
                                    <Badge className="bg-blue-50 text-blue-700">
                                      {SCHOOL_ROLE_LABEL[u.school_role]}
                                    </Badge>
                                  )}
                                </div>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
          <select
            value={addRole}
            onChange={(e) => setAddRole(e.target.value as MemberRole)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="student">Nxënës</option>
            <option value="coordinator">Koordinator</option>
            <option value="mentor">Mësues Mentor</option>
            <option value="primary_teacher">Mësues Primar</option>
          </select>
          <button
            type="submit"
            disabled={adding || (!selectedUser && !searchQuery.trim())}
            className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {adding ? 'Duke shtuar...' : '+ Shto'}
          </button>
          {(addRole === 'mentor' || addRole === 'primary_teacher') && (
            <p className="sm:col-span-4 text-xs text-slate-500">
              Rolet <strong>Mësues Mentor</strong> dhe <strong>Mësues Primar</strong> lejohen vetëm për anëtarët e stafit në AD (jo për llogari Nxënës).
            </p>
          )}
        </form>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900">
            Anëtarët aktivë ({members.length})
          </h3>
          {canArchiveClub && !isArchived && (
            <button
              type="button"
              onClick={() => void handleArchiveClub()}
              className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
            >
              Arkivo klubin
            </button>
          )}
        </div>

        <ul className="mt-4 divide-y divide-slate-100">
          {members.map((m) => {
            const isTeacherRole =
              m.member_role === 'primary_teacher' || m.member_role === 'mentor';
            const isLastPrimaryTeacher =
              m.member_role === 'primary_teacher' && primaryTeacherCount <= 1;
            const isStaffAccount = Boolean(m.user && m.user.school_role !== 'Nxenes');
            const currentDelegated = m.delegated_permissions ?? [];

            return (
              <li key={m.id} className="space-y-3 py-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-slate-900">
                        {m.user?.full_name ?? m.user_id}
                      </span>
                      <Badge className="bg-blue-50 text-blue-700">
                        {MEMBER_ROLE_LABEL[m.member_role]}
                      </Badge>
                      {!isTeacherRole && levelMap[m.user_id] && (
                        <Badge className={STUDENT_LEVEL_CLASS[levelMap[m.user_id].current_level]}>
                          {STUDENT_LEVEL_LABEL[levelMap[m.user_id].current_level]}
                        </Badge>
                      )}
                      {isLastPrimaryTeacher && (
                        <Badge className="bg-amber-50 text-amber-800">
                          I vetmi Mësues Primar
                        </Badge>
                      )}
                    </div>
                    <div className="text-xs text-slate-500">
                      {m.user?.username ?? ''} {m.user?.ad_ou ? `· ${m.user.ad_ou}` : ''}
                    </div>
                    {/* Shfaq lejet e deleguara ekzistuese per Koordinator_Klubi */}
                    {m.member_role === 'coordinator' && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {currentDelegated.length === 0 ? (
                          <span className="text-[11px] text-slate-400">
                            Pa leje të deleguara shtesë.
                          </span>
                        ) : (
                          currentDelegated.map((code) => (
                            <Badge key={code} className="bg-slate-100 text-slate-700 text-[11px]">
                              {permLabelMap.get(code) ?? code}
                            </Badge>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                  {!isArchived && (canAssignCoordinator || canManageMembers) && (
                    <div className="flex flex-wrap gap-2">
                      {/* Veprime per Admin dhe Mesues_Primar mbi primary_teacher & mentor */}
                      {canAssignCoordinator && isTeacherRole && (
                        <>
                          {m.member_role === 'mentor' && (
                            <button
                              type="button"
                              onClick={() => void handleRoleChange(m.user_id, 'primary_teacher')}
                              className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100"
                            >
                              Bëj Mësues Primar
                            </button>
                          )}
                          {m.member_role === 'primary_teacher' && (
                            <button
                              type="button"
                              disabled={isLastPrimaryTeacher}
                              title={
                                isLastPrimaryTeacher
                                  ? 'Klubi duhet të ruajë të paktën 1 Mësues Primar aktiv.'
                                  : 'Kaloje në Mësues Mentor'
                              }
                              onClick={() => void handleRoleChange(m.user_id, 'mentor')}
                              className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              Kalo në Mentor
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isLastPrimaryTeacher}
                            title={
                              isLastPrimaryTeacher
                                ? 'Klubi duhet të ruajë të paktën 1 Mësues Primar aktiv.'
                                : 'Kthe në rolin Nxënës (subjekt i limiteve të klubit)'
                            }
                            onClick={() => void handleRoleChange(m.user_id, 'student')}
                            className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            Kthe si Nxënës
                          </button>
                        </>
                      )}

                      {/* Veprime per student / coordinator */}
                      {canAssignCoordinator && m.member_role === 'student' && (() => {
                        const studentLevel = levelMap[m.user_id]?.current_level ?? 'easy';
                        const canBecomeCoordinator = studentLevel !== 'easy';
                        return (
                          <>
                            <button
                              type="button"
                              disabled={!canBecomeCoordinator}
                              title={
                                canBecomeCoordinator
                                  ? 'Emëro si Koordinator Klubi'
                                  : 'Kërkon nivelin Medium+'
                              }
                              onClick={() => {
                                setEditingMemberId(m.user_id);
                                setEditingCoordMode('promote');
                                setSelectedPerms(['material.upload']);
                              }}
                              className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
                            >
                              Bëj Koordinator
                            </button>
                            {isStaffAccount && (
                              <button
                                type="button"
                                onClick={() => void handleRoleChange(m.user_id, 'mentor')}
                                className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100"
                              >
                                Bëj Mentor
                              </button>
                            )}
                          </>
                        );
                      })()}
                      {canAssignCoordinator && m.member_role === 'coordinator' && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMemberId(m.user_id);
                              setEditingCoordMode('edit');
                              // Para-ploteso checkbox-et me lejet reale ekzistuese nga routeC
                              setSelectedPerms(currentDelegated);
                            }}
                            className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100"
                          >
                            Ndrysho lejet
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleRoleChange(m.user_id, 'student')}
                            className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Kthe si Nxënës
                          </button>
                        </>
                      )}

                      {/* Ngritja manuale Hard -> Legendary (Mesues_Primar) ose Admin override */}
                      {canPromoteLevel &&
                        !isTeacherRole &&
                        levelMap[m.user_id] &&
                        (isAdmin || levelMap[m.user_id].current_level === 'hard') && (
                          <button
                            type="button"
                            onClick={() => {
                              const curr = levelMap[m.user_id].current_level;
                              setPromoteTarget({
                                userId: m.user_id,
                                name: m.user?.full_name ?? m.user_id,
                                currentLevel: curr,
                              });
                              setPromoteToLevel(isAdmin ? curr : 'legendary');
                              setPromoteNote('');
                            }}
                            className="rounded-lg border border-purple-200 bg-purple-50 px-3 py-1 text-xs font-medium text-purple-800 hover:bg-purple-100"
                          >
                            {isAdmin ? 'Ndrysho nivelin' : 'Ngre në Legendary'}
                          </button>
                        )}

                      {canManageMembers && (
                        <button
                          type="button"
                          disabled={isLastPrimaryTeacher}
                          title={
                            isLastPrimaryTeacher
                              ? 'Klubi duhet të ruajë të paktën 1 Mësues Primar aktiv. Transferoni rolin fillimisht.'
                              : 'Hiq nga klubi'
                          }
                          onClick={() => void handleRemove(m.user_id)}
                          className="rounded-lg border border-red-200 px-3 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          Hiq
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {canAssignCoordinator && editingMemberId === m.user_id && (
                  <div className="rounded-lg border border-blue-100 bg-blue-50 p-3">
                    <div className="text-xs font-semibold text-blue-900">
                      {editingCoordMode === 'edit'
                        ? 'Përditëso lejet e deleguara për Koordinator_Klubi:'
                        : 'Zgjidh lejet e deleguara për Koordinator_Klubi:'}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-3">
                      {DELEGABLE_PERMISSIONS.map((perm) => (
                        <label key={perm.code} className="flex items-center gap-1.5 text-xs text-slate-800">
                          <input
                            type="checkbox"
                            checked={selectedPerms.includes(perm.code)}
                            onChange={(e) =>
                              setSelectedPerms((prev) =>
                                e.target.checked
                                  ? [...prev, perm.code]
                                  : prev.filter((c) => c !== perm.code),
                              )
                            }
                          />
                          {perm.label}
                        </label>
                      ))}
                    </div>
                    <div className="mt-3 flex gap-2">
                      <button
                        type="button"
                        onClick={() => void handleRoleChange(m.user_id, 'coordinator', selectedPerms)}
                        className="rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white"
                      >
                        {editingCoordMode === 'edit' ? 'Ruaj lejet' : 'Konfirmo'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingMemberId(null)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs text-slate-700"
                      >
                        Anulo
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
