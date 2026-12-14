<script lang="ts">
  import type { PanelDraftState } from '@shared/protocol';
  import { getUtf8ByteLength } from '@shared/tools/base64';
  import {
    countCodePoints,
    decodeUnicode,
    encodeUnicode,
    inspectUnicodeCodePoints,
    type UnicodeFormat,
  } from '@shared/tools/unicode';
  import { i18n } from '../lib/i18n.svelte';

  type UnicodeDraft = NonNullable<PanelDraftState['unicode']>;

  interface Props {
    isWide: boolean;
    draft: UnicodeDraft;
    onDraftChange: (next: UnicodeDraft) => void;
    onCopy: (text: string) => void;
    onInsert: (text: string) => void;
    onToast: (msg: string) => void;
  }

  const DEMO_TEXT = 'Hello 世界 🚀 Inline Toolkit';
  const FORMAT_OPTIONS: ReadonlyArray<{ id: UnicodeFormat; label: string }> = [
    { id: 'u4', label: '\\uXXXX' },
    { id: 'es6', label: '\\u{X}' },
    { id: 'codepoint', label: 'U+XXXX' },
    { id: 'html', label: '&#x;' },
  ];

  let { isWide, draft, onDraftChange, onCopy, onInsert, onToast }: Props = $props();

  function updateDraft(patch: Partial<UnicodeDraft>): void {
    onDraftChange({ ...draft, ...patch });
  }

  const isEncode = $derived(draft.mode === 'encode');
  const inputCodePoints = $derived(countCodePoints(draft.input));
  const inputBytes = $derived(getUtf8ByteLength(draft.input));

  const output = $derived(
    isEncode
      ? encodeUnicode(draft.input, {
          format: draft.format,
          nonAsciiOnly: draft.nonAsciiOnly,
          uppercase: draft.uppercase,
        })
      : decodeUnicode(draft.input)
  );

  const inspection = $derived(inspectUnicodeCodePoints(isEncode ? draft.input : output, 24));

  function handleSwap(): void {
    const nextMode = isEncode ? 'decode' : 'encode';
    const nextInput = output ? output : draft.input;
    updateDraft({ mode: nextMode, input: nextInput });
    onToast(i18n.t('toast.swapped'));
  }

  function handleDemo(): void {
    const sample = isEncode
      ? DEMO_TEXT
      : encodeUnicode(DEMO_TEXT, {
          format: draft.format,
          nonAsciiOnly: draft.nonAsciiOnly,
          uppercase: draft.uppercase,
        });
    updateDraft({ input: sample });
  }
</script>

