import { diffLines, diffWordsWithSpace } from 'diff';
import type {
  ChangeSegment,
  DiffSegment,
  FileDiffItem,
  FileResolutionState,
  HunkChoice,
  WordToken,
} from '../types/diff';

/**
 * Split text into lines without losing empty-line fidelity, while tracking trailing newline.
 */
export function splitLinesWithMeta(text: string): {
  lines: string[];
  hasTrailingNewline: boolean;
} {
  if (text.length === 0) {
    return { lines: [], hasTrailingNewline: false };
  }
  const normalized = text.replace(/\r\n/g, '\n');
  const hasTrailingNewline = normalized.endsWith('\n');
  const trimmed = hasTrailingNewline ? normalized.slice(0, -1) : normalized;
  return {
    lines: trimmed.length === 0 ? [''] : trimmed.split('\n'),
    hasTrailingNewline,
  };
}

function extractLinesFromChunk(value: string): string[] {
  if (!value) return [];
  const normalized = value.replace(/\r\n/g, '\n');
  const parts = normalized.split('\n');
  if (parts.length > 0 && parts[parts.length - 1] === '') {
    parts.pop();
  }
  return parts;
}

/**
 * Compute ordered diff segments (equal blocks and change hunks) between Current and Incoming text.
 */
export function computeDiffSegments(
  currentText: string,
  incomingText: string,
  ignoreWhitespace = false
): {
  segments: DiffSegment[];
  hunkCount: number;
  addedLines: number;
  removedLines: number;
} {
  const normCurrent = currentText.replace(/\r\n/g, '\n');
  const normIncoming = incomingText.replace(/\r\n/g, '\n');

  if (normCurrent === normIncoming) {
    const { lines } = splitLinesWithMeta(normCurrent);
    return {
      segments:
        lines.length > 0
          ? [
              {
                type: 'equal',
                lines,
                currentStartLine: 1,
                incomingStartLine: 1,
              },
            ]
          : [],
      hunkCount: 0,
      addedLines: 0,
      removedLines: 0,
    };
  }

  const rawChanges = diffLines(normCurrent, normIncoming, {
    ignoreWhitespace,
  });

  const segments: DiffSegment[] = [];
  let currentLine = 1;
  let incomingLine = 1;
  let hunkIndex = 0;
  let addedLines = 0;
  let removedLines = 0;

  let i = 0;
  while (i < rawChanges.length) {
    const part = rawChanges[i];

    if (!part.added && !part.removed) {
      const lines = extractLinesFromChunk(part.value);
      if (lines.length > 0) {
        segments.push({
          type: 'equal',
          lines,
          currentStartLine: currentLine,
          incomingStartLine: incomingLine,
        });
        currentLine += lines.length;
        incomingLine += lines.length;
      }
      i += 1;
      continue;
    }

    // Group adjacent removed + added chunks into a single Git-style change hunk
    const currentLines: string[] = [];
    const incomingLines: string[] = [];
    const hunkCurrentStart = currentLine;
    const hunkIncomingStart = incomingLine;

    while (i < rawChanges.length && (rawChanges[i].added || rawChanges[i].removed)) {
      const chunk = rawChanges[i];
      const chunkLines = extractLinesFromChunk(chunk.value);
      if (chunk.removed) {
        currentLines.push(...chunkLines);
        currentLine += chunkLines.length;
        removedLines += chunkLines.length;
      } else if (chunk.added) {
        incomingLines.push(...chunkLines);
        incomingLine += chunkLines.length;
        addedLines += chunkLines.length;
      }
      i += 1;
    }

    if (currentLines.length > 0 || incomingLines.length > 0) {
      const seg: ChangeSegment = {
        type: 'change',
        id: `hunk-${hunkIndex}`,
        hunkIndex,
        currentLines,
        incomingLines,
        currentStartLine: hunkCurrentStart,
        incomingStartLine: hunkIncomingStart,
      };
      segments.push(seg);
      hunkIndex += 1;
    }
  }

  return {
    segments,
    hunkCount: hunkIndex,
    addedLines,
    removedLines,
  };
}

/**
 * Word-level intra-line diff for crisp visual highlighting on modified line pairs.
 */
