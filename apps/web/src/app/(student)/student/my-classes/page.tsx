'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  Radio,
  Play,
  FileCheck2,
  Lock,
  Clock,
  Award,
  Loader2,
  BookOpen,
} from 'lucide-react';
import { apiClient, toPersianDigits } from '@/lib/api-client';
import { PanelNavbar } from '@/components/layout/PanelNavbar';

export default function StudentMyClassesPage() {
  const { data: classes = [], isLoading } = useQuery<any[]>({
    queryKey: ['student-my-classes'],
    queryFn: async () => (await apiClient.get('/student/my-classes')).data.data,
    refetchInterval: 20000,
  });

  return (
    <div dir="rtl" className="min-h-screen bg-slate-950 text-slate-100">
      <PanelNavbar role="STUDENT" />

      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-8">
        <header className="rounded-3xl border border-white/10 bg-slate-900/80 p-6">
          <h1 className="flex items-center gap-2 text-xl font-bold text-white">
            <BookOpen className="h-5 w-5 text-indigo-400" />
            کلاس‌های من، ویدیوهای ضبط‌شده و آزمون‌ها
          </h1>
        </header>

        {isLoading ? (
          <div className="flex h-60 items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-indigo-400" />
          </div>
        ) : classes.length === 0 ? (
          <div className="rounded-3xl border border-white/10 bg-slate-900/60 py-16 text-center">
            <p className="text-sm text-slate-300">هنوز در هیچ کلاسی ثبت‌نام نکرده‌اید.</p>
            <Link
              href="/student/explore"
              className="mt-4 inline-block rounded-2xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white"
            >
              رفتن به کاتالوگ انتخاب معلم
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            {classes.map((cls) => (
              <section
                key={cls.enrollmentId}
                className="space-y-5 rounded-3xl border border-white/10 bg-slate-900/75 p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-indigo-500/15 px-2.5 py-0.5 text-xs text-indigo-300">
                        {cls.subject?.title}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300">
                        <Lock className="h-3 w-3" /> انتخاب قفل‌شده
                      </span>
                    </div>
                    <h2 className="mt-2 text-lg font-bold text-white">{cls.title}</h2>
                    <p className="text-xs text-cyan-300">استاد {cls.teacherName}</p>
                  </div>

                  {cls.liveSessions?.length > 0 && (
                    <Link
                      href={`/student/live/${cls.liveSessions[0].id}`}
                      className="inline-flex items-center gap-2 rounded-2xl bg-rose-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-rose-500"
                    >
                      <Radio className="h-4 w-4 animate-pulse" />
                      ورود به کلاس زنده
                    </Link>
                  )}
                </div>

                {/* ویدیوهای ضبط‌شده */}
                <div>
                  <h3 className="mb-3 text-xs font-bold text-slate-300">
                    ویدیوهای ضبط‌شده و جزوات ({toPersianDigits(cls.recordings?.length || 0)})
                  </h3>
                  {!cls.recordings?.length ? (
                    <p className="text-xs text-slate-500">هنوز ویدیویی منتشر نشده است.</p>
                  ) : (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {cls.recordings.map((rec: any) => (
                        <Link
                          key={rec.id}
                          href={`/student/watch/${rec.id}`}
                          className="group flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-slate-950/60 p-3.5 transition hover:border-indigo-400/50"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-white group-hover:text-indigo-300">
                              {rec.title}
                            </p>
                            <p className="mt-1 flex items-center gap-1 text-[10px] text-slate-400">
                              <Clock className="h-3 w-3" />
                              {toPersianDigits(Math.max(1, Math.ceil((rec.durationSeconds || 60) / 60)))} دقیقه
                            </p>
                          </div>
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600/20 text-indigo-300 group-hover:bg-indigo-600 group-hover:text-white">
                            <Play className="h-4 w-4" />
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>

                {/* آزمون‌های کلاس */}
                <div className="border-t border-white/10 pt-4">
                  <h3 className="mb-3 text-xs font-bold text-slate-300">
                    آزمون‌های کلاس ({toPersianDigits(cls.exams?.length || 0)})
                  </h3>
                  {!cls.exams?.length ? (
                    <p className="text-xs text-slate-500">آزمونی ثبت نشده است.</p>
                  ) : (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {cls.exams.map((ex: any) => {
                        const finished =
                          ex.attempt?.status === 'SUBMITTED' || ex.attempt?.status === 'GRADED';
                        return (
                          <div
                            key={ex.id}
                            className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-slate-950/60 p-3.5"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-xs font-bold text-white">{ex.title}</p>
                              <p className="mt-1 text-[10px] text-slate-400">
                                {toPersianDigits(ex.durationMinutes)} دقیقه • بارم کل{' '}
                                {toPersianDigits(ex.totalScore)}
                              </p>
                            </div>
                            {finished ? (
                              <Link
                                href={`/student/exams/${ex.id}/result`}
                                className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300"
                              >
                                <Award className="h-3.5 w-3.5" />
                                کارنامه ({toPersianDigits(ex.attempt.obtainedScore ?? 0)})
                              </Link>
                            ) : (
                              <Link
                                href={`/student/exams/${ex.id}`}
                                className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
                              >
                                <FileCheck2 className="h-3.5 w-3.5" />
                                شرکت در آزمون
                              </Link>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
