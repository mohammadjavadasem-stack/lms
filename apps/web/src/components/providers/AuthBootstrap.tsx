'use client';

import React, { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { apiClient } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth.store';

export function AuthBootstrap({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { accessToken, setSession, clearSession } = useAuthStore();
  const [ready, setReady] = useState(Boolean(accessToken));

  const isProtectedPath =
    pathname.startsWith('/admin') ||
    pathname.startsWith('/teacher') ||
    pathname.startsWith('/student');

  useEffect(() => {
    if (accessToken || !isProtectedPath) {
      setReady(true);
      return;
    }

    let mounted = true;
    apiClient
      .post('/auth/refresh')
      .then(({ data }) => {
        if (!mounted) return;
        setSession(data.data.accessToken, data.data.user);
      })
      .catch(() => {
        if (!mounted) return;
        clearSession();
        window.location.replace(
          pathname.startsWith('/student') ? '/login' : '/staff-login',
        );
      })
      .finally(() => {
        if (mounted) setReady(true);
      });

    return () => {
      mounted = false;
    };
  }, [accessToken, isProtectedPath, pathname, setSession, clearSession]);

  if (!ready && isProtectedPath) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-400" />
      </div>
    );
  }

  return <>{children}</>;
}
