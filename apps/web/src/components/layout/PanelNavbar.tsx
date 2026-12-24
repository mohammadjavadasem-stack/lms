'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  GraduationCap,
  LogOut,
  Menu,
  X,
  LayoutDashboard,
  Users,
  BookOpen,
  ShieldCheck,
  Settings,
  Compass,
  ChevronLeft,
} from 'lucide-react';
import { useAuthStore } from '@/stores/auth.store';
import { apiClient } from '@/lib/api-client';
import { ThemeToggle } from './ThemeToggle';

interface NavLinkItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const LINKS_BY_ROLE: Record<'ADMIN' | 'TEACHER' | 'STUDENT', NavLinkItem[]> = {
  ADMIN: [
    { href: '/admin/dashboard', label: 'داشبورد', icon: LayoutDashboard },
    { href: '/admin/teachers', label: 'معلمان', icon: GraduationCap },
    { href: '/admin/students', label: 'دانش‌آموزان', icon: Users },
    { href: '/admin/classes', label: 'کلاس‌ها', icon: BookOpen },
    { href: '/admin/roles', label: 'دسترسی‌ها (RBAC)', icon: ShieldCheck },
    { href: '/admin/settings', label: 'تنظیمات و ظاهر سایت', icon: Settings },
  ],
  TEACHER: [
    { href: '/teacher/dashboard', label: 'داشبورد استاد', icon: LayoutDashboard },
    { href: '/teacher/classes', label: 'کلاس‌های من', icon: BookOpen },
  ],
  STUDENT: [
    { href: '/student/dashboard', label: 'داشبورد', icon: LayoutDashboard },
    { href: '/student/explore', label: 'انتخاب معلم و کلاس', icon: Compass },
    { href: '/student/my-classes', label: 'کلاس‌های من', icon: BookOpen },
  ],
};

const ROLE_LABELS = {
  ADMIN: 'مدیر سیستم',
  TEACHER: 'پنل استاد',
  STUDENT: 'پنل دانش‌آموز',
};

export function PanelNavbar({ role }: { role: 'ADMIN' | 'TEACHER' | 'STUDENT' }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, clearSession } = useAuthStore();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    setSidebarOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSidebarOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleLogout = async () => {
    try {
      await apiClient.post('/auth/logout');
    } finally {
      clearSession();
      router.replace(role === 'STUDENT' ? '/login' : '/staff-login');
    }
  };

  return (
    <>
      <nav
        dir="rtl"
        className="sticky top-0 z-30 border-b border-white/10 bg-slate-900/85 px-4 py-3 backdrop-blur-xl sm:px-8"
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
          {/* سمت راست: دکمه همبرگری منو + لوگو */}
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="باز کردن منوی دسترسی‌ها"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-slate-800/80 text-slate-200 transition hover:bg-slate-700 sm:h-10 sm:w-10"
            >
              <Menu className="h-5 w-5" />
            </button>

            <Link href={LINKS_BY_ROLE[role][0].href} className="flex min-w-0 items-center gap-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white sm:h-9 sm:w-9">
                <GraduationCap className="h-4 w-4 sm:h-5 sm:w-5" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-extrabold text-white">پلتفرم LMS</p>
                <p className="truncate text-[10px] text-cyan-300">{ROLE_LABELS[role]}</p>
              </div>
            </Link>
          </div>

          {/* سمت چپ: نام کاربر + تغییر تم + خروج */}
          <div className="flex items-center gap-2.5">
            {user && (
              <span className="hidden text-xs text-slate-300 md:inline">
                {user.fullName}
              </span>
            )}
            <ThemeToggle />
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/20"
            >
              <LogOut className="h-3.5 w-3.5" />
              خروج
            </button>
          </div>
        </div>
      </nav>

      {/* منوی کشویی همبرگری در سمت راست */}
      {sidebarOpen && (
        <div dir="rtl" className="fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-950/65 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
          />

          <aside className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col justify-between border-l border-white/10 bg-slate-900 p-5 shadow-2xl">
            <div className="space-y-5">
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white">
                    <GraduationCap className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-extrabold text-white">نوار دسترسی‌ها</p>
                    <p className="text-[11px] text-cyan-300">{ROLE_LABELS[role]}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSidebarOpen(false)}
                  aria-label="بستن منو"
                  className="rounded-xl border border-white/10 p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {user && (
                <div className="rounded-2xl border border-white/10 bg-slate-950/60 p-3.5">
                  <p className="text-xs font-bold text-white">{user.fullName}</p>
                  <p dir="ltr" className="mt-0.5 text-right text-[11px] text-slate-400">
                    {user.phone}
                  </p>
                </div>
              )}

              <nav className="space-y-1.5">
                {LINKS_BY_ROLE[role].map((item) => {
                  const active = pathname.startsWith(item.href);
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setSidebarOpen(false)}
                      className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs font-semibold transition ${
                        active
                          ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                          : 'text-slate-300 hover:bg-white/5 hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="h-4 w-4" />
                        {item.label}
                      </span>
                      <ChevronLeft className="h-3.5 w-3.5 opacity-60" />
                    </Link>
                  );
                })}
              </nav>
            </div>

            <div className="space-y-2 border-t border-white/10 pt-4">
              <div className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-950/50 px-3 py-2">
                <span className="text-xs text-slate-400">پوسته نمایش</span>
                <ThemeToggle />
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 py-2.5 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/20"
              >
                <LogOut className="h-4 w-4" />
                خروج از حساب کاربری
              </button>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
