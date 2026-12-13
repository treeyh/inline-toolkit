<script lang="ts">
  import { getBcp47 } from '@shared/locales';
  import type { CronPreviewCount, PanelDraftState } from '@shared/protocol';
  import type { InlineToolkitSettings } from '@shared/settings';
  import {
    computeNextCronRuns,
    CRON_DEMO_SAMPLES_5,
    CRON_DEMO_SAMPLES_6,
    CRON_PRESETS,
    describeCronHuman,
    parseCronExpression,
    type CronMode,
  } from '@shared/tools/crontab';
  import { formatRelativeShort } from '@shared/tools/jwt';
  import {
    formatDateWithPattern,
    formatIanaZoneWithOffset,
    formatUtcOffset,
    getAllIanaTimezones,
    getSystemTimezone,
    getTimezoneDisplayName,
    getTimezoneOffsetMinutes,
    isValidIanaTimezone,
    LOCAL_TIMEZONE_SENTINEL,
    resolveIanaZone,
    TIMEZONE_CITY_META,
  } from '@shared/tools/timezone';
  import { i18n } from '../lib/i18n.svelte';

  type CrontabDraft = NonNullable<PanelDraftState['crontab']>;

  interface Props {
    settings: InlineToolkitSettings;
    isWide: boolean;
    draft: CrontabDraft;
    onDraftChange: (next: CrontabDraft) => void;
    onCopy: (text: string) => void;
    onInsert: (text: string) => void;
    onRequestEditorContent: () => void;
    onJumpToTimestamp: (epochSec: string) => void;
  }

  let {
    settings,
    isWide,
    draft,
    onDraftChange,
    onCopy,
    onInsert,
    onRequestEditorContent,
    onJumpToTimestamp,
  }: Props = $props();

  let fSec = $state('0');
  let fMin = $state('0');
  let fHour = $state('*/6');
  let fDom = $state('*');
  let fMon = $state('*');
  let fDow = $state('1-5');
  let demoIdx = $state(0);
  // Keep timezone dropdown offset labels decoupled from live preview clock ticks
  const tzSelectRefDate = new Date();
  let nowDate = $state(new Date());
  let lastFieldEmittedInput: string | null = null;

  $effect(() => {
    const intervalMs = draft.mode === 6 ? 1_000 : 5_000;
    const onVis = () => {
      if (!document.hidden) nowDate = new Date();
    };
    document.addEventListener('visibilitychange', onVis);
    const timer = window.setInterval(() => {
      if (!document.hidden) nowDate = new Date();
    }, intervalMs);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.clearInterval(timer);
    };
  });

  function updateDraft(patch: Partial<CrontabDraft>): void {
    nowDate = new Date();
    onDraftChange({ ...draft, ...patch });
  }

  const parsed = $derived(parseCronExpression(draft.input, draft.mode));

  // Sync individual field boxes whenever draft.input or draft.mode changes outside field box edits
  $effect(() => {
    const rawInput = draft.input;
    const mode = draft.mode;
    const currentParsed = parsed;
    if (lastFieldEmittedInput !== null && rawInput === lastFieldEmittedInput) {
      lastFieldEmittedInput = null;
      return;
    }
    lastFieldEmittedInput = null;
    if (currentParsed.empty) {
      fSec = '';
      fMin = '';
      fHour = '';
      fDom = '';
      fMon = '';
      fDow = '';
    } else if (currentParsed.ok) {
      fSec = currentParsed.rawFields.sec;
      fMin = currentParsed.rawFields.min;
      fHour = currentParsed.rawFields.hour;
      fDom = currentParsed.rawFields.dom;
      fMon = currentParsed.rawFields.mon;
      fDow = currentParsed.rawFields.dow;
    } else {
      const toks = rawInput.trim().split(/\s+/).filter(Boolean);
      if (toks.length === mode) {
        const [sec, min, hr, dom, mon, dow] = mode === 6 ? toks : ['0', ...toks];
        fSec = sec!;
        fMin = min!;
        fHour = hr!;
        fDom = dom!;
        fMon = mon!;
        fDow = dow!;
      } else {
        fSec = '';
        fMin = '';
        fHour = '';
        fDom = '';
        fMon = '';
        fDow = '';
      }
    }
  });

  function handleFieldInput(
    field: 'sec' | 'min' | 'hour' | 'dom' | 'mon' | 'dow',
    rawValue: string
  ): void {
    const cleaned = rawValue.replace(/\s+/g, '');
    if (field === 'sec') fSec = cleaned;
    else if (field === 'min') fMin = cleaned;
    else if (field === 'hour') fHour = cleaned;
    else if (field === 'dom') fDom = cleaned;
    else if (field === 'mon') fMon = cleaned;
    else fDow = cleaned;

    // Fill blank sibling boxes with '*' so UI grid matches the emitted expression (e.g. after Clear)
    if (draft.mode === 6 && field !== 'sec' && !fSec) fSec = '*';
    if (field !== 'min' && !fMin) fMin = '*';
    if (field !== 'hour' && !fHour) fHour = '*';
    if (field !== 'dom' && !fDom) fDom = '*';
    if (field !== 'mon' && !fMon) fMon = '*';
    if (field !== 'dow' && !fDow) fDow = '*';

    const parts =
      draft.mode === 6
        ? [fSec, fMin, fHour, fDom, fMon, fDow]
        : [fMin, fHour, fDom, fMon, fDow];
    const nextInput = parts.map((v) => v || '*').join(' ');
    lastFieldEmittedInput = nextInput;
    updateDraft({ input: nextInput });
  }

  function handleSetMode(nextMode: CronMode): void {
    if (nextMode === draft.mode) return;
    const toks = draft.input.trim().split(/\s+/).filter(Boolean);
    let nextInput = draft.input;
    if (nextMode === 6 && toks.length === 5) {
      nextInput = `0 ${toks.join(' ')}`;
    } else if (nextMode === 5 && toks.length === 6) {
      nextInput = toks.slice(1).join(' ');
    }
    updateDraft({ mode: nextMode, input: nextInput });
  }

  function handleCycleDemo(): void {
    const list = draft.mode === 6 ? CRON_DEMO_SAMPLES_6 : CRON_DEMO_SAMPLES_5;
    demoIdx = (demoIdx + 1) % list.length;
    updateDraft({ input: list[demoIdx]! });
  }

  const localTz = $derived(getSystemTimezone());
  const allZones = $derived(getAllIanaTimezones());
  const favZones = $derived(settings.time.favoriteTimezones);
  const popularIds = $derived(TIMEZONE_CITY_META.map((m) => m.id));
  const nonFavPopular = $derived(popularIds.filter((id) => !favZones.includes(id)));
  const remainingIana = $derived(
    allZones.filter((id) => !favZones.includes(id) && !popularIds.includes(id))
  );

  function formatZoneOptionLabel(tzId: string, refDate: Date, star: boolean): string {
    const off = formatUtcOffset(getTimezoneOffsetMinutes(refDate, tzId));
    const name = getTimezoneDisplayName(tzId, i18n.locale);
    return `${star ? '★ ' : ''}${name} · ${tzId} (${off})`;
  }

  const targetIana = $derived.by(() => {
    const resolved = resolveIanaZone(draft.tz);
    return isValidIanaTimezone(resolved) ? resolved : 'UTC';
  });
  const humanText = $derived(parsed.ok ? describeCronHuman(parsed, i18n.locale) : '--');
  const upcomingRuns = $derived(
    parsed.ok ? computeNextCronRuns(parsed, targetIana, draft.count, nowDate) : []
  );

  const formattedRuns = $derived.by(() => {
    const bcp47 = getBcp47(i18n.locale);
    let wkFmt: Intl.DateTimeFormat;
    try {
      wkFmt = new Intl.DateTimeFormat(bcp47, { timeZone: targetIana, weekday: 'short' });
    } catch {
      wkFmt = new Intl.DateTimeFormat(bcp47, { timeZone: 'UTC', weekday: 'short' });
    }
    const nowMs = nowDate.getTime();
    return upcomingRuns.map((d, idx) => ({
      index: idx + 1,
      formatted: formatDateWithPattern(d, targetIana, settings.time.defaultFormat),
      weekday: wkFmt.format(d),
      rel: formatRelativeShort(d, i18n.locale, nowMs),
      epochSec: String(Math.floor(d.getTime() / 1000)),
    }));
  });

  const favComparisons = $derived.by(() => {
    const nextRun = upcomingRuns[0];
    if (!nextRun || favZones.length === 0) return [];
    return favZones.map((tzId) => ({
      tzId,
      offset: formatUtcOffset(getTimezoneOffsetMinutes(nextRun, tzId)),
      formatted: formatDateWithPattern(nextRun, tzId, settings.time.defaultFormat),
    }));
  });

  const PREVIEW_COUNTS: readonly CronPreviewCount[] = [5, 10, 20];
