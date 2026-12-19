import { describe, expect, it } from 'vitest';
import {
  addCalendarMonthsInZone,
  computeCalendarDiff,
  computeTimeAddSub,
  computeTimeDiff,
  convertDateToTimestamps,
  countWeekdaysAndWeekends,
  detectTimestampUnit,
  formatIso8601Duration,
  formatRelativeAndWeekday,
  isYearInRange,
  parseFlexibleTimeInput,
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

  it('parses flexible time inputs (timestamps, ISO-8601 with offset, wall-clock in zone, RFC 2822) and rejects impossible dates', () => {
    expect(parseFlexibleTimeInput('1700000000', 'UTC')?.toISOString()).toBe(
      '2023-11-14T22:13:20.000Z'
    );
    expect(parseFlexibleTimeInput('2026-12-18T14:00:00+08:00', 'UTC')?.toISOString()).toBe(
      '2026-12-18T06:00:00.000Z'
    );
    expect(parseFlexibleTimeInput('2026-12-18 14:00:00', 'Asia/Shanghai')?.toISOString()).toBe(
      '2026-12-18T06:00:00.000Z'
    );
    expect(parseFlexibleTimeInput('Fri, 18 Dec 2026 06:00:00 GMT', 'UTC')?.toISOString()).toBe(
      '2026-12-18T06:00:00.000Z'
    );
    // Reject invalid calendar dates (no silent JS Date rollover)
    expect(parseFlexibleTimeInput('2026-02-30 12:00:00', 'UTC')).toBeNull();
    expect(parseFlexibleTimeInput('2026-02-30T12:00:00Z', 'UTC')).toBeNull();
    expect(parseFlexibleTimeInput('2026-12-18T12:00:00+25:00', 'UTC')).toBeNull();
    expect(parseFlexibleTimeInput('not-a-date', 'UTC')).toBeNull();
  });

  it('computes calendar month clamping, exact calendar diff, workdays/weekends, and ISO-8601 durations', () => {
    // End-of-month clamping: Jan 31 + 1 month -> Feb 28 (non-leap) / Feb 29 (leap)
    expect(
      addCalendarMonthsInZone(new Date('2026-01-31T10:00:00.000Z'), 1, 'UTC').toISOString()
    ).toBe('2026-02-28T10:00:00.000Z');
    expect(
      addCalendarMonthsInZone(new Date('2024-01-31T10:00:00.000Z'), 1, 'UTC').toISOString()
    ).toBe('2024-02-29T10:00:00.000Z');

    const cal = computeCalendarDiff(
      new Date('2025-01-15T08:00:00.000Z'),
      new Date('2026-03-17T10:30:15.250Z'),
      'UTC'
    );
    expect(cal).toEqual({ y: 1, mo: 2, d: 2, h: 2, m: 30, s: 15, ms: 250 });

    // Inclusive Mon 2026-12-14 .. Sun 2026-12-20 = 5 workdays, 2 weekend days
    expect(
      countWeekdaysAndWeekends(
        new Date('2026-12-14T09:00:00.000Z'),
        new Date('2026-12-20T18:00:00.000Z'),
        'UTC'
      )
    ).toEqual({ work: 5, weekend: 2 });
    expect(
      countWeekdaysAndWeekends(
        new Date('2026-12-18T00:00:00.000Z'),
        new Date('2026-12-18T00:00:00.000Z'),
        'UTC'
      )
    ).toEqual({ work: 0, weekend: 0 });

    expect(formatIso8601Duration(0)).toBe('PT0S');
    expect(formatIso8601Duration((3 * 86400 + 4 * 3600 + 25 * 60 + 12) * 1000)).toBe('P3DT4H25M12S');
    expect(formatIso8601Duration(1500)).toBe('PT1.5S');
  });

  it('computes time diff and time add/sub including negative direction and overflow guard', () => {
    const diff = computeTimeDiff('2026-12-15 00:00:00', '2026-12-18 04:25:12', 'UTC');
    expect(diff).not.toBeNull();
    expect(diff?.direction).toBe('later');
    expect(diff?.headline).toBe('+3d 4h 25m 12s');
    expect(diff?.isoDuration).toBe('P3DT4H25M12S');
    expect(diff?.diffMs).toBe((3 * 86400 + 4 * 3600 + 25 * 60 + 12) * 1000);

    const rev = computeTimeDiff('2026-12-18 00:00:00', '2026-12-17 00:00:00', 'UTC');
    expect(rev?.direction).toBe('earlier');
    expect(rev?.headline).toBe('-1d 0h 0m 0s');
    expect(rev?.isoDuration).toBe('-P1D');

    const added = computeTimeAddSub('2026-12-18 00:00:00', 'UTC', 'add', {
      y: 0,
      mo: 1,
      w: 0,
      d: 7,
      h: 2,
      m: 30,
      s: 0,
      ms: 0,
    });
    expect(added.ok).toBe(true);
    if (added.ok) {
      expect(added.date.toISOString()).toBe('2027-01-25T02:30:00.000Z');
    }

    const overflow = computeTimeAddSub('2026-12-18 00:00:00', 'UTC', 'add', {
      y: 999999999,
      mo: 0,
      w: 0,
      d: 0,
      h: 0,
      m: 0,
      s: 0,
      ms: 0,
    });
    expect(overflow).toEqual({ ok: false, reason: 'overflow' });

    const infOverflow = computeTimeAddSub('2026-12-18 00:00:00', 'UTC', 'add', {
      y: Infinity,
      mo: 0,
      w: 0,
      d: 0,
      h: 0,
      m: 0,
      s: 0,
      ms: 0,
    });
    expect(infOverflow).toEqual({ ok: false, reason: 'overflow' });

    const subbed = computeTimeAddSub('2026-12-18 00:00:00', 'UTC', 'sub', {
      y: 0,
      mo: 0,
      w: 1,
      d: 0,
      h: 0,
      m: 0,
      s: 0,
      ms: 0,
    });
    expect(subbed.ok).toBe(true);
    if (subbed.ok) {
      expect(subbed.date.toISOString()).toBe('2026-12-11T00:00:00.000Z');
    }
  });

  it('handles invalid timezones, Invalid Date, DST spring-forward, 0..99/BCE years, RFC 2822 strictness, and tiny negative diffs safely', () => {
    // Invalid IANA timezone falls back safely instead of throwing RangeError
    expect(() => computeTimeDiff('1700000000', '1700086400', 'Invalid/Zone')).not.toThrow();
    expect(computeTimeDiff('1700000000', '1700086400', 'Invalid/Zone')?.diffMs).toBe(86_400_000);
    expect(() =>
      computeTimeAddSub('1700000000', 'Invalid/Zone', 'add', {
        y: 1,
        mo: 0,
        w: 0,
        d: 0,
        h: 0,
        m: 0,
        s: 0,
        ms: 0,
      })
    ).not.toThrow();

    // Invalid Date guards
    expect(Number.isNaN(addCalendarMonthsInZone(new Date(NaN), 1, 'UTC').getTime())).toBe(true);
    expect(computeCalendarDiff(new Date(NaN), new Date(), 'UTC')).toEqual({
      y: 0,
      mo: 0,
      d: 0,
      h: 0,
      m: 0,
      s: 0,
      ms: 0,
    });
    expect(countWeekdaysAndWeekends(new Date(NaN), new Date(), 'UTC')).toEqual({
      work: 0,
      weekend: 0,
    });

    // Years 0..99 in non-UTC timezone must not jump +1900 years
    expect(
      addCalendarMonthsInZone(new Date('2026-01-01T12:00:00Z'), -24000, 'Asia/Shanghai')
        .getUTCFullYear()
    ).toBe(26);
    expect(
      computeCalendarDiff(
        new Date('0001-01-01T00:00:00Z'),
        new Date('0050-01-01T00:00:00Z'),
        'Asia/Shanghai'
      ).y
    ).toBe(49);
    expect(parseFlexibleTimeInput('0050-05-15 12:00:00', 'UTC')?.toISOString()).toBe(
      '0050-05-15T12:00:00.000Z'
    );

    // BCE / year 0000 preserves era sign
    expect(
      addCalendarMonthsInZone(new Date('0000-01-01T00:00:00Z'), 1, 'UTC').toISOString()
    ).toBe('0000-02-01T00:00:00.000Z');
    expect(
      computeCalendarDiff(
        new Date('-002000-01-01T00:00:00Z'),
        new Date('2026-01-01T00:00:00Z'),
        'UTC'
      ).y
    ).toBe(4026);

    // DST spring-forward gap (America/New_York 2026-03-08 02:00 -> 03:00):
    // Mar 8 01:45 EST is BEFORE Mar 8 02:30 gap (shifted forward to 03:30 EDT), so NOT a full month yet
    const dstDiff = computeCalendarDiff(
      new Date('2026-02-08T07:30:00Z'),
      new Date('2026-03-08T06:45:00Z'),
      'America/New_York'
    );
    expect(dstDiff.mo).toBe(0);

    // RFC 2822 rejects impossible calendar date and honors selected timezone if offset omitted
    expect(parseFlexibleTimeInput('Fri, 31 Feb 2026 06:00:00 GMT', 'UTC')).toBeNull();
    expect(parseFlexibleTimeInput('Fri, 18 Dec 2026 14:00:00', 'Asia/Shanghai')?.toISOString()).toBe(
      '2026-12-18T06:00:00.000Z'
    );

    // Tiny negative diff must not render "-0" and reversed countWeekdaysAndWeekends must handle order
    const tinyNeg = computeTimeDiff('2026-12-18T00:00:00.001Z', '2026-12-18T00:00:00.000Z', 'UTC');
    expect(tinyNeg?.totalDays).toBe('0');
    expect(tinyNeg?.totalHours).toBe('0');
    expect(tinyNeg?.totalMins).toBe('0');
    expect(
      countWeekdaysAndWeekends(
        new Date('2026-12-20T00:00:00Z'),
        new Date('2026-12-14T00:00:00Z'),
        'UTC'
      )
    ).toEqual({ work: 5, weekend: 2 });
  });
});
