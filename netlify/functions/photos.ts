import type { Handler } from '@netlify/functions';
import { ConfigError, getBucket, getPhotosCollection, signPhotoUrls } from './shared/gcp.js';
import {
  MAX_ORIGINAL_SIZE_BYTES,
  errorResponse,
  isValidDeviceId,
  isValidMimeType,
  isValidPhotoId,
  json,
  normalizeEventTag,
  normalizeUploaderName,
  parseJsonBody,
  sanitizeFileName,
} from './shared/security.js';
import { EVENT_TAGS, type PhotoRecord } from './shared/types.js';

interface CreatePhotoPayload {
  id?: string;
  fileName?: string;
  gcsPath?: string;
  thumbnailGcsPath?: string | null;
  uploaderName?: string;
  uploaderDeviceId?: string;
  eventTag?: string;
  fileSize?: number;
  mimeType?: string;
  width?: number;
  height?: number;
  fingerprint?: string;
}

export const handler: Handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, body: '' };
  }

  try {
    if (event.httpMethod === 'GET') {
      return await handleList(event.queryStringParameters ?? {});
    }
    if (event.httpMethod === 'POST') {
      return await handleCreate(event.body);
    }
    return errorResponse(405, 'Method not allowed', 'METHOD_NOT_ALLOWED');
  } catch (err) {
    if (err instanceof ConfigError) {
      return errorResponse(503, err.message, 'CONFIG_MISSING', { missing: err.missing });
    }
    console.error('[photos] Request failed:', err);
    return errorResponse(500, 'Database or storage request failed.', 'INTERNAL_ERROR');
  }
};

async function handleList(params: Record<string, string | undefined>) {
  const collection = getPhotosCollection();
  const sortDir = params.sort === 'oldest' ? 'asc' : 'desc';
  const countOnly = params.countOnly === 'true';
  const since = params.since?.trim();
  const eventTagFilter = params.eventTag?.trim();
  const deviceFilter = params.uploaderDeviceId?.trim();
  const parsedLimit = Number.parseInt(params.limit ?? '300', 10);
  const limit = Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 500) : 300;

  const snapshot = await collection.orderBy('uploadedAt', sortDir).get();

  const allRecords: PhotoRecord[] = [];
  for (const doc of snapshot.docs) {
    const data = doc.data() as PhotoRecord;
    if (data && data.id && data.gcsPath) {
      allRecords.push(data);
    }
  }

  const latestUploadedAt = allRecords.reduce<string | null>((latest, item) => {
    if (!latest || item.uploadedAt > latest) return item.uploadedAt;
    return latest;
  }, null);

  if (countOnly) {
    const sinceTime = since ? Date.parse(since) : NaN;
    const newCount = Number.isFinite(sinceTime)
      ? allRecords.filter((item) => Date.parse(item.uploadedAt) > sinceTime).length
      : 0;
    return json(200, {
      totalCount: allRecords.length,
      newCount,
      latestUploadedAt,
      serverTime: new Date().toISOString(),
    });
  }

  // Unique uploader directory for subtle guest filter chips
  const guestMap = new Map<string, { uploaderDeviceId: string; uploaderName: string; count: number }>();
  for (const rec of allRecords) {
    const existing = guestMap.get(rec.uploaderDeviceId);
    if (existing) {
      existing.count += 1;
      existing.uploaderName = rec.uploaderName || existing.uploaderName;
    } else {
      guestMap.set(rec.uploaderDeviceId, {
        uploaderDeviceId: rec.uploaderDeviceId,
        uploaderName: rec.uploaderName,
        count: 1,
      });
    }
  }

  let filtered = allRecords;

  if (eventTagFilter && eventTagFilter.toLowerCase() !== 'all') {
    const normalized = EVENT_TAGS.find((t) => t.toLowerCase() === eventTagFilter.toLowerCase());
    if (normalized) {
      filtered = filtered.filter((rec) => rec.eventTag === normalized);
    }
  }

  if (deviceFilter && isValidDeviceId(deviceFilter)) {
    filtered = filtered.filter((rec) => rec.uploaderDeviceId === deviceFilter);
  }

  const totalFiltered = filtered.length;
  const sliced = filtered.slice(0, limit);
  const photos = await Promise.all(sliced.map((rec) => signPhotoUrls(rec)));

  return json(200, {
    photos,
    totalCount: allRecords.length,
    filteredCount: totalFiltered,
    latestUploadedAt,
    guests: Array.from(guestMap.values()).sort((a, b) => b.count - a.count),
    serverTime: new Date().toISOString(),
  });
}

