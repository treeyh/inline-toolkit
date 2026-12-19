export type JsonDiffViewMode = 'tree' | 'line';
export type JsonDiffFilter = 'all' | 'add' | 'remove' | 'replace';
export type JsonDiffOp = 'add' | 'remove' | 'replace' | 'keyOrder';

export type IgnorePathSegment =
  | { type: 'wild' }
  | { type: 'index'; value: number }
  | { type: 'key'; value: string };

export type IgnorePathPattern =
  | { bareKey: string }
  | { segments: IgnorePathSegment[] };

export interface JsonDiffOptions {
  ignoreKeyOrder: boolean;
  ignoreArrayOrder: boolean;
  looseType: boolean;
  ignorePatterns: readonly IgnorePathPattern[];
}

export interface JsonDiffChange {
  op: JsonDiffOp;
  path: string;
  pointer: string;
  oldVal: unknown;
  newVal: unknown;
  typeA: string | null;
  typeB: string | null;
}

export interface JsonDiffResult {
  changes: JsonDiffChange[];
  ignoredCount: number;
}

export type JsonPatchOperation =
  | { op: 'remove'; path: string }
  | { op: 'add' | 'replace'; path: string; value: unknown };

export interface LcsLineDiffRow {
  type: 'eq' | 'add' | 'del' | 'sep';
  text: string;
  lineA: number | null;
  lineB: number | null;
}

export interface JsonDiffDemoPair {
  a: string;
  b: string;
}

export const JDIFF_DEMOS: readonly JsonDiffDemoPair[] = [
  {
    a: JSON.stringify(
      {
        service: 'order-api',
        version: 'v1',
        updatedAt: '2026-12-16T08:00:00Z',
        meta: { requestId: 'req_001', region: 'us-east-1', retries: 2 },
        tags: ['fast', 'prod', 'canary'],
        pricing: { currency: 'USD', amount: 120, discount: 10 },
        items: [
          { sku: 'A-100', qty: 2, active: true },
          { sku: 'B-200', qty: 1, active: false },
        ],
        legacyFlag: true,
      },
      null,
      2
    ),
    b: JSON.stringify(
      {
        meta: { retries: 3, region: 'us-east-1', requestId: 'req_999' },
        version: 'v2',
        service: 'order-api',
        updatedAt: '2026-12-17T09:30:00Z',
        tags: ['prod', 'canary', 'fast'],
        pricing: { amount: 120, currency: 'USD', taxRate: 0.08 },
        items: [
          { active: true, sku: 'A-100', qty: 2 },
          { sku: 'B-200', qty: 3, active: true },
          { sku: 'C-300', qty: 1, active: true },
        ],
      },
      null,
      2
    ),
  },
  {
    a: JSON.stringify(
      {
        env: 'staging',
        port: '8080',
        timeoutMs: 3000,
        features: { jwtVerify: true, cronHover: false },
        updatedAt: 1765872000,
      },
      null,
      2
    ),
    b: JSON.stringify(
      {
        features: { cronHover: true, jwtVerify: true },
        port: 8080,
        env: 'production',
        timeoutMs: 5000,
        updatedAt: 1765958400,
      },
      null,
      2
    ),
  },
];

export const MAX_JSON_DIFF_DEPTH = 512;

const STRICT_DECIMAL_RE = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
const MAX_SAFE_INT_BIG = BigInt(Number.MAX_SAFE_INTEGER);

function jsonValueType(val: unknown): string {
  if (val === null) return 'null';
  if (Array.isArray(val)) return 'array';
  return typeof val;
}

export function escapeJsonPointerSeg(seg: string | number): string {
  return String(seg).replace(/~/g, '~0').replace(/\//g, '~1');
}

export function formatJsonPathSeg(
  parentPath: string,
  seg: string | number,
  isArrayIdx: boolean
): string {
  if (isArrayIdx) return `${parentPath}[${seg}]`;
  const key = String(seg);
  return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key)
    ? `${parentPath}.${key}`
    : `${parentPath}[${JSON.stringify(key)}]`;
}

function splitIgnorePatterns(raw: string): string[] {
  const parts: string[] = [];
  let cur = '';
  let quote: '"' | "'" | null = null;
  let escaped = false;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i]!;
    if (quote) {
      cur += ch;
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === quote) {
        quote = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      cur += ch;
    } else if (ch === ',' || ch === ';' || ch === '\n' || ch === '\r') {
      if (cur.trim()) parts.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

function findMatchingBracket(s: string, openIdx: number): number {
  let quote: '"' | "'" | null = null;
  let escaped = false;
  for (let i = openIdx + 1; i < s.length; i++) {
    const ch = s[i]!;
    if (quote) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === quote) {
        quote = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === ']') {
      return i;
    }
  }
  return -1;
}

