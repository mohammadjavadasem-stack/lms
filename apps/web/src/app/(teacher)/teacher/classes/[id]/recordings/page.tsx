'use client';

import React, { useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Video,
  Paperclip,
  Trash2,
  Eye,
  EyeOff,
  Pencil,
  Check,
  X,
  Play,
  Clock,
  HardDrive,
  FileText,
  Loader2,
  ArrowRight,
  AlertTriangle,
  Radio,
  Sparkles,
  ExternalLink,
} from 'lucide-react';
import { apiClient, toPersianDigits } from '@/lib/api-client';
import { PanelNavbar } from '@/components/layout/PanelNavbar';
import { ChunkedFileUploader } from '@/components/uploader/ChunkedFileUploader';
import { VideoUploader } from '@/components/uploader/VideoUploader';
import { SecureHlsPlayer } from '@/components/video-player/SecureHlsPlayer';

type RecordingStatus = 'RECORDING' | 'UPLOADED' | 'PROCESSING' | 'READY' | 'FAILED';

interface AttachedFile {
  id: string;
  originalName: string;
  fileExtension: string;
  sizeBytes: number;
  downloadCount: number;
  createdAt: string;
}

interface TeacherRecordingItem {
  id: string;
  sessionId?: string | null;
  classId: string;
  title: string;
  durationSeconds: number;
  fileSizeBytes: number;
  status: RecordingStatus;
  errorMessage?: string | null;
  isPublished: boolean;
  createdAt: string;
  session?: { id: string; title: string; scheduledStartAt: string } | null;
  files: AttachedFile[];
}

const STATUS_BADGE: Record<
  RecordingStatus,
  { label: string; className: string; spin?: boolean }
> = {
  RECORDING: {
    label: 'در حال ضبط زنده',
    className: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
  },
  UPLOADED: {
    label: 'در صف پردازش HLS',
    className: 'border-amber-400/35 bg-amber-500/15 text-amber-300',
    spin: true,
  },
  PROCESSING: {
    label: 'در حال تبدیل و رمزنگاری...',
    className: 'border-cyan-400/35 bg-cyan-500/15 text-cyan-300',
    spin: true,
  },
  READY: {
    label: 'آماده پخش',
    className: 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300',
  },
  FAILED: {
    label: 'خطا در پردازش',
    className: 'border-rose-500/40 bg-rose-500/20 text-rose-200',
  },
};

