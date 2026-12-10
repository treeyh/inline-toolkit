export const SUPPORTED_LOCALES = [
  'en',
  'zh-cn',
  'zh-tw',
  'es',
  'ja',
  'ko',
  'fr',
  'pt-br',
  'uk',
] as const;

export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];
export type LanguageSetting = 'auto' | SupportedLocale;

export const BCP47_MAP: Record<SupportedLocale, string> = {
  en: 'en-US',
  'zh-cn': 'zh-CN',
  'zh-tw': 'zh-TW',
  es: 'es-ES',
  ja: 'ja-JP',
  ko: 'ko-KR',
  fr: 'fr-FR',
  'pt-br': 'pt-BR',
  uk: 'uk-UA',
};

export function isSupportedLocale(value: string): value is SupportedLocale {
  return (SUPPORTED_LOCALES as readonly string[]).includes(value);
}

export function normalizeHostLanguage(hostLanguage?: string): SupportedLocale {
  const normalized = (hostLanguage ?? 'en').trim().toLowerCase().replace(/_/g, '-');
  if (
    normalized.startsWith('zh-tw') ||
    normalized.startsWith('zh-hk') ||
    normalized.startsWith('zh-mo') ||
    normalized.startsWith('zh-hant')
  ) {
    return 'zh-tw';
  }
  if (normalized.startsWith('zh')) {
    return 'zh-cn';
  }
  if (normalized.startsWith('es')) {
    return 'es';
  }
  if (normalized.startsWith('ja')) {
    return 'ja';
  }
  if (normalized.startsWith('ko')) {
    return 'ko';
  }
  if (normalized.startsWith('fr')) {
    return 'fr';
  }
  if (normalized.startsWith('pt')) {
    return 'pt-br';
  }
  if (normalized.startsWith('uk')) {
    return 'uk';
  }
  return 'en';
}

export function resolveLocale(setting: LanguageSetting, hostLanguage?: string): SupportedLocale {
  if (setting !== 'auto' && isSupportedLocale(setting)) {
    return setting;
  }
  return normalizeHostLanguage(hostLanguage);
}

export function getBcp47(locale: SupportedLocale): string {
  return BCP47_MAP[locale] ?? 'en-US';
}

export function interpolateNamedParams(
  template: string,
  params?: Record<string, string | number>
): string {
  if (!params) {
    return template;
  }
  let text = template;
  for (const [k, v] of Object.entries(params)) {
    const replacement = String(v);
    text = text.replaceAll(`{${k}}`, () => replacement);
  }
  return text;
}
