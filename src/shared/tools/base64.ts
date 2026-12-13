const utf8Encoder = new TextEncoder();
const utf8Decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

export interface Base64EncodeOptions {
  urlSafe: boolean;
  noPad: boolean;
  lineMode: boolean;
}

export interface Base64DecodeOptions {
  lineMode: boolean;
}

export type Base64DecodeResult =
  | { ok: true; value: string }
  | { ok: false; error: 'invalid' };

export function getUtf8ByteLength(str: string): number {
  let bytes = 0;
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code < 0x80) {
      bytes += 1;
    } else if (code < 0x800) {
      bytes += 2;
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
      const next = str.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        bytes += 4;
        i += 1;
      } else {
        bytes += 3;
      }
    } else {
      bytes += 3;
    }
  }
  return bytes;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]!);
  }
  return btoa(bin);
}

function encodeBase64Single(str: string, urlSafe: boolean, noPad: boolean): string {
  let b64 = bytesToBase64(utf8Encoder.encode(str));
  if (urlSafe) {
    b64 = b64.replace(/\+/g, '-').replace(/\//g, '_');
  }
  if (noPad) {
    b64 = b64.replace(/=+$/, '');
  }
  return b64;
}

function decodeBase64Single(str: string): string {
  const cleaned = str.replace(/\s+/g, '');
  if (!cleaned) {
    return '';
  }
  let norm = cleaned.replace(/-/g, '+').replace(/_/g, '/');
  if (
    !/^[A-Za-z0-9+/]*={0,2}$/.test(norm) ||
    norm.length % 4 === 1 ||
    (norm.includes('=') && norm.length % 4 !== 0)
  ) {
    throw new Error('Invalid Base64 alphabet or length');
  }
  while (norm.length % 4 !== 0) {
    norm += '=';
  }
  const bin = atob(norm);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return utf8Decoder.decode(bytes);
}

export function encodeBase64(input: string, options: Base64EncodeOptions): string {
  if (!input) {
    return '';
  }
  if (options.lineMode) {
    return input
      .split(/\r?\n/)
      .map((line) => (line ? encodeBase64Single(line, options.urlSafe, options.noPad) : ''))
      .join('\n');
  }
  return encodeBase64Single(input, options.urlSafe, options.noPad);
}

export function decodeBase64(input: string, options: Base64DecodeOptions): Base64DecodeResult {
  if (!input) {
    return { ok: true, value: '' };
  }
  try {
    const value = options.lineMode
      ? input
          .split(/\r?\n/)
          .map((line) => (line ? decodeBase64Single(line) : ''))
          .join('\n')
      : decodeBase64Single(input);
    return { ok: true, value };
  } catch {
    return { ok: false, error: 'invalid' };
  }
}

export function toBase64DataUrl(input: string): string {
  const stdB64 = encodeBase64Single(input, false, false);
  return `data:text/plain;charset=utf-8;base64,${stdB64}`;
}
