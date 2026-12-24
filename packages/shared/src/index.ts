export type RoleName = 'ADMIN' | 'TEACHER' | 'STUDENT';

export type UserStatusType = 'ACTIVE' | 'SUSPENDED' | 'PENDING_VERIFICATION';
export type SessionStatusType = 'SCHEDULED' | 'LIVE' | 'ENDED' | 'CANCELLED';
export type RecordingStatusType = 'RECORDING' | 'UPLOADED' | 'PROCESSING' | 'READY' | 'FAILED';
export type QuestionTypeName = 'MULTIPLE_CHOICE' | 'DESCRIPTIVE';
export type AttemptStatusType = 'IN_PROGRESS' | 'SUBMITTED' | 'GRADED';
export type NotificationChannelType = 'IN_APP' | 'SMS' | 'EMAIL';

export interface MediaPermissionState {
  canSpeak: boolean;
  canShowVideo: boolean;
}

export interface ClassroomPeerInfo {
  userId: string;
  fullName: string;
  role: RoleName;
  permissions: MediaPermissionState;
}

export interface ChatPayload {
  id: string;
  userId: string;
  fullName: string;
  role: RoleName;
  text: string;
  timestamp: string;
}

export const QUEUE_NAMES = {
  VIDEO_TRANSCODE: 'video-transcode',
  NOTIFICATIONS: 'notifications',
} as const;

export const BUCKET_NAMES = {
  RAW_RECORDINGS: 'raw-recordings',
  HLS_VIDEOS: 'hls-videos',
  CLASS_FILES: 'class-files',
} as const;
