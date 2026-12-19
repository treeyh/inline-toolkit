<script lang="ts">
  import type { JsonToolTab, PanelDraftState } from '@shared/protocol';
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
  import {
    buildJsonPatch,
    collapseLineDiffContext,
    computeLcsLineDiff,
    computeSemanticJsonDiff,
    formatDiffValuePreview,
    JDIFF_DEMOS,
    normalizePairForLineDiff,
    parseIgnorePathPatterns,
    type JsonDiffFilter,
    type JsonDiffViewMode,
  } from '@shared/tools/jsonDiff';
  import { i18n } from '../lib/i18n.svelte';

  type JsonDraft = NonNullable<PanelDraftState['json']>;

  interface Props {
    isWide: boolean;
    draft: JsonDraft;
    onDraftChange: (next: JsonDraft) => void;
    onCopy: (text: string) => void;
    onInsert: (text: string) => void;
    onToast: (msg: string) => void;
    onRequestEditorContent: (target: 'format' | 'diffA') => void;
  }

  const DEMO_PAYLOADS: readonly string[] = [
    '{"z_env":"prod","app":"Inline Toolkit","msg":"你好世界 🚀","meta":{"version":"0.6.0","offline":true},"items":[3,1,2]}',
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
  let diffDemoIndex = $state(0);
  let inputTextareaEl = $state<HTMLTextAreaElement | null>(null);
  let outputTextareaEl = $state<HTMLTextAreaElement | null>(null);

  const activeTab = $derived<JsonToolTab>(draft.tab === 'diff' ? 'diff' : 'format');
  const isWideFormat = $derived(isWide && activeTab === 'format');

  // Reset manual narrow-mode resize-y inline heights when toggling wide/narrow mode
  $effect(() => {
    void isWideFormat;
    if (inputTextareaEl) inputTextareaEl.style.height = '';
    if (outputTextareaEl) outputTextareaEl.style.height = '';
  });

  function updateDraft(patch: Partial<JsonDraft>): void {
    onDraftChange({ ...draft, ...patch });
  }

  // ===== Format / Convert mode state =====
  const inputBytes = $derived(getUtf8ByteLength(draft.input));
  const hasInput = $derived(draft.input.trim().length > 0);
  const validation = $derived(
    hasInput && draft.op !== 'unescape' ? validateJson(draft.input) : null
  );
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

  // ===== Semantic Diff mode state =====
  const diffInputA = $derived(draft.diffInputA ?? JDIFF_DEMOS[0]!.a);
  const diffInputB = $derived(draft.diffInputB ?? JDIFF_DEMOS[0]!.b);
  const diffView = $derived<JsonDiffViewMode>(draft.diffView === 'line' ? 'line' : 'tree');
  const diffFilter = $derived<JsonDiffFilter>(draft.diffFilter ?? 'all');
  const diffIgnoreKeyOrder = $derived(draft.diffIgnoreKeyOrder ?? true);
  const diffIgnoreArrayOrder = $derived(draft.diffIgnoreArrayOrder ?? false);
  const diffLooseType = $derived(draft.diffLooseType ?? false);
  const diffOnlyDiff = $derived(draft.diffOnlyDiff ?? true);
  const diffIgnorePaths = $derived(draft.diffIgnorePaths ?? 'meta.requestId, updatedAt');

  const diffBytesA = $derived(getUtf8ByteLength(diffInputA));
  const diffBytesB = $derived(getUtf8ByteLength(diffInputB));
  const diffBigIntA = $derived(hasLargeInteger(diffInputA));
  const diffBigIntB = $derived(hasLargeInteger(diffInputB));

  const parsedA = $derived(diffInputA.trim() ? validateJson(diffInputA) : null);
  const parsedB = $derived(diffInputB.trim() ? validateJson(diffInputB) : null);

  const diffComputed = $derived.by(() => {
    if (!diffInputA.trim() || !diffInputB.trim()) {
      return {
        state: 'empty' as const,
        errorText: '',
        changes: [],
        ignoredCount: 0,
        patchText: '',
        summaryText: '',
        countAdd: 0,
        countRemove: 0,
        countReplace: 0,
        identicalText: '',
        lineRows: [],
      };
    }

    const errMsgs: string[] = [];
    if (parsedA && !parsedA.valid) errMsgs.push(i18n.t('jdiff.errParseA', { msg: parsedA.error }));
    if (parsedB && !parsedB.valid) errMsgs.push(i18n.t('jdiff.errParseB', { msg: parsedB.error }));

    if (errMsgs.length > 0 || !parsedA?.valid || !parsedB?.valid) {
      return {
        state: 'error' as const,
        errorText: errMsgs.join(' · '),
        changes: [],
        ignoredCount: 0,
        patchText: '',
        summaryText: '',
        countAdd: 0,
        countRemove: 0,
        countReplace: 0,
        identicalText: '',
        lineRows: [],
      };
    }

    try {
      const ignorePatterns = parseIgnorePathPatterns(diffIgnorePaths);
      const diffOpts = {
        ignoreKeyOrder: diffIgnoreKeyOrder,
        ignoreArrayOrder: diffIgnoreArrayOrder,
        looseType: diffLooseType,
        ignorePatterns,
      };

      const { changes, ignoredCount } = computeSemanticJsonDiff(
        parsedA.value,
        parsedB.value,
        diffOpts
      );

      const patchArr = buildJsonPatch(changes);
      const patchText = JSON.stringify(patchArr, null, 2);

      const countAdd = changes.filter((c) => c.op === 'add').length;
      const countRemove = changes.filter((c) => c.op === 'remove').length;
      const countReplace = changes.filter((c) => c.op === 'replace' || c.op === 'keyOrder').length;
      const identicalLabel = i18n.t(
        diffIgnoreKeyOrder ? 'jdiff.identical' : 'jdiff.identicalStrict'
      );
      const identicalText =
        ignoredCount > 0
          ? `${identicalLabel} (${i18n.t('jdiff.ignoredNote', { n: ignoredCount })})`
          : identicalLabel;

      const summaryText =
        changes.length === 0
          ? identicalLabel
          : changes
              .map((c) => {
                if (c.op === 'add') return `+ ${c.path} = ${formatDiffValuePreview(c.newVal)}`;
                if (c.op === 'remove') return `- ${c.path} = ${formatDiffValuePreview(c.oldVal)}`;
                if (c.op === 'keyOrder') {
                  const aList = Array.isArray(c.oldVal) ? c.oldVal.join(', ') : '';
                  const bList = Array.isArray(c.newVal) ? c.newVal.join(', ') : '';
                  return `~ ${c.path} (${i18n.t('jdiff.keyOrderChange', { a: aList, b: bList })})`;
                }
                return `~ ${c.path}: ${formatDiffValuePreview(c.oldVal)} -> ${formatDiffValuePreview(c.newVal)}`;
              })
              .join('\n');

      let lineRows: ReturnType<typeof computeLcsLineDiff> = [];
      if (diffView === 'line') {
        const normPair = normalizePairForLineDiff(parsedA.value, parsedB.value, diffOpts);
        const linesA = JSON.stringify(normPair.a, null, 2).split('\n');
        const linesB = JSON.stringify(normPair.b, null, 2).split('\n');
        const rawRows = computeLcsLineDiff(linesA, linesB);
        lineRows = diffOnlyDiff ? collapseLineDiffContext(rawRows, 1) : rawRows;
        if (diffOnlyDiff && lineRows.length === 0 && changes.length > 0) {
          lineRows = rawRows;
        }
      }

      return {
        state: 'ready' as const,
        errorText: '',
        changes,
        ignoredCount,
        patchText,
        summaryText,
        countAdd,
        countRemove,
        countReplace,
        identicalText,
        lineRows,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return {
        state: 'error' as const,
        errorText: i18n.t('json.errInvalid', { err: msg }),
        changes: [],
        ignoredCount: 0,
        patchText: '',
        summaryText: '',
        countAdd: 0,
        countRemove: 0,
        countReplace: 0,
        identicalText: '',
        lineRows: [],
      };
    }
  });

  const filteredChanges = $derived.by(() => {
    const list = diffComputed.changes;
    if (diffFilter === 'all') return list;
    if (diffFilter === 'replace') {
      return list.filter((c) => c.op === 'replace' || c.op === 'keyOrder');
    }
    return list.filter((c) => c.op === diffFilter);
  });

  function handleDiffSwap(): void {
    updateDraft({ diffInputA: diffInputB, diffInputB: diffInputA });
  }

  function handleDiffDemo(): void {
    diffDemoIndex = (diffDemoIndex + 1) % JDIFF_DEMOS.length;
    const pair = JDIFF_DEMOS[diffDemoIndex]!;
    updateDraft({
      diffInputA: pair.a,
      diffInputB: pair.b,
      diffFilter: 'all',
    });
  }

  function handleDiffClear(): void {
    updateDraft({ diffInputA: '', diffInputB: '' });
  }

  function handleDiffFormatOne(side: 'A' | 'B'): void {
    const raw = side === 'A' ? diffInputA : diffInputB;
    const res = validateJson(raw);
    if (!res.valid) {
      onToast(i18n.t(side === 'A' ? 'jdiff.errParseA' : 'jdiff.errParseB', { msg: res.error }));
      return;
    }
    const pretty = JSON.stringify(res.value, null, 2);
    if (side === 'A') updateDraft({ diffInputA: pretty });
    else updateDraft({ diffInputB: pretty });
  }

  function handleDiffFromFormatTool(): void {
    const src = computed.output || draft.input;
    updateDraft({ diffInputB: src });
  }
</script>

<div
  class:space-y-2.5={!isWideFormat}
  class:flex={isWideFormat}
  class:flex-col={isWideFormat}
  class:flex-1={isWideFormat}
  class:min-h-[320px]={isWideFormat}
  class:gap-2.5={isWideFormat}
>
  <!-- Main Mode Switcher: Format / Convert vs Semantic Diff -->
  <div class="grid grid-cols-2 p-0.5 rounded-md border border-vsc-border bg-vsc-editor shrink-0">
    <button
      type="button"
      onclick={() => updateDraft({ tab: 'format' })}
      class="py-1 text-xs font-medium rounded cursor-pointer transition-colors truncate px-1.5"
      class:bg-vsc-accent={activeTab === 'format'}
      class:text-vsc-accent-fg={activeTab === 'format'}
      class:text-vsc-muted={activeTab !== 'format'}
    >
      {i18n.t('json.tabFormat')}
    </button>
    <button
      type="button"
      onclick={() => updateDraft({ tab: 'diff' })}
      class="py-1 text-xs font-medium rounded cursor-pointer transition-colors truncate px-1.5"
      class:bg-vsc-accent={activeTab === 'diff'}
      class:text-vsc-accent-fg={activeTab === 'diff'}
      class:text-vsc-muted={activeTab !== 'diff'}
    >
      {i18n.t('json.tabDiff')}
    </button>
  </div>

  {#if activeTab === 'format'}
    <!-- ===== Mode 1: Format / Convert ===== -->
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

      <div class="grid gap-1" class:grid-cols-8={isWide} class:grid-cols-4={!isWide}>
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
              onclick={() => onRequestEditorContent('format')}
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
  {:else}
    <!-- ===== Mode 2: Semantic JSON Diff ===== -->
    <div class="space-y-2.5">
      <!-- Semantic Options & Ignore Paths Toolbar -->
      <div class="vsc-card p-2.5 space-y-2 text-xs">
        <div class="flex items-center justify-between gap-1.5 flex-wrap">
          <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
            <label class="flex items-center gap-1 cursor-pointer">
              <input
                type="checkbox"
                checked={diffIgnoreKeyOrder}
                onchange={(e) =>
                  updateDraft({ diffIgnoreKeyOrder: (e.currentTarget as HTMLInputElement).checked })}
              />
              <span>{i18n.t('jdiff.ignoreKeyOrder')}</span>
            </label>
            <label class="flex items-center gap-1 cursor-pointer">
              <input
                type="checkbox"
                checked={diffIgnoreArrayOrder}
                onchange={(e) =>
                  updateDraft({
                    diffIgnoreArrayOrder: (e.currentTarget as HTMLInputElement).checked,
                  })}
              />
              <span>{i18n.t('jdiff.ignoreArrayOrder')}</span>
            </label>
            <label class="flex items-center gap-1 cursor-pointer">
              <input
                type="checkbox"
                checked={diffLooseType}
                onchange={(e) =>
                  updateDraft({ diffLooseType: (e.currentTarget as HTMLInputElement).checked })}
              />
              <span>{i18n.t('jdiff.looseType')}</span>
            </label>
            {#if diffView === 'line'}
              <label class="flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={diffOnlyDiff}
                  onchange={(e) =>
                    updateDraft({ diffOnlyDiff: (e.currentTarget as HTMLInputElement).checked })}
                />
                <span>{i18n.t('jdiff.onlyDiff')}</span>
              </label>
            {/if}
          </div>

          <div class="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onclick={handleDiffSwap}
              class="text-[11px] px-1.5 py-0.5 rounded vsc-btn-sec cursor-pointer whitespace-nowrap"
            >
              {i18n.t('jdiff.swap')}
            </button>
            <button
              type="button"
              onclick={handleDiffDemo}
              class="text-[11px] px-1.5 py-0.5 rounded vsc-btn-sec cursor-pointer whitespace-nowrap"
            >
              {i18n.t('common.demo')}
            </button>
            <button
              type="button"
              onclick={handleDiffClear}
              class="text-[11px] px-1.5 py-0.5 rounded vsc-btn-sec cursor-pointer whitespace-nowrap"
            >
              {i18n.t('common.clear')}
            </button>
          </div>
        </div>

        <div class="flex items-center gap-1.5 pt-1.5 border-t border-vsc-border">
          <label for="jdiff-ignore-paths" class="text-[11px] shrink-0 text-vsc-muted">
            {i18n.t('jdiff.ignorePathsLabel')}
          </label>
          <input
            id="jdiff-ignore-paths"
            type="text"
            value={diffIgnorePaths}
            oninput={(e) =>
              updateDraft({ diffIgnorePaths: (e.currentTarget as HTMLInputElement).value })}
            placeholder={i18n.t('jdiff.ignorePathsPlaceholder')}
            class="flex-1 min-w-0 px-2 py-1 text-[11px] font-mono vsc-input"
            autocomplete="off"
          />
        </div>
      </div>

      <!-- Dual Inputs: JSON A (Base) vs JSON B (Target) -->
      <div class="grid gap-2.5" class:grid-cols-2={isWide} class:grid-cols-1={!isWide}>
        <div class="vsc-card p-2.5 space-y-1.5 min-w-0">
          <div class="flex items-center justify-between gap-1.5 flex-wrap">
            <label for="jdiff-input-a" class="text-xs font-medium truncate text-vsc-fg">
              {i18n.t('jdiff.baseLabel')}
            </label>
            <div class="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onclick={() => onRequestEditorContent('diffA')}
                class="text-[10px] px-1.5 py-0.5 rounded vsc-btn-sec cursor-pointer whitespace-nowrap"
              >
                {i18n.t('json.fromEditor')}
              </button>
              <button
                type="button"
                onclick={() => handleDiffFormatOne('A')}
                disabled={!parsedA?.valid}
                class="text-[10px] px-1.5 py-0.5 rounded vsc-btn-sec cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {i18n.t('jdiff.formatOne')}
              </button>
            </div>
          </div>
          <textarea
            id="jdiff-input-a"
            rows="6"
            value={diffInputA}
            oninput={(e) =>
              updateDraft({ diffInputA: (e.currentTarget as HTMLTextAreaElement).value })}
            placeholder={i18n.t('jdiff.placeholderA')}
            class="w-full px-2 py-1.5 text-[11px] font-mono vsc-input resize-y leading-relaxed"
          ></textarea>
          <div class="flex items-center justify-between gap-2 text-[10px]">
            {#if !diffInputA.trim()}
              <span class="font-medium truncate text-vsc-muted">—</span>
            {:else if parsedA?.valid}
              <span class="font-medium truncate text-vsc-success">{i18n.t('json.validBadge')}</span>
            {:else}
              <span class="font-medium truncate text-vsc-error">{i18n.t('json.invalidBadge')}</span>
            {/if}
            <span class="font-mono shrink-0 text-vsc-muted">
              {diffInputA.length} chars · {diffBytesA} B
            </span>
          </div>
          {#if diffBigIntA}
            <div class="text-[10px] px-2 py-1 rounded vsc-banner-warn leading-snug">
              {i18n.t('json.bigIntWarn')}
            </div>
          {/if}
        </div>

        <div class="vsc-card p-2.5 space-y-1.5 min-w-0">
          <div class="flex items-center justify-between gap-1.5 flex-wrap">
            <label for="jdiff-input-b" class="text-xs font-medium truncate text-vsc-fg">
              {i18n.t('jdiff.targetLabel')}
            </label>
            <div class="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onclick={handleDiffFromFormatTool}
                class="text-[10px] px-1.5 py-0.5 rounded vsc-btn-sec cursor-pointer whitespace-nowrap"
              >
                {i18n.t('jdiff.fromFormatTool')}
              </button>
              <button
                type="button"
                onclick={() => handleDiffFormatOne('B')}
                disabled={!parsedB?.valid}
                class="text-[10px] px-1.5 py-0.5 rounded vsc-btn-sec cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {i18n.t('jdiff.formatOne')}
              </button>
            </div>
          </div>
          <textarea
            id="jdiff-input-b"
            rows="6"
            value={diffInputB}
            oninput={(e) =>
              updateDraft({ diffInputB: (e.currentTarget as HTMLTextAreaElement).value })}
            placeholder={i18n.t('jdiff.placeholderB')}
            class="w-full px-2 py-1.5 text-[11px] font-mono vsc-input resize-y leading-relaxed"
          ></textarea>
          <div class="flex items-center justify-between gap-2 text-[10px]">
            {#if !diffInputB.trim()}
              <span class="font-medium truncate text-vsc-muted">—</span>
            {:else if parsedB?.valid}
              <span class="font-medium truncate text-vsc-success">{i18n.t('json.validBadge')}</span>
            {:else}
              <span class="font-medium truncate text-vsc-error">{i18n.t('json.invalidBadge')}</span>
            {/if}
            <span class="font-mono shrink-0 text-vsc-muted">
              {diffInputB.length} chars · {diffBytesB} B
            </span>
          </div>
          {#if diffBigIntB}
            <div class="text-[10px] px-2 py-1 rounded vsc-banner-warn leading-snug">
              {i18n.t('json.bigIntWarn')}
            </div>
          {/if}
        </div>
      </div>

      <!-- Diff Results, Filter Pills, View Switcher, and RFC 6902 Patch Export -->
      <div class="vsc-card p-2.5 space-y-2">
        <div class="flex items-center justify-between gap-1.5 flex-wrap">
          <div class="inline-flex p-0.5 rounded border border-vsc-border bg-vsc-sidebar shrink-0">
            <button
              type="button"
              onclick={() => updateDraft({ diffView: 'tree' })}
              class="px-2 py-0.5 text-[11px] font-medium rounded cursor-pointer transition-colors"
              class:bg-vsc-accent={diffView === 'tree'}
              class:text-vsc-accent-fg={diffView === 'tree'}
              class:text-vsc-muted={diffView !== 'tree'}
            >
              {i18n.t('jdiff.viewTree')}
            </button>
            <button
              type="button"
              onclick={() => updateDraft({ diffView: 'line' })}
              class="px-2 py-0.5 text-[11px] font-medium rounded cursor-pointer transition-colors"
              class:bg-vsc-accent={diffView === 'line'}
              class:text-vsc-accent-fg={diffView === 'line'}
              class:text-vsc-muted={diffView !== 'line'}
            >
              {i18n.t('jdiff.viewLine')}
            </button>
          </div>

          <div class="flex items-center gap-1 flex-wrap">
            <button
              type="button"
              onclick={() => diffComputed.summaryText && onCopy(diffComputed.summaryText)}
              disabled={diffComputed.state !== 'ready'}
              class="text-[10px] px-1.5 py-0.5 rounded vsc-btn-sec cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {i18n.t('jdiff.copySummary')}
            </button>
            <button
              type="button"
              onclick={() => diffComputed.patchText && onInsert(diffComputed.patchText)}
              disabled={diffComputed.state !== 'ready'}
              class="text-[10px] px-1.5 py-0.5 rounded vsc-btn-sec cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {i18n.t('jdiff.insertPatch')}
            </button>
            <button
              type="button"
              onclick={() => diffComputed.patchText && onCopy(diffComputed.patchText)}
              disabled={diffComputed.state !== 'ready'}
              class="text-[10px] px-1.5 py-0.5 rounded vsc-btn-primary cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {i18n.t('jdiff.copyPatch')}
            </button>
          </div>
        </div>

        {#if diffComputed.state === 'empty'}
          <div class="text-xs text-center py-4 text-vsc-muted">{i18n.t('jdiff.emptyHint')}</div>
        {:else if diffComputed.state === 'error'}
          <div class="p-2 rounded vsc-banner-danger text-xs leading-relaxed">
            {diffComputed.errorText}
          </div>
        {:else}
          {#if diffComputed.changes.length === 0}
            <div class="p-2 rounded vsc-banner-success text-xs leading-relaxed">
              {diffComputed.identicalText}
            </div>
          {:else if diffView === 'tree'}
            <div class="flex items-center justify-between gap-1.5 flex-wrap text-[11px]">
              <div class="flex items-center gap-1 flex-wrap">
                <button
                  type="button"
                  onclick={() => updateDraft({ diffFilter: 'all' })}
                  class="px-2 py-0.5 rounded cursor-pointer font-medium transition-colors"
                  class:bg-vsc-accent={diffFilter === 'all'}
                  class:text-vsc-accent-fg={diffFilter === 'all'}
                  class:vsc-btn-sec={diffFilter !== 'all'}
                >
                  {i18n.t('jdiff.filterAll', { n: diffComputed.changes.length })}
                </button>
                <button
                  type="button"
                  onclick={() => updateDraft({ diffFilter: 'add' })}
                  class="px-2 py-0.5 rounded cursor-pointer font-medium transition-colors"
                  class:bg-vsc-accent={diffFilter === 'add'}
                  class:text-vsc-accent-fg={diffFilter === 'add'}
                  class:vsc-btn-sec={diffFilter !== 'add'}
                >
                  {i18n.t('jdiff.filterAdd', { n: diffComputed.countAdd })}
                </button>
                <button
                  type="button"
                  onclick={() => updateDraft({ diffFilter: 'remove' })}
                  class="px-2 py-0.5 rounded cursor-pointer font-medium transition-colors"
                  class:bg-vsc-accent={diffFilter === 'remove'}
                  class:text-vsc-accent-fg={diffFilter === 'remove'}
                  class:vsc-btn-sec={diffFilter !== 'remove'}
                >
                  {i18n.t('jdiff.filterRemove', { n: diffComputed.countRemove })}
                </button>
                <button
                  type="button"
                  onclick={() => updateDraft({ diffFilter: 'replace' })}
                  class="px-2 py-0.5 rounded cursor-pointer font-medium transition-colors"
                  class:bg-vsc-accent={diffFilter === 'replace'}
                  class:text-vsc-accent-fg={diffFilter === 'replace'}
                  class:vsc-btn-sec={diffFilter !== 'replace'}
                >
                  {i18n.t('jdiff.filterReplace', { n: diffComputed.countReplace })}
                </button>
              </div>
              {#if diffComputed.ignoredCount > 0}
                <span class="text-[10px] font-mono text-vsc-muted">
                  {i18n.t('jdiff.ignoredNote', { n: diffComputed.ignoredCount })}
                </span>
              {/if}
            </div>
          {:else if diffComputed.ignoredCount > 0}
            <div class="text-right text-[10px] font-mono text-vsc-muted">
              {i18n.t('jdiff.ignoredNote', { n: diffComputed.ignoredCount })}
            </div>
          {/if}

          {#if diffView === 'tree'}
            {#if diffComputed.changes.length > 0}
              {#if filteredChanges.length === 0}
                <div class="text-xs text-center py-3 text-vsc-muted">
                  {i18n.t('jdiff.filteredEmpty')}
                </div>
              {:else}
                <div class="space-y-1.5 max-h-96 overflow-y-auto pr-0.5">
                  {#each filteredChanges as c, idx (`${c.op}:${c.path}:${idx}`)}
                    <div
                      class="p-2 rounded space-y-1"
                      class:jdiff-row-add={c.op === 'add'}
                      class:jdiff-row-remove={c.op === 'remove'}
                      class:jdiff-row-replace={c.op === 'replace' || c.op === 'keyOrder'}
                    >
                      <div class="flex items-center justify-between gap-1.5 flex-wrap">
                        <div class="flex items-center gap-1.5 min-w-0">
                          <span
                            class="text-[9px] font-mono font-semibold px-1.5 py-0.5 rounded shrink-0"
                            class:vsc-badge-success={c.op === 'add'}
                            class:vsc-badge-danger={c.op === 'remove'}
                            class:vsc-badge-warn={c.op === 'replace' || c.op === 'keyOrder'}
                          >
                            {i18n.t(
                              c.op === 'add'
                                ? 'jdiff.badgeAdd'
                                : c.op === 'remove'
                                  ? 'jdiff.badgeRemove'
                                  : c.op === 'keyOrder'
                                    ? 'jdiff.badgeKeyOrder'
                                    : 'jdiff.badgeReplace'
                            )}
                          </span>
                          <button
                            type="button"
                            onclick={() => onCopy(c.path)}
                            title={i18n.t('jdiff.clickCopyPath')}
                            class="font-mono text-[11px] font-medium truncate text-left cursor-pointer hover:underline text-vsc-fg"
                          >
                            {c.path}
                          </button>
                        </div>
                        {#if c.op === 'replace' && c.typeA !== c.typeB}
                          <span class="text-[9px] font-mono px-1 py-0.5 rounded shrink-0 bg-vsc-badge-bg text-vsc-badge-fg">
                            {i18n.t('jdiff.typeChange', { a: c.typeA ?? '', b: c.typeB ?? '' })}
                          </span>
                        {/if}
                      </div>

                      {#if c.op === 'add'}
                        <div class="font-mono text-[11px] break-all text-vsc-success">
                          + {formatDiffValuePreview(c.newVal)}
                        </div>
                      {:else if c.op === 'remove'}
                        <div class="font-mono text-[11px] break-all line-through opacity-85 text-vsc-danger">
                          - {formatDiffValuePreview(c.oldVal)}
                        </div>
                      {:else if c.op === 'keyOrder'}
                        <div class="font-mono text-[11px] break-all text-vsc-warn">
                          {i18n.t('jdiff.keyOrderChange', {
                            a: `[${Array.isArray(c.oldVal) ? c.oldVal.join(', ') : ''}]`,
                            b: `[${Array.isArray(c.newVal) ? c.newVal.join(', ') : ''}]`,
                          })}
                        </div>
                      {:else}
                        <div class="font-mono text-[11px] space-y-0.5 break-all">
                          <div class="text-vsc-danger">- {formatDiffValuePreview(c.oldVal)}</div>
                          <div class="text-vsc-success">+ {formatDiffValuePreview(c.newVal)}</div>
                        </div>
                      {/if}
                    </div>
                  {/each}
                </div>
              {/if}
            {/if}
          {:else if diffComputed.lineRows.length > 0}
            <div class="max-h-96 overflow-y-auto rounded border border-vsc-border bg-vsc-sidebar font-mono text-[11px] leading-5 overflow-x-auto">
              <div class="min-w-full w-fit">
                {#each diffComputed.lineRows as row, idx (idx)}
                  {#if row.type === 'sep'}
                    <div class="px-2 py-0.5 text-center text-[10px] text-vsc-muted bg-vsc-hover">
                      ···
                    </div>
                  {:else}
                    <div
                      class="flex items-start px-1.5 whitespace-pre"
                      class:jdiff-row-add={row.type === 'add'}
                      class:jdiff-row-remove={row.type === 'del'}
                    >
                      <span class="w-6 text-right pr-1.5 select-none shrink-0 text-[10px] text-vsc-muted">
                        {row.lineA ?? ''}
                      </span>
                      <span class="w-6 text-right pr-1.5 select-none shrink-0 text-[10px] text-vsc-muted">
                        {row.lineB ?? ''}
                      </span>
                      <span
                        class="w-3 select-none shrink-0 font-bold"
                        class:text-vsc-success={row.type === 'add'}
                        class:text-vsc-danger={row.type === 'del'}
                        class:text-vsc-muted={row.type === 'eq'}
                      >
                        {row.type === 'add' ? '+' : row.type === 'del' ? '-' : ' '}
                      </span>
                      <span class="flex-1">{row.text}</span>
                    </div>
                  {/if}
                {/each}
              </div>
            </div>
          {/if}
        {/if}
      </div>
    </div>
  {/if}
</div>
