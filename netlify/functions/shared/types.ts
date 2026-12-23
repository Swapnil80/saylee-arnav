export const EVENT_TAGS = ['Haldi', 'Sangeet', 'Ceremony', 'Reception', 'Candid'] as const;
export type EventTag = (typeof EVENT_TAGS)[number];

export interface PhotoRecord {
  id: string;
  fileName: string;
  gcsPath: string;
  thumbnailGcsPath: string | null;
  uploaderName: string;
  uploaderDeviceId: string;
  uploadedAt: string; // ISO-8601 timestamp
  eventTag: EventTag;
  fileSize: number;
  mimeType: string;
  width?: number;
  height?: number;
  fingerprint?: string;
}

export interface PhotoDTO extends PhotoRecord {
  thumbnailUrl: string;
  fullUrl: string;
  downloadUrl: string;
}

export interface AdminStats {
  totalPhotos: number;
  totalBytes: number;
  uniqueGuests: number;
  eventCounts: Record<EventTag, number>;
  guestCounts: Array<{
    uploaderDeviceId: string;
    uploaderName: string;
    count: number;
  }>;
}

