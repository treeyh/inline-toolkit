import { describe, expect, it, vi } from 'vitest';

vi.mock('vscode', () => {
  class Position {
    constructor(
      public readonly line: number,
      public readonly character: number
    ) {}
  }
  class Range {
    constructor(
      public readonly start: Position,
      public readonly end: Position
    ) {}
  }
  class MarkdownString {
    public value = '';
    public supportThemeIcons = false;
    public isTrusted: unknown = false;
    public readonly textCalls: string[] = [];
    public readonly markdownCalls: string[] = [];
    appendMarkdown(str: string): this {
      this.markdownCalls.push(str);
      this.value += str;
      return this;
    }
    appendText(str: string): this {
      this.textCalls.push(str);
      // Mirror VS Code MarkdownString.appendText escaping of Markdown syntax chars
      this.value += str.replace(/[\\`*_{}[\]()#+\-.!]/g, '\\$&');
      return this;
    }
  }
  class Hover {
    constructor(
      public readonly contents: MarkdownString,
      public readonly range?: Range
    ) {}
  }
  return {
    Position,
    Range,
    MarkdownString,
    Hover,
    env: { language: 'en' },
    workspace: {
      getConfiguration: () => ({
        get: (_k: string, fallback?: unknown) => fallback,
      }),
    },
  };
});

import { InlineToolkitHoverProvider } from '../../src/providers/hoverProvider.js';

function hoverAt(lineText: string, character: number, scheme = 'file', languageId = 'typescript') {
  const provider = new InlineToolkitHoverProvider();
  const doc = {
    languageId,
    uri: { scheme, toString: () => `${scheme}:///test.${languageId}` },
    lineAt: () => ({ text: lineText }),
  };
  return provider.provideHover(doc as never, { line: 0, character } as never) as {
    contents: { value: string; textCalls: string[]; markdownCalls: string[] };
  } | null;
}

describe('InlineToolkitHoverProvider Markdown rendering safety', () => {
  it('escapes Crontab descriptions containing multiple asterisks via appendText so italics do not corrupt output', () => {
    const hover = hoverAt('const c = "0 0 */2 */3 *";', 15);
    expect(hover).not.toBeNull();
    expect(hover!.contents.textCalls).toContain('At 00:00, in month */3 · day */2 of month');
    expect(hover!.contents.markdownCalls.some((s) => s.includes('in month */3'))).toBe(false);
    expect(hover!.contents.value).toContain('\\*/3');
  });

  it('renders object sub/exp as JSON and avoids broken empty backticks for blank or backtick-only alg/sub', () => {
    const h = Buffer.from(JSON.stringify({ alg: '`', typ: 'JWT' })).toString('base64url');
    const p = Buffer.from(
      JSON.stringify({ sub: { id: 1 }, exp: { ts: 123 } })
    ).toString('base64url');
    const hover = hoverAt(`const t = "${h}.${p}.sig";`, 20);
    expect(hover).not.toBeNull();
    const md = hover!.contents.value;
    expect(md).not.toContain('[object Object]');
    expect(md).not.toContain('``');
    expect(md).toContain('{"id":1}');
    expect(md).toContain('{"ts":123}');
  });

  it('omits Replace ISO mutation link on read-only git diff documents while keeping preview, Copy, and Open Panel', () => {
    const editableHover = hoverAt('const ts = 1764310700;', 14, 'file');
    expect(editableHover).not.toBeNull();
    expect(editableHover!.contents.value).toContain('inlineToolkit.hoverReplaceIso');

    const gitHover = hoverAt('const ts = 1764310700;', 14, 'git');
    expect(gitHover).not.toBeNull();
    expect(gitHover!.contents.value).toContain('UTC (ISO)');
    expect(gitHover!.contents.value).toContain('inlineToolkit.hoverCopy');
    expect(gitHover!.contents.value).toContain('inlineToolkit.hoverOpenPanel');
    expect(gitHover!.contents.value).not.toContain('inlineToolkit.hoverReplaceIso');
  });

  it('provides hover previews in plaintext (untitled/.txt) and markdown (.md) documents by default', () => {
    const untitledHover = hoverAt('1764310700', 4, 'untitled', 'plaintext');
    expect(untitledHover).not.toBeNull();
    expect(untitledHover!.contents.value).toContain('UTC (ISO)');

    const txtHover = hoverAt('019a9f82-3b1c-7d2a-8e4f-1a2b3c4d5e6f', 10, 'file', 'plaintext');
    expect(txtHover).not.toBeNull();
    expect(txtHover!.contents.value).toContain('UTC (ISO)');

    const mdHover = hoverAt('Timestamp: 1764310700', 14, 'file', 'markdown');
    expect(mdHover).not.toBeNull();
    expect(mdHover!.contents.value).toContain('UTC (ISO)');
  });
});
