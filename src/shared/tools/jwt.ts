import { getBcp47, type SupportedLocale } from '../locales.js';
import { bytesToBase64 } from './base64.js';
import { hmacBytes, sha256Bytes, sha384Bytes, sha512Bytes } from './hash.js';

const utf8Encoder = new TextEncoder();
const utf8Decoder = new TextDecoder('utf-8', { fatal: true });

export const JWT_HMAC_ALGORITHMS = ['HS256', 'HS384', 'HS512'] as const;
export type JwtHmacAlgorithm = (typeof JWT_HMAC_ALGORITHMS)[number];

export interface JwtHmacSpec {
  fn: (bytes: Uint8Array) => Uint8Array;
  blockSize: number;
}

export const JWT_HMAC_SPEC: Record<JwtHmacAlgorithm, JwtHmacSpec> = {
  HS256: { fn: sha256Bytes, blockSize: 64 },
  HS384: { fn: sha384Bytes, blockSize: 128 },
  HS512: { fn: sha512Bytes, blockSize: 128 },
};

export function isJwtHmacAlgorithm(alg: string): alg is JwtHmacAlgorithm {
  return Object.prototype.hasOwnProperty.call(JWT_HMAC_SPEC, alg);
}

export type ParsedJwtResult =
  | {
      ok: true;
      empty: false;
      bearerStripped: boolean;
      token: string;
      rawHeader: string;
      rawPayload: string;
      rawSignature: string;
      header: Record<string, unknown>;
      payload: Record<string, unknown>;
    }
  | {
      ok: false;
      empty: boolean;
      bearerStripped: boolean;
    };

export type JwtVerifyStatus =
  | 'valid'
  | 'invalid'
  | 'missingSecret'
  | 'invalidB64'
  | 'asymmetric'
  | 'none';

export interface JwtVerifyResult {
  status: JwtVerifyStatus;
  alg: string;
}

export type JwtClaimJumpKind = 'timestamp' | 'uuid' | null;

export interface JwtClaimItem {
  key: 'iss' | 'sub' | 'aud' | 'exp' | 'iat' | 'nbf' | 'jti';
  labelKey: string;
  rawStr: string;
  date: Date | null;
  jumpKind: JwtClaimJumpKind;
}

const UUID_LOOSE_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function bytesToBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function base64ToRawBytes(str: string): Uint8Array {
  const cleaned = str.replace(/\s+/g, '');
  if (!cleaned) {
    throw new Error('Invalid Base64');
  }
  let norm = cleaned.replace(/-/g, '+').replace(/_/g, '/');
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(norm) || norm.length % 4 === 1) {
    throw new Error('Invalid Base64');
  }
  if (norm.includes('=') && norm.length % 4 !== 0) {
    throw new Error('Invalid Base64');
  }
  while (norm.length % 4 !== 0) {
    norm += '=';
  }
  const bin = atob(norm);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

export function getJwtSecretBytes(secret: string, isBase64: boolean): Uint8Array {
  if (!secret) {
    return new Uint8Array(0);
  }
  if (!isBase64) {
    return utf8Encoder.encode(secret);
  }
  return base64ToRawBytes(secret);
}

export function signJwtHmac(
  headerObj: Record<string, unknown>,
  payloadObj: Record<string, unknown>,
  alg: string,
  secret: string,
  isBase64: boolean
): string {
  const algUpper = String(alg || '').toUpperCase();
  if (!isJwtHmacAlgorithm(algUpper)) {
    throw new Error(`Unsupported HMAC algorithm: ${alg}`);
  }
  const spec = JWT_HMAC_SPEC[algUpper];
  const h64 = bytesToBase64Url(utf8Encoder.encode(JSON.stringify(headerObj)));
  const p64 = bytesToBase64Url(utf8Encoder.encode(JSON.stringify(payloadObj)));
  const signingInput = `${h64}.${p64}`;
  const keyBytes = getJwtSecretBytes(secret, isBase64);
  const sigBytes = hmacBytes(spec.fn, spec.blockSize, keyBytes, utf8Encoder.encode(signingInput));
  return `${signingInput}.${bytesToBase64Url(sigBytes)}`;
}

