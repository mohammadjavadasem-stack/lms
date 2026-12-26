'use client';

import React, { Suspense } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  Award,
  CheckCircle2,
  XCircle,
  Clock,
  MessageSquareQuote,
  ArrowRight,
  Loader2,
  Info,
} from 'lucide-react';
import { apiClient, toPersianDigits } from '@/lib/api-client';
import { PanelNavbar } from '@/components/layout/PanelNavbar';
import { MathText } from '@/components/exam-builder/MathText';

const OPTION_FA_LABELS: Record<string, string> = {
  a: 'الف',
  b: 'ب',
  c: 'ج',
  d: 'د',
  e: 'هـ',
  f: 'و',
};

function ExamResultContent() {
  const { examId } = useParams<{ examId: string }>();
  const searchParams = useSearchParams();
  const wasAuto = searchParams.get('auto') === '1';

  const { data: result, isLoading } = useQuery<any>({
    queryKey: ['student-exam-result', examId],
    queryFn: async () => (await apiClient.get(`/student/exams/${examId}/result`)).data.data,
    enabled: Boolean(examId),
  });

  if (isLoading || !result) {
    return (
      <div className="flex h-80 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-400" />
      </div>
    );
  }

  const totalScore = Number(result.exam.totalScore || 1);
  const obtained = Number(result.obtainedScore || 0);
  const pct = Math.min(100, Math.round((obtained / totalScore) * 100));
  const sortedAnswers = [...(result.answers || [])].sort(
    (a, b) => a.question.orderIndex - b.question.orderIndex,
  );

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-8">
      <Link
        href={
          result.exam?.classId
            ? `/student/my-classes/${result.exam.classId}`
            : '/student/my-classes'
        }
        className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-900/70 px-3 py-1.5 text-xs font-semibold text-slate-300 transition hover:text-white"
      >
        <ArrowRight className="h-4 w-4" /> بازگشت به کلاس
      </Link>

      {wasAuto && (
        <div className="flex items-center gap-2 rounded-2xl border border-cyan-400/35 bg-cyan-500/10 p-3.5 text-xs text-cyan-200">
          <Info className="h-4 w-4 shrink-0" />
          زمان آزمون به پایان رسید و پاسخ‌های شما به‌صورت خودکار ثبت شد.
        </div>
      )}

      <section className="rounded-3xl border border-white/10 bg-gradient-to-l from-indigo-950/75 via-slate-900 to-slate-900 p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <span className="inline-flex items-center gap-1 text-xs">
              {result.status === 'GRADED' ? (
                <span className="text-emerald-300">تصحیح نهایی تکمیل شده</span>
              ) : (
                <span className="text-amber-300">نمره موقت (در انتظار تصحیح تشریحی)</span>
              )}
            </span>
            <h1 className="mt-1 text-xl font-bold text-white">{result.exam.title}</h1>
          </div>

          <div className="flex items-center gap-3 rounded-2xl border border-indigo-400/30 bg-slate-950/70 px-5 py-3">
            <Award className="h-9 w-9 text-cyan-400" />
            <div>
              <p className="text-[11px] text-slate-400">نمره کسب‌شده</p>
              <p className="text-2xl font-extrabold text-white">
                {toPersianDigits(obtained)}{' '}
                <span className="text-xs font-normal text-slate-400">
                  از {toPersianDigits(totalScore)}
                </span>
              </p>
            </div>
          </div>
        </div>

        <div className="mt-5">
          <div className="mb-1 flex justify-between text-xs text-slate-400">
            <span>درصد</span>
            <strong className="text-cyan-300">{toPersianDigits(pct)}٪</strong>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
            <div className="h-full rounded-full bg-indigo-500" style={{ width: `${pct}%` }} />
          </div>
        </div>
      </section>

      <section className="space-y-4">
        {sortedAnswers.map((ans) => {
          const q = ans.question;
          const isMcq = q.questionType === 'MULTIPLE_CHOICE';
          return (
            <article key={ans.id} className="rounded-3xl border border-white/10 bg-slate-900/75 p-5">
              <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2.5 text-xs">
                <span className="font-bold text-slate-200">
                  سوال {toPersianDigits(q.orderIndex)}
                </span>
                {ans.awardedScore === null ? (
                  <span className="inline-flex items-center gap-1 text-amber-300">
                    <Clock className="h-3.5 w-3.5" /> در انتظار تصحیح
                  </span>
                ) : (
                  <span className="font-bold text-cyan-300">
                    {toPersianDigits(ans.awardedScore)} / {toPersianDigits(q.score)}
                  </span>
                )}
              </div>

              <MathText content={q.questionText} className="mb-4 text-sm text-white" />

              {isMcq ? (
                <div className="space-y-2">
                  {(q.optionsJson || []).map((opt: any) => {
                    const isCorrect = opt.id === q.correctOptionId;
                    const isChosen = opt.id === ans.selectedOptionId;
                    return (
                      <div
                        key={opt.id}
                        className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs ${
                          isCorrect
                            ? 'border-emerald-500/45 bg-emerald-500/10 text-emerald-100'
                            : isChosen
                              ? 'border-rose-500/45 bg-rose-500/10 text-rose-100'
                              : 'border-white/5 bg-slate-950/40 text-slate-400'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <strong>{OPTION_FA_LABELS[opt.id] || opt.id})</strong>
                          <MathText content={opt.text} />
                        </div>
                        {isCorrect && <CheckCircle2 className="h-4 w-4 text-emerald-400" />}
                        {isChosen && !isCorrect && <XCircle className="h-4 w-4 text-rose-400" />}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-2.5 text-xs">
                  <div className="rounded-2xl border border-white/10 bg-slate-950/60 p-3.5">
                    <MathText content={ans.descriptiveText || 'پاسخی ثبت نشده است.'} />
                  </div>
                  {ans.teacherFeedback && (
                    <div className="flex items-start gap-2 rounded-2xl border border-indigo-400/30 bg-indigo-500/10 p-3.5 text-indigo-100">
                      <MessageSquareQuote className="mt-0.5 h-4 w-4 shrink-0 text-indigo-300" />
                      <span>بازخورد استاد: {ans.teacherFeedback}</span>
                    </div>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </section>
    </div>
  );
}

export default function StudentExamResultPage() {
  return (
    <div dir="rtl" className="min-h-screen bg-slate-950 text-slate-100">
      <PanelNavbar role="STUDENT" />
      <Suspense
        fallback={
          <div className="flex h-80 items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-indigo-400" />
          </div>
        }
      >
        <ExamResultContent />
      </Suspense>
    </div>
  );
}
