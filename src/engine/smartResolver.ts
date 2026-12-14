import type {
  ChangeSegment,
  FileDiffItem,
  FileResolutionState,
  HunkChoice,
  SmartResolveOptions,
} from '../types/diff';

export interface SmartResolveSummary {
  nextResolutions: Record<string, FileResolutionState>;
  resolvedHunks: number;
  remainingConflicts: number;
  resolvedFiles: number;
  breakdown: {
    whitespace: number;
    pureAddition: number;
    importMerge: number;
    envMerge: number;
    jsonMerge: number;
    presetRule: number;
    newFilesCopied: number;
    currentFilesKept: number;
  };
}

function normalizeWhitespaceLines(lines: string[]): string {
  return lines
    .map((l) => l.trim().replace(/\s+/g, ' '))
    .filter((l) => l.length > 0)
    .join('\n');
}

const IMPORT_LINE_RE =
  /^(import\s.+|from\s.+|export\s+\{?.+\}?\s+from\s.+|const\s+.+=\s*require\(.+\);?|use\s+[\w:\\]+;|#include\s+.+)$/;

function isImportBlock(lines: string[]): boolean {
  const nonEmpty = lines.map((l) => l.trim()).filter(Boolean);
  if (nonEmpty.length === 0) return false;
  return nonEmpty.every((l) => IMPORT_LINE_RE.test(l));
}

function mergeUniqueLines(currentLines: string[], incomingLines: string[]): string[] {
  const seen = new Set<string>();
  const merged: string[] = [];
  for (const line of [...currentLines, ...incomingLines]) {
    const key = line.trim();
    if (key === '') continue;
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(line);
    }
  }
  return merged;
}

function isEnvFile(path: string): boolean {
  const name = path.split('/').pop()?.toLowerCase() ?? '';
  return (
    name === '.env' ||
    name.startsWith('.env.') ||
    name.endsWith('.env') ||
    name.endsWith('.env.example') ||
    name.endsWith('.properties')
  );
}

function parseEnvKeyValue(line: string): { key: string; value: string } | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) return null;
  const eq = trimmed.indexOf('=');
  if (eq <= 0) return null;
  const key = trimmed.slice(0, eq).trim();
  if (!/^[A-Za-z_][A-Za-z0-9_.-]*$/.test(key)) return null;
  return { key, value: trimmed.slice(eq + 1) };
}

function tryMergeEnvHunk(currentLines: string[], incomingLines: string[]): string[] | null {
  const curMap = new Map<string, string>();
  const incMap = new Map<string, string>();

  for (const line of currentLines) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const kv = parseEnvKeyValue(line);
    if (!kv) return null;
    curMap.set(kv.key, kv.value);
  }
  for (const line of incomingLines) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const kv = parseEnvKeyValue(line);
    if (!kv) return null;
    incMap.set(kv.key, kv.value);
  }

  if (curMap.size === 0 && incMap.size === 0) return null;

  // If any shared key has a different value, it's a real conflict -> do not auto-merge
  for (const [key, val] of curMap.entries()) {
    if (incMap.has(key) && incMap.get(key) !== val) {
      return null;
    }
  }

  // Disjoint or identical values -> merge cleanly
  const out = [...currentLines];
  for (const line of incomingLines) {
    const kv = parseEnvKeyValue(line);
    if (kv && !curMap.has(kv.key)) {
      out.push(line);
    }
  }
  return out;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * Recursively merge two JSON objects only when overlapping leaf keys are identical (zero conflicts).
 * Returns null if any leaf key has conflicting values.
 */
function deepMergeJsonDisjoint(
  currentVal: unknown,
  incomingVal: unknown
): { ok: true; value: unknown } | { ok: false } {
  if (Object.is(currentVal, incomingVal)) {
    return { ok: true, value: currentVal };
  }
  if (isPlainObject(currentVal) && isPlainObject(incomingVal)) {
    const result: Record<string, unknown> = { ...currentVal };
    for (const [k, v] of Object.entries(incomingVal)) {
      if (!(k in result)) {
        result[k] = v;
      } else {
        const sub = deepMergeJsonDisjoint(result[k], v);
        if (!sub.ok) return { ok: false };
        result[k] = sub.value;
      }
    }
    return { ok: true, value: result };
  }
  return { ok: false };
}