</script>

<div class="space-y-2.5">
  <!-- Mode Switcher -->
  <div class="grid grid-cols-2 p-0.5 rounded-md border border-vsc-border bg-vsc-editor">
    <button
      type="button"
      onclick={() => handleSetMode(5)}
      class="py-1 text-xs font-medium rounded cursor-pointer transition-colors truncate px-1.5"
      class:bg-vsc-accent={draft.mode === 5}
      class:text-vsc-accent-fg={draft.mode === 5}
      class:text-vsc-muted={draft.mode !== 5}
    >
      {i18n.t('cron.mode5')}
    </button>
    <button
      type="button"
      onclick={() => handleSetMode(6)}
      class="py-1 text-xs font-medium rounded cursor-pointer transition-colors truncate px-1.5"
      class:bg-vsc-accent={draft.mode === 6}
      class:text-vsc-accent-fg={draft.mode === 6}
      class:text-vsc-muted={draft.mode !== 6}
    >
      {i18n.t('cron.mode6')}
    </button>
  </div>

  <div class="grid gap-2.5" class:grid-cols-2={isWide} class:grid-cols-1={!isWide}>
    <!-- Left Column: Expression Input, Bidirectional Field Grid, Semantic Description, Presets -->
    <div class="space-y-2.5 min-w-0">
      <div class="vsc-card p-2.5 space-y-2">
        <div class="flex items-center justify-between gap-1.5 flex-wrap">
          <span class="text-xs font-medium text-vsc-fg truncate">{i18n.t('cron.inputLabel')}</span>
          <div class="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onclick={onRequestEditorContent}
              class="text-[11px] px-1.5 py-0.5 rounded vsc-btn-sec cursor-pointer whitespace-nowrap"
            >
              {i18n.t('json.fromEditor')}
            </button>
            <button
              type="button"
              onclick={handleCycleDemo}
              class="text-[11px] px-1.5 py-0.5 rounded vsc-btn-sec cursor-pointer whitespace-nowrap"
            >
              {i18n.t('common.demo')}
            </button>
            <button
              type="button"
              onclick={() => updateDraft({ input: '' })}
              class="text-[11px] px-1.5 py-0.5 rounded vsc-btn-sec cursor-pointer whitespace-nowrap"
            >
              {i18n.t('common.clear')}
            </button>
          </div>
        </div>

        <input
          type="text"
          value={draft.input}
          oninput={(e) => updateDraft({ input: (e.currentTarget as HTMLInputElement).value })}
          placeholder={i18n.t('cron.inputPlaceholder')}
          class="w-full px-2.5 py-1.5 text-sm font-mono font-semibold tracking-wider vsc-input"
          autocomplete="off"
        />

        <div class="flex items-center justify-between gap-2 text-[11px] flex-wrap">
          {#if parsed.empty}
            <span class="font-medium text-vsc-muted truncate">{i18n.t('cron.statusEmpty')}</span>
          {:else if !parsed.ok}
            <span class="font-medium text-vsc-danger truncate">{i18n.t('cron.statusInvalid')}</span>
          {:else}
            <span class="font-medium text-vsc-success truncate">
              {i18n.t(draft.mode === 6 ? 'cron.statusValid6' : 'cron.statusValid5')}
            </span>
          {/if}

          {#if parsed.ok && parsed.expandedFromMacro}
            <span class="font-mono text-[10px] px-1.5 py-0.5 rounded shrink-0 bg-vsc-badge-bg text-vsc-badge-fg">
              {i18n.t('cron.macroExpanded', { expr: parsed.expandedFromMacro })}
            </span>
          {/if}
        </div>

        <!-- Bidirectional Field Grid (5 cols for 5-field; 3x2 narrow / 6x1 wide for 6-field) -->
        <div
          class="grid gap-1 pt-1 text-center"
          class:grid-cols-5={draft.mode === 5}
          class:grid-cols-6={draft.mode === 6 && isWide}
          class:grid-cols-3={draft.mode === 6 && !isWide}
        >
          {#if draft.mode === 6}
            <div class="space-y-0.5 min-w-0">
              <input
                type="text"
                value={fSec}
                oninput={(e) => handleFieldInput('sec', (e.currentTarget as HTMLInputElement).value)}
                class="w-full px-1 py-1 text-xs font-mono text-center vsc-input"
              />
              <div class="text-[10px] font-medium truncate text-vsc-fg">{i18n.t('cron.fSec')}</div>
              <div class="text-[9px] font-mono text-vsc-muted">0-59</div>
            </div>
          {/if}
          <div class="space-y-0.5 min-w-0">
            <input
              type="text"
              value={fMin}
              oninput={(e) => handleFieldInput('min', (e.currentTarget as HTMLInputElement).value)}
              class="w-full px-1 py-1 text-xs font-mono text-center vsc-input"
            />
            <div class="text-[10px] font-medium truncate text-vsc-fg">{i18n.t('cron.fMin')}</div>
            <div class="text-[9px] font-mono text-vsc-muted">0-59</div>
          </div>
          <div class="space-y-0.5 min-w-0">
            <input
              type="text"
              value={fHour}
              oninput={(e) => handleFieldInput('hour', (e.currentTarget as HTMLInputElement).value)}
              class="w-full px-1 py-1 text-xs font-mono text-center vsc-input"
            />
            <div class="text-[10px] font-medium truncate text-vsc-fg">{i18n.t('cron.fHour')}</div>
            <div class="text-[9px] font-mono text-vsc-muted">0-23</div>
          </div>
          <div class="space-y-0.5 min-w-0">
            <input
              type="text"
              value={fDom}
              oninput={(e) => handleFieldInput('dom', (e.currentTarget as HTMLInputElement).value)}
              class="w-full px-1 py-1 text-xs font-mono text-center vsc-input"
            />
            <div class="text-[10px] font-medium truncate text-vsc-fg">{i18n.t('cron.fDom')}</div>
            <div class="text-[9px] font-mono text-vsc-muted">1-31</div>
          </div>
          <div class="space-y-0.5 min-w-0">
            <input
              type="text"
              value={fMon}
              oninput={(e) => handleFieldInput('mon', (e.currentTarget as HTMLInputElement).value)}
              class="w-full px-1 py-1 text-xs font-mono text-center vsc-input"
            />
            <div class="text-[10px] font-medium truncate text-vsc-fg">{i18n.t('cron.fMon')}</div>
            <div class="text-[9px] font-mono text-vsc-muted">1-12</div>
          </div>
          <div class="space-y-0.5 min-w-0">
            <input
              type="text"
              value={fDow}
              oninput={(e) => handleFieldInput('dow', (e.currentTarget as HTMLInputElement).value)}
              class="w-full px-1 py-1 text-xs font-mono text-center vsc-input"
            />
            <div class="text-[10px] font-medium truncate text-vsc-fg">{i18n.t('cron.fDow')}</div>
            <div class="text-[9px] font-mono text-vsc-muted">0-6</div>
          </div>
        </div>
      </div>

      <!-- Human Readable Explanation -->
      <div class="vsc-card p-2.5 space-y-1.5">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-vsc-fg">{i18n.t('cron.humanTitle')}</span>
          <button
            type="button"
            onclick={() => parsed.ok && onCopy(humanText)}
            disabled={!parsed.ok}
            class="text-[10px] px-1.5 py-0.5 rounded vsc-btn-sec cursor-pointer disabled:opacity-40"
            title={i18n.t('common.copy')}
          >
            📋
          </button>
        </div>
        <div class="p-2 rounded border border-vsc-focus bg-vsc-sidebar text-xs leading-relaxed font-medium text-vsc-fg select-text">
          {humanText}
        </div>
      </div>

      <!-- Common Presets -->
      <div class="vsc-card p-2.5 space-y-1.5">
        <div class="text-[11px] font-medium text-vsc-fg">{i18n.t('cron.presetsTitle')}</div>
        <div class="flex flex-wrap gap-1.5">
          {#each CRON_PRESETS as preset (preset.labelKey)}
            {@const expr = draft.mode === 6 ? `0 ${preset.expr5}` : preset.expr5}
            <button
              type="button"
              onclick={() => updateDraft({ input: expr })}
              title={expr}
              class="px-2 py-0.5 text-[10px] rounded vsc-btn-sec cursor-pointer whitespace-nowrap"
            >
              {i18n.t(preset.labelKey)}
            </button>
          {/each}
        </div>
      </div>
    </div>

    <!-- Right Column: Upcoming Trigger Times, Favorite Timezones, Cheat Sheet, Footer Actions -->
    <div class="space-y-2.5 min-w-0">
      <div class="vsc-card p-2.5 space-y-2">
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <span class="text-xs font-medium text-vsc-fg truncate">{i18n.t('cron.nextRunsTitle')}</span>
          <div class="flex items-center gap-1 shrink-0">
            {#each PREVIEW_COUNTS as cnt (cnt)}
              <button
                type="button"
                onclick={() => updateDraft({ count: cnt })}
                class="px-1.5 py-0.5 text-[10px] font-mono rounded cursor-pointer transition-colors"
                class:bg-vsc-accent={draft.count === cnt}
                class:text-vsc-accent-fg={draft.count === cnt}
                class:vsc-btn-sec={draft.count !== cnt}
              >
                {cnt}
              </button>
            {/each}
          </div>
        </div>

        <div class="flex items-center gap-2 text-xs">
          <span class="text-[11px] shrink-0 text-vsc-muted">{i18n.t('ts.targetTz')}</span>
          <select
            value={draft.tz}
            onchange={(e) =>
              updateDraft({ tz: (e.currentTarget as HTMLSelectElement).value })}
            class="flex-1 min-w-0 px-2 py-1 text-[11px] font-mono vsc-input cursor-pointer"
          >
            <option value={LOCAL_TIMEZONE_SENTINEL}>
              {i18n.t('ts.localSystem')} · {localTz} ({formatUtcOffset(getTimezoneOffsetMinutes(tzSelectRefDate, localTz))})
            </option>
            {#if favZones.length > 0}
              <optgroup label={i18n.t('ts.groupFavorites')}>
                {#each favZones as tzId (tzId)}
                  <option value={tzId}>{formatZoneOptionLabel(tzId, tzSelectRefDate, true)}</option>
                {/each}
              </optgroup>
            {/if}
            <optgroup label={i18n.t('ts.groupPopular')}>
              {#each nonFavPopular as tzId (tzId)}
                <option value={tzId}>{formatZoneOptionLabel(tzId, tzSelectRefDate, false)}</option>
              {/each}
            </optgroup>
            <optgroup label={i18n.t('ts.groupAll')}>
              {#each remainingIana as tzId (tzId)}
                <option value={tzId}>{formatIanaZoneWithOffset(tzId, tzSelectRefDate)}</option>
              {/each}
            </optgroup>
          </select>
        </div>

        {#if !parsed.empty && !parsed.ok}
          <div class="p-2 rounded vsc-banner-danger text-xs">
            ✕ {i18n.t('cron.errSyntax', { detail: parsed.error ?? '' })}
          </div>
        {:else if parsed.ok && formattedRuns.length === 0}
          <div class="p-2 rounded vsc-banner-danger text-xs">
            ✕ {i18n.t('cron.errNoMatch')}
          </div>
        {:else if formattedRuns.length > 0}
          <div class="space-y-1 max-h-64 overflow-y-auto pr-0.5">
            {#each formattedRuns as run (run.index)}
              <div class="flex items-center justify-between gap-1.5 px-2 py-1 rounded border border-vsc-border bg-vsc-sidebar text-[11px]">
                <div class="min-w-0 flex items-center gap-1.5">
                  <span class="font-mono text-[10px] w-5 shrink-0 text-vsc-muted">#{run.index}</span>
                  <div class="min-w-0">
                    <div class="font-mono truncate text-vsc-fg">
                      {run.formatted}
                      <span class="text-[10px] text-vsc-muted ml-1">{run.weekday}</span>
                    </div>
                    <div class="text-[10px] truncate text-vsc-muted">
                      {run.rel} · <span class="font-mono">{run.epochSec}</span>
                    </div>
                  </div>
                </div>
                <div class="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onclick={() => onJumpToTimestamp(run.epochSec)}
                    class="px-1.5 py-0.5 text-[10px] rounded vsc-btn-sec cursor-pointer"
                    title={i18n.t('urlp.jumpTs')}
                  >
                    🕒
                  </button>
                  <button
                    type="button"
                    onclick={() => onCopy(run.formatted)}
                    class="px-1.5 py-0.5 text-[10px] rounded vsc-btn-sec cursor-pointer"
                    title={i18n.t('common.copy')}
                  >
                    📋
                  </button>
                </div>
              </div>
            {/each}
          </div>
        {/if}
      </div>

      <!-- Favorite Timezones Comparison (Next Run) -->
      {#if favComparisons.length > 0}
        <div class="vsc-card p-2.5 space-y-1.5">
          <div class="text-[11px] font-medium text-vsc-fg">{i18n.t('cron.favZonesTitle')}</div>
          <div class="space-y-1">
            {#each favComparisons as fav (fav.tzId)}
              <div class="flex items-center justify-between gap-2 px-2 py-1 rounded border border-vsc-border bg-vsc-sidebar text-[11px]">
                <span class="truncate text-vsc-muted">★ {fav.tzId} ({fav.offset})</span>
                <code class="font-mono shrink-0 text-vsc-fg">{fav.formatted}</code>
              </div>
            {/each}
          </div>
        </div>
      {/if}

      <!-- Syntax Cheat Sheet -->
      <details class="vsc-card overflow-hidden">
        <summary class="px-2.5 py-1.5 text-[11px] font-medium cursor-pointer select-none text-vsc-fg">
          {i18n.t('cron.cheatTitle')}
        </summary>
        <div class="px-2.5 pb-2 pt-1.5 border-t border-vsc-border grid grid-cols-2 gap-1 text-[10px] font-mono text-vsc-muted">
          <div><strong class="text-vsc-accent">*</strong> <span>{i18n.t('cron.symAny')}</span></div>
          <div><strong class="text-vsc-accent">,</strong> <span>{i18n.t('cron.symList')}</span></div>
          <div><strong class="text-vsc-accent">-</strong> <span>{i18n.t('cron.symRange')}</span></div>
          <div><strong class="text-vsc-accent">/</strong> <span>{i18n.t('cron.symStep')}</span></div>
          <div class="col-span-2"><strong class="text-vsc-accent">@hourly / @daily / @weekly / @monthly</strong></div>
        </div>
      </details>

      <!-- Bottom Action Bar -->
      <div class="vsc-card p-2 flex items-center justify-end gap-1.5">
        <button
          type="button"
          onclick={() => {
            const v = draft.input.trim();
            if (v) onInsert(v);
          }}
          class="px-2 py-1 text-[11px] vsc-btn-sec cursor-pointer whitespace-nowrap"
          title={i18n.t('common.insert')}
        >
          ↵{#if isWide}<span class="ml-1">{i18n.t('common.insert')}</span>{/if}
        </button>
        <button
          type="button"
          onclick={() => {
            const v = draft.input.trim();
            if (v) onCopy(v);
          }}
          class="px-2 py-1 text-[11px] vsc-btn-primary cursor-pointer whitespace-nowrap"
          title={i18n.t('common.copy')}
        >
          📋<span class="ml-1">{i18n.t('common.copy')}</span>
        </button>
      </div>
    </div>
  </div>
</div>
