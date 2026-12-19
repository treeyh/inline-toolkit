import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { JSON_COMMAND_IDS } from '../../src/jsonCommands.js';
import {
  ALL_TOOL_CATEGORIES,
  SETTINGS_SEARCH_INDEX,
  VISIBLE_TOOL_CATEGORIES,
  VISIBLE_TOOL_COUNT,
} from '../../src/shared/catalog.js';
import { SUPPORTED_LOCALES } from '../../src/shared/locales.js';
import { FLAT_SETTING_KEYS } from '../../src/shared/settings.js';

const ROOT = path.resolve(__dirname, '../..');

function readJson(relPath: string): Record<string, unknown> {
  return JSON.parse(fs.readFileSync(path.join(ROOT, relPath), 'utf8')) as Record<string, unknown>;
}

describe('manifest, configuration, and 9-language i18n consistency', () => {
  it('keeps package.json configuration properties in 1:1 sync with FLAT_SETTING_KEYS', () => {
    const pkg = readJson('package.json') as {
      contributes: { configuration: { properties: Record<string, unknown> } };
      activationEvents: string[];
    };

    // Never use "*" activation event
    expect(pkg.activationEvents).not.toContain('*');

    const manifestKeys = Object.keys(pkg.contributes.configuration.properties)
      .map((k) => k.replace(/^inlineToolkit\./, ''))
      .sort();
    const sharedKeys = [...FLAT_SETTING_KEYS].sort();

    expect(manifestKeys).toEqual(sharedKeys);

    // Configuration `order` properties must be unique and contiguous 1..N
    const orders = Object.values(pkg.contributes.configuration.properties)
      .map((prop) => (prop as { order?: number }).order)
      .sort((a, b) => (a ?? 0) - (b ?? 0));
    expect(orders).toEqual(Array.from({ length: manifestKeys.length }, (_, i) => i + 1));

    const langProp = pkg.contributes.configuration.properties['inlineToolkit.ui.language'] as {
      enum?: string[];
    };
    expect(langProp.enum).toEqual(['auto', ...SUPPORTED_LOCALES]);

    const settingsSvelte = fs.readFileSync(
      path.join(ROOT, 'webview-ui/src/tools/SettingsView.svelte'),
      'utf8'
    );
    const langSelectMatch = settingsSvelte.match(
      /id="set-item-language"[\s\S]*?<select[\s\S]*?<\/select>/
    );
    expect(langSelectMatch).not.toBeNull();
    const uiOptions = Array.from(
      langSelectMatch![0].matchAll(/<option value="([^"]+)">/g),
      (m) => m[1]!
    );
    expect(uiOptions).toEqual(['auto', ...SUPPORTED_LOCALES]);
  });

  it('defines every %nls% placeholder from package.json in all 9 package.nls*.json files', () => {
    const pkgRaw = fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8');
    const placeholders = Array.from(new Set([...pkgRaw.matchAll(/%([a-zA-Z0-9._-]+)%/g)].map((m) => m[1]!))).sort();

    const enNls = readJson('package.nls.json');
    const enKeys = Object.keys(enNls).sort();

    for (const p of placeholders) {
      expect(enNls).toHaveProperty(p);
    }

    for (const loc of SUPPORTED_LOCALES) {
      const file = loc === 'en' ? 'package.nls.json' : `package.nls.${loc}.json`;
      const dict = readJson(file);
      expect(Object.keys(dict).sort()).toEqual(enKeys);
    }
  });

  it('keeps all 9 l10n Extension Host bundles key-aligned', () => {
    const enKeys = Object.keys(readJson('l10n/bundle.l10n.json')).sort();
    for (const loc of SUPPORTED_LOCALES) {
      const file = loc === 'en' ? 'l10n/bundle.l10n.json' : `l10n/bundle.l10n.${loc}.json`;
      const dict = readJson(file);
      expect(Object.keys(dict).sort()).toEqual(enKeys);
    }
  });

  it('keeps all 9 Webview locale JSONs key-aligned and covering all 38 tools & settings', () => {
    const enDict = readJson('webview-ui/src/locales/en.json');
    const enKeys = Object.keys(enDict).sort();

    for (const loc of SUPPORTED_LOCALES) {
      const dict = readJson(`webview-ui/src/locales/${loc}.json`);
      expect(Object.keys(dict).sort()).toEqual(enKeys);
    }

    let totalTools = 0;
    let mvpCount = 0;
    for (const cat of ALL_TOOL_CATEGORIES) {
      expect(enDict).toHaveProperty(cat.key);
      for (const item of cat.items) {
        totalTools += 1;
        if (item.mvp) mvpCount += 1;
        expect(enDict).toHaveProperty(`tool.${item.id}`);
      }
    }
    expect(ALL_TOOL_CATEGORIES).toHaveLength(8);
    expect(mvpCount).toBe(21);
    expect(totalTools).toBe(38);

    for (const entry of SETTINGS_SEARCH_INDEX) {
      expect(enDict).toHaveProperty(entry.nameKey);
    }
  });

  it('hides planned (non-MVP) tools and empty categories in VISIBLE_TOOL_CATEGORIES', () => {
    expect(VISIBLE_TOOL_CATEGORIES.length).toBe(7);
    expect(VISIBLE_TOOL_COUNT).toBe(21);
    for (const cat of VISIBLE_TOOL_CATEGORIES) {
      expect(cat.items.length).toBeGreaterThan(0);
      expect(cat.items.every((item) => item.mvp)).toBe(true);
    }
    const visibleIds = VISIBLE_TOOL_CATEGORIES.flatMap((cat) => cat.items.map((i) => i.id));
    expect(visibleIds).toEqual([
      'timestamp',
      'timezone',
      'time-diff',
      'time-calc',
      'uuid',
      'password',
      'qrcode-gen',
      'qrcode-read',
      'json',
      'json-diff',
      'base64',
      'url-enc',
      'jwt',
      'unicode',
      'md5',
      'sha1',
      'sha256',
      'sha512',
      'url-parse',
      'radix',
      'crontab',
    ]);
  });

  it('contributes JSON editor context submenu and all 9 JSON commands in package.json', () => {
    const pkg = readJson('package.json') as {
      contributes: {
        commands: Array<{ command: string; title: string }>;
        submenus?: Array<{ id: string; label: string }>;
        menus?: Record<string, Array<{ command?: string; submenu?: string; group?: string; when?: string }>>;
      };
    };

    const commandIds = pkg.contributes.commands.map((c) => c.command);
    const expectedJsonCommands = Object.values(JSON_COMMAND_IDS);
    for (const expectedCmd of expectedJsonCommands) {
      expect(commandIds).toContain(expectedCmd);
    }

    expect(pkg.contributes.submenus?.some((s) => s.id === 'inlineToolkit.jsonSubmenu')).toBe(true);
    expect(
      pkg.contributes.menus?.['editor/context']?.some((m) => m.submenu === 'inlineToolkit.jsonSubmenu')
    ).toBe(true);
    const submenuCmds = (pkg.contributes.menus?.['inlineToolkit.jsonSubmenu'] ?? [])
      .map((m) => m.command)
      .sort();
    expect(submenuCmds).toEqual([...expectedJsonCommands].sort());
  });

  it('keeps placeholder tokens aligned across all 9 locales and excludes internal files in .vscodeignore', () => {
    const extractPlaceholders = (val: string): string[] =>
      Array.from(val.matchAll(/\{[a-zA-Z0-9_]+\}/g), (m) => m[0]).sort();

    // Webview named placeholders
    const enWeb = readJson('webview-ui/src/locales/en.json') as Record<string, string>;
    for (const loc of SUPPORTED_LOCALES) {
      const dict = readJson(`webview-ui/src/locales/${loc}.json`) as Record<string, string>;
      for (const [k, enVal] of Object.entries(enWeb)) {
        expect(extractPlaceholders(dict[k] ?? ''), `${loc}:${k}`).toEqual(
          extractPlaceholders(enVal)
        );
      }
      // Guard against prototype fixture filenames leaking into production locale strings
      expect(dict['json.toastFromEditor'], `${loc}:json.toastFromEditor`).not.toContain(
        'payload.json'
      );
    }

    // Extension Host positional placeholders
    const enHost = readJson('l10n/bundle.l10n.json') as Record<string, string>;
    for (const loc of SUPPORTED_LOCALES) {
      const file = loc === 'en' ? 'l10n/bundle.l10n.json' : `l10n/bundle.l10n.${loc}.json`;
      const dict = readJson(file) as Record<string, string>;
      for (const [k, enVal] of Object.entries(enHost)) {
        expect(extractPlaceholders(dict[k] ?? ''), `${loc}:${k}`).toEqual(
          extractPlaceholders(enVal)
        );
      }
    }

    // Packaging hygiene: .ccb/**, sourcemaps, and unused webview index.html must be ignored
    // without a broad !dist/** negation (which in vsce overrides all ignore rules under dist/).
    const vsIgnore = fs
      .readFileSync(path.join(ROOT, '.vscodeignore'), 'utf8')
      .split(/\r?\n/)
      .map((l) => l.trim());
    expect(vsIgnore).toContain('.ccb/**');
    expect(vsIgnore).toContain('**/*.map');
    expect(vsIgnore).toContain('dist/webview/index.html');
    expect(vsIgnore).not.toContain('!dist/**');
    expect(vsIgnore).toContain('media/demos/**');
    expect(vsIgnore).not.toContain('!media/**');

    // Every README image reference must exist on disk and document JSON commands
    const readmeFiles = fs
      .readdirSync(ROOT)
      .filter((f) => /^README(\.[a-zA-Z-]+)?\.md$/.test(f));
    expect(readmeFiles).toHaveLength(9);
    for (const file of readmeFiles) {
      const content = fs.readFileSync(path.join(ROOT, file), 'utf8');
      const imgRefs = Array.from(content.matchAll(/!\[[^\]]*\]\((\.\/media\/demos\/[^)]+)\)/g), (m) => m[1]!);
      expect(imgRefs.length, `${file} demo images`).toBe(10);
      for (const rel of imgRefs) {
        expect(fs.existsSync(path.join(ROOT, rel)), `${file} -> ${rel}`).toBe(true);
      }
      expect(content, `${file} JSON commands`).toContain('inlineToolkit.json.prettify');
      expect(content, `${file} JSON openInPanel`).toContain('inlineToolkit.json.openInPanel');
    }

    // Light theme must override --color-vsc-star directly on body.vscode-light (not via an indirection
    // already resolved on :root by Tailwind v4 @theme)
    const appCss = fs.readFileSync(path.join(ROOT, 'webview-ui/src/app.css'), 'utf8');
    const lightBlock = appCss.match(
      /body\.vscode-light,\s*body\.vscode-high-contrast-light\s*\{([\s\S]*?)\}/
    );
    expect(lightBlock).not.toBeNull();
    expect(lightBlock![1]).toContain('--color-vsc-star:');
  });

  it('declares custom component classes inside @layer components so Tailwind v4 utilities can override them', () => {
    const appCss = fs.readFileSync(path.join(ROOT, 'webview-ui/src/app.css'), 'utf8');

    // Extract all @layer components { ... } blocks with balanced brace matching
    const componentBlocks: string[] = [];
    const ranges: Array<[number, number]> = [];
    const layerRe = /@layer\s+components\s*\{/g;
    let m: RegExpExecArray | null;
    while ((m = layerRe.exec(appCss)) !== null) {
      let depth = 1;
      let i = m.index + m[0].length;
      while (i < appCss.length && depth > 0) {
        if (appCss[i] === '{') depth += 1;
        else if (appCss[i] === '}') depth -= 1;
        i += 1;
      }
      ranges.push([m.index, i]);
      componentBlocks.push(appCss.slice(m.index + m[0].length, i - 1));
    }

    const componentsCss = componentBlocks.join('\n');
    const requiredSelectors = [
      '.vsc-input',
      '.vsc-btn-primary',
      '.vsc-btn-sec',
      '.vsc-card',
      '.vsc-banner-warn',
      '.vsc-banner-success',
      '.vsc-banner-danger',
      '.vsc-badge-success',
      '.vsc-badge-warn',
      '.vsc-badge-danger',
      '.vsc-toggle',
      '.qr-checker-tray',
      '.jdiff-row-add',
      '.jdiff-row-remove',
      '.jdiff-row-replace',
      '.radix-bit-btn',
      '.radix-bit-grid',
      '.radix-bit-grid-wide',
    ];

    for (const selector of requiredSelectors) {
      expect(componentsCss, `${selector} should be declared inside @layer components`).toContain(
        `${selector} {`
      );
    }

    // Ensure none of these component classes remain unlayered outside @layer components
    let withoutComponentLayers = '';
    let cursor = 0;
    for (const [start, end] of ranges) {
      withoutComponentLayers += appCss.slice(cursor, start);
      cursor = end;
    }
    withoutComponentLayers += appCss.slice(cursor);
    for (const selector of requiredSelectors) {
      expect(
        withoutComponentLayers,
        `${selector} must not also be declared outside @layer components`
      ).not.toContain(`${selector} {`);
    }
  });
});
