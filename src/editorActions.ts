import * as vscode from 'vscode';
import { formatHostMessage } from './i18n.js';
import type { SupportedLocale } from './shared/locales.js';

export class EditorTracker implements vscode.Disposable {
  private lastEditor: vscode.TextEditor | undefined;
  private lastViewColumn: vscode.ViewColumn | undefined;
  private readonly disposables: vscode.Disposable[] = [];

  constructor() {
    this.captureEditor(vscode.window.activeTextEditor);
    this.disposables.push(
      vscode.window.onDidChangeActiveTextEditor((editor) => {
        this.captureEditor(editor);
      }),
      vscode.window.onDidChangeTextEditorViewColumn((e) => {
        if (
          this.lastEditor &&
          this.lastEditor.document.uri.toString() === e.textEditor.document.uri.toString()
        ) {
          this.lastViewColumn = e.viewColumn;
        }
      }),
      vscode.workspace.onDidCloseTextDocument((doc) => {
        if (this.lastEditor?.document.uri.toString() === doc.uri.toString()) {
          this.lastEditor = undefined;
          this.lastViewColumn = undefined;
        }
      })
    );
  }

  private captureEditor(editor: vscode.TextEditor | undefined): void {
    if (!editor) {
      return;
    }
    const scheme = editor.document.uri.scheme;
    if (scheme === 'output' || scheme === 'debug') {
      return;
    }
    this.lastEditor = editor;
    if (editor.viewColumn !== undefined) {
      this.lastViewColumn = editor.viewColumn;
    }
  }

  public getTargetEditor(): vscode.TextEditor | undefined {
    const active = vscode.window.activeTextEditor;
    if (active && active.document.uri.scheme !== 'output' && active.document.uri.scheme !== 'debug') {
      this.captureEditor(active);
      return active;
    }

    if (this.lastEditor && !this.lastEditor.document.isClosed) {
      const visibleMatch = vscode.window.visibleTextEditors.find(
        (ed) => ed.document.uri.toString() === this.lastEditor!.document.uri.toString()
      );
      return visibleMatch ?? this.lastEditor;
    }

    return vscode.window.visibleTextEditors.find(
      (ed) => ed.document.uri.scheme !== 'output' && ed.document.uri.scheme !== 'debug'
    );
  }

  public getSelectedText(): string | null {
    const editor = this.getTargetEditor();
    if (!editor || editor.selection.isEmpty) {
      return null;
    }
    const text = editor.document.getText(editor.selection).trim();
    return text || null;
  }

  public getSelectedOrFullText(): string | null {
    const editor = this.getTargetEditor();
    if (!editor) {
      return null;
    }
    if (!editor.selection.isEmpty) {
      const selected = editor.document.getText(editor.selection);
      if (selected.trim().length > 0) {
        return selected;
      }
    }
    return editor.document.getText();
  }

  public async insertValues(
    values: readonly string[],
    locale: SupportedLocale,
    showToast: boolean
  ): Promise<boolean> {
    if (values.length === 0) {
      return false;
    }

    let editor = this.getTargetEditor();
    if (!editor) {
      vscode.window.showWarningMessage(formatHostMessage(locale, 'toast.noEditor'));
      return false;
    }

    // Ensure the target document is visible before applying edits if focus was on a wide panel tab
    const isVisible = vscode.window.visibleTextEditors.includes(editor);
    if (!isVisible) {
      editor = await vscode.window.showTextDocument(editor.document, {
        viewColumn: editor.viewColumn ?? this.lastViewColumn ?? vscode.ViewColumn.One,
        preserveFocus: false,
      });
    }

    const selections = editor.selections;
    const ok = await editor.edit((editBuilder) => {
      if (selections.length <= 1) {
        const target = selections[0] ?? editor.selection;
        editBuilder.replace(target, values.join('\n'));
      } else {
        selections.forEach((selection, idx) => {
          const text = values.length === 1 ? values[0]! : (values[idx] ?? values[values.length - 1]!);
          editBuilder.replace(selection, text);
        });
      }
    });

    if (!ok) {
      vscode.window.showWarningMessage(formatHostMessage(locale, 'toast.insertFailed'));
    } else if (showToast) {
      const msg =
        selections.length > 1
          ? formatHostMessage(locale, 'toast.insertedMulti', selections.length)
          : formatHostMessage(locale, 'toast.inserted');
      vscode.window.showInformationMessage(msg);
    }

    return ok;
  }

  public async replaceInEditor(
    editor: vscode.TextEditor,
    range: vscode.Range,
    content: string
  ): Promise<boolean> {
    if (editor.document.isClosed) {
      return false;
    }

    let targetEditor = editor;
    if (!vscode.window.visibleTextEditors.includes(editor)) {
      try {
        targetEditor = await vscode.window.showTextDocument(editor.document, {
          viewColumn: editor.viewColumn ?? this.lastViewColumn ?? vscode.ViewColumn.One,
          preserveFocus: false,
        });
      } catch {
        return false;
      }
    }

    try {
      return await targetEditor.edit((editBuilder) => {
        editBuilder.replace(range, content);
      });
    } catch {
      return false;
    }
  }

  public async replaceRangeVerified(
    uriStr: string,
    startLine: number,
    startChar: number,
    endLine: number,
    endChar: number,
    expectedRaw: string,
    replacement: string,
    locale: SupportedLocale,
    showToast: boolean
  ): Promise<boolean> {
    const uri = vscode.Uri.parse(uriStr);
    const openDoc = vscode.workspace.textDocuments?.find((d) => d.uri.toString() === uriStr);
    if (!openDoc && uri.scheme === 'untitled') {
      vscode.window.showWarningMessage(formatHostMessage(locale, 'toast.replaceMismatch'));
      return false;
    }
    let doc: vscode.TextDocument;
    try {
      doc = openDoc ?? (await vscode.workspace.openTextDocument(uri));
    } catch {
      vscode.window.showWarningMessage(formatHostMessage(locale, 'toast.insertFailed'));
      return false;
    }
    const range = new vscode.Range(
      new vscode.Position(startLine, startChar),
      new vscode.Position(endLine, endChar)
    );
    const currentText = doc.getText(range);
    if (currentText !== expectedRaw) {
      vscode.window.showWarningMessage(formatHostMessage(locale, 'toast.replaceMismatch'));
      return false;
    }

    const edit = new vscode.WorkspaceEdit();
    edit.replace(uri, range, replacement);
    const applied = await vscode.workspace.applyEdit(edit);
    if (!applied) {
      vscode.window.showWarningMessage(formatHostMessage(locale, 'toast.insertFailed'));
    } else if (showToast) {
      vscode.window.showInformationMessage(formatHostMessage(locale, 'toast.replacedIso'));
    }
    return applied;
  }

  public dispose(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
  }
}
