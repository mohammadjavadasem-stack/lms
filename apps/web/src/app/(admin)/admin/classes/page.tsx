'use client';

import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { BookOpen, Plus, Video, FileText, Users, Loader2 } from 'lucide-react';
import { apiClient, toPersianDigits } from '@/lib/api-client';
import { PanelNavbar } from '@/components/layout/PanelNavbar';

export default function AdminClassesPage() {
  const queryClient = useQueryClient();
  const [subjectTitle, setSubjectTitle] = useState('');
  const [subjectSlug, setSubjectSlug] = useState('');

  const { data: classes = [], isLoading } = useQuery<any[]>({
    queryKey: ['admin-classes'],
    queryFn: async () => (await apiClient.get('/admin/classes')).data.data,
  });

  const addSubjectMutation = useMutation({
    mutationFn: async () => {
      await apiClient.post('/subjects', { title: subjectTitle, slug: subjectSlug });
    },
    onSuccess: () => {
      setSubjectTitle('');
      setSubjectSlug('');
      queryClient.invalidateQueries({ queryKey: ['subjects'] });
      alert('درس جدید با موفقیت افزوده شد.');
    },
    onError: (err: any) => alert(err.response?.data?.message || 'خطا در ثبت درس'),
  });

  return (
    <div dir="rtl" className="min-h-screen bg-slate-950 text-slate-100">
      <PanelNavbar role="ADMIN" />

      <div className="mx-auto max-w-7xl space-y-6 px-4 py-7 sm:px-8">
        <header className="flex flex-col justify-between gap-4 rounded-3xl border border-white/10 bg-slate-900/80 p-6 lg:flex-row lg:items-center">
          <div>
            <h1 className="flex items-center gap-2 text-xl font-bold text-white">
              <BookOpen className="h-5 w-5 text-indigo-400" />
              نظارت بر تمام کلاس‌ها و مدیریت دروس
            </h1>
            <p className="mt-1 text-xs text-slate-400">
              مشاهده تمامی کلاس‌های ایجادشده، تعداد ویدیوهای ضبط‌شده و فایل‌های هر کلاس
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (subjectTitle.trim() && subjectSlug.trim()) addSubjectMutation.mutate();
            }}
            className="flex flex-wrap items-center gap-2"
          >
            <input
              placeholder="عنوان درس جدید (مثلاً هندسه)"
              value={subjectTitle}
              onChange={(e) => setSubjectTitle(e.target.value)}
              className="rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-indigo-400"
            />
            <input
              dir="ltr"
              placeholder="slug (geometry)"
              value={subjectSlug}
              onChange={(e) => setSubjectSlug(e.target.value)}
              className="w-36 rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-indigo-400"
            />
            <button
              type="submit"
              disabled={addSubjectMutation.isPending}
              className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-500"
            >
              <Plus className="h-3.5 w-3.5" />
              افزودن درس
            </button>
          </form>
        </header>

        <div className="overflow-hidden rounded-3xl border border-white/10 bg-slate-900/75">
          {isLoading ? (
            <div className="flex h-60 items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-indigo-400" />
            </div>
          ) : classes.length === 0 ? (
            <div className="py-16 text-center text-xs text-slate-400">هنوز کلاسی ایجاد نشده است.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="border-b border-white/10 bg-slate-950/60 text-slate-400">
                  <tr>
                    <th className="px-5 py-4">عنوان کلاس</th>
                    <th className="px-5 py-4">درس</th>
                    <th className="px-5 py-4">استاد</th>
                    <th className="px-5 py-4">آمار</th>
                    <th className="px-5 py-4">وضعیت</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {classes.map((c) => (
                    <tr key={c.id} className="hover:bg-white/[0.02]">
                      <td className="px-5 py-4 font-bold text-white">{c.title}</td>
                      <td className="px-5 py-4 text-indigo-300">{c.subject?.title}</td>
                      <td className="px-5 py-4 text-cyan-300">{c.teacherName}</td>
                      <td className="px-5 py-4">
                        <div className="flex flex-wrap gap-3 text-[11px] text-slate-300">
                          <span className="flex items-center gap-1">
                            <Users className="h-3.5 w-3.5 text-slate-400" />
                            {toPersianDigits(c.studentsCount)}/{toPersianDigits(c.maxCapacity)}
                          </span>
                          <span className="flex items-center gap-1">
                            <Video className="h-3.5 w-3.5 text-slate-400" />
                            {toPersianDigits(c.recordingsCount)} ویدیو
                          </span>
                          <span className="flex items-center gap-1">
                            <FileText className="h-3.5 w-3.5 text-slate-400" />
                            {toPersianDigits(c.filesCount)} فایل
                          </span>
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            c.isActive
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {c.isActive ? 'فعال' : 'غیرفعال'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
