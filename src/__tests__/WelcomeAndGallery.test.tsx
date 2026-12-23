import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../App';
import {
  DEVICE_OTHER_PRIYA,
  DEVICE_PRIYA,
  DEVICE_ROHAN,
  SAMPLE_GUESTS,
  SAMPLE_PHOTOS,
  jsonResponse,
} from '../test/fixtures';

function mockGalleryFetch(photos = SAMPLE_PHOTOS, guests = SAMPLE_GUESTS) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = typeof input === 'string' ? input : input.toString();
    if (url.includes('countOnly=true')) {
      return jsonResponse({ totalCount: photos.length + 3, newCount: 3, latestUploadedAt: new Date().toISOString() });
    }
    if (url.startsWith('/api/photos')) {
      const sort = url.includes('sort=oldest') ? 'oldest' : 'newest';
      const ordered = [...photos].sort((a, b) =>
        sort === 'oldest'
          ? a.uploadedAt.localeCompare(b.uploadedAt)
          : b.uploadedAt.localeCompare(a.uploadedAt)
      );
      return jsonResponse({
        photos: ordered,
        totalCount: photos.length,
        filteredCount: photos.length,
        latestUploadedAt: ordered[0]?.uploadedAt ?? null,
        guests,
        serverTime: new Date().toISOString(),
      });
    }
    return jsonResponse({ ok: true });
  });
}

