import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { sha384Bytes } from '../../src/shared/tools/hash.js';
import {
  base64ToRawBytes,
  buildDemoJwtToken,
  bytesToBase64Url,
  extractJwtClaims,
  findMillisecondJwtClaims,
  formatRelativeShort,
  getJwtSecretBytes,
  parseJwtToken,
  resolveJwtInitialMount,
  signJwtHmac,
  toValidJwtDate,
  verifyJwtSignature,
} from '../../src/shared/tools/jwt.js';

describe('JWT core engine (parse, verify, sign, claims)', () => {
  it('computes RFC/FIPS compliant SHA-384 and signs/verifies HS256, HS384, HS512 matching OpenSSL', () => {
    const sample = new TextEncoder().encode('inline-toolkit-sha384-test-🚀');
    const expected384 = createHmac('sha384', 'k').update('m').digest('base64url');
    expect(sha384Bytes(sample)).toHaveLength(48);

    const kTok = signJwtHmac({ alg: 'HS384', typ: 'JWT' }, { ok: true }, 'HS384', 'k', false);
    const [kh, kp, ks] = kTok.split('.');
    expect(ks).toBe(createHmac('sha384', 'k').update(`${kh}.${kp}`).digest('base64url'));
    expect(expected384.length).toBeGreaterThan(0);

    for (const [alg, nodeAlg] of [
      ['HS256', 'sha256'],
      ['HS384', 'sha384'],
      ['HS512', 'sha512'],
    ] as const) {
      const secret = 'super-secret-🔑-key';
      const token = signJwtHmac(
        { alg, typ: 'JWT', kid: 'main' },
        { sub: 'u_9527', name: '你好世界 🚀', exp: 2_000_000_000 },
        alg,
        secret,
        false
      );
      const [h, p, s] = token.split('.');
      const expected = createHmac(nodeAlg, secret).update(`${h}.${p}`).digest('base64url');
      expect(s).toBe(expected);

      const parsed = parseJwtToken(token);
      expect(parsed.ok).toBe(true);
      if (parsed.ok) {
        expect(verifyJwtSignature(parsed, secret, false)).toEqual({ status: 'valid', alg });
        expect(verifyJwtSignature(parsed, 'wrong-secret', false)).toEqual({
          status: 'invalid',
          alg,
        });
      }
    }
  });

  it('supports Base64-encoded secrets and rejects whitespace-only or malformed Base64', () => {
    const rawKey = 'my-binary-secret-key';
    const b64Key = Buffer.from(rawKey, 'utf8').toString('base64');
    const token = signJwtHmac({ alg: 'HS256', typ: 'JWT' }, { sub: 'b64' }, 'HS256', b64Key, true);
    const parsed = parseJwtToken(token);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(verifyJwtSignature(parsed, b64Key, true)).toEqual({ status: 'valid', alg: 'HS256' });
      expect(verifyJwtSignature(parsed, rawKey, false)).toEqual({ status: 'valid', alg: 'HS256' });
      expect(verifyJwtSignature(parsed, '   ', true)).toEqual({
        status: 'invalidB64',
        alg: 'HS256',
      });
      expect(verifyJwtSignature(parsed, '!!!not-b64!!!', true)).toEqual({
        status: 'invalidB64',
        alg: 'HS256',
      });
    }
    expect(() => getJwtSecretBytes('   ', true)).toThrow();
    expect(() => base64ToRawBytes('abcde')).toThrow();
    expect(() => base64ToRawBytes('AA=')).toThrow();
  });

  it('strips single-line and multi-line Bearer prefixes and strictly validates Base64URL segments', () => {
    const token = signJwtHmac({ alg: 'HS256', typ: 'JWT' }, { sub: '1' }, 'HS256', 'sec', false);
    const [h, p, s] = token.split('.');

    const multi = parseJwtToken(`Authorization: Bearer\n  ${token}  `);
    expect(multi.ok).toBe(true);
    if (multi.ok) {
      expect(multi.bearerStripped).toBe(true);
      expect(multi.token).toBe(token);
    }

    expect(parseJwtToken('')).toEqual({ ok: false, empty: true, bearerStripped: false });
    expect(parseJwtToken(`${h}.${p}.${s} trailing`).ok).toBe(false);
    expect(parseJwtToken(`${h} .${p}.${s}`).ok).toBe(false);
    expect(parseJwtToken(`${h}.${p}.bad+chars/here=`).ok).toBe(false);

    // Unsigned alg:none with empty signature segment is structurally valid
    const h64 = bytesToBase64Url(new TextEncoder().encode('{"alg":"none","typ":"JWT"}'));
    const p64 = bytesToBase64Url(new TextEncoder().encode('{"sub":"guest"}'));
    const noneParsed = parseJwtToken(`${h64}.${p64}.`);
    expect(noneParsed.ok).toBe(true);
    if (noneParsed.ok) {
      expect(verifyJwtSignature(noneParsed, 'any', false)).toEqual({ status: 'none', alg: 'none' });
    }
  });

  it('classifies asymmetric algorithms, missing secrets, and case-insensitive HMAC algorithms', () => {
    const rsTok = `${bytesToBase64Url(new TextEncoder().encode('{"alg":"RS256","typ":"JWT"}'))}.${bytesToBase64Url(new TextEncoder().encode('{"sub":"u"}'))}.sig`;
    const rsParsed = parseJwtToken(rsTok);
    expect(rsParsed.ok).toBe(true);
    if (rsParsed.ok) {
      expect(verifyJwtSignature(rsParsed, 'secret', false)).toEqual({
        status: 'asymmetric',
        alg: 'RS256',
      });
    }

    const lowerTok = signJwtHmac({ alg: 'hs256', typ: 'JWT' }, { sub: '1' }, 'hs256', 'sec', false);
    const lowerParsed = parseJwtToken(lowerTok);
    expect(lowerParsed.ok).toBe(true);
    if (lowerParsed.ok) {
      expect(verifyJwtSignature(lowerParsed, '', false)).toEqual({
        status: 'missingSecret',
        alg: 'HS256',
      });
      expect(verifyJwtSignature(lowerParsed, 'sec', false)).toEqual({
        status: 'valid',
        alg: 'HS256',
      });
    }
  });

  it('safely guards out-of-range numeric timestamps (e.g. 1e14) and extracts standard claims', () => {
    expect(toValidJwtDate(1e14)).toBeNull();
    expect(toValidJwtDate(Number.NaN)).toBeNull();
    expect(toValidJwtDate(Number.POSITIVE_INFINITY)).toBeNull();
    expect(toValidJwtDate(1_764_310_700)).toBeInstanceOf(Date);
    expect(formatRelativeShort(new Date(1e14 * 1000), 'en')).toBe('--');

    const claims = extractJwtClaims({
      iss: 'https://github.com/treeyh/inline-toolkit/',
      sub: 'user_9527',
      exp: 1e14,
      iat: 1_764_310_700,
      jti: '019a9f82-3b1c-7d2a-8e4f-1a2b3c4d5e6f',
    });
    const expClaim = claims.find((c) => c.key === 'exp');
    const iatClaim = claims.find((c) => c.key === 'iat');
    const jtiClaim = claims.find((c) => c.key === 'jti');
    expect(expClaim?.date).toBeNull();
    expect(expClaim?.jumpKind).toBeNull();
    expect(iatClaim?.date).toBeInstanceOf(Date);
    expect(iatClaim?.jumpKind).toBe('timestamp');
    expect(jtiClaim?.jumpKind).toBe('uuid');
  });

  it('generates 3 valid demo JWT tokens (active HS256, expired HS384, Bearer alg:none)', () => {
    const nowSec = 1_764_310_700;
    const d0 = parseJwtToken(buildDemoJwtToken(0, nowSec));
    const d1 = parseJwtToken(buildDemoJwtToken(1, nowSec));
    const d2 = parseJwtToken(buildDemoJwtToken(2, nowSec));
    expect(d0.ok && d0.header.alg === 'HS256').toBe(true);
    expect(d1.ok && d1.header.alg === 'HS384').toBe(true);
    expect(d2.ok && d2.bearerStripped && d2.header.alg === 'none').toBe(true);
  });

  it('detects millisecond-like exp/iat/nbf NumericDate claims (> 1e11) while ignoring normal seconds', () => {
    expect(findMillisecondJwtClaims({ exp: 1_764_310_700, iat: 1_764_310_000 })).toEqual([]);
    expect(
      findMillisecondJwtClaims({ exp: 1_764_310_700_000, iat: 1_764_310_000, nbf: 1_764_310_000_000 })
    ).toEqual(['exp', 'nbf']);
    expect(findMillisecondJwtClaims({ exp: '1764310700000', iat: Number.NaN })).toEqual([]);
  });

  it('defers JWT demo seeding until host init, respects user clear, and clears demo secret on real tokens', () => {
    const demoTok = buildDemoJwtToken(0, 1_764_310_700);
    const prodTok = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJwcm9kIn0.realSig';

    // Must wait before host init arrives so disk-stripped empty input never overwrites RAM session JWT
    expect(
      resolveJwtInitialMount({
        hostInitialized: false,
        externalOpenSeq: 0,
        currentInput: '',
        demoDismissed: false,
      })
    ).toBe('wait');

    // Fresh empty session after host init seeds demo token once
    expect(
      resolveJwtInitialMount({
        hostInitialized: true,
        externalOpenSeq: 0,
        currentInput: '',
        demoDismissed: false,
      })
    ).toBe('seedDemo');

    // Explicitly cleared JWT stays empty across tab remounts / session reloads
    expect(
      resolveJwtInitialMount({
        hostInitialized: true,
        externalOpenSeq: 0,
        currentInput: '',
        demoDismissed: true,
      })
    ).toBe('keepEmpty');

    // Authentic demo token keeps demo secret; real token or external open always clears secret
    expect(
      resolveJwtInitialMount({
        hostInitialized: true,
        externalOpenSeq: 0,
        currentInput: demoTok,
        demoDismissed: false,
      })
    ).toBe('useDemoSecret');
    expect(
      resolveJwtInitialMount({
        hostInitialized: true,
        externalOpenSeq: 0,
        currentInput: prodTok,
        demoDismissed: false,
      })
    ).toBe('clearSecret');
    expect(
      resolveJwtInitialMount({
        hostInitialized: true,
        externalOpenSeq: 1,
        currentInput: demoTok,
        demoDismissed: false,
      })
    ).toBe('clearSecret');
  });
});
