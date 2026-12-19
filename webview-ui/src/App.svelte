<script lang="ts">
  import type { Component } from 'svelte';
  import {
    SETTINGS_SEARCH_INDEX,
    VISIBLE_TOOL_CATEGORIES,
    VISIBLE_TOOL_COUNT,
  } from '@shared/catalog';
  import { resolveLocale } from '@shared/locales';
  import {
    applySettingsDiffToDraft,
    resolveToolRoute,
    sanitizeDraftForPersistence,
    sanitizeDraftForSession,
    stripSecretsFromDraft,
    type PanelAction,
    type PanelDraftState,
    type SmartDetectPayload,
    type ToolId,
    type UrlToolTab,
    type ViewMode,
  } from '@shared/protocol';
  import {
    createDefaultSettings,
    type FlatSettingKey,
    type InlineToolkitSettings,
  } from '@shared/settings';
  import type { CronMode } from '@shared/tools/crontab';
  import { JDIFF_DEMOS } from '@shared/tools/jsonDiff';
  import {
    formatInZone,
    getSystemTimezone,
    isValidIanaTimezone,
    LOCAL_TIMEZONE_SENTINEL,
  } from '@shared/timezoneCore';
  import { i18n } from './lib/i18n.svelte';
  import {
    onExtensionMessage,
    postToExtension,
    readPersistedDraft,
    writePersistedDraft,
  } from './lib/vscode';

  // Lazy dynamic imports so Vite splits every tool into its own async chunk
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const toolLoaders: Record<ToolId, () => Promise<{ default: Component<any> }>> = {
    timestamp: () => import('./tools/TimestampTool.svelte'),
    timezone: () => import('./tools/TimezoneTool.svelte'),
    uuid: () => import('./tools/UuidTool.svelte'),
    password: () => import('./tools/PasswordTool.svelte'),
    qrcode: () => import('./tools/QrCodeTool.svelte'),
    json: () => import('./tools/JsonTool.svelte'),
    base64: () => import('./tools/Base64Tool.svelte'),
    'url-enc': () => import('./tools/UrlCodecTool.svelte'),
    unicode: () => import('./tools/UnicodeTool.svelte'),
    md5: () => import('./tools/HashTool.svelte'),
    sha: () => import('./tools/HashTool.svelte'),
    jwt: () => import('./tools/JwtTool.svelte'),
    crontab: () => import('./tools/CrontabTool.svelte'),
    radix: () => import('./tools/RadixTool.svelte'),
    settings: () => import('./tools/SettingsView.svelte'),
  };

  const NAV_TABS: ReadonlyArray<{ id: Exclude<ToolId, 'settings'>; labelKey: string }> = [
    { id: 'timestamp', labelKey: 'nav.timestamp' },
    { id: 'json', labelKey: 'nav.json' },
    { id: 'qrcode', labelKey: 'nav.qrcode' },
    { id: 'uuid', labelKey: 'nav.uuid' },
    { id: 'password', labelKey: 'nav.password' },
    { id: 'timezone', labelKey: 'nav.timezone' },
    { id: 'base64', labelKey: 'nav.base64' },
    { id: 'url-enc', labelKey: 'nav.urlEnc' },
    { id: 'unicode', labelKey: 'nav.unicode' },
    { id: 'md5', labelKey: 'nav.md5' },
    { id: 'sha', labelKey: 'nav.sha' },
    { id: 'jwt', labelKey: 'nav.jwt' },
    { id: 'crontab', labelKey: 'nav.crontab' },
    { id: 'radix', labelKey: 'nav.radix' },
  ];

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const loadedTools = new Map<ToolId, Component<any>>();

  function createInitialDraft(baseSettings: InlineToolkitSettings): PanelDraftState {
    const now = new Date();
    const earlier = new Date(now.getTime() - (3 * 86_400 + 4 * 3600 + 25 * 60 + 12) * 1000);
    const localTz = getSystemTimezone();
    const nowFormatted = formatInZone(now, localTz, false);
    return {
      activeTool: 'timestamp',
      timestamp: {
        direction: 'toDate',
        tsInput:
          baseSettings.time.defaultUnit === 'ms'
            ? String(now.getTime())
            : String(Math.floor(now.getTime() / 1000)),
        tsUnit: 'auto',
        targetTz: LOCAL_TIMEZONE_SENTINEL,
        dateInput: nowFormatted,
        sourceTz: LOCAL_TIMEZONE_SENTINEL,
        calcTab: 'diff',
        diffStart: formatInZone(earlier, localTz, false),
        diffEnd: nowFormatted,
        diffTz: LOCAL_TIMEZONE_SENTINEL,
        addBase: nowFormatted,
        addTz: LOCAL_TIMEZONE_SENTINEL,
        addOp: 'add',
        addOffset: { y: 0, mo: 0, w: 0, d: 7, h: 0, m: 0, s: 0, ms: 0 },
      },
      timezone: {
        baseZone: localTz,
        baseDateTime: formatInZone(now, localTz, false),
        compareIds: Array.from(
          new Set([...baseSettings.time.favoriteTimezones, 'UTC', 'America/New_York', 'Asia/Tokyo'])
        ).slice(0, 5),
      },
      uuid: {
        mode: 'gen',
        parseInput: '',
        count: 5,
        version: baseSettings.uuid.defaultVersion,
        uppercase: baseSettings.uuid.uppercase,
        hyphens: baseSettings.uuid.hyphens,
        quote: baseSettings.uuid.quote,
      },
      password: {
        length: baseSettings.password.defaultLength,
        batch: baseSettings.password.defaultCandidateCount,
        useUpper: true,
        useLower: true,
        useNum: true,
        useSym: true,
        excludeAmbiguous: baseSettings.password.excludeAmbiguous,
      },
      qrcode: {
        mode: 'gen',
        input: 'https://github.com/treeyh/inline-toolkit',
        ecl: 'M',
        size: 256,
        margin: 4,
        fgColor: '#000000',
        bgColor: '#ffffff',
        readInvert: false,
      },
      json: {
        tab: 'format',
        input:
          '{"z_env":"prod","app":"Inline Toolkit","msg":"你好世界 🚀","meta":{"version":"0.6.0","offline":true},"items":[3,1,2]}',
        op: 'prettify',
        indent: '4',
        diffInputA: JDIFF_DEMOS[0]!.a,
        diffInputB: JDIFF_DEMOS[0]!.b,
        diffView: 'tree',
        diffFilter: 'all',
        diffIgnoreKeyOrder: true,
        diffIgnoreArrayOrder: false,
        diffLooseType: false,
        diffOnlyDiff: true,
        diffIgnorePaths: 'meta.requestId, updatedAt',
      },
      base64: {
        mode: 'encode',
        input: '{"app":"Inline Toolkit","msg":"你好世界 🚀"}',
        urlSafe: false,
        noPad: false,
        lineMode: false,
      },
      urlEnc: {
        tab: 'parse',
        parseInput:
          'https://github.com/treeyh/inline-toolkit/issues?ts=1764310700&tag=prod&tag=cn&debug&filter=%7B%22paid%22%3Atrue%7D&redirect=https%3A%2F%2Fgithub.com%2Ftreeyh%2Finline-toolkit%2Freleases%3Fcode%3D9527#summary',
        mode: 'encode',
        input: 'https://github.com/treeyh/inline-toolkit/?q=你好世界 &lang=zh-cn&tag=a+b/c',
        scope: 'component',
        plusSpace: false,
        rfc3986: false,
        lineMode: false,
        previewSorted: false,
      },
      unicode: {
        mode: 'encode',
        input: 'Hello 世界 🚀 Inline Toolkit',
        format: 'u4',
        nonAsciiOnly: true,
        uppercase: false,
      },
      md5: {
        input: 'Inline Toolkit',
        format: 'hex',
        uppercase: false,
        hmacKey: '',
        compareInput: '',
      },
      sha: {
        algo: 'sha256',
        input: 'Inline Toolkit',
        format: 'hex',
        uppercase: false,
        hmacKey: '',
        compareInput: '',
      },
      jwt: {
        tab: 'parse',
        input: '',
        signAlg: 'HS256',
        signHeader: JSON.stringify({ alg: 'HS256', typ: 'JWT' }, null, 2),
        signPayload: JSON.stringify(
          {
            iss: 'https://github.com/treeyh/inline-toolkit/',
            sub: 'user_9527',
            role: 'maintainer',
            iat: Math.floor(now.getTime() / 1000),
            exp: Math.floor(now.getTime() / 1000) + 3600,
          },
          null,
          2
        ),
        verifySecretB64: false,
        signSecretB64: false,
      },
      crontab: {
        mode: 5,
        input: '0 */6 * * 1-5',
        tz: LOCAL_TIMEZONE_SENTINEL,
        count: 5,
      },
      radix: {
        tab: 'conv',
        input: '0xDEADBEEF',
        inBase: 'auto',
        customInBase: '32',
        customOutBase: '32',
        upper: true,
        prefix: false,
        group: true,
        bitWidth: 32,
        bitSigned: false,
        bitInputA: '0x000001ED',
        bitOp: 'AND',
        bitMaskB: '0x000000FF',
        bitShiftB: '4',
      },
    };
  }

  function mergeDraft(
    incoming: PanelDraftState | undefined,
    baseSettings: InlineToolkitSettings
  ): PanelDraftState {
    const fallback = createInitialDraft(baseSettings);
    if (!incoming) return fallback;
    const rawOffset = incoming.timestamp?.addOffset;
    const baseOffset = fallback.timestamp!.addOffset!;
    const cleanOffsetNum = (v: unknown, def: number): number =>
      typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : def;
    const mergedTimestamp = {
      ...fallback.timestamp!,
      ...incoming.timestamp,
      addOffset: {
        y: cleanOffsetNum(rawOffset?.y, baseOffset.y),
        mo: cleanOffsetNum(rawOffset?.mo, baseOffset.mo),
        w: cleanOffsetNum(rawOffset?.w, baseOffset.w),
        d: cleanOffsetNum(rawOffset?.d, baseOffset.d),
        h: cleanOffsetNum(rawOffset?.h, baseOffset.h),
        m: cleanOffsetNum(rawOffset?.m, baseOffset.m),
        s: cleanOffsetNum(rawOffset?.s, baseOffset.s),
        ms: cleanOffsetNum(rawOffset?.ms, baseOffset.ms),
      },
    };
    if (
      mergedTimestamp.direction !== 'toDate' &&
      mergedTimestamp.direction !== 'toTs' &&
      mergedTimestamp.direction !== 'calc'
    ) {
      mergedTimestamp.direction = 'toDate';
    }
    if (mergedTimestamp.calcTab !== 'diff' && mergedTimestamp.calcTab !== 'add') {
      mergedTimestamp.calcTab = 'diff';
    }
    if (
      mergedTimestamp.targetTz !== LOCAL_TIMEZONE_SENTINEL &&
      !isValidIanaTimezone(mergedTimestamp.targetTz)
    ) {
      mergedTimestamp.targetTz = LOCAL_TIMEZONE_SENTINEL;
    }
    if (
      mergedTimestamp.sourceTz !== LOCAL_TIMEZONE_SENTINEL &&
      !isValidIanaTimezone(mergedTimestamp.sourceTz)
    ) {
      mergedTimestamp.sourceTz = LOCAL_TIMEZONE_SENTINEL;
    }
    if (
      mergedTimestamp.diffTz !== LOCAL_TIMEZONE_SENTINEL &&
      !isValidIanaTimezone(mergedTimestamp.diffTz ?? '')
    ) {
      mergedTimestamp.diffTz = LOCAL_TIMEZONE_SENTINEL;
    }
    if (
      mergedTimestamp.addTz !== LOCAL_TIMEZONE_SENTINEL &&
      !isValidIanaTimezone(mergedTimestamp.addTz ?? '')
    ) {
      mergedTimestamp.addTz = LOCAL_TIMEZONE_SENTINEL;
    }
    const mergedTimezone = { ...fallback.timezone!, ...incoming.timezone };
    if (!isValidIanaTimezone(mergedTimezone.baseZone)) {
      mergedTimezone.baseZone = fallback.timezone!.baseZone;
    }
    mergedTimezone.compareIds = Array.from(
      new Set(mergedTimezone.compareIds.filter((tz) => isValidIanaTimezone(tz)))
    );
    const resolvedRoute = incoming.activeTool ? resolveToolRoute(incoming.activeTool) : null;
    const activeTool = resolvedRoute?.toolId ?? fallback.activeTool;
    if (resolvedRoute?.tsDir) {
      mergedTimestamp.direction = resolvedRoute.tsDir;
    }
    if (resolvedRoute?.tsCalcTab) {
      mergedTimestamp.calcTab = resolvedRoute.tsCalcTab;
    }
    const mergedSha = { ...fallback.sha!, ...incoming.sha };
    if (resolvedRoute?.shaAlgo) {
      mergedSha.algo = resolvedRoute.shaAlgo;
    }
    const mergedQr = { ...fallback.qrcode!, ...incoming.qrcode };
    if (resolvedRoute?.qrMode) {
      mergedQr.mode = resolvedRoute.qrMode;
    }
    const mergedJson = { ...fallback.json!, ...incoming.json };
    if (resolvedRoute?.jsonTab) {
      mergedJson.tab = resolvedRoute.jsonTab;
    }
    const mergedUrlEnc = { ...fallback.urlEnc!, ...incoming.urlEnc };
    if (resolvedRoute?.urlTab) {
      mergedUrlEnc.tab = resolvedRoute.urlTab;
    }
    const mergedCrontab = { ...fallback.crontab!, ...incoming.crontab };
    if (
      mergedCrontab.tz !== LOCAL_TIMEZONE_SENTINEL &&
      !isValidIanaTimezone(mergedCrontab.tz)
    ) {
      mergedCrontab.tz = LOCAL_TIMEZONE_SENTINEL;
    }
    const mergedRadix = { ...fallback.radix!, ...incoming.radix };
    if (mergedRadix.tab !== 'conv' && mergedRadix.tab !== 'bit') {
      mergedRadix.tab = 'conv';
    }
    if (
      mergedRadix.bitWidth !== 8 &&
      mergedRadix.bitWidth !== 16 &&
      mergedRadix.bitWidth !== 32 &&
      mergedRadix.bitWidth !== 64
    ) {
      mergedRadix.bitWidth = 32;
    }
    return {
      activeTool,
      timestamp: mergedTimestamp,
      timezone: mergedTimezone,
      uuid: { ...fallback.uuid!, ...incoming.uuid },
      password: { ...fallback.password!, ...incoming.password },
      qrcode: mergedQr,
      json: mergedJson,
      base64: { ...fallback.base64!, ...incoming.base64 },
      urlEnc: mergedUrlEnc,
      unicode: { ...fallback.unicode!, ...incoming.unicode },
      md5: { ...fallback.md5!, ...incoming.md5 },
      sha: mergedSha,
      jwt: { ...fallback.jwt!, ...incoming.jwt },
      crontab: mergedCrontab,
      radix: mergedRadix,
    };
  }

  let viewMode = $state<ViewMode>('sidebar');
  let hostInitialized = $state(false);
  let hostLanguage = $state<string>(navigator.language || 'en');
  let extensionVersion = $state<string>('');
  let settings = $state<InlineToolkitSettings>(createDefaultSettings());
  let wideOpen = $state(false);
  let draft = $state<PanelDraftState>(mergeDraft(readPersistedDraft(), createDefaultSettings()));
  let smartBanner = $state<SmartDetectPayload | null>(null);
  let drawerOpen = $state(false);
  let searchQuery = $state('');
  let searchFocused = $state(false);
  let searchInputEl = $state<HTMLInputElement | null>(null);
  let highlightSettingId = $state<string | null>(null);
  let urlExternalOpenSeq = $state(0);
  let jwtExternalOpenSeq = $state(0);
  let pendingEditorLoadKind: 'url' | 'jwt' | 'crontab' | null = null;
  let localToast = $state<string | null>(null);
  let localToastTimer: number | undefined;
  let syncTimer: number | undefined;
  let pendingSyncDraft: PanelDraftState | null = null;
  let highlightTimer: number | undefined;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let loadedTool = $state<{ id: ToolId; component: Component<any> } | null>(null);
  let loadingTool = $state(false);

  const isWide = $derived(viewMode === 'editor');
  const showSidebarPlaceholder = $derived(viewMode === 'sidebar' && wideOpen);

  function showLocalToast(msg: string): void {
    localToast = msg;
    if (localToastTimer !== undefined) window.clearTimeout(localToastTimer);
    localToastTimer = window.setTimeout(() => {
      localToastTimer = undefined;
      localToast = null;
    }, 2200);
  }

  function clearSyncTimer(): void {
    if (syncTimer !== undefined) {
      window.clearTimeout(syncTimer);
      syncTimer = undefined;
    }
    pendingSyncDraft = null;
  }

  function flushPendingDraftSync(): void {
    if (syncTimer !== undefined && pendingSyncDraft) {
      window.clearTimeout(syncTimer);
      syncTimer = undefined;
      const source = pendingSyncDraft;
      pendingSyncDraft = null;
      writePersistedDraft(sanitizeDraftForPersistence(source));
      if (!(viewMode === 'sidebar' && wideOpen)) {
        postToExtension({ type: 'syncDraft', draft: sanitizeDraftForSession(source) });
      }
    }
  }

  function persistDraft(next: PanelDraftState): void {
    draft = next;
    pendingSyncDraft = next;
    if (syncTimer !== undefined) window.clearTimeout(syncTimer);
    syncTimer = window.setTimeout(() => {
      syncTimer = undefined;
      const source = pendingSyncDraft ?? next;
      pendingSyncDraft = null;
      writePersistedDraft(sanitizeDraftForPersistence(source));
      postToExtension({ type: 'syncDraft', draft: sanitizeDraftForSession(source) });
    }, 180);
  }

  function handleExpandToWide(): void {
    clearSyncTimer();
    writePersistedDraft(sanitizeDraftForPersistence(draft));
    postToExtension({ type: 'expandToWide', draft: stripSecretsFromDraft(draft) });
  }

  function handleCollapseToSidebar(): void {
    clearSyncTimer();
    writePersistedDraft(sanitizeDraftForPersistence(draft));
    postToExtension({ type: 'collapseToSidebar', draft: stripSecretsFromDraft(draft) });
  }

  async function ensureToolLoaded(toolId: ToolId): Promise<void> {
    const cached = loadedTools.get(toolId);
    if (cached) {
      loadedTool = { id: toolId, component: cached };
      loadingTool = false;
      return;
    }
    loadingTool = true;
    const mod = await toolLoaders[toolId]();
    loadedTools.set(toolId, mod.default);
    if (draft.activeTool === toolId) {
      loadedTool = { id: toolId, component: mod.default };
      loadingTool = false;
    }
  }

  function switchTool(toolId: ToolId): void {
    drawerOpen = false;
    pendingEditorLoadKind = null;
    persistDraft({ ...draft, activeTool: toolId });
    void ensureToolLoaded(toolId);
  }

  function inferCronMode(raw: string, explicitMode?: CronMode): CronMode {
    if (explicitMode === 5 || explicitMode === 6) {
      return explicitMode;
    }
    const toks = raw.trim().split(/\s+/).filter(Boolean);
    return toks.length === 6 ? 6 : 5;
  }

  function applySmartPayload(payload: SmartDetectPayload): void {
    if (payload.kind === 'timestamp') {
      persistDraft({
        ...draft,
        activeTool: 'timestamp',
        timestamp: {
          ...draft.timestamp!,
          direction: 'toDate',
          tsInput: payload.value,
          tsUnit: 'auto',
        },
      });
      void ensureToolLoaded('timestamp');
    } else if (payload.kind === 'uuid') {
      persistDraft({
        ...draft,
        activeTool: 'uuid',
        uuid: {
          ...draft.uuid!,
          mode: 'parse',
          parseInput: payload.value,
        },
      });
      void ensureToolLoaded('uuid');
    } else if (payload.kind === 'jwt') {
      jwtExternalOpenSeq += 1;
      persistDraft({
        ...draft,
        activeTool: 'jwt',
        jwt: {
          ...draft.jwt!,
          tab: 'parse',
          input: payload.value,
          demoDismissed: false,
        },
      });
      void ensureToolLoaded('jwt');
    } else if (payload.kind === 'crontab') {
      persistDraft({
        ...draft,
        activeTool: 'crontab',
        crontab: {
          ...draft.crontab!,
          mode: inferCronMode(payload.value),
          input: payload.value,
        },
      });
      void ensureToolLoaded('crontab');
    }
    smartBanner = null;
  }

  function handleSmartDetect(payload: SmartDetectPayload | null): void {
    if (!payload || settings.smartDetect.mode === 'off') {
      smartBanner = null;
      return;
    }
    if (settings.smartDetect.mode === 'auto') {
      applySmartPayload(payload);
      return;
    }
    smartBanner = payload;
  }

  function handlePanelAction(action: PanelAction): void {
    drawerOpen = false;
    if (action.type === 'openTimestamp') {
      applySmartPayload({ kind: 'timestamp', value: action.value, source: 'selection' });
    } else if (action.type === 'openUuidParse') {
      applySmartPayload({ kind: 'uuid', value: action.value, source: 'selection' });
    } else if (action.type === 'openQrGenerate') {
      persistDraft({
        ...draft,
        activeTool: 'qrcode',
        qrcode: { ...draft.qrcode!, mode: 'gen', input: action.value },
      });
      void ensureToolLoaded('qrcode');
    } else if (action.type === 'openJson') {
      const isDiffA = action.target === 'diffA';
      persistDraft({
        ...draft,
        activeTool: 'json',
        json: {
          ...draft.json!,
          tab: isDiffA ? 'diff' : 'format',
          ...(isDiffA ? { diffInputA: action.value } : { input: action.value }),
          ...(action.op && !isDiffA ? { op: action.op } : {}),
        },
      });
      void ensureToolLoaded('json');
      if (action.fromEditorRequest) {
        showLocalToast(i18n.t('json.toastFromEditor'));
      }
    } else if (action.type === 'openUrl') {
      const targetTab: UrlToolTab = action.tab ?? draft.urlEnc?.tab ?? 'parse';
      urlExternalOpenSeq += 1;
      persistDraft({
        ...draft,
        activeTool: 'url-enc',
        urlEnc: {
          ...draft.urlEnc!,
          tab: targetTab,
          ...(targetTab === 'parse' ? { parseInput: action.value } : { input: action.value }),
        },
      });
      void ensureToolLoaded('url-enc');
      if (pendingEditorLoadKind === 'url') {
        pendingEditorLoadKind = null;
        showLocalToast(i18n.t('urlp.toastFromEditor'));
      }
    } else if (action.type === 'openJwt') {
      jwtExternalOpenSeq += 1;
      persistDraft({
        ...draft,
        activeTool: 'jwt',
        jwt: {
          ...draft.jwt!,
          tab: 'parse',
          input: action.value,
          demoDismissed: false,
        },
      });
      void ensureToolLoaded('jwt');
      if (pendingEditorLoadKind === 'jwt') {
        pendingEditorLoadKind = null;
        showLocalToast(i18n.t('jwt.toastFromEditor'));
      }
    } else if (action.type === 'openCrontab') {
      persistDraft({
        ...draft,
        activeTool: 'crontab',
        crontab: {
          ...draft.crontab!,
          mode: inferCronMode(action.value, action.mode),
          input: action.value,
        },
      });
      void ensureToolLoaded('crontab');
      if (pendingEditorLoadKind === 'crontab') {
        pendingEditorLoadKind = null;
        showLocalToast(i18n.t('cron.toastFromEditor'));
      }
    } else if (action.type === 'switchTool') {
      switchTool(action.toolId);
    }
  }

  function handleUpdateSetting(key: FlatSettingKey, value: unknown): void {
    postToExtension({ type: 'updateSetting', key, value });
  }

  function handleCopy(text: string, silent = false): void {
    postToExtension(silent ? { type: 'copy', text, silent: true } : { type: 'copy', text });
  }

  function handleInsert(text: string): void {
    postToExtension({ type: 'insert', text });
  }

  function handleInsertBatch(values: string[]): void {
    postToExtension({ type: 'insertBatch', values });
  }

  // Load locale chunk whenever language setting or VS Code host language changes
  $effect(() => {
    const resolved = resolveLocale(settings.ui.language, hostLanguage);
    void i18n.setLocale(resolved);
  });

  let navEl = $state<HTMLElement | null>(null);

  // Load active tool chunk lazily
  $effect(() => {
    void ensureToolLoaded(draft.activeTool);
  });

  // Keep active quick-nav tab scrolled into view when switched via search or drawer
  $effect(() => {
    const activeId = draft.activeTool;
    if (!navEl || activeId === 'settings') return;
    const btn = navEl.querySelector<HTMLElement>(`[data-tool-tab="${activeId}"]`);
    btn?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
  });

  // Subscribe to Extension Host messages
  $effect(() => {
    const unsubscribe = onExtensionMessage((msg) => {
      switch (msg.type) {
        case 'init': {
          clearSyncTimer();
          viewMode = msg.viewMode;
          hostLanguage = msg.hostLanguage;
          extensionVersion = msg.extensionVersion ?? '';
          settings = msg.settings;
          wideOpen = msg.wideOpen;
          draft = mergeDraft(msg.draft ?? readPersistedDraft(), msg.settings);
          hostInitialized = true;
          writePersistedDraft(sanitizeDraftForPersistence(draft));
          void ensureToolLoaded(draft.activeTool);
          if (msg.viewMode === 'sidebar' && msg.wideOpen) {
            clearSyncTimer();
            smartBanner = null;
          } else if (msg.action) {
            handlePanelAction(msg.action);
          } else if (msg.smartDetect) {
            handleSmartDetect(msg.smartDetect);
          }
          break;
        }
        case 'settingsUpdated': {
          const prev = settings;
          const next = msg.settings;
          settings = next;
          if (next.smartDetect.mode !== 'banner') {
            smartBanner = null;
          }
          const synced = applySettingsDiffToDraft(draft, prev, next);
          if (synced.changed) {
            draft = synced.draft;
            writePersistedDraft(sanitizeDraftForPersistence(synced.draft));
          }
          break;
        }
        case 'wideStateChanged': {
          wideOpen = msg.wideOpen;
          if (msg.wideOpen && viewMode === 'sidebar') {
            clearSyncTimer();
          }
          break;
        }
        case 'smartDetect': {
          handleSmartDetect(msg.payload);
          break;
        }
        case 'action': {
          handlePanelAction(msg.action);
          break;
        }
        case 'draftSync': {
          clearSyncTimer();
          draft = mergeDraft(msg.draft, settings);
          writePersistedDraft(sanitizeDraftForPersistence(draft));
          void ensureToolLoaded(draft.activeTool);
          break;
        }
      }
    });

    const handlePageHide = () => {
      flushPendingDraftSync();
    };
    window.addEventListener('pagehide', handlePageHide);

    postToExtension({ type: 'ready' });
    return () => {
      window.removeEventListener('pagehide', handlePageHide);
      flushPendingDraftSync();
      if (localToastTimer !== undefined) {
        window.clearTimeout(localToastTimer);
        localToastTimer = undefined;
      }
      if (highlightTimer !== undefined) {
        window.clearTimeout(highlightTimer);
        highlightTimer = undefined;
      }
      unsubscribe();
    };
  });

  // Global search across current locale + English
  const searchResults = $derived.by(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return { tools: [], settings: [] };

    const tools: Array<{ id: string; name: string; cat: string; mvp: boolean }> = [];
    for (const cat of VISIBLE_TOOL_CATEGORIES) {
      const catName = i18n.t(cat.key);
      const catEn = i18n.tEn(cat.key);
      for (const item of cat.items) {
        const localName = i18n.t(`tool.${item.id}`);
        const enName = i18n.tEn(`tool.${item.id}`);
        const aliases = (item.aliases ?? '').toLowerCase();
        if (
          localName.toLowerCase().includes(q) ||
          enName.toLowerCase().includes(q) ||
          item.id.includes(q) ||
          aliases.includes(q) ||
          catName.toLowerCase().includes(q) ||
          catEn.toLowerCase().includes(q)
        ) {
          tools.push({ id: item.id, name: localName, cat: catName, mvp: item.mvp });
        }
      }
    }

    const matchedSettings = SETTINGS_SEARCH_INDEX.filter((entry) => {
      const localName = i18n.t(entry.nameKey).toLowerCase();
      const enName = i18n.tEn(entry.nameKey).toLowerCase();
      return localName.includes(q) || enName.includes(q) || entry.key.toLowerCase().includes(q);
    });

    return { tools, settings: matchedSettings };
  });

  function selectSearchTool(id: string, mvp: boolean): void {
    searchQuery = '';
    searchFocused = false;
    searchInputEl?.blur();
    if (!mvp) {
      showLocalToast(i18n.t('toast.planned', { name: i18n.t(`tool.${id}`) }));
      return;
    }
    const route = resolveToolRoute(id);
    if (!route) {
      return;
    }
    drawerOpen = false;
    if (route.shaAlgo) {
      persistDraft({
        ...draft,
        activeTool: 'sha',
        sha: { ...draft.sha!, algo: route.shaAlgo },
      });
      void ensureToolLoaded('sha');
    } else if (route.qrMode) {
      persistDraft({
        ...draft,
        activeTool: 'qrcode',
        qrcode: { ...draft.qrcode!, mode: route.qrMode },
      });
      void ensureToolLoaded('qrcode');
    } else if (route.toolId === 'url-enc') {
      const targetTab: UrlToolTab = route.urlTab ?? (id === 'url-enc' ? 'codec' : draft.urlEnc!.tab);
      persistDraft({
        ...draft,
        activeTool: 'url-enc',
        urlEnc: { ...draft.urlEnc!, tab: targetTab },
      });
      void ensureToolLoaded('url-enc');
    } else if (route.toolId === 'json') {
      persistDraft({
        ...draft,
        activeTool: 'json',
        json: { ...draft.json!, tab: route.jsonTab ?? 'format' },
      });
      void ensureToolLoaded('json');
    } else if (route.toolId === 'timestamp') {
      persistDraft({
        ...draft,
        activeTool: 'timestamp',
        timestamp: {
          ...draft.timestamp!,
          direction: route.tsDir ?? 'toDate',
          ...(route.tsCalcTab ? { calcTab: route.tsCalcTab } : {}),
        },
      });
      void ensureToolLoaded('timestamp');
    } else {
      switchTool(route.toolId);
    }
  }

  function selectSearchSetting(elId: string): void {
    searchQuery = '';
    searchFocused = false;
    searchInputEl?.blur();
    highlightSettingId = null;
    if (highlightTimer !== undefined) {
      window.clearTimeout(highlightTimer);
    }
    switchTool('settings');
    highlightTimer = window.setTimeout(() => {
      highlightTimer = undefined;
      highlightSettingId = elId;
    }, 60);
  }
