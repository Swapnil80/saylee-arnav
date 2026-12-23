import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import type { Photo } from '../types';
import { fetchDownloadUrl } from './api';

function makeUniqueFileName(raw: string, used: Set<string>): string {
  const clean = raw.replace(/[\\/:*?"<>|]/g, '_') || 'photo.jpg';
  if (!used.has(clean.toLowerCase())) {
    used.add(clean.toLowerCase());
    return clean;
  }
  const dot = clean.lastIndexOf('.');
  const stem = dot > 0 ? clean.slice(0, dot) : clean;
  const ext = dot > 0 ? clean.slice(dot) : '';
  let counter = 2;
  while (used.has(`${stem} (${counter})${ext}`.toLowerCase())) {
    counter += 1;
  }
  const next = `${stem} (${counter})${ext}`;
  used.add(next.toLowerCase());
  return next;
}

export async function downloadSinglePhoto(photo: Photo): Promise<void> {
  // Prefer a fresh signed attachment URL from the backend so the original saves directly
  try {
    const fresh = await fetchDownloadUrl(photo.id);
    const link = document.createElement('a');
    link.href = fresh.downloadUrl;
    link.download = fresh.fileName;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
    return;
  } catch {
    // Fallback to photo.downloadUrl
    const link = document.createElement('a');
    link.href = photo.downloadUrl || photo.fullUrl;
    link.download = photo.fileName;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
  }
}

export async function downloadPhotosAsZip(params: {
  photos: Photo[];
  zipName?: string;
  onProgress?: (completed: number, total: number) => void;
}): Promise<{ downloaded: number; failed: number }> {
  const { photos, zipName = 'wedding-photos.zip', onProgress } = params;
  const zip = new JSZip();
  const usedNames = new Set<string>();
  let completed = 0;
  let downloaded = 0;
  let failed = 0;

  const concurrency = 4;
  let cursor = 0;

  async function worker() {
    while (cursor < photos.length) {
      const idx = cursor;
      cursor += 1;
      const photo = photos[idx];
      try {
        const response = await fetch(photo.fullUrl);
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const blob = await response.blob();
        const uniqueName = makeUniqueFileName(photo.fileName, usedNames);
        zip.file(uniqueName, blob);
        downloaded += 1;
      } catch {
        // Retry once with fresh signed URL
        try {
          const fresh = await fetchDownloadUrl(photo.id);
          const response = await fetch(fresh.fullUrl);
          if (!response.ok) throw new Error('Retry failed');
          const blob = await response.blob();
          const uniqueName = makeUniqueFileName(fresh.fileName, usedNames);
          zip.file(uniqueName, blob);
          downloaded += 1;
        } catch {
          failed += 1;
        }
      } finally {
        completed += 1;
        onProgress?.(completed, photos.length);
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, photos.length) }, () => worker()));

  if (downloaded === 0) {
    throw new Error('Could not download the selected images. Please check CORS settings and try again.');
  }

  const content = await zip.generateAsync({ type: 'blob' });
  saveAs(content, zipName);
  return { downloaded, failed };
}

