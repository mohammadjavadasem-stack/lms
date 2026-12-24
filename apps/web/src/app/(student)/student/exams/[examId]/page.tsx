'use client';

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Clock,
  CheckCircle2,
  Flag,
  ChevronRight,
  ChevronLeft,
  Send,
  AlertTriangle,
  Save,
  Loader2,
  Eye,
  EyeOff,
  RotateCcw,
  ArrowRight,
  ShieldAlert,
} from 'lucide-react';
import { apiClient, toPersianDigits } from '@/lib/api-client';
import { useExamTimer } from '@/hooks/useExamTimer';
import { MathText } from '@/components/exam-builder/MathText';

interface ExamQuestion {
  id: string;
  orderIndex: number;
  questionType: 'MULTIPLE_CHOICE' | 'DESCRIPTIVE';
  questionText: string;
  optionsJson?: Array<{ id: string; text: string }> | null;
  score: number;
}

interface StartExamPayload {
  attemptId: string;
  status: 'IN_PROGRESS' | 'SUBMITTED' | 'GRADED';
  serverNow: string;
  deadlineAt: string;
  exam: {
    id: string;
    classId: string;
    title: string;
    description?: string | null;
    durationMinutes: number;
    totalScore: number;
  };
  questions: ExamQuestion[];
}

const OPTION_FA_LABELS: Record<string, string> = {
  a: 'الف',
  b: 'ب',
  c: 'ج',
  d: 'د',
  e: 'هـ',
  f: 'و',
};

