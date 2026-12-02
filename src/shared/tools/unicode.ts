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
    let out = '';
    let prevWasCodepoint = false;
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i]!;
      const isCodepoint = (chars[i]!.codePointAt(0) ?? 0) > 0x7f;
      if (isCodepoint) {
        if (!prevWasCodepoint && out.length > 0 && /[A-Za-z]$/.test(out)) {
          out += ' ';
        }
      } else if (prevWasCodepoint && /^[0-9a-fA-F]/.test(tok)) {
        out += ' ';
      }
      out += tok;
      prevWasCodepoint = isCodepoint;
    }
    return out;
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

export function inspectUnicodeCodePoints(input: string, limit = 24): UnicodeInspection {
  const chars = Array.from(input);
  const items: UnicodeCodePointItem[] = chars.slice(0, limit).map((ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    const codePointHex = `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`;
    const isLoneSurrogate = cp >= 0xd800 && cp <= 0xdfff;
    const utf8Hex = isLoneSurrogate
      ? 'N/A'
      : Array.from(utf8Encoder.encode(ch))
          .map((b) => b.toString(16).toUpperCase().padStart(2, '0'))
          .join(' ');
    const glyph = ch === ' ' ? '␠' : ch === '\n' ? '↵' : ch === '\t' ? '⇥' : ch;
    return { char: ch, glyph, codePointHex, utf8Hex };
  });
  return { total: chars.length, items };
}
