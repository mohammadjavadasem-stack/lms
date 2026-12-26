'use client';

import React, { useState } from 'react';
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
  Hand,
  Settings,
  SmilePlus,
  PenTool,
  Radio,
  Paperclip,
  X,
} from 'lucide-react';
import { MediaPermissions } from '@/stores/classroom.store';
import type { RoomSettings } from '@/hooks/useWebRTC';
import { toPersianDigits } from '@/lib/api-client';

const REACTION_EMOJIS = [
  { emoji: '😂', label: 'خنده' },
  { emoji: '👍', label: 'تایید' },
  { emoji: '❤️', label: 'عالی' },
  { emoji: '👏', label: 'تشویق' },
  { emoji: '🌸', label: 'گل' },
  { emoji: '🎉', label: 'آفرین' },
  { emoji: '🤔', label: 'سوال' },
  { emoji: '🔥', label: 'فوق‌العاده' },
];

interface MediaControlsProps {
  isTeacher: boolean;
  permissions: MediaPermissions;
  roomSettings: RoomSettings;
  isMicOn: boolean;
  isCamOn: boolean;
  isScreenOn: boolean;
  isHandRaised?: boolean;
  raisedHandsCount?: number;
  activeSidebarTab: 'chat' | 'participants' | null;
  participantsCount: number;
  unreadMessages: number;
  isEndingSession?: boolean;
  onToggleMic: () => void;
  onToggleCam: () => void;
  onToggleScreen: () => void;
  onToggleHandRaise?: () => void;
  onSendReaction: (emoji: string) => void;
  onUpdateRoomSettings?: (patch: Partial<RoomSettings>) => void;
  onOpenFileUpload?: () => void;
  onToggleSidebar: (tab: 'chat' | 'participants') => void;
  onLeaveOrEnd: () => void;
}