export function parseJwtToken(raw: string): ParsedJwtResult {
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    return { ok: false, empty: true, bearerStripped: false };
  }
  let token = trimmed;
  let bearerStripped = false;
  const bearerMatch = token.match(/^(?:authorization\s*:\s*)?bearer\s+([\s\S]+)$/i);
  if (bearerMatch) {
    token = bearerMatch[1]!.trim();
    bearerStripped = true;
  }
  const parts = token.split('.');
  if (
    parts.length !== 3 ||
    !/^[A-Za-z0-9_-]+$/.test(parts[0]!) ||
    !/^[A-Za-z0-9_-]+$/.test(parts[1]!) ||
    !/^[A-Za-z0-9_-]*$/.test(parts[2]!)
  ) {
    return { ok: false, empty: false, bearerStripped };
  }
  try {
    const headerText = utf8Decoder.decode(base64ToRawBytes(parts[0]!));
    const payloadText = utf8Decoder.decode(base64ToRawBytes(parts[1]!));
    const header: unknown = JSON.parse(headerText);
    const payload: unknown = JSON.parse(payloadText);
    if (!header || typeof header !== 'object' || Array.isArray(header)) {
      return { ok: false, empty: false, bearerStripped };
    }
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return { ok: false, empty: false, bearerStripped };
    }
    return {
      ok: true,
      empty: false,
      bearerStripped,
      token,
      rawHeader: parts[0]!,
      rawPayload: parts[1]!,
      rawSignature: parts[2]!,
      header: header as Record<string, unknown>,
      payload: payload as Record<string, unknown>,
    };
  } catch {
    return { ok: false, empty: false, bearerStripped };
  }
}

export function verifyJwtSignature(
  parsed: Extract<ParsedJwtResult, { ok: true }>,
  secret: string,
  isBase64: boolean
): JwtVerifyResult {
  const algRaw = parsed.header.alg;
  const alg = typeof algRaw === 'string' ? algRaw.toUpperCase() : '';
  if (alg === 'NONE' || !alg) {
    return { status: 'none', alg: typeof algRaw === 'string' && algRaw ? algRaw : 'none' };
  }
  if (!isJwtHmacAlgorithm(alg)) {
    return { status: 'asymmetric', alg };
  }
  if (!secret) {
    return { status: 'missingSecret', alg };
  }
  let keyBytes: Uint8Array;
  try {
    keyBytes = getJwtSecretBytes(secret, isBase64);
  } catch {
    return { status: 'invalidB64', alg };
  }
  try {
    const spec = JWT_HMAC_SPEC[alg];
    const expected = hmacBytes(
      spec.fn,
      spec.blockSize,
      keyBytes,
      utf8Encoder.encode(`${parsed.rawHeader}.${parsed.rawPayload}`)
    );
    const expectedB64 = bytesToBase64Url(expected);
    if (expectedB64.length !== parsed.rawSignature.length) {
      return { status: 'invalid', alg };
    }
    let diff = 0;
    for (let i = 0; i < expectedB64.length; i++) {
      diff |= expectedB64.charCodeAt(i) ^ parsed.rawSignature.charCodeAt(i);
    }
    return { status: diff === 0 ? 'valid' : 'invalid', alg };
  } catch {
    return { status: 'invalid', alg };
  }
}

export function toValidJwtDate(val: unknown): Date | null {
  if (typeof val !== 'number' || !Number.isFinite(val)) {
    return null;
  }
  const d = new Date(val * 1000);
  return Number.isNaN(d.getTime()) ? null : d;
}

const JWT_MS_TIMESTAMP_THRESHOLD = 1e11;
const JWT_TIME_CLAIM_KEYS = ['exp', 'iat', 'nbf'] as const;

export function findMillisecondJwtClaims(payload: Record<string, unknown>): string[] {
  const suspect: string[] = [];
  for (const key of JWT_TIME_CLAIM_KEYS) {
    const val = payload[key];
    if (typeof val === 'number' && Number.isFinite(val) && Math.abs(val) > JWT_MS_TIMESTAMP_THRESHOLD) {
      suspect.push(key);
    }
  }
  return suspect;
}

export function formatRelativeShort(
  date: Date | null,
  locale: SupportedLocale,
  nowMs: number = Date.now()
): string {
  if (!date || Number.isNaN(date.getTime())) {
    return '--';
  }
  const diffSec = Math.round((date.getTime() - nowMs) / 1000);
  const abs = Math.abs(diffSec);
  try {
    const rtf = new Intl.RelativeTimeFormat(getBcp47(locale), { numeric: 'auto' });
    if (abs >= 31_536_000) return rtf.format(Math.round(diffSec / 31_536_000), 'year');
    if (abs >= 2_592_000) return rtf.format(Math.round(diffSec / 2_592_000), 'month');
    if (abs >= 86_400) return rtf.format(Math.round(diffSec / 86_400), 'day');
    if (abs >= 3_600) return rtf.format(Math.round(diffSec / 3_600), 'hour');
    if (abs >= 60) return rtf.format(Math.round(diffSec / 60), 'minute');
    return rtf.format(diffSec, 'second');
  } catch {
    return `${diffSec}s`;
  }
}

