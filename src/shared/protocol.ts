import type {
  FlatSettingKey,
  InlineToolkitSettings,
  UuidQuoteStyle,
  UuidVersion,
} from './settings.js';
import type { CronMode } from './tools/crontab.js';
import type { HashOutputFormat, ShaAlgorithm } from './tools/hash.js';
import type { JsonIndentOption, JsonOperation } from './tools/json.js';
import type { JsonDiffFilter, JsonDiffViewMode } from './tools/jsonDiff.js';
import type { JwtHmacAlgorithm } from './tools/jwt.js';
import type { QrErrorCorrection, QrSizePx } from './tools/qrcode.js';
import type { RadixBitOp, RadixBitWidth, RadixInputBaseMode, RadixTab } from './tools/radix.js';
import type {
  TimeOffsetSpec,
  TimestampCalcOp,
  TimestampCalcTab,
  TimestampDirection,
  TimestampInputUnit,
} from './tools/timestamp.js';
import type { UnicodeFormat } from './tools/unicode.js';
import type { UrlCodecScope } from './tools/urlCodec.js';
import { stripCredentialsFromUrlText } from './urlRedact.js';

export type ToolId =
  | 'timestamp'
  | 'timezone'
  | 'uuid'
  | 'password'
  | 'qrcode'
  | 'json'
  | 'base64'
  | 'url-enc'
  | 'unicode'
  | 'md5'
  | 'sha'
  | 'jwt'
  | 'crontab'
  | 'radix'
  | 'settings';
export type ViewMode = 'sidebar' | 'editor';

export type UrlToolTab = 'parse' | 'codec';
export type JwtToolTab = 'parse' | 'sign';
export type JsonToolTab = 'format' | 'diff';
export type CronPreviewCount = 5 | 10 | 20;

export interface ToolRoute {
  toolId: ToolId;
  shaAlgo?: ShaAlgorithm;
  qrMode?: 'gen' | 'read';
  urlTab?: UrlToolTab;
  jsonTab?: JsonToolTab;
  tsDir?: TimestampDirection;
  tsCalcTab?: TimestampCalcTab;
}

const DIRECT_TOOL_IDS: ReadonlySet<string> = new Set<ToolId>([
  'timestamp',
  'timezone',
  'uuid',
  'password',
  'qrcode',
  'json',
  'base64',
  'url-enc',
  'unicode',
  'md5',
  'sha',
  'jwt',
  'crontab',
  'radix',
  'settings',
]);

export function resolveToolRoute(catalogId: string): ToolRoute | null {
  if (catalogId === 'sha1' || catalogId === 'sha256' || catalogId === 'sha512') {
    return { toolId: 'sha', shaAlgo: catalogId };
  }
  if (catalogId === 'qrcode-gen') {
    return { toolId: 'qrcode', qrMode: 'gen' };
  }
  if (catalogId === 'qrcode-read') {
    return { toolId: 'qrcode', qrMode: 'read' };
  }
  if (catalogId === 'url-parse') {
    return { toolId: 'url-enc', urlTab: 'parse' };
  }
  if (catalogId === 'json-diff') {
    return { toolId: 'json', jsonTab: 'diff' };
  }
  if (catalogId === 'time-diff') {
    return { toolId: 'timestamp', tsDir: 'calc', tsCalcTab: 'diff' };
  }
  if (catalogId === 'time-calc') {
    return { toolId: 'timestamp', tsDir: 'calc', tsCalcTab: 'add' };
  }
  if (DIRECT_TOOL_IDS.has(catalogId)) {
    return { toolId: catalogId as ToolId };
  }
  return null;
}

export interface SmartDetectPayload {
  kind: 'timestamp' | 'uuid' | 'jwt' | 'crontab';
  value: string;
  source: 'selection' | 'clipboard';
}

