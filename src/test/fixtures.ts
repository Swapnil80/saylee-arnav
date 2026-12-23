import type { GuestSummary, Photo } from '../types';

export const DEVICE_PRIYA = '11111111-1111-4111-8111-111111111111';
export const DEVICE_OTHER_PRIYA = '22222222-2222-4222-8222-222222222222';
export const DEVICE_ROHAN = '33333333-3333-4333-8333-333333333333';

export const PHOTO_ID_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
export const PHOTO_ID_2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
export const PHOTO_ID_3 = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
export const PHOTO_ID_4 = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

export function makePhoto(overrides: Partial<Photo> = {}): Photo {
  const id = overrides.id ?? PHOTO_ID_1;
  return {
    id,
    fileName: overrides.fileName ?? `photo-${id.slice(0, 4)}.jpg`,
    gcsPath: `originals/${id}/${overrides.fileName ?? 'photo.jpg'}`,
    thumbnailGcsPath: `thumbnails/${id}.webp`,
    thumbnailUrl: `https://storage.googleapis.com/mock-bucket/thumbnails/${id}.webp?sig=1`,
    fullUrl: `https://storage.googleapis.com/mock-bucket/originals/${id}/photo.jpg?sig=1`,
    downloadUrl: `https://storage.googleapis.com/mock-bucket/originals/${id}/photo.jpg?dl=1`,
    uploaderName: 'Priya',
    uploaderDeviceId: DEVICE_PRIYA,
    uploadedAt: '2026-12-19T12:00:00.000Z',
    eventTag: 'Ceremony',
    fileSize: 2_400_000,
    mimeType: 'image/jpeg',
    width: 1200,
    height: 1600,
    ...overrides,
  };
}

export const SAMPLE_PHOTOS: Photo[] = [
  makePhoto({
    id: PHOTO_ID_1,
    fileName: 'ceremony-entry.jpg',
    uploaderName: 'Priya',
    uploaderDeviceId: DEVICE_PRIYA,
    eventTag: 'Ceremony',
    uploadedAt: '2026-12-19T12:30:00.000Z',
    fingerprint: 'ceremony-entry.jpg|2400000|1700000000000',
  }),
  makePhoto({
    id: PHOTO_ID_2,
    fileName: 'haldi-splash.jpg',
    uploaderName: 'Priya', // Intentionally SAME display name as DEVICE_PRIYA!
    uploaderDeviceId: DEVICE_OTHER_PRIYA,
    eventTag: 'Haldi',
    uploadedAt: '2026-12-19T11:30:00.000Z',
  }),
  makePhoto({
    id: PHOTO_ID_3,
    fileName: 'sangeet-dance.jpg',
    uploaderName: 'Rohan',
    uploaderDeviceId: DEVICE_ROHAN,
    eventTag: 'Sangeet',
    uploadedAt: '2026-12-19T10:30:00.000Z',
  }),
  makePhoto({
    id: PHOTO_ID_4,
    fileName: 'reception-toast.jpg',
    uploaderName: 'Priya',
    uploaderDeviceId: DEVICE_PRIYA,
    eventTag: 'Reception',
    uploadedAt: '2026-12-19T09:30:00.000Z',
  }),
];

export const SAMPLE_GUESTS: GuestSummary[] = [
  { uploaderDeviceId: DEVICE_PRIYA, uploaderName: 'Priya', count: 2 },
  { uploaderDeviceId: DEVICE_OTHER_PRIYA, uploaderName: 'Priya', count: 1 },
  { uploaderDeviceId: DEVICE_ROHAN, uploaderName: 'Rohan', count: 1 },
];

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

