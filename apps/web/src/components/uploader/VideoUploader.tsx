'use client';

import React, { useState, useRef, useCallback } from 'react';
import {
  Film,
  UploadCloud,
  X,
  Pause,
  Play,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  Loader2,
} from 'lucide-react';
import { apiClient, toPersianDigits } from '@/lib/api-client';

const ALLOWED_VIDEO_EXTENSIONS = ['mp4', 'mkv', 'webm', 'mov', 'avi', 'm4v'];
const MAX_VIDEO_SIZE_MB = 2048;
const MAX_CHUNK_RETRIES = 3;

type UploadStatus = 'IDLE' | 'UPLOADING' | 'PAUSED' | 'COMPLETING' | 'DONE' | 'ERROR';

interface VideoUploaderProps {
  classId: string;
  onUploadComplete?: () => void;
}

export function VideoUploader({ classId, onUploadComplete }: VideoUploaderProps) {
  const [title, setTitle] = useState('');
  const [isPublished, setIsPublished] = useState(true);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [status, setStatus] = useState<UploadStatus>('IDLE');
  const [progress, setProgress] = useState(0);
  const [uploadedBytes, setUploadedBytes] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const stateRef = useRef<{
    paused: boolean;
    aborted: boolean;
    controller?: AbortController;
    uploadId?: string;
    storageKey?: string;
    partSize: number;
    completedParts: Array<{ partNumber: number; eTag: string }>;
  }>({
    paused: false,
    aborted: false,
    partSize: 5 * 1024 * 1024,
    completedParts: [],
  });

  const formatBytes = (bytes: number) => {
    const mb = bytes / (1024 * 1024);
    if (mb >= 1024) return `${toPersianDigits((mb / 1024).toFixed(2))} گیگابایت`;
    if (mb >= 1) return `${toPersianDigits(mb.toFixed(1))} مگابایت`;
    return `${toPersianDigits(Math.max(1, Math.round(bytes / 1024)))} کیلوبایت`;
  };

  const handleSelectFile = (file: File | undefined) => {
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!ALLOWED_VIDEO_EXTENSIONS.includes(ext)) {
      setError(`فرمت .${ext} پشتیبانی نمی‌شود. فرمت‌های مجاز: MP4, MKV, WebM, MOV, AVI`);
      return;
    }
    if (file.size === 0 || file.size > MAX_VIDEO_SIZE_MB * 1024 * 1024) {
      setError(`حجم ویدیو باید کمتر از ${toPersianDigits(MAX_VIDEO_SIZE_MB)} مگابایت باشد`);
      return;
    }
    setError(null);
    setSelectedFile(file);
    setStatus('IDLE');
    setProgress(0);
    setUploadedBytes(0);
    stateRef.current = {
      paused: false,
      aborted: false,
      partSize: 5 * 1024 * 1024,
      completedParts: [],
    };
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^.]+$/, ''));
    }
  };

  const uploadPartWithRetry = async (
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
          throw new Error('هدر ETag از MinIO دریافت نشد');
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

  const startOrResumeUpload = useCallback(async () => {
    if (!selectedFile) return;
    const ctrl = new AbortController();
    stateRef.current.paused = false;
    stateRef.current.aborted = false;
    stateRef.current.controller = ctrl;

    setStatus('UPLOADING');
    setError(null);

    try {
      if (!stateRef.current.uploadId || !stateRef.current.storageKey) {
        const { data: initRes } = await apiClient.post('/teacher/recordings/upload/init', {
          classId,
          fileName: selectedFile.name,
          mimeType: selectedFile.type || 'video/mp4',
          sizeBytes: selectedFile.size,
        });
        stateRef.current.uploadId = initRes.data.uploadId;
        stateRef.current.storageKey = initRes.data.storageKey;
        stateRef.current.partSize = initRes.data.partSize || 5 * 1024 * 1024;
      }

      const { uploadId, storageKey, partSize, completedParts } = stateRef.current;
      const totalParts = Math.ceil(selectedFile.size / partSize);
      const doneSet = new Set(completedParts.map((p) => p.partNumber));

      for (let partNumber = 1; partNumber <= totalParts; partNumber++) {
        if (doneSet.has(partNumber)) continue;
        if (stateRef.current.aborted) return;
        if (stateRef.current.paused) {
          setStatus('PAUSED');
          return;
        }

        const start = (partNumber - 1) * partSize;
        const end = Math.min(start + partSize, selectedFile.size);
        const chunk = selectedFile.slice(start, end);

        const { data: signRes } = await apiClient.post('/teacher/recordings/upload/sign-part', {
          storageKey,
          uploadId,
          partNumber,
        });

        const eTag = await uploadPartWithRetry(signRes.data.presignedUrl, chunk, ctrl.signal);
        completedParts.push({ partNumber, eTag });

        const uploaded = Math.min(selectedFile.size, completedParts.length * partSize);
        setUploadedBytes(uploaded);
        setProgress(Math.min(99, Math.round((completedParts.length / totalParts) * 100)));
      }

      setStatus('COMPLETING');
      setProgress(99);

      await apiClient.post('/teacher/recordings/upload/complete', {
        classId,
        storageKey,
        uploadId,
        parts: completedParts,
        title: title.trim() || selectedFile.name.replace(/\.[^.]+$/, ''),
        isPublished,
        originalName: selectedFile.name,
        sizeBytes: selectedFile.size,
      });

      setStatus('DONE');
      setProgress(100);
      setUploadedBytes(selectedFile.size);
      onUploadComplete?.();

      setTimeout(() => {
        setSelectedFile(null);
        setTitle('');
        setStatus('IDLE');
        setProgress(0);
        setUploadedBytes(0);
      }, 1800);
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        if (stateRef.current.paused) setStatus('PAUSED');
        return;
      }
      setError(err.response?.data?.message || err.message || 'خطا در آپلود ویدیو');
      setStatus('ERROR');
    }
  }, [classId, selectedFile, title, isPublished, onUploadComplete]);

  const handlePause = () => {
    stateRef.current.paused = true;
    stateRef.current.controller?.abort();
  };

  const handleCancel = () => {
    stateRef.current.aborted = true;
    stateRef.current.controller?.abort();
    if (stateRef.current.uploadId && stateRef.current.storageKey && status !== 'DONE') {
      apiClient
        .post('/teacher/recordings/upload/abort', {
          storageKey: stateRef.current.storageKey,
          uploadId: stateRef.current.uploadId,
        })
        .catch(() => undefined);
    }
    setSelectedFile(null);
    setStatus('IDLE');
    setProgress(0);
    setUploadedBytes(0);
    setError(null);
  };

  return (
    <section
      dir="rtl"
      className="space-y-4 rounded-3xl border border-indigo-400/20 bg-slate-900/75 p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Film className="h-5 w-5 text-cyan-400" />
          <h2 className="text-sm font-bold text-white">آپلود ویدیو آموزشی (به جز ضبط کلاس زنده)</h2>
        </div>
        <span className="text-[11px] text-slate-400">
          تبدیل خودکار به HLS رمزنگاری‌شده AES-128
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <input
          type="text"
          placeholder="عنوان ویدیو (مثلاً جلسه حل تمرین فصل دوم)"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          disabled={status === 'UPLOADING' || status === 'COMPLETING'}
          className="rounded-xl border border-white/15 bg-slate-950 px-3.5 py-2.5 text-xs text-white outline-none focus:border-indigo-400 sm:col-span-2"
        />
        <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-slate-950/60 px-3.5 py-2.5 text-xs text-slate-300">
          <input
            type="checkbox"
            checked={isPublished}
            onChange={(e) => setIsPublished(e.target.checked)}
            disabled={status === 'UPLOADING' || status === 'COMPLETING'}
            className="h-4 w-4 accent-indigo-500"
          />
          انتشار خودکار برای دانش‌آموزان
        </label>
      </div>

      {!selectedFile ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleSelectFile(e.dataTransfer.files?.[0]);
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
            className="hidden"
            accept={ALLOWED_VIDEO_EXTENSIONS.map((e) => `.${e}`).join(',')}
            onChange={(e) => {
              handleSelectFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <div className="mx-auto mb-2.5 flex h-11 w-11 items-center justify-center rounded-2xl border border-cyan-400/30 bg-cyan-500/15 text-cyan-300">
            <UploadCloud className="h-5 w-5" />
          </div>
          <p className="text-xs font-semibold text-white">
            فایل ویدیویی را اینجا بکشید و رها کنید یا برای انتخاب کلیک کنید
          </p>
          <p className="mt-1.5 text-[11px] text-slate-400">
            فرمت‌های مجاز: MP4، MKV، WebM، MOV، AVI — حداکثر ۲ گیگابایت
          </p>
        </div>
      ) : (
        <div className="space-y-3 rounded-2xl border border-white/10 bg-slate-950/70 p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-white">{selectedFile.name}</p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {formatBytes(uploadedBytes)} از {formatBytes(selectedFile.size)}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {status === 'IDLE' && (
                <button
                  type="button"
                  onClick={() => void startOrResumeUpload()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-500"
                >
                  <UploadCloud className="h-3.5 w-3.5" />
                  شروع آپلود ویدیو
                </button>
              )}
              {status === 'UPLOADING' && (
                <button
                  type="button"
                  onClick={handlePause}
                  className="rounded-lg border border-white/10 bg-slate-800 p-2 text-slate-200"
                >
                  <Pause className="h-3.5 w-3.5" />
                </button>
              )}
              {status === 'PAUSED' && (
                <button
                  type="button"
                  onClick={() => void startOrResumeUpload()}
                  className="rounded-lg border border-cyan-400/30 bg-cyan-500/15 p-2 text-cyan-300"
                >
                  <Play className="h-3.5 w-3.5" />
                </button>
              )}
              {status === 'ERROR' && (
                <button
                  type="button"
                  onClick={() => void startOrResumeUpload()}
                  className="rounded-lg border border-amber-400/30 bg-amber-500/15 p-2 text-amber-300"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              )}
              {status === 'COMPLETING' && (
                <span className="flex items-center gap-1.5 text-xs text-cyan-300">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ارسال به صف پردازش...
                </span>
              )}
              {status === 'DONE' && (
                <span className="flex items-center gap-1 text-xs font-semibold text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" />
                  آپلود شد! در حال تبدیل...
                </span>
              )}
              {status !== 'COMPLETING' && (
                <button
                  type="button"
                  onClick={handleCancel}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-rose-300"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {status !== 'IDLE' && (
            <div className="flex items-center gap-3">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    status === 'DONE'
                      ? 'bg-emerald-500'
                      : status === 'ERROR'
                        ? 'bg-rose-500'
                        : 'bg-gradient-to-l from-cyan-400 to-indigo-500'
                  }`}
                  style={{ width: `${progress}%` }}
                />
              </div>
              <span className="w-10 text-left text-[11px] font-bold text-slate-300">
                {toPersianDigits(progress)}٪
              </span>
            </div>
          )}
        </div>
      )}

      {error && (
        <div className="flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </section>
  );
}
