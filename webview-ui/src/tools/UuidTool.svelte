<script lang="ts">
  import type { PanelDraftState } from '@shared/protocol';
  import type { UuidQuoteStyle } from '@shared/settings';
  import { formatInZone, getSystemTimezone } from '@shared/tools/timezone';
  import { generateUuidBatch, generateUuidV7, parseUuid } from '@shared/tools/uuid';
  import { i18n } from '../lib/i18n.svelte';

  type UuidDraft = NonNullable<PanelDraftState['uuid']>;

  interface Props {
    isWide: boolean;
    draft: UuidDraft;
    onDraftChange: (next: UuidDraft) => void;
    onCopy: (text: string) => void;
    onInsert: (text: string) => void;
    onInsertBatch: (values: string[]) => void;
  }

  let { isWide, draft, onDraftChange, onCopy, onInsert, onInsertBatch }: Props = $props();

  let regenNonce = $state(0);

  function updateDraft(patch: Partial<UuidDraft>): void {
    onDraftChange({ ...draft, ...patch });
  }

  const generatedList = $derived.by(() => {
    void regenNonce;
    return generateUuidBatch(draft.count, draft.version, {
      uppercase: draft.uppercase,
      hyphens: draft.hyphens,
      quote: draft.quote,
    });
  });

  function regenerate(): void {
    regenNonce += 1;
  }

  const parsedResult = $derived(draft.parseInput.trim() ? parseUuid(draft.parseInput) : null);
  const localTz = getSystemTimezone();

  function handleCountChange(raw: string): void {
    const parsed = parseInt(raw, 10);
    const clamped = Number.isNaN(parsed) ? 1 : Math.min(100, Math.max(1, parsed));
    updateDraft({ count: clamped });
  }

  function handleFillDemo(): void {
    updateDraft({ parseInput: generateUuidV7() });
  }
</script>

