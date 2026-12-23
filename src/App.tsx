import { useCallback, useEffect, useMemo, useRef, useState, type TouchEvent } from 'react';
import {
  Camera,
  CloudOff,
  Images,
  RefreshCw,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  ApiError,
  checkNewPhotosCount,
  deletePhotos,
  listPhotos,
} from './lib/api';
import { downloadPhotosAsZip, downloadSinglePhoto } from './lib/download';
import { loadGuestIdentity, saveGuestName } from './lib/identity';
import {
  type EventFilter,
  type GalleryTab,
  type GuestIdentity,
  type GuestSummary,
  type Photo,
  type SortOrder,
  type ToastMessage,
} from './types';
import { WelcomeScreen } from './components/WelcomeScreen';
import { Header } from './components/Header';
import { BottomNav } from './components/BottomNav';
import { FilterBar } from './components/FilterBar';
import { PhotoCard } from './components/PhotoCard';
import { UploadSheet } from './components/UploadSheet';
import { SelectionBar } from './components/SelectionBar';
import { Lightbox } from './components/Lightbox';
import { EditNameModal } from './components/EditNameModal';
import { ConfirmModal } from './components/ConfirmModal';
import { ToastStack } from './components/ToastStack';
import { QrPage } from './pages/QrPage';
import { AdminPage } from './pages/AdminPage';

const POLL_INTERVAL_MS = 25_000;

function readPathname(): string {
  if (typeof window === 'undefined') return '/';
  const raw = window.location.pathname.replace(/\/+$/, '');
  return raw || '/';
}

