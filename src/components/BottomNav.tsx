import { Camera, Images, UserSquare2 } from 'lucide-react';
import type { GalleryTab } from '../types';

interface BottomNavProps {
  activeTab: GalleryTab;
  onTabChange: (tab: GalleryTab) => void;
  onOpenUpload: () => void;
  myCount: number;
  hidden?: boolean;
}

export function BottomNav({
  activeTab,
  onTabChange,
  onOpenUpload,
  myCount,
  hidden = false,
}: BottomNavProps) {
  if (hidden) return null;

  return (
    <nav
      className="no-print safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-sand/90 bg-ivory/95 backdrop-blur-md md:hidden"
      aria-label="Primary navigation"
    >
      <div className="mx-auto flex h-16 max-w-md items-center justify-around px-4">
        <button
          type="button"
          onClick={() => onTabChange('all')}
          className={`flex min-h-[48px] min-w-[76px] flex-col items-center justify-center gap-1 rounded-2xl px-3 transition ${
            activeTab === 'all' ? 'text-charcoal' : 'text-taupe'
          }`}
          aria-current={activeTab === 'all' ? 'page' : undefined}
        >
          <Images
            className={`h-5 w-5 ${activeTab === 'all' ? 'text-champagne-dark' : 'text-taupe'}`}
          />
          <span className={`text-[11px] ${activeTab === 'all' ? 'font-semibold' : 'font-medium'}`}>
            All Photos
          </span>
        </button>

        {/* Elevated Center Upload FAB */}
        <button
          type="button"
          onClick={onOpenUpload}
          aria-label="Upload photos"
          className="flex h-14 w-14 -translate-y-4 items-center justify-center rounded-full border-4 border-ivory bg-charcoal text-ivory shadow-float transition active:scale-95"
        >
          <Camera className="h-6 w-6 text-champagne" />
        </button>

        <button
          type="button"
          onClick={() => onTabChange('mine')}
          className={`relative flex min-h-[48px] min-w-[76px] flex-col items-center justify-center gap-1 rounded-2xl px-3 transition ${
            activeTab === 'mine' ? 'text-charcoal' : 'text-taupe'
          }`}
          aria-current={activeTab === 'mine' ? 'page' : undefined}
        >
          <div className="relative">
            <UserSquare2
              className={`h-5 w-5 ${activeTab === 'mine' ? 'text-champagne-dark' : 'text-taupe'}`}
            />
            {myCount > 0 && (
              <span className="absolute -top-1.5 -right-2.5 rounded-full bg-champagne px-1.5 text-[9px] font-semibold leading-4 text-charcoal">
                {myCount > 99 ? '99+' : myCount}
              </span>
            )}
          </div>
          <span className={`text-[11px] ${activeTab === 'mine' ? 'font-semibold' : 'font-medium'}`}>
            My Uploads
          </span>
        </button>
      </div>
    </nav>
  );
}

