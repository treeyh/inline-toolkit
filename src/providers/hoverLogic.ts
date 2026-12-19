import {
  detectLikelyCronExpression,
  type CronMode,
  type ParsedCronResult,
} from '../shared/tools/crontab.js';
import { parseJwtToken, type ParsedJwtResult } from '../shared/tools/jwt.js';
import {
  isYearInRange,
  parseTimestampInput,
  type TimestampUnit,
} from '../shared/tools/timestamp.js';
import { parseUuid } from '../shared/tools/uuid.js';

export interface HoverDetectOptions {
  detectTimestamp: boolean;
  detectUuidV7: boolean;
  detectJwt?: boolean;
  detectCrontab?: boolean;
  yearRange: [number, number];
  languageId?: string;
}

export type HoverMatch =
  | {
      kind: 'timestamp';
      raw: string;
      startCol: number;
      endCol: number;
      isQuoted: boolean;
      quoteChar: '"' | "'" | '`' | null;
      unit: TimestampUnit;
      date: Date;
      epochMs: number;
      subMsNanos: number;
    }
  | {
      kind: 'uuidV7';
      raw: string;
      startCol: number;
      endCol: number;
      normalized: string;
      v7TimestampMs: number;
      v7Date: Date;
    }
  | {
      kind: 'jwt';
      raw: string;
      startCol: number;
      endCol: number;
      parsed: Extract<ParsedJwtResult, { ok: true }>;
    }
  | {
      kind: 'crontab';
      raw: string;
      startCol: number;
      endCol: number;
      mode: CronMode;
      parsed: Extract<ParsedCronResult, { ok: true }>;
    };

