export type RadixTab = 'conv' | 'bit';
export type RadixInputBaseMode = 'auto' | '2' | '8' | '10' | '16' | '32' | '36' | '62' | 'custom';
export type RadixBitWidth = 8 | 16 | 32 | 64;
export type RadixBitOp = 'AND' | 'OR' | 'XOR' | 'NOT' | 'SHL' | 'SAR' | 'SHR' | 'ROL' | 'ROR';

export type ParsedRadixResult =
  | { ok: true; value: bigint; base: number }
  | { ok: false; empty: boolean; base?: number; badBase?: boolean; tooLarge?: boolean };

export interface FormatBigIntBaseOptions {
  upper?: boolean;
  prefix?: boolean;
  group?: boolean;
}

export interface SignedBitMetrics {
  signedBitLen: number;
  byteLen: number;
  exceedsSafeInteger: boolean;
}

export interface FixedWidthRow {
  width: RadixBitWidth;
  signedStr: string;
  unsignedStr: string;
  overflow: boolean;
}

export interface EndianBytesPreview {
  bigEndian: string;
  littleEndian: string;
}

export interface BitwiseEvalResult {
  result: bigint;
  hex: string;
  dec: string;
  oct: string;
  bin: string;
  visualLines: string[];
  shiftOrRotAmount: number;
}

const RADIX_ALPHABET_36 = '0123456789abcdefghijklmnopqrstuvwxyz';
const RADIX_ALPHABET_62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

export const RADIX_DEMOS: readonly string[] = [
  '0xDEADBEEF',
  '0o755',
  '9007199254740993',
  '0b1101_1010_0101_1111',
  '-42',
];

export const MAX_SAFE_BIG = BigInt(Number.MAX_SAFE_INTEGER);
export const MAX_RADIX_INPUT_DIGITS = 2048;

export function parseValidCustomBase(rawBase: string | number | undefined): number | null {
  const s = String(rawBase ?? '').trim();
  if (!/^\d+$/.test(s)) return null;
  const n = Number(s);
  return Number.isInteger(n) && n >= 2 && n <= 62 ? n : null;
}

export function groupDigitsFromRight(str: string, chunkSize: number, sep: string): string {
  if (str.length <= chunkSize) return str;
  const parts: string[] = [];
  let end = str.length;
  while (end > 0) {
    const start = Math.max(0, end - chunkSize);
    parts.push(str.slice(start, end));
    end = start;
  }
  return parts.reverse().join(sep);
}

export function parseBigIntRadix(
  rawInput: string,
  modeBase: RadixInputBaseMode = 'auto',
  customBase?: string | number
): ParsedRadixResult {
  let base = 10;
  if (modeBase !== 'auto') {
    if (modeBase === 'custom') {
      const validBase = parseValidCustomBase(customBase);
      if (validBase === null) return { ok: false, empty: false, badBase: true };
      base = validBase;
    } else {
      base = Number(modeBase);
    }
  }

  const trimmed = rawInput.trim();
  if (!trimmed) return { ok: false, empty: true, base };

  const cleaned = trimmed.replace(/[_\s,]/g, '');
  let sign = 1n;
  let body = cleaned;
  if (body.startsWith('-')) {
    sign = -1n;
    body = body.slice(1);
  } else if (body.startsWith('+')) {
    body = body.slice(1);
  }
  if (!body) return { ok: false, empty: false, base };

  if (modeBase === 'auto') {
    if (/^0[xX]/.test(body)) {
      base = 16;
      body = body.slice(2);
    } else if (/^0[bB]/.test(body)) {
      base = 2;
      body = body.slice(2);
    } else if (/^0[oO]/.test(body)) {
      base = 8;
      body = body.slice(2);
    } else {
      base = 10;
    }
  } else {
    if (base === 16 && /^0[xX]/.test(body)) body = body.slice(2);
    else if (base === 2 && /^0[bB]/.test(body)) body = body.slice(2);
    else if (base === 8 && /^0[oO]/.test(body)) body = body.slice(2);
  }
  if (!body) return { ok: false, empty: false, base };
  if (body.length > MAX_RADIX_INPUT_DIGITS) {
    return { ok: false, empty: false, tooLarge: true, base };
  }

  let acc = 0n;
  if (base === 16) {
    if (!/^[0-9a-fA-F]+$/.test(body)) return { ok: false, empty: false, base };
    acc = BigInt(`0x${body}`);
  } else if (base === 2) {
    if (!/^[01]+$/.test(body)) return { ok: false, empty: false, base };
    acc = BigInt(`0b${body}`);
  } else if (base === 8) {
    if (!/^[0-7]+$/.test(body)) return { ok: false, empty: false, base };
    acc = BigInt(`0o${body}`);
  } else if (base === 10) {
    if (!/^[0-9]+$/.test(body)) return { ok: false, empty: false, base };
    acc = BigInt(body);
  } else {
    const bigBase = BigInt(base);
    for (let i = 0; i < body.length; i++) {
      const ch = body[i]!;
      const digit =
        base <= 36
          ? RADIX_ALPHABET_36.indexOf(ch.toLowerCase())
          : RADIX_ALPHABET_62.indexOf(ch);
      if (digit < 0 || digit >= base) {
        return { ok: false, empty: false, base };
      }
      acc = acc * bigBase + BigInt(digit);
    }
  }

  return { ok: true, value: sign < 0n ? -acc : acc, base };
}

