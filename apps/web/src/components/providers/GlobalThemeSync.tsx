'use client';

import React, { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { SeasonalEffects, type SeasonalTheme } from '@/components/effects/SeasonalEffects';

interface PublicLandingThemeConfig {
  config?: {
    primaryHex?: string;
    seasonalTheme?: SeasonalTheme;
    buttonEffects?: boolean;
  };
}

export function GlobalThemeSync() {
  const pathname = usePathname();
  const isLiveRoom =
    pathname?.startsWith('/student/live/') || pathname?.startsWith('/teacher/live/');

  const { data } = useQuery<PublicLandingThemeConfig>({
    queryKey: ['public-landing'],
    queryFn: async () => (await apiClient.get('/public/landing')).data.data,
    staleTime: 60000,
  });

  const seasonalTheme: SeasonalTheme = data?.config?.seasonalTheme || 'NONE';
  const primaryHex = /^#[0-9a-fA-F]{6}$/.test(data?.config?.primaryHex || '')
    ? data!.config!.primaryHex!
    : '#4f46e5';

  useEffect(() => {
    const season = (seasonalTheme || 'NONE').toLowerCase();
    document.documentElement.setAttribute('data-season', season);
    document.documentElement.style.setProperty('--brand-hex', primaryHex);
  }, [seasonalTheme, primaryHex]);

  // در داخل اتاق کلاس زنده، افکت‌های شناور نمایش داده نمی‌شوند تا تمرکز روی پخش زنده باشد
  if (isLiveRoom) return null;

  return <SeasonalEffects theme={seasonalTheme} />;
}
