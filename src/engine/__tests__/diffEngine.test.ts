import { describe, expect, it } from 'vitest';
import {
  buildMergedText,
  computeDiffSegments,
  computeInlineWordDiff,
  isFileResolved,
  resolveHunkLines,
} from '../diffEngine';
import type { ChangeSegment, FileDiffItem } from '../../types/diff';

describe('diffEngine', () => {
  it('computes equal and change segments cleanly with 1-based line numbers', () => {
    const current = 'line1\noldA\noldB\nline4\nend\n';
    const incoming = 'line1\nnewA\nline4\naddedEnd\nend\n';

    const result = computeDiffSegments(current, incoming);
    expect(result.hunkCount).toBe(2);
    expect(result.removedLines).toBe(2);
    expect(result.addedLines).toBe(2);

    const changes = result.segments.filter((s): s is ChangeSegment => s.type === 'change');
    expect(changes).toHaveLength(2);
    expect(changes[0].currentStartLine).toBe(2);
    expect(changes[0].currentLines).toEqual(['oldA', 'oldB']);
    expect(changes[0].incomingLines).toEqual(['newA']);
    expect(changes[1].currentStartLine).toBe(5);
    expect(changes[1].currentLines).toEqual([]);
    expect(changes[1].incomingLines).toEqual(['addedEnd']);
  });

  it('resolves hunks for current, incoming, both orders, and custom text', () => {
    const seg: ChangeSegment = {
      type: 'change',
      id: 'hunk-0',
      hunkIndex: 0,
      currentLines: ['const a = 1;'],
      incomingLines: ['const a = 2;', 'const b = 3;'],
      currentStartLine: 1,
      incomingStartLine: 1,
    };

    expect(resolveHunkLines(seg, { choice: 'current' })).toEqual(['const a = 1;']);
    expect(resolveHunkLines(seg, { choice: 'incoming' })).toEqual([
      'const a = 2;',
      'const b = 3;',
    ]);
    expect(resolveHunkLines(seg, { choice: 'both-current-first' })).toEqual([
      'const a = 1;',
      'const a = 2;',
      'const b = 3;',
    ]);
    expect(resolveHunkLines(seg, { choice: 'both-incoming-first' })).toEqual([
      'const a = 2;',
      'const b = 3;',
      'const a = 1;',
    ]);
    expect(resolveHunkLines(seg, { choice: 'custom', customText: 'const merged = 99;' })).toEqual([
      'const merged = 99;',
    ]);
  });

  it('builds lossless merged text across multiple hunks', () => {
    const current = 'header\nalpha\nmid\nbeta\nfooter\n';
    const incoming = 'header\nALPHA\nmid\nBETA\nfooter\n';
    const diff = computeDiffSegments(current, incoming);

    const file: FileDiffItem = {
      path: 'sample.txt',
      name: 'sample.txt',
      status: 'modified',
      isBinary: false,
      current: { isBinary: false, text: current, size: current.length },
      incoming: { isBinary: false, text: incoming, size: incoming.length },
      segments: diff.segments,
      hunkCount: diff.hunkCount,
      addedLines: diff.addedLines,
      removedLines: diff.removedLines,
      hasTrailingNewlineCurrent: true,
      hasTrailingNewlineIncoming: true,
    };

    const merged = buildMergedText(file, {
      hunkChoices: {
        'hunk-0': { choice: 'incoming' },
        'hunk-1': { choice: 'both-current-first' },
      },
    });

    expect(merged).toBe('header\nALPHA\nmid\nbeta\nBETA\nfooter\n');
    expect(
      isFileResolved(file, {
        hunkChoices: {
          'hunk-0': { choice: 'incoming' },
          'hunk-1': { choice: 'current' },
        },
      })
    ).toBe(true);
    expect(
      isFileResolved(file, {
        hunkChoices: {
          'hunk-0': { choice: 'incoming' },
        },
      })
    ).toBe(false);
  });

  it('computes word-level inline tokens accurately', () => {
    const { currentTokens, incomingTokens } = computeInlineWordDiff(
      'const port = 3000;',
      'const port = 4000;'
    );
    expect(currentTokens.some((t) => t.kind === 'removed' && t.text === '3000')).toBe(true);
    expect(incomingTokens.some((t) => t.kind === 'added' && t.text === '4000')).toBe(true);
  });
});
