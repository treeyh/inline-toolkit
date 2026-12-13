import { createHash, createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  computeAllHashes,
  computeHash,
  computeHashBytes,
  formatHashBytes,
  getMd5Short16,
  HASH_ALGORITHMS,
  SHA_ALGORITHMS,
  sha384Bytes,
  verifyHashDigest,
} from '../../src/shared/tools/hash.js';

describe('hash and HMAC utilities (pure TS offline)', () => {
  it('matches official RFC 1321 and FIPS 180-4 empty-string and "abc" digest vectors', () => {
    const hexLower = { format: 'hex' as const, uppercase: false };

    // Empty string vectors
    expect(computeHash('', 'md5', hexLower)).toBe('d41d8cd98f00b204e9800998ecf8427e');
    expect(computeHash('', 'sha1', hexLower)).toBe('da39a3ee5e6b4b0d3255bfef95601890afd80709');
    expect(computeHash('', 'sha256', hexLower)).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
    );
    expect(computeHash('', 'sha512', hexLower)).toBe(
      'cf83e1357eefb8bdf1542850d66d8007d620e4050b5715dc83f4a921d36ce9ce47d0d13c5d85f2b0ff8318d2877eec2f63b931bd47417a81a538327af927da3e'
    );

    // "abc" vectors
    expect(computeHash('abc', 'md5', hexLower)).toBe('900150983cd24fb0d6963f7d28e17f72');
    expect(computeHash('abc', 'sha1', hexLower)).toBe('a9993e364706816aba3e25717850c26c9cd0d89d');
    expect(computeHash('abc', 'sha256', hexLower)).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    );
    expect(computeHash('abc', 'sha512', hexLower)).toBe(
      'ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f'
    );
  });

  it('matches official RFC 2202 and RFC 4231 HMAC test vectors (key="Jefe", data="what do ya want for nothing?")', () => {
    const opts = {
      format: 'hex' as const,
      uppercase: false,
      hmacKey: 'Jefe',
    };
    const msg = 'what do ya want for nothing?';

    expect(computeHash(msg, 'md5', opts)).toBe('750c783e6ab0b503eaa86e310a5db738');
    expect(computeHash(msg, 'sha1', opts)).toBe('effcdf6ae5eb2fa2d27416d5f184df9c259a7c79');
    expect(computeHash(msg, 'sha256', opts)).toBe(
      '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843'
    );
    expect(computeHash(msg, 'sha512', opts)).toBe(
      '164b7a7bfcf819e2e395fbe73b56e0a387bd64222e831fd610270cd7ea2505549758bf75c05a994a6d034f65f8f0e6fdcaeab1a34d4a6b4b636e070a38bce737'
    );
  });

  it('supports uppercase hex, Base64 output, MD5 16-char short hash, and digest verification', () => {
    const md5Upper = computeHash('abc', 'md5', { format: 'hex', uppercase: true });
    expect(md5Upper).toBe('900150983CD24FB0D6963F7D28E17F72');
    expect(getMd5Short16(md5Upper)).toBe('3CD24FB0D6963F7D');

    // Case-insensitive hex verify & 16-char MD5 short verify
    expect(verifyHashDigest('900150983cd24fb0d6963f7d28e17f72', md5Upper, 'md5', 'hex')).toBe(true);
    expect(verifyHashDigest('3cd24fb0d6963f7d', md5Upper, 'md5', 'hex')).toBe(true);
    expect(verifyHashDigest('0000000000000000', md5Upper, 'md5', 'hex')).toBe(false);

    // Base64 output (case-sensitive verify)
    const sha256B64 = computeHash('abc', 'sha256', { format: 'base64', uppercase: true });
    expect(sha256B64).toBe('ungWv48Bz+pBQUDeXa4iI7ADYaOWF3qctBD/YfIAFa0=');
    expect(verifyHashDigest(sha256B64, sha256B64, 'sha256', 'base64')).toBe(true);
    expect(verifyHashDigest(sha256B64.toLowerCase(), sha256B64, 'sha256', 'base64')).toBe(false);

    // Batch compute for SHA family
    const shaBatch = computeAllHashes('abc', SHA_ALGORITHMS, { format: 'hex', uppercase: false });
    expect(Object.keys(shaBatch)).toEqual(['sha1', 'sha256', 'sha512']);
  });

  it('matches node:crypto across multi-block padding boundaries, long HMAC keys, UTF-8, and raw byte formatting', () => {
    const boundaryLengths = [55, 56, 63, 64, 65, 111, 112, 119, 120, 127, 128, 129];
    for (const len of boundaryLengths) {
      const msg = 'x'.repeat(len);
      for (const algo of HASH_ALGORITHMS) {
        const expected = createHash(algo).update(msg).digest('hex');
        expect(computeHash(msg, algo, { format: 'hex', uppercase: false })).toBe(expected);
      }
    }

    // Long HMAC key (> 128B block size for SHA-512 and > 64B for MD5/SHA-1/SHA-256) + UTF-8 message/key
    const longKey = '🔑'.repeat(40); // 160 UTF-8 bytes
    const utf8Msg = 'Inline Toolkit 摘要校验 🚀';
    for (const algo of HASH_ALGORITHMS) {
      const raw = computeHashBytes(utf8Msg, algo, longKey);
      const expectedHex = createHmac(algo, longKey).update(utf8Msg).digest('hex');
      const expectedB64 = createHmac(algo, longKey).update(utf8Msg).digest('base64');
      expect(formatHashBytes(raw, 'hex', false)).toBe(expectedHex);
      expect(formatHashBytes(raw, 'hex', true)).toBe(expectedHex.toUpperCase());
      expect(formatHashBytes(raw, 'base64', false)).toBe(expectedB64);
    }

    // verifyHashDigest edge cases: blank input, whitespace trimming, and rejecting 16-char short hash on non-MD5
    expect(verifyHashDigest('   ', '900150983cd24fb0d6963f7d28e17f72', 'md5', 'hex')).toBe(false);
    expect(
      verifyHashDigest('  900150983CD24FB0D6963F7D28E17F72  ', '900150983cd24fb0d6963f7d28e17f72', 'md5', 'hex')
    ).toBe(true);
    const sha256 = computeHash('abc', 'sha256', { format: 'hex', uppercase: false });
    expect(verifyHashDigest(sha256.slice(8, 24), sha256, 'sha256', 'hex')).toBe(false);
  });

  it('computes SHA-384 and SHA-512 quickly on 1MB payloads and matches node:crypto', () => {
    const mb1 = 'InlineToolkit-1MB-'.repeat(58_000); // ~1.04 MB
    const mb1Bytes = new TextEncoder().encode(mb1);
    const t0 = performance.now();
    const sha512Actual = computeHash(mb1, 'sha512', { format: 'hex', uppercase: false });
    const sha384Actual = formatHashBytes(sha384Bytes(mb1Bytes), 'hex', false);
    const elapsedMs = performance.now() - t0;
    expect(sha512Actual).toBe(createHash('sha512').update(mb1).digest('hex'));
    expect(sha384Actual).toBe(createHash('sha384').update(mb1).digest('hex'));
    // 32-bit hi/lo implementation should finish well under 500ms even on slower CI runners (BigInt took >1000ms for both)
    expect(elapsedMs).toBeLessThan(500);
  });
});
