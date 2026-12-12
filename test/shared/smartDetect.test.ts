import { describe, expect, it } from 'vitest';
import { buildDemoJwtToken } from '../../src/shared/tools/jwt.js';
import { detectSmartInput } from '../../src/shared/tools/smartDetect.js';

describe('smartDetect utilities', () => {
  it('detects 10/13/16/19-digit timestamps within year range', () => {
    expect(detectSmartInput('1764310700', [2000, 2100])).toEqual({
      kind: 'timestamp',
      value: '1764310700',
    });
    expect(detectSmartInput('"1764310700123"', [2000, 2100])).toEqual({
      kind: 'timestamp',
      value: '1764310700123',
    });
    expect(detectSmartInput('1764310700123456', [2000, 2100])).toEqual({
      kind: 'timestamp',
      value: '1764310700123456',
    });
    expect(detectSmartInput('1764310700123456789', [2000, 2100])).toEqual({
      kind: 'timestamp',
      value: '1764310700123456789',
    });
  });

  it('ignores out-of-range numbers like 10-digit order IDs and non-matching digit counts', () => {
    expect(detectSmartInput('9876543210', [2000, 2100])).toBeNull();
    expect(detectSmartInput('9876543210', [2000, 2300])).toEqual({
      kind: 'timestamp',
      value: '9876543210',
    });
    expect(detectSmartInput('12345678901', [2000, 2100])).toBeNull(); // 11 digits
  });

  it('detects quoted or unquoted valid UUIDs and ignores arbitrary text', () => {
    expect(detectSmartInput("'019a9f82-3b1c-7d2a-8e4f-1a2b3c4d5e6f'")).toEqual({
      kind: 'uuid',
      value: '019a9f82-3b1c-7d2a-8e4f-1a2b3c4d5e6f',
    });
    expect(detectSmartInput('const a = 1;')).toBeNull();
    expect(detectSmartInput('1764310700\n1764310701')).toBeNull();
  });

  it('detects JWT tokens (raw, quoted, or Bearer-prefixed) and Crontab expressions without false positives', () => {
    const jwt = buildDemoJwtToken(0, 1_764_310_700);
    expect(detectSmartInput(jwt)).toEqual({ kind: 'jwt', value: jwt });
    expect(detectSmartInput(`"Bearer ${jwt}"`)).toEqual({
      kind: 'jwt',
      value: `Bearer ${jwt}`,
    });

    expect(detectSmartInput("'0 */6 * * 1-5'")).toEqual({
      kind: 'crontab',
      value: '0 */6 * * 1-5',
    });
    expect(detectSmartInput('"0 15 10 * * MON-FRI"')).toEqual({
      kind: 'crontab',
      value: '0 15 10 * * MON-FRI',
    });
    expect(detectSmartInput('@daily')).toEqual({
      kind: 'crontab',
      value: '@daily',
    });

    // Must NOT false-positive on plain digits or prose
    expect(detectSmartInput('1 2 3 4 5')).toBeNull();
    expect(detectSmartInput('ops@daily.com')).toBeNull();
    expect(detectSmartInput('foo.bar.baz')).toBeNull();
  });
});
