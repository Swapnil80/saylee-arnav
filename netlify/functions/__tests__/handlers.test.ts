// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { HandlerContext, HandlerEvent } from '@netlify/functions';

// In-memory backing stores for mocked GCS & Firestore
const mockDocs = new Map<string, Record<string, unknown>>();
const mockFiles = new Map<string, { size: number; contentType: string }>();

vi.mock('@google-cloud/storage', () => {
  class MockFile {
    constructor(public readonly name: string) {}

    async getSignedUrl(opts: {
      action: string;
      contentType?: string;
      responseDisposition?: string;
    }) {
      const disp = opts.responseDisposition
        ? `&disp=${encodeURIComponent(opts.responseDisposition)}`
        : '';
      const ct = opts.contentType ? `&ct=${encodeURIComponent(opts.contentType)}` : '';
      return [`https://storage.googleapis.com/test-bucket/${this.name}?action=${opts.action}${ct}${disp}`];
    }

    async exists() {
      return [mockFiles.has(this.name)];
    }

    async getMetadata() {
      const meta = mockFiles.get(this.name);
      if (!meta) throw new Error('Not found');
      return [{ size: String(meta.size), contentType: meta.contentType }];
    }

    async delete() {
      mockFiles.delete(this.name);
      return [{}];
    }
  }

  class MockBucket {
    file(name: string) {
      return new MockFile(name);
    }
  }

  class MockStorage {
    bucket() {
      return new MockBucket();
    }
  }

  return { Storage: MockStorage };
});

vi.mock('@google-cloud/firestore', () => {
  class MockDocRef {
    constructor(public readonly id: string) {}

    async set(data: Record<string, unknown>) {
      mockDocs.set(this.id, { ...data });
    }

    async get() {
      const data = mockDocs.get(this.id);
      return {
        id: this.id,
        exists: data !== undefined,
        data: () => data,
      };
    }

    async delete() {
      mockDocs.delete(this.id);
    }
  }

  class MockCollection {
    doc(id: string) {
      return new MockDocRef(id);
    }

    orderBy(field: string, direction: 'asc' | 'desc' = 'asc') {
      return {
        get: async () => {
          const items = Array.from(mockDocs.entries()).map(([id, data]) => ({
            id,
            exists: true,
            data: () => data,
          }));
          items.sort((a, b) => {
            const av = String(a.data()[field] ?? '');
            const bv = String(b.data()[field] ?? '');
            return direction === 'desc' ? bv.localeCompare(av) : av.localeCompare(bv);
          });
          return { docs: items, size: items.length };
        },
      };
    }

    async get() {
      const items = Array.from(mockDocs.entries()).map(([id, data]) => ({
        id,
        exists: true,
        data: () => data,
      }));
      return { docs: items, size: items.length };
    }
  }

  class MockFirestore {
    collection() {
      return new MockCollection();
    }
  }

  return { Firestore: MockFirestore };
});

import { handler as uploadUrlHandler } from '../upload-url';
import { handler as photosHandler } from '../photos';
import { handler as photoDeleteHandler } from '../photo-delete';
import { handler as downloadUrlHandler } from '../download-url';
import { handler as adminVerifyHandler } from '../admin-verify';
import { handler as healthHandler } from '../health';

const DEVICE_A = '11111111-1111-4111-8111-111111111111';
const DEVICE_B = '22222222-2222-4222-8222-222222222222';
const ID_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ID_2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

const mockContext = {} as HandlerContext;

function makeEvent(overrides: Partial<HandlerEvent> = {}): HandlerEvent {
  return {
    rawUrl: 'https://example.netlify.app/api/test',
    rawQuery: '',
    path: '/api/test',
    httpMethod: 'GET',
    headers: {},
    multiValueHeaders: {},
    queryStringParameters: {},
    multiValueQueryStringParameters: {},
    pathParameters: {},
    body: null,
    isBase64Encoded: false,
    ...overrides,
  } as HandlerEvent;
}

function setValidGcpEnv() {
  process.env.GCP_PROJECT_ID = 'test-wedding-project';
  process.env.GCP_CLIENT_EMAIL = 'svc@test-wedding-project.iam.gserviceaccount.com';
  process.env.GCP_PRIVATE_KEY = '-----BEGIN PRIVATE KEY-----\\nMOCKKEY\\n-----END PRIVATE KEY-----\\n';
  process.env.GCS_BUCKET_NAME = 'test-wedding-bucket';
  process.env.ADMIN_PIN = '2408';
}