<div class="space-y-2.5">
  <!-- Mode Switch + Swap -->
  <div class="flex items-center gap-1.5">
    <div class="flex-1 grid grid-cols-2 p-0.5 rounded-md border border-vsc-border bg-vsc-editor">
      <button
        type="button"
        onclick={() => updateDraft({ mode: 'encode' })}
        class="py-1 text-xs font-medium rounded cursor-pointer transition-colors truncate px-1.5"
        class:bg-vsc-accent={isEncode}
        class:text-vsc-accent-fg={isEncode}
        class:text-vsc-muted={!isEncode}
      >
        {i18n.t('uni.modeEncode')}
      </button>
      <button
        type="button"
        onclick={() => updateDraft({ mode: 'decode' })}
        class="py-1 text-xs font-medium rounded cursor-pointer transition-colors truncate px-1.5"
        class:bg-vsc-accent={!isEncode}
        class:text-vsc-accent-fg={!isEncode}
        class:text-vsc-muted={isEncode}
      >
        {i18n.t('uni.modeDecode')}
      </button>
    </div>
    <button
      type="button"
      onclick={handleSwap}
      class="px-2 py-1.5 text-xs font-semibold vsc-btn-sec cursor-pointer shrink-0"
      title={i18n.t('uni.swapTitle')}
    >
      ⇅
    </button>
  </div>

  <div class="grid gap-2.5" class:grid-cols-2={isWide} class:grid-cols-1={!isWide}>
    <!-- Left Column: Input & Options -->
    <div class="space-y-2.5 min-w-0">
      <div class="vsc-card p-2.5 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <label for="uni-input" class="text-xs font-medium truncate text-vsc-fg">
            {i18n.t(isEncode ? 'uni.inputText' : 'uni.inputEncoded')}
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

        <textarea
          id="uni-input"
          rows="4"
          value={draft.input}
          oninput={(e) => updateDraft({ input: (e.currentTarget as HTMLTextAreaElement).value })}
          placeholder={i18n.t(isEncode ? 'uni.placeholderEncode' : 'uni.placeholderDecode')}
          class="w-full px-2.5 py-1.5 text-xs font-mono vsc-input resize-y leading-relaxed"
        ></textarea>

        <div class="text-[11px] font-mono truncate text-vsc-muted">
          {inputCodePoints} cp · {draft.input.length} UTF-16 · {inputBytes} B
        </div>
      </div>

      <div class="vsc-card p-2.5 space-y-2 text-xs">
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <span class="text-vsc-muted">{i18n.t('uni.format')}</span>
          <div class="flex flex-wrap items-center justify-end gap-1">
            {#each FORMAT_OPTIONS as opt (opt.id)}
              <button
                type="button"
                onclick={() => updateDraft({ format: opt.id })}
                class="px-1.5 py-0.5 rounded text-[11px] font-mono cursor-pointer"
                class:bg-vsc-accent={draft.format === opt.id}
                class:text-vsc-accent-fg={draft.format === opt.id}
                class:vsc-btn-sec={draft.format !== opt.id}
              >
                {opt.label}
              </button>
            {/each}
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1.5 border-t border-vsc-border">
          <label class="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.nonAsciiOnly}
              onchange={(e) =>
                updateDraft({ nonAsciiOnly: (e.currentTarget as HTMLInputElement).checked })}
            />
            <span>{i18n.t('uni.nonAsciiOnly')}</span>
          </label>
          <label class="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.uppercase}
              onchange={(e) =>
                updateDraft({ uppercase: (e.currentTarget as HTMLInputElement).checked })}
            />
            <span>{i18n.t('uni.uppercase')}</span>
          </label>
        </div>
      </div>
    </div>

    <!-- Right Column: Output & Code Points Breakdown -->
    <div class="space-y-2.5 min-w-0">
      <div class="vsc-card p-2.5 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium truncate text-vsc-fg">
            {i18n.t(isEncode ? 'uni.outputEncoded' : 'uni.outputDecoded')}
          </span>
          <div class="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onclick={() => output && onInsert(output)}
              class="px-2 py-0.5 text-[11px] vsc-btn-sec cursor-pointer whitespace-nowrap"
              title={i18n.t('common.insert')}
            >
              ↵{#if isWide}<span class="ml-1">{i18n.t('common.insert')}</span>{/if}
            </button>
            <button
              type="button"
              onclick={() => output && onCopy(output)}
              class="px-2 py-0.5 text-[11px] vsc-btn-primary cursor-pointer whitespace-nowrap"
              title={i18n.t('common.copy')}
            >
              📋<span class="ml-1">{i18n.t('common.copy')}</span>
            </button>
          </div>
        </div>

        <textarea
          rows="4"
          readonly
          value={output}
          class="w-full px-2.5 py-1.5 text-xs font-mono vsc-input resize-y leading-relaxed select-all"
        ></textarea>
      </div>

      <div class="vsc-card p-2.5 space-y-1.5">
        <div class="flex items-center justify-between gap-2">
          <span class="text-[11px] font-medium text-vsc-fg">{i18n.t('uni.breakdown')}</span>
          {#if inspection.total > 0}
            <span class="text-[10px] font-mono text-vsc-muted">
              {inspection.total > inspection.items.length
                ? i18n.t('uni.breakdownMore', {
                    shown: inspection.items.length,
                    total: inspection.total,
                  })
                : `${inspection.total} cp`}
            </span>
          {/if}
        </div>

        {#if inspection.items.length === 0}
          <div class="text-[11px] text-vsc-muted">{i18n.t('uni.emptyBreakdown')}</div>
        {:else}
          <div class="flex flex-wrap gap-1">
            {#each inspection.items as item, idx (`${idx}-${item.codePointHex}`)}
              <button
                type="button"
                onclick={() => onCopy(item.codePointHex)}
                title={`${item.codePointHex} · UTF-8: ${item.utf8Hex}`}
                class="px-1.5 py-0.5 rounded border border-vsc-border bg-vsc-sidebar text-[10px] font-mono flex items-center gap-1 cursor-pointer hover:border-vsc-focus text-vsc-fg"
              >
                <span>{item.glyph}</span>
                <span class="text-vsc-accent">{item.codePointHex}</span>
              </button>
            {/each}
          </div>
        {/if}
      </div>
    </div>
  </div>
</div>
