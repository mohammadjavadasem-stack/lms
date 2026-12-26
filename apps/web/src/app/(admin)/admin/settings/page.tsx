'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Settings,
  Save,
  CheckCircle2,
  Loader2,
  Palette,
  Camera,
  Video,
  Eye,
  GraduationCap,
  BookOpen,
  Users,
  Sparkles,
  PlayCircle,
  RotateCcw,
} from 'lucide-react';
import { apiClient, toEnglishDigits, toPersianDigits } from '@/lib/api-client';
import { PanelNavbar } from '@/components/layout/PanelNavbar';
import { ColorPalettePicker } from '@/components/settings/ColorPalettePicker';
import { SeasonalEffects, type SeasonalTheme } from '@/components/effects/SeasonalEffects';

interface LandingConfig {
  siteTitle: string;
  announcementText: string;
  heroBadge: string;
  heroTitle: string;
  heroSubtitle: string;
  accentColor: string;
  primaryHex: string;
  seasonalTheme: SeasonalTheme;
  buttonEffects: boolean;
  showStats: boolean;
  showTeachers: boolean;
  showClasses: boolean;
  showIntroVideos: boolean;
  featuredRecordingIds: string[];
  footerText: string;
}

const DEFAULT_LANDING_CONFIG: LandingConfig = {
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

const PREVIEW_ACCENT: Record<string, { bg: string; badge: string; text: string }> = {
  indigo: { bg: 'bg-indigo-600', badge: 'bg-indigo-500/15 text-indigo-400', text: 'text-indigo-500' },
  emerald: { bg: 'bg-emerald-600', badge: 'bg-emerald-500/15 text-emerald-400', text: 'text-emerald-500' },
  cyan: { bg: 'bg-cyan-600', badge: 'bg-cyan-500/15 text-cyan-400', text: 'text-cyan-500' },
  rose: { bg: 'bg-rose-600', badge: 'bg-rose-500/15 text-rose-400', text: 'text-rose-500' },
  amber: { bg: 'bg-amber-600', badge: 'bg-amber-500/15 text-amber-400', text: 'text-amber-500' },
};

export default function AdminSettingsPage() {
  const queryClient = useQueryClient();
  const [lockMode, setLockMode] = useState<'PER_SUBJECT' | 'GLOBAL_SINGLE_TEACHER'>('PER_SUBJECT');
  const [maxUploadMb, setMaxUploadMb] = useState('500');
  const [autoRecord, setAutoRecord] = useState(true);
  const [allowedExts, setAllowedExts] = useState('pdf,pptx,docx,xlsx,zip,png,jpg,mp3');
  const [landingConfig, setLandingConfig] = useState<LandingConfig>(DEFAULT_LANDING_CONFIG);
  const [savedLandingConfig, setSavedLandingConfig] = useState<LandingConfig>(DEFAULT_LANDING_CONFIG);
  const [savedMsg, setSavedMsg] = useState(false);
  const [uploadingTeacherId, setUploadingTeacherId] = useState<string | null>(null);
  const [avatarNotice, setAvatarNotice] = useState<string | null>(null);

  const { data, isLoading } = useQuery<Record<string, { value: any }>>({
    queryKey: ['admin-settings'],
    queryFn: async () => (await apiClient.get('/admin/settings')).data.data,
  });

  const { data: teachers = [] } = useQuery<any[]>({
    queryKey: ['admin-teachers-list'],
    queryFn: async () => {
      const res = (await apiClient.get('/admin/teachers')).data.data;
      return Array.isArray(res) ? res : res?.items || [];
    },
  });

  const { data: readyRecordings = [] } = useQuery<any[]>({
    queryKey: ['admin-ready-recordings'],
    queryFn: async () => {
      const res = (await apiClient.get('/admin/recordings', { params: { status: 'READY' } })).data
        .data;
      return Array.isArray(res) ? res : res?.items || [];
    },
  });

  useEffect(() => {
    if (!data) return;
    if (data.teacher_lock_mode?.value) setLockMode(data.teacher_lock_mode.value);
    if (data.max_upload_size_mb?.value) setMaxUploadMb(String(data.max_upload_size_mb.value));
    if (data.auto_record_enabled?.value !== undefined) {
      setAutoRecord(Boolean(data.auto_record_enabled.value));
    }
    if (Array.isArray(data.allowed_file_extensions?.value)) {
      setAllowedExts(data.allowed_file_extensions.value.join(','));
    }
    if (data.landing_config?.value && typeof data.landing_config.value === 'object') {
      const merged = { ...DEFAULT_LANDING_CONFIG, ...data.landing_config.value };
      setLandingConfig(merged);
      setSavedLandingConfig(merged);
    }
  }, [data]);

  const changeLog = useMemo(() => {
    const changes: string[] = [];
    if (landingConfig.siteTitle !== savedLandingConfig.siteTitle) changes.push('نام سایت تغییر یافت');
    if (landingConfig.primaryHex !== savedLandingConfig.primaryHex)
      changes.push(`رنگ قالب (${landingConfig.primaryHex}) تغییر یافت`);
    if (landingConfig.seasonalTheme !== savedLandingConfig.seasonalTheme)
      changes.push('تم فصلی تغییر یافت');
    if (landingConfig.buttonEffects !== savedLandingConfig.buttonEffects)
      changes.push('افکت پویا دکمه‌ها تغییر یافت');
    if (landingConfig.announcementText !== savedLandingConfig.announcementText)
      changes.push('متن اعلان بالای صفحه تغییر یافت');
    if (landingConfig.heroBadge !== savedLandingConfig.heroBadge) changes.push('برچسب بالای تیتر تغییر یافت');
    if (landingConfig.heroTitle !== savedLandingConfig.heroTitle) changes.push('تیتر اصلی صفحه اول تغییر یافت');
    if (landingConfig.heroSubtitle !== savedLandingConfig.heroSubtitle)
      changes.push('توضیحات صفحه اول تغییر یافت');
    if (landingConfig.showStats !== savedLandingConfig.showStats) changes.push('نمایش آمار تغییر یافت');
    if (landingConfig.showClasses !== savedLandingConfig.showClasses)
      changes.push('نمایش دوره‌ها تغییر یافت');
    if (landingConfig.showTeachers !== savedLandingConfig.showTeachers)
      changes.push('نمایش اساتید تغییر یافت');
    if (landingConfig.showIntroVideos !== savedLandingConfig.showIntroVideos)
      changes.push('نمایش ویدیوهای معرفی تغییر یافت');
    if (
      JSON.stringify(landingConfig.featuredRecordingIds) !==
      JSON.stringify(savedLandingConfig.featuredRecordingIds)
    ) {
      changes.push(
        `ویدیوهای معرفی دوره‌ها (${toPersianDigits(landingConfig.featuredRecordingIds.length)} مورد)`,
      );
    }
    if (landingConfig.footerText !== savedLandingConfig.footerText) changes.push('متن فوتر تغییر یافت');
    return changes;
  }, [landingConfig, savedLandingConfig]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      await apiClient.patch('/admin/settings', {
        teacher_lock_mode: lockMode,
        max_upload_size_mb: Math.max(10, Number(toEnglishDigits(maxUploadMb)) || 500),
        auto_record_enabled: autoRecord,
        allowed_file_extensions: allowedExts
          .split(',')
          .map((s) => s.trim().toLowerCase().replace(/^\./, ''))
          .filter(Boolean),
        landing_config: landingConfig,
      });
    },
    onSuccess: () => {
      setSavedLandingConfig(landingConfig);
      setSavedMsg(true);
      queryClient.invalidateQueries({ queryKey: ['admin-settings'] });
      queryClient.invalidateQueries({ queryKey: ['public-landing'] });
      setTimeout(() => setSavedMsg(false), 4000);
    },
  });

  const handleUploadAvatar = async (teacherId: string, file: File | undefined) => {
    if (!file) return;
    setUploadingTeacherId(teacherId);
    setAvatarNotice(null);
    try {
      const formData = new FormData();
      formData.append('teacherId', teacherId);
      formData.append('file', file);
      await apiClient.post('/admin/settings/teacher-avatar', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setAvatarNotice('تصویر استاد با موفقیت به‌روزرسانی شد و در پیش‌نمایش و صفحه اول اعمال گردید.');
      queryClient.invalidateQueries({ queryKey: ['admin-teachers-list'] });
      queryClient.invalidateQueries({ queryKey: ['public-landing'] });
    } catch (err: any) {
      setAvatarNotice(err.response?.data?.message || 'خطا در آپلود تصویر استاد');
    } finally {
      setUploadingTeacherId(null);
    }
  };

  const toggleFeaturedRecording = (recordingId: string) => {
    setLandingConfig((prev) => {
      const exists = prev.featuredRecordingIds.includes(recordingId);
      return {
        ...prev,
        featuredRecordingIds: exists
          ? prev.featuredRecordingIds.filter((id) => id !== recordingId)
          : [...prev.featuredRecordingIds, recordingId],
      };
    });
  };

  const previewAccent = PREVIEW_ACCENT[landingConfig.accentColor] || PREVIEW_ACCENT.indigo;
  const selectedIntroRecordings = readyRecordings.filter((r) =>
    landingConfig.featuredRecordingIds.includes(r.id),
  );

  return (
    <div dir="rtl" className="min-h-screen bg-slate-950 text-slate-100">
      <PanelNavbar role="ADMIN" />

      <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-8">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-slate-900/80 p-6">
          <div>
            <h1 className="flex items-center gap-2 text-xl font-bold text-white">
              <Settings className="h-5 w-5 text-indigo-400" />
              تنظیمات سایت و طراحی صفحه اول
            </h1>
            <p className="mt-1 text-xs text-slate-400">
              تغییر متن‌ها، رنگ قالب، عکس اساتید و ویدیوهای معرفی دوره‌ها همراه با پیش‌نمایش زنده در سمت چپ
            </p>
          </div>
          {changeLog.length > 0 && (
            <button
              type="button"
              onClick={() => setLandingConfig(savedLandingConfig)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              بازگردانی تغییرات ذخیره‌نشده
            </button>
          )}
        </header>

        {isLoading ? (
          <div className="flex h-60 items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-indigo-400" />
          </div>
        ) : (
          <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
            {/* ستون فرم تنظیمات (سمت راست) */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveMutation.mutate();
              }}
              className="space-y-6 xl:col-span-7"
            >
              {/* بخش ۱: ظاهر صفحه اول */}
              <section className="space-y-4 rounded-2xl border border-white/10 bg-slate-900/75 p-6">
                <div className="flex items-center gap-2 border-b border-white/10 pb-3">
                  <Palette className="h-4 w-4 text-indigo-400" />
                  <h2 className="text-sm font-bold text-white">ظاهر و متون صفحه اول سایت</h2>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                      عنوان برند / نام سایت
                    </label>
                    <input
                      type="text"
                      value={landingConfig.siteTitle}
                      onChange={(e) =>
                        setLandingConfig({ ...landingConfig, siteTitle: e.target.value })
                      }
                      className="w-full rounded-xl border border-white/15 bg-slate-950 px-3.5 py-2 text-xs text-white outline-none focus:border-indigo-400"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                      تم و انیمیشن فصلی صفحه اول
                    </label>
                    <select
                      value={landingConfig.seasonalTheme}
                      onChange={(e) =>
                        setLandingConfig({
                          ...landingConfig,
                          seasonalTheme: e.target.value as SeasonalTheme,
                        })
                      }
                      className="w-full rounded-xl border border-white/15 bg-slate-950 px-3.5 py-2 text-xs text-white outline-none focus:border-indigo-400"
                    >
                      <option value="NONE">بدون تم فصلی (عادی)</option>
                      <option value="SPRING">بهار (ریزش شکوفه‌های بهاری)</option>
                      <option value="SUMMER">تابستان (ریزش برگ‌های سبز تابستانی)</option>
                      <option value="AUTUMN">پاییز (برگ‌ریزان پاییزی)</option>
                      <option value="WINTER">زمستان (بارش برف)</option>
                      <option value="YALDA">شب یلدا (انار، هندوانه و دانه انار)</option>
                      <option value="NOWRUZ">نوروز (هفت‌سین و شکوفه‌های بهاری)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                    بوم انتخاب رنگ قالب (طیف رنگ و اشباع دلخواه)
                  </label>
                  <ColorPalettePicker
                    value={landingConfig.primaryHex}
                    onChange={(hex) =>
                      setLandingConfig({ ...landingConfig, primaryHex: hex })
                    }
                  />
                </div>

                <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-white/10 bg-slate-950/60 px-3.5 py-2.5 text-xs text-slate-200">
                  <input
                    type="checkbox"
                    checked={landingConfig.buttonEffects}
                    onChange={(e) =>
                      setLandingConfig({ ...landingConfig, buttonEffects: e.target.checked })
                    }
                    className="h-4 w-4 accent-indigo-500"
                  />
                  <span>افکت و انیمیشن پویا روی دکمه‌های صفحه اول فعال باشد</span>
                </label>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                    نوار اعلان بالای صفحه
                  </label>
                  <input
                    type="text"
                    placeholder="مثلاً: ثبت‌نام ترم جدید با تخفیف ویژه آغاز شد!"
                    value={landingConfig.announcementText}
                    onChange={(e) =>
                      setLandingConfig({ ...landingConfig, announcementText: e.target.value })
                    }
                    className="w-full rounded-xl border border-white/15 bg-slate-950 px-3.5 py-2 text-xs text-white outline-none focus:border-indigo-400"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                    برچسب بالای تیتر
                  </label>
                  <input
                    type="text"
                    value={landingConfig.heroBadge}
                    onChange={(e) =>
                      setLandingConfig({ ...landingConfig, heroBadge: e.target.value })
                    }
                    className="w-full rounded-xl border border-white/15 bg-slate-950 px-3.5 py-2 text-xs text-white outline-none focus:border-indigo-400"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                    تیتر اصلی صفحه اول
                  </label>
                  <input
                    type="text"
                    value={landingConfig.heroTitle}
                    onChange={(e) =>
                      setLandingConfig({ ...landingConfig, heroTitle: e.target.value })
                    }
                    className="w-full rounded-xl border border-white/15 bg-slate-950 px-3.5 py-2 text-xs text-white outline-none focus:border-indigo-400"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                    توضیحات زیر تیتر
                  </label>
                  <textarea
                    rows={2}
                    value={landingConfig.heroSubtitle}
                    onChange={(e) =>
                      setLandingConfig({ ...landingConfig, heroSubtitle: e.target.value })
                    }
                    className="w-full rounded-xl border border-white/15 bg-slate-950 p-3 text-xs text-white outline-none focus:border-indigo-400"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {[
                    { key: 'showStats', label: 'آمار سایت' },
                    { key: 'showClasses', label: 'دوره‌ها' },
                    { key: 'showTeachers', label: 'اساتید' },
                    { key: 'showIntroVideos', label: 'ویدیوهای معرفی' },
                  ].map((item) => (
                    <label
                      key={item.key}
                      className="flex cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2 text-xs text-slate-200"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean((landingConfig as any)[item.key])}
                        onChange={(e) =>
                          setLandingConfig({ ...landingConfig, [item.key]: e.target.checked })
                        }
                        className="h-4 w-4 accent-indigo-500"
                      />
                      {item.label}
                    </label>
                  ))}
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                    متن فوتر
                  </label>
                  <input
                    type="text"
                    value={landingConfig.footerText}
                    onChange={(e) =>
                      setLandingConfig({ ...landingConfig, footerText: e.target.value })
                    }
                    className="w-full rounded-xl border border-white/15 bg-slate-950 px-3.5 py-2 text-xs text-white outline-none focus:border-indigo-400"
                  />
                </div>
              </section>

              {/* بخش ۲: تصاویر معرفی اساتید */}
              <section className="space-y-4 rounded-2xl border border-white/10 bg-slate-900/75 p-6">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <div className="flex items-center gap-2">
                    <Camera className="h-4 w-4 text-cyan-400" />
                    <h2 className="text-sm font-bold text-white">عکس معرفی اساتید در صفحه اول</h2>
                  </div>
                  <span className="text-[11px] text-slate-400">JPG / PNG / WebP</span>
                </div>

                {avatarNotice && (
                  <p className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-xs text-cyan-200">
                    {avatarNotice}
                  </p>
                )}

                {teachers.length === 0 ? (
                  <p className="text-xs text-slate-400">هنوز استادی ثبت نشده است.</p>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {teachers.map((t: any) => {
                      const teacherName =
                        t.fullName ||
                        `${t.user?.firstName || ''} ${t.user?.lastName || ''}`.trim() ||
                        'استاد';
                      const avatarUrl = t.avatarUrl || t.user?.avatarUrl;
                      return (
                      <div
                        key={t.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-slate-950/60 p-3"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          {avatarUrl ? (
                            <img
                              src={avatarUrl}
                              alt={teacherName}
                              className="h-11 w-11 shrink-0 rounded-full object-cover border border-white/15"
                            />
                          ) : (
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-indigo-500/15 text-indigo-300">
                              <GraduationCap className="h-5 w-5" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-white">{teacherName}</p>
                            <p className="truncate text-[11px] text-slate-400">
                              {t.specialty || 'مدرس'}
                            </p>
                          </div>
                        </div>

                        <label className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-white/15 bg-slate-800 px-3 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-slate-700">
                          {uploadingTeacherId === t.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Camera className="h-3.5 w-3.5" />
                          )}
                          انتخاب عکس
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="hidden"
                            onChange={(e) => {
                              void handleUploadAvatar(t.id, e.target.files?.[0]);
                              e.target.value = '';
                            }}
                          />
                        </label>
                      </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* بخش ۳: انتخاب ویدیوهای معرفی دوره‌ها از جلسات ضبط‌شده */}
              <section className="space-y-4 rounded-2xl border border-white/10 bg-slate-900/75 p-6">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <div className="flex items-center gap-2">
                    <Video className="h-4 w-4 text-emerald-400" />
                    <h2 className="text-sm font-bold text-white">
                      انتخاب ویدیوهای معرفی دوره‌ها (از جلسات ضبط‌شده)
                    </h2>
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {toPersianDigits(landingConfig.featuredRecordingIds.length)} انتخاب‌شده
                  </span>
                </div>

                {readyRecordings.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    هنوز ویدیوی آماده‌ای (ضبط‌شده یا آپلودشده) در سیستم وجود ندارد.
                  </p>
                ) : (
                  <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
                    {readyRecordings.map((rec: any) => {
                      const checked = landingConfig.featuredRecordingIds.includes(rec.id);
                      return (
                        <label
                          key={rec.id}
                          className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border p-3 text-xs transition ${
                            checked
                              ? 'border-indigo-400/50 bg-indigo-500/10'
                              : 'border-white/10 bg-slate-950/60 hover:border-white/20'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleFeaturedRecording(rec.id)}
                              className="h-4 w-4 accent-indigo-500"
                            />
                            <div className="min-w-0">
                              <p className="truncate font-bold text-white">{rec.title}</p>
                              <p className="truncate text-[11px] text-slate-400">
                                {rec.class?.title} — استاد {rec.class?.teacher?.user?.firstName}{' '}
                                {rec.class?.teacher?.user?.lastName}
                              </p>
                            </div>
                          </div>
                          <span className="shrink-0 text-[11px] text-slate-400">
                            {toPersianDigits(Math.max(1, Math.ceil((rec.durationSeconds || 60) / 60)))} دقیقه
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* بخش ۴: تنظیمات سیستمی */}
              <section className="space-y-4 rounded-2xl border border-white/10 bg-slate-900/75 p-6">
                <h2 className="border-b border-white/10 pb-3 text-sm font-bold text-white">
                  تنظیمات آموزشی و فایل‌ها
                </h2>
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-200">
                    سیاست قفل انتخاب معلم توسط دانش‌آموز
                  </label>
                  <select
                    value={lockMode}
                    onChange={(e) => setLockMode(e.target.value as any)}
                    className="w-full rounded-xl border border-white/15 bg-slate-950 px-3.5 py-2.5 text-xs text-white outline-none focus:border-indigo-400"
                  >
                    <option value="PER_SUBJECT">قفل به ازای هر درس</option>
                    <option value="GLOBAL_SINGLE_TEACHER">قفل سراسری کل سایت</option>
                  </select>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-slate-200">
                      حداکثر حجم آپلود فایل (مگابایت)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={maxUploadMb}
                      onChange={(e) => setMaxUploadMb(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-slate-950 px-3.5 py-2 text-xs text-white outline-none focus:border-indigo-400"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-slate-200">
                      پسوندهای مجاز فایل
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={allowedExts}
                      onChange={(e) => setAllowedExts(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-slate-950 px-3.5 py-2 text-xs text-white outline-none focus:border-indigo-400"
                    />
                  </div>
                </div>

                <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-white/10 bg-slate-950/60 p-3.5 text-xs text-slate-200">
                  <input
                    type="checkbox"
                    checked={autoRecord}
                    onChange={(e) => setAutoRecord(e.target.checked)}
                    className="h-4 w-4 accent-indigo-500"
                  />
                  <span>ضبط خودکار جلسات زنده و تبدیل به HLS رمزنگاری‌شده فعال باشد</span>
                </label>
              </section>

              {savedMsg && (
                <div className="flex items-center gap-2 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-3.5 text-xs text-emerald-200">
                  <CheckCircle2 className="h-4 w-4" />
                  تنظیمات با موفقیت ذخیره و در صفحه اول اعمال شد.
                </div>
              )}

              <button
                type="submit"
                disabled={saveMutation.isPending}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-6 py-3.5 text-sm font-bold text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                {saveMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                ذخیره و انتشار تغییرات
              </button>
            </form>

            {/* ستون پیش‌نمایش زنده کنار تنظیمات (سمت چپ) */}
            <aside className="xl:sticky xl:top-20 xl:col-span-5 space-y-4">
              <div className="rounded-2xl border border-indigo-400/25 bg-slate-900/90 p-4 shadow-xl">
                <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-3">
                  <span className="flex items-center gap-2 text-xs font-bold text-white">
                    <Eye className="h-4 w-4 text-cyan-400" />
                    کادر پیش‌نمایش زنده تغییرات صفحه اول
                  </span>
                  <span className="rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-indigo-300">
                    {changeLog.length > 0
                      ? `${toPersianDigits(changeLog.length)} تغییر ذخیره‌نشده`
                      : 'همگام با نسخه منتشرشده'}
                  </span>
                </div>

                {/* لیست خلاصه تغییرات اعمال‌شده */}
                {changeLog.length > 0 && (
                  <div className="mb-3 rounded-xl border border-amber-400/30 bg-amber-500/10 p-3">
                    <p className="mb-1.5 text-[11px] font-bold text-amber-300">
                      تغییرات اعمال‌شده در این پیش‌نمایش:
                    </p>
                    <ul className="list-inside list-disc space-y-0.5 text-[11px] text-slate-200">
                      {changeLog.map((c) => (
                        <li key={c}>{c}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* ماکت زنده صفحه اول */}
                <div className="relative overflow-hidden rounded-xl border border-white/15 bg-slate-950 text-[11px]">
                  <SeasonalEffects theme={landingConfig.seasonalTheme} contained />

                  {landingConfig.announcementText.trim() && (
                    <div
                      className="brand-solid px-3 py-1.5 text-center text-[10px] font-semibold text-white"
                      style={{ backgroundColor: landingConfig.primaryHex }}
                    >
                      {landingConfig.announcementText}
                    </div>
                  )}

                  {/* هدر ماکت */}
                  <div className="flex items-center justify-between border-b border-white/10 bg-slate-900/90 px-3 py-2.5">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="flex h-6 w-6 items-center justify-center rounded-lg text-white"
                        style={{ backgroundColor: landingConfig.primaryHex }}
                      >
                        <GraduationCap className="h-3.5 w-3.5" />
                      </span>
                      <span className="font-bold text-white">{landingConfig.siteTitle}</span>
                    </div>
                    <span
                      className={`rounded-lg px-2 py-1 text-[10px] font-bold text-white ${
                        landingConfig.buttonEffects ? 'btn-dynamic' : ''
                      }`}
                      style={{ backgroundColor: landingConfig.primaryHex }}
                    >
                      ورود / ثبت‌نام
                    </span>
                  </div>

                  {/* بدنه ماکت */}
                  <div className="space-y-4 p-4">
                    <div className="space-y-2">
                      <span
                        className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold"
                        style={{
                          borderColor: `${landingConfig.primaryHex}55`,
                          backgroundColor: `${landingConfig.primaryHex}22`,
                          color: landingConfig.primaryHex,
                        }}
                      >
                        <Sparkles className="h-3 w-3" />
                        {landingConfig.heroBadge}
                      </span>
                      <h3 className="text-sm font-extrabold leading-snug text-white">
                        {landingConfig.heroTitle}
                      </h3>
                      <p className="line-clamp-3 text-[11px] leading-5 text-slate-400">
                        {landingConfig.heroSubtitle}
                      </p>
                    </div>

                    {landingConfig.showStats && (
                      <div className="grid grid-cols-3 gap-2">
                        {[
                          { label: 'دانش‌آموزان', icon: Users },
                          { label: 'اساتید', icon: GraduationCap },
                          { label: 'دوره‌ها', icon: BookOpen },
                        ].map((s) => {
                          const Icon = s.icon;
                          return (
                            <div
                              key={s.label}
                              className="rounded-lg border border-white/10 bg-slate-900/80 p-2 text-center"
                            >
                              <Icon className={`mx-auto mb-1 h-3.5 w-3.5 ${previewAccent.text}`} />
                              <span className="text-[10px] text-slate-300">{s.label}</span>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {landingConfig.showIntroVideos && selectedIntroRecordings.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[10px] font-bold text-slate-300">
                          ویدیوهای معرفی انتخاب‌شده ({toPersianDigits(selectedIntroRecordings.length)}):
                        </p>
                        {selectedIntroRecordings.slice(0, 2).map((r: any) => (
                          <div
                            key={r.id}
                            className="flex items-center gap-2 rounded-lg border border-white/10 bg-slate-900/70 px-2.5 py-1.5"
                          >
                            <PlayCircle className={`h-3.5 w-3.5 shrink-0 ${previewAccent.text}`} />
                            <span className="truncate text-[10px] text-white">{r.title}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {landingConfig.showTeachers && teachers.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[10px] font-bold text-slate-300">اساتید:</p>
                        <div className="flex flex-wrap gap-2">
                          {teachers.slice(0, 4).map((t: any) => {
                            const teacherName =
                              t.fullName ||
                              `${t.user?.firstName || ''} ${t.user?.lastName || ''}`.trim() ||
                              'استاد';
                            const avatarUrl = t.avatarUrl || t.user?.avatarUrl;
                            return (
                            <div
                              key={t.id}
                              className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-slate-900/70 px-2 py-1"
                            >
                              {avatarUrl ? (
                                <img
                                  src={avatarUrl}
                                  alt={teacherName}
                                  className="h-5 w-5 rounded-full object-cover"
                                />
                              ) : (
                                <GraduationCap className="h-3.5 w-3.5 text-slate-400" />
                              )}
                              <span className="text-[10px] text-white">{teacherName}</span>
                            </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="border-t border-white/10 pt-2 text-center text-[10px] text-slate-500">
                      {landingConfig.footerText}
                    </div>
                  </div>
                </div>
              </div>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}