function trySmartJsonMerge(file: FileDiffItem): string | null {
  if (!file.path.toLowerCase().endsWith('.json')) return null;
  if (!file.current?.text || !file.incoming?.text) return null;
  try {
    const curObj = JSON.parse(file.current.text);
    const incObj = JSON.parse(file.incoming.text);
    if (!isPlainObject(curObj) || !isPlainObject(incObj)) return null;
    const merged = deepMergeJsonDisjoint(curObj, incObj);
    if (!merged.ok) return null;
    const trailing = file.hasTrailingNewlineCurrent || file.hasTrailingNewlineIncoming ? '\n' : '';
    return JSON.stringify(merged.value, null, 2) + trailing;
  } catch {
    return null;
  }
}

function resolveHunkSmart(
  file: FileDiffItem,
  seg: ChangeSegment,
  options: SmartResolveOptions
): { choice: HunkChoice; category: keyof SmartResolveSummary['breakdown'] } | null {
  // 1. Whitespace-only difference -> keep Current cleanly
  if (
    seg.currentLines.length > 0 &&
    seg.incomingLines.length > 0 &&
    normalizeWhitespaceLines(seg.currentLines) === normalizeWhitespaceLines(seg.incomingLines)
  ) {
    return {
      choice: { choice: 'current', reason: 'whitespace-only', source: 'smart' },
      category: 'whitespace',
    };
  }

  // 2. Pure addition (Incoming adds lines without deleting Current lines)
  if (seg.currentLines.length === 0 && seg.incomingLines.length > 0) {
    return {
      choice: { choice: 'incoming', reason: 'pure addition', source: 'smart' },
      category: 'pureAddition',
    };
  }

  // 3. Import block smart merge (both sides are import/require lines)
  if (isImportBlock(seg.currentLines) && isImportBlock(seg.incomingLines)) {
    const merged = mergeUniqueLines(seg.currentLines, seg.incomingLines);
    return {
      choice: {
        choice: 'custom',
        customText: merged.join('\n'),
        reason: 'import merge',
        source: 'smart',
      },
      category: 'importMerge',
    };
  }

  // 4. .env / .properties disjoint key-value merge
  if (isEnvFile(file.path)) {
    const envMerged = tryMergeEnvHunk(seg.currentLines, seg.incomingLines);
    if (envMerged) {
      return {
        choice: {
          choice: 'custom',
          customText: envMerged.join('\n'),
          reason: 'env key merge',
          source: 'smart',
        },
        category: 'envMerge',
      };
    }
  }

  // 5. Preset-driven rules for remaining substantive diffs
  if (options.preset === 'prefer-incoming') {
    return {
      choice: { choice: 'incoming', reason: 'prefer incoming', source: 'smart' },
      category: 'presetRule',
    };
  }

  if (options.preset === 'additive-only') {
    return {
      choice: { choice: 'current', reason: 'keep current', source: 'smart' },
      category: 'presetRule',
    };
  }

  // 'safe' preset: leave genuine substantive conflicts unresolved for human/AI review
  return null;
}

/**
 * Deterministic, offline Smart Auto-Resolve engine.
 * Can be called for both live dry-run preview and actual execution.
 */
