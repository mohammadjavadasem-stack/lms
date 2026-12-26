import { create } from 'zustand';

export interface MediaPermissions {
  canSpeak: boolean;
  canShowVideo: boolean;
}

export interface ClassroomParticipant {
  userId: string;
  fullName: string;
  role: 'ADMIN' | 'TEACHER' | 'STUDENT';
  permissions: MediaPermissions;
  handRaised?: boolean;
}

export interface ChatMessageItem {
  id: string;
  userId: string;
  fullName: string;
  role: 'ADMIN' | 'TEACHER' | 'STUDENT';
  text: string;
  timestamp: string;
}

export interface ClassroomStream {
  producerId: string;
  userId: string;
  fullName: string;
  role?: 'ADMIN' | 'TEACHER' | 'STUDENT';
  source: 'mic' | 'webcam' | 'screen';
  stream: MediaStream;
  isLocal?: boolean;
}

interface ClassroomState {
  participants: ClassroomParticipant[];
  messages: ChatMessageItem[];
  unreadMessages: number;
  activeSidebarTab: 'chat' | 'participants' | null;
  setParticipants: (list: ClassroomParticipant[]) => void;
  upsertParticipant: (p: ClassroomParticipant) => void;
  removeParticipant: (userId: string) => void;
  updateParticipantPermissions: (userId: string, permissions: MediaPermissions) => void;
  setParticipantHandRaised: (userId: string, raised: boolean) => void;
  addMessage: (msg: ChatMessageItem) => void;
  setSidebarTab: (tab: 'chat' | 'participants' | null) => void;
  resetClassroom: () => void;
}

export const useClassroomStore = create<ClassroomState>((set) => ({
  participants: [],
  messages: [],
  unreadMessages: 0,
  activeSidebarTab: 'chat',

  setParticipants: (participants) => set({ participants }),

  upsertParticipant: (incoming) =>
    set((state) => {
      const exists = state.participants.some((p) => p.userId === incoming.userId);
      if (exists) {
        return {
          participants: state.participants.map((p) =>
            p.userId === incoming.userId ? { ...p, ...incoming } : p,
          ),
        };
      }
      return { participants: [...state.participants, incoming] };
    }),

  removeParticipant: (userId) =>
    set((state) => ({
      participants: state.participants.filter((p) => p.userId !== userId),
    })),

  updateParticipantPermissions: (userId, permissions) =>
    set((state) => ({
      participants: state.participants.map((p) =>
        p.userId === userId ? { ...p, permissions } : p,
      ),
    })),

  setParticipantHandRaised: (userId, raised) =>
    set((state) => ({
      participants: state.participants.map((p) =>
        p.userId === userId ? { ...p, handRaised: raised } : p,
      ),
    })),

  addMessage: (msg) =>
    set((state) => ({
      messages: [...state.messages.slice(-199), msg],
      unreadMessages:
        state.activeSidebarTab === 'chat' ? 0 : state.unreadMessages + 1,
    })),

  setSidebarTab: (tab) =>
    set((state) => ({
      activeSidebarTab: tab,
      unreadMessages: tab === 'chat' ? 0 : state.unreadMessages,
    })),

  resetClassroom: () =>
    set({
      participants: [],
      messages: [],
      unreadMessages: 0,
      activeSidebarTab: 'chat',
    }),
}));
