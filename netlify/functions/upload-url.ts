import crypto from 'node:crypto';
import type { Handler } from '@netlify/functions';
import { ConfigError, SIGNED_UPLOAD_TTL_MS, getBucket } from './shared/gcp.js';
import {
  MAX_ORIGINAL_SIZE_BYTES,
  MAX_THUMBNAIL_SIZE_BYTES,
  errorResponse,
  extensionForMime,
  isValidDeviceId,
  isValidMimeType,
  json,
  normalizeEventTag,
  normalizeUploaderName,
  parseJsonBody,
  sanitizeFileName,
} from './shared/security.js';

interface UploadUrlRequest {
  fileName?: string;
  mimeType?: string;
  fileSize?: number;
  uploaderName?: string;
  uploaderDeviceId?: string;
  eventTag?: string;
  hasThumbnail?: boolean;
  thumbnailMimeType?: string;
  thumbnailSize?: number;
}

export const handler: Handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, body: '' };
  }
  if (event.httpMethod !== 'POST') {
    return errorResponse(405, 'Method not allowed', 'METHOD_NOT_ALLOWED');
  }

  const body = parseJsonBody<UploadUrlRequest>(event.body);
  if (!body) {
    return errorResponse(400, 'Invalid JSON body', 'INVALID_BODY');
  }

  const uploaderName = normalizeUploaderName(body.uploaderName);
  if (!uploaderName) {
    return errorResponse(400, 'Please enter a valid display name (1-50 characters).', 'INVALID_NAME');
  }
  if (!isValidDeviceId(body.uploaderDeviceId)) {
    return errorResponse(400, 'Invalid device identifier.', 'INVALID_DEVICE_ID');
  }

  const mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';
  const effectiveMime = mimeType === 'image/jpg' ? 'image/jpeg' : mimeType;
  if (!isValidMimeType(effectiveMime)) {
    return errorResponse(
      400,
      'Unsupported file format. Please upload JPEG, PNG, WebP, HEIC, AVIF, or GIF images.',
      'INVALID_MIME_TYPE'
    );
  }

  const fileSize = typeof body.fileSize === 'number' ? body.fileSize : NaN;
  if (!Number.isFinite(fileSize) || fileSize <= 0 || fileSize > MAX_ORIGINAL_SIZE_BYTES) {
    return errorResponse(
      400,
      `Image must be between 1 byte and ${Math.round(MAX_ORIGINAL_SIZE_BYTES / (1024 * 1024))} MB.`,
      'INVALID_FILE_SIZE'
    );
  }

  const safeFileName = sanitizeFileName(body.fileName ?? `photo.${extensionForMime(effectiveMime)}`);
  const eventTag = normalizeEventTag(body.eventTag);
  const id = crypto.randomUUID();
  const gcsPath = `originals/${id}/${safeFileName}`;

  const wantsThumb = Boolean(body.hasThumbnail);
  let thumbnailGcsPath: string | null = null;
  let thumbMime = 'image/webp';
  if (wantsThumb) {
    const requestedThumbMime = (body.thumbnailMimeType ?? 'image/webp').toLowerCase();
    thumbMime = requestedThumbMime === 'image/jpeg' ? 'image/jpeg' : 'image/webp';
    const thumbSize = typeof body.thumbnailSize === 'number' ? body.thumbnailSize : 0;
    if (thumbSize < 0 || thumbSize > MAX_THUMBNAIL_SIZE_BYTES) {
      return errorResponse(400, 'Thumbnail exceeds maximum allowed size.', 'INVALID_THUMBNAIL_SIZE');
    }
    thumbnailGcsPath = `thumbnails/${id}.${extensionForMime(thumbMime)}`;
  }

  try {
    const bucket = getBucket();
    const expires = Date.now() + SIGNED_UPLOAD_TTL_MS;

    const [uploadUrl] = await bucket.file(gcsPath).getSignedUrl({
      version: 'v4',
      action: 'write',
      expires,
      contentType: effectiveMime,
    });

    let thumbnailUploadUrl: string | null = null;
    if (thumbnailGcsPath) {
      const [url] = await bucket.file(thumbnailGcsPath).getSignedUrl({
        version: 'v4',
        action: 'write',
        expires,
        contentType: thumbMime,
      });
      thumbnailUploadUrl = url;
    }

    return json(200, {
      id,
      fileName: safeFileName,
      gcsPath,
      thumbnailGcsPath,
      mimeType: effectiveMime,
      thumbnailMimeType: thumbnailGcsPath ? thumbMime : null,
      eventTag,
      uploadUrl,
      thumbnailUploadUrl,
      expiresAt: new Date(expires).toISOString(),
    });
  } catch (err) {
    if (err instanceof ConfigError) {
      return errorResponse(503, err.message, 'CONFIG_MISSING', { missing: err.missing });
    }
    console.error('[upload-url] Failed to sign upload URL:', err);
    return errorResponse(500, 'Could not prepare upload URL. Please try again.', 'SIGN_URL_ERROR');
  }
};

