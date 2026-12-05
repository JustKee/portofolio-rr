import { X } from 'lucide-react';
import { useEffect } from 'react';

export interface ToastItem {
  id: number;
  type: 'success' | 'error';
  message: string;
}

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: number) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-full max-w-sm flex-col gap-2 sm:right-6 sm:bottom-6"
    >
      {toasts.map((toast) => (
        <ToastCard key={toast.id} toast={toast} onDismiss={onDismiss} />
      ))}
    </div>
  );
}

function ToastCard({
  toast,
  onDismiss,
}: {
  toast: ToastItem;
  onDismiss: (id: number) => void;
}) {
  useEffect(() => {
    const timer = window.setTimeout(() => onDismiss(toast.id), 4200);
    return () => window.clearTimeout(timer);
  }, [toast.id, onDismiss]);

  const isError = toast.type === 'error';

  return (
    <div
      role={isError ? 'alert' : 'status'}
      className="pointer-events-auto flex items-start gap-3 rounded-[2px] border border-[var(--border-strong)] bg-[#0A0A0A] px-4 py-3 text-sm text-[#FAFAFA]"
    >
      <span className="mt-0.5 shrink-0 bg-[#FFD400] px-1.5 py-0.5 font-mono-index text-[10px] font-medium tracking-wider uppercase text-[#0A0A0A]">
        {isError ? 'ERR' : 'OK'}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm leading-snug text-[#FAFAFA]">{toast.message}</p>
      </div>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        aria-label="Dismiss notification"
        className="p-1 text-[#8A8A8A] transition-colors hover:text-[#FFD400]"
      >
        <X className="h-4 w-4" strokeWidth={1.75} />
      </button>
    </div>
  );
}