describe('Netlify Functions serverless backend', () => {
  beforeEach(() => {
    mockDocs.clear();
    mockFiles.clear();
    setValidGcpEnv();
  });

  describe('GET /api/health', () => {
    it('reports configured state without exposing secrets', async () => {
      const res = await healthHandler(makeEvent(), mockContext);
      expect(res?.statusCode).toBe(200);
      const body = JSON.parse(res!.body!);
      expect(body.gcpConfigured).toBe(true);
      expect(body.adminEnabled).toBe(true);
      expect(body.missingEnvVars).toEqual([]);
      expect(res!.body).not.toContain('MOCKKEY');
      expect(res!.body).not.toContain('2408');
    });

    it('lists missing env vars when GCP is not configured', async () => {
      delete process.env.GCS_BUCKET_NAME;
      delete process.env.ADMIN_PIN;
      const res = await healthHandler(makeEvent(), mockContext);
      const body = JSON.parse(res!.body!);
      expect(body.ok).toBe(false);
      expect(body.gcpConfigured).toBe(false);
      expect(body.missingEnvVars).toContain('GCS_BUCKET_NAME');
      expect(body.adminEnabled).toBe(false);
    });
  });

  describe('POST /api/upload-url', () => {
    it('returns signed PUT URLs for original and WebP thumbnail', async () => {
      const res = await uploadUrlHandler(
        makeEvent({
          httpMethod: 'POST',
          body: JSON.stringify({
            fileName: '../secret/IMG 001.JPG',
            mimeType: 'image/jpeg',
            fileSize: 3_000_000,
            uploaderName: 'Priya',
            uploaderDeviceId: DEVICE_A,
            eventTag: 'Sangeet',
            hasThumbnail: true,
            thumbnailMimeType: 'image/webp',
            thumbnailSize: 90_000,
          }),
        }),
        mockContext
      );

      expect(res?.statusCode).toBe(200);
      const body = JSON.parse(res!.body!);
      expect(body.id).toMatch(/^[0-9a-f-]{36}$/i);
      expect(body.fileName).toBe('IMG_001.JPG');
      expect(body.gcsPath).toBe(`originals/${body.id}/IMG_001.JPG`);
      expect(body.thumbnailGcsPath).toBe(`thumbnails/${body.id}.webp`);
      expect(body.eventTag).toBe('Sangeet');
      expect(body.uploadUrl).toContain('action=write');
      expect(body.thumbnailUploadUrl).toContain('action=write');
    });

    it('rejects non-image MIME types, oversized files, and invalid methods', async () => {
      const methodRes = await uploadUrlHandler(makeEvent({ httpMethod: 'GET' }), mockContext);
      expect(methodRes?.statusCode).toBe(405);

      const mimeRes = await uploadUrlHandler(
        makeEvent({
          httpMethod: 'POST',
          body: JSON.stringify({
            fileName: 'malware.exe',
            mimeType: 'application/octet-stream',
            fileSize: 1024,
            uploaderName: 'Priya',
            uploaderDeviceId: DEVICE_A,
          }),
        }),
        mockContext
      );
      expect(mimeRes?.statusCode).toBe(400);
      expect(JSON.parse(mimeRes!.body!).code).toBe('INVALID_MIME_TYPE');

      const sizeRes = await uploadUrlHandler(
        makeEvent({
          httpMethod: 'POST',
          body: JSON.stringify({
            fileName: 'huge.jpg',
            mimeType: 'image/jpeg',
            fileSize: 40 * 1024 * 1024,
            uploaderName: 'Priya',
            uploaderDeviceId: DEVICE_A,
          }),
        }),
        mockContext
      );
      expect(sizeRes?.statusCode).toBe(400);
      expect(JSON.parse(sizeRes!.body!).code).toBe('INVALID_FILE_SIZE');
    });

    it('returns 503 CONFIG_MISSING when GCP env vars are absent', async () => {
      delete process.env.GCP_PRIVATE_KEY;
      const res = await uploadUrlHandler(
        makeEvent({
          httpMethod: 'POST',
          body: JSON.stringify({
            fileName: 'photo.jpg',
            mimeType: 'image/jpeg',
            fileSize: 1024,
            uploaderName: 'Priya',
            uploaderDeviceId: DEVICE_A,
          }),
        }),
        mockContext
      );
      expect(res?.statusCode).toBe(503);
      expect(JSON.parse(res!.body!).code).toBe('CONFIG_MISSING');
    });
  });

  describe('POST & GET /api/photos', () => {
    it('verifies uploaded object exists in GCS and stores authoritative file size', async () => {
      mockFiles.set(`originals/${ID_1}/entry.jpg`, { size: 2_500_000, contentType: 'image/jpeg' });
      mockFiles.set(`thumbnails/${ID_1}.webp`, { size: 80_000, contentType: 'image/webp' });

      const res = await photosHandler(
        makeEvent({
          httpMethod: 'POST',
          body: JSON.stringify({
            id: ID_1,
            fileName: 'entry.jpg',
            gcsPath: `originals/${ID_1}/entry.jpg`,
            thumbnailGcsPath: `thumbnails/${ID_1}.webp`,
            uploaderName: 'Priya',
            uploaderDeviceId: DEVICE_A,
            eventTag: 'Ceremony',
            fileSize: 123, // Spoofed smaller client size; server must use GCS metadata
            mimeType: 'image/jpeg',
            width: 1200,
            height: 1600,
          }),
        }),
        mockContext
      );

      expect(res?.statusCode).toBe(201);
      const { photo } = JSON.parse(res!.body!);
      expect(photo.fileSize).toBe(2_500_000);
      expect(photo.thumbnailUrl).toContain(`thumbnails/${ID_1}.webp`);
      expect(photo.downloadUrl).toContain('attachment');
      expect(mockDocs.has(ID_1)).toBe(true);
    });

    it('rejects saving metadata for missing GCS object or spoofed path', async () => {
      const missingRes = await photosHandler(
        makeEvent({
          httpMethod: 'POST',
          body: JSON.stringify({
            id: ID_1,
            fileName: 'ghost.jpg',
            gcsPath: `originals/${ID_1}/ghost.jpg`,
            uploaderName: 'Priya',
            uploaderDeviceId: DEVICE_A,
            mimeType: 'image/jpeg',
          }),
        }),
        mockContext
      );
      expect(missingRes?.statusCode).toBe(400);
      expect(JSON.parse(missingRes!.body!).code).toBe('OBJECT_NOT_FOUND');

      const badPathRes = await photosHandler(
        makeEvent({
          httpMethod: 'POST',
          body: JSON.stringify({
            id: ID_1,
            fileName: 'other.jpg',
            gcsPath: `originals/${ID_2}/other.jpg`,
            uploaderName: 'Priya',
            uploaderDeviceId: DEVICE_A,
            mimeType: 'image/jpeg',
          }),
        }),
        mockContext
      );
      expect(badPathRes?.statusCode).toBe(400);
      expect(JSON.parse(badPathRes!.body!).code).toBe('INVALID_GCS_PATH');
    });

    it('filters by eventTag, uploaderDeviceId, sorts, and counts new photos since timestamp', async () => {
      mockDocs.set(ID_1, {
        id: ID_1,
        fileName: 'a.jpg',
        gcsPath: `originals/${ID_1}/a.jpg`,
        thumbnailGcsPath: `thumbnails/${ID_1}.webp`,
        uploaderName: 'Priya',
        uploaderDeviceId: DEVICE_A,
        uploadedAt: '2026-12-19T12:00:00.000Z',
        eventTag: 'Haldi',
        fileSize: 1000,
        mimeType: 'image/jpeg',
      });
      mockDocs.set(ID_2, {
        id: ID_2,
        fileName: 'b.jpg',
        gcsPath: `originals/${ID_2}/b.jpg`,
        thumbnailGcsPath: null,
        uploaderName: 'Rohan',
        uploaderDeviceId: DEVICE_B,
        uploadedAt: '2026-12-19T14:00:00.000Z',
        eventTag: 'Reception',
        fileSize: 2000,
        mimeType: 'image/jpeg',
      });

      const newestRes = await photosHandler(
        makeEvent({ queryStringParameters: { sort: 'newest' } }),
        mockContext
      );
      const newestBody = JSON.parse(newestRes!.body!);
      expect(newestBody.photos.map((p: { id: string }) => p.id)).toEqual([ID_2, ID_1]);
      expect(newestBody.guests).toHaveLength(2);

      const oldestRes = await photosHandler(
        makeEvent({ queryStringParameters: { sort: 'oldest' } }),
        mockContext
      );
      expect(JSON.parse(oldestRes!.body!).photos.map((p: { id: string }) => p.id)).toEqual([ID_1, ID_2]);

      const haldiRes = await photosHandler(
        makeEvent({ queryStringParameters: { eventTag: 'Haldi' } }),
        mockContext
      );
      expect(JSON.parse(haldiRes!.body!).photos.map((p: { id: string }) => p.id)).toEqual([ID_1]);

      const deviceRes = await photosHandler(
        makeEvent({ queryStringParameters: { uploaderDeviceId: DEVICE_B } }),
        mockContext
      );
      expect(JSON.parse(deviceRes!.body!).photos.map((p: { id: string }) => p.id)).toEqual([ID_2]);

      const countRes = await photosHandler(
        makeEvent({
          queryStringParameters: { countOnly: 'true', since: '2026-12-19T12:30:00.000Z' },
        }),
        mockContext
      );
      const countBody = JSON.parse(countRes!.body!);
      expect(countBody.totalCount).toBe(2);
      expect(countBody.newCount).toBe(1);
    });
  });

  describe('DELETE /api/photo-delete (Strict Ownership)', () => {
    beforeEach(() => {
      mockDocs.set(ID_1, {
        id: ID_1,
        fileName: 'own.jpg',
        gcsPath: `originals/${ID_1}/own.jpg`,
        thumbnailGcsPath: `thumbnails/${ID_1}.webp`,
        uploaderName: 'Priya',
        uploaderDeviceId: DEVICE_A,
        uploadedAt: '2026-12-19T12:00:00.000Z',
        eventTag: 'Ceremony',
        fileSize: 1000,
        mimeType: 'image/jpeg',
      });
      mockDocs.set(ID_2, {
        id: ID_2,
        fileName: 'other.jpg',
        gcsPath: `originals/${ID_2}/other.jpg`,
        thumbnailGcsPath: `thumbnails/${ID_2}.webp`,
        uploaderName: 'Priya', // Same name, different device ID!
        uploaderDeviceId: DEVICE_B,
        uploadedAt: '2026-12-19T13:00:00.000Z',
        eventTag: 'Haldi',
        fileSize: 2000,
        mimeType: 'image/jpeg',
      });
      mockFiles.set(`originals/${ID_1}/own.jpg`, { size: 1000, contentType: 'image/jpeg' });
      mockFiles.set(`thumbnails/${ID_1}.webp`, { size: 100, contentType: 'image/webp' });
      mockFiles.set(`originals/${ID_2}/other.jpg`, { size: 2000, contentType: 'image/jpeg' });
      mockFiles.set(`thumbnails/${ID_2}.webp`, { size: 200, contentType: 'image/webp' });
    });

    it('allows the owner to delete their own photo from both GCS and Firestore', async () => {
      const res = await photoDeleteHandler(
        makeEvent({
          httpMethod: 'DELETE',
          body: JSON.stringify({ ids: [ID_1], uploaderDeviceId: DEVICE_A }),
        }),
        mockContext
      );

      expect(res?.statusCode).toBe(200);
      expect(JSON.parse(res!.body!).deletedIds).toEqual([ID_1]);
      expect(mockDocs.has(ID_1)).toBe(false);
      expect(mockFiles.has(`originals/${ID_1}/own.jpg`)).toBe(false);
      expect(mockFiles.has(`thumbnails/${ID_1}.webp`)).toBe(false);
      // Other guest's photo stays untouched
      expect(mockDocs.has(ID_2)).toBe(true);
    });

    it('returns 403 Forbidden if a guest attempts to delete another guest’s photo', async () => {
      const res = await photoDeleteHandler(
        makeEvent({
          httpMethod: 'DELETE',
          body: JSON.stringify({ ids: [ID_2], uploaderDeviceId: DEVICE_A }),
        }),
        mockContext
      );

      expect(res?.statusCode).toBe(403);
      expect(JSON.parse(res!.body!).code).toBe('FORBIDDEN');
      expect(mockDocs.has(ID_2)).toBe(true);
      expect(mockFiles.has(`originals/${ID_2}/other.jpg`)).toBe(true);
    });

    it('rejects a mixed batch containing another guest’s photo without deleting anything', async () => {
      const res = await photoDeleteHandler(
        makeEvent({
          httpMethod: 'DELETE',
          body: JSON.stringify({ ids: [ID_1, ID_2], uploaderDeviceId: DEVICE_A }),
        }),
        mockContext
      );

      expect(res?.statusCode).toBe(403);
      expect(JSON.parse(res!.body!).details.forbiddenIds).toEqual([ID_2]);
      expect(mockDocs.has(ID_1)).toBe(true);
      expect(mockDocs.has(ID_2)).toBe(true);
    });

    it('allows deletion with a valid server-side x-admin-pin and rejects wrong PIN', async () => {
      const badRes = await photoDeleteHandler(
        makeEvent({
          httpMethod: 'DELETE',
          headers: { 'x-admin-pin': '9999' },
          body: JSON.stringify({ ids: [ID_2], uploaderDeviceId: DEVICE_A }),
        }),
        mockContext
      );
      expect(badRes?.statusCode).toBe(403);
      expect(mockDocs.has(ID_2)).toBe(true);

      const okRes = await photoDeleteHandler(
        makeEvent({
          httpMethod: 'DELETE',
          headers: { 'x-admin-pin': '2408' },
          body: JSON.stringify({ ids: [ID_2] }),
        }),
        mockContext
      );
      expect(okRes?.statusCode).toBe(200);
      expect(mockDocs.has(ID_2)).toBe(false);
    });

    it('returns 404 when photo does not exist and 400 for invalid UUID', async () => {
      const missingRes = await photoDeleteHandler(
        makeEvent({
          httpMethod: 'DELETE',
          body: JSON.stringify({
            ids: ['eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'],
            uploaderDeviceId: DEVICE_A,
          }),
        }),
        mockContext
      );
      expect(missingRes?.statusCode).toBe(404);

      const invalidRes = await photoDeleteHandler(
        makeEvent({
          httpMethod: 'DELETE',
          body: JSON.stringify({ ids: ['not-a-uuid'], uploaderDeviceId: DEVICE_A }),
        }),
        mockContext
      );
      expect(invalidRes?.statusCode).toBe(400);
    });
  });

  describe('GET /api/download-url', () => {
    it('returns a fresh attachment signed URL and handles missing/invalid IDs', async () => {
      mockDocs.set(ID_1, {
        id: ID_1,
        fileName: 'couple-portrait.jpg',
        gcsPath: `originals/${ID_1}/couple-portrait.jpg`,
        thumbnailGcsPath: null,
        uploaderName: 'Priya',
        uploaderDeviceId: DEVICE_A,
        uploadedAt: '2026-12-19T12:00:00.000Z',
        eventTag: 'Ceremony',
        fileSize: 5_000_000,
        mimeType: 'image/jpeg',
      });

      const okRes = await downloadUrlHandler(
        makeEvent({ queryStringParameters: { id: ID_1 } }),
        mockContext
      );
      expect(okRes?.statusCode).toBe(200);
      const body = JSON.parse(okRes!.body!);
      expect(body.fileName).toBe('couple-portrait.jpg');
      expect(body.downloadUrl).toContain('attachment');

      const notFound = await downloadUrlHandler(
        makeEvent({ queryStringParameters: { id: ID_2 } }),
        mockContext
      );
      expect(notFound?.statusCode).toBe(404);

      const badId = await downloadUrlHandler(
        makeEvent({ queryStringParameters: { id: 'bad' } }),
        mockContext
      );
      expect(badId?.statusCode).toBe(400);
    });
  });

  describe('POST /api/admin-verify', () => {
    it('returns 503 when ADMIN_PIN is unset, 401 on wrong PIN, and stats on valid PIN', async () => {
      delete process.env.ADMIN_PIN;
      const disabledRes = await adminVerifyHandler(
        makeEvent({ httpMethod: 'POST', body: JSON.stringify({ pin: '2408' }) }),
        mockContext
      );
      expect(disabledRes?.statusCode).toBe(503);
      expect(JSON.parse(disabledRes!.body!).code).toBe('ADMIN_DISABLED');

      process.env.ADMIN_PIN = '2408';
      const wrongRes = await adminVerifyHandler(
        makeEvent({ httpMethod: 'POST', body: JSON.stringify({ pin: '0000' }) }),
        mockContext
      );
      expect(wrongRes?.statusCode).toBe(401);

      mockDocs.set(ID_1, {
        id: ID_1,
        uploaderDeviceId: DEVICE_A,
        uploaderName: 'Priya',
        eventTag: 'Ceremony',
        fileSize: 1500,
      });
      mockDocs.set(ID_2, {
        id: ID_2,
        uploaderDeviceId: DEVICE_B,
        uploaderName: 'Rohan',
        eventTag: 'Ceremony',
        fileSize: 2500,
      });

      const okRes = await adminVerifyHandler(
        makeEvent({ httpMethod: 'POST', body: JSON.stringify({ pin: '2408' }) }),
        mockContext
      );
      expect(okRes?.statusCode).toBe(200);
      const { ok, stats } = JSON.parse(okRes!.body!);
      expect(ok).toBe(true);
      expect(stats.totalPhotos).toBe(2);
      expect(stats.totalBytes).toBe(4000);
      expect(stats.uniqueGuests).toBe(2);
      expect(stats.eventCounts.Ceremony).toBe(2);
    });
  });
});

