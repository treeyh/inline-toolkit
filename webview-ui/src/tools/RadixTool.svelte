<script lang="ts">
  import type { PanelDraftState } from '@shared/protocol';
  import {
    byteSwapBigInt,
    computeEndianBytes,
    computeFixedWidthViews,
    computeSignedBitMetrics,
    evaluateBitwiseOp,
    formatBigIntBase,
    formatChmodPerm,
    isShiftBitOp,
    maskToWidth,
    MAX_RADIX_INPUT_DIGITS,
    parseBigIntRadix,
    parseValidCustomBase,
    RADIX_DEMOS,
    toSignedWidth,
    type RadixBitOp,
    type RadixBitWidth,
    type RadixInputBaseMode,
    type RadixTab,
  } from '@shared/tools/radix';
  import { i18n } from '../lib/i18n.svelte';

  type RadixDraft = NonNullable<PanelDraftState['radix']>;

  interface Props {
    isWide: boolean;
    draft: RadixDraft;
    onDraftChange: (next: RadixDraft) => void;
    onCopy: (text: string) => void;
    onInsert: (text: string) => void;
  }

  const BIT_WIDTHS: readonly RadixBitWidth[] = [8, 16, 32, 64];

  const BIT_OPS: ReadonlyArray<{ id: RadixBitOp; label: string }> = [
    { id: 'AND', label: 'AND &' },
    { id: 'OR', label: 'OR |' },
    { id: 'XOR', label: 'XOR ^' },
    { id: 'NOT', label: 'NOT ~A' },
    { id: 'SHL', label: 'SHL <<' },
    { id: 'SAR', label: 'SAR >>' },
    { id: 'SHR', label: 'SHR >>>' },
    { id: 'ROL', label: 'ROL ⟲' },
    { id: 'ROR', label: 'ROR ⟳' },
  ];

  const CHMOD_GROUPS: ReadonlyArray<{ labelKey: string; shift: number }> = [
    { labelKey: 'radix.chmodOwner', shift: 6 },
    { labelKey: 'radix.chmodGroup', shift: 3 },
    { labelKey: 'radix.chmodOther', shift: 0 },
  ];

  const CHMOD_BITS: ReadonlyArray<{ ch: string; off: number }> = [
    { ch: 'r', off: 2 },
    { ch: 'w', off: 1 },
    { ch: 'x', off: 0 },
  ];

  let { isWide, draft, onDraftChange, onCopy, onInsert }: Props = $props();

  let demoIndex = $state(0);
  let lastValidBitVal = $state<bigint>(0n);

  function updateDraft(patch: Partial<RadixDraft>): void {
    onDraftChange({ ...draft, ...patch });
  }

  function formatBitHex(val: bigint, width: RadixBitWidth): string {
    return `0x${maskToWidth(val, width).toString(16).toUpperCase().padStart(width / 4, '0')}`;
  }

  // ===== Mode A: Arbitrary-Precision BigInt Radix Converter =====
  const parsedConv = $derived(parseBigIntRadix(draft.input, draft.inBase, draft.customInBase));

  const convView = $derived.by(() => {
    if (!parsedConv.ok) return null;
    const val = parsedConv.value;
    const metrics = computeSignedBitMetrics(val);
    const opts = { upper: draft.upper, prefix: draft.prefix, group: draft.group };
    const rawOpts = { upper: draft.upper, prefix: draft.prefix, group: false };
    const b36Str = formatBigIntBase(val, 36, { upper: draft.upper, prefix: false, group: false });
    const b62Str = formatBigIntBase(val, 62, { upper: false, prefix: false, group: false });
    const cards = [
      {
        title: i18n.t('radix.binLabel'),
        display: formatBigIntBase(val, 2, opts),
        copyVal: formatBigIntBase(val, 2, rawOpts),
        badge: '',
      },
      {
        title: i18n.t('radix.octLabel'),
        display: formatBigIntBase(val, 8, opts),
        copyVal: formatBigIntBase(val, 8, rawOpts),
        badge:
          val >= 0n && val <= 0o7777n
            ? i18n.t('radix.chmodHint', {
                oct: val.toString(8).padStart(4, '0'),
                perm: formatChmodPerm(Number(val)),
              })
            : '',
      },
      {
        title: i18n.t('radix.decLabel'),
        display: formatBigIntBase(val, 10, opts),
        copyVal: val.toString(10),
        badge: '',
      },
      {
        title: i18n.t('radix.hexLabel'),
        display: formatBigIntBase(val, 16, opts),
        copyVal: formatBigIntBase(val, 16, rawOpts),
        badge: '',
      },
      {
        title: i18n.t('radix.b36Label'),
        display: b36Str,
        copyVal: b36Str,
        badge: '',
      },
      {
        title: i18n.t('radix.b62Label'),
        display: b62Str,
        copyVal: b62Str,
        badge: '',
      },
    ];

    const customOutBaseNum = parseValidCustomBase(draft.customOutBase);
    const customOutStr =
      customOutBaseNum === null
        ? null
        : formatBigIntBase(val, customOutBaseNum, {
            upper: draft.upper,
            prefix: false,
            group: false,
          });

    return {
      base: parsedConv.base,
      metrics,
      cards,
      customOutBaseNum,
      customOutStr,
      fixedRows: computeFixedWidthViews(val),
      endian: computeEndianBytes(val, draft.upper),
    };
  });

  function handleDemo(): void {
    demoIndex = (demoIndex + 1) % RADIX_DEMOS.length;
    updateDraft({ inBase: 'auto', input: RADIX_DEMOS[demoIndex]! });
  }

  // ===== Mode B: Interactive Bit Panel & Bitwise Calculator =====
  const parsedBitA = $derived(parseBigIntRadix(draft.bitInputA, 'auto', 10));

  $effect(() => {
    if (parsedBitA.ok) {
      lastValidBitVal = maskToWidth(parsedBitA.value, draft.bitWidth);
    }
  });

  const bitAInvalid = $derived(!parsedBitA.ok);
  const activeBitValue = $derived(
    maskToWidth(parsedBitA.ok ? parsedBitA.value : lastValidBitVal, draft.bitWidth)
  );

  const bitReadoutItems = $derived.by(() => {
    const w = draft.bitWidth;
    const masked = activeBitValue;
    const decVal = draft.bitSigned ? toSignedWidth(masked, w) : masked;
    const hexPadded = formatBitHex(masked, w);
    const octStr = `0o${masked.toString(8)}`;
    const binStr = masked.toString(2).padStart(w, '0');
    let popcnt = 0;
    for (let i = 0; i < binStr.length; i++) {
      if (binStr[i] === '1') popcnt += 1;
    }
    return [
      { k: 'HEX', v: hexPadded },
      { k: draft.bitSigned ? `DEC (Int${w})` : `DEC (UInt${w})`, v: decVal.toString(10) },
      { k: 'OCT', v: octStr },
      { k: 'POPCNT (1s)', v: `${popcnt} / ${w}` },
    ];
  });

  const nibbles = $derived.by(() => {
    const w = draft.bitWidth;
    const masked = activeBitValue;
    const list: Array<{ high: number; low: number; bits: Array<{ idx: number; on: boolean }> }> = [];
    for (let high = w - 1; high >= 0; high -= 4) {
      const low = high - 3;
      const bits: Array<{ idx: number; on: boolean }> = [];
      for (let b = high; b >= low; b--) {
        bits.push({ idx: b, on: ((masked >> BigInt(b)) & 1n) === 1n });
      }
      list.push({ high, low, bits });
    }
    return list;
  });

  const chmodBadgeText = $derived.by(() => {
    const num = Number(activeBitValue & 0o777n);
    return `${num.toString(8).padStart(4, '0')} · ${formatChmodPerm(num)}`;
  });

  const isUnaryOp = $derived(draft.bitOp === 'NOT');
  const isShiftOp = $derived(isShiftBitOp(draft.bitOp));
  const activeBitBText = $derived(isShiftOp ? draft.bitShiftB : draft.bitMaskB);

  const parsedBitB = $derived(
    isUnaryOp ? { ok: true as const, value: 0n, base: 10 } : parseBigIntRadix(activeBitBText, 'auto', 10)
  );

  const bitBError = $derived.by(() => {
    if (isUnaryOp) return '';
    if (!parsedBitB.ok) return i18n.t('radix.bitInvalidB');
    if (isShiftOp && parsedBitB.value < 0n) return i18n.t('radix.shiftNonNeg');
    return '';
  });

  const bitwiseEval = $derived.by(() => {
    if (bitAInvalid || bitBError || !parsedBitB.ok) return null;
    return evaluateBitwiseOp(
      activeBitValue,
      draft.bitOp,
      parsedBitB.value,
      draft.bitWidth,
      draft.bitSigned
    );
  });

  function setBitValue(nextVal: bigint, nextWidth: RadixBitWidth = draft.bitWidth): void {
    const masked = maskToWidth(nextVal, nextWidth);
    lastValidBitVal = masked;
    updateDraft({
      bitWidth: nextWidth,
      bitInputA: formatBitHex(masked, nextWidth),
    });
  }

  function handleBitWidthChange(w: RadixBitWidth): void {
    if (parsedBitA.ok) {
      setBitValue(parsedBitA.value, w);
    } else {
      updateDraft({ bitWidth: w });
    }
  }

  function handleFlipBit(bitIdx: number): void {
    setBitValue(activeBitValue ^ (1n << BigInt(bitIdx)));
  }

  function handleChmodToggle(bitIdx: number, checked: boolean): void {
    const bitMask = 1n << BigInt(bitIdx);
    const nextVal = checked ? activeBitValue | bitMask : activeBitValue & ~bitMask;
    setBitValue(nextVal);
  }

  function handleBitBInput(value: string): void {
    if (isShiftOp) updateDraft({ bitShiftB: value });
    else updateDraft({ bitMaskB: value });
  }

  function getBitwisePrimaryOutput(): string {
    if (!bitwiseEval) return '';
    return draft.bitSigned ? bitwiseEval.dec : bitwiseEval.hex;
  }

  function setTab(tab: RadixTab): void {
    updateDraft({ tab });
  }
