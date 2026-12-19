import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { VISIBLE_TOOL_CATEGORIES, VISIBLE_TOOL_COUNT } from '../../src/shared/catalog.js';
import { SUPPORTED_LOCALES } from '../../src/shared/locales.js';
import { resolveToolRoute } from '../../src/shared/protocol.js';

const LOCALES_DIR = resolve(__dirname, '../../webview-ui/src/locales');

describe('catalog, routing, and 9-locale parity for newly added tools', () => {
  it('exposes time-diff, time-calc, qrcode, json, json-diff, base64, url-enc, url-parse, jwt, unicode, md5, sha1/256/512, radix, and crontab as available MVP tools', () => {
    const visibleIds = VISIBLE_TOOL_CATEGORIES.flatMap((c) => c.items.map((i) => i.id));
    for (const expectedId of [
      'timestamp',
      'timezone',
      'time-diff',
      'time-calc',
      'qrcode-gen',
      'qrcode-read',
      'json',
      'json-diff',
      'base64',
      'url-enc',
      'url-parse',
      'jwt',
      'unicode',
      'md5',
      'sha1',
      'sha256',
      'sha512',
      'radix',
      'crontab',
    ]) {
      expect(visibleIds).toContain(expectedId);
    }
    expect(VISIBLE_TOOL_COUNT).toBe(visibleIds.length);
  });

  it('routes time-diff, time-calc, qrcode, json-diff, url, sha, jwt, radix, and crontab catalog IDs into their panels', () => {
    expect(resolveToolRoute('timestamp')).toEqual({ toolId: 'timestamp' });
    expect(resolveToolRoute('time-diff')).toEqual({
      toolId: 'timestamp',
      tsDir: 'calc',
      tsCalcTab: 'diff',
    });
    expect(resolveToolRoute('time-calc')).toEqual({
      toolId: 'timestamp',
      tsDir: 'calc',
      tsCalcTab: 'add',
    });
    expect(resolveToolRoute('qrcode')).toEqual({ toolId: 'qrcode' });
    expect(resolveToolRoute('qrcode-gen')).toEqual({ toolId: 'qrcode', qrMode: 'gen' });
    expect(resolveToolRoute('qrcode-read')).toEqual({ toolId: 'qrcode', qrMode: 'read' });
    expect(resolveToolRoute('sha')).toEqual({ toolId: 'sha' });
    expect(resolveToolRoute('sha1')).toEqual({ toolId: 'sha', shaAlgo: 'sha1' });
    expect(resolveToolRoute('sha256')).toEqual({ toolId: 'sha', shaAlgo: 'sha256' });
    expect(resolveToolRoute('sha512')).toEqual({ toolId: 'sha', shaAlgo: 'sha512' });
    expect(resolveToolRoute('md5')).toEqual({ toolId: 'md5' });
    expect(resolveToolRoute('json')).toEqual({ toolId: 'json' });
    expect(resolveToolRoute('json-diff')).toEqual({ toolId: 'json', jsonTab: 'diff' });
    expect(resolveToolRoute('base64')).toEqual({ toolId: 'base64' });
    expect(resolveToolRoute('url-enc')).toEqual({ toolId: 'url-enc' });
    expect(resolveToolRoute('url-parse')).toEqual({ toolId: 'url-enc', urlTab: 'parse' });
    expect(resolveToolRoute('jwt')).toEqual({ toolId: 'jwt' });
    expect(resolveToolRoute('radix')).toEqual({ toolId: 'radix' });
    expect(resolveToolRoute('crontab')).toEqual({ toolId: 'crontab' });
    expect(resolveToolRoute('unicode')).toEqual({ toolId: 'unicode' });
    expect(resolveToolRoute('unknown-tool')).toBeNull();
  });

  it('keeps identical webview i18n key sets across all 9 supported locales', () => {
    const enDict = JSON.parse(readFileSync(resolve(LOCALES_DIR, 'en.json'), 'utf8')) as Record<
      string,
      string
    >;
    const enKeys = Object.keys(enDict).sort();

    for (const loc of SUPPORTED_LOCALES) {
      const dict = JSON.parse(readFileSync(resolve(LOCALES_DIR, `${loc}.json`), 'utf8')) as Record<
        string,
        string
      >;
      expect(Object.keys(dict).sort()).toEqual(enKeys);
    }
  });
});
