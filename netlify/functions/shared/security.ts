import crypto from 'node:crypto';
import type { HandlerResponse } from '@netlify/functions';
import { EVENT_TAGS, type EventTag } from './types.js';

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'image/avif',
  'image/gif',
]);

export const MAX_ORIGINAL_SIZE_BYTES = 30 * 1024 * 1024; // 30 MB
export const MAX_THUMBNAIL_SIZE_BYTES = 3 * 1024 * 1024; // 3 MB

export const BASE_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};

export function json(statusCode: number, body: unknown, extraHeaders?: Record<string, string>): HandlerResponse {
  return {
    statusCode,
    headers: { ...BASE_HEADERS, ...extraHeaders },
    body: JSON.stringify(body),
  };
}

export function errorResponse(
  statusCode: number,
  message: string,
  code: string,
  details?: unknown
): HandlerResponse {
  return json(statusCode, {
    error: message,
    code,
    ...(details !== undefined ? { details } : {}),
  });
}

export function sanitizeFileName(raw: string): string {
  const base = raw.split(/[/\\]/).pop() ?? 'photo.jpg';
  const cleaned = base
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^\.+/, '')
    .slice(0, 120);
  return cleaned || 'photo.jpg';
}

export function sanitizeHeaderFileName(raw: string): string {
  return sanitizeFileName(raw).replace(/"/g, '');
}

export function isValidDeviceId(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  return /^[a-zA-Z0-9_-]{16,80}$/.test(trimmed);
}

export function normalizeUploaderName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().replace(/\s+/g, ' ');
  if (trimmed.length < 1 || trimmed.length > 50) return null;
  return trimmed;
}

export function normalizeEventTag(value: unknown): EventTag {
  if (typeof value === 'string') {
    const match = EVENT_TAGS.find((t) => t.toLowerCase() === value.trim().toLowerCase());
    if (match) return match;
  }
  return 'Candid';
}

export function isValidPhotoId(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.trim());
}

export function isValidMimeType(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  return ALLOWED_IMAGE_MIME_TYPES.has(value.trim().toLowerCase());
}

export function getHeader(headers: Record<string, string | undefined>, name: string): string | undefined {
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) return v;
  }
  return undefined;
}

export function verifyAdminPin(provided: string | undefined | null): boolean {
  const expected = process.env.ADMIN_PIN?.trim();
  if (!expected || !provided) return false;
  const candidate = provided.trim();
  if (!candidate) return false;

  const expectedHash = crypto.createHash('sha256').update(expected).digest();
  const candidateHash = crypto.createHash('sha256').update(candidate).digest();
  return crypto.timingSafeEqual(expectedHash, candidateHash);
}

export function isAdminConfigured(): boolean {
  return Boolean(process.env.ADMIN_PIN?.trim());
}

export function authorizeDeletion(params: {
  recordDeviceId: string;
  requestDeviceId?: string | null;
  adminPin?: string | null;
}): 'owner' | 'admin' | 'forbidden' {
  if (params.adminPin && verifyAdminPin(params.adminPin)) {
    return 'admin';
  }
  if (
    params.requestDeviceId &&
    isValidDeviceId(params.requestDeviceId) &&
    params.recordDeviceId === params.requestDeviceId
  ) {
    return 'owner';
  }
  return 'forbidden';
}

export function parseJsonBody<T>(raw: string | null | undefined): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function extensionForMime(mimeType: string): string {
  switch (mimeType.toLowerCase()) {
    case 'image/webp':
      return 'webp';
    case 'image/png':
      return 'png';
    case 'image/heic':
      return 'heic';
    case 'image/heif':
      return 'heif';
    case 'image/avif':
      return 'avif';
    case 'image/gif':
      return 'gif';
    default:
      return 'jpg';
  }
}

