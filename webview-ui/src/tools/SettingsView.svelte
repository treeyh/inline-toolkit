<script lang="ts">
  import {
    settingsToFlatRecord,
    type FlatSettingKey,
    type InlineToolkitSettings,
  } from '@shared/settings';
  import { getTimezoneDisplayName } from '@shared/tools/timezone';
  import { i18n } from '../lib/i18n.svelte';

  interface Props {
    settings: InlineToolkitSettings;
    highlightId: string | null;
    onUpdateSetting: (key: FlatSettingKey, value: unknown) => void;
    onResetSettings: () => void;
    onOpenSettingsJson: () => void;
    onCopy: (text: string) => void;
  }

  let {
    settings,
    highlightId,
    onUpdateSetting,
    onResetSettings,
    onOpenSettingsJson,
    onCopy,
  }: Props = $props();

  let jsonPreviewOpen = $state(false);
  let excludeLangDraft = $state('');

  const PRESET_TIME_FORMATS = [
    'YYYY-MM-DD HH:mm:ss',
    'YYYY-MM-DD HH:mm:ss.SSS',
    'YYYY/MM/DD HH:mm:ss',
  ] as const;

  const isCustomTimeFormat = $derived(
    !(PRESET_TIME_FORMATS as readonly string[]).includes(settings.time.defaultFormat)
  );

  $effect(() => {
    excludeLangDraft = settings.hover.excludeLanguages.join(', ');
  });

  $effect(() => {
    if (!highlightId) return;
    const el = document.getElementById(highlightId);
    if (el) {
      const details = el.closest('details');
      if (details) details.open = true;
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.remove('setting-highlight');
      void el.offsetWidth;
      el.classList.add('setting-highlight');
    }
  });

  const flatJsonText = $derived(JSON.stringify(settingsToFlatRecord(settings), null, 2));

  function updateYearRange(index: 0 | 1, rawValue: string): void {
    const parsed = parseInt(rawValue, 10);
    if (Number.isNaN(parsed)) return;
    const next: [number, number] = [...settings.hover.timestampYearRange];
    next[index] = parsed;
    onUpdateSetting('hover.timestampYearRange', next);
  }

  function commitExcludeLanguages(): void {
    const list = excludeLangDraft
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    onUpdateSetting('hover.excludeLanguages', list);
  }

  function removeFavoriteTz(tzId: string): void {
    onUpdateSetting(
      'time.favoriteTimezones',
      settings.time.favoriteTimezones.filter((z) => z !== tzId)
    );
  }
</script>

