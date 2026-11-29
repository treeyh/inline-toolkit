<script lang="ts">
  import type { PanelDraftState } from '@shared/protocol';
  import type { InlineToolkitSettings, TimestampQuickUnit } from '@shared/settings';
  import {
    convertDateToTimestamps,
    formatRelativeAndWeekday,
    parseTimestampInput,
    parseWallClockString,
    type TimestampInputUnit,
    type TimestampUnit,
  } from '@shared/tools/timestamp';
  import {
    formatDateWithPattern,
    formatInZone,
    formatIsoWithOffset,
    formatUtcOffset,
    getAllIanaTimezones,
    getDstStatus,
    getSystemTimezone,
    getTimezoneDisplayName,
    getTimezoneOffsetMinutes,
    LOCAL_TIMEZONE_SENTINEL,
    resolveIanaZone,
    TIMEZONE_CITY_META,
    wallClockToUtcDate,
  } from '@shared/tools/timezone';
  import { i18n } from '../lib/i18n.svelte';

  type TimestampDraft = NonNullable<PanelDraftState['timestamp']>;

  interface Props {
    settings: InlineToolkitSettings;
    isWide: boolean;
    draft: TimestampDraft;
    onDraftChange: (next: TimestampDraft) => void;
    onCopy: (text: string) => void;
    onInsert: (text: string) => void;
    onToast: (message: string) => void;
  }

  let { settings, isWide, draft, onDraftChange, onCopy, onInsert, onToast }: Props = $props();

  let liveRunning = $state(true);
  let liveUnit = $state<TimestampQuickUnit>('ms');
  let liveMs = $state<number>(Date.now());
  let lastSettingUnit = $state<TimestampQuickUnit | null>(null);

  $effect(() => {
    const incomingUnit = settings.time.defaultUnit;
    if (lastSettingUnit !== incomingUnit) {
      liveUnit = incomingUnit;
      lastSettingUnit = incomingUnit;
    }
  });

  $effect(() => {
    if (!liveRunning) return;
    liveMs = Date.now();
    const interval = liveUnit === 'ms' ? 80 : 1000;
    const timer = window.setInterval(() => {
      liveMs = Date.now();
    }, interval);
    return () => window.clearInterval(timer);
  });

  const liveDisplayValue = $derived(
    liveUnit === 'ms' ? String(liveMs) : String(Math.floor(liveMs / 1000))
  );

  const allIanaZones = getAllIanaTimezones();
  const popularZoneIds = TIMEZONE_CITY_META.map((m) => m.id);
  const popularSet = new Set(popularZoneIds);

  const localTz = getSystemTimezone();

  const parsedTs = $derived(parseTimestampInput(draft.tsInput, draft.tsUnit));
  const toDateRef = $derived(parsedTs?.date ?? new Date());

  const parsedWall = $derived(parseWallClockString(draft.dateInput));
  const resolvedSourceIana = $derived(resolveIanaZone(draft.sourceTz));
  const wallUtcDate = $derived.by(() => {
    if (!parsedWall) return null;
    const d = wallClockToUtcDate(parsedWall, resolvedSourceIana);
    return Number.isNaN(d.getTime()) ? null : d;
  });
  const toTsRef = $derived(wallUtcDate ?? new Date());

  function updateDraft(patch: Partial<TimestampDraft>): void {
    onDraftChange({ ...draft, ...patch });
  }

  function formatZoneMetaBadge(selectVal: string, refDate: Date): string {
    const iana = resolveIanaZone(selectVal);
    const off = formatUtcOffset(getTimezoneOffsetMinutes(refDate, iana));
    const dst = getDstStatus(refDate, iana);
    return dst ? `${off} · ${i18n.t(dst === 'dst' ? 'tz.dst' : 'tz.std')}` : off;
  }

  function formatZoneOptionLabel(tzId: string, refDate: Date, starred: boolean): string {
    const name = getTimezoneDisplayName(tzId, i18n.locale);
    const off = formatUtcOffset(getTimezoneOffsetMinutes(refDate, tzId));
    const dst = getDstStatus(refDate, tzId);
    const dstText = dst ? ` · ${i18n.t(dst === 'dst' ? 'tz.dst' : 'tz.std')}` : '';
    return `${starred ? '★ ' : ''}${name} (${tzId} · ${off}${dstText})`;
  }

  function getZoneLabel(selectVal: string): string {
    const resolved = resolveIanaZone(selectVal);
    if (selectVal === LOCAL_TIMEZONE_SENTINEL) {
      return `${i18n.t('ts.localSystem')} (${resolved})`;
    }
    return getTimezoneDisplayName(resolved, i18n.locale);
  }

  function unitLabel(unit: TimestampUnit): string {
    switch (unit) {
      case 's':
        return i18n.t('ts.unitS');
      case 'ms':
        return i18n.t('ts.unitMs');
      case 'us':
        return i18n.t('ts.unitUs');
      case 'ns':
        return i18n.t('ts.unitNs');
    }
  }

  const targetTzBadge = $derived(formatZoneMetaBadge(draft.targetTz, toDateRef));
  const sourceTzBadge = $derived(formatZoneMetaBadge(draft.sourceTz, toTsRef));

  const favZones = $derived(settings.time.favoriteTimezones);
  const favSet = $derived(new Set(favZones));
  const nonFavPopular = $derived(popularZoneIds.filter((id) => !favSet.has(id)));
  const remainingIana = $derived(
    allIanaZones.filter((id) => !favSet.has(id) && !popularSet.has(id))
  );

  const toDateCards = $derived.by(() => {
    if (!parsedTs) return [];
    const targetIana = resolveIanaZone(draft.targetTz);
    const targetLabel = getZoneLabel(draft.targetTz);
    const targetOff = formatUtcOffset(getTimezoneOffsetMinutes(parsedTs.date, targetIana));

    const cards: Array<{ title: string; value: string; action: boolean }> = [
      {
        title: i18n.t('ts.formattedInTz', { tz: targetLabel }),
        value: formatDateWithPattern(parsedTs.date, targetIana, settings.time.defaultFormat),
        action: true,
      },
      {
        title: i18n.t('ts.isoWithOffset', { off: targetOff }),
        value: formatIsoWithOffset(parsedTs.date, targetIana),
        action: true,
      },
      {
        title: i18n.t('ts.isoUtc'),
        value: parsedTs.date.toISOString(),
        action: true,
      },
      {
        title: i18n.t('ts.relative'),
        value: formatRelativeAndWeekday(parsedTs.date, i18n.locale, Date.now(), targetIana),
        action: false,
      },
    ];

    if (parsedTs.subMsNanos > 0) {
      cards.splice(3, 0, {
        title: i18n.t('ts.subMs'),
        value: `+${String(parsedTs.subMsNanos).padStart(6, '0')} ns`,
        action: false,
      });
    }

    return cards;
  });

  const toTsCards = $derived.by(() => {
    if (!wallUtcDate || Number.isNaN(wallUtcDate.getTime())) return [];
    const out = convertDateToTimestamps(wallUtcDate);
    return [
      { title: i18n.t('ts.sec'), value: out.sec, action: true },
      { title: i18n.t('ts.ms'), value: out.ms, action: true },
      { title: i18n.t('ts.us'), value: out.us, action: true },
      { title: i18n.t('ts.ns'), value: out.ns, action: true },
      { title: i18n.t('ts.resolvedUtc'), value: out.utcIso, action: true },
      {
        title: i18n.t('ts.resolvedTzIso'),
        value: formatIsoWithOffset(wallUtcDate, resolvedSourceIana),
        action: true,
      },
    ];
  });

  const nativePickerValue = $derived(
    wallUtcDate ? formatInZone(wallUtcDate, resolvedSourceIana, false).replace(' ', 'T') : ''
  );

  function handleSwap(): void {
    if (draft.direction === 'toDate') {
      const carry = parsedTs?.date ?? new Date();
      const nextSourceTz = draft.targetTz;
      const sourceIana = resolveIanaZone(nextSourceTz);
      const hasMs = carry.getMilliseconds() !== 0;
      updateDraft({
        direction: 'toTs',
        sourceTz: nextSourceTz,
        dateInput: formatInZone(carry, sourceIana, hasMs),
      });
    } else {
      const carry = wallUtcDate ?? new Date();
      const nextTargetTz = draft.sourceTz;
      const useMs = settings.time.defaultUnit === 'ms' || carry.getMilliseconds() !== 0;
      updateDraft({
        direction: 'toDate',
        targetTz: nextTargetTz,
        tsInput: useMs ? String(carry.getTime()) : String(Math.floor(carry.getTime() / 1000)),
        tsUnit: 'auto',
      });
    }
    onToast(i18n.t('toast.swapped'));
  }

  function handleNowTimestamp(): void {
    const now = Date.now();
    const val = settings.time.defaultUnit === 'ms' ? String(now) : String(Math.floor(now / 1000));
    updateDraft({ tsInput: val, tsUnit: 'auto' });
  }

  function handleNowDate(): void {
    const sourceIana = resolveIanaZone(draft.sourceTz);
    updateDraft({ dateInput: formatInZone(new Date(), sourceIana, false) });
  }

  let datePickerEl = $state<HTMLInputElement | undefined>(undefined);

  function openDatePicker(): void {
    if (!datePickerEl) return;
    if (typeof datePickerEl.showPicker === 'function') {
      try {
        datePickerEl.showPicker();
        return;
      } catch {
        // Fallback when showPicker is unavailable or restricted
      }
    }
    datePickerEl.focus();
    datePickerEl.click();
  }

  function handleNativePicker(e: Event): void {
    const val = (e.currentTarget as HTMLInputElement).value;
    if (!val) return;
    const formatted = val.replace('T', ' ');
    updateDraft({ dateInput: formatted.length === 16 ? `${formatted}:00` : formatted });
  }