export function App() {
  const [route, setRoute] = useState<string>(() => readPathname());
  const [identity, setIdentity] = useState<GuestIdentity | null>(() => loadGuestIdentity());

  // Navigation & Filters
  const [activeTab, setActiveTab] = useState<GalleryTab>('all');
  const [eventFilter, setEventFilter] = useState<EventFilter>('All');
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest');
  const [guestFilterDeviceId, setGuestFilterDeviceId] = useState<string | null>(null);

  // Gallery data
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [guests, setGuests] = useState<GuestSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<{ message: string; isConfigMissing?: boolean } | null>(
    null
  );
  const [latestUploadedAt, setLatestUploadedAt] = useState<string | null>(null);
  const [newPhotosCount, setNewPhotosCount] = useState(0);

  // Modals & viewers
  const [uploadOpen, setUploadOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  // Multi-select
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isDownloadingZip, setIsDownloadingZip] = useState(false);
  const [downloadProgressLabel, setDownloadProgressLabel] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);

  // Delete confirmation
  const [confirmDelete, setConfirmDelete] = useState<{
    ids: string[];
    skippedOtherCount: number;
    title: string;
    description: string;
  } | null>(null);

  // Pull-to-refresh tracking
  const pullStartYRef = useRef<number | null>(null);
  const [pullDistance, setPullDistance] = useState(0);

  // Toasts
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const notify = useCallback(
    (message: string, tone: ToastMessage['tone'] = 'default') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // History navigation
  const navigate = useCallback((path: string) => {
    const clean = path.replace(/\/+$/, '') || '/';
    if (window.location.pathname !== clean) {
      window.history.pushState({}, '', clean);
    }
    setRoute(clean);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPopState = () => setRoute(readPathname());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Fetch photos from Netlify Functions
  const loadGallery = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (opts?.silent) setRefreshing(true);
      else setLoading(true);
      setLoadError(null);

      try {
        const res = await listPhotos({ sort: sortOrder, limit: 400 });
        setPhotos(res.photos);
        setGuests(res.guests);
        setLatestUploadedAt(res.latestUploadedAt);
        setNewPhotosCount(0);
      } catch (err) {
        if (err instanceof ApiError && err.code === 'CONFIG_MISSING') {
          setLoadError({
            message:
              'Google Cloud credentials are not configured yet. Add GCP_PROJECT_ID, GCP_CLIENT_EMAIL, GCP_PRIVATE_KEY, and GCS_BUCKET_NAME in your environment variables.',
            isConfigMissing: true,
          });
        } else {
          setLoadError({
            message: err instanceof Error ? err.message : 'Could not load photos right now.',
          });
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [sortOrder]
  );

  // Initial load & reload when sort order changes (only on gallery route)
  useEffect(() => {
    if (route === '/' && identity) {
      void loadGallery();
    }
  }, [route, identity, loadGallery]);

  // Live Sync: poll for new uploads every 25s while tab is visible
  useEffect(() => {
    if (route !== '/' || !identity || loadError?.isConfigMissing) return;

    const timer = window.setInterval(async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const baseline = latestUploadedAt ?? '1970-01-01T00:00:00.000Z';
        const res = await checkNewPhotosCount(baseline);
        if (res.newCount > 0) {
          setNewPhotosCount(res.newCount);
        }
      } catch {
        // Ignore transient polling failures
      }
    }, POLL_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [route, identity, latestUploadedAt, loadError?.isConfigMissing]);

  // Derived collections
  const myPhotos = useMemo(
    () =>
      identity
        ? photos.filter((photo) => photo.uploaderDeviceId === identity.uploaderDeviceId)
        : [],
    [photos, identity]
  );

  const existingOwnFingerprints = useMemo(() => {
    const set = new Set<string>();
    for (const p of myPhotos) {
      if (p.fingerprint) set.add(p.fingerprint);
    }
    return set;
  }, [myPhotos]);

  const visiblePhotos = useMemo(() => {
    let list = activeTab === 'mine' ? myPhotos : photos;
    if (eventFilter !== 'All') {
      list = list.filter((p) => p.eventTag === eventFilter);
    }
    if (activeTab === 'all' && guestFilterDeviceId) {
      list = list.filter((p) => p.uploaderDeviceId === guestFilterDeviceId);
    }
    return list;
  }, [activeTab, myPhotos, photos, eventFilter, guestFilterDeviceId]);

  const selectedPhotos = useMemo(
    () => visiblePhotos.filter((p) => selectedIds.has(p.id)),
    [visiblePhotos, selectedIds]
  );

  const ownedSelectedPhotos = useMemo(
    () =>
      identity
        ? selectedPhotos.filter((p) => p.uploaderDeviceId === identity.uploaderDeviceId)
        : [],
    [selectedPhotos, identity]
  );

  const otherSelectedCount = selectedPhotos.length - ownedSelectedPhotos.length;

  // Exit select mode when switching tabs
  const handleTabChange = (tab: GalleryTab) => {
    setActiveTab(tab);
    setSelectMode(false);
    setSelectedIds(new Set());
    if (tab === 'mine') {
      setGuestFilterDeviceId(null);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleSelectMode = () => {
    setSelectMode((prev) => {
      if (prev) setSelectedIds(new Set());
      return !prev;
    });
  };

  const handleToggleSelectId = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleLongPressSelect = (id: string) => {
    setSelectMode(true);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  };

  const handleSelectAll = () => {
    if (selectedIds.size >= visiblePhotos.length && visiblePhotos.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(visiblePhotos.map((p) => p.id)));
    }
  };

  const handleCancelSelect = () => {
    setSelectMode(false);
    setSelectedIds(new Set());
  };

  const handleDownloadSelected = async () => {
    if (selectedPhotos.length === 0) return;
    if (selectedPhotos.length === 1) {
      try {
        await downloadSinglePhoto(selectedPhotos[0]);
        notify('Downloading full-resolution original…', 'success');
      } catch {
        notify('Download failed. Please try again.', 'error');
      }
      return;
    }

    setIsDownloadingZip(true);
    setDownloadProgressLabel(`0/${selectedPhotos.length}`);
    try {
      const result = await downloadPhotosAsZip({
        photos: selectedPhotos,
        zipName: `wedding-photos-${selectedPhotos.length}.zip`,
        onProgress: (done, total) => setDownloadProgressLabel(`${done}/${total}`),
      });
      if (result.failed > 0) {
        notify(`Saved ${result.downloaded} photos (${result.failed} failed).`, 'warning');
      } else {
        notify(`Downloaded ${result.downloaded} photos as a ZIP!`, 'success');
      }
      handleCancelSelect();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'ZIP download failed.', 'error');
    } finally {
      setIsDownloadingZip(false);
      setDownloadProgressLabel('');
    }
  };

  const handleRequestDeleteSelected = () => {
    if (ownedSelectedPhotos.length === 0) {
      notify('You can only delete your own photos.', 'warning');
      return;
    }
    const ownIds = ownedSelectedPhotos.map((p) => p.id);
    if (otherSelectedCount > 0) {
      setConfirmDelete({
        ids: ownIds,
        skippedOtherCount: otherSelectedCount,
        title: `Delete only your ${ownIds.length} photo${ownIds.length > 1 ? 's' : ''}?`,
        description: `${otherSelectedCount} selected photo${otherSelectedCount > 1 ? 's belong' : ' belongs'} to other guests and will stay untouched. Permanently delete your own ${ownIds.length}?`,
      });
    } else {
      setConfirmDelete({
        ids: ownIds,
        skippedOtherCount: 0,
        title: `Delete ${ownIds.length} photo${ownIds.length > 1 ? 's' : ''}?`,
        description: 'This permanently removes your selected photo(s) from the wedding album.',
      });
    }
  };

  const handleRequestDeleteSingle = (photo: Photo) => {
    if (!identity || photo.uploaderDeviceId !== identity.uploaderDeviceId) {
      notify('You can only delete your own photos.', 'warning');
      return;
    }
    setConfirmDelete({
      ids: [photo.id],
      skippedOtherCount: 0,
      title: 'Delete this photo?',
      description: 'This permanently removes your photo from the shared wedding album.',
    });
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete || !identity) return;
    setIsDeleting(true);
    try {
      const res = await deletePhotos({
        ids: confirmDelete.ids,
        uploaderDeviceId: identity.uploaderDeviceId,
      });
      const removed = new Set(res.deletedIds);
      setPhotos((prev) => prev.filter((p) => !removed.has(p.id)));
      setSelectedIds((prev) => {
        const next = new Set(prev);
        res.deletedIds.forEach((id) => next.delete(id));
        return next;
      });
      if (lightboxIndex !== null) {
        const currentPhoto = visiblePhotos[lightboxIndex];
        if (currentPhoto && removed.has(currentPhoto.id)) {
          setLightboxIndex(null);
        }
      }
      setConfirmDelete(null);
      setSelectMode(false);
      setSelectedIds(new Set());
      notify(
        `Deleted ${res.count} photo${res.count > 1 ? 's' : ''}.${
          confirmDelete.skippedOtherCount > 0 ? ' Other guests’ photos were kept.' : ''
        }`,
        'success'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not delete photos.', 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  const handlePhotoUploaded = useCallback((photo: Photo) => {
    setPhotos((prev) => {
      if (prev.some((p) => p.id === photo.id)) return prev;
      return sortOrder === 'newest' ? [photo, ...prev] : [...prev, photo];
    });
    setLatestUploadedAt((prev) =>
      !prev || photo.uploadedAt > prev ? photo.uploadedAt : prev
    );
    setGuests((prev) => {
      const idx = prev.findIndex((g) => g.uploaderDeviceId === photo.uploaderDeviceId);
      if (idx === -1) {
        return [
          {
            uploaderDeviceId: photo.uploaderDeviceId,
            uploaderName: photo.uploaderName,
            count: 1,
          },
          ...prev,
        ];
      }
      const next = [...prev];
      next[idx] = { ...next[idx], count: next[idx].count + 1, uploaderName: photo.uploaderName };
      return next;
    });
  }, [sortOrder]);

  // Pull-to-refresh handlers (mobile top of page)
  const handleTouchStart = (e: TouchEvent<HTMLElement>) => {
    if (window.scrollY <= 4 && e.touches.length === 1 && !selectMode) {
      pullStartYRef.current = e.touches[0].clientY;
    }
  };

  const handleTouchMove = (e: TouchEvent<HTMLElement>) => {
    if (pullStartYRef.current === null || window.scrollY > 4) return;
    const dy = e.touches[0].clientY - pullStartYRef.current;
    if (dy > 0) {
      setPullDistance(Math.min(72, dy * 0.45));
    }
  };

  const handleTouchEnd = () => {
    if (pullDistance >= 52 && !refreshing) {
      void loadGallery({ silent: true });
    }
    pullStartYRef.current = null;
    setPullDistance(0);
  };

  // Dedicated Host Routes (accessible directly without entering guest name)
  if (route === '/qr') {
    return (
      <>
        <QrPage onBack={() => navigate('/')} onNotify={notify} />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  if (route === '/admin') {
    return (
      <>
        <AdminPage onBack={() => navigate('/')} onNotify={notify} />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  // First-visit zero-friction welcome prompt
  if (!identity) {
    return (
      <>
        <WelcomeScreen
          onSubmitName={(name) => {
            const next = saveGuestName(name);
            setIdentity(next);
            notify(`Welcome, ${next.uploaderName}!`, 'success');
          }}
        />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  const hasFilters = eventFilter !== 'All' || (activeTab === 'all' && guestFilterDeviceId !== null);

  return (
    <div
      className="min-h-[100svh] bg-ivory"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      <Header
        activeTab={activeTab}
        onTabChange={handleTabChange}
        uploaderName={identity.uploaderName}
        myCount={myPhotos.length}
        totalCount={photos.length}
        selectMode={selectMode}
        onToggleSelectMode={handleToggleSelectMode}
        onOpenUpload={() => setUploadOpen(true)}
        onOpenProfile={() => setProfileOpen(true)}
        onNavigate={navigate}
      />

      <FilterBar
        eventFilter={eventFilter}
        onEventFilterChange={setEventFilter}
        sortOrder={sortOrder}
        onSortOrderChange={setSortOrder}
        guests={guests}
        guestFilterDeviceId={guestFilterDeviceId}
        onGuestFilterChange={(id) => {
          setGuestFilterDeviceId(id);
          if (id) setActiveTab('all');
        }}
        showGuestFilter={activeTab === 'all'}
      />

      {/* Pull-to-refresh indicator */}
      {(pullDistance > 12 || refreshing) && (
        <div
          className="no-print flex items-center justify-center overflow-hidden text-xs text-taupe transition-all"
          style={{ height: refreshing ? 40 : pullDistance }}
        >
          <RefreshCw
            className={`mr-2 h-3.5 w-3.5 text-champagne-dark ${refreshing ? 'animate-spin' : ''}`}
          />
          {refreshing ? 'Refreshing album…' : pullDistance >= 52 ? 'Release to refresh' : 'Pull to refresh'}
        </div>
      )}

      {/* Non-intrusive Live Sync New Photos Banner */}
      {newPhotosCount > 0 && !selectMode && (
        <div className="no-print sticky top-[76px] z-20 flex justify-center px-4 pt-3">
          <button
            type="button"
            onClick={() => void loadGallery({ silent: true })}
            className="inline-flex animate-fade-up items-center gap-2 rounded-full border border-champagne bg-charcoal px-4 py-2 text-xs font-medium text-ivory shadow-float transition hover:bg-charcoal/90"
          >
            <Sparkles className="h-3.5 w-3.5 text-champagne" />
            {newPhotosCount} new photo{newPhotosCount > 1 ? 's' : ''} added — Tap to refresh
          </button>
        </div>
      )}

      {/* Main Content */}
      <main className="safe-pb-nav mx-auto max-w-7xl px-3 pt-4 sm:px-6 sm:pt-6 lg:px-8">
        {/* Subtle section header on My Uploads */}
        {activeTab === 'mine' && !loading && !loadError && (
          <div className="mb-4 flex items-end justify-between px-1">
            <div>
              <h1 className="font-editorial text-3xl font-semibold text-charcoal">My Uploads</h1>
              <p className="text-xs text-taupe">
                Photos shared from this device as {identity.uploaderName}
              </p>
            </div>
            {myPhotos.length > 0 && (
              <span className="rounded-full border border-sand bg-white px-3 py-1 text-xs font-medium text-taupe">
                {myPhotos.length} photo{myPhotos.length > 1 ? 's' : ''}
              </span>
            )}
          </div>
        )}

        {/* Loading Skeleton Grid */}
        {loading && (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3.5 md:grid-cols-4 xl:grid-cols-5">
            {Array.from({ length: 10 }).map((_, idx) => (
              <div
                key={idx}
                className="skeleton-shimmer aspect-[4/5] rounded-2xl border border-sand/60"
              />
            ))}
          </div>
        )}

        {/* Error / Setup Notice */}
        {!loading && loadError && (
          <div className="mx-auto my-12 max-w-lg rounded-3xl border border-sand bg-white p-8 text-center shadow-soft">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-cream text-champagne-dark">
              <CloudOff className="h-7 w-7" />
            </div>
            <h2 className="font-editorial text-2xl font-semibold text-charcoal">
              {loadError.isConfigMissing ? 'Cloud Storage Setup Required' : 'Couldn’t Load Gallery'}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-taupe">{loadError.message}</p>
            <div className="mt-6 flex flex-wrap justify-center gap-2.5">
              <button
                type="button"
                onClick={() => void loadGallery()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-charcoal px-5 text-sm font-medium text-ivory transition hover:bg-charcoal/90"
              >
                <RefreshCw className="h-4 w-4 text-champagne" />
                Retry Connection
              </button>
              <button
                type="button"
                onClick={() => navigate('/qr')}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-sand bg-ivory px-5 text-sm font-medium text-charcoal transition hover:border-champagne"
              >
                Preview QR Card
              </button>
            </div>
          </div>
        )}

        {/* Empty State */}
        {!loading && !loadError && visiblePhotos.length === 0 && (
          <div className="mx-auto my-14 max-w-md rounded-3xl border border-sand bg-white/90 px-8 py-12 text-center shadow-soft">
            <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full border border-champagne/40 bg-ivory">
              {activeTab === 'mine' ? (
                <Camera className="h-7 w-7 text-champagne-dark" />
              ) : (
                <Images className="h-7 w-7 text-champagne-dark" />
              )}
            </div>

            {hasFilters ? (
              <>
                <h2 className="font-editorial text-3xl font-semibold text-charcoal">
                  No matching moments yet
                </h2>
                <p className="mt-2 text-sm text-taupe">
                  No photos match the current filter selection. Try viewing all moments.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setEventFilter('All');
                    setGuestFilterDeviceId(null);
                  }}
                  className="mt-6 inline-flex min-h-[44px] items-center justify-center rounded-full border border-sand bg-ivory px-6 text-sm font-medium text-charcoal transition hover:border-champagne"
                >
                  Clear Filters
                </button>
              </>
            ) : activeTab === 'mine' ? (
              <>
                <h2 className="font-editorial text-3xl font-semibold text-charcoal">
                  Your camera roll awaits
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-taupe">
                  You haven’t shared any memories yet. Upload your first photo to see it here!
                </p>
                <button
                  type="button"
                  onClick={() => setUploadOpen(true)}
                  className="mt-6 inline-flex min-h-[46px] items-center gap-2 rounded-full bg-charcoal px-6 text-sm font-medium text-ivory shadow-soft transition hover:bg-charcoal/90"
                >
                  <Upload className="h-4 w-4 text-champagne" />
                  Share Your First Memory
                </button>
              </>
            ) : (
              <>
                <h2 className="font-editorial text-3xl font-semibold text-charcoal">
                  Be the first to share
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-taupe">
                  The wedding album is ready for your favorite candids, smiles, and dance-floor
                  highlights.
                </p>
                <button
                  type="button"
                  onClick={() => setUploadOpen(true)}
                  className="mt-6 inline-flex min-h-[46px] items-center gap-2 rounded-full bg-charcoal px-6 text-sm font-medium text-ivory shadow-soft transition hover:bg-charcoal/90"
                >
                  <Upload className="h-4 w-4 text-champagne" />
                  Upload Photos
                </button>
              </>
            )}
          </div>
        )}

        {/* Responsive Photo Grid */}
        {!loading && !loadError && visiblePhotos.length > 0 && (
          <>
            <div className="mb-3 flex items-center justify-between px-1 text-xs text-taupe">
              <span>
                {visiblePhotos.length} photo{visiblePhotos.length > 1 ? 's' : ''}
              </span>
              {!selectMode && (
                <span className="hidden sm:inline">
                  Tip: Long-press any photo or click Select for ZIP downloads
                </span>
              )}
              {!selectMode && <span className="sm:hidden">Hold photo to select</span>}
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3.5 md:grid-cols-4 xl:grid-cols-5">
              {visiblePhotos.map((photo, index) => (
                <PhotoCard
                  key={photo.id}
                  photo={photo}
                  isOwned={photo.uploaderDeviceId === identity.uploaderDeviceId}
                  selectMode={selectMode}
                  selected={selectedIds.has(photo.id)}
                  onOpen={() => setLightboxIndex(index)}
                  onToggleSelect={handleToggleSelectId}
                  onLongPressSelect={handleLongPressSelect}
                  onFilterByGuest={(deviceId) => {
                    setActiveTab('all');
                    setGuestFilterDeviceId(deviceId);
                  }}
                />
              ))}
            </div>
          </>
        )}
      </main>

      {/* Mobile Bottom Nav (hidden during multi-select) */}
      <BottomNav
        activeTab={activeTab}
        onTabChange={handleTabChange}
        onOpenUpload={() => setUploadOpen(true)}
        myCount={myPhotos.length}
        hidden={selectMode}
      />

      {/* Sticky Multi-Select Action Bar */}
      {selectMode && (
        <SelectionBar
          selectedCount={selectedPhotos.length}
          totalVisibleCount={visiblePhotos.length}
          ownedSelectedCount={ownedSelectedPhotos.length}
          otherSelectedCount={otherSelectedCount}
          isDownloading={isDownloadingZip}
          downloadProgressLabel={downloadProgressLabel}
          isDeleting={isDeleting}
          onSelectAll={handleSelectAll}
          onCancel={handleCancelSelect}
          onDownloadSelected={() => void handleDownloadSelected()}
          onDeleteSelected={handleRequestDeleteSelected}
        />
      )}

      {/* Upload Sheet */}
      {uploadOpen && (
        <UploadSheet
          identity={identity}
          existingOwnFingerprints={existingOwnFingerprints}
          onClose={() => setUploadOpen(false)}
          onPhotoUploaded={handlePhotoUploaded}
          onNotify={notify}
        />
      )}

      {/* Guest Profile / Edit Name Modal */}
      {profileOpen && (
        <EditNameModal
          currentName={identity.uploaderName}
          deviceId={identity.uploaderDeviceId}
          onSave={(newName) => {
            const updated = saveGuestName(newName);
            setIdentity(updated);
            notify(`Display name updated to ${updated.uploaderName}.`, 'success');
          }}
          onClose={() => setProfileOpen(false)}
          onNavigate={navigate}
        />
      )}

      {/* Fullscreen Lightbox */}
      {lightboxIndex !== null && visiblePhotos[lightboxIndex] && (
        <Lightbox
          photos={visiblePhotos}
          currentIndex={lightboxIndex}
          currentDeviceId={identity.uploaderDeviceId}
          onClose={() => setLightboxIndex(null)}
          onNavigate={setLightboxIndex}
          onRequestDelete={handleRequestDeleteSingle}
          onNotify={notify}
        />
      )}

      {/* Delete Confirmation Modal */}
      {confirmDelete && (
        <ConfirmModal
          title={confirmDelete.title}
          description={confirmDelete.description}
          confirmLabel={confirmDelete.ids.length > 1 ? `Delete (${confirmDelete.ids.length})` : 'Delete'}
          loading={isDeleting}
          onConfirm={() => void handleConfirmDelete()}
          onCancel={() => setConfirmDelete(null)}
        />
      )}

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default App;

