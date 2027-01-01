'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Badge } from '@/components/badge';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import {
  formatDateTime,
  QUIZ_QUESTION_TYPE_LABEL,
  STUDENT_LEVEL_CLASS,
  STUDENT_LEVEL_LABEL,
} from '@/lib/format';
import type {
  QuizAttempt,
  QuizItem,
  QuizQuestion,
  QuizQuestionFeedback,
  QuizQuestionType,
  QuizScope,
  StudentLevel,
} from '@/lib/types';

type DraftOption = { label: string; is_correct: boolean };

/**
 * Panel i riperdorshem per Testet/Kuizet 2-shtresore (Shtresa 1: scope='school',
 * Shtresa 2: scope='club' me clubId).
 * - Nxenesit kryejne kuizet me kohemates dhe marrin rezultatin menjehere server-side.
 * - Admin / Shef_Departamenti / Zyra_Mesimore (school_quiz.manage) dhe
 *   Mesues_Primar (club_quiz.manage) kane CRUD te plote + publikim + pyetje.
 * - Mesues_Mentor (club_quiz.draft) krijon dhe editon vetem drafte.
 */
export function QuizzesPanel({
  scope,
  clubId,
  title,
  subtitle,
  isStudent,
  canManage,
  canDraft,
  onPromoted,
}: {
  scope: QuizScope;
  clubId?: string;
  title: string;
  subtitle: string;
  isStudent: boolean;
  canManage: boolean;
  canDraft: boolean;
  onPromoted?: () => void;
}) {
  const [quizzes, setQuizzes] = useState<QuizItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Krijimi i nje kuizi te ri
  const [showCreate, setShowCreate] = useState(false);
  const [qTitle, setQTitle] = useState('');
  const [qDesc, setQDesc] = useState('');
  const [qLevel, setQLevel] = useState<StudentLevel>('easy');
  const [qRequired, setQRequired] = useState(true);
  const [qPass, setQPass] = useState('70');
  const [qMaxAttempts, setQMaxAttempts] = useState('3');
  const [qCooldown, setQCooldown] = useState('30');
  const [qTimeLimit, setQTimeLimit] = useState('');
  const [qShuffleQuestions, setQShuffleQuestions] = useState(false);
  const [qVisibility, setQVisibility] = useState<'draft' | 'published'>('draft');

  // Editori i pyetjeve per nje kuiz (stafi)
  const [manageQuiz, setManageQuiz] = useState<QuizItem | null>(null);
  const [manageQuestions, setManageQuestions] = useState<QuizQuestion[]>([]);
  const [manageHasAttempts, setManageHasAttempts] = useState(false);
  const [allAttempts, setAllAttempts] = useState<QuizAttempt[]>([]);
  const [newQType, setNewQType] = useState<QuizQuestionType>('single_choice');
  const [newQPrompt, setNewQPrompt] = useState('');
  const [newQPoints, setNewQPoints] = useState('1');
  const [newQExplanation, setNewQExplanation] = useState('');
  const [newQOptions, setNewQOptions] = useState<DraftOption[]>([
    { label: '', is_correct: true },
    { label: '', is_correct: false },
  ]);

  // Gjendja e editimit inline per nje pyetje ekzistuese (kur kuizi nuk ka tentativa)
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [editQType, setEditQType] = useState<QuizQuestionType>('single_choice');
  const [editQPrompt, setEditQPrompt] = useState('');
  const [editQPoints, setEditQPoints] = useState('1');
  const [editQExplanation, setEditQExplanation] = useState('');
  const [editQOptions, setEditQOptions] = useState<DraftOption[]>([]);

  // Ekzekutimi i kuizit (nxenesi)
  const [activeAttempt, setActiveAttempt] = useState<{
    quizId: string;
    quizTitle: string;
    passScore: number;
    attempt: QuizAttempt;
    questions: QuizQuestion[];
  } | null>(null);
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const [lastResult, setLastResult] = useState<{
    quizTitle: string;
    scorePercent: number;
    scorePoints: number;
    maxPoints: number;
    passed: boolean;
    promotedNames: string[];
    feedbackItems: Array<QuizQuestionFeedback & { prompt: string; points: number }>;
  } | null>(null);
  const [myAttemptsModal, setMyAttemptsModal] = useState<{
    quizTitle: string;
    items: QuizAttempt[];
  } | null>(null);

  const loadQuizzes = useCallback(async () => {
    setLoading(true);
    try {
      const qs =
        scope === 'club' && clubId
          ? `?scope=club&club_id=${encodeURIComponent(clubId)}`
          : '?scope=school';
      const res = await apiRequest<{ items: QuizItem[] }>(`/quizzes${qs}`);
      setQuizzes(res.items);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Nuk u ngarkuan testet.',
      });
    } finally {
      setLoading(false);
    }
  }, [scope, clubId]);

  useEffect(() => {
    void loadQuizzes();
  }, [loadQuizzes]);

  // Kohemates live nese kuizi ka time_limit_minutes
  useEffect(() => {
    if (!activeAttempt?.attempt.expires_at) {
      setRemainingSeconds(null);
      return;
    }
    const tick = () => {
      const diff = Math.max(
        0,
        Math.floor((new Date(activeAttempt.attempt.expires_at!).getTime() - Date.now()) / 1000),
      );
      setRemainingSeconds(diff);
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [activeAttempt]);

  async function handleCreateQuiz(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    try {
      const res = await apiRequest<{ quiz: QuizItem }>('/quizzes', {
        method: 'POST',
        body: JSON.stringify({
          scope,
          ...(scope === 'club' && clubId ? { club_id: clubId } : {}),
          title: qTitle.trim(),
          description: qDesc.trim(),
          target_level: qLevel,
          is_required_for_level_up: qRequired,
          pass_score_percent: Math.min(100, Math.max(1, Number(qPass) || 70)),
          max_attempts: qMaxAttempts.trim() ? Math.max(1, Number(qMaxAttempts)) : null,
          cooldown_minutes: Math.max(0, Number(qCooldown) || 0),
          time_limit_minutes: qTimeLimit.trim() ? Math.max(1, Number(qTimeLimit)) : null,
          shuffle_questions: qShuffleQuestions,
          // Mesues_Mentor krijon vetem drafte; publikimi behet nga canManage
          visibility: canManage ? qVisibility : 'draft',
        }),
      });
      setQTitle('');
      setQDesc('');
      setQShuffleQuestions(false);
      setShowCreate(false);
      setFeedback({ type: 'ok', text: 'Kuizi u krijua. Shtoni pyetjet përpara publikimit.' });
      await loadQuizzes();
      await openManageQuiz(res.quiz);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi krijimi i kuizit.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function openManageQuiz(quiz: QuizItem) {
    setFeedback(null);
    setEditingQuestionId(null);
    try {
      const qs = clubId ? `?club_id=${encodeURIComponent(clubId)}` : '';
      const [detailRes, attemptsRes] = await Promise.all([
        apiRequest<{ quiz: QuizItem; questions: QuizQuestion[]; has_attempts?: boolean }>(
          `/quizzes/${quiz.id}${qs}`,
        ),
        apiRequest<{ attempts: QuizAttempt[] }>(`/quizzes/${quiz.id}/attempts${qs}`).catch(() => ({
          attempts: [] as QuizAttempt[],
        })),
      ]);
      setManageQuiz(detailRes.quiz);
      setManageQuestions(detailRes.questions);
      // Mbroj koherencen: nese ka tentativa, backend bllokon editimin/heqjen e pyetjeve
      setManageHasAttempts(Boolean(detailRes.has_attempts || attemptsRes.attempts.length > 0));
      setAllAttempts(attemptsRes.attempts);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Nuk u hapën pyetjet e kuizit.',
      });
    }
  }

  async function handlePublishToggle(quiz: QuizItem) {
    setFeedback(null);
    setBusy(true);
    try {
      const nextVis = quiz.visibility === 'published' ? 'draft' : 'published';
      await apiRequest(`/quizzes/${quiz.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          ...(clubId ? { club_id: clubId } : {}),
          visibility: nextVis,
        }),
      });
      setFeedback({
        type: 'ok',
        text:
          nextVis === 'published'
            ? `Kuizi "${quiz.title}" u publikua.`
            : `Kuizi "${quiz.title}" u kthye në Draft.`,
      });
      await loadQuizzes();
      if (manageQuiz?.id === quiz.id) {
        setManageQuiz({ ...manageQuiz, visibility: nextVis });
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi ndryshimi i statusit.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleArchiveQuiz(quiz: QuizItem) {
    if (!window.confirm(`Të arkivohet kuizi "${quiz.title}"?`)) return;
    setFeedback(null);
    setBusy(true);
    try {
      const qs = clubId ? `?club_id=${encodeURIComponent(clubId)}` : '';
      await apiRequest(`/quizzes/${quiz.id}${qs}`, { method: 'DELETE' });
      if (manageQuiz?.id === quiz.id) setManageQuiz(null);
      setFeedback({ type: 'ok', text: `Kuizi "${quiz.title}" u arkivua.` });
      await loadQuizzes();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi arkivimi i kuizit.',
      });
    } finally {
      setBusy(false);
    }
  }

  function switchNewQuestionType(type: QuizQuestionType) {
    setNewQType(type);
    if (type === 'true_false') {
      setNewQOptions([
        { label: 'E vërtetë', is_correct: true },
        { label: 'E gabuar', is_correct: false },
      ]);
    } else if (newQOptions.length < 2) {
      setNewQOptions([
        { label: '', is_correct: true },
        { label: '', is_correct: false },
      ]);
    }
  }

  async function handleAddQuestion(e: React.FormEvent) {
    e.preventDefault();
    if (!manageQuiz) return;
    setFeedback(null);
    const cleaned = newQOptions
      .map((o) => ({ label: o.label.trim(), is_correct: o.is_correct }))
      .filter((o) => o.label.length > 0);
    if (cleaned.length < 2) {
      setFeedback({ type: 'err', text: 'Shtoni të paktën 2 alternativa me tekst.' });
      return;
    }
    setBusy(true);
    try {
      await apiRequest(`/quizzes/${manageQuiz.id}/questions`, {
        method: 'POST',
        body: JSON.stringify({
          ...(clubId ? { club_id: clubId } : {}),
          question_type: newQType,
          prompt: newQPrompt.trim(),
          points: Math.max(0.5, Number(newQPoints) || 1),
          sort_order: manageQuestions.length,
          explanation: newQExplanation.trim(),
          options: cleaned,
        }),
      });
      setNewQPrompt('');
      setNewQExplanation('');
      setNewQOptions(
        newQType === 'true_false'
          ? [
              { label: 'E vërtetë', is_correct: true },
              { label: 'E gabuar', is_correct: false },
            ]
          : [
              { label: '', is_correct: true },
              { label: '', is_correct: false },
            ],
      );
      setFeedback({ type: 'ok', text: 'Pyetja u shtua në kuiz.' });
      await openManageQuiz(manageQuiz);
      await loadQuizzes();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi shtimi i pyetjes.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleShuffle(quiz: QuizItem) {
    setFeedback(null);
    setBusy(true);
    try {
      const nextShuffle = !quiz.shuffle_questions;
      const res = await apiRequest<{ quiz: QuizItem }>(`/quizzes/${quiz.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          ...(clubId ? { club_id: clubId } : {}),
          shuffle_questions: nextShuffle,
        }),
      });
      setManageQuiz(res.quiz);
      setFeedback({
        type: 'ok',
        text: nextShuffle
          ? 'Përzierja e renditjes së pyetjeve u aktivizua.'
          : 'Përzierja e renditjes së pyetjeve u çaktivizua.',
      });
      await loadQuizzes();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi ndryshimi i cilësimit.',
      });
    } finally {
      setBusy(false);
    }
  }

  function startEditQuestion(q: QuizQuestion) {
    setEditingQuestionId(q.id);
    setEditQType(q.question_type);
    setEditQPrompt(q.prompt);
    setEditQPoints(String(q.points));
    setEditQExplanation(q.explanation ?? '');
    setEditQOptions(
      q.options.map((opt) => ({
        label: opt.label,
        is_correct: Boolean(opt.is_correct),
      })),
    );
    setFeedback(null);
  }

  function switchEditQuestionType(type: QuizQuestionType) {
    setEditQType(type);
    if (type === 'true_false') {
      setEditQOptions([
        { label: 'E vërtetë', is_correct: true },
        { label: 'E gabuar', is_correct: false },
      ]);
    } else if (editQOptions.length < 2) {
      setEditQOptions([
        { label: '', is_correct: true },
        { label: '', is_correct: false },
      ]);
    }
  }

  // Ruan ndryshimet e nje pyetjeje (PATCH /quizzes/:quizId/questions/:questionId)
  async function handleUpdateQuestion(e: React.FormEvent) {
    e.preventDefault();
    if (!manageQuiz || !editingQuestionId) return;
    setFeedback(null);
    const cleaned = editQOptions
      .map((o) => ({ label: o.label.trim(), is_correct: o.is_correct }))
      .filter((o) => o.label.length > 0);
    if (cleaned.length < 2) {
      setFeedback({ type: 'err', text: 'Duhen të paktën 2 alternativa me tekst.' });
      return;
    }
    setBusy(true);
    try {
      await apiRequest(`/quizzes/${manageQuiz.id}/questions/${editingQuestionId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          ...(clubId ? { club_id: clubId } : {}),
          question_type: editQType,
          prompt: editQPrompt.trim(),
          points: Math.max(0.5, Number(editQPoints) || 1),
          explanation: editQExplanation.trim(),
          options: cleaned,
        }),
      });
      setEditingQuestionId(null);
      setFeedback({ type: 'ok', text: 'Pyetja u përditësua me sukses.' });
      await openManageQuiz(manageQuiz);
      await loadQuizzes();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi përditësimi i pyetjes.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleRemoveQuestion(questionId: string) {
    if (!manageQuiz || !window.confirm('Të hiqet kjo pyetje nga kuizi?')) return;
    setFeedback(null);
    try {
      const qs = clubId ? `?club_id=${encodeURIComponent(clubId)}` : '';
      await apiRequest(`/quizzes/${manageQuiz.id}/questions/${questionId}${qs}`, {
        method: 'DELETE',
      });
      await openManageQuiz(manageQuiz);
      await loadQuizzes();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi heqja e pyetjes.',
      });
    }
  }

  // Nis ose rifillon tentativen e kuizit per nxenesin
  async function handleStartQuiz(quiz: QuizItem) {
    setFeedback(null);
    setLastResult(null);
    setBusy(true);
    try {
      const res = await apiRequest<{
        attempt: QuizAttempt;
        quiz: { id: string; title: string; pass_score_percent: number; time_limit_minutes: number | null };
        questions: QuizQuestion[];
      }>(`/quizzes/${quiz.id}/attempts/start`, {
        method: 'POST',
        body: JSON.stringify(clubId ? { club_id: clubId } : {}),
      });
      setAnswers({});
      setActiveAttempt({
        quizId: res.quiz.id,
        quizTitle: res.quiz.title,
        passScore: res.quiz.pass_score_percent,
        attempt: res.attempt,
        questions: res.questions,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Nuk u arrit nisja e kuizit.',
      });
    } finally {
      setBusy(false);
    }
  }

  function toggleOption(question: QuizQuestion, optionId: string) {
    setAnswers((prev) => {
      if (question.question_type === 'multiple_choice') {
        const current = new Set(prev[question.id] ?? []);
        if (current.has(optionId)) current.delete(optionId);
        else current.add(optionId);
        return { ...prev, [question.id]: Array.from(current) };
      }
      return { ...prev, [question.id]: [optionId] };
    });
  }

  // Dorezon pergjigjet te endpoint-i autoritativ /quizzes/:quizId/attempts/:attemptId/submit
  async function handleSubmitAttempt() {
    if (!activeAttempt) return;
    setFeedback(null);
    setBusy(true);
    try {
      const res = await apiRequest<{
        attempt: QuizAttempt;
        question_feedback?: QuizQuestionFeedback[];
        promoted_clubs: Array<{ club_id: string; club_name: string; new_level: string }>;
      }>(`/quizzes/${activeAttempt.quizId}/attempts/${activeAttempt.attempt.id}/submit`, {
        method: 'POST',
        body: JSON.stringify({
          ...(clubId ? { club_id: clubId } : {}),
          answers: activeAttempt.questions.map((q) => ({
            question_id: q.id,
            selected_option_ids: answers[q.id] ?? [],
          })),
        }),
      });
      // Lidh feedback-un (sakte/gabim + explanation) me tekstin e pyetjeve qe u dorezuan
      const fbMap = new Map((res.question_feedback ?? []).map((f) => [f.question_id, f]));
      const feedbackItems = activeAttempt.questions.map((q) => {
        const fb = fbMap.get(q.id);
        return {
          question_id: q.id,
          prompt: q.prompt,
          points: q.points,
          is_correct: Boolean(fb?.is_correct),
          points_earned: fb?.points_earned ?? 0,
          explanation: fb?.explanation ?? '',
        };
      });
      setLastResult({
        quizTitle: activeAttempt.quizTitle,
        scorePercent: res.attempt.score_percent,
        scorePoints: res.attempt.score_points,
        maxPoints: res.attempt.max_points,
        passed: res.attempt.passed,
        promotedNames: (res.promoted_clubs ?? []).map((c) => c.club_name),
        feedbackItems,
      });
      setActiveAttempt(null);
      await loadQuizzes();
      if (res.promoted_clubs && res.promoted_clubs.length > 0) {
        onPromoted?.();
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Dështoi dorëzimi i kuizit.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleOpenMyAttempts(quiz: QuizItem) {
    try {
      const res = await apiRequest<{ attempts: QuizAttempt[] }>(
        `/quizzes/${quiz.id}/my-attempts`,
      );
      setMyAttemptsModal({ quizTitle: quiz.title, items: res.attempts });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Nuk u ngarkuan tentativat.',
      });
    }
  }

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900">{title}</h3>
          <p className="mt-0.5 text-xs text-slate-600">{subtitle}</p>
        </div>
        {(canManage || canDraft) && (
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            {showCreate ? 'Mbyll' : '+ Krijo test / kuiz'}
          </button>
        )}
      </div>

      {feedback && (
        <div
          className={`rounded-lg border px-4 py-2.5 text-xs ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Rezultati i sapo-dorezuar + njoftimi i promocionit automatik Easy -> Medium */}
      {lastResult && (
        <div
          className={`rounded-xl border p-4 text-sm ${
            lastResult.passed
              ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
              : 'border-amber-300 bg-amber-50 text-amber-950'
          }`}
        >
          <div className="font-semibold">
            {lastResult.passed
              ? `Urime! E kaluat testin "${lastResult.quizTitle}"`
              : `Nuk u arrit pragu për "${lastResult.quizTitle}"`}
          </div>
          <div className="mt-1 text-xs">
            Rezultati: <strong>{lastResult.scorePercent}%</strong> ({lastResult.scorePoints} /{' '}
            {lastResult.maxPoints} pikë)
          </div>
          {lastResult.promotedNames.length > 0 && (
            <div className="mt-2 rounded-lg border border-emerald-400 bg-white px-3 py-2 text-xs font-semibold text-emerald-800">
              U ngjitët automatikisht në nivelin <strong>Medium (Viti 2)</strong> për:{' '}
              {lastResult.promotedNames.join(', ')}!
            </div>
          )}
          {/* Shfaqja e rezultatit dhe shpjegimeve (explanation) per secilen pyetje pas dorezimit */}
          {lastResult.feedbackItems.length > 0 && (
            <ul className="mt-3 space-y-2 border-t border-black/10 pt-3 text-xs">
              {lastResult.feedbackItems.map((item, idx) => (
                <li
                  key={item.question_id}
                  className={`rounded-lg border px-3 py-2 ${
                    item.is_correct
                      ? 'border-emerald-200 bg-white text-emerald-950'
                      : 'border-red-200 bg-white text-red-950'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 font-medium">
                    <span>
                      {idx + 1}. {item.prompt}
                    </span>
                    <Badge
                      className={
                        item.is_correct
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-red-100 text-red-800'
                      }
                    >
                      {item.is_correct ? 'Saktë' : 'Gabim'} ({item.points_earned}/{item.points} pikë)
                    </Badge>
                  </div>
                  {item.explanation && (
                    <p className="mt-1 text-[11px] text-slate-700">
                      <strong>Shpjegim:</strong> {item.explanation}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Formular krijimi i kuizit */}
      {showCreate && (canManage || canDraft) && (
        <form
          onSubmit={handleCreateQuiz}
          className="grid grid-cols-1 gap-3 rounded-lg border border-indigo-200 bg-indigo-50/40 p-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          <input
            required
            value={qTitle}
            onChange={(e) => setQTitle(e.target.value)}
            placeholder="Titulli i testit / kuizit"
            className="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
          />
          <select
            value={qLevel}
            onChange={(e) => setQLevel(e.target.value as StudentLevel)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
          >
            {(Object.keys(STUDENT_LEVEL_LABEL) as StudentLevel[]).map((lvl) => (
              <option key={lvl} value={lvl}>
                {STUDENT_LEVEL_LABEL[lvl]}
              </option>
            ))}
          </select>
          <input
            type="number"
            min={1}
            max={100}
            value={qPass}
            onChange={(e) => setQPass(e.target.value)}
            placeholder="Pragu % (default 70)"
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
          />
          <input
            type="number"
            min={1}
            value={qMaxAttempts}
            onChange={(e) => setQMaxAttempts(e.target.value)}
            placeholder="Max tentativa (bosh = pa kufi)"
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
          />
          <input
            type="number"
            min={0}
            value={qCooldown}
            onChange={(e) => setQCooldown(e.target.value)}
            placeholder="Cooldown minuta (default 30)"
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
          />
          <input
            type="number"
            min={1}
            value={qTimeLimit}
            onChange={(e) => setQTimeLimit(e.target.value)}
            placeholder="Koha max min (opsional)"
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
          />
          <select
            value={canManage ? qVisibility : 'draft'}
            disabled={!canManage}
            onChange={(e) => setQVisibility(e.target.value as 'draft' | 'published')}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs disabled:bg-slate-100"
          >
            <option value="draft">Draft</option>
            <option value="published" disabled={!canManage}>
              I publikuar
            </option>
          </select>
          <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800">
            <input
              type="checkbox"
              checked={qRequired}
              onChange={(e) => setQRequired(e.target.checked)}
            />
            I detyrueshëm për kalim niveli
          </label>
          <label className="sm:col-span-2 lg:col-span-3 flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800">
            <input
              type="checkbox"
              checked={qShuffleQuestions}
              onChange={(e) => setQShuffleQuestions(e.target.checked)}
            />
            Përziej renditjen e pyetjeve për çdo tentativë
          </label>
          <textarea
            rows={2}
            value={qDesc}
            onChange={(e) => setQDesc(e.target.value)}
            placeholder="Udhëzime të shkurtra..."
            className="sm:col-span-2 lg:col-span-3 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
          />
          <div className="sm:col-span-2 lg:col-span-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded border border-slate-300 bg-white px-3 py-1 text-xs text-slate-700"
            >
              Anulo
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded bg-indigo-600 px-4 py-1 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              Ruaj kuizin
            </button>
          </div>
        </form>
      )}

      {/* Ekzekutimi interaktiv i kuizit nga nxenesi */}
      {activeAttempt && (
        <div className="space-y-4 rounded-xl border border-indigo-300 bg-indigo-50/40 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-semibold text-indigo-950">
                Duke kryer: {activeAttempt.quizTitle}
              </h4>
              <p className="text-xs text-indigo-800">
                Pragu i kalimit: {activeAttempt.passScore}% · Tentativa #{activeAttempt.attempt.attempt_number}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {remainingSeconds !== null && (
                <Badge className={remainingSeconds < 60 ? 'bg-red-100 text-red-800' : 'bg-white text-indigo-900'}>
                  Koha: {formatTimer(remainingSeconds)}
                </Badge>
              )}
              <button
                type="button"
                onClick={() => setActiveAttempt(null)}
                className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-700"
              >
                Mbyll
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {activeAttempt.questions.map((q, idx) => (
              <div key={q.id} className="rounded-lg border border-slate-200 bg-white p-3.5">
                <div className="text-xs font-semibold text-slate-900">
                  {idx + 1}. {q.prompt}{' '}
                  <span className="font-normal text-slate-500">
                    ({q.points} pikë · {QUIZ_QUESTION_TYPE_LABEL[q.question_type]})
                  </span>
                </div>
                <div className="mt-2 space-y-1.5">
                  {q.options.map((opt) => {
                    const checked = (answers[q.id] ?? []).includes(opt.id);
                    return (
                      <label
                        key={opt.id}
                        className="flex cursor-pointer items-center gap-2 rounded border border-slate-100 px-2.5 py-1.5 text-xs hover:bg-slate-50"
                      >
                        <input
                          type={q.question_type === 'multiple_choice' ? 'checkbox' : 'radio'}
                          name={`q-${q.id}`}
                          checked={checked}
                          onChange={() => toggleOption(q, opt.id)}
                        />
                        <span>{opt.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSubmitAttempt()}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {busy ? 'Duke vlerësuar...' : 'Dorëzo testin'}
            </button>
          </div>
        </div>
      )}

      {/* Lista e kuizeve */}
      {loading ? (
        <div className="text-xs text-slate-500">Duke ngarkuar testet...</div>
      ) : quizzes.length === 0 ? (
        <p className="text-xs text-slate-500">Nuk ka ende teste/kuize të disponueshme.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {quizzes.map((quiz) => {
            const usedAttempts = quiz.my_attempts_count ?? 0;
            const remainingAttempts =
              quiz.max_attempts !== null ? Math.max(0, quiz.max_attempts - usedAttempts) : null;
            return (
              <li
                key={quiz.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900">{quiz.title}</span>
                    <Badge className={STUDENT_LEVEL_CLASS[quiz.target_level]}>
                      {STUDENT_LEVEL_LABEL[quiz.target_level]}
                    </Badge>
                    {quiz.is_required_for_level_up && (
                      <Badge className="bg-amber-50 text-amber-800">I detyrueshëm</Badge>
                    )}
                    {quiz.visibility === 'draft' && (
                      <Badge className="bg-slate-200 text-slate-700">Draft</Badge>
                    )}
                    {quiz.my_passed && (
                      <Badge className="bg-emerald-100 text-emerald-800">
                        Kaluar ({quiz.my_best_score_percent ?? 0}%)
                      </Badge>
                    )}
                    {!quiz.my_passed && usedAttempts > 0 && (
                      <Badge className="bg-amber-100 text-amber-800">
                        Më i miri: {quiz.my_best_score_percent ?? 0}%
                      </Badge>
                    )}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500">
                    {quiz.question_count ?? 0} pyetje · Pragu: {quiz.pass_score_percent}%
                    {remainingAttempts !== null
                      ? ` · Tentativa të mbetura: ${remainingAttempts}/${quiz.max_attempts}`
                      : ' · Tentativa pa kufi'}
                    {quiz.time_limit_minutes ? ` · Koha: ${quiz.time_limit_minutes} min` : ''}
                    {quiz.cooldown_minutes > 0 ? ` · Pritje: ${quiz.cooldown_minutes} min` : ''}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {isStudent && quiz.visibility === 'published' && (
                    <>
                      <button
                        type="button"
                        disabled={busy || (remainingAttempts !== null && remainingAttempts <= 0 && !quiz.my_in_progress_attempt_id)}
                        onClick={() => void handleStartQuiz(quiz)}
                        className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                      >
                        {quiz.my_in_progress_attempt_id
                          ? 'Vazhdo testin'
                          : quiz.my_passed
                            ? 'Riprovo'
                            : 'Fillo Testin'}
                      </button>
                      {usedAttempts > 0 && (
                        <button
                          type="button"
                          onClick={() => void handleOpenMyAttempts(quiz)}
                          className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
                        >
                          Tentativat
                        </button>
                      )}
                    </>
                  )}
                  {(canManage || (canDraft && quiz.visibility === 'draft')) && (
                    <button
                      type="button"
                      onClick={() => void openManageQuiz(quiz)}
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Pyetjet &amp; Rezultatet
                    </button>
                  )}
                  {canManage && (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handlePublishToggle(quiz)}
                        className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100 disabled:opacity-60"
                      >
                        {quiz.visibility === 'published' ? 'Kthe në Draft' : 'Publiko'}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleArchiveQuiz(quiz)}
                        className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-60"
                      >
                        Arkivo
                      </button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Historiku i tentativave te nxenesit */}
      {myAttemptsModal && (
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-900">
              Tentativat e mia — {myAttemptsModal.quizTitle}
            </span>
            <button
              type="button"
              onClick={() => setMyAttemptsModal(null)}
              className="text-slate-600 underline"
            >
              Mbyll
            </button>
          </div>
          <ul className="mt-2 divide-y divide-slate-200">
            {myAttemptsModal.items.map((a) => (
              <li key={a.id} className="flex items-center justify-between py-1.5">
                <span>
                  Tentativa #{a.attempt_number} · {formatDateTime(a.submitted_at ?? a.started_at)}
                </span>
                <Badge className={a.passed ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'}>
                  {a.score_percent}% ({a.passed ? 'Kaluar' : a.status})
                </Badge>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Paneli i menaxhimit te pyetjeve & rezultateve (stafi) */}
      {manageQuiz && (canManage || canDraft) && (
        <div className="space-y-4 rounded-xl border border-slate-300 bg-slate-50 p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-sm font-semibold text-slate-900">
                Menaxhimi i pyetjeve — {manageQuiz.title}
              </div>
              <div className="text-slate-600">
                {manageQuestions.length} pyetje aktive · Statusi:{' '}
                <strong>{manageQuiz.visibility === 'published' ? 'I publikuar' : 'Draft'}</strong>
                {manageQuiz.version ? ` · v${manageQuiz.version}` : ''}
              </div>
              {(canManage || manageQuiz.visibility === 'draft') && (
                <label className="mt-1.5 inline-flex cursor-pointer items-center gap-2 text-[11px] text-slate-700">
                  <input
                    type="checkbox"
                    disabled={busy}
                    checked={Boolean(manageQuiz.shuffle_questions)}
                    onChange={() => void handleToggleShuffle(manageQuiz)}
                  />
                  Përziej renditjen e pyetjeve
                </label>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setManageQuiz(null);
                setEditingQuestionId(null);
              }}
              className="rounded border border-slate-300 bg-white px-2.5 py-1 text-slate-700"
            >
              Mbyll
            </button>
          </div>

          {manageHasAttempts && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
              Ky kuiz ka tashmë tentativa të regjistruara. Për të ruajtur saktësinë e rezultateve, pyetjet nuk mund të modifikohen ose hiqen — krijoni një kuiz të ri nëse nevojiten ndryshime.
            </div>
          )}

          {(canManage || manageQuiz.visibility === 'draft') && (
            <form onSubmit={handleAddQuestion} className="space-y-2.5 rounded-lg border border-slate-200 bg-white p-3">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <select
                  value={newQType}
                  onChange={(e) => switchNewQuestionType(e.target.value as QuizQuestionType)}
                  className="rounded border border-slate-300 px-2.5 py-1.5"
                >
                  {(Object.keys(QUIZ_QUESTION_TYPE_LABEL) as QuizQuestionType[]).map((qt) => (
                    <option key={qt} value={qt}>
                      {QUIZ_QUESTION_TYPE_LABEL[qt]}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  step="0.5"
                  min={0.5}
                  value={newQPoints}
                  onChange={(e) => setNewQPoints(e.target.value)}
                  placeholder="Pikët"
                  className="rounded border border-slate-300 px-2.5 py-1.5"
                />
                <input
                  value={newQExplanation}
                  onChange={(e) => setNewQExplanation(e.target.value)}
                  placeholder="Shpjegim (opsional)"
                  className="rounded border border-slate-300 px-2.5 py-1.5"
                />
              </div>
              <textarea
                required
                rows={2}
                value={newQPrompt}
                onChange={(e) => setNewQPrompt(e.target.value)}
                placeholder="Teksti i pyetjes..."
                className="w-full rounded border border-slate-300 px-2.5 py-1.5"
              />
              <div className="space-y-1.5">
                {newQOptions.map((opt, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type={newQType === 'multiple_choice' ? 'checkbox' : 'radio'}
                      name="new-correct-opt"
                      checked={opt.is_correct}
                      onChange={(e) =>
                        setNewQOptions((prev) =>
                          prev.map((item, i) =>
                            newQType === 'multiple_choice'
                              ? i === idx
                                ? { ...item, is_correct: e.target.checked }
                                : item
                              : { ...item, is_correct: i === idx },
                          ),
                        )
                      }
                    />
                    <input
                      required
                      value={opt.label}
                      onChange={(e) =>
                        setNewQOptions((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, label: e.target.value } : item,
                          ),
                        )
                      }
                      placeholder={`Alternativa ${idx + 1}`}
                      className="flex-1 rounded border border-slate-300 px-2.5 py-1"
                    />
                    {newQType !== 'true_false' && newQOptions.length > 2 && (
                      <button
                        type="button"
                        onClick={() =>
                          setNewQOptions((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="text-red-600"
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
                {newQType !== 'true_false' && newQOptions.length < 8 && (
                  <button
                    type="button"
                    onClick={() =>
                      setNewQOptions((prev) => [...prev, { label: '', is_correct: false }])
                    }
                    className="text-indigo-700 underline"
                  >
                    + Shto alternativë
                  </button>
                )}
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded bg-indigo-600 px-3 py-1.5 font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  Shto pyetjen
                </button>
              </div>
            </form>
          )}

          {manageQuestions.length > 0 && (
            <ul className="space-y-2">
              {manageQuestions.map((q, idx) => (
                <li key={q.id} className="space-y-2 rounded-lg border border-slate-200 bg-white p-3">
                  {editingQuestionId === q.id && !manageHasAttempts ? (
                    <form onSubmit={handleUpdateQuestion} className="space-y-2">
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        <select
                          value={editQType}
                          onChange={(e) =>
                            switchEditQuestionType(e.target.value as QuizQuestionType)
                          }
                          className="rounded border border-slate-300 px-2.5 py-1.5"
                        >
                          {(Object.keys(QUIZ_QUESTION_TYPE_LABEL) as QuizQuestionType[]).map(
                            (qt) => (
                              <option key={qt} value={qt}>
                                {QUIZ_QUESTION_TYPE_LABEL[qt]}
                              </option>
                            ),
                          )}
                        </select>
                        <input
                          type="number"
                          step="0.5"
                          min={0.5}
                          value={editQPoints}
                          onChange={(e) => setEditQPoints(e.target.value)}
                          placeholder="Pikët"
                          className="rounded border border-slate-300 px-2.5 py-1.5"
                        />
                        <input
                          value={editQExplanation}
                          onChange={(e) => setEditQExplanation(e.target.value)}
                          placeholder="Shpjegim (opsional)"
                          className="rounded border border-slate-300 px-2.5 py-1.5"
                        />
                      </div>
                      <textarea
                        required
                        rows={2}
                        value={editQPrompt}
                        onChange={(e) => setEditQPrompt(e.target.value)}
                        className="w-full rounded border border-slate-300 px-2.5 py-1.5"
                      />
                      <div className="space-y-1.5">
                        {editQOptions.map((opt, optIdx) => (
                          <div key={optIdx} className="flex items-center gap-2">
                            <input
                              type={editQType === 'multiple_choice' ? 'checkbox' : 'radio'}
                              name={`edit-correct-${q.id}`}
                              checked={opt.is_correct}
                              onChange={(e) =>
                                setEditQOptions((prev) =>
                                  prev.map((item, i) =>
                                    editQType === 'multiple_choice'
                                      ? i === optIdx
                                        ? { ...item, is_correct: e.target.checked }
                                        : item
                                      : { ...item, is_correct: i === optIdx },
                                  ),
                                )
                              }
                            />
                            <input
                              required
                              value={opt.label}
                              onChange={(e) =>
                                setEditQOptions((prev) =>
                                  prev.map((item, i) =>
                                    i === optIdx ? { ...item, label: e.target.value } : item,
                                  ),
                                )
                              }
                              placeholder={`Alternativa ${optIdx + 1}`}
                              className="flex-1 rounded border border-slate-300 px-2.5 py-1"
                            />
                            {editQType !== 'true_false' && editQOptions.length > 2 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setEditQOptions((prev) => prev.filter((_, i) => i !== optIdx))
                                }
                                className="text-red-600"
                              >
                                ×
                              </button>
                            )}
                          </div>
                        ))}
                        {editQType !== 'true_false' && editQOptions.length < 8 && (
                          <button
                            type="button"
                            onClick={() =>
                              setEditQOptions((prev) => [...prev, { label: '', is_correct: false }])
                            }
                            className="text-indigo-700 underline"
                          >
                            + Shto alternativë
                          </button>
                        )}
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingQuestionId(null)}
                          className="rounded border border-slate-300 bg-white px-3 py-1 text-slate-700"
                        >
                          Anulo
                        </button>
                        <button
                          type="submit"
                          disabled={busy}
                          className="rounded bg-indigo-600 px-3 py-1 font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                        >
                          Ruaj pyetjen
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-semibold text-slate-900">
                          {idx + 1}. {q.prompt} ({q.points} pikë)
                        </div>
                        {(canManage || manageQuiz.visibility === 'draft') && !manageHasAttempts && (
                          <div className="flex shrink-0 gap-2">
                            <button
                              type="button"
                              onClick={() => startEditQuestion(q)}
                              className="text-blue-600 hover:underline"
                            >
                              Ndrysho
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleRemoveQuestion(q.id)}
                              className="text-red-600 hover:underline"
                            >
                              Hiq
                            </button>
                          </div>
                        )}
                      </div>
                      <ul className="space-y-0.5 text-slate-700">
                        {q.options.map((opt) => (
                          <li
                            key={opt.id}
                            className={opt.is_correct ? 'font-semibold text-emerald-700' : ''}
                          >
                            {opt.is_correct ? '✓ ' : '• '}
                            {opt.label}
                          </li>
                        ))}
                      </ul>
                      {q.explanation && (
                        <p className="text-[11px] text-slate-500">
                          <strong>Shpjegim:</strong> {q.explanation}
                        </p>
                      )}
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}

          {allAttempts.length > 0 && (
            <div className="border-t border-slate-200 pt-3">
              <div className="mb-1.5 font-semibold text-slate-800">
                Rezultatet e nxënësve ({allAttempts.length})
              </div>
              <div className="max-h-48 overflow-y-auto rounded border border-slate-200 bg-white">
                <table className="min-w-full divide-y divide-slate-100 text-left">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-2.5 py-1.5 font-medium">Nxënësi</th>
                      <th className="px-2.5 py-1.5 font-medium">Tentativa</th>
                      <th className="px-2.5 py-1.5 font-medium">Rezultati</th>
                      <th className="px-2.5 py-1.5 font-medium">Data</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {allAttempts.map((a) => (
                      <tr key={a.id}>
                        <td className="px-2.5 py-1.5">{a.user?.full_name ?? a.user_id}</td>
                        <td className="px-2.5 py-1.5">#{a.attempt_number}</td>
                        <td className="px-2.5 py-1.5">
                          <Badge className={a.passed ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}>
                            {a.score_percent}% ({a.passed ? 'Kaluar' : a.status})
                          </Badge>
                        </td>
                        <td className="px-2.5 py-1.5">{formatDateTime(a.submitted_at ?? a.started_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
