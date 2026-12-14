import jsQR from 'jsqr';
import { isValidHttpUrl, normalizeHexColor } from '../protocol.js';

const decodeWithJsQr: typeof jsQR =
  typeof jsQR === 'function' ? jsQR : (jsQR as unknown as { default: typeof jsQR }).default;

const utf8Encoder = new TextEncoder();
const utf8Decoder = new TextDecoder('utf-8', { fatal: false });

export type QrErrorCorrection = 'L' | 'M' | 'Q' | 'H';
export type QrSizePx = 128 | 256 | 512 | 1024;

export interface QrEncodedMatrix {
  version: number;
  size: number;
  ecl: QrErrorCorrection;
  mask: number;
  byteLength: number;
  modules: Uint8Array[];
}

export interface QrDecodedMatrix {
  text: string;
  version: number;
  ecl: QrErrorCorrection;
}

export interface QrPoint {
  x: number;
  y: number;
}

export interface QrDecodeLocation {
  topLeftCorner: QrPoint;
  topRightCorner: QrPoint;
  bottomRightCorner: QrPoint;
  bottomLeftCorner: QrPoint;
}

export interface QrImageDecodeResult {
  data: string;
  version: number;
  ecl?: QrErrorCorrection;
  location: QrDecodeLocation;
}

export interface QrWifiConfig {
  type: 'WPA' | 'WPA2' | 'SAE' | 'WEP' | 'nopass';
  ssid: string;
  password: string;
  hidden: boolean;
}

export type QrContentKind = 'url' | 'wifi' | 'uuid' | 'timestamp' | 'json' | 'email' | 'text';

export interface QrContentClassification {
  kind: QrContentKind;
  label: string;
  wifi?: QrWifiConfig;
}

export interface QrContrastInfo {
  ratio: number;
  inverted: boolean;
}

// ---- Galois Field GF(256) & Reed-Solomon ----
const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) {
      x ^= 0x11d;
    }
  }
  for (let i = 255; i < 512; i++) {
    EXP[i] = EXP[i - 255]!;
  }
}

function gfMul(a: number, b: number): number {
  return a === 0 || b === 0 ? 0 : EXP[LOG[a]! + LOG[b]!]!;
}

function rsGeneratorPoly(degree: number): number[] {
  let poly: number[] = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array<number>(poly.length + 1).fill(0);
    const factor = EXP[i]!;
    for (let j = 0; j < poly.length; j++) {
      const p = poly[j]!;
      next[j] = next[j]! ^ p;
      next[j + 1] = next[j + 1]! ^ gfMul(p, factor);
    }
    poly = next;
  }
  return poly;
}

function rsComputeRemainder(data: readonly number[], ecLen: number): Uint8Array {
  const gen = rsGeneratorPoly(ecLen);
  const rem = new Uint8Array(ecLen);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i]! ^ rem[0]!;
    for (let j = 0; j < ecLen - 1; j++) {
      rem[j] = rem[j + 1]!;
    }
    rem[ecLen - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecLen; j++) {
        rem[j] = rem[j]! ^ gfMul(gen[j + 1]!, factor);
      }
    }
  }
  return rem;
}

const MAX_QR_VERSION = 15;

const EC_CODEWORDS_PER_BLOCK: Record<QrErrorCorrection, readonly number[]> = {
  L: [0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22],
  M: [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24],
  Q: [0, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30],
  H: [0, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24],
};

const NUM_ERROR_CORRECTION_BLOCKS: Record<QrErrorCorrection, readonly number[]> = {
  L: [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6],
  M: [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10],
  Q: [0, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12],
  H: [0, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18],
};

const ECL_FORMAT_BITS: Record<QrErrorCorrection, number> = { L: 1, M: 0, Q: 3, H: 2 };
const FORMAT_TO_ECL: Record<number, QrErrorCorrection> = { 1: 'L', 0: 'M', 3: 'Q', 2: 'H' };

