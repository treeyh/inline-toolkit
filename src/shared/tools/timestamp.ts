import { getBcp47, type SupportedLocale } from '../locales.js';
import {
  extractAstronomicalDateParts,
  isValidIanaTimezone,
  makeUtcMs,
  resolveIanaZone,
  type WallClockParts,
} from '../timezoneCore.js';
import { wallClockToUtcDate } from './timezone.js';

export type TimestampUnit = 's' | 'ms' | 'us' | 'ns';
export type TimestampInputUnit = 'auto' | TimestampUnit;
export type TimestampDirection = 'toDate' | 'toTs' | 'calc';
export type TimestampCalcTab = 'diff' | 'add';
export type TimestampCalcOp = 'add' | 'sub';

export interface TimeOffsetSpec {
  y: number;
  mo: number;
  w: number;
  d: number;
  h: number;
  m: number;
  s: number;
  ms: number;
}

export interface CalendarDiffParts {
  y: number;
  mo: number;
  d: number;
  h: number;
  m: number;
  s: number;
  ms: number;
}

export interface TimeDiffResult {
  direction: 'later' | 'earlier' | 'same';
  sign: '+' | '-' | '';
  diffMs: number;
  absMs: number;
  headline: string;
  calendar: CalendarDiffParts;
  calendarFormatted: string;
  totalDays: string;
  totalHours: string;
  totalMins: string;
  totalSecs: string;
  isoDuration: string;
  workdays: { work: number; weekend: number };
}

export type TimeAddSubResult =
  | { ok: true; date: Date }
  | { ok: false; reason: 'invalidBase' | 'overflow' };

export interface ParsedTimestampResult {
  date: Date;
  epochMs: number;
  subMsNanos: number;
  actualUnit: TimestampUnit;
  detectedBy: 'auto' | 'manual' | 'dateString';
}

export interface DateTimestampOutputs {
  sec: string;
  ms: string;
  us: string;
  ns: string;
  utcIso: string;
}

const MAX_JS_DATE_MS = 8.64e15;

export function detectTimestampUnit(rawNumberStr: string): TimestampUnit {
  const intPart = rawNumberStr.trim().replace(/^[+-]/, '').split('.')[0] ?? '';
  const len = intPart.length;
  if (len <= 10) return 's';
  if (len <= 13) return 'ms';
  if (len <= 16) return 'us';
  return 'ns';
}

function floorDivModBigInt(value: bigint, divisor: bigint): { quotient: bigint; remainder: bigint } {
  let quotient = value / divisor;
  let remainder = value % divisor;
  if (remainder < 0n) {
    quotient -= 1n;
    remainder += divisor;
  }
  return { quotient, remainder };
}

