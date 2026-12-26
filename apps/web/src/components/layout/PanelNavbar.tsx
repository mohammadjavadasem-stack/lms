'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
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
  ArrowRight,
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
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const navRef = useRef<HTMLDivElement>(null);
  const linkRefs = useRef<Array<HTMLAnchorElement | null>>([]);
  const [bubble, setBubble] = useState<{ top: number; height: number; opacity: number }>({
    top: 0,
    height: 0,
    opacity: 0,
  });

  const navLinks = LINKS_BY_ROLE[role];
  const activeIdx = useMemo(() => {
    const idx = navLinks.findIndex((item) => pathname.startsWith(item.href));
    return idx >= 0 ? idx : 0;
  }, [navLinks, pathname]);
  const displayIdx = hoveredIdx !== null ? hoveredIdx : activeIdx;

  useEffect(() => {
    if (!sidebarOpen) {
      setHoveredIdx(null);
      return;
    }
    const updateBubble = () => {
      const container = navRef.current;
      const el = linkRefs.current[displayIdx];
      if (!container || !el) return;
      const cRect = container.getBoundingClientRect();
      const eRect = el.getBoundingClientRect();
      setBubble({
        top: eRect.top - cRect.top,
        height: eRect.height,
        opacity: 1,
      });
    };
    const raf = requestAnimationFrame(updateBubble);
    window.addEventListener('resize', updateBubble);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', updateBubble);
    };
  }, [sidebarOpen, displayIdx, navLinks.length]);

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

  const dashboardHref = LINKS_BY_ROLE[role][0].href;
  const showBackButton = pathname !== dashboardHref;

  const handleBack = () => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      router.back();
    } else {
      router.push(dashboardHref);
    }
  };

  return (
    <>
      <nav
        dir="rtl"
        className="liquid-glass-panel sticky top-0 z-30 border-b px-4 py-3 sm:px-8"
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
          {/* سمت راست: دکمه همبرگری منو + دکمه بازگشت + لوگو */}
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="باز کردن منوی دسترسی‌ها"
              className="liquid-glass-btn inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-200 hover:text-white sm:h-10 sm:w-10"
            >
              <Menu className="h-5 w-5" />
            </button>

            {showBackButton && (
              <button
                type="button"
                onClick={handleBack}
                aria-label="بازگشت به صفحه قبل"
                title="بازگشت"
                className="liquid-glass-btn inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold text-slate-200 hover:text-white sm:h-10 sm:px-3.5"
              >
                <ArrowRight className="h-4 w-4" />
                <span className="hidden sm:inline">بازگشت</span>
              </button>
            )}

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
              className="liquid-glass-btn inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-rose-200 hover:text-rose-100"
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

          <aside className="liquid-glass-panel relative z-10 flex h-full w-72 max-w-[85vw] flex-col justify-between border-l p-5">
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
                  className="liquid-glass-btn rounded-full p-2 text-slate-300 hover:text-white"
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

              <nav
                ref={navRef}
                onMouseLeave={() => setHoveredIdx(null)}
                className="relative space-y-1.5"
              >
                {/* حباب لغزنده عمودی لیکوئید گلس هنگام جابه‌جایی بین بخش‌ها */}
                <span
                  aria-hidden="true"
                  className="liquid-glass-bubble-y pointer-events-none absolute inset-x-0 top-0 rounded-2xl"
                  style={{
                    transform: `translate3d(0, ${bubble.top}px, 0)`,
                    height: `${bubble.height}px`,
                    opacity: bubble.opacity,
                  }}
                />

                {navLinks.map((item, idx) => {
                  const isHighlighted = idx === displayIdx;
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      ref={(el) => {
                        linkRefs.current[idx] = el;
                      }}
                      href={item.href}
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onFocus={() => setHoveredIdx(idx)}
                      onClick={() => setSidebarOpen(false)}
                      className={`relative z-10 flex items-center justify-between rounded-2xl px-3.5 py-2.5 text-xs font-semibold transition-colors duration-300 ${
                        isHighlighted
                          ? 'text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="h-4 w-4" />
                        {item.label}
                      </span>
                      <ChevronLeft
                        className={`h-3.5 w-3.5 transition-transform duration-300 ${
                          isHighlighted ? '-translate-x-0.5 opacity-95' : 'opacity-50'
                        }`}
                      />
                    </Link>
                  );
                })}
              </nav>
            </div>

            <div className="space-y-2 border-t border-white/10 pt-4">
              <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-slate-950/50 px-3 py-2">
                <span className="text-xs text-slate-400">پوسته نمایش</span>
                <ThemeToggle />
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="liquid-glass-btn flex w-full items-center justify-center gap-2 rounded-full py-2.5 text-xs font-semibold text-rose-200 hover:text-rose-100"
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
