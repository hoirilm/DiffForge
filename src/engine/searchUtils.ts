export interface TextMatch {
  start: number;
  end: number;
  line: number; // 1-based line number
}

/**
 * Find all occurrences of `query` in `text`, returning character offsets and 1-based line numbers.
 */
export function findTextMatches(
  text: string,
  query: string,
  caseSensitive = false
): TextMatch[] {
  if (!query || !text) return [];

  const haystack = caseSensitive ? text : text.toLowerCase();
  const needle = caseSensitive ? query : query.toLowerCase();
  const matches: TextMatch[] = [];

  let line = 1;
  let lastScanned = 0;
  let idx = haystack.indexOf(needle, 0);

  while (idx !== -1) {
    for (let i = lastScanned; i < idx; i += 1) {
      if (text.charCodeAt(i) === 10) line += 1;
    }
    lastScanned = idx;
    matches.push({ start: idx, end: idx + needle.length, line });
    idx = haystack.indexOf(needle, idx + Math.max(1, needle.length));
  }

  return matches;
}

export interface HighlightChunk {
  text: string;
  isMatch: boolean;
}

/**
 * Split a string into non-matching and matching chunks for inline `<mark>` highlighting.
 */
export function splitHighlightChunks(
  text: string,
  query: string,
  caseSensitive = false
): HighlightChunk[] {
  if (!query || !text) return [{ text, isMatch: false }];

  const haystack = caseSensitive ? text : text.toLowerCase();
  const needle = caseSensitive ? query : query.toLowerCase();
  const chunks: HighlightChunk[] = [];

  let cursor = 0;
  let idx = haystack.indexOf(needle, 0);

  if (idx === -1) return [{ text, isMatch: false }];

  while (idx !== -1) {
    if (idx > cursor) {
      chunks.push({ text: text.slice(cursor, idx), isMatch: false });
    }
    chunks.push({ text: text.slice(idx, idx + needle.length), isMatch: true });
    cursor = idx + needle.length;
    idx = haystack.indexOf(needle, cursor);
  }

  if (cursor < text.length) {
    chunks.push({ text: text.slice(cursor), isMatch: false });
  }

  return chunks;
}

export function textContainsQuery(
  text: string,
  query: string,
  caseSensitive = false
): boolean {
  if (!query || !text) return false;
  if (caseSensitive) return text.includes(query);
  return text.toLowerCase().includes(query.toLowerCase());
}