function parseOneIgnorePattern(rawPat: string): IgnorePathPattern | null {
  let s = rawPat.trim();
  if (!s || s === '$') return null;
  const isRootAnchored = s.startsWith('$.') || s.startsWith('$[');
  if (s.startsWith('$.')) s = s.slice(2);
  else if (s.startsWith('$[')) s = s.slice(1);
  if (!s) return null;

  if (!isRootAnchored && !s.includes('.') && !s.includes('[')) {
    return { bareKey: s };
  }

  const segs: IgnorePathSegment[] = [];
  let i = 0;
  while (i < s.length) {
    if (s[i] === '.') {
      i += 1;
      continue;
    }
    if (s[i] === '[') {
      const closeIdx = findMatchingBracket(s, i);
      if (closeIdx < 0) return null;
      const inner = s.slice(i + 1, closeIdx).trim();
      if (!inner) return null;
      if (inner === '*') {
        segs.push({ type: 'wild' });
      } else if (/^\d+$/.test(inner)) {
        segs.push({ type: 'index', value: Number(inner) });
      } else if (
        inner.length >= 2 &&
        ((inner.startsWith('"') && inner.endsWith('"')) ||
          (inner.startsWith("'") && inner.endsWith("'")))
      ) {
        let keyName = inner.slice(1, -1);
        if (inner.startsWith('"')) {
          try {
            const parsed = JSON.parse(inner) as unknown;
            if (typeof parsed === 'string') keyName = parsed;
            else return null;
          } catch {
            return null;
          }
        }
        segs.push({ type: 'key', value: keyName });
      } else if (inner.startsWith('"') || inner.startsWith("'")) {
        return null;
      } else {
        segs.push({ type: 'key', value: inner });
      }
      i = closeIdx + 1;
    } else {
      let end = i;
      while (end < s.length && s[end] !== '.' && s[end] !== '[') end += 1;
      const part = s.slice(i, end);
      if (part) segs.push({ type: 'key', value: part });
      i = end;
    }
  }
  return segs.length > 0 ? { segments: segs } : null;
}

export function parseIgnorePathPatterns(raw: string): IgnorePathPattern[] {
  return splitIgnorePatterns(raw)
    .map(parseOneIgnorePattern)
    .filter((p): p is IgnorePathPattern => p !== null);
}

export function isPathIgnored(
  segments: readonly (string | number)[],
  patterns: readonly IgnorePathPattern[]
): boolean {
  if (patterns.length === 0 || segments.length === 0) return false;
  const lastSeg = segments[segments.length - 1];
  for (const pat of patterns) {
    if ('bareKey' in pat) {
      if (typeof lastSeg === 'string' && lastSeg === pat.bareKey) return true;
      continue;
    }
    const pSegs = pat.segments;
    if (pSegs.length !== segments.length) continue;
    let matched = true;
    for (let i = 0; i < pSegs.length; i++) {
      const ps = pSegs[i]!;
      const actual = segments[i];
      if (ps.type === 'wild') {
        if (typeof actual !== 'number') {
          matched = false;
          break;
        }
      } else if (ps.type === 'index') {
        if (typeof actual !== 'number' || actual !== ps.value) {
          matched = false;
          break;
        }
      } else if (typeof actual !== 'string' || actual !== ps.value) {
        matched = false;
        break;
      }
    }
    if (matched) return true;
  }
  return false;
}

function normalizeLooseScalar(
  val: unknown
): { kind: 'num'; value: number } | { kind: 'bool'; value: boolean } | null {
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return null;
    return { kind: 'num', value: val === 0 ? 0 : val };
  }
  if (typeof val === 'boolean') {
    return { kind: 'bool', value: val };
  }
  if (typeof val === 'string') {
    const tr = val.trim();
    if (STRICT_DECIMAL_RE.test(tr)) {
      if (/^[+-]?\d+$/.test(tr)) {
        const big = BigInt(tr);
        const absBig = big < 0n ? -big : big;
        if (absBig > MAX_SAFE_INT_BIG) return null;
      }
      const n = Number(tr);
      if (!Number.isFinite(n) || Math.abs(n) > Number.MAX_SAFE_INTEGER) {
        return null;
      }
      // Reject float64 underflow to 0 (e.g. "1e-400")
      const mantissa = tr.split(/[eE]/)[0] ?? '';
      if (n === 0 && /[1-9]/.test(mantissa)) {
        return null;
      }
      return { kind: 'num', value: n === 0 ? 0 : n };
    }
    const low = tr.toLowerCase();
    if (low === 'true') return { kind: 'bool', value: true };
    if (low === 'false') return { kind: 'bool', value: false };
  }
  return null;
}

