import { describe, expect, it } from 'vitest';
import {
  applyJsonPathChoice,
  beautifyJsonText,
  computeCsvTableDiff,
  computeSemanticJsonDiff,
} from '../structuredDiff';

describe('structuredDiff', () => {
  it('computes key-order-independent semantic JSON diff and applies per-key choices', () => {
    const current = JSON.stringify({ b: 2, a: 1, nested: { x: 10, y: 20 } });
    const incoming = JSON.stringify({ a: 1, b: 2, nested: { y: 25, z: 30 } });

    const diff = computeSemanticJsonDiff(current, incoming);
    expect(diff.valid).toBe(true);
    // a and b are unchanged despite different key order; nested.x removed, nested.y modified, nested.z added
    expect(diff.changedCount).toBe(3);

    const yEntry = diff.entries.find((e) => e.path === 'nested.y')!;
    expect(yEntry.status).toBe('modified');
    const zEntry = diff.entries.find((e) => e.path === 'nested.z')!;
    expect(zEntry.status).toBe('added');

    const step1 = applyJsonPathChoice(current, yEntry, 'incoming')!;
    const step2 = applyJsonPathChoice(step1, zEntry, 'incoming')!;
    const parsed = JSON.parse(step2);
    expect(parsed.nested).toEqual({ x: 10, y: 25, z: 30 });
  });

  it('compares CSV tables cell-by-cell and matches rows by key column', () => {
    const current = 'sku,price,stock\nA1,100,5\nB2,200,9\nC3,300,2\n';
    const incoming = 'sku,price,stock\nB2,250,9\nA1,100,5\nD4,400,1\n';

    const byKey = computeCsvTableDiff(current, incoming, { keyColumn: 'sku' });
    expect(byKey.headers).toEqual(['sku', 'price', 'stock']);

    const rowA1 = byKey.rows.find((r) => r.key === 'A1')!;
    expect(rowA1.status).toBe('unchanged');

    const rowB2 = byKey.rows.find((r) => r.key === 'B2')!;
    expect(rowB2.status).toBe('modified');
    expect(rowB2.cells.find((c) => c.header === 'price')?.changed).toBe(true);
    expect(rowB2.cells.find((c) => c.header === 'stock')?.changed).toBe(false);

    expect(byKey.rows.find((r) => r.key === 'C3')?.status).toBe('removed');
    expect(byKey.rows.find((r) => r.key === 'D4')?.status).toBe('added');
  });

  it('beautifies minified JSON text and reports errors on invalid JSON', () => {
    const minified = '{"service":"payment-api","database":{"poolMax":25,"ssl":true}}';
    const res = beautifyJsonText(minified);
    expect(res.ok).toBe(true);
    expect(res.changed).toBe(true);
    expect(res.formatted).toBe(
      '{\n  "service": "payment-api",\n  "database": {\n    "poolMax": 25,\n    "ssl": true\n  }\n}'
    );

    const alreadyPretty = beautifyJsonText(res.formatted);
    expect(alreadyPretty.ok).toBe(true);
    expect(alreadyPretty.changed).toBe(false);

    const emptyRes = beautifyJsonText('   ');
    expect(emptyRes.ok).toBe(true);
    expect(emptyRes.changed).toBe(false);

    const invalid = beautifyJsonText('{invalid json}');
    expect(invalid.ok).toBe(false);
    expect(invalid.formatted).toBe('{invalid json}');
    expect(invalid.error).toBeTruthy();
  });
});
