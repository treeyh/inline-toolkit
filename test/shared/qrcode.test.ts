import { describe, expect, it } from 'vitest';
import {
  buildQrSvg,
  buildQrUnicodeArt,
  buildWifiPayload,
  classifyQrContent,
  computeContrastInfo,
  decodeQrFromImageData,
  decodeQrMatrix,
  encodeQrMatrix,
  getMaxQrBytes,
  parseWifiPayload,
} from '../../src/shared/tools/qrcode.js';

function renderMatrixToRgba(
  modules: readonly Uint8Array[],
  scale: number,
  margin: number,
  fg: [number, number, number],
  bg: [number, number, number]
): { data: Uint8ClampedArray; width: number; height: number } {
  const size = modules.length;
  const totalMods = size + margin * 2;
  const px = totalMods * scale;
  const data = new Uint8ClampedArray(px * px * 4);
  for (let y = 0; y < px; y++) {
    const my = Math.floor(y / scale) - margin;
    for (let x = 0; x < px; x++) {
      const mx = Math.floor(x / scale) - margin;
      const dark = my >= 0 && my < size && mx >= 0 && mx < size && modules[my]?.[mx] === 1;
      const [r, g, b] = dark ? fg : bg;
      const idx = (y * px + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }
  return { data, width: px, height: px };
}

describe('qrcode core engine (100% offline ISO/IEC 18004)', () => {
  it('encodes and decodes UTF-8 payloads across ECL levels and rejects payloads over capacity', () => {
    const sample = 'https://inline-toolkit.dev/orders/ord_88920?msg=你好🚀';
    for (const ecl of ['L', 'M', 'Q', 'H'] as const) {
      const enc = encodeQrMatrix(sample, ecl);
      expect(enc).not.toBeNull();
      expect(enc!.ecl).toBe(ecl);
      expect(enc!.size).toBe(enc!.version * 4 + 17);

      const decoded = decodeQrMatrix(enc!.modules);
      expect(decoded).toEqual({
        text: sample,
        version: enc!.version,
        ecl,
      });
    }

    const maxH = getMaxQrBytes('H');
    expect(encodeQrMatrix('a'.repeat(maxH), 'H')).not.toBeNull();
    expect(encodeQrMatrix('a'.repeat(maxH + 1), 'H')).toBeNull();
  });

  it('decodes normal and inverted RGBA pixel buffers offline via jsqr', () => {
    const text = '019a9f82-3b1c-7d2a-8e4f-1a2b3c4d5e6f';
    const enc = encodeQrMatrix(text, 'M')!;

    // Standard black-on-white
    const normalImg = renderMatrixToRgba(enc.modules, 8, 4, [0, 0, 0], [255, 255, 255]);
    const normalRes = decodeQrFromImageData(normalImg.data, normalImg.width, normalImg.height, false);
    expect(normalRes?.data).toBe(text);
    expect(decodeQrFromImageData(normalImg.data, normalImg.width, normalImg.height, true)).toBeNull();

    // Inverted white-on-dark
    const invImg = renderMatrixToRgba(enc.modules, 8, 4, [255, 255, 255], [17, 24, 39]);
    expect(decodeQrFromImageData(invImg.data, invImg.width, invImg.height, false)).toBeNull();
    const invRes = decodeQrFromImageData(invImg.data, invImg.width, invImg.height, true);
    expect(invRes?.data).toBe(text);
  });

  it('decodes a QR code embedded off-center inside a non-square screenshot with surrounding border chrome', () => {
    const text = 'https://inline-toolkit.dev/qr?ok=1';
    const enc = encodeQrMatrix(text, 'M')!;
    const qrImg = renderMatrixToRgba(enc.modules, 6, 4, [0, 0, 0], [255, 255, 255]);

    const width = qrImg.width + 160;
    const height = qrImg.height + 100;
    const data = new Uint8ClampedArray(width * height * 4);
    // Light gray background with a dark top bar simulating a real screenshot
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4;
        const isHeader = y < 28;
        data[idx] = isHeader ? 30 : 240;
        data[idx + 1] = isHeader ? 32 : 240;
        data[idx + 2] = isHeader ? 36 : 240;
        data[idx + 3] = 255;
      }
    }
    const offsetX = 110;
    const offsetY = 54;
    for (let y = 0; y < qrImg.height; y++) {
      for (let x = 0; x < qrImg.width; x++) {
        const src = (y * qrImg.width + x) * 4;
        const dst = ((offsetY + y) * width + (offsetX + x)) * 4;
        data[dst] = qrImg.data[src]!;
        data[dst + 1] = qrImg.data[src + 1]!;
        data[dst + 2] = qrImg.data[src + 2]!;
        data[dst + 3] = 255;
      }
    }

    const res = decodeQrFromImageData(data, width, height, false);
    expect(res?.data).toBe(text);
    expect(res?.location.topLeftCorner.x).toBeGreaterThanOrEqual(offsetX);
    expect(res?.location.topLeftCorner.y).toBeGreaterThanOrEqual(offsetY);
  });

  it('generates crisp SVG markup and compact Unicode half-block art', () => {
    const enc = encodeQrMatrix('Inline Toolkit', 'M')!;
    const svg = buildQrSvg(enc, 256, 4, '#000000', '#ffffff');
    expect(svg).toContain('viewBox="0 0 29 29"');
    expect(svg).toContain('fill="#000000"');
    expect(svg).toContain('fill="#ffffff"');

    const art = buildQrUnicodeArt(enc, 1);
    const lines = art.split('\n');
    expect(lines.length).toBe(Math.ceil((enc.size + 2) / 2));
    expect(art).toMatch(/[█▀▄ ]/);

    // Malformed / injected colors must be sanitized to safe #rrggbb hex in SVG and contrast checks
    const injectedSvg = buildQrSvg(enc, 128, 2, '" onload="alert(1)', '#fff');
    expect(injectedSvg).not.toContain('onload=');
    expect(injectedSvg).toContain('fill="#000000"');
    expect(injectedSvg).toContain('fill="#ffffff"');

    // Invalid 8-char hex must fall back cleanly instead of shifting R channel into G
    expect(computeContrastInfo('#ff0000ff', '#ffffff')).toEqual({ ratio: 21, inverted: false });
  });

  it('builds and parses escaped Wi-Fi payloads, classifies QR content, and checks contrast', () => {
    const wifiPayload = buildWifiPayload({
      type: 'WPA',
      ssid: 'Office;5G',
      password: 'P@ss:word\\1',
      hidden: true,
    });
    expect(wifiPayload).toBe('WIFI:T:WPA;S:Office\\;5G;P:P@ss\\:word\\\\1;H:true;;');
    expect(parseWifiPayload(wifiPayload)).toEqual({
      type: 'WPA',
      ssid: 'Office;5G',
      password: 'P@ss:word\\1',
      hidden: true,
    });

    expect(classifyQrContent('https://inline-toolkit.dev').kind).toBe('url');
    expect(classifyQrContent(wifiPayload).kind).toBe('wifi');
    expect(classifyQrContent('019a9f82-3b1c-7d2a-8e4f-1a2b3c4d5e6f').kind).toBe('uuid');
    expect(classifyQrContent('1764310700').kind).toBe('timestamp');
    expect(classifyQrContent('{"ok":true}').kind).toBe('json');
    expect(classifyQrContent('dev@example.com').kind).toBe('email');

    expect(computeContrastInfo('#000000', '#ffffff')).toEqual({ ratio: 21, inverted: false });
    expect(computeContrastInfo('#ffffff', '#000000').inverted).toBe(true);
    expect(computeContrastInfo('#777777', '#999999').ratio).toBeLessThan(3);

    // Multi-line or space-suffixed text starting with http(s):// must not be classified as a pure URL
    expect(classifyQrContent('https://inline-toolkit.dev\nsecret note').kind).toBe('text');
    expect(classifyQrContent('https://inline-toolkit.dev is our docs').kind).toBe('text');

    // Wi-Fi payloads with WPA2 / SAE (WPA3) must not be mislabeled as nopass
    expect(parseWifiPayload('WIFI:T:WPA2;S:Corp5G;P:secret123;;')).toEqual({
      type: 'WPA2',
      ssid: 'Corp5G',
      password: 'secret123',
      hidden: false,
    });
    expect(parseWifiPayload('WIFI:T:SAE;S:Wifi6E;P:pass6e;H:true;;')).toEqual({
      type: 'SAE',
      ssid: 'Wifi6E',
      password: 'pass6e',
      hidden: true,
    });
  });

  it('decodes transparent-background QR images and high-version (v10+) QR codes via jsqr', () => {
    // Transparent quiet-zone / light modules (alpha = 0) composited over white
    const shortText = 'transparent-bg-qr';
    const shortEnc = encodeQrMatrix(shortText, 'M')!;
    const size = shortEnc.size;
    const margin = 4;
    const scale = 6;
    const px = (size + margin * 2) * scale;
    const rgba = new Uint8ClampedArray(px * px * 4);
    for (let y = 0; y < px; y++) {
      const my = Math.floor(y / scale) - margin;
      for (let x = 0; x < px; x++) {
        const mx = Math.floor(x / scale) - margin;
        const dark = my >= 0 && my < size && mx >= 0 && mx < size && shortEnc.modules[my]?.[mx] === 1;
        const idx = (y * px + x) * 4;
        rgba[idx] = 0;
        rgba[idx + 1] = 0;
        rgba[idx + 2] = 0;
        rgba[idx + 3] = dark ? 255 : 0;
      }
    }
    expect(decodeQrFromImageData(rgba, px, px, false)?.data).toBe(shortText);

    // High-version payload (v10+, 16-bit byte length header + version info bits + multi-block interleaving)
    const longText = 'InlineToolkit-V10-'.repeat(12);
    const longEnc = encodeQrMatrix(longText, 'Q')!;
    expect(longEnc.version).toBeGreaterThanOrEqual(10);
    const longImg = renderMatrixToRgba(longEnc.modules, 4, 4, [0, 0, 0], [255, 255, 255]);
    expect(decodeQrFromImageData(longImg.data, longImg.width, longImg.height, false)?.data).toBe(
      longText
    );
  });
});