export function looseScalarEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === null || b === null || typeof a === 'object' || typeof b === 'object') return false;
  const na = normalizeLooseScalar(a);
  const nb = normalizeLooseScalar(b);
  return Boolean(na && nb && na.kind === nb.kind && na.value === nb.value);
}

function assertDiffDepth(depth: number): void {
  if (depth > MAX_JSON_DIFF_DEPTH) {
    throw new RangeError(`JSON nesting depth exceeds maximum (${MAX_JSON_DIFF_DEPTH})`);
  }
}

function canonicalizeForSet(
  val: unknown,
  segments: readonly (string | number)[],
  opts: JsonDiffOptions,
  onIgnore: (() => void) | null,
  depth = 0
): string {
  assertDiffDepth(depth);
  if (val === null) return 'null';
  if (Array.isArray(val)) {
    const itemSigs: string[] = [];
    for (let idx = 0; idx < val.length; idx++) {
      const nextSegs = [...segments, idx];
      if (isPathIgnored(nextSegs, opts.ignorePatterns)) {
        onIgnore?.();
        continue;
      }
      itemSigs.push(canonicalizeForSet(val[idx], nextSegs, opts, onIgnore, depth + 1));
    }
    if (opts.ignoreArrayOrder) itemSigs.sort();
    return `[${itemSigs.join(',')}]`;
  }
  if (typeof val === 'object') {
    const rec = val as Record<string, unknown>;
    const keys = Object.keys(rec);
    if (opts.ignoreKeyOrder) keys.sort();
    const parts: string[] = [];
    for (const k of keys) {
      const nextSegs = [...segments, k];
      if (isPathIgnored(nextSegs, opts.ignorePatterns)) {
        onIgnore?.();
        continue;
      }
      parts.push(
        `${JSON.stringify(k)}:${canonicalizeForSet(rec[k], nextSegs, opts, onIgnore, depth + 1)}`
      );
    }
    return `{${parts.join(',')}}`;
  }
  if (opts.looseType) {
    const norm = normalizeLooseScalar(val);
    if (norm) return `L:${norm.kind}:${String(norm.value)}`;
  }
  return JSON.stringify(val);
}

function valuesSemanticallyEqual(
  a: unknown,
  b: unknown,
  segments: readonly (string | number)[],
  opts: JsonDiffOptions,
  depth: number
): boolean {
  assertDiffDepth(depth);
  if (isPathIgnored(segments, opts.ignorePatterns)) return true;
  const ta = jsonValueType(a);
  const tb = jsonValueType(b);
  if (ta !== tb) {
    return opts.looseType && looseScalarEqual(a, b);
  }
  if (ta === 'object') {
    const recA = a as Record<string, unknown>;
    const recB = b as Record<string, unknown>;
    const keysA = Object.keys(recA).filter(
      (k) => !isPathIgnored([...segments, k], opts.ignorePatterns)
    );
    const keysB = Object.keys(recB).filter(
      (k) => !isPathIgnored([...segments, k], opts.ignorePatterns)
    );
    if (keysA.length !== keysB.length) return false;
    if (!opts.ignoreKeyOrder) {
      for (let i = 0; i < keysA.length; i++) {
        if (keysA[i] !== keysB[i]) return false;
      }
    }
    for (const k of keysA) {
      if (!Object.prototype.hasOwnProperty.call(recB, k)) return false;
      if (!valuesSemanticallyEqual(recA[k], recB[k], [...segments, k], opts, depth + 1)) {
        return false;
      }
    }
    return true;
  }
  if (ta === 'array') {
    const arrA = a as unknown[];
    const arrB = b as unknown[];
    if (opts.ignoreArrayOrder) {
      const m = matchUnorderedArrayItems(arrA, arrB, segments, opts, depth);
      return m.unmatchedA.length === 0 && m.unmatchedB.length === 0;
    }
    if (arrA.length !== arrB.length) return false;
    for (let i = 0; i < arrA.length; i++) {
      if (!valuesSemanticallyEqual(arrA[i], arrB[i], [...segments, i], opts, depth + 1)) {
        return false;
      }
    }
    return true;
  }
  return a === b;
}

interface ArrayMatchResult {
  matchedPairs: Array<{ itemA: unknown; idxA: number; itemB: unknown; idxB: number; sortSig: string }>;
  unmatchedA: Array<{ item: unknown; idx: number; sortSig: string }>;
  unmatchedB: Array<{ item: unknown; idx: number; sortSig: string }>;
  ignoredCount: number;
}

