import { describe, expect, it } from 'vitest';
import {
  buildHoverCommandLink,
  buildIsoReplacementText,
  findHoverMatchInLine,
} from '../../src/providers/hoverLogic.js';

import { buildDemoJwtToken } from '../../src/shared/tools/jwt.js';

const defaultOpts = {
  detectTimestamp: true,
  detectUuidV7: true,
  detectJwt: true,
  detectCrontab: true,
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

  it('detects JWT tokens on hover, avoids false positives, and respects detectJwt toggle', () => {
    const jwt = buildDemoJwtToken(0, 1_764_310_700);
    const line = `  const auth = "Bearer ${jwt}";`;
    const match = findHoverMatchInLine(line, 35, defaultOpts);
    expect(match?.kind).toBe('jwt');
    if (match?.kind === 'jwt') {
      expect(match.raw).toBe(jwt);
      expect(match.parsed.header.alg).toBe('HS256');
      expect(match.parsed.payload.sub).toBe('user_9527');
    }

    expect(findHoverMatchInLine(line, 35, { ...defaultOpts, detectJwt: false })).toBeNull();
    // Random dotted identifiers or base64 without alg/typ header must not trigger JWT hover
    expect(findHoverMatchInLine('const x = "foo.bar.baz";', 15, defaultOpts)).toBeNull();
    const nonJwt = `${Buffer.from('{"hello":1}').toString('base64url')}.${Buffer.from('{"world":2}').toString('base64url')}.sig`;
    expect(findHoverMatchInLine(`const s = "${nonJwt}";`, 18, defaultOpts)).toBeNull();
  });

  it('detects 5/6-field Crontab & macros on hover, avoids false positives, and respects detectCrontab toggle', () => {
    const line5 = `  const syncCron = '0 */6 * * 1-5';`;
    const m5 = findHoverMatchInLine(line5, 24, defaultOpts);
    expect(m5?.kind).toBe('crontab');
    if (m5?.kind === 'crontab') {
      expect(m5.raw).toBe('0 */6 * * 1-5');
      expect(m5.mode).toBe(5);
    }

    const line6 = `  @Scheduled(cron = "0 15 10 * * MON-FRI")`;
    const m6 = findHoverMatchInLine(line6, 26, defaultOpts);
    expect(m6?.kind).toBe('crontab');
    if (m6?.kind === 'crontab') {
      expect(m6.raw).toBe('0 15 10 * * MON-FRI');
      expect(m6.mode).toBe(6);
    }

    const lineYaml = `    - cron: 0 */6 * * 1-5`;
    const mYaml = findHoverMatchInLine(lineYaml, 16, defaultOpts);
    expect(mYaml?.kind).toBe('crontab');
    if (mYaml?.kind === 'crontab') {
      expect(mYaml.raw).toBe('0 */6 * * 1-5');
      expect(mYaml.mode).toBe(5);
    }

    const lineMacro = `  const job = "@daily";`;
    const mMacro = findHoverMatchInLine(lineMacro, 17, defaultOpts);
    expect(mMacro?.kind).toBe('crontab');
    if (mMacro?.kind === 'crontab') {
      expect(mMacro.raw).toBe('@daily');
      expect(mMacro.mode).toBe(5);
    }

    expect(findHoverMatchInLine(line5, 24, { ...defaultOpts, detectCrontab: false })).toBeNull();
    // False positive checks: emails, plain number strings, SQL, comments
    expect(findHoverMatchInLine('const email = "ops@daily.com";', 20, defaultOpts)).toBeNull();
    expect(findHoverMatchInLine('const nums = "1 2 3 4 5";', 18, defaultOpts)).toBeNull();
    expect(findHoverMatchInLine('const sql = "SELECT * FROM users";', 20, defaultOpts)).toBeNull();
  });

  it('handles YAML inline comments, standalone 6-field cron, apostrophes/mixed quotes, JSDoc dividers, empty-payload JWT, and ReDoS lines', () => {
    // YAML unquoted cron with inline # comment
    const yamlComment = '    - cron: 0 */6 * * 1-5 # every 6 hours';
    const mYamlC = findHoverMatchInLine(yamlComment, 16, defaultOpts);
    expect(mYamlC?.kind).toBe('crontab');
    if (mYamlC?.kind === 'crontab') {
      expect(mYamlC.raw).toBe('0 */6 * * 1-5');
    }

    const yamlMacroComment = '  schedule: @daily # nightly';
    const mYamlM = findHoverMatchInLine(yamlMacroComment, 14, defaultOpts);
    expect(mYamlM?.kind).toBe('crontab');
    if (mYamlM?.kind === 'crontab') {
      expect(mYamlM.raw).toBe('@daily');
    }

    // Standalone 6-field cron must NOT be truncated to 5 fields
    const standalone6 = '0 0 */6 * * 1-5 /usr/bin/run';
    const mS6 = findHoverMatchInLine(standalone6, 5, defaultOpts);
    expect(mS6?.kind).toBe('crontab');
    if (mS6?.kind === 'crontab') {
      expect(mS6.mode).toBe(6);
      expect(mS6.raw).toBe('0 0 */6 * * 1-5');
    }

    // JSDoc / divider lines of asterisks must NOT false-positive
    expect(findHoverMatchInLine(' * * * * *', 4, defaultOpts)).toBeNull();
    expect(findHoverMatchInLine(' * * * * * Important section', 4, defaultOpts)).toBeNull();

    // Preceding apostrophe or mixed quotes on the same line
    const apostropheLine = "# It's a job: '0 */6 * * 1-5'";
    const mApo = findHoverMatchInLine(apostropheLine, 20, defaultOpts);
    expect(mApo?.kind).toBe('crontab');
    if (mApo?.kind === 'crontab') {
      expect(mApo.raw).toBe('0 */6 * * 1-5');
    }

    const mixedLine = 'const label = "Bob\'s job", cron = "0 */6 * * 1-5";';
    const mMix = findHoverMatchInLine(mixedLine, 40, defaultOpts);
    expect(mMix?.kind).toBe('crontab');
    if (mMix?.kind === 'crontab') {
      expect(mMix.raw).toBe('0 */6 * * 1-5');
    }

    // Short empty-payload JWT (e30)
    const emptyPayloadJwt = `${Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url')}.e30.abcdef`;
    const mShortJwt = findHoverMatchInLine(`const t = "${emptyPayloadJwt}";`, 20, defaultOpts);
    expect(mShortJwt?.kind).toBe('jwt');

    // ReDoS protection on large single-line minified text with many `schedule:` tokens
    const redosLine = ' schedule: a'.repeat(4000) + ' # end';
    const t0 = Date.now();
    expect(findHoverMatchInLine(redosLine, 10, defaultOpts)).toBeNull();
    expect(Date.now() - t0).toBeLessThan(50);
  });

  it('avoids Crontab false positives on Markdown lists, fractions/dates, and unquoted text between two quoted spans', () => {
    const mdOpts = { ...defaultOpts, languageId: 'markdown' };
    const txtOpts = { ...defaultOpts, languageId: 'plaintext' };

    // Markdown bullet items with leading `*` must not match as Crontab
    expect(findHoverMatchInLine('* 12 31 Dec Fri New Year party', 4, mdOpts)).toBeNull();
    expect(findHoverMatchInLine('* 1 2 3 4 item', 4, mdOpts)).toBeNull();
    expect(findHoverMatchInLine('* 1 2 3 4 item', 4, txtOpts)).toBeNull();

    // Plaintext fractions / MM/DD dates followed by numbers must not match
    expect(findHoverMatchInLine('1/2 3 4 5 6 cups', 2, txtOpts)).toBeNull();
    expect(findHoverMatchInLine('05/12 10 1 5 1 log entry', 2, txtOpts)).toBeNull();

    // Unquoted text between two backtick/quoted spans must not match as quoted Crontab
    expect(findHoverMatchInLine('Use `foo` @hourly `bar`', 12, mdOpts)).toBeNull();
    expect(findHoverMatchInLine('Use `foo` 1 * 2 * 3 `bar`', 14, mdOpts)).toBeNull();
    expect(findHoverMatchInLine('See "foo" @daily "bar"', 12, txtOpts)).toBeNull();
    expect(findHoverMatchInLine("Use 'foo' @hourly 'bar'", 12, txtOpts)).toBeNull();

    // Real backtick-quoted cron in Markdown and standalone cron in plaintext still match
    const mdBacktick = findHoverMatchInLine('Run `0 */6 * * 1-5` every weekday', 10, mdOpts);
    expect(mdBacktick?.kind).toBe('crontab');
    if (mdBacktick?.kind === 'crontab') {
      expect(mdBacktick.raw).toBe('0 */6 * * 1-5');
    }
    const txtStandalone = findHoverMatchInLine('0 */6 * * 1-5 /usr/bin/sync', 4, txtOpts);
    expect(txtStandalone?.kind).toBe('crontab');
  });
});
