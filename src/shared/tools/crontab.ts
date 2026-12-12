import { getBcp47, type SupportedLocale } from '../locales.js';
import { getTimezoneOffsetMinutes, isValidIanaTimezone } from './timezone.js';

export type CronMode = 5 | 6;

export interface CronFieldSpec {
  ok: true;
  set: Set<number>;
  isWildcard: boolean;
  raw: string;
}

export type CronFieldParseResult =
  | CronFieldSpec
  | {
      ok: false;
      error: string;
    };

export interface CronRawFields {
  sec: string;
  min: string;
  hour: string;
  dom: string;
  mon: string;
  dow: string;
}

export type ParsedCronResult =
  | {
      ok: true;
      empty: false;
      mode: CronMode;
      expandedFromMacro: string | null;
      rawFields: CronRawFields;
      sec: CronFieldSpec;
      min: CronFieldSpec;
      hour: CronFieldSpec;
      dom: CronFieldSpec;
      mon: CronFieldSpec;
      dow: CronFieldSpec;
    }
  | {
      ok: false;
      empty: boolean;
      error?: string;
    };

export const CRON_MACROS: Readonly<Record<string, string>> = {
  '@yearly': '0 0 1 1 *',
  '@annually': '0 0 1 1 *',
  '@monthly': '0 0 1 * *',
  '@weekly': '0 0 * * 0',
  '@daily': '0 0 * * *',
  '@midnight': '0 0 * * *',
  '@hourly': '0 * * * *',
};

const CRON_MONTH_NAMES: Readonly<Record<string, number>> = {
  JAN: 1,
  FEB: 2,
  MAR: 3,
  APR: 4,
  MAY: 5,
  JUN: 6,
  JUL: 7,
  AUG: 8,
  SEP: 9,
  OCT: 10,
  NOV: 11,
  DEC: 12,
};

const CRON_DOW_NAMES: Readonly<Record<string, number>> = {
  SUN: 0,
  MON: 1,
  TUE: 2,
  WED: 3,
  THU: 4,
  FRI: 5,
  SAT: 6,
};

export const CRON_DEMO_SAMPLES_5: readonly string[] = [
  '0 */6 * * 1-5',
  '*/15 9-18 * * MON-FRI',
  '30 8 * * 1',
  '0 2 1 * *',
  '@daily',
];

export const CRON_DEMO_SAMPLES_6: readonly string[] = [
  '*/30 * * * * *',
  '0 0 */6 * * 1-5',
  '0 15 10 * * MON-FRI',
  '0 0 2 1 * *',
];

export interface CronPresetDef {
  labelKey: string;
  expr5: string;
}

export const CRON_PRESETS: readonly CronPresetDef[] = [
  { labelKey: 'cron.pEveryMin', expr5: '* * * * *' },
  { labelKey: 'cron.pEvery5Min', expr5: '*/5 * * * *' },
  { labelKey: 'cron.pHourly', expr5: '0 * * * *' },
  { labelKey: 'cron.pDailyMidnight', expr5: '0 0 * * *' },
  { labelKey: 'cron.pWorkday9', expr5: '0 9 * * 1-5' },
  { labelKey: 'cron.pMon830', expr5: '30 8 * * 1' },
  { labelKey: 'cron.pMonthly1', expr5: '0 2 1 * *' },
];

function parseCronAtom(
  str: string,
  min: number,
  max: number,
  nameMap: Readonly<Record<string, number>> | null,
  isDow: boolean,
  keepDowSeven = false
): number | null {
  const up = str.toUpperCase();
  if (nameMap && Object.prototype.hasOwnProperty.call(nameMap, up)) {
    return nameMap[up]!;
  }
  if (!/^\d+$/.test(up)) {
    return null;
  }
  const num = Number(up);
  if (isDow && num === 7) {
    return keepDowSeven ? 7 : 0;
  }
  if (num < min || num > max) {
    return null;
  }
  return num;
}