function getNumRawDataModules(ver: number): number {
  let result = (16 * ver + 128) * ver + 64;
  if (ver >= 2) {
    const numAlign = Math.floor(ver / 7) + 2;
    result -= (25 * numAlign - 10) * numAlign - 55;
    if (ver >= 7) {
      result -= 36;
    }
  }
  return result;
}

function getNumDataCodewords(ver: number, ecl: QrErrorCorrection): number {
  return (
    Math.floor(getNumRawDataModules(ver) / 8) -
    EC_CODEWORDS_PER_BLOCK[ecl][ver]! * NUM_ERROR_CORRECTION_BLOCKS[ecl][ver]!
  );
}

export function getMaxQrBytes(ecl: QrErrorCorrection): number {
  const dataBits = getNumDataCodewords(MAX_QR_VERSION, ecl) * 8;
  const headerBits = 4 + (MAX_QR_VERSION < 10 ? 8 : 16);
  return Math.floor((dataBits - headerBits) / 8);
}

function getAlignmentPatternPositions(ver: number): number[] {
  if (ver === 1) {
    return [];
  }
  const numAlign = Math.floor(ver / 7) + 2;
  const step = Math.ceil((ver * 4 + 4) / (numAlign * 2 - 2)) * 2;
  const res = [6];
  for (let pos = ver * 4 + 10; res.length < numAlign; pos -= step) {
    res.splice(1, 0, pos);
  }
  return res;
}

function buildFunctionPatternMask(ver: number): {
  size: number;
  isFunc: Uint8Array[];
  modules: Uint8Array[];
} {
  const size = ver * 4 + 17;
  const isFunc = Array.from({ length: size }, () => new Uint8Array(size));
  const modules = Array.from({ length: size }, () => new Uint8Array(size));
  const setFunc = (cx: number, cy: number, dark: boolean): void => {
    if (cx >= 0 && cx < size && cy >= 0 && cy < size) {
      isFunc[cy]![cx] = 1;
      modules[cy]![cx] = dark ? 1 : 0;
    }
  };

  for (let i = 0; i < size; i++) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  const drawFinder = (cx: number, cy: number): void => {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const dist = Math.max(Math.abs(dx), Math.abs(dy));
        setFunc(cx + dx, cy + dy, dist !== 2 && dist !== 4);
      }
    }
  };
  drawFinder(3, 3);
  drawFinder(size - 4, 3);
  drawFinder(3, size - 4);

  const alignPos = getAlignmentPatternPositions(ver);
  for (let i = 0; i < alignPos.length; i++) {
    for (let j = 0; j < alignPos.length; j++) {
      if (
        (i === 0 && j === 0) ||
        (i === 0 && j === alignPos.length - 1) ||
        (i === alignPos.length - 1 && j === 0)
      ) {
        continue;
      }
      const cx = alignPos[i]!;
      const cy = alignPos[j]!;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          setFunc(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
        }
      }
    }
  }

  for (let i = 0; i <= 5; i++) setFunc(8, i, false);
  setFunc(8, 7, false);
  setFunc(8, 8, false);
  setFunc(7, 8, false);
  for (let i = 0; i <= 5; i++) setFunc(i, 8, false);
  for (let i = 0; i < 8; i++) setFunc(size - 1 - i, 8, false);
  for (let i = 0; i < 7; i++) setFunc(8, size - 1 - i, false);
  setFunc(8, size - 8, true);

  if (ver >= 7) {
    let rem = ver;
    for (let i = 0; i < 12; i++) {
      rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    }
    const bits = (ver << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const bit = ((bits >>> i) & 1) !== 0;
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      setFunc(a, b, bit);
      setFunc(b, a, bit);
    }
  }
  return { size, isFunc, modules };
}