export type PanelAction =
  | { type: 'openTimestamp'; value: string }
  | { type: 'openUuidParse'; value: string }
  | { type: 'openQrGenerate'; value: string }
  | {
      type: 'openJson';
      value: string;
      op?: JsonOperation;
      target?: 'format' | 'diffA';
      fromEditorRequest?: boolean;
    }
  | { type: 'openUrl'; value: string; tab?: UrlToolTab }
  | { type: 'openJwt'; value: string }
  | { type: 'openCrontab'; value: string; mode?: CronMode }
  | { type: 'switchTool'; toolId: ToolId };

export interface PanelDraftState {
  activeTool: ToolId;
  timestamp?: {
    direction: TimestampDirection;
    tsInput: string;
    tsUnit: TimestampInputUnit;
    targetTz: string;
    dateInput: string;
    sourceTz: string;
    calcTab?: TimestampCalcTab;
    diffStart?: string;
    diffEnd?: string;
    diffTz?: string;
    addBase?: string;
    addTz?: string;
    addOp?: TimestampCalcOp;
    addOffset?: TimeOffsetSpec;
  };
  timezone?: {
    baseZone: string;
    baseDateTime: string;
    compareIds: string[];
  };
  uuid?: {
    mode: 'gen' | 'parse';
    parseInput: string;
    count: number;
    version: UuidVersion;
    uppercase: boolean;
    hyphens: boolean;
    quote: UuidQuoteStyle;
  };
  password?: {
    length: number;
    batch: 1 | 5 | 10 | 20;
    useUpper: boolean;
    useLower: boolean;
    useNum: boolean;
    useSym: boolean;
    excludeAmbiguous: boolean;
  };
  qrcode?: {
    mode: 'gen' | 'read';
    input: string;
    ecl: QrErrorCorrection;
    size: QrSizePx;
    margin: number;
    fgColor: string;
    bgColor: string;
    readInvert: boolean;
  };
  json?: {
    tab?: JsonToolTab;
    input: string;
    op: JsonOperation;
    indent: JsonIndentOption;
    diffInputA?: string;
    diffInputB?: string;
    diffView?: JsonDiffViewMode;
    diffFilter?: JsonDiffFilter;
    diffIgnoreKeyOrder?: boolean;
    diffIgnoreArrayOrder?: boolean;
    diffLooseType?: boolean;
    diffOnlyDiff?: boolean;
    diffIgnorePaths?: string;
  };
  base64?: {
    mode: 'encode' | 'decode';
    input: string;
    urlSafe: boolean;
    noPad: boolean;
    lineMode: boolean;
  };
  urlEnc?: {
    tab: UrlToolTab;
    parseInput: string;
    mode: 'encode' | 'decode';
    input: string;
    scope: UrlCodecScope;
    plusSpace: boolean;
    rfc3986: boolean;
    lineMode: boolean;
    previewSorted: boolean;
  };
  unicode?: {
    mode: 'encode' | 'decode';
    input: string;
    format: UnicodeFormat;
    nonAsciiOnly: boolean;
    uppercase: boolean;
  };
  md5?: {
    input: string;
    format: HashOutputFormat;
    uppercase: boolean;
    hmacKey: string;
    compareInput: string;
  };
  sha?: {
    algo: ShaAlgorithm;
    input: string;
    format: HashOutputFormat;
    uppercase: boolean;
    hmacKey: string;
    compareInput: string;
  };
  jwt?: {
    tab: JwtToolTab;
    input: string;
    demoDismissed?: boolean;
    signAlg: JwtHmacAlgorithm;
    signHeader: string;
    signPayload: string;
    verifySecretB64: boolean;
    signSecretB64: boolean;
  };
  crontab?: {
    mode: CronMode;
    input: string;
    tz: string;
    count: CronPreviewCount;
  };
  radix?: {
    tab: RadixTab;
    input: string;
    inBase: RadixInputBaseMode;
    customInBase: string;
    customOutBase: string;
    upper: boolean;
    prefix: boolean;
    group: boolean;
    bitWidth: RadixBitWidth;
    bitSigned: boolean;
    bitInputA: string;
    bitOp: RadixBitOp;
    bitMaskB: string;
    bitShiftB: string;
  };
}

