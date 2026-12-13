import { getBcp47, type SupportedLocale } from '../locales.js';
import type { WallClockParts } from './timezone.js';

export type TimestampUnit = 's' | 'ms' | 'us' | 'ns';
export type TimestampInputUnit = 'auto' | TimestampUnit;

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
  const verify = new Date(Date.UTC(year, month - 1, day));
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
