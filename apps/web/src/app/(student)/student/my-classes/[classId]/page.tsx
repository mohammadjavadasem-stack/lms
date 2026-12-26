'use client';

import React, { useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Calendar,
  Clock,
  Download,
  FileCheck2,
  FileText,
  GraduationCap,
  Loader2,
  Play,
  Radio,
  Award,
  Video,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { apiClient, toPersianDigits } from '@/lib/api-client';
import { PanelNavbar } from '@/components/layout/PanelNavbar';

export default function StudentClassSessionsPage() {
  const { classId } = useParams<{ classId: string }>();
  const [openSessionKey, setOpenSessionKey] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const { data: classes = [], isLoading } = useQuery<any[]>({
    queryKey: ['student-my-classes'],
    queryFn: async () => (await apiClient.get('/student/my-classes')).data.data,
    refetchInterval: 20000,
  });

  const cls = classes.find((c) => c.classId === classId);

  const formatDate = (dateStr?: string | null) => {
    if (!dateStr) return 'تاریخ نامشخص';
    try {
      return new Date(dateStr).toLocaleDateString('fa-IR', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });
    } catch {
      return dateStr;
    }
  };

  const formatSize = (bytes: number) => {
    const mb = Number(bytes || 0) / (1024 * 1024);
    return mb >= 1
      ? `${toPersianDigits(mb.toFixed(1))} مگابایت`
      : `${toPersianDigits(Math.max(1, Math.round(Number(bytes || 0) / 1024)))} کیلوبایت`;
  };

  const handleDownloadFile = async (fileId: string) => {
    setDownloadingId(fileId);
    try {
      const { data } = await apiClient.get(`/student/files/${fileId}/download`);
      if (data?.data?.downloadUrl) {
        window.open(data.data.downloadUrl, '_blank', 'noopener,noreferrer');
      }
    } finally {
      setDownloadingId(null);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-950">
        <PanelNavbar role="STUDENT" />
        <div className="flex h-80 items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-indigo-400" />
        </div>
      </div>
    );
  }

  if (!cls) {
    return (
      <div dir="rtl" className="min-h-screen bg-slate-950 text-slate-100">
        <PanelNavbar role="STUDENT" />
        <div className="mx-auto max-w-4xl px-4 py-16 text-center">
          <p className="text-sm text-slate-300">این کلاس یافت نشد یا در آن ثبت‌نام نکرده‌اید.</p>
          <Link
            href="/student/my-classes"
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white"
          >
            <ArrowRight className="h-4 w-4" />
            بازگشت به کلاس‌های من
          </Link>
        </div>
      </div>
    );
  }

  const sessions: any[] = cls.sessions || [];
  const standaloneRecordings: any[] = (cls.recordings || []).filter((r: any) => !r.sessionId);
  const standaloneFiles: any[] = (cls.files || []).filter(
    (f: any) => !f.sessionId && !f.recordingId,
  );

  return (
    <div dir="rtl" className="min-h-screen bg-slate-950 text-slate-100">
      <PanelNavbar role="STUDENT" />

      <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-8">
        <Link
          href="/student/my-classes"
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-900/70 px-3.5 py-2 text-xs font-semibold text-slate-300 hover:text-white"
        >
          <ArrowRight className="h-4 w-4" />
          بازگشت به لیست کلاس‌های من
        </Link>

        {/* هدر کلاس با تصویر استاد */}
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-white/10 bg-slate-900/80 p-6">
          <div className="flex items-center gap-4">
            {cls.teacherAvatarUrl ? (
              <img
                src={cls.teacherAvatarUrl}
                alt={cls.teacherName}
                className="h-16 w-16 shrink-0 rounded-2xl border border-white/15 object-cover shadow-md sm:h-20 sm:w-20"
              />
            ) : (
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-300 sm:h-20 sm:w-20">
                <GraduationCap className="h-8 w-8" />
              </div>
            )}
            <div>
              <span className="rounded-lg bg-indigo-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-300">
                {cls.subject?.title}
              </span>
              <h1 className="mt-2 text-lg font-extrabold text-white sm:text-xl">{cls.title}</h1>
              <p className="mt-0.5 text-xs font-medium text-cyan-300">استاد {cls.teacherName}</p>
            </div>
          </div>

          {cls.liveSessions?.length > 0 && (
            <Link
              href={`/student/live/${cls.liveSessions[0].id}`}
              className="inline-flex items-center gap-2 rounded-2xl bg-rose-600 px-5 py-3 text-xs font-bold text-white hover:bg-rose-500"
            >
              <Radio className="h-4 w-4 animate-pulse" />
              ورود به کلاس زنده
            </Link>
          )}
        </header>

        {/* لیست جلسات برگزارشده به ترتیب جلسه و تاریخ */}
        <section className="space-y-3 rounded-3xl border border-white/10 bg-slate-900/75 p-6">
          <h2 className="flex items-center gap-2 text-sm font-bold text-white">
            <Calendar className="h-4 w-4 text-indigo-400" />
            جلسات کلاس به ترتیب تاریخ ({toPersianDigits(sessions.length)})
          </h2>

          {sessions.length === 0 ? (
            <p className="text-xs text-slate-400">هنوز جلسه‌ای برای این کلاس ثبت نشده است.</p>
          ) : (
            <div className="space-y-3">
              {sessions.map((session, idx) => {
                const key = `session-${session.id}`;
                const isOpen = openSessionKey === key;
                const recIds = new Set((session.recordings || []).map((r: any) => r.id));
                const sessionFiles = (cls.files || []).filter(
                  (f: any) => f.sessionId === session.id || (f.recordingId && recIds.has(f.recordingId)),
                );

                return (
                  <div
                    key={session.id}
                    className="overflow-hidden rounded-2xl border border-white/10 bg-slate-950/60"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenSessionKey(isOpen ? null : key)}
                      className="flex w-full items-center justify-between gap-3 p-4 text-right transition hover:bg-white/5"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600/20 text-xs font-extrabold text-indigo-300">
                          {toPersianDigits(idx + 1)}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-white">
                            جلسه {toPersianDigits(idx + 1)}: {session.title}
                          </p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3 w-3" />
                              {formatDate(session.actualStartedAt || session.scheduledStartAt)}
                            </span>
                            <span>
                              {toPersianDigits(session.recordings?.length || 0)} ویدیو
                            </span>
                            <span>{toPersianDigits(sessionFiles.length)} فایل جزوه</span>
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {session.status === 'LIVE' && (
                          <span className="rounded-full bg-rose-500/20 px-2.5 py-0.5 text-[10px] font-bold text-rose-300">
                            زنده
                          </span>
                        )}
                        {isOpen ? (
                          <ChevronUp className="h-4 w-4 text-slate-400" />
                        ) : (
                          <ChevronDown className="h-4 w-4 text-slate-400" />
                        )}
                      </div>
                    </button>

                    {isOpen && (
                      <div className="space-y-4 border-t border-white/10 p-4">
                        {/* ویدیوهای جلسه */}
                        <div className="space-y-2">
                          <p className="text-xs font-bold text-slate-300">ویدیوهای این جلسه:</p>
                          {!session.recordings?.length ? (
                            <p className="text-xs text-slate-500">
                              ویدیویی برای این جلسه آماده یا منتشر نشده است.
                            </p>
                          ) : (
                            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                              {session.recordings.map((rec: any) => (
                                <Link
                                  key={rec.id}
                                  href={`/student/watch/${rec.id}`}
                                  className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-slate-900/70 p-3 transition hover:border-indigo-400/50"
                                >
                                  <div className="min-w-0">
                                    <p className="truncate text-xs font-bold text-white">
                                      {rec.title}
                                    </p>
                                    <p className="mt-1 flex items-center gap-1 text-[10px] text-slate-400">
                                      <Clock className="h-3 w-3" />
                                      {toPersianDigits(
                                        Math.max(1, Math.ceil((rec.durationSeconds || 60) / 60)),
                                      )}{' '}
                                      دقیقه
                                    </p>
                                  </div>
                                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white">
                                    <Play className="h-4 w-4" />
                                  </span>
                                </Link>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* جزوات و فایل‌های جلسه */}
                        <div className="space-y-2 border-t border-white/10 pt-3">
                          <p className="text-xs font-bold text-slate-300">فایل‌ها و جزوات این جلسه:</p>
                          {sessionFiles.length === 0 ? (
                            <p className="text-xs text-slate-500">فایلی برای این جلسه ثبت نشده است.</p>
                          ) : (
                            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                              {sessionFiles.map((file: any) => (
                                <div
                                  key={file.id}
                                  className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-slate-900/70 p-3"
                                >
                                  <div className="flex min-w-0 items-center gap-2">
                                    <FileText className="h-4 w-4 shrink-0 text-emerald-400" />
                                    <div className="min-w-0">
                                      <p className="truncate text-xs font-semibold text-white">
                                        {file.originalName}
                                      </p>
                                      <p className="text-[10px] text-slate-400">
                                        {file.fileExtension?.toUpperCase()} • {formatSize(file.sizeBytes)}
                                      </p>
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    disabled={downloadingId === file.id}
                                    onClick={() => void handleDownloadFile(file.id)}
                                    className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-indigo-500"
                                  >
                                    {downloadingId === file.id ? (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                      <Download className="h-3.5 w-3.5" />
                                    )}
                                    دانلود
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* ویدیوهای آپلودشده مستقل توسط استاد */}
        {standaloneRecordings.length > 0 && (
          <section className="space-y-3 rounded-3xl border border-white/10 bg-slate-900/75 p-6">
            <h2 className="flex items-center gap-2 text-sm font-bold text-white">
              <Video className="h-4 w-4 text-cyan-400" />
              ویدیوهای آموزشی آپلودشده توسط استاد ({toPersianDigits(standaloneRecordings.length)})
            </h2>

            <div className="space-y-3">
              {standaloneRecordings.map((rec: any) => {
                const key = `rec-${rec.id}`;
                const isOpen = openSessionKey === key;
                const recFiles = rec.files || [];

                return (
                  <div
                    key={rec.id}
                    className="overflow-hidden rounded-2xl border border-white/10 bg-slate-950/60"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenSessionKey(isOpen ? null : key)}
                      className="flex w-full items-center justify-between gap-3 p-4 text-right transition hover:bg-white/5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-white">{rec.title}</p>
                        <p className="mt-0.5 flex items-center gap-3 text-[11px] text-slate-400">
                          <span>{formatDate(rec.createdAt)}</span>
                          <span>
                            {toPersianDigits(Math.max(1, Math.ceil((rec.durationSeconds || 60) / 60)))} دقیقه
                          </span>
                          <span>{toPersianDigits(recFiles.length)} فایل ضمیمه</span>
                        </p>
                      </div>
                      {isOpen ? (
                        <ChevronUp className="h-4 w-4 text-slate-400" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-slate-400" />
                      )}
                    </button>

                    {isOpen && (
                      <div className="space-y-3 border-t border-white/10 p-4">
                        <Link
                          href={`/student/watch/${rec.id}`}
                          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-500"
                        >
                          <Play className="h-4 w-4" />
                          پخش ویدیو و مشاهده جزئیات
                        </Link>

                        {recFiles.length > 0 && (
                          <div className="grid grid-cols-1 gap-2.5 pt-2 sm:grid-cols-2">
                            {recFiles.map((file: any) => (
                              <div
                                key={file.id}
                                className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-slate-900/70 p-3"
                              >
                                <div className="flex min-w-0 items-center gap-2">
                                  <FileText className="h-4 w-4 shrink-0 text-emerald-400" />
                                  <div className="min-w-0">
                                    <p className="truncate text-xs font-semibold text-white">
                                      {file.originalName}
                                    </p>
                                    <p className="text-[10px] text-slate-400">
                                      {file.fileExtension?.toUpperCase()} • {formatSize(file.sizeBytes)}
                                    </p>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  disabled={downloadingId === file.id}
                                  onClick={() => void handleDownloadFile(file.id)}
                                  className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-indigo-500"
                                >
                                  {downloadingId === file.id ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <Download className="h-3.5 w-3.5" />
                                  )}
                                  دانلود
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* فایل‌های عمومی کلاس */}
        {standaloneFiles.length > 0 && (
          <section className="space-y-3 rounded-3xl border border-white/10 bg-slate-900/75 p-6">
            <h2 className="flex items-center gap-2 text-sm font-bold text-white">
              <FileText className="h-4 w-4 text-emerald-400" />
              جزوات و فایل‌های عمومی کلاس
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {standaloneFiles.map((file: any) => (
                <div
                  key={file.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-slate-950/60 p-3.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-white">{file.originalName}</p>
                    <p className="mt-0.5 text-[10px] text-slate-400">
                      {file.fileExtension?.toUpperCase()} • {formatSize(file.sizeBytes)}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={downloadingId === file.id}
                    onClick={() => void handleDownloadFile(file.id)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-500"
                  >
                    {downloadingId === file.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Download className="h-3.5 w-3.5" />
                    )}
                    دانلود
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* آزمون‌های کلاس */}
        <section className="space-y-3 rounded-3xl border border-white/10 bg-slate-900/75 p-6">
          <h2 className="flex items-center gap-2 text-sm font-bold text-white">
            <FileCheck2 className="h-4 w-4 text-amber-400" />
            آزمون‌های کلاس ({toPersianDigits(cls.exams?.length || 0)})
          </h2>
          {!cls.exams?.length ? (
            <p className="text-xs text-slate-500">آزمونی ثبت نشده است.</p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {cls.exams.map((ex: any) => {
                const finished =
                  ex.attempt?.status === 'SUBMITTED' || ex.attempt?.status === 'GRADED';
                return (
                  <div
                    key={ex.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-slate-950/60 p-3.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-white">{ex.title}</p>
                      <p className="mt-1 text-[10px] text-slate-400">
                        {toPersianDigits(ex.durationMinutes)} دقیقه • بارم کل{' '}
                        {toPersianDigits(ex.totalScore)}
                      </p>
                    </div>
                    {finished ? (
                      <Link
                        href={`/student/exams/${ex.id}/result`}
                        className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300"
                      >
                        <Award className="h-3.5 w-3.5" />
                        کارنامه ({toPersianDigits(ex.attempt.obtainedScore ?? 0)})
                      </Link>
                    ) : (
                      <Link
                        href={`/student/exams/${ex.id}`}
                        className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
                      >
                        <FileCheck2 className="h-3.5 w-3.5" />
                        شرکت در آزمون
                      </Link>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