const UUID_RE = /(?<![0-9a-fA-F])[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-7[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}(?![0-9a-fA-F])/g;
const TIMESTAMP_RE = /(?<![\da-zA-Z_.])(\d{10}|\d{13}|\d{16}|\d{19})(?![\da-zA-Z_.])/g;
const JWT_RE = /(?<![A-Za-z0-9_-])(e[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{2,}\.[A-Za-z0-9_-]*)(?![A-Za-z0-9_-])/g;
const YAML_CRON_RE = /^\s*(?:-\s*)?(?:cron|schedule)\s*:\s*([^\r\n#]+)/i;
const STANDALONE_CRON_6_RE = /^\s*([^\s]+\s+[^\s]+\s+[^\s]+\s+[^\s]+\s+[^\s]+\s+[^\s]+)(?=\s|$)/;
const STANDALONE_CRON_5_RE = /^\s*([^\s]+\s+[^\s]+\s+[^\s]+\s+[^\s]+\s+[^\s]+)(?=\s|$)/;
const MAX_HOVER_SCAN_RADIUS = 4096;
const MAX_QUOTED_CRON_SPAN = 128;

function isEscapedQuote(line: string, index: number): boolean {
  let backslashes = 0;
  for (let i = index - 1; i >= 0 && line[i] === '\\'; i--) {
    backslashes += 1;
  }
  return backslashes % 2 === 1;
}

function isWordApostrophe(line: string, index: number): boolean {
  if (line[index] !== "'") return false;
  const prev = index > 0 ? line[index - 1]! : '';
  const next = index + 1 < line.length ? line[index + 1]! : '';
  return /[A-Za-z0-9]/.test(prev) && /[A-Za-z0-9]/.test(next);
}

function isClosingDelimiterAt(line: string, openIdx: number, q: string): boolean {
  // Count unescaped, non-apostrophe occurrences of `q` before openIdx on this line.
  // An odd count means `openIdx` closes an earlier quoted span rather than opening a new one.
  let count = 0;
  for (let i = 0; i < openIdx; i++) {
    if (line[i] === q && !isEscapedQuote(line, i) && !isWordApostrophe(line, i)) {
      count += 1;
    }
  }
  return count % 2 === 1;
}

function findQuotedCronAtCursor(
  lineText: string,
  character: number
): Extract<HoverMatch, { kind: 'crontab' }> | null {
  const quoteChars: readonly string[] = ['"', "'", '`'];
  for (const q of quoteChars) {
    const minLeft = Math.max(0, character - MAX_QUOTED_CRON_SPAN - 1);
    let openIdx = -1;
    for (let i = character - 1; i >= minLeft; i--) {
      const ch = lineText[i];
      if (ch === '\r' || ch === '\n') break;
      if (ch === q && !isEscapedQuote(lineText, i) && !isWordApostrophe(lineText, i)) {
        openIdx = i;
        break;
      }
    }
    if (openIdx < 0) continue;
    if (isClosingDelimiterAt(lineText, openIdx, q)) continue;

    const maxRight = Math.min(lineText.length - 1, openIdx + MAX_QUOTED_CRON_SPAN + 1);
    let closeIdx = -1;
    for (let i = character; i <= maxRight; i++) {
      const ch = lineText[i];
      if (ch === '\r' || ch === '\n') break;
      if (ch === q && !isEscapedQuote(lineText, i) && !isWordApostrophe(lineText, i)) {
        closeIdx = i;
        break;
      }
    }
    if (closeIdx <= openIdx + 1) continue;

    const inner = lineText.slice(openIdx + 1, closeIdx);
    const detected = detectLikelyCronExpression(inner);
    if (!detected) continue;

    const leadingWs = inner.length - inner.trimStart().length;
    const startCol = openIdx + 1 + leadingWs;
    const endCol = startCol + detected.normalized.length;
    if (character >= startCol && character <= endCol) {
      return {
        kind: 'crontab',
        raw: detected.normalized,
        startCol,
        endCol,
        mode: detected.mode,
        parsed: detected.parsed,
      };
    }
  }
  return null;
}

function detectSurroundingQuote(
  lineText: string,
  startCol: number,
  endCol: number
): '"' | "'" | '`' | null {
  const before = startCol > 0 ? lineText[startCol - 1] : '';
  const after = endCol < lineText.length ? lineText[endCol] : '';
  if (
    (before === '"' && after === '"') ||
    (before === "'" && after === "'") ||
    (before === '`' && after === '`')
  ) {
    return before;
  }
  return null;
}

export function findHoverMatchInLine(
  lineText: string,
  character: number,
  options: HoverDetectOptions
): HoverMatch | null {
  if (!lineText || character < 0 || character > lineText.length) {
    return null;
  }

  // Bound regex scans on giant single-line files (e.g. minified bundles) to prevent ReDoS / stalls
  const winStart = Math.max(0, character - MAX_HOVER_SCAN_RADIUS);
  const winEnd = Math.min(lineText.length, character + MAX_HOVER_SCAN_RADIUS);
  const scanText =
    winStart === 0 && winEnd === lineText.length ? lineText : lineText.slice(winStart, winEnd);
  const scanChar = character - winStart;

  if (options.detectJwt !== false) {
    JWT_RE.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = JWT_RE.exec(scanText)) !== null) {
      const raw = match[1]!;
      const startCol = winStart + match.index;
      const endCol = startCol + raw.length;
      if (character >= startCol && character <= endCol) {
        const parsed = parseJwtToken(raw);
        if (
          parsed.ok &&
          (typeof parsed.header.alg === 'string' || typeof parsed.header.typ === 'string')
        ) {
          return {
            kind: 'jwt',
            raw,
            startCol,
            endCol,
            parsed,
          };
        }
      }
    }
  }

  if (options.detectUuidV7) {
    UUID_RE.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = UUID_RE.exec(scanText)) !== null) {
      const startCol = winStart + match.index;
      const endCol = startCol + match[0].length;
      if (character >= startCol && character <= endCol) {
        const parsed = parseUuid(match[0]);
        if (parsed.valid && parsed.version === 7 && parsed.v7Date && parsed.v7TimestampMs !== null) {
          return {
            kind: 'uuidV7',
            raw: match[0],
            startCol,
            endCol,
            normalized: parsed.normalized!,
            v7TimestampMs: parsed.v7TimestampMs,
            v7Date: parsed.v7Date,
          };
        }
      }
    }
  }

  if (options.detectCrontab !== false) {
    // 1. Quoted string literal containing cursor (handles apostrophes & mixed quotes cleanly)
    const quotedMatch = findQuotedCronAtCursor(lineText, character);
    if (quotedMatch) {
      return quotedMatch;
    }

    // 2. Unquoted YAML/config `cron:` / `schedule:` value (anchored at line start, stops before `#`)
    if (winStart === 0) {
      const yamlMatch = YAML_CRON_RE.exec(scanText);
      if (yamlMatch) {
        const rawVal = yamlMatch[1]!;
        const valTrimmed = rawVal.trim();
        const colonIdx = scanText.indexOf(':');
        const valStart = colonIdx >= 0 ? scanText.indexOf(valTrimmed, colonIdx + 1) : -1;
        const valEnd = valStart + valTrimmed.length;
        if (valStart >= 0 && scanChar >= valStart && scanChar <= valEnd) {
          const detected = detectLikelyCronExpression(valTrimmed);
          if (detected) {
            return {
              kind: 'crontab',
              raw: detected.normalized,
              startCol: valStart,
              endCol: valEnd,
              mode: detected.mode,
              parsed: detected.parsed,
            };
          }
        }
      }

      // 3. Standalone crontab file line: skip in markdown prose (lists/tables) and require strong cron markers
      if (options.languageId !== 'markdown') {
        for (const re of [STANDALONE_CRON_6_RE, STANDALONE_CRON_5_RE]) {
          const standaloneMatch = re.exec(scanText);
          if (!standaloneMatch) continue;
          const expr = standaloneMatch[1]!;
          const tokens = expr.split(/\s+/);
          if (tokens.every((t) => t === '*')) continue;
          // Reject lines whose only marker is a leading `*` (bullet list) or leading `N/M` (fraction / MM/DD date)
          const markerCount = tokens.filter(
            (t) => t === '*' || t.includes('/') || t === '?'
          ).length;
          const hasStrongMarker =
            markerCount >= 2 ||
            tokens.some((t, idx) => t.startsWith('*/') || t === '?' || (idx > 0 && t === '*'));
          if (!hasStrongMarker) continue;
          const startCol = scanText.indexOf(expr);
          const endCol = startCol + expr.length;
          if (startCol >= 0 && scanChar >= startCol && scanChar <= endCol) {
            const detected = detectLikelyCronExpression(expr);
            if (detected) {
              return {
                kind: 'crontab',
                raw: detected.normalized,
                startCol,
                endCol,
                mode: detected.mode,
                parsed: detected.parsed,
              };
            }
          }
        }
      }
    }
  }

  if (options.detectTimestamp) {
    TIMESTAMP_RE.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = TIMESTAMP_RE.exec(scanText)) !== null) {
      const raw = match[1]!;
      const startCol = winStart + match.index;
      const endCol = startCol + raw.length;
      if (character >= startCol && character <= endCol) {
        const parsed = parseTimestampInput(raw, 'auto');
        if (parsed && isYearInRange(parsed.date, options.yearRange)) {
          const quoteChar = detectSurroundingQuote(lineText, startCol, endCol);
          return {
            kind: 'timestamp',
            raw,
            startCol,
            endCol,
            isQuoted: quoteChar !== null,
            quoteChar,
            unit: parsed.actualUnit,
            date: parsed.date,
            epochMs: parsed.epochMs,
            subMsNanos: parsed.subMsNanos,
          };
        }
      }
    }
  }

  return null;
}

export function buildIsoReplacementText(isoUtc: string, isQuoted: boolean): string {
  return isQuoted ? isoUtc : `"${isoUtc}"`;
}

export function buildHoverCommandLink(label: string, commandId: string, args: unknown): string {
  const encoded = encodeURIComponent(JSON.stringify(args))
    .replace(/\(/g, '%28')
    .replace(/\)/g, '%29');
  return `[${label}](command:${commandId}?${encoded})`;
}