<div class="space-y-2.5 relative">
  <!-- Header -->
  <div class="flex items-center justify-between gap-2 pb-1 border-b border-vsc-border">
    <div class="min-w-0">
      <div class="text-xs font-semibold truncate text-vsc-fg">{i18n.t('set.title')}</div>
      <div class="text-[10px] truncate text-vsc-muted">{i18n.t('set.subtitle')}</div>
    </div>
    <div class="flex items-center gap-1 shrink-0">
      <button
        type="button"
        onclick={() => (jsonPreviewOpen = !jsonPreviewOpen)}
        class="px-2 py-1 text-[11px] font-mono vsc-btn-primary cursor-pointer whitespace-nowrap"
      >
        {'{ }'} JSON
      </button>
      <button
        type="button"
        onclick={onResetSettings}
        class="px-2 py-1 text-[11px] vsc-btn-sec cursor-pointer whitespace-nowrap"
      >
        {i18n.t('set.reset')}
      </button>
    </div>
  </div>

  {#if jsonPreviewOpen}
    <div class="vsc-card overflow-hidden">
      <div class="px-2.5 py-2 flex items-center justify-between border-b border-vsc-border gap-2">
        <span class="font-mono text-xs font-semibold text-vsc-fg">settings.json</span>
        <div class="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onclick={onOpenSettingsJson}
            class="px-2 py-0.5 text-[11px] rounded vsc-btn-sec cursor-pointer"
          >
            {i18n.t('set.openInVscode')}
          </button>
          <button
            type="button"
            onclick={() => onCopy(flatJsonText)}
            class="px-2 py-0.5 text-[11px] rounded vsc-btn-primary cursor-pointer"
          >
            {i18n.t('common.copy')}
          </button>
          <button
            type="button"
            onclick={() => (jsonPreviewOpen = false)}
            class="px-2 py-0.5 text-[11px] rounded vsc-btn-sec cursor-pointer"
          >
            {i18n.t('common.close')}
          </button>
        </div>
      </div>
      <pre class="p-3 m-0 text-[11px] leading-5 font-mono select-text overflow-auto max-h-72 bg-vsc-sidebar text-vsc-fg">{flatJsonText}</pre>
    </div>
  {/if}

  <!-- Section 1: UI & Language -->
  <details open class="vsc-card overflow-hidden">
    <summary class="px-2.5 py-2 text-xs font-semibold cursor-pointer select-none bg-vsc-hover text-vsc-fg">
      {i18n.t('set.secUi')}
    </summary>
    <div class="p-2.5 space-y-3 text-xs border-t border-vsc-border">
      <div id="set-item-language" class="space-y-1 rounded p-0.5">
        <div class="font-medium text-vsc-fg">{i18n.t('set.language')}</div>
        <div class="font-mono text-[10px] opacity-70">inlineToolkit.ui.language</div>
        <select
          value={settings.ui.language}
          onchange={(e) =>
            onUpdateSetting('ui.language', (e.currentTarget as HTMLSelectElement).value)}
          class="w-full mt-1 px-2 py-1 text-xs vsc-input cursor-pointer"
        >
          <option value="auto">auto — Auto (System)</option>
          <option value="en">en — English</option>
          <option value="zh-cn">zh-cn — 简体中文</option>
          <option value="zh-tw">zh-tw — 繁體中文</option>
          <option value="es">es — Español</option>
          <option value="ja">ja — 日本語</option>
          <option value="ko">ko — 한국어</option>
          <option value="fr">fr — Français</option>
          <option value="pt-br">pt-br — Português (Brasil)</option>
          <option value="uk">uk — Українська</option>
        </select>
      </div>

      <div id="set-item-smart-mode" class="space-y-1 pt-2 border-t border-vsc-border rounded p-0.5">
        <div class="font-medium text-vsc-fg">{i18n.t('set.smartMode')}</div>
        <div class="font-mono text-[10px] opacity-70">inlineToolkit.smartDetect.mode</div>
        <select
          value={settings.smartDetect.mode}
          onchange={(e) =>
            onUpdateSetting('smartDetect.mode', (e.currentTarget as HTMLSelectElement).value)}
          class="w-full mt-1 px-2 py-1 text-xs vsc-input cursor-pointer"
        >
          <option value="banner">{i18n.t('set.smartBanner')}</option>
          <option value="auto">{i18n.t('set.smartAuto')}</option>
          <option value="off">{i18n.t('set.smartOff')}</option>
        </select>
      </div>

      <div id="set-item-read-clip" class="flex items-start justify-between gap-2 pt-2 border-t border-vsc-border rounded p-0.5">
        <div class="min-w-0">
          <div class="font-medium text-vsc-fg">{i18n.t('set.readClip')}</div>
          <div class="font-mono text-[10px] opacity-70 truncate">inlineToolkit.smartDetect.readClipboard</div>
        </div>
        <button
          type="button"
          class="vsc-toggle"
          data-checked={settings.smartDetect.readClipboard}
          onclick={() =>
            onUpdateSetting('smartDetect.readClipboard', !settings.smartDetect.readClipboard)}
          aria-label={i18n.t('set.readClip')}
        >
          <span class="vsc-toggle-knob"></span>
        </button>
      </div>

      <div id="set-item-show-toast" class="flex items-start justify-between gap-2 pt-2 border-t border-vsc-border rounded p-0.5">
        <div class="min-w-0">
          <div class="font-medium text-vsc-fg">{i18n.t('set.showToast')}</div>
          <div class="font-mono text-[10px] opacity-70 truncate">inlineToolkit.ui.showCopyToast</div>
        </div>
        <button
          type="button"
          class="vsc-toggle"
          data-checked={settings.ui.showCopyToast}
          onclick={() => onUpdateSetting('ui.showCopyToast', !settings.ui.showCopyToast)}
          aria-label={i18n.t('set.showToast')}
        >
          <span class="vsc-toggle-knob"></span>
        </button>
      </div>

      <div id="set-item-panel-loc" class="space-y-1 pt-2 border-t border-vsc-border rounded p-0.5">
        <div class="font-medium text-vsc-fg">{i18n.t('set.defaultLocation')}</div>
        <div class="font-mono text-[10px] opacity-70">inlineToolkit.panel.defaultLocation</div>
        <select
          value={settings.panel.defaultLocation}
          onchange={(e) =>
            onUpdateSetting('panel.defaultLocation', (e.currentTarget as HTMLSelectElement).value)}
          class="w-full mt-1 px-2 py-1 text-xs vsc-input cursor-pointer"
        >
          <option value="sidebar">{i18n.t('set.locSidebar')}</option>
          <option value="editor">{i18n.t('set.locEditor')}</option>
        </select>
      </div>
    </div>
  </details>

  <!-- Section 2: Inline & Hover -->
  <details open class="vsc-card overflow-hidden">
    <summary class="px-2.5 py-2 text-xs font-semibold cursor-pointer select-none bg-vsc-hover text-vsc-fg">
      {i18n.t('set.secHover')}
    </summary>
    <div class="p-2.5 space-y-3 text-xs border-t border-vsc-border">
      <div id="set-item-hover-enabled" class="flex items-start justify-between gap-2 rounded p-0.5">
        <div class="min-w-0">
          <div class="font-medium text-vsc-fg">{i18n.t('set.hoverEnabled')}</div>
          <div class="font-mono text-[10px] opacity-70 truncate">inlineToolkit.hover.enabled</div>
        </div>
        <button
          type="button"
          class="vsc-toggle"
          data-checked={settings.hover.enabled}
          onclick={() => onUpdateSetting('hover.enabled', !settings.hover.enabled)}
          aria-label={i18n.t('set.hoverEnabled')}
        >
          <span class="vsc-toggle-knob"></span>
        </button>
      </div>

      <div id="set-item-hover-detectors" class="space-y-1.5 pt-2 border-t border-vsc-border rounded p-0.5">
        <div class="font-medium text-vsc-fg">{i18n.t('set.detectors')}</div>
        <div class="font-mono text-[10px] opacity-70">
          inlineToolkit.hover.detectTimestamp / detectUuidV7 / detectJwt / detectCrontab
        </div>
        <div class="space-y-1 pt-1">
          <label class="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.hover.detectTimestamp}
              onchange={(e) =>
                onUpdateSetting(
                  'hover.detectTimestamp',
                  (e.currentTarget as HTMLInputElement).checked
                )}
            />
            <span>{i18n.t('set.detectTimestamp')}</span>
          </label>
          <label class="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.hover.detectUuidV7}
              onchange={(e) =>
                onUpdateSetting(
                  'hover.detectUuidV7',
                  (e.currentTarget as HTMLInputElement).checked
                )}
            />
            <span>{i18n.t('set.detectUuidV7')}</span>
          </label>
          <label class="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.hover.detectJwt}
              onchange={(e) =>
                onUpdateSetting(
                  'hover.detectJwt',
                  (e.currentTarget as HTMLInputElement).checked
                )}
            />
            <span>{i18n.t('set.detectJwt')}</span>
          </label>
          <label class="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.hover.detectCrontab}
              onchange={(e) =>
                onUpdateSetting(
                  'hover.detectCrontab',
                  (e.currentTarget as HTMLInputElement).checked
                )}
            />
            <span>{i18n.t('set.detectCrontab')}</span>
          </label>
        </div>
      </div>

      <div id="set-item-hover-year" class="space-y-1.5 pt-2 border-t border-vsc-border rounded p-0.5">
        <div class="font-medium text-vsc-fg">{i18n.t('set.yearRange')}</div>
        <div class="font-mono text-[10px] opacity-70">inlineToolkit.hover.timestampYearRange</div>
        <div class="flex items-center gap-2 pt-0.5">
          <input
            type="number"
            value={settings.hover.timestampYearRange[0]}
            onchange={(e) => updateYearRange(0, (e.currentTarget as HTMLInputElement).value)}
            class="w-20 px-2 py-1 text-xs font-mono vsc-input text-center"
          />
          <span class="text-vsc-muted">—</span>
          <input
            type="number"
            value={settings.hover.timestampYearRange[1]}
            onchange={(e) => updateYearRange(1, (e.currentTarget as HTMLInputElement).value)}
            class="w-20 px-2 py-1 text-xs font-mono vsc-input text-center"
          />
        </div>
      </div>

      <div id="set-item-hover-exclude" class="space-y-1 pt-2 border-t border-vsc-border rounded p-0.5">
        <div class="font-medium text-vsc-fg">{i18n.t('set.excludeLanguages')}</div>
        <div class="font-mono text-[10px] opacity-70">inlineToolkit.hover.excludeLanguages</div>
        <input
          type="text"
          value={excludeLangDraft}
          oninput={(e) => (excludeLangDraft = (e.currentTarget as HTMLInputElement).value)}
          onblur={commitExcludeLanguages}
          onkeydown={(e) => {
            if (e.key === 'Enter') commitExcludeLanguages();
          }}
          placeholder={i18n.t('set.excludeLangPlaceholder')}
          class="w-full mt-1 px-2 py-1 text-xs font-mono vsc-input"
        />
      </div>
    </div>
  </details>

  <!-- Section 3: Tool Defaults -->
  <details open class="vsc-card overflow-hidden">
    <summary class="px-2.5 py-2 text-xs font-semibold cursor-pointer select-none bg-vsc-hover text-vsc-fg">
      {i18n.t('set.secTools')}
    </summary>
    <div class="p-2.5 space-y-3 text-xs border-t border-vsc-border">
      <div id="set-item-fav-tz" class="space-y-1.5 rounded p-0.5">
        <div class="font-medium text-vsc-fg">{i18n.t('set.favTz')}</div>
        <div class="font-mono text-[10px] opacity-70">inlineToolkit.time.favoriteTimezones</div>
        <div class="flex flex-wrap gap-1.5 pt-1">
          {#if settings.time.favoriteTimezones.length === 0}
            <span class="text-[11px] text-vsc-muted">{i18n.t('set.favEmpty')}</span>
          {:else}
            {#each settings.time.favoriteTimezones as tzId (tzId)}
              <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] bg-vsc-hover border border-vsc-border text-vsc-fg">
                <span class="text-vsc-star">★</span>
                <span>{getTimezoneDisplayName(tzId, i18n.locale)}</span>
                <button
                  type="button"
                  onclick={() => removeFavoriteTz(tzId)}
                  class="ml-0.5 opacity-65 hover:opacity-100 cursor-pointer"
                >
                  ✕
                </button>
              </span>
            {/each}
          {/if}
        </div>
      </div>

      <div id="set-item-time-defaults" class="space-y-2 pt-2 border-t border-vsc-border rounded p-0.5">
        <div class="space-y-1">
          <div class="font-medium text-vsc-fg">{i18n.t('set.defaultFormat')}</div>
          <div class="font-mono text-[10px] opacity-70">inlineToolkit.time.defaultFormat</div>
          <select
            value={settings.time.defaultFormat}
            onchange={(e) =>
              onUpdateSetting('time.defaultFormat', (e.currentTarget as HTMLSelectElement).value)}
            class="w-full mt-0.5 px-2 py-1 text-xs font-mono vsc-input cursor-pointer"
          >
            {#if isCustomTimeFormat}
              <option value={settings.time.defaultFormat}>{settings.time.defaultFormat}</option>
            {/if}
            {#each PRESET_TIME_FORMATS as fmt (fmt)}
              <option value={fmt}>{fmt}</option>
            {/each}
          </select>
        </div>
        <div class="flex items-center justify-between gap-2">
          <div class="min-w-0">
            <div class="truncate">{i18n.t('set.defaultUnit')}</div>
            <div class="font-mono text-[10px] opacity-70 truncate">inlineToolkit.time.defaultUnit</div>
          </div>
          <select
            value={settings.time.defaultUnit}
            onchange={(e) =>
              onUpdateSetting('time.defaultUnit', (e.currentTarget as HTMLSelectElement).value)}
            class="w-20 px-1.5 py-1 text-xs font-mono vsc-input cursor-pointer shrink-0"
          >
            <option value="s">s</option>
            <option value="ms">ms</option>
          </select>
        </div>
      </div>

      <div id="set-item-uuid-defaults" class="space-y-2 pt-2 border-t border-vsc-border rounded p-0.5">
        <div class="font-medium text-vsc-fg">{i18n.t('set.uuidDef')}</div>
        <div class="grid grid-cols-2 gap-1.5">
          <select
            value={settings.uuid.defaultVersion}
            onchange={(e) =>
              onUpdateSetting('uuid.defaultVersion', (e.currentTarget as HTMLSelectElement).value)}
            class="px-2 py-1 text-xs vsc-input cursor-pointer"
          >
            <option value="v4">v4</option>
            <option value="v7">v7</option>
          </select>
          <select
            value={settings.uuid.quote}
            onchange={(e) =>
              onUpdateSetting('uuid.quote', (e.currentTarget as HTMLSelectElement).value)}
            class="px-2 py-1 text-xs vsc-input cursor-pointer"
          >
            <option value="none">{i18n.t('uuid.quoteNone')}</option>
            <option value="single">{i18n.t('uuid.quoteSingle')}</option>
            <option value="double">{i18n.t('uuid.quoteDouble')}</option>
          </select>
        </div>
        <div class="flex items-center gap-4 pt-0.5">
          <label class="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.uuid.uppercase}
              onchange={(e) =>
                onUpdateSetting('uuid.uppercase', (e.currentTarget as HTMLInputElement).checked)}
            />
            <span>{i18n.t('uuid.uppercase')}</span>
          </label>
          <label class="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.uuid.hyphens}
              onchange={(e) =>
                onUpdateSetting('uuid.hyphens', (e.currentTarget as HTMLInputElement).checked)}
            />
            <span>{i18n.t('uuid.hyphens')}</span>
          </label>
        </div>
        <div class="flex items-center justify-between gap-2 pt-0.5">
          <div class="min-w-0">
            <div class="font-medium truncate text-vsc-fg">{i18n.t('set.multiUnique')}</div>
            <div class="font-mono text-[10px] opacity-70 truncate">inlineToolkit.uuid.multiCursorUnique</div>
          </div>
          <button
            type="button"
            class="vsc-toggle"
            data-checked={settings.uuid.multiCursorUnique}
            onclick={() =>
              onUpdateSetting('uuid.multiCursorUnique', !settings.uuid.multiCursorUnique)}
            aria-label={i18n.t('set.multiUnique')}
          >
            <span class="vsc-toggle-knob"></span>
          </button>
        </div>
      </div>

      <div id="set-item-pwd-defaults" class="space-y-2 pt-2 border-t border-vsc-border rounded p-0.5">
        <div class="font-medium text-vsc-fg">{i18n.t('set.pwdDef')}</div>
        <div class="flex items-center justify-between gap-2">
          <span>{i18n.t('pwd.length')}</span>
          <input
            type="number"
            min="1"
            max="4096"
            value={settings.password.defaultLength}
            onchange={(e) => {
              const v = Math.min(
                4096,
                Math.max(1, parseInt((e.currentTarget as HTMLInputElement).value, 10) || 20)
              );
              onUpdateSetting('password.defaultLength', v);
            }}
            class="w-20 px-2 py-1 text-xs font-mono vsc-input text-center"
          />
        </div>
        <div class="flex items-center justify-between gap-2">
          <div class="min-w-0">
            <div class="truncate">{i18n.t('set.pwdCandidates')}</div>
            <div class="font-mono text-[10px] opacity-70 truncate">
              inlineToolkit.password.defaultCandidateCount
            </div>
          </div>
          <select
            value={String(settings.password.defaultCandidateCount)}
            onchange={(e) =>
              onUpdateSetting(
                'password.defaultCandidateCount',
                parseInt((e.currentTarget as HTMLSelectElement).value, 10)
              )}
            class="w-16 px-1.5 py-1 text-xs font-mono vsc-input cursor-pointer shrink-0"
          >
            <option value="1">1</option>
            <option value="5">5</option>
            <option value="10">10</option>
            <option value="20">20</option>
          </select>
        </div>
        <div class="space-y-1">
          <div class="text-[11px] text-vsc-muted">{i18n.t('set.pwdSymbols')}</div>
          <input
            type="text"
            value={settings.password.symbols}
            onchange={(e) =>
              onUpdateSetting('password.symbols', (e.currentTarget as HTMLInputElement).value)}
            class="w-full px-2 py-1 text-xs font-mono vsc-input"
          />
        </div>
        <div class="flex items-center justify-between gap-2 pt-0.5">
          <div class="min-w-0">
            <div class="truncate">{i18n.t('set.pwdExcludeAmb')}</div>
            <div class="font-mono text-[10px] opacity-70 truncate">
              inlineToolkit.password.excludeAmbiguous
            </div>
          </div>
          <button
            type="button"
            class="vsc-toggle"
            data-checked={settings.password.excludeAmbiguous}
            onclick={() =>
              onUpdateSetting('password.excludeAmbiguous', !settings.password.excludeAmbiguous)}
            aria-label={i18n.t('set.pwdExcludeAmb')}
          >
            <span class="vsc-toggle-knob"></span>
          </button>
        </div>
      </div>
    </div>
  </details>
</div>
