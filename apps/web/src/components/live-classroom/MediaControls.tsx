'use client';

import React from 'react';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  MonitorUp,
  MonitorOff,
  PhoneOff,
  MessageSquare,
  Users,
  Lock,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import { MediaPermissions } from '@/stores/classroom.store';
import { toPersianDigits } from '@/lib/api-client';

interface MediaControlsProps {
  isTeacher: boolean;
  permissions: MediaPermissions;
  isMicOn: boolean;
  isCamOn: boolean;
  isScreenOn: boolean;
  activeSidebarTab: 'chat' | 'participants' | null;
  participantsCount: number;
  unreadMessages: number;
  isEndingSession?: boolean;
  onToggleMic: () => void;
  onToggleCam: () => void;
  onToggleScreen: () => void;
  onToggleSidebar: (tab: 'chat' | 'participants') => void;
  onLeaveOrEnd: () => void;
}

export function MediaControls({
  isTeacher,
  permissions,
  isMicOn,
  isCamOn,
  isScreenOn,
  activeSidebarTab,
  participantsCount,
  unreadMessages,
  isEndingSession = false,
  onToggleMic,
  onToggleCam,
  onToggleScreen,
  onToggleSidebar,
  onLeaveOrEnd,
}: MediaControlsProps) {
  const micLocked = !isTeacher && !permissions.canSpeak;
  const camLocked = !isTeacher && !permissions.canShowVideo;

  return (
    <div className="border-t border-white/10 bg-slate-900/85 px-4 py-3 backdrop-blur-xl">
      {!isTeacher && (
        <div className="mb-2.5 flex flex-wrap items-center justify-center gap-2 text-[11px]">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-medium ${
              permissions.canSpeak
                ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
                : 'border-white/10 bg-slate-950/70 text-slate-400'
            }`}
          >
            {permissions.canSpeak ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" />
                اجازه میکروفن فعال است
              </>
            ) : (
              <>
                <Lock className="h-3 w-3" />
                میکروفن توسط استاد بسته است
              </>
            )}
          </span>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-medium ${
              permissions.canShowVideo
                ? 'border-cyan-400/35 bg-cyan-500/15 text-cyan-300'
                : 'border-white/10 bg-slate-950/70 text-slate-400'
            }`}
          >
            {permissions.canShowVideo ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" />
                اجازه دوربین فعال است
              </>
            ) : (
              <>
                <Lock className="h-3 w-3" />
                دوربین توسط استاد بسته است
              </>
            )}
          </span>
        </div>
      )}

      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 sm:gap-2.5">
          <button
            type="button"
            disabled={micLocked}
            onClick={onToggleMic}
            className={`relative flex h-11 items-center gap-2 rounded-2xl border px-4 text-xs font-semibold transition ${
              micLocked
                ? 'cursor-not-allowed border-white/5 bg-slate-950/50 text-slate-500'
                : isMicOn
                  ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                  : 'border-white/15 bg-slate-800/80 text-white hover:bg-slate-700'
            }`}
          >
            {micLocked ? (
              <Lock className="h-4 w-4" />
            ) : isMicOn ? (
              <Mic className="h-4 w-4" />
            ) : (
              <MicOff className="h-4 w-4 text-rose-400" />
            )}
            <span className="hidden sm:inline">
              {micLocked ? 'میکروفن قفل' : isMicOn ? 'میکروفن روشن' : 'میکروفن خاموش'}
            </span>
          </button>

          <button
            type="button"
            disabled={camLocked}
            onClick={onToggleCam}
            className={`flex h-11 items-center gap-2 rounded-2xl border px-4 text-xs font-semibold transition ${
              camLocked
                ? 'cursor-not-allowed border-white/5 bg-slate-950/50 text-slate-500'
                : isCamOn
                  ? 'border-cyan-400/40 bg-cyan-500/20 text-cyan-200 hover:bg-cyan-500/30'
                  : 'border-white/15 bg-slate-800/80 text-white hover:bg-slate-700'
            }`}
          >
            {camLocked ? (
              <Lock className="h-4 w-4" />
            ) : isCamOn ? (
              <Video className="h-4 w-4" />
            ) : (
              <VideoOff className="h-4 w-4 text-rose-400" />
            )}
            <span className="hidden sm:inline">
              {camLocked ? 'دوربین قفل' : isCamOn ? 'دوربین روشن' : 'دوربین خاموش'}
            </span>
          </button>

          {isTeacher && (
            <button
              type="button"
              onClick={onToggleScreen}
              className={`flex h-11 items-center gap-2 rounded-2xl border px-4 text-xs font-semibold transition ${
                isScreenOn
                  ? 'border-indigo-400/50 bg-indigo-600 text-white hover:bg-indigo-500'
                  : 'border-white/15 bg-slate-800/80 text-white hover:bg-slate-700'
              }`}
            >
              {isScreenOn ? <MonitorOff className="h-4 w-4" /> : <MonitorUp className="h-4 w-4" />}
              <span className="hidden md:inline">
                {isScreenOn ? 'توقف اشتراک صفحه' : 'اشتراک صفحه'}
              </span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleSidebar('participants')}
            className={`flex h-11 items-center gap-1.5 rounded-2xl border px-3.5 text-xs font-medium transition ${
              activeSidebarTab === 'participants'
                ? 'border-indigo-400/40 bg-indigo-500/20 text-indigo-200'
                : 'border-white/10 bg-slate-800/70 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Users className="h-4 w-4" />
            <span>{toPersianDigits(participantsCount)}</span>
          </button>

          <button
            type="button"
            onClick={() => onToggleSidebar('chat')}
            className={`relative flex h-11 items-center gap-1.5 rounded-2xl border px-3.5 text-xs font-medium transition ${
              activeSidebarTab === 'chat'
                ? 'border-indigo-400/40 bg-indigo-500/20 text-indigo-200'
                : 'border-white/10 bg-slate-800/70 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <MessageSquare className="h-4 w-4" />
            <span className="hidden sm:inline">گفتگو</span>
            {unreadMessages > 0 && (
              <span className="absolute -left-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                {toPersianDigits(unreadMessages)}
              </span>
            )}
          </button>

          <button
            type="button"
            disabled={isEndingSession}
            onClick={onLeaveOrEnd}
            className="flex h-11 items-center gap-2 rounded-2xl bg-rose-600 px-4 text-xs font-bold text-white shadow-lg shadow-rose-600/25 transition hover:bg-rose-500 disabled:opacity-60"
          >
            {isEndingSession ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <PhoneOff className="h-4 w-4" />
            )}
            <span>{isTeacher ? 'پایان جلسه و ذخیره ضبط' : 'خروج از کلاس'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