function matchUnorderedArrayItems(
  arrA: readonly unknown[],
  arrB: readonly unknown[],
  segments: readonly (string | number)[],
  opts: JsonDiffOptions,
  depth: number
): ArrayMatchResult {
  let ignoredCount = 0;
  let innerIgnored = 0;
  const bumpIgnored = () => {
    innerIgnored += 1;
  };
  const strictOpts: JsonDiffOptions = opts.looseType ? { ...opts, looseType: false } : opts;

  const keptB: Array<{ item: unknown; idx: number; strictSig: string }> = [];
  const strictBucketB = new Map<string, number[]>();
  for (let idx = 0; idx < arrB.length; idx++) {
    const nextSegs = [...segments, idx];
    if (isPathIgnored(nextSegs, opts.ignorePatterns)) {
      ignoredCount += 1;
      continue;
    }
    const strictSig = canonicalizeForSet(arrB[idx], nextSegs, strictOpts, null, depth + 1);
    const list = strictBucketB.get(strictSig);
    if (list) list.push(idx);
    else strictBucketB.set(strictSig, [idx]);
    keptB.push({ item: arrB[idx], idx, strictSig });
  }

  const bByIdx = new Map<number, { item: unknown; idx: number; strictSig: string }>();
  for (const entry of keptB) bByIdx.set(entry.idx, entry);

  const matchedBIdx = new Set<number>();
  const matchedPairs: Array<{
    itemA: unknown;
    idxA: number;
    itemB: unknown;
    idxB: number;
    sortSig: string;
  }> = [];
  const pendingA: Array<{ item: unknown; idx: number; strictSig: string }> = [];

  for (let idx = 0; idx < arrA.length; idx++) {
    const nextSegs = [...segments, idx];
    if (isPathIgnored(nextSegs, opts.ignorePatterns)) {
      ignoredCount += 1;
      continue;
    }
    const strictSig = canonicalizeForSet(arrA[idx], nextSegs, strictOpts, bumpIgnored, depth + 1);
    const list = strictBucketB.get(strictSig);
    if (list && list.length > 0) {
      const bIdx = list.shift()!;
      matchedBIdx.add(bIdx);
      matchedPairs.push({
        itemA: arrA[idx],
        idxA: idx,
        itemB: bByIdx.get(bIdx)!.item,
        idxB: bIdx,
        sortSig: strictSig,
      });
    } else {
      pendingA.push({ item: arrA[idx], idx, strictSig });
    }
  }

  let unmatchedA = pendingA.map((p) => ({ item: p.item, idx: p.idx, sortSig: p.strictSig }));
  if (opts.looseType && pendingA.length > 0) {
    const looseBucketB = new Map<string, number[]>();
    for (const entry of keptB) {
      if (matchedBIdx.has(entry.idx)) continue;
      const looseSig = canonicalizeForSet(
        entry.item,
        [...segments, entry.idx],
        opts,
        null,
        depth + 1
      );
      const list = looseBucketB.get(looseSig);
      if (list) list.push(entry.idx);
      else looseBucketB.set(looseSig, [entry.idx]);
    }

    const stillUnmatchedA: Array<{ item: unknown; idx: number; sortSig: string }> = [];
    for (const entryA of pendingA) {
      const nextSegs = [...segments, entryA.idx];
      const looseSig = canonicalizeForSet(entryA.item, nextSegs, opts, null, depth + 1);
      const candidates = looseBucketB.get(looseSig);
      let matchedPos = -1;
      if (candidates && candidates.length > 0) {
        for (let i = 0; i < candidates.length; i++) {
          const bIdx = candidates[i]!;
          const itemB = bByIdx.get(bIdx)!.item;
          if (valuesSemanticallyEqual(entryA.item, itemB, nextSegs, opts, depth + 1)) {
            matchedPos = i;
            break;
          }
        }
      }
      if (matchedPos >= 0) {
        const bIdx = candidates!.splice(matchedPos, 1)[0]!;
        matchedBIdx.add(bIdx);
        matchedPairs.push({
          itemA: entryA.item,
          idxA: entryA.idx,
          itemB: bByIdx.get(bIdx)!.item,
          idxB: bIdx,
          sortSig: looseSig,
        });
      } else {
        stillUnmatchedA.push({ item: entryA.item, idx: entryA.idx, sortSig: entryA.strictSig });
      }
    }
    unmatchedA = stillUnmatchedA;
  }

  const unmatchedB = keptB
    .filter((entry) => !matchedBIdx.has(entry.idx))
    .map((entry) => ({ item: entry.item, idx: entry.idx, sortSig: entry.strictSig }));

  return {
    matchedPairs,
    unmatchedA,
    unmatchedB,
    ignoredCount: ignoredCount + innerIgnored,
  };
}

