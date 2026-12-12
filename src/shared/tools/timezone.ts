import { getBcp47, type SupportedLocale } from '../locales.js';

export interface WallClockParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  ms: number;
}

export interface TimezoneCityMeta {
  id: string;
  names: Record<SupportedLocale, string>;
  abbr: string;
}

export interface TimezoneSearchItem {
  id: string;
  displayName: string;
  abbr: string;
  isPopular: boolean;
}

export const LOCAL_TIMEZONE_SENTINEL = '__LOCAL__';

export const TIMEZONE_CITY_META: readonly TimezoneCityMeta[] = [
  {
    id: 'UTC',
    names: { en: 'UTC', 'zh-cn': '协调世界时', 'zh-tw': '協調世界時', es: 'UTC', ja: '協定世界時', ko: '협정 세계시', fr: 'UTC', 'pt-br': 'UTC', uk: 'UTC' },
    abbr: 'UTC GMT Z',
  },
  {
    id: 'Asia/Shanghai',
    names: { en: 'Shanghai / Beijing', 'zh-cn': '上海 / 北京', 'zh-tw': '上海 / 北京', es: 'Shanghái / Pekín', ja: '上海 / 北京', ko: '상하이 / 베이징', fr: 'Shanghai / Pékin', 'pt-br': 'Xangai / Pequim', uk: 'Шанхай / Пекін' },
    abbr: 'CST UTC+8 China',
  },
  {
    id: 'America/New_York',
    names: { en: 'New York', 'zh-cn': '纽约', 'zh-tw': '紐約', es: 'Nueva York', ja: 'ニューヨーク', ko: '뉴욕', fr: 'New York', 'pt-br': 'Nova York', uk: 'Нью-Йорк' },
    abbr: 'EST EDT US East',
  },
  {
    id: 'America/Chicago',
    names: { en: 'Chicago', 'zh-cn': '芝加哥', 'zh-tw': '芝加哥', es: 'Chicago', ja: 'シカゴ', ko: '시카고', fr: 'Chicago', 'pt-br': 'Chicago', uk: 'Чикаго' },
    abbr: 'CST CDT US Central',
  },
  {
    id: 'America/Denver',
    names: { en: 'Denver', 'zh-cn': '丹佛', 'zh-tw': '丹佛', es: 'Denver', ja: 'デンバー', ko: '덴버', fr: 'Denver', 'pt-br': 'Denver', uk: 'Денвер' },
    abbr: 'MST MDT US Mountain',
  },
  {
    id: 'America/Los_Angeles',
    names: { en: 'San Francisco / LA', 'zh-cn': '旧金山 / 洛杉矶', 'zh-tw': '舊金山 / 洛杉磯', es: 'San Francisco / Los Ángeles', ja: 'サンフランシスコ / LA', ko: '샌프란시스코 / LA', fr: 'San Francisco / LA', 'pt-br': 'São Francisco / LA', uk: 'Сан-Франциско / ЛА' },
    abbr: 'PST PDT US West',
  },
  {
    id: 'Asia/Tokyo',
    names: { en: 'Tokyo', 'zh-cn': '东京', 'zh-tw': '東京', es: 'Tokio', ja: '東京', ko: '도쿄', fr: 'Tokyo', 'pt-br': 'Tóquio', uk: 'Токіо' },
    abbr: 'JST Japan',
  },
  {
    id: 'Asia/Seoul',
    names: { en: 'Seoul', 'zh-cn': '首尔', 'zh-tw': '首爾', es: 'Seúl', ja: 'ソウル', ko: '서울', fr: 'Séoul', 'pt-br': 'Seul', uk: 'Сеул' },
    abbr: 'KST Korea',
  },
  {
    id: 'Europe/London',
    names: { en: 'London', 'zh-cn': '伦敦', 'zh-tw': '倫敦', es: 'Londres', ja: 'ロンドン', ko: '런던', fr: 'Londres', 'pt-br': 'Londres', uk: 'Лондон' },
    abbr: 'GMT BST UK',
  },
  {
    id: 'Europe/Paris',
    names: { en: 'Paris', 'zh-cn': '巴黎', 'zh-tw': '巴黎', es: 'París', ja: 'パリ', ko: '파리', fr: 'Paris', 'pt-br': 'Paris', uk: 'Париж' },
    abbr: 'CET CEST France',
  },
  {
    id: 'Europe/Madrid',
    names: { en: 'Madrid', 'zh-cn': '马德里', 'zh-tw': '馬德里', es: 'Madrid', ja: 'マドリード', ko: '마드리드', fr: 'Madrid', 'pt-br': 'Madri', uk: 'Мадрид' },
    abbr: 'CET CEST Spain',
  },
  {
    id: 'Europe/Berlin',
    names: { en: 'Berlin', 'zh-cn': '柏林', 'zh-tw': '柏林', es: 'Berlín', ja: 'ベルリン', ko: '베를린', fr: 'Berlin', 'pt-br': 'Berlim', uk: 'Берлін' },
    abbr: 'CET CEST Germany',
  },
  {
    id: 'Europe/Amsterdam',
    names: { en: 'Amsterdam', 'zh-cn': '阿姆斯特丹', 'zh-tw': '阿姆斯特丹', es: 'Ámsterdam', ja: 'アムステルダム', ko: '암스테르담', fr: 'Amsterdam', 'pt-br': 'Amsterdã', uk: 'Амстердам' },
    abbr: 'CET CEST Netherlands',
  },
  {
    id: 'Europe/Zurich',
    names: { en: 'Zurich', 'zh-cn': '苏黎世', 'zh-tw': '蘇黎世', es: 'Zúrich', ja: 'チューリッヒ', ko: '취리히', fr: 'Zurich', 'pt-br': 'Zurique', uk: 'Цюрих' },
    abbr: 'CET CEST Switzerland',
  },
  {
    id: 'Asia/Singapore',
    names: { en: 'Singapore', 'zh-cn': '新加坡', 'zh-tw': '新加坡', es: 'Singapur', ja: 'シンガポール', ko: '싱가포르', fr: 'Singapour', 'pt-br': 'Singapura', uk: 'Сінгапур' },
    abbr: 'SGT',
  },
  {
    id: 'Asia/Hong_Kong',
    names: { en: 'Hong Kong', 'zh-cn': '香港', 'zh-tw': '香港', es: 'Hong Kong', ja: '香港', ko: '홍콩', fr: 'Hong Kong', 'pt-br': 'Hong Kong', uk: 'Гонконг' },
    abbr: 'HKT',
  },
  {
    id: 'Asia/Taipei',
    names: { en: 'Taipei', 'zh-cn': '台北', 'zh-tw': '台北', es: 'Taipéi', ja: '台北', ko: '타이베이', fr: 'Taipei', 'pt-br': 'Taipé', uk: 'Тайбей' },
    abbr: 'CST Taiwan',
  },
  {
    id: 'Asia/Kolkata',
    names: { en: 'Mumbai / Bengaluru', 'zh-cn': '孟买 / 班加罗尔', 'zh-tw': '孟買 / 班加羅爾', es: 'Bombay / Bangalore', ja: 'ムンバイ / インド', ko: '뭄바이 / 인도', fr: 'Mumbai / Bangalore', 'pt-br': 'Mumbai / Bangalore', uk: 'Мумбаї / Бенгалуру' },
    abbr: 'IST India UTC+5:30',
  },
  {
    id: 'Asia/Dubai',
    names: { en: 'Dubai', 'zh-cn': '迪拜', 'zh-tw': '杜拜', es: 'Dubái', ja: 'ドバイ', ko: '두바이', fr: 'Dubaï', 'pt-br': 'Dubai', uk: 'Дубай' },
    abbr: 'GST UAE',
  },
  {
    id: 'Australia/Sydney',
    names: { en: 'Sydney', 'zh-cn': '悉尼', 'zh-tw': '雪梨', es: 'Sídney', ja: 'シドニー', ko: '시드니', fr: 'Sydney', 'pt-br': 'Sydney', uk: 'Сідней' },
    abbr: 'AEST AEDT Australia',
  },
  {
    id: 'Pacific/Auckland',
    names: { en: 'Auckland', 'zh-cn': '奥克兰', 'zh-tw': '奧克蘭', es: 'Auckland', ja: 'オークランド', ko: '오클랜드', fr: 'Auckland', 'pt-br': 'Auckland', uk: 'Окленд' },
    abbr: 'NZST NZDT New Zealand',
  },
  {
    id: 'America/Toronto',
    names: { en: 'Toronto', 'zh-cn': '多伦多', 'zh-tw': '多倫多', es: 'Toronto', ja: 'トロント', ko: '토론토', fr: 'Toronto', 'pt-br': 'Toronto', uk: 'Торонто' },
    abbr: 'EST EDT Canada',
  },
  {
    id: 'America/Sao_Paulo',
    names: { en: 'São Paulo', 'zh-cn': '圣保罗', 'zh-tw': '聖保羅', es: 'São Paulo', ja: 'サンパウロ', ko: '상파울루', fr: 'São Paulo', 'pt-br': 'São Paulo', uk: 'Сан-Паулу' },
    abbr: 'BRT Brazil',
  },
  {
    id: 'America/Mexico_City',
    names: { en: 'Mexico City', 'zh-cn': '墨西哥城', 'zh-tw': '墨西哥城', es: 'Ciudad de México', ja: 'メキシコシティ', ko: '멕시코시티', fr: 'Mexico', 'pt-br': 'Cidade do México', uk: 'Мехіко' },
    abbr: 'CST Mexico',
  },
];

