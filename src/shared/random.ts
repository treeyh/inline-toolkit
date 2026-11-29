export type RandomBytesFiller = (buffer: Uint8Array) => Uint8Array;

export function defaultRandomBytesFiller(buffer: Uint8Array): Uint8Array {
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj || typeof cryptoObj.getRandomValues !== 'function') {
    throw new Error('Cryptographically secure random source (crypto.getRandomValues) is unavailable.');
  }
  return cryptoObj.getRandomValues(buffer);
}

export function getRandomBytes(length: number, fill: RandomBytesFiller = defaultRandomBytesFiller): Uint8Array {
  const buf = new Uint8Array(length);
  fill(buf);
  return buf;
}

/**
 * Generates an unbiased random integer in [0, maxExclusive) using rejection sampling
 * over a CSPRNG 32-bit unsigned integer stream.
 */
export function getUnbiasedRandomInt(
  maxExclusive: number,
  fill: RandomBytesFiller = defaultRandomBytesFiller
): number {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0 || maxExclusive > 0x100000000) {
    throw new RangeError(`maxExclusive must be an integer in [1, 2^32], got ${maxExclusive}`);
  }
  if (maxExclusive === 1) {
    return 0;
  }

  const range = 0x100000000;
  const limit = range - (range % maxExclusive);
  const bytes = new Uint8Array(4);
  const view = new DataView(bytes.buffer);

  while (true) {
    fill(bytes);
    const candidate = view.getUint32(0, false);
    if (candidate < limit) {
      return candidate % maxExclusive;
    }
  }
}
