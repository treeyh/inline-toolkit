import { describe, expect, it } from 'vitest';
import {
  escapeJson,
  executeJsonTransform,
  extractJsonErrorLocation,
  hasLargeInteger,
  inspectJsonStats,
  JsonToolError,
  jsonToUnicode,
  minifyJson,
  prettifyJson,
  resolveJsonIndent,
  sortJsonByKey,
  transformParsedJsonValue,
  unescapeJson,
  unicodeFromJson,
  validateJson,
} from '../../src/shared/tools/json.js';

describe('shared JSON tool engine (json-toolkit parity)', () => {
  it('prettifies and minifies valid JSON with custom indentation', () => {
    const raw = '{"a":1,"b":[true,null,"hi"]}';
    expect(prettifyJson(raw)).toBe('{\n    "a": 1,\n    "b": [\n        true,\n        null,\n        "hi"\n    ]\n}');
    expect(prettifyJson(raw, 2)).toBe('{\n  "a": 1,\n  "b": [\n    true,\n    null,\n    "hi"\n  ]\n}');
    expect(prettifyJson(raw, '\t')).toBe('{\n\t"a": 1,\n\t"b": [\n\t\ttrue,\n\t\tnull,\n\t\t"hi"\n\t]\n}');
    expect(minifyJson('{\n  "a": 1,\n  "b": [2, 3]\n}')).toBe('{"a":1,"b":[2,3]}');
  });

  it('escapes minified JSON without outer quotes and unescapes quoted or bare escaped payloads', () => {
    const escaped = escapeJson('{\n  "a": "hello",\n  "n": 1\n}');
    expect(escaped).toBe('{\\"a\\":\\"hello\\",\\"n\\":1}');

    // Quoted escaped JSON string
    expect(unescapeJson('"{\\"a\\":1,\\"b\\":\\"ok\\"}"')).toBe('{"a":1,"b":"ok"}');
    // Bare escaped object, array, and escaped string (including surrounding whitespace)
    expect(unescapeJson('{\\"a\\":1}')).toBe('{"a":1}');
    expect(unescapeJson('  {\\"a\\":1}\n')).toBe('{"a":1}');
    expect(unescapeJson('[\\"x\\",\\"y\\"]')).toBe('["x","y"]');
    expect(unescapeJson('\\"hello\\"')).toBe('"hello"');
    // Round-trip escape -> unescape with newlines, quotes, and CJK
    const complex = '{"msg":"你好\\n\\"world\\"","arr":[1,2]}';
    expect(unescapeJson(escapeJson(complex))).toBe(complex);
    // Empty quoted string is a valid JSON string
    expect(unescapeJson('""')).toBe('');
  });

  it('rejects valid non-string JSON on unescape without wrapping fallback', () => {
    for (const nonString of ['{"a":1}', '[1,2]', '123', 'true', 'null']) {
      try {
        unescapeJson(nonString);
        expect.unreachable(`Expected unescapeJson(${nonString}) to throw`);
      } catch (err) {
        expect(err).toBeInstanceOf(JsonToolError);
        expect((err as JsonToolError).code).toBe('UNESCAPE_NOT_STRING');
      }
    }

    for (const invalid of ['plain-text', '{invalid}', '{\\"unclosed']) {
      try {
        unescapeJson(invalid);
        expect.unreachable(`Expected unescapeJson(${invalid}) to throw`);
      } catch (err) {
        expect(err).toBeInstanceOf(JsonToolError);
        expect((err as JsonToolError).code).toBe('UNESCAPE_INVALID');
      }
    }
  });

  it('converts JSON to/from Unicode escapes as single-line minified JSON including astral emoji', () => {
    const pretty = '{\n  "msg": "你好 🚀",\n  "ascii": "ok"\n}';
    const escaped = jsonToUnicode(pretty);
    expect(escaped).toBe('{"msg":"\\u4f60\\u597d \\ud83d\\ude80","ascii":"ok"}');
    expect(escaped.includes('\n')).toBe(false);

    const restored = unicodeFromJson(escaped);
    expect(restored).toBe('{"msg":"你好 🚀","ascii":"ok"}');
    expect(restored.includes('\n')).toBe(false);
  });

  it('recursively sorts object keys lexicographically while preserving array element order and __proto__ keys', () => {
    const input = '{"z":1,"a":{"d":2,"c":[3,1,{"b":1,"a":2}]}}';
    expect(sortJsonByKey(input, 2)).toBe(
      '{\n  "a": {\n    "c": [\n      3,\n      1,\n      {\n        "a": 2,\n        "b": 1\n      }\n    ],\n    "d": 2\n  },\n  "z": 1\n}'
    );

    // Code-point lexicographical ordering (uppercase before lowercase)
    expect(sortJsonByKey('{"a":1,"B":2,"A":3}', 0)).toBe('{"A":3,"B":2,"a":1}');

    // Preserve own "__proto__" key instead of mutating prototype and dropping data
    const withProto = '{"b":1,"__proto__":{"x":1},"a":2}';
    expect(sortJsonByKey(withProto, 0)).toBe('{"__proto__":{"x":1},"a":2,"b":1}');
  });

  it('validates JSON and reports syntax error details with line/column and structure stats', () => {
    const ok = validateJson('{"a":1,"b":{"c":[1,2]}}');
    expect(ok.valid).toBe(true);
    if (ok.valid) {
      expect(inspectJsonStats(ok.value)).toEqual({ type: 'Object', keys: 3, depth: 3 });
    }

    expect(inspectJsonStats({})).toEqual({ type: 'Object', keys: 0, depth: 1 });
    expect(inspectJsonStats({ x: 1 })).toEqual({ type: 'Object', keys: 1, depth: 1 });
    expect(inspectJsonStats([1, 2])).toEqual({ type: 'Array[2]', keys: 0, depth: 1 });
    expect(inspectJsonStats('hello')).toEqual({ type: 'string', keys: 0, depth: 0 });
    expect(inspectJsonStats(null)).toEqual({ type: 'null', keys: 0, depth: 0 });

    const bad = validateJson('{\n  "a": 1\n  "b": 2\n}');
    expect(bad.valid).toBe(false);
    if (!bad.valid) {
      expect(bad.error.length).toBeGreaterThan(0);
      expect(bad.line).toBe(3);
      expect(bad.col).toBe(3);
    }

    // Also verify position-only error format fallback and no-location fallback
    expect(extractJsonErrorLocation('{\n  "a": 1\n  "b": 2\n}', 'Unexpected token at position 13')).toEqual({
      line: 3,
      col: 3,
    });
    expect(extractJsonErrorLocation('{bad}', 'Unexpected token is not valid JSON')).toEqual({
      line: null,
      col: null,
    });
  });

  it('detects unsafe 16+ digit integers linearly without catastrophic backtracking or bare-escaped false positives', () => {
    expect(hasLargeInteger('{"id":1844674407370955161}')).toBe(true);
    expect(hasLargeInteger('{"unsafe":9007199254740992}')).toBe(true);
    expect(hasLargeInteger('{"negUnsafe":-9007199254740992}')).toBe(true);
    expect(hasLargeInteger('{"safe":9007199254740991}')).toBe(false);
    expect(hasLargeInteger('{"negSafe":-9007199254740991}')).toBe(false);
    expect(hasLargeInteger('{"ts":1764310700000}')).toBe(false);
    expect(hasLargeInteger('{"quoted":"1844674407370955161"}')).toBe(false);
    expect(hasLargeInteger('{"escapedQuote":"\\"9007199254740992\\""}')).toBe(false);
    expect(hasLargeInteger('{"escapedBackslash":"\\\\","id":9007199254740992}')).toBe(true);
    expect(hasLargeInteger('{"float":1234567890.12345678901234567}')).toBe(false);

    // Must handle large bare escaped JSON (e.g. Escape -> Apply) in linear time (< 50ms)
    const manyKeys: Record<string, string> = {};
    for (let i = 0; i < 3000; i++) {
      manyKeys[`k${i}`] = `v${i}`;
    }
    const bareEscaped = escapeJson(JSON.stringify(manyKeys));
    const startedAt = performance.now();
    const detected = hasLargeInteger(bareEscaped);
    const elapsedMs = performance.now() - startedAt;
    expect(detected).toBe(false);
    expect(elapsedMs).toBeLessThan(50);

    // Unclosed quote followed by many \" must also finish in linear time
    const unclosed = `"${'\\"'.repeat(20_000)}`;
    const t0 = performance.now();
    expect(hasLargeInteger(unclosed)).toBe(false);
    expect(performance.now() - t0).toBeLessThan(50);
  });

  it('maps indent options, dispatches executeJsonTransform, and transforms already-parsed values without re-parsing', () => {
    expect(resolveJsonIndent('2')).toBe(2);
    expect(resolveJsonIndent('4')).toBe(4);
    expect(resolveJsonIndent('tab')).toBe('\t');
    expect(executeJsonTransform('minify', '{ "a": 1 }', 2)).toBe('{"a":1}');
    expect(executeJsonTransform('sort', '{"b":1,"a":2}', 2)).toBe('{\n  "a": 2,\n  "b": 1\n}');

    const parsed = JSON.parse('{"b":1,"a":"你好 🚀"}') as unknown;
    expect(transformParsedJsonValue('prettify', parsed, 2)).toBe('{\n  "b": 1,\n  "a": "你好 🚀"\n}');
    expect(transformParsedJsonValue('minify', parsed)).toBe('{"b":1,"a":"你好 🚀"}');
    expect(transformParsedJsonValue('sort', parsed, 2)).toBe('{\n  "a": "你好 🚀",\n  "b": 1\n}');
    expect(transformParsedJsonValue('escape', parsed)).toBe('{\\"b\\":1,\\"a\\":\\"你好 🚀\\"}');
    expect(transformParsedJsonValue('toUnicode', parsed)).toBe('{"b":1,"a":"\\u4f60\\u597d \\ud83d\\ude80"}');
    expect(transformParsedJsonValue('fromUnicode', parsed)).toBe('{"b":1,"a":"你好 🚀"}');
  });

  it('handles deeply nested JSON in sortJsonByKey and inspectJsonStats without stack overflow', () => {
    const safeDepth = 2000;
    let deepObj: Record<string, unknown> = { z: 1, a: 2 };
    for (let i = 0; i < safeDepth; i++) {
      deepObj = { b: deepObj, a: i };
    }
    const stats = inspectJsonStats(deepObj);
    expect(stats.depth).toBe(safeDepth + 1);
    expect(stats.keys).toBe(safeDepth * 2 + 2);

    const sortedStr = transformParsedJsonValue('sort', deepObj, 0);
    expect(sortedStr.startsWith('{"a":1999,"b":{"a":1998')).toBe(true);
    expect(sortedStr.includes('{"a":2,"z":1}')).toBe(true);

    // Even beyond V8 JSON.stringify stack limit (6000 deep), inspectJsonStats still succeeds
    // iteratively and transformParsedJsonValue converts RangeError into a typed JsonToolError
    let extremeObj: Record<string, unknown> = { z: 1, a: 2 };
    for (let i = 0; i < 6000; i++) {
      extremeObj = { b: extremeObj, a: i };
    }
    expect(inspectJsonStats(extremeObj).depth).toBe(6001);
    expect(() => transformParsedJsonValue('sort', extremeObj, 0)).toThrow(JsonToolError);
  });
});
