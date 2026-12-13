import { describe, expect, it, vi } from 'vitest';
import {
  createJsonCommandHandlers,
  JSON_COMMAND_IDS,
  resolveEditorIndent,
  type JsonCommandHost,
  type JsonEditorTarget,
} from '../../src/jsonCommands.js';

function createHost(editor?: Partial<JsonEditorTarget>, showToast = true) {
  const replacements: Array<{ target: 'selection' | 'document'; content: string }> = [];
  const infos: string[] = [];
  const errors: string[] = [];
  const openedPanels: string[] = [];

  const activeEditor: JsonEditorTarget | undefined = editor
    ? {
        hasSelection: false,
        selectedText: editor.fullText ?? '',
        fullText: '',
        indent: 4,
        replace: vi.fn(async (target, content) => {
          replacements.push({ target, content });
          return true;
        }),
        ...editor,
      }
    : undefined;

  const host: JsonCommandHost = {
    getLocale: () => 'en',
    shouldShowToast: () => showToast,
    getActiveEditor: () => activeEditor,
    showInfo: (msg) => infos.push(msg),
    showError: (msg) => errors.push(msg),
    openInJsonPanel: vi.fn(async (content: string) => {
      openedPanels.push(content);
    }),
  };

  return { host, handlers: createJsonCommandHandlers(host), replacements, infos, errors, openedPanels };
}

