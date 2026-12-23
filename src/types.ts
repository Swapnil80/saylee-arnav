export const EVENT_TAGS = ['Haldi', 'Sangeet', 'Ceremony', 'Reception', 'Candid'] as const;
export type EventTag = (typeof EVENT_TAGS)[number];
export type EventFilter = 'All' | EventTag;
export type SortOrder = 'newest' | 'oldest';
export type GalleryTab = 'all' | 'mine';

export interface GuestIdentity {
  uploaderName: string;
  uploaderDeviceId: string;
}

export interface GuestSummary {
  uploaderDeviceId: string;
  uploaderName: string;
  count: number;
}

export interface Photo {
  id: string;
  fileName: string;
  gcsPath: string;
  thumbnailGcsPath: string | null;
  thumbnailUrl: string;
  fullUrl: string;
  downloadUrl: string;
  uploaderName: string;
  uploaderDeviceId: string;
  uploadedAt: string;
  eventTag: EventTag;
  fileSize: number;
  mimeType: string;
  width?: number;
  height?: number;
  fingerprint?: string;
}

export interface AdminStats {
  totalPhotos: number;
  totalBytes: number;
  uniqueGuests: number;
  eventCounts: Record<EventTag, number>;
  guestCounts: GuestSummary[];
}

export interface HealthStatus {
  ok: boolean;
  gcpConfigured: boolean;
  missingEnvVars: string[];
  adminEnabled: boolean;
  serverTime: string;
}

export interface ToastMessage {
  id: string;
  message: string;
  tone: 'default' | 'success' | 'error' | 'warning';
}

export type UploadItemStatus =
  | 'queued'
  | 'preparing'
  | 'signing'
  | 'uploading'
  | 'saving'
  | 'done'
  | 'error'
  | 'skipped';

export interface UploadQueueItem {
  localId: string;
  file: File;
  previewUrl: string;
  fingerprint: string;
  status: UploadItemStatus;
  progress: number; // 0..100
  stageLabel: string;
  error?: string;
  isDuplicate?: boolean;
  duplicateReason?: 'queue' | 'uploaded';
  skipDuplicate?: boolean;
}

