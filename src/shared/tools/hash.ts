import { bytesToBase64 } from './base64.js';

const utf8Encoder = new TextEncoder();

export const SHA_ALGORITHMS = ['sha1', 'sha256', 'sha512'] as const;
export type ShaAlgorithm = (typeof SHA_ALGORITHMS)[number];

export const HASH_ALGORITHMS = ['md5', ...SHA_ALGORITHMS] as const;
export type HashAlgorithm = (typeof HASH_ALGORITHMS)[number];

export type HashOutputFormat = 'hex' | 'base64';

export interface HashOptions {
  format: HashOutputFormat;
  uppercase: boolean;
  hmacKey?: string;
}

export interface HashAlgorithmSpec {
  id: HashAlgorithm;
  label: string;
  bits: number;
  blockSize: number;
  digest: (bytes: Uint8Array) => Uint8Array;
}

function bytesToHex(bytes: Uint8Array, upper: boolean): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i]!.toString(16).padStart(2, '0');
  }
  return upper ? out.toUpperCase() : out;
}

// ---- Pure TS MD5 (RFC 1321) ----
const MD5_S: readonly number[] = [
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
  5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
  4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
  6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
];
const MD5_K: readonly number[] = Array.from(
  { length: 64 },
  (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0
);

export function md5Bytes(bytes: Uint8Array): Uint8Array {
  const len = bytes.length;
  const paddedLen = Math.ceil((len + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[len] = 0x80;
  const dv = new DataView(padded.buffer);
  dv.setUint32(paddedLen - 8, (len * 8) >>> 0, true);
  dv.setUint32(paddedLen - 4, Math.floor(len / 0x20000000) >>> 0, true);

  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;
  const M = new Uint32Array(16);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let j = 0; j < 16; j++) {
      M[j] = dv.getUint32(offset + j * 4, true);
    }
    let a = a0;
    let b = b0;
    let c = c0;
    let d = d0;
    for (let i = 0; i < 64; i++) {
      let f: number;
      let g: number;
      if (i < 16) {
        f = (b & c) | (~b & d);
        g = i;
      } else if (i < 32) {
        f = (d & b) | (~d & c);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        f = b ^ c ^ d;
        g = (3 * i + 5) % 16;
      } else {
        f = c ^ (b | ~d);
        g = (7 * i) % 16;
      }
      const tmp = d;
      d = c;
      c = b;
      const x = (a + f + MD5_K[i]! + M[g]!) >>> 0;
      const s = MD5_S[i]!;
      const rot = ((x << s) | (x >>> (32 - s))) >>> 0;
      b = (b + rot) >>> 0;
      a = tmp;
    }
    a0 = (a0 + a) >>> 0;
    b0 = (b0 + b) >>> 0;
    c0 = (c0 + c) >>> 0;
    d0 = (d0 + d) >>> 0;
  }

  const out = new Uint8Array(16);
  const outDv = new DataView(out.buffer);
  outDv.setUint32(0, a0, true);
  outDv.setUint32(4, b0, true);
  outDv.setUint32(8, c0, true);
  outDv.setUint32(12, d0, true);
  return out;
}

// ---- Pure TS SHA-1 (FIPS 180-4) ----
export function sha1Bytes(bytes: Uint8Array): Uint8Array {
  const len = bytes.length;
  const paddedLen = Math.ceil((len + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[len] = 0x80;
  const dv = new DataView(padded.buffer);
  dv.setUint32(paddedLen - 8, Math.floor(len / 0x20000000) >>> 0, false);
  dv.setUint32(paddedLen - 4, (len * 8) >>> 0, false);

  let h0 = 0x67452301;
  let h1 = 0xefcdab89;
  let h2 = 0x98badcfe;
  let h3 = 0x10325476;
  let h4 = 0xc3d2e1f0;
  const W = new Uint32Array(80);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let j = 0; j < 16; j++) {
      W[j] = dv.getUint32(offset + j * 4, false);
    }
    for (let i = 16; i < 80; i++) {
      const x = W[i - 3]! ^ W[i - 8]! ^ W[i - 14]! ^ W[i - 16]!;
      W[i] = ((x << 1) | (x >>> 31)) >>> 0;
    }
    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    for (let i = 0; i < 80; i++) {
      let f: number;
      let k: number;
      if (i < 20) {
        f = (b & c) | (~b & d);
        k = 0x5a827999;
      } else if (i < 40) {
        f = b ^ c ^ d;
        k = 0x6ed9eba1;
      } else if (i < 60) {
        f = (b & c) | (b & d) | (c & d);
        k = 0x8f1bbcdc;
      } else {
        f = b ^ c ^ d;
        k = 0xca62c1d6;
      }
      const temp = ((((a << 5) | (a >>> 27)) >>> 0) + f + e + k + W[i]!) >>> 0;
      e = d;
      d = c;
      c = ((b << 30) | (b >>> 2)) >>> 0;
      b = a;
      a = temp;
    }
    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
  }

  const out = new Uint8Array(20);
  const outDv = new DataView(out.buffer);
  outDv.setUint32(0, h0, false);
  outDv.setUint32(4, h1, false);
  outDv.setUint32(8, h2, false);
  outDv.setUint32(12, h3, false);
  outDv.setUint32(16, h4, false);
  return out;
}

// ---- Pure TS SHA-256 (FIPS 180-4) ----
const SHA256_K: readonly number[] = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

function rotr32(x: number, n: number): number {
  return ((x >>> n) | (x << (32 - n))) >>> 0;
}

export function sha256Bytes(bytes: Uint8Array): Uint8Array {
  const len = bytes.length;
  const paddedLen = Math.ceil((len + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[len] = 0x80;
  const dv = new DataView(padded.buffer);
  dv.setUint32(paddedLen - 8, Math.floor(len / 0x20000000) >>> 0, false);
  dv.setUint32(paddedLen - 4, (len * 8) >>> 0, false);

  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const W = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let j = 0; j < 16; j++) {
      W[j] = dv.getUint32(offset + j * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const w15 = W[i - 15]!;
      const w2 = W[i - 2]!;
      const s0 = rotr32(w15, 7) ^ rotr32(w15, 18) ^ (w15 >>> 3);
      const s1 = rotr32(w2, 17) ^ rotr32(w2, 19) ^ (w2 >>> 10);
      W[i] = (W[i - 16]! + s0 + W[i - 7]! + s1) >>> 0;
    }
    let a = H[0]!;
    let b = H[1]!;
    let c = H[2]!;
    let d = H[3]!;
    let e = H[4]!;
    let f = H[5]!;
    let g = H[6]!;
    let h = H[7]!;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr32(e, 6) ^ rotr32(e, 11) ^ rotr32(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i]! + W[i]!) >>> 0;
      const S0 = rotr32(a, 2) ^ rotr32(a, 13) ^ rotr32(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }
    H[0] = (H[0]! + a) >>> 0;
    H[1] = (H[1]! + b) >>> 0;
    H[2] = (H[2]! + c) >>> 0;
    H[3] = (H[3]! + d) >>> 0;
    H[4] = (H[4]! + e) >>> 0;
    H[5] = (H[5]! + f) >>> 0;
    H[6] = (H[6]! + g) >>> 0;
    H[7] = (H[7]! + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const outDv = new DataView(out.buffer);
  for (let i = 0; i < 8; i++) {
    outDv.setUint32(i * 4, H[i]!, false);
  }
  return out;
}

// ---- Pure TS SHA-512 / SHA-384 (FIPS 180-4, zero-allocation 32-bit hi/lo words) ----
const MASK64 = 0xffffffffffffffffn;
const TWO32 = 0x100000000;

function bigIntCbrt(n: bigint): bigint {
  if (n < 2n) {
    return n;
  }
  let x = 1n << BigInt(Math.ceil(n.toString(2).length / 3));
  while (true) {
    const next = (2n * x + n / (x * x)) / 3n;
    if (next >= x) {
      break;
    }
    x = next;
  }
  while ((x + 1n) * (x + 1n) * (x + 1n) <= n) {
    x += 1n;
  }
  while (x * x * x > n) {
    x -= 1n;
  }
  return x;
}

const SHA512_K_HI = new Uint32Array(80);
const SHA512_K_LO = new Uint32Array(80);
(() => {
  let count = 0;
  let candidate = 2;
  while (count < 80) {
    let isPrime = true;
    for (let d = 2; d * d <= candidate; d++) {
      if (candidate % d === 0) {
        isPrime = false;
        break;
      }
    }
    if (isPrime) {
      const k = bigIntCbrt(BigInt(candidate) << 192n) & MASK64;
      SHA512_K_HI[count] = Number((k >> 32n) & 0xffffffffn);
      SHA512_K_LO[count] = Number(k & 0xffffffffn);
      count += 1;
    }
    candidate += 1;
  }
})();

function sha512FamilyBytes(
  bytes: Uint8Array,
  initialHi: readonly number[],
  initialLo: readonly number[],
  outLength: 48 | 64
): Uint8Array {
  const len = bytes.length;
  const paddedLen = Math.ceil((len + 17) / 128) * 128;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[len] = 0x80;
  const dv = new DataView(padded.buffer);
  dv.setUint32(paddedLen - 8, Math.floor(len / 0x20000000) >>> 0, false);
  dv.setUint32(paddedLen - 4, (len * 8) >>> 0, false);

  const Hh = Uint32Array.from(initialHi);
  const Hl = Uint32Array.from(initialLo);
  const Wh = new Uint32Array(80);
  const Wl = new Uint32Array(80);

  for (let offset = 0; offset < paddedLen; offset += 128) {
    for (let j = 0; j < 16; j++) {
      Wh[j] = dv.getUint32(offset + j * 8, false);
      Wl[j] = dv.getUint32(offset + j * 8 + 4, false);
    }
    for (let i = 16; i < 80; i++) {
      const w15h = Wh[i - 15]!;
      const w15l = Wl[i - 15]!;
      // s0 = rotr(1) ^ rotr(8) ^ shr(7)
      const s0h =
        ((w15h >>> 1) | (w15l << 31)) ^
        ((w15h >>> 8) | (w15l << 24)) ^
        (w15h >>> 7);
      const s0l =
        ((w15l >>> 1) | (w15h << 31)) ^
        ((w15l >>> 8) | (w15h << 24)) ^
        ((w15l >>> 7) | (w15h << 25));

      const w2h = Wh[i - 2]!;
      const w2l = Wl[i - 2]!;
      // s1 = rotr(19) ^ rotr(61) ^ shr(6)  [rotr(61) == rotr(32+29)]
      const s1h =
        ((w2h >>> 19) | (w2l << 13)) ^
        ((w2l >>> 29) | (w2h << 3)) ^
        (w2h >>> 6);
      const s1l =
        ((w2l >>> 19) | (w2h << 13)) ^
        ((w2h >>> 29) | (w2l << 3)) ^
        ((w2l >>> 6) | (w2h << 26));

      const loSum = Wl[i - 16]! + (s0l >>> 0) + Wl[i - 7]! + (s1l >>> 0);
      Wl[i] = loSum >>> 0;
      Wh[i] = (Wh[i - 16]! + (s0h >>> 0) + Wh[i - 7]! + (s1h >>> 0) + Math.floor(loSum / TWO32)) >>> 0;
    }

    let ah = Hh[0]!;
    let al = Hl[0]!;
    let bh = Hh[1]!;
    let bl = Hl[1]!;
    let ch = Hh[2]!;
    let cl = Hl[2]!;
    let dh = Hh[3]!;
    let dl = Hl[3]!;
    let eh = Hh[4]!;
    let el = Hl[4]!;
    let fh = Hh[5]!;
    let fl = Hl[5]!;
    let gh = Hh[6]!;
    let gl = Hl[6]!;
    let hh = Hh[7]!;
    let hl = Hl[7]!;

    for (let i = 0; i < 80; i++) {
      // S1 = rotr(14) ^ rotr(18) ^ rotr(41) [41 = 32 + 9]
      const S1h =
        (((eh >>> 14) | (el << 18)) ^
          ((eh >>> 18) | (el << 14)) ^
          ((el >>> 9) | (eh << 23))) >>> 0;
      const S1l =
        (((el >>> 14) | (eh << 18)) ^
          ((el >>> 18) | (eh << 14)) ^
          ((eh >>> 9) | (el << 23))) >>> 0;
      const chh = ((eh & fh) ^ (~eh & gh)) >>> 0;
      const chl = ((el & fl) ^ (~el & gl)) >>> 0;

      const t1lSum = hl + S1l + chl + SHA512_K_LO[i]! + Wl[i]!;
      const t1l = t1lSum >>> 0;
      const t1h = (hh + S1h + chh + SHA512_K_HI[i]! + Wh[i]! + Math.floor(t1lSum / TWO32)) >>> 0;

      // S0 = rotr(28) ^ rotr(34) ^ rotr(39) [34 = 32 + 2, 39 = 32 + 7]
      const S0h =
        (((ah >>> 28) | (al << 4)) ^
          ((al >>> 2) | (ah << 30)) ^
          ((al >>> 7) | (ah << 25))) >>> 0;
      const S0l =
        (((al >>> 28) | (ah << 4)) ^
          ((ah >>> 2) | (al << 30)) ^
          ((ah >>> 7) | (al << 25))) >>> 0;
      const majh = ((ah & bh) ^ (ah & ch) ^ (bh & ch)) >>> 0;
      const majl = ((al & bl) ^ (al & cl) ^ (bl & cl)) >>> 0;

      const t2lSum = S0l + majl;
      const t2l = t2lSum >>> 0;
      const t2h = (S0h + majh + Math.floor(t2lSum / TWO32)) >>> 0;

      hh = gh;
      hl = gl;
      gh = fh;
      gl = fl;
      fh = eh;
      fl = el;

      const elSum = dl + t1l;
      el = elSum >>> 0;
      eh = (dh + t1h + Math.floor(elSum / TWO32)) >>> 0;

      dh = ch;
      dl = cl;
      ch = bh;
      cl = bl;
      bh = ah;
      bl = al;

      const alSum = t1l + t2l;
      al = alSum >>> 0;
      ah = (t1h + t2h + Math.floor(alSum / TWO32)) >>> 0;
    }

    const r0 = Hl[0]! + al;
    Hl[0] = r0 >>> 0;
    Hh[0] = (Hh[0]! + ah + Math.floor(r0 / TWO32)) >>> 0;
    const r1 = Hl[1]! + bl;
    Hl[1] = r1 >>> 0;
    Hh[1] = (Hh[1]! + bh + Math.floor(r1 / TWO32)) >>> 0;
    const r2 = Hl[2]! + cl;
    Hl[2] = r2 >>> 0;
    Hh[2] = (Hh[2]! + ch + Math.floor(r2 / TWO32)) >>> 0;
    const r3 = Hl[3]! + dl;
    Hl[3] = r3 >>> 0;
    Hh[3] = (Hh[3]! + dh + Math.floor(r3 / TWO32)) >>> 0;
    const r4 = Hl[4]! + el;
    Hl[4] = r4 >>> 0;
    Hh[4] = (Hh[4]! + eh + Math.floor(r4 / TWO32)) >>> 0;
    const r5 = Hl[5]! + fl;
    Hl[5] = r5 >>> 0;
    Hh[5] = (Hh[5]! + fh + Math.floor(r5 / TWO32)) >>> 0;
    const r6 = Hl[6]! + gl;
    Hl[6] = r6 >>> 0;
    Hh[6] = (Hh[6]! + gh + Math.floor(r6 / TWO32)) >>> 0;
    const r7 = Hl[7]! + hl;
    Hl[7] = r7 >>> 0;
    Hh[7] = (Hh[7]! + hh + Math.floor(r7 / TWO32)) >>> 0;
  }

  const out = new Uint8Array(outLength);
  const outDv = new DataView(out.buffer);
  const wordCount = outLength / 8;
  for (let i = 0; i < wordCount; i++) {
    outDv.setUint32(i * 8, Hh[i]!, false);
    outDv.setUint32(i * 8 + 4, Hl[i]!, false);
  }
  return out;
}

const SHA384_IV_HI: readonly number[] = [
  0xcbbb9d5d, 0x629a292a, 0x9159015a, 0x152fecd8,
  0x67332667, 0x8eb44a87, 0xdb0c2e0d, 0x47b5481d,
];
const SHA384_IV_LO: readonly number[] = [
  0xc1059ed8, 0x367cd507, 0x3070dd17, 0xf70e5939,
  0xffc00b31, 0x68581511, 0x64f98fa7, 0xbefa4fa4,
];

const SHA512_IV_HI: readonly number[] = [
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
  0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
];
const SHA512_IV_LO: readonly number[] = [
  0xf3bcc908, 0x84caa73b, 0xfe94f82b, 0x5f1d36f1,
  0xade682d1, 0x2b3e6c1f, 0xfb41bd6b, 0x137e2179,
];

export function sha384Bytes(bytes: Uint8Array): Uint8Array {
  return sha512FamilyBytes(bytes, SHA384_IV_HI, SHA384_IV_LO, 48);
}

export function sha512Bytes(bytes: Uint8Array): Uint8Array {
  return sha512FamilyBytes(bytes, SHA512_IV_HI, SHA512_IV_LO, 64);
}

// ---- RFC 2104 HMAC ----
export function hmacBytes(
  hashFn: (bytes: Uint8Array) => Uint8Array,
  blockSize: number,
  keyBytes: Uint8Array,
  msgBytes: Uint8Array
): Uint8Array {
  let k = keyBytes;
  if (k.length > blockSize) {
    k = hashFn(k);
  }
  const kBlock = new Uint8Array(blockSize);
  kBlock.set(k);

  const ipad = new Uint8Array(blockSize + msgBytes.length);
  for (let i = 0; i < blockSize; i++) {
    ipad[i] = kBlock[i]! ^ 0x36;
  }
  ipad.set(msgBytes, blockSize);
  const inner = hashFn(ipad);

  const opad = new Uint8Array(blockSize + inner.length);
  for (let i = 0; i < blockSize; i++) {
    opad[i] = kBlock[i]! ^ 0x5c;
  }
  opad.set(inner, blockSize);
  return hashFn(opad);
}

export const HASH_SPEC: Record<HashAlgorithm, HashAlgorithmSpec> = {
  md5: { id: 'md5', label: 'MD5', bits: 128, blockSize: 64, digest: md5Bytes },
  sha1: { id: 'sha1', label: 'SHA-1', bits: 160, blockSize: 64, digest: sha1Bytes },
  sha256: { id: 'sha256', label: 'SHA-256', bits: 256, blockSize: 64, digest: sha256Bytes },
  sha512: { id: 'sha512', label: 'SHA-512', bits: 512, blockSize: 128, digest: sha512Bytes },
};

export function computeHashFromBytes(
  msgBytes: Uint8Array,
  algo: HashAlgorithm,
  hmacKeyBytes?: Uint8Array
): Uint8Array {
  const spec = HASH_SPEC[algo];
  return hmacKeyBytes && hmacKeyBytes.length > 0
    ? hmacBytes(spec.digest, spec.blockSize, hmacKeyBytes, msgBytes)
    : spec.digest(msgBytes);
}

export function computeHashBytes(
  input: string,
  algo: HashAlgorithm,
  hmacKey = ''
): Uint8Array {
  const msgBytes = utf8Encoder.encode(input);
  const keyBytes = hmacKey.length > 0 ? utf8Encoder.encode(hmacKey) : undefined;
  return computeHashFromBytes(msgBytes, algo, keyBytes);
}

export function formatHashBytes(
  digest: Uint8Array,
  format: HashOutputFormat,
  uppercase: boolean
): string {
  return format === 'base64' ? bytesToBase64(digest) : bytesToHex(digest, uppercase);
}

export function computeHash(input: string, algo: HashAlgorithm, options: HashOptions): string {
  const digest = computeHashBytes(input, algo, options.hmacKey ?? '');
  return formatHashBytes(digest, options.format, options.uppercase);
}

export function computeAllHashes<T extends HashAlgorithm>(
  input: string,
  algos: readonly T[],
  options: HashOptions
): Record<T, string> {
  const msgBytes = utf8Encoder.encode(input);
  const keyBytes = options.hmacKey ? utf8Encoder.encode(options.hmacKey) : undefined;
  const result = {} as Record<T, string>;
  for (const algo of algos) {
    result[algo] = formatHashBytes(
      computeHashFromBytes(msgBytes, algo, keyBytes),
      options.format,
      options.uppercase
    );
  }
  return result;
}

export function getMd5Short16(md5Hex: string): string {
  return md5Hex.slice(8, 24);
}

export function verifyHashDigest(
  expectedRaw: string,
  actual: string,
  algo: HashAlgorithm,
  format: HashOutputFormat
): boolean {
  const expected = expectedRaw.trim();
  if (!expected) {
    return false;
  }
  if (format === 'hex') {
    const expLower = expected.toLowerCase();
    if (expLower === actual.toLowerCase()) {
      return true;
    }
    if (algo === 'md5' && actual.length === 32) {
      return expLower === getMd5Short16(actual).toLowerCase();
    }
    return false;
  }
  return expected === actual;
}