export function formatBigIntBase(
  val: bigint,
  base: number,
  opts: FormatBigIntBaseOptions = {}
): string {
  if (!Number.isInteger(base) || base < 2 || base > 62) {
    throw new RangeError(`Invalid radix base: ${base}`);
  }
  const { upper = true, prefix = false, group = false } = opts;
  const neg = val < 0n;
  let abs = neg ? -val : val;
  let str = '';

  if (base <= 36) {
    str = abs.toString(base);
    if (upper) str = str.toUpperCase();
  } else if (abs === 0n) {
    str = '0';
  } else {
    const bigB = BigInt(base);
    const chars: string[] = [];
    while (abs > 0n) {
      const rem = Number(abs % bigB);
      chars.push(RADIX_ALPHABET_62[rem]!);
      abs /= bigB;
    }
    str = chars.reverse().join('');
  }

  if (group) {
    if (base === 2) {
      const rem = str.length % 4;
      const pad = rem === 0 ? str : '0'.repeat(4 - rem) + str;
      str = groupDigitsFromRight(pad, 4, ' ');
    } else if (base === 16) {
      str = groupDigitsFromRight(str, 4, ' ');
    } else if (base === 10) {
      str = groupDigitsFromRight(str, 3, ',');
    }
  }

  const pfx = prefix ? (base === 16 ? '0x' : base === 2 ? '0b' : base === 8 ? '0o' : '') : '';
  return `${neg ? '-' : ''}${pfx}${str}`;
}

export function formatChmodPerm(valNum: number): string {
  const mode = valNum & 0o7777;
  const suid = Boolean(mode & 0o4000);
  const sgid = Boolean(mode & 0o2000);
  const sticky = Boolean(mode & 0o1000);
  const tri = (bits: number, special: boolean, loChar: string, hiChar: string): string => {
    const r = bits & 4 ? 'r' : '-';
    const w = bits & 2 ? 'w' : '-';
    const x = bits & 1 ? (special ? loChar : 'x') : special ? hiChar : '-';
    return r + w + x;
  };
  return (
    tri((mode >> 6) & 7, suid, 's', 'S') +
    tri((mode >> 3) & 7, sgid, 's', 'S') +
    tri(mode & 7, sticky, 't', 'T')
  );
}

export function maskToWidth(val: bigint, width: number): bigint {
  const mask = (1n << BigInt(width)) - 1n;
  return val & mask;
}

export function toSignedWidth(maskedVal: bigint, width: number): bigint {
  const signBit = 1n << BigInt(width - 1);
  const mod = 1n << BigInt(width);
  return maskedVal >= signBit ? maskedVal - mod : maskedVal;
}

export function byteSwapBigInt(val: bigint, width: RadixBitWidth): bigint {
  const bytes = width / 8;
  let out = 0n;
  for (let i = 0; i < bytes; i++) {
    const b = (val >> BigInt(i * 8)) & 0xffn;
    out |= b << BigInt((bytes - 1 - i) * 8);
  }
  return out;
}

export function computeSignedBitMetrics(val: bigint): SignedBitMetrics {
  const abs = val < 0n ? -val : val;
  const bitLen = abs === 0n ? 1 : abs.toString(2).length;
  const signedBitLen =
    val < 0n ? (val === -1n ? 2 : (-val - 1n).toString(2).length + 1) : bitLen;
  const byteLen = Math.max(1, Math.ceil(signedBitLen / 8));
  return {
    signedBitLen,
    byteLen,
    exceedsSafeInteger: abs > MAX_SAFE_BIG,
  };
}