export function parseCronField(
  token: string,
  min: number,
  max: number,
  nameMap: Readonly<Record<string, number>> | null,
  isDow: boolean,
  allowQuestion = false
): CronFieldParseResult {
  const raw = (token || '').trim();
  if (!raw) {
    return { ok: false, error: 'empty' };
  }
  if (raw === '?') {
    if (!allowQuestion) {
      return { ok: false, error: raw };
    }
    const set = new Set<number>();
    for (let v = min; v <= max; v++) {
      set.add(v);
    }
    return { ok: true, set, isWildcard: true, raw };
  }
  const set = new Set<number>();
  const isWildcard = raw === '*';
  const parts = raw.split(',');
  for (const part of parts) {
    if (!part) {
      return { ok: false, error: raw };
    }
    const slashParts = part.split('/');
    if (slashParts.length > 2) {
      return { ok: false, error: part };
    }
    const rangeStr = slashParts[0]!;
    const stepStr = slashParts[1];
    let step = 1;
    if (stepStr !== undefined) {
      if (!/^\d+$/.test(stepStr)) {
        return { ok: false, error: part };
      }
      step = Number(stepStr);
      if (step <= 0) {
        return { ok: false, error: part };
      }
    }

    if (rangeStr === '*') {
      for (let v = min; v <= max; v += step) {
        set.add(v);
      }
    } else if (rangeStr.includes('-')) {
      const bounds = rangeStr.split('-');
      if (bounds.length !== 2) {
        return { ok: false, error: part };
      }
      const s = parseCronAtom(bounds[0]!, min, max, nameMap, isDow, isDow);
      let e = parseCronAtom(bounds[1]!, min, max, nameMap, isDow, isDow);
      if (s === null || e === null) {
        return { ok: false, error: part };
      }
      if (s > e) {
        if (isDow) {
          e += 7;
        } else {
          return { ok: false, error: part };
        }
      }
      for (let v = s; v <= e; v += step) {
        set.add(isDow ? v % 7 : v);
      }
    } else {
      const v = parseCronAtom(rangeStr, min, max, nameMap, isDow, false);
      if (v === null) {
        return { ok: false, error: part };
      }
      if (stepStr !== undefined) {
        for (let x = v; x <= max; x += step) {
          set.add(x);
        }
      } else {
        set.add(v);
      }
    }
  }
  if (set.size === 0) {
    return { ok: false, error: raw };
  }
  return { ok: true, set, isWildcard, raw };
}

export function parseCronExpression(raw: string, mode: CronMode = 5): ParsedCronResult {
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    return { ok: false, empty: true };
  }
  let expandedFromMacro: string | null = null;
  let expr = trimmed;
  const lower = trimmed.toLowerCase();
  if (Object.prototype.hasOwnProperty.call(CRON_MACROS, lower)) {
    const macroExpr = CRON_MACROS[lower]!;
    expr = mode === 6 ? `0 ${macroExpr}` : macroExpr;
    expandedFromMacro = expr;
  }
  const tokens = expr.split(/\s+/);
  if (tokens.length !== mode) {
    return { ok: false, empty: false, error: `expected ${mode} fields, got ${tokens.length}` };
  }
  const [secTok, minTok, hourTok, domTok, monTok, dowTok] =
    mode === 6
      ? [tokens[0]!, tokens[1]!, tokens[2]!, tokens[3]!, tokens[4]!, tokens[5]!]
      : ['0', tokens[0]!, tokens[1]!, tokens[2]!, tokens[3]!, tokens[4]!];

  const sec = parseCronField(secTok, 0, 59, null, false, false);
  if (!sec.ok) return { ok: false, empty: false, error: `sec (${sec.error})` };
  const min = parseCronField(minTok, 0, 59, null, false, false);
  if (!min.ok) return { ok: false, empty: false, error: `min (${min.error})` };
  const hour = parseCronField(hourTok, 0, 23, null, false, false);
  if (!hour.ok) return { ok: false, empty: false, error: `hour (${hour.error})` };
  const dom = parseCronField(domTok, 1, 31, null, false, true);
  if (!dom.ok) return { ok: false, empty: false, error: `dom (${dom.error})` };
  const mon = parseCronField(monTok, 1, 12, CRON_MONTH_NAMES, false, false);
  if (!mon.ok) return { ok: false, empty: false, error: `mon (${mon.error})` };
  const dow = parseCronField(dowTok, 0, 6, CRON_DOW_NAMES, true, true);
  if (!dow.ok) return { ok: false, empty: false, error: `dow (${dow.error})` };

  return {
    ok: true,
    empty: false,
    mode,
    expandedFromMacro,
    rawFields: {
      sec: secTok,
      min: minTok,
      hour: hourTok,
      dom: domTok,
      mon: monTok,
      dow: dowTok,
    },
    sec,
    min,
    hour,
    dom,
    mon,
    dow,
  };
}

