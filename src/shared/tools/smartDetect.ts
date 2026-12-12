import { detectLikelyCronExpression } from './crontab.js';
import { parseJwtToken } from './jwt.js';
import { isYearInRange, parseTimestampInput } from './timestamp.js';
import { parseUuid } from './uuid.js';

export interface SmartDetectMatch {
  kind: 'timestamp' | 'uuid' | 'jwt' | 'crontab';
  value: string;
}

const STRICT_TS_RE = /^(?:\d{10}|\d{13}|\d{16}|\d{19})$/;

function unwrapQuotes(raw: string): string {
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'")) ||
    (trimmed.startsWith('`') && trimmed.endsWith('`'))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export function detectSmartInput(
  text: string,
  yearRange: [number, number] = [2000, 2100]
): SmartDetectMatch | null {
  if (!text || text.includes('\n') || text.includes('\r')) {
    return null;
  }

  const trimmed = unwrapQuotes(text);
  if (!trimmed || trimmed.length > 8192) {
    return null;
  }

  if (trimmed.length <= 64) {
    if (STRICT_TS_RE.test(trimmed)) {
      const parsed = parseTimestampInput(trimmed, 'auto');
      if (parsed && isYearInRange(parsed.date, yearRange)) {
        return { kind: 'timestamp', value: trimmed };
      }
      return null;
    }

    const uuid = parseUuid(trimmed);
    if (uuid.valid) {
      return { kind: 'uuid', value: trimmed };
    }
  }

  if (trimmed.includes('.')) {
    const jwt = parseJwtToken(trimmed);
    if (
      jwt.ok &&
      (typeof jwt.header.alg === 'string' || typeof jwt.header.typ === 'string')
    ) {
      return { kind: 'jwt', value: trimmed };
    }
  }

  if (trimmed.length <= 128) {
    const cron = detectLikelyCronExpression(trimmed);
    if (cron) {
      return { kind: 'crontab', value: cron.normalized };
    }
  }

  return null;
}
