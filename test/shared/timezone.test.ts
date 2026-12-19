import { describe, expect, it, vi } from 'vitest';
import {
  formatDateWithPattern,
  formatIanaZoneWithOffset,
  formatInZone,
  formatIsoWithOffset,
  formatUtcOffset,
  getAllIanaTimezones,
  getDstStatus,
  getTimezoneOffsetMinutes,
  isValidIanaTimezone,
  searchTimezones,
  wallClockToUtcDate,
} from '../../src/shared/tools/timezone.js';

describe('timezone core utilities', () => {
  it('loads full IANA timezone list including UTC and common zones', () => {
    const zones = getAllIanaTimezones();
    expect(zones.length).toBeGreaterThan(300);
    expect(zones).toContain('UTC');
    expect(zones).toContain('Asia/Shanghai');
    expect(zones).toContain('America/New_York');
    expect(zones).toContain('Asia/Tokyo');
  });

  it('computes accurate UTC offsets including half-hour, DST, and sub-second dates', () => {
    const winter = new Date('2026-01-15T12:00:00.999Z');
    const summer = new Date('2026-07-15T12:00:00.999Z');

    expect(getTimezoneOffsetMinutes(winter, 'UTC')).toBe(0);
    expect(formatUtcOffset(0)).toBe('UTC+0');

    expect(getTimezoneOffsetMinutes(winter, 'Asia/Shanghai')).toBe(480);
    expect(formatUtcOffset(480)).toBe('UTC+8');

    expect(getTimezoneOffsetMinutes(winter, 'Asia/Kolkata')).toBe(330);
    expect(formatUtcOffset(330)).toBe('UTC+5:30');

    expect(getTimezoneOffsetMinutes(winter, 'America/New_York')).toBe(-300);
    expect(formatUtcOffset(-300)).toBe('UTC-5');

    expect(getTimezoneOffsetMinutes(summer, 'America/New_York')).toBe(-240);
    expect(formatUtcOffset(-240)).toBe('UTC-4');
  });

  it('detects DST vs standard time in both hemispheres and returns null for non-DST zones', () => {
    const jan = new Date('2026-01-15T12:00:00.000Z');
    const jul = new Date('2026-07-15T12:00:00.000Z');

    expect(getDstStatus(jan, 'America/New_York')).toBe('std');
    expect(getDstStatus(jul, 'America/New_York')).toBe('dst');

    expect(getDstStatus(jan, 'Australia/Sydney')).toBe('dst');
    expect(getDstStatus(jul, 'Australia/Sydney')).toBe('std');

    expect(getDstStatus(jan, 'Asia/Shanghai')).toBeNull();
    expect(getDstStatus(jan, 'UTC')).toBeNull();
  });

  it('converts wall-clock time to exact UTC instant across DST transitions', () => {
    // Standard time (EST, UTC-5)
    expect(
      wallClockToUtcDate(
        { year: 2026, month: 1, day: 15, hour: 12, minute: 0, second: 0, ms: 0 },
        'America/New_York'
      ).toISOString()
    ).toBe('2026-01-15T17:00:00.000Z');

    // Daylight saving time (EDT, UTC-4)
    expect(
      wallClockToUtcDate(
        { year: 2026, month: 7, day: 15, hour: 12, minute: 0, second: 0, ms: 0 },
        'America/New_York'
      ).toISOString()
    ).toBe('2026-07-15T16:00:00.000Z');

    // Right after spring-forward transition on 2026-03-08 (02:00 -> 03:00 EDT, UTC-4)
    expect(
      wallClockToUtcDate(
        { year: 2026, month: 3, day: 8, hour: 3, minute: 30, second: 0, ms: 0 },
        'America/New_York'
      ).toISOString()
    ).toBe('2026-03-08T07:30:00.000Z');

    // Preserves milliseconds in non-DST timezone
    expect(
      wallClockToUtcDate(
        { year: 2026, month: 11, day: 28, hour: 14, minute: 18, second: 20, ms: 456 },
        'Asia/Shanghai'
      ).toISOString()
    ).toBe('2026-11-28T06:18:20.456Z');
  });

  it('formats dates with custom templates, midnight 00 hour, and ISO offset', () => {
    const midnightShanghai = new Date('2026-11-27T16:00:00.042Z');
    expect(formatInZone(midnightShanghai, 'Asia/Shanghai', false)).toBe('2026-11-28 00:00:00');
    expect(formatInZone(midnightShanghai, 'Asia/Shanghai', true)).toBe('2026-11-28 00:00:00.042');
    expect(formatDateWithPattern(midnightShanghai, 'Asia/Shanghai', 'YYYY/MM/DD HH:mm:ss.SSS')).toBe(
      '2026/11/28 00:00:00.042'
    );
    expect(formatIsoWithOffset(midnightShanghai, 'Asia/Shanghai')).toBe('2026-11-28T00:00:00.042+08:00');
    expect(formatIsoWithOffset(midnightShanghai, 'UTC')).toBe('2026-11-27T16:00:00.042Z');
  });

  it('searches timezones by 9-language city names, abbreviations, and full IANA IDs', () => {
    expect(searchTimezones('纽约', 'zh-cn')[0]?.id).toBe('America/New_York');
    expect(searchTimezones('Nueva York', 'es')[0]?.id).toBe('America/New_York');
    expect(searchTimezones('ニューヨーク', 'ja')[0]?.id).toBe('America/New_York');
    expect(searchTimezones('뉴욕', 'ko')[0]?.id).toBe('America/New_York');
    expect(searchTimezones('Londres', 'fr')[0]?.id).toBe('Europe/London');
    expect(searchTimezones('Nova York', 'pt-br')[0]?.id).toBe('America/New_York');
    expect(searchTimezones('Нью-Йорк', 'uk')[0]?.id).toBe('America/New_York');
    expect(searchTimezones('JST', 'en').some((x) => x.id === 'Asia/Tokyo')).toBe(true);
    expect(searchTimezones('KST', 'en').some((x) => x.id === 'Asia/Seoul')).toBe(true);
    expect(searchTimezones('Honolulu', 'en').some((x) => x.id === 'Pacific/Honolulu')).toBe(true);
  });

  it('validates IANA timezones and safely handles invalid timezone in wallClockToUtcDate without throwing', () => {
    expect(isValidIanaTimezone('UTC')).toBe(true);
    expect(isValidIanaTimezone('America/New_York')).toBe(true);
    expect(isValidIanaTimezone('Invalid/Zone')).toBe(false);
    expect(isValidIanaTimezone('Beijing')).toBe(false);

    const result = wallClockToUtcDate(
      { year: 2026, month: 11, day: 28, hour: 12, minute: 0, second: 0, ms: 0 },
      'Invalid/Zone'
    );
    expect(Number.isNaN(result.getTime())).toBe(true);
  });

  it('includes aliased system timezones (such as Etc/UTC) in getAllIanaTimezones', () => {
    const spy = vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({
      locale: 'en-US',
      calendar: 'gregory',
      numberingSystem: 'latn',
      timeZone: 'Etc/UTC',
    });
    try {
      const zones = getAllIanaTimezones();
      expect(zones).toContain('Etc/UTC');
    } finally {
      spy.mockRestore();
    }
  });

  it('formats IANA timezone labels with dynamic UTC +/- offset for winter and summer dates', () => {
    const winter = new Date('2026-01-15T12:00:00Z');
    const summer = new Date('2026-07-15T12:00:00Z');

    expect(formatIanaZoneWithOffset('Asia/Bangkok', winter)).toBe('Asia/Bangkok (UTC+7)');
    expect(formatIanaZoneWithOffset('Asia/Kathmandu', winter)).toBe('Asia/Kathmandu (UTC+5:45)');
    expect(formatIanaZoneWithOffset('Pacific/Honolulu', winter)).toBe('Pacific/Honolulu (UTC-10)');
    expect(formatIanaZoneWithOffset('Africa/Abidjan', winter)).toBe('Africa/Abidjan (UTC+0)');
    expect(formatIanaZoneWithOffset('America/Phoenix', summer)).toBe('America/Phoenix (UTC-7)');
    expect(formatIanaZoneWithOffset('America/Detroit', winter)).toBe('America/Detroit (UTC-5)');
    expect(formatIanaZoneWithOffset('America/Detroit', summer)).toBe('America/Detroit (UTC-4)');
  });

  it('computes sane timezone offsets, DST status, and formatted years for 0..99 AD and BCE dates', () => {
    const ad26 = new Date(0);
    ad26.setUTCFullYear(26, 0, 1);
    ad26.setUTCHours(12, 0, 0, 0);
    const off26 = getTimezoneOffsetMinutes(ad26, 'Asia/Shanghai');
    expect(Math.abs(off26)).toBeLessThan(16 * 60);
    expect(formatIsoWithOffset(ad26, 'Asia/Shanghai')).toMatch(/^0026-01-01T\d{2}:\d{2}:\d{2}\.\d{3}\+08:\d{2}$/);

    const ad26SummerNy = new Date(0);
    ad26SummerNy.setUTCFullYear(26, 6, 1);
    ad26SummerNy.setUTCHours(12, 0, 0, 0);
    expect(getDstStatus(ad26SummerNy, 'America/New_York')).toBeNull();

    // Astronomical year -4 = 5 BC
    const bce5 = new Date(0);
    bce5.setUTCFullYear(-4, 0, 1);
    bce5.setUTCHours(12, 0, 0, 0);
    const offBce = getTimezoneOffsetMinutes(bce5, 'Asia/Shanghai');
    expect(Math.abs(offBce)).toBeLessThan(16 * 60);
    expect(formatInZone(bce5, 'Asia/Shanghai', false)).toMatch(/^-0004-01-01 /);
    expect(formatDateWithPattern(bce5, 'Asia/Shanghai', 'YYYY-MM-DD')).toBe('-0004-01-01');
  });
});
