const utf8Encoder = new TextEncoder();

export type UnicodeFormat = 'u4' | 'es6' | 'codepoint' | 'html';

export interface UnicodeEncodeOptions {
  format: UnicodeFormat;
  nonAsciiOnly: boolean;
  uppercase: boolean;
}

export interface UnicodeCodePointItem {
  char: string;
  glyph: string;
  codePointHex: string;
  utf8Hex: string;
}

export interface UnicodeInspection {
  total: number;
  items: UnicodeCodePointItem[];
}

export function encodeUnicode(input: string, options: UnicodeEncodeOptions): string {
  if (!input) {
    return '';
  }
  const hexFmt = (num: number, minLen: number): string => {
    const h = num.toString(16).padStart(minLen, '0');
    return options.uppercase ? h.toUpperCase() : h;
  };

  const chars = Array.from(input);
  const tokens = chars.map((ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    if (options.nonAsciiOnly && cp <= 0x7f) {
      return ch;
    }
    if (options.format === 'u4') {
      if (cp <= 0xffff) {
        return `\\u${hexFmt(cp, 4)}`;
      }
      const off = cp - 0x10000;
      const hi = 0xd800 + (off >> 10);
      const lo = 0xdc00 + (off & 0x3ff);
      return `\\u${hexFmt(hi, 4)}\\u${hexFmt(lo, 4)}`;
    }
    if (options.format === 'es6') {
      return `\\u{${hexFmt(cp, 4)}}`;
    }
    if (options.format === 'codepoint') {
      return `U+${hexFmt(cp, 4)}`;
    }
    return `&#x${hexFmt(cp, 4)};`;
  });

  if (options.format === 'codepoint') {
    if (!options.nonAsciiOnly) {
      return tokens.join(' ');
    }
    const parts: string[] = [];
    let prevWasCodepoint = false;
    let prevWasAsciiLetter = false;
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i]!;
      const cp = chars[i]!.codePointAt(0) ?? 0;
      const isCodepoint = cp > 0x7f;
      if (isCodepoint) {
        if (!prevWasCodepoint && prevWasAsciiLetter) {
          parts.push(' ');
        }
        prevWasAsciiLetter = false;
      } else {
        const isHexDigit =
          (cp >= 48 && cp <= 57) || (cp >= 65 && cp <= 70) || (cp >= 97 && cp <= 102);
        if (prevWasCodepoint && isHexDigit) {
          parts.push(' ');
        }
        prevWasAsciiLetter = (cp >= 65 && cp <= 90) || (cp >= 97 && cp <= 122);
      }
      parts.push(tok);
      prevWasCodepoint = isCodepoint;
    }
    return parts.join('');
  }

  return tokens.join('');
}

const UNICODE_ESCAPE_RE =
  /\\u\{([0-9a-fA-F]+)\}|\\u([0-9a-fA-F]{4})|&#[xX]([0-9a-fA-F]+);|&#([0-9]+);|[A-Za-z](?:[uU]\+[0-9a-fA-F]+)+|((?:[uU]\+[0-9a-fA-F]{4,6}(?![0-9a-fA-F]))+)/g;

function parseCodePoint(digits: string, radix: 10 | 16): number | null {
  const trimmed = digits.replace(/^0+/, '') || '0';
  if (trimmed.length > (radix === 16 ? 6 : 7)) {
    return null;
  }
  const cp = parseInt(trimmed, radix);
  return cp <= 0x10ffff ? cp : null;
}

export function decodeUnicode(input: string): string {
  if (!input) {
    return '';
  }
  return input.replace(
    UNICODE_ESCAPE_RE,
    (
      match,
      es6Hex: string | undefined,
      u4Hex: string | undefined,
      htmlHex: string | undefined,
      htmlDec: string | undefined,
      cpChain: string | undefined
    ) => {
      if (es6Hex !== undefined) {
        const cp = parseCodePoint(es6Hex, 16);
        return cp !== null ? String.fromCodePoint(cp) : match;
      }
      if (u4Hex !== undefined) {
        return String.fromCharCode(parseInt(u4Hex, 16));
      }
      if (htmlHex !== undefined) {
        const cp = parseCodePoint(htmlHex, 16);
        return cp !== null ? String.fromCodePoint(cp) : match;
      }
      if (htmlDec !== undefined) {
        const cp = parseCodePoint(htmlDec, 10);
        return cp !== null ? String.fromCodePoint(cp) : match;
      }
      if (cpChain !== undefined) {
        return cpChain.replace(/[uU]\+([0-9a-fA-F]{4,6})/g, (tok, hex: string) => {
          const cp = parseCodePoint(hex, 16);
          return cp !== null ? String.fromCodePoint(cp) : tok;
        });
      }
      return match;
    }
  );
}

export function countCodePoints(input: string): number {
  let count = 0;
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < input.length) {
      const next = input.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        i += 1;
      }
    }
    count += 1;
  }
  return count;
}

export function inspectUnicodeCodePoints(input: string, limit = 24): UnicodeInspection {
  const items: UnicodeCodePointItem[] = [];
  let total = 0;
  for (const ch of input) {
    total += 1;
    if (items.length < limit) {
      const cp = ch.codePointAt(0) ?? 0;
      const codePointHex = `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`;
      const isLoneSurrogate = cp >= 0xd800 && cp <= 0xdfff;
      const utf8Hex = isLoneSurrogate
        ? 'N/A'
        : Array.from(utf8Encoder.encode(ch))
            .map((b) => b.toString(16).toUpperCase().padStart(2, '0'))
            .join(' ');
      const glyph = ch === ' ' ? '␠' : ch === '\n' ? '↵' : ch === '\t' ? '⇥' : ch;
      items.push({ char: ch, glyph, codePointHex, utf8Hex });
    }
  }
  return { total, items };
}
