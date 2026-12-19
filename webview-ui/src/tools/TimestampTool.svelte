<script lang="ts">
  import { tick } from 'svelte';
  import type { PanelDraftState } from '@shared/protocol';
  import type { InlineToolkitSettings, TimestampQuickUnit } from '@shared/settings';
  import {
    computeTimeAddSub,
    computeTimeDiff,
    convertDateToTimestamps,
    formatRelativeAndWeekday,
    parseTimestampInput,
    parseWallClockString,
    type TimeOffsetSpec,
    type TimestampCalcOp,
    type TimestampCalcTab,
    type TimestampDirection,
    type TimestampInputUnit,
    type TimestampUnit,
  } from '@shared/tools/timestamp';
  import {
    formatDateWithPattern,
    formatIanaZoneWithOffset,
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
  import { extractDateParts } from '@shared/timezoneCore';
  import { i18n } from '../lib/i18n.svelte';

  type TimestampDraft = NonNullable<PanelDraftState['timestamp']>;

  interface Props {
    settings: InlineToolkitSettings;
    isWide: boolean;
    drawerOpen?: boolean;
    draft: TimestampDraft;
    onDraftChange: (next: TimestampDraft) => void;
    onCopy: (text: string) => void;
    onInsert: (text: string) => void;
  }

  const DEFAULT_OFFSET: TimeOffsetSpec = { y: 0, mo: 0, w: 0, d: 7, h: 0, m: 0, s: 0, ms: 0 };
  const ZERO_OFFSET: TimeOffsetSpec = { y: 0, mo: 0, w: 0, d: 0, h: 0, m: 0, s: 0, ms: 0 };

  const ADD_PRESETS: ReadonlyArray<{
    label: string;
    op: TimestampCalcOp;
    field: keyof TimeOffsetSpec;
    amount: number;
  }> = [
    { label: '+15m', op: 'add', field: 'm', amount: 15 },
    { label: '+1h', op: 'add', field: 'h', amount: 1 },
    { label: '+24h', op: 'add', field: 'h', amount: 24 },
    { label: '+7d', op: 'add', field: 'd', amount: 7 },
    { label: '+30d', op: 'add', field: 'd', amount: 30 },
    { label: '+1y', op: 'add', field: 'y', amount: 1 },
    { label: '-7d', op: 'sub', field: 'd', amount: 7 },
  ];

  const OFFSET_FIELDS: ReadonlyArray<{ key: keyof TimeOffsetSpec; labelKey: string }> = [
    { key: 'y', labelKey: 'ts.unitYear' },
    { key: 'mo', labelKey: 'ts.unitMonth' },
    { key: 'w', labelKey: 'ts.unitWeek' },
    { key: 'd', labelKey: 'ts.unitDay' },
    { key: 'h', labelKey: 'ts.unitHour' },
    { key: 'm', labelKey: 'ts.unitMin' },
    { key: 's', labelKey: 'ts.unitSec' },
    { key: 'ms', labelKey: 'ts.unitMsShort' },
  ];

  let {
    settings,
    isWide,
    drawerOpen = false,
    draft,
    onDraftChange,
    onCopy,
    onInsert,
  }: Props = $props();

  let liveRunning = $state(true);
  let liveUnit = $state<TimestampQuickUnit>('ms');
  let liveMs = $state<number>(Date.now());
  let relNowMs = $state<number>(Date.now());
  let docHidden = $state<boolean>(typeof document !== 'undefined' ? document.hidden : false);
  let winFocused = $state<boolean>(
    typeof document !== 'undefined' && typeof document.hasFocus === 'function'
      ? document.hasFocus()
      : true
  );
  let lastSettingUnit = $state<TimestampQuickUnit | null>(null);

  let rootEl = $state<HTMLDivElement | null>(null);
  let tsInputEl = $state<HTMLInputElement | null>(null);
  let dateInputEl = $state<HTMLInputElement | null>(null);
  let diffStartEl = $state<HTMLInputElement | null>(null);
  let addBaseEl = $state<HTMLInputElement | null>(null);

  const calcTab = $derived<TimestampCalcTab>(draft.calcTab === 'add' ? 'add' : 'diff');
  const diffStart = $derived(draft.diffStart ?? '');
  const diffEnd = $derived(draft.diffEnd ?? '');
  const diffTz = $derived(draft.diffTz ?? LOCAL_TIMEZONE_SENTINEL);
  const addBase = $derived(draft.addBase ?? '');
  const addTz = $derived(draft.addTz ?? LOCAL_TIMEZONE_SENTINEL);
  const addOp = $derived<TimestampCalcOp>(draft.addOp === 'sub' ? 'sub' : 'add');
  const addOffset = $derived<TimeOffsetSpec>(draft.addOffset ?? DEFAULT_OFFSET);

  function toOffsetInputStrings(spec: TimeOffsetSpec): Record<keyof TimeOffsetSpec, string> {
    return {
      y: String(spec.y),
      mo: String(spec.mo),
      w: String(spec.w),
      d: String(spec.d),
      h: String(spec.h),
      m: String(spec.m),
      s: String(spec.s),
      ms: String(spec.ms),
    };
  }

  let offsetInputs = $state<Record<keyof TimeOffsetSpec, string>>(
    toOffsetInputStrings(DEFAULT_OFFSET)
  );
  let lastSyncedOffsetSig = '';

  $effect(() => {
    const sig = `${addOffset.y}|${addOffset.mo}|${addOffset.w}|${addOffset.d}|${addOffset.h}|${addOffset.m}|${addOffset.s}|${addOffset.ms}`;
    if (sig !== lastSyncedOffsetSig) {
      lastSyncedOffsetSig = sig;
      offsetInputs = toOffsetInputStrings(addOffset);
    }
  });

  function focusActiveInput(
    targetDir: TimestampDirection,
    targetCalcTab: TimestampCalcTab,
    force = false
  ): void {
    void tick().then(() => {
      if (drawerOpen) return;
      if (!force && typeof document !== 'undefined') {
        const active = document.activeElement;
        if (
          active instanceof HTMLElement &&
          (active.hasAttribute('data-global-search') ||
            ((active.tagName === 'INPUT' ||
              active.tagName === 'TEXTAREA' ||
              active.tagName === 'SELECT') &&
              rootEl &&
              !rootEl.contains(active)))
        ) {
          return;
        }
      }
      if (targetDir === 'toDate') tsInputEl?.focus();
      else if (targetDir === 'toTs') dateInputEl?.focus();
      else if (targetCalcTab === 'diff') diffStartEl?.focus();
      else addBaseEl?.focus();
    });
  }

  let lastFocusKey: string | null = null;
  $effect(() => {
    const dir = draft.direction;
    const sub = calcTab;
    const key = dir === 'calc' ? `calc:${sub}` : dir;
    if (key === lastFocusKey) return;
    lastFocusKey = key;
    focusActiveInput(dir, sub, false);
  });

  $effect(() => {
    const onVisibilityChange = () => {
      docHidden = document.hidden;
      if (!document.hidden) {
        const now = Date.now();
        if (liveRunning) liveMs = now;
        relNowMs = now;
      }
    };
    const onFocus = () => {
      winFocused = true;
      const now = Date.now();
      if (liveRunning) liveMs = now;
      relNowMs = now;
    };
    const onBlur = () => {
      winFocused = false;
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', onFocus);
    window.addEventListener('blur', onBlur);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('blur', onBlur);
    };
  });

  $effect(() => {
    const incomingUnit = settings.time.defaultUnit;
    if (lastSettingUnit !== incomingUnit) {
      liveUnit = incomingUnit;
      lastSettingUnit = incomingUnit;
    }
  });

  $effect(() => {
    if (!liveRunning || docHidden || draft.direction !== 'toDate') return;
    liveMs = Date.now();
    // Throttle ms ticker to 1Hz while visible in sidebar but unfocused, saving idle CPU/IPC overhead.
    const interval = liveUnit === 'ms' ? (winFocused ? 80 : 1000) : 1000;
    const timer = window.setInterval(() => {
      liveMs = Date.now();
    }, interval);
    return () => window.clearInterval(timer);
  });

  $effect(() => {
    if (docHidden) return;
    relNowMs = Date.now();
    const timer = window.setInterval(() => {
      relNowMs = Date.now();
    }, 15_000);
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

  // Keep timezone dropdown offset labels decoupled from 15s relative-time ticker
  const calcRefDate = new Date();
  const timeDiffResult = $derived(computeTimeDiff(diffStart, diffEnd, diffTz));
  const timeAddResult = $derived(computeTimeAddSub(addBase, addTz, addOp, addOffset));

  function updateDraft(patch: Partial<TimestampDraft>): void {
    onDraftChange({ ...draft, ...patch });
  }

  function switchDirection(dir: TimestampDirection): void {
    if (draft.direction === dir) {
      focusActiveInput(dir, calcTab, true);
      return;
    }
    updateDraft({ direction: dir });
    focusActiveInput(dir, calcTab, true);
  }

  function switchCalcTab(sub: TimestampCalcTab): void {
    if (draft.direction === 'calc' && calcTab === sub) {
      focusActiveInput('calc', sub, true);
      return;
    }
    updateDraft({ direction: 'calc', calcTab: sub });
    focusActiveInput('calc', sub, true);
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
        value: formatRelativeAndWeekday(parsedTs.date, i18n.locale, relNowMs, targetIana),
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

  const diffMetricCards = $derived.by(() => {
    if (!timeDiffResult) return [];
    return [
      { title: i18n.t('ts.diffTotalDays'), value: timeDiffResult.totalDays, action: true },
      { title: i18n.t('ts.diffTotalHours'), value: timeDiffResult.totalHours, action: true },
      { title: i18n.t('ts.diffTotalMins'), value: timeDiffResult.totalMins, action: true },
      { title: i18n.t('ts.diffTotalSecs'), value: timeDiffResult.totalSecs, action: true },
      { title: i18n.t('ts.diffTotalMs'), value: String(timeDiffResult.diffMs), action: true },
      { title: i18n.t('ts.diffIsoDuration'), value: timeDiffResult.isoDuration, action: true },
      {
        title: i18n.t('ts.diffWorkdays'),
        value: i18n.t('ts.diffWorkdaysVal', {
          work: timeDiffResult.workdays.work,
          weekend: timeDiffResult.workdays.weekend,
        }),
        action: false,
      },
    ];
  });

  const addResultCards = $derived.by(() => {
    if (!timeAddResult.ok) return [];
    const resultDate = timeAddResult.date;
    const iana = resolveIanaZone(addTz);
    const offStr = formatUtcOffset(getTimezoneOffsetMinutes(resultDate, iana));
    const targetLabel =
      addTz === LOCAL_TIMEZONE_SENTINEL
        ? `${i18n.t('ts.localSystem')} (${offStr})`
        : `${getTimezoneDisplayName(iana, i18n.locale)} (${offStr})`;
    const formattedTarget = formatDateWithPattern(resultDate, iana, settings.time.defaultFormat);
    const relInfo = formatRelativeAndWeekday(resultDate, i18n.locale, relNowMs, iana);
    return [
      { id: 'target', title: `${targetLabel} · ${relInfo}`, value: formattedTarget, action: true },
      { id: 'isoUtc', title: i18n.t('ts.isoUtc'), value: resultDate.toISOString(), action: true },
      {
        id: 'sec',
        title: i18n.t('ts.sec'),
        value: String(Math.floor(resultDate.getTime() / 1000)),
        action: true,
      },
      { id: 'ms', title: i18n.t('ts.ms'), value: String(resultDate.getTime()), action: true },
    ];
  });

  function handleNowTimestamp(): void {
    const now = Date.now();
    const val = settings.time.defaultUnit === 'ms' ? String(now) : String(Math.floor(now / 1000));
    updateDraft({ tsInput: val, tsUnit: 'auto' });
  }

  function handleNowDate(): void {
    const sourceIana = resolveIanaZone(draft.sourceTz);
    updateDraft({ dateInput: formatInZone(new Date(), sourceIana, false) });
  }

  function handleDiffPreset(preset: 'today' | 'year'): void {
    const iana = resolveIanaZone(diffTz);
    const now = new Date();
    const p = extractDateParts(now, iana);
    const startStr =
      preset === 'today'
        ? `${p.year}-${p.month}-${p.day} 00:00:00`
        : `${p.year}-01-01 00:00:00`;
    updateDraft({
      diffStart: startStr,
      diffEnd: formatInZone(now, iana, false),
    });
  }

  function handleAddPreset(op: TimestampCalcOp, field: keyof TimeOffsetSpec, amount: number): void {
    const nextOffset = { ...ZERO_OFFSET, [field]: amount };
    offsetInputs = toOffsetInputStrings(nextOffset);
    lastSyncedOffsetSig = `${nextOffset.y}|${nextOffset.mo}|${nextOffset.w}|${nextOffset.d}|${nextOffset.h}|${nextOffset.m}|${nextOffset.s}|${nextOffset.ms}`;
    updateDraft({
      addOp: op,
      addOffset: nextOffset,
    });
  }

  function handleResetOffsets(): void {
    offsetInputs = toOffsetInputStrings(ZERO_OFFSET);
    lastSyncedOffsetSig = '0|0|0|0|0|0|0|0';
    updateDraft({ addOffset: { ...ZERO_OFFSET } });
  }

  function handleOffsetFieldInput(key: keyof TimeOffsetSpec, rawValue: string): void {
    offsetInputs[key] = rawValue;
    const trimmed = rawValue.trim();
    const num = trimmed === '' ? 0 : Number(trimmed);
    // Use finite MAX_SAFE_INTEGER (> JS Date max 8.64e15 ms) when input overflows to Infinity
    // so overflow detection works while remaining JSON-serializable across draft persistence.
    const parsed =
      num === Infinity
        ? Number.MAX_SAFE_INTEGER
        : Number.isFinite(num)
          ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(num)))
          : 0;
    const nextOffset = { ...addOffset, [key]: parsed };
    lastSyncedOffsetSig = `${nextOffset.y}|${nextOffset.mo}|${nextOffset.w}|${nextOffset.d}|${nextOffset.h}|${nextOffset.m}|${nextOffset.s}|${nextOffset.ms}`;
    updateDraft({ addOffset: nextOffset });
  }

  function handleOffsetFieldBlur(key: keyof TimeOffsetSpec): void {
    const val = addOffset[key];
    if (typeof val !== 'number' || !Number.isFinite(val)) {
      offsetInputs[key] = '0';
      return;
    }
    offsetInputs[key] = String(Math.max(0, Math.floor(val)));
  }

  function handleSendAddResultToConvert(): void {
    if (!timeAddResult.ok) return;
    const d = timeAddResult.date;
    const useMs = settings.time.defaultUnit === 'ms' || d.getMilliseconds() !== 0;
    updateDraft({
      direction: 'toDate',
      tsInput: useMs ? String(d.getTime()) : String(Math.floor(d.getTime() / 1000)),
      tsUnit: useMs ? 'ms' : 's',
    });
  }
</script>

<div bind:this={rootEl} class="space-y-2.5">
  <!-- 3-Mode Tab Switcher -->
  <div class="grid grid-cols-3 p-0.5 rounded-md border border-vsc-border bg-vsc-editor">
    <button
      type="button"
      onclick={() => switchDirection('toDate')}
      title={i18n.t('ts.tabToDate')}
      class="py-1 text-xs font-medium rounded cursor-pointer transition-colors truncate px-1"
      class:bg-vsc-accent={draft.direction === 'toDate'}
      class:text-vsc-accent-fg={draft.direction === 'toDate'}
      class:text-vsc-muted={draft.direction !== 'toDate'}
    >
      {i18n.t('ts.tabToDate')}
    </button>
    <button
      type="button"
      onclick={() => switchDirection('toTs')}
      title={i18n.t('ts.tabToTs')}
      class="py-1 text-xs font-medium rounded cursor-pointer transition-colors truncate px-1"
      class:bg-vsc-accent={draft.direction === 'toTs'}
      class:text-vsc-accent-fg={draft.direction === 'toTs'}
      class:text-vsc-muted={draft.direction !== 'toTs'}
    >
      {i18n.t('ts.tabToTs')}
    </button>
    <button
      type="button"
      onclick={() => switchDirection('calc')}
      title={i18n.t('ts.tabCalc')}
      class="py-1 text-xs font-medium rounded cursor-pointer transition-colors truncate px-1"
      class:bg-vsc-accent={draft.direction === 'calc'}
      class:text-vsc-accent-fg={draft.direction === 'calc'}
      class:text-vsc-muted={draft.direction !== 'calc'}
    >
      {i18n.t('ts.tabCalc')}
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
            bind:this={tsInputEl}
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
                <option value={tzId}>{formatIanaZoneWithOffset(tzId, toDateRef)}</option>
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

      <!-- Live Current Unix Timestamp Card (inside Timestamp -> Date below input) -->
      <div class="vsc-card p-2.5 space-y-1.5">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-1.5 min-w-0">
            <span
              class="w-1.5 h-1.5 rounded-full shrink-0"
              class:bg-vsc-success={liveRunning}
              class:bg-vsc-warn={!liveRunning}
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
          <span class="font-mono text-xs select-all truncate text-vsc-fg">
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
  {:else if draft.direction === 'toTs'}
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

        <input
          bind:this={dateInputEl}
          id="ts-date-input"
          type="text"
          value={draft.dateInput}
          oninput={(e) =>
            updateDraft({ dateInput: (e.currentTarget as HTMLInputElement).value })}
          placeholder={i18n.t('ts.dateInputPlaceholder')}
          class="w-full px-2.5 py-1.5 text-xs font-mono vsc-input"
        />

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
                <option value={tzId}>{formatIanaZoneWithOffset(tzId, toTsRef)}</option>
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
  {:else}
    <!-- Direction C: Time Diff & Time Add/Sub -->
    <div class="space-y-2.5">
      <!-- Sub-mode switcher: Time Diff vs Time Add/Sub -->
      <div class="grid grid-cols-2 p-0.5 rounded-md border border-vsc-border bg-vsc-sidebar">
        <button
          type="button"
          onclick={() => switchCalcTab('diff')}
          title={i18n.t('ts.calcTabDiff')}
          class="py-1 text-[11px] font-medium rounded cursor-pointer transition-colors truncate px-1.5"
          class:bg-vsc-accent={calcTab === 'diff'}
          class:text-vsc-accent-fg={calcTab === 'diff'}
          class:text-vsc-muted={calcTab !== 'diff'}
        >
          {i18n.t('ts.calcTabDiff')}
        </button>
        <button
          type="button"
          onclick={() => switchCalcTab('add')}
          title={i18n.t('ts.calcTabAdd')}
          class="py-1 text-[11px] font-medium rounded cursor-pointer transition-colors truncate px-1.5"
          class:bg-vsc-accent={calcTab === 'add'}
          class:text-vsc-accent-fg={calcTab === 'add'}
          class:text-vsc-muted={calcTab !== 'add'}
        >
          {i18n.t('ts.calcTabAdd')}
        </button>
      </div>

      {#if calcTab === 'diff'}
        <!-- Sub-view C1: Time Diff (A <-> B) -->
        <div class="space-y-2.5">
          <div class="vsc-card p-2.5 space-y-2">
            <div class="space-y-1">
              <div class="flex items-center justify-between gap-2">
                <label for="ts-diff-start" class="text-[11px] font-medium text-vsc-fg">
                  {i18n.t('ts.diffStart')}
                </label>
                <div class="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onclick={() =>
                      updateDraft({
                        diffStart: formatInZone(new Date(), resolveIanaZone(diffTz), false),
                      })}
                    class="text-[10px] px-1.5 py-0.5 rounded vsc-btn-sec cursor-pointer"
                  >
                    {i18n.t('ts.now')}
                  </button>
                  <button
                    type="button"
                    onclick={() => updateDraft({ diffStart: diffEnd, diffEnd: diffStart })}
                    title={i18n.t('ts.diffSwapTitle')}
                    class="text-[10px] px-1.5 py-0.5 rounded vsc-btn-sec cursor-pointer"
                  >
                    ⇅
                  </button>
                </div>
              </div>
              <input
                bind:this={diffStartEl}
                id="ts-diff-start"
                type="text"
                value={diffStart}
                oninput={(e) =>
                  updateDraft({ diffStart: (e.currentTarget as HTMLInputElement).value })}
                placeholder={i18n.t('ts.diffPlaceholder')}
                class="w-full px-2.5 py-1.5 text-xs font-mono vsc-input"
                autocomplete="off"
              />
            </div>

            <div class="space-y-1">
              <div class="flex items-center justify-between gap-2">
                <label for="ts-diff-end" class="text-[11px] font-medium text-vsc-fg">
                  {i18n.t('ts.diffEnd')}
                </label>
                <button
                  type="button"
                  onclick={() =>
                    updateDraft({
                      diffEnd: formatInZone(new Date(), resolveIanaZone(diffTz), false),
                    })}
                  class="text-[10px] px-1.5 py-0.5 rounded vsc-btn-primary cursor-pointer"
                >
                  {i18n.t('ts.now')}
                </button>
              </div>
              <input
                id="ts-diff-end"
                type="text"
                value={diffEnd}
                oninput={(e) =>
                  updateDraft({ diffEnd: (e.currentTarget as HTMLInputElement).value })}
                placeholder={i18n.t('ts.diffPlaceholder')}
                class="w-full px-2.5 py-1.5 text-xs font-mono vsc-input"
                autocomplete="off"
              />
            </div>

            <div class="flex flex-wrap items-center gap-1 pt-1 border-t border-vsc-border">
              <button
                type="button"
                onclick={() => handleDiffPreset('today')}
                class="text-[10px] px-1.5 py-0.5 rounded vsc-btn-sec cursor-pointer whitespace-nowrap"
              >
                {i18n.t('ts.diffPresetToday')}
              </button>
              <button
                type="button"
                onclick={() => handleDiffPreset('year')}
                class="text-[10px] px-1.5 py-0.5 rounded vsc-btn-sec cursor-pointer whitespace-nowrap"
              >
                {i18n.t('ts.diffPresetYear')}
              </button>
            </div>

            <div class="flex items-center gap-2 text-[11px] pt-1 border-t border-vsc-border">
              <label for="ts-diff-tz-select" class="shrink-0 text-vsc-muted">
                {i18n.t('ts.diffTzLabel')}
              </label>
              <select
                id="ts-diff-tz-select"
                value={diffTz}
                onchange={(e) =>
                  updateDraft({ diffTz: (e.currentTarget as HTMLSelectElement).value })}
                class="flex-1 min-w-0 px-2 py-1 text-[11px] vsc-input cursor-pointer"
              >
                <option value={LOCAL_TIMEZONE_SENTINEL}>
                  {i18n.t('ts.localSystem')} · {localTz} ({formatZoneMetaBadge(LOCAL_TIMEZONE_SENTINEL, calcRefDate)})
                </option>
                {#if favZones.length > 0}
                  <optgroup label={i18n.t('ts.groupFavorites')}>
                    {#each favZones as tzId (tzId)}
                      <option value={tzId}>{formatZoneOptionLabel(tzId, calcRefDate, true)}</option>
                    {/each}
                  </optgroup>
                {/if}
                <optgroup label={i18n.t('ts.groupPopular')}>
                  {#each nonFavPopular as tzId (tzId)}
                    <option value={tzId}>{formatZoneOptionLabel(tzId, calcRefDate, false)}</option>
                  {/each}
                </optgroup>
                <optgroup label={i18n.t('ts.groupAll')}>
                  {#each remainingIana as tzId (tzId)}
                    <option value={tzId}>{formatIanaZoneWithOffset(tzId, calcRefDate)}</option>
                  {/each}
                </optgroup>
              </select>
            </div>
          </div>

          {#if !timeDiffResult}
            <div class="p-2 rounded vsc-banner-danger text-xs">{i18n.t('ts.diffInvalid')}</div>
          {:else}
            <div class="space-y-2">
              <div class="vsc-card p-2.5 space-y-1.5">
                <div class="flex items-center justify-between gap-2 flex-wrap">
                  <span class="text-[11px] font-medium text-vsc-muted">
                    {i18n.t('ts.diffSummaryTitle')}
                  </span>
                  <span
                    class="text-[10px] px-1.5 py-0.5 rounded font-medium"
                    class:vsc-badge-success={timeDiffResult.direction === 'later'}
                    class:vsc-badge-warn={timeDiffResult.direction === 'earlier'}
                    class:bg-vsc-badge-bg={timeDiffResult.direction === 'same'}
                    class:text-vsc-badge-fg={timeDiffResult.direction === 'same'}
                  >
                    {i18n.t(
                      timeDiffResult.direction === 'later'
                        ? 'ts.diffLater'
                        : timeDiffResult.direction === 'earlier'
                          ? 'ts.diffEarlier'
                          : 'ts.diffSame'
                    )}
                  </span>
                </div>
                <div class="font-mono text-sm font-semibold select-all text-vsc-fg">
                  {timeDiffResult.headline}
                </div>
                <div class="flex items-center justify-between gap-2 text-[11px] pt-1 border-t border-vsc-border">
                  <span class="text-vsc-muted">{i18n.t('ts.diffCalendar')}</span>
                  <span class="font-mono select-all text-vsc-fg">
                    {timeDiffResult.calendarFormatted}
                  </span>
                </div>
              </div>

              <div class="grid gap-2" class:grid-cols-2={isWide} class:grid-cols-1={!isWide}>
                {#each diffMetricCards as card (card.title)}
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
            </div>
          {/if}
        </div>
      {:else}
        <!-- Sub-view C2: Time Add / Sub (TTL / Expiration Calculator) -->
        <div class="space-y-2.5">
          <div class="vsc-card p-2.5 space-y-2">
            <div class="flex items-center justify-between gap-2">
              <label for="ts-add-base" class="text-[11px] font-medium text-vsc-fg">
                {i18n.t('ts.addBase')}
              </label>
              <button
                type="button"
                onclick={() =>
                  updateDraft({
                    addBase: formatInZone(new Date(), resolveIanaZone(addTz), false),
                  })}
                class="text-[10px] px-1.5 py-0.5 rounded vsc-btn-primary cursor-pointer"
              >
                {i18n.t('ts.now')}
              </button>
            </div>
            <input
              bind:this={addBaseEl}
              id="ts-add-base"
              type="text"
              value={addBase}
              oninput={(e) =>
                updateDraft({ addBase: (e.currentTarget as HTMLInputElement).value })}
              placeholder={i18n.t('ts.diffPlaceholder')}
              class="w-full px-2.5 py-1.5 text-xs font-mono vsc-input"
              autocomplete="off"
            />

            <div class="flex items-center gap-2 text-[11px]">
              <label for="ts-add-tz-select" class="shrink-0 text-vsc-muted">
                {i18n.t('ts.targetTz')}
              </label>
              <select
                id="ts-add-tz-select"
                value={addTz}
                onchange={(e) =>
                  updateDraft({ addTz: (e.currentTarget as HTMLSelectElement).value })}
                class="flex-1 min-w-0 px-2 py-1 text-[11px] vsc-input cursor-pointer"
              >
                <option value={LOCAL_TIMEZONE_SENTINEL}>
                  {i18n.t('ts.localSystem')} · {localTz} ({formatZoneMetaBadge(LOCAL_TIMEZONE_SENTINEL, calcRefDate)})
                </option>
                {#if favZones.length > 0}
                  <optgroup label={i18n.t('ts.groupFavorites')}>
                    {#each favZones as tzId (tzId)}
                      <option value={tzId}>{formatZoneOptionLabel(tzId, calcRefDate, true)}</option>
                    {/each}
                  </optgroup>
                {/if}
                <optgroup label={i18n.t('ts.groupPopular')}>
                  {#each nonFavPopular as tzId (tzId)}
                    <option value={tzId}>{formatZoneOptionLabel(tzId, calcRefDate, false)}</option>
                  {/each}
                </optgroup>
                <optgroup label={i18n.t('ts.groupAll')}>
                  {#each remainingIana as tzId (tzId)}
                    <option value={tzId}>{formatIanaZoneWithOffset(tzId, calcRefDate)}</option>
                  {/each}
                </optgroup>
              </select>
            </div>

            <!-- Direction + Quick TTL Presets -->
            <div class="pt-1.5 border-t border-vsc-border space-y-2">
              <div class="flex items-center justify-between gap-2 flex-wrap">
                <span class="text-[11px] text-vsc-muted">{i18n.t('ts.addOffsetTitle')}</span>
                <div class="inline-flex p-0.5 rounded border border-vsc-border bg-vsc-sidebar shrink-0">
                  <button
                    type="button"
                    onclick={() => updateDraft({ addOp: 'add' })}
                    class="px-2 py-0.5 text-[10px] font-medium rounded cursor-pointer transition-colors"
                    class:bg-vsc-accent={addOp === 'add'}
                    class:text-vsc-accent-fg={addOp === 'add'}
                    class:text-vsc-muted={addOp !== 'add'}
                  >
                    {i18n.t('ts.addDirAdd')}
                  </button>
                  <button
                    type="button"
                    onclick={() => updateDraft({ addOp: 'sub' })}
                    class="px-2 py-0.5 text-[10px] font-medium rounded cursor-pointer transition-colors"
                    class:bg-vsc-accent={addOp === 'sub'}
                    class:text-vsc-accent-fg={addOp === 'sub'}
                    class:text-vsc-muted={addOp !== 'sub'}
                  >
                    {i18n.t('ts.addDirSub')}
                  </button>
                </div>
              </div>

              <div class="flex flex-wrap gap-1 font-mono text-[10px]">
                {#each ADD_PRESETS as preset (preset.label)}
                  <button
                    type="button"
                    onclick={() => handleAddPreset(preset.op, preset.field, preset.amount)}
                    class="px-1.5 py-0.5 rounded vsc-btn-sec cursor-pointer"
                  >
                    {preset.label}
                  </button>
                {/each}
                <button
                  type="button"
                  onclick={handleResetOffsets}
                  class="px-1.5 py-0.5 rounded vsc-btn-sec cursor-pointer ml-auto font-sans"
                >
                  {i18n.t('ts.addResetOffset')}
                </button>
              </div>

              <div class="grid grid-cols-4 gap-1.5 text-[10px]">
                {#each OFFSET_FIELDS as field (field.key)}
                  <label class="space-y-0.5">
                    <span class="text-vsc-muted">{i18n.t(field.labelKey)}</span>
                    <input
                      type="number"
                      min="0"
                      value={offsetInputs[field.key]}
                      oninput={(e) =>
                        handleOffsetFieldInput(field.key, (e.currentTarget as HTMLInputElement).value)}
                      onblur={() => handleOffsetFieldBlur(field.key)}
                      class="w-full px-1.5 py-1 text-xs font-mono vsc-input text-center"
                    />
                  </label>
                {/each}
              </div>
            </div>
          </div>

          {#if !timeAddResult.ok}
            <div class="p-2 rounded vsc-banner-danger text-xs">
              {i18n.t(timeAddResult.reason === 'overflow' ? 'ts.addOverflow' : 'ts.addInvalid')}
            </div>
          {:else}
            <div class="space-y-2">
              <div class="text-[11px] font-medium flex items-center justify-between gap-2 text-vsc-muted">
                <span>{i18n.t('ts.addResultTitle')}</span>
                <button
                  type="button"
                  onclick={handleSendAddResultToConvert}
                  class="text-[10px] px-1.5 py-0.5 rounded vsc-btn-sec cursor-pointer whitespace-nowrap"
                >
                  {i18n.t('ts.addSendToConvert')}
                </button>
              </div>

              <div class="grid gap-2" class:grid-cols-2={isWide} class:grid-cols-1={!isWide}>
                {#each addResultCards as card (card.id)}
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
            </div>
          {/if}
        </div>
      {/if}
    </div>
  {/if}
</div>