export function parseTimestampInput(
  raw: string,
  unit: TimestampInputUnit = 'auto'
): ParsedTimestampResult | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }

  // Exact integer timestamps: use BigInt to preserve precision for 16-digit us and 19-digit ns
  if (/^[+-]?\d+$/.test(trimmed)) {
    const actualUnit = unit === 'auto' ? detectTimestampUnit(trimmed) : unit;
    const big = BigInt(trimmed);

    let msBig: bigint;
    let subMsNanos = 0;

    if (actualUnit === 's') {
      msBig = big * 1000n;
    } else if (actualUnit === 'ms') {
      msBig = big;
    } else if (actualUnit === 'us') {
      const { quotient, remainder } = floorDivModBigInt(big, 1000n);
      msBig = quotient;
      subMsNanos = Number(remainder) * 1000;
    } else {
      const { quotient, remainder } = floorDivModBigInt(big, 1_000_000n);
      msBig = quotient;
      subMsNanos = Number(remainder);
    }

    const epochMs = Number(msBig);
    if (!Number.isFinite(epochMs) || Math.abs(epochMs) > MAX_JS_DATE_MS) {
      return null;
    }

    const date = new Date(epochMs);
    if (Number.isNaN(date.getTime())) {
      return null;
    }

    return {
      date,
      epochMs,
      subMsNanos,
      actualUnit,
      detectedBy: unit === 'auto' ? 'auto' : 'manual',
    };
  }

  // Fractional numeric timestamp (e.g. 1700000000.123456789): exact BigInt decimal math
  const fracMatch = /^([+-]?)(\d+)\.(\d+)$/.exec(trimmed);
  if (fracMatch) {
    const sign = fracMatch[1] === '-' ? -1n : 1n;
    const intPart = BigInt(fracMatch[2]!);
    const fracStr = fracMatch[3]!;
    const actualUnit = unit === 'auto' ? detectTimestampUnit(trimmed) : unit;
    const scaleDigits =
      actualUnit === 's' ? 9 : actualUnit === 'ms' ? 6 : actualUnit === 'us' ? 3 : 0;

    const mainFrac = scaleDigits > 0 ? fracStr.slice(0, scaleDigits).padEnd(scaleDigits, '0') : '';
    const roundDigit = fracStr.length > scaleDigits ? Number(fracStr[scaleDigits]) : 0;
    const scale = 10n ** BigInt(scaleDigits);
    const absNanos =
      intPart * scale + (mainFrac ? BigInt(mainFrac) : 0n) + (roundDigit >= 5 ? 1n : 0n);
    const totalNanos = sign * absNanos;

    const { quotient: msBig, remainder: subMsBig } = floorDivModBigInt(totalNanos, 1_000_000n);
    const epochMs = Number(msBig);
    if (!Number.isFinite(epochMs) || Math.abs(epochMs) > MAX_JS_DATE_MS) {
      return null;
    }
    const date = new Date(epochMs);
    if (Number.isNaN(date.getTime())) {
      return null;
    }
    return {
      date,
      epochMs,
      subMsNanos: Number(subMsBig),
      actualUnit,
      detectedBy: unit === 'auto' ? 'auto' : 'manual',
    };
  }

  // Fallback: date string pasted into timestamp field (e.g. ISO 8601)
  const normalized = /^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}/.test(trimmed)
    ? trimmed.replace(' ', 'T')
    : trimmed;
  const fallbackDate = new Date(normalized);
  if (Number.isNaN(fallbackDate.getTime())) {
    return null;
  }

  return {
    date: fallbackDate,
    epochMs: fallbackDate.getTime(),
    subMsNanos: 0,
    actualUnit: 'ms',
    detectedBy: 'dateString',
  };
}

export function parseWallClockString(raw: string): WallClockParts | null {
  const cleaned = raw.trim().replace('T', ' ').replace(/\//g, '-');
  const match = cleaned.match(
    /^(\d{4})-(\d{1,2})-(\d{1,2})(?:\s+(\d{1,2}):(\d{1,2})(?::(\d{1,2})(?:\.(\d{1,3}))?)?)?$/
  );
  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4] ?? 0);
  const minute = Number(match[5] ?? 0);
  const second = Number(match[6] ?? 0);
  const ms = match[7] ? Number(match[7].padEnd(3, '0')) : 0;

  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59 ||
    second < 0 ||
    second > 59
  ) {
    return null;
  }

  // Strict calendar verification (rejects Feb 30, Feb 29 on non-leap years, Apr 31, etc.)
  const verify = new Date(makeUtcMs(year, month - 1, day));
  if (
    verify.getUTCFullYear() !== year ||
    verify.getUTCMonth() !== month - 1 ||
    verify.getUTCDate() !== day
  ) {
    return null;
  }

  return { year, month, day, hour, minute, second, ms };
}

export function convertDateToTimestamps(date: Date): DateTimestampOutputs {
  const ms = date.getTime();
  const msBig = BigInt(ms);
  const sec = Math.floor(ms / 1000);
  return {
    sec: String(sec),
    ms: String(ms),
    us: (msBig * 1000n).toString(),
    ns: (msBig * 1_000_000n).toString(),
    utcIso: date.toISOString(),
  };
}

