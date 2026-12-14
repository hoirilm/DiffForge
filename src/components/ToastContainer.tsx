import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { ToastItem } from '../hooks/useToast';

interface ToastContainerProps {
  toasts: ToastItem[];
  liveAnnouncement: string;
  onDismiss: (id: string) => void;
}

function ToastCard({
  toast,
  onDismiss,
}: {
  toast: ToastItem;
  onDismiss: (id: string) => void;
}) {
  const [paused, setPaused] = useState(false);
  const remainingRef = useRef<number>(toast.durationMs);
  const startedAtRef = useRef<number>(Date.now());

  useEffect(() => {
    if (toast.durationMs <= 0 || paused) return;

    startedAtRef.current = Date.now();
    const timer = window.setTimeout(() => {
      onDismiss(toast.id);
    }, remainingRef.current);

    return () => {
      window.clearTimeout(timer);
      const elapsed = Date.now() - startedAtRef.current;
      remainingRef.current = Math.max(0, remainingRef.current - elapsed);
    };
  }, [paused, toast.durationMs, toast.id, onDismiss]);

  return (
    <div
      className={`toast-card ${toast.tone} ${paused ? 'paused' : ''}`}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="toast-body">
        <span>{toast.message}</span>
        <button
          type="button"
          className="btn btn-icon btn-ghost"
          style={{ width: 22, height: 22, padding: 0, flexShrink: 0 }}
          onClick={() => onDismiss(toast.id)}
          aria-label="Tutup notifikasi"
        >
          <X size={12} />
        </button>
      </div>
      {toast.durationMs > 0 && (
        <div className="toast-progress-track" aria-hidden="true">
          <div
            className="toast-progress-line"
            style={{ animationDuration: `${toast.durationMs}ms` }}
          />
        </div>
      )}
    </div>
  );
}

export function ToastContainer({
  toasts,
  liveAnnouncement,
  onDismiss,
}: ToastContainerProps) {
  const regionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = regionRef.current;
    if (!el) return;
    try {
      if (toasts.length > 0) {
        if (typeof el.showPopover === 'function' && !el.matches(':popover-open')) {
          el.showPopover();
        }
      } else if (typeof el.hidePopover === 'function' && el.matches(':popover-open')) {
        el.hidePopover();
      }
    } catch {
      // Fallback gracefully if popover API isn't initialized yet
    }
  }, [toasts.length]);

  return (
    <>
      <p className="sr-only">Notifikasi aplikasi</p>
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>
      <div
        ref={regionRef}
        id="app-toast-region"
        className="toast-region"
        role="region"
        aria-label="Notifications"
        {...({ popover: 'manual' } as Record<string, string>)}
      >
        {toasts.map((toast) => (
          <ToastCard key={toast.id} toast={toast} onDismiss={onDismiss} />
        ))}
      </div>
    </>
  );
}
