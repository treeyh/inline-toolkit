<script lang="ts">
  import type { JwtToolTab, PanelDraftState } from '@shared/protocol';
  import type { InlineToolkitSettings } from '@shared/settings';
  import {
    buildDemoJwtToken,
    extractJwtClaims,
    findMillisecondJwtClaims,
    formatRelativeShort,
    getJwtSecretBytes,
    isJwtHmacAlgorithm,
    isVerifiedByDemoJwtSecret,
    JWT_DEMO_SECRET,
    JWT_HMAC_ALGORITHMS,
    parseJwtToken,
    resolveJwtInitialMount,
    signJwtHmac,
    toValidJwtDate,
    verifyJwtSignature,
    type JwtHmacAlgorithm,
  } from '@shared/tools/jwt';
  import { formatDateWithPattern, getSystemTimezone } from '@shared/tools/timezone';
  import { i18n } from '../lib/i18n.svelte';

  type JwtDraft = NonNullable<PanelDraftState['jwt']>;

  interface Props {
    settings: InlineToolkitSettings;
    isWide: boolean;
    hostInitialized?: boolean;
    externalOpenSeq?: number;
    draft: JwtDraft;
    onDraftChange: (next: JwtDraft) => void;
    onCopy: (text: string) => void;
    onInsert: (text: string) => void;
    onToast: (msg: string) => void;
    onRequestEditorContent: () => void;
    onJumpToTool: (kind: 'timestamp' | 'uuid' | 'json', value: string) => void;
  }

  let {
    settings,
    isWide,
    hostInitialized = true,
    externalOpenSeq = 0,
    draft,
    onDraftChange,
    onCopy,
    onInsert,
    onToast,
    onRequestEditorContent,
    onJumpToTool,
  }: Props = $props();

  // Memory-only secrets: NEVER written to draft, globalState, or webview.setState
  let verifySecret = $state('');
  let signSecret = $state(JWT_DEMO_SECRET);
  let showVerifySecret = $state(false);
  let showSignSecret = $state(false);
  let demoIdx = $state(0);
  let nowMs = $state(Date.now());
  let verifySecretIsAutoDemo = false;
  let initialized = false;
  let lastExternalOpenSeq = 0;

  $effect(() => {
    const timer = window.setInterval(() => {
      nowMs = Date.now();
    }, 15_000);
    return () => window.clearInterval(timer);
  });

  // Wait for Extension Host init before seeding demo token/secret so a disk-stripped empty input
  // never races with or overwrites a live JWT restored from session RAM. Also respect user Clear.
  $effect(() => {
    const seq = externalOpenSeq;
    if (!initialized) {
      const action = resolveJwtInitialMount({
        hostInitialized,
        externalOpenSeq: seq,
        currentInput: draft.input,
        demoDismissed: draft.demoDismissed,
      });
      if (action === 'wait') {
        return;
      }
      initialized = true;
      lastExternalOpenSeq = seq;
      if (action === 'seedDemo') {
        const tok = buildDemoJwtToken(0);
        verifySecret = JWT_DEMO_SECRET;
        verifySecretIsAutoDemo = true;
        updateDraft({ input: tok, demoDismissed: false });
      } else if (action === 'useDemoSecret') {
        verifySecret = JWT_DEMO_SECRET;
        verifySecretIsAutoDemo = true;
      } else {
        verifySecret = '';
        verifySecretIsAutoDemo = false;
      }
      return;
    }
    if (seq !== lastExternalOpenSeq) {
      lastExternalOpenSeq = seq;
      verifySecret = '';
      verifySecretIsAutoDemo = false;
      showVerifySecret = false;
    }
  });

  // Invariant: never keep an auto-filled demo secret attached after draft.input changes to a non-demo token
  $effect(() => {
    if (verifySecretIsAutoDemo && !isVerifiedByDemoJwtSecret(draft.input)) {
      verifySecret = '';
      verifySecretIsAutoDemo = false;
    }
  });

  function updateDraft(patch: Partial<JwtDraft>): void {
    onDraftChange({ ...draft, ...patch });
  }

  function setTab(tab: JwtToolTab): void {
    updateDraft({ tab });
  }

  const localTz = $derived(getSystemTimezone());
  const parsed = $derived(parseJwtToken(draft.input));

  const headerAlg = $derived.by(() => {
    if (!parsed.ok) return '--';
    const raw = typeof parsed.header.alg === 'string' ? parsed.header.alg.trim() : '';
    return raw || 'none';
  });
  const headerPretty = $derived(parsed.ok ? JSON.stringify(parsed.header, null, 2) : '');
  const payloadPretty = $derived(parsed.ok ? JSON.stringify(parsed.payload, null, 2) : '');

  const expBadge = $derived.by(() => {
    if (!parsed.ok) return null;
    const nbfDate = toValidJwtDate(parsed.payload.nbf);
    if (nbfDate && nbfDate.getTime() > nowMs) {
      return {
        kind: 'nbf' as const,
        text: i18n.t('jwt.expNotBefore', {
          rel: formatRelativeShort(nbfDate, i18n.locale, nowMs),
        }),
      };
    }
    const expDate = toValidJwtDate(parsed.payload.exp);
    if (expDate) {
      const expired = expDate.getTime() <= nowMs;
      return {
        kind: expired ? ('expired' as const) : ('valid' as const),
        text: i18n.t(expired ? 'jwt.expExpired' : 'jwt.expValid', {
          rel: formatRelativeShort(expDate, i18n.locale, nowMs),
        }),
      };
    }
    return null;
  });

  const securityWarnings = $derived.by(() => {
    if (!parsed.ok) return [];
    const list: string[] = [];
    if (headerAlg.toLowerCase() === 'none') {
      list.push(i18n.t('jwt.warnAlgNone'));
    }
    if (parsed.payload.exp === undefined || parsed.payload.exp === null) {
      list.push(i18n.t('jwt.warnNoExp'));
    }
    const msClaims = findMillisecondJwtClaims(parsed.payload);
    if (msClaims.length > 0) {
      list.push(i18n.t('jwt.warnMsClaim', { claims: msClaims.join(', ') }));
    }
    return list;
  });

  const verifyResult = $derived(
    parsed.ok ? verifyJwtSignature(parsed, verifySecret, draft.verifySecretB64) : null
  );

  const claims = $derived.by(() => {
    if (!parsed.ok) return [];
    return extractJwtClaims(parsed.payload).map((item) => ({
      ...item,
      label: i18n.t(item.labelKey),
      detail: item.date
        ? `${formatDateWithPattern(item.date, localTz, settings.time.defaultFormat)} (${formatRelativeShort(item.date, i18n.locale, nowMs)})`
        : item.rawStr,
    }));
  });

  // Sign / Build derived evaluation
  const signEvaluation = $derived.by(() => {
    let hdrObj: Record<string, unknown>;
    let payObj: Record<string, unknown>;
    try {
      const h: unknown = JSON.parse(draft.signHeader);
      const p: unknown = JSON.parse(draft.signPayload);
      if (!h || typeof h !== 'object' || Array.isArray(h)) throw new Error('bad header');
      if (!p || typeof p !== 'object' || Array.isArray(p)) throw new Error('bad payload');
      hdrObj = h as Record<string, unknown>;
      payObj = p as Record<string, unknown>;
    } catch {
      return {
        ok: false as const,
        activeAlg: draft.signAlg as JwtHmacAlgorithm | null,
        error: i18n.t('jwt.signErrJson'),
        token: '',
        parts: null as [string, string, string] | null,
      };
    }

    let alg: JwtHmacAlgorithm = draft.signAlg;
    if (
      hdrObj.alg !== undefined &&
      hdrObj.alg !== null &&
      String(hdrObj.alg).trim() !== ''
    ) {
      const algUpper = String(hdrObj.alg).toUpperCase();
      if (!isJwtHmacAlgorithm(algUpper)) {
        return {
          ok: false as const,
          activeAlg: null,
          error: i18n.t('jwt.signErrAlg', { alg: String(hdrObj.alg) }),
          token: '',
          parts: null,
        };
      }
      alg = algUpper;
    }

    if (!signSecret) {
      return {
        ok: false as const,
        activeAlg: alg,
        error: i18n.t('jwt.signErrSecret'),
        token: '',
        parts: null,
      };
    }

    if (draft.signSecretB64) {
      try {
        getJwtSecretBytes(signSecret, true);
      } catch {
        return {
          ok: false as const,
          activeAlg: alg,
          error: i18n.t('jwt.errB64'),
          token: '',
          parts: null,
        };
      }
    }

    try {
      const token = signJwtHmac({ ...hdrObj, alg }, payObj, alg, signSecret, draft.signSecretB64);
      const [h64, p64, s64] = token.split('.') as [string, string, string];
      return {
        ok: true as const,
        activeAlg: alg,
        error: '',
        token,
        parts: [h64, p64, s64] as [string, string, string],
      };
    } catch {
      return {
        ok: false as const,
        activeAlg: alg,
        error: i18n.t('jwt.signErrSecret'),
        token: '',
        parts: null,
      };
    }
  });

  function handleTokenInput(nextVal: string): void {
    if (verifySecretIsAutoDemo && !isVerifiedByDemoJwtSecret(nextVal)) {
      verifySecret = '';
      verifySecretIsAutoDemo = false;
    }
    updateDraft({ input: nextVal, demoDismissed: !nextVal.trim() });
  }

  function handleCycleDemo(): void {
    demoIdx = (demoIdx + 1) % 3;
    const tok = buildDemoJwtToken(demoIdx);
    const usesDemoSecret = isVerifiedByDemoJwtSecret(tok);
    verifySecret = usesDemoSecret ? JWT_DEMO_SECRET : '';
    verifySecretIsAutoDemo = usesDemoSecret;
    updateDraft({ input: tok, verifySecretB64: false, demoDismissed: false });
  }

  function handleSendToSign(): void {
    if (!parsed.ok) {
      setTab('sign');
      return;
    }
    const rawAlg = String(parsed.header.alg ?? '').trim().toUpperCase();
    const alg: JwtHmacAlgorithm = isJwtHmacAlgorithm(rawAlg) ? rawAlg : 'HS256';
    if (verifySecret) {
      signSecret = verifySecret;
    } else {
      signSecret = '';
    }
    updateDraft({
      tab: 'sign',
      signAlg: alg,
      signHeader: JSON.stringify({ ...parsed.header, alg }, null, 2),
      signPayload: JSON.stringify(parsed.payload, null, 2),
      signSecretB64: verifySecret ? draft.verifySecretB64 : false,
    });
  }

  function handleSignHeaderInput(nextHeader: string): void {
    let nextAlg: JwtHmacAlgorithm | undefined;
    try {
      const obj: unknown = JSON.parse(nextHeader);
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        const raw = (obj as Record<string, unknown>).alg;
        if (typeof raw === 'string') {
          const up = raw.trim().toUpperCase();
          if (isJwtHmacAlgorithm(up)) {
            nextAlg = up;
          }
        }
      }
    } catch {
      // keep existing signAlg while JSON is incomplete
    }
    updateDraft(
      nextAlg ? { signHeader: nextHeader, signAlg: nextAlg } : { signHeader: nextHeader }
    );
  }

  function handleSelectSignAlg(alg: JwtHmacAlgorithm): void {
    let nextHeader = draft.signHeader;
    try {
      const obj: unknown = JSON.parse(draft.signHeader);
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        nextHeader = JSON.stringify({ ...(obj as Record<string, unknown>), alg }, null, 2);
      }
    } catch {
      // Keep user's unparsed JSON text
    }
    updateDraft({ signAlg: alg, signHeader: nextHeader });
  }

  function handleApplyExpPreset(deltaSec: number, label: string): void {
    try {
      const obj: unknown = JSON.parse(draft.signPayload || '{}');
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return;
      const nowSec = Math.floor(Date.now() / 1000);
      const nextPayload = JSON.stringify(
        {
          ...(obj as Record<string, unknown>),
          iat: nowSec,
          exp: nowSec + deltaSec,
        },
        null,
        2
      );
      updateDraft({ signPayload: nextPayload });
      onToast(i18n.t('jwt.toastExpSet', { delta: label }));
    } catch {
      // Ignore if payload JSON is currently invalid
    }
  }

  function handleVerifyInParse(): void {
    if (!signEvaluation.ok) return;
    verifySecret = signSecret;
    verifySecretIsAutoDemo = false;
    updateDraft({
      tab: 'parse',
      input: signEvaluation.token,
      verifySecretB64: draft.signSecretB64,
      demoDismissed: false,
    });
  }

  const EXP_PRESETS: ReadonlyArray<{ delta: number; label: string }> = [
    { delta: 900, label: '+15m' },
    { delta: 3600, label: '+1h' },
    { delta: 86_400, label: '+24h' },
    { delta: 604_800, label: '+7d' },
  ];
