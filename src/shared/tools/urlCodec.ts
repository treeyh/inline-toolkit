export type UrlCodecScope = 'component' | 'uri';

export type UrlDecodeResult =
  | { ok: true; value: string }
  | { ok: false; error: 'invalid' };

export interface ParsedQueryParam {
  key: string;
  value: string;
}

export function encodeUrlText(input: string, scope: UrlCodecScope, plusSpace: boolean): string {
  if (!input) {
    return '';
  }
  let out = scope === 'uri' ? encodeURI(input) : encodeURIComponent(input);
  if (plusSpace) {
    out = out.replace(/%20/g, '+');
  }
  return out;
}

export function decodeUrlText(
  input: string,
  scope: UrlCodecScope,
  plusSpace: boolean
): UrlDecodeResult {
  if (!input) {
    return { ok: true, value: '' };
  }
  try {
    const pre = plusSpace ? input.replace(/\+/g, '%20') : input;
    const value = scope === 'uri' ? decodeURI(pre) : decodeURIComponent(pre);
    return { ok: true, value };
  } catch {
    return { ok: false, error: 'invalid' };
  }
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

  let qs = '';
  const qIdx = trimmed.indexOf('?');
  if (qIdx >= 0) {
    qs = trimmed.slice(qIdx + 1).split('#')[0] ?? '';
  } else if (trimmed.includes('=') && !trimmed.includes('\n') && !trimmed.includes('://')) {
    qs = trimmed.split('#')[0] ?? '';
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