export function formatRelativeAndWeekday(
  date: Date,
  locale: SupportedLocale,
  nowMs: number = Date.now(),
  timeZone?: string
): string {
  const bcp47 = getBcp47(locale);
  const diffSec = Math.round((date.getTime() - nowMs) / 1000);
  const abs = Math.abs(diffSec);

  let relStr: string;
  try {
    const rtf = new Intl.RelativeTimeFormat(bcp47, { numeric: 'auto' });
    if (abs >= 31_536_000) {
      relStr = rtf.format(Math.round(diffSec / 31_536_000), 'year');
    } else if (abs >= 2_592_000) {
      relStr = rtf.format(Math.round(diffSec / 2_592_000), 'month');
    } else if (abs >= 86_400) {
      relStr = rtf.format(Math.round(diffSec / 86_400), 'day');
    } else if (abs >= 3_600) {
      relStr = rtf.format(Math.round(diffSec / 3_600), 'hour');
    } else if (abs >= 60) {
      relStr = rtf.format(Math.round(diffSec / 60), 'minute');
    } else {
      relStr = rtf.format(diffSec, 'second');
    }
  } catch {
    relStr = `${diffSec}s`;
  }

  let weekday: string;
  try {
    weekday = new Intl.DateTimeFormat(bcp47, {
      weekday: 'long',
      ...(timeZone ? { timeZone } : {}),
    }).format(date);
  } catch {
    weekday = new Intl.DateTimeFormat(bcp47, { weekday: 'long' }).format(date);
  }

  return `${relStr} · ${weekday}`;
}

export function isYearInRange(date: Date, yearRange: [number, number]): boolean {
  if (Number.isNaN(date.getTime())) {
    return false;
  }
  const year = date.getUTCFullYear();
  const minYear = Math.min(yearRange[0], yearRange[1]);
  const maxYear = Math.max(yearRange[0], yearRange[1]);
  return year >= minYear && year <= maxYear;
}