function drawFormatBits(
  modules: Uint8Array[],
  size: number,
  ecl: QrErrorCorrection,
  mask: number
): void {
  const data = (ECL_FORMAT_BITS[ecl] << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) {
    rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  }
  const bits = ((data << 10) | rem) ^ 0x5412;
  const getBit = (i: number): number => (((bits >>> i) & 1) !== 0 ? 1 : 0);

  for (let i = 0; i <= 5; i++) modules[i]![8] = getBit(i);
  modules[7]![8] = getBit(6);
  modules[8]![8] = getBit(7);
  modules[8]![7] = getBit(8);
  for (let i = 9; i < 15; i++) modules[8]![14 - i] = getBit(i);
  for (let i = 0; i < 8; i++) modules[8]![size - 1 - i] = getBit(i);
  for (let i = 8; i < 15; i++) modules[size - 15 + i]![8] = getBit(i);
  modules[size - 8]![8] = 1;
}

function maskBit(mask: number, cx: number, cy: number): boolean {
  switch (mask) {
    case 0:
      return (cx + cy) % 2 === 0;
    case 1:
      return cy % 2 === 0;
    case 2:
      return cx % 3 === 0;
    case 3:
      return (cx + cy) % 3 === 0;
    case 4:
      return (Math.floor(cy / 2) + Math.floor(cx / 3)) % 2 === 0;
    case 5:
      return ((cx * cy) % 2) + ((cx * cy) % 3) === 0;
    case 6:
      return (((cx * cy) % 2) + ((cx * cy) % 3)) % 2 === 0;
    case 7:
      return (((cx + cy) % 2) + ((cx * cy) % 3)) % 2 === 0;
    default:
      return false;
  }
}

function computePenalty(modules: readonly Uint8Array[], size: number): number {
  let penalty = 0;
  for (let y = 0; y < size; y++) {
    const row = modules[y]!;
    let c = row[0]!;
    let len = 1;
    for (let cx = 1; cx < size; cx++) {
      if (row[cx] === c) {
        len++;
        if (len === 5) penalty += 3;
        else if (len > 5) penalty += 1;
      } else {
        c = row[cx]!;
        len = 1;
      }
    }
  }
  for (let cx = 0; cx < size; cx++) {
    let c = modules[0]![cx]!;
    let len = 1;
    for (let y = 1; y < size; y++) {
      if (modules[y]![cx] === c) {
        len++;
        if (len === 5) penalty += 3;
        else if (len > 5) penalty += 1;
      } else {
        c = modules[y]![cx]!;
        len = 1;
      }
    }
  }
  for (let y = 0; y < size - 1; y++) {
    for (let cx = 0; cx < size - 1; cx++) {
      const c = modules[y]![cx]!;
      if (
        c === modules[y]![cx + 1] &&
        c === modules[y + 1]![cx] &&
        c === modules[y + 1]![cx + 1]
      ) {
        penalty += 3;
      }
    }
  }
  let dark = 0;
  for (let y = 0; y < size; y++) {
    const row = modules[y]!;
    for (let cx = 0; cx < size; cx++) {
      dark += row[cx]!;
    }
  }
  const total = size * size;
  penalty += Math.max(0, Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1) * 10;
  return penalty;
}