describe('editor JSON command handlers (selection-first + auto-fallback)', () => {
  it('resolves VS Code editor indentation options', () => {
    expect(resolveEditorIndent({ insertSpaces: false, tabSize: 4 })).toBe('\t');
    expect(resolveEditorIndent({ insertSpaces: true, tabSize: 2 })).toBe(2);
    expect(resolveEditorIndent({ insertSpaces: true, tabSize: '2' })).toBe(2);
    expect(resolveEditorIndent({})).toBe(4);
  });

  it('transforms valid selection in place without touching rest of document', async () => {
    const { handlers, replacements, infos, errors } = createHost({
      hasSelection: true,
      selectedText: '"{\\"b\\":2,\\"a\\":1}"',
      fullText: '{"raw": "{\\"b\\":2,\\"a\\":1}"}',
      indent: 2,
    });

    await handlers[JSON_COMMAND_IDS.unescape]();

    expect(replacements).toEqual([{ target: 'selection', content: '{"b":2,"a":1}' }]);
    expect(errors).toHaveLength(0);
    expect(infos).toHaveLength(1);
  });

  it('automatically falls back to full document when selection is invalid JSON', async () => {
    const { handlers, replacements, infos, errors } = createHost({
      hasSelection: true,
      selectedText: '"b": 2',
      fullText: '{"b":2,"a":1}',
      indent: 2,
    });

    await handlers[JSON_COMMAND_IDS.sortByKey]();

    expect(replacements).toEqual([
      {
        target: 'document',
        content: '{\n  "a": 1,\n  "b": 2\n}',
      },
    ]);
    expect(errors).toHaveLength(0);
    expect(infos).toHaveLength(1);
    expect(infos[0]).toMatch(/fallback|full document/i);
  });

  it('outputs single-line minified JSON for jsonToUnicode and unicodeFromJson', async () => {
    const toUni = createHost({
      hasSelection: false,
      fullText: '{\n  "msg": "你好 🚀"\n}',
      selectedText: '{\n  "msg": "你好 🚀"\n}',
    });
    await toUni.handlers[JSON_COMMAND_IDS.toUnicode]();
    expect(toUni.replacements).toEqual([
      { target: 'document', content: '{"msg":"\\u4f60\\u597d \\ud83d\\ude80"}' },
    ]);

    const fromUni = createHost({
      hasSelection: false,
      fullText: '{\n  "msg": "\\u4f60\\u597d \\ud83d\\ude80"\n}',
      selectedText: '{\n  "msg": "\\u4f60\\u597d \\ud83d\\ude80"\n}',
    });
    await fromUni.handlers[JSON_COMMAND_IDS.fromUnicode]();
    expect(fromUni.replacements).toEqual([
      { target: 'document', content: '{"msg":"你好 🚀"}' },
    ]);
  });

  it('validates selection directly without falling back to full document', async () => {
    const invalidSel = createHost({
      hasSelection: true,
      selectedText: '{broken',
      fullText: '{"valid": true}',
    });
    await invalidSel.handlers[JSON_COMMAND_IDS.validate]();
    expect(invalidSel.infos).toHaveLength(0);
    expect(invalidSel.errors).toHaveLength(1);

    const validDoc = createHost({
      hasSelection: false,
      selectedText: '{"valid": true}',
      fullText: '{"valid": true}',
    });
    await validDoc.handlers[JSON_COMMAND_IDS.validate]();
    expect(validDoc.errors).toHaveLength(0);
    expect(validDoc.infos).toHaveLength(1);
  });

  it('reports specific unescape error when neither selection nor full document is an escaped string', async () => {
    const { handlers, replacements, errors } = createHost({
      hasSelection: true,
      selectedText: '{invalid',
      fullText: '{"a": 1}',
    });

    await handlers[JSON_COMMAND_IDS.unescape]();

    expect(replacements).toHaveLength(0);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/not an escaped JSON string/i);

    // Primary error UNESCAPE_NOT_STRING takes precedence when fallback document is non-JSON markdown
    const primaryNotString = createHost({
      hasSelection: true,
      selectedText: '{"a": 1}',
      fullText: '# Notes\nSome markdown text {"a": 1}',
    });
    await primaryNotString.handlers[JSON_COMMAND_IDS.unescape]();
    expect(primaryNotString.replacements).toHaveLength(0);
    expect(primaryNotString.errors).toHaveLength(1);
    expect(primaryNotString.errors[0]).toMatch(/not an escaped JSON string/i);
  });

  it('suppresses transform info toasts when shouldShowToast is false while still showing validate info and errors', async () => {
    const silent = createHost(
      {
        hasSelection: false,
        fullText: '{"b":2,"a":1}',
        selectedText: '{"b":2,"a":1}',
      },
      false
    );
    await silent.handlers[JSON_COMMAND_IDS.minify]();
    expect(silent.replacements).toHaveLength(1);
    expect(silent.infos).toHaveLength(0);
    expect(silent.errors).toHaveLength(0);

    await silent.handlers[JSON_COMMAND_IDS.validate]();
    expect(silent.infos).toHaveLength(1);

    const silentErr = createHost(
      {
        hasSelection: false,
        fullText: '{broken',
        selectedText: '{broken',
      },
      false
    );
    await silentErr.handlers[JSON_COMMAND_IDS.minify]();
    expect(silentErr.errors).toHaveLength(1);
  });

  it('escapes minified JSON via inlineToolkit.json.escape command', async () => {
    const { handlers, replacements, errors } = createHost({
      hasSelection: false,
      fullText: '{\n  "a": "hi"\n}',
      selectedText: '{\n  "a": "hi"\n}',
    });
    await handlers[JSON_COMMAND_IDS.escape]();
    expect(replacements).toEqual([{ target: 'document', content: '{\\"a\\":\\"hi\\"}' }]);
    expect(errors).toHaveLength(0);
  });

  it('opens JSON panel with selection first or full document fallback, guarding whitespace', async () => {
    const withSel = createHost({
      hasSelection: true,
      selectedText: '{"sel":1}',
      fullText: '{"full":2}',
    });
    await withSel.handlers[JSON_COMMAND_IDS.openInPanel]();
    expect(withSel.openedPanels).toEqual(['{"sel":1}']);

    // Whitespace-only selection falls back to full document
    const blankSel = createHost({
      hasSelection: true,
      selectedText: '   \n\t  ',
      fullText: '{"full":2}',
    });
    await blankSel.handlers[JSON_COMMAND_IDS.openInPanel]();
    expect(blankSel.openedPanels).toEqual(['{"full":2}']);

    // Whitespace-only document warns instead of clearing panel input
    const blankDoc = createHost({
      hasSelection: false,
      selectedText: '   \n  ',
      fullText: '   \n  ',
    });
    await blankDoc.handlers[JSON_COMMAND_IDS.openInPanel]();
    expect(blankDoc.openedPanels).toEqual([]);
    expect(blankDoc.errors).toHaveLength(1);

    const fullDoc = createHost({
      hasSelection: false,
      selectedText: '{"full":2}',
      fullText: '{"full":2}',
    });
    await fullDoc.handlers[JSON_COMMAND_IDS.openInPanel]();
    expect(fullDoc.openedPanels).toEqual(['{"full":2}']);
  });

  it('reports clear errors when there is no active editor or edit fails', async () => {
    const noEd = createHost(undefined);
    await noEd.handlers[JSON_COMMAND_IDS.prettify]();
    expect(noEd.errors).toHaveLength(1);

    const failedEdit = createHost({
      hasSelection: false,
      fullText: '{"a":1}',
      selectedText: '{"a":1}',
      replace: vi.fn(async () => false),
    });
    await failedEdit.handlers[JSON_COMMAND_IDS.minify]();
    expect(failedEdit.errors).toHaveLength(1);
    expect(failedEdit.infos).toHaveLength(0);
  });

  it('does not read lazy fullText when a valid selection succeeds without fallback', async () => {
    const fullTextGetter = vi.fn(() => '{"should":"not-read"}');
    const target: JsonEditorTarget = {
      hasSelection: true,
      selectedText: '{"b":1,"a":2}',
      get fullText() {
        return fullTextGetter();
      },
      indent: 2,
      replace: vi.fn(async () => true),
    };
    const handlers = createJsonCommandHandlers({
      getLocale: () => 'en',
      shouldShowToast: () => false,
      getActiveEditor: () => target,
      showInfo: vi.fn(),
      showError: vi.fn(),
      openInJsonPanel: vi.fn(async () => undefined),
    });

    await handlers[JSON_COMMAND_IDS.minify]();
    await handlers[JSON_COMMAND_IDS.validate]();
    await handlers[JSON_COMMAND_IDS.openInPanel]();
    expect(fullTextGetter).not.toHaveBeenCalled();
  });
});
