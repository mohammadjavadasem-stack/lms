'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Radio, Wifi, WifiOff, X, ShieldAlert } from 'lucide-react';
import { types as mediasoupClientTypes } from 'mediasoup-client';
import { useWebRTC } from '@/hooks/useWebRTC';
import { useAuthStore } from '@/stores/auth.store';
import {
  useClassroomStore,
  ClassroomStream,
  MediaPermissions,
} from '@/stores/classroom.store';
import { apiClient } from '@/lib/api-client';
import { VideoGrid } from './VideoGrid';
import { ParticipantsPanel } from './ParticipantsPanel';
import { LiveChat } from './LiveChat';
import { MediaControls } from './MediaControls';

interface LiveClassroomRoomProps {
  sessionId: string;
  sessionTitle: string;
  classTitle: string;
  teacherName: string;
  autoRecord: boolean;
}

export function LiveClassroomRoom({
  sessionId,
  sessionTitle,
  classTitle,
  teacherName,
  autoRecord,
}: LiveClassroomRoomProps) {
  const router = useRouter();
  const { user, accessToken } = useAuthStore();
  const isTeacher = user?.role === 'TEACHER' || user?.role === 'ADMIN';

  const {
    participants,
    messages,
    unreadMessages,
    activeSidebarTab,
    setParticipants,
    upsertParticipant,
    removeParticipant,
    updateParticipantPermissions,
    addMessage,
    setSidebarTab,
    resetClassroom,
  } = useClassroomStore();

  const {
    isConnected,
    joinError,
    permissions: initialPermissions,
    existingParticipants,
    remoteStreams,
    publishMedia,
    socket,
  } = useWebRTC(sessionId, accessToken || '');

  const [myPermissions, setMyPermissions] = useState<MediaPermissions>(initialPermissions);
  const [localStreams, setLocalStreams] = useState<ClassroomStream[]>([]);
  const [toastNotice, setToastNotice] = useState<string | null>(null);
  const [isEndingSession, setIsEndingSession] = useState(false);

  const localProducersRef = useRef<{
    mic?: mediasoupClientTypes.Producer;
    webcam?: mediasoupClientTypes.Producer;
    screen?: mediasoupClientTypes.Producer;
  }>({});

  const showToast = useCallback((msg: string) => {
    setToastNotice(msg);
    setTimeout(() => setToastNotice((curr) => (curr === msg ? null : curr)), 4000);
  }, []);

  useEffect(() => {
    setMyPermissions(initialPermissions);
  }, [initialPermissions]);

  useEffect(() => {
    if (existingParticipants.length > 0) {
      setParticipants(existingParticipants);
    }
  }, [existingParticipants, setParticipants]);

  useEffect(() => {
    if (joinError) showToast(joinError);
  }, [joinError, showToast]);

  const stopLocalSource = useCallback((source: 'mic' | 'webcam' | 'screen') => {
    const producer = localProducersRef.current[source];
    if (producer) {
      producer.track?.stop();
      producer.close();
      delete localProducersRef.current[source];
    }
    setLocalStreams((prev) => prev.filter((s) => s.source !== source));
  }, []);

  useEffect(() => {
    if (!socket || !user) return;

    upsertParticipant({
      userId: user.id,
      fullName: user.fullName,
      role: user.role,
      permissions: myPermissions,
    });

    const handlePeerJoined = (payload: any) => {
      upsertParticipant({
        userId: payload.userId,
        fullName: payload.fullName,
        role: payload.role,
        permissions: payload.permissions,
      });
    };

    const handlePeerLeft = (payload: { userId: string }) => {
      removeParticipant(payload.userId);
    };

    const handlePermissionUpdated = (payload: {
      userId: string;
      permissions: MediaPermissions;
    }) => {
      updateParticipantPermissions(payload.userId, payload.permissions);

      if (payload.userId === user.id) {
        setMyPermissions(payload.permissions);

        if (!payload.permissions.canSpeak && localProducersRef.current.mic) {
          stopLocalSource('mic');
          showToast('استاد دسترسی میکروفن شما را غیرفعال کرد.');
        } else if (payload.permissions.canSpeak) {
          showToast('استاد به شما اجازه استفاده از میکروفن داد.');
        }

        if (!payload.permissions.canShowVideo && localProducersRef.current.webcam) {
          stopLocalSource('webcam');
          showToast('استاد دسترسی دوربین شما را غیرفعال کرد.');
        } else if (payload.permissions.canShowVideo) {
          showToast('استاد به شما اجازه روشن کردن دوربین داد.');
        }
      }
    };

    const handleChatMessage = (msg: any) => addMessage(msg);

    socket.on('peerJoined', handlePeerJoined);
    socket.on('peerLeft', handlePeerLeft);
    socket.on('permissionUpdated', handlePermissionUpdated);
    socket.on('chatMessage', handleChatMessage);

    return () => {
      socket.off('peerJoined', handlePeerJoined);
      socket.off('peerLeft', handlePeerLeft);
      socket.off('permissionUpdated', handlePermissionUpdated);
      socket.off('chatMessage', handleChatMessage);
    };
  }, [
    socket,
    user,
    myPermissions,
    upsertParticipant,
    removeParticipant,
    updateParticipantPermissions,
    addMessage,
    stopLocalSource,
    showToast,
  ]);

  useEffect(() => {
    return () => {
      stopLocalSource('mic');
      stopLocalSource('webcam');
      stopLocalSource('screen');
      resetClassroom();
    };
  }, [stopLocalSource, resetClassroom]);

  const toggleLocalMedia = async (source: 'mic' | 'webcam' | 'screen') => {
    if (!user) return;
    if (localProducersRef.current[source]) {
      stopLocalSource(source);
      return;
    }

    try {
      const producer = await publishMedia(source);
      if (!producer || !producer.track) return;

      localProducersRef.current[source] = producer;
      producer.track.onended = () => stopLocalSource(source);

      const localStream = new MediaStream([producer.track]);
      setLocalStreams((prev) => [
        ...prev.filter((s) => s.source !== source),
        {
          producerId: producer.id,
          userId: user.id,
          fullName: user.fullName,
          role: user.role,
          source,
          stream: localStream,
          isLocal: true,
        },
      ]);
    } catch (err: any) {
      showToast(err?.message || 'دسترسی به دستگاه مدیا توسط مرورگر رد شد');
    }
  };

  const handleToggleStudentPermission = async (
    targetUserId: string,
    patch: { canSpeak?: boolean; canShowVideo?: boolean },
  ) => {
    if (!socket) return;
    const res = await socket.emitWithAck('setStudentMediaPermission', {
      targetUserId,
      ...patch,
    });
    if (res?.error) showToast(res.error);
  };

  const handleMuteAllStudents = async () => {
    const speakingStudents = participants.filter(
      (p) => p.role === 'STUDENT' && p.permissions.canSpeak,
    );
    await Promise.all(
      speakingStudents.map((s) =>
        handleToggleStudentPermission(s.userId, { canSpeak: false }),
      ),
    );
    showToast('دسترسی میکروفن همه دانش‌آموزان بسته شد.');
  };

  const handleSendChat = (text: string) => {
    socket?.emit('sendChatMessage', { text });
  };

  const handleLeaveOrEnd = async () => {
    if (isTeacher) {
      const confirmed = window.confirm(
        'آیا از پایان جلسه مطمئن هستید؟ با پایان جلسه، ویدیوی ضبط‌شده به‌صورت خودکار پردازش و منتشر می‌شود.',
      );
      if (!confirmed) return;

      setIsEndingSession(true);
      try {
        await apiClient.post(`/teacher/sessions/${sessionId}/end`);
        router.replace('/teacher/classes');
      } catch (err: any) {
        showToast(err.response?.data?.message || 'خطا در پایان جلسه');
        setIsEndingSession(false);
      }
      return;
    }

    router.replace('/student/my-classes');
  };

  const allStreams: ClassroomStream[] = [...remoteStreams, ...localStreams];
  const isMicOn = localStreams.some((s) => s.source === 'mic');
  const isCamOn = localStreams.some((s) => s.source === 'webcam');
  const isScreenOn = localStreams.some((s) => s.source === 'screen');

  return (
    <div dir="rtl" className="flex h-screen flex-col overflow-hidden bg-slate-950 text-slate-100">
      <header className="flex items-center justify-between gap-3 border-b border-white/10 bg-slate-900/80 px-4 py-3 backdrop-blur-xl">
        <div className="min-w-0">
          <h1 className="truncate text-sm font-bold text-white sm:text-base">{sessionTitle}</h1>
          <p className="truncate text-[11px] text-slate-400">
            {classTitle} — استاد {teacherName}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          {autoRecord && (
            <div className="flex items-center gap-1.5 rounded-full border border-rose-500/35 bg-rose-500/15 px-3 py-1 text-[11px] font-semibold text-rose-300">
              <Radio className="h-3.5 w-3.5 animate-pulse" />
              <span className="hidden sm:inline">در حال ضبط خودکار</span>
              <span className="sm:hidden">REC</span>
            </div>
          )}

          <div
            className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium ${
              isConnected
                ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-300'
                : 'border-amber-400/30 bg-amber-500/10 text-amber-300'
            }`}
          >
            {isConnected ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
            <span>{isConnected ? 'متصل' : 'در حال اتصال...'}</span>
          </div>
        </div>
      </header>

      {toastNotice && (
        <div className="pointer-events-none fixed left-1/2 top-16 z-50 -translate-x-1/2">
          <div className="flex items-center gap-2 rounded-2xl border border-cyan-400/35 bg-slate-900/95 px-4 py-2.5 text-xs font-medium text-cyan-100 shadow-2xl backdrop-blur-xl">
            <ShieldAlert className="h-4 w-4 text-cyan-400" />
            <span>{toastNotice}</span>
          </div>
        </div>
      )}

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <main className="min-w-0 flex-1 overflow-hidden">
          <VideoGrid streams={allStreams} teacherName={teacherName} />
        </main>

        {activeSidebarTab && (
          <aside className="fixed inset-y-0 left-0 z-40 flex w-full max-w-xs flex-col border-r border-white/10 bg-slate-900/95 backdrop-blur-xl sm:max-w-sm lg:static lg:w-80 lg:bg-slate-900/65">
            <div className="flex items-center justify-between border-b border-white/10 p-2">
              <div className="flex flex-1 gap-1">
                <button
                  type="button"
                  onClick={() => setSidebarTab('chat')}
                  className={`flex-1 rounded-xl py-2 text-xs font-semibold transition ${
                    activeSidebarTab === 'chat'
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-400 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  گفتگوی زنده
                </button>
                <button
                  type="button"
                  onClick={() => setSidebarTab('participants')}
                  className={`flex-1 rounded-xl py-2 text-xs font-semibold transition ${
                    activeSidebarTab === 'participants'
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-400 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  {isTeacher ? 'مدیریت دانش‌آموزان' : 'حاضرین'}
                </button>
              </div>

              <button
                type="button"
                onClick={() => setSidebarTab(null)}
                className="mr-1 rounded-xl p-2 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="min-h-0 flex-1">
              {activeSidebarTab === 'chat' ? (
                <LiveChat
                  messages={messages}
                  currentUserId={user?.id || ''}
                  onSendMessage={handleSendChat}
                />
              ) : (
                <ParticipantsPanel
                  participants={participants}
                  currentUserId={user?.id || ''}
                  isTeacher={isTeacher}
                  onTogglePermission={handleToggleStudentPermission}
                  onMuteAllStudents={isTeacher ? handleMuteAllStudents : undefined}
                />
              )}
            </div>
          </aside>
        )}
      </div>

      <MediaControls
        isTeacher={isTeacher}
        permissions={myPermissions}
        isMicOn={isMicOn}
        isCamOn={isCamOn}
        isScreenOn={isScreenOn}
        activeSidebarTab={activeSidebarTab}
        participantsCount={participants.length}
        unreadMessages={unreadMessages}
        isEndingSession={isEndingSession}
        onToggleMic={() => toggleLocalMedia('mic')}
        onToggleCam={() => toggleLocalMedia('webcam')}
        onToggleScreen={() => toggleLocalMedia('screen')}
        onToggleSidebar={(tab) => setSidebarTab(activeSidebarTab === tab ? null : tab)}
        onLeaveOrEnd={handleLeaveOrEnd}
      />
    </div>
  );
}
