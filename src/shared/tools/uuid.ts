import { defaultRandomBytesFiller, getRandomBytes, type RandomBytesFiller } from '../random.js';
import type { UuidQuoteStyle, UuidVersion } from '../settings.js';

export interface UuidDeps {
  now?: () => number;
  randomBytes?: RandomBytesFiller;
}

export interface UuidBatchOptions extends UuidDeps {
  maxCount?: number;
}

export interface UuidFormatOptions {
  uppercase: boolean;
  hyphens: boolean;
  quote: UuidQuoteStyle;
}

export interface ParsedUuidResult {
  valid: boolean;
  normalized: string | null;
  version: number | null;
  variant: string | null;
  v7TimestampMs: number | null;
  v7Date: Date | null;
}

function bytesToUuid(bytes: Uint8Array): string {
  let hex = '';
  for (let i = 0; i < 16; i++) {
    hex += (bytes[i] ?? 0).toString(16).padStart(2, '0');
  }
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function generateUuidV4(deps?: UuidDeps): string {
  const bytes = getRandomBytes(16, deps?.randomBytes ?? defaultRandomBytesFiller);
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  return bytesToUuid(bytes);
}

/**
 * Creates a monotonic RFC 9562 UUID v7 generator.
 * Within the same millisecond, increments the 12-bit rand_a counter instead of
 * advancing the real millisecond timestamp.
 */
export function createUuidV7Generator(deps?: UuidDeps): () => string {
  const nowFn = deps?.now ?? Date.now;
  const fill = deps?.randomBytes ?? defaultRandomBytesFiller;

  let lastMs = -1;
  let lastSeq = 0;

  return () => {
    const bytes = getRandomBytes(16, fill);
    const currentMs = Math.trunc(nowFn());

    if (currentMs > lastMs) {
      lastMs = currentMs;
      // Reserve top bit of 12-bit rand_a as 0 on fresh ms to allow >= 2048 monotonic IDs per ms
      const randA = (((bytes[6] ?? 0) & 0x07) << 8) | (bytes[7] ?? 0);
      lastSeq = randA;
    } else {
      lastSeq += 1;
      if (lastSeq > 0x0fff) {
        lastMs += 1;
        lastSeq = 0;
      }
    }

    const msBig = BigInt(lastMs);
    bytes[0] = Number((msBig >> 40n) & 0xffn);
    bytes[1] = Number((msBig >> 32n) & 0xffn);
    bytes[2] = Number((msBig >> 24n) & 0xffn);
    bytes[3] = Number((msBig >> 16n) & 0xffn);
    bytes[4] = Number((msBig >> 8n) & 0xffn);
    bytes[5] = Number(msBig & 0xffn);

    // 4-bit version (7) + 12-bit monotonic rand_a
    bytes[6] = 0x70 | ((lastSeq >> 8) & 0x0f);
    bytes[7] = lastSeq & 0xff;

    // 2-bit RFC 4122/9562 variant (10)
    bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;

    return bytesToUuid(bytes);
  };
}

const defaultV7Generator = createUuidV7Generator();

export function generateUuidV7(deps?: UuidDeps): string {
  if (deps?.now || deps?.randomBytes) {
    return createUuidV7Generator(deps)();
  }
  return defaultV7Generator();
}

export function formatUuid(raw: string, options: UuidFormatOptions): string {
  let value = options.hyphens ? raw : raw.replace(/-/g, '');
  value = options.uppercase ? value.toUpperCase() : value.toLowerCase();
  if (options.quote === 'single') {
    return `'${value}'`;
  }
  if (options.quote === 'double') {
    return `"${value}"`;
  }
  return value;
}

export function generateUuidBatch(
  count: number,
  version: UuidVersion,
  format: UuidFormatOptions,
  options?: UuidBatchOptions
): string[] {
  const maxLimit = Math.max(1, Math.trunc(options?.maxCount ?? 100));
  const safeCount = Math.min(maxLimit, Math.max(1, Math.trunc(count) || 1));
  const hasCustomDeps = Boolean(options?.now || options?.randomBytes);
  const v7Gen =
    version === 'v7' ? (hasCustomDeps ? createUuidV7Generator(options) : defaultV7Generator) : null;
  const results: string[] = [];

  for (let i = 0; i < safeCount; i++) {
    const raw = version === 'v7' ? v7Gen!() : generateUuidV4(options);
    results.push(formatUuid(raw, format));
  }

  return results;
}

const HYPHENATED_UUID_RE = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const COMPACT_UUID_RE = /^[0-9a-fA-F]{32}$/;

function stripOuterQuotes(input: string): string {
  const trimmed = input.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export function parseUuid(raw: string): ParsedUuidResult {
  const unwrapped = stripOuterQuotes(raw);
  if (!unwrapped || (!HYPHENATED_UUID_RE.test(unwrapped) && !COMPACT_UUID_RE.test(unwrapped))) {
    return {
      valid: false,
      normalized: null,
      version: null,
      variant: null,
      v7TimestampMs: null,
      v7Date: null,
    };
  }

  const clean = unwrapped.replace(/-/g, '').toLowerCase();
  const normalized = `${clean.slice(0, 8)}-${clean.slice(8, 12)}-${clean.slice(12, 16)}-${clean.slice(16, 20)}-${clean.slice(20)}`;
  const version = parseInt(clean[12]!, 16);
  const variantNibble = parseInt(clean[16]!, 16);

  let variant: string;
  if ((variantNibble & 0xc) === 0x8) {
    variant = 'RFC 4122/9562';
  } else if ((variantNibble & 0x8) === 0x0) {
    variant = 'NCS';
  } else if ((variantNibble & 0xe) === 0xc) {
    variant = 'Microsoft';
  } else {
    variant = 'Reserved';
  }

  let v7TimestampMs: number | null = null;
  let v7Date: Date | null = null;
  if (version === 7) {
    v7TimestampMs = parseInt(clean.slice(0, 12), 16);
    const d = new Date(v7TimestampMs);
    v7Date = Number.isNaN(d.getTime()) ? null : d;
  }

  return {
    valid: true,
    normalized,
    version,
    variant,
    v7TimestampMs,
    v7Date,
  };
}
