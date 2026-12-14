import { useCallback, useState } from 'react';

export interface ToastItem {
  id: string;
  message: string;
  tone: 'info' | 'success' | 'warning' | 'error';
  durationMs: number;
}

function announceToScreenReader(message: string) {
  const docWithNotify = document as Document & {
    ariaNotify?: (text: string, options?: { priority?: 'normal' | 'high' }) => void;
  };
  if (typeof docWithNotify.ariaNotify === 'function') {
    docWithNotify.ariaNotify(message, { priority: 'normal' });
  }
}

export function useToast() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (message: string, tone: ToastItem['tone'] = 'info', autoDismissMs = 5000) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [
        ...prev.slice(-3),
        { id, message, tone, durationMs: autoDismissMs },
      ]);
      announceToScreenReader(message);
      setLiveAnnouncement(message);
    },
    []
  );

  return {
    toasts,
    liveAnnouncement,
    pushToast,
    dismissToast,
  };
}
