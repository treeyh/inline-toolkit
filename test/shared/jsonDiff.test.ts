import { describe, expect, it } from 'vitest';
import {
  buildJsonPatch,
  collapseLineDiffContext,
  computeLcsLineDiff,
  computeSemanticJsonDiff,
  escapeJsonPointerSeg,
  formatDiffValuePreview,
  formatJsonPathSeg,
  isPathIgnored,
  JDIFF_DEMOS,
  looseScalarEqual,
  normalizeForLineDiff,
  normalizePairForLineDiff,
  parseIgnorePathPatterns,
} from '../../src/shared/tools/jsonDiff.js';

describe('JSON semantic diff core utilities', () => {
  it('escapes RFC 6901 JSON Pointer segments and formats JSONPath segments', () => {
    expect(escapeJsonPointerSeg('a/b~c')).toBe('a~1b~0c');
    expect(formatJsonPathSeg('$', 'userName', false)).toBe('$.userName');
    expect(formatJsonPathSeg('$', 'a.b/c', false)).toBe('$["a.b/c"]');
    expect(formatJsonPathSeg('$.items', 2, true)).toBe('$.items[2]');
  });

  it('parses ignore path patterns (bare keys, dot paths, wildcards, indices, quoted keys)', () => {
    const patterns = parseIgnorePathPatterns(
      'updatedAt, meta.requestId; $.items[*].traceId\nitems[0].secret, ["a.b"].c'
    );
    expect(isPathIgnored(['updatedAt'], patterns)).toBe(true);
    expect(isPathIgnored(['nested', 'updatedAt'], patterns)).toBe(true);
    expect(isPathIgnored(['meta', 'requestId'], patterns)).toBe(true);
    expect(isPathIgnored(['meta', 'region'], patterns)).toBe(false);
    expect(isPathIgnored(['items', 3, 'traceId'], patterns)).toBe(true);
    expect(isPathIgnored(['items', 'notIndex', 'traceId'], patterns)).toBe(false);
    expect(isPathIgnored(['items', 0, 'secret'], patterns)).toBe(true);
    expect(isPathIgnored(['items', 1, 'secret'], patterns)).toBe(false);
    expect(isPathIgnored(['a.b', 'c'], patterns)).toBe(true);
    // Root "$" alone is ignored as invalid pattern
    expect(parseIgnorePathPatterns('$')).toEqual([]);
  });

  it('performs strict loose scalar equality without JS coercion traps', () => {
    expect(looseScalarEqual('8080', 8080)).toBe(true);
    expect(looseScalarEqual(' 42.0 ', 42)).toBe(true);
    expect(looseScalarEqual('true', true)).toBe(true);
    expect(looseScalarEqual('FALSE', false)).toBe(true);
    expect(looseScalarEqual(-0, '0')).toBe(true);

    // Reject empty strings, hex strings, null/object coercions, Infinity
    expect(looseScalarEqual('', 0)).toBe(false);
    expect(looseScalarEqual('   ', 0)).toBe(false);
    expect(looseScalarEqual('0x10', 16)).toBe(false);
    expect(looseScalarEqual('Infinity', Infinity)).toBe(false);
    expect(looseScalarEqual(null, 0)).toBe(false);
    expect(looseScalarEqual(false, 0)).toBe(false);
    expect(looseScalarEqual(true, 1)).toBe(false);
  });

  it('ignores object key order by default and detects keyOrder changes when ignoreKeyOrder is false', () => {
    const a = { z: 1, a: 2 };
    const b = { a: 2, z: 1 };

    const ignored = computeSemanticJsonDiff(a, b, {
      ignoreKeyOrder: true,
      ignoreArrayOrder: false,
      looseType: false,
      ignorePatterns: [],
    });
    expect(ignored.changes).toEqual([]);

    const strict = computeSemanticJsonDiff(a, b, {
      ignoreKeyOrder: false,
      ignoreArrayOrder: false,
      looseType: false,
      ignorePatterns: [],
    });
    expect(strict.changes).toHaveLength(1);
    expect(strict.changes[0]?.op).toBe('keyOrder');
    expect(strict.changes[0]?.oldVal).toEqual(['z', 'a']);
    expect(strict.changes[0]?.newVal).toEqual(['a', 'z']);
    // RFC 6902 patch excludes keyOrder metadata entries
    expect(buildJsonPatch(strict.changes)).toEqual([]);
  });

  it('supports ignoreArrayOrder multiset matching and ignorePatterns counting', () => {
    const a = {
      updatedAt: 't1',
      tags: ['fast', 'prod', 'canary', 'fast'],
      items: [{ id: 1, traceId: 'x1' }, { id: 2, traceId: 'x2' }],
    };
    const b = {
      updatedAt: 't2',
      tags: ['canary', 'fast', 'prod', 'beta'],
      items: [{ id: 2, traceId: 'y2' }, { id: 1, traceId: 'y1' }],
    };

    const patterns = parseIgnorePathPatterns('updatedAt, items[*].traceId');
    const res = computeSemanticJsonDiff(a, b, {
      ignoreKeyOrder: true,
      ignoreArrayOrder: true,
      looseType: false,
      ignorePatterns: patterns,
    });

    expect(res.ignoredCount).toBeGreaterThanOrEqual(3);
    // items match completely after ignoring traceId & order; tags differ only by one 'fast' removed and 'beta' added
    expect(res.changes.map((c) => ({ op: c.op, path: c.path, oldVal: c.oldVal, newVal: c.newVal }))).toEqual([
      { op: 'remove', path: '$.tags[3]', oldVal: 'fast', newVal: undefined },
      { op: 'add', path: '$.tags[3]', oldVal: undefined, newVal: 'beta' },
    ]);

    const patch = buildJsonPatch(res.changes);
    expect(patch).toEqual([
      { op: 'remove', path: '/tags/3' },
      { op: 'add', path: '/tags/-', value: 'beta' },
    ]);
  });

  it('emits descending array removal indices so RFC 6902 patches apply cleanly', () => {
    const res = computeSemanticJsonDiff([10, 20, 30, 40], [10, 20], {
      ignoreKeyOrder: true,
      ignoreArrayOrder: false,
      looseType: false,
      ignorePatterns: [],
    });
    const patch = buildJsonPatch(res.changes);
    expect(patch).toEqual([
      { op: 'remove', path: '/3' },
      { op: 'remove', path: '/2' },
    ]);
  });

  it('normalizes for canonical line diff, computes LCS diff, and collapses unchanged context', () => {
    const patterns = parseIgnorePathPatterns('updatedAt');
    const opts = {
      ignoreKeyOrder: true,
      ignoreArrayOrder: true,
      looseType: true,
      ignorePatterns: patterns,
    };
    const normA = normalizeForLineDiff(
      { b: '8080', a: [2, 1], updatedAt: 1, keep: 'same' },
      opts
    );
    const normB = normalizeForLineDiff(
      { a: [1, 2], b: 8080, updatedAt: 2, keep: 'same' },
      opts
    );
    expect(JSON.stringify(normA)).toBe(JSON.stringify(normB));

    const linesA = ['{', '  "a": 1,', '  "b": 2,', '  "c": 3,', '  "d": 4,', '  "e": 5', '}'];
    const linesB = ['{', '  "a": 1,', '  "b": 2,', '  "c": 99,', '  "d": 4,', '  "e": 5', '}'];
    const diff = computeLcsLineDiff(linesA, linesB);
    expect(diff.some((r) => r.type === 'del' && r.text.includes('"c": 3'))).toBe(true);
    expect(diff.some((r) => r.type === 'add' && r.text.includes('"c": 99'))).toBe(true);

    const collapsed = collapseLineDiffContext(diff, 1);
    expect(collapsed.some((r) => r.type === 'sep')).toBe(true);
    expect(collapsed.length).toBeLessThan(diff.length);
  });

  it('formats previews safely and exposes valid built-in demo payloads', () => {
    expect(formatDiffValuePreview(undefined)).toBe('undefined');
    expect(formatDiffValuePreview('x'.repeat(200), 20)).toHaveLength(20);
    expect(JDIFF_DEMOS.length).toBeGreaterThanOrEqual(2);
    for (const demo of JDIFF_DEMOS) {
      expect(() => JSON.parse(demo.a)).not.toThrow();
      expect(() => JSON.parse(demo.b)).not.toThrow();
    }
  });

  it('prevents float64 precision loss, underflow, and same-type string collapsing under looseType', () => {
    const looseOpts = {
      ignoreKeyOrder: true,
      ignoreArrayOrder: false,
      looseType: true,
      ignorePatterns: [],
    };

    // Distinct 64-bit string IDs (> MAX_SAFE_INTEGER) must NOT collapse as equal
    const idDiff = computeSemanticJsonDiff(
      { orderId: '9007199254740992' },
      { orderId: '9007199254740993' },
      looseOpts
    );
    expect(idDiff.changes).toHaveLength(1);
    expect(idDiff.changes[0]?.path).toBe('$.orderId');

    // Line diff normalization must preserve >53-bit string IDs without rounding to float64
    const norm = normalizeForLineDiff({ orderId: '9007199254740993' }, looseOpts) as {
      orderId: unknown;
    };
    expect(norm.orderId).toBe('9007199254740993');

    // Numeric underflow to 0 must NOT match 0
    expect(looseScalarEqual('1e-400', 0)).toBe(false);
    expect(looseScalarEqual('1e-400', '0')).toBe(false);

    // Same-type strings ("007" vs "7", "TRUE" vs "true") remain distinct under looseType
    const sameTypeStr = computeSemanticJsonDiff(
      { code: '007', flag: 'TRUE' },
      { code: '7', flag: 'true' },
      looseOpts
    );
    expect(sameTypeStr.changes).toHaveLength(2);

    // Cross-type safe scalar equality still works
    const crossType = computeSemanticJsonDiff(
      { port: '8080', enabled: 'true' },
      { port: 8080, enabled: true },
      looseOpts
    );
    expect(crossType.changes).toEqual([]);
  });

  it('parses root-anchored $.key, rejects unclosed brackets, and supports separators/brackets inside quoted keys', () => {
    const rootOnly = parseIgnorePathPatterns('$.id');
    expect(isPathIgnored(['id'], rootOnly)).toBe(true);
    expect(isPathIgnored(['items', 0, 'id'], rootOnly)).toBe(false);

    // Unclosed bracket during live typing must not ignore parent subtree
    expect(parseIgnorePathPatterns('items[0')).toEqual([]);
    expect(parseIgnorePathPatterns('items[0, meta.requestId')).toHaveLength(1);

    // Separators and closing brackets inside quoted keys
    const quoted = parseIgnorePathPatterns('["a,b"], ["a]b"].c, ["]');
    expect(isPathIgnored(['a,b'], quoted)).toBe(true);
    expect(isPathIgnored(['a]b', 'c'], quoted)).toBe(true);
    expect(isPathIgnored([''], quoted)).toBe(false);
  });

  it('guards against excessive nesting depth and produces replayable RFC 6902 patches', () => {
    // Deep nesting guard
    let deepA: Record<string, unknown> = { v: 1 };
    let deepB: Record<string, unknown> = { v: 2 };
    for (let i = 0; i < 600; i++) {
      deepA = { a: deepA };
      deepB = { a: deepB };
    }
    expect(() =>
      computeSemanticJsonDiff(deepA, deepB, {
        ignoreKeyOrder: true,
        ignoreArrayOrder: false,
        looseType: false,
        ignorePatterns: [],
      })
    ).toThrow(RangeError);

    // RFC 6902 patch replay round-trip with escaped keys, empty key, and array mutations
    const a = { 'a/b~c': 1, '': 'empty', keep: true, arr: [1, 2, 3, 4], drop: 'bye' };
    const b = { 'a/b~c': 2, '': 'changed', keep: true, arr: [1, 9], added: [10] };
    const res = computeSemanticJsonDiff(a, b, {
      ignoreKeyOrder: true,
      ignoreArrayOrder: false,
      looseType: false,
      ignorePatterns: [],
    });
    const patch = buildJsonPatch(res.changes);

    // Minimal RFC 6902 applier for round-trip verification
    let doc: unknown = JSON.parse(JSON.stringify(a));
    const unescapeSeg = (s: string) => s.replace(/~1/g, '/').replace(/~0/g, '~');
    for (const op of patch) {
      if (op.path === '') {
        if (op.op !== 'remove') doc = op.value;
        continue;
      }
      const segs = op.path.slice(1).split('/').map(unescapeSeg);
      let parent: unknown = doc;
      for (let i = 0; i < segs.length - 1; i++) {
        parent = (parent as Record<string, unknown>)[segs[i]!];
      }
      const last = segs[segs.length - 1]!;
      if (Array.isArray(parent)) {
        if (op.op === 'remove') parent.splice(Number(last), 1);
        else if (op.op === 'add' && last === '-') parent.push(op.value);
        else if (op.op === 'add') parent.splice(Number(last), 0, op.value);
        else parent[Number(last)] = op.value;
      } else {
        const obj = parent as Record<string, unknown>;
        if (op.op === 'remove') delete obj[last];
        else obj[last] = op.value;
      }
    }
    expect(doc).toEqual(b);
  });

  it('guards against ReDoS in looseType decimal matching, keeps looseType consistent across views, and enforces depth limit under ignoreArrayOrder', () => {
    // 1. ReDoS guard: 50,000 digits + trailing non-digit must stay fast (< 100ms)
    const evil = { payload: `${'1'.repeat(50_000)}a` };
    const t0 = Date.now();
    const pair = normalizePairForLineDiff(evil, evil, {
      ignoreKeyOrder: true,
      ignoreArrayOrder: false,
      looseType: true,
      ignorePatterns: [],
    });
    expect(Date.now() - t0).toBeLessThan(100);
    expect(pair.a).toEqual(evil);

    // 2. looseType parity across ordered Tree, unordered Array Tree, and paired Line Diff
    const a = { code: '007', flag: 'TRUE', count: '1' };
    const b = { code: '7', flag: 'true', count: 1 };
    const optsOrdered = {
      ignoreKeyOrder: true,
      ignoreArrayOrder: false,
      looseType: true,
      ignorePatterns: [],
    };
    const treeOrdered = computeSemanticJsonDiff(a, b, optsOrdered);
    expect(treeOrdered.changes.map((c) => c.path)).toEqual(['$.code', '$.flag']);

    // Unordered array containing same-type strings vs cross-type scalar
    const treeUnordered = computeSemanticJsonDiff(
      [{ code: '007' }, '007', 1],
      [{ code: '7' }, '7', '1'],
      { ...optsOrdered, ignoreArrayOrder: true }
    );
    expect(treeUnordered.changes.length).toBeGreaterThan(0);
    expect(
      computeSemanticJsonDiff([{ code: '007' }], [{ code: 7 }], {
        ...optsOrdered,
        ignoreArrayOrder: true,
      }).changes
    ).toHaveLength(0);

    // Paired Line Diff must keep "007" vs "7" visible while normalizing cross-type "1" vs 1
    const normPair = normalizePairForLineDiff(a, b, optsOrdered);
    const linesA = JSON.stringify(normPair.a, null, 2).split('\n');
    const linesB = JSON.stringify(normPair.b, null, 2).split('\n');
    const collapsed = collapseLineDiffContext(computeLcsLineDiff(linesA, linesB), 1);
    expect(collapsed.some((r) => r.type === 'del' && r.text.includes('"007"'))).toBe(true);
    expect(collapsed.some((r) => r.type === 'add' && r.text.includes('"7"'))).toBe(true);
    expect(collapsed.some((r) => r.type !== 'eq' && r.text.includes('"count"'))).toBe(false);

    // 3. MAX_JSON_DIFF_DEPTH must be enforced even across arrays when ignoreArrayOrder is true
    let nestedA: unknown = { v: 1 };
    let nestedB: unknown = { v: 2 };
    for (let i = 0; i < 300; i++) {
      nestedA = { n: nestedA };
      nestedB = { n: nestedB };
    }
    let wrappedA: unknown = [nestedA];
    let wrappedB: unknown = [nestedB];
    for (let i = 0; i < 300; i++) {
      wrappedA = { n: wrappedA };
      wrappedB = { n: wrappedB };
    }
    expect(() =>
      computeSemanticJsonDiff(wrappedA, wrappedB, {
        ignoreKeyOrder: true,
        ignoreArrayOrder: true,
        looseType: false,
        ignorePatterns: [],
      })
    ).toThrow(RangeError);
  });
});
