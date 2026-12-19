import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = {
  activeTextEditor: undefined as unknown,
  visibleTextEditors: [] as unknown[],
  activeChangeListener: null as ((ed: unknown) => void) | null,
  viewColumnChangeListener: null as ((e: { textEditor: unknown; viewColumn: number }) => void) | null,
  closeDocListener: null as ((doc: { uri: { toString: () => string } }) => void) | null,
  showTextDocumentCalls: [] as Array<{ doc: unknown; options: { viewColumn?: number; preserveFocus?: boolean } }>,
  warningMessages: [] as string[],
  infoMessages: [] as string[],
  applyEditResult: true,
  openedDocText: '1700000000',
  textDocuments: [] as Array<{ uri: { toString: () => string; scheme: string }; getText: () => string }>,
  openTextDocumentCalls: 0,
};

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
  class WorkspaceEdit {
    public replacements: Array<{ uri: unknown; range: Range; text: string }> = [];
    replace(uri: unknown, range: Range, text: string) {
      this.replacements.push({ uri, range, text });
    }
  }
  return {
    Position,
    Range,
    WorkspaceEdit,
    ViewColumn: { Active: -1, One: 1, Two: 2 },
    Uri: {
      parse: (s: string) => ({
        toString: () => s,
        scheme: s.startsWith('untitled:') ? 'untitled' : 'file',
      }),
    },
    window: {
      get activeTextEditor() {
        return state.activeTextEditor;
      },
      get visibleTextEditors() {
        return state.visibleTextEditors;
      },
      onDidChangeActiveTextEditor: vi.fn((cb: (ed: unknown) => void) => {
        state.activeChangeListener = cb;
        return { dispose: () => undefined };
      }),
      onDidChangeTextEditorViewColumn: vi.fn(
        (cb: (e: { textEditor: unknown; viewColumn: number }) => void) => {
          state.viewColumnChangeListener = cb;
          return { dispose: () => undefined };
        }
      ),
      showTextDocument: vi.fn(
        async (doc: unknown, options: { viewColumn?: number; preserveFocus?: boolean }) => {
          state.showTextDocumentCalls.push({ doc, options });
          return {
            document: doc,
            viewColumn: options.viewColumn,
            selections: [{ start: 0, end: 0 }],
            selection: { start: 0, end: 0 },
            edit: vi.fn(async (cb: (eb: { replace: () => void }) => void) => {
              cb({ replace: vi.fn() });
              return true;
            }),
          };
        }
      ),
      showWarningMessage: vi.fn((msg: string) => {
        state.warningMessages.push(msg);
      }),
      showInformationMessage: vi.fn((msg: string) => {
        state.infoMessages.push(msg);
      }),
    },
    workspace: {
      get textDocuments() {
        return state.textDocuments;
      },
      onDidCloseTextDocument: vi.fn((cb: (doc: { uri: { toString: () => string } }) => void) => {
        state.closeDocListener = cb;
        return { dispose: () => undefined };
      }),
      openTextDocument: vi.fn(async (uri: unknown) => {
        state.openTextDocumentCalls += 1;
        return {
          uri,
          getText: () => state.openedDocText,
        };
      }),
      applyEdit: vi.fn(async () => state.applyEditResult),
    },
  };
});

import { EditorTracker } from '../../src/editorActions.js';

