import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ImagePlus,
  Loader2,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  EVENT_TAGS,
  type EventTag,
  type GuestIdentity,
  type Photo,
  type UploadQueueItem,
} from '../types';
import {
  fileFingerprint,
  loadUploadedFingerprints,
  rememberUploadedFingerprint,
} from '../lib/identity';
import { generateThumbnail, resolveImageMimeType } from '../lib/image';
import { requestUploadUrl, savePhotoMetadata, uploadBlobToSignedUrl } from '../lib/api';
import { formatFileSize } from '../lib/format';

interface UploadSheetProps {
  identity: GuestIdentity;
  existingOwnFingerprints: Set<string>;
  onClose: () => void;
  onPhotoUploaded: (photo: Photo) => void;
  onNotify: (message: string, tone?: 'default' | 'success' | 'error' | 'warning') => void;
}

const MAX_BYTES = 30 * 1024 * 1024;

export function UploadSheet({
  identity,
  existingOwnFingerprints,
  onClose,
  onPhotoUploaded,
  onNotify,
}: UploadSheetProps) {
  const [selectedTag, setSelectedTag] = useState<EventTag>('Candid');
  const [queue, setQueue] = useState<UploadQueueItem[]>([]);
  const [isUploading, setIsUploading] = useState(false);

  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const previewUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    const urls = previewUrlsRef.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  const addFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;

    const storedFingerprints = loadUploadedFingerprints();
    const currentFingerprints = new Set(queue.map((item) => item.fingerprint));
    const additions: UploadQueueItem[] = [];
    let duplicateCount = 0;

    for (const file of Array.from(fileList)) {
      if (!file.type.startsWith('image/') && !/\.(jpe?g|png|webp|heic|heif|avif|gif)$/i.test(file.name)) {
        onNotify(`Skipped "${file.name}" — only image files are supported.`, 'warning');
        continue;
      }
      if (file.size > MAX_BYTES) {
        onNotify(`"${file.name}" is larger than 30 MB and cannot be uploaded.`, 'warning');
        continue;
      }

      const fp = fileFingerprint(file);
      let isDuplicate = false;
      let duplicateReason: 'queue' | 'uploaded' | undefined;

      if (currentFingerprints.has(fp)) {
        isDuplicate = true;
        duplicateReason = 'queue';
        duplicateCount += 1;
      } else if (storedFingerprints.has(fp) || existingOwnFingerprints.has(fp)) {
        isDuplicate = true;
        duplicateReason = 'uploaded';
        duplicateCount += 1;
      }

      currentFingerprints.add(fp);
      const previewUrl = URL.createObjectURL(file);
      previewUrlsRef.current.push(previewUrl);

      additions.push({
        localId: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
        file,
        previewUrl,
        fingerprint: fp,
        status: isDuplicate ? 'queued' : 'queued',
        progress: 0,
        stageLabel: isDuplicate ? 'Duplicate detected' : 'Ready to upload',
        isDuplicate,
        duplicateReason,
        skipDuplicate: isDuplicate,
      });
    }

    if (additions.length > 0) {
      setQueue((prev) => [...prev, ...additions]);
    }
    if (duplicateCount > 0) {
      onNotify(
        `${duplicateCount} duplicate photo${duplicateCount > 1 ? 's' : ''} detected — skipped by default.`,
        'warning'
      );
    }

    // Allow re-selecting the same file later if desired
    if (galleryInputRef.current) galleryInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  };

  const updateItem = (localId: string, patch: Partial<UploadQueueItem>) => {
    setQueue((prev) => prev.map((item) => (item.localId === localId ? { ...item, ...patch } : item)));
  };

  const removeItem = (localId: string) => {
    setQueue((prev) => prev.filter((item) => item.localId !== localId));
  };

  const toggleSkipDuplicate = (localId: string) => {
    setQueue((prev) =>
      prev.map((item) => {
        if (item.localId !== localId) return item;
        const nextSkip = !item.skipDuplicate;
        return {
          ...item,
          skipDuplicate: nextSkip,
          stageLabel: nextSkip ? 'Skipped (duplicate)' : 'Ready to upload anyway',
        };
      })
    );
  };

  const uploadSingleItem = async (item: UploadQueueItem): Promise<boolean> => {
    try {
      const mimeType = resolveImageMimeType(item.file);

      // 1. Prepare lightweight WebP thumbnail
      updateItem(item.localId, {
        status: 'preparing',
        progress: 10,
        stageLabel: 'Optimizing preview…',
        error: undefined,
      });
      const thumb = await generateThumbnail(item.file);

      // 2. Request signed GCS upload URLs
      updateItem(item.localId, {
        status: 'signing',
        progress: 20,
        stageLabel: 'Securing upload link…',
      });
      const signed = await requestUploadUrl({
        fileName: item.file.name,
        mimeType,
        fileSize: item.file.size,
        uploaderName: identity.uploaderName,
        uploaderDeviceId: identity.uploaderDeviceId,
        eventTag: selectedTag,
        hasThumbnail: Boolean(thumb),
        thumbnailMimeType: thumb?.mimeType,
        thumbnailSize: thumb?.blob.size,
      });

      // 3. Upload thumbnail + original directly to GCS
      updateItem(item.localId, {
        status: 'uploading',
        progress: 25,
        stageLabel: 'Uploading photo…',
      });

      const thumbTask =
        thumb && signed.thumbnailUploadUrl && signed.thumbnailMimeType
          ? uploadBlobToSignedUrl({
              url: signed.thumbnailUploadUrl,
              blob: thumb.blob,
              contentType: signed.thumbnailMimeType,
              maxRetries: 2,
            }).catch(() => undefined) // Don't fail original upload if thumbnail hiccups
          : Promise.resolve();

      await Promise.all([
        uploadBlobToSignedUrl({
          url: signed.uploadUrl,
          blob: item.file,
          contentType: signed.mimeType,
          maxRetries: 2,
          onProgress: (pct) => {
            const mapped = 25 + Math.round(pct * 0.65); // 25..90
            updateItem(item.localId, {
              progress: mapped,
              stageLabel: `Uploading… ${pct}%`,
            });
          },
        }),
        thumbTask,
      ]);

      // 4. Persist metadata in Firestore
      updateItem(item.localId, {
        status: 'saving',
        progress: 94,
        stageLabel: 'Saving to album…',
      });

      const { photo } = await savePhotoMetadata({
        id: signed.id,
        fileName: signed.fileName,
        gcsPath: signed.gcsPath,
        thumbnailGcsPath: signed.thumbnailGcsPath,
        uploaderName: identity.uploaderName,
        uploaderDeviceId: identity.uploaderDeviceId,
        eventTag: selectedTag,
        fileSize: item.file.size,
        mimeType: signed.mimeType,
        width: thumb?.width,
        height: thumb?.height,
        fingerprint: item.fingerprint,
      });

      rememberUploadedFingerprint(item.fingerprint);
      updateItem(item.localId, {
        status: 'done',
        progress: 100,
        stageLabel: 'Uploaded',
        isDuplicate: false,
      });
      onPhotoUploaded(photo);
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upload failed. Please retry.';
      updateItem(item.localId, {
        status: 'error',
        stageLabel: 'Failed',
        error: msg,
      });
      return false;
    }
  };

  const handleStartUpload = async (onlyIds?: string[]) => {
    const targets = queue.filter((item) => {
      if (onlyIds && !onlyIds.includes(item.localId)) return false;
      if (item.status === 'done') return false;
      if (item.isDuplicate && item.skipDuplicate) return false;
      return item.status === 'queued' || item.status === 'error';
    });

    if (targets.length === 0) return;

    setIsUploading(true);
    let successCount = 0;
    let failureCount = 0;

    // Upload 2 photos concurrently to stay reliable on crowded venue Wi-Fi/4G
    let cursor = 0;
    const worker = async () => {
      while (cursor < targets.length) {
        const idx = cursor;
        cursor += 1;
        const ok = await uploadSingleItem(targets[idx]);
        if (ok) successCount += 1;
        else failureCount += 1;
      }
    };

    await Promise.all(Array.from({ length: Math.min(2, targets.length) }, () => worker()));
    setIsUploading(false);

    if (successCount > 0 && failureCount === 0) {
      onNotify(
        `Shared ${successCount} photo${successCount > 1 ? 's' : ''} to the album!`,
        'success'
      );
    } else if (successCount > 0 && failureCount > 0) {
      onNotify(
        `${successCount} uploaded, ${failureCount} failed — tap Retry on failed photos.`,
        'warning'
      );
    } else if (failureCount > 0) {
      onNotify('Upload failed. Check your connection and retry.', 'error');
    }
  };

  const readyCount = queue.filter(
    (item) => (item.status === 'queued' || item.status === 'error') && !(item.isDuplicate && item.skipDuplicate)
  ).length;
  const doneCount = queue.filter((item) => item.status === 'done').length;
  const failedCount = queue.filter((item) => item.status === 'error').length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-charcoal/50 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={() => {
        if (!isUploading) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-sheet-title"
    >
      <div
        className="safe-pb-bar flex max-h-[92svh] w-full max-w-xl animate-fade-up flex-col overflow-hidden rounded-t-3xl border border-sand bg-ivory shadow-editorial sm:max-h-[86vh] sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-sand px-5 py-4 sm:px-6">
          <div>
            <h2 id="upload-sheet-title" className="font-editorial text-2xl font-semibold text-charcoal">
              Share Your Memories
            </h2>
            <p className="text-xs text-taupe">
              Uploading originals at full quality as{' '}
              <span className="font-medium text-charcoal">{identity.uploaderName}</span>
            </p>
          </div>
          <button
            type="button"
            disabled={isUploading}
            onClick={onClose}
            aria-label="Close upload sheet"
            className="flex h-11 w-11 items-center justify-center rounded-full text-taupe transition hover:bg-cream hover:text-charcoal disabled:opacity-40"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
          {/* Picker Buttons */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={isUploading}
              onClick={() => galleryInputRef.current?.click()}
              className="flex min-h-[88px] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-champagne/60 bg-white px-4 py-4 text-center transition hover:border-champagne hover:bg-champagne-soft/30 disabled:opacity-50"
            >
              <ImagePlus className="h-6 w-6 text-champagne-dark" />
              <span className="text-sm font-medium text-charcoal">Choose Photos</span>
              <span className="text-[11px] text-taupe">Multiple allowed</span>
            </button>

            <button
              type="button"
              disabled={isUploading}
              onClick={() => cameraInputRef.current?.click()}
              className="flex min-h-[88px] flex-col items-center justify-center gap-2 rounded-2xl border border-sand bg-white px-4 py-4 text-center transition hover:border-champagne hover:bg-champagne-soft/30 disabled:opacity-50"
            >
              <Camera className="h-6 w-6 text-champagne-dark" />
              <span className="text-sm font-medium text-charcoal">Take Photo</span>
              <span className="text-[11px] text-taupe">Use phone camera</span>
            </button>
          </div>

          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => addFiles(e.target.files)}
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => addFiles(e.target.files)}
          />

          {/* Event Tag Selector */}
          <div>
            <p className="mb-2 text-xs font-medium uppercase tracking-[0.14em] text-taupe">
              Event / Moment (Optional)
            </p>
            <div className="flex flex-wrap gap-2">
              {EVENT_TAGS.map((tag) => {
                const active = selectedTag === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    disabled={isUploading}
                    onClick={() => setSelectedTag(tag)}
                    className={`min-h-[38px] rounded-full border px-4 text-xs font-medium transition ${
                      active
                        ? 'border-charcoal bg-charcoal text-ivory'
                        : 'border-sand bg-white text-taupe hover:border-champagne hover:text-charcoal'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Queue */}
          {queue.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs text-taupe">
                <span>
                  {queue.length} selected · {doneCount} uploaded
                </span>
                {!isUploading && failedCount > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      handleStartUpload(
                        queue.filter((i) => i.status === 'error').map((i) => i.localId)
                      )
                    }
                    className="inline-flex items-center gap-1 font-medium text-champagne-dark hover:underline"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Retry Failed
                  </button>
                )}
              </div>

              <div className="space-y-2">
                {queue.map((item) => (
                  <div
                    key={item.localId}
                    className="flex items-center gap-3 rounded-2xl border border-sand bg-white p-2.5"
                  >
                    <img
                      src={item.previewUrl}
                      alt={item.file.name}
                      className="h-14 w-14 shrink-0 rounded-xl object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-medium text-charcoal">
                          {item.file.name}
                        </p>
                        <span className="shrink-0 text-[11px] text-taupe">
                          {formatFileSize(item.file.size)}
                        </span>
                      </div>

                      {item.isDuplicate && item.status === 'queued' && (
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-champagne-dark">
                          <span className="inline-flex items-center gap-1">
                            <AlertTriangle className="h-3 w-3" />
                            {item.duplicateReason === 'uploaded'
                              ? 'Already uploaded earlier'
                              : 'Selected twice'}
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleSkipDuplicate(item.localId)}
                            className="font-semibold underline"
                          >
                            {item.skipDuplicate ? 'Upload anyway' : 'Skip'}
                          </button>
                        </div>
                      )}

                      {item.status === 'error' ? (
                        <p className="mt-1 text-xs text-roseclay">{item.error}</p>
                      ) : (
                        <p className="mt-0.5 text-[11px] text-taupe">{item.stageLabel}</p>
                      )}

                      {/* Progress Bar */}
                      {(item.status === 'preparing' ||
                        item.status === 'signing' ||
                        item.status === 'uploading' ||
                        item.status === 'saving' ||
                        item.status === 'done') && (
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-cream">
                          <div
                            className={`h-full rounded-full transition-all duration-200 ${
                              item.status === 'done' ? 'bg-sage' : 'bg-champagne'
                            }`}
                            style={{ width: `${item.progress}%` }}
                          />
                        </div>
                      )}
                    </div>

                    {/* Trailing Action */}
                    <div className="shrink-0">
                      {item.status === 'done' ? (
                        <CheckCircle2 className="h-5 w-5 text-sage" />
                      ) : item.status === 'error' ? (
                        <button
                          type="button"
                          disabled={isUploading}
                          onClick={() => handleStartUpload([item.localId])}
                          aria-label="Retry upload"
                          className="flex h-9 w-9 items-center justify-center rounded-full bg-cream text-champagne-dark hover:bg-champagne-soft"
                        >
                          <RefreshCw className="h-4 w-4" />
                        </button>
                      ) : isUploading && item.status !== 'queued' ? (
                        <Loader2 className="h-5 w-5 animate-spin text-champagne-dark" />
                      ) : (
                        <button
                          type="button"
                          disabled={isUploading}
                          onClick={() => removeItem(item.localId)}
                          aria-label="Remove photo"
                          className="flex h-9 w-9 items-center justify-center rounded-full text-taupe transition hover:bg-cream hover:text-roseclay"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer Action */}
        <div className="border-t border-sand bg-ivory px-5 py-3.5 sm:px-6">
          {readyCount > 0 ? (
            <button
              type="button"
              disabled={isUploading}
              onClick={() => handleStartUpload()}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-charcoal text-sm font-medium text-ivory shadow-soft transition hover:bg-charcoal/90 disabled:opacity-60"
            >
              {isUploading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-champagne" />
                  Uploading…
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4 text-champagne" />
                  Upload {readyCount} Photo{readyCount > 1 ? 's' : ''}
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              disabled={isUploading}
              onClick={onClose}
              className="flex h-12 w-full items-center justify-center rounded-2xl border border-sand bg-white text-sm font-medium text-charcoal transition hover:bg-cream"
            >
              {doneCount > 0 ? 'Done — View Gallery' : 'Close'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
