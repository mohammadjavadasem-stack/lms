'use client';

import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Users,
  Search,
  Lock,
  Unlock,
  Ban,
  CheckCircle2,
  Trash2,
  X,
  AlertTriangle,
  Loader2,
  ChevronRight,
  ChevronLeft,
} from 'lucide-react';
import { apiClient, toPersianDigits } from '@/lib/api-client';
import { PanelNavbar } from '@/components/layout/PanelNavbar';

interface StudentEnrollmentLock {
  id: string;
  subjectTitle: string;
  classTitle: string;
  teacherName: string;
  isLocked: boolean;
  lockedAt: string;
}

interface AdminStudentRow {
  id: string;
  fullName: string;
  phone: string;
  status: 'ACTIVE' | 'SUSPENDED' | 'PENDING_VERIFICATION';
  lastLoginAt: string | null;
  enrollments: StudentEnrollmentLock[];
}

export default function AdminStudentsManagementPage() {
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'SUSPENDED'>('ALL');

  const [unlockTarget, setUnlockTarget] = useState<{
    studentName: string;
    enrollment: StudentEnrollmentLock;
  } | null>(null);
  const [unlockReason, setUnlockReason] = useState('');
  const [unlockError, setUnlockError] = useState<string | null>(null);

  const { data, isLoading } = useQuery<{
    items: AdminStudentRow[];
    total: number;
    page: number;
    totalPages: number;
  }>({
    queryKey: ['admin-students', page, search, statusFilter],
    queryFn: async () => {
      const params: Record<string, string | number> = { page, limit: 15 };
      if (search.trim()) params.search = search.trim();
      if (statusFilter !== 'ALL') params.status = statusFilter;
      const { data: res } = await apiClient.get('/admin/students', { params });
      return res.data;
    },
  });

  const toggleStatusMutation = useMutation({
    mutationFn: async (payload: { studentId: string; status: 'ACTIVE' | 'SUSPENDED' }) => {
      await apiClient.patch(`/admin/students/${payload.studentId}/status`, {
        status: payload.status,
      });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-students'] }),
  });

  const deleteStudentMutation = useMutation({
    mutationFn: async (studentId: string) => {
      await apiClient.delete(`/admin/students/${studentId}`);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-students'] }),
  });

  const unlockMutation = useMutation({
    mutationFn: async (payload: { enrollmentId: string; reason: string }) => {
      await apiClient.post(`/admin/enrollments/${payload.enrollmentId}/unlock`, {
        reason: payload.reason,
      });
    },
    onSuccess: () => {
      setUnlockTarget(null);
      setUnlockReason('');
      setUnlockError(null);
      queryClient.invalidateQueries({ queryKey: ['admin-students'] });
    },
    onError: (err: any) => {
      setUnlockError(err.response?.data?.message || 'خطا در بازگشایی قفل انتخاب معلم');
    },
  });

  const students = data?.items || [];

  return (
    <div dir="rtl" className="min-h-screen bg-slate-950 text-slate-100">
      <PanelNavbar role="ADMIN" />

      <div className="mx-auto max-w-7xl space-y-6 px-4 py-7 sm:px-8">
        <header className="flex flex-col justify-between gap-4 rounded-3xl border border-white/10 bg-slate-900/80 p-6 sm:flex-row sm:items-center">
          <div>
            <h1 className="flex items-center gap-2 text-xl font-bold text-white">
              <Users className="h-5 w-5 text-cyan-400" />
              مدیریت دانش‌آموزان و کنترل قفل انتخاب معلم
            </h1>
            <p className="mt-1 text-xs text-slate-400">
              فعال/غیرفعال‌سازی حساب‌ها و بازگشایی اضطراری قفل معلم با ثبت دلیل رسمی
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-2 text-xs">
            مجموع: <strong className="text-base text-white">{toPersianDigits(data?.total ?? 0)}</strong>
          </div>
        </header>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-sm">
            <Search className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="جستجوی نام یا موبایل دانش‌آموز..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-2xl border border-white/10 bg-slate-900/80 py-2.5 pl-4 pr-10 text-xs text-white placeholder-slate-500 outline-none focus:border-indigo-400"
            />
          </div>

          <div className="flex gap-1.5 rounded-2xl border border-white/10 bg-slate-900/80 p-1 text-xs">
            {(
              [
                { id: 'ALL', label: 'همه' },
                { id: 'ACTIVE', label: 'فعال' },
                { id: 'SUSPENDED', label: 'تعلیق‌شده' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setStatusFilter(tab.id);
                  setPage(1);
                }}
                className={`rounded-xl px-3.5 py-1.5 font-medium transition ${
                  statusFilter === tab.id ? 'bg-indigo-600 text-white' : 'text-slate-400'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-hidden rounded-3xl border border-white/10 bg-slate-900/75">
          {isLoading ? (
            <div className="flex h-60 items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-indigo-400" />
            </div>
          ) : students.length === 0 ? (
            <div className="py-16 text-center text-xs text-slate-400">دانش‌آموزی یافت نشد.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="border-b border-white/10 bg-slate-950/60 text-slate-400">
                  <tr>
                    <th className="px-5 py-4">نام و موبایل</th>
                    <th className="px-5 py-4">وضعیت</th>
                    <th className="px-5 py-4">انتخاب‌های قفل‌شده</th>
                    <th className="px-5 py-4 text-left">عملیات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {students.map((st) => {
                    const isSuspended = st.status === 'SUSPENDED';
                    return (
                      <tr key={st.id} className="align-top hover:bg-white/[0.02]">
                        <td className="px-5 py-4">
                          <p className="font-bold text-white">{st.fullName}</p>
                          <p dir="ltr" className="text-right text-[11px] text-slate-400">
                            {toPersianDigits(st.phone)}
                          </p>
                        </td>
                        <td className="px-5 py-4">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                              isSuspended
                                ? 'bg-rose-500/15 text-rose-300'
                                : 'bg-emerald-500/15 text-emerald-300'
                            }`}
                          >
                            {isSuspended ? <Ban className="h-3 w-3" /> : <CheckCircle2 className="h-3 w-3" />}
                            {isSuspended ? 'غیرفعال' : 'فعال'}
                          </span>
                        </td>
                        <td className="px-5 py-4">
                          {st.enrollments.length === 0 ? (
                            <span className="text-[11px] text-slate-500">بدون انتخاب</span>
                          ) : (
                            <div className="space-y-2">
                              {st.enrollments.map((enr) => (
                                <div
                                  key={enr.id}
                                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2"
                                >
                                  <span className="flex items-center gap-1.5">
                                    <Lock className="h-3.5 w-3.5 text-amber-400" />
                                    <strong>{enr.subjectTitle}</strong> —{' '}
                                    <span className="text-cyan-300">استاد {enr.teacherName}</span>
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setUnlockError(null);
                                      setUnlockReason('');
                                      setUnlockTarget({ studentName: st.fullName, enrollment: enr });
                                    }}
                                    className="inline-flex items-center gap-1 rounded-lg border border-amber-400/35 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/20"
                                  >
                                    <Unlock className="h-3 w-3" />
                                    باز کردن قفل
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                toggleStatusMutation.mutate({
                                  studentId: st.id,
                                  status: isSuspended ? 'ACTIVE' : 'SUSPENDED',
                                })
                              }
                              className="rounded-xl border border-white/15 bg-slate-800 px-3 py-1.5 text-[11px] font-semibold hover:bg-slate-700"
                            >
                              {isSuspended ? 'فعال‌سازی' : 'تعلیق'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm(`دانش‌آموز «${st.fullName}» حذف شود؟`)) {
                                  deleteStudentMutation.mutate(st.id);
                                }
                              }}
                              className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-300"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {data && data.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-white/10 px-5 py-3 text-xs">
              <span className="text-slate-400">
                صفحه {toPersianDigits(data.page)} از {toPersianDigits(data.totalPages)}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-slate-800 px-3 py-1.5 disabled:opacity-40"
                >
                  <ChevronRight className="h-4 w-4" /> قبلی
                </button>
                <button
                  type="button"
                  disabled={page >= data.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-slate-800 px-3 py-1.5 disabled:opacity-40"
                >
                  بعدی <ChevronLeft className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {unlockTarget && (
        <div
          dir="rtl"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md"
          onClick={() => setUnlockTarget(null)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (unlockReason.trim().length < 10) {
                setUnlockError('ثبت دلیل رسمی حداقل ۱۰ کاراکتری الزامی است.');
                return;
              }
              unlockMutation.mutate({
                enrollmentId: unlockTarget.enrollment.id,
                reason: unlockReason.trim(),
              });
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl border border-amber-400/30 bg-slate-900 p-6 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-white">بازگشایی اضطراری قفل معلم</h2>
              <button type="button" onClick={() => setUnlockTarget(null)}>
                <X className="h-4 w-4 text-slate-400" />
              </button>
            </div>

            <div className="mb-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-100">
              <AlertTriangle className="mb-1 h-4 w-4 text-amber-400" />
              قفل درس <strong>{unlockTarget.enrollment.subjectTitle}</strong> برای دانش‌آموز{' '}
              <strong>{unlockTarget.studentName}</strong> باز خواهد شد.
            </div>

            <textarea
              rows={3}
              placeholder="دلیل رسمی بازگشایی قفل (حداقل ۱۰ کاراکتر)..."
              value={unlockReason}
              onChange={(e) => setUnlockReason(e.target.value)}
              className="mb-3 w-full rounded-2xl border border-white/15 bg-slate-950 p-3 text-xs text-white outline-none focus:border-amber-400"
            />

            {unlockError && <p className="mb-3 text-xs text-rose-300">{unlockError}</p>}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setUnlockTarget(null)}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs text-slate-300"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={unlockMutation.isPending || unlockReason.trim().length < 10}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-5 py-2 text-xs font-bold text-slate-950 disabled:opacity-40"
              >
                {unlockMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                تایید و باز کردن قفل
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
