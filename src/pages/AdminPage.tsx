import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Download,
  HardDrive,
  Images,
  Loader2,
  Lock,
  LogOut,
  RefreshCw,
  Trash2,
  Users,
} from 'lucide-react';
import { deletePhotos, listPhotos, verifyAdmin } from '../lib/api';
import { downloadPhotosAsZip } from '../lib/download';
import { formatExactTimestamp, formatFileSize } from '../lib/format';
import { getSavedAdminPin, saveAdminPin } from '../lib/identity';
import { EVENT_TAGS, type AdminStats, type Photo } from '../types';
import { ConfirmModal } from '../components/ConfirmModal';

interface AdminPageProps {
  onBack: () => void;
  onNotify: (message: string, tone?: 'default' | 'success' | 'error' | 'warning') => void;
}

export function AdminPage({ onBack, onNotify }: AdminPageProps) {
  const [pinInput, setPinInput] = useState('');
  const [verifiedPin, setVerifiedPin] = useState<string | null>(null);
  const [authError, setAuthError] = useState('');
  const [checking, setChecking] = useState(false);

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [loadingPhotos, setLoadingPhotos] = useState(false);
  const [zipping, setZipping] = useState(false);
  const [zipLabel, setZipLabel] = useState('');
  const [pendingDelete, setPendingDelete] = useState<Photo | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadAdminData = async (pin: string) => {
    setChecking(true);
    setAuthError('');
    try {
      const res = await verifyAdmin(pin);
      setStats(res.stats);
      setVerifiedPin(pin);
      saveAdminPin(pin);

      setLoadingPhotos(true);
      const list = await listPhotos({ sort: 'newest', limit: 500 });
      setPhotos(list.photos);
    } catch (err) {
      saveAdminPin(null);
      setVerifiedPin(null);
      const message = err instanceof Error ? err.message : 'Unable to verify PIN.';
      setAuthError(message);
    } finally {
      setChecking(false);
      setLoadingPhotos(false);
    }
  };

  useEffect(() => {
    const saved = getSavedAdminPin();
    if (saved) {
      void loadAdminData(saved);
    }
  }, []);

  const handleUnlock = (e: FormEvent) => {
    e.preventDefault();
    if (!pinInput.trim()) {
      setAuthError('Please enter your admin PIN.');
      return;
    }
    void loadAdminData(pinInput.trim());
  };

  const handleSignOut = () => {
    saveAdminPin(null);
    setVerifiedPin(null);
    setStats(null);
    setPhotos([]);
    setPinInput('');
  };

  const handleDownloadAll = async () => {
    if (photos.length === 0) return;
    setZipping(true);
    setZipLabel(`0/${photos.length}`);
    try {
      const result = await downloadPhotosAsZip({
        photos,
        zipName: 'all-wedding-photos.zip',
        onProgress: (done, total) => setZipLabel(`${done}/${total}`),
      });
      if (result.failed > 0) {
        onNotify(`Downloaded ${result.downloaded} photos (${result.failed} failed).`, 'warning');
      } else {
        onNotify(`Downloaded all ${result.downloaded} wedding photos!`, 'success');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'ZIP download failed.', 'error');
    } finally {
      setZipping(false);
      setZipLabel('');
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete || !verifiedPin) return;
    setDeleting(true);
    try {
      await deletePhotos({ ids: [pendingDelete.id], adminPin: verifiedPin });
      setPhotos((prev) => prev.filter((p) => p.id !== pendingDelete.id));
      setStats((prev) =>
        prev
          ? {
              ...prev,
              totalPhotos: Math.max(0, prev.totalPhotos - 1),
              totalBytes: Math.max(0, prev.totalBytes - pendingDelete.fileSize),
            }
          : prev
      );
      onNotify('Photo removed from the album.', 'success');
      setPendingDelete(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="safe-top safe-bottom min-h-[100svh] bg-ivory px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <div className="mb-6 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-sand bg-white px-4 text-sm font-medium text-charcoal transition hover:border-champagne"
          >
            <ArrowLeft className="h-4 w-4 text-champagne-dark" />
            Back to Gallery
          </button>

          {verifiedPin && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void loadAdminData(verifiedPin)}
                className="flex h-10 w-10 items-center justify-center rounded-full border border-sand bg-white text-charcoal transition hover:border-champagne"
                aria-label="Refresh admin dashboard"
              >
                <RefreshCw className={`h-4 w-4 ${loadingPhotos ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-sand bg-white px-3.5 text-xs font-medium text-charcoal transition hover:border-champagne"
              >
                <LogOut className="h-3.5 w-3.5" />
                Lock
              </button>
            </div>
          )}
        </div>

        {!verifiedPin ? (
          <div className="mx-auto mt-14 max-w-sm rounded-3xl border border-sand bg-white p-8 text-center shadow-editorial">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-champagne/40 bg-ivory">
              <Lock className="h-6 w-6 text-champagne-dark" />
            </div>
            <h1 className="font-editorial text-3xl font-semibold text-charcoal">Host Admin</h1>
            <p className="mt-2 text-xs leading-relaxed text-taupe">
              Enter your server-configured <code className="rounded bg-cream px-1">ADMIN_PIN</code>{' '}
              to download the complete wedding archive or moderate uploads.
            </p>

            <form onSubmit={handleUnlock} className="mt-6 space-y-3">
              <input
                type="password"
                inputMode="numeric"
                autoComplete="current-password"
                placeholder="Enter Admin PIN"
                value={pinInput}
                onChange={(e) => {
                  setPinInput(e.target.value);
                  if (authError) setAuthError('');
                }}
                className="h-12 w-full rounded-2xl border border-sand bg-ivory px-4 text-center text-lg tracking-[0.28em] text-charcoal focus:border-champagne focus:outline-none focus:ring-2 focus:ring-champagne/25"
              />
              {authError && <p className="text-xs text-roseclay">{authError}</p>}
              <button
                type="submit"
                disabled={checking}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-charcoal text-sm font-medium text-ivory transition hover:bg-charcoal/90 disabled:opacity-60"
              >
                {checking && <Loader2 className="h-4 w-4 animate-spin text-champagne" />}
                Unlock Admin View
              </button>
            </form>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex flex-col gap-4 rounded-3xl border border-sand bg-white p-6 shadow-soft sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h1 className="font-editorial text-3xl font-semibold text-charcoal">
                  Host Dashboard
                </h1>
                <p className="text-xs text-taupe">
                  Download every original photo in one ZIP or moderate uploaded memories.
                </p>
              </div>
              <button
                type="button"
                disabled={zipping || photos.length === 0}
                onClick={handleDownloadAll}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl bg-charcoal px-5 text-sm font-medium text-ivory shadow-soft transition hover:bg-charcoal/90 disabled:opacity-50"
              >
                {zipping ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin text-champagne" />
                    Bundling {zipLabel}…
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4 text-champagne" />
                    Download All ({photos.length})
                  </>
                )}
              </button>
            </div>

            {stats && (
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="rounded-3xl border border-sand bg-white p-5 shadow-soft">
                  <div className="flex items-center gap-2 text-xs uppercase tracking-[0.14em] text-taupe">
                    <Images className="h-4 w-4 text-champagne-dark" />
                    Total Photos
                  </div>
                  <p className="mt-2 font-editorial text-4xl font-semibold text-charcoal">
                    {stats.totalPhotos}
                  </p>
                </div>
                <div className="rounded-3xl border border-sand bg-white p-5 shadow-soft">
                  <div className="flex items-center gap-2 text-xs uppercase tracking-[0.14em] text-taupe">
                    <Users className="h-4 w-4 text-champagne-dark" />
                    Contributing Guests
                  </div>
                  <p className="mt-2 font-editorial text-4xl font-semibold text-charcoal">
                    {stats.uniqueGuests}
                  </p>
                </div>
                <div className="rounded-3xl border border-sand bg-white p-5 shadow-soft">
                  <div className="flex items-center gap-2 text-xs uppercase tracking-[0.14em] text-taupe">
                    <HardDrive className="h-4 w-4 text-champagne-dark" />
                    Total Storage
                  </div>
                  <p className="mt-2 font-editorial text-4xl font-semibold text-charcoal">
                    {formatFileSize(stats.totalBytes)}
                  </p>
                </div>
              </div>
            )}

            {stats && (
              <div className="rounded-3xl border border-sand bg-white p-5 shadow-soft">
                <h2 className="mb-3 font-editorial text-xl font-semibold text-charcoal">
                  By Event
                </h2>
                <div className="flex flex-wrap gap-2">
                  {EVENT_TAGS.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full border border-sand bg-ivory px-3.5 py-1.5 text-xs font-medium text-charcoal"
                    >
                      {tag}: <strong>{stats.eventCounts[tag] ?? 0}</strong>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Moderation Grid */}
            <div className="rounded-3xl border border-sand bg-white p-5 shadow-soft">
              <h2 className="mb-4 font-editorial text-2xl font-semibold text-charcoal">
                Moderation Gallery
              </h2>
              {loadingPhotos ? (
                <div className="flex items-center justify-center py-12 text-taupe">
                  <Loader2 className="h-6 w-6 animate-spin text-champagne-dark" />
                </div>
              ) : photos.length === 0 ? (
                <p className="py-10 text-center text-sm text-taupe">No photos uploaded yet.</p>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                  {photos.map((photo) => (
                    <div
                      key={photo.id}
                      className="overflow-hidden rounded-2xl border border-sand bg-ivory"
                    >
                      <div className="relative aspect-square bg-cream">
                        <img
                          src={photo.thumbnailUrl || photo.fullUrl}
                          alt={photo.fileName}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => setPendingDelete(photo)}
                          aria-label={`Delete photo by ${photo.uploaderName}`}
                          className="absolute top-2 right-2 flex h-8 w-8 items-center justify-center rounded-full bg-charcoal/75 text-white transition hover:bg-roseclay"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="p-2.5">
                        <p className="truncate text-xs font-semibold text-charcoal">
                          {photo.uploaderName}
                        </p>
                        <p className="truncate text-[10px] text-taupe">
                          {photo.eventTag} · {formatExactTimestamp(photo.uploadedAt)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {pendingDelete && (
        <ConfirmModal
          title="Remove this photo?"
          description={`Permanently delete ${pendingDelete.uploaderName}'s photo (${pendingDelete.fileName}) from cloud storage?`}
          confirmLabel="Remove"
          loading={deleting}
          onConfirm={handleConfirmDelete}
          onCancel={() => setPendingDelete(null)}
        />
      )}
    </div>
  );
}

