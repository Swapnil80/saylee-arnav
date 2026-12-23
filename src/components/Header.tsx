import { CheckSquare, QrCode, Upload, User } from 'lucide-react';
import { BRANDING } from '../lib/branding';
import type { GalleryTab } from '../types';

interface HeaderProps {
  activeTab: GalleryTab;
  onTabChange: (tab: GalleryTab) => void;
  uploaderName: string;
  myCount: number;
  totalCount: number;
  selectMode: boolean;
  onToggleSelectMode: () => void;
  onOpenUpload: () => void;
  onOpenProfile: () => void;
  onNavigate: (path: string) => void;
}

export function Header({
  activeTab,
  onTabChange,
  uploaderName,
  myCount,
  totalCount,
  selectMode,
  onToggleSelectMode,
  onOpenUpload,
  onOpenProfile,
  onNavigate,
}: HeaderProps) {
  return (
    <header className="no-print safe-top sticky top-0 z-30 border-b border-sand/80 bg-ivory/[0.92] backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        {/* Brand */}
        <button
          type="button"
          onClick={() => onTabChange('all')}
          className="flex min-w-0 items-center gap-2.5 text-left"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-champagne/45 bg-white">
            <svg viewBox="0 0 64 64" className="h-5 w-5" fill="none" aria-hidden="true">
              <circle cx="26" cy="34" r="13" stroke="#C8A97E" strokeWidth="3.5" />
              <circle cx="38" cy="34" r="13" stroke="#2C2A29" strokeWidth="3" strokeOpacity="0.85" />
            </svg>
          </span>
          <div className="min-w-0">
            <p className="truncate font-editorial text-xl font-semibold leading-none tracking-tight text-charcoal sm:text-2xl">
              {BRANDING.coupleNames}
            </p>
            <p className="hidden text-[11px] tracking-[0.14em] uppercase text-taupe sm:block">
              {BRANDING.weddingDate}
            </p>
          </div>
        </button>

        {/* Desktop navigation tabs */}
        <nav className="hidden items-center gap-1 rounded-full border border-sand bg-cream/70 p-1 md:flex">
          <button
            type="button"
            onClick={() => onTabChange('all')}
            className={`flex min-h-[36px] items-center gap-2 rounded-full px-4 text-sm font-medium transition ${
              activeTab === 'all'
                ? 'bg-white text-charcoal shadow-soft'
                : 'text-taupe hover:text-charcoal'
            }`}
          >
            All Photos
            <span className="rounded-full bg-champagne-soft/80 px-2 py-0.5 text-[11px] text-charcoal/80">
              {totalCount}
            </span>
          </button>
          <button
            type="button"
            onClick={() => onTabChange('mine')}
            className={`flex min-h-[36px] items-center gap-2 rounded-full px-4 text-sm font-medium transition ${
              activeTab === 'mine'
                ? 'bg-white text-charcoal shadow-soft'
                : 'text-taupe hover:text-charcoal'
            }`}
          >
            My Uploads
            <span className="rounded-full bg-champagne-soft/80 px-2 py-0.5 text-[11px] text-charcoal/80">
              {myCount}
            </span>
          </button>
        </nav>

        {/* Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onToggleSelectMode}
            className={`flex min-h-[40px] items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition sm:px-3.5 sm:text-sm ${
              selectMode
                ? 'border-champagne bg-champagne-soft text-charcoal'
                : 'border-sand bg-white text-charcoal hover:border-champagne'
            }`}
            aria-pressed={selectMode}
          >
            <CheckSquare className="h-4 w-4 text-champagne-dark" />
            <span className="hidden xs:inline sm:inline">{selectMode ? 'Done' : 'Select'}</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('/qr')}
            aria-label="Share QR Code"
            title="Printable Table QR Code"
            className="hidden h-10 w-10 items-center justify-center rounded-full border border-sand bg-white text-charcoal transition hover:border-champagne sm:flex"
          >
            <QrCode className="h-4 w-4 text-champagne-dark" />
          </button>

          <button
            type="button"
            onClick={onOpenProfile}
            className="flex min-h-[40px] max-w-[132px] items-center gap-1.5 rounded-full border border-sand bg-white px-2.5 text-xs font-medium text-charcoal transition hover:border-champagne sm:max-w-[160px] sm:px-3.5 sm:text-sm"
            title="Edit display name"
          >
            <User className="h-4 w-4 shrink-0 text-champagne-dark" />
            <span className="truncate">{uploaderName}</span>
          </button>

          <button
            type="button"
            onClick={onOpenUpload}
            className="hidden min-h-[40px] items-center gap-2 rounded-full bg-charcoal px-4 text-sm font-medium text-ivory shadow-soft transition hover:bg-charcoal/90 md:flex"
          >
            <Upload className="h-4 w-4 text-champagne" />
            Upload
          </button>
        </div>
      </div>
    </header>
  );
}
