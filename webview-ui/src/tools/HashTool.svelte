<script lang="ts">
  import {
    computeHashFromBytes,
    formatHashBytes,
    getMd5Short16,
    HASH_SPEC,
    SHA_ALGORITHMS,
    verifyHashDigest,
    type HashAlgorithm,
    type HashOutputFormat,
    type ShaAlgorithm,
  } from '@shared/tools/hash';
  import { i18n } from '../lib/i18n.svelte';

  const utf8Encoder = new TextEncoder();

  interface HashPanelDraft {
    algo?: ShaAlgorithm;
    input: string;
    format: HashOutputFormat;
    uppercase: boolean;
    hmacKey: string;
    compareInput: string;
  }

  interface Props {
    mode: 'md5' | 'sha';
    isWide: boolean;
    draft: HashPanelDraft;
    onDraftChange: (next: HashPanelDraft) => void;
    onCopy: (text: string) => void;
    onInsert: (text: string) => void;
  }

  let { mode, isWide, draft, onDraftChange, onCopy, onInsert }: Props = $props();

  function updateDraft(patch: Partial<HashPanelDraft>): void {
    onDraftChange({ ...draft, ...patch });
  }

  const isShaMode = $derived(mode === 'sha');
  const activeAlgo: HashAlgorithm = $derived(isShaMode ? (draft.algo ?? 'sha256') : 'md5');
  const activeSpec = $derived(HASH_SPEC[activeAlgo]);
  const inputText = $derived(draft.input);
  const hmacKey = $derived(draft.hmacKey);
  const outputFormat = $derived(draft.format);
  const uppercase = $derived(draft.uppercase);
  const isHmac = $derived(hmacKey.length > 0);
  const inputMsgBytes = $derived(utf8Encoder.encode(inputText));
  const hmacKeyBytes = $derived(hmacKey.length > 0 ? utf8Encoder.encode(hmacKey) : undefined);
  const inputBytes = $derived(inputMsgBytes.length);

  // Separate raw digest computation (depends only on inputMsgBytes + hmacKeyBytes) from formatting so
  // typing in compareInput, switching SHA tabs, or toggling Hex/Base64/Case never re-hashes.
  const shaDigestBytes = $derived(
    isShaMode
      ? {
          sha1: computeHashFromBytes(inputMsgBytes, 'sha1', hmacKeyBytes),
          sha256: computeHashFromBytes(inputMsgBytes, 'sha256', hmacKeyBytes),
          sha512: computeHashFromBytes(inputMsgBytes, 'sha512', hmacKeyBytes),
        }
      : null
  );

  const md5DigestBytes = $derived(
    !isShaMode ? computeHashFromBytes(inputMsgBytes, 'md5', hmacKeyBytes) : null
  );

  const shaResults = $derived(
    shaDigestBytes
      ? {
          sha1: formatHashBytes(shaDigestBytes.sha1, outputFormat, uppercase),
          sha256: formatHashBytes(shaDigestBytes.sha256, outputFormat, uppercase),
          sha512: formatHashBytes(shaDigestBytes.sha512, outputFormat, uppercase),
        }
      : null
  );

  const primaryValue = $derived(
    isShaMode && shaResults
      ? shaResults[activeAlgo as ShaAlgorithm]
      : md5DigestBytes
        ? formatHashBytes(md5DigestBytes, outputFormat, uppercase)
        : ''
  );

  const md5ShortValue = $derived(
    !isShaMode && draft.format === 'hex' ? getMd5Short16(primaryValue) : ''
  );

  const compareTrimmed = $derived(draft.compareInput.trim());
  const compareMatched = $derived(
    compareTrimmed
      ? verifyHashDigest(compareTrimmed, primaryValue, activeAlgo, draft.format)
      : false
  );

  function setFormat(format: HashOutputFormat): void {
    updateDraft({ format });
  }
</script>

