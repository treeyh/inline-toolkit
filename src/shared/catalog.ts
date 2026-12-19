export interface CatalogToolItem {
  id: string;
  mvp: boolean;
  aliases?: string;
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
      {
        id: 'time-diff',
        mvp: true,
        aliases: 'diff duration elapsed interval 时间差 间隔 差值 相差 日期差',
      },
      {
        id: 'time-calc',
        mvp: true,
        aliases: 'calc add subtract ttl expire offset 时间计算 加减 过期 偏移',
      },
      { id: 'time-info', mvp: false },
    ],
  },
  {
    key: 'cat.gen',
    items: [
      { id: 'uuid', mvp: true },
      { id: 'password', mvp: true },
      { id: 'rand-str', mvp: false },
      { id: 'barcode', mvp: false },
      {
        id: 'qrcode-gen',
        mvp: true,
        aliases: 'qr qrcode generate 二维码 二維碼 生成 產生 QRコード',
      },
      {
        id: 'qrcode-read',
        mvp: true,
        aliases: 'qr qrcode scan decode read 二维码 二維碼 扫码 掃碼 识别 識別 読取 읽기',
      },
    ],
  },
  {
    key: 'cat.codec',
    items: [
      {
        id: 'json',
        mvp: true,
        aliases: 'json format prettify minify escape unescape sort validate 格式化 压缩 转义 去转义 排序 校验',
      },
      {
        id: 'json-diff',
        mvp: true,
        aliases: 'json diff compare patch semantic rfc6902 对比 差异 语义 补丁',
      },
      { id: 'base64', mvp: true, aliases: 'b64 base64url encode decode 编码 解码 編碼 解碼' },
      {
        id: 'url-enc',
        mvp: true,
        aliases: 'url uri encodeuricomponent decodeuricomponent percent query 编码 解码',
      },
      {
        id: 'jwt',
        mvp: true,
        aliases:
          'jwt jws token bearer hs256 hs384 hs512 rs256 es256 claim exp iat header payload signature 令牌 鉴权 验签',
      },
      {
        id: 'unicode',
        mvp: true,
        aliases: 'utf8 utf16 codepoint escape emoji \\u 码点 碼位 编码 解码',
      },
      { id: 'html-entity', mvp: false },
      { id: 'ascii', mvp: false },
    ],
  },
  {
    key: 'cat.hash',
    items: [
      { id: 'md5', mvp: true, aliases: 'hash digest hmac checksum 16 32 摘要 哈希 雜湊 ハッシュ 해시' },
      { id: 'sha1', mvp: true, aliases: 'sha sha-1 hash digest hmac checksum 摘要 哈希 雜湊 ハッシュ 해시' },
      { id: 'sha256', mvp: true, aliases: 'sha sha-256 sha2 hash digest hmac checksum 摘要 哈希 雜湊 ハッシュ 해시' },
      { id: 'sha512', mvp: true, aliases: 'sha sha-512 sha2 hash digest hmac checksum 摘要 哈希 雜湊 ハッシュ 해시' },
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
    items: [
      {
        id: 'url-parse',
        mvp: true,
        aliases: 'url parse query params host origin path hash spa builder 解析 参数 路径 构建 パース 파싱',
      },
    ],
  },
  {
    key: 'cat.math',
    items: [
      {
        id: 'radix',
        mvp: true,
        aliases:
          'radix base hex bin oct dec binary octal decimal hexadecimal bigint bitwise bitmask chmod shift xor and or 进制 進制 位运算 位元 二进制 八进制 十六进制 补码 权限 2进制 16进制',
      },
      { id: 'trig', mvp: false },
      { id: 'perm', mvp: false },
      { id: 'rand-num', mvp: false },
      { id: 'prime', mvp: false },
    ],
  },
  {
    key: 'cat.other',
    items: [
      {
        id: 'crontab',
        mvp: true,
        aliases:
          'cron crontab schedule job timer quartz spring k8s 定时任务 周期 计划任务 表达式 スケジュール 크론',
      },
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
  {
    elId: 'set-item-hover-detectors',
    key: 'inlineToolkit.hover.detectTimestamp inlineToolkit.hover.detectUuidV7 inlineToolkit.hover.detectJwt inlineToolkit.hover.detectCrontab',
    nameKey: 'set.detectors',
  },
  { elId: 'set-item-hover-year', key: 'inlineToolkit.hover.timestampYearRange', nameKey: 'set.yearRange' },
  { elId: 'set-item-hover-exclude', key: 'inlineToolkit.hover.excludeLanguages', nameKey: 'set.excludeLanguages' },
  { elId: 'set-item-fav-tz', key: 'inlineToolkit.time.favoriteTimezones', nameKey: 'set.favTz' },
  { elId: 'set-item-time-defaults', key: 'inlineToolkit.time.defaultFormat inlineToolkit.time.defaultUnit', nameKey: 'set.defaultFormat' },
  { elId: 'set-item-uuid-defaults', key: 'inlineToolkit.uuid.defaultVersion inlineToolkit.uuid.uppercase inlineToolkit.uuid.hyphens inlineToolkit.uuid.quote inlineToolkit.uuid.multiCursorUnique', nameKey: 'set.uuidDef' },
  { elId: 'set-item-pwd-defaults', key: 'inlineToolkit.password.defaultLength inlineToolkit.password.defaultCandidateCount inlineToolkit.password.excludeAmbiguous inlineToolkit.password.symbols', nameKey: 'set.pwdDef' },
] as const;
