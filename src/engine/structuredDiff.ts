export type JsonDiffStatus = 'modified' | 'added' | 'removed' | 'unchanged';

export interface JsonDiffEntry {
  path: string;
  segments: Array<string | number>;
  status: JsonDiffStatus;
  currentValue?: unknown;
  incomingValue?: unknown;
}

export interface JsonDiffResult {
  valid: boolean;
  entries: JsonDiffEntry[];
  changedCount: number;
  currentRoot?: unknown;
  incomingRoot?: unknown;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function formatJsonPath(segments: Array<string | number>): string {
  if (segments.length === 0) return '(root)';
  return segments
    .map((seg, idx) => {
      if (typeof seg === 'number') return `[${seg}]`;
      if (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(seg)) {
        return idx === 0 ? seg : `.${seg}`;
      }
      return `["${seg.replace(/"/g, '\\"')}"]`;
    })
    .join('');
}

export function formatJsonValue(value: unknown): string {
  if (value === undefined) return '—';
  if (typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'number' || typeof value === 'boolean' || value === null) {
    return String(value);
  }
  return JSON.stringify(value);
}

function deepEqualJson(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    return a.every((item, idx) => deepEqualJson(item, b[idx]));
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    const keysA = Object.keys(a);
    const keysB = Object.keys(b);
    if (keysA.length !== keysB.length) return false;
    return keysA.every((k) => Object.prototype.hasOwnProperty.call(b, k) && deepEqualJson(a[k], b[k]));
  }
  return false;
}

/**
 * Compute key-order-independent semantic JSON diff between Current and Incoming text.
 */
export function computeSemanticJsonDiff(
  currentText: string,
  incomingText: string
): JsonDiffResult {
  let currentRoot: unknown;
  let incomingRoot: unknown;
  try {
    currentRoot = JSON.parse(currentText);
    incomingRoot = JSON.parse(incomingText);
  } catch {
    return { valid: false, entries: [], changedCount: 0 };
  }

  const entries: JsonDiffEntry[] = [];

  const walk = (cur: unknown, inc: unknown, segments: Array<string | number>) => {
    if (deepEqualJson(cur, inc)) {
      if (!isPlainObject(cur) && !Array.isArray(cur)) {
        entries.push({
          path: formatJsonPath(segments),
          segments,
          status: 'unchanged',
          currentValue: cur,
          incomingValue: inc,
        });
      }
      return;
    }

    if (isPlainObject(cur) && isPlainObject(inc)) {
      const keys = Array.from(new Set([...Object.keys(cur), ...Object.keys(inc)])).sort((a, b) =>
        a.localeCompare(b)
      );
      for (const key of keys) {
        const hasCur = Object.prototype.hasOwnProperty.call(cur, key);
        const hasInc = Object.prototype.hasOwnProperty.call(inc, key);
        const nextSegs = [...segments, key];
        if (hasCur && !hasInc) {
          entries.push({
            path: formatJsonPath(nextSegs),
            segments: nextSegs,
            status: 'removed',
            currentValue: cur[key],
          });
        } else if (!hasCur && hasInc) {
          entries.push({
            path: formatJsonPath(nextSegs),
            segments: nextSegs,
            status: 'added',
            incomingValue: inc[key],
          });
        } else {
          walk(cur[key], inc[key], nextSegs);
        }
      }
      return;
    }

    if (Array.isArray(cur) && Array.isArray(inc)) {
      const maxLen = Math.max(cur.length, inc.length);
      for (let i = 0; i < maxLen; i += 1) {
        const nextSegs = [...segments, i];
        if (i >= inc.length) {
          entries.push({
            path: formatJsonPath(nextSegs),
            segments: nextSegs,
            status: 'removed',
            currentValue: cur[i],
          });
        } else if (i >= cur.length) {
          entries.push({
            path: formatJsonPath(nextSegs),
            segments: nextSegs,
            status: 'added',
            incomingValue: inc[i],
          });
        } else {
          walk(cur[i], inc[i], nextSegs);
        }
      }
      return;
    }

    entries.push({
      path: formatJsonPath(segments),
      segments,
      status: 'modified',
      currentValue: cur,
      incomingValue: inc,
    });
  };

  walk(currentRoot, incomingRoot, []);
  const changedCount = entries.filter((e) => e.status !== 'unchanged').length;
  return { valid: true, entries, changedCount, currentRoot, incomingRoot };
}

