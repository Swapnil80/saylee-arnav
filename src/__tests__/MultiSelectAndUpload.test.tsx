import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../App';
import { UploadSheet } from '../components/UploadSheet';
import {
  DEVICE_PRIYA,
  PHOTO_ID_1,
  PHOTO_ID_2,
  SAMPLE_GUESTS,
  SAMPLE_PHOTOS,
  jsonResponse,
  makePhoto,
} from '../test/fixtures';

const downloadPhotosAsZipMock = vi.fn().mockResolvedValue({ downloaded: 2, failed: 0 });
vi.mock('../lib/download', () => ({
  downloadSinglePhoto: vi.fn().mockResolvedValue(undefined),
  downloadPhotosAsZip: (...args: unknown[]) => downloadPhotosAsZipMock(...args),
}));

vi.mock('../lib/image', () => ({
  resolveImageMimeType: () => 'image/jpeg',
  generateThumbnail: vi.fn().mockResolvedValue({
    blob: new Blob(['thumb'], { type: 'image/webp' }),
    mimeType: 'image/webp',
    width: 1200,
    height: 1600,
  }),
}));

describe('Multi-Select Mode (Long Press & Ownership Rules)', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/');
    localStorage.setItem('wedding_uploader_name_v1', 'Priya');
    localStorage.setItem('wedding_uploader_device_id_v1', DEVICE_PRIYA);
    downloadPhotosAsZipMock.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('activates multi-select on 500ms long-press with vibration, and cancels if pointer moves', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      jsonResponse({
        photos: SAMPLE_PHOTOS,
        totalCount: 4,
        filteredCount: 4,
        latestUploadedAt: SAMPLE_PHOTOS[0].uploadedAt,
        guests: SAMPLE_GUESTS,
        serverTime: new Date().toISOString(),
      })
    );

    render(<App />);
    await waitFor(() => {
      expect(screen.getByText('4 photos')).toBeInTheDocument();
    });

    const card = screen.getByRole('button', { name: /Ceremony photo by Priya/i });

    // Start press and move > 10px -> must CANCEL long-press
    fireEvent.pointerDown(card, { clientX: 50, clientY: 50, button: 0, pointerType: 'touch' });
    fireEvent.pointerMove(card, { clientX: 50, clientY: 75 });
    await vi.advanceTimersByTimeAsync(600);
    expect(screen.queryByText(/1 selected/i)).not.toBeInTheDocument();

    // Clean long-press >= 500ms -> activates multi-select & vibrates
    fireEvent.pointerDown(card, { clientX: 50, clientY: 50, button: 0, pointerType: 'touch' });
    await vi.advanceTimersByTimeAsync(520);
    fireEvent.pointerUp(card);

    expect(screen.getByText('1 selected')).toBeInTheDocument();
    expect(navigator.vibrate).toHaveBeenCalledWith(40);
  });

  it('disables Delete for others’ photos and sends ONLY own IDs on mixed-selection delete', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/photo-delete')) {
        const body = JSON.parse(String(init?.body));
        return jsonResponse({ deletedIds: body.ids, notFoundIds: [], count: body.ids.length });
      }
      return jsonResponse({
        photos: SAMPLE_PHOTOS,
        totalCount: 4,
        filteredCount: 4,
        latestUploadedAt: SAMPLE_PHOTOS[0].uploadedAt,
        guests: SAMPLE_GUESTS,
        serverTime: new Date().toISOString(),
      });
    });

    const user = userEvent.setup();
    render(<App />);
    await waitFor(() => {
      expect(screen.getByText('4 photos')).toBeInTheDocument();
    });

    // Toggle Select mode from header button
    await user.click(screen.getByRole('button', { name: 'Select' }));

    // Select ONLY another guest's photo (DEVICE_OTHER_PRIYA)
    await user.click(screen.getByRole('button', { name: /Haldi photo by Priya/i }));
    expect(screen.getByText(/You can only delete your own photos/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Delete$/i })).toBeDisabled();

    // Also select own photo (DEVICE_PRIYA) -> mixed selection!
    await user.click(screen.getByRole('button', { name: /Ceremony photo by Priya/i }));
    expect(screen.getByText('2 selected')).toBeInTheDocument();
    expect(screen.getByText(/1 yours · 1 by others/i)).toBeInTheDocument();

    // ZIP download works for mixed selection
    await user.click(screen.getByRole('button', { name: /Download ZIP/i }));
    await waitFor(() => {
      expect(downloadPhotosAsZipMock).toHaveBeenCalledTimes(1);
    });

    // Re-enter select mode and test mixed delete sends ONLY PHOTO_ID_1
    await user.click(screen.getByRole('button', { name: 'Select' }));
    await user.click(screen.getByRole('button', { name: /Haldi photo by Priya/i }));
    await user.click(screen.getByRole('button', { name: /Ceremony photo by Priya/i }));
    await user.click(screen.getByRole('button', { name: /Delete Yours \(1\)/i }));

    expect(screen.getByText(/Delete only your 1 photo/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Delete$/i }));

    await waitFor(() => {
      const deleteCall = fetchSpy.mock.calls.find(([url]) => String(url).includes('/api/photo-delete'));
      expect(deleteCall).toBeTruthy();
      const sentBody = JSON.parse(String(deleteCall![1]?.body));
      expect(sentBody.ids).toEqual([PHOTO_ID_1]);
      expect(sentBody.ids).not.toContain(PHOTO_ID_2);
      expect(sentBody.uploaderDeviceId).toBe(DEVICE_PRIYA);
    });
  });
});

