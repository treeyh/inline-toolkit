<script lang="ts">
  import type { PanelDraftState } from '@shared/protocol';
  import {
    decodeBase64,
    encodeBase64,
    getUtf8ByteLength,
    toBase64DataUrl,
  } from '@shared/tools/base64';
  import { i18n } from '../lib/i18n.svelte';

  type Base64Draft = NonNullable<PanelDraftState['base64']>;

  interface Props {
    isWide: boolean;
    draft: Base64Draft;
    onDraftChange: (next: Base64Draft) => void;
    onCopy: (text: string) => void;
    onInsert: (text: string) => void;
    onToast: (msg: string) => void;
  }

  const DEMO_TEXT = '{"app":"Inline Toolkit","msg":"你好世界 🚀"}';

  let { isWide, draft, onDraftChange, onCopy, onInsert, onToast }: Props = $props();

  function updateDraft(patch: Partial<Base64Draft>): void {
    onDraftChange({ ...draft, ...patch });
  }

  const isEncode = $derived(draft.mode === 'encode');
  const inputBytes = $derived(getUtf8ByteLength(draft.input));

  const computed = $derived.by(() => {
    if (!draft.input) {
      return { output: '', error: false };
    }
    if (draft.mode === 'encode') {
      return {
        output: encodeBase64(draft.input, {
          urlSafe: draft.urlSafe,
          noPad: draft.noPad,
          lineMode: draft.lineMode,
        }),
        error: false,
      };
    }
    const decoded = decodeBase64(draft.input, { lineMode: draft.lineMode });
    return decoded.ok ? { output: decoded.value, error: false } : { output: '', error: true };
  });

  const outputBytes = $derived(getUtf8ByteLength(computed.output));

  function handleSwap(): void {
    const nextMode = isEncode ? 'decode' : 'encode';
    const nextInput = computed.output ? computed.output : draft.input;
    updateDraft({ mode: nextMode, input: nextInput });
    onToast(i18n.t('toast.swapped'));
  }

  function handleDemo(): void {
    const sample = isEncode
      ? DEMO_TEXT
      : encodeBase64(DEMO_TEXT, {
          urlSafe: draft.urlSafe,
          noPad: draft.noPad,
          lineMode: false,
        });
    updateDraft({ input: sample });
  }

  function handleCopyDataUrl(): void {
    if (!draft.input) return;
    onCopy(toBase64DataUrl(draft.input));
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
        {i18n.t('b64.modeEncode')}
      </button>
      <button
        type="button"
        onclick={() => updateDraft({ mode: 'decode' })}
        class="py-1 text-xs font-medium rounded cursor-pointer transition-colors truncate px-1.5"
        class:bg-vsc-accent={!isEncode}
        class:text-vsc-accent-fg={!isEncode}
        class:text-vsc-muted={isEncode}
      >
        {i18n.t('b64.modeDecode')}
      </button>
    </div>
    <button
      type="button"
      onclick={handleSwap}
      class="px-2 py-1.5 text-xs font-semibold vsc-btn-sec cursor-pointer shrink-0"
      title={i18n.t('b64.swapTitle')}
    >
      ⇅
    </button>
  </div>

  <div class="grid gap-2.5" class:grid-cols-2={isWide} class:grid-cols-1={!isWide}>
    <!-- Left Column: Input & Options -->
    <div class="space-y-2.5 min-w-0">
      <div class="vsc-card p-2.5 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <label for="b64-input" class="text-xs font-medium truncate text-vsc-fg">
            {i18n.t(isEncode ? 'b64.inputPlain' : 'b64.inputEncoded')}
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
          id="b64-input"
          rows="4"
          value={draft.input}
          oninput={(e) => updateDraft({ input: (e.currentTarget as HTMLTextAreaElement).value })}
          placeholder={i18n.t(isEncode ? 'b64.placeholderEncode' : 'b64.placeholderDecode')}
          class="w-full px-2.5 py-1.5 text-xs font-mono vsc-input resize-y leading-relaxed"
        ></textarea>

        <div class="flex items-center justify-between gap-2 text-[11px]">
          <span class="font-mono truncate text-vsc-muted">
            {draft.input.length} chars · {inputBytes} B
          </span>
          <span class="text-[10px] px-1.5 py-0.5 rounded shrink-0 bg-vsc-badge-bg text-vsc-badge-fg">
            UTF-8
          </span>
        </div>
      </div>

      <div class="vsc-card p-2.5 text-xs">
        <div class="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <label class="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.urlSafe}
              onchange={(e) =>
                updateDraft({ urlSafe: (e.currentTarget as HTMLInputElement).checked })}
            />
            <span>{i18n.t('b64.urlSafe')}</span>
          </label>
          <label class="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.noPad}
              onchange={(e) =>
                updateDraft({ noPad: (e.currentTarget as HTMLInputElement).checked })}
            />
            <span>{i18n.t('b64.noPad')}</span>
          </label>
          <label class="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.lineMode}
              onchange={(e) =>
                updateDraft({ lineMode: (e.currentTarget as HTMLInputElement).checked })}
            />
            <span>{i18n.t('b64.lineMode')}</span>
          </label>
        </div>
      </div>
    </div>

    <!-- Right Column: Output -->
    <div class="space-y-2.5 min-w-0">
      <div class="vsc-card p-2.5 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-1.5 min-w-0">
            <span class="text-xs font-medium truncate text-vsc-fg">
              {i18n.t(isEncode ? 'b64.outputEncoded' : 'b64.outputDecoded')}
            </span>
            <span class="text-[10px] font-mono px-1.5 py-0.5 rounded shrink-0 bg-vsc-sidebar text-vsc-muted">
              {computed.output ? `${computed.output.length} chars · ${outputBytes} B` : '0 B'}
            </span>
          </div>
          <div class="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onclick={() => computed.output && onInsert(computed.output)}
              class="px-2 py-0.5 text-[11px] vsc-btn-sec cursor-pointer whitespace-nowrap"
              title={i18n.t('common.insert')}
            >
              ↵{#if isWide}<span class="ml-1">{i18n.t('common.insert')}</span>{/if}
            </button>
            <button
              type="button"
              onclick={() => computed.output && onCopy(computed.output)}
              class="px-2 py-0.5 text-[11px] vsc-btn-primary cursor-pointer whitespace-nowrap"
              title={i18n.t('common.copy')}
            >
              📋<span class="ml-1">{i18n.t('common.copy')}</span>
            </button>
          </div>
        </div>

        {#if computed.error}
          <div class="p-2 rounded border border-vsc-error text-vsc-error text-xs bg-vsc-sidebar">
            ✕ {i18n.t('b64.invalid')}
          </div>
        {/if}

        <textarea
          rows="5"
          readonly
          value={computed.output}
          class="w-full px-2.5 py-1.5 text-xs font-mono vsc-input resize-y leading-relaxed select-all"
        ></textarea>

        <div class="flex items-center justify-between gap-2 text-[11px]">
          <span class="font-mono truncate text-vsc-muted">
            {i18n.t(draft.urlSafe ? 'b64.variantUrl' : 'b64.variantStd')}
          </span>
          {#if isEncode}
            <button
              type="button"
              onclick={handleCopyDataUrl}
              class="text-[11px] px-1.5 py-0.5 rounded vsc-btn-sec cursor-pointer whitespace-nowrap"
            >
              {i18n.t('b64.copyDataUrl')}
            </button>
          {/if}
        </div>
      </div>
    </div>
  </div>
</div>
