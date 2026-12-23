import { describe, expect, it, vi, beforeEach } from 'vitest';
import JSZip from 'jszip';
import {
  fileFingerprint,
  getOrCreateDeviceId,
  getSavedAdminPin,
  loadGuestIdentity,
  loadUploadedFingerprints,
  rememberUploadedFingerprint,
  saveAdminPin,
  saveGuestName,
} from '../identity';
import { formatExactTimestamp, formatFileSize, formatRelativeTime } from '../format';
import { makePhoto, PHOTO_ID_1, PHOTO_ID_2, jsonResponse } from '../../test/fixtures';

const saveAsMock = vi.fn();
vi.mock('file-saver', () => ({
  saveAs: (...args: unknown[]) => saveAsMock(...args),
}));

import { downloadPhotosAsZip, downloadSinglePhoto } from '../download';

describe('identity helpers', () => {
  it('generates and persists a UUID v4 deviceId and display name', () => {
    expect(loadGuestIdentity()).toBeNull();
    const id1 = saveGuestName('  Priya   Sharma  ');
    expect(id1.uploaderName).toBe('Priya Sharma');
    expect(id1.uploaderDeviceId).toMatch(/^[0-9a-f-]{36}$/i);

    const loaded = loadGuestIdentity();
    expect(loaded).toEqual(id1);
  });

  it('preserves uploaderDeviceId when editing display name', () => {
    const first = saveGuestName('Priya');
    const updated = saveGuestName('Priya S.');
    expect(updated.uploaderName).toBe('Priya S.');
    expect(updated.uploaderDeviceId).toBe(first.uploaderDeviceId);
    expect(getOrCreateDeviceId()).toBe(first.uploaderDeviceId);
  });

  it('computes file fingerprints and remembers uploaded ones', () => {
    const file = new File(['abc'], 'ring.jpg', { type: 'image/jpeg', lastModified: 1700000000000 });
    const fp = fileFingerprint(file);
    expect(fp).toBe('ring.jpg|3|1700000000000');

    expect(loadUploadedFingerprints().has(fp)).toBe(false);
    rememberUploadedFingerprint(fp);
    expect(loadUploadedFingerprints().has(fp)).toBe(true);
  });

  it('stores and clears admin PIN in sessionStorage', () => {
    expect(getSavedAdminPin()).toBeNull();
    saveAdminPin('2408');
    expect(getSavedAdminPin()).toBe('2408');
    saveAdminPin(null);
    expect(getSavedAdminPin()).toBeNull();
  });
});

describe('format helpers', () => {
  it('formats file sizes clearly', () => {
    expect(formatFileSize(0)).toBe('0 B');
    expect(formatFileSize(512)).toBe('512 B');
    expect(formatFileSize(2048)).toBe('2 KB');
    expect(formatFileSize(2_621_440)).toBe('2.5 MB');
  });

  it('formats relative and exact timestamps', () => {
    const now = new Date().toISOString();
    expect(formatRelativeTime(now)).toBe('Just now');

    const tenMinsAgo = new Date(Date.now() - 10 * 60_000).toISOString();
    expect(formatRelativeTime(tenMinsAgo)).toBe('10m ago');

    const threeHoursAgo = new Date(Date.now() - 3 * 3600_000).toISOString();
    expect(formatRelativeTime(threeHoursAgo)).toBe('3h ago');

    expect(formatRelativeTime('invalid')).toBe('');
    expect(formatExactTimestamp('invalid')).toBe('');
    expect(formatExactTimestamp('2026-12-19T12:00:00.000Z')).toContain('2026');
  });
});

describe('download helpers', () => {
  beforeEach(() => {
    saveAsMock.mockReset();
  });

  it('downloads a single original photo using a fresh signed download URL', async () => {
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse({
        id: PHOTO_ID_1,
        fileName: 'fresh-name.jpg',
        downloadUrl: 'https://storage.googleapis.com/fresh-dl',
        fullUrl: 'https://storage.googleapis.com/fresh-full',
      })
    );

    await downloadSinglePhoto(makePhoto());
    expect(fetchSpy).toHaveBeenCalledWith(expect.stringContaining(`/api/download-url?id=${PHOTO_ID_1}`), expect.anything());
    expect(clickSpy).toHaveBeenCalledTimes(1);
  });

  it('bundles multiple photos into a ZIP and deduplicates colliding file names', async () => {
    const p1 = makePhoto({ id: PHOTO_ID_1, fileName: 'IMG_1001.jpg' });
    const p2 = makePhoto({ id: PHOTO_ID_2, fileName: 'IMG_1001.jpg' });

    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
      return {
        ok: true,
        status: 200,
        blob: async () => new Blob([bytes], { type: 'image/jpeg' }),
      } as Response;
    });

    const progressUpdates: Array<[number, number]> = [];
    const result = await downloadPhotosAsZip({
      photos: [p1, p2],
      zipName: 'album.zip',
      onProgress: (done, total) => progressUpdates.push([done, total]),
    });

    expect(result).toEqual({ downloaded: 2, failed: 0 });
    expect(progressUpdates[progressUpdates.length - 1]).toEqual([2, 2]);
    expect(saveAsMock).toHaveBeenCalledTimes(1);

    const [zipBlob, zipName] = saveAsMock.mock.calls[0];
    expect(zipName).toBe('album.zip');
    const buffer = await (zipBlob as Blob).arrayBuffer();
    const loadedZip = await JSZip.loadAsync(buffer);
    const entries = Object.keys(loadedZip.files).sort();
    expect(entries).toEqual(['IMG_1001 (2).jpg', 'IMG_1001.jpg']);
  });

  it('throws a clear error when every photo download fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network down'));
    await expect(
      downloadPhotosAsZip({ photos: [makePhoto()] })
    ).rejects.toThrow(/Could not download/);
  });
});
