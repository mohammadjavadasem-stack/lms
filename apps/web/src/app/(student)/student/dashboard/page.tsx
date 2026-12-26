'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  BookOpen,
  Radio,
  Bell,
  Compass,
  Video,
  FileCheck2,
  Check,
  Loader2,
} from 'lucide-react';
import { apiClient, toPersianDigits } from '@/lib/api-client';
import { PanelNavbar } from '@/components/layout/PanelNavbar';
import { useAuthStore } from '@/stores/auth.store';

export default function StudentDashboardPage() {
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();

  const { data: myClasses = [], isLoading } = useQuery<any[]>({
    queryKey: ['student-my-classes'],
    queryFn: async () => (await apiClient.get('/student/my-classes')).data.data,
  });

  const { data: notifications = [] } = useQuery<any[]>({
    queryKey: ['student-notifications'],
    queryFn: async () => (await apiClient.get('/student/notifications')).data.data,
  });

  const markReadMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiClient.patch(`/student/notifications/${id}/read`);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['student-notifications'] }),
  });

  const activeLiveSessions = myClasses.flatMap((c) =>
    (c.liveSessions || []).map((s: any) => ({ ...s, classTitle: c.title, teacherName: c.teacherName })),
  );

  return (
    <div dir="rtl" className="min-h-screen bg-slate-950 text-slate-100">
      <PanelNavbar role="STUDENT" />

      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-8">
        <header className="flex flex-col justify-between gap-4 rounded-3xl border border-white/10 bg-gradient-to-l from-indigo-950/75 via-slate-900 to-slate-900 p-6 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-xl font-bold text-white sm:text-2xl">
              سلام {user?.fullName || 'دانش‌آموز عزیز'}
            </h1>
            <p className="mt-1 text-xs text-slate-400">
              به کلاس‌های زنده بپیوندید، ویدیوهای ضبط‌شده را مرور کنید و در آزمون‌ها شرکت نمایید.
            </p>
          </div>
          <Link
            href="/student/explore"
            className="inline-flex items-center gap-2 rounded-2xl bg-indigo-600 px-5 py-3 text-xs font-bold text-white hover:bg-indigo-500"
          >
            <Compass className="h-4 w-4" />
            مشاهده کاتالوگ و انتخاب معلم
          </Link>
        </header>

        {/* بنر جلسات زنده در حال برگزاری */}
        {activeLiveSessions.length > 0 && (
          <section className="space-y-3">
            {activeLiveSessions.map((session) => (
              <div
                key={session.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-rose-500/40 bg-rose-500/10 p-5"
              >
                <div className="flex items-center gap-3">
                  <Radio className="h-6 w-6 animate-pulse text-rose-400" />
                  <div>
                    <p className="text-sm font-bold text-white">
                      کلاس زنده در حال برگزاری: {session.title}
                    </p>
                    <p className="text-xs text-rose-200">
                      {session.classTitle} — استاد {session.teacherName}
                    </p>
                  </div>
                </div>
                <Link
                  href={`/student/live/${session.id}`}
                  className="rounded-2xl bg-rose-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-rose-500"
                >
                  ورود به کلاس زنده
                </Link>
              </div>
            ))}
          </section>
        )}

        {isLoading ? (
          <div className="flex h-48 items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-indigo-400" />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* خلاصه کلاس‌های انتخاب‌شده */}
            <section className="space-y-4 rounded-3xl border border-white/10 bg-slate-900/75 p-6 lg:col-span-7">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                  <BookOpen className="h-4 w-4 text-indigo-400" />
                  کلاس‌های قفل‌شده من ({toPersianDigits(myClasses.length)})
                </h2>
                <Link href="/student/my-classes" className="text-xs text-cyan-300 hover:underline">
                  مشاهده همه ←
                </Link>
              </div>

              {myClasses.length === 0 ? (
                <div className="rounded-2xl border border-white/5 bg-slate-950/60 p-6 text-center text-xs text-slate-400">
                  هنوز کلاسی انتخاب نکرده‌اید. از کاتالوگ بالا درس و استاد خود را انتخاب کنید.
                </div>
              ) : (
                <div className="space-y-3">
                  {myClasses.map((cls) => (
                    <Link
                      key={cls.enrollmentId}
                      href={`/student/my-classes/${cls.classId}`}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-slate-950/60 p-4 transition hover:border-indigo-400/50 hover:bg-slate-900/80"
                    >
                      <div>
                        <p className="text-sm font-bold text-white">{cls.title}</p>
                        <p className="mt-0.5 text-xs text-cyan-300">
                          {cls.subject?.title} • استاد {cls.teacherName}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 text-[11px] text-slate-400">
                        <span className="flex items-center gap-1">
                          <Video className="h-3.5 w-3.5" />
                          {toPersianDigits(cls.recordings?.length || 0)} ویدیو
                        </span>
                        <span className="flex items-center gap-1">
                          <FileCheck2 className="h-3.5 w-3.5" />
                          {toPersianDigits(cls.exams?.length || 0)} آزمون
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </section>

            {/* اعلان‌های دریافتی از اساتید */}
            <section className="space-y-4 rounded-3xl border border-white/10 bg-slate-900/75 p-6 lg:col-span-5">
              <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                <Bell className="h-4 w-4 text-amber-400" />
                اعلان‌ها و پیام‌های اساتید
              </h2>

              {notifications.length === 0 ? (
                <p className="text-xs text-slate-500">اعلان جدیدی وجود ندارد.</p>
              ) : (
                <div className="max-h-80 space-y-2.5 overflow-y-auto">
                  {notifications.map((n) => (
                    <div
                      key={n.id}
                      className={`rounded-2xl border p-3.5 text-xs ${
                        n.isRead
                          ? 'border-white/5 bg-slate-950/40 text-slate-400'
                          : 'border-indigo-400/35 bg-indigo-500/10 text-slate-100'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-bold text-white">{n.title}</p>
                        {!n.isRead && (
                          <button
                            type="button"
                            onClick={() => markReadMutation.mutate(n.id)}
                            title="علامت به عنوان خوانده‌شده"
                            className="rounded-lg bg-white/10 p-1 text-emerald-300"
                          >
                            <Check className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                      <p className="mt-1 leading-5">{n.body}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
