<script lang="ts">
  import type { PanelDraftState } from '@shared/protocol';
  import type { FlatSettingKey, InlineToolkitSettings } from '@shared/settings';
  import { parseWallClockString } from '@shared/tools/timestamp';
  import {
    formatIanaZoneWithOffset,
    formatInZone,
    formatUtcOffset,
    getAllIanaTimezones,
    getDstStatus,
    getTimezoneDisplayName,
    getTimezoneOffsetMinutes,
    searchTimezones,
    TIMEZONE_CITY_META,
    wallClockToUtcDate,
  } from '@shared/tools/timezone';
  import { i18n } from '../lib/i18n.svelte';

  type TimezoneDraft = NonNullable<PanelDraftState['timezone']>;

  interface Props {
    settings: InlineToolkitSettings;
    isWide: boolean;
    draft: TimezoneDraft;
    onDraftChange: (next: TimezoneDraft) => void;
    onUpdateSetting: (key: FlatSettingKey, value: unknown) => void;
    onCopy: (text: string) => void;
    onInsert: (text: string) => void;
  }

  let { settings, isWide, draft, onDraftChange, onUpdateSetting, onCopy, onInsert }: Props = $props();

  let searchQuery = $state('');
  let dropdownOpen = $state(false);

  const allIanaZones = getAllIanaTimezones();
  const popularZoneIds = TIMEZONE_CITY_META.map((m) => m.id);
  const popularSet = new Set(popularZoneIds);
  const remainingZones = allIanaZones.filter((z) => !popularSet.has(z));

  function updateDraft(patch: Partial<TimezoneDraft>): void {
    onDraftChange({ ...draft, ...patch });
  }

  const parsedBaseWall = $derived(parseWallClockString(draft.baseDateTime));
  const validBaseUtcDate = $derived.by(() => {
    if (!parsedBaseWall) return null;
    const resolved = wallClockToUtcDate(parsedBaseWall, draft.baseZone);
    return Number.isNaN(resolved.getTime()) ? null : resolved;
  });
  const offsetRefDate = $derived(validBaseUtcDate ?? new Date());

  const searchMatches = $derived(searchTimezones(searchQuery, i18n.locale, 50, allIanaZones));

  function handleSetNow(): void {
    const formatted = formatInZone(new Date(), draft.baseZone, false);
    updateDraft({ baseDateTime: formatted });
  }

  function addCompareZone(tzId: string): void {
    if (!draft.compareIds.includes(tzId)) {
      updateDraft({ compareIds: [...draft.compareIds, tzId] });
    }
    searchQuery = '';
    dropdownOpen = false;
  }

  function removeCompareZone(tzId: string): void {
    updateDraft({ compareIds: draft.compareIds.filter((id) => id !== tzId) });
  }

  function toggleFavorite(tzId: string): void {
    const current = settings.time.favoriteTimezones;
    const next = current.includes(tzId)
      ? current.filter((id) => id !== tzId)
      : [...current, tzId];
    onUpdateSetting('time.favoriteTimezones', next);
  }
</script>