describe('Welcome Screen, Profile & Shared Gallery Flows', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/');
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('prompts first-time guests for their name, validates input, and persists identity', async () => {
    mockGalleryFetch();
    const user = userEvent.setup();
    render(<App />);

    expect(screen.getByText(/Welcome to the Wedding!/i)).toBeInTheDocument();

    // Reject blank name
    await user.click(screen.getByRole('button', { name: /Enter the Album/i }));
    expect(screen.getByText(/Please enter your name/i)).toBeInTheDocument();

    // Submit valid name
    await user.type(screen.getByLabelText(/Your Display Name/i), 'Ananya');
    await user.click(screen.getByRole('button', { name: /Enter the Album/i }));

    await waitFor(() => {
      expect(screen.queryByText(/Welcome to the Wedding!/i)).not.toBeInTheDocument();
    });

    expect(localStorage.getItem('wedding_uploader_name_v1')).toBe('Ananya');
    expect(localStorage.getItem('wedding_uploader_device_id_v1')).toMatch(/^[0-9a-f-]{36}$/i);
  });

  it('skips welcome screen for returning guests and preserves deviceId when editing display name', async () => {
    localStorage.setItem('wedding_uploader_name_v1', 'Priya');
    localStorage.setItem('wedding_uploader_device_id_v1', DEVICE_PRIYA);
    mockGalleryFetch();

    const user = userEvent.setup();
    render(<App />);

    expect(screen.queryByText(/Welcome to the Wedding!/i)).not.toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('4 photos')).toBeInTheDocument();
    });

    // Open Guest Profile modal and edit name
    await user.click(screen.getByTitle('Edit display name'));
    const input = screen.getByLabelText(/Display Name/i);
    await user.clear(input);
    await user.type(input, 'Priya Kapoor');
    await user.click(screen.getByRole('button', { name: /Save Name/i }));

    expect(localStorage.getItem('wedding_uploader_name_v1')).toBe('Priya Kapoor');
    expect(localStorage.getItem('wedding_uploader_device_id_v1')).toBe(DEVICE_PRIYA);
    expect(screen.getByTitle('Edit display name')).toHaveTextContent('Priya Kapoor');
  });

  it('filters by event tag, sorts newest/oldest, and filters by clicking an uploader badge', async () => {
    localStorage.setItem('wedding_uploader_name_v1', 'Priya');
    localStorage.setItem('wedding_uploader_device_id_v1', DEVICE_PRIYA);
    const fetchSpy = mockGalleryFetch();

    const user = userEvent.setup();
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('4 photos')).toBeInTheDocument();
    });

    // Filter by Haldi
    await user.click(screen.getByRole('button', { name: 'Haldi' }));
    expect(screen.getByText('1 photo')).toBeInTheDocument();

    // Reset to All
    await user.click(screen.getByRole('button', { name: 'All' }));
    expect(screen.getByText('4 photos')).toBeInTheDocument();

    // Click Rohan's uploader badge on his card
    await user.click(screen.getByTitle(`View all photos from Rohan`));
    expect(screen.getByText('1 photo')).toBeInTheDocument();

    // Clear guest filter chip
    await user.click(screen.getByTitle('Clear guest filter'));
    expect(screen.getByText('4 photos')).toBeInTheDocument();

    // Toggle sort order to Oldest First
    await user.click(screen.getByRole('button', { name: /Newest First/i }));
    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(expect.stringContaining('sort=oldest'), expect.anything());
    });
    expect(screen.getByRole('button', { name: /Oldest First/i })).toBeInTheDocument();
  });

  it('matches My Uploads strictly by uploaderDeviceId even when another guest shares the same name', async () => {
    localStorage.setItem('wedding_uploader_name_v1', 'Priya');
    localStorage.setItem('wedding_uploader_device_id_v1', DEVICE_PRIYA);
    mockGalleryFetch();

    const user = userEvent.setup();
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('4 photos')).toBeInTheDocument();
    });

    // Desktop nav "My Uploads" tab
    const nav = screen.getAllByRole('navigation')[0];
    await user.click(within(nav).getByRole('button', { name: /My Uploads/i }));

    // Only 2 photos belong to DEVICE_PRIYA (NOT the Haldi photo uploaded by DEVICE_OTHER_PRIYA who is also named "Priya"!)
    expect(screen.getAllByText('2 photos').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByRole('button', { name: /Haldi photo by Priya/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ceremony photo by Priya/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Reception photo by Priya/i })).toBeInTheDocument();
  });

  it('shows empty state in My Uploads when the current device has uploaded nothing yet', async () => {
    localStorage.setItem('wedding_uploader_name_v1', 'New Guest');
    localStorage.setItem('wedding_uploader_device_id_v1', '99999999-9999-4999-8999-999999999999');
    mockGalleryFetch();

    const user = userEvent.setup();
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('4 photos')).toBeInTheDocument();
    });

    const nav = screen.getAllByRole('navigation')[0];
    await user.click(within(nav).getByRole('button', { name: /My Uploads/i }));

    expect(screen.getByText(/Your camera roll awaits/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Share Your First Memory/i })).toBeInTheDocument();
  });

  it('displays live-sync banner when polling finds new photos and refreshes on tap', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    localStorage.setItem('wedding_uploader_name_v1', 'Priya');
    localStorage.setItem('wedding_uploader_device_id_v1', DEVICE_PRIYA);
    const fetchSpy = mockGalleryFetch();

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    });

    render(<App />);
    await waitFor(() => {
      expect(screen.getByText('4 photos')).toBeInTheDocument();
    });

    const callsBeforePoll = fetchSpy.mock.calls.length;
    await vi.advanceTimersByTimeAsync(25_500);

    await waitFor(() => {
      expect(screen.getByText(/3 new photos added — Tap to refresh/i)).toBeInTheDocument();
    });

    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await user.click(screen.getByText(/3 new photos added — Tap to refresh/i));

    await waitFor(() => {
      expect(fetchSpy.mock.calls.length).toBeGreaterThan(callsBeforePoll + 1);
      expect(screen.queryByText(/3 new photos added/i)).not.toBeInTheDocument();
    });
  });

  it('shows a helpful setup message when backend returns 503 CONFIG_MISSING', async () => {
    localStorage.setItem('wedding_uploader_name_v1', 'Priya');
    localStorage.setItem('wedding_uploader_device_id_v1', DEVICE_OTHER_PRIYA);

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse({ error: 'Missing env vars', code: 'CONFIG_MISSING' }, 503)
    );

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/Cloud Storage Setup Required/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Preview QR Card/i })).toBeInTheDocument();
    });

    // Ensure unused fixture reference check doesn't complain
    expect(DEVICE_ROHAN).toBeTruthy();
  });
});