export function computeFixedWidthViews(val: bigint): FixedWidthRow[] {
  const widths: readonly RadixBitWidth[] = [8, 16, 32, 64];
  return widths.map((width) => {
    const masked = maskToWidth(val, width);
    const signedV = toSignedWidth(masked, width);
    const minS = -(1n << BigInt(width - 1));
    const maxS = (1n << BigInt(width - 1)) - 1n;
    const maxU = (1n << BigInt(width)) - 1n;
    const fitsSigned = val >= minS && val <= maxS;
    const fitsUnsigned = val >= 0n && val <= maxU;
    return {
      width,
      signedStr: signedV.toString(10),
      unsignedStr: masked.toString(10),
      overflow: !fitsSigned && !fitsUnsigned,
    };
  });
}

export function computeEndianBytes(val: bigint, upper = true): EndianBytesPreview {
  const { byteLen } = computeSignedBitMetrics(val);
  const targetBytes =
    byteLen <= 1 ? 1 : byteLen <= 2 ? 2 : byteLen <= 4 ? 4 : byteLen <= 8 ? 8 : byteLen;
  const endianVal = val < 0n ? maskToWidth(val, targetBytes * 8) : val;
  const beHex = endianVal.toString(16).padStart(targetBytes * 2, '0');
  const beBytes = (upper ? beHex.toUpperCase() : beHex).match(/.{2}/g) ?? ['00'];
  const leBytes = [...beBytes].reverse();
  return {
    bigEndian: beBytes.join(' '),
    littleEndian: leBytes.join(' '),
  };
}

export function isShiftBitOp(op: RadixBitOp): boolean {
  return op === 'SHL' || op === 'SAR' || op === 'SHR' || op === 'ROL' || op === 'ROR';
}

export function evaluateBitwiseOp(
  aVal: bigint,
  op: RadixBitOp,
  rawB: bigint,
  width: RadixBitWidth,
  signed: boolean
): BitwiseEvalResult {
  const masked = maskToWidth(aVal, width);
  const maskedB = maskToWidth(rawB, width);
  const bigWidth = BigInt(width);
  const shiftN = Math.max(0, Math.min(width, Number(rawB > bigWidth ? bigWidth : rawB < 0n ? 0n : rawB)));
  const rotN = width > 0 ? Number(((rawB % bigWidth) + bigWidth) % bigWidth) : 0;

  let res = 0n;
  switch (op) {
    case 'AND':
      res = masked & maskedB;
      break;
    case 'OR':
      res = masked | maskedB;
      break;
    case 'XOR':
      res = masked ^ maskedB;
      break;
    case 'NOT':
      res = maskToWidth(~masked, width);
      break;
    case 'SHL':
      res = maskToWidth(masked << BigInt(shiftN), width);
      break;
    case 'SHR':
      res = masked >> BigInt(shiftN);
      break;
    case 'SAR':
      res = maskToWidth(toSignedWidth(masked, width) >> BigInt(shiftN), width);
      break;
    case 'ROL':
      res =
        rotN === 0
          ? masked
          : maskToWidth((masked << BigInt(rotN)) | (masked >> BigInt(width - rotN)), width);
      break;
    case 'ROR':
      res =
        rotN === 0
          ? masked
          : maskToWidth((masked >> BigInt(rotN)) | (masked << BigInt(width - rotN)), width);
      break;
  }

  const fmtBinAlign = (v: bigint): string =>
    groupDigitsFromRight(v.toString(2).padStart(width, '0'), 4, ' ');
  const alignedA = fmtBinAlign(masked);
  const isUnary = op === 'NOT';
  const isShift = isShiftBitOp(op);
  const shiftOrRotAmount = op === 'ROL' || op === 'ROR' ? rotN : shiftN;

  const visualLines: string[] = [`A  ${alignedA}`];
  if (isUnary) {
    visualLines.push('OP ~A');
  } else if (isShift) {
    visualLines.push(`OP ${op} ${shiftOrRotAmount}`);
  } else {
    visualLines.push(`B  ${fmtBinAlign(maskedB)}  (${op})`);
  }
  visualLines.push('─'.repeat(3 + alignedA.length));
  visualLines.push(`=  ${fmtBinAlign(res)}`);

  const resDec = signed ? toSignedWidth(res, width) : res;
  const resHex = `0x${res.toString(16).toUpperCase().padStart(width / 4, '0')}`;

  return {
    result: res,
    hex: resHex,
    dec: resDec.toString(10),
    oct: `0o${res.toString(8)}`,
    bin: `0b${res.toString(2)}`,
    visualLines,
    shiftOrRotAmount,
  };
}