/**
 * Apply a single path choice (take Incoming or keep Current) onto an existing JSON string.
 */
export function applyJsonPathChoice(
  baseJsonText: string,
  entry: JsonDiffEntry,
  side: 'incoming' | 'current'
): string | null {
  try {
    const root = JSON.parse(baseJsonText);
    const desiredValue = side === 'incoming' ? entry.incomingValue : entry.currentValue;
    const shouldDelete =
      (side === 'incoming' && entry.status === 'removed') ||
      (side === 'current' && entry.status === 'added');

    if (entry.segments.length === 0) {
      return JSON.stringify(desiredValue, null, 2) + '\n';
    }

    let cursor: unknown = root;
    for (let i = 0; i < entry.segments.length - 1; i += 1) {
      const seg = entry.segments[i];
      if (isPlainObject(cursor)) {
        const key = String(seg);
        if (!(key in cursor) || cursor[key] === null || typeof cursor[key] !== 'object') {
          cursor[key] = typeof entry.segments[i + 1] === 'number' ? [] : {};
        }
        cursor = cursor[key];
      } else if (Array.isArray(cursor)) {
        const idx = Number(seg);
        if (cursor[idx] === undefined || typeof cursor[idx] !== 'object') {
          cursor[idx] = typeof entry.segments[i + 1] === 'number' ? [] : {};
        }
        cursor = cursor[idx];
      } else {
        return null;
      }
    }

    const last = entry.segments[entry.segments.length - 1];
    if (isPlainObject(cursor)) {
      const key = String(last);
      if (shouldDelete) {
        delete cursor[key];
      } else {
        cursor[key] = desiredValue;
      }
    } else if (Array.isArray(cursor)) {
      const idx = Number(last);
      if (shouldDelete) {
        cursor.splice(idx, 1);
      } else {
        cursor[idx] = desiredValue;
      }
    }

    return JSON.stringify(root, null, 2) + '\n';
  } catch {
    return null;
  }
}

/* ---------------- CSV / TSV Table Diff ---------------- */

export interface CsvCellDiff {
  header: string;
  current?: string;
  incoming?: string;
  changed: boolean;
}

export interface CsvRowDiff {
  key: string;
  status: 'modified' | 'added' | 'removed' | 'unchanged';
  cells: CsvCellDiff[];
}

export interface CsvDiffResult {
  headers: string[];
  rows: CsvRowDiff[];
  changedRows: number;
}

export function isCsvOrTsvPath(path: string): boolean {
  const lower = path.toLowerCase();
  return lower.endsWith('.csv') || lower.endsWith('.tsv');
}