export function computeSemanticJsonDiff(
  valA: unknown,
  valB: unknown,
  opts: JsonDiffOptions
): JsonDiffResult {
  const changes: JsonDiffChange[] = [];
  let ignoredCount = 0;
  const { ignoreKeyOrder, ignoreArrayOrder, looseType, ignorePatterns } = opts;

  function walk(
    a: unknown,
    b: unknown,
    segments: readonly (string | number)[],
    jsonPath: string,
    pointer: string,
    depth: number
  ): void {
    assertDiffDepth(depth);
    if (isPathIgnored(segments, ignorePatterns)) {
      ignoredCount += 1;
      return;
    }
    const ta = jsonValueType(a);
    const tb = jsonValueType(b);

    if (ta !== tb) {
      if (looseType && looseScalarEqual(a, b)) return;
      changes.push({ op: 'replace', path: jsonPath, pointer, oldVal: a, newVal: b, typeA: ta, typeB: tb });
      return;
    }

    if (ta === 'object') {
      const recA = a as Record<string, unknown>;
      const recB = b as Record<string, unknown>;
      const keysA = Object.keys(recA);
      const keysB = Object.keys(recB);

      if (!ignoreKeyOrder) {
        const commonA = keysA.filter(
          (k) =>
            Object.prototype.hasOwnProperty.call(recB, k) &&
            !isPathIgnored([...segments, k], ignorePatterns)
        );
        const commonB = keysB.filter(
          (k) =>
            Object.prototype.hasOwnProperty.call(recA, k) &&
            !isPathIgnored([...segments, k], ignorePatterns)
        );
        if (commonA.length > 1 && commonA.some((k, idx) => commonB[idx] !== k)) {
          changes.push({
            op: 'keyOrder',
            path: jsonPath,
            pointer,
            oldVal: commonA,
            newVal: commonB,
            typeA: 'object',
            typeB: 'object',
          });
        }
      }

      const allKeys = Array.from(new Set([...keysA, ...keysB]));
      if (ignoreKeyOrder) allKeys.sort();
      for (const k of allKeys) {
        const hasA = Object.prototype.hasOwnProperty.call(recA, k);
        const hasB = Object.prototype.hasOwnProperty.call(recB, k);
        const nextSegs = [...segments, k];
        if (isPathIgnored(nextSegs, ignorePatterns)) {
          ignoredCount += 1;
          continue;
        }
        const nextPath = formatJsonPathSeg(jsonPath, k, false);
        const nextPtr = `${pointer}/${escapeJsonPointerSeg(k)}`;
        if (hasA && !hasB) {
          changes.push({
            op: 'remove',
            path: nextPath,
            pointer: nextPtr,
            oldVal: recA[k],
            newVal: undefined,
            typeA: jsonValueType(recA[k]),
            typeB: null,
          });
        } else if (!hasA && hasB) {
          changes.push({
            op: 'add',
            path: nextPath,
            pointer: nextPtr,
            oldVal: undefined,
            newVal: recB[k],
            typeA: null,
            typeB: jsonValueType(recB[k]),
          });
        } else {
          walk(recA[k], recB[k], nextSegs, nextPath, nextPtr, depth + 1);
        }
      }
      return;
    }

    if (ta === 'array') {
      const arrA = a as unknown[];
      const arrB = b as unknown[];
      if (ignoreArrayOrder) {
        const matched = matchUnorderedArrayItems(arrA, arrB, segments, opts, depth);
        ignoredCount += matched.ignoredCount;
        // Descending removal index preserves valid RFC 6902 array offsets
        for (let i = matched.unmatchedA.length - 1; i >= 0; i--) {
          const { item, idx } = matched.unmatchedA[i]!;
          changes.push({
            op: 'remove',
            path: formatJsonPathSeg(jsonPath, idx, true),
            pointer: `${pointer}/${idx}`,
            oldVal: item,
            newVal: undefined,
            typeA: jsonValueType(item),
            typeB: null,
          });
        }
        for (const { item, idx } of matched.unmatchedB) {
          changes.push({
            op: 'add',
            path: formatJsonPathSeg(jsonPath, idx, true),
            pointer: `${pointer}/-`,
            oldVal: undefined,
            newVal: item,
            typeA: null,
            typeB: jsonValueType(item),
          });
        }
        return;
      }

      const minLen = Math.min(arrA.length, arrB.length);
      for (let i = 0; i < minLen; i++) {
        walk(
          arrA[i],
          arrB[i],
          [...segments, i],
          formatJsonPathSeg(jsonPath, i, true),
          `${pointer}/${i}`,
          depth + 1
        );
      }
      if (arrA.length > arrB.length) {
        for (let i = arrA.length - 1; i >= arrB.length; i--) {
          const nextSegs = [...segments, i];
          if (isPathIgnored(nextSegs, ignorePatterns)) {
            ignoredCount += 1;
            continue;
          }
          changes.push({
            op: 'remove',
            path: formatJsonPathSeg(jsonPath, i, true),
            pointer: `${pointer}/${i}`,
            oldVal: arrA[i],
            newVal: undefined,
            typeA: jsonValueType(arrA[i]),
            typeB: null,
          });
        }
      } else if (arrB.length > arrA.length) {
        for (let i = arrA.length; i < arrB.length; i++) {
          const nextSegs = [...segments, i];
          if (isPathIgnored(nextSegs, ignorePatterns)) {
            ignoredCount += 1;
            continue;
          }
          changes.push({
            op: 'add',
            path: formatJsonPathSeg(jsonPath, i, true),
            pointer: `${pointer}/-`,
            oldVal: undefined,
            newVal: arrB[i],
            typeA: null,
            typeB: jsonValueType(arrB[i]),
          });
        }
      }
      return;
    }

    // Here ta === tb; same-type scalars use strict equality so e.g. "007" vs "7" stays distinct
    if (a !== b) {
      changes.push({ op: 'replace', path: jsonPath, pointer, oldVal: a, newVal: b, typeA: ta, typeB: tb });
    }
  }

  walk(valA, valB, [], '$', '', 0);
  return { changes, ignoredCount };
}

