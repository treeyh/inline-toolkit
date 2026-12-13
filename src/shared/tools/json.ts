export type JsonOperation =
  | 'prettify'
  | 'minify'
  | 'sort'
  | 'validate'
  | 'escape'
  | 'unescape'
  | 'toUnicode'
  | 'fromUnicode';

export type JsonTransformOperation = Exclude<JsonOperation, 'validate'>;
export type JsonParsedTransformOperation = Exclude<JsonTransformOperation, 'unescape'>;
export type JsonIndentOption = '2' | '4' | 'tab';
export type JsonErrorCode = 'INVALID_JSON' | 'UNESCAPE_NOT_STRING' | 'UNESCAPE_INVALID';

export class JsonToolError extends Error {
  public readonly code: JsonErrorCode;
  public readonly line: number | null;
  public readonly col: number | null;

  constructor(
    code: JsonErrorCode,
    message: string,
    line: number | null = null,
    col: number | null = null
  ) {
    super(message);
    this.name = 'JsonToolError';
    this.code = code;
    this.line = line;
    this.col = col;
  }
}

export type JsonValidationResult =
  | { valid: true; value: unknown }
  | { valid: false; error: string; line: number | null; col: number | null };

export interface JsonStats {
  type: string;
  keys: number;
  depth: number;
}

const MAX_SAFE_INT_STR = '9007199254740991';

export function extractJsonErrorLocation(
  input: string,
  message: string
): { line: number | null; col: number | null } {
  const lcMatch = /line\s+(\d+)\s+column\s+(\d+)/i.exec(message);
  if (lcMatch) {
    return { line: Number(lcMatch[1]), col: Number(lcMatch[2]) };
  }
  const posMatch = /position\s+(\d+)/i.exec(message);
  if (posMatch) {
    const pos = Math.max(0, Math.min(Number(posMatch[1]), input.length));
    const lines = input.slice(0, pos).split('\n');
    return { line: lines.length, col: (lines[lines.length - 1]?.length ?? 0) + 1 };
  }
  return { line: null, col: null };
}

function parseStrictJson(input: string): unknown {
  try {
    return JSON.parse(input) as unknown;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const loc = extractJsonErrorLocation(input, message);
    throw new JsonToolError('INVALID_JSON', message, loc.line, loc.col);
  }
}

function stripOuterQuotes(value: string): string {
  if (value.length > 2 && value.startsWith('"') && value.endsWith('"')) {
    return value.slice(1, -1);
  }
  return value;
}

function wrapIfBareObject(value: string): string {
  if (
    (value.startsWith('{') && value.endsWith('}')) ||
    (value.startsWith('[') && value.endsWith(']')) ||
    (value.length >= 4 && value.startsWith('\\"') && value.endsWith('\\"'))
  ) {
    return `"${value}"`;
  }
  return value;
}

function sortJsonValue(value: unknown): unknown {
  if (value === null || typeof value !== 'object') {
    return value;
  }

  const rootHolder: { result?: unknown } = {};
  const stack: Array<{
    source: unknown;
    assign: (sortedVal: unknown) => void;
  }> = [
    {
      source: value,
      assign: (sortedVal) => {
        rootHolder.result = sortedVal;
      },
    },
  ];

  while (stack.length > 0) {
    const frame = stack.pop()!;
    const current = frame.source;
    if (current === null || typeof current !== 'object') {
      frame.assign(current);
      continue;
    }
    if (Array.isArray(current)) {
      const out = new Array<unknown>(current.length);
      frame.assign(out);
      for (let i = current.length - 1; i >= 0; i--) {
        const idx = i;
        stack.push({
          source: current[idx],
          assign: (v) => {
            out[idx] = v;
          },
        });
      }
      continue;
    }
    const record = current as Record<string, unknown>;
    const sorted = Object.create(null) as Record<string, unknown>;
    frame.assign(sorted);
    const keys = Object.keys(record).sort((left, right) =>
      left < right ? -1 : left > right ? 1 : 0
    );
    // Reserve sorted key order synchronously before children populate values
    for (const key of keys) {
      sorted[key] = undefined;
    }
    for (let i = keys.length - 1; i >= 0; i--) {
      const key = keys[i]!;
      stack.push({
        source: record[key],
        assign: (v) => {
          sorted[key] = v;
        },
      });
    }
  }

  return rootHolder.result;
}

export function resolveJsonIndent(option: JsonIndentOption): number | '\t' {
  if (option === 'tab') {
    return '\t';
  }
  return option === '2' ? 2 : 4;
}

/**
 * Serializes an already-parsed JSON value for any non-unescape operation,
 * avoiding redundant JSON.parse passes on large payloads.
 */
