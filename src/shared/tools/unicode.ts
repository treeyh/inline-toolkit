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

  return options.format === 'codepoint' && !options.nonAsciiOnly
    ? tokens.join(' ')
    : tokens.join('');
}

const UNICODE_ESCAPE_RE =
  /\\u\{([0-9a-fA-F]{1,6})\}|\\u([0-9a-fA-F]{4})|&#[xX]([0-9a-fA-F]{1,6});|&#([0-9]{1,7});|(?:(?<![A-Za-z])|(?<=[uU]\+[0-9a-fA-F]{4,6}))[uU]\+([0-9a-fA-F]{4,6})(?![0-9a-fA-F])/g;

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
      cpHex: string | undefined
    ) => {
      if (es6Hex !== undefined) {
        const cp = parseInt(es6Hex, 16);
        return cp <= 0x10ffff ? String.fromCodePoint(cp) : match;
      }
      if (u4Hex !== undefined) {
        return String.fromCharCode(parseInt(u4Hex, 16));
      }
      if (htmlHex !== undefined) {
        const cp = parseInt(htmlHex, 16);
        return cp <= 0x10ffff ? String.fromCodePoint(cp) : match;
      }
      if (htmlDec !== undefined) {
        const cp = parseInt(htmlDec, 10);
        return cp <= 0x10ffff ? String.fromCodePoint(cp) : match;
      }
      if (cpHex !== undefined) {
        const cp = parseInt(cpHex, 16);
        return cp <= 0x10ffff ? String.fromCodePoint(cp) : match;
      }
      return match;
    }
  );
}

export function inspectUnicodeCodePoints(input: string, limit = 24): UnicodeInspection {
  const chars = Array.from(input);
  const items: UnicodeCodePointItem[] = chars.slice(0, limit).map((ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    const codePointHex = `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`;
    const utf8Hex = Array.from(utf8Encoder.encode(ch))
      .map((b) => b.toString(16).toUpperCase().padStart(2, '0'))
      .join(' ');
    const glyph = ch === ' ' ? '␠' : ch === '\n' ? '↵' : ch === '\t' ? '⇥' : ch;
    return { char: ch, glyph, codePointHex, utf8Hex };
  });
  return { total: chars.length, items };
}
