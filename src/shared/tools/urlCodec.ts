export type UrlCodecScope = 'component' | 'uri';

export type UrlDecodeResult =
  | { ok: true; value: string }
  | { ok: false; error: 'invalid' };

export interface ParsedQueryParam {
  key: string;
  value: string;
}

function toWellFormedUtf16(input: string): string {
  return input.replace(
    /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g,
    '\uFFFD'
  );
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

export function encodeUrlText(input: string, scope: UrlCodecScope, plusSpace: boolean): string {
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

  let out = encodeURIComponent(safeInput);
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
