import { describe, expect, it } from 'vitest';
import {
  cloneForPostMessage,
  MAX_PERSISTED_TEXT_LENGTH,
  MAX_SESSION_TEXT_LENGTH,
  sanitizeDraftForPersistence,
  sanitizeDraftForSession,
  stripSecretsFromDraft,
  type PanelDraftState,
  type WebviewToExtensionMessage,
} from '../../src/shared/protocol.js';

function deepProxy<T extends object>(target: T): T {
  const copy = (Array.isArray(target) ? [...target] : { ...target }) as Record<string, unknown>;
  for (const [k, v] of Object.entries(copy)) {
    if (v && typeof v === 'object') {
      copy[k] = deepProxy(v as object);
    }
  }
  return new Proxy(copy, {}) as T;
}

describe('protocol postMessage serialization safety', () => {
  it('strips nested Proxy objects (such as Svelte 5 $state) so structuredClone succeeds', () => {
    const proxiedDraft = deepProxy<PanelDraftState>({
      activeTool: 'timezone',
      timestamp: {
        direction: 'toDate',
        tsInput: '1764310700',
        tsUnit: 'auto',
        targetTz: '__LOCAL__',
        dateInput: '2026-11-28 12:00:00',
        sourceTz: '__LOCAL__',
      },
      timezone: {
        baseZone: 'Asia/Shanghai',
        baseDateTime: '2026-11-28T12:00:00',
        compareIds: ['UTC', 'America/New_York'],
      },
    });

    const msg: WebviewToExtensionMessage = {
      type: 'expandToWide',
      draft: proxiedDraft,
    };

    // Sanity check: raw message with Proxy fails structuredClone just like window.postMessage
    expect(() => structuredClone(msg)).toThrow();

    const safe = cloneForPostMessage(msg);
    expect(() => structuredClone(safe)).not.toThrow();
    expect(safe).toEqual({
      type: 'expandToWide',
      draft: {
        activeTool: 'timezone',
        timestamp: {
          direction: 'toDate',
          tsInput: '1764310700',
          tsUnit: 'auto',
          targetTz: '__LOCAL__',
          dateInput: '2026-11-28 12:00:00',
          sourceTz: '__LOCAL__',
        },
        timezone: {
          baseZone: 'Asia/Shanghai',
          baseDateTime: '2026-11-28T12:00:00',
          compareIds: ['UTC', 'America/New_York'],
        },
      },
    });
  });

  it('strips plaintext HMAC secrets and drops oversized free-text inputs before persistence', () => {
    const huge = 'A'.repeat(MAX_PERSISTED_TEXT_LENGTH + 100);
    const draft: PanelDraftState = {
      activeTool: 'sha',
      json: {
        input: huge,
        op: 'prettify',
        indent: '4',
      },
      base64: {
        mode: 'encode',
        input: huge,
        urlSafe: true,
        noPad: false,
        lineMode: false,
      },
      urlEnc: {
        tab: 'parse',
        parseInput: huge,
        mode: 'encode',
        input: huge,
        scope: 'component',
        plusSpace: false,
        rfc3986: true,
        lineMode: false,
        previewSorted: true,
      },
      md5: {
        input: 'hello',
        format: 'hex',
        uppercase: false,
        hmacKey: 'super-secret-md5-key',
        compareInput: 'abc',
      },
      sha: {
        algo: 'sha256',
        input: huge,
        format: 'hex',
        uppercase: true,
        hmacKey: 'super-secret-sha-key',
        compareInput: huge,
      },
    };

    const sanitized = sanitizeDraftForPersistence(draft);
    expect(sanitized.md5?.hmacKey).toBe('');
    expect(sanitized.md5?.input).toBe('hello');
    expect(sanitized.md5?.compareInput).toBe('abc');
    expect(sanitized.sha?.hmacKey).toBe('');
    expect(sanitized.sha?.input).toBe('');
    expect(sanitized.sha?.compareInput).toBe('');
    expect(sanitized.base64?.input).toBe('');
    expect(sanitized.base64?.urlSafe).toBe(true);
    expect(sanitized.json?.input).toBe('');
    expect(sanitized.json?.op).toBe('prettify');
    expect(sanitized.json?.indent).toBe('4');
    expect(sanitized.urlEnc?.parseInput).toBe('');
    expect(sanitized.urlEnc?.input).toBe('');
    expect(sanitized.urlEnc?.tab).toBe('parse');
    expect(sanitized.urlEnc?.rfc3986).toBe(true);
    expect(sanitized.urlEnc?.previewSorted).toBe(true);

    // Original in-memory draft must remain untouched
    expect(draft.md5?.hmacKey).toBe('super-secret-md5-key');
    expect(draft.base64?.input).toBe(huge);
    expect(draft.json?.input).toBe(huge);
    expect(draft.urlEnc?.parseInput).toBe(huge);

    // stripSecretsFromDraft strips HMAC keys while preserving large in-memory buffers for view transfer
    const forTransfer = stripSecretsFromDraft(draft);
    expect(forTransfer.md5?.hmacKey).toBe('');
    expect(forTransfer.sha?.hmacKey).toBe('');
    expect(forTransfer.json?.input).toBe(huge);
    expect(forTransfer.urlEnc?.parseInput).toBe(huge);
  });

  it('redacts plaintext URL credentials on persistence and safely handles legacy 0.4.0 urlEnc drafts', () => {
    const withCreds: PanelDraftState = {
      activeTool: 'url-enc',
      urlEnc: {
        tab: 'parse',
        parseInput: 'https://admin:TopSecret123@api.internal:8443/v1?email=a@b.com',
        mode: 'encode',
        input: encodeURIComponent('https://admin:TopSecret123@api.internal/v1'),
        scope: 'component',
        plusSpace: false,
        rfc3986: false,
        lineMode: false,
        previewSorted: false,
      },
    };

    const sanitized = sanitizeDraftForPersistence(withCreds);
    expect(sanitized.urlEnc?.parseInput).toBe('https://api.internal:8443/v1?email=a@b.com');
    expect(sanitized.urlEnc?.parseInput).not.toContain('TopSecret123');
    expect(sanitized.urlEnc?.input).toBe('');

    // Original in-memory draft remains intact for live editing
    expect(withCreds.urlEnc?.parseInput).toContain('TopSecret123');

    // Legacy 0.4.0 draft missing parseInput/tab/rfc3986/lineMode/previewSorted
    const legacyDraft = {
      activeTool: 'url-enc',
      urlEnc: {
        mode: 'decode',
        input: 'https://github.com/treeyh/inline-toolkit/',
        scope: 'component',
        plusSpace: false,
      },
    } as unknown as PanelDraftState;
    const sanitizedLegacy = sanitizeDraftForPersistence(legacyDraft);
    expect(sanitizedLegacy.urlEnc?.input).toBe('https://github.com/treeyh/inline-toolkit/');
    expect('parseInput' in (sanitizedLegacy.urlEnc ?? {})).toBe(false);
  });

  it('never persists JWT Bearer tokens to disk while keeping them in memory for view transfer, and strips any JWT secrets', () => {
    const huge = 'X'.repeat(MAX_PERSISTED_TEXT_LENGTH + 50);
    const realJwt = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJwcm9kX3VzZXIifQ.realSig123';
    const draft = {
      activeTool: 'jwt',
      jwt: {
        tab: 'sign',
        input: realJwt,
        signAlg: 'HS384',
        signHeader: huge,
        signPayload: '{"sub":"ok"}',
        verifySecretB64: true,
        signSecretB64: false,
        verifySecret: 'leaked-verify-secret',
        signSecret: 'leaked-sign-secret',
      },
      crontab: {
        mode: 6,
        input: huge,
        tz: 'Asia/Tokyo',
        count: 10,
      },
    } as unknown as PanelDraftState;

    const transfer = stripSecretsFromDraft(draft) as unknown as {
      jwt?: Record<string, unknown>;
      crontab?: Record<string, unknown>;
    };
    expect(transfer.jwt?.verifySecret).toBeUndefined();
    expect(transfer.jwt?.signSecret).toBeUndefined();
    expect(transfer.jwt?.input).toBe(realJwt);

    const persisted = sanitizeDraftForPersistence(draft) as unknown as {
      jwt?: Record<string, unknown>;
      crontab?: Record<string, unknown>;
    };
    expect(persisted.jwt?.verifySecret).toBeUndefined();
    expect(persisted.jwt?.signSecret).toBeUndefined();
    expect(persisted.jwt?.input).toBe('');
    expect(persisted.jwt?.signHeader).toBe('');
    expect(persisted.jwt?.signPayload).toBe('{"sub":"ok"}');
    expect(persisted.jwt?.signAlg).toBe('HS384');
    expect(persisted.crontab?.input).toBe('');
    expect(persisted.crontab?.mode).toBe(6);
    expect(persisted.crontab?.tz).toBe('Asia/Tokyo');
    expect(persisted.crontab?.count).toBe(10);
  });

  it('sanitizes QR colors on persistence and bounds in-memory session drafts without dropping active JWT or >32KB buffers', () => {
    const midBuf = 'M'.repeat(40_000);
    const giantBuf = 'G'.repeat(MAX_SESSION_TEXT_LENGTH + 100);
    const liveJwt = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c2VyIn0.liveSig';
    const draft = {
      activeTool: 'jwt',
      qrcode: {
        mode: 'gen',
        input: 'hi',
        ecl: 'M',
        size: 256,
        margin: 4,
        fgColor: '" onload="alert(1)',
        bgColor: '#fff',
        readInvert: false,
      },
      json: { input: midBuf, op: 'prettify', indent: '2' },
      base64: { mode: 'encode', input: giantBuf, urlSafe: false, noPad: false, lineMode: false },
      sha: {
        algo: 'sha256',
        input: 'ok',
        format: 'hex',
        uppercase: false,
        hmacKey: 'never-keep-secret',
        compareInput: '',
      },
      jwt: {
        tab: 'parse',
        input: liveJwt,
        signAlg: 'HS256',
        signHeader: '{}',
        signPayload: '{}',
        verifySecretB64: false,
        signSecretB64: false,
        verifySecret: 'secret-verify',
      },
    } as unknown as PanelDraftState;

    const persisted = sanitizeDraftForPersistence(draft);
    expect(persisted.qrcode?.fgColor).toBe('#000000');
    expect(persisted.qrcode?.bgColor).toBe('#ffffff');
    expect(persisted.jwt?.input).toBe('');
    expect(persisted.json?.input).toBe('');

    const session = sanitizeDraftForSession(draft) as unknown as PanelDraftState & {
      jwt?: Record<string, unknown>;
    };
    expect(session.jwt?.input).toBe(liveJwt);
    expect(session.jwt?.verifySecret).toBeUndefined();
    expect(session.sha?.hmacKey).toBe('');
    expect(session.json?.input).toBe(midBuf);
    expect(session.base64?.input).toBe('');
    expect(session.qrcode?.fgColor).toBe('#000000');
    expect(session.qrcode?.bgColor).toBe('#ffffff');

    // demoDismissed stays in session RAM / view handoff but is dropped on disk persistence
    const clearedJwtDraft: PanelDraftState = {
      activeTool: 'jwt',
      jwt: {
        tab: 'parse',
        input: '',
        demoDismissed: true,
        signAlg: 'HS256',
        signHeader: '{}',
        signPayload: '{}',
        verifySecretB64: false,
        signSecretB64: false,
      },
    };
    expect(stripSecretsFromDraft(clearedJwtDraft).jwt?.demoDismissed).toBe(true);
    expect(sanitizeDraftForSession(clearedJwtDraft).jwt?.demoDismissed).toBe(true);
    expect(sanitizeDraftForPersistence(clearedJwtDraft).jwt?.demoDismissed).toBeUndefined();
  });

  it('caps oversized text in timestamp calc, json diff, and radix drafts for both session and persistence', () => {
    const hugePersist = 'J'.repeat(MAX_PERSISTED_TEXT_LENGTH + 64);
    const hugeSession = 'S'.repeat(MAX_SESSION_TEXT_LENGTH + 64);
    const draft: PanelDraftState = {
      activeTool: 'radix',
      timestamp: {
        direction: 'calc',
        tsInput: '1764310700',
        tsUnit: 'auto',
        targetTz: '__LOCAL__',
        dateInput: '2026-12-18 12:00:00',
        sourceTz: '__LOCAL__',
        calcTab: 'diff',
        diffStart: hugePersist,
        diffEnd: hugeSession,
        diffTz: '__LOCAL__',
        addBase: hugePersist,
        addTz: '__LOCAL__',
        addOp: 'add',
        addOffset: { y: 0, mo: 0, w: 0, d: 7, h: 0, m: 0, s: 0, ms: 0 },
      },
      json: {
        tab: 'diff',
        input: '{}',
        op: 'prettify',
        indent: '4',
        diffInputA: hugePersist,
        diffInputB: hugeSession,
        diffView: 'tree',
        diffFilter: 'all',
        diffIgnoreKeyOrder: true,
        diffIgnoreArrayOrder: false,
        diffLooseType: false,
        diffOnlyDiff: true,
        diffIgnorePaths: hugePersist,
      },
      radix: {
        tab: 'conv',
        input: hugePersist,
        inBase: 'auto',
        customInBase: '32',
        customOutBase: '32',
        upper: true,
        prefix: false,
        group: true,
        bitWidth: 32,
        bitSigned: false,
        bitInputA: hugeSession,
        bitOp: 'AND',
        bitMaskB: '0x00FF',
        bitShiftB: '4',
      },
    };

    const persisted = sanitizeDraftForPersistence(draft);
    expect(persisted.timestamp?.diffStart).toBe('');
    expect(persisted.timestamp?.diffEnd).toBe('');
    expect(persisted.timestamp?.addBase).toBe('');
    expect(persisted.json?.diffInputA).toBe('');
    expect(persisted.json?.diffInputB).toBe('');
    expect(persisted.json?.diffIgnorePaths).toBe('');
    expect(persisted.radix?.input).toBe('');
    expect(persisted.radix?.bitInputA).toBe('');
    expect(persisted.radix?.bitMaskB).toBe('0x00FF');

    const session = sanitizeDraftForSession(draft);
    expect(session.timestamp?.diffStart).toBe(hugePersist);
    expect(session.timestamp?.diffEnd).toBe('');
    expect(session.json?.diffInputA).toBe(hugePersist);
    expect(session.json?.diffInputB).toBe('');
    expect(session.radix?.input).toBe(hugePersist);
    expect(session.radix?.bitInputA).toBe('');
  });

  it('handles corrupt/partial radix drafts without throwing and caps customInBase/customOutBase', () => {
    const huge = '9'.repeat(MAX_PERSISTED_TEXT_LENGTH + 32);
    const partialCorrupt = {
      activeTool: 'radix',
      radix: {
        tab: 'conv',
        input: '0xFF',
        customInBase: huge,
        customOutBase: huge,
      },
    } as unknown as PanelDraftState;

    expect(() => sanitizeDraftForSession(partialCorrupt)).not.toThrow();
    expect(() => sanitizeDraftForPersistence(partialCorrupt)).not.toThrow();
    const persisted = sanitizeDraftForPersistence(partialCorrupt);
    expect(persisted.radix?.input).toBe('0xFF');
    expect(persisted.radix?.customInBase).toBe('');
    expect(persisted.radix?.customOutBase).toBe('');
  });
});
