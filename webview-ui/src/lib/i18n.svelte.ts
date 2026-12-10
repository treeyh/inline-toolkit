import { getBcp47, interpolateNamedParams, type SupportedLocale } from '@shared/locales';

type Dict = Record<string, string>;

const localeLoaders: Record<SupportedLocale, () => Promise<{ default: Dict }>> = {
  en: () => import('../locales/en.json'),
  'zh-cn': () => import('../locales/zh-cn.json'),
  'zh-tw': () => import('../locales/zh-tw.json'),
  es: () => import('../locales/es.json'),
  ja: () => import('../locales/ja.json'),
  ko: () => import('../locales/ko.json'),
  fr: () => import('../locales/fr.json'),
  'pt-br': () => import('../locales/pt-br.json'),
  uk: () => import('../locales/uk.json'),
};

const cache = new Map<SupportedLocale, Dict>();

class I18nStore {
  public locale = $state<SupportedLocale>('en');
  public ready = $state<boolean>(false);
  private currentDict = $state<Dict>({});
  private englishDict = $state<Dict>({});
  private loadSeq = 0;

  private async ensureDict(loc: SupportedLocale): Promise<Dict> {
    const hit = cache.get(loc);
    if (hit) {
      return hit;
    }
    const mod = await localeLoaders[loc]();
    const dict = mod.default;
    cache.set(loc, dict);
    return dict;
  }

  public async setLocale(next: SupportedLocale): Promise<void> {
    const seq = ++this.loadSeq;
    const [enDict, targetDict] = await Promise.all([
      this.ensureDict('en'),
      next === 'en' ? this.ensureDict('en') : this.ensureDict(next),
    ]);
    if (seq !== this.loadSeq) {
      return;
    }
    this.englishDict = enDict;
    this.currentDict = targetDict;
    this.locale = next;
    this.ready = true;
    document.documentElement.lang = getBcp47(next);
  }

  public t(key: string, params?: Record<string, string | number>): string {
    const text = this.currentDict[key] ?? this.englishDict[key] ?? key;
    return interpolateNamedParams(text, params);
  }

  public tEn(key: string): string {
    return this.englishDict[key] ?? key;
  }
}

export const i18n = new I18nStore();
