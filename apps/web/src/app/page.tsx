'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  GraduationCap,
  Users,
  BookOpen,
  Video,
  Award,
  LogIn,
  UserPlus,
  Megaphone,
  ArrowLeft,
  Play,
  X,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import { apiClient, toPersianDigits } from '@/lib/api-client';
import { ThemeToggle } from '@/components/layout/ThemeToggle';
import { PublicHlsPlayer } from '@/components/video-player/PublicHlsPlayer';
import { SeasonalEffects, type SeasonalTheme } from '@/components/effects/SeasonalEffects';

interface LandingData {
  config: {
    siteTitle: string;
    announcementText: string;
    heroBadge: string;
    heroTitle: string;
    heroSubtitle: string;
    accentColor: string;
    primaryHex?: string;
    seasonalTheme?: SeasonalTheme;
    buttonEffects?: boolean;
    showStats: boolean;
    showTeachers: boolean;
    showClasses: boolean;
    showIntroVideos: boolean;
    featuredRecordingIds: string[];
    footerText: string;
  };
  stats: {
    studentsCount: number;
    teachersCount: number;
    classesCount: number;
    recordingsCount: number;
  };
  teachers: Array<{
    id: string;
    fullName: string;
    avatarUrl?: string | null;
    specialty: string;
    degree: string;
    bio: string;
    classesCount: number;
    studentsCount: number;
  }>;
  classes: Array<{
    id: string;
    title: string;
    description: string;
    subjectTitle: string;
    teacherName: string;
    teacherAvatarUrl?: string | null;
    enrolledCount: number;
    recordingsCount: number;
    maxCapacity: number;
  }>;
  featuredRecordings: Array<{
    id: string;
    title: string;
    durationSeconds: number;
    classTitle: string;
    subjectTitle: string;
    teacherName: string;
  }>;
}

const ACCENT_MAP: Record<
  string,
  { button: string; badge: string; softBg: string; text: string }
> = {
  indigo: {
    button: 'bg-indigo-600 hover:bg-indigo-500',
    badge: 'border-indigo-400/30 bg-indigo-500/15 text-indigo-300',
    softBg: 'bg-indigo-500/15 text-indigo-300',
    text: 'text-indigo-400',
  },
  emerald: {
    button: 'bg-emerald-600 hover:bg-emerald-500',
    badge: 'border-emerald-400/30 bg-emerald-500/15 text-emerald-300',
    softBg: 'bg-emerald-500/15 text-emerald-300',
    text: 'text-emerald-400',
  },
  cyan: {
    button: 'bg-cyan-600 hover:bg-cyan-500',
    badge: 'border-cyan-400/30 bg-cyan-500/15 text-cyan-300',
    softBg: 'bg-cyan-500/15 text-cyan-300',
    text: 'text-cyan-400',
  },
  rose: {
    button: 'bg-rose-600 hover:bg-rose-500',
    badge: 'border-rose-400/30 bg-rose-500/15 text-rose-300',
    softBg: 'bg-rose-500/15 text-rose-300',
    text: 'text-rose-400',
  },
  amber: {
    button: 'bg-amber-600 hover:bg-amber-500',
    badge: 'border-amber-400/30 bg-amber-500/15 text-amber-300',
    softBg: 'bg-amber-500/15 text-amber-300',
    text: 'text-amber-400',
  },
};

const FALLBACK_CONFIG: LandingData['config'] = {
  siteTitle: 'آکادمی آموزش آنلاین LMS',
  announcementText: '',
  heroBadge: 'آموزش تخصصی و تعاملی',
  heroTitle: 'یادگیری عمیق و اصولی با برترین اساتید',
  heroSubtitle:
    'دسترسی به دوره‌های آموزشی، کلاس‌های زنده با کیفیت بالا، آرشیو ویدیوهای آموزشی و آزمون‌های استاندارد در یک محیط یکپارچه.',
  accentColor: 'indigo',
  primaryHex: '#4f46e5',
  seasonalTheme: 'NONE',
  buttonEffects: true,
  showStats: true,
  showTeachers: true,
  showClasses: true,
  showIntroVideos: true,
  featuredRecordingIds: [],
  footerText: 'تمامی حقوق برای آکادمی آموزش آنلاین LMS محفوظ است.',
};

