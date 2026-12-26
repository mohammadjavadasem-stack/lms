'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  Radio,
  Video,
  FileText,
  FileCheck2,
  Lock,
  Loader2,
  BookOpen,
  GraduationCap,
  ChevronLeft,
  Calendar,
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
            کلاس‌های من
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            برای مشاهده لیست جلسات برگزارشده، ویدیوها، فایل‌ها و جزوات هر کلاس، روی نام کلاس کلیک کنید.
          </p>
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
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {classes.map((cls) => {
              const hasLive = (cls.liveSessions?.length || 0) > 0;
              const sessionsCount = cls.sessions?.length || 0;
              const recordingsCount = cls.recordings?.length || 0;
              const filesCount = cls.files?.length || 0;
              const examsCount = cls.exams?.length || 0;

              return (
                <article
                  key={cls.enrollmentId}
                  className="card-3d flex flex-col justify-between gap-4 rounded-3xl border border-white/10 bg-slate-900/75 p-5"
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      {cls.teacherAvatarUrl ? (
                        <img
                          src={cls.teacherAvatarUrl}
                          alt={cls.teacherName}
                          className="h-16 w-16 shrink-0 rounded-2xl border border-white/15 object-cover shadow-md"
                        />
                      ) : (
                        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-300">
                          <GraduationCap className="h-8 w-8" />
                        </div>
                      )}

                      <div className="flex flex-col items-end gap-1.5">
                        <span className="rounded-lg bg-indigo-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-300">
                          {cls.subject?.title}
                        </span>
                        {hasLive ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-2.5 py-0.5 text-[10px] font-bold text-rose-300">
                            <Radio className="h-3 w-3 animate-pulse" />
                            در حال برگزاری
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] text-emerald-300">
                            <Lock className="h-3 w-3" /> قفل‌شده
                          </span>
                        )}
                      </div>
                    </div>

                    <div>
                      <Link
                        href={`/student/my-classes/${cls.classId}`}
                        className="block text-base font-extrabold text-white transition hover:text-indigo-300"
                      >
                        {cls.title}
                      </Link>
                      <p className="mt-1 text-xs font-medium text-cyan-300">
                        استاد {cls.teacherName}
                      </p>
                      {cls.description && (
                        <p className="mt-2 line-clamp-2 text-xs leading-5 text-slate-400">
                          {cls.description}
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-300">
                      <span className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-950/50 px-2.5 py-1.5">
                        <Calendar className="h-3.5 w-3.5 text-indigo-400" />
                        {toPersianDigits(sessionsCount)} جلسه
                      </span>
                      <span className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-950/50 px-2.5 py-1.5">
                        <Video className="h-3.5 w-3.5 text-cyan-400" />
                        {toPersianDigits(recordingsCount)} ویدیو
                      </span>
                      <span className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-950/50 px-2.5 py-1.5">
                        <FileText className="h-3.5 w-3.5 text-emerald-400" />
                        {toPersianDigits(filesCount)} جزوه
                      </span>
                      <span className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-950/50 px-2.5 py-1.5">
                        <FileCheck2 className="h-3.5 w-3.5 text-amber-400" />
                        {toPersianDigits(examsCount)} آزمون
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 border-t border-white/10 pt-3.5">
                    <Link
                      href={`/student/my-classes/${cls.classId}`}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-indigo-500"
                    >
                      مشاهده جلسات و جزوات
                      <ChevronLeft className="h-4 w-4" />
                    </Link>

                    {hasLive && (
                      <Link
                        href={`/student/live/${cls.liveSessions[0].id}`}
                        className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-rose-600 px-3 py-2.5 text-xs font-bold text-white hover:bg-rose-500"
                        title="ورود به کلاس زنده"
                      >
                        <Radio className="h-3.5 w-3.5 animate-pulse" />
                        زنده
                      </Link>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