export function runSmartAutoResolve(
  files: FileDiffItem[],
  currentResolutions: Record<string, FileResolutionState>,
  options: SmartResolveOptions
): SmartResolveSummary {
  const nextResolutions: Record<string, FileResolutionState> = {};
  for (const [k, v] of Object.entries(currentResolutions)) {
    nextResolutions[k] = {
      ...v,
      hunkChoices: { ...v.hunkChoices },
    };
  }

  const breakdown: SmartResolveSummary['breakdown'] = {
    whitespace: 0,
    pureAddition: 0,
    importMerge: 0,
    envMerge: 0,
    jsonMerge: 0,
    presetRule: 0,
    newFilesCopied: 0,
    currentFilesKept: 0,
  };

  let resolvedHunks = 0;
  let remainingConflicts = 0;
  let resolvedFiles = 0;

  for (const file of files) {
    if (file.status === 'unchanged') continue;

    const existing = nextResolutions[file.path] ?? { hunkChoices: {} };

    // Handle Incoming-only files (A)
    if (file.status === 'added') {
      const alreadyDone = Boolean(existing.fileAction && existing.fileAction !== 'pending');
      if (!alreadyDone || options.overwriteExisting) {
        if (options.copyNewIncomingFiles) {
          nextResolutions[file.path] = { ...existing, fileAction: 'incoming' };
          breakdown.newFilesCopied += 1;
          resolvedFiles += 1;
        } else {
          remainingConflicts += 1;
        }
      }
      continue;
    }

    // Handle Current-only files (D) — never auto-delete
    if (file.status === 'removed') {
      const alreadyDone = Boolean(existing.fileAction && existing.fileAction !== 'pending');
      if (!alreadyDone || options.overwriteExisting) {
        if (options.keepCurrentOnlyFiles) {
          nextResolutions[file.path] = { ...existing, fileAction: 'current' };
          breakdown.currentFilesKept += 1;
          resolvedFiles += 1;
        } else {
          remainingConflicts += 1;
        }
      }
      continue;
    }

    // Handle Binary modified files
    if (file.isBinary) {
      const alreadyDone = Boolean(existing.fileAction && existing.fileAction !== 'pending');
      if (!alreadyDone || options.overwriteExisting) {
        if (options.preset === 'prefer-incoming') {
          nextResolutions[file.path] = { ...existing, fileAction: 'incoming' };
          breakdown.presetRule += 1;
          resolvedFiles += 1;
        } else if (options.preset === 'additive-only') {
          nextResolutions[file.path] = { ...existing, fileAction: 'current' };
          breakdown.presetRule += 1;
          resolvedFiles += 1;
        } else {
          remainingConflicts += 1;
        }
      }
      continue;
    }

    // Handle Text modified files: check whole-file disjoint JSON merge first in safe/additive mode
    const hasManualOverride = existing.manualOverrideText !== undefined;
    if (hasManualOverride && !options.overwriteExisting) continue;

    const anyExistingHunk = Object.values(existing.hunkChoices).some(
      (c) => c.choice !== 'unresolved'
    );
    if (!anyExistingHunk || options.overwriteExisting) {
      const smartJson = trySmartJsonMerge(file);
      if (smartJson !== null && options.preset !== 'prefer-incoming') {
        nextResolutions[file.path] = {
          hunkChoices: {},
          manualOverrideText: smartJson,
        };
        breakdown.jsonMerge += file.hunkCount;
        resolvedHunks += file.hunkCount;
        continue;
      }
    }

    const updatedHunks = { ...existing.hunkChoices };
    let fileChanged = false;

    for (const seg of file.segments) {
      if (seg.type !== 'change') continue;
      const prevChoice = updatedHunks[seg.id]?.choice;
      const alreadyResolved = Boolean(prevChoice && prevChoice !== 'unresolved');

      if (alreadyResolved && !options.overwriteExisting) continue;

      const decision = resolveHunkSmart(file, seg, options);
      if (decision) {
        updatedHunks[seg.id] = decision.choice;
        breakdown[decision.category] += 1;
        resolvedHunks += 1;
        fileChanged = true;
      } else {
        remainingConflicts += 1;
      }
    }

    if (fileChanged) {
      nextResolutions[file.path] = {
        ...existing,
        manualOverrideText: undefined,
        hunkChoices: updatedHunks,
      };
    }
  }

  return {
    nextResolutions,
    resolvedHunks,
    remainingConflicts,
    resolvedFiles,
    breakdown,
  };
}
