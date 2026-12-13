<script lang="ts">
  import type { PanelDraftState, UrlToolTab } from '@shared/protocol';
  import { getUtf8ByteLength } from '@shared/tools/base64';
  import {
    buildUrlFromParts,
    classifyUrlParamValue,
    decodeUrlText,
    encodeUrlText,
    exportUrlParamsAsJson,
    extractHashRouteParams,
    extractPathSegments,
    extractQueryPreviewPairs,
    hasMoreUrlDecodeLayers,
    importUrlParamsFromJson,
    parseUrlFlexible,
    type UrlCodecScope,
    type UrlParamValueMatch,
    type UrlParseMode,
    type UrlQueryParam,
    type UrlWarnings,
  } from '@shared/tools/urlCodec';
  import { i18n } from '../lib/i18n.svelte';

  type UrlEncDraft = NonNullable<PanelDraftState['urlEnc']>;

  interface EditableParamRow extends UrlQueryParam {
    id: number;
  }

  interface Props {
    isWide: boolean;
    yearRange: [number, number];
    externalOpenSeq?: number;
    draft: UrlEncDraft;
    onDraftChange: (next: UrlEncDraft) => void;
    onCopy: (text: string) => void;
    onInsert: (text: string) => void;
    onToast: (msg: string) => void;
    onRequestEditorContent: (tab: UrlToolTab) => void;
    onJumpToTool: (kind: 'timestamp' | 'uuid' | 'json' | 'qrcode', value: string) => void;
  }

  const URLP_DEMO_SAMPLES: readonly string[] = [
    'https://github.com/treeyh/inline-toolkit/issues?ts=1764310700&tag=prod&tag=cn&debug&filter=%7B%22paid%22%3Atrue%7D&redirect=https%3A%2F%2Fgithub.com%2Ftreeyh%2Finline-toolkit%2Freleases%3Fcode%3D9527#summary',
    'https://github.com/treeyh/inline-toolkit/?trace=019a9f82-3b1c-7d2a-8e4f-1a2b3c4d5e6f#/oauth/callback?code=auth_9527&state=ok&scope=read',
    'https%3A%2F%2Fgithub.com%2Ftreeyh%2Finline-toolkit%2F%3Fq%3D%E4%BD%A0%E5%A5%BD%E4%B8%96%E7%95%8C%26page%3D2%26sort%3Ddesc',
    'https://dev_admin:s3cr3t!@xn--nxasmq6b.github.com:8080/treeyh/inline-toolkit/?lang=el&active',
  ];

  const URLC_ENCODE_DEMOS: readonly string[] = [
    'https://github.com/treeyh/inline-toolkit/?q=你好世界 &lang=zh-cn&tag=a+b/c&note=hi!(test)*',
    'hello world!\n你好，世界\na=1&b=2 (test)',
  ];

  const URLC_DECODE_DEMOS: readonly string[] = [
    encodeURIComponent(
      encodeURIComponent('https://github.com/treeyh/inline-toolkit/?q=你好世界&tag=a+b')
    ),
    'https%3A%2F%2Fgithub.com%2Ftreeyh%2Finline-toolkit%2F%3Fq%3D%E4%BD%A0%E5%A5%BD%E4%B8%96%E7%95%8C%20%26lang%3Dzh-cn',
  ];

  let {
    isWide,
    yearRange,
    externalOpenSeq = 0,
    draft,
    onDraftChange,
    onCopy,
    onInsert,
    onToast,
    onRequestEditorContent,
    onJumpToTool,
  }: Props = $props();

  let nextRowId = 1;
  function makeRow(p: UrlQueryParam): EditableParamRow {
    return { ...p, id: nextRowId++ };
  }

  // Parse/Build local state (kept synced without resetting active input focus)
  let protocol = $state('');
  let host = $state('');
  let port = $state('');
  let username = $state('');
  let password = $state('');
  let pathname = $state('');
  let hash = $state('');
  let params = $state<EditableParamRow[]>([]);
  let parseMode = $state<UrlParseMode>('empty');
  let origin = $state('');
  let wholeEncodedTarget = $state<string | null>(null);
  let warnings = $state<UrlWarnings>({ auth: false, idn: null, longLen: null });
  let hadLeadingQuestion = $state(false);
  let showAuthFields = $state(false);
  let showPass = $state(false);
  let nestedStack = $state<string[]>([]);
  let importOpen = $state(false);
  let importJsonText = $state('');
  let parseDemoIdx = $state(0);

  // Codec local state
  let codecDemoIdx = $state(0);
  let decodeLayers = $state(1);

  let lastSyncedParseInput: string | null = null;
  let lastCodecInput: string | null = null;
  let lastExternalOpenSeq: number | null = null;
  let expectingNextDecodeLayer = false;

  function updateDraft(patch: Partial<UrlEncDraft>): void {
    onDraftChange({ ...draft, ...patch });
  }

  function applyParsedFromInput(raw: string): void {
    const parsed = parseUrlFlexible(raw);
    protocol = parsed.protocol;
    host = parsed.host;
    port = parsed.port;
    username = parsed.username;
    password = parsed.password;
    pathname = parsed.pathname;
    hash = parsed.hash;
    params = parsed.params.map(makeRow);
    parseMode = parsed.mode;
    origin = parsed.origin;
    wholeEncodedTarget = parsed.wholeEncodedTarget;
    warnings = parsed.warnings;
    hadLeadingQuestion = parsed.hadLeadingQuestion;
    showAuthFields = Boolean(parsed.username || parsed.password);
    showPass = false;
    importJsonText = '';
  }

  function rebuildFromFields(): void {
    const built = buildUrlFromParts({
      protocol,
      host,
      port,
      username,
      password,
      pathname,
      hash,
      params,
      preserveNoQuestionMark: parseMode === 'queryOnly' && !hadLeadingQuestion,
    });
    parseMode = built.mode;
    hadLeadingQuestion = built.mode === 'queryOnly' ? built.url.startsWith('?') : false;
    origin = built.origin;
    warnings = built.warnings;
    wholeEncodedTarget = null;
    lastSyncedParseInput = built.url;
    updateDraft({ parseInput: built.url });
  }

  // Sync external openUrl actions or parseInput changes into structured fields
  $effect(() => {
    const raw = draft.parseInput;
    const seq = externalOpenSeq;
    const isParseTabNow = draft.tab !== 'codec';
    const isExternalOpen = lastExternalOpenSeq !== null && seq !== lastExternalOpenSeq;
    if (lastExternalOpenSeq === null) {
      lastExternalOpenSeq = seq;
    } else if (isExternalOpen) {
      lastExternalOpenSeq = seq;
      if (isParseTabNow) {
        nestedStack = [];
      }
    }
    if (!(isExternalOpen && isParseTabNow) && raw === lastSyncedParseInput) return;
    lastSyncedParseInput = raw;
    applyParsedFromInput(raw);
  });

  // Reset multi-layer decode counter whenever codec input changes externally/manually
  $effect(() => {
    const cur = draft.input;
    if (cur !== lastCodecInput) {
      lastCodecInput = cur;
      if (expectingNextDecodeLayer) {
        expectingNextDecodeLayer = false;
      } else {
        decodeLayers = 1;
      }
    }
  });

  const isParseTab = $derived(draft.tab !== 'codec');
  const parseInputBytes = $derived(getUtf8ByteLength(draft.parseInput));
  const pathSegments = $derived(extractPathSegments(pathname));
  const hashRouteInfo = $derived(extractHashRouteParams(hash));
  const activeParamCount = $derived(params.filter((p) => p.enabled).length);
  const paramCountLabel = $derived(
    activeParamCount === params.length ? String(params.length) : `${activeParamCount}/${params.length}`
  );

  const statusMeta = $derived.by(() => {
    switch (parseMode) {
      case 'full':
        return { key: 'urlp.modeFull', cls: 'text-vsc-success' };
      case 'autoProto':
        return { key: 'urlp.modeAutoProto', cls: 'text-vsc-warn' };
      case 'relative':
        return { key: 'urlp.modeRelative', cls: 'text-vsc-accent' };
      case 'queryOnly':
        return { key: 'urlp.modeQueryOnly', cls: 'text-vsc-accent' };
      case 'empty':
        return { key: 'urlp.modeEmpty', cls: 'text-vsc-muted' };
      default:
        return { key: 'urlp.modeInvalid', cls: 'text-vsc-error' };
    }
  });

  const warningMessages = $derived.by(() => {
    const list: string[] = [];
    if (warnings.auth) list.push(i18n.t('urlp.warnAuth'));
    if (warnings.idn) list.push(i18n.t('urlp.warnIdn', { host: warnings.idn }));
    if (warnings.longLen) list.push(i18n.t('urlp.warnLong', { len: warnings.longLen }));
    return list;
  });

  function getJumpLabelKey(kind: UrlParamValueMatch['kind']): string {
    switch (kind) {
      case 'nestedUrl':
        return 'urlp.jumpNested';
      case 'json':
        return 'urlp.jumpJson';
      case 'timestamp':
        return 'urlp.jumpTs';
      case 'uuid':
        return 'urlp.jumpUuid';
    }
  }

  function handleJumpFromParam(match: UrlParamValueMatch): void {
    if (match.kind === 'nestedUrl') {
      if (match.target === draft.parseInput) return;
      if (draft.parseInput) {
        nestedStack = [...nestedStack, draft.parseInput];
      }
      updateDraft({ parseInput: match.target });
      return;
    }
    onJumpToTool(match.kind, match.target);
  }

  function handleNestedBack(): void {
    if (nestedStack.length === 0) return;
    const prev = nestedStack[nestedStack.length - 1]!;
    nestedStack = nestedStack.slice(0, -1);
    updateDraft({ parseInput: prev });
  }

  function handleDecodeAndParse(): void {
    if (!wholeEncodedTarget) return;
    updateDraft({ parseInput: wholeEncodedTarget });
  }

  function handleParseDemo(): void {
    nestedStack = [];
    parseDemoIdx = (parseDemoIdx + 1) % URLP_DEMO_SAMPLES.length;
    updateDraft({ parseInput: URLP_DEMO_SAMPLES[parseDemoIdx]! });
  }

  function handleParseClear(): void {
    nestedStack = [];
    lastSyncedParseInput = '';
    applyParsedFromInput('');
    updateDraft({ parseInput: '' });
  }

  function handleAddParam(): void {
    params = [...params, makeRow({ enabled: true, key: '', value: '', hasEquals: true })];
  }

  function handleToggleParamEnabled(id: number, checked: boolean): void {
    params = params.map((p) => (p.id === id ? { ...p, enabled: checked } : p));
    rebuildFromFields();
  }

  function handleEditParamKey(id: number, key: string): void {
    params = params.map((p) => (p.id === id ? { ...p, key } : p));
    rebuildFromFields();
  }

  function handleEditParamValue(id: number, value: string): void {
    params = params.map((p) => (p.id === id ? { ...p, value, hasEquals: true } : p));
    rebuildFromFields();
  }

  function handleToggleParamFlag(id: number): void {
    params = params.map((p) => {
      if (p.id !== id) return p;
      if (!p.hasEquals && p.value === '') {
        return { ...p, hasEquals: true };
      }
      return { ...p, hasEquals: false, value: '' };
    });
    rebuildFromFields();
  }

  function handleDeleteParam(id: number): void {
    params = params.filter((p) => p.id !== id);
    rebuildFromFields();
  }

  function handleSortParseParams(): void {
    if (params.length === 0) return;
    params = [...params].sort((a, b) => a.key.localeCompare(b.key));
    rebuildFromFields();
    onToast(i18n.t('urlp.toastSorted'));
  }

  function handleToggleImport(): void {
    importOpen = !importOpen;
    if (importOpen && !importJsonText.trim()) {
      importJsonText = exportUrlParamsAsJson(params);
    }
  }

  function handleApplyImport(): void {
    const res = importUrlParamsFromJson(importJsonText);
    if (!res.ok) {
      onToast(i18n.t('urlp.toastImportErr'));
      return;
    }
    params = res.rows.map(makeRow);
    importOpen = false;
    rebuildFromFields();
    onToast(i18n.t('urlp.toastImported', { count: res.rows.length }));
  }

  function handleSendToCodec(): void {
    decodeLayers = 1;
    updateDraft({
      tab: 'codec',
      mode: 'encode',
      input: draft.parseInput,
    });
  }

  function handleSendToQr(): void {
    const val = draft.parseInput.trim();
    if (!val) return;
    onJumpToTool('qrcode', val);
  }

  // ===== Mode 2: Enhanced URL Codec =====
  const isEncode = $derived(draft.mode === 'encode');
  const codecInputBytes = $derived(getUtf8ByteLength(draft.input));

  const scopeHint = $derived(
    isEncode
      ? draft.scope === 'uri'
        ? 'encodeURI'
        : draft.rfc3986
          ? 'RFC 3986'
          : 'encodeURIComponent'
      : draft.scope === 'uri'
        ? 'decodeURI'
        : 'decodeURIComponent'
  );

  const computedCodec = $derived.by(() => {
    if (!draft.input) {
      return { output: '', error: false, hasMoreLayers: false };
    }
    if (draft.mode === 'encode') {
      return {
        output: encodeUrlText(draft.input, draft.scope, draft.plusSpace, {
          rfc3986: draft.rfc3986,
          lineMode: draft.lineMode,
        }),
        error: false,
        hasMoreLayers: false,
      };
    }
    const decoded = decodeUrlText(draft.input, draft.scope, draft.plusSpace, {
      lineMode: draft.lineMode,
    });
    if (!decoded.ok) {
      return { output: '', error: true, hasMoreLayers: false };
    }
    const more = hasMoreUrlDecodeLayers(decoded.value, draft.scope, draft.plusSpace, draft.lineMode);
    return { output: decoded.value, error: false, hasMoreLayers: more };
  });

  const codecQueryParams = $derived.by(() => {
    if (computedCodec.error) return [];
    let rawPairs: UrlQueryParam[];
    if (isEncode) {
      rawPairs = extractQueryPreviewPairs(draft.input, draft.plusSpace, false);
    } else {
      const rawTrimmed = draft.input.trim();
      const hasRawDelimiters =
        rawTrimmed.includes('?') ||
        (rawTrimmed.includes('=') && !rawTrimmed.includes('\n') && !rawTrimmed.includes('://'));
      rawPairs = hasRawDelimiters
        ? extractQueryPreviewPairs(draft.input, draft.plusSpace, true)
        : extractQueryPreviewPairs(computedCodec.output, draft.plusSpace, false);
    }
    return draft.previewSorted
      ? [...rawPairs].sort((a, b) => a.key.localeCompare(b.key))
      : rawPairs;
  });

  const shownCodecQueryParams = $derived(codecQueryParams.slice(0, 20));

  function handleCodecSwap(): void {
    const nextMode = isEncode ? 'decode' : 'encode';
    const nextInput = computedCodec.output ? computedCodec.output : draft.input;
    decodeLayers = 1;
    updateDraft({ mode: nextMode, input: nextInput });
    onToast(i18n.t('toast.swapped'));
  }

  function handleCodecDecodeAgain(): void {
    if (!computedCodec.output) return;
    expectingNextDecodeLayer = true;
    decodeLayers += 1;
    updateDraft({ input: computedCodec.output });
    onToast(i18n.t('urlc.decodedLayer', { layers: decodeLayers }));
  }

  function handleCodecDemo(): void {
    codecDemoIdx = (codecDemoIdx + 1) % 2;
    if (isEncode) {
      updateDraft({
        input: URLC_ENCODE_DEMOS[codecDemoIdx]!,
        lineMode: codecDemoIdx === 1,
      });
    } else {
      updateDraft({
        input: URLC_DECODE_DEMOS[codecDemoIdx]!,
        lineMode: false,
      });
    }
  }

  function handleToggleCodecPreviewSort(): void {
    if (codecQueryParams.length === 0) return;
    const nextSorted = !draft.previewSorted;
    updateDraft({ previewSorted: nextSorted });
    if (nextSorted) {
      onToast(i18n.t('urlp.toastSorted'));
    }
  }

  function handleOpenCodecInParser(): void {
    const target = isEncode ? draft.input : computedCodec.output || draft.input;
    nestedStack = [];
    updateDraft({
      tab: 'parse',
      parseInput: target,
    });
  }

  function setScope(scope: UrlCodecScope): void {
    updateDraft({ scope });
  }
