<script lang="ts">
  import type { PanelDraftState } from '@shared/protocol';
  import { getUtf8ByteLength } from '@shared/tools/base64';
  import {
    decodeUrlText,
    encodeUrlText,
    parseQueryParams,
    type UrlCodecScope,
  } from '@shared/tools/urlCodec';
  import { i18n } from '../lib/i18n.svelte';

  type UrlEncDraft = NonNullable<PanelDraftState['urlEnc']>;

  interface Props {
    isWide: boolean;
    draft: UrlEncDraft;
    onDraftChange: (next: UrlEncDraft) => void;
    onCopy: (text: string) => void;
    onInsert: (text: string) => void;
    onToast: (msg: string) => void;
  }

  const DEMO_URL = 'https://inline-toolkit.dev/search?q=你好世界 &lang=zh-cn&tag=a+b/c';

  let { isWide, draft, onDraftChange, onCopy, onInsert, onToast }: Props = $props();

  function updateDraft(patch: Partial<UrlEncDraft>): void {
    onDraftChange({ ...draft, ...patch });
  }

  const isEncode = $derived(draft.mode === 'encode');
  const inputBytes = $derived(getUtf8ByteLength(draft.input));

  const scopeHint = $derived(
    isEncode
      ? draft.scope === 'uri'
        ? 'encodeURI'
        : 'encodeURIComponent'
      : draft.scope === 'uri'
        ? 'decodeURI'
        : 'decodeURIComponent'
  );

  const computed = $derived.by(() => {
    if (!draft.input) {
      return { output: '', error: false };
    }
    if (draft.mode === 'encode') {
      return {
        output: encodeUrlText(draft.input, draft.scope, draft.plusSpace),
        error: false,
      };
    }
    const decoded = decodeUrlText(draft.input, draft.scope, draft.plusSpace);
    return decoded.ok ? { output: decoded.value, error: false } : { output: '', error: true };
  });

  const queryParams = $derived.by(() => {
    if (computed.error) return [];
    if (isEncode) {
      return parseQueryParams(draft.input, draft.plusSpace, 20, false);
    }
    const rawTrimmed = draft.input.trim();
    const hasRawDelimiters =
      rawTrimmed.includes('?') ||
      (rawTrimmed.includes('=') && !rawTrimmed.includes('\n') && !rawTrimmed.includes('://'));
    if (hasRawDelimiters) {
      return parseQueryParams(draft.input, draft.plusSpace, 20, true);
    }
    return parseQueryParams(computed.output, draft.plusSpace, 20, false);
  });

  function handleSwap(): void {
    const nextMode = isEncode ? 'decode' : 'encode';
    const nextInput = computed.output ? computed.output : draft.input;
    updateDraft({ mode: nextMode, input: nextInput });
    onToast(i18n.t('toast.swapped'));
  }

  function handleDemo(): void {
    const sample = isEncode ? DEMO_URL : encodeUrlText(DEMO_URL, draft.scope, draft.plusSpace);
    updateDraft({ input: sample });
  }

  function setScope(scope: UrlCodecScope): void {
    updateDraft({ scope });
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
        {i18n.t('urlc.modeEncode')}
      </button>
      <button
        type="button"
        onclick={() => updateDraft({ mode: 'decode' })}
        class="py-1 text-xs font-medium rounded cursor-pointer transition-colors truncate px-1.5"
        class:bg-vsc-accent={!isEncode}
        class:text-vsc-accent-fg={!isEncode}
        class:text-vsc-muted={isEncode}
      >
        {i18n.t('urlc.modeDecode')}
      </button>
    </div>
    <button
      type="button"
      onclick={handleSwap}
      class="px-2 py-1.5 text-xs font-semibold vsc-btn-sec cursor-pointer shrink-0"
      title={i18n.t('urlc.swapTitle')}
    >
      ⇅
    </button>
  </div>

  <div class="grid gap-2.5" class:grid-cols-2={isWide} class:grid-cols-1={!isWide}>
    <!-- Left Column: Input & Options -->
    <div class="space-y-2.5 min-w-0">
      <div class="vsc-card p-2.5 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <label for="urlc-input" class="text-xs font-medium truncate text-vsc-fg">
            {i18n.t(isEncode ? 'urlc.inputPlain' : 'urlc.inputEncoded')}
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
          id="urlc-input"
          rows="4"
          value={draft.input}
          oninput={(e) => updateDraft({ input: (e.currentTarget as HTMLTextAreaElement).value })}
          placeholder={i18n.t(isEncode ? 'urlc.placeholderEncode' : 'urlc.placeholderDecode')}
          class="w-full px-2.5 py-1.5 text-xs font-mono vsc-input resize-y leading-relaxed"
        ></textarea>

        <div class="flex items-center justify-between gap-2 text-[11px]">
          <span class="font-mono truncate text-vsc-muted">
            {draft.input.length} chars · {inputBytes} B
          </span>
          <span class="text-[10px] font-mono px-1.5 py-0.5 rounded shrink-0 bg-vsc-badge-bg text-vsc-badge-fg">
            {scopeHint}
          </span>
        </div>
      </div>

      <div class="vsc-card p-2.5 space-y-2 text-xs">
        <div class="flex items-center justify-between gap-2">
          <span class="text-vsc-muted">{i18n.t('urlc.scope')}</span>
          <div class="flex items-center gap-1">
            <button
              type="button"
              onclick={() => setScope('component')}
              class="px-2 py-0.5 rounded text-[11px] font-mono cursor-pointer"
              class:bg-vsc-accent={draft.scope === 'component'}
              class:text-vsc-accent-fg={draft.scope === 'component'}
              class:vsc-btn-sec={draft.scope !== 'component'}
            >
              {i18n.t('urlc.scopeComponent')}
            </button>
            <button
              type="button"
              onclick={() => setScope('uri')}
              class="px-2 py-0.5 rounded text-[11px] font-mono cursor-pointer"
              class:bg-vsc-accent={draft.scope === 'uri'}
              class:text-vsc-accent-fg={draft.scope === 'uri'}
              class:vsc-btn-sec={draft.scope !== 'uri'}
            >
              {i18n.t('urlc.scopeUri')}
            </button>
          </div>
        </div>
        <label class="flex items-center gap-1.5 cursor-pointer pt-1.5 border-t border-vsc-border">
          <input
            type="checkbox"
            checked={draft.plusSpace}
            onchange={(e) =>
              updateDraft({ plusSpace: (e.currentTarget as HTMLInputElement).checked })}
          />
          <span>{i18n.t('urlc.plusSpace')}</span>
        </label>
      </div>
    </div>

    <!-- Right Column: Output & Query Params -->
    <div class="space-y-2.5 min-w-0">
      <div class="vsc-card p-2.5 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium truncate text-vsc-fg">
            {i18n.t(isEncode ? 'urlc.outputEncoded' : 'urlc.outputDecoded')}
          </span>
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
            ✕ {i18n.t('urlc.invalid')}
          </div>
        {/if}

        <textarea
          rows="4"
          readonly
          value={computed.output}
          class="w-full px-2.5 py-1.5 text-xs font-mono vsc-input resize-y leading-relaxed select-all"
        ></textarea>
      </div>

      {#if queryParams.length > 0}
        <div class="vsc-card p-2.5 space-y-1.5">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[11px] font-medium text-vsc-fg">{i18n.t('urlc.queryPreview')}</span>
            <span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-vsc-badge-bg text-vsc-badge-fg">
              {queryParams.length}
            </span>
          </div>
          <div class="space-y-1">
            {#each queryParams as param, idx (`${idx}-${param.key}`)}
              <div class="flex items-center justify-between gap-2 px-2 py-1 rounded border border-vsc-border bg-vsc-sidebar text-[11px]">
                <div class="min-w-0 flex items-center gap-1.5 font-mono">
                  <span class="font-medium shrink-0 text-vsc-accent">{param.key}</span>
                  <span class="text-vsc-muted">=</span>
                  <span class="truncate text-vsc-fg" title={param.value}>{param.value}</span>
                </div>
                <button
                  type="button"
                  onclick={() => onCopy(param.value)}
                  class="px-1.5 py-0.5 text-[10px] rounded vsc-btn-sec cursor-pointer shrink-0"
                  title={i18n.t('common.copy')}
                >
                  📋
                </button>
              </div>
            {/each}
          </div>
        </div>
      {/if}
    </div>
  </div>
</div>