</script>

<div class="space-y-2.5">
  <!-- Live Current Unix Timestamp Card -->
  <div class="vsc-card p-2.5 space-y-1.5">
    <div class="flex items-center justify-between gap-2">
      <div class="flex items-center gap-1.5 min-w-0">
        <span
          class="w-1.5 h-1.5 rounded-full shrink-0"
          class:bg-emerald-500={liveRunning}
          class:bg-amber-500={!liveRunning}
        ></span>
        <span class="text-[11px] truncate text-vsc-muted">{i18n.t('ts.liveLabel')}</span>
      </div>
      <div class="inline-flex p-0.5 rounded border border-vsc-border bg-vsc-sidebar shrink-0">
        <button
          type="button"
          onclick={() => (liveUnit = 's')}
          class="px-1.5 py-0.5 text-[10px] font-mono font-medium rounded cursor-pointer transition-colors"
          class:bg-vsc-accent={liveUnit === 's'}
          class:text-vsc-accent-fg={liveUnit === 's'}
          class:text-vsc-muted={liveUnit !== 's'}
        >
          s
        </button>
        <button
          type="button"
          onclick={() => (liveUnit = 'ms')}
          class="px-1.5 py-0.5 text-[10px] font-mono font-medium rounded cursor-pointer transition-colors"
          class:bg-vsc-accent={liveUnit === 'ms'}
          class:text-vsc-accent-fg={liveUnit === 'ms'}
          class:text-vsc-muted={liveUnit !== 'ms'}
        >
          ms
        </button>
      </div>
    </div>

    <div class="flex items-center justify-between gap-2">
      <span class="font-mono text-sm font-semibold select-all truncate text-vsc-fg">
        {liveDisplayValue}
      </span>
      <div class="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onclick={() => (liveRunning = !liveRunning)}
          class="px-2 py-1 text-[11px] vsc-btn-sec cursor-pointer whitespace-nowrap"
        >
          {liveRunning ? i18n.t('ts.pause') : i18n.t('ts.resume')}
        </button>
        <button
          type="button"
          onclick={() => onInsert(liveDisplayValue)}
          class="px-2 py-1 text-[11px] vsc-btn-sec cursor-pointer whitespace-nowrap"
          title={i18n.t('common.insert')}
        >
          ↵{#if isWide}<span class="ml-1">{i18n.t('common.insert')}</span>{/if}
        </button>
        <button
          type="button"
          onclick={() => onCopy(liveDisplayValue)}
          class="px-2 py-1 text-[11px] vsc-btn-sec cursor-pointer whitespace-nowrap"
          title={i18n.t('common.copy')}
        >
          📋{#if isWide}<span class="ml-1">{i18n.t('common.copy')}</span>{/if}
        </button>
      </div>
    </div>
  </div>

  <!-- Bidirectional Tabs + Swap Button -->
  <div class="flex items-center gap-1.5">
    <div class="flex-1 grid grid-cols-2 p-0.5 rounded-md border border-vsc-border bg-vsc-editor">
      <button
        type="button"
        onclick={() => updateDraft({ direction: 'toDate' })}
        class="py-1 text-xs font-medium rounded cursor-pointer transition-colors truncate px-1.5"
        class:bg-vsc-accent={draft.direction === 'toDate'}
        class:text-vsc-accent-fg={draft.direction === 'toDate'}
        class:text-vsc-muted={draft.direction !== 'toDate'}
      >
        {i18n.t('ts.tabToDate')}
      </button>
      <button
        type="button"
        onclick={() => updateDraft({ direction: 'toTs' })}
        class="py-1 text-xs font-medium rounded cursor-pointer transition-colors truncate px-1.5"
        class:bg-vsc-accent={draft.direction === 'toTs'}
        class:text-vsc-accent-fg={draft.direction === 'toTs'}
        class:text-vsc-muted={draft.direction !== 'toTs'}
      >
        {i18n.t('ts.tabToTs')}
      </button>
    </div>
    <button
      type="button"
      onclick={handleSwap}
      class="px-2 py-1.5 text-xs font-semibold vsc-btn-sec cursor-pointer shrink-0"
      title={i18n.t('ts.swapTitle')}
    >
      ⇅
    </button>
  </div>

  {#if draft.direction === 'toDate'}
    <!-- Direction A: Timestamp -> Date -->
    <div class="space-y-2.5">
      <div class="vsc-card p-2.5 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <label for="ts-input" class="text-xs font-medium truncate text-vsc-fg">
            {i18n.t('ts.inputLabel')}
          </label>
          <div class="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onclick={handleNowTimestamp}
              class="text-[11px] px-2 py-0.5 rounded vsc-btn-primary cursor-pointer whitespace-nowrap"
            >
              {i18n.t('ts.now')}
            </button>
            <button
              type="button"
              onclick={() => updateDraft({ tsInput: '' })}
              class="text-[11px] px-2 py-0.5 rounded vsc-btn-sec cursor-pointer whitespace-nowrap"
            >
              {i18n.t('common.clear')}
            </button>
          </div>
        </div>

        <div class="flex items-center gap-1.5">
          <input
            id="ts-input"
            type="text"
            value={draft.tsInput}
            oninput={(e) => updateDraft({ tsInput: (e.currentTarget as HTMLInputElement).value })}
            placeholder={i18n.t('ts.inputPlaceholder')}
            class="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono vsc-input"
          />
          <select
            value={draft.tsUnit}
            onchange={(e) =>
              updateDraft({
                tsUnit: (e.currentTarget as HTMLSelectElement).value as TimestampInputUnit,
              })}
            class="vsc-input px-1.5 py-1.5 text-[11px] cursor-pointer shrink-0"
          >
            <option value="auto">{i18n.t('ts.unitAuto')}</option>
            <option value="s">{i18n.t('ts.unitS')}</option>
            <option value="ms">{i18n.t('ts.unitMs')}</option>
            <option value="us">{i18n.t('ts.unitUs')}</option>
            <option value="ns">{i18n.t('ts.unitNs')}</option>
          </select>
        </div>

        <div class="space-y-1 pt-1.5 border-t border-vsc-border">
          <div class="flex items-center justify-between gap-2 text-[11px]">
            <span class="truncate text-vsc-muted">{i18n.t('ts.targetTz')}</span>
            <span class="font-mono text-[10px] px-1.5 py-0.5 rounded shrink-0 bg-vsc-badge-bg text-vsc-badge-fg">
              {targetTzBadge}
            </span>
          </div>
          <select
            value={draft.targetTz}
            onchange={(e) =>
              updateDraft({ targetTz: (e.currentTarget as HTMLSelectElement).value })}
            class="w-full px-2 py-1.5 text-xs vsc-input cursor-pointer"
          >
            <option value={LOCAL_TIMEZONE_SENTINEL}>
              {i18n.t('ts.localSystem')} · {localTz} ({formatZoneMetaBadge(LOCAL_TIMEZONE_SENTINEL, toDateRef)})
            </option>
            {#if favZones.length > 0}
              <optgroup label={i18n.t('ts.groupFavorites')}>
                {#each favZones as tzId (tzId)}
                  <option value={tzId}>{formatZoneOptionLabel(tzId, toDateRef, true)}</option>
                {/each}
              </optgroup>
            {/if}
            <optgroup label={i18n.t('ts.groupPopular')}>
              {#each nonFavPopular as tzId (tzId)}
                <option value={tzId}>{formatZoneOptionLabel(tzId, toDateRef, false)}</option>
              {/each}
            </optgroup>
            <optgroup label={i18n.t('ts.groupAll')}>
              {#each remainingIana as tzId (tzId)}
                <option value={tzId}>{tzId}</option>
              {/each}
            </optgroup>
          </select>
        </div>

        {#if draft.tsInput.trim()}
          <div class="text-[11px] truncate text-vsc-muted">
            {#if parsedTs}
              {#if parsedTs.detectedBy === 'dateString'}
                {i18n.t('ts.detectedDate')}
              {:else if parsedTs.detectedBy === 'auto'}
                {i18n.t('ts.detectedAuto', { unit: unitLabel(parsedTs.actualUnit) })}
              {:else}
                {i18n.t('ts.detectedManual', { unit: unitLabel(parsedTs.actualUnit) })}
              {/if}
            {:else}
              <span class="text-vsc-error">{i18n.t('ts.invalid')}</span>
            {/if}
          </div>
        {/if}
      </div>

      {#if draft.tsInput.trim()}
        <div class="space-y-2">
          <div class="text-[11px] font-medium flex items-center gap-2 text-vsc-muted">
            <span>{i18n.t('ts.resultsTitle')}</span>
            <span class="flex-1 h-px bg-vsc-border"></span>
          </div>

          {#if parsedTs}
            <div class="grid gap-2" class:grid-cols-2={isWide} class:grid-cols-1={!isWide}>
              {#each toDateCards as card (card.title)}
                <div class="vsc-card p-2 flex items-center justify-between gap-2">
                  <div class="min-w-0 flex-1">
                    <div class="text-[11px] truncate text-vsc-muted">{card.title}</div>
                    <div class="font-mono text-xs mt-0.5 truncate select-all text-vsc-fg">
                      {card.value}
                    </div>
                  </div>
                  {#if card.action}
                    <div class="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onclick={() => onInsert(card.value)}
                        class="px-1.5 py-1 text-[11px] vsc-btn-sec cursor-pointer"
                        title={i18n.t('common.insert')}
                      >
                        ↵{#if isWide}<span class="ml-1">{i18n.t('common.insert')}</span>{/if}
                      </button>
                      <button
                        type="button"
                        onclick={() => onCopy(card.value)}
                        class="px-1.5 py-1 text-[11px] vsc-btn-sec cursor-pointer"
                        title={i18n.t('common.copy')}
                      >
                        📋{#if isWide}<span class="ml-1">{i18n.t('common.copy')}</span>{/if}
                      </button>
                    </div>
                  {/if}
                </div>
              {/each}
            </div>
          {:else}
            <div class="vsc-card p-3 text-xs text-vsc-error">{i18n.t('ts.invalid')}</div>
          {/if}
        </div>
      {/if}
    </div>
  {:else}
    <!-- Direction B: Date -> Timestamp -->
    <div class="space-y-2.5">
      <div class="vsc-card p-2.5 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <label for="ts-date-input" class="text-xs font-medium truncate text-vsc-fg">
            {i18n.t('ts.dateInputLabel')}
          </label>
          <div class="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onclick={handleNowDate}
              class="text-[11px] px-2 py-0.5 rounded vsc-btn-primary cursor-pointer whitespace-nowrap"
            >
              {i18n.t('ts.now')}
            </button>
            <button
              type="button"
              onclick={() => updateDraft({ dateInput: '' })}
              class="text-[11px] px-2 py-0.5 rounded vsc-btn-sec cursor-pointer whitespace-nowrap"
            >
              {i18n.t('common.clear')}
            </button>
          </div>
        </div>

        <div class="flex items-center gap-1.5">
          <input
            id="ts-date-input"
            type="text"
            value={draft.dateInput}
            oninput={(e) =>
              updateDraft({ dateInput: (e.currentTarget as HTMLInputElement).value })}
            placeholder={i18n.t('ts.dateInputPlaceholder')}
            class="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono vsc-input"
          />
          <div class="relative shrink-0">
            <button
              type="button"
              onclick={openDatePicker}
              class="px-2 py-1.5 text-xs vsc-btn-sec cursor-pointer flex items-center justify-center"
              title={i18n.t('ts.pickDate')}
              aria-label={i18n.t('ts.pickDate')}
            >
              📅
            </button>
            <input
              bind:this={datePickerEl}
              type="datetime-local"
              step="1"
              tabindex="-1"
              aria-hidden="true"
              value={nativePickerValue}
              onchange={handleNativePicker}
              class="absolute inset-0 opacity-0 pointer-events-none w-full h-full"
            />
          </div>
        </div>

        <div class="space-y-1 pt-1.5 border-t border-vsc-border">
          <div class="flex items-center justify-between gap-2 text-[11px]">
            <span class="truncate text-vsc-muted">{i18n.t('ts.sourceTz')}</span>
            <span class="font-mono text-[10px] px-1.5 py-0.5 rounded shrink-0 bg-vsc-badge-bg text-vsc-badge-fg">
              {sourceTzBadge}
            </span>
          </div>
          <select
            value={draft.sourceTz}
            onchange={(e) =>
              updateDraft({ sourceTz: (e.currentTarget as HTMLSelectElement).value })}
            class="w-full px-2 py-1.5 text-xs vsc-input cursor-pointer"
          >
            <option value={LOCAL_TIMEZONE_SENTINEL}>
              {i18n.t('ts.localSystem')} · {localTz} ({formatZoneMetaBadge(LOCAL_TIMEZONE_SENTINEL, toTsRef)})
            </option>
            {#if favZones.length > 0}
              <optgroup label={i18n.t('ts.groupFavorites')}>
                {#each favZones as tzId (tzId)}
                  <option value={tzId}>{formatZoneOptionLabel(tzId, toTsRef, true)}</option>
                {/each}
              </optgroup>
            {/if}
            <optgroup label={i18n.t('ts.groupPopular')}>
              {#each nonFavPopular as tzId (tzId)}
                <option value={tzId}>{formatZoneOptionLabel(tzId, toTsRef, false)}</option>
              {/each}
            </optgroup>
            <optgroup label={i18n.t('ts.groupAll')}>
              {#each remainingIana as tzId (tzId)}
                <option value={tzId}>{tzId}</option>
              {/each}
            </optgroup>
          </select>
        </div>

        {#if draft.dateInput.trim()}
          <div class="text-[11px] truncate text-vsc-muted">
            {#if wallUtcDate}
              {i18n.t('ts.dateParsedOk', {
                tz: getZoneLabel(draft.sourceTz),
                off: formatUtcOffset(getTimezoneOffsetMinutes(wallUtcDate, resolvedSourceIana)),
              })}
            {:else}
              <span class="text-vsc-error">{i18n.t('ts.invalidDate')}</span>
            {/if}
          </div>
        {/if}
      </div>

      {#if draft.dateInput.trim()}
        <div class="space-y-2">
          <div class="text-[11px] font-medium flex items-center gap-2 text-vsc-muted">
            <span>{i18n.t('ts.resultsTitle')}</span>
            <span class="flex-1 h-px bg-vsc-border"></span>
          </div>

          {#if wallUtcDate}
            <div class="grid gap-2" class:grid-cols-2={isWide} class:grid-cols-1={!isWide}>
              {#each toTsCards as card (card.title)}
                <div class="vsc-card p-2 flex items-center justify-between gap-2">
                  <div class="min-w-0 flex-1">
                    <div class="text-[11px] truncate text-vsc-muted">{card.title}</div>
                    <div class="font-mono text-xs mt-0.5 truncate select-all text-vsc-fg">
                      {card.value}
                    </div>
                  </div>
                  <div class="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onclick={() => onInsert(card.value)}
                      class="px-1.5 py-1 text-[11px] vsc-btn-sec cursor-pointer"
                      title={i18n.t('common.insert')}
                    >
                      ↵{#if isWide}<span class="ml-1">{i18n.t('common.insert')}</span>{/if}
                    </button>
                    <button
                      type="button"
                      onclick={() => onCopy(card.value)}
                      class="px-1.5 py-1 text-[11px] vsc-btn-sec cursor-pointer"
                      title={i18n.t('common.copy')}
                    >
                      📋{#if isWide}<span class="ml-1">{i18n.t('common.copy')}</span>{/if}
                    </button>
                  </div>
                </div>
              {/each}
            </div>
          {:else}
            <div class="vsc-card p-3 text-xs text-vsc-error">{i18n.t('ts.invalidDate')}</div>
          {/if}
        </div>
      {/if}
    </div>
  {/if}
</div>
