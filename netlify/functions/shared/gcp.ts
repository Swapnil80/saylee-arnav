import { Storage } from '@google-cloud/storage';
import { Firestore } from '@google-cloud/firestore';
import type { PhotoDTO, PhotoRecord } from './types.js';
import { sanitizeHeaderFileName } from './security.js';

export class ConfigError extends Error {
  public readonly missing: string[];
  constructor(missing: string[]) {
    super(`Missing required environment variables: ${missing.join(', ')}`);
    this.name = 'ConfigError';
    this.missing = missing;
  }
}

export const PHOTOS_COLLECTION = 'photos';
export const SIGNED_UPLOAD_TTL_MS = 15 * 60 * 1000; // 15 minutes

export function getSignedReadTtlSeconds(): number {
  const parsed = Number.parseInt(process.env.GCS_SIGNED_URL_TTL_SECONDS ?? '', 10);
  if (Number.isFinite(parsed) && parsed >= 300 && parsed <= 604800) {
    return parsed;
  }
  return 7200; // 2 hours
}

function normalizePrivateKey(raw: string): string {
  let key = raw.trim();
  if ((key.startsWith('"') && key.endsWith('"')) || (key.startsWith("'") && key.endsWith("'"))) {
    key = key.slice(1, -1);
  }
  return key.replace(/\\n/g, '\n');
}

export function getMissingEnvVars(): string[] {
  const required = ['GCP_PROJECT_ID', 'GCP_CLIENT_EMAIL', 'GCP_PRIVATE_KEY', 'GCS_BUCKET_NAME'];
  return required.filter((name) => !process.env[name]?.trim());
}

export function isGcpConfigured(): boolean {
  return getMissingEnvVars().length === 0;
}

let cachedStorage: Storage | null = null;
let cachedFirestore: Firestore | null = null;

function getCredentials() {
  const missing = getMissingEnvVars();
  if (missing.length > 0) {
    throw new ConfigError(missing);
  }
  return {
    projectId: process.env.GCP_PROJECT_ID!.trim(),
    credentials: {
      client_email: process.env.GCP_CLIENT_EMAIL!.trim(),
      private_key: normalizePrivateKey(process.env.GCP_PRIVATE_KEY!),
    },
    bucketName: process.env.GCS_BUCKET_NAME!.trim(),
    databaseId: process.env.FIRESTORE_DATABASE_ID?.trim() || '(default)',
  };
}

export function getStorage(): Storage {
  if (!cachedStorage) {
    const { projectId, credentials } = getCredentials();
    cachedStorage = new Storage({ projectId, credentials });
  }
  return cachedStorage;
}

export function getBucket() {
  const { bucketName } = getCredentials();
  return getStorage().bucket(bucketName);
}

export function getFirestore(): Firestore {
  if (!cachedFirestore) {
    const { projectId, credentials, databaseId } = getCredentials();
    cachedFirestore = new Firestore({
      projectId,
      credentials,
      databaseId,
      ignoreUndefinedProperties: true,
    });
  }
  return cachedFirestore;
}

export function getPhotosCollection() {
  return getFirestore().collection(PHOTOS_COLLECTION);
}

export async function signPhotoUrls(record: PhotoRecord): Promise<PhotoDTO> {
  const bucket = getBucket();
  const expires = Date.now() + getSignedReadTtlSeconds() * 1000;
  const safeName = sanitizeHeaderFileName(record.fileName);

  const originalFile = bucket.file(record.gcsPath);
  const fullPromise = originalFile.getSignedUrl({
    version: 'v4',
    action: 'read',
    expires,
  });

  const downloadPromise = originalFile.getSignedUrl({
    version: 'v4',
    action: 'read',
    expires,
    responseDisposition: `attachment; filename="${safeName}"`,
  });

  const thumbPromise = record.thumbnailGcsPath
    ? bucket.file(record.thumbnailGcsPath).getSignedUrl({
        version: 'v4',
        action: 'read',
        expires,
      })
    : fullPromise;

  const [[fullUrl], [downloadUrl], [thumbnailUrl]] = await Promise.all([
    fullPromise,
    downloadPromise,
    thumbPromise,
  ]);

  return {
    ...record,
    thumbnailUrl,
    fullUrl,
    downloadUrl,
  };
}