</script>

<div class="space-y-2.5">
  <!-- Mode Switcher -->
  <div class="grid grid-cols-2 p-0.5 rounded-md border border-vsc-border bg-vsc-editor">
    <button
      type="button"
      onclick={() => setTab('parse')}
      class="py-1 text-xs font-medium rounded cursor-pointer transition-colors truncate px-1.5"
      class:bg-vsc-accent={draft.tab === 'parse'}
      class:text-vsc-accent-fg={draft.tab === 'parse'}
      class:text-vsc-muted={draft.tab !== 'parse'}
    >
      {i18n.t('jwt.tabParse')}
    </button>
    <button
      type="button"
      onclick={() => setTab('sign')}
      class="py-1 text-xs font-medium rounded cursor-pointer transition-colors truncate px-1.5"
      class:bg-vsc-accent={draft.tab === 'sign'}
      class:text-vsc-accent-fg={draft.tab === 'sign'}
      class:text-vsc-muted={draft.tab !== 'sign'}
    >
      {i18n.t('jwt.tabSign')}
    </button>
  </div>

  {#if draft.tab === 'parse'}
    <!-- ===== Mode 1: Parse / Verify ===== -->
    <div class="grid gap-2.5" class:grid-cols-2={isWide} class:grid-cols-1={!isWide}>
      <!-- Left Column -->
      <div class="space-y-2.5 min-w-0">
        <div class="vsc-card p-2.5 space-y-2">
          <div class="flex items-center justify-between gap-1.5 flex-wrap">
            <span class="text-xs font-medium text-vsc-fg truncate">{i18n.t('jwt.inputLabel')}</span>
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
                onclick={handleCycleDemo}
                class="text-[11px] px-1.5 py-0.5 rounded vsc-btn-sec cursor-pointer whitespace-nowrap"
              >
                {i18n.t('common.demo')}
              </button>
              <button
                type="button"
                onclick={() => handleTokenInput('')}
                class="text-[11px] px-1.5 py-0.5 rounded vsc-btn-sec cursor-pointer whitespace-nowrap"
              >
                {i18n.t('common.clear')}
              </button>
            </div>
          </div>

          <textarea
            rows="4"
            value={draft.input}
            oninput={(e) => handleTokenInput((e.currentTarget as HTMLTextAreaElement).value)}
            placeholder={i18n.t('jwt.inputPlaceholder')}
            class="w-full px-2.5 py-1.5 text-xs font-mono vsc-input resize-y leading-relaxed break-all"
          ></textarea>

          <div class="flex items-center justify-between gap-2 text-[11px] flex-wrap">
            {#if parsed.empty}
              <span class="font-medium text-vsc-muted truncate">{i18n.t('jwt.statusEmpty')}</span>
            {:else if !parsed.ok}
              <span class="font-medium text-vsc-danger truncate">{i18n.t('jwt.statusInvalid')}</span>
            {:else}
              <span class="font-medium text-vsc-success truncate">
                {i18n.t('jwt.statusValid', { alg: headerAlg })}
              </span>
            {/if}

            {#if expBadge}
              <span
                class="text-[10px] font-mono px-1.5 py-0.5 rounded shrink-0"
                class:vsc-badge-success={expBadge.kind === 'valid'}
                class:vsc-badge-danger={expBadge.kind === 'expired'}
                class:vsc-badge-warn={expBadge.kind === 'nbf'}
              >
                {expBadge.text}
              </span>
            {/if}
          </div>

          {#if parsed.bearerStripped}
            <div class="text-[10px] px-2 py-1 rounded border border-vsc-focus bg-vsc-hover text-vsc-fg">
              {i18n.t('jwt.bearerStripped')}
            </div>
          {/if}

          {#if parsed.ok}
            <div class="p-2 rounded border border-vsc-border bg-vsc-sidebar text-[10px] font-mono break-all leading-relaxed select-all">
              <span style="color: var(--color-jwt-hdr);">{parsed.rawHeader}</span><span class="text-vsc-muted">.</span><span style="color: var(--color-jwt-pay);">{parsed.rawPayload}</span><span class="text-vsc-muted">.</span><span style="color: var(--color-jwt-sig);">{parsed.rawSignature}</span>
            </div>
          {/if}

          {#if securityWarnings.length > 0}
            <div class="space-y-1">
              {#each securityWarnings as msg (msg)}
                <div class="px-2 py-1 rounded vsc-banner-warn text-[11px]">
                  {msg}
                </div>
              {/each}
            </div>
          {/if}
        </div>

        <!-- Offline Verify Card -->
        <div class="vsc-card p-2.5 space-y-2 text-xs">
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <span class="font-medium text-vsc-fg truncate">{i18n.t('jwt.verifyTitle')}</span>
            <span class="text-[10px] shrink-0 text-vsc-muted">{i18n.t('jwt.memOnly')}</span>
          </div>

          <div class="flex items-center gap-1.5">
            <input
              type={showVerifySecret ? 'text' : 'password'}
              value={verifySecret}
              oninput={(e) => {
                verifySecret = (e.currentTarget as HTMLInputElement).value;
                verifySecretIsAutoDemo = false;
              }}
              placeholder={i18n.t('jwt.secretPlaceholder')}
              class="flex-1 min-w-0 px-2 py-1 text-xs font-mono vsc-input"
              autocomplete="off"
            />
            <button
              type="button"
              onclick={() => (showVerifySecret = !showVerifySecret)}
              class="px-2 py-1 text-xs vsc-btn-sec cursor-pointer shrink-0"
              title={i18n.t('jwt.toggleSecret')}
            >
              👁
            </button>
          </div>

          <div class="flex items-center justify-between gap-2 flex-wrap text-[11px]">
            <label class="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.verifySecretB64}
                onchange={(e) =>
                  updateDraft({ verifySecretB64: (e.currentTarget as HTMLInputElement).checked })}
              />
              <span>{i18n.t('jwt.secretB64')}</span>
            </label>

            {#if verifyResult}
              {#if verifyResult.status === 'valid'}
                <span class="font-medium text-vsc-success">
                  {i18n.t('jwt.verifyOk', { alg: verifyResult.alg })}
                </span>
              {:else if verifyResult.status === 'invalidB64'}
                <span class="font-medium text-vsc-danger">✕ {i18n.t('jwt.errB64')}</span>
              {:else if verifyResult.status === 'invalid'}
                <span class="font-medium text-vsc-danger">{i18n.t('jwt.verifyFail')}</span>
              {:else if verifyResult.status === 'missingSecret'}
                <span class="font-medium text-vsc-muted">{i18n.t('jwt.verifyEnterSecret')}</span>
              {:else if verifyResult.status === 'asymmetric'}
                <span class="font-medium text-vsc-accent">
                  {i18n.t('jwt.verifyAsymHint', { alg: verifyResult.alg })}
                </span>
              {:else}
                <span class="font-medium text-vsc-warn">{i18n.t('jwt.verifyAlgNone')}</span>
              {/if}
            {/if}
          </div>
        </div>
      </div>

      <!-- Right Column -->
      <div class="space-y-2.5 min-w-0">
        <!-- Header Card -->
        <div class="vsc-card p-2.5 space-y-1.5">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-1.5 min-w-0">
              <span class="w-2 h-2 rounded-full shrink-0" style="background-color: var(--color-jwt-hdr);"></span>
              <span class="text-xs font-medium text-vsc-fg truncate">{i18n.t('jwt.headerTitle')}</span>
              <span class="text-[10px] font-mono px-1.5 py-0.5 rounded shrink-0 bg-vsc-badge-bg text-vsc-badge-fg">
                {headerAlg}
              </span>
            </div>
            <div class="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onclick={() => parsed.ok && onJumpToTool('json', headerPretty)}
                disabled={!parsed.ok}
                class="text-[10px] px-1.5 py-0.5 rounded vsc-btn-sec cursor-pointer whitespace-nowrap disabled:opacity-40"
              >
                {i18n.t('urlp.jumpJson')}
              </button>
              <button
                type="button"
                onclick={() => parsed.ok && onCopy(headerPretty)}
                disabled={!parsed.ok}
                class="text-[10px] px-1.5 py-0.5 rounded vsc-btn-sec cursor-pointer disabled:opacity-40"
                title={i18n.t('common.copy')}
              >
                📋
              </button>
            </div>
          </div>
          <pre class="m-0 p-2 rounded text-[11px] font-mono overflow-x-auto max-h-36 select-all bg-vsc-sidebar text-vsc-fg">{headerPretty}</pre>
        </div>

        <!-- Payload Card -->
        <div class="vsc-card p-2.5 space-y-1.5">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-1.5 min-w-0">
              <span class="w-2 h-2 rounded-full shrink-0" style="background-color: var(--color-jwt-pay);"></span>
              <span class="text-xs font-medium text-vsc-fg truncate">{i18n.t('jwt.payloadTitle')}</span>
            </div>
            <div class="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onclick={() => parsed.ok && onJumpToTool('json', payloadPretty)}
                disabled={!parsed.ok}
                class="text-[10px] px-1.5 py-0.5 rounded vsc-btn-sec cursor-pointer whitespace-nowrap disabled:opacity-40"
              >
                {i18n.t('urlp.jumpJson')}
              </button>
              <button
                type="button"
                onclick={() => parsed.ok && onCopy(payloadPretty)}
                disabled={!parsed.ok}
                class="text-[10px] px-1.5 py-0.5 rounded vsc-btn-sec cursor-pointer disabled:opacity-40"
                title={i18n.t('common.copy')}
              >
                📋
              </button>
            </div>
          </div>
          <pre class="m-0 p-2 rounded text-[11px] font-mono overflow-x-auto max-h-44 select-all bg-vsc-sidebar text-vsc-fg">{payloadPretty}</pre>
        </div>

        <!-- Standard Claims Breakdown -->
        {#if claims.length > 0}
          <div class="vsc-card p-2.5 space-y-1.5">
            <div class="text-[11px] font-medium text-vsc-fg">{i18n.t('jwt.claimsTitle')}</div>
            <div class="space-y-1.5">
              {#each claims as row (row.key)}
                <div class="flex items-center justify-between gap-2 px-2 py-1 rounded border border-vsc-border bg-vsc-sidebar text-[11px]">
                  <div class="min-w-0">
                    <div class="text-[10px] text-vsc-muted">{row.label}</div>
                    <div class="font-mono truncate text-vsc-fg" title={row.detail}>{row.detail}</div>
                  </div>
                  <div class="flex items-center gap-1 shrink-0">
                    {#if row.jumpKind === 'timestamp'}
                      <button
                        type="button"
                        onclick={() => onJumpToTool('timestamp', row.rawStr)}
                        class="px-1.5 py-0.5 text-[10px] rounded vsc-btn-primary cursor-pointer whitespace-nowrap"
                      >
                        {i18n.t('urlp.jumpTs')}
                      </button>
                    {:else if row.jumpKind === 'uuid'}
                      <button
                        type="button"
                        onclick={() => onJumpToTool('uuid', row.rawStr)}
                        class="px-1.5 py-0.5 text-[10px] rounded vsc-btn-primary cursor-pointer whitespace-nowrap"
                      >
                        {i18n.t('urlp.jumpUuid')}
                      </button>
                    {/if}
                    <button
                      type="button"
                      onclick={() => onCopy(row.rawStr)}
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

        <!-- Bottom Action Bar -->
        <div class="vsc-card p-2 flex flex-wrap items-center justify-between gap-1.5">
          <button
            type="button"
            onclick={handleSendToSign}
            class="px-2 py-1 text-[11px] vsc-btn-sec cursor-pointer whitespace-nowrap"
          >
            {i18n.t('jwt.sendToSign')}
          </button>
          <div class="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onclick={() => {
                const v = parsed.ok ? parsed.token : draft.input.trim();
                if (v) onInsert(v);
              }}
              class="px-2 py-1 text-[11px] vsc-btn-sec cursor-pointer whitespace-nowrap"
              title={i18n.t('common.insert')}
            >
              ↵{#if isWide}<span class="ml-1">{i18n.t('common.insert')}</span>{/if}
            </button>
            <button
              type="button"
              onclick={() => {
                const v = parsed.ok ? parsed.token : draft.input.trim();
                if (v) onCopy(v);
              }}
              class="px-2 py-1 text-[11px] vsc-btn-primary cursor-pointer whitespace-nowrap"
              title={i18n.t('common.copy')}
            >
              📋<span class="ml-1">{i18n.t('common.copy')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  {:else}
    <!-- ===== Mode 2: Sign / Build ===== -->
    <div class="grid gap-2.5" class:grid-cols-2={isWide} class:grid-cols-1={!isWide}>
      <!-- Left Column -->
      <div class="space-y-2.5 min-w-0">
        <div class="vsc-card p-2.5 space-y-2 text-xs">
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <span class="text-vsc-muted">{i18n.t('jwt.signAlg')}</span>
            <div class="flex items-center gap-1">
              {#each JWT_HMAC_ALGORITHMS as alg (alg)}
                <button
                  type="button"
                  onclick={() => handleSelectSignAlg(alg)}
                  class="px-2 py-0.5 rounded text-[11px] font-mono cursor-pointer transition-colors"
                  class:bg-vsc-accent={signEvaluation.activeAlg === alg}
                  class:text-vsc-accent-fg={signEvaluation.activeAlg === alg}
                  class:vsc-btn-sec={signEvaluation.activeAlg !== alg}
                >
                  {alg}
                </button>
              {/each}
            </div>
          </div>

          <div class="space-y-1">
            <div class="text-[11px] font-medium text-vsc-fg">{i18n.t('jwt.headerTitle')}</div>
            <textarea
              rows="3"
              value={draft.signHeader}
              oninput={(e) =>
                handleSignHeaderInput((e.currentTarget as HTMLTextAreaElement).value)}
              class="w-full px-2 py-1 text-[11px] font-mono vsc-input resize-y"
            ></textarea>
          </div>

          <div class="space-y-1">
            <div class="flex items-center justify-between gap-1.5 flex-wrap">
              <span class="text-[11px] font-medium text-vsc-fg">{i18n.t('jwt.payloadTitle')}</span>
              <div class="flex items-center gap-1 flex-wrap">
                <span class="text-[10px] text-vsc-muted">{i18n.t('jwt.quickExp')}</span>
                {#each EXP_PRESETS as preset (preset.delta)}
                  <button
                    type="button"
                    onclick={() => handleApplyExpPreset(preset.delta, preset.label)}
                    class="px-1.5 py-0.5 text-[10px] font-mono rounded vsc-btn-sec cursor-pointer"
                  >
                    {preset.label}
                  </button>
                {/each}
              </div>
            </div>
            <textarea
              rows="6"
              value={draft.signPayload}
              oninput={(e) =>
                updateDraft({ signPayload: (e.currentTarget as HTMLTextAreaElement).value })}
              class="w-full px-2 py-1 text-[11px] font-mono vsc-input resize-y"
            ></textarea>
          </div>

          <div class="space-y-1.5 pt-1.5 border-t border-vsc-border">
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <span class="text-[11px] font-medium text-vsc-fg">{i18n.t('jwt.signSecret')}</span>
              <span class="text-[10px] text-vsc-muted">{i18n.t('jwt.memOnly')}</span>
            </div>
            <div class="flex items-center gap-1.5">
              <input
                type={showSignSecret ? 'text' : 'password'}
                value={signSecret}
                oninput={(e) => (signSecret = (e.currentTarget as HTMLInputElement).value)}
                placeholder={i18n.t('jwt.secretPlaceholder')}
                class="flex-1 min-w-0 px-2 py-1 text-xs font-mono vsc-input"
                autocomplete="off"
              />
              <button
                type="button"
                onclick={() => (showSignSecret = !showSignSecret)}
                class="px-2 py-1 text-xs vsc-btn-sec cursor-pointer shrink-0"
                title={i18n.t('jwt.toggleSecret')}
              >
                👁
              </button>
            </div>
            <label class="flex items-center gap-1.5 cursor-pointer text-[11px]">
              <input
                type="checkbox"
                checked={draft.signSecretB64}
                onchange={(e) =>
                  updateDraft({ signSecretB64: (e.currentTarget as HTMLInputElement).checked })}
              />
              <span>{i18n.t('jwt.secretB64')}</span>
            </label>
          </div>
        </div>
      </div>

      <!-- Right Column -->
      <div class="space-y-2.5 min-w-0">
        <div class="vsc-card p-2.5 space-y-2">
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <span class="text-xs font-medium text-vsc-fg truncate">{i18n.t('jwt.signResult')}</span>
            <div class="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onclick={handleVerifyInParse}
                disabled={!signEvaluation.ok}
                class="px-1.5 py-0.5 text-[11px] vsc-btn-sec cursor-pointer whitespace-nowrap disabled:opacity-40"
              >
                {i18n.t('jwt.verifyInParse')}
              </button>
              <button
                type="button"
                onclick={() => signEvaluation.ok && onInsert(signEvaluation.token)}
                disabled={!signEvaluation.ok}
                class="px-2 py-0.5 text-[11px] vsc-btn-sec cursor-pointer whitespace-nowrap disabled:opacity-40"
                title={i18n.t('common.insert')}
              >
                ↵{#if isWide}<span class="ml-1">{i18n.t('common.insert')}</span>{/if}
              </button>
              <button
                type="button"
                onclick={() => signEvaluation.ok && onCopy(signEvaluation.token)}
                disabled={!signEvaluation.ok}
                class="px-2 py-0.5 text-[11px] vsc-btn-primary cursor-pointer whitespace-nowrap disabled:opacity-40"
                title={i18n.t('common.copy')}
              >
                📋<span class="ml-1">{i18n.t('common.copy')}</span>
              </button>
            </div>
          </div>

          {#if !signEvaluation.ok}
            <div class="p-2 rounded vsc-banner-danger text-xs">
              ✕ {signEvaluation.error}
            </div>
          {:else if signEvaluation.parts}
            <div class="p-2 rounded border border-vsc-border bg-vsc-sidebar text-[11px] font-mono break-all leading-relaxed select-all">
              <span style="color: var(--color-jwt-hdr);">{signEvaluation.parts[0]}</span><span class="text-vsc-muted">.</span><span style="color: var(--color-jwt-pay);">{signEvaluation.parts[1]}</span><span class="text-vsc-muted">.</span><span style="color: var(--color-jwt-sig);">{signEvaluation.parts[2]}</span>
            </div>
          {/if}

          <textarea
            rows="4"
            readonly
            value={signEvaluation.token}
            class="w-full px-2.5 py-1.5 text-xs font-mono vsc-input resize-y leading-relaxed break-all select-all"
          ></textarea>
        </div>
      </div>
    </div>
  {/if}
</div>
