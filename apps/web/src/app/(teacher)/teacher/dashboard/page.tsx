'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, Users, Video, FileCheck2, ArrowLeft, Loader2 } from 'lucide-react';
import { apiClient, toPersianDigits } from '@/lib/api-client';
import { PanelNavbar } from '@/components/layout/PanelNavbar';
import { useAuthStore } from '@/stores/auth.store';

export default function TeacherDashboardPage() {
  const user = useAuthStore((s) => s.user);
  const { data: classes = [], isLoading } = useQuery<any[]>({
    queryKey: ['teacher-classes'],
    queryFn: async () => (await apiClient.get('/teacher/classes')).data.data,
  });

  const totalStudents = classes.reduce((s, c) => s + (c.studentsCount || 0), 0);
  const totalRecordings = classes.reduce((s, c) => s + (c.recordingsCount || 0), 0);
  const totalExams = classes.reduce((s, c) => s + (c.examsCount || 0), 0);

  return (
    <div dir="rtl" className="min-h-screen bg-slate-950 text-slate-100">
      <PanelNavbar role="TEACHER" />

      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-8">
        <header className="flex flex-col justify-between gap-4 rounded-3xl border border-white/10 bg-gradient-to-l from-indigo-950/75 via-slate-900 to-slate-900 p-6 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-xl font-bold text-white sm:text-2xl">
              خوش آمدید، استاد {user?.fullName || ''}
            </h1>
            <p className="mt-1 text-xs text-slate-400">
              کلاس زنده برگزار کنید، ویدیوهای ضبط‌شده را مدیریت کنید و آزمون آنلاین بسازید.
            </p>
          </div>
          <Link
            href="/teacher/classes"
            className="inline-flex items-center gap-2 rounded-2xl bg-indigo-600 px-5 py-3 text-xs font-bold text-white hover:bg-indigo-500"
          >
            مدیریت کلاس‌ها و شروع جلسه
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </header>

        {isLoading ? (
          <div className="flex h-48 items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-indigo-400" />
          </div>
        ) : (
          <>
            <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {[
                { label: 'کلاس‌های فعال', val: classes.length, icon: BookOpen, color: 'text-indigo-400' },
                { label: 'کل دانش‌آموزان شما', val: totalStudents, icon: Users, color: 'text-cyan-400' },
                { label: 'ویدیوهای ضبط‌شده', val: totalRecordings, icon: Video, color: 'text-emerald-400' },
                { label: 'آزمون‌های ساخته‌شده', val: totalExams, icon: FileCheck2, color: 'text-amber-400' },
              ].map((stat) => {
                const Icon = stat.icon;
                return (
                  <div key={stat.label} className="rounded-3xl border border-white/10 bg-slate-900/75 p-5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-slate-400">{stat.label}</span>
                      <Icon className={`h-5 w-5 ${stat.color}`} />
                    </div>
                    <p className="mt-3 text-3xl font-extrabold text-white">
                      {toPersianDigits(stat.val)}
                    </p>
                  </div>
                );
              })}
            </section>

            <section className="rounded-3xl border border-white/10 bg-slate-900/70 p-6">
              <h2 className="mb-4 text-sm font-bold text-white">دسترسی سریع به کلاس‌های شما</h2>
              {classes.length === 0 ? (
                <p className="text-xs text-slate-400">
                  هنوز کلاسی نساخته‌اید. از بخش «کلاس‌های من» اولین کلاس خود را ایجاد کنید.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {classes.map((cls) => (
                    <div
                      key={cls.id}
                      className="flex flex-col justify-between gap-4 rounded-2xl border border-white/10 bg-slate-950/60 p-4"
                    >
                      <div>
                        <span className="rounded-lg bg-indigo-500/15 px-2.5 py-0.5 text-[11px] text-indigo-300">
                          {cls.subject?.title}
                        </span>
                        <h3 className="mt-2 text-base font-bold text-white">{cls.title}</h3>
                        <p className="mt-1 text-xs text-slate-400">
                          {toPersianDigits(cls.studentsCount)} دانش‌آموز •{' '}
                          {toPersianDigits(cls.recordingsCount)} ویدیو •{' '}
                          {toPersianDigits(cls.examsCount)} آزمون
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2 text-xs">
                        <Link
                          href={`/teacher/classes/${cls.id}/recordings`}
                          className="rounded-xl border border-white/10 bg-slate-800 px-3 py-1.5 hover:bg-slate-700"
                        >
                          ویدیوها و جزوات
                        </Link>
                        <Link
                          href={`/teacher/classes/${cls.id}/exams`}
                          className="rounded-xl border border-white/10 bg-slate-800 px-3 py-1.5 hover:bg-slate-700"
                        >
                          آزمون‌ها
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