const CITY_META_MAP = new Map<string, TimezoneCityMeta>(TIMEZONE_CITY_META.map((item) => [item.id, item]));
const PARTS_FORMATTER_CACHE = new Map<string, Intl.DateTimeFormat>();
let cachedAllZones: readonly string[] | null = null;

function getPartsFormatter(timeZone: string): Intl.DateTimeFormat {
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

function extractDateParts(date: Date, timeZone: string): {
  year: string;
  month: string;
  day: string;
  hour: string;
  minute: string;
  second: string;
} {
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

export function getAllIanaTimezones(): readonly string[] {
  const sysTz = getSystemTimezone();
  if (cachedAllZones) {
    return cachedAllZones.includes(sysTz) ? cachedAllZones : [sysTz, ...cachedAllZones];
  }

  let list: string[] = [];
  if (typeof Intl.supportedValuesOf === 'function') {
    try {
      list = Intl.supportedValuesOf('timeZone');
    } catch {
      list = [];
    }
  }

  const merged = new Set<string>(['UTC', sysTz, ...TIMEZONE_CITY_META.map((m) => m.id), ...list]);
  cachedAllZones = Array.from(merged);
  return cachedAllZones;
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

export function getTimezoneDisplayName(tzId: string, locale: SupportedLocale): string {
  const meta = CITY_META_MAP.get(tzId);
  if (meta) {
    return meta.names[locale] || meta.names.en || tzId;
  }
  const slashIdx = tzId.lastIndexOf('/');
  return slashIdx >= 0 ? tzId.slice(slashIdx + 1).replace(/_/g, ' ') : tzId;
}

export function getTimezoneOffsetMinutes(date: Date, timeZone: string): number {
  if (timeZone === 'UTC' || timeZone === 'Etc/UTC') {
    return 0;
  }
  try {
    const alignedMs = Math.floor(date.getTime() / 1000) * 1000;
    const alignedDate = new Date(alignedMs);
    const p = extractDateParts(alignedDate, timeZone);
    const asUtc = Date.UTC(
      Number(p.year),
      Number(p.month) - 1,
      Number(p.day),
      Number(p.hour),
      Number(p.minute),
      Number(p.second)
    );
    return Math.round((asUtc - alignedMs) / 60000);
  } catch {
    return 0;
  }
}

export function formatUtcOffset(offsetMinutes: number): string {
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMinutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return m === 0 ? `UTC${sign}${h}` : `UTC${sign}${h}:${String(m).padStart(2, '0')}`;
}

export function formatIanaZoneWithOffset(tzId: string, refDate: Date): string {
  const off = formatUtcOffset(getTimezoneOffsetMinutes(refDate, tzId));
  return `${tzId} (${off})`;
}

export function formatIsoOffset(offsetMinutes: number): string {
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMinutes);
  const h = String(Math.floor(abs / 60)).padStart(2, '0');
  const m = String(abs % 60).padStart(2, '0');
  return `${sign}${h}:${m}`;
}

export function getDstStatus(date: Date, timeZone: string): 'dst' | 'std' | null {
  if (timeZone === 'UTC' || timeZone === 'Etc/UTC') {
    return null;
  }
  const y = date.getUTCFullYear();
  const jan = getTimezoneOffsetMinutes(new Date(Date.UTC(y, 0, 1)), timeZone);
  const jul = getTimezoneOffsetMinutes(new Date(Date.UTC(y, 6, 1)), timeZone);
  if (jan === jul) {
    return null;
  }
  const current = getTimezoneOffsetMinutes(date, timeZone);
  return current === Math.max(jan, jul) ? 'dst' : 'std';
}

/**
 * Converts a wall-clock date/time in a given IANA timezone into an exact UTC Date
 * using iterative refinement against Intl.DateTimeFormat.formatToParts.
 */
export function wallClockToUtcDate(parts: WallClockParts, timeZone: string): Date {
  const targetUtcMs = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
    parts.ms
  );

  if (timeZone === 'UTC' || timeZone === 'Etc/UTC') {
    return new Date(targetUtcMs);
  }

  try {
    let guess = targetUtcMs;
    for (let i = 0; i < 4; i++) {
      const p = extractDateParts(new Date(guess), timeZone);
      const asUtc = Date.UTC(
        Number(p.year),
        Number(p.month) - 1,
        Number(p.day),
        Number(p.hour),
        Number(p.minute),
        Number(p.second),
        parts.ms
      );
      const diff = targetUtcMs - asUtc;
      guess += diff;
      if (diff === 0) {
        break;
      }
    }
    return new Date(guess);
  } catch {
    return new Date(NaN);
  }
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

export function formatDateWithPattern(date: Date, timeZone: string, pattern: string): string {
  if (!date || Number.isNaN(date.getTime())) {
    return '--';
  }
  try {
    const p = extractDateParts(date, timeZone);
    const ms = String(date.getMilliseconds()).padStart(3, '0');
    return (pattern || 'YYYY-MM-DD HH:mm:ss')
      .replace(/YYYY/g, p.year)
      .replace(/MM/g, p.month)
      .replace(/DD/g, p.day)
      .replace(/HH/g, p.hour)
      .replace(/mm/g, p.minute)
      .replace(/ss/g, p.second)
      .replace(/SSS/g, ms);
  } catch {
    return Number.isNaN(date.getTime()) ? '--' : date.toISOString();
  }
}

export function formatIsoWithOffset(date: Date, timeZone: string): string {
  try {
    const p = extractDateParts(date, timeZone);
    const ms = String(date.getMilliseconds()).padStart(3, '0');
    if (timeZone === 'UTC' || timeZone === 'Etc/UTC') {
      return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}.${ms}Z`;
    }
    const offset = formatIsoOffset(getTimezoneOffsetMinutes(date, timeZone));
    return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}.${ms}${offset}`;
  } catch {
    return date.toISOString();
  }
}

export function formatWeekdayInZone(date: Date, timeZone: string, locale: SupportedLocale): string {
  try {
    return new Intl.DateTimeFormat(getBcp47(locale), { timeZone, weekday: 'long' }).format(date);
  } catch {
    return new Intl.DateTimeFormat(getBcp47(locale), { weekday: 'long' }).format(date);
  }
}

export function searchTimezones(
  query: string,
  locale: SupportedLocale,
  limit = 60,
  allZones: readonly string[] = getAllIanaTimezones()
): TimezoneSearchItem[] {
  const q = query.trim().toLowerCase();
  const popularMatches: TimezoneSearchItem[] = [];
  const otherMatches: TimezoneSearchItem[] = [];

  for (const meta of TIMEZONE_CITY_META) {
    if (!q) {
      popularMatches.push({
        id: meta.id,
        displayName: meta.names[locale] || meta.names.en,
        abbr: meta.abbr,
        isPopular: true,
      });
      continue;
    }

    const allNames = Object.values(meta.names).join(' ').toLowerCase();
    if (
      meta.id.toLowerCase().includes(q) ||
      allNames.includes(q) ||
      meta.abbr.toLowerCase().includes(q)
    ) {
      popularMatches.push({
        id: meta.id,
        displayName: meta.names[locale] || meta.names.en,
        abbr: meta.abbr,
        isPopular: true,
      });
    }
  }

  if (!q) {
    return popularMatches.slice(0, limit);
  }

  for (const zoneId of allZones) {
    if (CITY_META_MAP.has(zoneId)) {
      continue;
    }
    const readable = zoneId.replace(/_/g, ' ').toLowerCase();
    if (zoneId.toLowerCase().includes(q) || readable.includes(q)) {
      otherMatches.push({
        id: zoneId,
        displayName: getTimezoneDisplayName(zoneId, locale),
        abbr: '',
        isPopular: false,
      });
    }
    if (popularMatches.length + otherMatches.length >= limit) {
      break;
    }
  }

  return [...popularMatches, ...otherMatches].slice(0, limit);
}