<div class="space-y-2.5">
  <!-- SHA Sub-Algorithm Selector (SHA-1 / SHA-256 / SHA-512) -->
  {#if isShaMode}
    <div class="grid grid-cols-3 p-0.5 rounded-md border border-vsc-border bg-vsc-editor">
      {#each SHA_ALGORITHMS as algo (algo)}
        <button
          type="button"
          onclick={() => updateDraft({ algo })}
          class="py-1 text-xs font-mono font-medium rounded cursor-pointer transition-colors"
          class:bg-vsc-accent={activeAlgo === algo}
          class:text-vsc-accent-fg={activeAlgo === algo}
          class:text-vsc-muted={activeAlgo !== algo}
        >
          {HASH_SPEC[algo].label}
        </button>
      {/each}
    </div>
  {/if}

  <div class="grid gap-2.5" class:grid-cols-2={isWide} class:grid-cols-1={!isWide}>
    <!-- Left Column: Input, Options & Verify -->
    <div class="space-y-2.5 min-w-0">
      <div class="vsc-card p-2.5 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <label for="hash-input" class="text-xs font-medium truncate text-vsc-fg">
            {i18n.t('hash.inputLabel')}
          </label>
          <div class="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onclick={() => updateDraft({ input: 'Inline Toolkit' })}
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
          id="hash-input"
          rows="4"
          value={draft.input}
          oninput={(e) => updateDraft({ input: (e.currentTarget as HTMLTextAreaElement).value })}
          placeholder={i18n.t('hash.placeholder')}
          class="w-full px-2.5 py-1.5 text-xs font-mono vsc-input resize-y leading-relaxed"
        ></textarea>

        <div class="flex items-center justify-between gap-2 text-[11px]">
          <span class="font-mono truncate text-vsc-muted">
            {draft.input.length} chars · {inputBytes} B
          </span>
          <span class="text-[10px] font-mono px-1.5 py-0.5 rounded shrink-0 bg-vsc-badge-bg text-vsc-badge-fg">
            {i18n.t(isHmac ? 'hash.modeHmac' : 'hash.modeDigest')}
          </span>
        </div>
      </div>

      <!-- Format & HMAC Key -->
      <div class="vsc-card p-2.5 space-y-2 text-xs">
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <div class="flex items-center gap-1.5">
            <span class="text-vsc-muted">{i18n.t('hash.outputFmt')}</span>
            <div class="flex items-center gap-1">
              <button
                type="button"
                onclick={() => setFormat('hex')}
                class="px-2 py-0.5 rounded text-[11px] font-mono cursor-pointer"
                class:bg-vsc-accent={draft.format === 'hex'}
                class:text-vsc-accent-fg={draft.format === 'hex'}
                class:vsc-btn-sec={draft.format !== 'hex'}
              >
                Hex
              </button>
              <button
                type="button"
                onclick={() => setFormat('base64')}
                class="px-2 py-0.5 rounded text-[11px] font-mono cursor-pointer"
                class:bg-vsc-accent={draft.format === 'base64'}
                class:text-vsc-accent-fg={draft.format === 'base64'}
                class:vsc-btn-sec={draft.format !== 'base64'}
              >
                Base64
              </button>
            </div>
          </div>

          <label
            class="flex items-center gap-1.5 cursor-pointer"
            class:opacity-45={draft.format === 'base64'}
          >
            <input
              type="checkbox"
              disabled={draft.format === 'base64'}
              checked={draft.uppercase}
              onchange={(e) =>
                updateDraft({ uppercase: (e.currentTarget as HTMLInputElement).checked })}
            />
            <span>{i18n.t('hash.uppercase')}</span>
          </label>
        </div>

        <div class="space-y-1 pt-1.5 border-t border-vsc-border">
          <div class="flex items-center justify-between gap-2 text-[11px]">
            <label for="hash-hmac-key" class="text-vsc-muted">{i18n.t('hash.hmacKey')}</label>
            {#if isHmac}
              <button
                type="button"
                onclick={() => updateDraft({ hmacKey: '' })}
                class="text-[10px] opacity-75 hover:opacity-100 cursor-pointer"
              >
                {i18n.t('common.clear')}
              </button>
            {/if}
          </div>
          <input
            id="hash-hmac-key"
            type="text"
            value={draft.hmacKey}
            oninput={(e) => updateDraft({ hmacKey: (e.currentTarget as HTMLInputElement).value })}
            placeholder={i18n.t('hash.hmacPlaceholder')}
            class="w-full px-2 py-1 text-xs font-mono vsc-input"
          />
        </div>
      </div>

      <!-- Verify / Compare -->
      <div class="vsc-card p-2.5 space-y-1.5 text-xs">
        <div class="flex items-center justify-between gap-2">
          <label for="hash-compare-input" class="text-[11px] font-medium text-vsc-fg">
            {i18n.t('hash.verifyLabel')}
          </label>
          {#if compareTrimmed}
            <span
              class="text-[10px] font-medium px-1.5 py-0.5 rounded bg-vsc-sidebar"
              class:text-vsc-success={compareMatched}
              class:text-vsc-error={!compareMatched}
            >
              {i18n.t(compareMatched ? 'hash.match' : 'hash.mismatch')}
            </span>
          {/if}
        </div>
        <input
          id="hash-compare-input"
          type="text"
          value={draft.compareInput}
          oninput={(e) =>
            updateDraft({ compareInput: (e.currentTarget as HTMLInputElement).value })}
          placeholder={i18n.t('hash.verifyPlaceholder')}
          class="w-full px-2 py-1 text-xs font-mono vsc-input"
        />
      </div>
    </div>

    <!-- Right Column: Active Digest + SHA Overview -->
    <div class="space-y-2.5 min-w-0">
      <div class="vsc-card p-2.5 space-y-2 border-vsc-focus">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-1.5 min-w-0">
            <span class="text-xs font-mono font-semibold text-vsc-fg">
              {isHmac ? `HMAC-${activeSpec.label}` : activeSpec.label}
            </span>
            <span class="text-[10px] font-mono px-1.5 py-0.5 rounded shrink-0 bg-vsc-badge-bg text-vsc-badge-fg">
              {activeSpec.bits}-bit · {primaryValue.length} {draft.format === 'base64' ? 'b64' : 'hex'}
            </span>
          </div>
          <div class="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onclick={() => onInsert(primaryValue)}
              class="px-2 py-0.5 text-[11px] vsc-btn-sec cursor-pointer whitespace-nowrap"
              title={i18n.t('common.insert')}
            >
              ↵{#if isWide}<span class="ml-1">{i18n.t('common.insert')}</span>{/if}
            </button>
            <button
              type="button"
              onclick={() => onCopy(primaryValue)}
              class="px-2 py-0.5 text-[11px] vsc-btn-primary cursor-pointer whitespace-nowrap"
              title={i18n.t('common.copy')}
            >
              📋<span class="ml-1">{i18n.t('common.copy')}</span>
            </button>
          </div>
        </div>

        <div class="p-2 rounded border border-vsc-border bg-vsc-sidebar font-mono text-xs break-all select-all leading-relaxed text-vsc-fg">
          {primaryValue}
        </div>

        {#if md5ShortValue}
          <div class="pt-1.5 border-t border-vsc-border flex items-center justify-between gap-2">
            <div class="min-w-0">
              <div class="text-[10px] text-vsc-muted">{i18n.t('hash.md5Short')}</div>
              <div class="font-mono text-xs truncate select-all text-vsc-fg">{md5ShortValue}</div>
            </div>
            <div class="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onclick={() => onInsert(md5ShortValue)}
                class="px-1.5 py-0.5 text-[11px] vsc-btn-sec cursor-pointer"
                title={i18n.t('common.insert')}
              >
                ↵
              </button>
              <button
                type="button"
                onclick={() => onCopy(md5ShortValue)}
                class="px-1.5 py-0.5 text-[11px] vsc-btn-sec cursor-pointer"
                title={i18n.t('common.copy')}
              >
                📋
              </button>
            </div>
          </div>
        {/if}
      </div>

      {#if isShaMode && shaResults}
        <div class="vsc-card p-2.5 space-y-1.5">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[11px] font-medium text-vsc-fg">{i18n.t('hash.allTitle')}</span>
            <span class="text-[10px] font-mono text-vsc-muted">SHA-1 · SHA-256 · SHA-512</span>
          </div>
          <div class="space-y-1.5">
            {#each SHA_ALGORITHMS as algo (algo)}
              {@const spec = HASH_SPEC[algo]}
              {@const val = shaResults[algo]}
              {@const active = algo === activeAlgo}
              <div
                class="p-2 rounded border space-y-1 bg-vsc-sidebar transition-colors"
                class:border-vsc-focus={active}
                class:border-vsc-border={!active}
              >
                <div class="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onclick={() => updateDraft({ algo })}
                    class="text-[11px] font-mono font-semibold cursor-pointer hover:underline flex items-center gap-1.5"
                    class:text-vsc-accent={active}
                    class:text-vsc-fg={!active}
                  >
                    <span>{isHmac ? `HMAC-${spec.label}` : spec.label}</span>
                    <span class="text-[10px] font-normal text-vsc-muted">{spec.bits}b</span>
                  </button>
                  <div class="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onclick={() => onInsert(val)}
                      class="px-1.5 py-0.5 text-[10px] rounded vsc-btn-sec cursor-pointer"
                      title={i18n.t('common.insert')}
                    >
                      ↵
                    </button>
                    <button
                      type="button"
                      onclick={() => onCopy(val)}
                      class="px-1.5 py-0.5 text-[10px] rounded vsc-btn-sec cursor-pointer"
                      title={i18n.t('common.copy')}
                    >
                      📋
                    </button>
                  </div>
                </div>
                <div class="font-mono text-[11px] break-all select-all leading-snug text-vsc-fg">
                  {val}
                </div>
              </div>
            {/each}
          </div>
        </div>
      {/if}
    </div>
  </div>
</div>
