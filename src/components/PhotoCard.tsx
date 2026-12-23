import { useRef, useState, type PointerEvent } from 'react';
import { Check } from 'lucide-react';
import type { Photo } from '../types';

interface PhotoCardProps {
  photo: Photo;
  isOwned: boolean;
  selectMode: boolean;
  selected: boolean;
  onOpen: (photo: Photo) => void;
  onToggleSelect: (photoId: string) => void;
  onLongPressSelect: (photoId: string) => void;
  onFilterByGuest?: (deviceId: string) => void;
}

const LONG_PRESS_MS = 500;
const MOVE_CANCEL_PX = 10;

export function PhotoCard({
  photo,
  isOwned,
  selectMode,
  selected,
  onOpen,
  onToggleSelect,
  onLongPressSelect,
  onFilterByGuest,
}: PhotoCardProps) {
  const [loaded, setLoaded] = useState(false);
  const [errored, setErrored] = useState(false);
  const [useFallbackSrc, setUseFallbackSrc] = useState(false);

  const timerRef = useRef<number | null>(null);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);
  const longPressFiredRef = useRef(false);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    longPressFiredRef.current = false;
    startPosRef.current = { x: event.clientX, y: event.clientY };

    clearTimer();
    timerRef.current = window.setTimeout(() => {
      longPressFiredRef.current = true;
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(40);
        } catch {
          // Ignore unsupported vibrate
        }
      }
      onLongPressSelect(photo.id);
    }, LONG_PRESS_MS);
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!startPosRef.current) return;
    const dx = Math.abs(event.clientX - startPosRef.current.x);
    const dy = Math.abs(event.clientY - startPosRef.current.y);
    if (dx > MOVE_CANCEL_PX || dy > MOVE_CANCEL_PX) {
      clearTimer();
      startPosRef.current = null;
    }
  };

  const handlePointerEnd = () => {
    clearTimer();
    startPosRef.current = null;
  };

  const handleClick = () => {
    if (longPressFiredRef.current) {
      longPressFiredRef.current = false;
      return;
    }
    if (selectMode) {
      onToggleSelect(photo.id);
    } else {
      onOpen(photo);
    }
  };

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`${photo.eventTag} photo by ${photo.uploaderName}${selected ? ', selected' : ''}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onPointerLeave={handlePointerEnd}
      onContextMenu={(e) => {
        if (selectMode || longPressFiredRef.current) {
          e.preventDefault();
        }
      }}
      onClick={handleClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleClick();
        }
      }}
      className={`touch-callout-none group relative aspect-[4/5] cursor-pointer overflow-hidden rounded-2xl border bg-cream transition duration-200 focus:outline-none focus:ring-2 focus:ring-champagne ${
        selected
          ? 'scale-[0.97] border-champagne ring-2 ring-champagne/60'
          : 'border-sand/70 hover:border-champagne/60 hover:shadow-editorial'
      }`}
    >
      {/* Skeleton loader */}
      {!loaded && !errored && <div className="skeleton-shimmer absolute inset-0" />}

      {errored ? (
        <div className="flex h-full w-full flex-col items-center justify-center p-4 text-center text-xs text-taupe">
          <span>Preview unavailable</span>
          <span className="mt-1 truncate text-[10px] opacity-70">{photo.fileName}</span>
        </div>
      ) : (
        <img
          src={useFallbackSrc ? photo.fullUrl : photo.thumbnailUrl || photo.fullUrl}
          alt={`${photo.eventTag} moment shared by ${photo.uploaderName}`}
          loading="lazy"
          decoding="async"
          draggable={false}
          onLoad={() => setLoaded(true)}
          onError={() => {
            if (!useFallbackSrc && photo.fullUrl && photo.thumbnailUrl && photo.thumbnailUrl !== photo.fullUrl) {
              setUseFallbackSrc(true);
            } else {
              setErrored(true);
            }
          }}
          className={`h-full w-full object-cover transition duration-500 ${
            loaded ? 'opacity-100' : 'opacity-0'
          } ${selectMode && selected ? 'brightness-90' : 'group-hover:scale-[1.03]'}`}
        />
      )}

      {/* Soft bottom vignette for badge legibility */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-charcoal/55 via-charcoal/15 to-transparent"
      />

      {/* Selection Checkmark Overlay */}
      {selectMode && (
        <div
          className={`absolute top-2.5 right-2.5 flex h-7 w-7 items-center justify-center rounded-full border-2 transition ${
            selected
              ? 'border-champagne bg-champagne text-white shadow-md'
              : 'border-white/90 bg-charcoal/35 text-transparent backdrop-blur-sm'
          }`}
        >
          <Check className="h-4 w-4 stroke-[2.5]" />
        </div>
      )}

      {/* Subtle subtle ownership indicator dot when selecting */}
      {selectMode && isOwned && (
        <span className="absolute top-2.5 left-2.5 rounded-full bg-charcoal/70 px-2 py-0.5 text-[10px] font-medium text-ivory backdrop-blur-sm">
          Yours
        </span>
      )}

      {/* Uploader Pill Badge at bottom-left */}
      <button
        type="button"
        onClick={(e) => {
          if (selectMode || !onFilterByGuest) return;
          e.stopPropagation();
          onFilterByGuest(photo.uploaderDeviceId);
        }}
        title={
          selectMode ? photo.uploaderName : `View all photos from ${photo.uploaderName}`
        }
        className="absolute bottom-2.5 left-2.5 max-w-[calc(100%-20px)] truncate rounded-full bg-charcoal/55 px-2.5 py-1 text-[11px] font-medium tracking-wide text-white backdrop-blur-md transition hover:bg-charcoal/75"
      >
        {photo.uploaderName}
      </button>
    </div>
  );
}