const WALL_FORMATTER_CACHE = new Map<string, Intl.DateTimeFormat>();

function getWallPartsInZone(
  date: Date,
  tzId: string
): { y: number; m: number; d: number; h: number; min: number; s: number } {
  let fmt = WALL_FORMATTER_CACHE.get(tzId);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: tzId,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    WALL_FORMATTER_CACHE.set(tzId, fmt);
  }
  const parts = fmt.formatToParts(date);
  let y = 0;
  let m = 1;
  let d = 1;
  let h = 0;
  let min = 0;
  let s = 0;
  for (const p of parts) {
    switch (p.type) {
      case 'year':
        y = Number(p.value);
        break;
      case 'month':
        m = Number(p.value);
        break;
      case 'day':
        d = Number(p.value);
        break;
      case 'hour':
        h = p.value === '24' ? 0 : Number(p.value);
        break;
      case 'minute':
        min = Number(p.value);
        break;
      case 'second':
        s = Number(p.value);
        break;
    }
  }
  return { y, m, d, h, min, s };
}

function normalizeCronTimezone(tzId: string): string {
  if (tzId === 'UTC' || tzId === 'Etc/UTC') {
    return 'UTC';
  }
  return isValidIanaTimezone(tzId) ? tzId : 'UTC';
}

function resolveCronMinuteOffsets(
  y: number,
  m: number,
  d: number,
  h: number,
  min: number,
  safeTz: string
): number[] {
  if (safeTz === 'UTC') {
    return [0];
  }
  const minuteUtcMs = Date.UTC(y, m - 1, d, h, min, 0);
  const offBefore = getTimezoneOffsetMinutes(new Date(minuteUtcMs - 50_400_000), safeTz);
  const offAfter = getTimezoneOffsetMinutes(new Date(minuteUtcMs + 50_400_000), safeTz);
  if (offBefore === offAfter) {
    return [offBefore];
  }
  const candidateOffsets = Array.from(
    new Set([offBefore, getTimezoneOffsetMinutes(new Date(minuteUtcMs), safeTz), offAfter])
  );
  const validOffsets: number[] = [];
  for (const off of candidateOffsets) {
    const cand = new Date(minuteUtcMs - off * 60_000);
    const check = getWallPartsInZone(cand, safeTz);
    if (
      check.y === y &&
      check.m === m &&
      check.d === d &&
      check.h === h &&
      check.min === min &&
      check.s === 0
    ) {
      validOffsets.push(off);
    }
  }
  // Larger offset => earlier UTC instant (minuteUtcMs - off * 60_000)
  return validOffsets.sort((a, b) => b - a);
}

export function resolveCronWallCandidates(
  y: number,
  m: number,
  d: number,
  h: number,
  min: number,
  s: number,
  tzId: string
): Date[] {
  const safeTz = normalizeCronTimezone(tzId);
  const wallUtcMs = Date.UTC(y, m - 1, d, h, min, s);
  if (safeTz === 'UTC') {
    return [new Date(wallUtcMs)];
  }
  const offsets = resolveCronMinuteOffsets(y, m, d, h, min, safeTz);
  return offsets.map((off) => new Date(wallUtcMs - off * 60_000));
}

