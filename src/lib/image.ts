import imageCompression from 'browser-image-compression';

export interface ProcessedThumbnail {
  blob: Blob;
  mimeType: 'image/webp' | 'image/jpeg';
  width?: number;
  height?: number;
}

export function resolveImageMimeType(file: File): string {
  const raw = file.type?.trim().toLowerCase();
  if (raw === 'image/jpg') return 'image/jpeg';
  if (raw && raw.startsWith('image/')) return raw;

  const ext = file.name.split('.').pop()?.toLowerCase();
  switch (ext) {
    case 'png':
      return 'image/png';
    case 'webp':
      return 'image/webp';
    case 'heic':
      return 'image/heic';
    case 'heif':
      return 'image/heif';
    case 'avif':
      return 'image/avif';
    case 'gif':
      return 'image/gif';
    default:
      return 'image/jpeg';
  }
}

function readDimensionsFromFile(file: Blob): Promise<{ width?: number; height?: number }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const dims = { width: img.naturalWidth || undefined, height: img.naturalHeight || undefined };
      URL.revokeObjectURL(url);
      resolve(dims);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({});
    };
    img.src = url;
  });
}

function supportsWebpCanvas(): boolean {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    return canvas.toDataURL('image/webp').startsWith('data:image/webp');
  } catch {
    return false;
  }
}

/**
 * Generates a lightweight WebP (~520px max edge) thumbnail for fast mobile gallery scrolling.
 * Never mutates the original `File`, which is uploaded full-resolution.
 */
export async function generateThumbnail(file: File): Promise<ProcessedThumbnail | null> {
  const mime = resolveImageMimeType(file);
  // HEIC/HEIF cannot always be decoded in non-Safari browsers; skip thumb gracefully so server falls back to original.
  const canTryCompression = !mime.includes('svg');
  if (!canTryCompression) return null;

  const targetMime: 'image/webp' | 'image/jpeg' = supportsWebpCanvas() ? 'image/webp' : 'image/jpeg';

  try {
    const compressed = await imageCompression(file, {
      maxWidthOrHeight: 560,
      maxSizeMB: 0.18,
      initialQuality: 0.78,
      fileType: targetMime,
      useWebWorker: true,
    });

    const dims = await readDimensionsFromFile(file);
    return {
      blob: compressed,
      mimeType: compressed.type === 'image/webp' ? 'image/webp' : 'image/jpeg',
      width: dims.width,
      height: dims.height,
    };
  } catch {
    // Fallback: try direct canvas resize if Web Worker failed (e.g., older mobile Safari)
    try {
      const url = URL.createObjectURL(file);
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = url;
      });
      URL.revokeObjectURL(url);

      const maxEdge = 560;
      const ratio = Math.min(1, maxEdge / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      const w = Math.max(1, Math.round(img.naturalWidth * ratio));
      const h = Math.max(1, Math.round(img.naturalHeight * ratio));

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(img, 0, 0, w, h);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, targetMime, 0.78)
      );
      if (!blob) return null;

      return {
        blob,
        mimeType: targetMime,
        width: img.naturalWidth,
        height: img.naturalHeight,
      };
    } catch {
      return null;
    }
  }
}

