'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  FileCheck2,
  Plus,
  Clock,
  Users,
  CheckSquare,
  ArrowRight,
  Loader2,
} from 'lucide-react';
import { apiClient, toPersianDigits } from '@/lib/api-client';
import { PanelNavbar } from '@/components/layout/PanelNavbar';

export default function TeacherClassExamsPage() {
  const { id: classId } = useParams<{ id: string }>();

  const { data: exams = [], isLoading } = useQuery<any[]>({
    queryKey: ['teacher-class-exams', classId],
    queryFn: async () => (await apiClient.get(`/teacher/classes/${classId}/exams`)).data.data,
    enabled: Boolean(classId),
  });

  return (
    <div dir="rtl" className="min-h-screen bg-slate-950 text-slate-100">
      <PanelNavbar role="TEACHER" />

      <div className="mx-auto max-w-5xl space-y-6 px-4 py-7 sm:px-8">
        <header className="flex flex-col justify-between gap-4 rounded-3xl border border-white/10 bg-slate-900/80 p-6 sm:flex-row sm:items-center">
          <div>
            <Link
              href="/teacher/classes"
              className="mb-2 inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white"
            >
              <ArrowRight className="h-3.5 w-3.5" />
              بازگشت به کلاس‌های من
            </Link>
            <h1 className="flex items-center gap-2 text-xl font-bold text-white">
              <FileCheck2 className="h-6 w-6 text-amber-400" />
              مدیریت آزمون‌های کلاس
            </h1>
          </div>

          <Link
            href={`/teacher/classes/${classId}/exams/create`}
            className="inline-flex items-center gap-2 rounded-2xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-indigo-500"
          >
            <Plus className="h-4 w-4" />
            طراحی آزمون جدید
          </Link>
        </header>

        {isLoading ? (
          <div className="flex h-60 items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-indigo-400" />
          </div>
        ) : exams.length === 0 ? (
          <div className="rounded-3xl border border-white/10 bg-slate-900/60 py-16 text-center text-xs text-slate-400">
            هنوز آزمونی برای این کلاس ساخته نشده است.
          </div>
        ) : (
          <div className="space-y-4">
            {exams.map((ex) => (
              <article
                key={ex.id}
                className="flex flex-col justify-between gap-4 rounded-3xl border border-white/10 bg-slate-900/75 p-5 sm:flex-row sm:items-center"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold text-white">{ex.title}</h2>
                    {ex.pendingGradingCount > 0 && (
                      <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
                        {toPersianDigits(ex.pendingGradingCount)} پاسخنامه در انتظار تصحیح
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-4 text-xs text-slate-400">
                    <span className="flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      {toPersianDigits(ex.durationMinutes)} دقیقه
                    </span>
                    <span>
                      {toPersianDigits(ex.questionsCount)} سوال • بارم کل{' '}
                      {toPersianDigits(ex.totalScore)}
                    </span>
                    <span className="flex items-center gap-1 text-cyan-300">
                      <Users className="h-3.5 w-3.5" />
                      {toPersianDigits(ex.attemptsCount)} شرکت‌کننده
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    بازه اجرا: {new Date(ex.startsAt).toLocaleString('fa-IR')} تا{' '}
                    {new Date(ex.endsAt).toLocaleString('fa-IR')}
                  </p>
                </div>

                <Link
                  href={`/teacher/exams/${ex.id}/grading`}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-2xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-indigo-500"
                >
                  <CheckSquare className="h-4 w-4" />
                  مشاهده پاسخنامه‌ها و تصحیح
                </Link>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
