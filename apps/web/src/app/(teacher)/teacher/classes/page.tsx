'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  Radio,
  Video,
  FileCheck2,
  Users,
  Bell,
  X,
  Loader2,
} from 'lucide-react';
import { apiClient, toPersianDigits } from '@/lib/api-client';
import { PanelNavbar } from '@/components/layout/PanelNavbar';

export default function TeacherClassesPage() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [showCreateClass, setShowCreateClass] = useState(false);
  const [classForm, setClassForm] = useState({
    subjectId: '',
    title: '',
    description: '',
    maxCapacity: '100',
    time: '18:00',
  });

  const [sessionModalClassId, setSessionModalClassId] = useState<string | null>(null);
  const [sessionTitle, setSessionTitle] = useState('');
  const [autoRecord, setAutoRecord] = useState(true);

  const [notifyClassId, setNotifyClassId] = useState<string | null>(null);
  const [notifyTitle, setNotifyTitle] = useState('');
  const [notifyBody, setNotifyBody] = useState('');

  const [studentsClassId, setStudentsClassId] = useState<string | null>(null);

  const { data: classes = [], isLoading } = useQuery<any[]>({
    queryKey: ['teacher-classes'],
    queryFn: async () => (await apiClient.get('/teacher/classes')).data.data,
  });

  const { data: subjects = [] } = useQuery<any[]>({
    queryKey: ['subjects'],
    queryFn: async () => (await apiClient.get('/subjects')).data.data,
  });

  const { data: classStudents = [], isLoading: loadingStudents } = useQuery<any[]>({
    queryKey: ['teacher-class-students', studentsClassId],
    queryFn: async () =>
      (await apiClient.get(`/teacher/classes/${studentsClassId}/students`)).data.data,
    enabled: Boolean(studentsClassId),
  });

  const createClassMutation = useMutation({
    mutationFn: async () => {
      await apiClient.post('/teacher/classes', {
        subjectId: classForm.subjectId,
        title: classForm.title,
        description: classForm.description,
        maxCapacity: Number(classForm.maxCapacity || 100),
        scheduleInfo: { days: ['SAT', 'MON'], time: classForm.time },
      });
    },
    onSuccess: () => {
      setShowCreateClass(false);
      setClassForm({ subjectId: '', title: '', description: '', maxCapacity: '100', time: '18:00' });
      queryClient.invalidateQueries({ queryKey: ['teacher-classes'] });
    },
  });

  const startLiveSessionMutation = useMutation({
    mutationFn: async (classId: string) => {
      const { data: created } = await apiClient.post(`/teacher/classes/${classId}/sessions`, {
        title: sessionTitle.trim() || 'جلسه زنده آموزشی',
        autoRecord,
      });
      const sessionId = created.data.id;
      await apiClient.post(`/teacher/sessions/${sessionId}/start`);
      return sessionId;
    },
    onSuccess: (sessionId) => {
      setSessionModalClassId(null);
      setSessionTitle('');
      router.push(`/teacher/live/${sessionId}`);
    },
  });

  const notifyMutation = useMutation({
    mutationFn: async (classId: string) => {
      await apiClient.post(`/teacher/classes/${classId}/notify`, {
        title: notifyTitle.trim(),
        body: notifyBody.trim(),
        channels: ['IN_APP', 'SMS'],
      });
    },
    onSuccess: () => {
      setNotifyClassId(null);
      setNotifyTitle('');
      setNotifyBody('');
      alert('اعلان با موفقیت برای دانش‌آموزان کلاس ارسال شد.');
    },
  });

  return (
    <div dir="rtl" className="min-h-screen bg-slate-950 text-slate-100">
      <PanelNavbar role="TEACHER" />

      <div className="mx-auto max-w-6xl space-y-6 px-4 py-7 sm:px-8">
        <header className="flex flex-col justify-between gap-4 rounded-3xl border border-white/10 bg-slate-900/80 p-6 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-xl font-bold text-white">کلاس‌های من</h1>
            <p className="mt-1 text-xs text-slate-400">
              ایجاد کلاس، شروع فوری کلاس زنده با ضبط خودکار، مدیریت ویدیوها، آزمون‌ها و ارسال اعلان
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowCreateClass(true)}
            className="inline-flex items-center gap-2 rounded-2xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-indigo-500"
          >
            <Plus className="h-4 w-4" />
            ایجاد کلاس جدید
          </button>
        </header>

        {isLoading ? (
          <div className="flex h-60 items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-indigo-400" />
          </div>
        ) : classes.length === 0 ? (
          <div className="rounded-3xl border border-white/10 bg-slate-900/60 py-16 text-center text-xs text-slate-400">
            هنوز کلاسی ایجاد نکرده‌اید.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {classes.map((cls) => {
              const activeLive = (cls.recentSessions || []).find((s: any) => s.status === 'LIVE');
              return (
                <article
                  key={cls.id}
                  className="flex flex-col justify-between gap-4 rounded-3xl border border-white/10 bg-slate-900/75 p-5"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-lg bg-indigo-500/15 px-2.5 py-1 text-xs font-semibold text-indigo-300">
                        {cls.subject?.title}
                      </span>
                      {activeLive && (
                        <Link
                          href={`/teacher/live/${activeLive.id}`}
                          className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-3 py-1 text-[11px] font-bold text-rose-300"
                        >
                          <Radio className="h-3 w-3 animate-pulse" />
                          بازگشت به کلاس زنده
                        </Link>
                      )}
                    </div>
                    <h2 className="mt-3 text-lg font-bold text-white">{cls.title}</h2>
                    {cls.description && (
                      <p className="mt-1 text-xs text-slate-400">{cls.description}</p>
                    )}
                    <p className="mt-3 text-xs text-slate-300">
                      {toPersianDigits(cls.studentsCount)} دانش‌آموز •{' '}
                      {toPersianDigits(cls.recordingsCount)} ویدیو •{' '}
                      {toPersianDigits(cls.examsCount)} آزمون
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2 border-t border-white/10 pt-4 text-xs">
                    <button
                      type="button"
                      onClick={() => setSessionModalClassId(cls.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 font-bold text-white hover:bg-rose-500"
                    >
                      <Radio className="h-3.5 w-3.5" />
                      شروع کلاس زنده
                    </button>

                    <Link
                      href={`/teacher/classes/${cls.id}/recordings`}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-800 px-3 py-2 font-medium hover:bg-slate-700"
                    >
                      <Video className="h-3.5 w-3.5 text-cyan-400" />
                      ویدیوها و فایل‌ها
                    </Link>

                    <Link
                      href={`/teacher/classes/${cls.id}/exams`}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-800 px-3 py-2 font-medium hover:bg-slate-700"
                    >
                      <FileCheck2 className="h-3.5 w-3.5 text-amber-400" />
                      آزمون‌ها
                    </Link>

                    <button
                      type="button"
                      onClick={() => setStudentsClassId(cls.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-800 px-3 py-2 font-medium hover:bg-slate-700"
                    >
                      <Users className="h-3.5 w-3.5 text-emerald-400" />
                      دانش‌آموزان
                    </button>

                    <button
                      type="button"
                      onClick={() => setNotifyClassId(cls.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-800 px-3 py-2 font-medium hover:bg-slate-700"
                    >
                      <Bell className="h-3.5 w-3.5 text-indigo-300" />
                      ارسال پیام
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* مودال ساخت کلاس جدید */}
      {showCreateClass && (
        <div
          dir="rtl"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md"
          onClick={() => setShowCreateClass(false)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createClassMutation.mutate();
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-3xl border border-white/15 bg-slate-900 p-6"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white">ایجاد کلاس جدید</h2>
              <button type="button" onClick={() => setShowCreateClass(false)}>
                <X className="h-4 w-4 text-slate-400" />
              </button>
            </div>
            <select
              required
              value={classForm.subjectId}
              onChange={(e) => setClassForm({ ...classForm, subjectId: e.target.value })}
              className="w-full rounded-xl border border-white/15 bg-slate-950 px-3.5 py-2.5 text-xs text-white"
            >
              <option value="">انتخاب درس *</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
            <input
              required
              placeholder="عنوان کلاس (مثلاً حسابان دوازدهم - گروه الف) *"
              value={classForm.title}
              onChange={(e) => setClassForm({ ...classForm, title: e.target.value })}
              className="w-full rounded-xl border border-white/15 bg-slate-950 px-3.5 py-2.5 text-xs text-white"
            />
            <textarea
              rows={2}
              placeholder="توضیحات کلاس"
              value={classForm.description}
              onChange={(e) => setClassForm({ ...classForm, description: e.target.value })}
              className="w-full rounded-xl border border-white/15 bg-slate-950 p-3 text-xs text-white"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                placeholder="ظرفیت"
                value={classForm.maxCapacity}
                onChange={(e) => setClassForm({ ...classForm, maxCapacity: e.target.value })}
                className="rounded-xl border border-white/15 bg-slate-950 px-3.5 py-2 text-xs text-white"
              />
              <input
                type="text"
                dir="ltr"
                placeholder="18:00"
                value={classForm.time}
                onChange={(e) => setClassForm({ ...classForm, time: e.target.value })}
                className="rounded-xl border border-white/15 bg-slate-950 px-3.5 py-2 text-xs text-white"
              />
            </div>
            <button
              type="submit"
              disabled={createClassMutation.isPending}
              className="w-full rounded-xl bg-indigo-600 py-2.5 text-xs font-bold text-white"
            >
              {createClassMutation.isPending ? 'در حال ثبت...' : 'ایجاد کلاس'}
            </button>
          </form>
        </div>
      )}

      {/* مودال شروع جلسه زنده */}
      {sessionModalClassId && (
        <div
          dir="rtl"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md"
          onClick={() => setSessionModalClassId(null)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              startLiveSessionMutation.mutate(sessionModalClassId);
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-3xl border border-white/15 bg-slate-900 p-6"
          >
            <h2 className="text-base font-bold text-white">برگزاری جلسه زنده جدید</h2>
            <input
              required
              placeholder="عنوان جلسه (مثلاً جلسه چهارم: مشتق و کاربردها)"
              value={sessionTitle}
              onChange={(e) => setSessionTitle(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-slate-950 px-3.5 py-2.5 text-xs text-white"
            />
            <label className="flex items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={autoRecord}
                onChange={(e) => setAutoRecord(e.target.checked)}
                className="h-4 w-4 accent-rose-500"
              />
              ضبط خودکار جلسه و انتشار ویدیو پس از پایان
            </label>
            <button
              type="submit"
              disabled={startLiveSessionMutation.isPending}
              className="w-full rounded-xl bg-rose-600 py-2.5 text-xs font-bold text-white"
            >
              {startLiveSessionMutation.isPending ? 'در حال ایجاد اتاق...' : 'ورود و شروع پخش زنده'}
            </button>
          </form>
        </div>
      )}

      {/* مودال ارسال اعلان به دانش‌آموزان */}
      {notifyClassId && (
        <div
          dir="rtl"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md"
          onClick={() => setNotifyClassId(null)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              notifyMutation.mutate(notifyClassId);
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-3xl border border-white/15 bg-slate-900 p-6"
          >
            <h2 className="text-base font-bold text-white">ارسال اعلان به دانش‌آموزان کلاس</h2>
            <input
              required
              placeholder="عنوان پیام"
              value={notifyTitle}
              onChange={(e) => setNotifyTitle(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-slate-950 px-3.5 py-2.5 text-xs text-white"
            />
            <textarea
              required
              rows={3}
              placeholder="متن پیام..."
              value={notifyBody}
              onChange={(e) => setNotifyBody(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-slate-950 p-3 text-xs text-white"
            />
            <button
              type="submit"
              disabled={notifyMutation.isPending}
              className="w-full rounded-xl bg-indigo-600 py-2.5 text-xs font-bold text-white"
            >
              {notifyMutation.isPending ? 'در حال ارسال...' : 'ارسال پیام و پیامک'}
            </button>
          </form>
        </div>
      )}

      {/* مودال لیست دانش‌آموزان کلاس */}
      {studentsClassId && (
        <div
          dir="rtl"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md"
          onClick={() => setStudentsClassId(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl border border-white/15 bg-slate-900 p-6"
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-white">لیست دانش‌آموزان کلاس</h2>
              <button type="button" onClick={() => setStudentsClassId(null)}>
                <X className="h-4 w-4 text-slate-400" />
              </button>
            </div>
            {loadingStudents ? (
              <div className="flex h-32 items-center justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
              </div>
            ) : classStudents.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-400">
                هنوز دانش‌آموزی در این کلاس ثبت‌نام نکرده است.
              </p>
            ) : (
              <div className="max-h-80 space-y-2 overflow-y-auto">
                {classStudents.map((s) => (
                  <div
                    key={s.enrollmentId}
                    className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-950/60 px-3.5 py-2.5 text-xs"
                  >
                    <span className="font-semibold text-white">{s.fullName}</span>
                    <span dir="ltr" className="text-slate-400">
                      {toPersianDigits(s.phone)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