export function computeNextCronRuns(
  spec: Extract<ParsedCronResult, { ok: true }>,
  tzId: string,
  count: number,
  startDate: Date = new Date()
): Date[] {
  if (count <= 0) {
    return [];
  }
  const safeTz = normalizeCronTimezone(tzId);
  const baseMs = startDate.getTime();
  const startMs =
    spec.mode === 6
      ? Math.floor(baseMs / 1000) * 1000 + 1000
      : Math.floor(baseMs / 60_000) * 60_000 + 60_000;

  let lookbackMs = 0;
  let sawAmbiguous = false;
  if (safeTz !== 'UTC') {
    const offBefore = getTimezoneOffsetMinutes(new Date(startMs - 3_600_000), safeTz);
    const offAfter = getTimezoneOffsetMinutes(new Date(startMs + 7_200_000), safeTz);
    if (offBefore > offAfter) {
      // Fall-back transition nearby: look back by actual shift + 1 min buffer
      lookbackMs = Math.min(7_200_000, (offBefore - offAfter) * 60_000 + 60_000);
      sawAmbiguous = true;
    }
  }
  const scanOriginMs = startMs - lookbackMs;
  const startWall = getWallPartsInZone(new Date(scanOriginMs), safeTz);
  let { y, m, d, h, min, s } = startWall;
  if (spec.mode === 5) {
    s = 0;
  }

  const maxYear = y + Math.max(8, count * 4 + 8);
  const resultMap = new Map<number, Date>();
  const minuteOffsetCache = new Map<number, number[]>();
  let kthMs = Number.POSITIVE_INFINITY;
  let guard = 0;
  const maxIter = 200_000;

  const getCachedMinuteOffsets = (
    cy: number,
    cm: number,
    cd: number,
    ch: number,
    cmin: number
  ): number[] => {
    if (safeTz === 'UTC') {
      return [0];
    }
    const key = Date.UTC(cy, cm - 1, cd, ch, cmin, 0);
    let cached = minuteOffsetCache.get(key);
    if (!cached) {
      cached = resolveCronMinuteOffsets(cy, cm, cd, ch, cmin, safeTz);
      minuteOffsetCache.set(key, cached);
    }
    return cached;
  };

  const updateKthMs = () => {
    if (resultMap.size < count) {
      return;
    }
    const sorted = Array.from(resultMap.keys()).sort((a, b) => a - b);
    kthMs = sorted[count - 1]!;
  };

  const stepForward = () => {
    if (spec.mode === 6) {
      s += 1;
      if (s > 59) {
        s = 0;
        min += 1;
      }
    } else {
      min += 1;
      s = 0;
    }
    if (min > 59) {
      min = 0;
      h += 1;
    }
    if (h > 23) {
      h = 0;
      d += 1;
    }
  };

  while (y <= maxYear && guard++ < maxIter) {
    if (!sawAmbiguous && resultMap.size >= count) {
      break;
    }
    if (
      sawAmbiguous &&
      resultMap.size >= count &&
      Date.UTC(y, m - 1, d, h, min, s) - 54_000_000 > kthMs
    ) {
      break;
    }

    if (!spec.mon.set.has(m)) {
      m += 1;
      if (m > 12) {
        m = 1;
        y += 1;
      }
      d = 1;
      h = 0;
      min = 0;
      s = 0;
      continue;
    }
    const maxDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    if (d > maxDay) {
      m += 1;
      if (m > 12) {
        m = 1;
        y += 1;
      }
      d = 1;
      h = 0;
      min = 0;
      s = 0;
      continue;
    }
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    const domOk = spec.dom.set.has(d);
    const dowOk = spec.dow.set.has(dow);
    const dayMatches =
      !spec.dom.isWildcard && !spec.dow.isWildcard ? domOk || dowOk : domOk && dowOk;
    if (!dayMatches) {
      d += 1;
      h = 0;
      min = 0;
      s = 0;
      continue;
    }
    if (!spec.hour.set.has(h)) {
      h += 1;
      if (h > 23) {
        h = 0;
        d += 1;
      }
      min = 0;
      s = 0;
      continue;
    }
    if (!spec.min.set.has(min)) {
      min += 1;
      if (min > 59) {
        min = 0;
        h += 1;
        if (h > 23) {
          h = 0;
          d += 1;
        }
      }
      s = 0;
      continue;
    }
    if (!spec.sec.set.has(s)) {
      s += 1;
      if (s > 59) {
        s = 0;
        min += 1;
        if (min > 59) {
          min = 0;
          h += 1;
          if (h > 23) {
            h = 0;
            d += 1;
          }
        }
      }
      continue;
    }

    const offsets = getCachedMinuteOffsets(y, m, d, h, min);
    const wallUtcMs = Date.UTC(y, m - 1, d, h, min, s);
    if (offsets.length > 1) {
      sawAmbiguous = true;
    }
    if (
      sawAmbiguous &&
      resultMap.size >= count &&
      offsets.length > 0 &&
      wallUtcMs - offsets[0]! * 60_000 > kthMs
    ) {
      break;
    }
    let added = false;
    for (const off of offsets) {
      const ms = wallUtcMs - off * 60_000;
      if (ms > baseMs && !resultMap.has(ms)) {
        if (resultMap.size >= count && ms >= kthMs) {
          continue;
        }
        resultMap.set(ms, new Date(ms));
        added = true;
      }
    }
    if (added && sawAmbiguous && resultMap.size >= count) {
      updateKthMs();
    }
    stepForward();
  }

  return Array.from(resultMap.entries())
    .sort((a, b) => a[0] - b[0])
    .slice(0, count)
    .map((entry) => entry[1]);
}

