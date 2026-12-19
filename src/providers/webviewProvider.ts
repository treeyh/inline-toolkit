import * as vscode from 'vscode';
import { randomBytes } from 'node:crypto';
import { homedir } from 'node:os';
import * as path from 'node:path';
import { getSettings, resetAllSettings, updateFlatSetting } from '../config.js';
import type { EditorTracker } from '../editorActions.js';
import { formatHostMessage } from '../i18n.js';
import { getBcp47, resolveLocale } from '../shared/locales.js';
import {
  applySettingsDiffToDraft,
  isValidHttpUrl,
  sanitizeDraftForPersistence,
  sanitizeDraftForSession,
  stripSecretsFromDraft,
  type ExtensionToWebviewMessage,
  type PanelAction,
  type PanelDraftState,
  type SmartDetectPayload,
  type ViewMode,
  type WebviewToExtensionMessage,
} from '../shared/protocol.js';
import type { InlineToolkitSettings } from '../shared/settings.js';
import { detectSmartInput } from '../shared/tools/smartDetect.js';
import { buildWebviewHtml } from './webviewHtml.js';

export const SIDEBAR_VIEW_ID = 'inlineToolkit.sidebarView';
export const WIDE_PANEL_VIEW_TYPE = 'inlineToolkit.widePanel';
const DRAFT_STORAGE_KEY = 'inlineToolkit.panelDraft';

function createNonce(): string {
  return randomBytes(16).toString('hex');
}

export class InlineToolkitWebviewController implements vscode.WebviewViewProvider, vscode.Disposable {
  private sidebarView: vscode.WebviewView | undefined;
  private sidebarReady = false;
  private sidebarReadySeq = 0;
  private sidebarDisposables: vscode.Disposable[] = [];
  private widePanel: vscode.WebviewPanel | undefined;
  private wideReady = false;
  private wideReadySeq = 0;
  private wideDisposables: vscode.Disposable[] = [];
  private pendingAction: PanelAction | null = null;
  private pendingSmartDetect: SmartDetectPayload | null = null;
  private dismissedClipboardValue: string | null = null;
  private persistedDraftState: PanelDraftState;
  private sessionDraftState: PanelDraftState;
  private pendingWideTransferDraft: PanelDraftState | null = null;
  private pendingSidebarTransferDraft: PanelDraftState | null = null;
  private lastSettings: InlineToolkitSettings;
  private readonly disposables: vscode.Disposable[] = [];

  constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly editorTracker: EditorTracker
  ) {
    const storedDraft = this.context.globalState.get<PanelDraftState>(DRAFT_STORAGE_KEY);
    this.persistedDraftState = storedDraft
      ? sanitizeDraftForPersistence(storedDraft)
      : { activeTool: 'timestamp' };
    this.sessionDraftState = sanitizeDraftForSession(this.persistedDraftState);
    this.lastSettings = getSettings();

    this.disposables.push(
      vscode.workspace.onDidChangeConfiguration((e) => {
        if (e.affectsConfiguration('inlineToolkit')) {
          const prevSettings = this.lastSettings;
          const settings = getSettings();
          this.lastSettings = settings;
          const syncedSession = applySettingsDiffToDraft(this.sessionDraftState, prevSettings, settings);
          if (syncedSession.changed) {
            this.sessionDraftState = syncedSession.draft;
          }
          const syncedPersisted = applySettingsDiffToDraft(
            this.persistedDraftState,
            prevSettings,
            settings
          );
          if (syncedPersisted.changed) {
            this.persistedDraftState = syncedPersisted.draft;
            void this.context.globalState.update(DRAFT_STORAGE_KEY, this.persistedDraftState);
          }
          this.broadcast({ type: 'settingsUpdated', settings });
        }
      })
    );
  }

  private disposeList(list: vscode.Disposable[]): void {
    while (list.length > 0) {
      list.pop()?.dispose();
    }
  }

  private getExtensionVersion(): string | undefined {
    const pkg = this.context.extension?.packageJSON as { version?: unknown } | undefined;
    return typeof pkg?.version === 'string' && pkg.version.trim().length > 0
      ? pkg.version.trim()
      : undefined;
  }

  public resolveWebviewView(webviewView: vscode.WebviewView): void {
    this.disposeList(this.sidebarDisposables);
    this.sidebarView = webviewView;
    this.sidebarReady = false;
    this.sidebarReadySeq += 1;

    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [vscode.Uri.joinPath(this.context.extensionUri, 'dist', 'webview')],
    };
    webviewView.webview.html = this.getHtmlForWebview(webviewView.webview);

    const viewDisposables = this.sidebarDisposables;
    webviewView.webview.onDidReceiveMessage(
      (message: WebviewToExtensionMessage) => {
        void this.handleMessage(message, 'sidebar', webviewView.webview);
      },
      undefined,
      viewDisposables
    );

    webviewView.onDidChangeVisibility(
      () => {
        if (!webviewView.visible) {
          this.sidebarReady = false;
          this.sidebarReadySeq += 1;
          return;
        }
        if (!this.widePanel && this.sidebarReady) {
          void this.triggerSmartDetect(webviewView.webview);
        }
      },
      undefined,
      viewDisposables
    );

    webviewView.onDidDispose(
      () => {
        if (this.sidebarView === webviewView) {
          this.sidebarView = undefined;
          this.sidebarReady = false;
          this.sidebarReadySeq += 1;
          this.disposeList(this.sidebarDisposables);
        }
      },
      undefined,
      viewDisposables
    );
  }

  public async openPanel(action?: PanelAction): Promise<void> {
    if (action) {
      this.pendingAction = action;
    }

    const settings = getSettings();
    const openInWide = Boolean(this.widePanel) || settings.panel.defaultLocation === 'editor';

    if (openInWide) {
      await this.openWidePanel(action);
      return;
    }

    await vscode.commands.executeCommand(`${SIDEBAR_VIEW_ID}.focus`);

    if (this.sidebarView && this.sidebarReady) {
      if (action) {
        this.sidebarView.webview.postMessage({
          type: 'action',
          action,
        } satisfies ExtensionToWebviewMessage);
        this.pendingAction = null;
      } else {
        await this.triggerSmartDetect(this.sidebarView.webview);
      }
    }
  }

  public async openWidePanel(action?: PanelAction): Promise<void> {
    if (action) {
      this.pendingAction = action;
    }

    if (this.widePanel) {
      this.widePanel.reveal(this.widePanel.viewColumn);
      if (this.wideReady) {
        if (this.pendingWideTransferDraft) {
          const transfer = this.pendingWideTransferDraft;
          this.pendingWideTransferDraft = null;
          this.widePanel.webview.postMessage({
            type: 'draftSync',
            draft: transfer,
          } satisfies ExtensionToWebviewMessage);
        }
        if (action) {
          this.widePanel.webview.postMessage({
            type: 'action',
            action,
          } satisfies ExtensionToWebviewMessage);
          this.pendingAction = null;
        } else {
          await this.triggerSmartDetect(this.widePanel.webview);
        }
      }
      return;
    }

    const settings = getSettings();
    const locale = resolveLocale(settings.ui.language, vscode.env.language);
    const panel = vscode.window.createWebviewPanel(
      WIDE_PANEL_VIEW_TYPE,
      formatHostMessage(locale, 'panel.wideTitle'),
      vscode.ViewColumn.Active,
      {
        enableScripts: true,
        localResourceRoots: [vscode.Uri.joinPath(this.context.extensionUri, 'dist', 'webview')],
      }
    );
    panel.iconPath = vscode.Uri.joinPath(this.context.extensionUri, 'media', 'icon.svg');
    panel.webview.html = this.getHtmlForWebview(panel.webview);

    this.disposeList(this.wideDisposables);
    this.widePanel = panel;
    this.wideReady = false;
    this.wideReadySeq += 1;
    this.notifySidebarWideState(true);

    const panelDisposables = this.wideDisposables;
    panel.webview.onDidReceiveMessage(
      (message: WebviewToExtensionMessage) => {
        void this.handleMessage(message, 'editor', panel.webview);
      },
      undefined,
      panelDisposables
    );

    panel.onDidChangeViewState(
      (e) => {
        if (!e.webviewPanel.visible) {
          this.wideReady = false;
          this.wideReadySeq += 1;
        }
      },
      undefined,
      panelDisposables
    );

    panel.onDidDispose(
      () => {
        if (this.widePanel === panel) {
          this.widePanel = undefined;
          this.wideReady = false;
          this.wideReadySeq += 1;
          this.pendingWideTransferDraft = null;
          this.disposeList(this.wideDisposables);
          if (this.sidebarView && this.sidebarReady) {
            const syncDraft = this.pendingSidebarTransferDraft ?? this.sessionDraftState;
            this.pendingSidebarTransferDraft = null;
            this.sidebarView.webview.postMessage({
              type: 'draftSync',
              draft: syncDraft,
            } satisfies ExtensionToWebviewMessage);
          }
          this.notifySidebarWideState(false);
        }
      },
      undefined,
      panelDisposables
    );
  }

  public async collapseToSidebar(): Promise<void> {
    if (this.widePanel) {
      this.widePanel.dispose();
    }
    await vscode.commands.executeCommand(`${SIDEBAR_VIEW_ID}.focus`);
  }

  private notifySidebarWideState(wideOpen: boolean): void {
    if (this.sidebarView) {
      this.sidebarView.webview.postMessage({
        type: 'wideStateChanged',
        wideOpen,
      } satisfies ExtensionToWebviewMessage);
    }
  }

  private broadcast(message: ExtensionToWebviewMessage): void {
    this.sidebarView?.webview.postMessage(message);
    this.widePanel?.webview.postMessage(message);
  }

  private async detectCandidate(): Promise<SmartDetectPayload | null> {
    const settings = getSettings();
    if (settings.smartDetect.mode === 'off') {
      return null;
    }

    const selected = this.editorTracker.getSelectedText();
    if (selected) {
      const match = detectSmartInput(selected, settings.hover.timestampYearRange);
      if (match) {
        return { kind: match.kind, value: match.value, source: 'selection' };
      }
    }

    if (settings.smartDetect.readClipboard) {
      try {
        const clip = await vscode.env.clipboard.readText();
        const match = detectSmartInput(clip, settings.hover.timestampYearRange);
        if (match && match.value !== this.dismissedClipboardValue) {
          return { kind: match.kind, value: match.value, source: 'clipboard' };
        }
      } catch {
        // Ignore clipboard read failures in restricted environments
      }
    }

    return null;
  }

  private async triggerSmartDetect(webview: vscode.Webview): Promise<void> {
    const payload = await this.detectCandidate();
    if (payload) {
      webview.postMessage({
        type: 'smartDetect',
        payload,
      } satisfies ExtensionToWebviewMessage);
    }
  }

  private async handleMessage(
    message: WebviewToExtensionMessage,
    viewMode: ViewMode,
    webview: vscode.Webview
  ): Promise<void> {
    const settings = getSettings();
    const locale = resolveLocale(settings.ui.language, vscode.env.language);

    switch (message.type) {
      case 'ready': {
        let readySeq: number;
        if (viewMode === 'sidebar') {
          this.sidebarReady = true;
          readySeq = ++this.sidebarReadySeq;
        } else {
          this.wideReady = true;
          readySeq = ++this.wideReadySeq;
        }
        const isInactiveSidebar = viewMode === 'sidebar' && Boolean(this.widePanel);
        const action = isInactiveSidebar ? null : this.pendingAction;
        if (!isInactiveSidebar) {
          this.pendingAction = null;
        }
        const transferDraft =
          viewMode === 'editor'
            ? this.pendingWideTransferDraft
            : isInactiveSidebar
              ? null
              : this.pendingSidebarTransferDraft;
        if (viewMode === 'editor') {
          this.pendingWideTransferDraft = null;
        } else if (!isInactiveSidebar) {
          this.pendingSidebarTransferDraft = null;
        }
        const smartDetect =
          isInactiveSidebar || action
            ? null
            : this.pendingSmartDetect ?? (await this.detectCandidate());
        if (!isInactiveSidebar) {
          this.pendingSmartDetect = null;
        }

        // Drop obsolete init if this webview hid, closed, or re-sent ready during async detectCandidate()
        const activeSeq = viewMode === 'sidebar' ? this.sidebarReadySeq : this.wideReadySeq;
        if (readySeq !== activeSeq) {
          break;
        }

        const initDraft = transferDraft ?? this.sessionDraftState;

        webview.postMessage({
          type: 'init',
          viewMode,
          hostLanguage: vscode.env.language,
          extensionVersion: this.getExtensionVersion(),
          settings,
          wideOpen: Boolean(this.widePanel),
          draft: initDraft,
          smartDetect,
          action,
        } satisfies ExtensionToWebviewMessage);
        break;
      }

      case 'copy': {
        await vscode.env.clipboard.writeText(message.text);
        if (settings.ui.showCopyToast && !message.silent) {
          const preview =
            message.text.length > 28 ? `${message.text.slice(0, 28)}…` : message.text;
          vscode.window.showInformationMessage(formatHostMessage(locale, 'toast.copied', preview));
        }
        break;
      }

      case 'insert': {
        await this.editorTracker.insertValues([message.text], locale, settings.ui.showCopyToast);
        break;
      }

      case 'insertBatch': {
        await this.editorTracker.insertValues(message.values, locale, settings.ui.showCopyToast);
        break;
      }

      case 'updateSetting': {
        await updateFlatSetting(message.key, message.value);
        break;
      }

      case 'resetSettings': {
        await resetAllSettings();
        const fresh = getSettings();
        const nextLocale = resolveLocale(fresh.ui.language, vscode.env.language);
        vscode.window.showInformationMessage(formatHostMessage(nextLocale, 'toast.settingsReset'));
        break;
      }

      case 'openSettingsJson': {
        await vscode.commands.executeCommand('workbench.action.openSettingsJson');
        break;
      }

      case 'syncDraft': {
        if (viewMode === 'sidebar' && this.widePanel) {
          break;
        }
        this.pendingSidebarTransferDraft = null;
        this.sessionDraftState = sanitizeDraftForSession(message.draft);
        this.persistedDraftState = sanitizeDraftForPersistence(message.draft);
        await this.context.globalState.update(DRAFT_STORAGE_KEY, this.persistedDraftState);
        break;
      }

      case 'expandToWide': {
        if (!this.widePanel && message.draft) {
          this.pendingSidebarTransferDraft = null;
          this.sessionDraftState = sanitizeDraftForSession(message.draft);
          this.persistedDraftState = sanitizeDraftForPersistence(message.draft);
          this.pendingWideTransferDraft = stripSecretsFromDraft(message.draft);
          await this.context.globalState.update(DRAFT_STORAGE_KEY, this.persistedDraftState);
        }
        await this.openWidePanel();
        break;
      }

      case 'collapseToSidebar': {
        // Only accept draft from the active wide editor panel, never overwrite with stale sidebar draft
        if (viewMode === 'editor' && message.draft) {
          this.sessionDraftState = sanitizeDraftForSession(message.draft);
          this.persistedDraftState = sanitizeDraftForPersistence(message.draft);
          this.pendingSidebarTransferDraft = stripSecretsFromDraft(message.draft);
          await this.context.globalState.update(DRAFT_STORAGE_KEY, this.persistedDraftState);
        }
        await this.collapseToSidebar();
        break;
      }

      case 'dismissSmartDetect': {
        this.dismissedClipboardValue = message.value;
        break;
      }

      case 'saveFile': {
        const safeName =
          path.basename(message.defaultFileName.replace(/\\/g, '/')) || 'file';
        const defaultDir =
          vscode.workspace.workspaceFolders?.[0]?.uri ?? vscode.Uri.file(homedir());
        const uri = await vscode.window.showSaveDialog({
          defaultUri: vscode.Uri.joinPath(defaultDir, safeName),
          filters: { [message.filterName]: message.extensions },
        });
        if (uri) {
          const savedName = path.posix.basename(uri.path) || safeName;
          try {
            const bytes = Buffer.from(message.contentBase64, 'base64');
            await vscode.workspace.fs.writeFile(uri, bytes);
            if (settings.ui.showCopyToast) {
              vscode.window.showInformationMessage(
                formatHostMessage(locale, 'toast.fileSaved', savedName)
              );
            }
          } catch {
            vscode.window.showWarningMessage(
              formatHostMessage(locale, 'toast.saveFailed', savedName)
            );
          }
        }
        break;
      }

      case 'requestSelectionForQr': {
        const selected = this.editorTracker.getSelectedText();
        if (selected && selected.trim().length > 0) {
          webview.postMessage({
            type: 'action',
            action: { type: 'openQrGenerate', value: selected },
          } satisfies ExtensionToWebviewMessage);
        } else {
          vscode.window.showWarningMessage(formatHostMessage(locale, 'toast.noSelection'));
        }
        break;
      }

      case 'requestEditorContentForJson': {
        const content = this.editorTracker.getSelectedOrFullText();
        const target =
          message.target === 'format' || message.target === 'diffA' ? message.target : undefined;
        if (content !== null && content.trim().length > 0) {
          webview.postMessage({
            type: 'action',
            action: {
              type: 'openJson',
              value: content,
              ...(target ? { target } : {}),
              fromEditorRequest: true,
            },
          } satisfies ExtensionToWebviewMessage);
        } else {
          vscode.window.showWarningMessage(formatHostMessage(locale, 'toast.noEditorContent'));
        }
        break;
      }

      case 'requestEditorContentForUrl': {
        const candidate = this.getSelectedOrSingleLineEditorText(4096);
        if (candidate) {
          webview.postMessage({
            type: 'action',
            action: { type: 'openUrl', value: candidate, tab: message.tab },
          } satisfies ExtensionToWebviewMessage);
        } else {
          vscode.window.showWarningMessage(formatHostMessage(locale, 'toast.noSelection'));
        }
        break;
      }

      case 'requestEditorContentForJwt': {
        const candidate = this.getSelectedOrSingleLineEditorText(8192);
        if (candidate) {
          webview.postMessage({
            type: 'action',
            action: { type: 'openJwt', value: candidate },
          } satisfies ExtensionToWebviewMessage);
        } else {
          vscode.window.showWarningMessage(formatHostMessage(locale, 'toast.noSelection'));
        }
        break;
      }

      case 'requestEditorContentForCrontab': {
        const candidate = this.getSelectedOrSingleLineEditorText(256);
        if (candidate) {
          webview.postMessage({
            type: 'action',
            action: { type: 'openCrontab', value: candidate },
          } satisfies ExtensionToWebviewMessage);
        } else {
          vscode.window.showWarningMessage(formatHostMessage(locale, 'toast.noSelection'));
        }
        break;
      }

      case 'openExternalUrl': {
        if (isValidHttpUrl(message.url)) {
          await vscode.env.openExternal(vscode.Uri.parse(message.url));
        }
        break;
      }
    }
  }

  private getSelectedOrSingleLineEditorText(maxLen: number): string | null {
    const selected = this.editorTracker.getSelectedText();
    if (selected) {
      return selected;
    }
    const full = this.editorTracker.getSelectedOrFullText();
    const trimmed = full?.trim() ?? '';
    if (
      trimmed.length > 0 &&
      trimmed.length <= maxLen &&
      !trimmed.includes('\n') &&
      !trimmed.includes('\r')
    ) {
      return trimmed;
    }
    return null;
  }

  private getHtmlForWebview(webview: vscode.Webview): string {
    const distWebview = vscode.Uri.joinPath(this.context.extensionUri, 'dist', 'webview');
    const scriptUri = webview
      .asWebviewUri(vscode.Uri.joinPath(distWebview, 'assets', 'index.js'))
      .toString();
    const styleUri = webview
      .asWebviewUri(vscode.Uri.joinPath(distWebview, 'assets', 'index.css'))
      .toString();

    const settings = getSettings();
    const locale = resolveLocale(settings.ui.language, vscode.env.language);

    return buildWebviewHtml({
      cspSource: webview.cspSource,
      scriptUri,
      styleUri,
      nonce: createNonce(),
      lang: getBcp47(locale),
    });
  }

  public dispose(): void {
    this.disposeList(this.sidebarDisposables);
    this.disposeList(this.wideDisposables);
    this.widePanel?.dispose();
    this.disposeList(this.disposables);
  }
}
