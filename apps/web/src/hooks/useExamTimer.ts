'use client';

import { useEffect, useRef, useState } from 'react';

interface UseExamTimerOptions {
  serverNowIso: string | null;
  deadlineIso: string | null;
  enabled: boolean;
  onExpire: () => void;
}

export function useExamTimer({
  serverNowIso,
  deadlineIso,
  enabled,
  onExpire,
}: UseExamTimerOptions) {
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const expiredFiredRef = useRef(false);
  const onExpireRef = useRef(onExpire);

  useEffect(() => {
    onExpireRef.current = onExpire;
  }, [onExpire]);

  useEffect(() => {
    if (!enabled || !serverNowIso || !deadlineIso) {
      setRemainingSeconds(null);
      return;
    }

    expiredFiredRef.current = false;
    const serverOffsetMs = new Date(serverNowIso).getTime() - Date.now();
    const deadlineMs = new Date(deadlineIso).getTime();

    const computeRemaining = () => {
      const syncedNowMs = Date.now() + serverOffsetMs;
      return Math.max(0, Math.floor((deadlineMs - syncedNowMs) / 1000));
    };

    const initial = computeRemaining();
    setRemainingSeconds(initial);

    if (initial === 0) {
      expiredFiredRef.current = true;
      onExpireRef.current();
      return;
    }

    const interval = setInterval(() => {
      const sec = computeRemaining();
      setRemainingSeconds(sec);
      if (sec <= 0 && !expiredFiredRef.current) {
        expiredFiredRef.current = true;
        clearInterval(interval);
        onExpireRef.current();
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [serverNowIso, deadlineIso, enabled]);

  const isWarning = remainingSeconds !== null && remainingSeconds <= 300 && remainingSeconds > 60;
  const isCritical = remainingSeconds !== null && remainingSeconds <= 60;

  return { remainingSeconds, isWarning, isCritical };
}