interface CronPhraseTable {
  everySec: string;
  everyNSec: string;
  everyMin: string;
  everyNMin: string;
  hourlyAt: string;
  everyNHour: string;
  atTime: string;
  hourMinStep: string;
  generic5: string;
  generic6: string;
  weekdays: string;
  weekends: string;
  onDays: string;
  dom: string;
  month: string;
  dayOr: string;
  sentenceDaily: string;
  sentenceScoped: string;
  listSep: string;
}

const CRON_PHRASES: Record<SupportedLocale, CronPhraseTable> = {
  en: {
    everySec: 'Every second',
    everyNSec: 'Every {n} seconds',
    everyMin: 'Every minute',
    everyNMin: 'Every {n} minutes',
    hourlyAt: 'At minute :{m} every hour',
    everyNHour: 'Every {n} hours at :{m}',
    atTime: 'At {time}',
    hourMinStep: 'Every {n} min during hour {h}',
    generic5: 'hour {h}, min {m}',
    generic6: 'hour {h}, min {m}, sec {s}',
    weekdays: 'Mon–Fri',
    weekends: 'weekends',
    onDays: 'on {days}',
    dom: 'day {dom} of month',
    month: 'in month {mon}',
    dayOr: '{dom} or {dow}',
    sentenceDaily: '{time}, every day',
    sentenceScoped: '{time}, {scope}',
    listSep: ', ',
  },
  'zh-cn': {
    everySec: '每秒',
    everyNSec: '每 {n} 秒',
    everyMin: '每分钟',
    everyNMin: '每 {n} 分钟',
    hourlyAt: '每小时第 {m} 分',
    everyNHour: '每隔 {n} 小时的 :{m}',
    atTime: '在 {time}',
    hourMinStep: '{h} 点期间每 {n} 分钟',
    generic5: '时={h} 分={m}',
    generic6: '时={h} 分={m} 秒={s}',
    weekdays: '每周一至周五',
    weekends: '每周末',
    onDays: '每{days}',
    dom: '每月 {dom} 日',
    month: '{mon} 月',
    dayOr: '{dom} 或 {dow}',
    sentenceDaily: '每天 {time} 执行',
    sentenceScoped: '{scope} {time} 执行',
    listSep: '、',
  },
  'zh-tw': {
    everySec: '每秒',
    everyNSec: '每 {n} 秒',
    everyMin: '每分鐘',
    everyNMin: '每 {n} 分鐘',
    hourlyAt: '每小時第 {m} 分',
    everyNHour: '每隔 {n} 小時的 :{m}',
    atTime: '於 {time}',
    hourMinStep: '{h} 點期間每 {n} 分鐘',
    generic5: '時={h} 分={m}',
    generic6: '時={h} 分={m} 秒={s}',
    weekdays: '每週一至週五',
    weekends: '每週末',
    onDays: '每{days}',
    dom: '每月 {dom} 日',
    month: '{mon} 月',
    dayOr: '{dom} 或 {dow}',
    sentenceDaily: '每天 {time} 執行',
    sentenceScoped: '{scope} {time} 執行',
    listSep: '、',
  },
  es: {
    everySec: 'Cada segundo',
    everyNSec: 'Cada {n} segundos',
    everyMin: 'Cada minuto',
    everyNMin: 'Cada {n} minutos',
    hourlyAt: 'En el minuto :{m} cada hora',
    everyNHour: 'Cada {n} horas en :{m}',
    atTime: 'A las {time}',
    hourMinStep: 'Cada {n} min en la hora {h}',
    generic5: 'hora {h}, min {m}',
    generic6: 'hora {h}, min {m}, seg {s}',
    weekdays: 'lun–vie',
    weekends: 'fines de semana',
    onDays: 'los {days}',
    dom: 'día {dom} del mes',
    month: 'en el mes {mon}',
    dayOr: '{dom} o {dow}',
    sentenceDaily: '{time}, todos los días',
    sentenceScoped: '{time}, {scope}',
    listSep: ', ',
  },
  ja: {
    everySec: '毎秒',
    everyNSec: '{n} 秒ごと',
    everyMin: '毎分',
    everyNMin: '{n} 分ごと',
    hourlyAt: '毎時 :{m} 分',
    everyNHour: '{n} 時間ごとの :{m} 分',
    atTime: '{time}',
    hourMinStep: '{h} 時の {n} 分ごと',
    generic5: '時={h} 分={m}',
    generic6: '時={h} 分={m} 秒={s}',
    weekdays: '平日 (月〜金)',
    weekends: '週末',
    onDays: '毎週 {days}',
    dom: '毎月 {dom} 日',
    month: '{mon} 月',
    dayOr: '{dom} または {dow}',
    sentenceDaily: '毎日 {time} に実行',
    sentenceScoped: '{scope} {time} に実行',
    listSep: '、',
  },
  ko: {
    everySec: '매초',
    everyNSec: '{n}초마다',
    everyMin: '매분',
    everyNMin: '{n}분마다',
    hourlyAt: '매시 :{m}분',
    everyNHour: '{n}시간마다 :{m}분',
    atTime: '{time}',
    hourMinStep: '{h}시 동안 {n}분마다',
    generic5: '시={h} 분={m}',
    generic6: '시={h} 분={m} 초={s}',
    weekdays: '평일 (월–금)',
    weekends: '주말',
    onDays: '매주 {days}',
    dom: '매월 {dom}일',
    month: '{mon}월',
    dayOr: '{dom} 또는 {dow}',
    sentenceDaily: '매일 {time} 실행',
    sentenceScoped: '{scope} {time} 실행',
    listSep: ', ',
  },
  fr: {
    everySec: 'Chaque seconde',
    everyNSec: 'Toutes les {n} secondes',
    everyMin: 'Chaque minute',
    everyNMin: 'Toutes les {n} minutes',
    hourlyAt: 'À la minute :{m} chaque heure',
    everyNHour: 'Toutes les {n} heures à :{m}',
    atTime: 'À {time}',
    hourMinStep: 'Toutes les {n} min pendant l’heure {h}',
    generic5: 'heure {h}, min {m}',
    generic6: 'heure {h}, min {m}, sec {s}',
    weekdays: 'lun–ven',
    weekends: 'week-ends',
    onDays: 'le {days}',
    dom: 'jour {dom} du mois',
    month: 'au mois {mon}',
    dayOr: '{dom} ou {dow}',
    sentenceDaily: '{time}, chaque jour',
    sentenceScoped: '{time}, {scope}',
    listSep: ', ',
  },
  'pt-br': {
    everySec: 'A cada segundo',
    everyNSec: 'A cada {n} segundos',
    everyMin: 'A cada minuto',
    everyNMin: 'A cada {n} minutos',
    hourlyAt: 'No minuto :{m} de cada hora',
    everyNHour: 'A cada {n} horas em :{m}',
    atTime: 'Às {time}',
    hourMinStep: 'A cada {n} min durante a hora {h}',
    generic5: 'hora {h}, min {m}',
    generic6: 'hora {h}, min {m}, seg {s}',
    weekdays: 'seg–sex',
    weekends: 'fins de semana',
    onDays: 'em {days}',
    dom: 'dia {dom} do mês',
    month: 'no mês {mon}',
    dayOr: '{dom} ou {dow}',
    sentenceDaily: '{time}, todos os dias',
    sentenceScoped: '{time}, {scope}',
    listSep: ', ',
  },
  uk: {
    everySec: 'Щосекунди',
    everyNSec: 'Кожні {n} с',
    everyMin: 'Щохвилини',
    everyNMin: 'Кожні {n} хв',
    hourlyAt: 'Щогодини на :{m} хв',
    everyNHour: 'Кожні {n} год о :{m}',
    atTime: 'О {time}',
    hourMinStep: 'Кожні {n} хв протягом години {h}',
    generic5: 'год {h}, хв {m}',
    generic6: 'год {h}, хв {m}, сек {s}',
    weekdays: 'Пн–Пт',
    weekends: 'вихідні',
    onDays: 'у {days}',
    dom: '{dom}-го числа місяця',
    month: 'у місяці {mon}',
    dayOr: '{dom} або {dow}',
    sentenceDaily: '{time}, щодня',
    sentenceScoped: '{time}, {scope}',
    listSep: ', ',
  },
};

