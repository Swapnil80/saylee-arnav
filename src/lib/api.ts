import type {
  AdminStats,
  EventFilter,
  EventTag,
  GuestSummary,
  HealthStatus,
  Photo,
  SortOrder,
} from '../types';

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(message: string, status: number, code = 'API_ERROR', details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: {
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    throw new ApiError(
      'Unable to reach the server. Please check your connection and try again.',
      0,
      'NETWORK_ERROR'
    );
  }

  let data: Record<string, unknown> | null = null;
  try {
    data = (await response.json()) as Record<string, unknown>;
  } catch {
    data = null;
  }

  if (!response.ok) {
    const message =
      (typeof data?.error === 'string' && data.error) ||
      `Request failed (${response.status}).`;
    const code = (typeof data?.code === 'string' && data.code) || 'HTTP_ERROR';
    throw new ApiError(message, response.status, code, data?.details);
  }

  return data as T;
}

export async function fetchHealth(): Promise<HealthStatus> {
  return requestJson<HealthStatus>('/api/health');
}

export interface ListPhotosResponse {
  photos: Photo[];
  totalCount: number;
  filteredCount: number;
  latestUploadedAt: string | null;
  guests: GuestSummary[];
  serverTime: string;
}

export async function listPhotos(params?: {
  eventTag?: EventFilter;
  uploaderDeviceId?: string;
  sort?: SortOrder;
  limit?: number;
}): Promise<ListPhotosResponse> {
  const query = new URLSearchParams();
  if (params?.eventTag && params.eventTag !== 'All') {
    query.set('eventTag', params.eventTag);
  }
  if (params?.uploaderDeviceId) {
    query.set('uploaderDeviceId', params.uploaderDeviceId);
  }
  if (params?.sort) {
    query.set('sort', params.sort);
  }
  if (params?.limit) {
    query.set('limit', String(params.limit));
  }
  const qs = query.toString();
  return requestJson<ListPhotosResponse>(`/api/photos${qs ? `?${qs}` : ''}`);
}

export async function checkNewPhotosCount(since: string): Promise<{
  totalCount: number;
  newCount: number;
  latestUploadedAt: string | null;
}> {
  const query = new URLSearchParams({ countOnly: 'true', since });
  return requestJson(`/api/photos?${query.toString()}`);
}

export interface UploadUrlResponse {
  id: string;
  fileName: string;
  gcsPath: string;
  thumbnailGcsPath: string | null;
  mimeType: string;
  thumbnailMimeType: string | null;
  eventTag: EventTag;
  uploadUrl: string;
  thumbnailUploadUrl: string | null;
  expiresAt: string;
}

export async function requestUploadUrl(payload: {
  fileName: string;
  mimeType: string;
  fileSize: number;
  uploaderName: string;
  uploaderDeviceId: string;
  eventTag: EventTag;
  hasThumbnail: boolean;
  thumbnailMimeType?: string;
  thumbnailSize?: number;
}): Promise<UploadUrlResponse> {
  return requestJson<UploadUrlResponse>('/api/upload-url', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function savePhotoMetadata(payload: {
  id: string;
  fileName: string;
  gcsPath: string;
  thumbnailGcsPath: string | null;
  uploaderName: string;
  uploaderDeviceId: string;
  eventTag: EventTag;
  fileSize: number;
  mimeType: string;
  width?: number;
  height?: number;
  fingerprint?: string;
}): Promise<{ photo: Photo }> {
  return requestJson<{ photo: Photo }>('/api/photos', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function deletePhotos(params: {
  ids: string[];
  uploaderDeviceId?: string;
  adminPin?: string;
}): Promise<{ deletedIds: string[]; notFoundIds: string[]; count: number }> {
  const headers: Record<string, string> = {};
  if (params.adminPin) {
    headers['x-admin-pin'] = params.adminPin;
  }
  return requestJson('/api/photo-delete', {
    method: 'DELETE',
    headers,
    body: JSON.stringify({
      ids: params.ids,
      uploaderDeviceId: params.uploaderDeviceId,
    }),
  });
}

export async function fetchDownloadUrl(id: string): Promise<{
  id: string;
  fileName: string;
  downloadUrl: string;
  fullUrl: string;
}> {
  return requestJson(`/api/download-url?id=${encodeURIComponent(id)}`);
}

export async function verifyAdmin(pin: string): Promise<{ ok: boolean; stats: AdminStats }> {
  return requestJson('/api/admin-verify', {
    method: 'POST',
    body: JSON.stringify({ pin }),
  });
}

/**
 * Direct PUT upload to a GCS signed URL with progress reporting and transient retry.
 */
export async function uploadBlobToSignedUrl(params: {
  url: string;
  blob: Blob;
  contentType: string;
  onProgress?: (percent: number) => void;
  maxRetries?: number;
}): Promise<void> {
  const maxRetries = params.maxRetries ?? 2;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('PUT', params.url, true);
        xhr.setRequestHeader('Content-Type', params.contentType);
        xhr.timeout = 120_000;

        xhr.upload.onprogress = (evt) => {
          if (evt.lengthComputable && params.onProgress) {
            const pct = Math.min(100, Math.round((evt.loaded / evt.total) * 100));
            params.onProgress(pct);
          }
        };

        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            params.onProgress?.(100);
            resolve();
          } else {
            reject(
              new ApiError(
                `Cloud upload failed (${xhr.status}).`,
                xhr.status,
                'UPLOAD_HTTP_ERROR'
              )
            );
          }
        };

        xhr.onerror = () => reject(new ApiError('Network interrupted during upload.', 0, 'UPLOAD_NETWORK_ERROR'));
        xhr.ontimeout = () => reject(new ApiError('Upload timed out on this connection.', 0, 'UPLOAD_TIMEOUT'));
        xhr.send(params.blob);
      });
      return;
    } catch (err) {
      const isRetryable =
        err instanceof ApiError && (err.status === 0 || err.status >= 500 || err.status === 429);
      if (!isRetryable || attempt === maxRetries) {
        throw err;
      }
      const backoffMs = 900 * Math.pow(2, attempt);
      await new Promise((r) => setTimeout(r, backoffMs));
    }
  }
}

