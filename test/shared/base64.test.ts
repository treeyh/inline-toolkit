import { describe, expect, it } from 'vitest';
import {
  bytesToBase64,
  decodeBase64,
  encodeBase64,
  getUtf8ByteLength,
  toBase64DataUrl,
} from '../../src/shared/tools/base64.js';

describe('base64 utilities', () => {
  it('encodes and decodes UTF-8 text including CJK and emoji round-trip', () => {
    const sample = '{"app":"Inline Toolkit","msg":"你好世界 🚀"}';
    const encoded = encodeBase64(sample, { urlSafe: false, noPad: false, lineMode: false });
    expect(encoded).toBe('eyJhcHAiOiJJbmxpbmUgVG9vbGtpdCIsIm1zZyI6IuS9oOWlveS4lueVjCDwn5qAIn0=');
    expect(decodeBase64(encoded, { lineMode: false })).toEqual({ ok: true, value: sample });
    expect(getUtf8ByteLength('你好🚀')).toBe(10);
  });

  it('supports URL-safe alphabet and padding omission on encode and decode', () => {
    // 0xfb, 0xff produces +/ in standard Base64; test string yielding + / and =
    const sample = 'subjects?_d=1&x=?>';
    const std = encodeBase64(sample, { urlSafe: false, noPad: false, lineMode: false });
    const urlSafeNoPad = encodeBase64(sample, { urlSafe: true, noPad: true, lineMode: false });

    expect(urlSafeNoPad).not.toMatch(/[+/=]/);
    expect(urlSafeNoPad).toBe(std.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''));
    expect(decodeBase64(urlSafeNoPad, { lineMode: false })).toEqual({ ok: true, value: sample });
  });

  it('supports line-by-line encoding and decoding while preserving empty lines', () => {
    const multiline = 'hello\n\n世界';
    const encoded = encodeBase64(multiline, { urlSafe: false, noPad: false, lineMode: true });
    expect(encoded).toBe('aGVsbG8=\n\n5LiW55WM');
    expect(decodeBase64(encoded, { lineMode: true })).toEqual({ ok: true, value: multiline });
  });

  it('builds a valid UTF-8 text/plain Data URL and rejects invalid Base64 or corrupted UTF-8', () => {
    expect(toBase64DataUrl('hi')).toBe('data:text/plain;charset=utf-8;base64,aGk=');
    expect(decodeBase64('not@valid!base64', { lineMode: false })).toEqual({
      ok: false,
      error: 'invalid',
    });
    expect(decodeBase64('abcde', { lineMode: false })).toEqual({
      ok: false,
      error: 'invalid',
    });
    // Malformed partial or excessive '=' padding must be rejected
    expect(decodeBase64('aG=', { lineMode: false })).toEqual({
      ok: false,
      error: 'invalid',
    });
    expect(decodeBase64('aG===', { lineMode: false })).toEqual({
      ok: false,
      error: 'invalid',
    });
    // 0xFF 0xFE is not valid UTF-8
    expect(decodeBase64('//4=', { lineMode: false })).toEqual({
      ok: false,
      error: 'invalid',
    });
  });

  it('preserves leading UTF-8 BOM (U+FEFF), handles MIME line breaks, and encodes arbitrary bytes', () => {
    const withBom = '\uFEFFhello';
    const b64Bom = encodeBase64(withBom, { urlSafe: false, noPad: false, lineMode: false });
    expect(b64Bom).toBe('77u/aGVsbG8=');
    expect(decodeBase64(b64Bom, { lineMode: false })).toEqual({ ok: true, value: withBom });
    expect(decodeBase64('77u/', { lineMode: false })).toEqual({ ok: true, value: '\uFEFF' });

    // MIME wrapped whitespace in single mode & invalid line rejection in lineMode
    expect(decodeBase64('SGVs\r\nbG8=', { lineMode: false })).toEqual({ ok: true, value: 'Hello' });
    expect(decodeBase64('SGVsbG8=\n@@invalid@@', { lineMode: true })).toEqual({
      ok: false,
      error: 'invalid',
    });

    // bytesToBase64 across full byte range 0x00..0xFF
    const allBytes = Uint8Array.from({ length: 256 }, (_, i) => i);
    expect(bytesToBase64(allBytes)).toBe(Buffer.from(allBytes).toString('base64'));

    // Zero-allocation getUtf8ByteLength must match TextEncoder across ASCII, 2/3/4-byte UTF-8, and lone surrogates
    const encoder = new TextEncoder();
    const samples = [
      '',
      'hello ASCII 123',
      'café résumé Українська',
      '你好世界 日本語 한국어',
      '🚀🎉👨‍👩‍👧‍👦',
      '\uD800',
      '\uDC00',
      'a\uD800b\uDC00c\uD83D\uDE80',
      '\uD800\uD800\uDE80',
    ];
    for (const s of samples) {
      expect(getUtf8ByteLength(s), `utf8 byte length for ${JSON.stringify(s)}`).toBe(
        encoder.encode(s).length
      );
    }
  });
});