</script>

<div class="space-y-2.5">
  <!-- Main Mode Switcher: Parse / Build vs Codec -->
  <div class="grid grid-cols-2 p-0.5 rounded-md border border-vsc-border bg-vsc-editor">
    <button
      type="button"
      onclick={() => updateDraft({ tab: 'parse' })}
      class="py-1 text-xs font-medium rounded cursor-pointer transition-colors truncate px-1.5"
      class:bg-vsc-accent={isParseTab}
      class:text-vsc-accent-fg={isParseTab}
      class:text-vsc-muted={!isParseTab}
    >
      {i18n.t('urlp.tabParse')}
    </button>
    <button
      type="button"
      onclick={() => updateDraft({ tab: 'codec' })}
      class="py-1 text-xs font-medium rounded cursor-pointer transition-colors truncate px-1.5"
      class:bg-vsc-accent={!isParseTab}
      class:text-vsc-accent-fg={!isParseTab}
      class:text-vsc-muted={isParseTab}
    >
      {i18n.t('urlp.tabCodec')}
    </button>
  </div>

  {#if isParseTab}
    <!-- ===== Mode 1: URL Parse & Bidirectional Builder ===== -->
    <div class="space-y-2.5">
      {#if nestedStack.length > 0}
        <div class="px-2.5 py-1.5 rounded border border-vsc-focus bg-vsc-hover flex items-center justify-between gap-2 text-[11px]">
          <span class="truncate font-mono text-vsc-fg">
            {i18n.t('urlp.nestedDepth', { depth: nestedStack.length })}
          </span>
          <button
            type="button"
            onclick={handleNestedBack}
            class="px-2 py-0.5 rounded text-[11px] vsc-btn-primary cursor-pointer shrink-0 whitespace-nowrap"
          >
            {i18n.t('urlp.nestedBack')}
          </button>
        </div>
      {/if}

      <div class="grid gap-2.5" class:grid-cols-2={isWide} class:grid-cols-1={!isWide}>
        <!-- Left Column: Raw URL Input, Banners/Warnings, Editable Components -->
        <div class="space-y-2.5 min-w-0">
          <div class="vsc-card p-2.5 space-y-2">
            <div class="flex items-center justify-between gap-1.5 flex-wrap">
              <label for="urlp-input" class="text-xs font-medium truncate text-vsc-fg">
                {i18n.t('urlp.inputLabel')}
              </label>
              <div class="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onclick={() => onRequestEditorContent('parse')}
                  class="text-[11px] px-1.5 py-0.5 rounded vsc-btn-sec cursor-pointer whitespace-nowrap"
                >
                  {i18n.t('json.fromEditor')}
                </button>
                <button
                  type="button"
                  onclick={handleParseDemo}
                  class="text-[11px] px-1.5 py-0.5 rounded vsc-btn-sec cursor-pointer whitespace-nowrap"
                >
                  {i18n.t('common.demo')}
                </button>
                <button
                  type="button"
                  onclick={handleParseClear}
                  class="text-[11px] px-1.5 py-0.5 rounded vsc-btn-sec cursor-pointer whitespace-nowrap"
                >
                  {i18n.t('common.clear')}
                </button>
              </div>
            </div>

            <textarea
              id="urlp-input"
              rows="3"
              value={draft.parseInput}
              oninput={(e) =>
                updateDraft({ parseInput: (e.currentTarget as HTMLTextAreaElement).value })}
              placeholder={i18n.t('urlp.inputPlaceholder')}
              class="w-full px-2.5 py-1.5 text-xs font-mono vsc-input resize-y leading-relaxed"
            ></textarea>

            <div class="flex items-center justify-between gap-2 text-[11px]">
              <span class="font-medium truncate {statusMeta.cls}">{i18n.t(statusMeta.key)}</span>
              <span class="font-mono text-[10px] shrink-0 text-vsc-muted">
                {draft.parseInput.length} chars · {parseInputBytes} B
              </span>
            </div>

            {#if wholeEncodedTarget}
              <div class="px-2 py-1.5 rounded border border-vsc-focus bg-vsc-hover flex items-center justify-between gap-2 text-[11px]">
                <span class="truncate text-vsc-fg">{i18n.t('urlp.encodedHint')}</span>
                <button
                  type="button"
                  onclick={handleDecodeAndParse}
                  class="px-2 py-0.5 rounded text-[10px] vsc-btn-primary cursor-pointer shrink-0 whitespace-nowrap"
                >
                  {i18n.t('urlp.decodeAndParse')}
                </button>
              </div>
            {/if}

            {#if warningMessages.length > 0}
              <div class="space-y-1">
                {#each warningMessages as msg, i (i)}
                  <div class="px-2 py-1 rounded vsc-banner-warn text-[11px]">
                    {msg}
                  </div>
                {/each}
              </div>
            {/if}
          </div>

          <!-- Bidirectional Components Card -->
          <div class="vsc-card p-2.5 space-y-2">
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-medium truncate text-vsc-fg">
                {i18n.t('urlp.partsTitle')}
              </span>
              <button
                type="button"
                disabled={!origin}
                onclick={() => origin && onCopy(origin)}
                class="text-[10px] px-1.5 py-0.5 rounded vsc-btn-sec cursor-pointer whitespace-nowrap font-mono disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {i18n.t('urlp.copyOrigin')}
              </button>
            </div>

            <div class="grid grid-cols-12 gap-1.5 text-[11px]">
              <div class="col-span-4 space-y-0.5">
                <label for="urlp-part-protocol" class="text-[10px] text-vsc-muted">
                  {i18n.t('urlp.fieldProtocol')}
                </label>
                <input
                  id="urlp-part-protocol"
                  type="text"
                  value={protocol}
                  oninput={(e) => {
                    protocol = (e.currentTarget as HTMLInputElement).value;
                    rebuildFromFields();
                  }}
                  placeholder="https:"
                  class="w-full px-2 py-1 text-[11px] font-mono vsc-input"
                />
              </div>
              <div class="col-span-5 space-y-0.5">
                <label for="urlp-part-host" class="text-[10px] text-vsc-muted">
                  {i18n.t('urlp.fieldHost')}
                </label>
                <input
                  id="urlp-part-host"
                  type="text"
                  value={host}
                  oninput={(e) => {
                    host = (e.currentTarget as HTMLInputElement).value;
                    rebuildFromFields();
                  }}
                  placeholder="github.com"
                  class="w-full px-2 py-1 text-[11px] font-mono vsc-input"
                />
              </div>
              <div class="col-span-3 space-y-0.5">
                <label for="urlp-part-port" class="text-[10px] text-vsc-muted">
                  {i18n.t('urlp.fieldPort')}
                </label>
                <input
                  id="urlp-part-port"
                  type="text"
                  value={port}
                  oninput={(e) => {
                    port = (e.currentTarget as HTMLInputElement).value;
                    rebuildFromFields();
                  }}
                  placeholder="443"
                  class="w-full px-2 py-1 text-[11px] font-mono vsc-input"
                />
              </div>
            </div>

            {#if showAuthFields}
              <div class="grid grid-cols-2 gap-1.5 pt-1 border-t border-vsc-border text-[11px]">
                <div class="space-y-0.5">
                  <label for="urlp-part-user" class="text-[10px] text-vsc-muted">
                    {i18n.t('urlp.fieldUser')}
                  </label>
                  <input
                    id="urlp-part-user"
                    type="text"
                    value={username}
                    oninput={(e) => {
                      username = (e.currentTarget as HTMLInputElement).value;
                      rebuildFromFields();
                    }}
                    class="w-full px-2 py-1 text-[11px] font-mono vsc-input"
                  />
                </div>
                <div class="space-y-0.5">
                  <div class="flex items-center justify-between">
                    <label for="urlp-part-pass" class="text-[10px] text-vsc-muted">
                      {i18n.t('urlp.fieldPass')}
                    </label>
                    <button
                      type="button"
                      onclick={() => (showPass = !showPass)}
                      class="text-[10px] opacity-75 hover:opacity-100 cursor-pointer"
                      title={i18n.t('urlp.togglePass')}
                    >
                      👁
                    </button>
                  </div>
                  <input
                    id="urlp-part-pass"
                    type={showPass ? 'text' : 'password'}
                    value={password}
                    oninput={(e) => {
                      password = (e.currentTarget as HTMLInputElement).value;
                      rebuildFromFields();
                    }}
                    class="w-full px-2 py-1 text-[11px] font-mono vsc-input"
                  />
                </div>
              </div>
            {/if}

            <div class="space-y-0.5 text-[11px]">
              <div class="flex items-center justify-between">
                <label for="urlp-part-path" class="text-[10px] text-vsc-muted">
                  {i18n.t('urlp.fieldPath')}
                </label>
                <button
                  type="button"
                  onclick={() => pathname && onCopy(pathname)}
                  class="text-[10px] opacity-75 hover:opacity-100 cursor-pointer"
                  title={i18n.t('common.copy')}
                >
                  📋
                </button>
              </div>
              <input
                id="urlp-part-path"
                type="text"
                value={pathname}
                oninput={(e) => {
                  pathname = (e.currentTarget as HTMLInputElement).value;
                  rebuildFromFields();
                }}
                placeholder="/treeyh/inline-toolkit"
                class="w-full px-2 py-1 text-[11px] font-mono vsc-input"
              />
              {#if pathSegments.length > 0}
                <div class="flex flex-wrap gap-1 pt-1">
                  {#each pathSegments as seg, idx (`${idx}-${seg}`)}
                    <button
                      type="button"
                      onclick={() => onCopy(seg)}
                      title={seg}
                      class="px-1.5 py-0.5 rounded border border-vsc-border bg-vsc-sidebar text-vsc-fg text-[10px] font-mono cursor-pointer hover:border-vsc-focus truncate max-w-[140px]"
                    >
                      /{seg}
                    </button>
                  {/each}
                </div>
              {/if}
            </div>

            <div class="space-y-0.5 text-[11px]">
              <div class="flex items-center justify-between">
                <label for="urlp-part-hash" class="text-[10px] text-vsc-muted">
                  {i18n.t('urlp.fieldHash')}
                </label>
                <button
                  type="button"
                  onclick={() => hash && onCopy(hash)}
                  class="text-[10px] opacity-75 hover:opacity-100 cursor-pointer"
                  title={i18n.t('common.copy')}
                >
                  📋
                </button>
              </div>
              <input
                id="urlp-part-hash"
                type="text"
                value={hash}
                oninput={(e) => {
                  hash = (e.currentTarget as HTMLInputElement).value;
                  rebuildFromFields();
                }}
                placeholder="#section"
                class="w-full px-2 py-1 text-[11px] font-mono vsc-input"
              />
            </div>
          </div>
        </div>

        <!-- Right Column: Editable Query Params, SPA Hash Params, Output Bar -->
        <div class="space-y-2.5 min-w-0">
          <div class="vsc-card p-2.5 space-y-2">
            <div class="flex items-center justify-between gap-1.5 flex-wrap">
              <div class="flex items-center gap-1.5 min-w-0">
                <span class="text-xs font-medium truncate text-vsc-fg">
                  {i18n.t('urlp.queryTitle')}
                </span>
                <span class="text-[10px] font-mono px-1.5 py-0.5 rounded shrink-0 bg-vsc-badge-bg text-vsc-badge-fg">
                  {paramCountLabel}
                </span>
              </div>
              <div class="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onclick={handleAddParam}
                  class="text-[10px] px-1.5 py-0.5 rounded vsc-btn-primary cursor-pointer whitespace-nowrap"
                >
                  {i18n.t('urlp.addParam')}
                </button>
                <button
                  type="button"
                  onclick={handleSortParseParams}
                  class="text-[10px] px-1.5 py-0.5 rounded vsc-btn-sec cursor-pointer whitespace-nowrap"
                >
                  {i18n.t('urlp.sortParams')}
                </button>
                <button
                  type="button"
                  onclick={() => onCopy(exportUrlParamsAsJson(params))}
                  class="text-[10px] px-1.5 py-0.5 rounded vsc-btn-sec cursor-pointer whitespace-nowrap"
                >
                  {i18n.t('urlp.copyJson')}
                </button>
                <button
                  type="button"
                  onclick={handleToggleImport}
                  class="text-[10px] px-1.5 py-0.5 rounded vsc-btn-sec cursor-pointer whitespace-nowrap"
                >
                  {i18n.t('urlp.importJson')}
                </button>
              </div>
            </div>

            {#if importOpen}
              <div class="p-2 rounded border border-vsc-border bg-vsc-sidebar space-y-1.5">
                <textarea
                  rows="3"
                  value={importJsonText}
                  oninput={(e) => (importJsonText = (e.currentTarget as HTMLTextAreaElement).value)}
                  placeholder={'{"page":1,"tag":["prod","cn"],"debug":null}'}
                  class="w-full px-2 py-1 text-[11px] font-mono vsc-input resize-y"
                ></textarea>
                <div class="flex items-center justify-end gap-1">
                  <button
                    type="button"
                    onclick={() => {
                      importJsonText = '';
                      importOpen = false;
                    }}
                    class="px-2 py-0.5 text-[10px] vsc-btn-sec cursor-pointer"
                  >
                    {i18n.t('common.clear')}
                  </button>
                  <button
                    type="button"
                    onclick={handleApplyImport}
                    class="px-2 py-0.5 text-[10px] vsc-btn-primary cursor-pointer"
                  >
                    {i18n.t('urlp.importApply')}
                  </button>
                </div>
              </div>
            {/if}

            {#if params.length === 0}
              <div class="py-3 text-center text-[11px] text-vsc-muted">
                {i18n.t('urlp.noParams')}
              </div>
            {:else}
              <div class="space-y-1.5 max-h-64 overflow-y-auto pr-0.5">
                {#each params as row (row.id)}
                  {@const isFlag = !row.hasEquals && row.value === ''}
                  {@const match = row.enabled ? classifyUrlParamValue(row.value, yearRange) : null}
                  <div
                    class="p-1.5 rounded border border-vsc-border bg-vsc-sidebar space-y-1 transition-opacity"
                    class:opacity-50={!row.enabled}
                  >
                    <div class="flex items-center gap-1">
                      <input
                        type="checkbox"
                        checked={row.enabled}
                        onchange={(e) =>
                          handleToggleParamEnabled(
                            row.id,
                            (e.currentTarget as HTMLInputElement).checked
                          )}
                        title={i18n.t('urlp.toggleEnableTitle')}
                        class="cursor-pointer shrink-0"
                      />
                      <input
                        type="text"
                        value={row.key}
                        oninput={(e) =>
                          handleEditParamKey(row.id, (e.currentTarget as HTMLInputElement).value)}
                        placeholder={i18n.t('urlp.keyPlaceholder')}
                        class="w-[34%] min-w-0 px-1.5 py-0.5 text-[11px] font-mono vsc-input text-vsc-accent"
                      />
                      <button
                        type="button"
                        onclick={() => handleToggleParamFlag(row.id)}
                        title={i18n.t('urlp.toggleFlagTitle')}
                        class="px-1 py-0.5 text-[10px] font-mono rounded cursor-pointer shrink-0"
                        class:bg-vsc-accent={isFlag}
                        class:text-vsc-accent-fg={isFlag}
                        class:vsc-btn-sec={!isFlag}
                      >
                        {isFlag ? i18n.t('urlp.flagBadge') : '='}
                      </button>
                      <input
                        type="text"
                        value={row.value}
                        disabled={isFlag}
                        oninput={(e) =>
                          handleEditParamValue(
                            row.id,
                            (e.currentTarget as HTMLInputElement).value
                          )}
                        placeholder={i18n.t(isFlag ? 'urlp.flagBadge' : 'urlp.valPlaceholder')}
                        class="flex-1 min-w-0 px-1.5 py-0.5 text-[11px] font-mono vsc-input disabled:opacity-50"
                      />
                      <button
                        type="button"
                        onclick={() => onCopy(row.hasEquals ? row.value : row.key)}
                        class="px-1 py-0.5 text-[10px] rounded vsc-btn-sec cursor-pointer shrink-0"
                        title={i18n.t('common.copy')}
                      >
                        📋
                      </button>
                      <button
                        type="button"
                        onclick={() => handleDeleteParam(row.id)}
                        class="px-1 py-0.5 text-[10px] rounded vsc-btn-sec cursor-pointer shrink-0 hover:text-vsc-error"
                        title={i18n.t('urlp.deleteParamTitle')}
                      >
                        ✕
                      </button>
                    </div>
                    {#if match}
                      <div class="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onclick={() => handleJumpFromParam(match)}
                          class="px-1.5 py-0.5 text-[10px] rounded vsc-btn-primary cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          {i18n.t(getJumpLabelKey(match.kind))}
                        </button>
                      </div>
                    {/if}
                  </div>
                {/each}
              </div>
            {/if}
          </div>

          <!-- SPA Hash Route Params Card -->
          {#if hashRouteInfo.hashParams.length > 0}
            <div class="vsc-card p-2.5 space-y-1.5">
              <div class="flex items-center justify-between gap-2">
                <span class="text-[11px] font-medium truncate text-vsc-fg">
                  {i18n.t('urlp.hashParamsTitle')}
                </span>
                <span class="text-[10px] font-mono px-1.5 py-0.5 rounded truncate bg-vsc-badge-bg text-vsc-badge-fg">
                  {hashRouteInfo.hashRoute || '#'}
                </span>
              </div>
              <div class="space-y-1">
                {#each hashRouteInfo.hashParams as item, idx (`${idx}-${item.key}`)}
                  {@const hashMatch = classifyUrlParamValue(item.value, yearRange)}
                  <div class="flex items-center justify-between gap-1.5 px-2 py-1 rounded border border-vsc-border bg-vsc-sidebar text-[11px]">
                    <div class="flex-1 min-w-0 flex items-center gap-1 font-mono">
                      {#if item.hasEquals || item.value !== ''}
                        <span class="font-medium shrink-0 max-w-[55%] truncate text-vsc-accent" title={item.key}>{item.key}</span>
                        <span class="text-vsc-muted shrink-0">=</span>
                        <span class="min-w-0 truncate text-vsc-fg" title={item.value}>{item.value}</span>
                      {:else}
                        <span class="font-medium truncate text-vsc-accent" title={item.key}>{item.key}</span>
                        <span class="text-[9px] px-1 rounded shrink-0 bg-vsc-btn-sec text-vsc-muted">
                          {i18n.t('urlp.flagBadge')}
                        </span>
                      {/if}
                    </div>
                    <div class="flex items-center gap-1 shrink-0">
                      {#if hashMatch}
                        <button
                          type="button"
                          onclick={() => handleJumpFromParam(hashMatch)}
                          class="px-1.5 py-0.5 text-[10px] rounded vsc-btn-primary cursor-pointer whitespace-nowrap"
                        >
                          {i18n.t(getJumpLabelKey(hashMatch.kind))}
                        </button>
                      {/if}
                      <button
                        type="button"
                        onclick={() => onCopy(item.hasEquals ? item.value : item.key)}
                        class="px-1.5 py-0.5 text-[10px] rounded vsc-btn-sec cursor-pointer"
                        title={i18n.t('common.copy')}
                      >
                        📋
                      </button>
                    </div>
                  </div>
                {/each}
              </div>
            </div>
          {/if}

          <!-- Quick Cross-Tool & Output Bar -->
          <div class="vsc-card p-2 flex flex-wrap items-center justify-between gap-1.5">
            <div class="flex items-center gap-1 flex-wrap">
              <button
                type="button"
                onclick={handleSendToCodec}
                class="px-2 py-1 text-[11px] vsc-btn-sec cursor-pointer whitespace-nowrap"
              >
                {i18n.t('urlp.sendToCodec')}
              </button>
              <button
                type="button"
                onclick={handleSendToQr}
                class="px-2 py-1 text-[11px] vsc-btn-sec cursor-pointer whitespace-nowrap"
              >
                {i18n.t('urlp.toQr')}
              </button>
            </div>
            <div class="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onclick={() => draft.parseInput && onInsert(draft.parseInput)}
                class="px-2 py-1 text-[11px] vsc-btn-sec cursor-pointer whitespace-nowrap"
                title={i18n.t('common.insert')}
              >
                ↵{#if isWide}<span class="ml-1">{i18n.t('common.insert')}</span>{/if}
              </button>
              <button
                type="button"
                onclick={() => draft.parseInput && onCopy(draft.parseInput)}
                class="px-2 py-1 text-[11px] vsc-btn-primary cursor-pointer whitespace-nowrap"
                title={i18n.t('common.copy')}
              >
                📋<span class="ml-1">{i18n.t('common.copy')}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  {:else}
    <!-- ===== Mode 2: Enhanced URL Codec ===== -->
    <div class="space-y-2.5">
      <!-- Direction Switch + Swap -->
      <div class="flex items-center gap-1.5">
        <div class="flex-1 grid grid-cols-2 p-0.5 rounded-md border border-vsc-border bg-vsc-editor">
          <button
            type="button"
            onclick={() => {
              decodeLayers = 1;
              updateDraft({ mode: 'encode' });
            }}
            class="py-1 text-xs font-medium rounded cursor-pointer transition-colors truncate px-1.5"
            class:bg-vsc-accent={isEncode}
            class:text-vsc-accent-fg={isEncode}
            class:text-vsc-muted={!isEncode}
          >
            {i18n.t('urlc.modeEncode')}
          </button>
          <button
            type="button"
            onclick={() => {
              decodeLayers = 1;
              updateDraft({ mode: 'decode' });
            }}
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
          onclick={handleCodecSwap}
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
            <div class="flex items-center justify-between gap-1.5 flex-wrap">
              <label for="urlc-input" class="text-xs font-medium truncate text-vsc-fg">
                {i18n.t(isEncode ? 'urlc.inputPlain' : 'urlc.inputEncoded')}
              </label>
              <div class="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onclick={() => onRequestEditorContent('codec')}
                  class="text-[11px] px-1.5 py-0.5 rounded vsc-btn-sec cursor-pointer whitespace-nowrap"
                >
                  {i18n.t('json.fromEditor')}
                </button>
                <button
                  type="button"
                  onclick={handleCodecDemo}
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
              oninput={(e) =>
                updateDraft({ input: (e.currentTarget as HTMLTextAreaElement).value })}
              placeholder={i18n.t(isEncode ? 'urlc.placeholderEncode' : 'urlc.placeholderDecode')}
              class="w-full px-2.5 py-1.5 text-xs font-mono vsc-input resize-y leading-relaxed"
            ></textarea>

            <div class="flex items-center justify-between gap-2 text-[11px]">
              <span class="font-mono truncate text-vsc-muted">
                {draft.input.length} chars · {codecInputBytes} B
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
            <div class="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1.5 border-t border-vsc-border">
              <label class="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.plusSpace}
                  onchange={(e) =>
                    updateDraft({ plusSpace: (e.currentTarget as HTMLInputElement).checked })}
                />
                <span>{i18n.t('urlc.plusSpace')}</span>
              </label>
              <label
                class="flex items-center gap-1.5"
                class:cursor-pointer={isEncode && draft.scope === 'component'}
                class:cursor-not-allowed={!isEncode || draft.scope !== 'component'}
                class:opacity-45={!isEncode || draft.scope !== 'component'}
              >
                <input
                  type="checkbox"
                  disabled={!isEncode || draft.scope !== 'component'}
                  checked={draft.rfc3986}
                  onchange={(e) =>
                    updateDraft({ rfc3986: (e.currentTarget as HTMLInputElement).checked })}
                />
                <span>{i18n.t('urlc.rfc3986')}</span>
              </label>
              <label class="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.lineMode}
                  onchange={(e) =>
                    updateDraft({ lineMode: (e.currentTarget as HTMLInputElement).checked })}
                />
                <span>{i18n.t('urlc.lineMode')}</span>
              </label>
            </div>
          </div>
        </div>

        <!-- Right Column: Output, Multi-Layer Banner & Query Params Preview -->
        <div class="space-y-2.5 min-w-0">
          <div class="vsc-card p-2.5 space-y-2">
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-medium truncate text-vsc-fg">
                {i18n.t(isEncode ? 'urlc.outputEncoded' : 'urlc.outputDecoded')}
              </span>
              <div class="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onclick={handleOpenCodecInParser}
                  class="px-1.5 py-0.5 text-[11px] vsc-btn-sec cursor-pointer whitespace-nowrap"
                >
                  {i18n.t('urlc.openInParser')}
                </button>
                <button
                  type="button"
                  onclick={() => computedCodec.output && onInsert(computedCodec.output)}
                  class="px-2 py-0.5 text-[11px] vsc-btn-sec cursor-pointer whitespace-nowrap"
                  title={i18n.t('common.insert')}
                >
                  ↵{#if isWide}<span class="ml-1">{i18n.t('common.insert')}</span>{/if}
                </button>
                <button
                  type="button"
                  onclick={() => computedCodec.output && onCopy(computedCodec.output)}
                  class="px-2 py-0.5 text-[11px] vsc-btn-primary cursor-pointer whitespace-nowrap"
                  title={i18n.t('common.copy')}
                >
                  📋<span class="ml-1">{i18n.t('common.copy')}</span>
                </button>
              </div>
            </div>

            {#if computedCodec.error}
              <div class="p-2 rounded border border-vsc-error text-vsc-error text-xs bg-vsc-sidebar">
                ✕ {i18n.t('urlc.invalid')}
              </div>
            {/if}

            {#if computedCodec.hasMoreLayers}
              <div class="px-2 py-1.5 rounded border border-vsc-focus bg-vsc-hover flex items-center justify-between gap-2 text-[11px]">
                <span class="truncate text-vsc-fg">
                  {i18n.t('urlc.multilayerHint', { layers: decodeLayers })}
                </span>
                <button
                  type="button"
                  onclick={handleCodecDecodeAgain}
                  class="px-2 py-0.5 rounded text-[10px] vsc-btn-primary cursor-pointer shrink-0 whitespace-nowrap"
                >
                  {i18n.t('urlc.decodeAgain')}
                </button>
              </div>
            {/if}

            <textarea
              rows="4"
              readonly
              value={computedCodec.output}
              class="w-full px-2.5 py-1.5 text-xs font-mono vsc-input resize-y leading-relaxed select-all"
            ></textarea>
          </div>

          {#if codecQueryParams.length > 0}
            <div class="vsc-card p-2.5 space-y-1.5">
              <div class="flex items-center justify-between gap-1.5 flex-wrap">
                <div class="flex items-center gap-1.5 min-w-0">
                  <span class="text-[11px] font-medium truncate text-vsc-fg">
                    {i18n.t('urlc.queryPreview')}
                  </span>
                  <span class="text-[10px] font-mono px-1.5 py-0.5 rounded shrink-0 bg-vsc-badge-bg text-vsc-badge-fg">
                    {codecQueryParams.length}
                  </span>
                </div>
                <div class="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onclick={handleToggleCodecPreviewSort}
                    class="text-[10px] px-1.5 py-0.5 rounded cursor-pointer whitespace-nowrap"
                    class:bg-vsc-accent={draft.previewSorted}
                    class:text-vsc-accent-fg={draft.previewSorted}
                    class:vsc-btn-sec={!draft.previewSorted}
                  >
                    {i18n.t('urlp.sortParams')}
                  </button>
                  <button
                    type="button"
                    onclick={() => onCopy(exportUrlParamsAsJson(codecQueryParams))}
                    class="text-[10px] px-1.5 py-0.5 rounded vsc-btn-sec cursor-pointer whitespace-nowrap"
                  >
                    {i18n.t('urlp.copyJson')}
                  </button>
                  <button
                    type="button"
                    onclick={handleOpenCodecInParser}
                    class="text-[10px] px-1.5 py-0.5 rounded vsc-btn-sec cursor-pointer whitespace-nowrap"
                  >
                    {i18n.t('urlc.editInParser')}
                  </button>
                </div>
              </div>
              <div class="space-y-1">
                {#each shownCodecQueryParams as param, idx (`${idx}-${param.key}`)}
                  <div class="flex items-center justify-between gap-2 px-2 py-1 rounded border border-vsc-border bg-vsc-sidebar text-[11px]">
                    <div class="flex-1 min-w-0 flex items-center gap-1.5 font-mono">
                      {#if param.hasEquals || param.value !== ''}
                        <span class="font-medium shrink-0 max-w-[55%] truncate text-vsc-accent" title={param.key}>{param.key}</span>
                        <span class="text-vsc-muted shrink-0">=</span>
                        <span class="min-w-0 truncate text-vsc-fg" title={param.value}>{param.value}</span>
                      {:else}
                        <span class="font-medium truncate text-vsc-accent" title={param.key}>{param.key}</span>
                        <span class="text-[9px] px-1 rounded shrink-0 bg-vsc-btn-sec text-vsc-muted">
                          {i18n.t('urlp.flagBadge')}
                        </span>
                      {/if}
                    </div>
                    <button
                      type="button"
                      onclick={() => onCopy(param.hasEquals ? param.value : param.key)}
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
  {/if}
</div>
