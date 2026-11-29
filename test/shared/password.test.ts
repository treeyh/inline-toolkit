import { describe, expect, it } from 'vitest';
import {
  evaluatePasswordStrength,
  generatePassword,
  generatePasswordBatch,
} from '../../src/shared/tools/password.js';

describe('password core utilities', () => {
  it('supports lengths up to 4096 and clamps values outside 1..4096', () => {
    const opts = {
      length: 256,
      useUpper: true,
      useLower: true,
      useNumbers: true,
      useSymbols: true,
      excludeAmbiguous: true,
      symbols: '!@#$%^&*-_=+',
    };

    expect(generatePassword(opts).value).toHaveLength(256);
    expect(generatePassword({ ...opts, length: 4096 }).value).toHaveLength(4096);
    expect(generatePassword({ ...opts, length: 9999 }).value).toHaveLength(4096);
    expect(generatePassword({ ...opts, length: 0 }).value).toHaveLength(1);
  });

  it('guarantees every enabled character class appears at least once when length permits', () => {
    const opts = {
      length: 4,
      useUpper: true,
      useLower: true,
      useNumbers: true,
      useSymbols: true,
      excludeAmbiguous: true,
      symbols: '!@#',
    };

    for (let i = 0; i < 50; i++) {
      const { value } = generatePassword(opts);
      expect(value).toMatch(/[A-Z]/);
      expect(value).toMatch(/[a-z]/);
      expect(value).toMatch(/[0-9]/);
      expect(value).toMatch(/[!@#]/);
    }
  });

  it('excludes ambiguous characters (0, O, 1, l, I) including from custom symbols', () => {
    const res = generatePassword({
      length: 300,
      useUpper: true,
      useLower: true,
      useNumbers: true,
      useSymbols: true,
      excludeAmbiguous: true,
      symbols: '!@0O1lI#',
    });

    expect(res.value).not.toMatch(/[0O1lI]/);
  });

  it('avoids modulo bias via rejection sampling on CSPRNG uint32 values', () => {
    // Pool of 3 chars ('a', 'b', 'c'): 2^32 % 3 === 1, so 0xffffffff is rejected.
    const feed = [
      0xff, 0xff, 0xff, 0xff, // rejected (>= limit)
      0x00, 0x00, 0x00, 0x02, // accepted -> index 2 ('c')
    ];
    let offset = 0;
    const filler = (buf: Uint8Array) => {
      for (let i = 0; i < buf.length; i++) {
        buf[i] = feed[offset++] ?? 0;
      }
      return buf;
    };

    const res = generatePassword(
      {
        length: 1,
        useUpper: false,
        useLower: false,
        useNumbers: false,
        useSymbols: true,
        excludeAmbiguous: false,
        symbols: 'abc',
      },
      { randomBytes: filler }
    );

    expect(res.value).toBe('c');
    expect(offset).toBe(8);
  });

  it('computes entropy bits, strength levels, and batches accurately', () => {
    expect(evaluatePasswordStrength(100, 1)).toEqual({ bits: 0, level: 'weak', percent: 0 });
    expect(evaluatePasswordStrength(6, 26).level).toBe('weak');
    expect(evaluatePasswordStrength(10, 52).level).toBe('fair');
    expect(evaluatePasswordStrength(12, 62).level).toBe('strong');
    expect(evaluatePasswordStrength(20, 70).level).toBe('veryStrong');

    const batch = generatePasswordBatch(
      {
        length: 20,
        useUpper: true,
        useLower: true,
        useNumbers: true,
        useSymbols: true,
        excludeAmbiguous: true,
        symbols: '!@#$%^&*-_=+',
      },
      5
    );
    expect(batch.passwords).toHaveLength(5);
    expect(new Set(batch.passwords).size).toBe(5);
  });

  it('handles surrogate-pair Unicode symbols without splitting code points', () => {
    const res = generatePassword({
      length: 12,
      useUpper: false,
      useLower: false,
      useNumbers: false,
      useSymbols: true,
      excludeAmbiguous: false,
      symbols: '🔐🔑',
    });

    const codePoints = Array.from(res.value);
    expect(codePoints).toHaveLength(12);
    expect(codePoints.every((ch) => ch === '🔐' || ch === '🔑')).toBe(true);
    expect(res.poolSize).toBe(2);
  });
});
