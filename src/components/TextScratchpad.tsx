import {
  AlertCircle,
  ArrowLeftRight,
  Braces,
  Check,
  FileText,
  GitCompare,
  Trash2,
} from 'lucide-react';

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
  const hasContent = incomingText.length > 0 || currentText.length > 0;
  const hasNonEmptyContent = incomingText.trim().length > 0 || currentText.trim().length > 0;
  const bothFilled = incomingText.length > 0 && currentText.length > 0;
  const normIncoming = incomingText.replace(/\r\n/g, '\n');
  const normCurrent = currentText.replace(/\r\n/g, '\n');
  const isExactIdentical = bothFilled && normIncoming === normCurrent;
  const isWhitespaceOnlyDiff =
    bothFilled && !isExactIdentical && normIncoming.trim() === normCurrent.trim();

  return (
    <main className="scratchpad-shell">
      <div className="scratchpad-bar">
        <div className="scratchpad-title">
          <FileText size={13} strokeWidth={1.75} />
          <span>Paste dua potongan teks, JSON, CSV, SQL, atau log</span>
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
            className="btn btn-sm btn-ghost"
            onClick={() => onLoadSample('json')}
          >
            Contoh JSON
          </button>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() => onLoadSample('csv')}
          >
            Contoh CSV
          </button>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={onBeautifyJson}
            disabled={!hasNonEmptyContent}
            title="Rapikan format JSON object (indent 2 spasi)"
          >
            <Braces size={12} aria-hidden="true" />
            Beautify JSON
          </button>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={onSwap}
            disabled={!hasContent}
            title="Tukar teks Incoming & Current"
          >
            <ArrowLeftRight size={12} />
            Tukar
          </button>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={onClear}
            disabled={!hasContent}
            title="Kosongkan kedua kotak"
          >
            <Trash2 size={12} />
            Bersihkan
          </button>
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