export default function TeacherClassRecordingsPage() {
  const { id: classId } = useParams<{ id: string }>();
  const queryClient = useQueryClient();

  const [expandedRecordingId, setExpandedRecordingId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [previewRecording, setPreviewRecording] = useState<TeacherRecordingItem | null>(null);
  const [openingFileId, setOpeningFileId] = useState<string | null>(null);

  const handlePreviewFile = async (fileId: string) => {
    setOpeningFileId(fileId);
    try {
      const { data } = await apiClient.get(`/student/files/${fileId}/download`);
      if (data?.data?.downloadUrl) {
        window.open(data.data.downloadUrl, '_blank', 'noopener,noreferrer');
      }
    } finally {
      setOpeningFileId(null);
    }
  };

  const { data: recordings = [], isLoading } = useQuery<TeacherRecordingItem[]>({
    queryKey: ['teacher-recordings', classId],
    queryFn: async () => {
      const { data } = await apiClient.get('/teacher/recordings', { params: { classId } });
      return data.data;
    },
    enabled: Boolean(classId),
    refetchInterval: (query) => {
      const list = query.state.data || [];
      const hasPending = list.some((r) =>
        ['RECORDING', 'UPLOADED', 'PROCESSING'].includes(r.status),
      );
      return hasPending ? 5000 : false;
    },
  });

  const updateRecordingMutation = useMutation({
    mutationFn: async (payload: { id: string; title?: string; isPublished?: boolean }) => {
      const { id, ...body } = payload;
      const { data } = await apiClient.patch(`/teacher/recordings/${id}`, body);
      return data.data;
    },
    onSuccess: () => {
      setEditingId(null);
      queryClient.invalidateQueries({ queryKey: ['teacher-recordings', classId] });
    },
  });

  const deleteRecordingMutation = useMutation({
    mutationFn: async (recordingId: string) => {
      await apiClient.delete(`/teacher/recordings/${recordingId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['teacher-recordings', classId] });
    },
  });

  const deleteFileMutation = useMutation({
    mutationFn: async (fileId: string) => {
      await apiClient.delete(`/teacher/files/${fileId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['teacher-recordings', classId] });
    },
  });

  const formatSize = (bytes: number) => {
    if (!bytes) return '۰ مگابایت';
    const mb = bytes / (1024 * 1024);
    if (mb >= 1024) return `${toPersianDigits((mb / 1024).toFixed(2))} گیگابایت`;
    if (mb >= 1) return `${toPersianDigits(mb.toFixed(1))} مگابایت`;
    return `${toPersianDigits(Math.max(1, Math.round(bytes / 1024)))} کیلوبایت`;
  };

  const formatDuration = (seconds: number) => {
    if (!seconds) return 'نامشخص';
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${toPersianDigits(mins)} دقیقه و ${toPersianDigits(secs)} ثانیه`;
  };

  const totalStorageBytes = recordings.reduce(
    (sum, rec) =>
      sum +
      Number(rec.fileSizeBytes || 0) +
      rec.files.reduce((fSum, f) => fSum + Number(f.sizeBytes || 0), 0),
    0,
  );

  return (
    <div dir="rtl" className="min-h-screen bg-slate-950 text-slate-100">
      <PanelNavbar role="TEACHER" />

      <div className="mx-auto max-w-6xl space-y-6 px-4 py-7 sm:px-8">
        <div className="flex flex-col justify-between gap-4 rounded-3xl border border-white/10 bg-slate-900/75 p-6 sm:flex-row sm:items-center">
          <div>
            <Link
              href="/teacher/classes"
              className="mb-2 inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white"
            >
              <ArrowRight className="h-3.5 w-3.5" />
              بازگشت به لیست کلاس‌های من
            </Link>
            <h1 className="flex items-center gap-2.5 text-xl font-bold text-white">
              <Video className="h-6 w-6 text-indigo-400" />
              مدیریت ویدیوهای ضبط‌شده و جزوات جلسات
            </h1>
          </div>

          <div className="flex shrink-0 gap-3">
            <div className="rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-center">
              <p className="text-[11px] text-slate-400">تعداد جلسات</p>
              <p className="mt-1 text-lg font-bold text-white">
                {toPersianDigits(recordings.length)}
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-center">
              <p className="text-[11px] text-slate-400">فضای مصرفی</p>
              <p className="mt-1 text-sm font-bold text-cyan-300">
                {formatSize(totalStorageBytes)}
              </p>
            </div>
          </div>
        </div>

        <VideoUploader
          classId={classId}
          onUploadComplete={() => {
            queryClient.invalidateQueries({ queryKey: ['teacher-recordings', classId] });
          }}
        />

        {isLoading ? (
          <div className="flex h-64 items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-indigo-400" />
          </div>
        ) : recordings.length === 0 ? (
          <div className="rounded-3xl border border-white/10 bg-slate-900/50 py-16 text-center">
            <Sparkles className="mx-auto mb-3 h-9 w-9 text-indigo-400/70" />
            <p className="text-sm font-semibold text-white">
              هنوز ویدیویی برای این کلاس ضبط نشده است
            </p>
            <p className="mt-1 text-xs text-slate-400">
              پس از پایان اولین کلاس زنده، ضبط جلسه به‌طور خودکار اینجا ظاهر می‌شود.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {recordings.map((rec) => {
              const badge = STATUS_BADGE[rec.status];
              const isExpanded = expandedRecordingId === rec.id;
              const isEditing = editingId === rec.id;

              return (
                <article
                  key={rec.id}
                  className="overflow-hidden rounded-3xl border border-white/10 bg-slate-900/75"
                >
                  <div className="flex flex-col justify-between gap-4 p-5 lg:flex-row lg:items-center">
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.className}`}
                        >
                          {rec.status === 'RECORDING' && <Radio className="h-3 w-3 animate-pulse" />}
                          {badge.spin && <Loader2 className="h-3 w-3 animate-spin" />}
                          {badge.label}
                        </span>
                        {rec.status === 'READY' && (
                          <span className="rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-[11px] text-indigo-300">
                            {rec.isPublished ? 'منتشرشده' : 'مخفی'}
                          </span>
                        )}
                      </div>

                      {isEditing ? (
                        <div className="flex max-w-lg items-center gap-2">
                          <input
                            type="text"
                            value={editingTitle}
                            onChange={(e) => setEditingTitle(e.target.value)}
                            className="flex-1 rounded-xl border border-indigo-400 bg-slate-950 px-3 py-1.5 text-sm text-white outline-none"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              updateRecordingMutation.mutate({
                                id: rec.id,
                                title: editingTitle.trim(),
                              })
                            }
                            className="rounded-xl bg-emerald-600 p-2 text-white"
                          >
                            <Check className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="rounded-xl bg-slate-800 p-2 text-slate-300"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <h2 className="truncate text-base font-bold text-white">{rec.title}</h2>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(rec.id);
                              setEditingTitle(rec.title);
                            }}
                            className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400">
                        <span className="flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" />
                          {formatDuration(rec.durationSeconds)}
                        </span>
                        <span className="flex items-center gap-1">
                          <HardDrive className="h-3.5 w-3.5" />
                          {formatSize(rec.fileSizeBytes)}
                        </span>
                        <span className="flex items-center gap-1 text-cyan-300">
                          <Paperclip className="h-3.5 w-3.5" />
                          {toPersianDigits(rec.files.length)} فایل ضمیمه
                        </span>
                      </div>

                      {rec.status === 'FAILED' && rec.errorMessage && (
                        <div className="flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                          <AlertTriangle className="h-4 w-4 shrink-0" />
                          <span>{rec.errorMessage}</span>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {rec.status === 'READY' && (
                        <>
                          <button
                            type="button"
                            onClick={() => setPreviewRecording(rec)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
                          >
                            <Play className="h-3.5 w-3.5" />
                            پیش‌نمایش
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateRecordingMutation.mutate({
                                id: rec.id,
                                isPublished: !rec.isPublished,
                              })
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-800 px-3 py-2 text-xs font-medium"
                          >
                            {rec.isPublished ? (
                              <>
                                <EyeOff className="h-3.5 w-3.5 text-amber-300" />
                                مخفی‌سازی
                              </>
                            ) : (
                              <>
                                <Eye className="h-3.5 w-3.5 text-emerald-300" />
                                انتشار
                              </>
                            )}
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => setExpandedRecordingId(isExpanded ? null : rec.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-800 px-3.5 py-2 text-xs font-semibold hover:bg-slate-700"
                      >
                        <Paperclip className="h-3.5 w-3.5 text-cyan-400" />
                        فایل‌ها ({toPersianDigits(rec.files.length)})
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`ویدیو «${rec.title}» حذف کامل شود؟`)) {
                            deleteRecordingMutation.mutate(rec.id);
                          }
                        }}
                        className="rounded-xl border border-rose-500/25 bg-rose-500/10 p-2 text-rose-300 hover:bg-rose-500/20"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="space-y-5 border-t border-white/10 bg-slate-950/60 p-5">
                      <div>
                        <h3 className="mb-3 text-xs font-bold text-slate-300">
                          فایل‌های متصل به این جلسه:
                        </h3>
                        {rec.files.length === 0 ? (
                          <p className="text-xs text-slate-500">فایلی ضمیمه نشده است.</p>
                        ) : (
                          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                            {rec.files.map((file) => (
                              <div
                                key={file.id}
                                className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-slate-900/80 px-3.5 py-2.5"
                              >
                                <button
                                  type="button"
                                  onClick={() => void handlePreviewFile(file.id)}
                                  className="flex min-w-0 flex-1 items-center gap-2.5 text-right hover:opacity-85"
                                  title="کلیک برای باز کردن و بررسی فایل"
                                >
                                  <FileText className="h-4 w-4 shrink-0 text-indigo-400" />
                                  <div className="min-w-0">
                                    <p className="truncate text-xs font-medium text-white underline-offset-2 hover:underline">
                                      {file.originalName}
                                    </p>
                                    <p className="text-[10px] text-slate-400">
                                      {file.fileExtension.toUpperCase()} • {formatSize(file.sizeBytes)}
                                    </p>
                                  </div>
                                </button>
                                <div className="flex shrink-0 items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={openingFileId === file.id}
                                    onClick={() => void handlePreviewFile(file.id)}
                                    title="مشاهده / دانلود فایل"
                                    className="rounded-lg p-1.5 text-cyan-300 hover:bg-white/10"
                                  >
                                    {openingFileId === file.id ? (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                      <ExternalLink className="h-3.5 w-3.5" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (window.confirm(`فایل «${file.originalName}» حذف شود؟`)) {
                                        deleteFileMutation.mutate(file.id);
                                      }
                                    }}
                                    className="rounded-lg p-1.5 text-slate-400 hover:text-rose-300"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <ChunkedFileUploader
                        classId={classId}
                        sessionId={rec.sessionId || undefined}
                        recordingId={rec.id}
                        targetLabel={rec.title}
                        onUploadComplete={() => {
                          queryClient.invalidateQueries({
                            queryKey: ['teacher-recordings', classId],
                          });
                        }}
                      />
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>

      {previewRecording && (
        <div
          dir="rtl"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-md"
          onClick={() => setPreviewRecording(null)}
        >
          <div
            className="w-full max-w-4xl rounded-3xl border border-white/15 bg-slate-900 p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-400">پیش‌نمایش استاد</span>
              <button type="button" onClick={() => setPreviewRecording(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <SecureHlsPlayer recordingId={previewRecording.id} title={previewRecording.title} />
          </div>
        </div>
      )}
    </div>
  );
}
