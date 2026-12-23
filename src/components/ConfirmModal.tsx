import { AlertTriangle, Loader2 } from 'lucide-react';

interface ConfirmModalProps {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  title,
  description,
  confirmLabel = 'Delete',
  cancelLabel = 'Cancel',
  destructive = true,
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-charcoal/55 p-4 backdrop-blur-[2px]"
      onClick={() => {
        if (!loading) onCancel();
      }}
      role="alertdialog"
      aria-modal="true"
    >
      <div
        className="w-full max-w-sm animate-scale-in rounded-3xl border border-sand bg-ivory p-6 text-center shadow-editorial"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={`mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full ${
            destructive ? 'bg-roseclay/15 text-roseclay' : 'bg-champagne-soft text-champagne-dark'
          }`}
        >
          <AlertTriangle className="h-6 w-6" />
        </div>
        <h3 className="font-editorial text-2xl font-semibold text-charcoal">{title}</h3>
        <p className="mt-2 text-sm leading-relaxed text-taupe">{description}</p>

        <div className="mt-6 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="min-h-[44px] rounded-2xl border border-sand bg-white text-sm font-medium text-charcoal transition hover:bg-cream disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={`flex min-h-[44px] items-center justify-center gap-2 rounded-2xl text-sm font-medium text-white transition disabled:opacity-60 ${
              destructive ? 'bg-roseclay hover:bg-roseclay/90' : 'bg-charcoal hover:bg-charcoal/90'
            }`}
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
