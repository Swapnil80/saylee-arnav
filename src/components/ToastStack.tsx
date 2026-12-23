import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import type { ToastMessage } from '../types';

interface ToastStackProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export function ToastStack({ toasts, onDismiss }: ToastStackProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="no-print pointer-events-none fixed inset-x-0 top-4 z-[90] flex flex-col items-center gap-2 px-4 sm:items-end sm:px-6"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const icon =
          toast.tone === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-sage" />
          ) : toast.tone === 'error' ? (
            <AlertCircle className="h-4 w-4 shrink-0 text-roseclay" />
          ) : toast.tone === 'warning' ? (
            <AlertCircle className="h-4 w-4 shrink-0 text-champagne-dark" />
          ) : (
            <Info className="h-4 w-4 shrink-0 text-champagne-dark" />
          );

        return (
          <div
            key={toast.id}
            className="pointer-events-auto flex max-w-sm animate-fade-up items-center gap-2.5 rounded-full border border-sand bg-white/95 px-4 py-2.5 text-sm text-charcoal shadow-editorial backdrop-blur-md"
          >
            {icon}
            <span className="leading-snug">{toast.message}</span>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              className="ml-1 rounded-full p-1 text-taupe transition hover:bg-cream hover:text-charcoal"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