export function buildJsonPatch(changes: readonly JsonDiffChange[]): JsonPatchOperation[] {
  const out: JsonPatchOperation[] = [];
  for (const c of changes) {
    if (c.op === 'keyOrder') continue;
    if (c.op === 'remove') {
      out.push({ op: 'remove', path: c.pointer || '' });
    } else {
      out.push({ op: c.op, path: c.pointer || '', value: c.newVal });
    }
  }
  return out;
}

export function normalizeForLineDiff(
  val: unknown,
  opts: JsonDiffOptions,
  segments: readonly (string | number)[] = [],
  depth = 0
): unknown {
  assertDiffDepth(depth);
  if (val === null || val === undefined) return val;
  if (Array.isArray(val)) {
    const items: Array<{ val: unknown; sig: string }> = [];
    for (let idx = 0; idx < val.length; idx++) {
      const nextSegs = [...segments, idx];
      if (isPathIgnored(nextSegs, opts.ignorePatterns)) continue;
      const normItem = normalizeForLineDiff(val[idx], opts, nextSegs, depth + 1);
      items.push({
        val: normItem,
        sig: opts.ignoreArrayOrder ? canonicalizeForSet(val[idx], nextSegs, opts, null, depth + 1) : '',
      });
    }
    if (opts.ignoreArrayOrder) {
      items.sort((x, y) => (x.sig < y.sig ? -1 : x.sig > y.sig ? 1 : 0));
    }
    return items.map((x) => x.val);
  }
  if (typeof val === 'object') {
    const rec = val as Record<string, unknown>;
    const keys = Object.keys(rec);
    if (opts.ignoreKeyOrder) keys.sort();
    const out = Object.create(null) as Record<string, unknown>;
    for (const k of keys) {
      const nextSegs = [...segments, k];
      if (isPathIgnored(nextSegs, opts.ignorePatterns)) continue;
      out[k] = normalizeForLineDiff(rec[k], opts, nextSegs, depth + 1);
    }
    return out;
  }
  if (opts.looseType) {
    const norm = normalizeLooseScalar(val);
    if (norm) return norm.value;
  }
  return val;
}

function normalizeSingleSideForLineDiff(
  val: unknown,
  opts: JsonDiffOptions,
  segments: readonly (string | number)[],
  depth: number
): unknown {
  assertDiffDepth(depth);
  if (val === null || val === undefined) return val;
  if (Array.isArray(val)) {
    const strictOpts: JsonDiffOptions = opts.looseType ? { ...opts, looseType: false } : opts;
    const items: Array<{ val: unknown; sig: string }> = [];
    for (let idx = 0; idx < val.length; idx++) {
      const nextSegs = [...segments, idx];
      if (isPathIgnored(nextSegs, opts.ignorePatterns)) continue;
      items.push({
        val: normalizeSingleSideForLineDiff(val[idx], opts, nextSegs, depth + 1),
        sig: opts.ignoreArrayOrder
          ? canonicalizeForSet(val[idx], nextSegs, strictOpts, null, depth + 1)
          : '',
      });
    }
    if (opts.ignoreArrayOrder) {
      items.sort((x, y) => (x.sig < y.sig ? -1 : x.sig > y.sig ? 1 : 0));
    }
    return items.map((x) => x.val);
  }
  if (typeof val === 'object') {
    const rec = val as Record<string, unknown>;
    const keys = Object.keys(rec);
    if (opts.ignoreKeyOrder) keys.sort();
    const out = Object.create(null) as Record<string, unknown>;
    for (const k of keys) {
      const nextSegs = [...segments, k];
      if (isPathIgnored(nextSegs, opts.ignorePatterns)) continue;
      out[k] = normalizeSingleSideForLineDiff(rec[k], opts, nextSegs, depth + 1);
    }
    return out;
  }
  return val;
}

