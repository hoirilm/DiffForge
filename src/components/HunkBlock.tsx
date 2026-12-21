import { useMemo, useState } from 'react';
import { Check, Pencil, RotateCcw } from 'lucide-react';
import { computeInlineWordDiff, resolveHunkLines } from '../engine/diffEngine';
import { splitHighlightChunks } from '../engine/searchUtils';
import type {
  ChangeSegment,
  HunkChoice,
  HunkChoiceType,
  ViewMode,
  WordToken,
} from '../types/diff';

interface HunkBlockProps {
  segment: ChangeSegment;
  totalHunks: number;
  resolution?: HunkChoice;
  viewMode: Exclude<ViewMode, 'result'>;
  isFocused: boolean;
  isAiBusy: boolean;
  searchQuery?: string;
  searchCaseSensitive?: boolean;
  onChoose: (hunkId: string, choice: HunkChoice) => void;
  onResolveWithAi: (segment: ChangeSegment) => void;
}

function renderHighlightedText(text: string, query: string, caseSensitive: boolean) {
  if (!query) return text;
  const chunks = splitHighlightChunks(text, query, caseSensitive);
  if (chunks.length === 1 && !chunks[0].isMatch) return text;
  return chunks.map((chunk, i) =>
    chunk.isMatch ? (
      <mark key={i} className="search-mark" data-search-match="true">
        {chunk.text}
      </mark>
    ) : (
      <span key={i}>{chunk.text}</span>
    )
  );
}

function renderTokens(tokens: WordToken[], query: string, caseSensitive: boolean) {
  return tokens.map((tok, idx) => {
    const inner = renderHighlightedText(tok.text, query, caseSensitive);
    if (tok.kind === 'removed') {
      return (
        <span key={idx} className="word-del">
          {inner}
        </span>
      );
    }
    if (tok.kind === 'added') {
      return (
        <span key={idx} className="word-add">
          {inner}
        </span>
      );
    }
    return <span key={idx}>{inner}</span>;
  });
}

function statusLabel(choice?: HunkChoiceType): string {
  switch (choice) {
    case 'incoming':
      return 'Incoming dipilih';
    case 'current':
      return 'Current dipilih';
    case 'both-current-first':
      return 'Both (Cur + Inc)';
    case 'both-incoming-first':
      return 'Both (Inc + Cur)';
    case 'custom':
      return 'Edit manual';
    default:
      return 'Pending';
  }
}

