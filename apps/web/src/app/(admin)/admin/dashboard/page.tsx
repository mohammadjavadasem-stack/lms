'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  Users,
  GraduationCap,
  Video,
  HardDrive,
  Radio,
  Shield,
  Settings,
  AlertTriangle,
  TrendingUp,
  FileStack,
  Loader2,
  RefreshCw,
  ArrowLeft,
} from 'lucide-react';
import { apiClient, toPersianDigits } from '@/lib/api-client';
import { PanelNavbar } from '@/components/layout/PanelNavbar';

interface AdminOverviewReport {
  summary: {
    totalClasses: number;
    activeLiveSessions: number;
    totalTeachers: number;
    totalStudents: number;
    activeUsersLast24h: number;
    pendingTranscodeJobs: number;
  };
  storage: {
    quotaBytes: number;
    totalUsedBytes: number;
    hlsVideosBytes: number;
    classFilesBytes: number;
    rawRecordingsBytes: number;
  };
  dailyActivity: Array<{
    date: string;
    sessionsHeld: number;
    activeStudents: number;
  }>;
  topStorageClasses: Array<{
    classId: string;
    title: string;
    teacherName: string;
    recordingsCount: number;
    filesCount: number;
    totalBytes: number;
  }>;
}

export default function AdminDashboardPage() {
  const [range, setRange] = useState<'7d' | '30d' | '90d'>('30d');

  const { data, isLoading, isFetching, refetch } = useQuery<AdminOverviewReport>({
    queryKey: ['admin-overview-report', range],
    queryFn: async () => {
      const to = new Date();
      const from = new Date();
      from.setDate(to.getDate() - (range === '7d' ? 7 : range === '30d' ? 30 : 90));
      const { data: res } = await apiClient.get('/admin/reports/overview', {
        params: {
          from: from.toISOString().slice(0, 10),
          to: to.toISOString().slice(0, 10),
        },
      });
      return res.data;
    },
    refetchInterval: 30000,
  });

  const formatBytes = (bytes: number) => {
    if (!bytes) return '۰ مگابایت';
    const gb = bytes / (1024 * 1024 * 1024);
    if (gb >= 1) return `${toPersianDigits(gb.toFixed(2))} گیگابایت`;
    return `${toPersianDigits((bytes / (1024 * 1024)).toFixed(1))} مگابایت`;
  };

  if (isLoading || !data) {
    return (
      <div className="min-h-screen bg-slate-950">
        <PanelNavbar role="ADMIN" />
        <div className="flex h-96 items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-indigo-400" />
        </div>
      </div>
    );
  }

  const { summary, storage, dailyActivity, topStorageClasses } = data;
  const usedPercent = Math.min(
    100,
    Math.round((storage.totalUsedBytes / Math.max(1, storage.quotaBytes)) * 100),
  );
  const hlsPct = Math.round((storage.hlsVideosBytes / Math.max(1, storage.totalUsedBytes)) * 100);
  const filesPct = Math.round((storage.classFilesBytes / Math.max(1, storage.totalUsedBytes)) * 100);
  const rawPct = Math.max(0, 100 - hlsPct - filesPct);
  const isStorageCritical = usedPercent >= 80;
  const maxDailyStudents = Math.max(1, ...dailyActivity.map((d) => d.activeStudents));

  return (
    <div dir="rtl" className="min-h-screen bg-slate-950 text-slate-100">
      <PanelNavbar role="ADMIN" />

      <div className="mx-auto max-w-7xl space-y-6 px-4 py-7 sm:px-8">
        <header className="flex flex-col justify-between gap-4 rounded-3xl border border-white/10 bg-slate-900/80 p-6 lg:flex-row lg:items-center">
          <div>
            <h1 className="text-xl font-bold text-white sm:text-2xl">
              داشبورد مدیریت کل و پایش زیرساخت
            </h1>
            <p className="mt-1 text-xs text-slate-400">
              آمار کلاس‌های زنده، کاربران فعال و مصرف لحظه‌ای فضای MinIO/S3
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-xl border border-white/10 bg-slate-950/70 p-1 text-xs">
              {(
                [
                  { id: '7d', label: '۷ روز' },
                  { id: '30d', label: '۳۰ روز' },
                  { id: '90d', label: '۹۰ روز' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setRange(item.id)}
                  className={`rounded-lg px-3 py-1.5 font-medium transition ${
                    range === item.id ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void refetch()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-800 px-3 py-2 text-xs text-slate-200 hover:bg-slate-700"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
              بروزرسانی
            </button>
          </div>
        </header>

        <nav className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { href: '/admin/students', label: 'مدیریت دانش‌آموزان و قفل معلم', icon: Users },
            { href: '/admin/teachers', label: 'مدیریت اساتید و معلمان', icon: GraduationCap },
            { href: '/admin/roles', label: 'ماتریس نقش‌ها و RBAC', icon: Shield },
            { href: '/admin/settings', label: 'تنظیمات کلی سایت', icon: Settings },
          ].map((navItem) => {
            const Icon = navItem.icon;
            return (
              <Link
                key={navItem.href}
                href={navItem.href}
                className="group flex items-center justify-between rounded-2xl border border-white/10 bg-slate-900/60 px-4 py-3 text-xs font-semibold text-slate-200 transition hover:border-indigo-400/50 hover:bg-slate-900"
              >
                <span className="flex items-center gap-2">
                  <Icon className="h-4 w-4 text-indigo-400" />
                  {navItem.label}
                </span>
                <ArrowLeft className="h-3.5 w-3.5 text-slate-500 transition group-hover:-translate-x-1 group-hover:text-indigo-300" />
              </Link>
            );
          })}
        </nav>

        {isStorageCritical && (
          <div className="flex items-center gap-3 rounded-2xl border border-rose-500/40 bg-rose-500/15 p-4 text-xs text-rose-100">
            <AlertTriangle className="h-5 w-5 shrink-0 text-rose-400" />
            <span>
              بیش از {toPersianDigits(usedPercent)}٪ از فضای ذخیره‌سازی مصرف شده است.
            </span>
          </div>
        )}

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-3xl border border-white/10 bg-slate-900/75 p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-400">کلاس‌های زنده فعال</span>
              <Radio className="h-5 w-5 animate-pulse text-rose-400" />
            </div>
            <p className="mt-3 text-3xl font-extrabold text-white">
              {toPersianDigits(summary.activeLiveSessions)}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              از مجموع {toPersianDigits(summary.totalClasses)} کلاس فعال
            </p>
          </div>

          <div className="rounded-3xl border border-white/10 bg-slate-900/75 p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-400">دانش‌آموزان و کاربران فعال</span>
              <Users className="h-5 w-5 text-cyan-400" />
            </div>
            <p className="mt-3 text-3xl font-extrabold text-white">
              {toPersianDigits(summary.totalStudents)}
            </p>
            <p className="mt-1 text-[11px] text-emerald-300">
              {toPersianDigits(summary.activeUsersLast24h)} کاربر فعال ۲۴ ساعت اخیر
            </p>
          </div>

          <div className="rounded-3xl border border-white/10 bg-slate-900/75 p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-400">اساتید و صف FFmpeg</span>
              <Video className="h-5 w-5 text-indigo-400" />
            </div>
            <p className="mt-3 text-3xl font-extrabold text-white">
              {toPersianDigits(summary.totalTeachers)}
            </p>
            <p className="mt-1 text-[11px] text-amber-300">
              صف پردازش ویدیو: {toPersianDigits(summary.pendingTranscodeJobs)} کار
            </p>
          </div>

          <div className="rounded-3xl border border-white/10 bg-slate-900/75 p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-400">فضای ذخیره‌سازی مصرفی</span>
              <HardDrive
                className={`h-5 w-5 ${isStorageCritical ? 'text-rose-400' : 'text-emerald-400'}`}
              />
            </div>
            <p className="mt-3 text-2xl font-extrabold text-white">
              {formatBytes(storage.totalUsedBytes)}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              {toPersianDigits(usedPercent)}٪ از {formatBytes(storage.quotaBytes)}
            </p>
          </div>
        </section>

        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-5 rounded-3xl border border-white/10 bg-slate-900/75 p-6 lg:col-span-5">
            <h2 className="flex items-center gap-2 text-sm font-bold text-white">
              <HardDrive className="h-4 w-4 text-cyan-400" />
              تفکیک باکت‌های MinIO
            </h2>

            <div className="flex h-4 w-full overflow-hidden rounded-full bg-slate-800">
              <div className="bg-indigo-500" style={{ width: `${(usedPercent * hlsPct) / 100}%` }} />
              <div className="bg-cyan-400" style={{ width: `${(usedPercent * filesPct) / 100}%` }} />
              <div className="bg-amber-400" style={{ width: `${(usedPercent * rawPct) / 100}%` }} />
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between rounded-2xl border border-white/5 bg-slate-950/60 p-3">
                <span className="text-indigo-300">ویدیوهای HLS</span>
                <strong>{formatBytes(storage.hlsVideosBytes)}</strong>
              </div>
              <div className="flex justify-between rounded-2xl border border-white/5 bg-slate-950/60 p-3">
                <span className="text-cyan-300">فایل‌ها و جزوات</span>
                <strong>{formatBytes(storage.classFilesBytes)}</strong>
              </div>
              <div className="flex justify-between rounded-2xl border border-white/5 bg-slate-950/60 p-3">
                <span className="text-amber-300">فایل‌های خام ضبط</span>
                <strong>{formatBytes(storage.rawRecordingsBytes)}</strong>
              </div>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-3xl border border-white/10 bg-slate-900/75 p-6 lg:col-span-7">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                <TrendingUp className="h-4 w-4 text-emerald-400" />
                روند روزانه دانش‌آموزان فعال
              </h2>
            </div>

            <div className="flex h-48 items-end gap-2 pt-4">
              {dailyActivity.slice(-14).map((day) => {
                const heightPct = Math.max(
                  6,
                  Math.round((day.activeStudents / maxDailyStudents) * 100),
                );
                const shortDate = new Date(day.date).toLocaleDateString('fa-IR', {
                  month: 'numeric',
                  day: 'numeric',
                });
                return (
                  <div
                    key={day.date}
                    className="group flex h-full flex-1 flex-col items-center justify-end gap-2"
                  >
                    <div className="relative flex w-full flex-1 items-end justify-center">
                      <div
                        style={{ height: `${heightPct}%` }}
                        className="w-full max-w-8 rounded-t-xl bg-gradient-to-t from-indigo-600 to-cyan-400 opacity-85 transition group-hover:opacity-100"
                      />
                      <div className="pointer-events-none absolute -top-11 z-10 hidden whitespace-nowrap rounded-lg border border-white/15 bg-slate-950 px-2 py-1 text-[10px] text-white group-hover:block">
                        {toPersianDigits(day.activeStudents)} دانش‌آموز | {toPersianDigits(day.sessionsHeld)} جلسه
                      </div>
                    </div>
                    <span className="text-[10px] text-slate-400">{shortDate}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section className="overflow-hidden rounded-3xl border border-white/10 bg-slate-900/75">
          <div className="border-b border-white/10 p-5">
            <h2 className="flex items-center gap-2 text-sm font-bold text-white">
              <FileStack className="h-4 w-4 text-indigo-400" />
              کلاس‌های پرمصرف از نظر فضای ذخیره‌سازی
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="border-b border-white/10 bg-slate-950/60 text-slate-400">
                <tr>
                  <th className="px-5 py-3.5">کلاس</th>
                  <th className="px-5 py-3.5">استاد</th>
                  <th className="px-5 py-3.5">ویدیوها</th>
                  <th className="px-5 py-3.5">فایل‌ها</th>
                  <th className="px-5 py-3.5">حجم کل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {topStorageClasses.map((row) => (
                  <tr key={row.classId} className="hover:bg-white/[0.02]">
                    <td className="px-5 py-3.5 font-semibold text-white">{row.title}</td>
                    <td className="px-5 py-3.5 text-slate-300">{row.teacherName}</td>
                    <td className="px-5 py-3.5">{toPersianDigits(row.recordingsCount)}</td>
                    <td className="px-5 py-3.5">{toPersianDigits(row.filesCount)}</td>
                    <td className="px-5 py-3.5 font-bold text-cyan-300">
                      {formatBytes(row.totalBytes)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
