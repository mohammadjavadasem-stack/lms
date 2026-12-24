'use client';

import React, { useState, useRef, useCallback } from 'react';
import {
  UploadCloud,
  FileText,
  X,
  Pause,
  Play,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  Loader2,
} from 'lucide-react';
import { apiClient, toPersianDigits } from '@/lib/api-client';

const ALLOWED_EXTENSIONS = [
  'pdf',
  'pptx',
  'ppt',
  'docx',
  'doc',
  'xlsx',
  'zip',
  'rar',
  'png',
  'jpg',
  'jpeg',
  'mp3',
];
const MAX_FILE_SIZE_MB = 500;
const MAX_CHUNK_RETRIES = 3;

type UploadStatus = 'QUEUED' | 'UPLOADING' | 'PAUSED' | 'COMPLETING' | 'DONE' | 'ERROR';

interface UploadQueueItem {
  localId: string;
  file: File;
  status: UploadStatus;
  progress: number;
  uploadedBytes: number;
  currentPart: number;
  totalParts: number;
  uploadId?: string;
  storageKey?: string;
  partSize?: number;
  uploadedParts: Array<{ partNumber: number; eTag: string }>;
  error?: string;
}

interface ChunkedFileUploaderProps {
  classId: string;
  sessionId?: string;
  recordingId?: string;
  targetLabel?: string;
  onUploadComplete?: (uploadedFileRecord: any) => void;
}

