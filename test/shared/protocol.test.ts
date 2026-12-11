import { describe, expect, it } from 'vitest';
import {
  cloneForPostMessage,
  MAX_PERSISTED_TEXT_LENGTH,
  sanitizeDraftForPersistence,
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

    // Original in-memory draft must remain untouched
    expect(draft.md5?.hmacKey).toBe('super-secret-md5-key');
    expect(draft.base64?.input).toBe(huge);
    expect(draft.json?.input).toBe(huge);

    // stripSecretsFromDraft strips HMAC keys while preserving large in-memory buffers for view transfer
    const forTransfer = stripSecretsFromDraft(draft);
    expect(forTransfer.md5?.hmacKey).toBe('');
    expect(forTransfer.sha?.hmacKey).toBe('');
    expect(forTransfer.json?.input).toBe(huge);
  });
});
