import type { Handler } from '@netlify/functions';
import { ConfigError, getPhotosCollection, signPhotoUrls } from './shared/gcp.js';
import { errorResponse, isValidPhotoId, json } from './shared/security.js';
import type { PhotoRecord } from './shared/types.js';

export const handler: Handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, body: '' };
  }
  if (event.httpMethod !== 'GET') {
    return errorResponse(405, 'Method not allowed', 'METHOD_NOT_ALLOWED');
  }

  const id = event.queryStringParameters?.id?.trim();
  if (!isValidPhotoId(id)) {
    return errorResponse(400, 'Invalid photo id.', 'INVALID_ID');
  }

  try {
    const doc = await getPhotosCollection().doc(id).get();
    if (!doc.exists) {
      return errorResponse(404, 'Photo not found.', 'NOT_FOUND');
    }
    const record = doc.data() as PhotoRecord;
    const signed = await signPhotoUrls(record);
    return json(200, {
      id: signed.id,
      fileName: signed.fileName,
      mimeType: signed.mimeType,
      fileSize: signed.fileSize,
      downloadUrl: signed.downloadUrl,
      fullUrl: signed.fullUrl,
    });
  } catch (err) {
    if (err instanceof ConfigError) {
      return errorResponse(503, err.message, 'CONFIG_MISSING', { missing: err.missing });
    }
    console.error('[download-url] Failed:', err);
    return errorResponse(500, 'Could not create download link.', 'SIGN_URL_ERROR');
  }
};

