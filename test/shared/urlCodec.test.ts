import { describe, expect, it } from 'vitest';
import {
  decodeUrlText,
  encodeUrlText,
  parseQueryParams,
} from '../../src/shared/tools/urlCodec.js';

describe('urlCodec utilities', () => {
  it('distinguishes encodeURIComponent and encodeURI scopes', () => {
    const raw = 'https://inline-toolkit.dev/search?q=你好 世界&a=1';
    const comp = encodeUrlText(raw, 'component', false);
    const full = encodeUrlText(raw, 'uri', false);

    expect(comp).toContain('https%3A%2F%2F');
    expect(full).toContain('https://inline-toolkit.dev/search?q=');
    expect(full).toContain('%E4%BD%A0%E5%A5%BD%20%E4%B8%96%E7%95%8C');

    expect(decodeUrlText(comp, 'component', false)).toEqual({ ok: true, value: raw });
    expect(decodeUrlText(full, 'uri', false)).toEqual({ ok: true, value: raw });
  });

  it('supports form-style + space encoding and decoding', () => {
    const encoded = encodeUrlText('hello world+plus', 'component', true);
    expect(encoded).toBe('hello+world%2Bplus');
    expect(decodeUrlText(encoded, 'component', true)).toEqual({
      ok: true,
      value: 'hello world+plus',
    });
  });

  it('returns invalid error on malformed percent-encoding sequences', () => {
    expect(decodeUrlText('%E0%A4%A', 'component', false)).toEqual({
      ok: false,
      error: 'invalid',
    });
    expect(decodeUrlText('100%', 'uri', false)).toEqual({
      ok: false,
      error: 'invalid',
    });
  });

  it('extracts and decodes query parameters from full URLs and standalone query strings', () => {
    expect(
      parseQueryParams('https://inline-toolkit.dev/search?q=%E4%BD%A0%E5%A5%BD+world&lang=zh-cn#top', true)
    ).toEqual([
      { key: 'q', value: '你好 world' },
      { key: 'lang', value: 'zh-cn' },
    ]);

    expect(parseQueryParams('a=1&b=hello%20there', false)).toEqual([
      { key: 'a', value: '1' },
      { key: 'b', value: 'hello there' },
    ]);

    expect(parseQueryParams('plain text without query', false)).toEqual([]);
  });

  it('preserves raw + and % sequences when decodeValues is false and avoids double-decoding when true', () => {
    expect(
      parseQueryParams('https://inline-toolkit.dev/search?expr=a+b&pct=100%25', true, 20, false)
    ).toEqual([
      { key: 'expr', value: 'a+b' },
      { key: 'pct', value: '100%25' },
    ]);

    expect(
      parseQueryParams('https://inline-toolkit.dev/search?expr=a%2Bb&note=hello+world&pct=100%2520', true)
    ).toEqual([
      { key: 'expr', value: 'a+b' },
      { key: 'note', value: 'hello world' },
      { key: 'pct', value: '100%20' },
    ]);
  });
});