export default function StudentTakeExamPage() {
  const { examId } = useParams<{ examId: string }>();
  const router = useRouter();

  const [session, setSession] = useState<StartExamPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [fatalError, setFatalError] = useState<string | null>(null);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<
    Record<string, { selectedOptionId?: string; descriptiveText?: string }>
  >({});
  const [flaggedIds, setFlaggedIds] = useState<Set<string>>(new Set());
  const [showDescPreview, setShowDescPreview] = useState(false);

  const [lastSavedTime, setLastSavedTime] = useState<string | null>(null);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const answersRef = useRef(answers);
  const isSubmittingRef = useRef(false);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  const storageKey = session ? `lms_exam_draft_${examId}_${session.attemptId}` : null;

  useEffect(() => {
    if (!examId) return;
    let mounted = true;

    async function startOrResume() {
      setLoading(true);
      try {
        const { data } = await apiClient.post(`/student/exams/${examId}/start`);
        const payload: StartExamPayload = data.data;
        if (!mounted) return;

        if (payload.status === 'SUBMITTED' || payload.status === 'GRADED') {
          router.replace(`/student/exams/${examId}/result`);
          return;
        }
        setSession(payload);

        const raw = localStorage.getItem(`lms_exam_draft_${examId}_${payload.attemptId}`);
        if (raw) {
          try {
            const parsed = JSON.parse(raw);
            if (parsed.answers) setAnswers(parsed.answers);
            if (Array.isArray(parsed.flaggedIds)) setFlaggedIds(new Set(parsed.flaggedIds));
          } catch {
            // ignore corrupted draft
          }
        }
      } catch (err: any) {
        if (mounted) {
          setFatalError(err.response?.data?.message || 'امکان ورود به این آزمون وجود ندارد');
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }

    void startOrResume();
    return () => {
      mounted = false;
    };
  }, [examId, router]);

  useEffect(() => {
    if (!storageKey || !session) return;
    const t = setTimeout(() => {
      try {
        localStorage.setItem(
          storageKey,
          JSON.stringify({ answers, flaggedIds: Array.from(flaggedIds), savedAt: Date.now() }),
        );
        setLastSavedTime(
          new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        );
      } catch {
        // ignore quota errors
      }
    }, 350);
    return () => clearTimeout(t);
  }, [answers, flaggedIds, storageKey, session]);

  const submitExamToServer = useCallback(
    async (isAuto = false) => {
      if (!session || isSubmittingRef.current) return;
      isSubmittingRef.current = true;
      setIsSubmitting(true);
      setSubmitError(null);

      try {
        const latest = answersRef.current;
        const answersPayload = session.questions.map((q) => ({
          questionId: q.id,
          ...(latest[q.id]?.selectedOptionId ? { selectedOptionId: latest[q.id].selectedOptionId } : {}),
          ...(latest[q.id]?.descriptiveText?.trim()
            ? { descriptiveText: latest[q.id].descriptiveText!.trim() }
            : {}),
        }));

        await apiClient.post(`/student/exams/${examId}/submit`, { answers: answersPayload });
        if (storageKey) localStorage.removeItem(storageKey);
        router.replace(`/student/exams/${examId}/result${isAuto ? '?auto=1' : ''}`);
      } catch (err: any) {
        isSubmittingRef.current = false;
        setIsSubmitting(false);
        setSubmitError(err.response?.data?.message || 'خطا در ارسال پاسخنامه؛ دوباره تلاش کنید');
      }
    },
    [session, examId, storageKey, router],
  );

  const { remainingSeconds, isWarning, isCritical } = useExamTimer({
    serverNowIso: session?.serverNow ?? null,
    deadlineIso: session?.deadlineAt ?? null,
    enabled: Boolean(session) && !isSubmitting,
    onExpire: () => void submitExamToServer(true),
  });

  const formatTimer = (sec: number | null) => {
    if (sec === null) return '--:--';
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return toPersianDigits(`${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`);
  };

  const isAnswered = useCallback(
    (q: ExamQuestion) => {
      const a = answers[q.id];
      if (!a) return false;
      return q.questionType === 'MULTIPLE_CHOICE'
        ? Boolean(a.selectedOptionId)
        : Boolean(a.descriptiveText?.trim());
    },
    [answers],
  );

  const answeredCount = useMemo(
    () => (session ? session.questions.filter(isAnswered).length : 0),
    [session, isAnswered],
  );

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-400" />
      </div>
    );
  }

  if (fatalError || !session) {
    return (
      <div dir="rtl" className="flex min-h-screen items-center justify-center bg-slate-950 p-4">
        <div className="max-w-md rounded-3xl border border-rose-500/30 bg-slate-900 p-7 text-center">
          <ShieldAlert className="mx-auto mb-3 h-10 w-10 text-rose-400" />
          <p className="text-sm text-slate-200">{fatalError}</p>
          <Link
            href="/student/my-classes"
            className="mt-5 inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-5 py-2 text-xs font-bold text-white"
          >
            <ArrowRight className="h-4 w-4" /> بازگشت به کلاس‌ها
          </Link>
        </div>
      </div>
    );
  }

  const q = session.questions[currentIndex];
  const curAns = answers[q.id] || {};
  const unansweredCount = session.questions.length - answeredCount;

  return (
    <div dir="rtl" className="min-h-screen bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-slate-900/90 px-4 py-3 backdrop-blur-xl sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-sm font-bold text-white sm:text-base">{session.exam.title}</h1>
            <div className="flex items-center gap-3 text-[11px] text-slate-400">
              <span>
                پاسخ‌داده‌شده: <strong className="text-emerald-300">{toPersianDigits(answeredCount)}</strong> /{' '}
                {toPersianDigits(session.questions.length)}
              </span>
              {lastSavedTime && (
                <span className="inline-flex items-center gap-1">
                  <Save className="h-3 w-3 text-cyan-400" /> ذخیره خودکار: {lastSavedTime}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div
              className={`flex items-center gap-2 rounded-2xl border px-3.5 py-2 font-mono text-sm font-bold ${
                isCritical
                  ? 'animate-pulse border-rose-500/60 bg-rose-500/20 text-rose-200'
                  : isWarning
                    ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                    : 'border-cyan-400/30 bg-slate-950 text-cyan-300'
              }`}
            >
              <Clock className="h-4 w-4" />
              <span dir="ltr">{formatTimer(remainingSeconds)}</span>
            </div>

            <button
              type="button"
              onClick={() => setShowConfirmModal(true)}
              className="inline-flex items-center gap-1.5 rounded-2xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-500"
            >
              <Send className="h-3.5 w-3.5" /> ثبت نهایی
            </button>
          </div>
        </div>
      </header>

      {submitError && (
        <div className="mx-auto mt-4 max-w-6xl px-4 sm:px-8">
          <div className="flex items-center justify-between rounded-2xl border border-rose-500/40 bg-rose-500/15 p-3 text-xs text-rose-100">
            <span>{submitError}</span>
            <button
              type="button"
              onClick={() => void submitExamToServer(false)}
              className="rounded-xl bg-rose-600 px-3 py-1 font-bold text-white"
            >
              تلاش مجدد
            </button>
          </div>
        </div>
      )}

      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-6 px-4 py-6 lg:grid-cols-12 sm:px-8">
        <main className="lg:col-span-8">
          <article className="rounded-3xl border border-white/10 bg-slate-900/75 p-6">
            <div className="mb-5 flex items-center justify-between border-b border-white/10 pb-4">
              <span className="rounded-xl bg-indigo-600/25 px-3 py-1 text-xs font-bold text-indigo-300">
                سوال {toPersianDigits(currentIndex + 1)} از {toPersianDigits(session.questions.length)}
              </span>
              <div className="flex items-center gap-2">
                <span className="rounded-xl border border-cyan-400/25 bg-cyan-500/10 px-3 py-1 text-xs text-cyan-300">
                  بارم: {toPersianDigits(q.score)}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setFlaggedIds((prev) => {
                      const next = new Set(prev);
                      if (next.has(q.id)) next.delete(q.id);
                      else next.add(q.id);
                      return next;
                    })
                  }
                  className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1 text-xs ${
                    flaggedIds.has(q.id)
                      ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                      : 'border-white/10 bg-slate-950 text-slate-400'
                  }`}
                >
                  <Flag className="h-3.5 w-3.5" /> مرور مجدد
                </button>
              </div>
            </div>

            <div className="mb-6 text-sm text-white sm:text-base">
              <MathText content={q.questionText} />
            </div>

            {q.questionType === 'MULTIPLE_CHOICE' ? (
              <div className="space-y-3">
                {(q.optionsJson || []).map((opt) => {
                  const selected = curAns.selectedOptionId === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        setAnswers((p) => ({
                          ...p,
                          [q.id]: { ...p[q.id], selectedOptionId: opt.id },
                        }))
                      }
                      className={`flex w-full items-start gap-3 rounded-2xl border p-4 text-right ${
                        selected
                          ? 'border-indigo-400 bg-indigo-600/20 text-white'
                          : 'border-white/10 bg-slate-950/60 text-slate-200 hover:border-white/25'
                      }`}
                    >
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border text-xs font-bold ${
                          selected
                            ? 'border-indigo-300 bg-indigo-500 text-white'
                            : 'border-white/15 bg-slate-900 text-slate-400'
                        }`}
                      >
                        {OPTION_FA_LABELS[opt.id] || opt.id}
                      </span>
                      <MathText content={opt.text} className="flex-1 text-sm" />
                    </button>
                  );
                })}
                {curAns.selectedOptionId && (
                  <button
                    type="button"
                    onClick={() =>
                      setAnswers((p) => ({ ...p, [q.id]: { ...p[q.id], selectedOptionId: undefined } }))
                    }
                    className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-rose-300"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> پاک کردن انتخاب
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex justify-between text-xs text-slate-400">
                  <span>پاسخ تشریحی (فرمول با $...$):</span>
                  <button
                    type="button"
                    onClick={() => setShowDescPreview((v) => !v)}
                    className="inline-flex items-center gap-1 text-cyan-300"
                  >
                    {showDescPreview ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    پیش‌نمایش
                  </button>
                </div>
                <textarea
                  rows={6}
                  value={curAns.descriptiveText || ''}
                  onChange={(e) =>
                    setAnswers((p) => ({
                      ...p,
                      [q.id]: { ...p[q.id], descriptiveText: e.target.value },
                    }))
                  }
                  className="w-full rounded-2xl border border-white/15 bg-slate-950/75 p-4 text-sm text-white outline-none focus:border-indigo-400"
                />
                {showDescPreview && curAns.descriptiveText?.trim() && (
                  <div className="rounded-2xl border border-cyan-500/25 bg-slate-950/60 p-4">
                    <MathText content={curAns.descriptiveText} className="text-sm" />
                  </div>
                )}
              </div>
            )}

            <div className="mt-7 flex items-center justify-between border-t border-white/10 pt-5">
              <button
                type="button"
                disabled={currentIndex === 0}
                onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-slate-800 px-4 py-2 text-xs disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" /> قبلی
              </button>
              {currentIndex < session.questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentIndex((i) => i + 1)}
                  className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-5 py-2 text-xs font-bold text-white"
                >
                  بعدی <ChevronLeft className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowConfirmModal(true)}
                  className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white"
                >
                  <CheckCircle2 className="h-4 w-4" /> ارسال نهایی
                </button>
              )}
            </div>
          </article>
        </main>

        <aside className="lg:col-span-4">
          <div className="sticky top-24 rounded-3xl border border-white/10 bg-slate-900/75 p-5">
            <h2 className="mb-4 text-sm font-bold text-white">نقشه سوالات</h2>
            <div className="grid grid-cols-5 gap-2">
              {session.questions.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setCurrentIndex(idx)}
                  className={`relative flex h-10 items-center justify-center rounded-xl border text-xs font-bold ${
                    idx === currentIndex
                      ? 'border-indigo-400 bg-indigo-600 text-white'
                      : isAnswered(item)
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                        : 'border-white/10 bg-slate-950 text-slate-400'
                  }`}
                >
                  {toPersianDigits(idx + 1)}
                  {flaggedIds.has(item.id) && (
                    <span className="absolute -left-1 -top-1 h-2.5 w-2.5 rounded-full bg-amber-400" />
                  )}
                </button>
              ))}
            </div>
          </div>
        </aside>
      </div>

      {showConfirmModal && (
        <div
          dir="rtl"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md"
          onClick={() => !isSubmitting && setShowConfirmModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl border border-white/15 bg-slate-900 p-6"
          >
            <h3 className="text-base font-bold text-white">تایید ارسال نهایی پاسخنامه</h3>
            {unansweredCount > 0 && (
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-amber-400/35 bg-amber-500/10 p-3 text-xs text-amber-200">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{toPersianDigits(unansweredCount)} سوال هنوز بدون پاسخ است.</span>
              </div>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setShowConfirmModal(false)}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs text-slate-300"
              >
                بازگشت
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => void submitExamToServer(false)}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white"
              >
                {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                بله، ثبت شود
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
