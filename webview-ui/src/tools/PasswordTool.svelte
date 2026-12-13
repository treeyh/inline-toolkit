<script lang="ts">
  import { untrack } from 'svelte';
  import type { PanelDraftState } from '@shared/protocol';
  import type {
    FlatSettingKey,
    InlineToolkitSettings,
    PasswordCandidateCount,
  } from '@shared/settings';
  import { generatePasswordBatch, type PasswordStrengthInfo } from '@shared/tools/password';
  import { i18n } from '../lib/i18n.svelte';

  type PasswordDraft = NonNullable<PanelDraftState['password']>;

  interface Props {
    settings: InlineToolkitSettings;
    isWide: boolean;
    draft: PasswordDraft;
    onDraftChange: (next: PasswordDraft) => void;
    onUpdateSetting: (key: FlatSettingKey, value: unknown) => void;
    onCopy: (text: string) => void;
    onInsert: (text: string) => void;
  }

  let { settings, isWide, draft, onDraftChange, onUpdateSetting, onCopy, onInsert }: Props = $props();

  const BATCH_OPTIONS: readonly PasswordCandidateCount[] = [1, 5, 10, 20];

  let refreshNonce = $state(0);
  let symbolsDraft = $state(untrack(() => settings.password.symbols));
  let editingSymbols = $state(false);
  let lastSyncedSymbols = untrack(() => settings.password.symbols);
  let symSyncTimer: number | undefined;

  $effect(() => {
    const incoming = settings.password.symbols;
    if (incoming !== lastSyncedSymbols) {
      lastSyncedSymbols = incoming;
      if (!editingSymbols) {
        symbolsDraft = incoming;
      }
    }
  });

  $effect(() => {
    return () => {
      if (symSyncTimer !== undefined) {
        window.clearTimeout(symSyncTimer);
        symSyncTimer = undefined;
        const pending = untrack(() => symbolsDraft);
        const saved = untrack(() => settings.password.symbols);
        if (pending !== saved) {
          onUpdateSetting('password.symbols', pending);
        }
      }
    };
  });

  function handleSymbolsInput(val: string): void {
    symbolsDraft = val;
    if (symSyncTimer !== undefined) window.clearTimeout(symSyncTimer);
    symSyncTimer = window.setTimeout(() => {
      symSyncTimer = undefined;
      onUpdateSetting('password.symbols', val);
    }, 300);
  }

  function flushSymbols(): void {
    editingSymbols = false;
    if (symSyncTimer !== undefined) {
      window.clearTimeout(symSyncTimer);
      symSyncTimer = undefined;
    }
    if (symbolsDraft !== settings.password.symbols) {
      onUpdateSetting('password.symbols', symbolsDraft);
    }
  }

  const generated = $derived.by(() => {
    void refreshNonce;
    return generatePasswordBatch(
      {
        length: draft.length,
        useUpper: draft.useUpper,
        useLower: draft.useLower,
        useNumbers: draft.useNum,
        useSymbols: draft.useSym,
        excludeAmbiguous: draft.excludeAmbiguous,
        symbols: symbolsDraft,
      },
      draft.batch
    );
  });

  function updateDraft(patch: Partial<PasswordDraft>): void {
    onDraftChange({ ...draft, ...patch });
  }

  function strengthMeta(strength: PasswordStrengthInfo): { label: string; color: string } {
    switch (strength.level) {
      case 'veryStrong':
        return { label: i18n.t('pwd.veryStrong'), color: 'var(--color-vsc-success)' };
      case 'strong':
        return { label: i18n.t('pwd.strong'), color: 'var(--color-vsc-success)' };
      case 'fair':
        return { label: i18n.t('pwd.fair'), color: 'var(--color-vsc-warn)' };
      case 'weak':
        return { label: i18n.t('pwd.weak'), color: 'var(--color-vsc-danger)' };
    }
  }

  const strengthView = $derived(strengthMeta(generated.strength));
  const sliderValue = $derived(Math.min(128, Math.max(4, draft.length)));

  function handleLengthInput(raw: string): void {
    const num = parseInt(raw, 10);
    if (!Number.isNaN(num) && num >= 1) {
      updateDraft({ length: Math.min(4096, num) });
    }
  }

  function handleLengthBlur(e: Event): void {
    const input = e.currentTarget as HTMLInputElement;
    const num = parseInt(input.value, 10);
    const safe = Number.isNaN(num) ? settings.password.defaultLength : Math.min(4096, Math.max(1, num));
    input.value = String(safe);
    updateDraft({ length: safe });
  }
</script>

