'use client';

import React, { useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthBootstrap } from './AuthBootstrap';
import { GlobalThemeSync } from './GlobalThemeSync';
import { LiquidGlassDock } from '@/components/layout/LiquidGlassDock';
import { useThemeStore } from '@/stores/theme.store';

export function AppProviders({ children }: { children: React.ReactNode }) {
  const setTheme = useThemeStore((s) => s.setTheme);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('lms_theme');
      if (saved === 'light' || saved === 'dark') {
        setTheme(saved);
      } else {
        setTheme('light');
      }
    } catch {
      setTheme('light');
    }
  }, [setTheme]);

  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <AuthBootstrap>
        <GlobalThemeSync />
        {children}
        <LiquidGlassDock />
      </AuthBootstrap>
    </QueryClientProvider>
  );
}
