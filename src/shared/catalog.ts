export interface CatalogToolItem {
  id: string;
  mvp: boolean;
}

export interface CatalogCategory {
  key: string;
  items: readonly CatalogToolItem[];
}

export const ALL_TOOL_CATEGORIES: readonly CatalogCategory[] = [
  {
    key: 'cat.time',
    items: [
      { id: 'timestamp', mvp: true },
      { id: 'timezone', mvp: true },
      { id: 'time-info', mvp: false },
      { id: 'time-diff', mvp: false },
      { id: 'time-calc', mvp: false },
    ],
  },
  {
    key: 'cat.gen',
    items: [
      { id: 'uuid', mvp: true },
      { id: 'password', mvp: true },
      { id: 'rand-str', mvp: false },
      { id: 'barcode', mvp: false },
      { id: 'qrcode-gen', mvp: false },
      { id: 'qrcode-read', mvp: false },
    ],
  },
  {
    key: 'cat.codec',
    items: [
      { id: 'base64', mvp: false },
      { id: 'url-enc', mvp: false },
      { id: 'unicode', mvp: false },
      { id: 'html-entity', mvp: false },
      { id: 'ascii', mvp: false },
    ],
  },
  {
    key: 'cat.hash',
    items: [
      { id: 'md5', mvp: false },
      { id: 'sha1', mvp: false },
      { id: 'sha256', mvp: false },
      { id: 'sha512', mvp: false },
    ],
  },
  {
    key: 'cat.crypto',
    items: [
      { id: 'aes', mvp: false },
      { id: 'des', mvp: false },
      { id: '3des', mvp: false },
      { id: 'rc4', mvp: false },
      { id: 'rabbit', mvp: false },
    ],
  },
  {
    key: 'cat.url',
    items: [{ id: 'url-parse', mvp: false }],
  },
  {
    key: 'cat.math',
    items: [
      { id: 'radix', mvp: false },
      { id: 'trig', mvp: false },
      { id: 'perm', mvp: false },
      { id: 'rand-num', mvp: false },
      { id: 'prime', mvp: false },
    ],
  },
  {
    key: 'cat.other',
    items: [
      { id: 'crontab', mvp: false },
      { id: 'unit', mvp: false },
      { id: 'serialize', mvp: false },
      { id: 'fx', mvp: false },
    ],
  },
] as const;

export const TOTAL_TOOL_COUNT = ALL_TOOL_CATEGORIES.reduce(
  (sum, cat) => sum + cat.items.length,
  0
);

export function getVisibleToolCategories(
  categories: readonly CatalogCategory[] = ALL_TOOL_CATEGORIES
): CatalogCategory[] {
  return categories
    .map((cat) => ({
      ...cat,
      items: cat.items.filter((item) => item.mvp),
    }))
    .filter((cat) => cat.items.length > 0);
}

export const VISIBLE_TOOL_CATEGORIES: readonly CatalogCategory[] = getVisibleToolCategories();

export const VISIBLE_TOOL_COUNT = VISIBLE_TOOL_CATEGORIES.reduce(
  (sum, cat) => sum + cat.items.length,
  0
);

export interface SettingSearchEntry {
  elId: string;
  key: string;
  nameKey: string;
}

export const SETTINGS_SEARCH_INDEX: readonly SettingSearchEntry[] = [
  { elId: 'set-item-language', key: 'inlineToolkit.ui.language', nameKey: 'set.language' },
  { elId: 'set-item-smart-mode', key: 'inlineToolkit.smartDetect.mode', nameKey: 'set.smartMode' },
  { elId: 'set-item-read-clip', key: 'inlineToolkit.smartDetect.readClipboard', nameKey: 'set.readClip' },
  { elId: 'set-item-show-toast', key: 'inlineToolkit.ui.showCopyToast', nameKey: 'set.showToast' },
  { elId: 'set-item-panel-loc', key: 'inlineToolkit.panel.defaultLocation', nameKey: 'set.defaultLocation' },
  { elId: 'set-item-hover-enabled', key: 'inlineToolkit.hover.enabled', nameKey: 'set.hoverEnabled' },
  { elId: 'set-item-hover-detectors', key: 'inlineToolkit.hover.detectTimestamp inlineToolkit.hover.detectUuidV7', nameKey: 'set.detectors' },
  { elId: 'set-item-hover-year', key: 'inlineToolkit.hover.timestampYearRange', nameKey: 'set.yearRange' },
  { elId: 'set-item-hover-exclude', key: 'inlineToolkit.hover.excludeLanguages', nameKey: 'set.excludeLanguages' },
  { elId: 'set-item-fav-tz', key: 'inlineToolkit.time.favoriteTimezones', nameKey: 'set.favTz' },
  { elId: 'set-item-time-defaults', key: 'inlineToolkit.time.defaultFormat inlineToolkit.time.defaultUnit', nameKey: 'set.defaultFormat' },
  { elId: 'set-item-uuid-defaults', key: 'inlineToolkit.uuid.defaultVersion inlineToolkit.uuid.uppercase inlineToolkit.uuid.hyphens inlineToolkit.uuid.quote inlineToolkit.uuid.multiCursorUnique', nameKey: 'set.uuidDef' },
  { elId: 'set-item-pwd-defaults', key: 'inlineToolkit.password.defaultLength inlineToolkit.password.defaultCandidateCount inlineToolkit.password.excludeAmbiguous inlineToolkit.password.symbols', nameKey: 'set.pwdDef' },
] as const;