export type ExtensionToWebviewMessage =
  | {
      type: 'init';
      viewMode: ViewMode;
      hostLanguage: string;
      extensionVersion?: string;
      settings: InlineToolkitSettings;
      wideOpen: boolean;
      draft?: PanelDraftState;
      smartDetect?: SmartDetectPayload | null;
      action?: PanelAction | null;
    }
  | {
      type: 'settingsUpdated';
      settings: InlineToolkitSettings;
    }
  | {
      type: 'wideStateChanged';
      wideOpen: boolean;
    }
  | {
      type: 'smartDetect';
      payload: SmartDetectPayload | null;
    }
  | {
      type: 'action';
      action: PanelAction;
    }
  | {
      type: 'draftSync';
      draft: PanelDraftState;
    };

export type WebviewToExtensionMessage =
  | { type: 'ready' }
  | { type: 'copy'; text: string; silent?: boolean }
  | { type: 'insert'; text: string }
  | { type: 'insertBatch'; values: string[] }
  | { type: 'updateSetting'; key: FlatSettingKey; value: unknown }
  | { type: 'resetSettings' }
  | { type: 'openSettingsJson' }
  | { type: 'expandToWide'; draft?: PanelDraftState }
  | { type: 'collapseToSidebar'; draft?: PanelDraftState }
  | { type: 'syncDraft'; draft: PanelDraftState }
  | { type: 'dismissSmartDetect'; value: string }
  | {
      type: 'saveFile';
      defaultFileName: string;
      contentBase64: string;
      filterName: string;
      extensions: string[];
    }
  | { type: 'requestSelectionForQr' }
  | { type: 'requestEditorContentForJson'; target?: 'format' | 'diffA' }
  | { type: 'requestEditorContentForUrl'; tab: UrlToolTab }
  | { type: 'requestEditorContentForJwt' }
  | { type: 'requestEditorContentForCrontab' }
  | { type: 'openExternalUrl'; url: string };

export function applySettingsDiffToDraft(
  draft: PanelDraftState,
  prev: InlineToolkitSettings,
  next: InlineToolkitSettings
): { draft: PanelDraftState; changed: boolean } {
  let changed = false;
  const nextDraft: PanelDraftState = { ...draft };

  if (
    nextDraft.password &&
    (prev.password.defaultLength !== next.password.defaultLength ||
      prev.password.defaultCandidateCount !== next.password.defaultCandidateCount ||
      prev.password.excludeAmbiguous !== next.password.excludeAmbiguous)
  ) {
    nextDraft.password = {
      ...nextDraft.password,
      length:
        prev.password.defaultLength !== next.password.defaultLength
          ? next.password.defaultLength
          : nextDraft.password.length,
      batch:
        prev.password.defaultCandidateCount !== next.password.defaultCandidateCount
          ? next.password.defaultCandidateCount
          : nextDraft.password.batch,
      excludeAmbiguous:
        prev.password.excludeAmbiguous !== next.password.excludeAmbiguous
          ? next.password.excludeAmbiguous
          : nextDraft.password.excludeAmbiguous,
    };
    changed = true;
  }

  if (
    nextDraft.uuid &&
    (prev.uuid.defaultVersion !== next.uuid.defaultVersion ||
      prev.uuid.uppercase !== next.uuid.uppercase ||
      prev.uuid.hyphens !== next.uuid.hyphens ||
      prev.uuid.quote !== next.uuid.quote)
  ) {
    nextDraft.uuid = {
      ...nextDraft.uuid,
      version:
        prev.uuid.defaultVersion !== next.uuid.defaultVersion
          ? next.uuid.defaultVersion
          : nextDraft.uuid.version,
      uppercase:
        prev.uuid.uppercase !== next.uuid.uppercase
          ? next.uuid.uppercase
          : nextDraft.uuid.uppercase,
      hyphens:
        prev.uuid.hyphens !== next.uuid.hyphens ? next.uuid.hyphens : nextDraft.uuid.hyphens,
      quote: prev.uuid.quote !== next.uuid.quote ? next.uuid.quote : nextDraft.uuid.quote,
    };
    changed = true;
  }

  return { draft: changed ? nextDraft : draft, changed };
}