/**
 * Paired canonical normalization for Line Diff so that `looseType` only collapses
 * cross-type equivalent scalars (e.g. "1" vs 1) while preserving same-type string
 * differences (e.g. "007" vs "7", "TRUE" vs "true") consistently with Tree Diff.
 */
export function normalizePairForLineDiff(
  valA: unknown,
  valB: unknown,
  opts: JsonDiffOptions,
  segments: readonly (string | number)[] = [],
  depth = 0
): { a: unknown; b: unknown } {
  assertDiffDepth(depth);
  if (isPathIgnored(segments, opts.ignorePatterns)) {
    return { a: undefined, b: undefined };
  }
  const ta = jsonValueType(valA);
  const tb = jsonValueType(valB);

  if (ta !== tb) {
    if (opts.looseType && looseScalarEqual(valA, valB)) {
      const norm = normalizeLooseScalar(valA);
      if (norm) return { a: norm.value, b: norm.value };
    }
    return {
      a: normalizeSingleSideForLineDiff(valA, opts, segments, depth),
      b: normalizeSingleSideForLineDiff(valB, opts, segments, depth),
    };
  }

  if (ta === 'object') {
    const recA = valA as Record<string, unknown>;
    const recB = valB as Record<string, unknown>;
    const keysA = Object.keys(recA).filter(
      (k) => !isPathIgnored([...segments, k], opts.ignorePatterns)
    );
    const keysB = Object.keys(recB).filter(
      (k) => !isPathIgnored([...segments, k], opts.ignorePatterns)
    );
    if (opts.ignoreKeyOrder) {
      keysA.sort();
      keysB.sort();
    }
    const pairedVals = new Map<string, { a: unknown; b: unknown }>();
    for (const k of keysA) {
      if (Object.prototype.hasOwnProperty.call(recB, k)) {
        pairedVals.set(
          k,
          normalizePairForLineDiff(recA[k], recB[k], opts, [...segments, k], depth + 1)
        );
      }
    }
    const outA = Object.create(null) as Record<string, unknown>;
    for (const k of keysA) {
      const p = pairedVals.get(k);
      outA[k] = p
        ? p.a
        : normalizeSingleSideForLineDiff(recA[k], opts, [...segments, k], depth + 1);
    }
    const outB = Object.create(null) as Record<string, unknown>;
    for (const k of keysB) {
      const p = pairedVals.get(k);
      outB[k] = p
        ? p.b
        : normalizeSingleSideForLineDiff(recB[k], opts, [...segments, k], depth + 1);
    }
    return { a: outA, b: outB };
  }

  if (ta === 'array') {
    const arrA = valA as unknown[];
    const arrB = valB as unknown[];
    if (opts.ignoreArrayOrder) {
      const matched = matchUnorderedArrayItems(arrA, arrB, segments, opts, depth);
      const sortedPairs = [...matched.matchedPairs].sort((x, y) =>
        x.sortSig < y.sortSig ? -1 : x.sortSig > y.sortSig ? 1 : 0
      );
      const sortedUnmatchedA = [...matched.unmatchedA].sort((x, y) =>
        x.sortSig < y.sortSig ? -1 : x.sortSig > y.sortSig ? 1 : 0
      );
      const sortedUnmatchedB = [...matched.unmatchedB].sort((x, y) =>
        x.sortSig < y.sortSig ? -1 : x.sortSig > y.sortSig ? 1 : 0
      );
      const outA: unknown[] = [];
      const outB: unknown[] = [];
      for (const pair of sortedPairs) {
        const norm = normalizePairForLineDiff(
          pair.itemA,
          pair.itemB,
          opts,
          [...segments, pair.idxA],
          depth + 1
        );
        outA.push(norm.a);
        outB.push(norm.b);
      }
      for (const entry of sortedUnmatchedA) {
        outA.push(
          normalizeSingleSideForLineDiff(entry.item, opts, [...segments, entry.idx], depth + 1)
        );
      }
      for (const entry of sortedUnmatchedB) {
        outB.push(
          normalizeSingleSideForLineDiff(entry.item, opts, [...segments, entry.idx], depth + 1)
        );
      }
      return { a: outA, b: outB };
    }

    const outA: unknown[] = [];
    const outB: unknown[] = [];
    const maxLen = Math.max(arrA.length, arrB.length);
    for (let i = 0; i < maxLen; i++) {
      const nextSegs = [...segments, i];
      if (isPathIgnored(nextSegs, opts.ignorePatterns)) continue;
      if (i < arrA.length && i < arrB.length) {
        const norm = normalizePairForLineDiff(arrA[i], arrB[i], opts, nextSegs, depth + 1);
        outA.push(norm.a);
        outB.push(norm.b);
      } else if (i < arrA.length) {
        outA.push(normalizeSingleSideForLineDiff(arrA[i], opts, nextSegs, depth + 1));
      } else {
        outB.push(normalizeSingleSideForLineDiff(arrB[i], opts, nextSegs, depth + 1));
      }
    }
    return { a: outA, b: outB };
  }

  return { a: valA, b: valB };
}

