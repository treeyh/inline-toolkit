<script lang="ts">
  import type { PanelDraftState } from '@shared/protocol';
  import { getUtf8ByteLength } from '@shared/tools/base64';
  import {
    hasLargeInteger,
    inspectJsonStats,
    JsonToolError,
    resolveJsonIndent,
    transformParsedJsonValue,
    unescapeJson,
    validateJson,
    type JsonIndentOption,
    type JsonOperation,
  } from '@shared/tools/json';
  import { i18n } from '../lib/i18n.svelte';

  type JsonDraft = NonNullable<PanelDraftState['json']>;

  interface Props {
    isWide: boolean;
    draft: JsonDraft;
    onDraftChange: (next: JsonDraft) => void;
    onCopy: (text: string) => void;
    onInsert: (text: string) => void;
    onToast: (msg: string) => void;
    onRequestEditorContent: () => void;
  }

  const DEMO_PAYLOADS: readonly string[] = [
    '{"z_env":"prod","app":"Inline Toolkit","msg":"你好世界 🚀","meta":{"version":"0.5.0","offline":true},"items":[3,1,2]}',
    '"{\\"z_env\\":\\"prod\\",\\"msg\\":\\"你好世界\\",\\"nested\\":{\\"ok\\":true}}"',
    '{"msg":"\\u4f60\\u597d\\u4e16\\u754c \\ud83d\\ude80","lang":"zh-CN"}',
    '{"orderId":1844674407370955161,"status":"paid","amount":99.5}',
  ];

  const INDENT_OPTIONS: ReadonlyArray<{ id: JsonIndentOption; label: string }> = [
    { id: '2', label: '2' },
    { id: '4', label: '4' },
    { id: 'tab', label: 'Tab' },
  ];

  const OP_BUTTONS: ReadonlyArray<{ id: JsonOperation; labelKey: string }> = [
    { id: 'prettify', labelKey: 'json.opPrettify' },
    { id: 'minify', labelKey: 'json.opMinify' },
    { id: 'sort', labelKey: 'json.opSort' },
    { id: 'validate', labelKey: 'json.opValidate' },
    { id: 'escape', labelKey: 'json.opEscape' },
    { id: 'unescape', labelKey: 'json.opUnescape' },
    { id: 'toUnicode', labelKey: 'json.opToUnicode' },
    { id: 'fromUnicode', labelKey: 'json.opFromUnicode' },
  ];

  const OP_LABEL_MAP: Record<JsonOperation, string> = {
    prettify: 'json.opPrettify',
    minify: 'json.opMinify',
    sort: 'json.opSort',
    validate: 'json.opValidate',
    escape: 'json.opEscape',
    unescape: 'json.opUnescape',
    toUnicode: 'json.opToUnicode',
    fromUnicode: 'json.opFromUnicode',
  };

  let {
    isWide,
    draft,
    onDraftChange,
    onCopy,
    onInsert,
    onToast,
    onRequestEditorContent,
  }: Props = $props();

  let demoIndex = $state(0);
  let inputTextareaEl = $state<HTMLTextAreaElement | null>(null);
  let outputTextareaEl = $state<HTMLTextAreaElement | null>(null);

  // Reset manual narrow-mode resize-y inline heights when toggling wide/narrow mode
  $effect(() => {
    void isWide;
    if (inputTextareaEl) inputTextareaEl.style.height = '';
    if (outputTextareaEl) outputTextareaEl.style.height = '';
  });

  function updateDraft(patch: Partial<JsonDraft>): void {
    onDraftChange({ ...draft, ...patch });
  }

  const inputBytes = $derived(getUtf8ByteLength(draft.input));
  const hasInput = $derived(draft.input.trim().length > 0);
  const validation = $derived(hasInput && draft.op !== 'unescape' ? validateJson(draft.input) : null);
  const showBigIntWarn = $derived(
    draft.op !== 'unescape' && Boolean(validation?.valid) && hasLargeInteger(draft.input)
  );
  const indentLabel = $derived(
    draft.indent === 'tab' ? 'Tab' : i18n.t('json.indentSpaces', { n: draft.indent })
  );

  interface ComputedJsonResult {
    output: string;
    errorText: string;
    validDetailText: string;
    hintText: string;
  }

  const computed: ComputedJsonResult = $derived.by(() => {
    if (!hasInput) {
      return { output: '', errorText: '', validDetailText: '', hintText: '' };
    }

    const indent = resolveJsonIndent(draft.indent);

    if (draft.op === 'unescape') {
      try {
        return {
          output: unescapeJson(draft.input),
          errorText: '',
          validDetailText: '',
          hintText: '',
        };
      } catch (err) {
        const errorText =
          err instanceof JsonToolError && err.code === 'UNESCAPE_NOT_STRING'
            ? i18n.t('json.errUnescapeNotString')
            : i18n.t('json.errUnescapeInvalid');
        return { output: '', errorText, validDetailText: '', hintText: '' };
      }
    }

    if (!validation || !validation.valid) {
      return {
        output: '',
        errorText: i18n.t('json.errInvalid', {
          err: validation && !validation.valid ? validation.error : 'Invalid JSON',
        }),
        validDetailText: '',
        hintText: '',
      };
    }

    try {
      if (draft.op === 'validate') {
        const stats = inspectJsonStats(validation.value);
        return {
          output: transformParsedJsonValue('prettify', validation.value, indent),
          errorText: '',
          validDetailText: i18n.t('json.validDetail', {
            type: stats.type,
            keys: stats.keys,
            depth: stats.depth,
          }),
          hintText: i18n.t('json.hintIndented', { indent: indentLabel }),
        };
      }

      const output = transformParsedJsonValue(draft.op, validation.value, indent);
      const hintText =
        draft.op === 'prettify' || draft.op === 'sort'
          ? i18n.t('json.hintIndented', { indent: indentLabel })
          : i18n.t('json.hintSingleLine');
      return { output, errorText: '', validDetailText: '', hintText };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return {
        output: '',
        errorText: i18n.t('json.errInvalid', { err: msg }),
        validDetailText: '',
        hintText: '',
      };
    }
  });

  const outputBytes = $derived(getUtf8ByteLength(computed.output));

  function handleDemo(): void {
    demoIndex = (demoIndex + 1) % DEMO_PAYLOADS.length;
    updateDraft({ input: DEMO_PAYLOADS[demoIndex]! });
  }

  function handleApplyBack(): void {
    if (!computed.output) return;
    updateDraft({ input: computed.output });
    onToast(i18n.t('json.toastAppliedBack'));
  }