describe('UploadSheet (Duplicates, Tagging, Upload Flow)', () => {
  it('flags duplicate photos (name+size+lastModified) and skips them by default', async () => {
    const dupFile = new File(['abc'], 'ceremony-entry.jpg', {
      type: 'image/jpeg',
      lastModified: 1700000000000,
    });
    const onNotify = vi.fn();
    const existingFingerprints = new Set(['ceremony-entry.jpg|3|1700000000000']);

    render(
      <UploadSheet
        identity={{ uploaderName: 'Priya', uploaderDeviceId: DEVICE_PRIYA }}
        existingOwnFingerprints={existingFingerprints}
        onClose={vi.fn()}
        onPhotoUploaded={vi.fn()}
        onNotify={onNotify}
      />
    );

    const galleryInput = document.querySelector('input[multiple]') as HTMLInputElement;
    fireEvent.change(galleryInput, { target: { files: [dupFile] } });

    expect(screen.getByText(/Already uploaded earlier/i)).toBeInTheDocument();
    expect(onNotify).toHaveBeenCalledWith(expect.stringMatching(/duplicate photo/i), 'warning');
    expect(screen.queryByRole('button', { name: /Upload 1 Photo/i })).not.toBeInTheDocument();

    // User can explicitly override and upload anyway
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Upload anyway/i }));
    expect(screen.getByRole('button', { name: /Upload 1 Photo/i })).toBeInTheDocument();
  });

  it('uploads selected photos with chosen event tag, saves metadata, and invokes callback', async () => {
    const uploadedPhoto = makePhoto({ eventTag: 'Sangeet' });
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/upload-url')) {
        return jsonResponse({
          id: uploadedPhoto.id,
          fileName: 'dance.jpg',
          gcsPath: uploadedPhoto.gcsPath,
          thumbnailGcsPath: uploadedPhoto.thumbnailGcsPath,
          mimeType: 'image/jpeg',
          thumbnailMimeType: 'image/webp',
          eventTag: 'Sangeet',
          uploadUrl: 'https://storage.googleapis.com/put-orig',
          thumbnailUploadUrl: 'https://storage.googleapis.com/put-thumb',
          expiresAt: new Date(Date.now() + 900_000).toISOString(),
        });
      }
      if (url.includes('/api/photos')) {
        return jsonResponse({ photo: uploadedPhoto }, 201);
      }
      return jsonResponse({});
    });

    // Mock XMLHttpRequest for signed URL PUT
    class MockXHR {
      upload = { onprogress: null as ((e: ProgressEvent) => void) | null };
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      ontimeout: (() => void) | null = null;
      status = 200;
      timeout = 0;
      open() {}
      setRequestHeader() {}
      send() {
        this.upload.onprogress?.({ lengthComputable: true, loaded: 50, total: 100 } as ProgressEvent);
        this.upload.onprogress?.({ lengthComputable: true, loaded: 100, total: 100 } as ProgressEvent);
        this.onload?.();
      }
    }
    vi.stubGlobal('XMLHttpRequest', MockXHR);

    const onPhotoUploaded = vi.fn();
    const user = userEvent.setup();
    render(
      <UploadSheet
        identity={{ uploaderName: 'Priya', uploaderDeviceId: DEVICE_PRIYA }}
        existingOwnFingerprints={new Set()}
        onClose={vi.fn()}
        onPhotoUploaded={onPhotoUploaded}
        onNotify={vi.fn()}
      />
    );

    await user.click(screen.getByRole('button', { name: 'Sangeet' }));

    const file = new File(['hello-photo'], 'dance.jpg', { type: 'image/jpeg', lastModified: 12345 });
    const galleryInput = document.querySelector('input[multiple]') as HTMLInputElement;
    fireEvent.change(galleryInput, { target: { files: [file] } });

    await user.click(screen.getByRole('button', { name: /Upload 1 Photo/i }));

    await waitFor(() => {
      expect(onPhotoUploaded).toHaveBeenCalledWith(uploadedPhoto);
      expect(screen.getByText(/Done — View Gallery/i)).toBeInTheDocument();
    });
  });
});

