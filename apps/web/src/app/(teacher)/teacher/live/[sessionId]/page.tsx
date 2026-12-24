'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { apiClient } from '@/lib/api-client';
import { LiveClassroomRoom } from '@/components/live-classroom/LiveClassroomRoom';

export default function TeacherLiveSessionPage() {
  const { sessionId } = useParams<{ sessionId: string }>();

  const { data: meta, isLoading } = useQuery<any>({
    queryKey: ['session-meta', sessionId],
    queryFn: async () => (await apiClient.get(`/sessions/${sessionId}`)).data.data,
    enabled: Boolean(sessionId),
  });

  if (isLoading || !meta) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-950">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-400" />
      </div>
    );
  }

  return (
    <LiveClassroomRoom
      sessionId={meta.id}
      sessionTitle={meta.title}
      classTitle={meta.classTitle}
      teacherName={meta.teacherName}
      autoRecord={meta.autoRecord}
    />
  );
}
