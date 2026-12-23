import { Download, Loader2, Trash2, X } from 'lucide-react';

interface SelectionBarProps {
  selectedCount: number;
  totalVisibleCount: number;
  ownedSelectedCount: number;
  otherSelectedCount: number;
  isDownloading: boolean;
  downloadProgressLabel: string;
  isDeleting: boolean;
  onSelectAll: () => void;
  onCancel: () => void;
  onDownloadSelected: () => void;
  onDeleteSelected: () => void;
}

export function SelectionBar({
  selectedCount,
  totalVisibleCount,
  ownedSelectedCount,
  otherSelectedCount,
  isDownloading,
  downloadProgressLabel,
  isDeleting,
  onSelectAll,
  onCancel,
  onDownloadSelected,
  onDeleteSelected,
}: SelectionBarProps) {
  const allSelected = totalVisibleCount > 0 && selectedCount >= totalVisibleCount;
  const canDelete = ownedSelectedCount > 0 && !isDeleting;

  return (
    <div className="no-print safe-bottom fixed inset-x-0 bottom-0 z-40 px-3 pb-3 sm:px-6 sm:pb-5">
      <div className="mx-auto max-w-2xl animate-fade-up rounded-3xl border border-champagne/50 bg-charcoal/95 p-3 text-ivory shadow-float backdrop-blur-md sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onCancel}
              aria-label="Cancel selection"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-ivory transition hover:bg-white/20"
            >
              <X className="h-4 w-4" />
            </button>
            <div>
              <p className="text-sm font-semibold leading-none">{selectedCount} selected</p>
              {selectedCount > 0 && otherSelectedCount > 0 && (
                <p className="mt-1 text-[11px] text-champagne">
                  {ownedSelectedCount > 0
                    ? `${ownedSelectedCount} yours · ${otherSelectedCount} by others`
                    : 'You can only delete your own photos'}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onSelectAll}
            className="min-h-[36px] rounded-full border border-white/20 px-3.5 text-xs font-medium text-ivory transition hover:bg-white/10"
          >
            {allSelected ? 'Clear All' : 'Select All'}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={selectedCount === 0 || isDownloading}
            onClick={onDownloadSelected}
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-2xl bg-champagne px-4 text-xs font-semibold text-charcoal transition hover:bg-champagne/90 disabled:opacity-45 sm:text-sm"
          >
            {isDownloading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span className="truncate">{downloadProgressLabel || 'Preparing ZIP…'}</span>
              </>
            ) : (
              <>
                <Download className="h-4 w-4" />
                {selectedCount > 1 ? `Download ZIP` : 'Download'}
              </>
            )}
          </button>

          <button
            type="button"
            disabled={!canDelete}
            title={
              selectedCount === 0
                ? 'Select photos to delete'
                : ownedSelectedCount === 0
                  ? 'You can only delete your own photos'
                  : otherSelectedCount > 0
                    ? `Delete only your ${ownedSelectedCount} selected photo(s)`
                    : 'Delete selected photos'
            }
            onClick={onDeleteSelected}
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-4 text-xs font-semibold text-ivory transition hover:bg-roseclay/85 disabled:cursor-not-allowed disabled:opacity-40 sm:text-sm"
          >
            {isDeleting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Trash2 className="h-4 w-4" />
            )}
            {ownedSelectedCount > 0 && otherSelectedCount > 0
              ? `Delete Yours (${ownedSelectedCount})`
              : 'Delete'}
          </button>
        </div>
      </div>
    </div>
  );
}

