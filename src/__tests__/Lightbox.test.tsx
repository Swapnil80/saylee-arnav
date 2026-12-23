import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Lightbox } from '../components/Lightbox';
import {
  DEVICE_OTHER_PRIYA,
  DEVICE_PRIYA,
  SAMPLE_PHOTOS,
} from '../test/fixtures';

const downloadSinglePhotoMock = vi.fn().mockResolvedValue(undefined);
vi.mock('../lib/download', () => ({
  downloadSinglePhoto: (...args: unknown[]) => downloadSinglePhotoMock(...args),
}));

describe('Lightbox Viewer', () => {
  it('supports touch swipe LEFT -> previous image and swipe RIGHT -> next image', () => {
    const onNavigate = vi.fn();
    render(
      <Lightbox
        photos={SAMPLE_PHOTOS}
        currentIndex={1}
        currentDeviceId={DEVICE_PRIYA}
        onClose={vi.fn()}
        onNavigate={onNavigate}
        onRequestDelete={vi.fn()}
        onNotify={vi.fn()}
      />
    );

    const dialog = screen.getByRole('dialog');
    const stage = dialog.querySelector('.flex-1')!;

    // Swipe LEFT (deltaX = -100) -> PREVIOUS (index 0)
    fireEvent.touchStart(stage, { touches: [{ clientX: 220, clientY: 300 }] });
    fireEvent.touchEnd(stage, { changedTouches: [{ clientX: 120, clientY: 300 }] });
    expect(onNavigate).toHaveBeenCalledWith(0);

    onNavigate.mockClear();

    // Swipe RIGHT (deltaX = +100) -> NEXT (index 2)
    fireEvent.touchStart(stage, { touches: [{ clientX: 120, clientY: 300 }] });
    fireEvent.touchEnd(stage, { changedTouches: [{ clientX: 220, clientY: 300 }] });
    expect(onNavigate).toHaveBeenCalledWith(2);
  });

  it('supports desktop keyboard navigation (ArrowLeft, ArrowRight, Escape)', () => {
    const onNavigate = vi.fn();
    const onClose = vi.fn();
    render(
      <Lightbox
        photos={SAMPLE_PHOTOS}
        currentIndex={1}
        currentDeviceId={DEVICE_PRIYA}
        onClose={onClose}
        onNavigate={onNavigate}
        onRequestDelete={vi.fn()}
        onNotify={vi.fn()}
      />
    );

    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(onNavigate).toHaveBeenCalledWith(0);

    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(onNavigate).toHaveBeenCalledWith(2);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('shows Delete button ONLY for the owner (strict deviceId match, not display name)', () => {
    const { rerender } = render(
      <Lightbox
        photos={SAMPLE_PHOTOS}
        currentIndex={0} // Owned by DEVICE_PRIYA
        currentDeviceId={DEVICE_PRIYA}
        onClose={vi.fn()}
        onNavigate={vi.fn()}
        onRequestDelete={vi.fn()}
        onNotify={vi.fn()}
      />
    );
    expect(screen.getByRole('button', { name: /Delete photo/i })).toBeInTheDocument();

    // Switch to index 1 (ALSO named "Priya", but owned by DEVICE_OTHER_PRIYA!)
    rerender(
      <Lightbox
        photos={SAMPLE_PHOTOS}
        currentIndex={1}
        currentDeviceId={DEVICE_PRIYA}
        onClose={vi.fn()}
        onNavigate={vi.fn()}
        onRequestDelete={vi.fn()}
        onNotify={vi.fn()}
      />
    );
    expect(screen.queryByRole('button', { name: /Delete photo/i })).not.toBeInTheDocument();

    // Now view as DEVICE_OTHER_PRIYA -> Delete appears
    rerender(
      <Lightbox
        photos={SAMPLE_PHOTOS}
        currentIndex={1}
        currentDeviceId={DEVICE_OTHER_PRIYA}
        onClose={vi.fn()}
        onNavigate={vi.fn()}
        onRequestDelete={vi.fn()}
        onNotify={vi.fn()}
      />
    );
    expect(screen.getByRole('button', { name: /Delete photo/i })).toBeInTheDocument();
  });

  it('downloads the full-resolution original when clicking the top-right Download button', async () => {
    downloadSinglePhotoMock.mockClear();
    const user = userEvent.setup();
    const onNotify = vi.fn();
    render(
      <Lightbox
        photos={SAMPLE_PHOTOS}
        currentIndex={0}
        currentDeviceId={DEVICE_PRIYA}
        onClose={vi.fn()}
        onNavigate={vi.fn()}
        onRequestDelete={vi.fn()}
        onNotify={onNotify}
      />
    );

    await user.click(screen.getByRole('button', { name: /Download original photo/i }));
    expect(downloadSinglePhotoMock).toHaveBeenCalledWith(SAMPLE_PHOTOS[0]);
    expect(onNotify).toHaveBeenCalledWith(expect.stringMatching(/Downloading/i), 'success');
  });
});

