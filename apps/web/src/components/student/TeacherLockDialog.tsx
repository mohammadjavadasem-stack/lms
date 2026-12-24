'use client';

import React, { useState, useEffect } from 'react';
import { Lock, AlertTriangle, X, Loader2, UserCheck, BookOpen } from 'lucide-react';

export interface CatalogClassItem {
  id: string;
  title: string;
  description: string | null;
  maxCapacity: number;
  enrolledCount: number;
  scheduleInfo?: { days?: string[]; time?: string };
  subject: { id: string; title: string };
  teacher: {
    id: string;
    specialty: string | null;
    bio: string | null;
    fullName: string;
  };
  lockStatus: 'AVAILABLE' | 'LOCKED_TO_THIS' | 'LOCKED_TO_OTHER';
  lockedTeacherName?: string | null;
}

interface TeacherLockDialogProps {
  selectedClass: CatalogClassItem | null;
  isSubmitting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onConfirm: (classId: string) => void;
}

export function TeacherLockDialog({
  selectedClass,
  isSubmitting,
  errorMessage,
  onClose,
  onConfirm,
}: TeacherLockDialogProps) {
  const [acknowledged, setAcknowledged] = useState(false);

  useEffect(() => {
    setAcknowledged(false);
  }, [selectedClass?.id]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isSubmitting, onClose]);

  if (!selectedClass) return null;

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md"
      onClick={() => !isSubmitting && onClose()}
    >
      <div
        className="w-full max-w-lg rounded-3xl border border-amber-400/25 bg-slate-900 p-6 text-slate-100 shadow-2xl sm:p-7"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-amber-400/30 bg-amber-500/15 text-amber-300">
              <Lock className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">تایید نهایی و قفل انتخاب معلم</h2>
              <p className="text-xs text-slate-400">
                لطفاً پیش از تایید، قانون قفل انتخاب را با دقت بخوانید.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white disabled:opacity-40"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mb-5 space-y-2.5 rounded-2xl border border-white/10 bg-slate-950/60 p-4 text-sm">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-slate-400">
              <BookOpen className="h-4 w-4 text-indigo-400" />
              درس / کلاس:
            </span>
            <span className="font-semibold text-white">
              {selectedClass.subject.title} — {selectedClass.title}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-slate-400">
              <UserCheck className="h-4 w-4 text-cyan-400" />
              استاد انتخابی:
            </span>
            <span className="font-semibold text-cyan-300">{selectedClass.teacher.fullName}</span>
          </div>
        </div>

        <div className="mb-5 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4">
          <div className="mb-1.5 flex items-center gap-2 text-sm font-bold text-amber-300">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            قانون مهم و غیرقابل تغییر:
          </div>
          <p className="text-xs leading-6 text-amber-100/90">
            پس از تایید این مرحله، انتخاب شما برای درس{' '}
            <strong className="text-white">«{selectedClass.subject.title}»</strong> به‌صورت دائمی روی استاد{' '}
            <strong className="text-white">«{selectedClass.teacher.fullName}»</strong> قفل می‌شود و تا پایان دوره
            امکان تغییر معلم وجود نخواهد داشت.
          </p>
        </div>

        {errorMessage && (
          <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
            {errorMessage}
          </div>
        )}

        <label className="mb-6 flex cursor-pointer items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3.5 transition hover:border-white/20">
          <input
            type="checkbox"
            checked={acknowledged}
            onChange={(e) => setAcknowledged(e.target.checked)}
            disabled={isSubmitting}
            className="mt-1 h-4 w-4 rounded border-slate-600 accent-amber-500"
          />
          <span className="text-xs leading-5 text-slate-200">
            متوجه شدم و می‌پذیرم که پس از ثبت‌نام، انتخاب استاد من برای این درس قفل شده و قابل تغییر نخواهد بود.
          </span>
        </label>

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="rounded-xl border border-white/15 px-5 py-2.5 text-sm font-medium text-slate-300 transition hover:bg-white/5 disabled:opacity-50"
          >
            انصراف و بررسی بیشتر
          </button>

          <button
            type="button"
            disabled={!acknowledged || isSubmitting}
            onClick={() => onConfirm(selectedClass.id)}
            className="flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/20 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                در حال ثبت و قفل انتخاب...
              </>
            ) : (
              <>
                <Lock className="h-4 w-4" />
                تایید نهایی و قفل معلم
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
