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

    // Ordinary words like CPU+1234 and chained CPU+4E16U+754C must not be misinterpreted as Unicode code points
    expect(decodeUnicode('CPU+1234')).toBe('CPU+1234');
    expect(decodeUnicode('CPU+4E16U+754C')).toBe('CPU+4E16U+754C');

    // codepoint + nonAsciiOnly must separate ambiguous boundaries so adjacent hex digits or ASCII letters are never corrupted
    const cjkDigitEnc = encodeUnicode('第1版', {
      format: 'codepoint',
      nonAsciiOnly: true,
      uppercase: false,
    });
    expect(cjkDigitEnc).toBe('U+7b2c 1U+7248');
    expect(decodeUnicode(cjkDigitEnc)).toBe('第 1版');

    const cjkHexAlphaEnc = encodeUnicode('中A文', {
      format: 'codepoint',
      nonAsciiOnly: true,
      uppercase: false,
    });
    expect(cjkHexAlphaEnc).toBe('U+4e2d A U+6587');
    expect(decodeUnicode(cjkHexAlphaEnc)).toBe('中 A 文');

    const asciiBeforeCjk = encodeUnicode('Hello世界', {
      format: 'codepoint',
      nonAsciiOnly: true,
      uppercase: false,
    });
    expect(asciiBeforeCjk).toBe('Hello U+4e16U+754c');
    expect(decodeUnicode(asciiBeforeCjk)).toBe('Hello 世界');

    const cafeEnc = encodeUnicode('café', {
      format: 'codepoint',
      nonAsciiOnly: true,
      uppercase: false,
    });
    expect(cafeEnc).toBe('caf U+00e9');
    expect(decodeUnicode(cafeEnc)).toBe('caf é');
  });

  it('supports leading-zero escapes, leaves out-of-range code points intact, and flags lone surrogates in inspection', () => {
    expect(decodeUnicode('\\u{0000041}')).toBe('A');
    expect(decodeUnicode('&#x0000041;')).toBe('A');
    expect(decodeUnicode('&#00000065;')).toBe('A');

    expect(decodeUnicode('\\u{110000}')).toBe('\\u{110000}');
    expect(decodeUnicode('&#x110000;')).toBe('&#x110000;');
    expect(decodeUnicode('&#1114112;')).toBe('&#1114112;');
    expect(decodeUnicode('U+110000')).toBe('U+110000');

    const lone = inspectUnicodeCodePoints('\uD800');
    expect(lone.items[0]).toEqual({
      char: '\uD800',
      glyph: '\uD800',
      codePointHex: 'U+D800',
      utf8Hex: 'N/A',
    });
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

  it('encodes large mixed ASCII/CJK text in codepoint nonAsciiOnly mode in linear time (no O(N^2) regex scan)', () => {
    const bigMixed = 'a你'.repeat(25_000);
    const t0 = performance.now();
    const out = encodeUnicode(bigMixed, {
      format: 'codepoint',
      nonAsciiOnly: true,
      uppercase: true,
    });
    const elapsedMs = performance.now() - t0;
    expect(out.startsWith('a U+4F60 a U+4F60')).toBe(true);
    expect(elapsedMs).toBeLessThan(300);
  });
});