export function encodeQrMatrix(
  text: string,
  ecl: QrErrorCorrection = 'M'
): QrEncodedMatrix | null {
  const bytes = utf8Encoder.encode(text);
  let version = -1;
  for (let v = 1; v <= MAX_QR_VERSION; v++) {
    const neededBits = 4 + (v < 10 ? 8 : 16) + bytes.length * 8;
    if (neededBits <= getNumDataCodewords(v, ecl) * 8) {
      version = v;
      break;
    }
  }
  if (version === -1) {
    return null;
  }

  const dataCapacity = getNumDataCodewords(version, ecl);
  const bits: number[] = [];
  const pushBits = (val: number, len: number): void => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >>> i) & 1);
    }
  };
  pushBits(0b0100, 4);
  pushBits(bytes.length, version < 10 ? 8 : 16);
  for (let i = 0; i < bytes.length; i++) {
    pushBits(bytes[i]!, 8);
  }
  pushBits(0, Math.min(4, dataCapacity * 8 - bits.length));
  while (bits.length % 8 !== 0) {
    bits.push(0);
  }

  const dataCodewords: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let val = 0;
    for (let j = 0; j < 8; j++) {
      val = (val << 1) | bits[i + j]!;
    }
    dataCodewords.push(val);
  }
  let padToggle = 0;
  while (dataCodewords.length < dataCapacity) {
    dataCodewords.push(padToggle === 0 ? 0xec : 0x11);
    padToggle ^= 1;
  }

  const numBlocks = NUM_ERROR_CORRECTION_BLOCKS[ecl][version]!;
  const blockEcLen = EC_CODEWORDS_PER_BLOCK[ecl][version]!;
  const rawCodewords = Math.floor(getNumRawDataModules(version) / 8);
  const numShortBlocks = numBlocks - (rawCodewords % numBlocks);
  const shortBlockLen = Math.floor(rawCodewords / numBlocks);

  const blocks: Array<{ dat: number[]; ec: number[] }> = [];
  let offset = 0;
  for (let i = 0; i < numBlocks; i++) {
    const datLen = shortBlockLen - blockEcLen + (i < numShortBlocks ? 0 : 1);
    const dat = dataCodewords.slice(offset, offset + datLen);
    offset += datLen;
    blocks.push({ dat, ec: Array.from(rsComputeRemainder(dat, blockEcLen)) });
  }

  const allCodewords: number[] = [];
  const maxDatLen = shortBlockLen - blockEcLen + (numShortBlocks < numBlocks ? 1 : 0);
  for (let i = 0; i < maxDatLen; i++) {
    for (let j = 0; j < numBlocks; j++) {
      const blk = blocks[j]!;
      if (i < blk.dat.length) {
        allCodewords.push(blk.dat[i]!);
      }
    }
  }
  for (let i = 0; i < blockEcLen; i++) {
    for (let j = 0; j < numBlocks; j++) {
      allCodewords.push(blocks[j]!.ec[i]!);
    }
  }

  const { size, isFunc, modules } = buildFunctionPatternMask(version);
  let bitIdx = 0;
  const totalBits = allCodewords.length * 8;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const cx = right - j;
        const upward = ((right + 1) & 2) === 0;
        const cy = upward ? size - 1 - vert : vert;
        if (!isFunc[cy]![cx]) {
          let dark = 0;
          if (bitIdx < totalBits) {
            dark = (allCodewords[bitIdx >>> 3]! >>> (7 - (bitIdx & 7))) & 1;
            bitIdx++;
          }
          modules[cy]![cx] = dark;
        }
      }
    }
  }

  let bestMask = 0;
  let bestPenalty = Infinity;
  let bestModules: Uint8Array[] = modules;
  for (let m = 0; m < 8; m++) {
    const cand = modules.map((row) => Uint8Array.from(row));
    for (let cy = 0; cy < size; cy++) {
      for (let cx = 0; cx < size; cx++) {
        if (!isFunc[cy]![cx] && maskBit(m, cx, cy)) {
          cand[cy]![cx] = cand[cy]![cx]! ^ 1;
        }
      }
    }
    drawFormatBits(cand, size, ecl, m);
    const p = computePenalty(cand, size);
    if (p < bestPenalty) {
      bestPenalty = p;
      bestMask = m;
      bestModules = cand;
    }
  }

  return { version, size, ecl, mask: bestMask, byteLength: bytes.length, modules: bestModules };
}

function isValidFormatBch(unmasked15: number): boolean {
  let check = unmasked15;
  for (let i = 14; i >= 10; i--) {
    if ((check >>> i) & 1) {
      check ^= 0x537 << (i - 10);
    }
  }
  return check === 0;
}

