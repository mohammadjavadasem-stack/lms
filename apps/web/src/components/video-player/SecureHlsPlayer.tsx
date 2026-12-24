'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import videojs from 'video.js';
import type Player from 'video.js/dist/types/player';
import 'video.js/dist/video-js.css';
import { ShieldCheck, AlertTriangle, RefreshCw, Settings2 } from 'lucide-react';
import { useAuthStore } from '@/stores/auth.store';
import { apiClient, toPersianDigits } from '@/lib/api-client';

interface SecureHlsPlayerProps {
  recordingId: string;
  title: string;
  posterUrl?: string;
  onSaveProgress?: (currentSeconds: number, durationSeconds: number) => void;
}

interface QualityOption {
  index: number;
  label: string;
  height: number;
}

const WATERMARK_POSITIONS = [
  { top: '12%', left: '8%' },
  { top: '14%', left: '62%' },
  { top: '44%', left: '35%' },
  { top: '72%', left: '10%' },
  { top: '70%', left: '58%' },
  { top: '28%', left: '42%' },
];

export function SecureHlsPlayer({
  recordingId,
  title,
  posterUrl,
  onSaveProgress,
}: SecureHlsPlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<Player | null>(null);
  const watermarkElRef = useRef<HTMLDivElement | null>(null);
  const lastSavedSecRef = useRef<number>(0);

  const user = useAuthStore((s) => s.user);
  const accessToken = useAuthStore((s) => s.accessToken);
  const autoRefreshTriedRef = useRef(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [qualities, setQualities] = useState<QualityOption[]>([]);
  const [selectedQuality, setSelectedQuality] = useState<number>(-1);
  const [reloadNonce, setReloadNonce] = useState(0);

  const apiBaseUrl =
    process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';
  const manifestUrl = `${apiBaseUrl}/student/recordings/${recordingId}/stream.m3u8`;
  const storageKey = `lms_watch_pos_${recordingId}`;

  const mountWatermarkInsidePlayer = useCallback(
    (player: Player) => {
      const rootEl = player.el() as HTMLElement;
      if (!rootEl) return null;

      rootEl.querySelector('[data-lms-wm="true"]')?.remove();

      const wm = document.createElement('div');
      wm.setAttribute('data-lms-wm', 'true');
      const phoneLabel = user?.phone ? toPersianDigits(user.phone) : 'کاربر مجاز';
      const nowTime = new Date().toLocaleTimeString('fa-IR', {
        hour: '2-digit',
        minute: '2-digit',
      });

      const wrapper = document.createElement('div');
      Object.assign(wrapper.style, {
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '2px',
        lineHeight: '1.3',
      });
      const phoneSpan = document.createElement('span');
      Object.assign(phoneSpan.style, {
        fontSize: '15px',
        fontWeight: '700',
        letterSpacing: '1.5px',
        direction: 'ltr',
      });
      phoneSpan.textContent = phoneLabel;

      const nameSpan = document.createElement('span');
      Object.assign(nameSpan.style, {
        fontSize: '10px',
        opacity: '0.85',
      });
      nameSpan.textContent = `${user?.fullName || ''} • ${nowTime}`;

      wrapper.appendChild(phoneSpan);
      wrapper.appendChild(nameSpan);
      wm.appendChild(wrapper);

      Object.assign(wm.style, {
        position: 'absolute',
        top: '14%',
        left: '10%',
        zIndex: '25',
        pointerEvents: 'none',
        userSelect: 'none',
        color: 'rgba(255, 255, 255, 0.24)',
        textShadow: '0 1px 4px rgba(0, 0, 0, 0.65)',
        background: 'rgba(15, 23, 42, 0.18)',
        border: '1px solid rgba(255, 255, 255, 0.08)',
        borderRadius: '10px',
        padding: '6px 12px',
        transition: 'top 1.4s ease-in-out, left 1.4s ease-in-out',
        transform: 'rotate(-8deg)',
        fontFamily: 'inherit',
      });

      rootEl.appendChild(wm);
      watermarkElRef.current = wm;
      return wm;
    },
    [user?.phone, user?.fullName],
  );

  const moveWatermark = useCallback(() => {
    const wm = watermarkElRef.current;
    if (!wm) return;
    const pos =
      WATERMARK_POSITIONS[Math.floor(Math.random() * WATERMARK_POSITIONS.length)];
    wm.style.top = pos.top;
    wm.style.left = pos.left;
  }, []);

  const handleQualityChange = (targetIndex: number) => {
    const player = playerRef.current as any;
    const ql = player?.qualityLevels?.();
    if (!ql) return;
    for (let i = 0; i < ql.length; i++) {
      ql[i].enabled = targetIndex === -1 ? true : i === targetIndex;
    }
    setSelectedQuality(targetIndex);
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !accessToken) return;

    setErrorMsg(null);

    const vhsApi = (videojs as any).Vhs;
    const xhrRequestHook = (options: any) => {
      if (
        typeof options.uri === 'string' &&
        (options.uri.startsWith(apiBaseUrl) || options.uri.includes('/student/recordings/'))
      ) {
        const latestToken = useAuthStore.getState().accessToken;
        options.headers = {
          ...(options.headers || {}),
          ...(latestToken ? { Authorization: `Bearer ${latestToken}` } : {}),
        };
      }
      return options;
    };

    if (vhsApi?.xhr?.onRequest) {
      vhsApi.xhr.onRequest(xhrRequestHook);
    }

    const videoEl = document.createElement('video-js');
    videoEl.className = 'video-js vjs-big-play-centered vjs-fluid rounded-2xl overflow-hidden';
    videoEl.setAttribute('playsinline', 'true');
    videoEl.setAttribute('controlsList', 'nodownload noplaybackrate');
    videoEl.setAttribute('disablePictureInPicture', 'true');
    container.innerHTML = '';
    container.appendChild(videoEl);

    const blockContextMenu = (e: MouseEvent) => e.preventDefault();
    videoEl.addEventListener('contextmenu', blockContextMenu);

    const player = videojs(videoEl, {
      controls: true,
      fluid: true,
      responsive: true,
      preload: 'auto',
      poster: posterUrl,
      playbackRates: [0.75, 1, 1.25, 1.5, 2],
      html5: {
        vhs: {
          overrideNative: true,
          enableLowInitialPlaylist: true,
          smoothQualityChange: true,
          withCredentials: false,
        },
        nativeAudioTracks: false,
        nativeVideoTracks: false,
      },
      sources: [{ src: manifestUrl, type: 'application/x-mpegURL' }],
    });

    playerRef.current = player;

    player.on('loadedmetadata', () => {
      const ql = (player as any).qualityLevels?.();
      if (ql && ql.length > 0) {
        const list: QualityOption[] = [];
        for (let i = 0; i < ql.length; i++) {
          if (ql[i].height) {
            list.push({ index: i, height: ql[i].height, label: `${ql[i].height}p` });
          }
        }
        list.sort((a, b) => b.height - a.height);
        setQualities(list);
      }

      const savedSec = Number(localStorage.getItem(storageKey) || 0);
      const duration = player.duration() || 0;
      if (savedSec > 5 && duration > 0 && savedSec < duration - 10) {
        player.currentTime(savedSec);
      }
    });

    player.on('timeupdate', () => {
      const current = Math.floor(player.currentTime() || 0);
      const duration = Math.floor(player.duration() || 0);
      if (Math.abs(current - lastSavedSecRef.current) >= 15 && duration > 0) {
        lastSavedSecRef.current = current;
        localStorage.setItem(storageKey, String(current));
        onSaveProgress?.(current, duration);
      }
    });

    player.on('error', async () => {
      const err = player.error();
      if (!autoRefreshTriedRef.current) {
        autoRefreshTriedRef.current = true;
        try {
          const { data } = await apiClient.post('/auth/refresh');
          useAuthStore.getState().setSession(data.data.accessToken, data.data.user);
          setReloadNonce((n) => n + 1);
          return;
        } catch {
          // fall through to error message
        }
      }
      setErrorMsg(
        err?.message ||
          'خطا در بارگذاری یا رمزگشایی ویدیو. مطمئن شوید دسترسی مجاز و اینترنت پایدار دارید.',
      );
    });

    mountWatermarkInsidePlayer(player);
    const wmInterval = setInterval(moveWatermark, 12000);

    const observer = new MutationObserver(() => {
      const rootEl = player.el() as HTMLElement;
      const wm = rootEl?.querySelector('[data-lms-wm="true"]') as HTMLElement | null;
      const isHidden =
        !wm ||
        wm.style.display === 'none' ||
        wm.style.visibility === 'hidden' ||
        Number(wm.style.opacity || '1') === 0;
      if (isHidden) {
        player.pause();
        mountWatermarkInsidePlayer(player);
      }
    });

    observer.observe(player.el(), {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['style', 'class', 'hidden'],
    });

    return () => {
      clearInterval(wmInterval);
      observer.disconnect();
      videoEl.removeEventListener('contextmenu', blockContextMenu);
      if (vhsApi?.xhr?.offRequest) {
        vhsApi.xhr.offRequest(xhrRequestHook);
      }
      if (playerRef.current && !playerRef.current.isDisposed()) {
        playerRef.current.dispose();
        playerRef.current = null;
      }
    };
  }, [
    accessToken,
    apiBaseUrl,
    manifestUrl,
    posterUrl,
    storageKey,
    reloadNonce,
    mountWatermarkInsidePlayer,
    moveWatermark,
    onSaveProgress,
  ]);

  return (
    <div dir="rtl" className="w-full space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-slate-900/75 px-4 py-2.5 backdrop-blur-md">
        <div className="flex min-w-0 items-center gap-2">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
          <h2 className="truncate text-sm font-bold text-white">{title}</h2>
          <span className="hidden rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-300 sm:inline">
            پخش امن AES-128
          </span>
        </div>

        {qualities.length > 0 && (
          <div className="flex items-center gap-1.5 text-xs">
            <Settings2 className="h-3.5 w-3.5 text-slate-400" />
            <select
              aria-label="کیفیت پخش ویدیو"
              value={selectedQuality}
              onChange={(e) => handleQualityChange(Number(e.target.value))}
              className="rounded-xl border border-white/15 bg-slate-950 px-2.5 py-1 text-xs text-slate-200 outline-none focus:border-indigo-400"
            >
              <option value={-1}>کیفیت خودکار (Auto)</option>
              {qualities.map((q) => (
                <option key={q.index} value={q.index}>
                  {q.label}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-black shadow-2xl">
        <div dir="ltr" ref={containerRef} className="w-full" />

        {errorMsg && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-slate-950/90 p-6 text-center backdrop-blur-sm">
            <AlertTriangle className="mb-3 h-10 w-10 text-amber-400" />
            <p className="max-w-md text-sm leading-6 text-slate-200">{errorMsg}</p>
            <button
              type="button"
              onClick={() => setReloadNonce((n) => n + 1)}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              تلاش مجدد
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
