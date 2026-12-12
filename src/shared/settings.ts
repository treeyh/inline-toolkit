import type { LanguageSetting } from './locales.js';
import { isSupportedLocale } from './locales.js';

export type PanelLocation = 'sidebar' | 'editor';
export type SmartDetectMode = 'banner' | 'auto' | 'off';
export type TimestampQuickUnit = 's' | 'ms';
export type UuidVersion = 'v7' | 'v4';
export type UuidQuoteStyle = 'none' | 'single' | 'double';
export type PasswordCandidateCount = 1 | 5 | 10 | 20;

export interface InlineToolkitSettings {
  ui: {
    language: LanguageSetting;
    showCopyToast: boolean;
  };
  panel: {
    defaultLocation: PanelLocation;
  };
  smartDetect: {
    mode: SmartDetectMode;
    readClipboard: boolean;
  };
  hover: {
    enabled: boolean;
    detectTimestamp: boolean;
    detectUuidV7: boolean;
    detectJwt: boolean;
    detectCrontab: boolean;
    timestampYearRange: [number, number];
    excludeLanguages: string[];
  };
  time: {
    favoriteTimezones: string[];
    defaultFormat: string;
    defaultUnit: TimestampQuickUnit;
  };
  uuid: {
    defaultVersion: UuidVersion;
    uppercase: boolean;
    hyphens: boolean;
    quote: UuidQuoteStyle;
    multiCursorUnique: boolean;
  };
  password: {
    defaultLength: number;
    defaultCandidateCount: PasswordCandidateCount;
    excludeAmbiguous: boolean;
    symbols: string;
  };
}

export const FLAT_SETTING_KEYS = [
  'ui.language',
  'ui.showCopyToast',
  'panel.defaultLocation',
  'smartDetect.mode',
  'smartDetect.readClipboard',
  'hover.enabled',
  'hover.detectTimestamp',
  'hover.detectUuidV7',
  'hover.detectJwt',
  'hover.detectCrontab',
  'hover.timestampYearRange',
  'hover.excludeLanguages',
  'time.favoriteTimezones',
  'time.defaultFormat',
  'time.defaultUnit',
  'uuid.defaultVersion',
  'uuid.uppercase',
  'uuid.hyphens',
  'uuid.quote',
  'uuid.multiCursorUnique',
  'password.defaultLength',
  'password.defaultCandidateCount',
  'password.excludeAmbiguous',
  'password.symbols',
] as const;

export type FlatSettingKey = (typeof FLAT_SETTING_KEYS)[number];

export function createDefaultSettings(): InlineToolkitSettings {
  return {
    ui: {
      language: 'auto',
      showCopyToast: true,
    },
    panel: {
      defaultLocation: 'sidebar',
    },
    smartDetect: {
      mode: 'banner',
      readClipboard: true,
    },
    hover: {
      enabled: true,
      detectTimestamp: true,
      detectUuidV7: true,
      detectJwt: true,
      detectCrontab: true,
      timestampYearRange: [2000, 2100],
      excludeLanguages: ['markdown', 'plaintext'],
    },
    time: {
      favoriteTimezones: ['UTC', 'America/New_York', 'Asia/Tokyo'],
      defaultFormat: 'YYYY-MM-DD HH:mm:ss',
      defaultUnit: 'ms',
    },
    uuid: {
      defaultVersion: 'v4',
      uppercase: false,
      hyphens: true,
      quote: 'none',
      multiCursorUnique: true,
    },
    password: {
      defaultLength: 20,
      defaultCandidateCount: 5,
      excludeAmbiguous: true,
      symbols: '!@#$%^&*-_=+',
    },
  };
}

export function normalizeYearRange(value: unknown): [number, number] {
  if (Array.isArray(value) && value.length >= 2) {
    const a = Number(value[0]);
    const b = Number(value[1]);
    if (Number.isFinite(a) && Number.isFinite(b)) {
      const minY = Math.trunc(Math.min(a, b));
      const maxY = Math.trunc(Math.max(a, b));
      return [minY, maxY];
    }
  }
  return [2000, 2100];
}

export function normalizeCandidateCount(value: unknown): PasswordCandidateCount {
  const num = Number(value);
  if (num === 1 || num === 5 || num === 10 || num === 20) {
    return num;
  }
  return 5;
}

export function normalizePasswordLength(value: unknown): number {
  const num = Math.trunc(Number(value));
  if (!Number.isFinite(num) || num < 1) {
    return 20;
  }
  return Math.min(4096, Math.max(1, num));
}

export function normalizeLanguageSetting(value: unknown): LanguageSetting {
  if (value === 'auto') return 'auto';
  if (typeof value === 'string' && isSupportedLocale(value)) return value;
  return 'auto';
}

export function settingsToFlatRecord(settings: InlineToolkitSettings): Record<string, unknown> {
  return {
    'inlineToolkit.ui.language': settings.ui.language,
    'inlineToolkit.ui.showCopyToast': settings.ui.showCopyToast,
    'inlineToolkit.panel.defaultLocation': settings.panel.defaultLocation,
    'inlineToolkit.smartDetect.mode': settings.smartDetect.mode,
    'inlineToolkit.smartDetect.readClipboard': settings.smartDetect.readClipboard,
    'inlineToolkit.hover.enabled': settings.hover.enabled,
    'inlineToolkit.hover.detectTimestamp': settings.hover.detectTimestamp,
    'inlineToolkit.hover.detectUuidV7': settings.hover.detectUuidV7,
    'inlineToolkit.hover.detectJwt': settings.hover.detectJwt,
    'inlineToolkit.hover.detectCrontab': settings.hover.detectCrontab,
    'inlineToolkit.hover.timestampYearRange': settings.hover.timestampYearRange,
    'inlineToolkit.hover.excludeLanguages': settings.hover.excludeLanguages,
    'inlineToolkit.time.favoriteTimezones': settings.time.favoriteTimezones,
    'inlineToolkit.time.defaultFormat': settings.time.defaultFormat,
    'inlineToolkit.time.defaultUnit': settings.time.defaultUnit,
    'inlineToolkit.uuid.defaultVersion': settings.uuid.defaultVersion,
    'inlineToolkit.uuid.uppercase': settings.uuid.uppercase,
    'inlineToolkit.uuid.hyphens': settings.uuid.hyphens,
    'inlineToolkit.uuid.quote': settings.uuid.quote,
    'inlineToolkit.uuid.multiCursorUnique': settings.uuid.multiCursorUnique,
    'inlineToolkit.password.defaultLength': settings.password.defaultLength,
    'inlineToolkit.password.defaultCandidateCount': settings.password.defaultCandidateCount,
    'inlineToolkit.password.excludeAmbiguous': settings.password.excludeAmbiguous,
    'inlineToolkit.password.symbols': settings.password.symbols,
  };
}