export function decodeQrMatrix(modules: readonly Uint8Array[]): QrDecodedMatrix | null {
  const size = modules.length;
  if (size < 21 || (size - 17) % 4 !== 0) {
    return null;
  }
  const version = (size - 17) / 4;
  if (version < 1 || version > MAX_QR_VERSION) {
    return null;
  }

  // Validate top-left finder center and border
  if (!modules[0]?.[0] || !modules[3]?.[3] || modules[1]?.[1]) {
    return null;
  }

  const coords: ReadonlyArray<readonly [number, number]> = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  ];
  let fmtBits = 0;
  for (let i = 0; i < 15; i++) {
    const [cx, cy] = coords[i]!;
    if (modules[cy]?.[cx]) {
      fmtBits |= 1 << i;
    }
  }
  const unmasked = fmtBits ^ 0x5412;
  if (!isValidFormatBch(unmasked)) {
    return null;
  }

  const data5 = (unmasked >>> 10) & 0x1f;
  const ecl = FORMAT_TO_ECL[(data5 >>> 3) & 0x3];
  const mask = data5 & 0x7;
  if (!ecl) {
    return null;
  }

  const { isFunc } = buildFunctionPatternMask(version);
  const rawBits: number[] = [];
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const cx = right - j;
        const upward = ((right + 1) & 2) === 0;
        const cy = upward ? size - 1 - vert : vert;
        if (!isFunc[cy]![cx]) {
          let bit = modules[cy]?.[cx] ? 1 : 0;
          if (maskBit(mask, cx, cy)) {
            bit ^= 1;
          }
          rawBits.push(bit);
        }
      }
    }
  }

  const totalCw = Math.floor(getNumRawDataModules(version) / 8);
  const rawCodewords: number[] = [];
  for (let i = 0; i < totalCw; i++) {
    let val = 0;
    for (let b = 0; b < 8; b++) {
      val = (val << 1) | (rawBits[i * 8 + b] ?? 0);
    }
    rawCodewords.push(val);
  }

  const numBlocks = NUM_ERROR_CORRECTION_BLOCKS[ecl][version]!;
  const blockEcLen = EC_CODEWORDS_PER_BLOCK[ecl][version]!;
  const numShortBlocks = numBlocks - (totalCw % numBlocks);
  const shortDataLen = Math.floor(totalCw / numBlocks) - blockEcLen;
  const blocks: number[][] = Array.from({ length: numBlocks }, () => []);
  let idx = 0;
  for (let i = 0; i < shortDataLen + 1; i++) {
    for (let b = 0; b < numBlocks; b++) {
      if (i === shortDataLen && b < numShortBlocks) continue;
      if (idx < rawCodewords.length) {
        blocks[b]!.push(rawCodewords[idx++]!);
      }
    }
  }

  const dataBits: number[] = [];
  for (const blk of blocks) {
    for (const cw of blk) {
      for (let i = 7; i >= 0; i--) {
        dataBits.push((cw >>> i) & 1);
      }
    }
  }

  let pos = 0;
  const readBits = (n: number): number => {
    let v = 0;
    for (let i = 0; i < n; i++) {
      v = (v << 1) | (dataBits[pos++] ?? 0);
    }
    return v;
  };

  const outBytes: number[] = [];
  while (pos + 4 <= dataBits.length) {
    const mode = readBits(4);
    if (mode === 0) {
      break;
    }
    if (mode === 0b0100) {
      const lenBits = version < 10 ? 8 : 16;
      if (pos + lenBits > dataBits.length) {
        return null;
      }
      const len = readBits(lenBits);
      if (pos + len * 8 > dataBits.length) {
        return null;
      }
      for (let i = 0; i < len; i++) {
        outBytes.push(readBits(8));
      }
    } else {
      return null;
    }
  }

  return {
    text: utf8Decoder.decode(new Uint8Array(outBytes)),
    version,
    ecl,
  };
}

