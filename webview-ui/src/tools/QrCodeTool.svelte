<script lang="ts">
  import type { PanelDraftState } from '@shared/protocol';
  import { bytesToBase64, getUtf8ByteLength } from '@shared/tools/base64';
  import {
    buildQrSvg,
    buildQrUnicodeArt,
    buildWifiPayload,
    classifyQrContent,
    computeContrastInfo,
    decodeQrFromImageData,
    encodeQrMatrix,
    getMaxQrBytes,
    type QrDecodeLocation,
    type QrEncodedMatrix,
    type QrErrorCorrection,
    type QrSizePx,
    type QrWifiConfig,
  } from '@shared/tools/qrcode';
  import { i18n } from '../lib/i18n.svelte';

  type QrDraft = NonNullable<PanelDraftState['qrcode']>;

  interface SaveFilePayload {
    defaultFileName: string;
    contentBase64: string;
    filterName: string;
    extensions: string[];
  }

  interface Props {
    isWide: boolean;
    showCopyToast: boolean;
    draft: QrDraft;
    onDraftChange: (next: QrDraft) => void;
    onCopy: (text: string, silent?: boolean) => void;
    onInsert: (text: string) => void;
    onToast: (msg: string) => void;
    onSaveFile: (payload: SaveFilePayload) => void;
    onRequestSelection: () => void;
    onOpenExternalUrl: (url: string) => void;
    onJumpToTool: (kind: 'timestamp' | 'uuid' | 'json' | 'url', value: string) => void;
  }

  const ECL_OPTIONS: readonly QrErrorCorrection[] = ['L', 'M', 'Q', 'H'];
  const SIZE_OPTIONS: readonly QrSizePx[] = [128, 256, 512, 1024];

  let {
    isWide,
    showCopyToast,
    draft,
    onDraftChange,
    onCopy,
    onInsert,
    onToast,
    onSaveFile,
    onRequestSelection,
    onOpenExternalUrl,
    onJumpToTool,
  }: Props = $props();

  let previewCanvas = $state<HTMLCanvasElement | null>(null);
  let readCanvas = $state<HTMLCanvasElement | null>(null);
  let fileInputEl = $state<HTMLInputElement | null>(null);

  let wifiOpen = $state(false);
  let wifiSsid = $state('');
  let wifiPass = $state('');
  let wifiEnc = $state<QrWifiConfig['type']>('WPA');
  let wifiHidden = $state(false);

  let dropActive = $state(false);
  let dataUrlInput = $state('');
  let lastReadImage = $state<HTMLImageElement | null>(null);
  let lastReadLocation = $state<QrDecodeLocation | null>(null);
  let lastReadFileName = $state('');
  let readResult = $state<
    | { ok: true; text: string; inverted: boolean; fileName: string }
    | { ok: false; fileName: string }
    | null
  >(null);
  let decodeSeq = 0;

  function updateDraft(patch: Partial<QrDraft>): void {
    onDraftChange({ ...draft, ...patch });
  }

  const isGenMode = $derived(draft.mode === 'gen');
  const byteLen = $derived(getUtf8ByteLength(draft.input));
  const maxBytes = $derived(getMaxQrBytes(draft.ecl));
  const classifiedInput = $derived(classifyQrContent(draft.input));
  const contrastInfo = $derived(computeContrastInfo(draft.fgColor, draft.bgColor));

  const encoded: QrEncodedMatrix | null = $derived.by(() => {
    if (!draft.input.trim()) return null;
    return encodeQrMatrix(draft.input, draft.ecl);
  });

  const capacityExceeded = $derived(Boolean(draft.input.trim()) && encoded === null);

  function drawMatrixToCanvas(
    canvas: HTMLCanvasElement,
    enc: QrEncodedMatrix,
    sizePx: number,
    margin: number,
    fgColor: string,
    bgColor: string
  ): void {
    const totalMods = enc.size + margin * 2;
    canvas.width = sizePx;
    canvas.height = sizePx;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, sizePx, sizePx);
    ctx.fillStyle = fgColor;
    const scale = sizePx / totalMods;
    for (let y = 0; y < enc.size; y++) {
      const row = enc.modules[y]!;
      for (let cx = 0; cx < enc.size; cx++) {
        if (row[cx]) {
          const rx = Math.floor((cx + margin) * scale);
          const ry = Math.floor((y + margin) * scale);
          const rw = Math.ceil((cx + margin + 1) * scale) - rx;
          const rh = Math.ceil((y + margin + 1) * scale) - ry;
          ctx.fillRect(rx, ry, rw, rh);
        }
      }
    }
  }

  $effect(() => {
    if (isGenMode && previewCanvas && encoded) {
      drawMatrixToCanvas(
        previewCanvas,
        encoded,
        draft.size,
        draft.margin,
        draft.fgColor,
        draft.bgColor
      );
    }
  });

  function handleApplyWifi(): void {
    if (!wifiSsid.trim()) return;
    const payload = buildWifiPayload({
      type: wifiEnc,
      ssid: wifiSsid.trim(),
      password: wifiPass,
      hidden: wifiHidden,
    });
    wifiOpen = false;
    updateDraft({ input: payload });
  }

  function handleSavePng(): void {
    if (!encoded || !previewCanvas) return;
    const dataUrl = previewCanvas.toDataURL('image/png');
    const base64 = dataUrl.split(',')[1] ?? '';
    if (!base64) return;
    onSaveFile({
      defaultFileName: `qrcode-${draft.size}px.png`,
      contentBase64: base64,
      filterName: 'PNG Image',
      extensions: ['png'],
    });
  }

  function handleSaveSvg(): void {
    if (!encoded) return;
    const svg = buildQrSvg(encoded, draft.size, draft.margin, draft.fgColor, draft.bgColor);
    const base64 = bytesToBase64(new TextEncoder().encode(svg));
    onSaveFile({
      defaultFileName: 'qrcode.svg',
      contentBase64: base64,
      filterName: 'SVG Image',
      extensions: ['svg'],
    });
  }

  async function handleCopyPng(): Promise<void> {
    const canvas = previewCanvas;
    if (!encoded || !canvas) return;
    try {
      if (navigator.clipboard && typeof ClipboardItem !== 'undefined') {
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, 'image/png')
        );
        if (blob) {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
          if (showCopyToast) {
            onToast(i18n.t('toast.qrCopiedPng'));
          }
          return;
        }
      }
    } catch {
      // Fall back to Data URL copy below
    }
    onCopy(canvas.toDataURL('image/png'), true);
    if (showCopyToast) {
      onToast(i18n.t('toast.qrCopyPngFallback'));
    }
  }

  function handleCopySvg(): void {
    if (!encoded) return;
    onCopy(buildQrSvg(encoded, draft.size, draft.margin, draft.fgColor, draft.bgColor));
  }

  function handleInsertDataUrl(): void {
    if (!encoded || !previewCanvas) return;
    onInsert(previewCanvas.toDataURL('image/png'));
  }

  function handleInsertAscii(): void {
    if (!encoded) return;
    onInsert(buildQrUnicodeArt(encoded, 1));
  }

  function handleSendToRead(): void {
    if (!encoded || !previewCanvas) return;
    const dataUrl = previewCanvas.toDataURL('image/png');
    const fileName = `generated-v${encoded.version}.png`;
    const invertForVerify = contrastInfo.inverted;
    updateDraft({ mode: 'read', readInvert: invertForVerify });
    window.setTimeout(() => {
      decodeFromDataUrl(dataUrl, fileName, invertForVerify);
    }, 0);
  }

  // ---- Read / Decode Logic ----
  function drawReadPreview(
    canvas: HTMLCanvasElement,
    img: HTMLImageElement,
    location: QrDecodeLocation | null
  ): { ctx: CanvasRenderingContext2D; width: number; height: number } | null {
    const maxSide = 1024;
    let w = img.naturalWidth || img.width || 256;
    let h = img.naturalHeight || img.height || 256;
    if (Math.max(w, h) > maxSide) {
      const scale = maxSide / Math.max(w, h);
      w = Math.round(w * scale);
      h = Math.round(h * scale);
    }

    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    if (location) {
      ctx.save();
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = Math.max(3, Math.round(Math.min(w, h) / 70));
      ctx.beginPath();
      ctx.moveTo(location.topLeftCorner.x, location.topLeftCorner.y);
      ctx.lineTo(location.topRightCorner.x, location.topRightCorner.y);
      ctx.lineTo(location.bottomRightCorner.x, location.bottomRightCorner.y);
      ctx.lineTo(location.bottomLeftCorner.x, location.bottomLeftCorner.y);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }
    return { ctx, width: w, height: h };
  }

  $effect(() => {
    if (!isGenMode && readCanvas && lastReadImage) {
      drawReadPreview(readCanvas, lastReadImage, lastReadLocation);
    }
  });

  function runDecodeOnImage(img: HTMLImageElement, fileName: string, invertFlag: boolean): void {
    lastReadImage = img;
    lastReadFileName = fileName || 'image.png';

    const targetCanvas = readCanvas ?? document.createElement('canvas');
    const drawn = drawReadPreview(targetCanvas, img, null);
    if (!drawn) return;

    const imgData = drawn.ctx.getImageData(0, 0, drawn.width, drawn.height);
    const decoded = decodeQrFromImageData(imgData.data, drawn.width, drawn.height, invertFlag);
    lastReadLocation = decoded?.location ?? null;

    if (readCanvas && lastReadLocation) {
      drawReadPreview(readCanvas, img, lastReadLocation);
    }

    if (decoded) {
      readResult = {
        ok: true,
        text: decoded.data,
        inverted: invertFlag,
        fileName: lastReadFileName,
      };
      onToast(i18n.t('toast.qrDecoded'));
    } else {
      readResult = { ok: false, fileName: lastReadFileName };
    }
  }

  function decodeFromDataUrl(dataUrl: string, fileName: string, invertOverride?: boolean): void {
    const seq = ++decodeSeq;
    const img = new Image();
    const useInvert = invertOverride ?? draft.readInvert;
    img.onload = () => {
      if (seq !== decodeSeq || isGenMode) return;
      runDecodeOnImage(img, fileName, useInvert);
    };
    img.onerror = () => {
      if (seq !== decodeSeq || isGenMode) return;
      lastReadImage = null;
      lastReadLocation = null;
      lastReadFileName = fileName || 'data-url';
      readResult = { ok: false, fileName: fileName || 'data-url' };
    };
    img.src = dataUrl;
  }

  function decodeFromFile(file: File | null): void {
    if (!file) return;
    const seq = ++decodeSeq;
    const fileName = file.name || 'pasted.png';
    const reader = new FileReader();
    reader.onload = () => {
      if (seq !== decodeSeq || isGenMode) return;
      if (typeof reader.result === 'string') {
        decodeFromDataUrl(reader.result, fileName);
      }
    };
    reader.onerror = () => {
      if (seq !== decodeSeq || isGenMode) return;
      lastReadImage = null;
      lastReadLocation = null;
      lastReadFileName = fileName;
      readResult = { ok: false, fileName };
    };
    reader.readAsDataURL(file);
  }

  function makeDemoQrDataUrl(text: string, fg: string, bg: string): string | null {
    const enc = encodeQrMatrix(text, 'M');
    if (!enc) return null;
    const c = document.createElement('canvas');
    drawMatrixToCanvas(c, enc, 256, 4, fg, bg);
    return c.toDataURL('image/png');
  }

  function handleRunDemo(kind: 'url' | 'wifi' | 'inv'): void {
    updateDraft({ readInvert: false });
    const dataUrl =
      kind === 'url'
        ? makeDemoQrDataUrl(
            'https://github.com/treeyh/inline-toolkit/?ts=1764310700',
            '#000000',
            '#ffffff'
          )
        : kind === 'wifi'
          ? makeDemoQrDataUrl(
              'WIFI:T:WPA;S:InlineOffice-5G;P:S3cur3#Pass!2026;;',
              '#0f172a',
              '#ffffff'
            )
          : makeDemoQrDataUrl('019a9f82-3b1c-7d2a-8e4f-1a2b3c4d5e6f', '#ffffff', '#111827');
    if (!dataUrl) return;
    const name =
      kind === 'url'
        ? 'demo-order-url.png'
        : kind === 'wifi'
          ? 'demo-office-wifi.png'
          : 'demo-dark-inverted.png';
    decodeFromDataUrl(dataUrl, name, false);
  }

  function handleToggleInvert(): void {
    const nextInvert = !draft.readInvert;
    updateDraft({ readInvert: nextInvert });
    if (lastReadImage) {
      runDecodeOnImage(lastReadImage, lastReadFileName, nextInvert);
    }
  }

  function handleDecodeDataUrlInput(): void {
    const val = dataUrlInput.trim();
    if (!val.startsWith('data:image/')) {
      decodeSeq += 1;
      lastReadImage = null;
      lastReadLocation = null;
      lastReadFileName = 'data-url';
      readResult = { ok: false, fileName: 'data-url' };
      return;
    }
    decodeFromDataUrl(val, 'pasted-data-url.png');
  }

  function handleDrop(e: DragEvent): void {
    e.preventDefault();
    dropActive = false;
    const file = e.dataTransfer?.files?.[0] ?? null;
    decodeFromFile(file);
  }

  $effect(() => {
    if (isGenMode) return;
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type && item.type.startsWith('image/')) {
          e.preventDefault();
          decodeFromFile(item.getAsFile());
          return;
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  });

  const readClassified = $derived(
    readResult && readResult.ok ? classifyQrContent(readResult.text) : null
  );
  const readBytes = $derived(readResult && readResult.ok ? getUtf8ByteLength(readResult.text) : 0);