</script>

<div class="space-y-2.5">
  <!-- Main Mode Switcher: Radix Converter vs Bitwise & Bit Panel -->
  <div class="grid grid-cols-2 p-0.5 rounded-md border border-vsc-border bg-vsc-editor">
    <button
      type="button"
      onclick={() => setTab('conv')}
      class="py-1 text-xs font-medium rounded cursor-pointer transition-colors truncate px-1.5"
      class:bg-vsc-accent={draft.tab === 'conv'}
      class:text-vsc-accent-fg={draft.tab === 'conv'}
      class:text-vsc-muted={draft.tab !== 'conv'}
    >
      {i18n.t('radix.tabConv')}
    </button>
    <button
      type="button"
      onclick={() => setTab('bit')}
      class="py-1 text-xs font-medium rounded cursor-pointer transition-colors truncate px-1.5"
      class:bg-vsc-accent={draft.tab === 'bit'}
      class:text-vsc-accent-fg={draft.tab === 'bit'}
      class:text-vsc-muted={draft.tab !== 'bit'}
    >
      {i18n.t('radix.tabBit')}
    </button>
  </div>

  {#if draft.tab === 'conv'}
    <!-- ===== Mode A: BigInt Arbitrary-Precision Radix Converter ===== -->
    <div class="space-y-2.5">
      <div class="vsc-card p-2.5 space-y-2">
        <div class="flex items-center justify-between gap-1.5 flex-wrap">
          <label for="radix-input" class="text-xs font-medium truncate text-vsc-fg">
            {i18n.t('radix.inputLabel')}
          </label>
          <div class="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onclick={handleDemo}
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

        <div class="flex items-center gap-1.5 flex-wrap">
          <input
            id="radix-input"
            type="text"
            value={draft.input}
            oninput={(e) => updateDraft({ input: (e.currentTarget as HTMLInputElement).value })}
            placeholder={i18n.t('radix.inputPlaceholder')}
            class="flex-1 min-w-[140px] px-2.5 py-1.5 text-xs font-mono vsc-input"
            autocomplete="off"
          />
          <select
            value={draft.inBase}
            onchange={(e) =>
              updateDraft({
                inBase: (e.currentTarget as HTMLSelectElement).value as RadixInputBaseMode,
              })}
            class="vsc-input px-1.5 py-1.5 text-[11px] cursor-pointer shrink-0"
          >
            <option value="auto">{i18n.t('radix.baseAuto')}</option>
            <option value="2">Base 2 (BIN)</option>
            <option value="8">Base 8 (OCT)</option>
            <option value="10">Base 10 (DEC)</option>
            <option value="16">Base 16 (HEX)</option>
            <option value="32">Base 32</option>
            <option value="36">Base 36</option>
            <option value="62">Base 62</option>
            <option value="custom">{i18n.t('radix.baseCustom')}</option>
          </select>
          {#if draft.inBase === 'custom'}
            <input
              type="number"
              min="2"
              max="62"
              value={draft.customInBase}
              oninput={(e) =>
                updateDraft({ customInBase: (e.currentTarget as HTMLInputElement).value })}
              class="w-14 px-1.5 py-1.5 text-[11px] font-mono vsc-input text-center shrink-0"
            />
          {/if}
        </div>

        <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs pt-1 border-t border-vsc-border">
          <label class="flex items-center gap-1 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.upper}
              onchange={(e) =>
                updateDraft({ upper: (e.currentTarget as HTMLInputElement).checked })}
            />
            <span>{i18n.t('radix.optUpper')}</span>
          </label>
          <label class="flex items-center gap-1 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.prefix}
              onchange={(e) =>
                updateDraft({ prefix: (e.currentTarget as HTMLInputElement).checked })}
            />
            <span>{i18n.t('radix.optPrefix')}</span>
          </label>
          <label class="flex items-center gap-1 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.group}
              onchange={(e) =>
                updateDraft({ group: (e.currentTarget as HTMLInputElement).checked })}
            />
            <span>{i18n.t('radix.optGroup')}</span>
          </label>
        </div>

        <div class="flex items-center justify-between gap-2 text-[11px] flex-wrap">
          <span class="font-mono truncate text-vsc-muted">
            {#if convView}
              {i18n.t('radix.detectedInfo', {
                base: convView.base,
                bits: convView.metrics.signedBitLen,
                bytes: convView.metrics.byteLen,
              })}
            {:else if !parsedConv.ok && parsedConv.empty}
              {i18n.t('radix.emptyHint')}
            {/if}
          </span>
          {#if convView?.metrics.exceedsSafeInteger}
            <span class="text-[10px] font-mono px-1.5 py-0.5 rounded vsc-badge-success shrink-0">
              {i18n.t('radix.bigIntSafe')}
            </span>
          {/if}
        </div>

        {#if !parsedConv.ok && !parsedConv.empty}
          <div class="p-2 rounded vsc-banner-danger text-xs">
            {parsedConv.badBase
              ? i18n.t('radix.customBaseRange')
              : parsedConv.tooLarge
                ? i18n.t('radix.tooLarge', { max: MAX_RADIX_INPUT_DIGITS })
                : i18n.t('radix.invalidInput', { base: parsedConv.base ?? 10 })}
          </div>
        {/if}
      </div>

      {#if convView}
        <!-- Base Conversion Result Cards -->
        <div class="grid gap-2" class:grid-cols-2={isWide} class:grid-cols-1={!isWide}>
          {#each convView.cards as c (c.title)}
            <div class="vsc-card p-2 flex items-center justify-between gap-2 min-w-0">
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span class="text-[11px] text-vsc-muted">{c.title}</span>
                  {#if c.badge}
                    <span class="text-[9px] font-mono px-1.5 py-0.5 rounded bg-vsc-badge-bg text-vsc-badge-fg">
                      {c.badge}
                    </span>
                  {/if}
                </div>
                <div class="font-mono text-xs mt-0.5 break-all select-all text-vsc-fg">
                  {c.display}
                </div>
              </div>
              <div class="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onclick={() => onInsert(c.copyVal)}
                  class="px-1.5 py-1 text-[11px] vsc-btn-sec cursor-pointer"
                  title={i18n.t('common.insert')}
                >
                  ↵{#if isWide}<span class="ml-1">{i18n.t('common.insert')}</span>{/if}
                </button>
                <button
                  type="button"
                  onclick={() => onCopy(c.copyVal)}
                  class="px-1.5 py-1 text-[11px] vsc-btn-sec cursor-pointer"
                  title={i18n.t('common.copy')}
                >
                  📋{#if isWide}<span class="ml-1">{i18n.t('common.copy')}</span>{/if}
                </button>
              </div>
            </div>
          {/each}
        </div>

        <!-- Custom Target Base Card -->
        <div class="vsc-card p-2 flex items-center justify-between gap-2">
          <div class="min-w-0 flex-1 space-y-0.5">
            <div class="flex items-center gap-1.5 text-[11px] flex-wrap">
              <span class="text-vsc-muted">{i18n.t('radix.customLabel')}</span>
              <input
                type="number"
                min="2"
                max="62"
                value={draft.customOutBase}
                oninput={(e) =>
                  updateDraft({ customOutBase: (e.currentTarget as HTMLInputElement).value })}
                class="w-12 px-1 py-0 text-[10px] font-mono vsc-input text-center"
              />
              {#if convView.customOutBaseNum !== null}
                <span class="text-[9px] font-mono px-1 py-0.5 rounded bg-vsc-badge-bg text-vsc-badge-fg">
                  Base {convView.customOutBaseNum}
                </span>
              {:else}
                <span class="text-[9px] font-mono px-1 py-0.5 rounded vsc-badge-danger">2–62</span>
              {/if}
            </div>
            <div
              class="font-mono text-xs break-all select-all"
              class:text-vsc-fg={convView.customOutStr !== null}
              class:text-vsc-danger={convView.customOutStr === null}
            >
              {convView.customOutStr ?? i18n.t('radix.customBaseRange')}
            </div>
          </div>
          <div class="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onclick={() => convView.customOutStr && onInsert(convView.customOutStr)}
              disabled={convView.customOutStr === null}
              class="px-1.5 py-1 text-[11px] vsc-btn-sec cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              title={i18n.t('common.insert')}
            >
              ↵{#if isWide}<span class="ml-1">{i18n.t('common.insert')}</span>{/if}
            </button>
            <button
              type="button"
              onclick={() => convView.customOutStr && onCopy(convView.customOutStr)}
              disabled={convView.customOutStr === null}
              class="px-1.5 py-1 text-[11px] vsc-btn-sec cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              title={i18n.t('common.copy')}
            >
              📋{#if isWide}<span class="ml-1">{i18n.t('common.copy')}</span>{/if}
            </button>
          </div>
        </div>

        <!-- Fixed-Width Int/UInt & Endianness Card -->
        <div class="vsc-card p-2.5 space-y-2">
          <div class="text-xs font-medium text-vsc-fg">{i18n.t('radix.fixedWidthTitle')}</div>
          <div class="grid grid-cols-2 gap-1.5 text-[11px] font-mono">
            {#each convView.fixedRows as row (row.width)}
              <div class="p-1.5 rounded border border-vsc-border bg-vsc-sidebar space-y-0.5 min-w-0">
                <div class="flex items-center justify-between text-[10px]">
                  <span class="text-vsc-muted">Int{row.width} / UInt{row.width}</span>
                  {#if row.overflow}
                    <span class="px-1 rounded vsc-badge-warn text-[9px]">
                      {i18n.t('radix.overflow')}
                    </span>
                  {/if}
                </div>
                <button
                  type="button"
                  onclick={() => onCopy(row.signedStr)}
                  title={`Signed Int${row.width}: ${row.signedStr}`}
                  class="block w-full text-left truncate select-all cursor-pointer hover:underline text-vsc-fg"
                >
                  S: {row.signedStr}
                </button>
                <button
                  type="button"
                  onclick={() => onCopy(row.unsignedStr)}
                  title={`Unsigned UInt${row.width}: ${row.unsignedStr}`}
                  class="block w-full text-left truncate select-all cursor-pointer hover:underline text-vsc-muted"
                >
                  U: {row.unsignedStr}
                </button>
              </div>
            {/each}
          </div>

          <div class="pt-1.5 border-t border-vsc-border space-y-1 text-[11px]">
            <div class="font-medium text-vsc-muted">{i18n.t('radix.endianTitle')}</div>
            <div class="grid grid-cols-1 gap-1 font-mono text-[11px]">
              <div class="flex items-center justify-between gap-2 px-2 py-1 rounded bg-vsc-sidebar">
                <span class="text-[10px] shrink-0 text-vsc-muted">{i18n.t('radix.bigEndian')}</span>
                <span class="break-all select-all text-right text-vsc-fg">
                  {convView.endian.bigEndian}
                </span>
              </div>
              <div class="flex items-center justify-between gap-2 px-2 py-1 rounded bg-vsc-sidebar">
                <span class="text-[10px] shrink-0 text-vsc-muted">
                  {i18n.t('radix.littleEndian')}
                </span>
                <span class="break-all select-all text-right text-vsc-fg">
                  {convView.endian.littleEndian}
                </span>
              </div>
            </div>
          </div>
        </div>
      {/if}
    </div>
  {:else}
    <!-- ===== Mode B: Interactive Bit Panel & Bitwise Calculator ===== -->
    <div class="space-y-2.5">
      <!-- Bit Width & Signedness Controls -->
      <div class="vsc-card p-2 flex items-center justify-between gap-2 flex-wrap text-xs">
        <div class="flex items-center gap-1.5">
          <span class="text-[11px] text-vsc-muted">{i18n.t('radix.widthLabel')}</span>
          <div class="inline-flex p-0.5 rounded border border-vsc-border bg-vsc-sidebar">
            {#each BIT_WIDTHS as w (w)}
              <button
                type="button"
                onclick={() => handleBitWidthChange(w)}
                class="px-1.5 py-0.5 text-[10px] font-mono rounded cursor-pointer transition-colors"
                class:bg-vsc-accent={draft.bitWidth === w}
                class:text-vsc-accent-fg={draft.bitWidth === w}
                class:text-vsc-muted={draft.bitWidth !== w}
              >
                {w}
              </button>
            {/each}
          </div>
        </div>
        <div class="inline-flex p-0.5 rounded border border-vsc-border bg-vsc-sidebar">
          <button
            type="button"
            onclick={() => updateDraft({ bitSigned: false })}
            class="px-2 py-0.5 text-[10px] font-medium rounded cursor-pointer transition-colors"
            class:bg-vsc-accent={!draft.bitSigned}
            class:text-vsc-accent-fg={!draft.bitSigned}
            class:text-vsc-muted={draft.bitSigned}
          >
            {i18n.t('radix.unsigned')}
          </button>
          <button
            type="button"
            onclick={() => updateDraft({ bitSigned: true })}
            class="px-2 py-0.5 text-[10px] font-medium rounded cursor-pointer transition-colors"
            class:bg-vsc-accent={draft.bitSigned}
            class:text-vsc-accent-fg={draft.bitSigned}
            class:text-vsc-muted={!draft.bitSigned}
          >
            {i18n.t('radix.signed')}
          </button>
        </div>
      </div>

      <!-- Interactive Bit Grid Card -->
      <div class="vsc-card p-2.5 space-y-2">
        <div class="flex items-center justify-between gap-1.5 flex-wrap">
          <span class="text-xs font-medium text-vsc-fg">{i18n.t('radix.bitGridTitle')}</span>
          <span class="text-[10px] text-vsc-muted">{i18n.t('radix.bitGridHint')}</span>
        </div>

        <!-- Live Readout Bar -->
        <div class="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
          {#each bitReadoutItems as item (item.k)}
            <button
              type="button"
              onclick={() => onCopy(item.v)}
              title={`${item.k}: ${item.v}`}
              class="text-left px-2 py-1 rounded border border-vsc-border bg-vsc-sidebar min-w-0 cursor-pointer hover:border-vsc-focus"
            >
              <div class="text-[9px] text-vsc-muted">{item.k}</div>
              <div class="truncate select-all font-medium text-vsc-fg">{item.v}</div>
            </button>
          {/each}
        </div>

        <!-- 4-Bit Nibble Grid -->
        <div
          class="radix-bit-grid p-2 rounded border border-vsc-border bg-vsc-sidebar overflow-x-auto"
          class:radix-bit-grid-wide={isWide}
        >
          {#each nibbles as nib (nib.high)}
            <div class="inline-flex flex-col items-center gap-0.5">
              <div class="flex items-center justify-between w-full px-0.5 text-[9px] font-mono text-vsc-muted">
                <span>{nib.high}</span>
                <span>{nib.low}</span>
              </div>
              <div class="flex items-center gap-0.5">
                {#each nib.bits as bit (bit.idx)}
                  <button
                    type="button"
                    data-on={bit.on ? 'true' : 'false'}
                    onclick={() => handleFlipBit(bit.idx)}
                    title={`Bit ${bit.idx}`}
                    class="radix-bit-btn font-mono"
                  >
                    {bit.on ? '1' : '0'}
                  </button>
                {/each}
              </div>
            </div>
          {/each}
        </div>

        <!-- Quick Unary Bit Actions -->
        <div class="flex flex-wrap items-center gap-1 text-[10px] font-mono">
          <button
            type="button"
            onclick={() => setBitValue(0n)}
            class="px-2 py-0.5 rounded vsc-btn-sec cursor-pointer font-sans"
          >
            {i18n.t('radix.actZero')}
          </button>
          <button
            type="button"
            onclick={() => setBitValue((1n << BigInt(draft.bitWidth)) - 1n)}
            class="px-2 py-0.5 rounded vsc-btn-sec cursor-pointer font-sans"
          >
            {i18n.t('radix.actAllOnes')}
          </button>
          <button
            type="button"
            onclick={() => setBitValue(~activeBitValue)}
            class="px-2 py-0.5 rounded vsc-btn-sec cursor-pointer font-sans"
          >
            {i18n.t('radix.actNot')}
          </button>
          <button
            type="button"
            onclick={() => setBitValue(activeBitValue << 1n)}
            class="px-2 py-0.5 rounded vsc-btn-sec cursor-pointer"
          >
            {'<< 1'}
          </button>
          <button
            type="button"
            onclick={() => setBitValue(toSignedWidth(activeBitValue, draft.bitWidth) >> 1n)}
            class="px-2 py-0.5 rounded vsc-btn-sec cursor-pointer"
          >
            {'>> 1'}
          </button>
          <button
            type="button"
            onclick={() => setBitValue(activeBitValue >> 1n)}
            class="px-2 py-0.5 rounded vsc-btn-sec cursor-pointer"
          >
            {'>>> 1'}
          </button>
          <button
            type="button"
            onclick={() =>
              draft.bitWidth > 8 && setBitValue(byteSwapBigInt(activeBitValue, draft.bitWidth))}
            disabled={draft.bitWidth <= 8}
            class="px-2 py-0.5 rounded vsc-btn-sec cursor-pointer font-sans disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {i18n.t('radix.actBswap')}
          </button>
        </div>

        <!-- Unix chmod Low 9 Bits -->
        <details class="pt-1.5 border-t border-vsc-border">
          <summary class="text-[11px] font-medium cursor-pointer select-none flex items-center justify-between gap-2 text-vsc-muted">
            <span>{i18n.t('radix.chmodTitle')}</span>
            <span class="font-mono text-[10px] px-1.5 py-0.5 rounded bg-vsc-badge-bg text-vsc-badge-fg">
              {chmodBadgeText}
            </span>
          </summary>
          <div class="mt-2 flex flex-wrap gap-1.5 text-[11px]">
            {#each CHMOD_GROUPS as g (g.shift)}
              <div class="flex-1 min-w-[78px] p-1.5 rounded border border-vsc-border bg-vsc-sidebar space-y-1">
                <div class="text-[10px] font-medium truncate text-vsc-fg">
                  {i18n.t(g.labelKey)}
                </div>
                <div class="flex items-center gap-1.5 font-mono text-[10px]">
                  {#each CHMOD_BITS as b (b.off)}
                    {@const bitIdx = g.shift + b.off}
                    {@const unavailable = bitIdx >= draft.bitWidth}
                    {@const on = !unavailable && ((activeBitValue >> BigInt(bitIdx)) & 1n) === 1n}
                    <label
                      class="flex items-center gap-0.5"
                      class:opacity-40={unavailable}
                      class:cursor-not-allowed={unavailable}
                      class:cursor-pointer={!unavailable}
                      title={unavailable ? i18n.t('radix.chmodBit8Disabled') : undefined}
                    >
                      <input
                        type="checkbox"
                        checked={on}
                        disabled={unavailable}
                        onchange={(e) =>
                          handleChmodToggle(bitIdx, (e.currentTarget as HTMLInputElement).checked)}
                      />
                      <span>{b.ch}</span>
                    </label>
                  {/each}
                </div>
              </div>
            {/each}
          </div>
        </details>
      </div>

      <!-- Two-Operand Bitwise Calculator -->
      <div class="vsc-card p-2.5 space-y-2">
        <div class="text-xs font-medium text-vsc-fg">{i18n.t('radix.calcTitle')}</div>

        <div class="grid grid-cols-1 gap-2 text-[11px]">
          <div class="space-y-0.5">
            <label for="radix-bit-a" class="text-vsc-muted">{i18n.t('radix.opA')}</label>
            <input
              id="radix-bit-a"
              type="text"
              value={draft.bitInputA}
              oninput={(e) =>
                updateDraft({ bitInputA: (e.currentTarget as HTMLInputElement).value })}
              class="w-full px-2 py-1 text-xs font-mono vsc-input"
              class:border-vsc-danger={bitAInvalid}
              autocomplete="off"
            />
            {#if bitAInvalid}
              <div class="text-[10px] text-vsc-danger">{i18n.t('radix.bitInvalidA')}</div>
            {/if}
          </div>

          <div class="flex flex-wrap gap-1 font-mono text-[10px]">
            {#each BIT_OPS as op (op.id)}
              <button
                type="button"
                onclick={() => updateDraft({ bitOp: op.id })}
                class="px-2 py-1 rounded cursor-pointer transition-colors"
                class:bg-vsc-accent={draft.bitOp === op.id}
                class:text-vsc-accent-fg={draft.bitOp === op.id}
                class:vsc-btn-sec={draft.bitOp !== op.id}
              >
                {op.label}
              </button>
            {/each}
          </div>

          {#if !isUnaryOp}
            <div class="space-y-0.5">
              <label for="radix-bit-b" class="text-vsc-muted">
                {i18n.t(isShiftOp ? 'radix.shiftCount' : 'radix.opB')}
              </label>
              <input
                id="radix-bit-b"
                type="text"
                value={activeBitBText}
                oninput={(e) => handleBitBInput((e.currentTarget as HTMLInputElement).value)}
                class="w-full px-2 py-1 text-xs font-mono vsc-input"
                class:border-vsc-danger={Boolean(bitBError)}
                autocomplete="off"
              />
              {#if bitBError}
                <div class="text-[10px] text-vsc-danger">{bitBError}</div>
              {/if}
            </div>
          {/if}
        </div>

        <!-- Bitwise Alignment Visual Trace -->
        <div class="space-y-1">
          <div class="text-[10px] text-vsc-muted">{i18n.t('radix.visualTitle')}</div>
          <pre class="m-0 p-2 rounded border border-vsc-border bg-vsc-sidebar text-[10px] leading-4 font-mono overflow-x-auto select-all text-vsc-fg">{bitwiseEval ? bitwiseEval.visualLines.join('\n') : '—'}</pre>
        </div>

        <!-- Bitwise Result Cards -->
        <div class="space-y-1.5 pt-1 border-t border-vsc-border">
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <span class="text-[11px] font-medium text-vsc-fg">{i18n.t('radix.resultTitle')}</span>
            <div class="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onclick={() => bitwiseEval && setBitValue(bitwiseEval.result)}
                disabled={!bitwiseEval}
                class="text-[10px] px-1.5 py-0.5 rounded vsc-btn-sec cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {i18n.t('radix.applyToA')}
              </button>
              <button
                type="button"
                onclick={() => bitwiseEval && onInsert(getBitwisePrimaryOutput())}
                disabled={!bitwiseEval}
                title={i18n.t('common.insert')}
                class="text-[10px] px-1.5 py-0.5 rounded vsc-btn-sec cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
              >
                ↵
              </button>
              <button
                type="button"
                onclick={() => bitwiseEval && onCopy(getBitwisePrimaryOutput())}
                disabled={!bitwiseEval}
                title={i18n.t('common.copy')}
                class="text-[10px] px-1.5 py-0.5 rounded vsc-btn-primary cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
              >
                📋
              </button>
            </div>
          </div>

          {#if bitwiseEval}
            <div class="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
              <button
                type="button"
                onclick={() => onCopy(bitwiseEval.hex)}
                title={`HEX: ${bitwiseEval.hex}`}
                class="text-left px-2 py-1 rounded border border-vsc-border bg-vsc-sidebar min-w-0 cursor-pointer hover:border-vsc-focus"
              >
                <div class="text-[9px] text-vsc-muted">HEX</div>
                <div class="truncate select-all font-medium text-vsc-fg">{bitwiseEval.hex}</div>
              </button>
              <button
                type="button"
                onclick={() => onCopy(bitwiseEval.dec)}
                title={`DEC: ${bitwiseEval.dec}`}
                class="text-left px-2 py-1 rounded border border-vsc-border bg-vsc-sidebar min-w-0 cursor-pointer hover:border-vsc-focus"
              >
                <div class="text-[9px] text-vsc-muted">
                  {draft.bitSigned ? `DEC (Int${draft.bitWidth})` : `DEC (UInt${draft.bitWidth})`}
                </div>
                <div class="truncate select-all font-medium text-vsc-fg">{bitwiseEval.dec}</div>
              </button>
              <button
                type="button"
                onclick={() => onCopy(bitwiseEval.oct)}
                title={`OCT: ${bitwiseEval.oct}`}
                class="text-left px-2 py-1 rounded border border-vsc-border bg-vsc-sidebar min-w-0 cursor-pointer hover:border-vsc-focus"
                class:col-span-2={draft.bitWidth >= 64}
              >
                <div class="text-[9px] text-vsc-muted">OCT</div>
                <div
                  class="select-all font-medium text-vsc-fg"
                  class:break-all={draft.bitWidth >= 64}
                  class:truncate={draft.bitWidth < 64}
                >
                  {bitwiseEval.oct}
                </div>
              </button>
              <button
                type="button"
                onclick={() => onCopy(bitwiseEval.bin)}
                title={`BIN: ${bitwiseEval.bin}`}
                class="col-span-2 text-left px-2 py-1 rounded border border-vsc-border bg-vsc-sidebar min-w-0 cursor-pointer hover:border-vsc-focus"
              >
                <div class="text-[9px] text-vsc-muted">BIN</div>
                <div class="break-all select-all font-medium text-vsc-fg">{bitwiseEval.bin}</div>
              </button>
            </div>
          {/if}
        </div>
      </div>
    </div>
  {/if}
</div>
