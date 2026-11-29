import {
  isYearInRange,
  parseTimestampInput,
  type TimestampUnit,
} from '../shared/tools/timestamp.js';
import { parseUuid } from '../shared/tools/uuid.js';

export interface HoverDetectOptions {
  detectTimestamp: boolean;
  detectUuidV7: boolean;
  yearRange: [number, number];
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
    };

const UUID_RE = /(?<![0-9a-fA-F])[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-7[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}(?![0-9a-fA-F])/g;
const TIMESTAMP_RE = /(?<![\da-zA-Z_.])(\d{10}|\d{13}|\d{16}|\d{19})(?![\da-zA-Z_.])/g;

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

  if (options.detectUuidV7) {
    UUID_RE.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = UUID_RE.exec(lineText)) !== null) {
      const startCol = match.index;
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

  if (options.detectTimestamp) {
    TIMESTAMP_RE.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = TIMESTAMP_RE.exec(lineText)) !== null) {
      const raw = match[1]!;
      const startCol = match.index;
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