</script>

{#if showSidebarPlaceholder}
  <div class="h-full w-full flex flex-col items-center justify-center p-6 text-center space-y-3 bg-vsc-sidebar">
    <div class="w-10 h-10 rounded-lg flex items-center justify-center font-mono font-bold text-sm bg-vsc-hover text-vsc-accent border border-vsc-border">
      {'{⚡}'}
    </div>
    <div class="text-xs font-medium text-vsc-fg">{i18n.t('wide.placeholder')}</div>
    <button
      type="button"
      onclick={() => postToExtension({ type: 'collapseToSidebar' })}
      class="px-3 py-1.5 text-xs font-medium vsc-btn-primary cursor-pointer"
    >
      {i18n.t('footer.collapse')}
    </button>
  </div>
{:else}
  <div
    class="h-full w-full flex flex-col min-h-0 relative bg-vsc-sidebar"
    class:max-w-6xl={isWide}
    class:mx-auto={isWide}
    class:border-x={isWide}
    class:border-vsc-border={isWide}
  >
    <!-- 1. Global Search -->
    <div class="p-2 pb-1.5 shrink-0 relative">
      <div class="relative">
        <svg
          class="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-vsc-muted"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          viewBox="0 0 24 24"
        >
          <circle cx="11" cy="11" r="8" />
          <path d="M21 21l-4.35-4.35" />
        </svg>
        <input
          bind:this={searchInputEl}
          type="text"
          data-global-search="true"
          value={searchQuery}
          onfocus={() => (searchFocused = true)}
          onblur={() => window.setTimeout(() => (searchFocused = false), 150)}
          oninput={(e) => {
            searchQuery = (e.currentTarget as HTMLInputElement).value;
            searchFocused = true;
          }}
          placeholder={i18n.t('search.placeholder')}
          class="w-full pl-8 pr-7 py-1.5 text-xs vsc-input"
          autocomplete="off"
        />
        {#if searchQuery}
          <button
            type="button"
            onclick={() => (searchQuery = '')}
            class="absolute right-2 top-1/2 -translate-y-1/2 text-xs opacity-60 hover:opacity-100 cursor-pointer"
          >
            ✕
          </button>
        {/if}
      </div>

      {#if searchFocused && searchQuery.trim()}
        <div
          class="absolute left-2 right-2 top-[40px] z-40 rounded-md shadow-xl border border-vsc-widget-border bg-vsc-widget max-h-64 overflow-y-auto py-1"
        >
          {#if searchResults.tools.length > 0}
            <div class="px-2.5 py-1 text-[10px] font-semibold uppercase text-vsc-muted">
              {i18n.t('search.tools')}
            </div>
            {#each searchResults.tools as m (m.id)}
              <button
                type="button"
                onmousedown={(e) => {
                  e.preventDefault();
                  selectSearchTool(m.id, m.mvp);
                }}
                class="w-full px-3 py-1.5 text-left text-xs flex items-center justify-between gap-2 hover:bg-vsc-hover cursor-pointer"
              >
                <div class="truncate">
                  <span class="font-medium text-vsc-fg">{m.name}</span>
                  <span class="ml-1.5 text-[10px] text-vsc-muted">{m.cat}</span>
                </div>
                <span class="text-[10px] shrink-0" class:text-vsc-accent={m.mvp} class:text-vsc-muted={!m.mvp}>
                  {m.mvp ? i18n.t('search.open') : i18n.t('common.planned')}
                </span>
              </button>
            {/each}
          {/if}

          {#if searchResults.settings.length > 0}
            <div class="px-2.5 py-1 text-[10px] font-semibold uppercase border-t border-vsc-border mt-1 pt-1.5 text-vsc-muted">
              ⚙ {i18n.t('search.settings')}
            </div>
            {#each searchResults.settings as s (s.elId)}
              <button
                type="button"
                onmousedown={(e) => {
                  e.preventDefault();
                  selectSearchSetting(s.elId);
                }}
                class="w-full px-3 py-1.5 text-left text-xs flex items-center justify-between gap-2 hover:bg-vsc-hover cursor-pointer"
              >
                <div class="truncate">
                  <span class="font-medium text-vsc-fg">{i18n.t(s.nameKey)}</span>
                  <div class="font-mono text-[10px] opacity-65 truncate">{s.key}</div>
                </div>
                <span class="text-[10px] shrink-0 text-vsc-accent">{i18n.t('search.locate')}</span>
              </button>
            {/each}
          {/if}

          {#if searchResults.tools.length === 0 && searchResults.settings.length === 0}
            <div class="px-3 py-2 text-xs text-vsc-muted">
              {i18n.t('search.empty', { q: searchQuery.trim() })}
            </div>
          {/if}
        </div>
      {/if}
    </div>

    <!-- 2. Quick Navigation Bar -->
    <nav
      bind:this={navEl}
      class="px-2 pb-2 flex items-center gap-1 border-b border-vsc-border shrink-0 overflow-x-auto no-scrollbar"
    >
      <button
        type="button"
        onclick={() => (drawerOpen = true)}
        class="px-2 py-1 rounded text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 vsc-btn-sec"
      >
        ☰ <span>{i18n.t('nav.all')}</span>
      </button>

      {#each NAV_TABS as tab (tab.id)}
        <button
          type="button"
          data-tool-tab={tab.id}
          onclick={() => switchTool(tab.id)}
          class="px-2 py-1 rounded text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          class:bg-vsc-accent={draft.activeTool === tab.id}
          class:text-vsc-accent-fg={draft.activeTool === tab.id}
          class:text-vsc-muted={draft.activeTool !== tab.id}
        >
          {i18n.t(tab.labelKey)}
        </button>
      {/each}
    </nav>

    <!-- 3. Smart Detect Banner -->
    {#if smartBanner}
      <div class="mx-2 mt-2 px-2.5 py-1.5 rounded-md flex items-center justify-between gap-2 text-xs shrink-0 bg-vsc-hover border border-vsc-focus">
        <div class="flex items-center gap-1.5 min-w-0">
          <span class="shrink-0">⚡</span>
          <span class="truncate">
            {i18n.t(smartBanner.source === 'selection' ? 'smart.srcSelection' : 'smart.srcClipboard')}
            {i18n.t(
              smartBanner.kind === 'timestamp'
                ? 'smart.detectedTs'
                : smartBanner.kind === 'uuid'
                  ? 'smart.detectedUuid'
                  : smartBanner.kind === 'jwt'
                    ? 'smart.detectedJwt'
                    : 'smart.detectedCron'
            )}
            <code class="font-mono opacity-90 ml-1">{smartBanner.value}</code>
          </span>
        </div>
        <div class="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onclick={() => smartBanner && applySmartPayload(smartBanner)}
            class="px-2 py-0.5 rounded text-[11px] font-medium vsc-btn-primary cursor-pointer whitespace-nowrap"
          >
            {i18n.t('smart.apply')}
          </button>
          <button
            type="button"
            onclick={() => {
              if (smartBanner) {
                postToExtension({ type: 'dismissSmartDetect', value: smartBanner.value });
              }
              smartBanner = null;
            }}
            class="px-1 opacity-70 hover:opacity-100 cursor-pointer"
          >
            ✕
          </button>
        </div>
      </div>
    {/if}

    <!-- 4. Lazy-Loaded Tool Workspace -->
    <main
      class="flex-1 overflow-y-auto p-2 min-h-0"
      class:flex={isWide && draft.activeTool === 'json' && (draft.json?.tab ?? 'format') === 'format'}
      class:flex-col={isWide && draft.activeTool === 'json' && (draft.json?.tab ?? 'format') === 'format'}
    >
      {#if !i18n.ready || loadingTool || !loadedTool || loadedTool.id !== draft.activeTool}
        <div class="p-4 text-xs text-vsc-muted">{i18n.t('common.loading')}</div>
      {:else}
        {@const ToolComp = loadedTool.component}
        {#if draft.activeTool === 'timestamp'}
          <ToolComp
            {settings}
            {isWide}
            {drawerOpen}
            draft={draft.timestamp!}
            onDraftChange={(next: NonNullable<PanelDraftState['timestamp']>) =>
              persistDraft({ ...draft, timestamp: next })}
            onCopy={handleCopy}
            onInsert={handleInsert}
          />
        {:else if draft.activeTool === 'timezone'}
          <ToolComp
            {settings}
            {isWide}
            draft={draft.timezone!}
            onDraftChange={(next: NonNullable<PanelDraftState['timezone']>) =>
              persistDraft({ ...draft, timezone: next })}
            onUpdateSetting={handleUpdateSetting}
            onCopy={handleCopy}
            onInsert={handleInsert}
          />
        {:else if draft.activeTool === 'uuid'}
          <ToolComp
            {isWide}
            draft={draft.uuid!}
            onDraftChange={(next: NonNullable<PanelDraftState['uuid']>) =>
              persistDraft({ ...draft, uuid: next })}
            onCopy={handleCopy}
            onInsert={handleInsert}
            onInsertBatch={handleInsertBatch}
          />
        {:else if draft.activeTool === 'password'}
          <ToolComp
            {settings}
            {isWide}
            draft={draft.password!}
            onDraftChange={(next: NonNullable<PanelDraftState['password']>) =>
              persistDraft({ ...draft, password: next })}
            onUpdateSetting={handleUpdateSetting}
            onCopy={handleCopy}
            onInsert={handleInsert}
          />
        {:else if draft.activeTool === 'qrcode'}
          <ToolComp
            {isWide}
            showCopyToast={settings.ui.showCopyToast}
            draft={draft.qrcode!}
            onDraftChange={(next: NonNullable<PanelDraftState['qrcode']>) =>
              persistDraft({ ...draft, qrcode: next })}
            onCopy={handleCopy}
            onInsert={handleInsert}
            onToast={showLocalToast}
            onSaveFile={(payload: {
              defaultFileName: string;
              contentBase64: string;
              filterName: string;
              extensions: string[];
            }) => postToExtension({ type: 'saveFile', ...payload })}
            onRequestSelection={() => postToExtension({ type: 'requestSelectionForQr' })}
            onOpenExternalUrl={(url: string) => postToExtension({ type: 'openExternalUrl', url })}
            onJumpToTool={(kind: 'timestamp' | 'uuid' | 'json' | 'url', value: string) => {
              if (kind === 'json') {
                handlePanelAction({ type: 'openJson', value, op: 'prettify' });
              } else if (kind === 'url') {
                handlePanelAction({ type: 'openUrl', value, tab: 'parse' });
              } else {
                applySmartPayload({ kind, value, source: 'selection' });
              }
            }}
          />
        {:else if draft.activeTool === 'json'}
          <ToolComp
            {isWide}
            draft={draft.json!}
            onDraftChange={(next: NonNullable<PanelDraftState['json']>) =>
              persistDraft({ ...draft, json: next })}
            onCopy={handleCopy}
            onInsert={handleInsert}
            onToast={showLocalToast}
            onRequestEditorContent={(target: 'format' | 'diffA') => {
              postToExtension({ type: 'requestEditorContentForJson', target });
            }}
          />
        {:else if draft.activeTool === 'base64'}
          <ToolComp
            {isWide}
            draft={draft.base64!}
            onDraftChange={(next: NonNullable<PanelDraftState['base64']>) =>
              persistDraft({ ...draft, base64: next })}
            onCopy={handleCopy}
            onInsert={handleInsert}
            onToast={showLocalToast}
          />
        {:else if draft.activeTool === 'url-enc'}
          <ToolComp
            {isWide}
            yearRange={settings.hover.timestampYearRange}
            externalOpenSeq={urlExternalOpenSeq}
            draft={draft.urlEnc!}
            onDraftChange={(next: NonNullable<PanelDraftState['urlEnc']>) =>
              persistDraft({ ...draft, urlEnc: next })}
            onCopy={handleCopy}
            onInsert={handleInsert}
            onToast={showLocalToast}
            onRequestEditorContent={(tab: UrlToolTab) => {
              pendingEditorLoadKind = 'url';
              postToExtension({ type: 'requestEditorContentForUrl', tab });
            }}
            onJumpToTool={(kind: 'timestamp' | 'uuid' | 'json' | 'qrcode', value: string) => {
              if (kind === 'json') {
                handlePanelAction({ type: 'openJson', value, op: 'prettify' });
              } else if (kind === 'qrcode') {
                handlePanelAction({ type: 'openQrGenerate', value });
              } else {
                applySmartPayload({ kind, value, source: 'selection' });
              }
            }}
          />
        {:else if draft.activeTool === 'unicode'}
          <ToolComp
            {isWide}
            draft={draft.unicode!}
            onDraftChange={(next: NonNullable<PanelDraftState['unicode']>) =>
              persistDraft({ ...draft, unicode: next })}
            onCopy={handleCopy}
            onInsert={handleInsert}
            onToast={showLocalToast}
          />
        {:else if draft.activeTool === 'md5'}
          <ToolComp
            mode="md5"
            {isWide}
            draft={draft.md5!}
            onDraftChange={(next: NonNullable<PanelDraftState['md5']>) =>
              persistDraft({ ...draft, md5: next })}
            onCopy={handleCopy}
            onInsert={handleInsert}
          />
        {:else if draft.activeTool === 'sha'}
          <ToolComp
            mode="sha"
            {isWide}
            draft={draft.sha!}
            onDraftChange={(next: NonNullable<PanelDraftState['sha']>) =>
              persistDraft({ ...draft, sha: next })}
            onCopy={handleCopy}
            onInsert={handleInsert}
          />
        {:else if draft.activeTool === 'jwt'}
          <ToolComp
            {settings}
            {isWide}
            {hostInitialized}
            externalOpenSeq={jwtExternalOpenSeq}
            draft={draft.jwt!}
            onDraftChange={(next: NonNullable<PanelDraftState['jwt']>) =>
              persistDraft({ ...draft, jwt: next })}
            onCopy={handleCopy}
            onInsert={handleInsert}
            onToast={showLocalToast}
            onRequestEditorContent={() => {
              pendingEditorLoadKind = 'jwt';
              postToExtension({ type: 'requestEditorContentForJwt' });
            }}
            onJumpToTool={(kind: 'timestamp' | 'uuid' | 'json', value: string) => {
              if (kind === 'json') {
                handlePanelAction({ type: 'openJson', value, op: 'prettify' });
              } else {
                applySmartPayload({ kind, value, source: 'selection' });
              }
            }}
          />
        {:else if draft.activeTool === 'crontab'}
          <ToolComp
            {settings}
            {isWide}
            draft={draft.crontab!}
            onDraftChange={(next: NonNullable<PanelDraftState['crontab']>) =>
              persistDraft({ ...draft, crontab: next })}
            onCopy={handleCopy}
            onInsert={handleInsert}
            onRequestEditorContent={() => {
              pendingEditorLoadKind = 'crontab';
              postToExtension({ type: 'requestEditorContentForCrontab' });
            }}
            onJumpToTimestamp={(epochSec: string) =>
              applySmartPayload({ kind: 'timestamp', value: epochSec, source: 'selection' })}
          />
        {:else if draft.activeTool === 'radix'}
          <ToolComp
            {isWide}
            draft={draft.radix!}
            onDraftChange={(next: NonNullable<PanelDraftState['radix']>) =>
              persistDraft({ ...draft, radix: next })}
            onCopy={handleCopy}
            onInsert={handleInsert}
          />
        {:else if draft.activeTool === 'settings'}
          <ToolComp
            {settings}
            highlightId={highlightSettingId}
            onUpdateSetting={handleUpdateSetting}
            onResetSettings={() => postToExtension({ type: 'resetSettings' })}
            onOpenSettingsJson={() => postToExtension({ type: 'openSettingsJson' })}
            onCopy={handleCopy}
          />
        {/if}
      {/if}
    </main>

    <!-- 5. All Tools Directory Drawer (Available Tools Only) -->
    {#if drawerOpen}
      <div class="absolute inset-0 z-30 flex flex-col bg-vsc-sidebar">
        <div class="p-2.5 flex items-center justify-between border-b border-vsc-border shrink-0 gap-2">
          <div class="flex items-center gap-1.5 min-w-0">
            <span class="text-xs font-semibold truncate text-vsc-fg">
              {i18n.t('drawer.title')}
            </span>
            <span class="text-[10px] px-1.5 py-0.5 rounded shrink-0 bg-vsc-badge-bg text-vsc-badge-fg">
              {VISIBLE_TOOL_CATEGORIES.length} · {VISIBLE_TOOL_COUNT}
            </span>
          </div>
          <button
            type="button"
            onclick={() => (drawerOpen = false)}
            class="px-2 py-0.5 text-xs rounded vsc-btn-sec cursor-pointer shrink-0"
          >
            {i18n.t('common.back')}
          </button>
        </div>

        <div class="flex-1 overflow-y-auto p-2.5 space-y-3">
          {#each VISIBLE_TOOL_CATEGORIES as cat (cat.key)}
            <div class="space-y-1.5">
              <div class="text-[11px] font-semibold uppercase tracking-wider flex items-center gap-2 text-vsc-muted">
                <span>{i18n.t(cat.key)}</span>
                <span class="flex-1 h-px bg-vsc-border"></span>
              </div>
              <div class="grid gap-1.5" class:grid-cols-3={isWide} class:grid-cols-2={!isWide}>
                {#each cat.items as item (item.id)}
                  <button
                    type="button"
                    onclick={() => selectSearchTool(item.id, item.mvp)}
                    class="text-left px-2 py-1.5 rounded border text-xs flex items-center justify-between gap-1 transition-colors cursor-pointer bg-vsc-editor text-vsc-fg"
                    class:border-vsc-focus={item.mvp}
                    class:border-vsc-border={!item.mvp}
                    class:opacity-70={!item.mvp}
                  >
                    <span class="truncate font-medium">{i18n.t(`tool.${item.id}`)}</span>
                    <span
                      class="text-[9px] px-1 py-0.5 rounded shrink-0"
                      class:bg-vsc-accent={item.mvp}
                      class:text-vsc-accent-fg={item.mvp}
                      class:bg-vsc-btn-sec={!item.mvp}
                      class:text-vsc-muted={!item.mvp}
                    >
                      {item.mvp ? i18n.t('common.available') : i18n.t('common.planned')}
                    </span>
                  </button>
                {/each}
              </div>
            </div>
          {/each}
        </div>
      </div>
    {/if}

    <!-- Local Non-Copy Toast -->
    {#if localToast}
      <div class="fixed bottom-10 right-3 z-50 px-2.5 py-1.5 rounded shadow-xl border border-vsc-widget-border bg-vsc-widget text-vsc-fg text-xs max-w-xs truncate">
        ℹ {localToast}
      </div>
    {/if}

    <!-- 6. Footer -->
    <footer class="h-8 px-2.5 flex items-center justify-between border-t border-vsc-border text-[11px] shrink-0 gap-2 bg-vsc-sidebar">
      <div class="flex items-center gap-1.5 min-w-0 text-vsc-muted">
        <span class="w-2 h-2 rounded-full bg-vsc-success shrink-0"></span>
        <span class="truncate">{i18n.t('footer.offline')}</span>
        {#if extensionVersion}
          <span class="font-mono text-[10px] opacity-75 shrink-0">· v{extensionVersion}</span>
        {/if}
      </div>

      <div class="flex items-center gap-1 shrink-0">
        {#if isWide}
          <button
            type="button"
            onclick={handleCollapseToSidebar}
            class="flex items-center gap-1 px-2 py-0.5 rounded cursor-pointer vsc-btn-sec whitespace-nowrap shrink-0"
          >
            {i18n.t('footer.collapse')}
          </button>
        {:else}
          <button
            type="button"
            onclick={handleExpandToWide}
            class="flex items-center gap-1 px-2 py-0.5 rounded cursor-pointer vsc-btn-sec whitespace-nowrap shrink-0"
          >
            {i18n.t('footer.expand')}
          </button>
        {/if}
        <button
          type="button"
          onclick={() => switchTool('settings')}
          class="inline-flex items-center justify-center px-1.5 py-0.5 rounded text-base leading-none font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          class:bg-vsc-accent={draft.activeTool === 'settings'}
          class:text-vsc-accent-fg={draft.activeTool === 'settings'}
          class:text-vsc-muted={draft.activeTool !== 'settings'}
          title={i18n.t('nav.settings')}
        >
          ⚙
        </button>
      </div>
    </footer>
  </div>
{/if}