describe('EditorTracker viewColumn preservation and read-only feedback', () => {
  beforeEach(() => {
    state.activeTextEditor = undefined;
    state.visibleTextEditors = [];
    state.activeChangeListener = null;
    state.viewColumnChangeListener = null;
    state.closeDocListener = null;
    state.showTextDocumentCalls = [];
    state.warningMessages = [];
    state.infoMessages = [];
    state.applyEditResult = true;
    state.openedDocText = '1700000000';
    state.textDocuments = [];
    state.openTextDocumentCalls = 0;
  });

  it('restores a hidden target editor in its cached viewColumn instead of falling back to ViewColumn.One', async () => {
    const editor = {
      document: {
        uri: { scheme: 'file', toString: () => 'file:///workspace/app.ts' },
        isClosed: false,
      },
      viewColumn: 2 as number | undefined,
      selections: [{ start: 0, end: 0 }],
      selection: { start: 0, end: 0 },
      edit: vi.fn(async () => true),
    };

    state.activeTextEditor = editor;
    state.visibleTextEditors = [editor];
    const tracker = new EditorTracker();

    // User opens wide panel in column 2 -> editor becomes hidden and VS Code clears editor.viewColumn
    state.activeTextEditor = undefined;
    state.visibleTextEditors = [];
    editor.viewColumn = undefined;

    const ok = await tracker.insertValues(['1700000000'], 'en', false);
    expect(ok).toBe(true);
    expect(state.showTextDocumentCalls).toHaveLength(1);
    expect(state.showTextDocumentCalls[0]?.options.viewColumn).toBe(2);

    tracker.dispose();
  });

  it('warns the user when replaceRangeVerified fails on a read-only document', async () => {
    state.applyEditResult = false;
    state.openedDocText = '1700000000';
    const tracker = new EditorTracker();

    const applied = await tracker.replaceRangeVerified(
      'file:///workspace/readonly.ts',
      0,
      0,
      0,
      10,
      '1700000000',
      '"2023-11-14T22:13:20.000Z"',
      'en',
      true
    );

    expect(applied).toBe(false);
    expect(state.warningMessages).toHaveLength(1);
    expect(state.warningMessages[0]).toMatch(/read-only|Could not insert/i);
    expect(state.infoMessages).toHaveLength(0);

    tracker.dispose();
  });

  it('reads selected text first or falls back to full document text in getSelectedOrFullText', () => {
    const editor = {
      document: {
        uri: { scheme: 'file', toString: () => 'file:///workspace/data.json' },
        isClosed: false,
        getText: vi.fn((sel?: unknown): string => (sel ? '{"sel":true}' : '{"full":true}')),
      },
      viewColumn: 1,
      selection: { isEmpty: false },
      selections: [{ isEmpty: false }],
    };
    state.activeTextEditor = editor;
    state.visibleTextEditors = [editor];

    const tracker = new EditorTracker();
    expect(tracker.getSelectedOrFullText()).toBe('{"sel":true}');

    // Whitespace-only selection falls back to full document text
    editor.document.getText.mockImplementation((sel?: unknown) => (sel ? '   \n\t ' : '{"full":true}'));
    expect(tracker.getSelectedOrFullText()).toBe('{"full":true}');

    editor.selection.isEmpty = true;
    expect(tracker.getSelectedOrFullText()).toBe('{"full":true}');

    state.activeTextEditor = undefined;
    state.visibleTextEditors = [];
    editor.document.isClosed = true;
    expect(tracker.getSelectedOrFullText()).toBeNull();

    tracker.dispose();
  });

  it('reveals a hidden background editor in its cached viewColumn before applying replaceInEditor', async () => {
    const staleEdit = vi.fn(async () => false);
    const editor = {
      document: {
        uri: { scheme: 'file', toString: () => 'file:///workspace/config.json' },
        isClosed: false,
      },
      viewColumn: 2 as number | undefined,
      selections: [{ start: 0, end: 0 }],
      selection: { start: 0, end: 0 },
      edit: staleEdit,
    };

    state.activeTextEditor = editor;
    state.visibleTextEditors = [editor];
    const tracker = new EditorTracker();

    // Wide panel opens in column 2 -> config.json becomes hidden in background
    state.activeTextEditor = undefined;
    state.visibleTextEditors = [];
    editor.viewColumn = undefined;

    const ok = await tracker.replaceInEditor(
      editor as never,
      { start: { line: 0, character: 0 }, end: { line: 0, character: 10 } } as never,
      '{"ok":true}'
    );
    expect(ok).toBe(true);
    expect(staleEdit).not.toHaveBeenCalled();
    expect(state.showTextDocumentCalls).toHaveLength(1);
    expect(state.showTextDocumentCalls[0]?.options.viewColumn).toBe(2);

    // Closed document or throwing edit safely returns false
    editor.document.isClosed = true;
    expect(
      await tracker.replaceInEditor(
        editor as never,
        { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } } as never,
        '{}'
      )
    ).toBe(false);

    editor.document.isClosed = false;
    state.visibleTextEditors = [editor];
    staleEdit.mockRejectedValueOnce(new Error('TextEditor#edit failed'));
    expect(
      await tracker.replaceInEditor(
        editor as never,
        { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } } as never,
        '{}'
      )
    ).toBe(false);

    tracker.dispose();
  });

  it('does not recreate a closed untitled document during replaceRangeVerified', async () => {
    const tracker = new EditorTracker();
    const okClosed = await tracker.replaceRangeVerified(
      'untitled:Untitled-1',
      0,
      0,
      0,
      10,
      '1700000000',
      '"2023-11-14T22:13:20.000Z"',
      'en',
      true
    );
    expect(okClosed).toBe(false);
    expect(state.openTextDocumentCalls).toBe(0);

    state.textDocuments = [
      {
        uri: { toString: () => 'untitled:Untitled-1', scheme: 'untitled' },
        getText: () => '1700000000',
      },
    ];
    const okOpen = await tracker.replaceRangeVerified(
      'untitled:Untitled-1',
      0,
      0,
      0,
      10,
      '1700000000',
      '"2023-11-14T22:13:20.000Z"',
      'en',
      true
    );
    expect(okOpen).toBe(true);
    expect(state.openTextDocumentCalls).toBe(0);
    tracker.dispose();
  });
});