export default function HomePage() {
  const [activeVideo, setActiveVideo] = useState<{ id: string; title: string } | null>(null);

  const { data } = useQuery<LandingData>({
    queryKey: ['public-landing'],
    queryFn: async () => (await apiClient.get('/public/landing')).data.data,
    staleTime: 15000,
  });

  const config = data?.config || FALLBACK_CONFIG;
  const stats = data?.stats || {
    studentsCount: 0,
    teachersCount: 0,
    classesCount: 0,
    recordingsCount: 0,
  };
  const teachers = data?.teachers || [];
  const classes = data?.classes || [];
  const featuredRecordings = data?.featuredRecordings || [];
  const accent = ACCENT_MAP[config.accentColor] || ACCENT_MAP.indigo;
  const brandHex = /^#[0-9a-fA-F]{6}$/.test(config.primaryHex || '')
    ? config.primaryHex!
    : '#4f46e5';
  const btnEffect = config.buttonEffects !== false ? 'btn-dynamic' : '';

  return (
    <div dir="rtl" className="min-h-screen bg-slate-950 text-slate-100">
      <SeasonalEffects theme={config.seasonalTheme || 'NONE'} />

      {config.announcementText?.trim() && (
        <div
          className="brand-solid px-4 py-2 text-center text-xs font-semibold text-white"
          style={{ backgroundColor: brandHex }}
        >
          <span className="inline-flex items-center gap-1.5">
            <Megaphone className="h-3.5 w-3.5" />
            {config.announcementText}
          </span>
        </div>
      )}

      {/* هدر اصلی */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-slate-900/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2.5 px-3 py-3 sm:gap-4 sm:px-8 sm:py-3.5">
          <div className="flex min-w-0 items-center gap-6">
            <Link href="/" className="flex min-w-0 items-center gap-2">
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white sm:h-10 sm:w-10"
                style={{ backgroundColor: brandHex }}
              >
                <GraduationCap className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-extrabold text-white sm:text-sm">
                  {config.siteTitle}
                </p>
                <p className="hidden truncate text-[11px] text-slate-400 sm:block">
                  سامانه جامع آموزش و کلاس مجازی
                </p>
              </div>
            </Link>

            <nav className="hidden items-center gap-6 text-xs font-semibold text-slate-300 md:flex">
              <a href="#courses" className="transition hover:text-white">
                دوره‌ها و محصولات
              </a>
              {featuredRecordings.length > 0 && (
                <a href="#intro-videos" className="transition hover:text-white">
                  نمونه تدریس
                </a>
              )}
              <a href="#teachers" className="transition hover:text-white">
                اساتید
              </a>
            </nav>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <ThemeToggle />
            <Link
              href="/staff-login"
              className={`inline-flex items-center gap-1 rounded-xl border border-white/15 bg-slate-800/70 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 transition hover:bg-slate-700 sm:gap-1.5 sm:px-3.5 sm:py-2 sm:text-xs ${btnEffect}`}
            >
              <LogIn className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">ورود اساتید / مدیر</span>
              <span className="sm:hidden">اساتید</span>
            </Link>
            <Link
              href="/login"
              className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-white shadow-sm sm:gap-1.5 sm:px-4 sm:py-2 sm:text-xs ${btnEffect}`}
              style={{ backgroundColor: brandHex }}
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">ورود / ثبت‌نام دانش‌آموز</span>
              <span className="sm:hidden">ورود / ثبت‌نام</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-16 px-4 py-10 sm:px-8 sm:py-14">
        {/* بخش معرفی دو ستونه (Editorial Hero) */}
        <section className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <span
              className="inline-block rounded-lg border px-3 py-1 text-xs font-bold"
              style={{
                borderColor: `${brandHex}55`,
                backgroundColor: `${brandHex}1a`,
                color: brandHex,
              }}
            >
              {config.heroBadge}
            </span>

            <h1 className="text-3xl font-extrabold leading-snug text-white sm:text-5xl sm:leading-tight">
              {config.heroTitle}
            </h1>

            <p className="max-w-2xl text-sm leading-8 text-slate-400 sm:text-base">
              {config.heroSubtitle}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href="#courses"
                className={`group inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-bold text-white shadow-md ${btnEffect}`}
                style={{ backgroundColor: brandHex }}
              >
                مشاهده دوره‌های آموزشی
                <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-1" />
              </a>
              <Link
                href="/login"
                className={`inline-flex items-center gap-2 rounded-xl border border-white/15 bg-slate-900 px-6 py-3 text-sm font-semibold text-slate-200 transition hover:bg-slate-800 ${btnEffect}`}
              >
                ثبت‌نام دانش‌آموز جدید
              </Link>
            </div>

            <div className="flex flex-wrap gap-5 pt-2 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                کلاس زنده و تعاملی
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                آرشیو جلسات ضبط‌شده
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                آزمون‌های دوره‌ای و کارنامه
              </span>
            </div>
          </div>

          {/* کارت آمار و وضعیت زنده آکادمی */}
          {config.showStats && (
            <div className="rounded-2xl border border-white/10 bg-slate-900 p-6 shadow-sm lg:col-span-5">
              <p className="mb-4 text-xs font-bold text-slate-400">آمار لحظه‌ای آکادمی</p>
              <div className="grid grid-cols-2 gap-4">
                {[
                  { label: 'دانش‌آموزان فعال', value: stats.studentsCount, icon: Users },
                  { label: 'اساتید مجرب', value: stats.teachersCount, icon: GraduationCap },
                  { label: 'دوره‌ها و کلاس‌ها', value: stats.classesCount, icon: BookOpen },
                  { label: 'ویدیوهای آموزشی', value: stats.recordingsCount, icon: Video },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.label}
                      className="rounded-xl border border-white/10 bg-slate-950/60 p-4"
                    >
                      <div className={`mb-2.5 flex h-9 w-9 items-center justify-center rounded-lg ${accent.softBg}`}>
                        <Icon className="h-4 w-4" />
                      </div>
                      <p className="text-2xl font-extrabold text-white">
                        {toPersianDigits(item.value)}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-400">{item.label}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* ویدیوهای معرفی دوره‌ها (انتخاب‌شده توسط ادمین از جلسات ضبط‌شده) */}
        {config.showIntroVideos && featuredRecordings.length > 0 && (
          <section id="intro-videos" className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <h2 className="flex items-center gap-2 text-xl font-extrabold text-white">
                  <Video className={`h-5 w-5 ${accent.text}`} />
                  نمونه تدریس و ویدیوهای معرفی دوره‌ها
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  پیش‌نمایش بخش‌هایی از جلسات ضبط‌شده و ویدیوهای معرفی دوره‌های آموزشی
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {featuredRecordings.map((rec) => (
                <article
                  key={rec.id}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-white/10 bg-slate-900 p-5 transition hover:border-indigo-400/40"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="rounded-md bg-indigo-500/15 px-2.5 py-0.5 font-semibold text-indigo-300">
                        {rec.subjectTitle}
                      </span>
                      <span className="inline-flex items-center gap-1 text-slate-400">
                        <Clock className="h-3 w-3" />
                        {toPersianDigits(Math.max(1, Math.ceil((rec.durationSeconds || 60) / 60)))} دقیقه
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-white">{rec.title}</h3>
                    <p className="text-xs text-slate-400">
                      {rec.classTitle} • استاد {rec.teacherName}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveVideo({ id: rec.id, title: rec.title })}
                    className={`inline-flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold text-white ${btnEffect}`}
                    style={{ backgroundColor: brandHex }}
                  >
                    <Play className="h-4 w-4" />
                    مشاهده ویدیو معرفی
                  </button>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* معرفی محصولات و دوره‌های آموزشی */}
        {config.showClasses && (
          <section id="courses" className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <h2 className="flex items-center gap-2 text-xl font-extrabold text-white">
                  <BookOpen className={`h-5 w-5 ${accent.text}`} />
                  محصولات و دوره‌های آموزشی
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  کلاس‌های فعال با تدریس اساتید مجرب، ویدیوهای ضبط‌شده و آزمون‌های منظم
                </p>
              </div>
              <Link href="/login" className="text-xs font-semibold text-cyan-300 hover:underline">
                ثبت‌نام در دوره‌ها ←
              </Link>
            </div>

            {classes.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-slate-900 py-12 text-center text-xs text-slate-400">
                به زودی دوره‌های آموزشی جدید در این بخش منتشر می‌شوند.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                {classes.map((cls) => (
                  <article
                    key={cls.id}
                    className="flex flex-col justify-between gap-4 rounded-2xl border border-white/10 bg-slate-900 p-5 transition hover:border-indigo-400/40"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-md bg-indigo-500/15 px-2.5 py-1 text-[11px] font-semibold text-indigo-300">
                          {cls.subjectTitle}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {toPersianDigits(cls.recordingsCount)} ویدیو
                        </span>
                      </div>

                      <h3 className="mt-3 text-base font-bold text-white">{cls.title}</h3>

                      <div className="mt-2 flex items-center gap-2">
                        {cls.teacherAvatarUrl ? (
                          <img
                            src={cls.teacherAvatarUrl}
                            alt={cls.teacherName}
                            className="h-6 w-6 rounded-full object-cover"
                          />
                        ) : (
                          <div className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-800 text-slate-400">
                            <GraduationCap className="h-3.5 w-3.5" />
                          </div>
                        )}
                        <p className="text-xs font-medium text-cyan-300">استاد {cls.teacherName}</p>
                      </div>

                      {cls.description && (
                        <p className="mt-2.5 line-clamp-2 text-xs leading-6 text-slate-400">
                          {cls.description}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between border-t border-white/10 pt-3.5 text-xs">
                      <span className="text-slate-400">
                        ظرفیت: {toPersianDigits(cls.enrolledCount)} / {toPersianDigits(cls.maxCapacity)}
                      </span>
                      <Link
                        href="/login"
                        className={`rounded-xl px-4 py-1.5 text-xs font-bold text-white ${btnEffect}`}
                        style={{ backgroundColor: brandHex }}
                      >
                        ثبت‌نام
                      </Link>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {/* معرفی اساتید با عکس */}
        {config.showTeachers && (
          <section id="teachers" className="space-y-6">
            <div className="border-b border-white/10 pb-4">
              <h2 className="flex items-center gap-2 text-xl font-extrabold text-white">
                <Award className="h-5 w-5 text-amber-400" />
                اساتید و مدرسین آکادمی
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                آشنایی با اساتید فعال، سوابق علمی و دوره‌های هر مدرس
              </p>
            </div>

            {teachers.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-slate-900 py-12 text-center text-xs text-slate-400">
                لیست اساتید به زودی تکمیل می‌شود.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {teachers.map((t) => (
                  <article
                    key={t.id}
                    className="flex flex-col justify-between gap-4 rounded-2xl border border-white/10 bg-slate-900 p-5"
                  >
                    <div className="space-y-3">
                      {t.avatarUrl ? (
                        <img
                          src={t.avatarUrl}
                          alt={t.fullName}
                          className="h-20 w-20 rounded-2xl border border-white/15 object-cover"
                        />
                      ) : (
                        <div className={`flex h-16 w-16 items-center justify-center rounded-2xl ${accent.softBg}`}>
                          <GraduationCap className="h-7 w-7" />
                        </div>
                      )}
                      <div>
                        <h3 className="text-sm font-bold text-white">{t.fullName}</h3>
                        <p className="mt-0.5 text-xs font-medium text-cyan-300">
                          {t.specialty} {t.degree ? `• ${t.degree}` : ''}
                        </p>
                      </div>
                      {t.bio && (
                        <p className="line-clamp-3 text-xs leading-5 text-slate-400">{t.bio}</p>
                      )}
                    </div>
                    <div className="flex items-center justify-between border-t border-white/10 pt-3 text-[11px] text-slate-400">
                      <span>{toPersianDigits(t.classesCount)} دوره</span>
                      <span>{toPersianDigits(t.studentsCount)} دانش‌آموز</span>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      <footer className="border-t border-white/10 bg-slate-900/50 py-6 text-center text-xs text-slate-500">
        {config.footerText}
      </footer>

      {/* مودال پخش ویدیو معرفی دوره */}
      {activeVideo && (
        <div
          dir="rtl"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
          onClick={() => setActiveVideo(null)}
        >
          <div
            className="w-full max-w-3xl rounded-2xl border border-white/15 bg-slate-900 p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-400">پیش‌نمایش معرفی دوره</span>
              <button
                type="button"
                onClick={() => setActiveVideo(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <PublicHlsPlayer recordingId={activeVideo.id} title={activeVideo.title} />
          </div>
        </div>
      )}
    </div>
  );
}
