import { describe, expect, it } from 'vitest';
import {
  createUuidV7Generator,
  formatUuid,
  generateUuidBatch,
  generateUuidV4,
  parseUuid,
} from '../../src/shared/tools/uuid.js';

describe('uuid core utilities', () => {
  it('generates valid RFC 9562 UUID v4 using secure random source', () => {
    let calls = 0;
    const fakeRandom = (buf: Uint8Array) => {
      calls++;
      for (let i = 0; i < buf.length; i++) buf[i] = (i * 17 + 3) & 0xff;
      return buf;
    };

    const u = generateUuidV4({ randomBytes: fakeRandom });
    expect(calls).toBe(1);
    expect(u).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);

    const parsed = parseUuid(u);
    expect(parsed.valid).toBe(true);
    expect(parsed.version).toBe(4);
    expect(parsed.variant).toBe('RFC 4122/9562');
    expect(parsed.v7TimestampMs).toBeNull();
  });

  it('generates strictly monotonic UUID v7 within the same millisecond without faking future timestamps', () => {
    const fixedNow = 1764310700123;
    const gen = createUuidV7Generator({ now: () => fixedNow });
    const list: string[] = [];
    for (let i = 0; i < 100; i++) {
      list.push(gen());
    }

    for (let i = 0; i < list.length; i++) {
      const current = list[i]!;
      expect(current).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
      const parsed = parseUuid(current);
      expect(parsed.valid).toBe(true);
      expect(parsed.version).toBe(7);
      // Must preserve real timestamp instead of adding +i ms
      expect(parsed.v7TimestampMs).toBe(fixedNow);
      if (i > 0) {
        expect(current > list[i - 1]!).toBe(true);
      }
    }
  });

  it('formats UUIDs with uppercase, hyphens toggle, and quote wrappers', () => {
    const sample = '019a9f82-3b1c-7d2a-8e4f-1a2b3c4d5e6f';
    expect(formatUuid(sample, { uppercase: true, hyphens: true, quote: 'none' })).toBe(
      '019A9F82-3B1C-7D2A-8E4F-1A2B3C4D5E6F'
    );
    expect(formatUuid(sample, { uppercase: false, hyphens: false, quote: 'single' })).toBe(
      "'019a9f823b1c7d2a8e4f1a2b3c4d5e6f'"
    );
    expect(formatUuid(sample, { uppercase: false, hyphens: true, quote: 'double' })).toBe(
      '"019a9f82-3b1c-7d2a-8e4f-1a2b3c4d5e6f"'
    );
  });

  it('parses quoted, hyphenless, valid, and invalid UUID strings', () => {
    const validQuoted = parseUuid('"019a9f82-3b1c-7d2a-8e4f-1a2b3c4d5e6f"');
    expect(validQuoted.valid).toBe(true);
    expect(validQuoted.version).toBe(7);
    expect(validQuoted.v7TimestampMs).toBe(parseInt('019a9f823b1c', 16));
    expect(validQuoted.v7Date?.getTime()).toBe(parseInt('019a9f823b1c', 16));

    const validNoHyphen = parseUuid('019a9f823b1c7d2a8e4f1a2b3c4d5e6f');
    expect(validNoHyphen.valid).toBe(true);
    expect(validNoHyphen.version).toBe(7);

    expect(parseUuid('019a9f82-3b1c-7d2a-8e4f-1a2b3c4d5e6').valid).toBe(false);
    expect(parseUuid('019a9f82-3b1c7d2a-8e4f-1a2b3c4d5e6f').valid).toBe(false);
    expect(parseUuid('zzzzzzzz-zzzz-7zzz-8zzz-zzzzzzzzzzzz').valid).toBe(false);
  });

  it('clamps batch count to 1..100 by default and supports larger maxCount for multi-cursor commands', () => {
    const fmt = { uppercase: false, hyphens: true, quote: 'none' as const };
    expect(generateUuidBatch(0, 'v7', fmt)).toHaveLength(1);
    expect(generateUuidBatch(150, 'v4', fmt)).toHaveLength(100);

    const large = generateUuidBatch(150, 'v7', fmt, { maxCount: 150 });
    expect(large).toHaveLength(150);
    expect(new Set(large).size).toBe(150);
  });
});
