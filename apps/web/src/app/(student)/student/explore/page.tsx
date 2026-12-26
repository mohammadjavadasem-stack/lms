'use client';

import React, { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Search,
  Lock,
  CheckCircle2,
  Users,
  CalendarClock,
  GraduationCap,
  Sparkles,
  Loader2,
} from 'lucide-react';
import { apiClient, toPersianDigits } from '@/lib/api-client';
import { PanelNavbar } from '@/components/layout/PanelNavbar';
import { TeacherLockDialog, CatalogClassItem } from '@/components/student/TeacherLockDialog';

const DAY_LABELS: Record<string, string> = {
  SAT: 'شنبه',
  SUN: 'یکشنبه',
  MON: 'دوشنبه',
  TUE: 'سه‌شنبه',
  WED: 'چهارشنبه',
  THU: 'پنجشنبه',
  FRI: 'جمعه',
};

export default function StudentExploreCatalogPage() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('ALL');
  const [pendingClass, setPendingClass] = useState<CatalogClassItem | null>(null);
  const [enrollError, setEnrollError] = useState<string | null>(null);

  const { data: catalog = [], isLoading } = useQuery<CatalogClassItem[]>({
    queryKey: ['student-catalog', selectedSubjectId, search],
    queryFn: async () => {
      const params: Record<string, string> = {};
      if (selectedSubjectId !== 'ALL') params.subjectId = selectedSubjectId;
      if (search.trim()) params.search = search.trim();
      const { data } = await apiClient.get('/student/catalog', { params });
      return data.data;
    },
  });

  const subjects = useMemo(() => {
    const map = new Map<string, string>();
    catalog.forEach((c) => map.set(c.subject.id, c.subject.title));
    return Array.from(map.entries()).map(([id, title]) => ({ id, title }));
  }, [catalog]);

  const enrollMutation = useMutation({
    mutationFn: async (classId: string) =>
      (await apiClient.post('/student/enrollments', { classId })).data.data,
    onSuccess: async () => {
      setEnrollError(null);
      setPendingClass(null);
      await queryClient.invalidateQueries({ queryKey: ['student-catalog'] });
      await queryClient.invalidateQueries({ queryKey: ['student-my-classes'] });
      router.push('/student/my-classes');
    },
    onError: (err: any) => {
      setEnrollError(err.response?.data?.message || 'خطا در ثبت‌نام و قفل انتخاب معلم');
    },
  });

  const formatSchedule = (info?: { days?: string[]; time?: string }) => {
    if (!info?.days?.length) return 'برنامه زمان‌بندی متعاقباً اعلام می‌شود';
    const daysFa = info.days.map((d) => DAY_LABELS[d] || d).join(' و ');
    return `${daysFa}${info.time ? ` — ساعت ${toPersianDigits(info.time)}` : ''}`;
  };

  return (
    <div dir="rtl" className="min-h-screen bg-slate-950 text-slate-100">
      <PanelNavbar role="STUDENT" />

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
        <div className="mb-8 rounded-3xl border border-white/10 bg-gradient-to-l from-indigo-950/80 via-slate-900 to-slate-900 p-6">
          <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-indigo-400/30 bg-indigo-500/15 px-3 py-1 text-xs font-medium text-indigo-300">
            <Sparkles className="h-3.5 w-3.5" />
            کاتالوگ کلاس‌ها و اساتید
          </div>
          <h1 className="text-2xl font-bold text-white">انتخاب درس و استاد مورد نظر</h1>
          <p className="mt-1.5 text-xs text-slate-400">
            پس از اولین انتخاب برای هر درس، استاد شما قفل می‌شود و تا پایان دوره با همان استاد ادامه خواهید داد.
          </p>
        </div>

        <div className="mb-7 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="relative w-full md:max-w-sm">
            <Search className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              placeholder="جستجوی نام کلاس یا استاد..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-2xl border border-white/10 bg-slate-900/80 py-2.5 pl-4 pr-10 text-sm text-white placeholder-slate-500 outline-none focus:border-indigo-400"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedSubjectId('ALL')}
              className={`rounded-xl px-3.5 py-2 text-xs font-medium ${
                selectedSubjectId === 'ALL'
                  ? 'bg-indigo-600 text-white'
                  : 'border border-white/10 bg-slate-900 text-slate-300'
              }`}
            >
              همه دروس
            </button>
            {subjects.map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => setSelectedSubjectId(sub.id)}
                className={`rounded-xl px-3.5 py-2 text-xs font-medium ${
                  selectedSubjectId === sub.id
                    ? 'bg-indigo-600 text-white'
                    : 'border border-white/10 bg-slate-900 text-slate-300'
                }`}
              >
                {sub.title}
              </button>
            ))}
          </div>
        </div>

        {isLoading ? (
          <div className="flex h-64 items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-indigo-400" />
          </div>
        ) : catalog.length === 0 ? (
          <div className="rounded-3xl border border-white/10 bg-slate-900/60 py-16 text-center text-sm text-slate-400">
            کلاسی یافت نشد.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {catalog.map((item) => {
              const isFull = item.enrolledCount >= item.maxCapacity;
              const pct = Math.min(100, Math.round((item.enrolledCount / item.maxCapacity) * 100));

              return (
                <article
                  key={item.id}
                  className={`flex flex-col justify-between rounded-3xl border p-5 ${
                    item.lockStatus === 'LOCKED_TO_THIS'
                      ? 'border-emerald-500/40 bg-emerald-950/20'
                      : item.lockStatus === 'LOCKED_TO_OTHER'
                        ? 'border-white/5 bg-slate-900/40 opacity-65'
                        : 'border-white/10 bg-slate-900/80'
                  }`}
                >
                  <div>
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <span className="rounded-lg bg-indigo-500/15 px-2.5 py-1 text-xs font-semibold text-indigo-300">
                        {item.subject.title}
                      </span>
                      {item.lockStatus === 'LOCKED_TO_THIS' && (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2.5 py-1 text-xs text-emerald-300">
                          <CheckCircle2 className="h-3.5 w-3.5" /> قفل‌شده شما
                        </span>
                      )}
                      {item.lockStatus === 'LOCKED_TO_OTHER' && (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-xs text-slate-400">
                          <Lock className="h-3 w-3" /> قفل شده
                        </span>
                      )}
                    </div>

                    <h2 className="text-lg font-bold text-white">{item.title}</h2>
                    <div className="mt-2 flex items-center gap-2 text-sm text-cyan-300">
                      <GraduationCap className="h-4 w-4" />
                      <span>استاد {item.teacher.fullName}</span>
                    </div>
                    {item.description && (
                      <p className="mt-2.5 line-clamp-2 text-xs text-slate-400">{item.description}</p>
                    )}

                    <div className="mt-4 space-y-2 border-t border-white/10 pt-4 text-xs text-slate-300">
                      <div className="flex items-center gap-2">
                        <CalendarClock className="h-4 w-4 text-slate-400" />
                        <span>{formatSchedule(item.scheduleInfo)}</span>
                      </div>
                      <div>
                        <div className="mb-1 flex justify-between text-slate-400">
                          <span className="flex items-center gap-1">
                            <Users className="h-3.5 w-3.5" /> ظرفیت
                          </span>
                          <span>
                            {toPersianDigits(item.enrolledCount)} / {toPersianDigits(item.maxCapacity)}
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                          <div
                            className={`h-full rounded-full ${isFull ? 'bg-rose-500' : 'bg-indigo-500'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-5">
                    {item.lockStatus === 'LOCKED_TO_THIS' ? (
                      <button
                        type="button"
                        onClick={() => router.push(`/student/my-classes/${item.id}`)}
                        className="w-full rounded-2xl border border-emerald-500/40 bg-emerald-500/15 py-2.5 text-sm font-semibold text-emerald-300 transition hover:bg-emerald-500/25"
                      >
                        ورود به کلاس و ویدیوها
                      </button>
                    ) : item.lockStatus === 'LOCKED_TO_OTHER' ? (
                      <div className="rounded-2xl bg-slate-950/60 px-3 py-2.5 text-center text-xs text-slate-400">
                        قفل‌شده روی استاد <strong>{item.lockedTeacherName}</strong>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isFull}
                        onClick={() => {
                          setEnrollError(null);
                          setPendingClass(item);
                        }}
                        className="flex w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:bg-slate-800"
                      >
                        <Lock className="h-4 w-4" />
                        {isFull ? 'ظرفیت تکمیل' : 'انتخاب استاد و ثبت‌نام'}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      <TeacherLockDialog
        selectedClass={pendingClass}
        isSubmitting={enrollMutation.isPending}
        errorMessage={enrollError}
        onClose={() => {
          setPendingClass(null);
          setEnrollError(null);
        }}
        onConfirm={(classId) => enrollMutation.mutate(classId)}
      />
    </div>
  );
}
