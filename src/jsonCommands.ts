import { formatHostMessage } from './i18n.js';
import type { SupportedLocale } from './shared/locales.js';
import {
  executeJsonTransform,
  JsonToolError,
  validateJson,
  type JsonTransformOperation,
} from './shared/tools/json.js';

export const JSON_COMMAND_IDS = {
  prettify: 'inlineToolkit.json.prettify',
  minify: 'inlineToolkit.json.minify',
  unescape: 'inlineToolkit.json.unescape',
  escape: 'inlineToolkit.json.escape',
  toUnicode: 'inlineToolkit.json.toUnicode',
  fromUnicode: 'inlineToolkit.json.fromUnicode',
  sortByKey: 'inlineToolkit.json.sortByKey',
  validate: 'inlineToolkit.json.validate',
  openInPanel: 'inlineToolkit.json.openInPanel',
} as const;

export type JsonCommandId = (typeof JSON_COMMAND_IDS)[keyof typeof JSON_COMMAND_IDS];

export interface EditorIndentOptions {
  insertSpaces?: boolean | string;
  tabSize?: number | string;
}

export interface JsonEditorTarget {
  readonly hasSelection: boolean;
  readonly selectedText: string;
  readonly fullText: string;
  readonly indent: string | number;
  replace(target: 'selection' | 'document', content: string): PromiseLike<boolean>;
}

export interface JsonCommandHost {
  getLocale(): SupportedLocale;
  shouldShowToast(): boolean;
  getActiveEditor(): JsonEditorTarget | undefined;
  showInfo(message: string): void;
  showError(message: string): void;
  openInJsonPanel(content: string): Promise<void>;
}

const OP_LABEL_KEYS: Record<JsonTransformOperation, string> = {
  prettify: 'json.op.prettify',
  minify: 'json.op.minify',
  unescape: 'json.op.unescape',
  escape: 'json.op.escape',
  toUnicode: 'json.op.toUnicode',
  fromUnicode: 'json.op.fromUnicode',
  sort: 'json.op.sort',
};

export function resolveEditorIndent(options: EditorIndentOptions): string | number {
  if (options.insertSpaces === false) {
    return '\t';
  }
  const tabSize = typeof options.tabSize === 'number' ? options.tabSize : Number(options.tabSize);
  if (Number.isInteger(tabSize) && tabSize > 0) {
    return tabSize;
  }
  return 4;
}

function resolveTransformError(
  locale: SupportedLocale,
  op: JsonTransformOperation,
  primaryError: unknown,
  fallbackError?: unknown
): string {
  const effective = fallbackError ?? primaryError;
  if (op === 'unescape') {
    if (effective instanceof JsonToolError && effective.code === 'UNESCAPE_NOT_STRING') {
      return formatHostMessage(locale, 'json.errUnescapeNotString');
    }
    if (primaryError instanceof JsonToolError && primaryError.code === 'UNESCAPE_NOT_STRING') {
      return formatHostMessage(locale, 'json.errUnescapeNotString');
    }
    return formatHostMessage(locale, 'json.errUnescapeInvalid');
  }
  const opLabel = formatHostMessage(locale, OP_LABEL_KEYS[op]);
  return formatHostMessage(locale, 'json.errTransformInvalid', opLabel);
}

async function runTransform(host: JsonCommandHost, op: JsonTransformOperation): Promise<void> {
  const locale = host.getLocale();
  const editor = host.getActiveEditor();
  if (!editor) {
    host.showError(formatHostMessage(locale, 'json.noActiveEditor'));
    return;
  }

  let target: 'selection' | 'document' = editor.hasSelection ? 'selection' : 'document';
  let usedFallback = false;
  let transformed: string;

  try {
    const source = editor.hasSelection ? editor.selectedText : editor.fullText;
    transformed = executeJsonTransform(op, source, editor.indent);
  } catch (primaryError) {
    if (!editor.hasSelection) {
      host.showError(resolveTransformError(locale, op, primaryError));
      return;
    }

    try {
      transformed = executeJsonTransform(op, editor.fullText, editor.indent);
      target = 'document';
      usedFallback = true;
    } catch (fallbackError) {
      host.showError(resolveTransformError(locale, op, primaryError, fallbackError));
      return;
    }
  }

  const applied = await editor.replace(target, transformed);
  if (!applied) {
    host.showError(formatHostMessage(locale, 'json.editFailed'));
    return;
  }

  if (host.shouldShowToast()) {
    const opLabel = formatHostMessage(locale, OP_LABEL_KEYS[op]);
    const toastKey = usedFallback
      ? 'json.toastFallbackDoc'
      : target === 'selection'
        ? 'json.toastDoneSel'
        : 'json.toastDoneDoc';
    host.showInfo(formatHostMessage(locale, toastKey, opLabel));
  }
}

export function createJsonCommandHandlers(
  host: JsonCommandHost
): Record<JsonCommandId, () => Promise<void>> {
  return {
    [JSON_COMMAND_IDS.prettify]: () => runTransform(host, 'prettify'),
    [JSON_COMMAND_IDS.minify]: () => runTransform(host, 'minify'),
    [JSON_COMMAND_IDS.unescape]: () => runTransform(host, 'unescape'),
    [JSON_COMMAND_IDS.escape]: () => runTransform(host, 'escape'),
    [JSON_COMMAND_IDS.toUnicode]: () => runTransform(host, 'toUnicode'),
    [JSON_COMMAND_IDS.fromUnicode]: () => runTransform(host, 'fromUnicode'),
    [JSON_COMMAND_IDS.sortByKey]: () => runTransform(host, 'sort'),
    [JSON_COMMAND_IDS.validate]: async () => {
      const locale = host.getLocale();
      const editor = host.getActiveEditor();
      if (!editor) {
        host.showError(formatHostMessage(locale, 'json.noActiveEditor'));
        return;
      }

      const content = editor.hasSelection ? editor.selectedText : editor.fullText;
      const result = validateJson(content);
      if (result.valid) {
        host.showInfo(
          formatHostMessage(locale, editor.hasSelection ? 'json.toastValidSel' : 'json.toastValidDoc')
        );
        return;
      }

      host.showError(
        formatHostMessage(
          locale,
          editor.hasSelection ? 'json.errInvalidSel' : 'json.errInvalidDoc',
          result.error
        )
      );
    },
    [JSON_COMMAND_IDS.openInPanel]: async () => {
      const locale = host.getLocale();
      const editor = host.getActiveEditor();
      if (!editor) {
        host.showError(formatHostMessage(locale, 'json.noActiveEditor'));
        return;
      }
      const content =
        editor.hasSelection && editor.selectedText.trim().length > 0
          ? editor.selectedText
          : editor.fullText;
      if (content.trim().length === 0) {
        host.showError(formatHostMessage(locale, 'toast.noEditorContent'));
        return;
      }
      await host.openInJsonPanel(content);
    },
  };
}
