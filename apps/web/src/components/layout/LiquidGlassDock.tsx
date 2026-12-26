'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Home,
  BookOpen,
  Compass,
  LayoutDashboard,
  Bell,
  GraduationCap,
  LogIn,
  ShieldCheck,
  Users,
  Settings,
  User,
  Video,
} from 'lucide-react';
import { useAuthStore } from '@/stores/auth.store';

interface DockItem {
  id: string;
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  match: (pathname: string) => boolean;
}

export function LiquidGlassDock() {
  const pathname = usePathname() || '/';
  const user = useAuthStore((s) => s.user);
  const role = user?.role || null;

  const isLiveRoom =
    pathname.startsWith('/student/live/') || pathname.startsWith('/teacher/live/');

  const items: DockItem[] = useMemo(() => {
    if (role === 'STUDENT') {
      return [
        {
          id: 'home',
          href: '/',
          label: 'خانه',
          icon: Home,
          match: (p) => p === '/',
        },
        {
          id: 'explore',
          href: '/student/explore',
          label: 'اساتید',
          icon: Compass,
          match: (p) => p.startsWith('/student/explore'),
        },
        {
          id: 'classes',
          href: '/student/my-classes',
          label: 'کلاس‌ها',
          icon: BookOpen,
          match: (p) =>
            p.startsWith('/student/my-classes') ||
            p.startsWith('/student/watch') ||
            p.startsWith('/student/exams'),
        },
        {
          id: 'dashboard',
          href: '/student/dashboard',
          label: 'داشبورد',
          icon: LayoutDashboard,
          match: (p) => p === '/student/dashboard',
        },
        {
          id: 'notifs',
          href: '/student/dashboard#notifications',
          label: 'اعلان‌ها',
          icon: Bell,
          match: () => false,
        },
      ];
    }

    if (role === 'TEACHER') {
      return [
        {
          id: 'home',
          href: '/',
          label: 'خانه',
          icon: Home,
          match: (p) => p === '/',
        },
        {
          id: 'classes',
          href: '/teacher/classes',
          label: 'کلاس‌ها',
          icon: BookOpen,
          match: (p) => p.startsWith('/teacher/classes') || p.startsWith('/teacher/exams'),
        },
        {
          id: 'videos',
          href: '/#videos',
          label: 'ویدیوها',
          icon: Video,
          match: () => false,
        },
        {
          id: 'dashboard',
          href: '/teacher/dashboard',
          label: 'داشبورد',
          icon: LayoutDashboard,
          match: (p) => p === '/teacher/dashboard',
        },
        {
          id: 'profile',
          href: '/teacher/dashboard',
          label: 'پروفایل',
          icon: User,
          match: () => false,
        },
      ];
    }

    if (role === 'ADMIN' || role === 'SUPER_ADMIN') {
      return [
        {
          id: 'home',
          href: '/',
          label: 'خانه',
          icon: Home,
          match: (p) => p === '/',
        },
        {
          id: 'classes',
          href: '/admin/classes',
          label: 'کلاس‌ها',
          icon: BookOpen,
          match: (p) => p.startsWith('/admin/classes'),
        },
        {
          id: 'users',
          href: '/admin/students',
          label: 'کاربران',
          icon: Users,
          match: (p) => p.startsWith('/admin/students') || p.startsWith('/admin/teachers'),
        },
        {
          id: 'dashboard',
          href: '/admin/dashboard',
          label: 'داشبورد',
          icon: LayoutDashboard,
          match: (p) => p === '/admin/dashboard' || p.startsWith('/admin/roles'),
        },
        {
          id: 'settings',
          href: '/admin/settings',
          label: 'تنظیمات',
          icon: Settings,
          match: (p) => p.startsWith('/admin/settings'),
        },
      ];
    }

    return [
      {
        id: 'home',
        href: '/',
        label: 'خانه',
        icon: Home,
        match: (p) => p === '/',
      },
      {
        id: 'teachers',
        href: '/#teachers',
        label: 'اساتید',
        icon: GraduationCap,
        match: () => false,
      },
      {
        id: 'classes',
        href: '/#classes',
        label: 'دوره‌ها',
        icon: BookOpen,
        match: () => false,
      },
      {
        id: 'login',
        href: '/login',
        label: 'ورود',
        icon: LogIn,
        match: (p) => p.startsWith('/login'),
      },
      {
        id: 'staff',
        href: '/staff-login',
        label: 'اساتید/ادمین',
        icon: ShieldCheck,
        match: (p) => p.startsWith('/staff-login'),
      },
    ];
  }, [role]);

  const activeIndex = useMemo(() => {
    const found = items.findIndex((item) => item.match(pathname));
    return found >= 0 ? found : 0;
  }, [items, pathname]);

  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const displayIndex = hoveredIndex !== null ? hoveredIndex : activeIndex;

  const containerRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Array<HTMLAnchorElement | null>>([]);
  const [bubbleStyle, setBubbleStyle] = useState<{ left: number; width: number; opacity: number }>({
    left: 0,
    width: 0,
    opacity: 0,
  });

  useEffect(() => {
    const updateBubble = () => {
      const container = containerRef.current;
      const el = itemRefs.current[displayIndex];
      if (!container || !el) return;
      const cRect = container.getBoundingClientRect();
      const eRect = el.getBoundingClientRect();
      setBubbleStyle({
        left: eRect.left - cRect.left,
        width: eRect.width,
        opacity: 1,
      });
    };

    updateBubble();
    window.addEventListener('resize', updateBubble);
    return () => window.removeEventListener('resize', updateBubble);
  }, [displayIndex, items]);

  if (isLiveRoom) return null;

  return (
    <div
      dir="rtl"
      className="pointer-events-none fixed inset-x-0 bottom-3 z-40 flex justify-center px-3 sm:bottom-5"
    >
      <nav
        aria-label="نوار ناوبری سریع لیکوئید گلس"
        className="liquid-glass-dock pointer-events-auto relative max-w-[calc(100vw-1rem)] overflow-x-auto rounded-full p-1 sm:p-1.5"
        onMouseLeave={() => setHoveredIndex(null)}
      >
        <div ref={containerRef} className="relative flex items-center gap-0.5 sm:gap-1">
          {/* حباب شیشه‌ای متحرک با افکت فنری (Spring Overshoot) */}
          <span
            aria-hidden="true"
            className="liquid-glass-bubble pointer-events-none absolute inset-y-0 left-0 rounded-full"
            style={{
              transform: `translate3d(${bubbleStyle.left}px, 0, 0)`,
              width: `${bubbleStyle.width}px`,
              opacity: bubbleStyle.opacity,
            }}
          />

          {items.map((item, idx) => {
            const Icon = item.icon;
            const isActive = idx === activeIndex;
            const isHighlighted = idx === displayIndex;
            return (
              <Link
                key={item.id}
                ref={(el) => {
                  itemRefs.current[idx] = el;
                }}
                href={item.href}
                onMouseEnter={() => setHoveredIndex(idx)}
                onFocus={() => setHoveredIndex(idx)}
                className={`relative z-10 flex min-w-[50px] flex-col items-center justify-center gap-0.5 rounded-full px-2 py-1.5 text-[9.5px] font-semibold transition-all duration-300 sm:min-w-[74px] sm:px-4 sm:py-2.5 sm:text-[11px] ${
                  isHighlighted
                    ? 'scale-[1.04] text-white'
                    : isActive
                      ? 'text-white/95'
                      : 'text-slate-300 hover:text-white'
                }`}
              >
                <Icon
                  className={`h-4 w-4 transition-transform duration-300 sm:h-5 sm:w-5 ${
                    isHighlighted ? '-translate-y-0.5' : ''
                  }`}
                />
                <span className="whitespace-nowrap">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