async function handleCreate(rawBody: string | null) {
  const body = parseJsonBody<CreatePhotoPayload>(rawBody);
  if (!body) {
    return errorResponse(400, 'Invalid JSON body', 'INVALID_BODY');
  }

  if (!isValidPhotoId(body.id)) {
    return errorResponse(400, 'Invalid photo id.', 'INVALID_ID');
  }
  const uploaderName = normalizeUploaderName(body.uploaderName);
  if (!uploaderName) {
    return errorResponse(400, 'Invalid uploader name.', 'INVALID_NAME');
  }
  if (!isValidDeviceId(body.uploaderDeviceId)) {
    return errorResponse(400, 'Invalid device identifier.', 'INVALID_DEVICE_ID');
  }

  const mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';
  const effectiveMime = mimeType === 'image/jpg' ? 'image/jpeg' : mimeType;
  if (!isValidMimeType(effectiveMime)) {
    return errorResponse(400, 'Invalid MIME type.', 'INVALID_MIME_TYPE');
  }

  const gcsPath = typeof body.gcsPath === 'string' ? body.gcsPath.trim() : '';
  const expectedPrefix = `originals/${body.id}/`;
  if (!gcsPath.startsWith(expectedPrefix) || gcsPath.includes('..')) {
    return errorResponse(400, 'Invalid storage path.', 'INVALID_GCS_PATH');
  }

  let thumbnailGcsPath: string | null = null;
  if (typeof body.thumbnailGcsPath === 'string' && body.thumbnailGcsPath.trim()) {
    const thumbPath = body.thumbnailGcsPath.trim();
    const expectedThumbPrefix = `thumbnails/${body.id}.`;
    if (!thumbPath.startsWith(expectedThumbPrefix) || thumbPath.includes('..')) {
      return errorResponse(400, 'Invalid thumbnail storage path.', 'INVALID_THUMBNAIL_PATH');
    }
    thumbnailGcsPath = thumbPath;
  }

  const bucket = getBucket();
  const originalFile = bucket.file(gcsPath);
  const [exists] = await originalFile.exists();
  if (!exists) {
    return errorResponse(400, 'Uploaded image was not found in cloud storage.', 'OBJECT_NOT_FOUND');
  }

  // Read authoritative file metadata from GCS
  const [metadata] = await originalFile.getMetadata();
  const actualSize = Number(metadata.size ?? body.fileSize ?? 0);
  if (!Number.isFinite(actualSize) || actualSize <= 0 || actualSize > MAX_ORIGINAL_SIZE_BYTES) {
    return errorResponse(400, 'Uploaded file size is invalid.', 'INVALID_FILE_SIZE');
  }

  // Verify thumbnail exists before recording its path
  if (thumbnailGcsPath) {
    const [thumbExists] = await bucket.file(thumbnailGcsPath).exists();
    if (!thumbExists) {
      thumbnailGcsPath = null;
    }
  }

  const safeWidth =
    typeof body.width === 'number' && Number.isFinite(body.width) && body.width > 0
      ? Math.round(body.width)
      : undefined;
  const safeHeight =
    typeof body.height === 'number' && Number.isFinite(body.height) && body.height > 0
      ? Math.round(body.height)
      : undefined;

  const record: PhotoRecord = {
    id: body.id,
    fileName: sanitizeFileName(body.fileName ?? gcsPath.slice(expectedPrefix.length)),
    gcsPath,
    thumbnailGcsPath,
    uploaderName,
    uploaderDeviceId: body.uploaderDeviceId.trim(),
    uploadedAt: new Date().toISOString(),
    eventTag: normalizeEventTag(body.eventTag),
    fileSize: actualSize,
    mimeType: typeof metadata.contentType === 'string' && metadata.contentType ? metadata.contentType : effectiveMime,
    ...(safeWidth ? { width: safeWidth } : {}),
    ...(safeHeight ? { height: safeHeight } : {}),
    ...(typeof body.fingerprint === 'string' && body.fingerprint.length <= 200
      ? { fingerprint: body.fingerprint }
      : {}),
  };

  await getPhotosCollection().doc(record.id).set(record);
  const photo = await signPhotoUrls(record);

  return json(201, { photo });
}

