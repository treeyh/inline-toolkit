import type {
  FlatSettingKey,
  InlineToolkitSettings,
  UuidQuoteStyle,
  UuidVersion,
} from './settings.js';
import type { TimestampInputUnit } from './tools/timestamp.js';

export type ToolId = 'timestamp' | 'timezone' | 'uuid' | 'password' | 'settings';
export type ViewMode = 'sidebar' | 'editor';

export interface SmartDetectPayload {
  kind: 'timestamp' | 'uuid';
  value: string;
  source: 'selection' | 'clipboard';
}

export type PanelAction =
  | { type: 'openTimestamp'; value: string }
  | { type: 'openUuidParse'; value: string }
  | { type: 'switchTool'; toolId: ToolId };

export interface PanelDraftState {
  activeTool: ToolId;
  timestamp?: {
    direction: 'toDate' | 'toTs';
    tsInput: string;
    tsUnit: TimestampInputUnit;
    targetTz: string;
    dateInput: string;
    sourceTz: string;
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
  | { type: 'copy'; text: string }
  | { type: 'insert'; text: string }
  | { type: 'insertBatch'; values: string[] }
  | { type: 'updateSetting'; key: FlatSettingKey; value: unknown }
  | { type: 'resetSettings' }
  | { type: 'openSettingsJson' }
  | { type: 'expandToWide'; draft?: PanelDraftState }
  | { type: 'collapseToSidebar'; draft?: PanelDraftState }
  | { type: 'syncDraft'; draft: PanelDraftState }
  | { type: 'dismissSmartDetect'; value: string };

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

/**
 * Strips reactive wrappers (such as Svelte 5 $state Proxy objects) so payloads
 * passed to Webview postMessage/setState always survive Structured Clone.
 */
export function cloneForPostMessage<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