function fmtTemplate(tpl: string, params: Record<string, string>): string {
  return tpl.replace(/\{([a-zA-Z0-9_]+)\}/g, (_m, k: string) => params[k] ?? `{${k}}`);
}

export function describeCronHuman(
  spec: Extract<ParsedCronResult, { ok: true }>,
  locale: SupportedLocale
): string {
  const dict = CRON_PHRASES[locale] ?? CRON_PHRASES.en;
  const bcp47 = getBcp47(locale);
  const f = spec.rawFields;
  const is6 = spec.mode === 6;
  const pad2 = (n: string) => String(Number(n)).padStart(2, '0');
  const wkFmt = new Intl.DateTimeFormat(bcp47, { weekday: 'short', timeZone: 'UTC' });
  const weekdayNames = Array.from({ length: 7 }, (_, i) =>
    wkFmt.format(new Date(Date.UTC(2026, 0, 4 + i)))
  );

  const dowDesc = (): string => {
    if (spec.dow.isWildcard) return '';
    const vals = Array.from(spec.dow.set).sort((a, b) => a - b);
    if (vals.join(',') === '1,2,3,4,5') return dict.weekdays;
    if (vals.join(',') === '0,6') return dict.weekends;
    return fmtTemplate(dict.onDays, {
      days: vals.map((v) => weekdayNames[v]!).join(dict.listSep),
    });
  };

  const domDesc = (): string =>
    spec.dom.isWildcard ? '' : fmtTemplate(dict.dom, { dom: f.dom });
  const monDesc = (): string =>
    spec.mon.isWildcard ? '' : fmtTemplate(dict.month, { mon: f.mon });

  const secIsNum = /^\d+$/.test(f.sec);
  const secIsZero = !is6 || (secIsNum && Number(f.sec) === 0);
  const minIsNum = /^\d+$/.test(f.min);
  const hrIsNum = /^\d+$/.test(f.hour);
  const secStep = f.sec.match(/^\*\/(\d+)$/);
  const minStep = f.min.match(/^\*\/(\d+)$/);
  const hrStep = f.hour.match(/^\*\/(\d+)$/);

  let timePart: string;
  if (is6 && f.sec === '*' && f.min === '*' && f.hour === '*') {
    timePart = dict.everySec;
  } else if (is6 && secStep && f.min === '*' && f.hour === '*') {
    timePart = fmtTemplate(dict.everyNSec, { n: secStep[1]! });
  } else if (secIsZero && f.min === '*' && f.hour === '*') {
    timePart = dict.everyMin;
  } else if (secIsZero && minStep && f.hour === '*') {
    timePart = fmtTemplate(dict.everyNMin, { n: minStep[1]! });
  } else if (secIsZero && minIsNum && f.hour === '*') {
    timePart = fmtTemplate(dict.hourlyAt, { m: pad2(f.min) });
  } else if (secIsZero && minIsNum && hrStep) {
    timePart = fmtTemplate(dict.everyNHour, { n: hrStep[1]!, m: pad2(f.min) });
  } else if (minIsNum && hrIsNum && (!is6 || secIsNum)) {
    const secSuffix = is6 && Number(f.sec) !== 0 ? `:${pad2(f.sec)}` : '';
    timePart = fmtTemplate(dict.atTime, {
      time: `${pad2(f.hour)}:${pad2(f.min)}${secSuffix}`,
    });
  } else if (secIsZero && minStep && !spec.hour.isWildcard) {
    timePart = fmtTemplate(dict.hourMinStep, { h: f.hour, n: minStep[1]! });
  } else if (is6) {
    timePart = fmtTemplate(dict.generic6, { h: f.hour, m: f.min, s: f.sec });
  } else {
    timePart = fmtTemplate(dict.generic5, { h: f.hour, m: f.min });
  }

  const domText = domDesc();
  const dowText = dowDesc();
  const dayText =
    domText && dowText
      ? fmtTemplate(dict.dayOr, { dom: domText, dow: dowText })
      : domText || dowText;
  const scopeParts = [monDesc(), dayText].filter(Boolean);

  if (scopeParts.length === 0) {
    return fmtTemplate(dict.sentenceDaily, { time: timePart });
  }
  return fmtTemplate(dict.sentenceScoped, {
    scope: scopeParts.join(' · '),
    time: timePart,
  });
}

export function detectLikelyCronExpression(
  raw: string
): { parsed: Extract<ParsedCronResult, { ok: true }>; mode: CronMode; normalized: string } | null {
  const trimmed = (raw || '').trim();
  if (!trimmed || trimmed.length > 128 || trimmed.includes('\n') || trimmed.includes('\r')) {
    return null;
  }
  const lower = trimmed.toLowerCase();
  if (Object.prototype.hasOwnProperty.call(CRON_MACROS, lower)) {
    const parsed = parseCronExpression(trimmed, 5);
    if (parsed.ok) {
      return { parsed, mode: 5, normalized: trimmed };
    }
    return null;
  }
  const tokens = trimmed.split(/\s+/);
  if (tokens.length !== 5 && tokens.length !== 6) {
    return null;
  }
  const hasCronMarker = tokens.some(
    (tok) => tok === '*' || tok.includes('/') || tok === '?'
  );
  if (!hasCronMarker) {
    return null;
  }
  const mode: CronMode = tokens.length === 6 ? 6 : 5;
  const parsed = parseCronExpression(trimmed, mode);
  if (!parsed.ok) {
    return null;
  }
  return { parsed, mode, normalized: trimmed };
}