function safeIanaZone(tz: string): string {
  return isValidIanaTimezone(tz) ? tz : 'UTC';
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function fmtSignedDecimal(sign: '+' | '-' | '', absVal: number): string {
  const formatted = Number.isInteger(absVal)
    ? String(absVal)
    : absVal.toFixed(4).replace(/\.?0+$/, '');
  return formatted === '0' ? '0' : `${sign}${formatted}`;
}

const RFC2822_MONTHS: Readonly<Record<string, number>> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

function parseRfc2822Strict(trimmed: string, tzSelectVal: string): Date | null {
  const m = trimmed.match(
    /^(?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun),?\s+)?(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s+(GMT|UTC|Z|[+-]\d{4}))?$/i
  );
  if (!m) return null;
  const day = Number(m[1]);
  const month = RFC2822_MONTHS[m[2]!.toLowerCase()] ?? 0;
  const year = Number(m[3]);
  const hour = Number(m[4]);
  const minute = Number(m[5]);
  const second = Number(m[6] ?? 0);
  if (month < 1 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) {
    return null;
  }
  const probe = new Date(makeUtcMs(year, month - 1, day, hour, minute, second, 0));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() + 1 !== month ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }
  const tzTok = m[7];
  if (!tzTok) {
    const iana = safeIanaZone(resolveIanaZone(tzSelectVal));
    const d = wallClockToUtcDate({ year, month, day, hour, minute, second, ms: 0 }, iana);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (/^(?:GMT|UTC|Z)$/i.test(tzTok)) {
    return probe;
  }
  const sign = tzTok[0] === '-' ? -1 : 1;
  const oh = Number(tzTok.slice(1, 3));
  const om = Number(tzTok.slice(3, 5));
  if (oh > 23 || om > 59) return null;
  const d = new Date(probe.getTime() - sign * (oh * 60 + om) * 60_000);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function parseFlexibleTimeInput(rawStr: string, tzSelectVal: string): Date | null {
  const trimmed = rawStr.trim();
  if (!trimmed) return null;

  if (/^[+-]?\d+(?:\.\d+)?$/.test(trimmed)) {
    const parsed = parseTimestampInput(trimmed, 'auto');
    return parsed ? parsed.date : null;
  }

  // Strict ISO-8601 with explicit timezone offset (Z or ±HH:MM / ±HHMM)
  const isoOffMatch = trimmed.match(
    /^(\d{4})-(\d{2})-(\d{2})[Tt\s](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(Z|z|[+-]\d{2}:?\d{2})$/
  );
  if (isoOffMatch) {
    const year = Number(isoOffMatch[1]);
    const month = Number(isoOffMatch[2]);
    const day = Number(isoOffMatch[3]);
    const hour = Number(isoOffMatch[4]);
    const minute = Number(isoOffMatch[5]);
    const second = Number(isoOffMatch[6] ?? 0);
    const ms = isoOffMatch[7] ? Number(isoOffMatch[7].slice(0, 3).padEnd(3, '0')) : 0;
    if (
      month < 1 ||
      month > 12 ||
      day < 1 ||
      day > 31 ||
      hour > 23 ||
      minute > 59 ||
      second > 59
    ) {
      return null;
    }
    const probe = new Date(makeUtcMs(year, month - 1, day, hour, minute, second, ms));
    if (
      probe.getUTCFullYear() !== year ||
      probe.getUTCMonth() + 1 !== month ||
      probe.getUTCDate() !== day
    ) {
      return null;
    }
    const tzTok = isoOffMatch[8]!;
    let offsetMin = 0;
    if (tzTok !== 'Z' && tzTok !== 'z') {
      const sign = tzTok[0] === '-' ? -1 : 1;
      const digits = tzTok.slice(1).replace(':', '');
      const oh = Number(digits.slice(0, 2));
      const om = Number(digits.slice(2, 4));
      if (oh > 23 || om > 59) return null;
      offsetMin = sign * (oh * 60 + om);
    }
    const d = new Date(probe.getTime() - offsetMin * 60_000);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  // Wall-clock date/datetime parsed in selected timezone (strict calendar validation)
  if (/^\d{4}[-/]\d{1,2}[-/]\d{1,2}/.test(trimmed)) {
    const wall = parseWallClockString(trimmed);
    if (!wall) return null;
    const iana = safeIanaZone(resolveIanaZone(tzSelectVal));
    const d = wallClockToUtcDate(wall, iana);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  // Strict RFC 2822 / HTTP-date strings (validates calendar and respects selected tz when offset omitted)
  if (
    /^(?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun),?\s+)?\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{4}/i.test(
      trimmed
    )
  ) {
    return parseRfc2822Strict(trimmed, tzSelectVal);
  }

  return null;
}

export function addCalendarMonthsInZone(baseDate: Date, deltaMonths: number, tzIana: string): Date {
  if (!baseDate || Number.isNaN(baseDate.getTime()) || !Number.isFinite(deltaMonths)) {
    return new Date(NaN);
  }
  const zone = safeIanaZone(tzIana);
  const parts = extractAstronomicalDateParts(baseDate, zone);
  const totalMonths = parts.year * 12 + (parts.month - 1) + deltaMonths;
  const newY = Math.floor(totalMonths / 12);
  const newMo = ((totalMonths % 12) + 12) % 12 + 1;
  const monthEndMs = makeUtcMs(newY, newMo, 0);
  if (Number.isNaN(monthEndMs)) {
    return new Date(NaN);
  }
  const maxDay = new Date(monthEndMs).getUTCDate();
  const newD = Math.min(parts.day, maxDay);
  const targetMs = makeUtcMs(
    newY,
    newMo - 1,
    newD,
    parts.hour,
    parts.minute,
    parts.second,
    baseDate.getMilliseconds()
  );
  if (Number.isNaN(targetMs)) {
    return new Date(NaN);
  }
  if (zone === 'UTC' || zone === 'Etc/UTC') {
    return new Date(targetMs);
  }
  return wallClockToUtcDate(
    {
      year: newY,
      month: newMo,
      day: newD,
      hour: parts.hour,
      minute: parts.minute,
      second: parts.second,
      ms: baseDate.getMilliseconds(),
    },
    zone
  );
}

export function computeCalendarDiff(earlier: Date, later: Date, tzIana: string): CalendarDiffParts {
  if (
    !earlier ||
    !later ||
    Number.isNaN(earlier.getTime()) ||
    Number.isNaN(later.getTime()) ||
    later.getTime() <= earlier.getTime()
  ) {
    return { y: 0, mo: 0, d: 0, h: 0, m: 0, s: 0, ms: 0 };
  }
  const zone = safeIanaZone(tzIana);
  const p1 = extractAstronomicalDateParts(earlier, zone);
  const p2 = extractAstronomicalDateParts(later, zone);
  let totalMonths = (p2.year - p1.year) * 12 + (p2.month - p1.month);
  if (totalMonths < 0) totalMonths = 0;

  let anchored = totalMonths > 0 ? addCalendarMonthsInZone(earlier, totalMonths, zone) : earlier;
  while (
    totalMonths > 0 &&
    (Number.isNaN(anchored.getTime()) || anchored.getTime() > later.getTime())
  ) {
    totalMonths -= 1;
    anchored = totalMonths > 0 ? addCalendarMonthsInZone(earlier, totalMonths, zone) : earlier;
  }

  const y = Math.floor(totalMonths / 12);
  const mo = totalMonths % 12;
  const remMs = Math.max(0, later.getTime() - anchored.getTime());
  const totalSec = Math.floor(remMs / 1000);
  const ms = remMs % 1000;
  const d = Math.floor(totalSec / 86_400);
  const h = Math.floor((totalSec % 86_400) / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return { y, mo, d, h, m, s, ms };
}

export function countWeekdaysAndWeekends(
  earlier: Date,
  later: Date,
  tzIana: string
): { work: number; weekend: number } {
  if (
    !earlier ||
    !later ||
    Number.isNaN(earlier.getTime()) ||
    Number.isNaN(later.getTime()) ||
    earlier.getTime() === later.getTime()
  ) {
    return { work: 0, weekend: 0 };
  }
  const [startDate, endDate] =
    earlier.getTime() <= later.getTime() ? [earlier, later] : [later, earlier];
  const zone = safeIanaZone(tzIana);
  const p1 = extractAstronomicalDateParts(startDate, zone);
  const p2 = extractAstronomicalDateParts(endDate, zone);
  const startDay = makeUtcMs(p1.year, p1.month - 1, p1.day);
  const endDay = makeUtcMs(p2.year, p2.month - 1, p2.day);
  const spanDays = Math.max(1, Math.floor((endDay - startDay) / 86_400_000) + 1);
  const fullWeeks = Math.floor(spanDays / 7);
  let work = fullWeeks * 5;
  let weekend = fullWeeks * 2;
  const rem = spanDays % 7;
  const startDow = new Date(startDay).getUTCDay();
  for (let i = 0; i < rem; i++) {
    const dow = (startDow + i) % 7;
    if (dow === 0 || dow === 6) weekend += 1;
    else work += 1;
  }
  return { work, weekend };
}

export function formatIso8601Duration(absMs: number): string {
  if (absMs === 0) return 'PT0S';
  const totalSec = Math.floor(absMs / 1000);
  const ms = absMs % 1000;
  const days = Math.floor(totalSec / 86_400);
  const hrs = Math.floor((totalSec % 86_400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  let out = 'P';
  if (days > 0) out += `${days}D`;
  if (hrs > 0 || mins > 0 || secs > 0 || ms > 0 || days === 0) {
    out += 'T';
    if (hrs > 0) out += `${hrs}H`;
    if (mins > 0) out += `${mins}M`;
    if (secs > 0 || ms > 0 || (days === 0 && hrs === 0 && mins === 0)) {
      out += ms > 0 ? `${secs}.${String(ms).padStart(3, '0').replace(/0+$/, '')}S` : `${secs}S`;
    }
  }
  return out;
}

export function computeTimeDiff(
  startRaw: string,
  endRaw: string,
  tzSelectVal: string
): TimeDiffResult | null {
  const iana = safeIanaZone(resolveIanaZone(tzSelectVal));
  const dA = parseFlexibleTimeInput(startRaw, iana);
  const dB = parseFlexibleTimeInput(endRaw, iana);
  if (!dA || !dB) return null;

  const diffMs = dB.getTime() - dA.getTime();
  const direction: 'later' | 'earlier' | 'same' =
    diffMs > 0 ? 'later' : diffMs < 0 ? 'earlier' : 'same';
  const sign: '+' | '-' | '' = diffMs > 0 ? '+' : diffMs < 0 ? '-' : '';
  const absMs = Math.abs(diffMs);
  const earlier = diffMs >= 0 ? dA : dB;
  const later = diffMs >= 0 ? dB : dA;

  const totalSecs = Math.floor(absMs / 1000);
  const remMs = absMs % 1000;
  const days = Math.floor(totalSecs / 86_400);
  const hours = Math.floor((totalSecs % 86_400) / 3600);
  const mins = Math.floor((totalSecs % 3600) / 60);
  const secs = totalSecs % 60;
  const headlineParts: string[] = [];
  if (days) headlineParts.push(`${days}d`);
  if (hours || days) headlineParts.push(`${hours}h`);
  if (mins || hours || days) headlineParts.push(`${mins}m`);
  headlineParts.push(remMs ? `${secs}.${String(remMs).padStart(3, '0')}s` : `${secs}s`);

  const cal = computeCalendarDiff(earlier, later, iana);
  const calParts: string[] = [];
  if (cal.y) calParts.push(`${cal.y}y`);
  if (cal.mo) calParts.push(`${cal.mo}mo`);
  if (cal.d) calParts.push(`${cal.d}d`);
  const calSec = cal.ms ? `${pad2(cal.s)}.${String(cal.ms).padStart(3, '0')}` : pad2(cal.s);
  calParts.push(`${pad2(cal.h)}:${pad2(cal.m)}:${calSec}`);

  return {
    direction,
    sign,
    diffMs,
    absMs,
    headline: `${sign}${headlineParts.join(' ')}`,
    calendar: cal,
    calendarFormatted: `${sign}${calParts.join(' ')}`,
    totalDays: fmtSignedDecimal(sign, absMs / 86_400_000),
    totalHours: fmtSignedDecimal(sign, absMs / 3_600_000),
    totalMins: fmtSignedDecimal(sign, absMs / 60_000),
    totalSecs: fmtSignedDecimal(sign, absMs / 1000),
    isoDuration: `${diffMs < 0 ? '-' : ''}${formatIso8601Duration(absMs)}`,
    workdays: countWeekdaysAndWeekends(earlier, later, iana),
  };
}

export function computeTimeAddSub(
  baseRaw: string,
  tzSelectVal: string,
  op: TimestampCalcOp,
  offset: TimeOffsetSpec
): TimeAddSubResult {
  const iana = safeIanaZone(resolveIanaZone(tzSelectVal));
  const baseDate = parseFlexibleTimeInput(baseRaw, iana);
  if (!baseDate) {
    return { ok: false, reason: 'invalidBase' };
  }

  if (Object.values(offset).some((v) => v === Infinity || v === -Infinity)) {
    return { ok: false, reason: 'overflow' };
  }

  const sign = op === 'sub' ? -1 : 1;
  const clean = (v: number): number => Math.max(0, Math.floor(Number.isFinite(v) ? v : 0));
  const y = clean(offset.y);
  const mo = clean(offset.mo);
  const w = clean(offset.w);
  const d = clean(offset.d);
  const h = clean(offset.h);
  const m = clean(offset.m);
  const s = clean(offset.s);
  const ms = clean(offset.ms);

  let intermediate = baseDate;
  if (y !== 0 || mo !== 0) {
    intermediate = addCalendarMonthsInZone(baseDate, sign * (y * 12 + mo), iana);
  }

  const deltaMs = sign * (((((w * 7 + d) * 24 + h) * 60 + m) * 60 + s) * 1000 + ms);
  const resultDate = Number.isNaN(intermediate.getTime())
    ? new Date(NaN)
    : new Date(intermediate.getTime() + deltaMs);

  if (Number.isNaN(resultDate.getTime())) {
    return { ok: false, reason: 'overflow' };
  }

  return { ok: true, date: resultDate };
}
