import { useEffect, useRef } from 'react';
import { ChevronDown, ChevronUp, Search, X } from 'lucide-react';

interface FindBarProps {
  query: string;
  caseSensitive: boolean;
  matchCount: number;
  activeIndex: number; // 0-based
  activeMeta?: string;
  placeholder?: string;
  scope?: 'all' | 'incoming' | 'current';
  onScopeChange?: (scope: 'all' | 'incoming' | 'current') => void;
  onQueryChange: (q: string) => void;
  onToggleCaseSensitive: () => void;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
}

export function FindBar({
  query,
  caseSensitive,
  matchCount,
  activeIndex,
  activeMeta,
  placeholder = 'Cari teks…',
  scope,
  onScopeChange,
  onQueryChange,
  onToggleCaseSensitive,
  onPrev,
  onNext,
  onClose,
}: FindBarProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (e.shiftKey) onPrev();
      else onNext();
    }
  };

  return (
    <div className="find-bar" role="search" aria-label="Pencarian teks">
      <div className="find-input-wrap">
        <Search size={12} aria-hidden="true" />
        <input
          ref={inputRef}
          type="search"
          className="find-input"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          aria-label="Kata kunci pencarian"
        />
        <button
          type="button"
          className={`find-case-btn ${caseSensitive ? 'active' : ''}`}
          onClick={onToggleCaseSensitive}
          aria-pressed={caseSensitive}
          title="Cocokkan huruf besar/kecil (Case sensitive)"
        >
          Aa
        </button>
      </div>

      {scope && onScopeChange && (
        <div className="segmented" role="tablist" aria-label="Area pencarian">
          {(
            [
              ['all', 'Semua'],
              ['incoming', 'Incoming'],
              ['current', 'Current'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={scope === key}
              className={scope === key ? 'active' : ''}
              onClick={() => onScopeChange(key)}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      <span className="find-count" aria-live="polite">
        {!query
          ? 'Ketik untuk mencari'
          : matchCount === 0
          ? '0 hasil'
          : `${activeIndex + 1} / ${matchCount}${activeMeta ? ` · ${activeMeta}` : ''}`}
      </span>

      <div className="find-nav">
        <button
          type="button"
          className="btn btn-sm btn-icon btn-ghost"
          onClick={onPrev}
          disabled={matchCount === 0}
          title="Hasil sebelumnya (Shift+Enter)"
          aria-label="Hasil sebelumnya"
        >
          <ChevronUp size={13} />
        </button>
        <button
          type="button"
          className="btn btn-sm btn-icon btn-ghost"
          onClick={onNext}
          disabled={matchCount === 0}
          title="Hasil berikutnya (Enter)"
          aria-label="Hasil berikutnya"
        >
          <ChevronDown size={13} />
        </button>
        <button
          type="button"
          className="btn btn-sm btn-icon btn-ghost"
          onClick={onClose}
          title="Tutup pencarian (Esc)"
          aria-label="Tutup pencarian"
        >
          <X size={13} />
        </button>
      </div>
    </div>
  );
}
