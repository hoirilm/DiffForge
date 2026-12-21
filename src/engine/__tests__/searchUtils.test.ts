import { describe, expect, it } from 'vitest';
import { findTextMatches, splitHighlightChunks, textContainsQuery } from '../searchUtils';

describe('searchUtils', () => {
  it('finds all matches with exact offsets and 1-based line numbers', () => {
    const sample = 'alpha beta\ngamma ALPHA\nBeta alpha';
    const insensitive = findTextMatches(sample, 'alpha', false);
    expect(insensitive).toEqual([
      { start: 0, end: 5, line: 1 },
      { start: 17, end: 22, line: 2 },
      { start: 28, end: 33, line: 3 },
    ]);

    const sensitive = findTextMatches(sample, 'ALPHA', true);
    expect(sensitive).toEqual([{ start: 17, end: 22, line: 2 }]);
  });

  it('splits text into highlight chunks accurately without dropping characters', () => {
    const chunks = splitHighlightChunks('price: 850000, old: 850000', '850000', false);
    expect(chunks).toEqual([
      { text: 'price: ', isMatch: false },
      { text: '850000', isMatch: true },
      { text: ', old: ', isMatch: false },
      { text: '850000', isMatch: true },
    ]);
    expect(chunks.map((c) => c.text).join('')).toBe('price: 850000, old: 850000');
  });

  it('checks substring containment respecting case sensitivity', () => {
    expect(textContainsQuery('Wireless Mouse', 'mouse', false)).toBe(true);
    expect(textContainsQuery('Wireless Mouse', 'mouse', true)).toBe(false);
    expect(textContainsQuery('Wireless Mouse', 'Mouse', true)).toBe(true);
  });
});
