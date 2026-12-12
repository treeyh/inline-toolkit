import { describe, expect, it } from 'vitest';
import { SUPPORTED_LOCALES } from '../../src/shared/locales.js';
import {
  computeNextCronRuns,
  describeCronHuman,
  parseCronExpression,
} from '../../src/shared/tools/crontab.js';

describe('Crontab core engine (parse, DST next runs, 9-locale descriptions)', () => {
  it('parses standard 5-field, 6-field, macros, and DOW ranges including 7-7, 5-07, and wrap-around', () => {
    const dowVals = (expr: string): number[] => {
      const p = parseCronExpression(`0 0 * * ${expr}`, 5);
      expect(p.ok, `expected valid DOW ${expr}`).toBe(true);
      return p.ok ? Array.from(p.dow.set).sort((a, b) => a - b) : [];
    };

    expect(dowVals('7-7')).toEqual([0]);
    expect(dowVals('5-07')).toEqual([0, 5, 6]);
    expect(dowVals('5-7')).toEqual([0, 5, 6]);
    expect(dowVals('SAT-SUN')).toEqual([0, 6]);
    expect(dowVals('FRI-SUN')).toEqual([0, 5, 6]);
    expect(dowVals('5-0')).toEqual([0, 5, 6]);
    expect(dowVals('7-2')).toEqual([0, 1, 2]);
    expect(dowVals('FRI-MON')).toEqual([0, 1, 5, 6]);

    // Out-of-range DOW and reversed non-DOW ranges must fail
    expect(parseCronExpression('0 0 * * 7-8', 5).ok).toBe(false);
    expect(parseCronExpression('0 22-2 * * *', 5).ok).toBe(false);

    // Macros expand cleanly in both 5-field and 6-field mode
    const m5 = parseCronExpression('@daily', 5);
    expect(m5.ok && m5.expandedFromMacro === '0 0 * * *').toBe(true);
    const m6 = parseCronExpression('@hourly', 6);
    expect(m6.ok && m6.expandedFromMacro === '0 0 * * * *').toBe(true);
  });

  it('allows bare ? only on dom/dow fields and rejects ?/step or ? in lists/other fields', () => {
    expect(parseCronExpression('? ? ? ? ?', 5).ok).toBe(false);
    expect(parseCronExpression('?/5 * * * *', 5).ok).toBe(false);
    expect(parseCronExpression('0 0 ?/2 * *', 5).ok).toBe(false);
    expect(parseCronExpression('0 0 ?,1 * *', 5).ok).toBe(false);
    expect(parseCronExpression('0 0 ? * 1-5', 5).ok).toBe(true);
    expect(parseCronExpression('0 0 15 * ?', 5).ok).toBe(true);
    expect(parseCronExpression('0 0 0 ? * 1-5', 6).ok).toBe(true);
  });

  it('computes sparse schedules (@yearly, 20 leap-year Feb-29 runs skipping 2100) and impossible Feb-31', () => {
    const base = new Date('2026-06-01T00:00:00Z');

    const yearlySpec = parseCronExpression('@yearly', 5);
    expect(yearlySpec.ok).toBe(true);
    if (yearlySpec.ok) {
      const runs = computeNextCronRuns(yearlySpec, 'UTC', 5, base);
      expect(runs.map((d) => d.getUTCFullYear())).toEqual([2027, 2028, 2029, 2030, 2031]);
    }

    const feb29Spec = parseCronExpression('0 0 29 2 *', 5);
    expect(feb29Spec.ok).toBe(true);
    if (feb29Spec.ok) {
      const runs5 = computeNextCronRuns(feb29Spec, 'UTC', 5, base);
      expect(runs5.map((d) => d.getUTCFullYear())).toEqual([2028, 2032, 2036, 2040, 2044]);
      const runs20 = computeNextCronRuns(feb29Spec, 'UTC', 20, base);
      expect(runs20).toHaveLength(20);
      expect(runs20.some((d) => d.getUTCFullYear() === 2100)).toBe(false);
    }

    const feb31Spec = parseCronExpression('0 0 31 2 *', 5);
    expect(feb31Spec.ok).toBe(true);
    if (feb31Spec.ok) {
      expect(computeNextCronRuns(feb31Spec, 'UTC', 5, base)).toHaveLength(0);
    }
  });

  it('handles DST fall-back (negative & positive offsets + boundary crossing) and spring-forward accurately', () => {
    const everyMin = parseCronExpression('* * * * *', 5);
    expect(everyMin.ok).toBe(true);
    if (everyMin.ok) {
      // America/New_York fall-back from 01:00 EST (2026-11-01T06:00:00Z)
      const nyEst = computeNextCronRuns(
        everyMin,
        'America/New_York',
        3,
        new Date('2026-11-01T06:00:00Z')
      );
      expect(nyEst.map((d) => d.toISOString())).toEqual([
        '2026-11-01T06:01:00.000Z',
        '2026-11-01T06:02:00.000Z',
        '2026-11-01T06:03:00.000Z',
      ]);

      // America/New_York crossing fall-back boundary from 01:58 EDT (2026-11-01T05:58:00Z)
      const nyCross = computeNextCronRuns(
        everyMin,
        'America/New_York',
        5,
        new Date('2026-11-01T05:58:00Z')
      );
      expect(nyCross.map((d) => d.toISOString())).toEqual([
        '2026-11-01T05:59:00.000Z',
        '2026-11-01T06:00:00.000Z',
        '2026-11-01T06:01:00.000Z',
        '2026-11-01T06:02:00.000Z',
        '2026-11-01T06:03:00.000Z',
      ]);

      // Europe/Berlin fall-back from 02:00 CEST (2026-10-25T00:00:00Z)
      const berlinCest = computeNextCronRuns(
        everyMin,
        'Europe/Berlin',
        3,
        new Date('2026-10-25T00:00:00Z')
      );
      expect(berlinCest.map((d) => d.toISOString())).toEqual([
        '2026-10-25T00:01:00.000Z',
        '2026-10-25T00:02:00.000Z',
        '2026-10-25T00:03:00.000Z',
      ]);

      // America/New_York 6-field crossing fall-back boundary should be accurate and fast (<100ms)
      const everySec = parseCronExpression('* * * * * *', 6);
      expect(everySec.ok).toBe(true);
      if (everySec.ok) {
        const t0 = Date.now();
        const nySecCross = computeNextCronRuns(
          everySec,
          'America/New_York',
          5,
          new Date('2026-11-01T05:59:58Z')
        );
        expect(Date.now() - t0).toBeLessThan(100);
        expect(nySecCross.map((d) => d.toISOString())).toEqual([
          '2026-11-01T05:59:59.000Z',
          '2026-11-01T06:00:00.000Z',
          '2026-11-01T06:00:01.000Z',
          '2026-11-01T06:00:02.000Z',
          '2026-11-01T06:00:03.000Z',
        ]);
      }

      // Invalid timezone must fall back gracefully instead of throwing RangeError
      const fallbackRuns = computeNextCronRuns(
        everyMin,
        'Invalid/Zone',
        2,
        new Date('2026-06-01T00:00:00Z')
      );
      expect(fallbackRuns.map((d) => d.toISOString())).toEqual([
        '2026-06-01T00:01:00.000Z',
        '2026-06-01T00:02:00.000Z',
      ]);

      // Europe/Berlin crossing fall-back boundary from 02:58 CEST (2026-10-25T00:58:00Z)
      const berlinCross = computeNextCronRuns(
        everyMin,
        'Europe/Berlin',
        5,
        new Date('2026-10-25T00:58:00Z')
      );
      expect(berlinCross.map((d) => d.toISOString())).toEqual([
        '2026-10-25T00:59:00.000Z',
        '2026-10-25T01:00:00.000Z',
        '2026-10-25T01:01:00.000Z',
        '2026-10-25T01:02:00.000Z',
        '2026-10-25T01:03:00.000Z',
      ]);
    }

    // America/New_York spring-forward: 2026-03-08 02:30 does not exist -> skips to 2026-03-09 02:30 EDT (06:30Z)
    const springSpec = parseCronExpression('30 2 * * *', 5);
    expect(springSpec.ok).toBe(true);
    if (springSpec.ok) {
      const nySpring = computeNextCronRuns(
        springSpec,
        'America/New_York',
        2,
        new Date('2026-03-08T05:00:00Z')
      );
      expect(nySpring.map((d) => d.toISOString())).toEqual([
        '2026-03-09T06:30:00.000Z',
        '2026-03-10T06:30:00.000Z',
      ]);
    }
  });

  it('describes 6-field seconds accurately and localizes across all 9 locales with explicit dom OR dow', () => {
    const s1 = parseCronExpression('* 0 9 * * *', 6);
    expect(s1.ok).toBe(true);
    if (s1.ok) {
      const desc = describeCronHuman(s1, 'en');
      expect(desc).not.toContain('0*');
      expect(desc).toContain('sec *');
    }

    const s2 = parseCronExpression('*/10 */5 * * * *', 6);
    expect(s2.ok).toBe(true);
    if (s2.ok) {
      expect(describeCronHuman(s2, 'en')).toContain('sec */10');
    }

    const s3 = parseCronExpression('30 0 9 * * *', 6);
    expect(s3.ok).toBe(true);
    if (s3.ok) {
      expect(describeCronHuman(s3, 'en')).toContain('09:00:30');
    }

    const sLead = parseCronExpression('008 009 * * *', 5);
    expect(sLead.ok).toBe(true);
    if (sLead.ok) {
      expect(describeCronHuman(sLead, 'en')).toBe('At 09:08, every day');
    }

    const sZhTw = parseCronExpression('0 9 * * 1', 5);
    expect(sZhTw.ok).toBe(true);
    if (sZhTw.ok) {
      const desc = describeCronHuman(sZhTw, 'zh-tw');
      expect(desc).toContain('執行');
      expect(desc).not.toContain('执行');
      expect(desc).not.toContain('周');
    }

    const orSpec = parseCronExpression('0 9 15 * 1', 5);
    expect(orSpec.ok).toBe(true);
    if (orSpec.ok) {
      const enDesc = describeCronHuman(orSpec, 'en');
      expect(enDesc).toContain('or');
      for (const loc of SUPPORTED_LOCALES) {
        const desc = describeCronHuman(orSpec, loc);
        expect(desc.length).toBeGreaterThan(5);
        if (loc !== 'en') {
          expect(desc).not.toBe(enDesc);
        }
      }
    }
  });
});
