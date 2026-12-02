import { describe, expect, it } from 'vitest';
import {
  decodeUnicode,
  encodeUnicode,
  inspectUnicodeCodePoints,
} from '../../src/shared/tools/unicode.js';

describe('unicode utilities', () => {
  it('encodes BMP and astral emoji characters across all four escape formats', () => {
    const sample = 'Hi 世🚀';

    expect(
      encodeUnicode(sample, { format: 'u4', nonAsciiOnly: true, uppercase: false })
    ).toBe('Hi \\u4e16\\ud83d\\ude80');

    expect(
      encodeUnicode(sample, { format: 'es6', nonAsciiOnly: true, uppercase: true })
    ).toBe('Hi \\u{4E16}\\u{1F680}');

    expect(
      encodeUnicode('A世', { format: 'codepoint', nonAsciiOnly: false, uppercase: true })
    ).toBe('U+0041 U+4E16');

    expect(
      encodeUnicode(sample, { format: 'html', nonAsciiOnly: true, uppercase: true })
    ).toBe('Hi &#x4E16;&#x1F680;');
  });

  it('decodes mixed Unicode escape syntaxes back into original text', () => {
    expect(decodeUnicode('Hi \\u4e16\\ud83d\\ude80')).toBe('Hi 世🚀');
    expect(decodeUnicode('\\u{4E16}\\u{1F680}')).toBe('世🚀');
    expect(decodeUnicode('U+4E16 U+1F680')).toBe('世 🚀');
    expect(decodeUnicode('&#x4E16;&#128640;')).toBe('世🚀');
  });

  it('round-trips adjacent U+XXXX codepoint tokens and avoids double-decoding or prose corruption', () => {
    // Default demo string with nonAsciiOnly + codepoint produces adjacent U+4e16U+754c (ending in hex letter 'c')
    const sample = 'Hello 世界世 🚀';
    const encoded = encodeUnicode(sample, {
      format: 'codepoint',
      nonAsciiOnly: true,
      uppercase: false,
    });
    expect(encoded).toBe('Hello U+4e16U+754cU+4e16 U+1f680');
    expect(decodeUnicode(encoded)).toBe(sample);

    // Single-pass decoding must never double-decode an escaped backslash + escape sequence
    expect(decodeUnicode('\\u{5c}u4e16')).toBe('\\u4e16');
    expect(decodeUnicode('\\u0026#x4E16;')).toBe('&#x4E16;');
    expect(decodeUnicode('\\u0055+4E16')).toBe('U+4E16');

    // Ordinary words like CPU+1234 must not be misinterpreted as Unicode code points
    expect(decodeUnicode('CPU+1234')).toBe('CPU+1234');
  });

  it('inspects code points accurately with UTF-8 hex and respects item limit', () => {
    const info = inspectUnicodeCodePoints('A 世🚀', 3);
    expect(info.total).toBe(4);
    expect(info.items).toEqual([
      { char: 'A', glyph: 'A', codePointHex: 'U+0041', utf8Hex: '41' },
      { char: ' ', glyph: '␠', codePointHex: 'U+0020', utf8Hex: '20' },
      { char: '世', glyph: '世', codePointHex: 'U+4E16', utf8Hex: 'E4 B8 96' },
    ]);

    const full = inspectUnicodeCodePoints('🚀');
    expect(full.items[0]).toEqual({
      char: '🚀',
      glyph: '🚀',
      codePointHex: 'U+1F680',
      utf8Hex: 'F0 9F 9A 80',
    });
  });
});
