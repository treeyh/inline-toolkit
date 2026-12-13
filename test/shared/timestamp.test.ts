import { describe, expect, it } from 'vitest';
import {
  convertDateToTimestamps,
  detectTimestampUnit,
  formatRelativeAndWeekday,
  isYearInRange,
  parseTimestampInput,
  parseWallClockString,
} from '../../src/shared/tools/timestamp.js';

describe('timestamp core utilities', () => {
  it('auto-detects 10/13/16/19-digit timestamp units accurately', () => {
    expect(detectTimestampUnit('1764310700')).toBe('s');
    expect(detectTimestampUnit('1764310700123')).toBe('ms');
    expect(detectTimestampUnit('1764310700123456')).toBe('us');
    expect(detectTimestampUnit('1764310700123456789')).toBe('ns');
  });

  it('parses 10/13/16/19-digit timestamps without precision loss on 19-digit nanoseconds', () => {
    const sec = parseTimestampInput('1764310700', 'auto');
    expect(sec).not.toBeNull();
    expect(sec?.actualUnit).toBe('s');
    expect(sec?.epochMs).toBe(1764310700000);
    expect(sec?.subMsNanos).toBe(0);

    const ms = parseTimestampInput('1764310700456', 'auto');
    expect(ms?.actualUnit).toBe('ms');
    expect(ms?.epochMs).toBe(1764310700456);

    const us = parseTimestampInput('1764310700456789', 'auto');
    expect(us?.actualUnit).toBe('us');
    expect(us?.epochMs).toBe(1764310700456);
    expect(us?.subMsNanos).toBe(789000);

    // 19 digits exceed Number.MAX_SAFE_INTEGER; BigInt must preserve exact ms and sub-ms nanos
    const ns = parseTimestampInput('1764310700456789123', 'auto');
    expect(ns?.actualUnit).toBe('ns');
    expect(ns?.epochMs).toBe(1764310700456);
    expect(ns?.subMsNanos).toBe(789123);
  });

  it('supports manual unit override, negative timestamps, fractional seconds, and rejects garbage', () => {
    const manual = parseTimestampInput('1764310700', 'ms');
    expect(manual?.actualUnit).toBe('ms');
    expect(manual?.detectedBy).toBe('manual');
    expect(manual?.epochMs).toBe(1764310700);

    const neg = parseTimestampInput('-86400', 's');
    expect(neg?.date.toISOString()).toBe('1969-12-31T00:00:00.000Z');

    const frac = parseTimestampInput('1700000000.25', 's');
    expect(frac?.epochMs).toBe(1700000000250);

    // Negative sub-millisecond timestamps must floor toward -Infinity with positive subMsNanos
    const negUs = parseTimestampInput('-500', 'us');
    expect(negUs?.epochMs).toBe(-1);
    expect(negUs?.subMsNanos).toBe(500_000);
    expect(negUs?.date.toISOString()).toBe('1969-12-31T23:59:59.999Z');

    const negNs = parseTimestampInput('-1', 'ns');
    expect(negNs?.epochMs).toBe(-1);
    expect(negNs?.subMsNanos).toBe(999_999);

    // Exact decimal parsing for fractional timestamps (no float64 nanosecond corruption or 1_000_000 ns overflow)
    const fracNs = parseTimestampInput('1700000000.123456789', 's');
    expect(fracNs?.epochMs).toBe(1700000000123);
    expect(fracNs?.subMsNanos).toBe(456_789);

    const fracCarry = parseTimestampInput('0.9999999', 'ms');
    expect(fracCarry?.epochMs).toBe(1);
    expect(fracCarry?.subMsNanos).toBe(0);

    const negFrac = parseTimestampInput('-1.250001', 's');
    expect(negFrac?.epochMs).toBe(-1251);
    expect(negFrac?.subMsNanos).toBe(999_000);

    expect(parseTimestampInput('not-a-timestamp', 'auto')).toBeNull();
    expect(parseTimestampInput('', 'auto')).toBeNull();
  });

  it('strictly validates wall-clock date strings and rejects impossible calendar dates', () => {
    expect(parseWallClockString('2026-11-28 14:18:20.05')).toEqual({
      year: 2026,
      month: 11,
      day: 28,
      hour: 14,
      minute: 18,
      second: 20,
      ms: 50,
    });
    expect(parseWallClockString('2024/02/29 23:59:59')).toEqual({
      year: 2024,
      month: 2,
      day: 29,
      hour: 23,
      minute: 59,
      second: 59,
      ms: 0,
    });
    expect(parseWallClockString('2026-02-31 12:00:00')).toBeNull();
    expect(parseWallClockString('2025-02-29 12:00:00')).toBeNull();
    expect(parseWallClockString('2026-04-31 00:00:00')).toBeNull();
    expect(parseWallClockString('2026-13-01 00:00:00')).toBeNull();
  });

  it('converts Date to s/ms/us/ns strings cleanly including epoch zero', () => {
    expect(convertDateToTimestamps(new Date(0))).toEqual({
      sec: '0',
      ms: '0',
      us: '0',
      ns: '0',
      utcIso: '1970-01-01T00:00:00.000Z',
    });

    const d = new Date('2026-11-28T06:18:20.123Z');
    const msStr = String(d.getTime());
    expect(convertDateToTimestamps(d)).toEqual({
      sec: String(Math.floor(d.getTime() / 1000)),
      ms: msStr,
      us: `${msStr}000`,
      ns: `${msStr}000000`,
      utcIso: '2026-11-28T06:18:20.123Z',
    });
  });

  it('formats relative time & weekday via Intl and checks year ranges', () => {
    const now = Date.UTC(2026, 10, 28, 12, 0, 0);
    const twoHoursAgo = new Date(now - 2 * 3600 * 1000);
    const relEn = formatRelativeAndWeekday(twoHoursAgo, 'en', now);
    expect(relEn).toContain('2 hours ago');
    expect(relEn).toContain('Saturday');

    const relZh = formatRelativeAndWeekday(twoHoursAgo, 'zh-cn', now);
    expect(relZh).toContain('2小时前');

    // Invalid IANA timezone must gracefully fall back instead of throwing RangeError
    expect(() => formatRelativeAndWeekday(twoHoursAgo, 'en', now, 'Invalid/Zone')).not.toThrow();
    expect(formatRelativeAndWeekday(twoHoursAgo, 'en', now, 'Invalid/Zone')).toContain('2 hours ago');

    expect(isYearInRange(new Date('2026-11-28T00:00:00Z'), [2000, 2100])).toBe(true);
    expect(isYearInRange(new Date(9876543210 * 1000), [2000, 2100])).toBe(false);
    expect(isYearInRange(new Date(9876543210 * 1000), [2000, 2300])).toBe(true);
  });
});
