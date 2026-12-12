import { isYearInRange, parseTimestampInput } from './timestamp.js';
import { parseUuid } from './uuid.js';

export type UrlCodecScope = 'component' | 'uri';

export interface UrlEncodeOptions {
  rfc3986?: boolean;
  lineMode?: boolean;
}

export interface UrlDecodeOptions {
  lineMode?: boolean;
}

export type UrlDecodeResult =
  | { ok: true; value: string }
  | { ok: false; error: 'invalid' };

export interface ParsedQueryParam {
  key: string;
  value: string;
}

export interface UrlQueryParam {
  enabled: boolean;
  key: string;
  value: string;
  hasEquals: boolean;
}

export type UrlParseMode =
  | 'empty'
  | 'full'
  | 'autoProto'
  | 'relative'
  | 'queryOnly'
  | 'invalid';

export interface UrlWarnings {
  auth: boolean;
  idn: string | null;
  longLen: number | null;
}

export interface ParsedUrlResult {
  ok: boolean;
  mode: UrlParseMode;
  wholeEncodedTarget: string | null;
  protocol: string;
  host: string;
  port: string;
  username: string;
  password: string;
  pathname: string;
  hash: string;
  origin: string;
  params: UrlQueryParam[];
  hashRoute: string;
  hashParams: UrlQueryParam[];
  warnings: UrlWarnings;
  hadLeadingQuestion: boolean;
  protocolRelative: boolean;
}

export interface UrlBuildParts {
  protocol: string;
  host: string;
  port: string;
  username: string;
  password: string;
  pathname: string;
  hash: string;
  params: readonly UrlQueryParam[];
  preserveNoQuestionMark?: boolean;
}

export interface UrlBuildResult {
  url: string;
  mode: UrlParseMode;
  origin: string;
  warnings: UrlWarnings;
}

export type UrlParamValueMatch =
  | { kind: 'nestedUrl'; target: string }
  | { kind: 'json'; target: string }
  | { kind: 'timestamp'; target: string }
  | { kind: 'uuid'; target: string };

const STRICT_TS_RE = /^(?:\d{10}|\d{13}|\d{16}|\d{19})$/;
const SCHEME_PREFIX_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//;
const NON_HIERARCHICAL_SCHEME_RE =
  /^(?:mailto|tel|sms|sip|sips|data|javascript|vbscript|about|urn|blob|cid):/i;
