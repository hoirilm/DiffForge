import { useMemo, useState } from 'react';
import { splitHighlightChunks } from '../engine/searchUtils';
import {
  applyJsonPathChoice,
  computeCsvTableDiff,
  computeSemanticJsonDiff,
  formatJsonValue,
  type JsonDiffEntry,
} from '../engine/structuredDiff';

function renderHighlighted(text: string, query: string, caseSensitive: boolean) {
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

interface JsonStructuredDiffProps {
  currentText: string;
  incomingText: string;
  mergedText: string;
  searchQuery?: string;
  searchCaseSensitive?: boolean;
  onUpdateMergedText: (nextText: string) => void;
}

export function JsonStructuredDiffView({
  currentText,
  incomingText,
  mergedText,
  searchQuery = '',
  searchCaseSensitive = false,
  onUpdateMergedText,
}: JsonStructuredDiffProps) {
  const [showUnchanged, setShowUnchanged] = useState(false);

  const diff = useMemo(
    () => computeSemanticJsonDiff(currentText, incomingText),
    [currentText, incomingText]
  );

  const visibleEntries = useMemo(
    () =>
      showUnchanged ? diff.entries : diff.entries.filter((e) => e.status !== 'unchanged'),
    [diff.entries, showUnchanged]
  );

  const handleApply = (entry: JsonDiffEntry, side: 'incoming' | 'current') => {
    const base = mergedText || currentText;
    const next = applyJsonPathChoice(base, entry, side);
    if (next !== null) {
      onUpdateMergedText(next);
    }
  };

  if (!diff.valid) {
    return (
      <div style={{ padding: 16, fontSize: 12.5, color: 'var(--text-muted)' }}>
        Salah satu sisi bukan JSON valid. Gunakan tampilan Split atau Unified.
      </div>
    );
  }

  return (
    <div className="structured-wrap">
      <div className="structured-toolbar">
        <span className="structured-meta">
          Semantic JSON · mengabaikan urutan key &amp; spasi ·{' '}
          <strong>{diff.changedCount}</strong> key berbeda
        </span>
        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={showUnchanged}
            onChange={(e) => setShowUnchanged(e.target.checked)}
          />
          Tampilkan key sama
        </label>
      </div>

      {visibleEntries.length === 0 ? (
        <div style={{ padding: 24, textAlign: 'center', fontSize: 12.5, color: 'var(--text-muted)' }}>
          Secara semantik identik (hanya berbeda urutan key atau format spasi).
        </div>
      ) : (
        <div className="structured-table-scroll scroller">
          <table className="structured-table">
            <thead>
              <tr>
                <th style={{ width: 28 }}>St</th>
                <th>Key Path</th>
                <th>Incoming (Left)</th>
                <th>Current (Right)</th>
                <th style={{ width: 150, textAlign: 'right' }}>Resolve</th>
              </tr>
            </thead>
            <tbody>
              {visibleEntries.map((entry) => (
                <tr key={entry.path} className={`row-${entry.status}`}>
                  <td>
                    <span className={`status-letter ${entry.status}`}>
                      {entry.status === 'modified'
                        ? 'M'
                        : entry.status === 'added'
                        ? 'A'
                        : entry.status === 'removed'
                        ? 'D'
                        : '='}
                    </span>
                  </td>
                  <td className="mono-cell path-cell">
                    {renderHighlighted(entry.path, searchQuery, searchCaseSensitive)}
                  </td>
                  <td
                    className={`mono-cell ${
                      entry.status === 'added' || entry.status === 'modified' ? 'cell-add' : ''
                    }`}
                  >
                    {renderHighlighted(
                      formatJsonValue(entry.incomingValue),
                      searchQuery,
                      searchCaseSensitive
                    )}
                  </td>
                  <td
                    className={`mono-cell ${
                      entry.status === 'removed' || entry.status === 'modified' ? 'cell-del' : ''
                    }`}
                  >
                    {renderHighlighted(
                      formatJsonValue(entry.currentValue),
                      searchQuery,
                      searchCaseSensitive
                    )}
                  </td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    {entry.status !== 'unchanged' && (
                      <div style={{ display: 'inline-flex', gap: 4 }}>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => handleApply(entry, 'incoming')}
                          title="Terapkan nilai Incoming ke hasil JSON"
                        >
                          Incoming
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => handleApply(entry, 'current')}
                          title="Pertahankan nilai Current pada hasil JSON"
                        >
                          Current
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

interface CsvStructuredDiffProps {
  currentText: string;
  incomingText: string;
  delimiter: ',' | '\t';
  searchQuery?: string;
  searchCaseSensitive?: boolean;
}

export function CsvStructuredDiffView({
  currentText,
  incomingText,
  delimiter,
  searchQuery = '',
  searchCaseSensitive = false,
}: CsvStructuredDiffProps) {
  const [keyColumn, setKeyColumn] = useState<string>('');
  const [onlyChanged, setOnlyChanged] = useState<boolean>(false);

  const tableDiff = useMemo(
    () =>
      computeCsvTableDiff(currentText, incomingText, {
        delimiter,
        keyColumn: keyColumn || undefined,
      }),
    [currentText, incomingText, delimiter, keyColumn]
  );

  const visibleRows = useMemo(
    () =>
      onlyChanged ? tableDiff.rows.filter((r) => r.status !== 'unchanged') : tableDiff.rows,
    [tableDiff.rows, onlyChanged]
  );

  return (
    <div className="structured-wrap">
      <div className="structured-toolbar">
        <span className="structured-meta">
          Tabel {delimiter === '\t' ? 'TSV' : 'CSV'} · {tableDiff.rows.length} baris ·{' '}
          <strong>{tableDiff.changedRows}</strong> baris berbeda
        </span>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5 }}>
            <span style={{ color: 'var(--text-secondary)' }}>Cocokkan kolom:</span>
            <select
              className="field-input"
              style={{ width: 'auto', height: 24, padding: '0 6px', fontSize: 11.5 }}
              value={keyColumn}
              onChange={(e) => setKeyColumn(e.target.value)}
            >
              <option value="">Urutan baris</option>
              {tableDiff.headers.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>
          </label>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={onlyChanged}
              onChange={(e) => setOnlyChanged(e.target.checked)}
            />
            Hanya baris berubah
          </label>
        </div>
      </div>

      <div className="structured-table-scroll scroller">
        <table className="structured-table">
          <thead>
            <tr>
              <th style={{ width: 28 }}>St</th>
              <th style={{ width: 64 }}>{keyColumn || '#'}</th>
              {tableDiff.headers.map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((row) => (
              <tr key={row.key} className={`row-${row.status}`}>
                <td>
                  <span className={`status-letter ${row.status}`}>
                    {row.status === 'modified'
                      ? 'M'
                      : row.status === 'added'
                      ? 'A'
                      : row.status === 'removed'
                      ? 'D'
                      : '='}
                  </span>
                </td>
                <td className="mono-cell" style={{ color: 'var(--text-muted)' }}>
                  {row.key}
                </td>
                {row.cells.map((cell) => {
                  if (row.status === 'added') {
                    return (
                      <td key={cell.header} className="mono-cell cell-add">
                        {renderHighlighted(cell.incoming ?? '', searchQuery, searchCaseSensitive)}
                      </td>
                    );
                  }
                  if (row.status === 'removed') {
                    return (
                      <td key={cell.header} className="mono-cell cell-del">
                        {renderHighlighted(cell.current ?? '', searchQuery, searchCaseSensitive)}
                      </td>
                    );
                  }
                  if (cell.changed) {
                    return (
                      <td key={cell.header} className="mono-cell cell-changed">
                        <span className="csv-inc">
                          {renderHighlighted(
                            cell.incoming || '∅',
                            searchQuery,
                            searchCaseSensitive
                          )}
                        </span>
                        <span className="csv-arrow">←</span>
                        <span className="csv-cur">
                          {renderHighlighted(
                            cell.current || '∅',
                            searchQuery,
                            searchCaseSensitive
                          )}
                        </span>
                      </td>
                    );
                  }
                  return (
                    <td key={cell.header} className="mono-cell">
                      {renderHighlighted(cell.current ?? '', searchQuery, searchCaseSensitive)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
