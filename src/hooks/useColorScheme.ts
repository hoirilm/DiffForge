import { useCallback, useEffect, useState } from 'react';

type StoredScheme = 'light' | 'dark' | null;

function getSystemScheme(): 'light' | 'dark' {
  if (typeof window === 'undefined' || !window.matchMedia) return 'dark';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function readStoredScheme(): StoredScheme {
  try {
    const val = localStorage.getItem('color-scheme');
    if (val === 'light' || val === 'dark') return val;
    return null;
  } catch {
    return null;
  }
}

function applyMetaScheme(stored: StoredScheme) {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (meta) {
    meta.content = stored ?? 'light dark';
  }
}

/**
 * Two-state dark mode toggle following modern color-scheme guidance:
 * - Default follows OS preference (`light dark`).
 * - Toggling flips the currently rendered scheme; reverting back to match OS removes storage.
 * - Syncs across tabs via `storage` event without retroactively clearing stored pins.
 */
export function useColorScheme() {
  const [stored, setStored] = useState<StoredScheme>(() => readStoredScheme());
  const [system, setSystem] = useState<'light' | 'dark'>(() => getSystemScheme());

  const resolved: 'light' | 'dark' = stored ?? system;

  useEffect(() => {
    applyMetaScheme(stored);
  }, [stored]);

  useEffect(() => {
    const mql = window.matchMedia('(prefers-color-scheme: dark)');
    const onMediaChange = (e: MediaQueryListEvent) => {
      setSystem(e.matches ? 'dark' : 'light');
    };
    mql.addEventListener('change', onMediaChange);

    const onStorage = (e: StorageEvent) => {
      if (e.key === 'color-scheme') {
        const next = readStoredScheme();
        setStored(next);
        applyMetaScheme(next);
      }
    };
    window.addEventListener('storage', onStorage);

    return () => {
      mql.removeEventListener('change', onMediaChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const toggleScheme = useCallback(() => {
    const currentSystem = getSystemScheme();
    const currentRendered = readStoredScheme() ?? currentSystem;
    const target: 'light' | 'dark' = currentRendered === 'dark' ? 'light' : 'dark';

    const nextStored: StoredScheme = target === currentSystem ? null : target;
    try {
      if (nextStored === null) {
        localStorage.removeItem('color-scheme');
      } else {
        localStorage.setItem('color-scheme', nextStored);
      }
    } catch {
      // Still apply even if storage is unavailable
    }
    setStored(nextStored);
    applyMetaScheme(nextStored);
  }, []);

  return {
    resolvedScheme: resolved,
    isPinned: stored !== null,
    toggleScheme,
  };
}