export function computeInlineWordDiff(
  currentLine: string,
  incomingLine: string
): { currentTokens: WordToken[]; incomingTokens: WordToken[] } {
  // Skip expensive word diff for extremely long minified lines
  if (currentLine.length + incomingLine.length > 2000) {
    return {
      currentTokens: [{ text: currentLine, kind: 'removed' }],
      incomingTokens: [{ text: incomingLine, kind: 'added' }],
    };
  }

  const parts = diffWordsWithSpace(currentLine, incomingLine);
  const currentTokens: WordToken[] = [];
  const incomingTokens: WordToken[] = [];

  for (const part of parts) {
    if (part.removed) {
      currentTokens.push({ text: part.value, kind: 'removed' });
    } else if (part.added) {
      incomingTokens.push({ text: part.value, kind: 'added' });
    } else {
      currentTokens.push({ text: part.value, kind: 'equal' });
      incomingTokens.push({ text: part.value, kind: 'equal' });
    }
  }

  return { currentTokens, incomingTokens };
}

/**
 * Resolve lines for a single change hunk based on the user's Git-style selection.
 */
export function resolveHunkLines(
  segment: ChangeSegment,
  resolution?: HunkChoice
): string[] {
  const choice = resolution?.choice ?? 'unresolved';
  switch (choice) {
    case 'current':
    case 'unresolved':
      return segment.currentLines;
    case 'incoming':
      return segment.incomingLines;
    case 'both-current-first':
      return [...segment.currentLines, ...segment.incomingLines];
    case 'both-incoming-first':
      return [...segment.incomingLines, ...segment.currentLines];
    case 'custom': {
      const text = resolution?.customText ?? '';
      if (text === '') return [];
      return text.replace(/\r\n/g, '\n').split('\n');
    }
  }
}

/**
 * Build the complete merged text output for a FileDiffItem given its FileResolutionState.
 */
export function buildMergedText(
  file: FileDiffItem,
  resolution?: FileResolutionState
): string {
  if (resolution?.manualOverrideText !== undefined) {
    return resolution.manualOverrideText;
  }

  if (file.status === 'unchanged') {
    return file.current?.text ?? file.incoming?.text ?? '';
  }

  if (file.status === 'added') {
    return file.incoming?.text ?? '';
  }

  if (file.status === 'removed') {
    return file.current?.text ?? '';
  }

  const outLines: string[] = [];
  let tookIncoming = false;

  for (const segment of file.segments) {
    if (segment.type === 'equal') {
      outLines.push(...segment.lines);
    } else {
      const choice = resolution?.hunkChoices[segment.id];
      if (
        choice?.choice === 'incoming' ||
        choice?.choice === 'both-current-first' ||
        choice?.choice === 'both-incoming-first'
      ) {
        tookIncoming = true;
      }
      outLines.push(...resolveHunkLines(segment, choice));
    }
  }

  if (outLines.length === 0) {
    return '';
  }

  const shouldEndWithNewline = tookIncoming
    ? file.hasTrailingNewlineIncoming || file.hasTrailingNewlineCurrent
    : file.hasTrailingNewlineCurrent;

  return outLines.join('\n') + (shouldEndWithNewline ? '\n' : '');
}

/**
 * Determine whether a file has all its differences explicitly resolved by the user.
 */
export function isFileResolved(
  file: FileDiffItem,
  resolution?: FileResolutionState
): boolean {
  if (file.status === 'unchanged') return true;
  if (!resolution) return false;

  if (resolution.manualOverrideText !== undefined) return true;

  if (file.status === 'added' || file.status === 'removed' || file.isBinary) {
    return Boolean(resolution.fileAction && resolution.fileAction !== 'pending');
  }

  if (file.hunkCount === 0) return true;

  let resolvedCount = 0;
  for (const seg of file.segments) {
    if (seg.type === 'change') {
      const c = resolution.hunkChoices[seg.id]?.choice;
      if (c && c !== 'unresolved') {
        resolvedCount += 1;
      }
    }
  }
  return resolvedCount === file.hunkCount;
}

/**
 * Count how many hunks in a modified text file are resolved.
 */
export function countResolvedHunks(
  file: FileDiffItem,
  resolution?: FileResolutionState
): number {
  if (file.status !== 'modified' || file.isBinary) return 0;
  if (resolution?.manualOverrideText !== undefined) return file.hunkCount;
  if (!resolution) return 0;

  let count = 0;
  for (const seg of file.segments) {
    if (seg.type === 'change') {
      const c = resolution.hunkChoices[seg.id]?.choice;
      if (c && c !== 'unresolved') count += 1;
    }
  }
  return count;
}
