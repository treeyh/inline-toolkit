import enBundle from '../l10n/bundle.l10n.json';
import zhCnBundle from '../l10n/bundle.l10n.zh-cn.json';
import zhTwBundle from '../l10n/bundle.l10n.zh-tw.json';
import esBundle from '../l10n/bundle.l10n.es.json';
import jaBundle from '../l10n/bundle.l10n.ja.json';
import koBundle from '../l10n/bundle.l10n.ko.json';
import frBundle from '../l10n/bundle.l10n.fr.json';
import ptBrBundle from '../l10n/bundle.l10n.pt-br.json';
import ukBundle from '../l10n/bundle.l10n.uk.json';
import type { SupportedLocale } from './shared/locales.js';

const HOST_BUNDLES: Record<SupportedLocale, Record<string, string>> = {
  en: enBundle,
  'zh-cn': zhCnBundle,
  'zh-tw': zhTwBundle,
  es: esBundle,
  ja: jaBundle,
  ko: koBundle,
  fr: frBundle,
  'pt-br': ptBrBundle,
  uk: ukBundle,
};

export function formatHostMessage(
  locale: SupportedLocale,
  key: string,
  ...args: Array<string | number>
): string {
  const template = HOST_BUNDLES[locale]?.[key] ?? HOST_BUNDLES.en[key] ?? key;
  if (args.length === 0) {
    return template;
  }
  return template.replace(/\{(\d+)\}/g, (_match, indexStr: string) => {
    const idx = Number(indexStr);
    const val = args[idx];
    return val !== undefined ? String(val) : `{${indexStr}}`;
  });
}
