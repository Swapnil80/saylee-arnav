import type { Handler } from '@netlify/functions';
import { ConfigError, getPhotosCollection } from './shared/gcp.js';
import {
  errorResponse,
  getHeader,
  isAdminConfigured,
  json,
  parseJsonBody,
  verifyAdminPin,
} from './shared/security.js';
import { EVENT_TAGS, type AdminStats, type EventTag, type PhotoRecord } from './shared/types.js';

export const handler: Handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, body: '' };
  }
  if (event.httpMethod !== 'POST') {
    return errorResponse(405, 'Method not allowed', 'METHOD_NOT_ALLOWED');
  }

  if (!isAdminConfigured()) {
    return errorResponse(
      503,
      'Admin mode is disabled. Set the ADMIN_PIN environment variable in Netlify to enable it.',
      'ADMIN_DISABLED'
    );
  }

  const body = parseJsonBody<{ pin?: string }>(event.body);
  const pin = body?.pin ?? getHeader(event.headers ?? {}, 'x-admin-pin') ?? '';

  if (!verifyAdminPin(pin)) {
    return errorResponse(401, 'Incorrect admin PIN.', 'INVALID_PIN');
  }

  try {
    const snapshot = await getPhotosCollection().get();
    const eventCounts = Object.fromEntries(EVENT_TAGS.map((t) => [t, 0])) as Record<EventTag, number>;
    const guestMap = new Map<string, { uploaderDeviceId: string; uploaderName: string; count: number }>();
    let totalBytes = 0;

    for (const doc of snapshot.docs) {
      const rec = doc.data() as PhotoRecord;
      if (!rec || !rec.id) continue;
      totalBytes += Number(rec.fileSize ?? 0);
      if (rec.eventTag && rec.eventTag in eventCounts) {
        eventCounts[rec.eventTag] += 1;
      }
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

    const stats: AdminStats = {
      totalPhotos: snapshot.size,
      totalBytes,
      uniqueGuests: guestMap.size,
      eventCounts,
      guestCounts: Array.from(guestMap.values()).sort((a, b) => b.count - a.count),
    };

    return json(200, { ok: true, stats });
  } catch (err) {
    if (err instanceof ConfigError) {
      return errorResponse(503, err.message, 'CONFIG_MISSING', { missing: err.missing });
    }
    console.error('[admin-verify] Stats failed:', err);
    return errorResponse(500, 'Could not load admin statistics.', 'INTERNAL_ERROR');
  }
};

