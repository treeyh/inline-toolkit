import * as vscode from 'vscode';
import {
  createDefaultSettings,
  FLAT_SETTING_KEYS,
  normalizeCandidateCount,
  normalizeLanguageSetting,
  normalizePasswordLength,
  normalizeYearRange,
  type FlatSettingKey,
  type InlineToolkitSettings,
  type PanelLocation,
  type SmartDetectMode,
  type TimestampQuickUnit,
  type UuidQuoteStyle,
  type UuidVersion,
} from './shared/settings.js';
import { isValidIanaTimezone } from './shared/tools/timezone.js';

const SECTION = 'inlineToolkit';

function readStringArray(value: unknown, fallback: string[]): string[] {
  if (!Array.isArray(value)) {
    return [...fallback];
  }
  return value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

export function getSettings(): InlineToolkitSettings {
  const cfg = vscode.workspace.getConfiguration(SECTION);
  const defaults = createDefaultSettings();

  const panelLoc = cfg.get<string>('panel.defaultLocation');
  const defaultLocation: PanelLocation = panelLoc === 'editor' ? 'editor' : 'sidebar';

  const smartMode = cfg.get<string>('smartDetect.mode');
  const mode: SmartDetectMode =
    smartMode === 'auto' || smartMode === 'off' || smartMode === 'banner'
      ? smartMode
      : defaults.smartDetect.mode;

  const unitRaw = cfg.get<string>('time.defaultUnit');
  const defaultUnit: TimestampQuickUnit = unitRaw === 's' ? 's' : 'ms';

  const uuidVerRaw = cfg.get<string>('uuid.defaultVersion');
  const defaultVersion: UuidVersion = uuidVerRaw === 'v7' ? 'v7' : 'v4';

  const quoteRaw = cfg.get<string>('uuid.quote');
  const quote: UuidQuoteStyle =
    quoteRaw === 'single' || quoteRaw === 'double' || quoteRaw === 'none'
      ? quoteRaw
      : defaults.uuid.quote;

  return {
    ui: {
      language: normalizeLanguageSetting(cfg.get('ui.language')),
      showCopyToast: Boolean(cfg.get('ui.showCopyToast', defaults.ui.showCopyToast)),
    },
    panel: {
      defaultLocation,
    },
    smartDetect: {
      mode,
      readClipboard: Boolean(
        cfg.get('smartDetect.readClipboard', defaults.smartDetect.readClipboard)
      ),
    },
    hover: {
      enabled: Boolean(cfg.get('hover.enabled', defaults.hover.enabled)),
      detectTimestamp: Boolean(cfg.get('hover.detectTimestamp', defaults.hover.detectTimestamp)),
      detectUuidV7: Boolean(cfg.get('hover.detectUuidV7', defaults.hover.detectUuidV7)),
      detectJwt: Boolean(cfg.get('hover.detectJwt', defaults.hover.detectJwt)),
      detectCrontab: Boolean(cfg.get('hover.detectCrontab', defaults.hover.detectCrontab)),
      timestampYearRange: normalizeYearRange(cfg.get('hover.timestampYearRange')),
      excludeLanguages: readStringArray(
        cfg.get('hover.excludeLanguages'),
        defaults.hover.excludeLanguages
      ),
    },
    time: {
      favoriteTimezones: Array.from(
        new Set(
          readStringArray(
            cfg.get('time.favoriteTimezones'),
            defaults.time.favoriteTimezones
          ).filter(isValidIanaTimezone)
        )
      ),
      defaultFormat:
        typeof cfg.get('time.defaultFormat') === 'string' &&
        (cfg.get<string>('time.defaultFormat') ?? '').trim().length > 0
          ? cfg.get<string>('time.defaultFormat')!
          : defaults.time.defaultFormat,
      defaultUnit,
    },
    uuid: {
      defaultVersion,
      uppercase: Boolean(cfg.get('uuid.uppercase', defaults.uuid.uppercase)),
      hyphens: Boolean(cfg.get('uuid.hyphens', defaults.uuid.hyphens)),
      quote,
      multiCursorUnique: Boolean(
        cfg.get('uuid.multiCursorUnique', defaults.uuid.multiCursorUnique)
      ),
    },
    password: {
      defaultLength: normalizePasswordLength(cfg.get('password.defaultLength')),
      defaultCandidateCount: normalizeCandidateCount(cfg.get('password.defaultCandidateCount')),
      excludeAmbiguous: Boolean(
        cfg.get('password.excludeAmbiguous', defaults.password.excludeAmbiguous)
      ),
      symbols:
        typeof cfg.get('password.symbols') === 'string'
          ? cfg.get<string>('password.symbols')!
          : defaults.password.symbols,
    },
  };
}

export async function updateFlatSetting(key: FlatSettingKey, value: unknown): Promise<void> {
  const cfg = vscode.workspace.getConfiguration(SECTION);
  const inspected = cfg.inspect(key);
  const target =
    inspected?.workspaceValue !== undefined
      ? vscode.ConfigurationTarget.Workspace
      : vscode.ConfigurationTarget.Global;
  await cfg.update(key, value, target);
}

export async function resetAllSettings(): Promise<void> {
  const cfg = vscode.workspace.getConfiguration(SECTION);
  for (const key of FLAT_SETTING_KEYS) {
    const inspected = cfg.inspect(key);
    if (inspected?.workspaceValue !== undefined) {
      await cfg.update(key, undefined, vscode.ConfigurationTarget.Workspace);
    }
    if (inspected?.globalValue !== undefined || inspected === undefined) {
      await cfg.update(key, undefined, vscode.ConfigurationTarget.Global);
    }
  }
}