export function computeLcsLineDiff(
  linesA: readonly string[],
  linesB: readonly string[]
): LcsLineDiffRow[] {
  const m = linesA.length;
  const n = linesB.length;
  if (m * n > 200_000) {
    const out: LcsLineDiffRow[] = [];
    const maxLen = Math.max(m, n);
    for (let i = 0; i < maxLen; i++) {
      if (i < m && i < n && linesA[i] === linesB[i]) {
        out.push({ type: 'eq', text: linesA[i]!, lineA: i + 1, lineB: i + 1 });
      } else {
        if (i < m) out.push({ type: 'del', text: linesA[i]!, lineA: i + 1, lineB: null });
        if (i < n) out.push({ type: 'add', text: linesB[i]!, lineA: null, lineB: i + 1 });
      }
    }
    return out;
  }

  const dp = Array.from({ length: m + 1 }, () => new Int32Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    const row = dp[i]!;
    const nextRow = dp[i + 1]!;
    for (let j = n - 1; j >= 0; j--) {
      row[j] =
        linesA[i] === linesB[j]
          ? nextRow[j + 1]! + 1
          : nextRow[j]! >= row[j + 1]!
            ? nextRow[j]!
            : row[j + 1]!;
    }
  }

  const res: LcsLineDiffRow[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (linesA[i] === linesB[j]) {
      res.push({ type: 'eq', text: linesA[i]!, lineA: i + 1, lineB: j + 1 });
      i += 1;
      j += 1;
    } else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) {
      res.push({ type: 'del', text: linesA[i]!, lineA: i + 1, lineB: null });
      i += 1;
    } else {
      res.push({ type: 'add', text: linesB[j]!, lineA: null, lineB: j + 1 });
      j += 1;
    }
  }
  while (i < m) {
    res.push({ type: 'del', text: linesA[i]!, lineA: i + 1, lineB: null });
    i += 1;
  }
  while (j < n) {
    res.push({ type: 'add', text: linesB[j]!, lineA: null, lineB: j + 1 });
    j += 1;
  }
  return res;
}

export function collapseLineDiffContext(
  rows: readonly LcsLineDiffRow[],
  contextLines = 1
): LcsLineDiffRow[] {
  const hasDiffRow = rows.some((row) => row.type !== 'eq');
  if (!hasDiffRow) return [];

  const keep = new Uint8Array(rows.length);
  for (let idx = 0; idx < rows.length; idx++) {
    if (rows[idx]!.type !== 'eq') {
      const start = Math.max(0, idx - contextLines);
      const end = Math.min(rows.length - 1, idx + contextLines);
      for (let k = start; k <= end; k++) keep[k] = 1;
    }
  }

  const visible: LcsLineDiffRow[] = [];
  let skipping = false;
  for (let idx = 0; idx < rows.length; idx++) {
    if (keep[idx]) {
      visible.push(rows[idx]!);
      skipping = false;
    } else if (!skipping) {
      visible.push({ type: 'sep', text: '···', lineA: null, lineB: null });
      skipping = true;
    }
  }
  return visible;
}

export function formatDiffValuePreview(val: unknown, maxLen = 140): string {
  if (val === undefined) return 'undefined';
  try {
    const str = JSON.stringify(val);
    return str.length > maxLen ? `${str.slice(0, maxLen - 1)}…` : str;
  } catch {
    return String(val);
  }
}