</script>

<div
  class:space-y-2.5={!isWide}
  class:flex={isWide}
  class:flex-col={isWide}
  class:flex-1={isWide}
  class:min-h-[320px]={isWide}
  class:gap-2.5={isWide}
>
  <!-- Quick Actions Toolbar -->
  <div class="vsc-card p-2 space-y-2 shrink-0">
    <div class="flex items-center justify-between gap-2 text-[11px]">
      <span class="font-medium truncate text-vsc-fg">{i18n.t('json.actionsTitle')}</span>
      <div class="flex items-center gap-1 shrink-0">
        <span class="text-[10px] text-vsc-muted">{i18n.t('json.indentLabel')}</span>
        {#each INDENT_OPTIONS as opt (opt.id)}
          <button
            type="button"
            onclick={() => updateDraft({ indent: opt.id })}
            class="px-1.5 py-0.5 rounded text-[10px] font-mono cursor-pointer transition-colors"
            class:bg-vsc-accent={draft.indent === opt.id}
            class:text-vsc-accent-fg={draft.indent === opt.id}
            class:bg-vsc-sidebar={draft.indent !== opt.id}
            class:text-vsc-muted={draft.indent !== opt.id}
          >
            {opt.label}
          </button>
        {/each}
      </div>
    </div>

    <div
      class="grid gap-1"
      class:grid-cols-8={isWide}
      class:grid-cols-4={!isWide}
    >
      {#each OP_BUTTONS as btn (btn.id)}
        <button
          type="button"
          onclick={() => updateDraft({ op: btn.id })}
          title={i18n.t(btn.labelKey)}
          class="py-1 px-1 text-[11px] font-medium rounded cursor-pointer truncate transition-colors"
          class:bg-vsc-accent={draft.op === btn.id}
          class:text-vsc-accent-fg={draft.op === btn.id}
          class:bg-vsc-sidebar={draft.op !== btn.id}
          class:text-vsc-muted={draft.op !== btn.id}
        >
          {i18n.t(btn.labelKey)}
        </button>
      {/each}
    </div>
  </div>

  <!-- Input & Output Grid (fills remaining viewport height in wide mode) -->
  <div
    class="grid gap-2.5"
    class:grid-cols-2={isWide}
    class:grid-cols-1={!isWide}
    class:grid-rows-[minmax(min-content,1fr)]={isWide}
    class:flex-1={isWide}
    class:min-h-0={isWide}
    class:items-stretch={isWide}
  >
    <!-- Left Column: Input -->
    <div
      class="vsc-card p-2.5 min-w-0"
      class:space-y-2={!isWide}
      class:flex={isWide}
      class:flex-col={isWide}
      class:gap-2={isWide}
      class:min-h-0={isWide}
      class:h-full={isWide}
    >
      <div class="flex items-center justify-between gap-1.5 flex-wrap shrink-0">
        <label for="json-input" class="text-xs font-medium truncate text-vsc-fg">
          {i18n.t('json.inputLabel')}
        </label>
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
        bind:this={inputTextareaEl}
        id="json-input"
        rows={isWide ? undefined : 7}
        value={draft.input}
        oninput={(e) => updateDraft({ input: (e.currentTarget as HTMLTextAreaElement).value })}
        placeholder={i18n.t('json.inputPlaceholder')}
        class="w-full px-2.5 py-1.5 text-xs font-mono vsc-input leading-relaxed"
        class:resize-y={!isWide}
        class:resize-none={isWide}
        class:flex-1={isWide}
        class:min-h-[140px]={isWide}
      ></textarea>

      <div class="flex items-center justify-between gap-2 text-[11px] shrink-0">
        {#if !hasInput}
          <span class="font-medium truncate text-vsc-muted">—</span>
        {:else if draft.op === 'unescape'}
          {#if !computed.errorText}
            <span class="font-medium truncate text-vsc-success">{i18n.t('json.validBadge')}</span>
          {:else}
            <span class="font-medium truncate text-vsc-error">{i18n.t('json.invalidBadge')}</span>
          {/if}
        {:else if validation?.valid}
          <span class="font-medium truncate text-vsc-success">{i18n.t('json.validBadge')}</span>
        {:else if validation && validation.line && validation.col}
          <span class="font-medium truncate text-vsc-error">
            {i18n.t('json.invalidAt', { line: validation.line, col: validation.col })}
          </span>
        {:else}
          <span class="font-medium truncate text-vsc-error">{i18n.t('json.invalidBadge')}</span>
        {/if}
        <span class="font-mono text-[10px] truncate shrink-0 text-vsc-muted">
          {draft.input.length} chars · {inputBytes} B
        </span>
      </div>

      {#if showBigIntWarn}
        <div class="text-[11px] px-2 py-1 rounded leading-snug shrink-0 vsc-banner-warn">
          {i18n.t('json.bigIntWarn')}
        </div>
      {/if}
    </div>

    <!-- Right Column: Output -->
    <div
      class="vsc-card p-2.5 min-w-0"
      class:space-y-2={!isWide}
      class:flex={isWide}
      class:flex-col={isWide}
      class:gap-2={isWide}
      class:min-h-0={isWide}
      class:h-full={isWide}
    >
      <div class="flex items-center justify-between gap-1.5 flex-wrap shrink-0">
        <div class="flex items-center gap-1.5 min-w-0">
          <span class="text-xs font-medium truncate text-vsc-fg">
            {i18n.t('json.outputLabel')}
          </span>
          <span class="text-[10px] font-mono px-1.5 py-0.5 rounded shrink-0 bg-vsc-badge-bg text-vsc-badge-fg">
            {i18n.t(OP_LABEL_MAP[draft.op])}
          </span>
        </div>
        <div class="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onclick={handleApplyBack}
            disabled={!computed.output}
            class="px-1.5 py-0.5 text-[11px] vsc-btn-sec cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
            title={i18n.t('json.applyBackTitle')}
          >
            ⇅{#if isWide}<span class="ml-1">{i18n.t('json.applyBack')}</span>{/if}
          </button>
          <button
            type="button"
            onclick={() => computed.output && onInsert(computed.output)}
            disabled={!computed.output}
            class="px-2 py-0.5 text-[11px] vsc-btn-sec cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
            title={i18n.t('common.insert')}
          >
            ↵{#if isWide}<span class="ml-1">{i18n.t('common.insert')}</span>{/if}
          </button>
          <button
            type="button"
            onclick={() => computed.output && onCopy(computed.output)}
            disabled={!computed.output}
            class="px-2 py-0.5 text-[11px] vsc-btn-primary cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
            title={i18n.t('common.copy')}
          >
            📋<span class="ml-1">{i18n.t('common.copy')}</span>
          </button>
        </div>
      </div>

      {#if computed.errorText}
        <div class="p-2 rounded border border-vsc-error text-vsc-error text-xs leading-relaxed bg-vsc-sidebar shrink-0">
          {computed.errorText}
        </div>
      {/if}

      {#if computed.validDetailText}
        <div class="p-2 rounded vsc-banner-success text-xs leading-relaxed shrink-0">
          {computed.validDetailText}
        </div>
      {/if}

      <textarea
        bind:this={outputTextareaEl}
        rows={isWide ? undefined : 7}
        readonly
        value={computed.output}
        class="w-full px-2.5 py-1.5 text-xs font-mono vsc-input leading-relaxed select-all"
        class:resize-y={!isWide}
        class:resize-none={isWide}
        class:flex-1={isWide}
        class:min-h-[140px]={isWide}
      ></textarea>

      <div class="flex items-center justify-between gap-2 text-[11px] shrink-0">
        <span class="truncate text-[10px] text-vsc-muted">{computed.hintText}</span>
        <span class="font-mono text-[10px] shrink-0 text-vsc-muted">
          {computed.output.length} chars · {outputBytes} B
        </span>
      </div>
    </div>
  </div>
</div>