</script>

<div class="space-y-2.5">
  <!-- Mode Switch -->
  <div class="grid grid-cols-2 p-0.5 rounded-md border border-vsc-border bg-vsc-editor">
    <button
      type="button"
      onclick={() => updateDraft({ mode: 'gen' })}
      class="py-1 text-xs font-medium rounded cursor-pointer transition-colors truncate px-1"
      class:bg-vsc-accent={isGenMode}
      class:text-vsc-accent-fg={isGenMode}
      class:text-vsc-muted={!isGenMode}
    >
      {i18n.t('qr.modeGen')}
    </button>
    <button
      type="button"
      onclick={() => updateDraft({ mode: 'read' })}
      class="py-1 text-xs font-medium rounded cursor-pointer transition-colors truncate px-1"
      class:bg-vsc-accent={!isGenMode}
      class:text-vsc-accent-fg={!isGenMode}
      class:text-vsc-muted={isGenMode}
    >
      {i18n.t('qr.modeRead')}
    </button>
  </div>

  {#if isGenMode}
    <!-- Generate View -->
    <div class="grid gap-2.5" class:grid-cols-2={isWide} class:grid-cols-1={!isWide}>
      <!-- Left Column: Input & Parameters -->
      <div class="space-y-2.5 min-w-0">
        <div class="vsc-card p-2.5 space-y-2">
          <div class="flex items-center justify-between gap-1.5 flex-wrap">
            <label for="qr-input" class="text-xs font-medium truncate text-vsc-fg">
              {i18n.t('qr.inputLabel')}
            </label>
            <div class="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onclick={onRequestSelection}
                class="text-[11px] px-1.5 py-0.5 rounded vsc-btn-sec cursor-pointer whitespace-nowrap"
              >
                {i18n.t('qr.fromSelection')}
              </button>
              <button
                type="button"
                onclick={() => (wifiOpen = !wifiOpen)}
                class="text-[11px] px-1.5 py-0.5 rounded vsc-btn-sec cursor-pointer whitespace-nowrap"
              >
                {i18n.t('qr.wifiTpl')}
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

          {#if wifiOpen}
            <div class="p-2 rounded border border-vsc-border bg-vsc-sidebar space-y-1.5 text-xs">
              <div class="flex items-center justify-between text-[11px]">
                <span class="font-medium text-vsc-fg">{i18n.t('qr.wifiBuilderTitle')}</span>
                <button
                  type="button"
                  onclick={() => (wifiOpen = false)}
                  class="opacity-70 hover:opacity-100 cursor-pointer"
                >
                  ✕
                </button>
              </div>
              <input
                type="text"
                bind:value={wifiSsid}
                placeholder={i18n.t('qr.wifiSsidPh')}
                class="w-full px-2 py-1 text-xs vsc-input"
              />
              <div class="flex items-center gap-1.5">
                <input
                  type="text"
                  bind:value={wifiPass}
                  disabled={wifiEnc === 'nopass'}
                  placeholder={i18n.t('qr.wifiPassPh')}
                  class="flex-1 min-w-0 px-2 py-1 text-xs font-mono vsc-input disabled:opacity-45 disabled:cursor-not-allowed"
                />
                <select
                  bind:value={wifiEnc}
                  class="vsc-input px-1.5 py-1 text-[11px] cursor-pointer shrink-0"
                >
                  <option value="WPA">WPA/WPA2</option>
                  <option value="SAE">WPA3 (SAE)</option>
                  <option value="WEP">WEP</option>
                  <option value="nopass">{i18n.t('qr.wifiNoPass')}</option>
                </select>
              </div>
              <div class="flex items-center justify-between gap-2 pt-0.5">
                <label class="flex items-center gap-1.5 text-[11px] cursor-pointer">
                  <input type="checkbox" bind:checked={wifiHidden} />
                  <span>{i18n.t('qr.wifiHidden')}</span>
                </label>
                <button
                  type="button"
                  onclick={handleApplyWifi}
                  class="px-2 py-0.5 text-[11px] font-medium vsc-btn-primary cursor-pointer whitespace-nowrap"
                >
                  {i18n.t('qr.wifiApply')}
                </button>
              </div>
            </div>
          {/if}

          <textarea
            id="qr-input"
            rows="3"
            value={draft.input}
            oninput={(e) => updateDraft({ input: (e.currentTarget as HTMLTextAreaElement).value })}
            placeholder={i18n.t('qr.inputPlaceholder')}
            class="w-full px-2.5 py-1.5 text-xs font-mono vsc-input resize-y leading-relaxed"
          ></textarea>

          <div class="flex items-center justify-between gap-2 text-[11px]">
            <span class="font-mono truncate text-vsc-muted">{byteLen} / {maxBytes} B</span>
            <span class="text-[10px] px-1.5 py-0.5 rounded shrink-0 bg-vsc-badge-bg text-vsc-badge-fg">
              {classifiedInput.label}
            </span>
          </div>
        </div>

        <!-- Style & Encoding Parameters -->
        <div class="vsc-card p-2.5 space-y-2 text-xs">
          <div class="flex items-center justify-between gap-2">
            <span class="text-vsc-muted">{i18n.t('qr.ecl')}</span>
            <div class="flex items-center gap-1">
              {#each ECL_OPTIONS as ecl (ecl)}
                <button
                  type="button"
                  onclick={() => updateDraft({ ecl })}
                  class="px-2 py-0.5 rounded text-[11px] font-mono cursor-pointer"
                  class:bg-vsc-accent={draft.ecl === ecl}
                  class:text-vsc-accent-fg={draft.ecl === ecl}
                  class:vsc-btn-sec={draft.ecl !== ecl}
                >
                  {ecl}
                </button>
              {/each}
            </div>
          </div>

          <div class="flex items-center justify-between gap-2 pt-1.5 border-t border-vsc-border">
            <span class="text-vsc-muted">{i18n.t('qr.size')}</span>
            <div class="flex items-center gap-1">
              {#each SIZE_OPTIONS as sz (sz)}
                <button
                  type="button"
                  onclick={() => updateDraft({ size: sz })}
                  class="px-1.5 py-0.5 rounded text-[11px] font-mono cursor-pointer"
                  class:bg-vsc-accent={draft.size === sz}
                  class:text-vsc-accent-fg={draft.size === sz}
                  class:vsc-btn-sec={draft.size !== sz}
                >
                  {sz}
                </button>
              {/each}
            </div>
          </div>

          <div class="space-y-1 pt-1.5 border-t border-vsc-border">
            <div class="flex items-center justify-between text-[11px]">
              <span class="text-vsc-muted">{i18n.t('qr.margin')}</span>
              <span class="font-mono font-medium text-vsc-fg">{draft.margin}</span>
            </div>
            <input
              type="range"
              min="0"
              max="8"
              value={draft.margin}
              oninput={(e) =>
                updateDraft({ margin: Number((e.currentTarget as HTMLInputElement).value) })}
              class="w-full cursor-pointer"
            />
          </div>

          <div class="flex items-center justify-between gap-2 pt-1.5 border-t border-vsc-border">
            <div class="flex items-center gap-2 min-w-0">
              <label class="flex items-center gap-1 cursor-pointer">
                <input
                  type="color"
                  value={draft.fgColor}
                  oninput={(e) =>
                    updateDraft({ fgColor: (e.currentTarget as HTMLInputElement).value })}
                  class="w-5 h-5 rounded border-0 bg-transparent cursor-pointer p-0"
                />
                <span class="text-[11px] text-vsc-muted">{i18n.t('qr.fgColor')}</span>
              </label>
              <label class="flex items-center gap-1 cursor-pointer">
                <input
                  type="color"
                  value={draft.bgColor}
                  oninput={(e) =>
                    updateDraft({ bgColor: (e.currentTarget as HTMLInputElement).value })}
                  class="w-5 h-5 rounded border-0 bg-transparent cursor-pointer p-0"
                />
                <span class="text-[11px] text-vsc-muted">{i18n.t('qr.bgColor')}</span>
              </label>
            </div>
            <button
              type="button"
              onclick={() => updateDraft({ fgColor: '#000000', bgColor: '#ffffff' })}
              class="px-2 py-0.5 rounded text-[11px] vsc-btn-sec cursor-pointer whitespace-nowrap shrink-0"
            >
              {i18n.t('qr.resetColors')}
            </button>
          </div>

          {#if contrastInfo.inverted}
            <div class="text-[11px] px-2 py-1.5 rounded vsc-banner-warn leading-snug">
              {i18n.t('qr.contrastInverted')}
            </div>
          {:else if contrastInfo.ratio < 3.0}
            <div class="text-[11px] px-2 py-1.5 rounded vsc-banner-warn leading-snug">
              {i18n.t('qr.contrastLow', { ratio: contrastInfo.ratio })}
            </div>
          {/if}
        </div>
      </div>

      <!-- Right Column: Live Preview & Export -->
      <div class="space-y-2.5 min-w-0">
        <div class="vsc-card p-3 space-y-2.5">
          <div class="flex items-center justify-between gap-2 text-[11px]">
            <span class="font-medium truncate text-vsc-fg">{i18n.t('qr.previewTitle')}</span>
            <span class="font-mono text-[10px] px-1.5 py-0.5 rounded shrink-0 bg-vsc-sidebar text-vsc-muted">
              {encoded
                ? `v${encoded.version} · ${encoded.size}×${encoded.size} · ${encoded.ecl} · ${draft.size}px`
                : capacityExceeded
                  ? 'ERR'
                  : '--'}
            </span>
          </div>

          <div class="flex items-center justify-center p-3 rounded-md border border-vsc-border qr-checker-tray">
            <canvas
              bind:this={previewCanvas}
              width={draft.size}
              height={draft.size}
              class="w-44 h-44 max-w-full aspect-square rounded shadow-sm qr-canvas-pixelated"
              class:hidden={!encoded}
            ></canvas>
            {#if !draft.input.trim()}
              <div class="py-10 text-center text-xs text-slate-600 px-3">
                {i18n.t('qr.emptyHint')}
              </div>
            {/if}
          </div>

          {#if capacityExceeded}
            <div class="text-xs text-vsc-error px-2 py-1.5 rounded border border-vsc-error bg-vsc-sidebar">
              {i18n.t('qr.capacityExceeded', { bytes: byteLen, max: maxBytes, ecl: draft.ecl })}
            </div>
          {/if}

          <div class="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={!encoded}
              onclick={handleSavePng}
              class="py-1.5 px-2 text-xs font-medium vsc-btn-primary cursor-pointer truncate disabled:opacity-40"
            >
              {i18n.t('qr.savePng')}
            </button>
            <button
              type="button"
              disabled={!encoded}
              onclick={handleSaveSvg}
              class="py-1.5 px-2 text-xs font-medium vsc-btn-sec cursor-pointer truncate disabled:opacity-40"
            >
              {i18n.t('qr.saveSvg')}
            </button>
            <button
              type="button"
              disabled={!encoded}
              onclick={handleCopyPng}
              class="py-1.5 px-2 text-xs vsc-btn-sec cursor-pointer truncate disabled:opacity-40"
            >
              {i18n.t('qr.copyPng')}
            </button>
            <button
              type="button"
              disabled={!encoded}
              onclick={handleCopySvg}
              class="py-1.5 px-2 text-xs vsc-btn-sec cursor-pointer truncate disabled:opacity-40"
            >
              {i18n.t('qr.copySvg')}
            </button>
            <button
              type="button"
              disabled={!encoded}
              onclick={handleInsertDataUrl}
              class="py-1.5 px-2 text-xs vsc-btn-sec cursor-pointer truncate disabled:opacity-40"
            >
              {i18n.t('qr.insertDataUrl')}
            </button>
            <button
              type="button"
              disabled={!encoded}
              onclick={handleInsertAscii}
              class="py-1.5 px-2 text-xs vsc-btn-sec cursor-pointer truncate disabled:opacity-40"
            >
              {i18n.t('qr.insertAscii')}
            </button>
          </div>

          <button
            type="button"
            disabled={!encoded}
            onclick={handleSendToRead}
            class="w-full py-1.5 px-2 text-[11px] font-medium rounded border border-vsc-focus bg-vsc-hover text-vsc-fg cursor-pointer transition-colors disabled:opacity-40"
          >
            {i18n.t('qr.sendToRead')}
          </button>
        </div>
      </div>
    </div>
  {:else}
    <!-- Read / Decode View -->
    <div class="grid gap-2.5" class:grid-cols-2={isWide} class:grid-cols-1={!isWide}>
      <!-- Left Column: Input Sources & Preprocessing -->
      <div class="space-y-2.5 min-w-0">
        <div class="vsc-card p-2.5 space-y-2">
          <div
            role="button"
            tabindex="0"
            onclick={() => fileInputEl?.click()}
            onkeydown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputEl?.click();
              }
            }}
            ondragover={(e) => {
              e.preventDefault();
              dropActive = true;
            }}
            ondragleave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                dropActive = false;
              }
            }}
            ondrop={handleDrop}
            class="rounded-md border-2 border-dashed p-3.5 text-center space-y-1.5 cursor-pointer transition-colors bg-vsc-sidebar"
            class:border-vsc-focus={dropActive}
            class:border-vsc-border={!dropActive}
          >
            <div class="text-lg leading-none opacity-85 pointer-events-none">📷</div>
            <div class="text-xs font-medium text-vsc-fg pointer-events-none">{i18n.t('qr.dropTitle')}</div>
            <div class="text-[10px] text-vsc-muted pointer-events-none">{i18n.t('qr.dropSub')}</div>
            <input
              bind:this={fileInputEl}
              type="file"
              accept="image/*,.svg"
              class="hidden"
              onchange={(e) => {
                const input = e.currentTarget as HTMLInputElement;
                decodeFromFile(input.files?.[0] ?? null);
                input.value = '';
              }}
            />
          </div>

          <div class="flex flex-wrap items-center gap-1.5 pt-0.5">
            <button
              type="button"
              onclick={() => fileInputEl?.click()}
              class="px-2 py-1 text-[11px] vsc-btn-primary cursor-pointer whitespace-nowrap"
            >
              {i18n.t('qr.pickFile')}
            </button>
            <button
              type="button"
              onclick={() => handleRunDemo('url')}
              class="px-2 py-1 text-[11px] vsc-btn-sec cursor-pointer whitespace-nowrap"
            >
              {i18n.t('qr.demoUrl')}
            </button>
            <button
              type="button"
              onclick={() => handleRunDemo('wifi')}
              class="px-2 py-1 text-[11px] vsc-btn-sec cursor-pointer whitespace-nowrap"
            >
              {i18n.t('qr.demoWifi')}
            </button>
            <button
              type="button"
              onclick={() => handleRunDemo('inv')}
              class="px-2 py-1 text-[11px] vsc-btn-sec cursor-pointer whitespace-nowrap"
            >
              {i18n.t('qr.demoInverted')}
            </button>
          </div>

          <!-- Invert Preprocessing Toggle -->
          <div class="flex items-center justify-between gap-2 pt-2 border-t border-vsc-border text-xs">
            <div class="min-w-0">
              <div class="font-medium truncate text-vsc-fg">{i18n.t('qr.invertLabel')}</div>
              <div class="text-[10px] truncate text-vsc-muted">{i18n.t('qr.invertDesc')}</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={draft.readInvert}
              aria-label={i18n.t('qr.invertLabel')}
              data-checked={draft.readInvert}
              onclick={handleToggleInvert}
              class="vsc-toggle"
            >
              <span class="vsc-toggle-knob"></span>
            </button>
          </div>

          <!-- Data URL Decode -->
          <details class="pt-1.5 border-t border-vsc-border text-xs">
            <summary class="cursor-pointer select-none text-[11px] font-medium text-vsc-muted">
              {i18n.t('qr.dataUrlSummary')}
            </summary>
            <div class="mt-2 space-y-1.5">
              <textarea
                rows="2"
                bind:value={dataUrlInput}
                placeholder="data:image/png;base64,..."
                class="w-full px-2 py-1 text-[11px] font-mono vsc-input resize-none"
              ></textarea>
              <button
                type="button"
                onclick={handleDecodeDataUrlInput}
                class="px-2.5 py-1 text-[11px] font-medium vsc-btn-sec cursor-pointer"
              >
                {i18n.t('qr.decodeDataUrl')}
              </button>
            </div>
          </details>
        </div>
      </div>

      <!-- Right Column: Preview Canvas & Decoded Result -->
      <div class="space-y-2.5 min-w-0">
        <div class="vsc-card p-2.5 space-y-2" class:hidden={!lastReadImage}>
          <div class="flex items-center justify-between gap-2 text-[11px]">
            <span class="truncate font-medium text-vsc-fg">
              {lastReadFileName || 'image.png'}
            </span>
            {#if readResult}
              <span
                class="text-[10px] px-1.5 py-0.5 rounded shrink-0 bg-vsc-sidebar"
                class:text-vsc-success={readResult.ok}
                class:text-vsc-error={!readResult.ok}
              >
                {readResult.ok
                  ? i18n.t(readResult.inverted ? 'qr.readSuccessInv' : 'qr.readSuccess')
                  : i18n.t('qr.readFailed')}
              </span>
            {/if}
          </div>
          <div class="flex items-center justify-center p-2 rounded border border-vsc-border bg-vsc-sidebar overflow-hidden">
            <canvas bind:this={readCanvas} class="max-h-44 max-w-full rounded"></canvas>
          </div>
        </div>

        {#if !readResult}
          <div class="vsc-card p-3 text-xs text-center text-vsc-muted">
            {i18n.t('qr.readEmpty')}
          </div>
        {:else if !readResult.ok}
          <div class="vsc-card p-2.5 space-y-1.5 border border-vsc-error">
            <div class="text-xs font-semibold text-vsc-error">✕ {i18n.t('qr.readFailed')}</div>
            <div class="text-[11px] leading-relaxed text-vsc-muted">
              {i18n.t('qr.readFailedHint')}
            </div>
          </div>
        {:else}
          <div class="vsc-card p-2.5 space-y-2 border border-vsc-focus">
            <div class="flex items-center justify-between gap-2 text-[11px]">
              <span class="font-semibold text-vsc-success">
                ✓ {i18n.t(readResult.inverted ? 'qr.readSuccessInv' : 'qr.readSuccess')}
              </span>
              <div class="flex items-center gap-1.5">
                {#if readClassified}
                  <span class="font-mono text-[10px] px-1.5 py-0.5 rounded bg-vsc-badge-bg text-vsc-badge-fg">
                    {readClassified.label}
                  </span>
                {/if}
                <span class="font-mono text-[10px] text-vsc-muted">{readBytes} B</span>
              </div>
            </div>

            {#if readClassified?.kind === 'wifi' && readClassified.wifi}
              {@const wifi = readClassified.wifi}
              <div class="p-2 rounded border border-vsc-border bg-vsc-sidebar space-y-1 text-xs">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-vsc-muted">{i18n.t('qr.wifiSsid')}</span>
                  <span class="font-mono font-medium select-all text-vsc-fg">{wifi.ssid}</span>
                </div>
                <div class="flex items-center justify-between gap-2">
                  <span class="text-vsc-muted">{i18n.t('qr.wifiEnc')}</span>
                  <span class="font-mono text-vsc-fg">{wifi.type}</span>
                </div>
                {#if wifi.password}
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-vsc-muted">{i18n.t('qr.wifiPass')}</span>
                    <div class="flex items-center gap-1.5 min-w-0">
                      <code class="font-mono truncate select-all text-vsc-fg">{wifi.password}</code>
                      <button
                        type="button"
                        onclick={() => onCopy(wifi.password)}
                        class="px-1.5 py-0.5 text-[10px] vsc-btn-sec cursor-pointer shrink-0"
                        title={i18n.t('common.copy')}
                      >
                        📋
                      </button>
                    </div>
                  </div>
                {/if}
              </div>
            {/if}

            <pre class="m-0 p-2 rounded text-xs font-mono whitespace-pre-wrap break-all select-all max-h-36 overflow-y-auto bg-vsc-sidebar text-vsc-fg">{readResult.text}</pre>

            <div class="flex flex-wrap items-center gap-1.5 pt-0.5">
              <button
                type="button"
                onclick={() => readResult?.ok && onInsert(readResult.text)}
                class="px-2 py-1 text-[11px] vsc-btn-primary cursor-pointer whitespace-nowrap"
              >
                ↵ {i18n.t('common.insert')}
              </button>
              <button
                type="button"
                onclick={() => readResult?.ok && onCopy(readResult.text)}
                class="px-2 py-1 text-[11px] vsc-btn-sec cursor-pointer whitespace-nowrap"
              >
                📋 {i18n.t('common.copy')}
              </button>
              <button
                type="button"
                onclick={() =>
                  readResult?.ok && updateDraft({ mode: 'gen', input: readResult.text })}
                class="px-2 py-1 text-[11px] vsc-btn-sec cursor-pointer whitespace-nowrap"
              >
                {i18n.t('qr.sendToGen')}
              </button>
              {#if readClassified?.kind === 'url'}
                <button
                  type="button"
                  onclick={() => readResult?.ok && onJumpToTool('url', readResult.text.trim())}
                  class="px-2 py-1 text-[11px] vsc-btn-primary cursor-pointer whitespace-nowrap"
                >
                  {i18n.t('qr.parseUrl')}
                </button>
                <button
                  type="button"
                  onclick={() => readResult?.ok && onOpenExternalUrl(readResult.text.trim())}
                  class="px-2 py-1 text-[11px] vsc-btn-sec cursor-pointer whitespace-nowrap"
                >
                  {i18n.t('qr.openUrl')}
                </button>
              {:else if readClassified?.kind === 'timestamp' || readClassified?.kind === 'uuid' || readClassified?.kind === 'json'}
                {@const targetKind = readClassified.kind}
                <button
                  type="button"
                  onclick={() =>
                    readResult?.ok && onJumpToTool(targetKind, readResult.text.trim())}
                  class="px-2 py-1 text-[11px] vsc-btn-primary cursor-pointer whitespace-nowrap"
                >
                  {i18n.t('qr.openInTool', {
                    tool: i18n.t(
                      targetKind === 'timestamp'
                        ? 'nav.timestamp'
                        : targetKind === 'uuid'
                          ? 'nav.uuid'
                          : 'nav.json'
                    ),
                  })}
                </button>
              {/if}
            </div>
          </div>
        {/if}
      </div>
    </div>
  {/if}
</div>
