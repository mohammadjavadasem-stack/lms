'use client';

import React, { useEffect, useRef } from 'react';
import { Maximize2, MonitorUp, Mic, GraduationCap, VideoOff } from 'lucide-react';
import { ClassroomStream } from '@/stores/classroom.store';

interface VideoGridProps {
  streams: ClassroomStream[];
  teacherName: string;
}

function VideoTile({
  item,
  featured = false,
  hasActiveMic = false,
}: {
  item: ClassroomStream;
  featured?: boolean;
  hasActiveMic?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.srcObject = item.stream;
    return () => {
      el.srcObject = null;
    };
  }, [item.stream]);

  const handleFullscreen = () => {
    videoRef.current?.requestFullscreen?.().catch(() => undefined);
  };

  const isScreen = item.source === 'screen';
  const isTeacher = item.role === 'TEACHER';

  return (
    <div
      className={`group relative overflow-hidden rounded-2xl border bg-slate-900/90 shadow-lg transition ${
        featured
          ? 'h-full w-full border-cyan-500/30'
          : isTeacher
            ? 'aspect-video border-indigo-400/40'
            : 'aspect-video border-white/10'
      }`}
    >
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={item.isLocal || isScreen}
        className={`h-full w-full ${
          isScreen ? 'bg-black object-contain' : 'object-cover'
        } ${item.isLocal && !isScreen ? '-scale-x-100' : ''}`}
      />

      {isScreen && (
        <div className="absolute right-3 top-3 flex items-center gap-1.5 rounded-xl border border-cyan-400/30 bg-slate-950/75 px-3 py-1 text-xs font-medium text-cyan-300 backdrop-blur-md">
          <MonitorUp className="h-3.5 w-3.5" />
          اشتراک صفحه {item.fullName}
        </div>
      )}

      <button
        type="button"
        onClick={handleFullscreen}
        title="نمایش تمام‌صفحه"
        className="absolute left-3 top-3 rounded-xl border border-white/15 bg-slate-950/70 p-2 text-slate-200 opacity-0 backdrop-blur-md transition hover:bg-slate-900 group-hover:opacity-100"
      >
        <Maximize2 className="h-4 w-4" />
      </button>

      <div className="absolute bottom-3 right-3 left-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-slate-950/75 px-3 py-1.5 text-xs text-white backdrop-blur-md">
          {isTeacher && <GraduationCap className="h-3.5 w-3.5 text-indigo-400" />}
          <span className="truncate font-medium">
            {item.fullName}
            {item.isLocal ? ' (شما)' : ''}
          </span>
        </div>

        {hasActiveMic && (
          <div className="flex h-7 w-7 items-center justify-center rounded-full border border-emerald-400/40 bg-emerald-500/20 text-emerald-300 backdrop-blur-md">
            <Mic className="h-3.5 w-3.5" />
          </div>
        )}
      </div>
    </div>
  );
}

function RemoteAudioPlayer({ stream }: { stream: MediaStream }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.srcObject = stream;
    return () => {
      el.srcObject = null;
    };
  }, [stream]);

  return <audio ref={audioRef} autoPlay playsInline className="hidden" />;
}

export function VideoGrid({ streams, teacherName }: VideoGridProps) {
  const screenStream = streams.find((s) => s.source === 'screen');
  const webcamStreams = streams.filter((s) => s.source === 'webcam');
  const remoteAudioStreams = streams.filter((s) => s.source === 'mic' && !s.isLocal);
  const activeMicUserIds = new Set(
    streams.filter((s) => s.source === 'mic').map((s) => s.userId),
  );

  const gridColsClass =
    webcamStreams.length <= 1
      ? 'grid-cols-1 max-w-4xl mx-auto'
      : webcamStreams.length === 2
        ? 'grid-cols-1 md:grid-cols-2'
        : webcamStreams.length <= 4
          ? 'grid-cols-1 sm:grid-cols-2'
          : 'grid-cols-2 lg:grid-cols-3';

  return (
    <div className="relative flex h-full w-full flex-col gap-3 overflow-hidden p-3 sm:p-4">
      {remoteAudioStreams.map((audioItem) => (
        <RemoteAudioPlayer key={audioItem.producerId} stream={audioItem.stream} />
      ))}

      {screenStream ? (
        <div className="flex h-full min-h-0 flex-col gap-3 lg:flex-row">
          <div className="min-h-0 flex-1">
            <VideoTile
              item={screenStream}
              featured
              hasActiveMic={activeMicUserIds.has(screenStream.userId)}
            />
          </div>

          {webcamStreams.length > 0 && (
            <div className="flex shrink-0 gap-2.5 overflow-x-auto pb-1 lg:w-64 lg:flex-col lg:overflow-y-auto lg:pb-0">
              {webcamStreams.map((cam) => (
                <div key={cam.producerId} className="w-52 shrink-0 lg:w-full">
                  <VideoTile item={cam} hasActiveMic={activeMicUserIds.has(cam.userId)} />
                </div>
              ))}
            </div>
          )}
        </div>
      ) : webcamStreams.length > 0 ? (
        <div className={`grid w-full flex-1 place-content-center gap-3 overflow-y-auto ${gridColsClass}`}>
          {webcamStreams.map((cam) => (
            <VideoTile
              key={cam.producerId}
              item={cam}
              hasActiveMic={activeMicUserIds.has(cam.userId)}
            />
          ))}
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center rounded-3xl border border-white/10 bg-slate-900/40 p-8 text-center">
          <div className="mb-4 flex h-20 w-20 items-center justify-center rounded-3xl border border-indigo-400/25 bg-indigo-500/10 text-indigo-300">
            <VideoOff className="h-9 w-9" />
          </div>
          <h3 className="text-lg font-bold text-white">در انتظار انتشار تصویر کلاس</h3>
          <p className="mt-2 max-w-md text-xs leading-6 text-slate-400">
            هم‌اکنون تصویری از سوی استاد <strong className="text-slate-200">{teacherName}</strong> فعال نیست.
            {remoteAudioStreams.length > 0 && ' استریم صوتی کلاس در حال پخش است.'}
          </p>

          {streams.filter((s) => s.source === 'mic').length > 0 && (
            <div className="mt-6 flex flex-wrap justify-center gap-2.5">
              {streams
                .filter((s) => s.source === 'mic')
                .map((mic) => (
                  <div
                    key={mic.producerId}
                    className="flex items-center gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs font-medium text-emerald-200"
                  >
                    <Mic className="h-3.5 w-3.5 animate-pulse text-emerald-400" />
                    <span>{mic.fullName} در حال صحبت است</span>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
