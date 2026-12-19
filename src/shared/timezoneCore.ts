export interface WallClockParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  ms: number;
}

export const LOCAL_TIMEZONE_SENTINEL = '__LOCAL__';

const PARTS_FORMATTER_CACHE = new Map<string, Intl.DateTimeFormat>();
const ERA_PARTS_FORMATTER_CACHE = new Map<string, Intl.DateTimeFormat>();

export function makeUtcMs(
  year: number,
  monthIndex: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
  ms = 0
): number {
  const d = new Date(0);
  d.setUTCFullYear(year, monthIndex, day);
  d.setUTCHours(hour, minute, second, ms);
  return d.getTime();
}

export function getPartsFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = PARTS_FORMATTER_CACHE.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    PARTS_FORMATTER_CACHE.set(timeZone, formatter);
  }
  return formatter;
}

export function extractDateParts(date: Date, timeZone: string): {
  year: string;
  month: string;
  day: string;
  hour: string;
  minute: string;
  second: string;
} {
  // For year <= 0 (BCE / year 0) use era-aware extraction so astronomical negative years keep their sign
  if (date.getUTCFullYear() <= 1) {
    const astro = extractAstronomicalDateParts(date, timeZone);
    const yearStr =
      astro.year < 0
        ? `-${String(Math.abs(astro.year)).padStart(4, '0')}`
        : String(astro.year).padStart(4, '0');
    return {
      year: yearStr,
      month: String(astro.month).padStart(2, '0'),
      day: String(astro.day).padStart(2, '0'),
      hour: String(astro.hour).padStart(2, '0'),
      minute: String(astro.minute).padStart(2, '0'),
      second: String(astro.second).padStart(2, '0'),
    };
  }

  const parts = getPartsFormatter(timeZone).formatToParts(date);
  let year = '0000';
  let month = '01';
  let day = '01';
  let hour = '00';
  let minute = '00';
  let second = '00';

  for (const part of parts) {
    switch (part.type) {
      case 'year':
        year = part.value.padStart(4, '0');
        break;
      case 'month':
        month = part.value;
        break;
      case 'day':
        day = part.value;
        break;
      case 'hour':
        hour = part.value === '24' ? '00' : part.value;
        break;
      case 'minute':
        minute = part.value;
        break;
      case 'second':
        second = part.value;
        break;
    }
  }

  return { year, month, day, hour, minute, second };
}

function getEraPartsFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = ERA_PARTS_FORMATTER_CACHE.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      era: 'short',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    ERA_PARTS_FORMATTER_CACHE.set(timeZone, formatter);
  }
  return formatter;
}

export function extractAstronomicalDateParts(
  date: Date,
  timeZone: string
): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} {
  const parts = getEraPartsFormatter(timeZone).formatToParts(date);
  let yearNum = 0;
  let isBce = false;
  let month = 1;
  let day = 1;
  let hour = 0;
  let minute = 0;
  let second = 0;

  for (const part of parts) {
    switch (part.type) {
      case 'era':
        isBce = /bc/i.test(part.value);
        break;
      case 'year':
        yearNum = Number(part.value);
        break;
      case 'month':
        month = Number(part.value);
        break;
      case 'day':
        day = Number(part.value);
        break;
      case 'hour':
        hour = part.value === '24' ? 0 : Number(part.value);
        break;
      case 'minute':
        minute = Number(part.value);
        break;
      case 'second':
        second = Number(part.value);
        break;
    }
  }

  return {
    year: isBce ? 1 - yearNum : yearNum,
    month,
    day,
    hour,
    minute,
    second,
  };
}

export function isValidIanaTimezone(timeZone: string): boolean {
  if (!timeZone || typeof timeZone !== 'string') {
    return false;
  }
  try {
    getPartsFormatter(timeZone);
    return true;
  } catch {
    return false;
  }
}

export function getSystemTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function resolveIanaZone(selectVal: string | undefined): string {
  if (!selectVal || selectVal === LOCAL_TIMEZONE_SENTINEL) {
    return getSystemTimezone();
  }
  return selectVal;
}

export function formatInZone(date: Date, timeZone: string, includeMs = false): string {
  if (!date || Number.isNaN(date.getTime())) {
    return '--';
  }
  try {
    const p = extractDateParts(date, timeZone);
    const ms = includeMs ? '.' + String(date.getMilliseconds()).padStart(3, '0') : '';
    return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}${ms}`;
  } catch {
    return Number.isNaN(date.getTime()) ? '--' : date.toISOString();
  }
}
