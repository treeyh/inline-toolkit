import { describe, expect, it } from 'vitest';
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
});
