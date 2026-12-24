'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Shield, Lock, Mail, Loader2, AlertCircle } from 'lucide-react';
import { apiClient, toEnglishDigits } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth.store';
import { ThemeToggle } from '@/components/layout/ThemeToggle';

export default function StaffLoginPage() {
  const router = useRouter();
  const setSession = useAuthStore((s) => s.setSession);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!identifier.trim() || password.length < 6) {
      setError('لطفاً ایمیل/موبایل و رمز عبور معتبر وارد کنید');
      return;
    }

    setLoading(true);
    try {
      const { data } = await apiClient.post('/auth/staff/login', {
        identifier: toEnglishDigits(identifier.trim()),
        password,
      });

      const { accessToken, user } = data.data;
      setSession(accessToken, user);

      if (user.role === 'ADMIN') router.replace('/admin/dashboard');
      else if (user.role === 'TEACHER') router.replace('/teacher/dashboard');
      else router.replace('/student/dashboard');
    } catch (err: any) {
      setError(err.response?.data?.message || 'نام کاربری یا رمز عبور اشتباه است');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      dir="rtl"
      className="relative flex min-h-screen items-center justify-center bg-slate-950 px-3 pb-10 pt-16 text-slate-100 sm:px-4 sm:py-10"
    >
      <div className="absolute left-4 top-4 z-20 flex items-center gap-2">
        <Link
          href="/"
          className="rounded-xl border border-white/15 bg-slate-900/70 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:text-white"
        >
          صفحه اصلی
        </Link>
        <ThemeToggle />
      </div>

      <div className="relative w-full max-w-md rounded-3xl border border-white/10 bg-slate-900/80 p-8 shadow-2xl backdrop-blur-xl">
        <div className="mb-7 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan-400/30 bg-cyan-500/15 text-cyan-300">
            <Shield className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-bold text-white">ورود اساتید و مدیران</h1>
          <p className="mt-2 text-xs text-slate-400">
            با ایمیل یا شماره موبایل و رمز عبور اختصاصی خود وارد پنل مدیریت شوید.
          </p>
        </div>

        {error && (
          <div className="mb-5 flex items-start gap-2 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              ایمیل یا شماره موبایل
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                dir="ltr"
                placeholder="admin@lms.local"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                className="w-full rounded-2xl border border-white/15 bg-slate-950/70 py-3 pl-4 pr-10 text-sm text-white placeholder-slate-500 outline-none focus:border-indigo-400"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">رمز عبور</label>
            <div className="relative">
              <Lock className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="password"
                dir="ltr"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-2xl border border-white/15 bg-slate-950/70 py-3 pl-4 pr-10 text-sm text-white placeholder-slate-500 outline-none focus:border-indigo-400"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 py-3.5 text-sm font-bold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500 disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : 'ورود به پنل'}
          </button>

          <div className="pt-3 text-center">
            <Link href="/login" className="text-xs text-slate-400 transition hover:text-cyan-300">
              دانش‌آموز هستید؟ ورود با پیامک (OTP) ←
            </Link>
          </div>
        </form>
      </div>
    </div>
  );
}
