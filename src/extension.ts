import * as vscode from 'vscode';
import { getSettings } from './config.js';
import { EditorTracker } from './editorActions.js';
import { formatHostMessage } from './i18n.js';
import { createJsonCommandHandlers, resolveEditorIndent } from './jsonCommands.js';
import {
  HOVER_COMMAND_COPY,
  HOVER_COMMAND_OPEN_PANEL,
  HOVER_COMMAND_REPLACE_ISO,
  InlineToolkitHoverProvider,
  type HoverOpenPanelArgs,
  type HoverReplaceArgs,
} from './providers/hoverProvider.js';
import {
  InlineToolkitWebviewController,
  SIDEBAR_VIEW_ID,
} from './providers/webviewProvider.js';
import { resolveLocale } from './shared/locales.js';
import { generatePassword } from './shared/tools/password.js';
import { generateUuidBatch } from './shared/tools/uuid.js';

export function activate(context: vscode.ExtensionContext): void {
  const editorTracker = new EditorTracker();
  const webviewController = new InlineToolkitWebviewController(context, editorTracker);
  const hoverProvider = new InlineToolkitHoverProvider();

  const jsonCommandHandlers = createJsonCommandHandlers({
    getLocale: () => resolveLocale(getSettings().ui.language, vscode.env.language),
    shouldShowToast: () => getSettings().ui.showCopyToast,
    getActiveEditor: () => {
      const editor = editorTracker.getTargetEditor();
      if (!editor) {
        return undefined;
      }
      const selection = editor.selection;
      const hasSelection = !selection.isEmpty;
      let cachedFullText: string | undefined;
      const getFullText = (): string => {
        if (cachedFullText === undefined) {
          cachedFullText = editor.document.getText();
        }
        return cachedFullText;
      };
      const selectedText = hasSelection ? editor.document.getText(selection) : getFullText();

      return {
        hasSelection,
        selectedText,
        get fullText() {
          return getFullText();
        },
        indent: resolveEditorIndent(editor.options),
        replace(target, content) {
          const range =
            target === 'selection'
              ? selection
              : new vscode.Range(
                  editor.document.positionAt(0),
                  editor.document.positionAt(getFullText().length)
                );
          return editorTracker.replaceInEditor(editor, range, content);
        },
      };
    },
    showInfo: (message) => {
      vscode.window.showInformationMessage(message);
    },
    showError: (message) => {
      vscode.window.showErrorMessage(message);
    },
    openInJsonPanel: async (content) => {
      await webviewController.openPanel({ type: 'openJson', value: content });
    },
  });

  context.subscriptions.push(
    editorTracker,
    webviewController,
    vscode.window.registerWebviewViewProvider(SIDEBAR_VIEW_ID, webviewController),
    vscode.languages.registerHoverProvider(
      [{ scheme: 'file' }, { scheme: 'untitled' }, { scheme: 'vscode-remote' }, { scheme: 'git' }],
      hoverProvider
    ),
    ...Object.entries(jsonCommandHandlers).map(([commandId, handler]) =>
      vscode.commands.registerCommand(commandId, handler)
    ),

    // User-facing commands
    vscode.commands.registerCommand('inlineToolkit.openPanel', async () => {
      await webviewController.openPanel();
    }),

    vscode.commands.registerCommand('inlineToolkit.openWidePanel', async () => {
      await webviewController.openWidePanel();
    }),

    vscode.commands.registerCommand('inlineToolkit.insertTimestamp', async () => {
      const settings = getSettings();
      const locale = resolveLocale(settings.ui.language, vscode.env.language);
      const nowMs = Date.now();
      const value =
        settings.time.defaultUnit === 's' ? String(Math.floor(nowMs / 1000)) : String(nowMs);
      await editorTracker.insertValues([value], locale, settings.ui.showCopyToast);
    }),

    vscode.commands.registerCommand('inlineToolkit.insertUuid', async () => {
      const settings = getSettings();
      const locale = resolveLocale(settings.ui.language, vscode.env.language);
      const target = editorTracker.getTargetEditor();
      const cursorCount = Math.max(1, target?.selections.length ?? 1);
      const format = {
        uppercase: settings.uuid.uppercase,
        hyphens: settings.uuid.hyphens,
        quote: settings.uuid.quote,
      };

      const values = settings.uuid.multiCursorUnique
        ? generateUuidBatch(cursorCount, settings.uuid.defaultVersion, format, {
            maxCount: cursorCount,
          })
        : generateUuidBatch(1, settings.uuid.defaultVersion, format);

      await editorTracker.insertValues(values, locale, settings.ui.showCopyToast);
    }),

    vscode.commands.registerCommand('inlineToolkit.insertPassword', async () => {
      const settings = getSettings();
      const locale = resolveLocale(settings.ui.language, vscode.env.language);
      const target = editorTracker.getTargetEditor();
      const cursorCount = Math.max(1, target?.selections.length ?? 1);
      const pwdOpts = {
        length: settings.password.defaultLength,
        useUpper: true,
        useLower: true,
        useNumbers: true,
        useSymbols: true,
        excludeAmbiguous: settings.password.excludeAmbiguous,
        symbols: settings.password.symbols,
      };

      const values: string[] = [];
      for (let i = 0; i < cursorCount; i++) {
        values.push(generatePassword(pwdOpts).value);
      }
      await editorTracker.insertValues(values, locale, settings.ui.showCopyToast);
    }),

    // Internal Hover command callbacks (whitelisted in MarkdownString.isTrusted)
    vscode.commands.registerCommand(HOVER_COMMAND_COPY, async (text: string) => {
      if (typeof text !== 'string') return;
      const settings = getSettings();
      const locale = resolveLocale(settings.ui.language, vscode.env.language);
      await vscode.env.clipboard.writeText(text);
      if (settings.ui.showCopyToast) {
        const preview = text.length > 28 ? `${text.slice(0, 28)}…` : text;
        vscode.window.showInformationMessage(formatHostMessage(locale, 'toast.copied', preview));
      }
    }),

    vscode.commands.registerCommand(
      HOVER_COMMAND_REPLACE_ISO,
      async (args: HoverReplaceArgs | undefined) => {
        if (!args || typeof args.uri !== 'string') return;
        const settings = getSettings();
        const locale = resolveLocale(settings.ui.language, vscode.env.language);
        await editorTracker.replaceRangeVerified(
          args.uri,
          args.startLine,
          args.startChar,
          args.endLine,
          args.endChar,
          args.expectedRaw,
          args.replacement,
          locale,
          settings.ui.showCopyToast
        );
      }
    ),

    vscode.commands.registerCommand(
      HOVER_COMMAND_OPEN_PANEL,
      async (args: HoverOpenPanelArgs | undefined) => {
        if (!args || typeof args.value !== 'string') return;
        if (args.kind === 'timestamp') {
          await webviewController.openPanel({ type: 'openTimestamp', value: args.value });
        } else if (args.kind === 'uuid') {
          await webviewController.openPanel({ type: 'openUuidParse', value: args.value });
        } else if (args.kind === 'jwt') {
          await webviewController.openPanel({ type: 'openJwt', value: args.value });
        } else if (args.kind === 'crontab') {
          await webviewController.openPanel({
            type: 'openCrontab',
            value: args.value,
            ...(args.mode ? { mode: args.mode } : {}),
          });
        }
      }
    )
  );
}

export function deactivate(): void {
  // Cleanup handled by context.subscriptions
}