export function ChunkedFileUploader({
  classId,
  sessionId,
  recordingId,
  targetLabel,
  onUploadComplete,
}: ChunkedFileUploaderProps) {
  const [queue, setQueue] = useState<UploadQueueItem[]>([]);
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const controlMapRef = useRef<
    Map<string, { paused: boolean; aborted: boolean; controller?: AbortController }>
  >(new Map());

  const updateItem = useCallback(
    (localId: string, updater: (item: UploadQueueItem) => UploadQueueItem) => {
      setQueue((prev) => prev.map((it) => (it.localId === localId ? updater(it) : it)));
    },
    [],
  );

  const formatBytes = (bytes: number) => {
    const mb = bytes / (1024 * 1024);
    if (mb >= 1) return `${toPersianDigits(mb.toFixed(1))} مگابایت`;
    return `${toPersianDigits(Math.max(1, Math.round(bytes / 1024)))} کیلوبایت`;
  };

  const uploadSinglePartWithRetry = async (
    url: string,
    chunk: Blob,
    signal: AbortSignal,
  ): Promise<string> => {
    let lastErr: unknown;
    for (let attempt = 1; attempt <= MAX_CHUNK_RETRIES; attempt++) {
      try {
        const res = await fetch(url, { method: 'PUT', body: chunk, signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const rawETag = res.headers.get('ETag') || res.headers.get('etag');
        if (!rawETag) {
          throw new Error('هدر ETag از MinIO دریافت نشد (CORS ExposeHeaders را بررسی کنید)');
        }
        return rawETag.replace(/"/g, '');
      } catch (err: any) {
        if (err?.name === 'AbortError') throw err;
        lastErr = err;
        if (attempt < MAX_CHUNK_RETRIES) {
          await new Promise((r) => setTimeout(r, attempt * 1500));
        }
      }
    }
    throw lastErr;
  };

  const runUpload = useCallback(
    async (itemSnapshot: UploadQueueItem) => {
      const localId = itemSnapshot.localId;
      const ctrlState = { paused: false, aborted: false, controller: new AbortController() };
      controlMapRef.current.set(localId, ctrlState);

      updateItem(localId, (it) => ({ ...it, status: 'UPLOADING', error: undefined }));

      try {
        let uploadId = itemSnapshot.uploadId;
        let storageKey = itemSnapshot.storageKey;
        let partSize = itemSnapshot.partSize || 5 * 1024 * 1024;
        const completedParts = [...itemSnapshot.uploadedParts];

        if (!uploadId || !storageKey) {
          const { data: initRes } = await apiClient.post('/teacher/files/multipart/init', {
            classId,
            sessionId,
            recordingId,
            fileName: itemSnapshot.file.name,
            mimeType: itemSnapshot.file.type || 'application/octet-stream',
            sizeBytes: itemSnapshot.file.size,
          });
          uploadId = initRes.data.uploadId;
          storageKey = initRes.data.storageKey;
          partSize = initRes.data.partSize;
          const totalParts = Math.ceil(itemSnapshot.file.size / partSize);
          updateItem(localId, (it) => ({ ...it, uploadId, storageKey, partSize, totalParts }));
        }

        const totalParts = Math.ceil(itemSnapshot.file.size / partSize);
        const donePartNumbers = new Set(completedParts.map((p) => p.partNumber));

        for (let partNumber = 1; partNumber <= totalParts; partNumber++) {
          if (donePartNumbers.has(partNumber)) continue;
          if (ctrlState.aborted) return;
          if (ctrlState.paused) {
            updateItem(localId, (it) => ({ ...it, status: 'PAUSED' }));
            return;
          }

          const start = (partNumber - 1) * partSize;
          const end = Math.min(start + partSize, itemSnapshot.file.size);
          const chunk = itemSnapshot.file.slice(start, end);

          const { data: signRes } = await apiClient.post('/teacher/files/multipart/sign-part', {
            storageKey,
            uploadId,
            partNumber,
          });

          const eTag = await uploadSinglePartWithRetry(
            signRes.data.presignedUrl,
            chunk,
            ctrlState.controller.signal,
          );

          completedParts.push({ partNumber, eTag });
          const uploadedBytes = Math.min(itemSnapshot.file.size, completedParts.length * partSize);
          const progress = Math.min(99, Math.round((completedParts.length / totalParts) * 100));

          updateItem(localId, (it) => ({
            ...it,
            currentPart: partNumber,
            totalParts,
            uploadedBytes,
            progress,
            uploadedParts: [...completedParts],
          }));
        }

        updateItem(localId, (it) => ({ ...it, status: 'COMPLETING', progress: 99 }));

        const { data: finalRes } = await apiClient.post('/teacher/files/multipart/complete', {
          classId,
          sessionId,
          recordingId,
          storageKey,
          uploadId,
          parts: completedParts,
          originalName: itemSnapshot.file.name,
          sizeBytes: itemSnapshot.file.size,
        });

        updateItem(localId, (it) => ({
          ...it,
          status: 'DONE',
          progress: 100,
          uploadedBytes: it.file.size,
        }));
        onUploadComplete?.(finalRes.data);
      } catch (err: any) {
        if (err?.name === 'AbortError') {
          if (ctrlState.paused) updateItem(localId, (it) => ({ ...it, status: 'PAUSED' }));
          return;
        }
        const message =
          err.response?.data?.message || err.message || 'خطا در آپلود فایل؛ دوباره تلاش کنید';
        updateItem(localId, (it) => ({ ...it, status: 'ERROR', error: message }));
      }
    },
    [classId, sessionId, recordingId, onUploadComplete, updateItem],
  );

  const enqueueFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const newItems: UploadQueueItem[] = [];
    Array.from(fileList).forEach((file) => {
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      const maxBytes = MAX_FILE_SIZE_MB * 1024 * 1024;
      let validationError: string | undefined;

      if (!ALLOWED_EXTENSIONS.includes(ext)) {
        validationError = `فرمت .${ext} مجاز نیست`;
      } else if (file.size === 0 || file.size > maxBytes) {
        validationError = `حجم فایل باید کمتر از ${toPersianDigits(MAX_FILE_SIZE_MB)} مگابایت باشد`;
      }

      newItems.push({
        localId: crypto.randomUUID(),
        file,
        status: validationError ? 'ERROR' : 'QUEUED',
        progress: 0,
        uploadedBytes: 0,
        currentPart: 0,
        totalParts: Math.max(1, Math.ceil(file.size / (5 * 1024 * 1024))),
        uploadedParts: [],
        error: validationError,
      });
    });

    setQueue((prev) => [...newItems, ...prev]);
    newItems.forEach((item) => {
      if (item.status === 'QUEUED') void runUpload(item);
    });
  };

  const handlePause = (localId: string) => {
    const ctrl = controlMapRef.current.get(localId);
    if (ctrl) {
      ctrl.paused = true;
      ctrl.controller?.abort();
    }
  };

  const handleCancelAndRemove = (item: UploadQueueItem) => {
    const ctrl = controlMapRef.current.get(item.localId);
    if (ctrl) {
      ctrl.aborted = true;
      ctrl.controller?.abort();
      controlMapRef.current.delete(item.localId);
    }

    if (item.uploadId && item.storageKey && item.status !== 'DONE') {
      apiClient
        .post('/teacher/files/multipart/abort', {
          storageKey: item.storageKey,
          uploadId: item.uploadId,
        })
        .catch(() => undefined);
    }
    setQueue((prev) => prev.filter((q) => q.localId !== item.localId));
  };

  return (
    <div dir="rtl" className="space-y-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          enqueueFiles(e.dataTransfer.files);
        }}
        onClick={() => fileInputRef.current?.click()}
        className={`cursor-pointer rounded-2xl border-2 border-dashed p-6 text-center transition ${
          isDragging
            ? 'border-cyan-400 bg-cyan-500/10'
            : 'border-white/15 bg-slate-950/50 hover:border-indigo-400/60 hover:bg-slate-900/60'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="hidden"
          accept={ALLOWED_EXTENSIONS.map((e) => `.${e}`).join(',')}
          onChange={(e) => {
            enqueueFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-indigo-400/30 bg-indigo-500/15 text-indigo-300">
          <UploadCloud className="h-6 w-6" />
        </div>
        <p className="text-sm font-semibold text-white">
          فایل‌ها را اینجا بکشید و رها کنید یا برای انتخاب کلیک کنید
        </p>
        {targetLabel && (
          <p className="mt-1 text-xs font-medium text-cyan-300">
            پیوست مستقیم به: {targetLabel}
          </p>
        )}
        <p className="mt-2 text-[11px] text-slate-400">
          فرمت‌های مجاز: PDF، پاورپوینت، Word، اکسل، ZIP، تصویر و صوت — حداکثر{' '}
          {toPersianDigits(MAX_FILE_SIZE_MB)} مگابایت
        </p>
      </div>

      {queue.length > 0 && (
        <div className="space-y-2.5">
          {queue.map((item) => (
            <div
              key={item.localId}
              className="rounded-2xl border border-white/10 bg-slate-900/80 p-3.5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-800 text-indigo-300">
                    <FileText className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-white">{item.file.name}</p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {formatBytes(item.uploadedBytes)} از {formatBytes(item.file.size)}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {item.status === 'UPLOADING' && (
                    <button
                      type="button"
                      onClick={() => handlePause(item.localId)}
                      className="rounded-lg border border-white/10 bg-slate-800 p-1.5 text-slate-300 hover:text-white"
                    >
                      <Pause className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {item.status === 'PAUSED' && (
                    <button
                      type="button"
                      onClick={() => void runUpload(item)}
                      className="rounded-lg border border-cyan-400/30 bg-cyan-500/15 p-1.5 text-cyan-300"
                    >
                      <Play className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {item.status === 'ERROR' && item.uploadId && (
                    <button
                      type="button"
                      onClick={() => void runUpload(item)}
                      className="rounded-lg border border-amber-400/30 bg-amber-500/15 p-1.5 text-amber-300"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {item.status === 'COMPLETING' && (
                    <span className="flex items-center gap-1 text-[11px] text-cyan-300">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      بررسی امنیتی...
                    </span>
                  )}
                  {item.status === 'DONE' && (
                    <span className="flex items-center gap-1 text-[11px] font-medium text-emerald-300">
                      <CheckCircle2 className="h-4 w-4" />
                      آپلود شد
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => handleCancelAndRemove(item)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-rose-300"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="mt-3 flex items-center gap-3">
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      item.status === 'DONE'
                        ? 'bg-emerald-500'
                        : item.status === 'ERROR'
                          ? 'bg-rose-500'
                          : item.status === 'PAUSED'
                            ? 'bg-amber-400'
                            : 'bg-gradient-to-l from-cyan-400 to-indigo-500'
                    }`}
                    style={{ width: `${item.progress}%` }}
                  />
                </div>
                <span className="w-10 text-left text-[11px] font-bold text-slate-300">
                  {toPersianDigits(item.progress)}٪
                </span>
              </div>

              {item.error && (
                <div className="mt-2 flex items-center gap-1.5 text-[11px] text-rose-300">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{item.error}</span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
