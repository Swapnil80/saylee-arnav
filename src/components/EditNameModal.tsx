import { useState, type FormEvent } from 'react';
import { Check, QrCode, ShieldCheck, X } from 'lucide-react';

interface EditNameModalProps {
  currentName: string;
  deviceId: string;
  onSave: (newName: string) => void;
  onClose: () => void;
  onNavigate: (path: string) => void;
}

export function EditNameModal({
  currentName,
  deviceId,
  onSave,
  onClose,
  onNavigate,
}: EditNameModalProps) {
  const [name, setName] = useState(currentName);
  const [error, setError] = useState('');

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim().replace(/\s+/g, ' ');
    if (trimmed.length < 1 || trimmed.length > 50) {
      setError('Please enter a name between 1 and 50 characters.');
      return;
    }
    onSave(trimmed);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-charcoal/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-name-title"
    >
      <div
        className="safe-pb-bar w-full max-w-md animate-fade-up rounded-t-3xl border border-sand bg-ivory p-6 shadow-editorial sm:rounded-3xl sm:p-7"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h2 id="edit-name-title" className="font-editorial text-2xl font-semibold text-charcoal">
              Guest Profile
            </h2>
            <p className="text-xs text-taupe">
              Your uploads stay linked to this device even if you edit your name.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-11 w-11 items-center justify-center rounded-full text-taupe transition hover:bg-cream hover:text-charcoal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="edit-display-name"
              className="mb-1.5 block text-xs font-medium uppercase tracking-[0.14em] text-taupe"
            >
              Display Name
            </label>
            <input
              id="edit-display-name"
              type="text"
              value={name}
              maxLength={50}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError('');
              }}
              className="h-12 w-full rounded-2xl border border-sand bg-white px-4 text-base text-charcoal focus:border-champagne focus:outline-none focus:ring-2 focus:ring-champagne/25"
            />
            {error && <p className="mt-1.5 text-xs text-roseclay">{error}</p>}
          </div>

          <button
            type="submit"
            className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-charcoal text-sm font-medium text-ivory transition hover:bg-charcoal/90"
          >
            <Check className="h-4 w-4 text-champagne" />
            Save Name
          </button>
        </form>

        <div className="mt-6 grid grid-cols-2 gap-2.5 border-t border-sand pt-5">
          <button
            type="button"
            onClick={() => {
              onClose();
              onNavigate('/qr');
            }}
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-sand bg-white px-3 py-2 text-xs font-medium text-charcoal transition hover:border-champagne hover:bg-champagne-soft/40"
          >
            <QrCode className="h-4 w-4 text-champagne-dark" />
            Table QR Card
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onNavigate('/admin');
            }}
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-sand bg-white px-3 py-2 text-xs font-medium text-charcoal transition hover:border-champagne hover:bg-champagne-soft/40"
          >
            <ShieldCheck className="h-4 w-4 text-champagne-dark" />
            Host Admin
          </button>
        </div>

        <p className="mt-4 text-center text-[11px] text-taupe/70">
          Device ID: <code className="rounded bg-cream px-1.5 py-0.5">{deviceId.slice(0, 8)}…</code>
        </p>
      </div>
    </div>
  );
}
