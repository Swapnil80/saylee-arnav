import type { Handler } from '@netlify/functions';
import { ConfigError, getBucket, getPhotosCollection } from './shared/gcp.js';
import {
  authorizeDeletion,
  errorResponse,
  getHeader,
  isValidPhotoId,
  json,
  parseJsonBody,
} from './shared/security.js';
import type { PhotoRecord } from './shared/types.js';

interface DeletePayload {
  id?: string;
  ids?: string[];
  uploaderDeviceId?: string;
}

export const handler: Handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, body: '' };
  }
  if (event.httpMethod !== 'DELETE' && event.httpMethod !== 'POST') {
    return errorResponse(405, 'Method not allowed', 'METHOD_NOT_ALLOWED');
  }

  const body = parseJsonBody<DeletePayload>(event.body);
  const queryId = event.queryStringParameters?.id;
  const queryDeviceId = event.queryStringParameters?.uploaderDeviceId;

  const rawIds = Array.isArray(body?.ids)
    ? body.ids
    : body?.id
      ? [body.id]
      : queryId
        ? [queryId]
        : [];

  const uniqueIds = Array.from(new Set(rawIds.map((item) => (typeof item === 'string' ? item.trim() : ''))));
  if (uniqueIds.length === 0) {
    return errorResponse(400, 'Please specify at least one photo id to delete.', 'MISSING_IDS');
  }
  if (uniqueIds.length > 100) {
    return errorResponse(400, 'Cannot delete more than 100 photos at once.', 'TOO_MANY_IDS');
  }
  for (const id of uniqueIds) {
    if (!isValidPhotoId(id)) {
      return errorResponse(400, `Invalid photo id: ${id}`, 'INVALID_ID');
    }
  }

  const requestDeviceId = body?.uploaderDeviceId ?? queryDeviceId ?? null;
  const adminPin = getHeader(event.headers ?? {}, 'x-admin-pin') ?? null;

  try {
    const collection = getPhotosCollection();
    const bucket = getBucket();

    const docSnapshots = await Promise.all(uniqueIds.map((id) => collection.doc(id).get()));

    const recordsToDelete: PhotoRecord[] = [];
    const notFoundIds: string[] = [];
    const forbiddenIds: string[] = [];

    for (let i = 0; i < uniqueIds.length; i += 1) {
      const id = uniqueIds[i];
      const snap = docSnapshots[i];
      if (!snap.exists) {
        notFoundIds.push(id);
        continue;
      }
      const record = snap.data() as PhotoRecord;
      const decision = authorizeDeletion({
        recordDeviceId: record.uploaderDeviceId,
        requestDeviceId,
        adminPin,
      });

      if (decision === 'forbidden') {
        forbiddenIds.push(id);
      } else {
        recordsToDelete.push(record);
      }
    }

    // Strict server-side authorization: reject if any requested item belongs to someone else
    if (forbiddenIds.length > 0) {
      return errorResponse(
        403,
        'You can only delete your own photos.',
        'FORBIDDEN',
        { forbiddenIds }
      );
    }

    if (recordsToDelete.length === 0) {
      return errorResponse(404, 'No matching photos found.', 'NOT_FOUND', { notFoundIds });
    }

    // Delete objects from GCS + Firestore atomically per photo
    const deletedIds: string[] = [];
    await Promise.all(
      recordsToDelete.map(async (record) => {
        const deleteTasks: Promise<unknown>[] = [
          bucket.file(record.gcsPath).delete({ ignoreNotFound: true }),
        ];
        if (record.thumbnailGcsPath) {
          deleteTasks.push(bucket.file(record.thumbnailGcsPath).delete({ ignoreNotFound: true }));
        }
        await Promise.all(deleteTasks);
        await collection.doc(record.id).delete();
        deletedIds.push(record.id);
      })
    );

    return json(200, {
      deletedIds,
      notFoundIds,
      count: deletedIds.length,
    });
  } catch (err) {
    if (err instanceof ConfigError) {
      return errorResponse(503, err.message, 'CONFIG_MISSING', { missing: err.missing });
    }
    console.error('[photo-delete] Delete failed:', err);
    return errorResponse(500, 'Failed to delete photos. Please try again.', 'DELETE_ERROR');
  }
};

