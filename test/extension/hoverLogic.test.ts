import { describe, expect, it } from 'vitest';
import {
  buildHoverCommandLink,
  buildIsoReplacementText,
  findHoverMatchInLine,
} from '../../src/providers/hoverLogic.js';

const defaultOpts = {
  detectTimestamp: true,
  detectUuidV7: true,
  yearRange: [2000, 2100] as [number, number],
};

describe('hoverLogic token detection and replacement', () => {
  it('detects 10/13/16/19-digit timestamps at cursor and tracks quote context', () => {
    const line1 = '  const createdAt = 1764310700;';
    const m1 = findHoverMatchInLine(line1, 22, defaultOpts);
    expect(m1?.kind).toBe('timestamp');
    if (m1?.kind === 'timestamp') {
      expect(m1.raw).toBe('1764310700');
      expect(m1.unit).toBe('s');
      expect(m1.isQuoted).toBe(false);
      expect(m1.startCol).toBe(20);
      expect(m1.endCol).toBe(30);
    }

    const line2 = '  const paidAt = "1764310700456";';
    const m2 = findHoverMatchInLine(line2, 20, defaultOpts);
    expect(m2?.kind).toBe('timestamp');
    if (m2?.kind === 'timestamp') {
      expect(m2.raw).toBe('1764310700456');
      expect(m2.unit).toBe('ms');
      expect(m2.isQuoted).toBe(true);
    }

    const line3 = 'const us = 1764310700456789; const ns = 1764310700456789123;';
    const mUs = findHoverMatchInLine(line3, 15, defaultOpts);
    expect(mUs?.kind).toBe('timestamp');
    if (mUs?.kind === 'timestamp') {
      expect(mUs.unit).toBe('us');
    }
    const mNs = findHoverMatchInLine(line3, 45, defaultOpts);
    expect(mNs?.kind).toBe('timestamp');
    if (mNs?.kind === 'timestamp') {
      expect(mNs.unit).toBe('ns');
      expect(mNs.epochMs).toBe(1764310700456);
    }
  });

  it('prevents false positives from order IDs, decimals, hex strings, and oversized numbers', () => {
    // 10-digit order ID -> year 2282 (outside [2000, 2100])
    expect(findHoverMatchInLine('const orderNo = 9876543210;', 18, defaultOpts)).toBeNull();
    // Same order ID becomes hoverable when year range includes 2282
    expect(
      findHoverMatchInLine('const orderNo = 9876543210;', 18, {
        ...defaultOpts,
        yearRange: [2000, 2300],
      })?.kind
    ).toBe('timestamp');

    // Fractional decimal digits or integer part of floats / method calls must not match
    expect(findHoverMatchInLine('const pi = 3.1764310700;', 15, defaultOpts)).toBeNull();
    expect(findHoverMatchInLine('const price = 1764310700.55;', 18, defaultOpts)).toBeNull();
    expect(findHoverMatchInLine('const s = 1764310700.toString();', 14, defaultOpts)).toBeNull();
    // 20-digit number must not match a 10/19-digit substring
    expect(findHoverMatchInLine('const big = 17643107001234567890;', 15, defaultOpts)).toBeNull();
    // Identifier suffix must not match
    expect(findHoverMatchInLine('const id = user1764310700;', 18, defaultOpts)).toBeNull();
  });

  it('detects UUID v7 with embedded timestamp and ignores UUID v4', () => {
    const lineV7 = '  const traceId = "019a9f82-3b1c-7d2a-8e4f-1a2b3c4d5e6f";';
    const match = findHoverMatchInLine(lineV7, 25, defaultOpts);
    expect(match?.kind).toBe('uuidV7');
    if (match?.kind === 'uuidV7') {
      expect(match.raw).toBe('019a9f82-3b1c-7d2a-8e4f-1a2b3c4d5e6f');
      expect(match.v7TimestampMs).toBe(parseInt('019a9f823b1c', 16));
    }

    const lineV4 = '  const randomId = "550e8400-e29b-41d4-a716-446655440000";';
    expect(findHoverMatchInLine(lineV4, 25, defaultOpts)).toBeNull();
  });

  it('respects individual detector toggle flags', () => {
    const tsLine = 'const t = 1764310700;';
    expect(findHoverMatchInLine(tsLine, 12, { ...defaultOpts, detectTimestamp: false })).toBeNull();

    const uuidLine = 'const u = "019a9f82-3b1c-7d2a-8e4f-1a2b3c4d5e6f";';
    expect(findHoverMatchInLine(uuidLine, 15, { ...defaultOpts, detectUuidV7: false })).toBeNull();
  });

  it('quotes ISO replacement only when original token is unquoted (including backticks)', () => {
    expect(buildIsoReplacementText('2026-11-28T06:18:20.000Z', false)).toBe(
      '"2026-11-28T06:18:20.000Z"'
    );
    expect(buildIsoReplacementText('2026-11-28T06:18:20.000Z', true)).toBe(
      '2026-11-28T06:18:20.000Z'
    );

    const tmpl = findHoverMatchInLine('const s = `1764310700`;', 15, defaultOpts);
    expect(tmpl?.kind).toBe('timestamp');
    if (tmpl?.kind === 'timestamp') {
      expect(tmpl.isQuoted).toBe(true);
      expect(tmpl.quoteChar).toBe('`');
    }
  });

  it('percent-encodes parentheses in hover command links so paths like (auth) do not break Markdown', () => {
    const payload = { uri: 'file:///app/src/routes/(auth)/page.ts', replacement: '"2026 (UTC)"' };
    const link = buildHoverCommandLink('Replace ISO', 'inlineToolkit.hoverReplaceIso', payload);

    const match = link.match(/^\[Replace ISO\]\(command:inlineToolkit\.hoverReplaceIso\?([^)]+)\)$/);
    expect(match).not.toBeNull();
    const query = match![1]!;
    expect(query).not.toContain('(');
    expect(query).not.toContain(')');
    expect(JSON.parse(decodeURIComponent(query))).toEqual(payload);
  });
});
