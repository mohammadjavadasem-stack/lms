'use client';

import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  GraduationCap,
  Plus,
  Search,
  Trash2,
  Ban,
  CheckCircle2,
  X,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { apiClient, toEnglishDigits, toPersianDigits } from '@/lib/api-client';
import { PanelNavbar } from '@/components/layout/PanelNavbar';

interface TeacherRow {
  id: string;
  fullName: string;
  phone: string;
  email: string | null;
  status: 'ACTIVE' | 'SUSPENDED';
  specialty: string | null;
  classesCount: number;
  studentsCount: number;
}

export default function AdminTeachersPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    phone: '',
    email: '',
    password: '',
    specialty: '',
    bio: '',
  });

  const { data, isLoading } = useQuery<{ items: TeacherRow[]; total: number }>({
    queryKey: ['admin-teachers', search],
    queryFn: async () => {
      const { data: res } = await apiClient.get('/admin/teachers', {
        params: search.trim() ? { search: search.trim() } : {},
      });
      return res.data;
    },
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      const { data: res } = await apiClient.post('/admin/teachers', {
        ...form,
        phone: toEnglishDigits(form.phone),
      });
      return res.data;
    },
    onSuccess: () => {
      setShowAddModal(false);
      setFormError(null);
      setForm({ firstName: '', lastName: '', phone: '', email: '', password: '', specialty: '', bio: '' });
      queryClient.invalidateQueries({ queryKey: ['admin-teachers'] });
    },
    onError: (err: any) => {
      setFormError(err.response?.data?.message || 'خطا در افزودن معلم جدید');
    },
  });

  const statusMutation = useMutation({
    mutationFn: async (payload: { id: string; status: 'ACTIVE' | 'SUSPENDED' }) => {
      await apiClient.patch(`/admin/teachers/${payload.id}`, { status: payload.status });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-teachers'] }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiClient.delete(`/admin/teachers/${id}`);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-teachers'] }),
    onError: (err: any) => alert(err.response?.data?.message || 'امکان حذف وجود ندارد'),
  });

  const teachers = data?.items || [];

  return (
    <div dir="rtl" className="min-h-screen bg-slate-950 text-slate-100">
      <PanelNavbar role="ADMIN" />

      <div className="mx-auto max-w-7xl space-y-6 px-4 py-7 sm:px-8">
        <header className="flex flex-col justify-between gap-4 rounded-3xl border border-white/10 bg-slate-900/80 p-6 sm:flex-row sm:items-center">
          <div>
            <h1 className="flex items-center gap-2 text-xl font-bold text-white">
              <GraduationCap className="h-6 w-6 text-indigo-400" />
              مدیریت معلمان و اساتید
            </h1>
            <p className="mt-1 text-xs text-slate-400">
              افزودن استاد جدید، تغییر وضعیت فعالیت و مشاهده تعداد کلاس‌ها و دانش‌آموزان هر استاد
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setShowAddModal(true);
            }}
            className="inline-flex items-center gap-2 rounded-2xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-indigo-500"
          >
            <Plus className="h-4 w-4" />
            افزودن معلم جدید
          </button>
        </header>

        <div className="relative max-w-sm">
          <Search className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="جستجوی نام، موبایل یا تخصص..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-2xl border border-white/10 bg-slate-900/80 py-2.5 pl-4 pr-10 text-xs text-white placeholder-slate-500 outline-none focus:border-indigo-400"
          />
        </div>

        <div className="overflow-hidden rounded-3xl border border-white/10 bg-slate-900/75">
          {isLoading ? (
            <div className="flex h-60 items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-indigo-400" />
            </div>
          ) : teachers.length === 0 ? (
            <div className="py-16 text-center text-xs text-slate-400">
              هنوز معلمی ثبت نشده است. از دکمه «افزودن معلم جدید» شروع کنید.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="border-b border-white/10 bg-slate-950/60 text-slate-400">
                  <tr>
                    <th className="px-5 py-4">استاد</th>
                    <th className="px-5 py-4">تخصص</th>
                    <th className="px-5 py-4">کلاس‌ها / دانش‌آموزان</th>
                    <th className="px-5 py-4">وضعیت</th>
                    <th className="px-5 py-4 text-left">عملیات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {teachers.map((t) => (
                    <tr key={t.id} className="hover:bg-white/[0.02]">
                      <td className="px-5 py-4">
                        <p className="font-bold text-white">{t.fullName}</p>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {toPersianDigits(t.phone)} {t.email ? `• ${t.email}` : ''}
                        </p>
                      </td>
                      <td className="px-5 py-4 text-cyan-300">{t.specialty || '—'}</td>
                      <td className="px-5 py-4 text-slate-300">
                        {toPersianDigits(t.classesCount)} کلاس • {toPersianDigits(t.studentsCount)} دانش‌آموز
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                            t.status === 'ACTIVE'
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-rose-500/15 text-rose-300'
                          }`}
                        >
                          {t.status === 'ACTIVE' ? (
                            <>
                              <CheckCircle2 className="h-3 w-3" /> فعال
                            </>
                          ) : (
                            <>
                              <Ban className="h-3 w-3" /> غیرفعال
                            </>
                          )}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              statusMutation.mutate({
                                id: t.id,
                                status: t.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE',
                              })
                            }
                            className="rounded-xl border border-white/15 bg-slate-800 px-3 py-1.5 text-[11px] font-medium hover:bg-slate-700"
                          >
                            {t.status === 'ACTIVE' ? 'غیرفعال‌سازی' : 'فعال‌سازی'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`معلم «${t.fullName}» حذف شود؟`)) {
                                deleteMutation.mutate(t.id);
                              }
                            }}
                            className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {showAddModal && (
        <div
          dir="rtl"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md"
          onClick={() => setShowAddModal(false)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createMutation.mutate();
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg space-y-4 rounded-3xl border border-white/15 bg-slate-900 p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white">افزودن استاد / معلم جدید</h2>
              <button type="button" onClick={() => setShowAddModal(false)}>
                <X className="h-4 w-4 text-slate-400" />
              </button>
            </div>

            {formError && (
              <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <input
                required
                placeholder="نام *"
                value={form.firstName}
                onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                className="rounded-xl border border-white/15 bg-slate-950 px-3.5 py-2.5 text-xs text-white outline-none focus:border-indigo-400"
              />
              <input
                required
                placeholder="نام خانوادگی *"
                value={form.lastName}
                onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                className="rounded-xl border border-white/15 bg-slate-950 px-3.5 py-2.5 text-xs text-white outline-none focus:border-indigo-400"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <input
                required
                dir="ltr"
                placeholder="09123456789"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="rounded-xl border border-white/15 bg-slate-950 px-3.5 py-2.5 text-xs text-white outline-none focus:border-indigo-400"
              />
              <input
                type="email"
                dir="ltr"
                placeholder="teacher@lms.local"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="rounded-xl border border-white/15 bg-slate-950 px-3.5 py-2.5 text-xs text-white outline-none focus:border-indigo-400"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <input
                required
                type="password"
                dir="ltr"
                placeholder="رمز عبور (حداقل ۶ کاراکتر) *"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="rounded-xl border border-white/15 bg-slate-950 px-3.5 py-2.5 text-xs text-white outline-none focus:border-indigo-400"
              />
              <input
                placeholder="تخصص (مثلاً حسابان و هندسه)"
                value={form.specialty}
                onChange={(e) => setForm({ ...form, specialty: e.target.value })}
                className="rounded-xl border border-white/15 bg-slate-950 px-3.5 py-2.5 text-xs text-white outline-none focus:border-indigo-400"
              />
            </div>

            <textarea
              rows={2}
              placeholder="معرفی کوتاه استاد (اختیاری)"
              value={form.bio}
              onChange={(e) => setForm({ ...form, bio: e.target.value })}
              className="w-full rounded-xl border border-white/15 bg-slate-950 p-3 text-xs text-white outline-none focus:border-indigo-400"
            />

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs text-slate-300"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={createMutation.isPending}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                {createMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                ثبت معلم
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