export function transformParsedJsonValue(
  op: JsonParsedTransformOperation,
  value: unknown,
  indent: string | number = 4
): string {
  try {
    switch (op) {
      case 'prettify':
        return JSON.stringify(value, null, indent);
      case 'minify':
      case 'fromUnicode':
        return JSON.stringify(value);
      case 'sort':
        return JSON.stringify(sortJsonValue(value), null, indent);
      case 'escape':
        return stripOuterQuotes(JSON.stringify(JSON.stringify(value)));
      case 'toUnicode':
        return JSON.stringify(value).replace(
          /[^\x00-\x7F]/g,
          (ch) => `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`
        );
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new JsonToolError('INVALID_JSON', message);
  }
}

export function prettifyJson(input: string, indent: string | number = 4): string {
  return transformParsedJsonValue('prettify', parseStrictJson(input), indent);
}

export function minifyJson(input: string): string {
  return transformParsedJsonValue('minify', parseStrictJson(input));
}

export function escapeJson(input: string): string {
  return transformParsedJsonValue('escape', parseStrictJson(input));
}

export function unescapeJson(input: string): string {
  let parsed: unknown;
  try {
    parsed = JSON.parse(input) as unknown;
  } catch (initialError) {
    const trimmed = input.trim();
    const wrapped = wrapIfBareObject(trimmed);
    if (wrapped === trimmed) {
      throw new JsonToolError(
        'UNESCAPE_INVALID',
        initialError instanceof Error ? initialError.message : 'Invalid escaped JSON string'
      );
    }
    let unescaped: unknown;
    try {
      unescaped = JSON.parse(wrapped) as unknown;
    } catch (wrapError) {
      throw new JsonToolError(
        'UNESCAPE_INVALID',
        wrapError instanceof Error ? wrapError.message : 'Invalid escaped JSON string'
      );
    }
    if (typeof unescaped !== 'string' || unescaped === trimmed) {
      throw new JsonToolError('UNESCAPE_INVALID', 'Invalid escaped JSON string');
    }
    return unescaped;
  }

  if (typeof parsed !== 'string') {
    throw new JsonToolError('UNESCAPE_NOT_STRING', 'Unescaped value is not a string');
  }
  return parsed;
}

/**
 * Converts JSON to single-line minified JSON with all non-ASCII UTF-16 code units
 * encoded as \uXXXX (matching json-toolkit behavior).
 */
export function jsonToUnicode(input: string): string {
  return transformParsedJsonValue('toUnicode', parseStrictJson(input));
}

/**
 * Decodes \uXXXX escapes in JSON and outputs single-line minified JSON
 * (matching json-toolkit behavior).
 */
export function unicodeFromJson(input: string): string {
  return transformParsedJsonValue('fromUnicode', parseStrictJson(input));
}

export function sortJsonByKey(input: string, indent: string | number = 4): string {
  return transformParsedJsonValue('sort', parseStrictJson(input), indent);
}

export function validateJson(input: string): JsonValidationResult {
  try {
    const value = JSON.parse(input) as unknown;
    return { valid: true, value };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const loc = extractJsonErrorLocation(input, message);
    return { valid: false, error: message, line: loc.line, col: loc.col };
  }
}

export function executeJsonTransform(
  op: JsonTransformOperation,
  input: string,
  indent: string | number = 4
): string {
  if (op === 'unescape') {
    return unescapeJson(input);
  }
  return transformParsedJsonValue(op, parseStrictJson(input), indent);
}

/**
 * Single-pass O(N) scan for unquoted integer literals exceeding Number.MAX_SAFE_INTEGER.
 * Avoids regex backtracking on bare escaped JSON or unclosed quotes.
 */
export function hasLargeInteger(input: string): boolean {
  let inString = false;
  let escaped = false;
  const len = input.length;

  for (let i = 0; i < len; i++) {
    const ch = input.charCodeAt(i);
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === 92 /* \ */) {
        escaped = true;
      } else if (ch === 34 /* " */) {
        inString = false;
      }
      continue;
    }

    if (ch === 34 /* " */) {
      inString = true;
      continue;
    }

    const isMinus = ch === 45 /* - */;
    const isDigit = ch >= 48 && ch <= 57;
    if (
      !isDigit &&
      !(isMinus && i + 1 < len && input.charCodeAt(i + 1) >= 48 && input.charCodeAt(i + 1) <= 57)
    ) {
      continue;
    }

    const prev = i > 0 ? input.charCodeAt(i - 1) : -1;
    const prevIsDigitOrDot = (prev >= 48 && prev <= 57) || prev === 46 /* . */;

    let start = isMinus ? i + 1 : i;
    let end = start;
    while (end < len) {
      const d = input.charCodeAt(end);
      if (d < 48 || d > 57) break;
      end++;
    }

    const next = end < len ? input.charCodeAt(end) : -1;
    const nextIsDot = next === 46 /* . */;

    if (!prevIsDigitOrDot && !nextIsDot) {
      while (start < end - 1 && input.charCodeAt(start) === 48 /* leading 0 */) {
        start++;
      }
      const digitLen = end - start;
      if (digitLen > 16 || (digitLen === 16 && input.slice(start, end) > MAX_SAFE_INT_STR)) {
        return true;
      }
    }

    i = end - 1;
  }

  return false;
}

export function inspectJsonStats(value: unknown): JsonStats {
  const type =
    value === null
      ? 'null'
      : Array.isArray(value)
        ? `Array[${value.length}]`
        : typeof value === 'object'
          ? 'Object'
          : typeof value;

  if (value === null || typeof value !== 'object') {
    return { type, keys: 0, depth: 0 };
  }

  let keys = 0;
  let maxDepth = 1;
  const stack: Array<{ node: object; depth: number }> = [{ node: value, depth: 1 }];

  while (stack.length > 0) {
    const { node, depth } = stack.pop()!;
    if (depth > maxDepth) {
      maxDepth = depth;
    }
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) {
        const item = node[i];
        if (item !== null && typeof item === 'object') {
          stack.push({ node: item, depth: depth + 1 });
        }
      }
    } else {
      const record = node as Record<string, unknown>;
      const objKeys = Object.keys(record);
      keys += objKeys.length;
      for (let i = 0; i < objKeys.length; i++) {
        const child = record[objKeys[i]!];
        if (child !== null && typeof child === 'object') {
          stack.push({ node: child, depth: depth + 1 });
        }
      }
    }
  }

  return { type, keys, depth: maxDepth };
}
