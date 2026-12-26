'use client';

import React, { useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { FileText, Download, Clock, Loader2, ArrowRight } from 'lucide-react';
import { apiClient, toPersianDigits } from '@/lib/api-client';
import { PanelNavbar } from '@/components/layout/PanelNavbar';
import { SecureHlsPlayer } from '@/components/video-player/SecureHlsPlayer';

export default function StudentWatchRecordingPage() {
  const { recordingId } = useParams<{ recordingId: string }>();
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const { data: recording, isLoading } = useQuery<any>({
    queryKey: ['student-recording-detail', recordingId],
    queryFn: async () => (await apiClient.get(`/student/recordings/${recordingId}`)).data.data,
    enabled: Boolean(recordingId),
  });

  const handleDownloadFile = async (fileId: string) => {
    setDownloadingId(fileId);
    try {
      const { data } = await apiClient.get(`/student/files/${fileId}/download`);
      window.open(data.data.downloadUrl, '_blank', 'noopener,noreferrer');
    } finally {
      setDownloadingId(null);
    }
  };

  const formatSize = (bytes: number) => {
    const mb = bytes / (1024 * 1024);
    return mb >= 1
      ? `${toPersianDigits(mb.toFixed(1))} مگابایت`
      : `${toPersianDigits(Math.max(1, Math.round(bytes / 1024)))} کیلوبایت`;
  };

  if (isLoading || !recording) {
    return (
      <div className="min-h-screen bg-slate-950">
        <PanelNavbar role="STUDENT" />
        <div className="flex h-80 items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-indigo-400" />
        </div>
      </div>
    );
  }

  return (
    <div dir="rtl" className="min-h-screen bg-slate-950 text-slate-100">
      <PanelNavbar role="STUDENT" />

      <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-8">
        <div className="flex items-center justify-between">
          <Link
            href={
              recording.class?.id
                ? `/student/my-classes/${recording.class.id}`
                : '/student/my-classes'
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-900/70 px-3 py-1.5 text-xs font-semibold text-slate-300 transition hover:text-white"
          >
            <ArrowRight className="h-4 w-4" />
            بازگشت به کلاس {recording.class?.title}
          </Link>
          <span className="flex items-center gap-1 text-xs text-slate-400">
            <Clock className="h-3.5 w-3.5" />
            مدت: {toPersianDigits(Math.max(1, Math.ceil((recording.durationSeconds || 60) / 60)))} دقیقه
          </span>
        </div>

        <SecureHlsPlayer recordingId={recording.id} title={recording.title} />

        <section className="rounded-3xl border border-white/10 bg-slate-900/70 p-5">
          <h3 className="mb-4 flex items-center gap-2 text-base font-bold text-white">
            <FileText className="h-5 w-5 text-indigo-400" />
            فایل‌ها، جزوات و اسلایدهای این جلسه
          </h3>

          {!recording.files?.length ? (
            <p className="text-xs text-slate-400">فایلی برای این جلسه ضمیمه نشده است.</p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {recording.files.map((file: any) => (
                <div
                  key={file.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-slate-950/60 p-3.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-white">{file.originalName}</p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {file.fileExtension.toUpperCase()} • {formatSize(file.sizeBytes)}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={downloadingId === file.id}
                    onClick={() => void handleDownloadFile(file.id)}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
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
        </section>
      </div>
    </div>
  );
}
