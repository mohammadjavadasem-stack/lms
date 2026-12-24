'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Clock,
  Search,
  Save,
  ChevronLeft,
  Paperclip,
  ArrowRight,
  Loader2,
  AlertCircle,
  Sparkles,
} from 'lucide-react';
import { apiClient, toEnglishDigits, toPersianDigits } from '@/lib/api-client';
import { PanelNavbar } from '@/components/layout/PanelNavbar';
import { MathText } from '@/components/exam-builder/MathText';

interface AnswerRecord {
  id: string;
  questionId: string;
  selectedOptionId: string | null;
  descriptiveText: string | null;
  attachmentUrl: string | null;
  awardedScore: number | null;
  teacherFeedback: string | null;
  question: {
    id: string;
    orderIndex: number;
    questionType: 'MULTIPLE_CHOICE' | 'DESCRIPTIVE';
    questionText: string;
    correctOptionId?: string | null;
    score: number;
  };
}

interface AttemptRecord {
  id: string;
  status: 'IN_PROGRESS' | 'SUBMITTED' | 'GRADED';
  submittedAt: string | null;
  obtainedScore: number | null;
  student: { id: string; fullName: string; phone: string };
  answers: AnswerRecord[];
}

export default function TeacherExamGradingPage() {
  const { examId } = useParams<{ examId: string }>();
  const queryClient = useQueryClient();

  const [filterStatus, setFilterStatus] = useState<'ALL' | 'SUBMITTED' | 'GRADED'>('ALL');
  const [search, setSearch] = useState('');
  const [selectedAttemptId, setSelectedAttemptId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<
    Record<string, { score: string; feedback: string; saved?: boolean; error?: string }>
  >({});

  const { data, isLoading } = useQuery<{
    exam: { id: string; classId: string; title: string; totalScore: number };
    attempts: AttemptRecord[];
  }>({
    queryKey: ['teacher-exam-attempts', examId],
    queryFn: async () => (await apiClient.get(`/teacher/exams/${examId}/attempts`)).data.data,
    enabled: Boolean(examId),
  });

  const attempts = data?.attempts || [];
  const exam = data?.exam;

  const filteredAttempts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return attempts.filter((att) => {
      if (filterStatus !== 'ALL' && att.status !== filterStatus) return false;
      if (q && !att.student.fullName.toLowerCase().includes(q) && !att.student.phone.includes(q)) {
        return false;
      }
      return true;
    });
  }, [attempts, filterStatus, search]);

  useEffect(() => {
    if (!selectedAttemptId && filteredAttempts.length > 0) {
      setSelectedAttemptId(filteredAttempts[0].id);
    }
  }, [filteredAttempts, selectedAttemptId]);

  const selectedAttempt = attempts.find((a) => a.id === selectedAttemptId) || null;

  useEffect(() => {
    if (!selectedAttempt) return;
    const next: Record<string, { score: string; feedback: string }> = {};
    for (const ans of selectedAttempt.answers) {
      if (ans.question.questionType === 'DESCRIPTIVE') {
        next[ans.id] = {
          score: ans.awardedScore !== null ? String(ans.awardedScore) : '',
          feedback: ans.teacherFeedback || '',
        };
      }
    }
    setDrafts(next);
  }, [selectedAttempt?.id]);

  const gradeMutation = useMutation({
    mutationFn: async (payload: {
      answerId: string;
      awardedScore: number;
      teacherFeedback?: string;
    }) => {
      const { answerId, ...body } = payload;
      await apiClient.patch(`/teacher/answers/${answerId}/grade`, body);
      return answerId;
    },
    onSuccess: (answerId) => {
      setDrafts((prev) => ({
        ...prev,
        [answerId]: { ...prev[answerId], saved: true, error: undefined },
      }));
      queryClient.invalidateQueries({ queryKey: ['teacher-exam-attempts', examId] });
    },
    onError: (err: any, vars) => {
      setDrafts((prev) => ({
        ...prev,
        [vars.answerId]: {
          ...prev[vars.answerId],
          error: err.response?.data?.message || 'خطا در ثبت نمره',
        },
      }));
    },
  });

  if (isLoading || !exam) {
    return (
      <div className="min-h-screen bg-slate-950">
        <PanelNavbar role="TEACHER" />
        <div className="flex h-80 items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-indigo-400" />
        </div>
      </div>
    );
  }

  const descriptiveAnswers = (selectedAttempt?.answers || [])
    .filter((a) => a.question.questionType === 'DESCRIPTIVE')
    .sort((a, b) => a.question.orderIndex - b.question.orderIndex);

  return (
    <div dir="rtl" className="min-h-screen bg-slate-950 text-slate-100">
      <PanelNavbar role="TEACHER" />

      <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-8">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-white/10 bg-slate-900/80 p-5">
          <div>
            <Link
              href={`/teacher/classes/${exam.classId}/exams`}
              className="mb-1 inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white"
            >
              <ArrowRight className="h-3.5 w-3.5" />
              بازگشت به آزمون‌های کلاس
            </Link>
            <h1 className="text-lg font-bold text-white">تصحیح پاسخنامه‌ها: {exam.title}</h1>
          </div>
          <span className="rounded-xl border border-white/10 bg-slate-950 px-3 py-1.5 text-xs">
            کل پاسخنامه‌ها: <strong>{toPersianDigits(attempts.length)}</strong>
          </span>
        </header>

        <div className="flex flex-col gap-5 lg:flex-row">
          <aside className="flex w-full shrink-0 flex-col rounded-3xl border border-white/10 bg-slate-900/70 lg:w-80">
            <div className="space-y-3 border-b border-white/10 p-4">
              <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-950 p-1 text-[11px]">
                {(
                  [
                    { id: 'ALL', label: 'همه' },
                    { id: 'SUBMITTED', label: 'در انتظار' },
                    { id: 'GRADED', label: 'تصحیح‌شده' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setFilterStatus(t.id)}
                    className={`rounded-lg py-1.5 ${
                      filterStatus === t.id ? 'bg-indigo-600 text-white' : 'text-slate-400'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  placeholder="جستجوی دانش‌آموز..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-slate-950 py-2 pl-3 pr-9 text-xs text-white outline-none"
                />
              </div>
            </div>

            <div className="max-h-[60vh] space-y-2 overflow-y-auto p-3">
              {filteredAttempts.map((att) => (
                <button
                  key={att.id}
                  type="button"
                  onClick={() => setSelectedAttemptId(att.id)}
                  className={`w-full rounded-2xl border p-3 text-right transition ${
                    att.id === selectedAttemptId
                      ? 'border-indigo-400/60 bg-indigo-500/15'
                      : 'border-white/5 bg-slate-950/50 hover:border-white/15'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white">{att.student.fullName}</span>
                    {att.status === 'GRADED' ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <Clock className="h-4 w-4 text-amber-400" />
                    )}
                  </div>
                  <p className="mt-1.5 text-[11px] text-slate-400">
                    نمره: <strong className="text-cyan-300">{toPersianDigits(att.obtainedScore ?? 0)}</strong> /{' '}
                    {toPersianDigits(exam.totalScore)}
                  </p>
                </button>
              ))}
            </div>
          </aside>

          <main className="min-w-0 flex-1 space-y-4">
            {!selectedAttempt ? (
              <div className="flex h-64 flex-col items-center justify-center rounded-3xl border border-white/10 bg-slate-900/50 text-xs text-slate-400">
                <Sparkles className="mb-2 h-7 w-7 text-indigo-400" />
                پاسخنامه‌ای برای نمایش انتخاب نشده است.
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-white/10 bg-slate-900/75 p-5">
                  <div>
                    <h2 className="text-base font-bold text-white">
                      {selectedAttempt.student.fullName}
                    </h2>
                    <p className="text-xs text-slate-400">
                      مجموع نمره فعلی:{' '}
                      <strong className="text-cyan-300">
                        {toPersianDigits(selectedAttempt.obtainedScore ?? 0)}
                      </strong>{' '}
                      از {toPersianDigits(exam.totalScore)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = attempts.find(
                        (a) => a.status === 'SUBMITTED' && a.id !== selectedAttemptId,
                      );
                      if (next) setSelectedAttemptId(next.id);
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-slate-800 px-3 py-2 text-xs"
                  >
                    نفر بعدی در انتظار <ChevronLeft className="h-4 w-4" />
                  </button>
                </div>

                {descriptiveAnswers.length === 0 ? (
                  <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-5 text-xs text-slate-400">
                    این آزمون سوال تشریحی ندارد و سوالات تستی به‌طور خودکار نمره‌دهی شده‌اند.
                  </div>
                ) : (
                  descriptiveAnswers.map((ans) => {
                    const draft = drafts[ans.id] || { score: '', feedback: '' };
                    const maxScore = Number(ans.question.score);
                    return (
                      <article
                        key={ans.id}
                        className="space-y-4 rounded-3xl border border-white/10 bg-slate-900/75 p-5"
                      >
                        <div className="flex justify-between gap-3 border-b border-white/10 pb-3">
                          <MathText content={ans.question.questionText} className="text-sm text-white" />
                          <span className="shrink-0 text-xs font-bold text-cyan-300">
                            بارم: {toPersianDigits(maxScore)}
                          </span>
                        </div>

                        <div className="rounded-2xl border border-white/10 bg-slate-950/70 p-4 text-sm">
                          {ans.descriptiveText ? (
                            <MathText content={ans.descriptiveText} />
                          ) : (
                            <span className="text-xs text-slate-500">پاسخی ثبت نشده است.</span>
                          )}
                          {ans.attachmentUrl && (
                            <a
                              href={ans.attachmentUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-3 inline-flex items-center gap-1 text-xs text-cyan-300"
                            >
                              <Paperclip className="h-3.5 w-3.5" /> مشاهده فایل پاسخنامه
                            </a>
                          )}
                        </div>

                        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                          <div className="md:col-span-3">
                            <input
                              placeholder={`نمره (۰ تا ${toPersianDigits(maxScore)})`}
                              value={draft.score}
                              onChange={(e) =>
                                setDrafts((p) => ({
                                  ...p,
                                  [ans.id]: { ...draft, score: e.target.value, saved: false },
                                }))
                              }
                              className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-center text-sm font-bold text-cyan-300"
                            />
                          </div>
                          <div className="md:col-span-6">
                            <input
                              placeholder="بازخورد استاد (اختیاری)"
                              value={draft.feedback}
                              onChange={(e) =>
                                setDrafts((p) => ({
                                  ...p,
                                  [ans.id]: { ...draft, feedback: e.target.value, saved: false },
                                }))
                              }
                              className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-xs text-white"
                            />
                          </div>
                          <div className="md:col-span-3">
                            <button
                              type="button"
                              onClick={() => {
                                const val = parseFloat(toEnglishDigits(draft.score));
                                if (!Number.isFinite(val) || val < 0 || val > maxScore) {
                                  setDrafts((p) => ({
                                    ...p,
                                    [ans.id]: { ...draft, error: 'نمره خارج از محدوده است' },
                                  }));
                                  return;
                                }
                                gradeMutation.mutate({
                                  answerId: ans.id,
                                  awardedScore: val,
                                  teacherFeedback: draft.feedback.trim() || undefined,
                                });
                              }}
                              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 py-2 text-xs font-bold text-white hover:bg-indigo-500"
                            >
                              <Save className="h-3.5 w-3.5" /> ثبت نمره
                            </button>
                          </div>
                        </div>

                        {draft.error && (
                          <p className="flex items-center gap-1 text-xs text-rose-300">
                            <AlertCircle className="h-3.5 w-3.5" /> {draft.error}
                          </p>
                        )}
                        {draft.saved && (
                          <p className="flex items-center gap-1 text-xs text-emerald-300">
                            <CheckCircle2 className="h-3.5 w-3.5" /> نمره ذخیره شد
                          </p>
                        )}
                      </article>
                    );
                  })
                )}
              </>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