export const MAX_PERSISTED_TEXT_LENGTH = 32_768;
export const MAX_SESSION_TEXT_LENGTH = 512_000;

export function normalizeHexColor(hex: unknown, fallback = '#000000'): string {
  if (typeof hex !== 'string') {
    return fallback;
  }
  const trimmed = hex.trim();
  const shortMatch = /^#?([0-9a-fA-F]{3})$/.exec(trimmed);
  if (shortMatch) {
    const [r, g, b] = shortMatch[1]!.toLowerCase().split('');
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  const fullMatch = /^#?([0-9a-fA-F]{6})$/.exec(trimmed);
  if (fullMatch) {
    return `#${fullMatch[1]!.toLowerCase()}`;
  }
  return fallback;
}

export function isValidHttpUrl(candidate: string): boolean {
  if (!/^https?:\/\/\S+$/i.test(candidate)) {
    return false;
  }
  try {
    const parsed = new URL(candidate);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function capText(value: unknown, limit: number): string {
  if (typeof value !== 'string') return '';
  return value.length > limit ? '' : value;
}

function capPersistedText(value: unknown): string {
  return capText(value, MAX_PERSISTED_TEXT_LENGTH);
}

function capSessionText(value: unknown): string {
  return capText(value, MAX_SESSION_TEXT_LENGTH);
}

/**
 * Removes sensitive secrets (such as plaintext HMAC keys) from a draft while
 * preserving in-memory free-text buffers for active view-to-view handoff.
 */
export function stripSecretsFromDraft(draft: PanelDraftState): PanelDraftState {
  const safe: PanelDraftState = { ...draft };
  if (safe.md5) {
    safe.md5 = {
      ...safe.md5,
      hmacKey: '',
    };
  }
  if (safe.sha) {
    safe.sha = {
      ...safe.sha,
      hmacKey: '',
    };
  }
  if (safe.jwt) {
    const {
      verifySecret: _vs,
      signSecret: _ss,
      ...cleanJwt
    } = safe.jwt as NonNullable<PanelDraftState['jwt']> & {
      verifySecret?: unknown;
      signSecret?: unknown;
    };
    safe.jwt = cleanJwt;
  }
  return safe;
}

/**
 * Sanitizes draft state kept in Extension Host RAM for the active window session:
 * strips all HMAC/JWT secrets, normalizes QR colors, and caps individual buffers at 512 KB,
 * while preserving active working JWT tokens, URL edits, and 32KB..512KB buffers across
 * sidebar/tab hide-and-show reloads. Never written to disk.
 */
export function sanitizeDraftForSession(draft: PanelDraftState): PanelDraftState {
  const safe: PanelDraftState = stripSecretsFromDraft(draft);
  if (safe.timestamp) {
    safe.timestamp = {
      ...safe.timestamp,
      tsInput: capSessionText(safe.timestamp.tsInput),
      dateInput: capSessionText(safe.timestamp.dateInput),
      ...(typeof safe.timestamp.diffStart === 'string'
        ? { diffStart: capSessionText(safe.timestamp.diffStart) }
        : {}),
      ...(typeof safe.timestamp.diffEnd === 'string'
        ? { diffEnd: capSessionText(safe.timestamp.diffEnd) }
        : {}),
      ...(typeof safe.timestamp.addBase === 'string'
        ? { addBase: capSessionText(safe.timestamp.addBase) }
        : {}),
    };
  }
  if (safe.uuid) {
    safe.uuid = {
      ...safe.uuid,
      parseInput: capSessionText(safe.uuid.parseInput),
    };
  }
  if (safe.qrcode) {
    safe.qrcode = {
      ...safe.qrcode,
      input: capSessionText(safe.qrcode.input),
      fgColor: normalizeHexColor(safe.qrcode.fgColor, '#000000'),
      bgColor: normalizeHexColor(safe.qrcode.bgColor, '#ffffff'),
    };
  }
  if (safe.json) {
    safe.json = {
      ...safe.json,
      input: capSessionText(safe.json.input),
      ...(typeof safe.json.diffInputA === 'string'
        ? { diffInputA: capSessionText(safe.json.diffInputA) }
        : {}),
      ...(typeof safe.json.diffInputB === 'string'
        ? { diffInputB: capSessionText(safe.json.diffInputB) }
        : {}),
      ...(typeof safe.json.diffIgnorePaths === 'string'
        ? { diffIgnorePaths: capSessionText(safe.json.diffIgnorePaths) }
        : {}),
    };
  }
  if (safe.base64) {
    safe.base64 = {
      ...safe.base64,
      input: capSessionText(safe.base64.input),
    };
  }
  if (safe.urlEnc) {
    safe.urlEnc = {
      ...safe.urlEnc,
      input: typeof safe.urlEnc.input === 'string' ? capSessionText(safe.urlEnc.input) : safe.urlEnc.input,
      ...(typeof safe.urlEnc.parseInput === 'string'
        ? { parseInput: capSessionText(safe.urlEnc.parseInput) }
        : {}),
    };
  }
  if (safe.unicode) {
    safe.unicode = {
      ...safe.unicode,
      input: capSessionText(safe.unicode.input),
    };
  }
  if (safe.md5) {
    safe.md5 = {
      ...safe.md5,
      input: capSessionText(safe.md5.input),
      compareInput: capSessionText(safe.md5.compareInput),
    };
  }
  if (safe.sha) {
    safe.sha = {
      ...safe.sha,
      input: capSessionText(safe.sha.input),
      compareInput: capSessionText(safe.sha.compareInput),
    };
  }
  if (safe.jwt) {
    safe.jwt = {
      ...safe.jwt,
      input: capSessionText(safe.jwt.input),
      signHeader: capSessionText(safe.jwt.signHeader),
      signPayload: capSessionText(safe.jwt.signPayload),
    };
  }
  if (safe.crontab) {
    safe.crontab = {
      ...safe.crontab,
      input: capSessionText(safe.crontab.input),
    };
  }
  if (safe.radix) {
    safe.radix = {
      ...safe.radix,
      input: capSessionText(safe.radix.input),
      customInBase: capSessionText(safe.radix.customInBase),
      customOutBase: capSessionText(safe.radix.customOutBase),
      bitInputA: capSessionText(safe.radix.bitInputA),
      bitMaskB: capSessionText(safe.radix.bitMaskB),
      bitShiftB: capSessionText(safe.radix.bitShiftB),
    };
  }
  return safe;
}

/**
 * Removes sensitive secrets (such as HMAC keys) and drops oversized free-text buffers
 * before writing draft state to Webview state or VS Code globalState on disk.
 */
export function sanitizeDraftForPersistence(draft: PanelDraftState): PanelDraftState {
  const safe: PanelDraftState = stripSecretsFromDraft(draft);
  if (safe.timestamp) {
    safe.timestamp = {
      ...safe.timestamp,
      tsInput: capPersistedText(safe.timestamp.tsInput),
      dateInput: capPersistedText(safe.timestamp.dateInput),
      ...(typeof safe.timestamp.diffStart === 'string'
        ? { diffStart: capPersistedText(safe.timestamp.diffStart) }
        : {}),
      ...(typeof safe.timestamp.diffEnd === 'string'
        ? { diffEnd: capPersistedText(safe.timestamp.diffEnd) }
        : {}),
      ...(typeof safe.timestamp.addBase === 'string'
        ? { addBase: capPersistedText(safe.timestamp.addBase) }
        : {}),
    };
  }
  if (safe.uuid) {
    safe.uuid = {
      ...safe.uuid,
      parseInput: capPersistedText(safe.uuid.parseInput),
    };
  }
  if (safe.qrcode) {
    safe.qrcode = {
      ...safe.qrcode,
      input: capPersistedText(safe.qrcode.input),
      fgColor: normalizeHexColor(safe.qrcode.fgColor, '#000000'),
      bgColor: normalizeHexColor(safe.qrcode.bgColor, '#ffffff'),
    };
  }
  if (safe.json) {
    safe.json = {
      ...safe.json,
      input: capPersistedText(safe.json.input),
      ...(typeof safe.json.diffInputA === 'string'
        ? { diffInputA: capPersistedText(safe.json.diffInputA) }
        : {}),
      ...(typeof safe.json.diffInputB === 'string'
        ? { diffInputB: capPersistedText(safe.json.diffInputB) }
        : {}),
      ...(typeof safe.json.diffIgnorePaths === 'string'
        ? { diffIgnorePaths: capPersistedText(safe.json.diffIgnorePaths) }
        : {}),
    };
  }
  if (safe.base64) {
    safe.base64 = {
      ...safe.base64,
      input: capPersistedText(safe.base64.input),
    };
  }
  if (safe.urlEnc) {
    safe.urlEnc = {
      ...safe.urlEnc,
      input:
        typeof safe.urlEnc.input === 'string'
          ? capPersistedText(stripCredentialsFromUrlText(safe.urlEnc.input))
          : safe.urlEnc.input,
      ...(typeof safe.urlEnc.parseInput === 'string'
        ? { parseInput: capPersistedText(stripCredentialsFromUrlText(safe.urlEnc.parseInput)) }
        : {}),
    };
  }
  if (safe.unicode) {
    safe.unicode = {
      ...safe.unicode,
      input: capPersistedText(safe.unicode.input),
    };
  }
  if (safe.md5) {
    safe.md5 = {
      ...safe.md5,
      input: capPersistedText(safe.md5.input),
      compareInput: capPersistedText(safe.md5.compareInput),
    };
  }
  if (safe.sha) {
    safe.sha = {
      ...safe.sha,
      input: capPersistedText(safe.sha.input),
      compareInput: capPersistedText(safe.sha.compareInput),
    };
  }
  if (safe.jwt) {
    const { demoDismissed: _dd, ...persistedJwt } = safe.jwt;
    safe.jwt = {
      ...persistedJwt,
      // Never persist real JWT Bearer tokens to disk (globalState / webview.setState)
      input: '',
      signHeader: capPersistedText(persistedJwt.signHeader),
      signPayload: capPersistedText(persistedJwt.signPayload),
    };
  }
  if (safe.crontab) {
    safe.crontab = {
      ...safe.crontab,
      input: capPersistedText(safe.crontab.input),
    };
  }
  if (safe.radix) {
    safe.radix = {
      ...safe.radix,
      input: capPersistedText(safe.radix.input),
      customInBase: capPersistedText(safe.radix.customInBase),
      customOutBase: capPersistedText(safe.radix.customOutBase),
      bitInputA: capPersistedText(safe.radix.bitInputA),
      bitMaskB: capPersistedText(safe.radix.bitMaskB),
      bitShiftB: capPersistedText(safe.radix.bitShiftB),
    };
  }
  return safe;
}

/**
 * Strips reactive wrappers (such as Svelte 5 $state Proxy objects) so payloads
 * passed to Webview postMessage/setState always survive Structured Clone.
 */
export function cloneForPostMessage<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