export function HunkBlock({
  segment,
  totalHunks,
  resolution,
  viewMode,
  isFocused,
  isAiBusy,
  searchQuery = '',
  searchCaseSensitive = false,
  onChoose,
  onResolveWithAi,
}: HunkBlockProps) {
  const choice = resolution?.choice ?? 'unresolved';
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  const pairedRows = useMemo(() => {
    const maxLen = Math.max(segment.currentLines.length, segment.incomingLines.length);
    const rows: Array<{
      leftNum: number | null;
      leftText: string | null;
      leftTokens?: WordToken[];
      rightNum: number | null;
      rightText: string | null;
      rightTokens?: WordToken[];
    }> = [];

    for (let i = 0; i < maxLen; i += 1) {
      const hasLeft = i < segment.currentLines.length;
      const hasRight = i < segment.incomingLines.length;
      const leftText = hasLeft ? segment.currentLines[i] : null;
      const rightText = hasRight ? segment.incomingLines[i] : null;

      let leftTokens: WordToken[] | undefined;
      let rightTokens: WordToken[] | undefined;
      if (leftText !== null && rightText !== null) {
        const inline = computeInlineWordDiff(leftText, rightText);
        leftTokens = inline.currentTokens;
        rightTokens = inline.incomingTokens;
      }

      rows.push({
        leftNum: hasLeft ? segment.currentStartLine + i : null,
        leftText,
        leftTokens,
        rightNum: hasRight ? segment.incomingStartLine + i : null,
        rightText,
        rightTokens,
      });
    }
    return rows;
  }, [segment]);

  const dimCurrent = choice === 'incoming';
  const dimIncoming = choice === 'current';
  const isResolved = choice !== 'unresolved';

  const openEditor = () => {
    const initial =
      choice === 'custom'
        ? resolution?.customText ?? ''
        : resolveHunkLines(segment, resolution).join('\n');
    setDraft(initial);
    setEditing(true);
  };

  const saveCustom = () => {
    onChoose(segment.id, { choice: 'custom', customText: draft });
    setEditing(false);
  };

  return (
    <section
      id={`diff-${segment.id}`}
      className={`hunk-wrapper ${isFocused ? 'focused' : ''}`}
      aria-label={`Perubahan ${segment.hunkIndex + 1} dari ${totalHunks}`}
    >
      <div className="hunk-toolbar">
        <div className="hunk-meta">
          <span>
            @@ -{segment.currentStartLine},{segment.currentLines.length} +
            {segment.incomingStartLine},{segment.incomingLines.length} @@
          </span>
          <span className={`hunk-status-text ${isResolved ? 'resolved' : ''}`}>
            {isResolved && <Check size={11} />}
            {statusLabel(choice)}
          </span>
          {resolution?.reason && (
            <span className="hunk-reason" title={resolution.reason}>
              · {resolution.source === 'ai' ? 'AI: ' : ''}
              {resolution.reason}
            </span>
          )}
        </div>

        <div className="hunk-actions">
          <button
            type="button"
            className={`btn btn-sm ${choice === 'incoming' ? 'active' : ''}`}
            onClick={() => {
              setEditing(false);
              onChoose(segment.id, { choice: 'incoming' });
            }}
            title="Ambil perubahan Incoming (Left)"
          >
            Incoming
          </button>

          <button
            type="button"
            className={`btn btn-sm ${choice === 'current' ? 'active' : ''}`}
            onClick={() => {
              setEditing(false);
              onChoose(segment.id, { choice: 'current' });
            }}
            title="Ambil perubahan Current (Right)"
          >
            Current
          </button>

          <button
            type="button"
            className={`btn btn-sm ${choice === 'both-current-first' ? 'active' : ''}`}
            onClick={() => {
              setEditing(false);
              onChoose(segment.id, { choice: 'both-current-first' });
            }}
            title="Gabungkan keduanya: Current lalu Incoming"
          >
            Both
          </button>

          {segment.currentLines.length > 0 && segment.incomingLines.length > 0 && (
            <button
              type="button"
              className={`btn btn-sm ${choice === 'both-incoming-first' ? 'active' : ''}`}
              onClick={() => {
                setEditing(false);
                onChoose(segment.id, { choice: 'both-incoming-first' });
              }}
              title="Gabungkan keduanya: Incoming lalu Current"
            >
              Inc + Cur
            </button>
          )}

          <button
            type="button"
            className="btn btn-sm btn-ghost"
            disabled={isAiBusy}
            onClick={() => onResolveWithAi(segment)}
            title="Minta AI (Ollama lokal / BYOK) menyarankan merge untuk blok ini"
          >
            {isAiBusy ? 'AI…' : 'AI'}
          </button>

          <button
            type="button"
            className={`btn btn-sm btn-ghost ${editing || choice === 'custom' ? 'active' : ''}`}
            onClick={openEditor}
            title="Edit manual blok perubahan ini"
          >
            <Pencil size={11} />
            Edit
          </button>

          {isResolved && (
            <button
              type="button"
              className="btn btn-sm btn-icon btn-ghost"
              onClick={() => {
                setEditing(false);
                onChoose(segment.id, { choice: 'unresolved' });
              }}
              title="Reset pilihan blok ini"
              aria-label="Reset pilihan blok ini"
            >
              <RotateCcw size={12} />
            </button>
          )}
        </div>
      </div>

      {viewMode === 'split' ? (
        <div className="split-grid">
          {pairedRows.map((row, idx) => (
            <div key={idx} style={{ display: 'contents' }}>
              <div
                className={`code-line split-left ${
                  row.rightText !== null ? 'add' : 'empty-pad'
                } ${dimIncoming ? 'dimmed' : ''}`}
              >
                <span className="line-num">{row.rightNum ?? ''}</span>
                <span className="line-sign">{row.rightText !== null ? '+' : ''}</span>
                <span className="line-code">
                  {row.rightTokens
                    ? renderTokens(row.rightTokens, searchQuery, searchCaseSensitive)
                    : renderHighlightedText(row.rightText ?? '', searchQuery, searchCaseSensitive)}
                </span>
              </div>

              <div
                className={`code-line ${
                  row.leftText !== null ? 'del' : 'empty-pad'
                } ${dimCurrent ? 'dimmed' : ''}`}
              >
                <span className="line-num">{row.leftNum ?? ''}</span>
                <span className="line-sign">{row.leftText !== null ? '-' : ''}</span>
                <span className="line-code">
                  {row.leftTokens
                    ? renderTokens(row.leftTokens, searchQuery, searchCaseSensitive)
                    : renderHighlightedText(row.leftText ?? '', searchQuery, searchCaseSensitive)}
                </span>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div>
          {segment.incomingLines.map((line, i) => (
            <div
              key={`add-${i}`}
              className={`code-line unified add ${dimIncoming ? 'dimmed' : ''}`}
            >
              <span className="line-num">{segment.incomingStartLine + i}</span>
              <span className="line-num" />
              <span className="line-sign">+</span>
              <span className="line-code">
                {renderHighlightedText(line, searchQuery, searchCaseSensitive)}
              </span>
            </div>
          ))}
          {segment.currentLines.map((line, i) => (
            <div
              key={`del-${i}`}
              className={`code-line unified del ${dimCurrent ? 'dimmed' : ''}`}
            >
              <span className="line-num" />
              <span className="line-num">{segment.currentStartLine + i}</span>
              <span className="line-sign">-</span>
              <span className="line-code">
                {renderHighlightedText(line, searchQuery, searchCaseSensitive)}
              </span>
            </div>
          ))}
        </div>
      )}

      {choice === 'custom' && !editing && (
        <div className="hunk-editor-box">
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)' }}>
            Hasil edit manual:
          </div>
          <pre
            style={{
              margin: 0,
              padding: '8px 10px',
              borderRadius: 4,
              background: 'var(--bg-canvas)',
              border: '1px solid var(--border)',
              fontFamily: 'var(--font-mono)',
              fontSize: 12,
              overflowX: 'auto',
            }}
          >
            {resolution?.customText || '(kosong)'}
          </pre>
        </div>
      )}

      {editing && (
        <div className="hunk-editor-box">
          <label className="field-label" style={{ gap: 4 }}>
            <span>Edit Manual Blok #{segment.hunkIndex + 1}</span>
            <textarea
              className="hunk-textarea scroller"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              spellCheck={false}
            />
          </label>
          <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-sm" onClick={() => setEditing(false)}>
              Batal
            </button>
            <button type="button" className="btn btn-sm btn-primary" onClick={saveCustom}>
              Simpan
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
