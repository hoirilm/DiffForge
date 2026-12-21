import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  Braces,
  Check,
  FileCode2,
  FileSpreadsheet,
  FileText,
  GitCompare,
  Search,
  Trash2,
} from 'lucide-react';
import { findTextMatches } from '../engine/searchUtils';
import { ActionMenu, type ActionMenuItem } from './ActionMenu';
import { FindBar } from './FindBar';

interface TextScratchpadProps {
  incomingText: string;
  currentText: string;
  onIncomingChange: (value: string) => void;
  onCurrentChange: (value: string) => void;
  onCompare: () => void;
  onBeautifyJson: () => void;
  onSwap: () => void;
  onClear: () => void;
  onLoadSample: (kind: 'json' | 'csv') => void;
}

interface ScopedMatch {
  side: 'incoming' | 'current';
  start: number;
  end: number;
  line: number;
}

export function TextScratchpad({
  incomingText,
  currentText,
  onIncomingChange,
  onCurrentChange,
  onCompare,
  onBeautifyJson,
  onSwap,
  onClear,
  onLoadSample,
}: TextScratchpadProps) {
  const incomingRef = useRef<HTMLTextAreaElement>(null);
  const currentRef = useRef<HTMLTextAreaElement>(null);

  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [findScope, setFindScope] = useState<'all' | 'incoming' | 'current'>('all');
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);

  const hasContent = incomingText.length > 0 || currentText.length > 0;
  const hasNonEmptyContent = incomingText.trim().length > 0 || currentText.trim().length > 0;
  const bothFilled = incomingText.length > 0 && currentText.length > 0;
  const normIncoming = incomingText.replace(/\r\n/g, '\n');
  const normCurrent = currentText.replace(/\r\n/g, '\n');
  const isExactIdentical = bothFilled && normIncoming === normCurrent;
  const isWhitespaceOnlyDiff =
    bothFilled && !isExactIdentical && normIncoming.trim() === normCurrent.trim();

  // Cmd/Ctrl + F shortcut to toggle/focus search bar
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setFindOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const matches = useMemo<ScopedMatch[]>(() => {
    if (!findOpen || !findQuery) return [];
    const out: ScopedMatch[] = [];
    if (findScope === 'all' || findScope === 'incoming') {
      for (const m of findTextMatches(incomingText, findQuery, caseSensitive)) {
        out.push({ side: 'incoming', ...m });
      }
    }
    if (findScope === 'all' || findScope === 'current') {
      for (const m of findTextMatches(currentText, findQuery, caseSensitive)) {
        out.push({ side: 'current', ...m });
      }
    }
    return out;
  }, [findOpen, findQuery, caseSensitive, findScope, incomingText, currentText]);

  const safeActiveIdx = matches.length > 0 ? activeMatchIdx % matches.length : 0;
  const activeMatch = matches[safeActiveIdx];

  // Scroll the matching textarea smoothly to the active match line
  const revealMatch = useCallback((match: ScopedMatch | undefined, focusTextarea: boolean) => {
    if (!match) return;
    const ta = match.side === 'incoming' ? incomingRef.current : currentRef.current;
    if (!ta) return;

    const lineHeight = 20;
    const targetScroll = Math.max(0, (match.line - 1) * lineHeight - ta.clientHeight / 2 + 12);
    ta.scrollTop = targetScroll;
    if (focusTextarea) {
      ta.focus({ preventScroll: true });
    }
    ta.setSelectionRange(match.start, match.end);
  }, []);

  // Scroll silently when query changes without stealing focus from search input
  useEffect(() => {
    setActiveMatchIdx(0);
    if (matches[0]) {
      revealMatch(matches[0], false);
    }
  }, [findQuery, caseSensitive, findScope, matches.length, revealMatch]);

  const jumpMatch = (delta: number) => {
    if (matches.length === 0) return;
    const next = (safeActiveIdx + delta + matches.length) % matches.length;
    setActiveMatchIdx(next);
    revealMatch(matches[next], true);
  };

  const menuItems: ActionMenuItem[] = [
    {
      id: 'beautify-json',
      label: 'Beautify JSON',
      icon: <Braces size={13} />,
      disabled: !hasNonEmptyContent,
      onSelect: onBeautifyJson,
    },
    {
      id: 'sample-json',
      label: 'Muat Contoh JSON',
      icon: <FileCode2 size={13} />,
      separatorBefore: true,
      onSelect: () => onLoadSample('json'),
    },
    {
      id: 'sample-csv',
      label: 'Muat Contoh CSV',
      icon: <FileSpreadsheet size={13} />,
      onSelect: () => onLoadSample('csv'),
    },
    {
      id: 'clear',
      label: 'Bersihkan Kedua Kotak',
      icon: <Trash2 size={13} />,
      disabled: !hasContent,
      danger: true,
      separatorBefore: true,
      onSelect: onClear,
    },
  ];

  return (
    <main className="scratchpad-shell">
      <div className="scratchpad-bar">
        <div className="scratchpad-title">
          <FileText size={13} strokeWidth={1.75} />
          <span>Paste dua potongan teks</span>
          {bothFilled &&
            (isExactIdentical ? (
              <span className="verdict-badge identical">
                <Check size={12} strokeWidth={2.2} />
                Identical
              </span>
            ) : (
              <span className="verdict-badge diff">
                <AlertCircle size={12} strokeWidth={2} />
                {isWhitespaceOnlyDiff ? 'Berbeda (spasi/baris baru)' : 'Berbeda'}
              </span>
            ))}
        </div>

        <div className="scratchpad-actions">
          <button
            type="button"
            className={`btn btn-sm btn-ghost ${findOpen ? 'active' : ''}`}
            onClick={() => setFindOpen((prev) => !prev)}
            title="Cari teks (Cmd/Ctrl+F)"
          >
            <Search size={12} />
            Cari
          </button>

          <button
            type="button"
            className="btn btn-sm btn-icon btn-ghost"
            onClick={onSwap}
            disabled={!hasContent}
            title="Tukar teks Incoming & Current"
            aria-label="Tukar teks Incoming dan Current"
          >
            <ArrowLeftRight size={13} />
          </button>

          <ActionMenu title="Aksi & contoh lainnya" items={menuItems} />

          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={onCompare}
            disabled={!hasContent}
          >
            <GitCompare size={12} />
            Bandingkan
          </button>
        </div>
      </div>

      {findOpen && (
        <FindBar
          query={findQuery}
          caseSensitive={caseSensitive}
          matchCount={matches.length}
          activeIndex={safeActiveIdx}
          activeMeta={
            activeMatch
              ? `${activeMatch.side === 'incoming' ? 'Incoming' : 'Current'} baris ${
                  activeMatch.line
                }`
              : undefined
          }
          placeholder="Cari teks di Incoming / Current…"
          scope={findScope}
          onScopeChange={setFindScope}
          onQueryChange={setFindQuery}
          onToggleCaseSensitive={() => setCaseSensitive((prev) => !prev)}
          onPrev={() => jumpMatch(-1)}
          onNext={() => jumpMatch(1)}
          onClose={() => {
            setFindOpen(false);
            setFindQuery('');
          }}
        />
      )}

      <div className="scratchpad-grid">
        <div className="scratchpad-col">
          <div className="scratchpad-col-head">
            <span className="split-col-title">
              <span className="folder-dot incoming" aria-hidden="true" />
              Incoming (Left)
            </span>
            <span className="scratchpad-meta">
              {incomingText ? `${incomingText.split('\n').length} baris` : 'Kosong'}
            </span>
          </div>
          <textarea
            ref={incomingRef}
            className="scratchpad-textarea scroller"
            value={incomingText}
            onChange={(e) => onIncomingChange(e.target.value)}
            placeholder="Paste teks Incoming di sini…"
            spellCheck={false}
            aria-label="Teks Incoming"
          />
        </div>

        <div className="scratchpad-col">
          <div className="scratchpad-col-head">
            <span className="split-col-title">
              <span className="folder-dot current" aria-hidden="true" />
              Current (Right)
            </span>
            <span className="scratchpad-meta">
              {currentText ? `${currentText.split('\n').length} baris` : 'Kosong'}
            </span>
          </div>
          <textarea
            ref={currentRef}
            className="scratchpad-textarea scroller"
            value={currentText}
            onChange={(e) => onCurrentChange(e.target.value)}
            placeholder="Paste teks Current di sini…"
            spellCheck={false}
            aria-label="Teks Current"
          />
        </div>
      </div>
    </main>
  );
}