<div class="space-y-2.5">
  <!-- Mode Switch -->
  <div class="grid grid-cols-2 p-0.5 rounded-md border border-vsc-border bg-vsc-editor">
    <button
      type="button"
      onclick={() => updateDraft({ mode: 'gen' })}
      class="py-1 text-xs font-medium rounded cursor-pointer transition-colors truncate px-1"
      class:bg-vsc-accent={draft.mode === 'gen'}
      class:text-vsc-accent-fg={draft.mode === 'gen'}
      class:text-vsc-muted={draft.mode !== 'gen'}
    >
      {i18n.t('uuid.modeGen')}
    </button>
    <button
      type="button"
      onclick={() => updateDraft({ mode: 'parse' })}
      class="py-1 text-xs font-medium rounded cursor-pointer transition-colors truncate px-1"
      class:bg-vsc-accent={draft.mode === 'parse'}
      class:text-vsc-accent-fg={draft.mode === 'parse'}
      class:text-vsc-muted={draft.mode !== 'parse'}
    >
      {i18n.t('uuid.modeParse')}
    </button>
  </div>

  {#if draft.mode === 'gen'}
    <!-- Generate View -->
    <div class="space-y-2.5">
      <div class="vsc-card p-2.5 space-y-2 text-xs">
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <span class="text-vsc-muted">{i18n.t('uuid.version')}</span>
          <div class="flex items-center gap-2.5">
            <label class="flex items-center gap-1 cursor-pointer">
              <input
                type="radio"
                name="uuid-ver"
                value="v4"
                checked={draft.version === 'v4'}
                onchange={() => updateDraft({ version: 'v4' })}
              />
              <span>{i18n.t('uuid.v4Label')}</span>
            </label>
            <label class="flex items-center gap-1 cursor-pointer">
              <input
                type="radio"
                name="uuid-ver"
                value="v7"
                checked={draft.version === 'v7'}
                onchange={() => updateDraft({ version: 'v7' })}
              />
              <span>{i18n.t('uuid.v7Label')}</span>
            </label>
          </div>
        </div>

        <div class="flex items-center justify-between gap-2">
          <label for="uuid-count" class="text-vsc-muted">{i18n.t('uuid.count')}</label>
          <div class="flex items-center gap-1.5">
            <input
              id="uuid-count"
              type="number"
              min="1"
              max="100"
              value={draft.count}
              onchange={(e) => handleCountChange((e.currentTarget as HTMLInputElement).value)}
              class="w-16 px-2 py-1 text-xs font-mono vsc-input text-center"
            />
            <button
              type="button"
              onclick={regenerate}
              class="px-2.5 py-1 text-xs font-medium vsc-btn-primary cursor-pointer whitespace-nowrap"
            >
              {i18n.t('uuid.regen')}
            </button>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-1.5 border-t border-vsc-border">
          <label class="flex items-center gap-1 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.uppercase}
              onchange={(e) =>
                updateDraft({ uppercase: (e.currentTarget as HTMLInputElement).checked })}
            />
            <span>{i18n.t('uuid.uppercase')}</span>
          </label>
          <label class="flex items-center gap-1 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.hyphens}
              onchange={(e) =>
                updateDraft({ hyphens: (e.currentTarget as HTMLInputElement).checked })}
            />
            <span>{i18n.t('uuid.hyphens')}</span>
          </label>
          <select
            value={draft.quote}
            onchange={(e) =>
              updateDraft({
                quote: (e.currentTarget as HTMLSelectElement).value as UuidQuoteStyle,
              })}
            class="vsc-input px-1.5 py-0.5 text-[11px] cursor-pointer ml-auto"
          >
            <option value="none">{i18n.t('uuid.quoteNone')}</option>
            <option value="single">{i18n.t('uuid.quoteSingle')}</option>
            <option value="double">{i18n.t('uuid.quoteDouble')}</option>
          </select>
        </div>
      </div>

      <div class="space-y-1.5">
        <div class="flex items-center justify-between gap-2 text-[11px]">
          <span class="truncate text-vsc-muted">
            {i18n.t('uuid.resultTitle', { n: generatedList.length, ver: draft.version.toUpperCase() })}
          </span>
          <div class="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onclick={() => onInsertBatch(generatedList)}
              class="px-2 py-0.5 rounded vsc-btn-sec cursor-pointer whitespace-nowrap"
            >
              {i18n.t('uuid.insertAll')}
            </button>
            <button
              type="button"
              onclick={() => onCopy(generatedList.join('\n'))}
              class="px-2 py-0.5 rounded vsc-btn-sec cursor-pointer whitespace-nowrap"
            >
              {i18n.t('uuid.copyAll')}
            </button>
          </div>
        </div>

        <div class="space-y-1.5 max-h-80 overflow-y-auto pr-0.5">
          {#each generatedList as item, idx (`${idx}-${item}`)}
            <div class="vsc-card px-2 py-1.5 flex items-center justify-between gap-1.5">
              <code class="font-mono text-[11px] truncate select-all flex-1 text-vsc-fg">
                {item}
              </code>
              <div class="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onclick={() => onInsert(item)}
                  class="px-1.5 py-0.5 text-[10px] vsc-btn-sec cursor-pointer"
                  title={i18n.t('common.insert')}
                >
                  ↵{#if isWide}<span class="ml-1">{i18n.t('common.insert')}</span>{/if}
                </button>
                <button
                  type="button"
                  onclick={() => onCopy(item)}
                  class="px-1.5 py-0.5 text-[10px] vsc-btn-sec cursor-pointer"
                  title={i18n.t('common.copy')}
                >
                  📋{#if isWide}<span class="ml-1">{i18n.t('common.copy')}</span>{/if}
                </button>
              </div>
            </div>
          {/each}
        </div>
      </div>
    </div>
  {:else}
    <!-- Parse / Verify View -->
    <div class="space-y-2.5">
      <div class="vsc-card p-2.5 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <label for="uuid-parse-input" class="text-xs font-medium truncate text-vsc-fg">
            {i18n.t('uuid.parseLabel')}
          </label>
          <button
            type="button"
            onclick={handleFillDemo}
            class="text-[11px] px-2 py-0.5 rounded vsc-btn-sec cursor-pointer shrink-0"
          >
            {i18n.t('uuid.fillDemo')}
          </button>
        </div>
        <input
          id="uuid-parse-input"
          type="text"
          value={draft.parseInput}
          oninput={(e) =>
            updateDraft({ parseInput: (e.currentTarget as HTMLInputElement).value })}
          placeholder="019a9f82-3b1c-7d2a-8e4f-1a2b3c4d5e6f"
          class="w-full px-2.5 py-1.5 text-xs font-mono vsc-input"
        />
      </div>

      {#if !parsedResult}
        <div class="vsc-card p-2.5 text-xs text-vsc-muted">{i18n.t('uuid.parseEmpty')}</div>
      {:else if !parsedResult.valid}
        <div class="vsc-card p-2.5 text-xs text-vsc-error">{i18n.t('uuid.invalid')}</div>
      {:else}
        <div class="vsc-card p-2.5 space-y-2 text-xs">
          <div class="flex items-center justify-between">
            <span class="text-emerald-400 font-medium">{i18n.t('uuid.valid')}</span>
            <span class="px-1.5 py-0.5 rounded font-mono text-[11px] bg-vsc-badge-bg text-vsc-badge-fg">
              v{parsedResult.version}
            </span>
          </div>

          <div class="grid grid-cols-2 gap-2 pt-1 border-t border-vsc-border">
            <div>
              <div class="text-[10px] text-vsc-muted">{i18n.t('uuid.variant')}</div>
              <div class="font-mono mt-0.5">{parsedResult.variant}</div>
            </div>
            <div>
              <div class="text-[10px] text-vsc-muted">{i18n.t('uuid.desc')}</div>
              <div class="mt-0.5">
                {parsedResult.version === 7
                  ? i18n.t('uuid.typeV7')
                  : parsedResult.version === 4
                    ? i18n.t('uuid.typeV4')
                    : i18n.t('uuid.typeOther')}
              </div>
            </div>
          </div>

          {#if parsedResult.v7Date && parsedResult.v7TimestampMs !== null}
            {@const localStr = formatInZone(parsedResult.v7Date, localTz, true)}
            {@const utcStr = parsedResult.v7Date.toISOString()}
            {@const msStr = String(parsedResult.v7TimestampMs)}
            <div class="pt-2 border-t border-vsc-border space-y-1.5">
              <div class="text-[11px] font-medium text-vsc-accent">
                {i18n.t('uuid.v7TimeTitle')}
              </div>
              <div class="flex items-center justify-between gap-2">
                <span class="text-vsc-muted shrink-0">{i18n.t('uuid.msTs')}:</span>
                <div class="flex items-center gap-1 min-w-0">
                  <code class="font-mono select-all truncate">{msStr}</code>
                  <button
                    type="button"
                    onclick={() => onCopy(msStr)}
                    class="px-1 py-0.5 text-[10px] vsc-btn-sec cursor-pointer shrink-0"
                    title={i18n.t('common.copy')}
                  >
                    📋
                  </button>
                </div>
              </div>
              <div class="flex items-center justify-between gap-2">
                <span class="text-vsc-muted shrink-0">Local:</span>
                <div class="flex items-center gap-1 min-w-0">
                  <code class="font-mono select-all truncate">{localStr}</code>
                  <button
                    type="button"
                    onclick={() => onCopy(localStr)}
                    class="px-1 py-0.5 text-[10px] vsc-btn-sec cursor-pointer shrink-0"
                    title={i18n.t('common.copy')}
                  >
                    📋
                  </button>
                </div>
              </div>
              <div class="flex items-center justify-between gap-2">
                <span class="text-vsc-muted shrink-0">UTC:</span>
                <div class="flex items-center gap-1 min-w-0">
                  <code class="font-mono select-all truncate">{utcStr}</code>
                  <button
                    type="button"
                    onclick={() => onCopy(utcStr)}
                    class="px-1 py-0.5 text-[10px] vsc-btn-sec cursor-pointer shrink-0"
                    title={i18n.t('common.copy')}
                  >
                    📋
                  </button>
                </div>
              </div>
            </div>
          {/if}
        </div>
      {/if}
    </div>
  {/if}
</div>
