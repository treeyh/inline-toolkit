import { describe, expect, it } from 'vitest';
import {
  byteSwapBigInt,
  computeEndianBytes,
  computeFixedWidthViews,
  computeSignedBitMetrics,
  evaluateBitwiseOp,
  formatBigIntBase,
  formatChmodPerm,
  groupDigitsFromRight,
  isShiftBitOp,
  maskToWidth,
  MAX_RADIX_INPUT_DIGITS,
  parseBigIntRadix,
  parseValidCustomBase,
  RADIX_DEMOS,
  toSignedWidth,
} from '../../src/shared/tools/radix.js';

describe('radix conversion and BigInt bitwise utilities', () => {
  it('validates custom base 2..62 strictly', () => {
    expect(parseValidCustomBase('2')).toBe(2);
    expect(parseValidCustomBase(36)).toBe(36);
    expect(parseValidCustomBase('62')).toBe(62);
    expect(parseValidCustomBase('1')).toBeNull();
    expect(parseValidCustomBase('63')).toBeNull();
    expect(parseValidCustomBase('16.5')).toBeNull();
    expect(parseValidCustomBase('')).toBeNull();
  });

  it('parses BigInt across auto prefixes, separators, negatives, and custom bases up to 62 without precision loss', () => {
    const hex = parseBigIntRadix('0xDEAD_BEEF', 'auto');
    expect(hex).toEqual({ ok: true, value: 0xdeadbeefn, base: 16 });

    const oct = parseBigIntRadix('0o755', 'auto');
    expect(oct).toEqual({ ok: true, value: 493n, base: 8 });

    const bin = parseBigIntRadix('-0b1101 0101', 'auto');
    expect(bin).toEqual({ ok: true, value: -213n, base: 2 });

    // Beyond Number.MAX_SAFE_INTEGER (2^53 - 1 = 9007199254740991)
    const big = parseBigIntRadix('9007199254740993', 'auto');
    expect(big).toEqual({ ok: true, value: 9007199254740993n, base: 10 });

    // Base 62 is case-sensitive: 'A' = 10, 'a' = 36
    const b62A = parseBigIntRadix('A', '62');
    const b62a = parseBigIntRadix('a', '62');
    expect(b62A).toEqual({ ok: true, value: 10n, base: 62 });
    expect(b62a).toEqual({ ok: true, value: 36n, base: 62 });

    // Custom base validation errors
    expect(parseBigIntRadix('123', 'custom', '99')).toEqual({ ok: false, empty: false, badBase: true });
    expect(parseBigIntRadix('0xG1', 'auto')).toMatchObject({ ok: false, empty: false, base: 16 });
    expect(parseBigIntRadix('   ', 'auto')).toMatchObject({ ok: false, empty: true });
  });

  it('formats BigInt in bases 2..62 with case, prefix, and right-aligned digit grouping', () => {
    expect(groupDigitsFromRight('1234567', 3, ',')).toBe('1,234,567');
    expect(formatBigIntBase(0xdeadbeefn, 16, { upper: true, prefix: true, group: true })).toBe(
      '0xDEAD BEEF'
    );
    expect(formatBigIntBase(0xdeadbeefn, 16, { upper: false, prefix: false, group: false })).toBe(
      'deadbeef'
    );
    expect(formatBigIntBase(0b101101n, 2, { prefix: true, group: true })).toBe('0b0010 1101');
    expect(formatBigIntBase(-1234567n, 10, { group: true })).toBe('-1,234,567');
    expect(formatBigIntBase(0n, 62)).toBe('0');
    expect(formatBigIntBase(62n, 62)).toBe('10');
    expect(formatBigIntBase(0o755n, 8, { prefix: true })).toBe('0o755');
  });

  it('formats Unix chmod permissions including SUID, SGID, and sticky bits', () => {
    expect(formatChmodPerm(0o755)).toBe('rwxr-xr-x');
    expect(formatChmodPerm(0o644)).toBe('rw-r--r--');
    expect(formatChmodPerm(0o4755)).toBe('rwsr-xr-x');
    expect(formatChmodPerm(0o2750)).toBe('rwxr-s---');
    expect(formatChmodPerm(0o1777)).toBe('rwxrwxrwt');
    expect(formatChmodPerm(0o7666)).toBe('rwSrwSrwT');
  });

  it('computes signed bit metrics, fixed-width Int/UInt two-complement views, and endianness', () => {
    expect(computeSignedBitMetrics(0n)).toEqual({
      signedBitLen: 1,
      byteLen: 1,
      exceedsSafeInteger: false,
    });
    expect(computeSignedBitMetrics(-1n)).toEqual({
      signedBitLen: 2,
      byteLen: 1,
      exceedsSafeInteger: false,
    });
    expect(computeSignedBitMetrics(9007199254740993n).exceedsSafeInteger).toBe(true);

    expect(maskToWidth(-1n, 8)).toBe(0xffn);
    expect(toSignedWidth(0xffn, 8)).toBe(-1n);
    expect(byteSwapBigInt(0x12345678n, 32)).toBe(0x78563412n);

    const fixed = computeFixedWidthViews(300n);
    const w8 = fixed.find((r) => r.width === 8)!;
    expect(w8.signedStr).toBe('44');
    expect(w8.unsignedStr).toBe('44');
    expect(w8.overflow).toBe(true);
    const w16 = fixed.find((r) => r.width === 16)!;
    expect(w16.overflow).toBe(false);

    expect(computeEndianBytes(0xdeadbeefn, true)).toEqual({
      bigEndian: 'DE AD BE EF',
      littleEndian: 'EF BE AD DE',
    });
    expect(computeEndianBytes(-1n, true)).toEqual({
      bigEndian: 'FF',
      littleEndian: 'FF',
    });
  });

  it('evaluates all 9 bitwise operations accurately across widths and signedness', () => {
    expect(isShiftBitOp('SHL')).toBe(true);
    expect(isShiftBitOp('ROR')).toBe(true);
    expect(isShiftBitOp('XOR')).toBe(false);

    expect(evaluateBitwiseOp(0x0fn, 'AND', 0x33n, 8, false).result).toBe(0x03n);
    expect(evaluateBitwiseOp(0x0fn, 'OR', 0x30n, 8, false).result).toBe(0x3fn);
    expect(evaluateBitwiseOp(0x0fn, 'XOR', 0xffn, 8, false).result).toBe(0xf0n);
    expect(evaluateBitwiseOp(0x0fn, 'NOT', 0n, 8, false).result).toBe(0xf0n);
    expect(evaluateBitwiseOp(0x01n, 'SHL', 4n, 8, false).result).toBe(0x10n);
    // Arithmetic right shift (SAR) preserves sign bit; logical right shift (SHR) zero-fills
    expect(evaluateBitwiseOp(0x80n, 'SAR', 2n, 8, true).result).toBe(0xe0n);
    expect(evaluateBitwiseOp(0x80n, 'SHR', 2n, 8, false).result).toBe(0x20n);
    // Rotate left / right wrap bits cleanly modulo width
    expect(evaluateBitwiseOp(0x81n, 'ROL', 1n, 8, false).result).toBe(0x03n);
    expect(evaluateBitwiseOp(0x81n, 'ROR', 1n, 8, false).result).toBe(0xc0n);
    // Large shift count clamped cleanly without throwing RangeError
    expect(evaluateBitwiseOp(0xffn, 'SHL', 999n, 16, false).result).toBe(0n);

    const sample = evaluateBitwiseOp(0x01edn, 'AND', 0x00ffn, 32, false);
    expect(sample.hex).toBe('0x000000ED');
    expect(sample.dec).toBe('237');
    expect(sample.visualLines).toHaveLength(4);

    for (const demo of RADIX_DEMOS) {
      expect(parseBigIntRadix(demo, 'auto').ok).toBe(true);
    }
  });

  it('guards against huge inputs, validates formatBigIntBase range, and covers boundary edge cases', () => {
    // Length cap prevents O(N^2) webview freezes on giant pastes
    expect(MAX_RADIX_INPUT_DIGITS).toBeGreaterThanOrEqual(512);
    const hugeHex = '0x' + 'F'.repeat(MAX_RADIX_INPUT_DIGITS + 1);
    expect(parseBigIntRadix(hugeHex, 'auto')).toMatchObject({
      ok: false,
      empty: false,
      tooLarge: true,
      base: 16,
    });

    // Base 36 literal '0x' must NOT strip 0x prefix; negative zero parses cleanly
    expect(parseBigIntRadix('0x', '36')).toEqual({ ok: true, value: 33n, base: 36 });
    expect(parseBigIntRadix('-0', 'auto')).toEqual({ ok: true, value: 0n, base: 10 });

    // formatBigIntBase rejects invalid bases instead of silently dropping digits
    expect(() => formatBigIntBase(62n, 63)).toThrow(RangeError);
    expect(() => formatBigIntBase(1n, 1)).toThrow(RangeError);

    // -2^k signed boundaries & endianness
    expect(computeSignedBitMetrics(-128n)).toEqual({
      signedBitLen: 8,
      byteLen: 1,
      exceedsSafeInteger: false,
    });
    expect(computeSignedBitMetrics(-129n)).toEqual({
      signedBitLen: 9,
      byteLen: 2,
      exceedsSafeInteger: false,
    });
    expect(computeEndianBytes(-128n, true)).toEqual({
      bigEndian: '80',
      littleEndian: '80',
    });

    // 64-bit byte swap & huge shift/rotate counts
    expect(byteSwapBigInt(0x0102030405060708n, 64)).toBe(0x0807060504030201n);
    expect(evaluateBitwiseOp(0x80n, 'SAR', 8n, 8, true).result).toBe(0xffn);
    expect(evaluateBitwiseOp(0x81n, 'ROL', 10n ** 100n, 8, false).result).toBe(
      evaluateBitwiseOp(0x81n, 'ROL', (10n ** 100n) % 8n, 8, false).result
    );
  });
});
