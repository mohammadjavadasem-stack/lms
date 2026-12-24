'use client';

import React, { useState, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useMutation } from '@tanstack/react-query';
import {
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  CheckCircle2,
  FileCheck2,
  AlignRight,
  ListChecks,
  Eye,
  EyeOff,
  Sigma,
  ArrowRight,
  AlertCircle,
  Loader2,
  Save,
} from 'lucide-react';
import { apiClient, toEnglishDigits, toPersianDigits } from '@/lib/api-client';
import { PanelNavbar } from '@/components/layout/PanelNavbar';
import { MathText } from '@/components/exam-builder/MathText';

type QuestionType = 'MULTIPLE_CHOICE' | 'DESCRIPTIVE';

interface OptionDraft {
  id: string;
  text: string;
}

interface QuestionDraft {
  localId: string;
  questionType: QuestionType;
  questionText: string;
  score: string;
  options: OptionDraft[];
  correctOptionId: string;
}

const MATH_SNIPPETS = [
  { label: 'کسر', latex: '$\\frac{a}{b}$' },
  { label: 'توان', latex: '$x^{2}$' },
  { label: 'رادیکال', latex: '$\\sqrt{x}$' },
  { label: 'انتگرال', latex: '$$\\int_{a}^{b} f(x)\\,dx$$' },
  { label: 'حد', latex: '$\\lim_{x \\to 0} f(x)$' },
  { label: 'سیگما', latex: '$\\sum_{i=1}^{n} x_i$' },
];

const OPTION_KEYS = ['a', 'b', 'c', 'd', 'e', 'f'];
const OPTION_FA_LABELS: Record<string, string> = {
  a: 'الف',
  b: 'ب',
  c: 'ج',
  d: 'د',
  e: 'هـ',
  f: 'و',
};

function createEmptyQuestion(type: QuestionType): QuestionDraft {
  return {
    localId: crypto.randomUUID(),
    questionType: type,
    questionText: '',
    score: type === 'MULTIPLE_CHOICE' ? '1' : '2.5',
    options:
      type === 'MULTIPLE_CHOICE'
        ? [
            { id: 'a', text: '' },
            { id: 'b', text: '' },
            { id: 'c', text: '' },
            { id: 'd', text: '' },
          ]
        : [],
    correctOptionId: 'a',
  };
}