<div class="space-y-2.5">
  <!-- Options on Top -->
  <div class="vsc-card p-2.5 space-y-2.5 text-xs">
    <div class="space-y-1.5">
      <div class="flex items-center justify-between gap-2">
        <label for="pwd-len-input" class="text-vsc-muted">{i18n.t('pwd.length')}</label>
        <input
          id="pwd-len-input"
          type="number"
          min="1"
          max="4096"
          value={draft.length}
          oninput={(e) => handleLengthInput((e.currentTarget as HTMLInputElement).value)}
          onblur={handleLengthBlur}
          class="w-20 px-2 py-0.5 text-xs font-mono font-semibold vsc-input text-center"
        />
      </div>
      <input
        type="range"
        min="4"
        max="128"
        value={sliderValue}
        oninput={(e) =>
          updateDraft({ length: parseInt((e.currentTarget as HTMLInputElement).value, 10) || 20 })}
        class="w-full cursor-pointer"
      />
    </div>

    <div class="flex items-center justify-between gap-2 pt-1.5 border-t border-vsc-border">
      <span class="text-vsc-muted">{i18n.t('pwd.candidates')}</span>
      <div class="flex items-center gap-1">
        {#each BATCH_OPTIONS as n (n)}
          <button
            type="button"
            onclick={() => updateDraft({ batch: n })}
            class="px-2 py-0.5 rounded text-[11px] font-mono cursor-pointer transition-colors"
            class:bg-vsc-accent={draft.batch === n}
            class:text-vsc-accent-fg={draft.batch === n}
            class:vsc-btn-sec={draft.batch !== n}
          >
            {n}
          </button>
        {/each}
      </div>
    </div>

    <div class="space-y-1.5 pt-1.5 border-t border-vsc-border">
      <div class="text-[11px] text-vsc-muted">{i18n.t('pwd.charset')}</div>
      <div class="grid grid-cols-2 gap-1.5">
        <label class="flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            checked={draft.useUpper}
            onchange={(e) =>
              updateDraft({ useUpper: (e.currentTarget as HTMLInputElement).checked })}
          />
          <span>{i18n.t('pwd.upper')}</span>
        </label>
        <label class="flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            checked={draft.useLower}
            onchange={(e) =>
              updateDraft({ useLower: (e.currentTarget as HTMLInputElement).checked })}
          />
          <span>{i18n.t('pwd.lower')}</span>
        </label>
        <label class="flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            checked={draft.useNum}
            onchange={(e) =>
              updateDraft({ useNum: (e.currentTarget as HTMLInputElement).checked })}
          />
          <span>{i18n.t('pwd.num')}</span>
        </label>
        <label class="flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            checked={draft.useSym}
            onchange={(e) =>
              updateDraft({ useSym: (e.currentTarget as HTMLInputElement).checked })}
          />
          <span>{i18n.t('pwd.sym')}</span>
        </label>
      </div>

      <div class="flex items-center gap-2 pt-1">
        <label for="pwd-sym-input" class="text-[11px] shrink-0 text-vsc-muted">
          {i18n.t('pwd.symPool')}
        </label>
        <input
          id="pwd-sym-input"
          type="text"
          value={symbolsDraft}
          onfocus={() => (editingSymbols = true)}
          oninput={(e) => handleSymbolsInput((e.currentTarget as HTMLInputElement).value)}
          onblur={flushSymbols}
          class="flex-1 min-w-0 px-2 py-1 text-xs font-mono vsc-input"
        />
      </div>

      <label class="flex items-center gap-1.5 cursor-pointer pt-0.5">
        <input
          type="checkbox"
          checked={draft.excludeAmbiguous}
          onchange={(e) =>
            updateDraft({ excludeAmbiguous: (e.currentTarget as HTMLInputElement).checked })}
        />
        <span>{i18n.t('pwd.noAmb')}</span>
        <span class="font-mono text-[10px] opacity-65">(0,O,1,l,I)</span>
      </label>
    </div>
  </div>

  <!-- Candidate List Below -->
  <div class="vsc-card p-2.5 space-y-2">
    <div class="flex items-center justify-between gap-2 text-[11px]">
      <span class="truncate font-medium text-vsc-fg">
        {i18n.t('pwd.candidatesHeader', { n: draft.batch })}
      </span>
      <span class="font-semibold shrink-0" style:color={strengthView.color}>
        {strengthView.label} · {generated.strength.bits} bits
      </span>
    </div>

    <div class="h-1.5 rounded-full overflow-hidden bg-vsc-sidebar">
      <div
        class="h-full rounded-full transition-all duration-200"
        style:width={`${generated.strength.percent}%`}
        style:background-color={strengthView.color}
      ></div>
    </div>

    <div class="grid grid-cols-2 gap-1.5">
      <button
        type="button"
        onclick={() => (refreshNonce += 1)}
        class="py-1.5 text-xs font-medium vsc-btn-primary cursor-pointer truncate px-2"
      >
        {i18n.t('pwd.refreshAll')}
      </button>
      <button
        type="button"
        onclick={() => onCopy(generated.passwords.join('\n'))}
        class="py-1.5 text-xs font-medium vsc-btn-sec cursor-pointer truncate px-2"
      >
        {i18n.t('pwd.copyAll')}
      </button>
    </div>

    <div class="space-y-1.5 max-h-64 overflow-y-auto pr-0.5">
      {#each generated.passwords as pwd, idx (`${refreshNonce}-${idx}`)}
        <div
          class="px-2 py-1.5 rounded font-mono text-xs flex items-center justify-between gap-1.5 bg-vsc-sidebar border border-vsc-border"
        >
          <span class="text-[10px] shrink-0 select-none w-5 text-vsc-muted">#{idx + 1}</span>
          <span class="break-all select-all flex-1 text-vsc-fg">{pwd}</span>
          <div class="flex items-center gap-1 shrink-0 font-sans">
            <button
              type="button"
              onclick={() => onInsert(pwd)}
              class="px-1.5 py-0.5 text-[10px] vsc-btn-sec cursor-pointer"
              title={i18n.t('common.insert')}
            >
              ↵{#if isWide}<span class="ml-1">{i18n.t('common.insert')}</span>{/if}
            </button>
            <button
              type="button"
              onclick={() => onCopy(pwd)}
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