export function decodeQrFromImageData(
  data: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  invert = false
): QrImageDecodeResult | null {
  if (width <= 0 || height <= 0 || data.length < width * height * 4) {
    return null;
  }

  const expectedLen = width * height * 4;
  const rgba = new Uint8ClampedArray(expectedLen);
  for (let i = 0; i < expectedLen; i += 4) {
    const alpha = data[i + 3]!;
    let r: number;
    let g: number;
    let b: number;
    if (alpha === 255) {
      r = data[i]!;
      g = data[i + 1]!;
      b = data[i + 2]!;
    } else {
      const a = alpha / 255;
      const invA = 1 - a;
      r = Math.round(data[i]! * a + 255 * invA);
      g = Math.round(data[i + 1]! * a + 255 * invA);
      b = Math.round(data[i + 2]! * a + 255 * invA);
    }
    // jsqr@1.4.0's `onlyInvert` option sets `shouldInvert = false` internally and passes
    // `undefined` to `locate()`, throwing a TypeError. Invert RGB manually and use `dontInvert`.
    rgba[i] = invert ? 255 - r : r;
    rgba[i + 1] = invert ? 255 - g : g;
    rgba[i + 2] = invert ? 255 - b : b;
    rgba[i + 3] = 255;
  }

  const result = decodeWithJsQr(rgba, width, height, {
    inversionAttempts: 'dontInvert',
  });
  if (!result || !result.data) {
    return null;
  }

  return {
    data: result.data,
    version: result.version,
    location: {
      topLeftCorner: { x: result.location.topLeftCorner.x, y: result.location.topLeftCorner.y },
      topRightCorner: { x: result.location.topRightCorner.x, y: result.location.topRightCorner.y },
      bottomRightCorner: {
        x: result.location.bottomRightCorner.x,
        y: result.location.bottomRightCorner.y,
      },
      bottomLeftCorner: {
        x: result.location.bottomLeftCorner.x,
        y: result.location.bottomLeftCorner.y,
      },
    },
  };
}

