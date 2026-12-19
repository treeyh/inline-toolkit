import { beforeEach, describe, expect, it, vi } from 'vitest';

const globalStore = new Map<string, unknown>();
const workspaceStore = new Map<string, unknown>();
const updateCalls: Array<{ key: string; value: unknown; target: number }> = [];

vi.mock('vscode', () => ({
  ConfigurationTarget: {
    Global: 1,
    Workspace: 2,
    WorkspaceFolder: 3,
  },
  workspace: {
    getConfiguration: vi.fn(() => ({
      get: (key: string, fallback?: unknown) => {
        if (workspaceStore.has(key)) return workspaceStore.get(key);
        if (globalStore.has(key)) return globalStore.get(key);
        return fallback;
      },
      inspect: (key: string) => ({
        globalValue: globalStore.get(key),
        workspaceValue: workspaceStore.get(key),
      }),
      update: vi.fn(async (key: string, value: unknown, target: number) => {
        updateCalls.push({ key, value, target });
        const store = target === 2 ? workspaceStore : globalStore;
        if (value === undefined) {
          store.delete(key);
        } else {
          store.set(key, value);
        }
      }),
    })),
  },
}));

import { getSettings, resetAllSettings, updateFlatSetting } from '../../src/config.js';

describe('config reading, deduplication, and scoped updates', () => {
  beforeEach(() => {
    globalStore.clear();
    workspaceStore.clear();
    updateCalls.length = 0;
  });

  it('defaults uuid.defaultVersion to v4 when unset', () => {
    expect(getSettings().uuid.defaultVersion).toBe('v4');
    globalStore.set('uuid.defaultVersion', 'v7');
    expect(getSettings().uuid.defaultVersion).toBe('v7');
  });

  it('trims and deduplicates favoriteTimezones while filtering invalid IANA zones', () => {
    globalStore.set('time.favoriteTimezones', [
      'UTC',
      ' Asia/Tokyo ',
      'UTC',
      'Invalid/Zone',
      'Asia/Tokyo',
    ]);

    const settings = getSettings();
    expect(settings.time.favoriteTimezones).toEqual(['UTC', 'Asia/Tokyo']);
  });

  it('writes to Workspace target when a workspace override exists, and Global otherwise', async () => {
    workspaceStore.set('hover.enabled', false);

    await updateFlatSetting('hover.enabled', true);
    expect(workspaceStore.get('hover.enabled')).toBe(true);
    expect(getSettings().hover.enabled).toBe(true);
    expect(updateCalls[0]?.target).toBe(2);

    await updateFlatSetting('ui.showCopyToast', false);
    expect(globalStore.get('ui.showCopyToast')).toBe(false);
    expect(updateCalls[1]?.target).toBe(1);
  });

  it('clears both Workspace and Global overrides when resetting all settings', async () => {
    workspaceStore.set('hover.enabled', false);
    globalStore.set('ui.language', 'ja');

    await resetAllSettings();

    expect(workspaceStore.has('hover.enabled')).toBe(false);
    expect(globalStore.has('ui.language')).toBe(false);
    expect(getSettings().hover.enabled).toBe(true);
    expect(getSettings().ui.language).toBe('auto');
  });

  it('defaults hover.detectJwt and hover.detectCrontab to true and respects config overrides', async () => {
    expect(getSettings().hover.detectJwt).toBe(true);
    expect(getSettings().hover.detectCrontab).toBe(true);

    await updateFlatSetting('hover.detectJwt', false);
    await updateFlatSetting('hover.detectCrontab', false);
    expect(getSettings().hover.detectJwt).toBe(false);
    expect(getSettings().hover.detectCrontab).toBe(false);

    await resetAllSettings();
    expect(getSettings().hover.detectJwt).toBe(true);
    expect(getSettings().hover.detectCrontab).toBe(true);
  });

  it('defaults hover.excludeLanguages to empty array so plaintext/untitled and markdown work out of the box', async () => {
    expect(getSettings().hover.excludeLanguages).toEqual([]);

    await updateFlatSetting('hover.excludeLanguages', ['markdown']);
    expect(getSettings().hover.excludeLanguages).toEqual(['markdown']);

    await resetAllSettings();
    expect(getSettings().hover.excludeLanguages).toEqual([]);
  });
});