export default function TeacherCreateExamPage() {
  const { id: classId } = useParams<{ id: string }>();
  const router = useRouter();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [durationMinutes, setDurationMinutes] = useState('45');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [shuffleQuestions, setShuffleQuestions] = useState(false);

  const [questions, setQuestions] = useState<QuestionDraft[]>([
    createEmptyQuestion('MULTIPLE_CHOICE'),
  ]);
  const [showPreview, setShowPreview] = useState(true);
  const [validationError, setValidationError] = useState<string | null>(null);
  const textareaRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});

  const totalScore = questions.reduce((sum, q) => {
    const val = parseFloat(toEnglishDigits(q.score));
    return sum + (Number.isFinite(val) && val > 0 ? val : 0);
  }, 0);

  const updateQuestion = (localId: string, updater: (q: QuestionDraft) => QuestionDraft) => {
    setQuestions((prev) => prev.map((q) => (q.localId === localId ? updater(q) : q)));
  };

  const moveQuestion = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= questions.length) return;
    setQuestions((prev) => {
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const insertSnippet = (localId: string, latex: string) => {
    const el = textareaRefs.current[localId];
    if (!el) {
      updateQuestion(localId, (q) => ({ ...q, questionText: `${q.questionText} ${latex}`.trim() }));
      return;
    }
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? el.value.length;
    const nextValue = el.value.slice(0, start) + latex + el.value.slice(end);
    updateQuestion(localId, (q) => ({ ...q, questionText: nextValue }));
    requestAnimationFrame(() => {
      el.focus();
      const cursor = start + latex.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const createExamMutation = useMutation({
    mutationFn: async (payload: any) =>
      (await apiClient.post(`/teacher/classes/${classId}/exams`, payload)).data.data,
    onSuccess: () => router.push(`/teacher/classes/${classId}/exams`),
    onError: (err: any) =>
      setValidationError(err.response?.data?.message || 'خطا در ذخیره آزمون'),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    const duration = parseInt(toEnglishDigits(durationMinutes), 10);
    if (!title.trim()) return setValidationError('عنوان آزمون الزامی است');
    if (!Number.isFinite(duration) || duration <= 0) return setValidationError('مدت زمان نامعتبر است');
    if (!startsAt || !endsAt || new Date(endsAt) <= new Date(startsAt)) {
      return setValidationError('زمان پایان باید بعد از زمان شروع باشد');
    }
    if (questions.length === 0) return setValidationError('حداقل یک سوال اضافه کنید');

    const formattedQuestions = [];
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      const scoreNum = parseFloat(toEnglishDigits(q.score));
      if (!q.questionText.trim()) {
        return setValidationError(`صورت سوال شماره ${toPersianDigits(i + 1)} خالی است`);
      }
      if (!Number.isFinite(scoreNum) || scoreNum <= 0) {
        return setValidationError(`بارم سوال شماره ${toPersianDigits(i + 1)} نامعتبر است`);
      }
      if (q.questionType === 'MULTIPLE_CHOICE') {
        const filled = q.options.filter((o) => o.text.trim().length > 0);
        if (filled.length < 2 || !filled.some((o) => o.id === q.correctOptionId)) {
          return setValidationError(`گزینه‌های سوال شماره ${toPersianDigits(i + 1)} کامل نیست`);
        }
        formattedQuestions.push({
          questionType: 'MULTIPLE_CHOICE',
          questionText: q.questionText.trim(),
          optionsJson: filled.map((o) => ({ id: o.id, text: o.text.trim() })),
          correctOptionId: q.correctOptionId,
          score: scoreNum,
        });
      } else {
        formattedQuestions.push({
          questionType: 'DESCRIPTIVE',
          questionText: q.questionText.trim(),
          score: scoreNum,
        });
      }
    }

    createExamMutation.mutate({
      title: title.trim(),
      description: description.trim() || undefined,
      durationMinutes: duration,
      startsAt: new Date(startsAt).toISOString(),
      endsAt: new Date(endsAt).toISOString(),
      shuffleQuestions,
      questions: formattedQuestions,
    });
  };

  return (
    <div dir="rtl" className="min-h-screen bg-slate-950 text-slate-100">
      <PanelNavbar role="TEACHER" />

      <form onSubmit={handleSubmit} className="mx-auto max-w-5xl space-y-6 px-4 py-7 sm:px-8">
        <header className="flex flex-col justify-between gap-4 rounded-3xl border border-white/10 bg-slate-900/90 p-5 sm:flex-row sm:items-center">
          <div>
            <Link
              href={`/teacher/classes/${classId}/exams`}
              className="mb-1 inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white"
            >
              <ArrowRight className="h-3.5 w-3.5" />
              بازگشت به لیست آزمون‌ها
            </Link>
            <h1 className="flex items-center gap-2 text-lg font-bold text-white">
              <FileCheck2 className="h-5 w-5 text-indigo-400" />
              طراحی آزمون جدید (KaTeX)
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="rounded-xl border border-white/10 bg-slate-950 px-3 py-2 text-xs">
              بارم کل:{' '}
              <strong className="text-cyan-300">
                {toPersianDigits(Number(totalScore.toFixed(2)))}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => setShowPreview((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-800 px-3 py-2 text-xs"
            >
              {showPreview ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              پیش‌نمایش
            </button>
            <button
              type="submit"
              disabled={createExamMutation.isPending}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {createExamMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              انتشار آزمون
            </button>
          </div>
        </header>

        {validationError && (
          <div className="flex items-center gap-2 rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 text-xs text-rose-200">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{validationError}</span>
          </div>
        )}

        <section className="grid grid-cols-1 gap-4 rounded-3xl border border-white/10 bg-slate-900/75 p-6 md:grid-cols-2">
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs text-slate-300">عنوان آزمون *</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثلاً: آزمون میان‌ترم حد و پیوستگی"
              className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-2.5 text-sm text-white outline-none focus:border-indigo-400"
            />
          </div>
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs text-slate-300">توضیحات</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-2 text-xs text-white outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-300">زمان شروع *</label>
            <input
              type="datetime-local"
              dir="ltr"
              value={startsAt}
              onChange={(e) => setStartsAt(e.target.value)}
              className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-2.5 text-xs text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-300">زمان پایان *</label>
            <input
              type="datetime-local"
              dir="ltr"
              value={endsAt}
              onChange={(e) => setEndsAt(e.target.value)}
              className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-2.5 text-xs text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-300">مدت پاسخگویی (دقیقه) *</label>
            <input
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(e.target.value)}
              className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-2.5 text-sm text-white"
            />
          </div>
          <div className="flex items-end">
            <label className="flex w-full cursor-pointer items-center gap-2 rounded-2xl border border-white/10 bg-slate-950/50 px-4 py-3 text-xs">
              <input
                type="checkbox"
                checked={shuffleQuestions}
                onChange={(e) => setShuffleQuestions(e.target.checked)}
                className="h-4 w-4 accent-indigo-500"
              />
              تصادفی‌سازی ترتیب سوالات
            </label>
          </div>
        </section>

        <section className="space-y-4">
          {questions.map((q, index) => (
            <article
              key={q.localId}
              className="rounded-3xl border border-white/10 bg-slate-900/75 p-5"
            >
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600/25 text-xs font-bold text-indigo-300">
                    {toPersianDigits(index + 1)}
                  </span>
                  <div className="flex rounded-xl border border-white/10 bg-slate-950 p-1 text-xs">
                    <button
                      type="button"
                      onClick={() =>
                        updateQuestion(q.localId, (p) => ({
                          ...p,
                          questionType: 'MULTIPLE_CHOICE',
                          options:
                            p.options.length >= 2
                              ? p.options
                              : [
                                  { id: 'a', text: '' },
                                  { id: 'b', text: '' },
                                  { id: 'c', text: '' },
                                  { id: 'd', text: '' },
                                ],
                        }))
                      }
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 ${
                        q.questionType === 'MULTIPLE_CHOICE' ? 'bg-indigo-600 text-white' : 'text-slate-400'
                      }`}
                    >
                      <ListChecks className="h-3.5 w-3.5" /> تستی
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateQuestion(q.localId, (p) => ({ ...p, questionType: 'DESCRIPTIVE' }))
                      }
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 ${
                        q.questionType === 'DESCRIPTIVE' ? 'bg-cyan-600 text-white' : 'text-slate-400'
                      }`}
                    >
                      <AlignRight className="h-3.5 w-3.5" /> تشریحی
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-slate-950 px-2.5 py-1 text-xs">
                    <span className="text-slate-400">بارم:</span>
                    <input
                      value={q.score}
                      onChange={(e) =>
                        updateQuestion(q.localId, (p) => ({ ...p, score: e.target.value }))
                      }
                      className="w-12 bg-transparent text-center font-bold text-cyan-300 outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => moveQuestion(index, -1)}
                    className="rounded-lg border border-white/10 p-1.5 disabled:opacity-30"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={index === questions.length - 1}
                    onClick={() => moveQuestion(index, 1)}
                    className="rounded-lg border border-white/10 p-1.5 disabled:opacity-30"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setQuestions((prev) => prev.filter((item) => item.localId !== q.localId))
                    }
                    className="rounded-lg border border-rose-500/25 bg-rose-500/10 p-1.5 text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                  <Sigma className="h-3.5 w-3.5 text-cyan-400" />
                  درج سریع:
                </span>
                {MATH_SNIPPETS.map((sn) => (
                  <button
                    key={sn.label}
                    type="button"
                    onClick={() => insertSnippet(q.localId, sn.latex)}
                    className="rounded-lg border border-white/10 bg-slate-950 px-2 py-1 text-[11px] text-slate-300 hover:border-cyan-400/50"
                  >
                    {sn.label}
                  </button>
                ))}
              </div>

              <div className={`grid gap-3 ${showPreview ? 'lg:grid-cols-2' : 'grid-cols-1'}`}>
                <textarea
                  ref={(el) => {
                    textareaRefs.current[q.localId] = el;
                  }}
                  rows={3}
                  placeholder="صورت سوال... (برای فرمول ریاضی از $...$ استفاده کنید)"
                  value={q.questionText}
                  onChange={(e) =>
                    updateQuestion(q.localId, (p) => ({ ...p, questionText: e.target.value }))
                  }
                  className="w-full rounded-2xl border border-white/10 bg-slate-950/75 p-3 text-sm text-white outline-none focus:border-indigo-400"
                />
                {showPreview && (
                  <div className="rounded-2xl border border-cyan-500/20 bg-slate-950/50 p-3">
                    <p className="mb-1 text-[10px] text-cyan-300">پیش‌نمایش KaTeX:</p>
                    <MathText content={q.questionText || '...'} className="text-sm text-slate-100" />
                  </div>
                )}
              </div>

              {q.questionType === 'MULTIPLE_CHOICE' && (
                <div className="mt-4 grid grid-cols-1 gap-2.5 border-t border-white/10 pt-4 md:grid-cols-2">
                  {q.options.map((opt) => {
                    const isCorrect = q.correctOptionId === opt.id;
                    return (
                      <div
                        key={opt.id}
                        className={`rounded-2xl border p-2.5 ${
                          isCorrect
                            ? 'border-emerald-400/50 bg-emerald-500/10'
                            : 'border-white/10 bg-slate-950/60'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              updateQuestion(q.localId, (p) => ({ ...p, correctOptionId: opt.id }))
                            }
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-xs font-bold ${
                              isCorrect
                                ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                                : 'border-white/15 bg-slate-900 text-slate-400'
                            }`}
                          >
                            {isCorrect ? <CheckCircle2 className="h-4 w-4" /> : OPTION_FA_LABELS[opt.id]}
                          </button>
                          <input
                            placeholder={`گزینه ${OPTION_FA_LABELS[opt.id]}`}
                            value={opt.text}
                            onChange={(e) =>
                              updateQuestion(q.localId, (p) => ({
                                ...p,
                                options: p.options.map((o) =>
                                  o.id === opt.id ? { ...o, text: e.target.value } : o,
                                ),
                              }))
                            }
                            className="flex-1 bg-transparent text-xs text-white outline-none"
                          />
                        </div>
                        {showPreview && opt.text.includes('$') && (
                          <div className="mt-1.5 pr-9 text-xs text-cyan-100">
                            <MathText content={opt.text} />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </article>
          ))}

          <div className="flex justify-center gap-3">
            <button
              type="button"
              onClick={() =>
                setQuestions((prev) => [...prev, createEmptyQuestion('MULTIPLE_CHOICE')])
              }
              className="inline-flex items-center gap-2 rounded-2xl border border-indigo-400/35 bg-indigo-500/15 px-5 py-2.5 text-xs font-semibold text-indigo-200"
            >
              <Plus className="h-4 w-4" /> افزودن سوال تستی
            </button>
            <button
              type="button"
              onClick={() => setQuestions((prev) => [...prev, createEmptyQuestion('DESCRIPTIVE')])}
              className="inline-flex items-center gap-2 rounded-2xl border border-cyan-400/35 bg-cyan-500/15 px-5 py-2.5 text-xs font-semibold text-cyan-200"
            >
              <Plus className="h-4 w-4" /> افزودن سوال تشریحی
            </button>
          </div>
        </section>
      </form>
    </div>
  );
}