// ---- SVG & Unicode Art Renderers ----
export function buildQrSvg(
  enc: QrEncodedMatrix,
  sizePx: number,
  margin: number,
  fgColor: string,
  bgColor: string
): string {
  const safeFg = normalizeHexColor(fgColor, '#000000');
  const safeBg = normalizeHexColor(bgColor, '#ffffff');
  const safeSize = Number.isFinite(sizePx) && sizePx > 0 ? Math.trunc(sizePx) : 256;
  const safeMargin = Number.isFinite(margin) && margin >= 0 ? Math.trunc(margin) : 4;
  const totalMods = enc.size + safeMargin * 2;
  const segments: string[] = [];
  for (let y = 0; y < enc.size; y++) {
    const row = enc.modules[y]!;
    for (let cx = 0; cx < enc.size; cx++) {
      if (row[cx]) {
        segments.push(`M${cx + safeMargin},${y + safeMargin}h1v1h-1z`);
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${safeSize}" height="${safeSize}" viewBox="0 0 ${totalMods} ${totalMods}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="${safeBg}"/><path d="${segments.join('')}" fill="${safeFg}"/></svg>`;
}

export function buildQrUnicodeArt(enc: QrEncodedMatrix, margin = 1): string {
  const total = enc.size + margin * 2;
  const getMod = (cx: number, cy: number): boolean => {
    const mx = cx - margin;
    const my = cy - margin;
    return mx >= 0 && my >= 0 && mx < enc.size && my < enc.size && enc.modules[my]![mx] === 1;
  };
  const lines: string[] = [];
  for (let y = 0; y < total; y += 2) {
    let line = '';
    for (let cx = 0; cx < total; cx++) {
      const top = getMod(cx, y);
      const bot = y + 1 < total ? getMod(cx, y + 1) : false;
      line += top && bot ? '█' : top ? '▀' : bot ? '▄' : ' ';
    }
    lines.push(line);
  }
  return lines.join('\n');
}

// ---- Wi-Fi, Content Classification & WCAG Contrast ----
export function escapeWifiField(val: string): string {
  return val.replace(/([\\;,:"])/g, '\\$1');
}

export function unescapeWifiField(val: string): string {
  return val.replace(/\\([\\;,:"])/g, '$1');
}

export function buildWifiPayload(cfg: QrWifiConfig): string {
  const ssid = escapeWifiField(cfg.ssid.trim());
  const passPart = cfg.type !== 'nopass' ? `P:${escapeWifiField(cfg.password)};` : '';
  const hiddenPart = cfg.hidden ? 'H:true;' : '';
  return `WIFI:T:${cfg.type};S:${ssid};${passPart}${hiddenPart};`;
}

export function parseWifiPayload(text: string): QrWifiConfig | null {
  if (!/^WIFI:/i.test(text)) {
    return null;
  }
  const body = text.slice(5);
  const fields: Record<string, string> = {};
  const regex = /([TSPH]):((?:\\.|[^;])*);/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(body)) !== null) {
    const key = m[1];
    const val = m[2];
    if (key && val !== undefined) {
      fields[key] = unescapeWifiField(val);
    }
  }
  if (!fields.S) {
    return null;
  }
  const rawUpper = (fields.T ?? '').trim().toUpperCase();
  const type: QrWifiConfig['type'] =
    rawUpper === 'WEP'
      ? 'WEP'
      : rawUpper === 'SAE' || rawUpper === 'WPA3'
        ? 'SAE'
        : rawUpper === 'WPA2'
          ? 'WPA2'
          : rawUpper === 'WPA' || rawUpper === 'WPA/WPA2'
            ? 'WPA'
            : rawUpper === 'NOPASS' || (!rawUpper && !fields.P)
              ? 'nopass'
              : 'WPA';
  return {
    type,
    ssid: fields.S,
    password: fields.P ?? '',
    hidden: fields.H === 'true',
  };
}

export function classifyQrContent(text: string): QrContentClassification {
  const trimmed = text.trim();
  if (!trimmed) {
    return { kind: 'text', label: 'TEXT' };
  }
  if (isValidHttpUrl(trimmed)) {
    return { kind: 'url', label: 'URL' };
  }
  const wifi = parseWifiPayload(trimmed);
  if (wifi) {
    return { kind: 'wifi', label: 'Wi-Fi', wifi };
  }
  if (
    /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(trimmed)
  ) {
    return { kind: 'uuid', label: 'UUID' };
  }
  if (/^\d{10}$|^\d{13}$|^\d{16}$|^\d{19}$/.test(trimmed)) {
    return { kind: 'timestamp', label: 'TIMESTAMP' };
  }
  if (
    (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
    (trimmed.startsWith('[') && trimmed.endsWith(']'))
  ) {
    try {
      JSON.parse(trimmed);
      return { kind: 'json', label: 'JSON' };
    } catch {
      // Fall through to text
    }
  }
  if (/^mailto:|^[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(trimmed)) {
    return { kind: 'email', label: 'EMAIL' };
  }
  return { kind: 'text', label: 'TEXT' };
}

function hexToRgb(hex: string, fallback = '#000000'): { r: number; g: number; b: number } {
  const normalized = normalizeHexColor(hex, fallback).slice(1);
  const num = parseInt(normalized, 16);
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

function relativeLuminance(rgb: { r: number; g: number; b: number }): number {
  const norm = [rgb.r, rgb.g, rgb.b].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * norm[0]! + 0.7152 * norm[1]! + 0.0722 * norm[2]!;
}

export function computeContrastInfo(fgHex: string, bgHex: string): QrContrastInfo {
  const l1 = relativeLuminance(hexToRgb(fgHex, '#000000'));
  const l2 = relativeLuminance(hexToRgb(bgHex, '#ffffff'));
  const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  return { ratio: Number(ratio.toFixed(2)), inverted: l1 > l2 };
}