export function parseDelimitedTable(text: string, delimiter: ',' | '\t' = ','): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  const normalized = text.replace(/\r\n/g, '\n');

  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i];
    if (inQuotes) {
      if (ch === '"' && normalized[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  return rows.filter((r) => !(r.length === 1 && r[0] === ''));
}

/**
 * Compare two CSV/TSV strings cell-by-cell, matching either by row index or by a chosen key column.
 */
export function computeCsvTableDiff(
  currentText: string,
  incomingText: string,
  options: { delimiter?: ',' | '\t'; keyColumn?: string } = {}
): CsvDiffResult {
  const delimiter = options.delimiter ?? ',';
  const curTable = parseDelimitedTable(currentText, delimiter);
  const incTable = parseDelimitedTable(incomingText, delimiter);

  const curHeaders = curTable[0] ?? [];
  const incHeaders = incTable[0] ?? [];
  const headers = Array.from(new Set([...curHeaders, ...incHeaders]));

  const curRows = curTable.slice(1);
  const incRows = incTable.slice(1);

  const toRecord = (hdrs: string[], values: string[]) => {
    const rec: Record<string, string> = {};
    hdrs.forEach((h, i) => {
      rec[h] = values[i] ?? '';
    });
    return rec;
  };

  const rows: CsvRowDiff[] = [];

  if (options.keyColumn && headers.includes(options.keyColumn)) {
    const keyCol = options.keyColumn;
    const curMap = new Map<string, Record<string, string>>();
    const incMap = new Map<string, Record<string, string>>();
    const orderedKeys: string[] = [];

    curRows.forEach((r, idx) => {
      const rec = toRecord(curHeaders, r);
      const k = rec[keyCol] || `#cur-${idx + 1}`;
      curMap.set(k, rec);
      orderedKeys.push(k);
    });

    incRows.forEach((r, idx) => {
      const rec = toRecord(incHeaders, r);
      const k = rec[keyCol] || `#inc-${idx + 1}`;
      incMap.set(k, rec);
      if (!curMap.has(k)) orderedKeys.push(k);
    });

    for (const k of orderedKeys) {
      const curRec = curMap.get(k);
      const incRec = incMap.get(k);

      if (curRec && !incRec) {
        rows.push({
          key: k,
          status: 'removed',
          cells: headers.map((h) => ({ header: h, current: curRec[h] ?? '', changed: true })),
        });
      } else if (!curRec && incRec) {
        rows.push({
          key: k,
          status: 'added',
          cells: headers.map((h) => ({ header: h, incoming: incRec[h] ?? '', changed: true })),
        });
      } else if (curRec && incRec) {
        const cells: CsvCellDiff[] = headers.map((h) => {
          const c = curRec[h] ?? '';
          const inc = incRec[h] ?? '';
          return { header: h, current: c, incoming: inc, changed: c !== inc };
        });
        const anyChanged = cells.some((c) => c.changed);
        rows.push({
          key: k,
          status: anyChanged ? 'modified' : 'unchanged',
          cells,
        });
      }
    }
  } else {
    const maxLen = Math.max(curRows.length, incRows.length);
    for (let i = 0; i < maxLen; i += 1) {
      const curRec = i < curRows.length ? toRecord(curHeaders, curRows[i]) : undefined;
      const incRec = i < incRows.length ? toRecord(incHeaders, incRows[i]) : undefined;
      const key = String(i + 1);

      if (curRec && !incRec) {
        rows.push({
          key,
          status: 'removed',
          cells: headers.map((h) => ({ header: h, current: curRec[h] ?? '', changed: true })),
        });
      } else if (!curRec && incRec) {
        rows.push({
          key,
          status: 'added',
          cells: headers.map((h) => ({ header: h, incoming: incRec[h] ?? '', changed: true })),
        });
      } else if (curRec && incRec) {
        const cells: CsvCellDiff[] = headers.map((h) => {
          const c = curRec[h] ?? '';
          const inc = incRec[h] ?? '';
          return { header: h, current: c, incoming: inc, changed: c !== inc };
        });
        rows.push({
          key,
          status: cells.some((c) => c.changed) ? 'modified' : 'unchanged',
          cells,
        });
      }
    }
  }

  return {
    headers,
    rows,
    changedRows: rows.filter((r) => r.status !== 'unchanged').length,
  };
}

export interface BeautifyJsonResult {
  ok: boolean;
  formatted: string;
  changed: boolean;
  error?: string;
}

/**
 * Pretty-print a JSON string with consistent indentation.
 * Leaves empty/whitespace-only text unchanged and returns a parse error for invalid JSON.
 */
export function beautifyJsonText(text: string, indent = 2): BeautifyJsonResult {
  const cleaned = text.replace(/^\uFEFF/, '').trim();
  if (!cleaned) {
    return { ok: true, formatted: text, changed: false };
  }

  try {
    const parsed: unknown = JSON.parse(cleaned);
    const formatted = JSON.stringify(parsed, null, indent);
    const normalizedOriginal = text.replace(/\r\n/g, '\n');
    return {
      ok: true,
      formatted,
      changed: normalizedOriginal !== formatted,
    };
  } catch (err) {
    return {
      ok: false,
      formatted: text,
      changed: false,
      error: err instanceof Error ? err.message : 'Format JSON tidak valid',
    };
  }
}
