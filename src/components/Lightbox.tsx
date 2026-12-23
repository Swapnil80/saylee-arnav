import { useEffect, useRef, useState, type TouchEvent } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Trash2,
  X,
} from 'lucide-react';
import type { Photo } from '../types';
import { formatExactTimestamp, formatFileSize } from '../lib/format';
import { downloadSinglePhoto } from '../lib/download';

interface LightboxProps {
  photos: Photo[];
  currentIndex: number;
  currentDeviceId: string;
  onClose: () => void;
  onNavigate: (nextIndex: number) => void;
  onRequestDelete: (photo: Photo) => void;
  onNotify: (message: string, tone?: 'default' | 'success' | 'error' | 'warning') => void;
}

const SWIPE_THRESHOLD_PX = 55;

export function Lightbox({
  photos,
  currentIndex,
  currentDeviceId,
  onClose,
  onNavigate,
  onRequestDelete,
  onNotify,
}: LightboxProps) {
  const photo = photos[currentIndex];
  const [imageLoaded, setImageLoaded] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const [dragOffsetX, setDragOffsetX] = useState(0);

  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex < photos.length - 1;
  const isOwned = photo ? photo.uploaderDeviceId === currentDeviceId : false;

  useEffect(() => {
    setImageLoaded(false);
    setDragOffsetX(0);
  }, [photo?.id]);

  useEffect(() => {
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      } else if (event.key === 'ArrowLeft' && currentIndex > 0) {
        onNavigate(currentIndex - 1);
      } else if (event.key === 'ArrowRight' && currentIndex < photos.length - 1) {
        onNavigate(currentIndex + 1);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [currentIndex, onClose, onNavigate, photos.length]);

  if (!photo) return null;

  // Preload adjacent images for instant swipe feel
  const prevPhoto = hasPrev ? photos[currentIndex - 1] : null;
  const nextPhoto = hasNext ? photos[currentIndex + 1] : null;

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };

  const handleTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    if (!touchStartRef.current || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - touchStartRef.current.x;
    const dy = e.touches[0].clientY - touchStartRef.current.y;
    if (Math.abs(dx) > Math.abs(dy)) {
      setDragOffsetX(Math.max(-90, Math.min(90, dx * 0.4)));
    }
  };

  const handleTouchEnd = (e: TouchEvent<HTMLDivElement>) => {
    if (!touchStartRef.current) return;
    const touch = e.changedTouches[0];
    const dx = touch.clientX - touchStartRef.current.x;
    const dy = touch.clientY - touchStartRef.current.y;
    touchStartRef.current = null;
    setDragOffsetX(0);

    if (Math.abs(dx) < SWIPE_THRESHOLD_PX || Math.abs(dx) < Math.abs(dy)) return;

    // Exact spec: swipe LEFT -> previous image, swipe RIGHT -> next image
    if (dx < -SWIPE_THRESHOLD_PX && hasPrev) {
      onNavigate(currentIndex - 1);
    } else if (dx > SWIPE_THRESHOLD_PX && hasNext) {
      onNavigate(currentIndex + 1);
    }
  };

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadSinglePhoto(photo);
      onNotify('Downloading full-resolution original…', 'success');
    } catch {
      onNotify('Could not start download. Please try again.', 'error');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex animate-fade-in flex-col bg-[#161514]/[0.96] text-ivory"
      role="dialog"
      aria-modal="true"
      aria-label={`Photo by ${photo.uploaderName}`}
    >
      {/* Hidden preloads */}
      <div className="hidden" aria-hidden="true">
        {prevPhoto && <img src={prevPhoto.fullUrl} alt="" />}
        {nextPhoto && <img src={nextPhoto.fullUrl} alt="" />}
      </div>

      {/* Top Bar */}
      <div className="safe-top flex items-center justify-between px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close viewer"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-ivory transition hover:bg-white/20"
          >
            <X className="h-5 w-5" />
          </button>
          <span className="text-xs font-medium tracking-widest text-ivory/75">
            {currentIndex + 1} / {photos.length}
          </span>
        </div>

        <button
          type="button"
          onClick={handleDownload}
          disabled={downloading}
          aria-label="Download original photo"
          title="Download full-resolution original"
          className="flex min-h-[44px] items-center gap-2 rounded-full bg-champagne px-4 text-xs font-semibold text-charcoal transition hover:bg-champagne/90 disabled:opacity-60 sm:text-sm"
        >
          {downloading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Download className="h-4 w-4" />
          )}
          <span className="hidden sm:inline">Download</span>
        </button>
      </div>

      {/* Image Stage */}
      <div
        className="relative flex flex-1 items-center justify-center overflow-hidden px-3 py-2 sm:px-16"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        {/* Previous Desktop Button */}
        <button
          type="button"
          onClick={() => hasPrev && onNavigate(currentIndex - 1)}
          disabled={!hasPrev}
          aria-label="Previous photo"
          className="absolute left-4 z-10 hidden h-12 w-12 items-center justify-center rounded-full bg-white/10 text-ivory backdrop-blur-sm transition hover:bg-white/20 disabled:opacity-20 md:flex"
        >
          <ChevronLeft className="h-6 w-6" />
        </button>

        <div
          className="relative flex max-h-full max-w-full items-center justify-center transition-transform duration-150 ease-out"
          style={{ transform: dragOffsetX ? `translateX(${dragOffsetX}px)` : undefined }}
        >
          {/* Low-res thumbnail placeholder while full-res loads */}
          {!imageLoaded && photo.thumbnailUrl && (
            <img
              src={photo.thumbnailUrl}
              alt=""
              className="max-h-[calc(100svh-11rem)] max-w-full rounded-xl object-contain opacity-65 blur-[2px]"
            />
          )}
          <img
            src={photo.fullUrl}
            alt={`${photo.eventTag} photo by ${photo.uploaderName}`}
            onLoad={() => setImageLoaded(true)}
            className={`max-h-[calc(100svh-11rem)] max-w-full rounded-xl object-contain shadow-2xl transition-opacity duration-200 ${
              imageLoaded ? 'opacity-100' : 'absolute inset-0 opacity-0'
            }`}
          />
          {!imageLoaded && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <Loader2 className="h-7 w-7 animate-spin text-champagne" />
            </div>
          )}
        </div>

        {/* Next Desktop Button */}
        <button
          type="button"
          onClick={() => hasNext && onNavigate(currentIndex + 1)}
          disabled={!hasNext}
          aria-label="Next photo"
          className="absolute right-4 z-10 hidden h-12 w-12 items-center justify-center rounded-full bg-white/10 text-ivory backdrop-blur-sm transition hover:bg-white/20 disabled:opacity-20 md:flex"
        >
          <ChevronRight className="h-6 w-6" />
        </button>
      </div>

      {/* Bottom Info Bar */}
      <div className="safe-bottom border-t border-white/10 bg-[#161514]/85 px-4 py-3.5 backdrop-blur-md sm:px-6">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="truncate text-sm font-semibold text-ivory sm:text-base">
                {photo.uploaderName}
              </span>
              <span className="rounded-full border border-champagne/50 bg-champagne/15 px-2.5 py-0.5 text-[11px] font-medium text-champagne">
                {photo.eventTag}
              </span>
            </div>
            <p className="mt-0.5 truncate text-xs text-ivory/65">
              {formatExactTimestamp(photo.uploadedAt)} · {formatFileSize(photo.fileSize)}
            </p>
          </div>

          {isOwned && (
            <button
              type="button"
              onClick={() => onRequestDelete(photo)}
              aria-label="Delete photo"
              className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-roseclay/60 bg-roseclay/20 px-3.5 text-xs font-medium text-ivory transition hover:bg-roseclay/80 sm:px-4 sm:text-sm"
            >
              <Trash2 className="h-4 w-4" />
              <span className="hidden sm:inline">Delete</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
