'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Smartphone,
  ShieldCheck,
  ArrowRight,
  RotateCcw,
  Loader2,
  AlertCircle,
  UserCheck,
} from 'lucide-react';
import { apiClient, toEnglishDigits, toPersianDigits } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth.store';
import { ThemeToggle } from '@/components/layout/ThemeToggle';

type LoginStep = 'PHONE' | 'OTP' | 'PROFILE';

export default function StudentOtpLoginPage() {
  const router = useRouter();
  const { setSession, user } = useAuthStore();

  const [step, setStep] = useState<LoginStep>('PHONE');
  const [phone, setPhone] = useState('');
  const [otpDigits, setOtpDigits] = useState<string[]>(Array(6).fill(''));
  const [isNewUserFlag, setIsNewUserFlag] = useState(false);

  // فرم مشخصات شناسنامه‌ای دانش‌آموز
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [nationalCode, setNationalCode] = useState('');
  const [idNumber, setIdNumber] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [gradeLevel, setGradeLevel] = useState('');
  const [city, setCity] = useState('');

  const [countdown, setCountdown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const otpInputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setInterval(() => {
      setCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [countdown]);

  useEffect(() => {
    if (step === 'OTP') {
      setTimeout(() => otpInputRefs.current[0]?.focus(), 100);
    }
  }, [step]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return toPersianDigits(`${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`);
  };

  const handleRequestOtp = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError(null);

    const cleanedPhone = toEnglishDigits(phone).replace(/[\s\-]/g, '');
    if (!/^09\d{9}$/.test(cleanedPhone)) {
      setError('لطفاً شماره موبایل معتبر ۱۱ رقمی وارد کنید (مثلاً ۰۹۱۲۳۴۵۶۷۸۹)');
      return;
    }

    setLoading(true);
    try {
      const { data } = await apiClient.post('/auth/otp/request', { phone: cleanedPhone });
      setPhone(cleanedPhone);
      setOtpDigits(Array(6).fill(''));
      setCountdown(data.data?.resendAfter ?? 60);
      setStep('OTP');
    } catch (err: any) {
      setError(err.response?.data?.message || 'خطا در ارسال پیامک؛ لطفاً دقایقی دیگر تلاش کنید');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (codeOverride?: string) => {
    setError(null);
    const code = codeOverride ?? otpDigits.join('');

    if (!/^\d{6}$/.test(code)) {
      setError('لطفاً هر ۶ رقم کد پیامک‌شده را کامل وارد کنید');
      return;
    }

    setLoading(true);
    try {
      const { data } = await apiClient.post('/auth/otp/verify', {
        phone,
        code,
      });

      const { accessToken, user: loggedUser, isNewUser, needsProfileCompletion } = data.data;
      setSession(accessToken, loggedUser);
      setIsNewUserFlag(Boolean(isNewUser));

      if (needsProfileCompletion) {
        setStep('PROFILE');
      } else {
        router.replace(isNewUser ? '/student/explore' : '/student/dashboard');
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'کد تایید نادرست یا منقضی شده است');
      setOtpDigits(Array(6).fill(''));
      otpInputRefs.current[0]?.focus();
    } finally {
      setLoading(false);
    }
  };

  const handleSaveIdentityProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanNationalCode = toEnglishDigits(nationalCode).replace(/\D/g, '');
    const cleanIdNumber = toEnglishDigits(idNumber).replace(/\D/g, '');
    const cleanBirthDate = toEnglishDigits(birthDate).trim();

    if (!firstName.trim() || !lastName.trim() || !fatherName.trim()) {
      setError('لطفاً نام، نام خانوادگی و نام پدر را به صورت کامل وارد کنید');
      return;
    }
    if (!/^\d{10}$/.test(cleanNationalCode)) {
      setError('کد ملی باید دقیقاً ۱۰ رقم باشد');
      return;
    }
    if (!cleanIdNumber) {
      setError('لطفاً شماره شناسنامه را وارد کنید');
      return;
    }
    if (!cleanBirthDate) {
      setError('لطفاً تاریخ تولد را وارد کنید');
      return;
    }

    setLoading(true);
    try {
      const { data } = await apiClient.post('/auth/student/complete-profile', {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        fatherName: fatherName.trim(),
        nationalCode: cleanNationalCode,
        idNumber: cleanIdNumber,
        birthDate: cleanBirthDate,
        gradeLevel: gradeLevel.trim() || undefined,
        city: city.trim() || undefined,
      });

      const currentToken = useAuthStore.getState().accessToken;
      if (currentToken && data.data?.user) {
        setSession(currentToken, data.data.user);
      }

      router.replace(isNewUserFlag ? '/student/explore' : '/student/dashboard');
    } catch (err: any) {
      setError(err.response?.data?.message || 'خطا در ثبت مشخصات شناسنامه‌ای؛ دوباره تلاش کنید');
    } finally {
      setLoading(false);
    }
  };

  const handleDigitChange = (index: number, rawValue: string) => {
    const clean = toEnglishDigits(rawValue).replace(/\D/g, '');

    if (clean.length > 1) {
      const pasted = clean.slice(0, 6).split('');
      const next = Array(6).fill('');
      pasted.forEach((char, i) => (next[i] = char));
      setOtpDigits(next);
      otpInputRefs.current[Math.min(pasted.length, 5)]?.focus();
      if (pasted.length === 6) {
        void handleVerifyOtp(next.join(''));
      }
      return;
    }

    const updated = [...otpDigits];
    updated[index] = clean;
    setOtpDigits(updated);

    if (clean && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }

    const fullCode = updated.join('');
    if (clean && fullCode.length === 6) {
      void handleVerifyOtp(fullCode);
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    }
  };

  return (
    <div
      dir="rtl"
      className="relative flex min-h-screen items-center justify-center bg-slate-950 px-3 pb-10 pt-16 text-slate-100 sm:px-4 sm:py-12"
    >
      {/* دکمه‌های بازگشت به صفحه اصلی و تغییر تم در بالای صفحه سمت چپ */}
      <div className="absolute left-4 top-4 z-20 flex items-center gap-2">
        <Link
          href="/"
          className="rounded-xl border border-white/15 bg-slate-900/70 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:text-white"
        >
          صفحه اصلی
        </Link>
        <ThemeToggle />
      </div>

      <div
        className={`relative w-full rounded-3xl border border-white/10 bg-slate-900/75 p-7 shadow-2xl backdrop-blur-xl sm:p-9 ${
          step === 'PROFILE' ? 'max-w-xl' : 'max-w-md'
        }`}
      >
        <div className="mb-7 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-indigo-400/30 bg-indigo-500/15 text-indigo-300">
            {step === 'PHONE' ? (
              <Smartphone className="h-7 w-7" />
            ) : step === 'OTP' ? (
              <ShieldCheck className="h-7 w-7" />
            ) : (
              <UserCheck className="h-7 w-7" />
            )}
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            {step === 'PHONE'
              ? 'ورود و ثبت‌نام دانش‌آموزان'
              : step === 'OTP'
                ? 'تایید شماره همراه'
                : 'تکمیل مشخصات شناسنامه‌ای'}
          </h1>
          <p className="mt-2 text-xs text-slate-400 sm:text-sm">
            {step === 'PHONE'
              ? 'با شماره موبایل خود وارد شوید؛ در صورت ثبت‌نام جدید فرم مشخصات شناسنامه‌ای نمایش داده می‌شود.'
              : step === 'OTP'
                ? `کد ۶ رقمی ارسال‌شده به شماره ${toPersianDigits(phone)} را وارد کنید.`
                : `دانش‌آموز گرامی (${user?.phone ? toPersianDigits(user.phone) : ''})، برای تکمیل ثبت‌نام مشخصات شناسنامه‌ای خود را وارد کنید.`}
          </p>
        </div>

        {error && (
          <div className="mb-5 flex items-start gap-2.5 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-200 sm:text-sm">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        {step === 'PHONE' && (
          <form onSubmit={handleRequestOtp} className="space-y-5">
            <div>
              <label htmlFor="phone" className="mb-2 block text-sm font-medium text-slate-300">
                شماره تلفن همراه
              </label>
              <input
                id="phone"
                type="tel"
                dir="ltr"
                inputMode="numeric"
                autoComplete="tel"
                placeholder="0912 345 6789"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-2xl border border-white/15 bg-slate-950/60 px-4 py-3.5 text-center text-lg tracking-widest text-white placeholder-slate-500 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/30"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-5 py-3.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : 'دریافت کد تایید پیامکی'}
            </button>

            <div className="pt-2 text-center">
              <Link
                href="/staff-login"
                className="text-xs text-slate-400 transition hover:text-indigo-300"
              >
                ورود اساتید و مدیران سیستم ←
              </Link>
            </div>
          </form>
        )}

        {step === 'OTP' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleVerifyOtp();
            }}
            className="space-y-6"
          >
            <div dir="ltr" className="flex justify-center gap-1.5 sm:justify-between sm:gap-2.5">
              {otpDigits.map((digit, idx) => (
                <input
                  key={idx}
                  ref={(el) => {
                    otpInputRefs.current[idx] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                  maxLength={6}
                  value={digit}
                  onChange={(e) => handleDigitChange(idx, e.target.value)}
                  onKeyDown={(e) => handleKeyDown(idx, e)}
                  className="h-12 w-10 rounded-xl border border-white/15 bg-slate-950/70 text-center text-lg font-bold text-white outline-none transition focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/30 sm:h-14 sm:w-12 sm:rounded-2xl sm:text-xl"
                />
              ))}
            </div>

            <button
              type="submit"
              disabled={loading || otpDigits.join('').length < 6}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-5 py-3.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : 'تایید کد و ادامه'}
            </button>

            <div className="flex items-center justify-between border-t border-white/10 pt-4 text-xs">
              <button
                type="button"
                onClick={() => {
                  setStep('PHONE');
                  setError(null);
                }}
                className="flex items-center gap-1 text-slate-400 transition hover:text-white"
              >
                <ArrowRight className="h-3.5 w-3.5" />
                ویرایش شماره
              </button>

              {countdown > 0 ? (
                <span className="font-medium text-slate-400">
                  ارسال مجدد تا <strong className="text-cyan-300">{formatTime(countdown)}</strong> دیگر
                </span>
              ) : (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void handleRequestOtp()}
                  className="flex items-center gap-1 font-medium text-indigo-300 transition hover:text-indigo-200"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  ارسال مجدد کد
                </button>
              )}
            </div>
          </form>
        )}

        {step === 'PROFILE' && (
          <form onSubmit={handleSaveIdentityProfile} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-300">نام *</label>
                <input
                  required
                  type="text"
                  placeholder="مثلاً علی"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-indigo-400"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                  نام خانوادگی *
                </label>
                <input
                  required
                  type="text"
                  placeholder="مثلاً محمدی"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-indigo-400"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                  نام پدر *
                </label>
                <input
                  required
                  type="text"
                  placeholder="نام پدر"
                  value={fatherName}
                  onChange={(e) => setFatherName(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-indigo-400"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                  کد ملی (۱۰ رقمی) *
                </label>
                <input
                  required
                  type="text"
                  dir="ltr"
                  inputMode="numeric"
                  maxLength={10}
                  placeholder="0012345678"
                  value={nationalCode}
                  onChange={(e) => setNationalCode(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-indigo-400"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                  شماره شناسنامه *
                </label>
                <input
                  required
                  type="text"
                  dir="ltr"
                  inputMode="numeric"
                  placeholder="شماره شناسنامه"
                  value={idNumber}
                  onChange={(e) => setIdNumber(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-indigo-400"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                  تاریخ تولد *
                </label>
                <input
                  required
                  type="text"
                  dir="ltr"
                  placeholder="1385/05/12"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-indigo-400"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                  پایه تحصیلی
                </label>
                <input
                  type="text"
                  placeholder="مثلاً دوازدهم ریاضی"
                  value={gradeLevel}
                  onChange={(e) => setGradeLevel(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-indigo-400"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                  شهر / محل صدور شناسنامه
                </label>
                <input
                  type="text"
                  placeholder="مثلاً تهران"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-indigo-400"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500 disabled:opacity-60"
            >
              {loading ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                'ثبت مشخصات شناسنامه‌ای و ورود به پنل'
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
