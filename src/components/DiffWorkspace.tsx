import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Check,
  Download,
  RotateCcw,
  Trash2,
  UnfoldVertical,
} from 'lucide-react';
import { buildMergedText, countResolvedHunks } from '../engine/diffEngine';
import { downloadSingleMergedFile } from '../engine/exporter';
import { isCsvOrTsvPath, parseDelimitedTable } from '../engine/structuredDiff';
import { HunkBlock } from './HunkBlock';
import { ImageDiffView, isImageFilePath } from './ImageDiffView';
import { CsvStructuredDiffView, JsonStructuredDiffView } from './StructuredDiffView';
import type {
  ChangeSegment,
  CompareMode,
  EqualSegment,
  FileDiffItem,
  FileResolutionState,
  HunkChoice,
  HunkChoiceType,
  SingleFileAction,
  ViewMode,
} from '../types/diff';

interface DiffWorkspaceProps {
  compareMode: CompareMode;
  file: FileDiffItem | null;
  resolution?: FileResolutionState;
  viewMode: ViewMode;
  contextLines: number;
  currentFolderName: string;
  incomingFolderName: string;
  aiBusyHunkKey: string | null;
  onViewModeChange: (mode: ViewMode) => void;
  onChooseHunk: (path: string, hunkId: string, choice: HunkChoice) => void;
  onChooseAllHunks: (path: string, choice: Exclude<HunkChoiceType, 'custom'>) => void;
  onSetSingleFileAction: (path: string, action: SingleFileAction) => void;
  onSetManualOverride: (path: string, text: string | undefined) => void;
  onResolveHunkWithAi: (file: FileDiffItem, segment: ChangeSegment) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function DiffWorkspace({
  compareMode,
  file,
  resolution,
  viewMode,
  contextLines,
  currentFolderName,
  incomingFolderName,
  aiBusyHunkKey,
  onViewModeChange,
  onChooseHunk,
  onChooseAllHunks,
  onSetSingleFileAction,
  onSetManualOverride,
  onResolveHunkWithAi,
}: DiffWorkspaceProps) {
  const [expandedEquals, setExpandedEquals] = useState<Set<number>>(() => new Set());
  const [focusedHunkIdx, setFocusedHunkIdx] = useState<number>(0);

  useEffect(() => {
    setExpandedEquals(new Set());
    setFocusedHunkIdx(0);
  }, [file?.path]);

  useEffect(() => {
    if (!file || file.hunkCount === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.altKey) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setFocusedHunkIdx((prev) => {
          const next = (prev + 1) % file.hunkCount;
          document
            .getElementById(`diff-hunk-${next}`)
            ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          return next;
        });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setFocusedHunkIdx((prev) => {
          const next = (prev - 1 + file.hunkCount) % file.hunkCount;
          document
            .getElementById(`diff-hunk-${next}`)
            ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [file]);

  const mergedPreview = useMemo(() => {
    if (!file || file.isBinary) return '';
    return buildMergedText(file, resolution);
  }, [file, resolution]);

  // Detect optional structured views cleanly (JSON / CSV / Visual SVG) without cluttering regular code files
  const structuredKind = useMemo<'json' | 'csv' | 'tsv' | 'svg' | null>(() => {
    if (!file || file.isBinary || file.status !== 'modified') return null;
    const cur = file.current?.text ?? '';
    const inc = file.incoming?.text ?? '';

    if (file.path.toLowerCase().endsWith('.svg')) return 'svg';
    if (file.path.toLowerCase().endsWith('.tsv')) return 'tsv';
    if (isCsvOrTsvPath(file.path)) return 'csv';

    // Check valid JSON (works even in Quick Paste Teks mode!)
    const trimCur = cur.trim();
    const trimInc = inc.trim();
    if (
      (trimCur.startsWith('{') || trimCur.startsWith('[')) &&
      (trimInc.startsWith('{') || trimInc.startsWith('['))
    ) {
      try {
        JSON.parse(trimCur);
        JSON.parse(trimInc);
        return 'json';
      } catch {
        // Not valid JSON on both sides
      }
    }

    // Auto-detect pasted CSV in scratchpad (2+ rows with >= 2 consistent columns)
    if (file.path === 'pasted.txt' && cur.includes(',') && inc.includes(',')) {
      const curRows = parseDelimitedTable(cur, ',');
      const incRows = parseDelimitedTable(inc, ',');
      if (
        curRows.length >= 2 &&
        incRows.length >= 2 &&
        curRows[0].length >= 2 &&
        curRows.every((r) => r.length === curRows[0].length) &&
        incRows.every((r) => r.length === incRows[0].length)
      ) {
        return 'csv';
      }
    }

    return null;
  }, [file]);

  const effectiveViewMode: ViewMode =
    viewMode === 'structured' && !structuredKind ? 'split' : viewMode;

  if (!file) {
    return (
      <main
        className="diff-pane"
        style={{ alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}
      >
        <div style={{ fontSize: 12.5 }}>Pilih file dari panel kiri untuk melihat perbandingan.</div>
      </main>
    );
  }

  const resolvedHunks = countResolvedHunks(file, resolution);

  const jumpHunk = (delta: number) => {
    if (file.hunkCount === 0) return;
    const next = (focusedHunkIdx + delta + file.hunkCount) % file.hunkCount;
    setFocusedHunkIdx(next);
    document
      .getElementById(`diff-hunk-${next}`)
      ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const renderEqualLines = (
    seg: EqualSegment,
    segIdx: number,
    isFirst: boolean,
    isLast: boolean
  ) => {
    const isExpanded = expandedEquals.has(segIdx);
    const total = seg.lines.length;
    const threshold = contextLines * 2 + 2;

    const renderSlice = (start: number, end: number) => {
      const slice = seg.lines.slice(start, end);
      if (effectiveViewMode === 'split') {
        return (
          <div className="split-grid">
            {slice.map((line, i) => {
              const offset = start + i;
              return (
                <div key={offset} style={{ display: 'contents' }}>
                  <div className="code-line split-left">
                    <span className="line-num">{seg.incomingStartLine + offset}</span>
                    <span className="line-sign" />
                    <span className="line-code">{line}</span>
                  </div>
                  <div className="code-line">
                    <span className="line-num">{seg.currentStartLine + offset}</span>
                    <span className="line-sign" />
                    <span className="line-code">{line}</span>
                  </div>
                </div>
              );
            })}
          </div>
        );
      }

      return (
        <div>
          {slice.map((line, i) => {
            const offset = start + i;
            return (
              <div key={offset} className="code-line unified">
                <span className="line-num">{seg.incomingStartLine + offset}</span>
                <span className="line-num">{seg.currentStartLine + offset}</span>
                <span className="line-sign" />
                <span className="line-code">{line}</span>
              </div>
            );
          })}
        </div>
      );
    };

    if (isExpanded || total <= threshold || file.status === 'unchanged') {
      return <div key={`eq-${segIdx}`}>{renderSlice(0, total)}</div>;
    }

    const headCount = isFirst ? 0 : contextLines;
    const tailCount = isLast ? 0 : contextLines;
    const hiddenCount = total - headCount - tailCount;

    if (hiddenCount <= 0) {
      return <div key={`eq-${segIdx}`}>{renderSlice(0, total)}</div>;
    }

    return (
      <div key={`eq-${segIdx}`}>
        {headCount > 0 && renderSlice(0, headCount)}
        <button
          type="button"
          className="equal-collapse-btn"
          onClick={() =>
            setExpandedEquals((prev) => {
              const next = new Set(prev);
              next.add(segIdx);
              return next;
            })
          }
        >
          <UnfoldVertical size={12} />
          Tampilkan {hiddenCount} baris sama
        </button>
        {tailCount > 0 && renderSlice(total - tailCount, total)}
      </div>
    );
  };

  const renderSingleSideCode = (text: string, variant: 'add' | 'del') => {
    const lines = text.replace(/\r\n/g, '\n').split('\n');
    return (
      <div>
        {lines.map((line, idx) => (
          <div key={idx} className={`code-line unified ${variant}`}>
            <span className="line-num">{variant === 'add' ? idx + 1 : ''}</span>
            <span className="line-num">{variant === 'del' ? idx + 1 : ''}</span>
            <span className="line-sign">{variant === 'add' ? '+' : '-'}</span>
            <span className="line-code">{line}</span>
          </div>
        ))}
      </div>
    );
  };

  const isTextMode = compareMode === 'text';
  const displayName = isTextMode ? 'Perbandingan Teks' : file.path;
  const textCharCount = (file.current?.text ?? file.incoming?.text ?? '').length;
  const textLineCount =
    file.segments.reduce((acc, s) => (s.type === 'equal' ? acc + s.lines.length : acc), 0);

  return (
    <main className="diff-pane">
      <div className="diff-header">
        <div className="diff-file-info">
          <span className={`status-letter ${file.status}`}>
            {file.status === 'modified'
              ? 'M'
              : file.status === 'added'
              ? 'A'
              : file.status === 'removed'
              ? 'D'
              : '='}
          </span>
          <span className="diff-filepath" title={displayName}>
            {displayName}
          </span>
          {file.status === 'unchanged' && (
            <span className="verdict-badge identical">
              <Check size={12} strokeWidth={2.2} />
              Identical
            </span>
          )}
          {file.status === 'modified' && (
            <span className="verdict-badge diff">
              <AlertCircle size={12} strokeWidth={2} />
              Berbeda
            </span>
          )}
          {!file.isBinary && (file.addedLines > 0 || file.removedLines > 0) && (
            <span className="diff-delta">
              <span className="plus">+{file.addedLines}</span>
              <span className="minus">-{file.removedLines}</span>
            </span>
          )}
          {file.status === 'modified' && !file.isBinary && (
            <span className="diff-hunk-progress">
              · {resolvedHunks}/{file.hunkCount} hunk
            </span>
          )}
        </div>

        <div className="diff-controls">
          {file.status === 'modified' && !file.isBinary && (
            <>
              <button
                type="button"
                className="btn btn-sm btn-icon btn-ghost"
                onClick={() => jumpHunk(-1)}
                title="Blok sebelumnya (Alt+↑)"
                aria-label="Blok sebelumnya"
              >
                <ArrowUp size={13} />
              </button>
              <button
                type="button"
                className="btn btn-sm btn-icon btn-ghost"
                onClick={() => jumpHunk(1)}
                title="Blok berikutnya (Alt+↓)"
                aria-label="Blok berikutnya"
              >
                <ArrowDown size={13} />
              </button>

              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onChooseAllHunks(file.path, 'incoming')}
                title="Pilih Incoming untuk semua blok di file ini"
              >
                All Incoming
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onChooseAllHunks(file.path, 'current')}
                title="Pilih Current untuk semua blok di file ini"
              >
                All Current
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onChooseAllHunks(file.path, 'both-current-first')}
                title="Gabungkan keduanya untuk semua blok di file ini"
              >
                All Both
              </button>
              <button
                type="button"
                className="btn btn-sm btn-icon btn-ghost"
                onClick={() => onChooseAllHunks(file.path, 'unresolved')}
                title="Reset pilihan file ini"
                aria-label="Reset pilihan file ini"
              >
                <RotateCcw size={12} />
              </button>

              <div className="segmented" role="tablist" aria-label="Mode tampilan diff">
                <button
                  type="button"
                  role="tab"
                  aria-selected={effectiveViewMode === 'split'}
                  className={effectiveViewMode === 'split' ? 'active' : ''}
                  onClick={() => onViewModeChange('split')}
                >
                  Split
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={effectiveViewMode === 'unified'}
                  className={effectiveViewMode === 'unified' ? 'active' : ''}
                  onClick={() => onViewModeChange('unified')}
                >
                  Unified
                </button>
                {structuredKind && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={effectiveViewMode === 'structured'}
                    className={effectiveViewMode === 'structured' ? 'active' : ''}
                    onClick={() => onViewModeChange('structured')}
                  >
                    {structuredKind === 'json'
                      ? 'JSON'
                      : structuredKind === 'svg'
                      ? 'Visual'
                      : 'Tabel'}
                  </button>
                )}
                <button
                  type="button"
                  role="tab"
                  aria-selected={effectiveViewMode === 'result'}
                  className={effectiveViewMode === 'result' ? 'active' : ''}
                  onClick={() => onViewModeChange('result')}
                >
                  Hasil
                </button>
              </div>
            </>
          )}

          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() => downloadSingleMergedFile(file, resolution)}
            title="Download file hasil merge ini"
          >
            <Download size={12} />
            File
          </button>
        </div>
      </div>

      {(file.status === 'modified' || file.status === 'unchanged') &&
        !file.isBinary &&
        effectiveViewMode === 'split' && (
        <div className="split-columns-header">
          <div className="split-col-label">
            <span className="split-col-title">
              <span className="folder-dot incoming" aria-hidden="true" />
              Incoming (Left)
            </span>
            <span className="split-col-folder">{incomingFolderName}</span>
          </div>
          <div className="split-col-label">
            <span className="split-col-title">
              <span className="folder-dot current" aria-hidden="true" />
              Current (Right)
            </span>
            <span className="split-col-folder">{currentFolderName}</span>
          </div>
        </div>
      )}

      <div className="diff-content scroller">
        {file.isBinary && isImageFilePath(file.path) ? (
          <ImageDiffView
            file={file}
            fileAction={resolution?.fileAction}
            onSetSingleFileAction={onSetSingleFileAction}
          />
        ) : file.isBinary ? (
          <div className="file-action-banner">
            <div>
              <div className="banner-title">File Biner — {file.name}</div>
              <div className="banner-desc">
                Incoming: {file.incoming ? formatBytes(file.incoming.size) : 'Tidak ada'} · Current:{' '}
                {file.current ? formatBytes(file.current.size) : 'Tidak ada'}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {file.incoming && (
                <button
                  type="button"
                  className={`btn btn-sm ${
                    resolution?.fileAction === 'incoming' ? 'active' : ''
                  }`}
                  onClick={() => onSetSingleFileAction(file.path, 'incoming')}
                >
                  Gunakan Incoming
                </button>
              )}
              {file.current && (
                <button
                  type="button"
                  className={`btn btn-sm ${
                    resolution?.fileAction === 'current' ? 'active' : ''
                  }`}
                  onClick={() => onSetSingleFileAction(file.path, 'current')}
                >
                  Pertahankan Current
                </button>
              )}
              {file.status === 'removed' && (
                <button
                  type="button"
                  className={`btn btn-sm btn-danger ${
                    resolution?.fileAction === 'delete' ? 'active' : ''
                  }`}
                  onClick={() => onSetSingleFileAction(file.path, 'delete')}
                >
                  <Trash2 size={12} />
                  Hapus dari Current
                </button>
              )}
            </div>
          </div>
        ) : file.status === 'added' ? (
          <>
            <div className="file-action-banner">
              <div>
                <div className="banner-title">Hanya ada di Incoming</div>
                <div className="banner-desc">
                  File baru dari <code>{incomingFolderName}</code>. Salin ke Current atau abaikan?
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className={`btn btn-sm ${
                    resolution?.fileAction === 'incoming' ? 'active' : ''
                  }`}
                  onClick={() => onSetSingleFileAction(file.path, 'incoming')}
                >
                  Salin ke Current
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${resolution?.fileAction === 'skip' ? 'active' : ''}`}
                  onClick={() => onSetSingleFileAction(file.path, 'skip')}
                >
                  Abaikan
                </button>
              </div>
            </div>
            {renderSingleSideCode(file.incoming?.text ?? '', 'add')}
          </>
        ) : file.status === 'removed' ? (
          <>
            <div className="file-action-banner">
              <div>
                <div className="banner-title">Hanya ada di Current</div>
                <div className="banner-desc">
                  Tidak ada di <code>{incomingFolderName}</code>. Pertahankan atau hapus?
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className={`btn btn-sm ${
                    resolution?.fileAction === 'current' ? 'active' : ''
                  }`}
                  onClick={() => onSetSingleFileAction(file.path, 'current')}
                >
                  Pertahankan
                </button>
                <button
                  type="button"
                  className={`btn btn-sm btn-danger ${
                    resolution?.fileAction === 'delete' ? 'active' : ''
                  }`}
                  onClick={() => onSetSingleFileAction(file.path, 'delete')}
                >
                  <Trash2 size={12} />
                  Hapus
                </button>
              </div>
            </div>
            {renderSingleSideCode(file.current?.text ?? '', 'del')}
          </>
        ) : file.status === 'unchanged' ? (
          <div>
            <div className="file-action-banner identical">
              <div className="identical-banner-row">
                <Check size={14} strokeWidth={2.2} />
                <span>
                  <strong>Identical</strong> — {isTextMode ? 'Teks' : 'Isi file'} Incoming dan
                  Current sama persis ({textLineCount} baris · {textCharCount} karakter).
                </span>
              </div>
            </div>
            {file.segments.map((seg, idx) =>
              seg.type === 'equal' ? renderEqualLines(seg, idx, true, true) : null
            )}
          </div>
        ) : effectiveViewMode === 'structured' && structuredKind === 'json' ? (
          <JsonStructuredDiffView
            currentText={file.current?.text ?? ''}
            incomingText={file.incoming?.text ?? ''}
            mergedText={mergedPreview}
            onUpdateMergedText={(nextText) => onSetManualOverride(file.path, nextText)}
          />
        ) : effectiveViewMode === 'structured' &&
          (structuredKind === 'csv' || structuredKind === 'tsv') ? (
          <CsvStructuredDiffView
            currentText={file.current?.text ?? ''}
            incomingText={file.incoming?.text ?? ''}
            delimiter={structuredKind === 'tsv' ? '\t' : ','}
          />
        ) : effectiveViewMode === 'structured' && structuredKind === 'svg' ? (
          <ImageDiffView
            file={file}
            fileAction={resolution?.fileAction}
            onSetSingleFileAction={onSetSingleFileAction}
          />
        ) : effectiveViewMode === 'result' ? (
          <div className="result-editor-wrap">
            <div className="result-banner">
              <span>
                {resolution?.manualOverrideText !== undefined ? (
                  <>Edit manual aktif</>
                ) : (
                  <>
                    Hasil merge ({resolvedHunks}/{file.hunkCount} blok dipilih) — dapat diedit
                    langsung
                  </>
                )}
              </span>
              {resolution?.manualOverrideText !== undefined && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => onSetManualOverride(file.path, undefined)}
                >
                  <RotateCcw size={12} />
                  Kembali ke Pilihan Hunk
                </button>
              )}
            </div>
            <textarea
              className="result-textarea scroller"
              value={mergedPreview}
              onChange={(e) => onSetManualOverride(file.path, e.target.value)}
              spellCheck={false}
              aria-label="Editor hasil merge file"
            />
          </div>
        ) : (
          <div>
            {file.segments.map((seg, idx) => {
              if (seg.type === 'equal') {
                return renderEqualLines(seg, idx, idx === 0, idx === file.segments.length - 1);
              }
              return (
                <HunkBlock
                  key={seg.id}
                  segment={seg}
                  totalHunks={file.hunkCount}
                  resolution={resolution?.hunkChoices[seg.id]}
                  viewMode={effectiveViewMode === 'unified' ? 'unified' : 'split'}
                  isFocused={focusedHunkIdx === seg.hunkIndex}
                  isAiBusy={aiBusyHunkKey === `${file.path}::${seg.id}`}
                  onChoose={(hunkId, choice) => onChooseHunk(file.path, hunkId, choice)}
                  onResolveWithAi={(segment) => onResolveHunkWithAi(file, segment)}
                />
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
