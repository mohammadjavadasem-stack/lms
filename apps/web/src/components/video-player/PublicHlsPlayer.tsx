'use client';

import React, { useEffect, useRef, useState } from 'react';
import videojs from 'video.js';
import type Player from 'video.js/dist/types/player';
import 'video.js/dist/video-js.css';
import { AlertTriangle } from 'lucide-react';

export function PublicHlsPlayer({ recordingId, title }: { recordingId: string; title: string }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<Player | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';
  const manifestUrl = `${apiBaseUrl}/public/recordings/${recordingId}/stream.m3u8`;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    setErrorMsg(null);

    const videoEl = document.createElement('video-js');
    videoEl.className = 'video-js vjs-big-play-centered vjs-fluid rounded-xl overflow-hidden';
    videoEl.setAttribute('playsinline', 'true');
    container.innerHTML = '';
    container.appendChild(videoEl);

    const player = videojs(videoEl, {
      controls: true,
      fluid: true,
      responsive: true,
      preload: 'auto',
      html5: {
        vhs: {
          overrideNative: true,
          enableLowInitialPlaylist: true,
          smoothQualityChange: true,
        },
      },
      sources: [{ src: manifestUrl, type: 'application/x-mpegURL' }],
    });

    playerRef.current = player;

    player.on('error', () => {
      setErrorMsg('خطا در بارگذاری ویدیو معرفی دوره.');
    });

    return () => {
      if (playerRef.current && !playerRef.current.isDisposed()) {
        playerRef.current.dispose();
        playerRef.current = null;
      }
    };
  }, [manifestUrl]);

  return (
    <div dir="rtl" className="space-y-2">
      <p className="text-sm font-bold text-white">{title}</p>
      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-black">
        <div dir="ltr" ref={containerRef} className="w-full" />
        {errorMsg && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/90 p-4 text-center text-xs text-slate-200">
            <AlertTriangle className="mb-2 h-7 w-7 text-amber-400" />
            {errorMsg}
          </div>
        )}
      </div>
    </div>
  );
}
