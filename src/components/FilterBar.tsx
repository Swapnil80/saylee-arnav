import { ArrowDownWideNarrow, ArrowUpNarrowWide, Users, X } from 'lucide-react';
import {
  EVENT_TAGS,
  type EventFilter,
  type GuestSummary,
  type SortOrder,
} from '../types';

interface FilterBarProps {
  eventFilter: EventFilter;
  onEventFilterChange: (filter: EventFilter) => void;
  sortOrder: SortOrder;
  onSortOrderChange: (sort: SortOrder) => void;
  guests: GuestSummary[];
  guestFilterDeviceId: string | null;
  onGuestFilterChange: (deviceId: string | null) => void;
  showGuestFilter: boolean;
}

const ALL_FILTERS: EventFilter[] = ['All', ...EVENT_TAGS];

export function FilterBar({
  eventFilter,
  onEventFilterChange,
  sortOrder,
  onSortOrderChange,
  guests,
  guestFilterDeviceId,
  onGuestFilterChange,
  showGuestFilter,
}: FilterBarProps) {
  const activeGuest = guests.find((g) => g.uploaderDeviceId === guestFilterDeviceId);

  return (
    <div className="no-print border-b border-sand/70 bg-ivory/80 backdrop-blur-sm">
      <div className="mx-auto flex max-w-7xl flex-col gap-2.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        {/* Scrollable Event Pills */}
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5">
          {ALL_FILTERS.map((tag) => {
            const active = eventFilter === tag;
            return (
              <button
                key={tag}
                type="button"
                onClick={() => onEventFilterChange(tag)}
                className={`min-h-[38px] shrink-0 rounded-full border px-4 text-xs font-medium tracking-wide transition sm:text-[13px] ${
                  active
                    ? 'border-charcoal bg-charcoal text-ivory shadow-soft'
                    : 'border-sand bg-white text-taupe hover:border-champagne hover:text-charcoal'
                }`}
              >
                {tag}
              </button>
            );
          })}
        </div>

        {/* Sort & Guest filter controls */}
        <div className="flex items-center justify-between gap-2 sm:justify-end">
          {showGuestFilter && guests.length > 0 && (
            <div className="relative flex min-w-0 items-center">
              {activeGuest ? (
                <button
                  type="button"
                  onClick={() => onGuestFilterChange(null)}
                  className="inline-flex min-h-[38px] max-w-[180px] items-center gap-1.5 rounded-full border border-champagne bg-champagne-soft px-3 text-xs font-medium text-charcoal transition hover:bg-champagne/30"
                  title="Clear guest filter"
                >
                  <Users className="h-3.5 w-3.5 shrink-0 text-champagne-dark" />
                  <span className="truncate">{activeGuest.uploaderName}</span>
                  <X className="h-3.5 w-3.5 shrink-0 text-taupe" />
                </button>
              ) : (
                <label className="relative inline-flex items-center">
                  <Users className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-champagne-dark" />
                  <select
                    aria-label="Filter by guest"
                    value={guestFilterDeviceId ?? ''}
                    onChange={(e) => onGuestFilterChange(e.target.value || null)}
                    className="h-[38px] max-w-[170px] cursor-pointer appearance-none rounded-full border border-sand bg-white pl-8 pr-7 text-xs font-medium text-charcoal transition hover:border-champagne focus:border-champagne focus:outline-none"
                  >
                    <option value="">All Guests</option>
                    {guests.map((guest) => (
                      <option key={guest.uploaderDeviceId} value={guest.uploaderDeviceId}>
                        {guest.uploaderName} ({guest.count})
                      </option>
                    ))}
                  </select>
                  <span className="pointer-events-none absolute right-2.5 text-[10px] text-taupe">
                    ▾
                  </span>
                </label>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => onSortOrderChange(sortOrder === 'newest' ? 'oldest' : 'newest')}
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full border border-sand bg-white px-3.5 text-xs font-medium text-charcoal transition hover:border-champagne"
          >
            {sortOrder === 'newest' ? (
              <>
                <ArrowDownWideNarrow className="h-3.5 w-3.5 text-champagne-dark" />
                Newest First
              </>
            ) : (
              <>
                <ArrowUpNarrowWide className="h-3.5 w-3.5 text-champagne-dark" />
                Oldest First
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

