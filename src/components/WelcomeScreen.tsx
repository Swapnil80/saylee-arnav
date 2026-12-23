import { useState, type FormEvent } from 'react';
import { ArrowRight, Sparkles } from 'lucide-react';
import { BRANDING } from '../lib/branding';

interface WelcomeScreenProps {
  onSubmitName: (name: string) => void;
}

export function WelcomeScreen({ onSubmitName }: WelcomeScreenProps) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim().replace(/\s+/g, ' ');
    if (trimmed.length < 1) {
      setError('Please enter your name to join the album.');
      return;
    }
    if (trimmed.length > 50) {
      setError('Please keep your name under 50 characters.');
      return;
    }
    setError('');
    onSubmitName(trimmed);
  };

  return (
    <div className="safe-top safe-bottom relative flex min-h-[100svh] flex-col items-center justify-center overflow-hidden px-5 py-12">
      {/* Decorative subtle archival corner arcs */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full border border-champagne/25"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 -left-24 h-80 w-80 rounded-full border border-champagne/20"
      />

      <div className="w-full max-w-md animate-fade-up rounded-3xl border border-sand bg-white/90 p-8 text-center shadow-editorial backdrop-blur-sm sm:p-10">
        {/* Monogram wedding rings mark */}
        <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full border border-champagne/40 bg-ivory">
          <svg viewBox="0 0 64 64" className="h-9 w-9" fill="none" aria-hidden="true">
            <circle cx="26" cy="34" r="13" stroke="#C8A97E" strokeWidth="2.4" />
            <circle cx="38" cy="34" r="13" stroke="#2C2A29" strokeWidth="2.1" strokeOpacity="0.82" />
            <path d="M32 14l2 4.5 4.5 2-4.5 2-2 4.5-2-4.5-4.5-2 4.5-2 2-4.5z" fill="#C8A97E" />
          </svg>
        </div>

        <p className="mb-2 inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.22em] text-champagne-dark">
          <Sparkles className="h-3 w-3" />
          {BRANDING.weddingDate}
        </p>

        <h1 className="font-editorial text-4xl font-semibold tracking-tight text-charcoal sm:text-[2.75rem]">
          {BRANDING.coupleNames}
        </h1>

        <p className="mt-3 text-sm leading-relaxed text-taupe">
          Welcome to the Wedding! Enter your name to share and view photos from every moment.
        </p>

        <form onSubmit={handleSubmit} className="mt-8 space-y-4 text-left" noValidate>
          <div>
            <label
              htmlFor="guest-name-input"
              className="mb-2 block text-xs font-medium uppercase tracking-[0.16em] text-taupe"
            >
              Your Display Name
            </label>
            <input
              id="guest-name-input"
              type="text"
              autoFocus
              autoComplete="given-name"
              enterKeyHint="go"
              maxLength={50}
              placeholder="e.g., Priya, Rohan & Meera"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError('');
              }}
              className="h-12 w-full rounded-2xl border border-sand bg-ivory px-4 text-base text-charcoal placeholder:text-taupe/60 transition focus:border-champagne focus:bg-white focus:outline-none focus:ring-2 focus:ring-champagne/25"
            />
            {error && <p className="mt-2 text-xs text-roseclay">{error}</p>}
          </div>

          <button
            type="submit"
            className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-charcoal px-6 text-sm font-medium tracking-wide text-ivory shadow-soft transition hover:bg-charcoal/90 active:scale-[0.99]"
          >
            Enter the Album
            <ArrowRight className="h-4 w-4 text-champagne" />
          </button>
        </form>

        <p className="mt-6 text-xs leading-relaxed text-taupe/80">
          No account or password needed. Your name tags the photos you upload and lets you manage
          them right from this device.
        </p>
      </div>
    </div>
  );
}