export function MediaControls({
  isTeacher,
  permissions,
  roomSettings,
  isMicOn,
  isCamOn,
  isScreenOn,
  isHandRaised = false,
  raisedHandsCount = 0,
  activeSidebarTab,
  participantsCount,
  unreadMessages,
  isEndingSession = false,
  onToggleMic,
  onToggleCam,
  onToggleScreen,
  onToggleHandRaise,
  onSendReaction,
  onUpdateRoomSettings,
  onOpenFileUpload,
  onToggleSidebar,
  onLeaveOrEnd,
}: MediaControlsProps) {
  const [showReactions, setShowReactions] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  const micLocked = !isTeacher && !permissions.canSpeak;
  const camLocked = !isTeacher && !permissions.canShowVideo;
  const screenAllowed = isTeacher || roomSettings.allowStudentScreenShare;

  return (
    <div className="relative border-t border-white/10 bg-slate-900/90 px-3 py-2.5 sm:px-4 sm:py-3">
      {/* منوی چرخ‌دنده تنظیمات معلم */}
      {isTeacher && showSettings && onUpdateRoomSettings && (
        <div
          dir="rtl"
          className="absolute bottom-full right-3 z-50 mb-2 w-72 space-y-3 rounded-3xl border border-white/20 bg-slate-900/95 p-4 shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-white/10 pb-2">
            <h3 className="flex items-center gap-1.5 text-xs font-bold text-white">
              <Settings className="h-4 w-4 text-indigo-400" />
              تنظیمات و دسترسی‌های کلاس
            </h3>
            <button
              type="button"
              onClick={() => setShowSettings(false)}
              className="rounded-lg p-1 text-slate-400 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {[
            {
              key: 'allowStudentMic' as const,
              label: 'اجازه میکروفن دانش‌آموزان',
              value: roomSettings.allowStudentMic,
            },
            {
              key: 'allowStudentCam' as const,
              label: 'اجازه دوربین دانش‌آموزان',
              value: roomSettings.allowStudentCam,
            },
            {
              key: 'allowStudentScreenShare' as const,
              label: 'اجازه اشتراک صفحه دانش‌آموز',
              value: roomSettings.allowStudentScreenShare,
            },
            {
              key: 'whiteboardEnabled' as const,
              label: 'فعال‌سازی تخته وایت‌برد',
              value: roomSettings.whiteboardEnabled,
            },
            {
              key: 'isRecording' as const,
              label: 'ضبط خودکار جلسه',
              value: roomSettings.isRecording,
            },
          ].map((item) => (
            <label
              key={item.key}
              className="flex cursor-pointer items-center justify-between rounded-2xl border border-white/10 bg-slate-950/60 px-3 py-2 text-xs text-slate-200"
            >
              <span>{item.label}</span>
              <input
                type="checkbox"
                checked={item.value}
                onChange={(e) => onUpdateRoomSettings({ [item.key]: e.target.checked })}
                className="h-4 w-4 accent-indigo-500"
              />
            </label>
          ))}
        </div>
      )}

      {/* پنل انتخاب واکنش‌های ایموجی شبیه گوگل میت */}
      {showReactions && (
        <div
          dir="rtl"
          className="absolute bottom-full left-1/2 z-50 mb-2 flex -translate-x-1/2 items-center gap-1 rounded-full border border-white/20 bg-slate-900/95 px-2.5 py-2 shadow-2xl"
        >
          {REACTION_EMOJIS.map((r) => (
            <button
              key={r.emoji}
              type="button"
              title={r.label}
              onClick={() => {
                onSendReaction(r.emoji);
                setShowReactions(false);
              }}
              className="flex h-9 w-9 items-center justify-center rounded-full text-xl transition hover:scale-125 hover:bg-white/10"
            >
              {r.emoji}
            </button>
          ))}
        </div>
      )}

      {!isTeacher && (
        <div className="mb-2 flex flex-wrap items-center justify-center gap-1.5 text-[10px] sm:text-[11px]">
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-medium ${
              permissions.canSpeak
                ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
                : 'border-white/10 bg-slate-950/70 text-slate-400'
            }`}
          >
            {permissions.canSpeak ? <CheckCircle2 className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
            {permissions.canSpeak ? 'میکروفن آزاد' : 'میکروفن بسته'}
          </span>

          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-medium ${
              permissions.canShowVideo
                ? 'border-cyan-400/35 bg-cyan-500/15 text-cyan-300'
                : 'border-white/10 bg-slate-950/70 text-slate-400'
            }`}
          >
            {permissions.canShowVideo ? <CheckCircle2 className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
            {permissions.canShowVideo ? 'دوربین آزاد' : 'دوربین بسته'}
          </span>
        </div>
      )}

      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            disabled={micLocked}
            onClick={onToggleMic}
            title={isMicOn ? 'خاموش کردن میکروفن' : 'روشن کردن میکروفن'}
            className={`relative flex h-10 items-center gap-1.5 rounded-2xl border px-3 text-xs font-semibold transition sm:h-11 sm:px-3.5 ${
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
            <span className="hidden lg:inline">
              {micLocked ? 'میکروفن قفل' : isMicOn ? 'میکروفن روشن' : 'میکروفن خاموش'}
            </span>
          </button>

          <button
            type="button"
            disabled={camLocked}
            onClick={onToggleCam}
            title={isCamOn ? 'خاموش کردن دوربین' : 'روشن کردن دوربین'}
            className={`flex h-10 items-center gap-1.5 rounded-2xl border px-3 text-xs font-semibold transition sm:h-11 sm:px-3.5 ${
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
            <span className="hidden lg:inline">
              {camLocked ? 'دوربین قفل' : isCamOn ? 'دوربین روشن' : 'دوربین خاموش'}
            </span>
          </button>

          {screenAllowed && (
            <button
              type="button"
              onClick={onToggleScreen}
              title="اشتراک صفحه"
              className={`flex h-10 items-center gap-1.5 rounded-2xl border px-3 text-xs font-semibold transition sm:h-11 sm:px-3.5 ${
                isScreenOn
                  ? 'border-indigo-400/50 bg-indigo-600 text-white hover:bg-indigo-500'
                  : 'border-white/15 bg-slate-800/80 text-white hover:bg-slate-700'
              }`}
            >
              {isScreenOn ? <MonitorOff className="h-4 w-4" /> : <MonitorUp className="h-4 w-4" />}
              <span className="hidden xl:inline">{isScreenOn ? 'توقف اشتراک' : 'اشتراک صفحه'}</span>
            </button>
          )}

          {isTeacher && onUpdateRoomSettings && (
            <>
              <button
                type="button"
                onClick={() =>
                  onUpdateRoomSettings({ whiteboardEnabled: !roomSettings.whiteboardEnabled })
                }
                title="تخته وایت‌برد"
                className={`flex h-10 items-center gap-1.5 rounded-2xl border px-3 text-xs font-semibold transition sm:h-11 ${
                  roomSettings.whiteboardEnabled
                    ? 'border-indigo-400/50 bg-indigo-600 text-white'
                    : 'border-white/15 bg-slate-800/80 text-white hover:bg-slate-700'
                }`}
              >
                <PenTool className="h-4 w-4" />
                <span className="hidden xl:inline">وایت‌برد</span>
              </button>

              <button
                type="button"
                onClick={() => onUpdateRoomSettings({ isRecording: !roomSettings.isRecording })}
                title={roomSettings.isRecording ? 'توقف ضبط جلسه' : 'شروع ضبط جلسه'}
                className={`flex h-10 items-center gap-1.5 rounded-2xl border px-3 text-xs font-semibold transition sm:h-11 ${
                  roomSettings.isRecording
                    ? 'border-rose-400/50 bg-rose-500/20 text-rose-200'
                    : 'border-white/15 bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                }`}
              >
                <Radio className={`h-4 w-4 ${roomSettings.isRecording ? 'animate-pulse text-rose-400' : ''}`} />
                <span className="hidden xl:inline">
                  {roomSettings.isRecording ? 'ضبط فعال' : 'ضبط خاموش'}
                </span>
              </button>

              {onOpenFileUpload && (
                <button
                  type="button"
                  onClick={onOpenFileUpload}
                  title="بارگذاری فایل در کلاس"
                  className="flex h-10 items-center gap-1.5 rounded-2xl border border-white/15 bg-slate-800/80 px-3 text-xs font-semibold text-white transition hover:bg-slate-700 sm:h-11"
                >
                  <Paperclip className="h-4 w-4 text-emerald-400" />
                  <span className="hidden xl:inline">بارگذاری فایل</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setShowSettings((v) => !v);
                  setShowReactions(false);
                }}
                title="تنظیمات دسترسی کلاس"
                className={`flex h-10 w-10 items-center justify-center rounded-2xl border transition sm:h-11 sm:w-11 ${
                  showSettings
                    ? 'border-indigo-400 bg-indigo-600 text-white'
                    : 'border-white/15 bg-slate-800/80 text-white hover:bg-slate-700'
                }`}
              >
                <Settings className="h-4 w-4" />
              </button>
            </>
          )}

          {!isTeacher && onToggleHandRaise && (
            <button
              type="button"
              onClick={onToggleHandRaise}
              className={`flex h-10 items-center gap-1.5 rounded-2xl border px-3 text-xs font-semibold transition sm:h-11 sm:px-3.5 ${
                isHandRaised
                  ? 'border-amber-400/60 bg-amber-500/25 text-amber-200 ring-2 ring-amber-400/30'
                  : 'border-white/15 bg-slate-800/80 text-white hover:bg-slate-700'
              }`}
            >
              <Hand className={`h-4 w-4 ${isHandRaised ? 'animate-bounce text-amber-300' : ''}`} />
              <span className="hidden sm:inline">
                {isHandRaised ? 'پایین آوردن دست' : 'دست گرفتن'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setShowReactions((v) => !v);
              setShowSettings(false);
            }}
            title="واکنش ایموجی"
            className={`flex h-10 items-center gap-1.5 rounded-2xl border px-3 text-xs font-semibold transition sm:h-11 ${
              showReactions
                ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                : 'border-white/15 bg-slate-800/80 text-white hover:bg-slate-700'
            }`}
          >
            <SmilePlus className="h-4 w-4 text-amber-300" />
            <span className="hidden md:inline">واکنش</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => onToggleSidebar('participants')}
            className={`relative flex h-10 items-center gap-1.5 rounded-2xl border px-3 text-xs font-medium transition sm:h-11 ${
              activeSidebarTab === 'participants'
                ? 'border-indigo-400/40 bg-indigo-500/20 text-indigo-200'
                : 'border-white/10 bg-slate-800/70 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Users className="h-4 w-4" />
            <span>{toPersianDigits(participantsCount)}</span>
            {raisedHandsCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-slate-950">
                ✋{toPersianDigits(raisedHandsCount)}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onToggleSidebar('chat')}
            className={`relative flex h-10 items-center gap-1.5 rounded-2xl border px-3 text-xs font-medium transition sm:h-11 ${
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
            className="flex h-10 items-center gap-1.5 rounded-2xl bg-rose-600 px-3.5 text-xs font-bold text-white shadow-lg shadow-rose-600/25 transition hover:bg-rose-500 disabled:opacity-60 sm:h-11 sm:px-4"
          >
            {isEndingSession ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <PhoneOff className="h-4 w-4" />
            )}
            <span>{isTeacher ? 'پایان جلسه' : 'خروج'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
