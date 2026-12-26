'use client';

import React, { useState, useMemo } from 'react';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  Search,
  GraduationCap,
  Lock,
  Loader2,
  VolumeX,
  Hand,
} from 'lucide-react';
import { ClassroomParticipant } from '@/stores/classroom.store';
import { toPersianDigits } from '@/lib/api-client';

interface ParticipantsPanelProps {
  participants: ClassroomParticipant[];
  currentUserId: string;
  isTeacher: boolean;
  onTogglePermission: (
    targetUserId: string,
    patch: { canSpeak?: boolean; canShowVideo?: boolean },
  ) => Promise<void>;
  onLowerHand?: (targetUserId: string) => void;
  onMuteAllStudents?: () => Promise<void>;
}

export function ParticipantsPanel({
  participants,
  currentUserId,
  isTeacher,
  onTogglePermission,
  onLowerHand,
  onMuteAllStudents,
}: ParticipantsPanelProps) {
  const [search, setSearch] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [mutingAll, setMutingAll] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...participants]
      .sort((a, b) => {
        if (a.role === 'TEACHER') return -1;
        if (b.role === 'TEACHER') return 1;
        if (a.handRaised && !b.handRaised) return -1;
        if (!a.handRaised && b.handRaised) return 1;
        return a.fullName.localeCompare(b.fullName, 'fa');
      })
      .filter((p) => !q || p.fullName.toLowerCase().includes(q));
  }, [participants, search]);

  const studentsCount = participants.filter((p) => p.role === 'STUDENT').length;

  const handleToggle = async (
    targetUserId: string,
    field: 'canSpeak' | 'canShowVideo',
    nextValue: boolean,
  ) => {
    const key = `${targetUserId}:${field}`;
    setBusyKey(key);
    try {
      await onTogglePermission(targetUserId, { [field]: nextValue });
    } finally {
      setBusyKey(null);
    }
  };

  const handleMuteAll = async () => {
    if (!onMuteAllStudents) return;
    setMutingAll(true);
    try {
      await onMuteAllStudents();
    } finally {
      setMutingAll(false);
    }
  };

  return (
    <div className="flex h-full flex-col">
      <div className="space-y-3 border-b border-white/10 p-3.5">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>
            حاضرین در کلاس:{' '}
            <strong className="text-white">{toPersianDigits(participants.length)} نفر</strong>
          </span>
          <span>دانش‌آموزان: {toPersianDigits(studentsCount)}</span>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="جستجوی نام شرکت‌کننده..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-slate-950/70 py-2 pl-3 pr-9 text-xs text-white placeholder-slate-500 outline-none focus:border-indigo-400"
          />
        </div>

        {isTeacher && studentsCount > 0 && onMuteAllStudents && (
          <button
            type="button"
            disabled={mutingAll}
            onClick={handleMuteAll}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 py-2 text-xs font-medium text-rose-200 transition hover:bg-rose-500/20 disabled:opacity-50"
          >
            {mutingAll ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <VolumeX className="h-3.5 w-3.5" />
            )}
            بستن دسترسی میکروفن همه دانش‌آموزان
          </button>
        )}
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto p-3">
        {filtered.map((p) => {
          const isMe = p.userId === currentUserId;
          const isRowTeacher = p.role === 'TEACHER' || p.role === 'ADMIN';
          const micBusy = busyKey === `${p.userId}:canSpeak`;
          const camBusy = busyKey === `${p.userId}:canShowVideo`;

          return (
            <div
              key={p.userId}
              className={`flex items-center justify-between gap-2 rounded-2xl border p-2.5 transition ${
                isRowTeacher
                  ? 'border-indigo-400/30 bg-indigo-500/10'
                  : 'border-white/5 bg-slate-950/50 hover:border-white/15'
              }`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${
                    isRowTeacher
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-800 text-slate-200'
                  }`}
                >
                  {isRowTeacher ? (
                    <GraduationCap className="h-4 w-4" />
                  ) : (
                    p.fullName.slice(0, 1)
                  )}
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-xs font-semibold text-white">
                      {p.fullName}
                    </span>
                    {isMe && <span className="text-[10px] text-cyan-300">(شما)</span>}
                    {p.handRaised && (
                      <span
                        title="دست بالا برای سوال"
                        className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300"
                      >
                        <Hand className="h-3 w-3" />
                        سوال
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] text-slate-400">
                    {isRowTeacher ? 'استاد کلاس' : 'دانش‌آموز'}
                  </span>
                </div>
              </div>

              {!isRowTeacher && (
                <div className="flex shrink-0 items-center gap-1.5">
                  {isTeacher ? (
                    <>
                      {p.handRaised && onLowerHand && (
                        <button
                          type="button"
                          onClick={() => onLowerHand(p.userId)}
                          title="پایین آوردن دست دانش‌آموز"
                          className="flex h-8 w-8 items-center justify-center rounded-xl border border-amber-400/50 bg-amber-500/20 text-amber-300 hover:bg-amber-500/30"
                        >
                          <Hand className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={micBusy}
                        onClick={() => handleToggle(p.userId, 'canSpeak', !p.permissions.canSpeak)}
                        title={p.permissions.canSpeak ? 'لغو اجازه میکروفن' : 'دادن اجازه میکروفن'}
                        className={`flex h-8 w-8 items-center justify-center rounded-xl border transition ${
                          p.permissions.canSpeak
                            ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
                            : 'border-white/10 bg-slate-900 text-slate-400 hover:border-white/25 hover:text-white'
                        }`}
                      >
                        {micBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : p.permissions.canSpeak ? (
                          <Mic className="h-3.5 w-3.5" />
                        ) : (
                          <MicOff className="h-3.5 w-3.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={camBusy}
                        onClick={() =>
                          handleToggle(p.userId, 'canShowVideo', !p.permissions.canShowVideo)
                        }
                        title={p.permissions.canShowVideo ? 'لغو اجازه دوربین' : 'دادن اجازه دوربین'}
                        className={`flex h-8 w-8 items-center justify-center rounded-xl border transition ${
                          p.permissions.canShowVideo
                            ? 'border-cyan-400/40 bg-cyan-500/20 text-cyan-300 hover:bg-cyan-500/30'
                            : 'border-white/10 bg-slate-900 text-slate-400 hover:border-white/25 hover:text-white'
                        }`}
                      >
                        {camBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : p.permissions.canShowVideo ? (
                          <Video className="h-3.5 w-3.5" />
                        ) : (
                          <VideoOff className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </>
                  ) : (
                    <div className="flex items-center gap-1 text-[10px]">
                      <span
                        className={`rounded-lg p-1.5 ${
                          p.permissions.canSpeak
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-slate-800/80 text-slate-500'
                        }`}
                      >
                        {p.permissions.canSpeak ? (
                          <Mic className="h-3 w-3" />
                        ) : (
                          <Lock className="h-3 w-3" />
                        )}
                      </span>
                      <span
                        className={`rounded-lg p-1.5 ${
                          p.permissions.canShowVideo
                            ? 'bg-cyan-500/15 text-cyan-300'
                            : 'bg-slate-800/80 text-slate-500'
                        }`}
                      >
                        {p.permissions.canShowVideo ? (
                          <Video className="h-3 w-3" />
                        ) : (
                          <VideoOff className="h-3 w-3" />
                        )}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
