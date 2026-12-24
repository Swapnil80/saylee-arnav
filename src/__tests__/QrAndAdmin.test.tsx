import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../App';
import { PHOTO_ID_1, SAMPLE_GUESTS, SAMPLE_PHOTOS, jsonResponse } from '../test/fixtures';

const downloadPhotosAsZipMock = vi.fn().mockResolvedValue({ downloaded: 4, failed: 0 });
vi.mock('../lib/download', () => ({
  downloadSinglePhoto: vi.fn().mockResolvedValue(undefined),
  downloadPhotosAsZip: (...args: unknown[]) => downloadPhotosAsZipMock(...args),
}));

describe('/qr Host QR Code Studio', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/qr');
  });

  it('renders printable wedding table card with editable live URL, headline, and print action', async () => {
    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {});
    const user = userEvent.setup();

    render(<App />);

    expect(screen.getByText(/Scan to share your photos with us!/i)).toBeInTheDocument();
    expect(screen.getByText(/26th & 27th December 2026/i)).toBeInTheDocument();

    const urlInput = screen.getByLabelText(/Live Album URL/i);
    await user.clear(urlInput);
    await user.type(urlInput, 'https://aanya-kabir.netlify.app');
    expect(screen.getByText('aanya-kabir.netlify.app')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Print Table Card/i }));
    expect(printSpy).toHaveBeenCalledTimes(1);

    expect(screen.getByRole('button', { name: /Download Printable PNG/i })).toBeInTheDocument();
  });
});

describe('/admin Host Dashboard', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/admin');
    downloadPhotosAsZipMock.mockClear();
  });

  it('rejects wrong PIN, unlocks with valid ADMIN_PIN, shows stats, downloads all ZIP, and moderates deletes', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/admin-verify')) {
        const { pin } = JSON.parse(String(init?.body));
        if (pin !== '2408') {
          return jsonResponse({ error: 'Incorrect admin PIN.', code: 'INVALID_PIN' }, 401);
        }
        return jsonResponse({
          ok: true,
          stats: {
            totalPhotos: 4,
            totalBytes: 9_600_000,
            uniqueGuests: 3,
            eventCounts: { Haldi: 1, Sangeet: 1, Ceremony: 1, Reception: 1, Candid: 0 },
            guestCounts: SAMPLE_GUESTS,
          },
        });
      }
      if (url.includes('/api/photo-delete')) {
        const body = JSON.parse(String(init?.body));
        return jsonResponse({ deletedIds: body.ids, notFoundIds: [], count: 1 });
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

    // Wrong PIN shows error
    await user.type(screen.getByPlaceholderText(/Enter Admin PIN/i), '0000');
    await user.click(screen.getByRole('button', { name: /Unlock Admin View/i }));
    await waitFor(() => {
      expect(screen.getByText(/Incorrect admin PIN/i)).toBeInTheDocument();
    });

    // Valid PIN unlocks dashboard
    const pinInput = screen.getByPlaceholderText(/Enter Admin PIN/i);
    await user.clear(pinInput);
    await user.type(pinInput, '2408');
    await user.click(screen.getByRole('button', { name: /Unlock Admin View/i }));

    await waitFor(() => {
      expect(screen.getByText(/Host Dashboard/i)).toBeInTheDocument();
      expect(screen.getByText('9.2 MB')).toBeInTheDocument();
    });

    // Download all wedding photos as ZIP
    await user.click(screen.getByRole('button', { name: /Download All \(4\)/i }));
    await waitFor(() => {
      expect(downloadPhotosAsZipMock).toHaveBeenCalledWith(
        expect.objectContaining({ zipName: 'all-wedding-photos.zip' })
      );
    });

    // Moderation delete sends x-admin-pin header
    const deleteButtons = screen.getAllByRole('button', { name: /Delete photo by/i });
    await user.click(deleteButtons[0]);
    await user.click(screen.getByRole('button', { name: 'Remove' }));

    await waitFor(() => {
      const delCall = fetchSpy.mock.calls.find(([u]) => String(u).includes('/api/photo-delete'));
      expect(delCall).toBeTruthy();
      expect((delCall![1]?.headers as Record<string, string>)['x-admin-pin']).toBe('2408');
      expect(JSON.parse(String(delCall![1]?.body)).ids).toEqual([PHOTO_ID_1]);
    });
  });
});