<div class="space-y-2.5">
  <!-- Base Time & Timezone Card -->
  <div class="vsc-card p-2.5 space-y-2">
    <div class="flex items-center justify-between gap-2">
      <span class="text-xs font-medium truncate text-vsc-fg">{i18n.t('tz.baseLabel')}</span>
      <button
        type="button"
        onclick={handleSetNow}
        class="text-[11px] px-2 py-0.5 rounded vsc-btn-primary cursor-pointer whitespace-nowrap shrink-0"
      >
        {i18n.t('tz.setNow')}
      </button>
    </div>

    <div class="grid grid-cols-1 gap-2">
      <input
        type="text"
        value={draft.baseDateTime}
        oninput={(e) =>
          updateDraft({ baseDateTime: (e.currentTarget as HTMLInputElement).value })}
        placeholder={i18n.t('ts.dateInputPlaceholder')}
        class="w-full px-2 py-1.5 text-xs font-mono vsc-input"
      />
      {#if draft.baseDateTime.trim() && !parsedBaseWall}
        <div class="text-[11px] text-vsc-error">{i18n.t('ts.invalidDate')}</div>
      {/if}
      <select
        value={draft.baseZone}
        onchange={(e) =>
          updateDraft({ baseZone: (e.currentTarget as HTMLSelectElement).value })}
        class="w-full px-2 py-1.5 text-xs vsc-input cursor-pointer"
      >
        {#if !allIanaZones.includes(draft.baseZone)}
          <option value={draft.baseZone}>{formatIanaZoneWithOffset(draft.baseZone, offsetRefDate)}</option>
        {/if}
        <optgroup label={i18n.t('ts.groupPopular')}>
          {#each popularZoneIds as tzId (tzId)}
            <option value={tzId}>
              {getTimezoneDisplayName(tzId, i18n.locale)} ({tzId} · {formatUtcOffset(getTimezoneOffsetMinutes(offsetRefDate, tzId))})
            </option>
          {/each}
        </optgroup>
        <optgroup label={i18n.t('ts.groupAll')}>
          {#each remainingZones as tzId (tzId)}
            <option value={tzId}>{formatIanaZoneWithOffset(tzId, offsetRefDate)}</option>
          {/each}
        </optgroup>
      </select>
    </div>
  </div>

  <!-- Multilingual Timezone Search Box -->
  <div class="relative">
    <input
      type="text"
      value={searchQuery}
      onfocus={() => (dropdownOpen = true)}
      oninput={(e) => {
        searchQuery = (e.currentTarget as HTMLInputElement).value;
        dropdownOpen = true;
      }}
      onblur={() => window.setTimeout(() => (dropdownOpen = false), 150)}
      placeholder={i18n.t('tz.searchPlaceholder')}
      class="w-full px-2.5 py-1.5 text-xs vsc-input"
      autocomplete="off"
    />

    {#if dropdownOpen}
      <div
        class="absolute left-0 right-0 top-[34px] z-30 rounded-md shadow-xl border border-vsc-widget-border bg-vsc-widget max-h-52 overflow-y-auto py-1"
      >
        {#if searchMatches.length > 0}
          {#each searchMatches as item (item.id)}
            {@const exists = draft.compareIds.includes(item.id)}
            {@const offsetStr = formatUtcOffset(getTimezoneOffsetMinutes(offsetRefDate, item.id))}
            <button
              type="button"
              onmousedown={() => addCompareZone(item.id)}
              class="w-full px-3 py-1.5 text-left text-xs flex items-center justify-between gap-2 hover:bg-vsc-hover cursor-pointer"
              class:opacity-55={exists}
            >
              <div class="truncate">
                <span class="font-medium text-vsc-fg">{item.displayName}</span>
                <span class="ml-1.5 text-[10px] font-mono text-vsc-muted">
                  {item.id} · {offsetStr}
                </span>
              </div>
              <span class="text-[10px] shrink-0 text-vsc-accent">
                {exists ? i18n.t('tz.added') : i18n.t('tz.add')}
              </span>
            </button>
          {/each}
        {:else}
          <div class="px-3 py-2 text-xs text-vsc-muted">{i18n.t('tz.noMatch')}</div>
        {/if}
      </div>
    {/if}
  </div>

  <!-- Starred Sync Tip -->
  <div class="text-[11px] px-2 py-1.5 rounded flex items-center gap-1.5 bg-vsc-hover border border-vsc-border text-vsc-fg">
    <span class="shrink-0 text-vsc-star">★</span>
    <span class="leading-snug">{i18n.t('tz.favTip')}</span>
  </div>

  <!-- Comparison Cards -->
  {#if validBaseUtcDate}
    <div class="grid gap-2" class:grid-cols-2={isWide} class:grid-cols-1={!isWide}>
      {#each draft.compareIds as tzId (tzId)}
        {@const starred = settings.time.favoriteTimezones.includes(tzId)}
        {@const formatted = formatInZone(validBaseUtcDate, tzId, false)}
        {@const spaceIdx = formatted.indexOf(' ')}
        {@const dateStr = spaceIdx >= 0 ? formatted.slice(0, spaceIdx) : ''}
        {@const timeStr = spaceIdx >= 0 ? formatted.slice(spaceIdx + 1) : formatted}
        {@const offsetStr = formatUtcOffset(getTimezoneOffsetMinutes(validBaseUtcDate, tzId))}
        {@const dst = getDstStatus(validBaseUtcDate, tzId)}
      <div class="vsc-card p-2 space-y-1">
        <div class="flex items-center justify-between gap-1.5">
          <div class="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              onclick={() => toggleFavorite(tzId)}
              class="text-sm leading-none cursor-pointer shrink-0"
              class:text-vsc-star={starred}
              class:text-vsc-muted={!starred}
              title={tzId}
            >
              {starred ? '★' : '☆'}
            </button>
            <span class="font-medium text-xs truncate text-vsc-fg" title={tzId}>
              {getTimezoneDisplayName(tzId, i18n.locale)}
            </span>
          </div>
          <div class="flex items-center gap-1 shrink-0">
            <span class="text-[10px] font-mono px-1 py-0.5 rounded bg-vsc-sidebar text-vsc-muted">
              {offsetStr}
            </span>
            <button
              type="button"
              onclick={() => removeCompareZone(tzId)}
              class="text-[11px] opacity-60 hover:opacity-100 cursor-pointer px-1 text-vsc-fg"
              aria-label="Remove"
            >
              ✕
            </button>
          </div>
        </div>

        <div class="flex items-center justify-between gap-1.5">
          <div class="min-w-0 truncate">
            <span class="font-mono text-sm font-semibold text-vsc-fg">{timeStr}</span>
            {#if dateStr}
              <span class="font-mono text-[11px] ml-1 text-vsc-muted">{dateStr}</span>
            {/if}
            {#if dst}
              <span class="ml-1 text-[9px] px-1 py-0.5 rounded bg-vsc-badge-bg text-vsc-badge-fg">
                {i18n.t(dst === 'dst' ? 'tz.dst' : 'tz.std')}
              </span>
            {/if}
          </div>
          <div class="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onclick={() => onInsert(formatted)}
              class="px-1.5 py-0.5 text-[11px] vsc-btn-sec cursor-pointer"
              title={i18n.t('common.insert')}
            >
              ↵{#if isWide}<span class="ml-1">{i18n.t('common.insert')}</span>{/if}
            </button>
            <button
              type="button"
              onclick={() => onCopy(formatted)}
              class="px-1.5 py-0.5 text-[11px] vsc-btn-sec cursor-pointer"
              title={i18n.t('common.copy')}
            >
              📋{#if isWide}<span class="ml-1">{i18n.t('common.copy')}</span>{/if}
            </button>
          </div>
        </div>
      </div>
      {/each}
    </div>
  {:else if draft.baseDateTime.trim()}
    <div class="vsc-card p-3 text-xs text-vsc-error">{i18n.t('ts.invalidDate')}</div>
  {/if}
</div>