const PLAIN_EMAIL_RE = /^[^:\s/@]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/;
const BARE_HOST_RE =
  /^(?:[^\s/@]+@)?(?:localhost|\[[0-9a-fA-F:]+\]|\d{1,3}(?:\.\d{1,3}){3}|[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+)(?::\d{1,5})?(?:[/?#].*)?$/;

function toWellFormedUtf16(input: string): string {
  return input.replace(
    /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g,
    '\uFFFD'
  );
}

function encodeComponentSafe(input: string, rfc3986 = false): string {
  const encoded = encodeURIComponent(toWellFormedUtf16(input));
  if (!rfc3986) {
    return encoded;
  }
  return encoded.replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

function splitUriParts(input: string): { beforeQuery: string; query: string | null; hash: string } {
  const hashIdx = input.indexOf('#');
  const main = hashIdx >= 0 ? input.slice(0, hashIdx) : input;
  const hash = hashIdx >= 0 ? input.slice(hashIdx) : '';
  const qIdx = main.indexOf('?');
  if (qIdx < 0) {
    return { beforeQuery: main, query: null, hash };
  }
  return {
    beforeQuery: main.slice(0, qIdx),
    query: main.slice(qIdx + 1),
    hash,
  };
}

function encodeSingleUrlText(
  input: string,
  scope: UrlCodecScope,
  plusSpace: boolean,
  rfc3986: boolean
): string {
  if (!input) {
    return '';
  }
  const safeInput = toWellFormedUtf16(input);
  if (scope === 'uri') {
    if (!plusSpace) {
      return encodeURI(safeInput);
    }
    const { beforeQuery, query, hash } = splitUriParts(safeInput);
    const encHead = encodeURI(beforeQuery);
    const encHash = hash ? encodeURI(hash) : '';
    if (query === null) {
      return `${encHead}${encHash}`;
    }
    const encQuery = encodeURI(query).replace(/\+/g, '%2B').replace(/%20/g, '+');
    return `${encHead}?${encQuery}${encHash}`;
  }

  let out = encodeComponentSafe(safeInput, rfc3986);
  if (plusSpace) {
    out = out.replace(/%20/g, '+');
  }
  return out;
}

export function encodeUrlText(
  input: string,
  scope: UrlCodecScope,
  plusSpace: boolean,
  options?: UrlEncodeOptions
): string {
  if (!input) {
    return '';
  }
  const rfc3986 = Boolean(options?.rfc3986);
  if (options?.lineMode) {
    return input
      .split(/\r?\n/)
      .map((line) => encodeSingleUrlText(line, scope, plusSpace, rfc3986))
      .join('\n');
  }
  return encodeSingleUrlText(input, scope, plusSpace, rfc3986);
}

function decodeSingleUrlText(
  input: string,
  scope: UrlCodecScope,
  plusSpace: boolean
): UrlDecodeResult {
  if (!input) {
    return { ok: true, value: '' };
  }
  try {
    if (scope === 'uri') {
      if (!plusSpace) {
        return { ok: true, value: decodeURI(input) };
      }
      const { beforeQuery, query, hash } = splitUriParts(input);
      const decHead = decodeURI(beforeQuery);
      const decHash = hash ? decodeURI(hash) : '';
      if (query === null) {
        return { ok: true, value: `${decHead}${decHash}` };
      }
      const decQuery = query
        .split(/(%2[bB]|\+)/)
        .map((part) => {
          if (part === '+') return ' ';
          if (part === '%2B' || part === '%2b') return '+';
          return decodeURI(part);
        })
        .join('');
      return { ok: true, value: `${decHead}?${decQuery}${decHash}` };
    }

    const pre = plusSpace ? input.replace(/\+/g, '%20') : input;
    return { ok: true, value: decodeURIComponent(pre) };
  } catch {
    return { ok: false, error: 'invalid' };
  }
}

export function decodeUrlText(
  input: string,
  scope: UrlCodecScope,
  plusSpace: boolean,
  options?: UrlDecodeOptions
): UrlDecodeResult {
  if (!input) {
    return { ok: true, value: '' };
  }
  if (!options?.lineMode) {
    return decodeSingleUrlText(input, scope, plusSpace);
  }
  const lines = input.split(/\r?\n/);
  const decodedLines: string[] = [];
  for (const line of lines) {
    const res = decodeSingleUrlText(line, scope, plusSpace);
    if (!res.ok) {
      return res;
    }
    decodedLines.push(res.value);
  }
  return { ok: true, value: decodedLines.join('\n') };
}

export function hasMoreUrlDecodeLayers(
  decoded: string,
  scope: UrlCodecScope,
  plusSpace: boolean,
  lineMode = false
): boolean {
  if (!decoded || !/%[0-9a-fA-F]{2}/.test(decoded)) {
    return false;
  }
  const next = decodeUrlText(decoded, scope, plusSpace, { lineMode });
  if (!next.ok) {
    return false;
  }
  // Decoding any %XX sequence strictly shortens UTF-16 length (>= 2 chars),
  // whereas converting literal '+' -> ' ' keeps length constant.
  const baselineLen = lineMode ? decoded.replace(/\r\n/g, '\n').length : decoded.length;
  return next.value.length < baselineLen;
}

function safeDecodeParamPart(part: string, plusSpace: boolean): string {
  const pre = plusSpace ? part.replace(/\+/g, '%20') : part;
  try {
    return decodeURIComponent(pre);
  } catch {
    return part;
  }
}

export function parseQueryParams(
  candidate: string,
  plusSpace: boolean,
  limit = 20,
  decodeValues = true
): ParsedQueryParam[] {
  const trimmed = candidate.trim();
  if (!trimmed) {
    return [];
  }

  const withoutHash = trimmed.split('#')[0] ?? '';
  let qs = '';
  const qIdx = withoutHash.indexOf('?');
  if (qIdx >= 0) {
    qs = withoutHash.slice(qIdx + 1);
  } else if (
    withoutHash.includes('=') &&
    !withoutHash.includes('\n') &&
    !withoutHash.includes('://')
  ) {
    qs = withoutHash;
  }

  if (!qs) {
    return [];
  }

  const pairs = qs.split('&').filter((seg) => seg.includes('='));
  return pairs.slice(0, limit).map((seg) => {
    const eq = seg.indexOf('=');
    const rawKey = seg.slice(0, eq);
    const rawVal = seg.slice(eq + 1);
    return {
      key: decodeValues ? safeDecodeParamPart(rawKey, plusSpace) : rawKey,
      value: decodeValues ? safeDecodeParamPart(rawVal, plusSpace) : rawVal,
    };
  });
}

export function parseRawQueryPairs(
  qs: string,
  plusAsSpace = true,
  decodeValues = true
): UrlQueryParam[] {
  if (!qs) {
    return [];
  }
  const out: UrlQueryParam[] = [];
  for (const seg of qs.split('&')) {
    if (seg === '') {
      continue;
    }
    const eqIdx = seg.indexOf('=');
    const hasEquals = eqIdx >= 0;
    const rawKey = hasEquals ? seg.slice(0, eqIdx) : seg;
    const rawVal = hasEquals ? seg.slice(eqIdx + 1) : '';
    out.push({
      enabled: true,
      key: decodeValues ? safeDecodeParamPart(rawKey, plusAsSpace) : rawKey,
      value: hasEquals ? (decodeValues ? safeDecodeParamPart(rawVal, plusAsSpace) : rawVal) : '',
      hasEquals,
    });
  }
  return out;
}

export function extractQueryPreviewPairs(
  candidate: string,
  plusAsSpace = true,
  decodeValues = true
): UrlQueryParam[] {
  const trimmed = candidate.trim();
  if (!trimmed || trimmed.includes('\n')) {
    return [];
  }
  const withoutHash = trimmed.split('#')[0] ?? '';
  let qs = '';
  const qIdx = withoutHash.indexOf('?');
  if (qIdx >= 0) {
    qs = withoutHash.slice(qIdx + 1);
  } else if (withoutHash.includes('=') && !withoutHash.includes('://')) {
    qs = withoutHash;
  }
  return parseRawQueryPairs(qs, plusAsSpace, decodeValues);
}

export function serializeQueryPairs(params: readonly UrlQueryParam[]): string {
  return params
    .filter((p) => p.enabled && (p.key !== '' || p.value !== ''))
    .map((p) => {
      const k = encodeComponentSafe(p.key);
      if (!p.hasEquals && p.value === '') {
        return k;
      }
      return `${k}=${encodeComponentSafe(p.value)}`;
    })
    .join('&');
}

export function extractPathSegments(pathname: string): string[] {
  if (!pathname) {
    return [];
  }
  return pathname
    .split('/')
    .filter(Boolean)
    .map((seg) => safeDecodeParamPart(seg, false));
}

export function extractHashRouteParams(hash: string): {
  hashRoute: string;
  hashParams: UrlQueryParam[];
} {
  if (!hash) {
    return { hashRoute: '', hashParams: [] };
  }
  const qIdx = hash.indexOf('?');
  if (qIdx >= 0) {
    const hashParams = parseRawQueryPairs(hash.slice(qIdx + 1), true);
    return { hashRoute: hash.slice(0, qIdx) || '#', hashParams };
  }
  if (/^#[^/?#]+=/.test(hash)) {
    const hashParams = parseRawQueryPairs(hash.slice(1), true);
    return { hashRoute: '#', hashParams };
  }
  return { hashRoute: '', hashParams: [] };
}

export function tryDecodeWholeEncodedUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || /\s/.test(trimmed)) {
    return null;
  }
  if (SCHEME_PREFIX_RE.test(trimmed)) {
    return null;
  }
  if (!/%[0-9a-fA-F]{2}/.test(trimmed)) {
    return null;
  }
  let cur = trimmed;
  for (let i = 0; i < 3; i++) {
    try {
      const next = decodeURIComponent(cur);
      if (next === cur) {
        break;
      }
      cur = next;
      if (SCHEME_PREFIX_RE.test(cur)) {
        try {
          new URL(cur);
          return cur;
        } catch {
          // Keep trying another decode layer
        }
      }
    } catch {
      return null;
    }
  }
  return null;
}

export function computeUrlWarnings(
  rawLen: number,
  host: string,
  username: string,
  password: string
): UrlWarnings {
  return {
    auth: Boolean(username || password),
    idn: host && host.toLowerCase().includes('xn--') ? host : null,
    longLen: rawLen > 2048 ? rawLen : null,
  };
}

export function parseUrlFlexible(raw: string): ParsedUrlResult {
  const trimmed = raw.trim();
  const emptyResult: ParsedUrlResult = {
    ok: true,
    mode: 'empty',
    wholeEncodedTarget: null,
    protocol: '',
    host: '',
    port: '',
    username: '',
    password: '',
    pathname: '',
    hash: '',
    origin: '',
    params: [],
    hashRoute: '',
    hashParams: [],
    warnings: { auth: false, idn: null, longLen: null },
    hadLeadingQuestion: false,
    protocolRelative: false,
  };
  if (!trimmed) {
    return emptyResult;
  }

  const wholeEncodedTarget = tryDecodeWholeEncodedUrl(trimmed);
  if (wholeEncodedTarget) {
    return { ...emptyResult, ok: false, mode: 'invalid', wholeEncodedTarget };
  }

  const buildFromUrlObj = (
    u: URL,
    mode: UrlParseMode,
    protocolRelative = false
  ): ParsedUrlResult => {
    const rawSearch = u.search.startsWith('?') ? u.search.slice(1) : u.search;
    const username = safeDecodeParamPart(u.username, false);
    const password = safeDecodeParamPart(u.password, false);
    const { hashRoute, hashParams } = extractHashRouteParams(u.hash);
    const origin =
      !protocolRelative && u.origin && u.origin !== 'null'
        ? u.origin
        : u.protocol && u.host
          ? `${protocolRelative ? '' : u.protocol}//${u.host}`
          : '';
    return {
      ok: true,
      mode,
      wholeEncodedTarget: null,
      protocol: protocolRelative ? '//' : u.protocol,
      host: u.hostname,
      port: u.port,
      username,
      password,
      pathname: u.pathname,
      hash: u.hash,
      origin,
      params: parseRawQueryPairs(rawSearch, true),
      hashRoute,
      hashParams,
      warnings: computeUrlWarnings(trimmed.length, u.hostname, username, password),
      hadLeadingQuestion: false,
      protocolRelative,
    };
  };

  if (SCHEME_PREFIX_RE.test(trimmed)) {
    try {
      return buildFromUrlObj(new URL(trimmed), 'full', false);
    } catch {
      return { ...emptyResult, ok: false, mode: 'invalid' };
    }
  }

  if (trimmed.startsWith('//') && trimmed.length > 2) {
    try {
      return buildFromUrlObj(new URL(`https:${trimmed}`), 'full', true);
    } catch {
      return { ...emptyResult, ok: false, mode: 'invalid' };
    }
  }

  if (trimmed.startsWith('/') || trimmed.startsWith('./') || trimmed.startsWith('../')) {
    const hashIdx = trimmed.indexOf('#');
    const beforeHash = hashIdx >= 0 ? trimmed.slice(0, hashIdx) : trimmed;
    const hash = hashIdx >= 0 ? trimmed.slice(hashIdx) : '';
    const qIdx = beforeHash.indexOf('?');
    const pathname = qIdx >= 0 ? beforeHash.slice(0, qIdx) : beforeHash;
    const qs = qIdx >= 0 ? beforeHash.slice(qIdx + 1) : '';
    const { hashRoute, hashParams } = extractHashRouteParams(hash);
    return {
      ...emptyResult,
      ok: true,
      mode: 'relative',
      pathname,
      hash,
      params: parseRawQueryPairs(qs, true),
      hashRoute,
      hashParams,
      warnings: computeUrlWarnings(trimmed.length, '', '', ''),
    };
  }

  if (trimmed.startsWith('#')) {
    const { hashRoute, hashParams } = extractHashRouteParams(trimmed);
    return {
      ...emptyResult,
      ok: true,
      mode: 'relative',
      hash: trimmed,
      hashRoute,
      hashParams,
      warnings: computeUrlWarnings(trimmed.length, '', '', ''),
    };
  }

  if (NON_HIERARCHICAL_SCHEME_RE.test(trimmed)) {
    return { ...emptyResult, ok: false, mode: 'invalid' };
  }

  const eqIdx = trimmed.indexOf('=');
  const slashIdx = trimmed.indexOf('/');
  const qPos = trimmed.indexOf('?');
  const isPureQuery =
    trimmed.startsWith('?') ||
    (!trimmed.includes(' ') &&
      !/^[a-zA-Z0-9.-]+:\d+/.test(trimmed) &&
      eqIdx > 0 &&
      (slashIdx < 0 || eqIdx < slashIdx) &&
      (qPos < 0 || eqIdx < qPos));
  if (isPureQuery) {
    const hashIdx = trimmed.indexOf('#');
    const beforeHash = hashIdx >= 0 ? trimmed.slice(0, hashIdx) : trimmed;
    const hash = hashIdx >= 0 ? trimmed.slice(hashIdx) : '';
    const hadLeadingQuestion = beforeHash.startsWith('?');
    const qs = hadLeadingQuestion ? beforeHash.slice(1) : beforeHash;
    const { hashRoute, hashParams } = extractHashRouteParams(hash);
    return {
      ...emptyResult,
      ok: true,
      mode: 'queryOnly',
      hash,
      params: parseRawQueryPairs(qs, true),
      hashRoute,
      hashParams,
      warnings: computeUrlWarnings(trimmed.length, '', '', ''),
      hadLeadingQuestion,
    };
  }

  if (!PLAIN_EMAIL_RE.test(trimmed) && BARE_HOST_RE.test(trimmed)) {
    try {
      return buildFromUrlObj(new URL(`https://${trimmed}`), 'autoProto', false);
    } catch {
      // Fall through to invalid
    }
  }

  return { ...emptyResult, ok: false, mode: 'invalid' };
}

export function buildUrlFromParts(parts: UrlBuildParts): UrlBuildResult {
  let proto = parts.protocol.trim();
  const host = parts.host.trim();
  const port = parts.port.trim().replace(/^:/, '');
  const user = parts.username;
  const pass = parts.password;
  let path = parts.pathname;
  let hash = parts.hash.trim();
  const qs = serializeQueryPairs(parts.params);

  if (proto && proto !== '//') {
    proto = proto.replace(/:?\/*$/, ':');
  }
  if (hash && !hash.startsWith('#')) {
    hash = `#${hash}`;
  }
  const formattedHost =
    host.includes(':') && !host.startsWith('[') && !host.endsWith(']') ? `[${host}]` : host;
  if (formattedHost && path && !path.startsWith('/')) {
    path = `/${path}`;
  }

  let url = '';
  let mode: UrlParseMode = 'empty';
  let origin = '';

  if (formattedHost) {
    const auth =
      user || pass
        ? `${encodeComponentSafe(user)}${pass ? `:${encodeComponentSafe(pass)}` : ''}@`
        : '';
    const effProto = proto === '//' ? '//' : `${proto || 'https:'}//`;
    const hostPort = `${formattedHost}${port ? `:${port}` : ''}`;
    url = `${effProto}${auth}${hostPort}${path}${qs ? `?${qs}` : ''}${hash}`;
    mode = 'full';
    origin = `${effProto}${hostPort}`;
  } else if (proto === 'file:' && path) {
    const normPath = path.startsWith('/') ? path : `/${path}`;
    url = `file://${normPath}${qs ? `?${qs}` : ''}${hash}`;
    mode = 'full';
    origin = '';
  } else if (path) {
    url = `${path}${qs ? `?${qs}` : ''}${hash}`;
    mode = 'relative';
  } else if (qs) {
    const prefix = parts.preserveNoQuestionMark ? qs : `?${qs}`;
    url = `${prefix}${hash}`;
    mode = 'queryOnly';
  } else if (hash) {
    url = hash;
    mode = 'relative';
  }

  return {
    url,
    mode,
    origin,
    warnings: computeUrlWarnings(
      url.length,
      formattedHost,
      formattedHost ? user : '',
      formattedHost ? pass : ''
    ),
  };
}

function stripCredentialsFromSingleLine(line: string): string {
  const trimmed = line.trim();
  if (!trimmed) {
    return line;
  }

  const decodedTarget = tryDecodeWholeEncodedUrl(trimmed);
  if (decodedTarget) {
    try {
      const u = new URL(decodedTarget);
      if (u.username || u.password) {
        return '';
      }
    } catch {
      // ignore
    }
  }

  if (SCHEME_PREFIX_RE.test(trimmed)) {
    try {
      const u = new URL(trimmed);
      if (u.username || u.password) {
        u.username = '';
        u.password = '';
        return u.toString();
      }
      return line;
    } catch {
      return trimmed.replace(/^([a-zA-Z][a-zA-Z0-9+.-]*:\/\/)([^/?#\s@]+)@/, '$1');
    }
  }

  if (trimmed.startsWith('//') && trimmed.length > 2) {
    try {
      const u = new URL(`https:${trimmed}`);
      if (u.username || u.password) {
        u.username = '';
        u.password = '';
        return u.toString().replace(/^https:/, '');
      }
      return line;
    } catch {
      return trimmed.replace(/^(\/\/)([^/?#\s@]+)@/, '$1');
    }
  }

  if (
    !NON_HIERARCHICAL_SCHEME_RE.test(trimmed) &&
    !PLAIN_EMAIL_RE.test(trimmed) &&
    BARE_HOST_RE.test(trimmed)
  ) {
    try {
      const u = new URL(`https://${trimmed}`);
      if (u.username || u.password) {
        u.username = '';
        u.password = '';
        return u.toString().replace(/^https:\/\//, '');
      }
    } catch {
      // ignore
    }
  }

  return line;
}

export function stripCredentialsFromUrlText(raw: string): string {
  if (!raw) {
    return raw;
  }
  if (!raw.includes('\n') && !raw.includes('\r')) {
    return stripCredentialsFromSingleLine(raw);
  }
  return raw
    .split(/\r?\n/)
    .map((line) => stripCredentialsFromSingleLine(line))
    .join('\n');
}

export function exportUrlParamsAsJson(params: readonly UrlQueryParam[]): string {
  const obj = Object.create(null) as Record<string, string | null | Array<string | null>>;
  for (const p of params) {
    if (!p.enabled || (p.key === '' && p.value === '')) {
      continue;
    }
    const val: string | null = !p.hasEquals && p.value === '' ? null : p.value;
    if (Object.prototype.hasOwnProperty.call(obj, p.key)) {
      const existing = obj[p.key];
      if (Array.isArray(existing)) {
        existing.push(val);
      } else {
        obj[p.key] = [existing ?? null, val];
      }
    } else {
      obj[p.key] = val;
    }
  }
  return JSON.stringify(obj, null, 2);
}

export function importUrlParamsFromJson(
  rawJson: string
): { ok: true; rows: UrlQueryParam[] } | { ok: false } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false };
  }
  const rows: UrlQueryParam[] = [];
  for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
    if (Array.isArray(v)) {
      for (const item of v) {
        if (item === null || item === undefined) {
          rows.push({ enabled: true, key: k, value: '', hasEquals: false });
        } else {
          rows.push({
            enabled: true,
            key: k,
            value: typeof item === 'object' ? JSON.stringify(item) : String(item),
            hasEquals: true,
          });
        }
      }
    } else if (v === null || v === undefined) {
      rows.push({ enabled: true, key: k, value: '', hasEquals: false });
    } else {
      rows.push({
        enabled: true,
        key: k,
        value: typeof v === 'object' ? JSON.stringify(v) : String(v),
        hasEquals: true,
      });
    }
  }
  return { ok: true, rows };
}

export function classifyUrlParamValue(
  val: string,
  yearRange: [number, number] = [2000, 2100]
): UrlParamValueMatch | null {
  const v = val.trim();
  if (!v) {
    return null;
  }
  if (/^https?:\/\/\S+/i.test(v)) {
    try {
      new URL(v);
      return { kind: 'nestedUrl', target: v };
    } catch {
      // Ignore invalid URL
    }
  }
  const decodedUrl = tryDecodeWholeEncodedUrl(v);
  if (decodedUrl) {
    return { kind: 'nestedUrl', target: decodedUrl };
  }
  if ((v.startsWith('{') && v.endsWith('}')) || (v.startsWith('[') && v.endsWith(']'))) {
    try {
      JSON.parse(v);
      return { kind: 'json', target: v };
    } catch {
      // Ignore invalid JSON
    }
  }
  if (STRICT_TS_RE.test(v)) {
    const parsed = parseTimestampInput(v, 'auto');
    if (parsed && isYearInRange(parsed.date, yearRange)) {
      return { kind: 'timestamp', target: v };
    }
  }
  if (parseUuid(v).valid) {
    return { kind: 'uuid', target: v };
  }
  return null;
}