const STANDARD_CLAIM_DEFS: ReadonlyArray<{
  key: JwtClaimItem['key'];
  labelKey: string;
  isTime: boolean;
}> = [
  { key: 'iss', labelKey: 'jwt.claimIss', isTime: false },
  { key: 'sub', labelKey: 'jwt.claimSub', isTime: false },
  { key: 'aud', labelKey: 'jwt.claimAud', isTime: false },
  { key: 'exp', labelKey: 'jwt.claimExp', isTime: true },
  { key: 'iat', labelKey: 'jwt.claimIat', isTime: true },
  { key: 'nbf', labelKey: 'jwt.claimNbf', isTime: true },
  { key: 'jti', labelKey: 'jwt.claimJti', isTime: false },
];

export function extractJwtClaims(payload: Record<string, unknown>): JwtClaimItem[] {
  const items: JwtClaimItem[] = [];
  for (const def of STANDARD_CLAIM_DEFS) {
    const rawVal = payload[def.key];
    if (rawVal === undefined) {
      continue;
    }
    const rawStr = typeof rawVal === 'object' ? JSON.stringify(rawVal) : String(rawVal);
    let date: Date | null = null;
    let jumpKind: JwtClaimJumpKind = null;
    if (def.isTime) {
      date = toValidJwtDate(rawVal);
      if (date) {
        jumpKind = 'timestamp';
      }
    } else if (def.key === 'jti' && UUID_LOOSE_RE.test(rawStr)) {
      jumpKind = 'uuid';
    }
    items.push({
      key: def.key,
      labelKey: def.labelKey,
      rawStr,
      date,
      jumpKind,
    });
  }
  return items;
}

export const JWT_DEMO_SECRET = 'inline-toolkit-demo-secret';

export function buildDemoJwtToken(idx: number, nowSec = Math.floor(Date.now() / 1000)): string {
  const slot = ((idx % 3) + 3) % 3;
  if (slot === 0) {
    return signJwtHmac(
      { alg: 'HS256', typ: 'JWT', kid: 'key-2026-main' },
      {
        iss: 'https://github.com/treeyh/inline-toolkit/',
        sub: 'user_9527',
        aud: 'inline-toolkit-api',
        role: 'maintainer',
        jti: '019a9f82-3b1c-7d2a-8e4f-1a2b3c4d5e6f',
        iat: nowSec - 600,
        nbf: nowSec - 600,
        exp: nowSec + 172_800,
      },
      'HS256',
      JWT_DEMO_SECRET,
      false
    );
  }
  if (slot === 1) {
    return signJwtHmac(
      { alg: 'HS384', typ: 'JWT' },
      {
        iss: 'auth.inline-toolkit.local',
        sub: 'svc_worker_02',
        scope: 'read:orders write:reports',
        iat: nowSec - 86_400,
        exp: nowSec - 10_800,
      },
      'HS384',
      JWT_DEMO_SECRET,
      false
    );
  }
  const h64 = bytesToBase64Url(utf8Encoder.encode(JSON.stringify({ alg: 'none', typ: 'JWT' })));
  const p64 = bytesToBase64Url(
    utf8Encoder.encode(JSON.stringify({ sub: 'guest_001', admin: true, iat: nowSec - 60 }))
  );
  return `Authorization: Bearer ${h64}.${p64}.`;
}

export type JwtInitialMountAction =
  | 'wait'
  | 'seedDemo'
  | 'keepEmpty'
  | 'useDemoSecret'
  | 'clearSecret';

export interface JwtInitialMountInput {
  hostInitialized: boolean;
  externalOpenSeq: number;
  currentInput: string;
  demoDismissed?: boolean;
}

export function isVerifiedByDemoJwtSecret(raw: string): boolean {
  const parsed = parseJwtToken(raw);
  return parsed.ok && verifyJwtSignature(parsed, JWT_DEMO_SECRET, false).status === 'valid';
}

export function resolveJwtInitialMount(params: JwtInitialMountInput): JwtInitialMountAction {
  if (!params.hostInitialized) {
    return 'wait';
  }
  if (params.externalOpenSeq !== 0) {
    return 'clearSecret';
  }
  if (!params.currentInput.trim()) {
    return params.demoDismissed ? 'keepEmpty' : 'seedDemo';
  }
  return isVerifiedByDemoJwtSecret(params.currentInput) ? 'useDemoSecret' : 'clearSecret';
}
