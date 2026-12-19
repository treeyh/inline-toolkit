import * as os from 'node:os';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExtensionToWebviewMessage, WebviewToExtensionMessage } from '../../src/shared/protocol.js';

interface MockWebviewHarness {
  posted: ExtensionToWebviewMessage[];
  receive: (msg: WebviewToExtensionMessage) => void;
  disposeCount: () => number;
  triggerDispose: () => void;
  triggerVisibility: (visible: boolean) => void;
  triggerViewState: (visible: boolean) => void;
  revealCalls: Array<unknown[]>;
  setViewColumn: (col: number | undefined) => void;
}

const configStore = new Map<string, unknown>();
let configChangeListener:
  | ((e: { affectsConfiguration: (section: string) => boolean }) => void)
  | null = null;

const harnesses = {
  sidebar: null as MockWebviewHarness | null,
  wide: null as MockWebviewHarness | null,
  focusHook: null as (() => void) | null,
};

function createFakeWebview() {
  const posted: ExtensionToWebviewMessage[] = [];
  const revealCalls: Array<unknown[]> = [];
  let messageListener: ((msg: WebviewToExtensionMessage) => void) | null = null;
  let disposeListener: (() => void) | null = null;
  let visibilityListener: (() => void) | null = null;
  let viewStateListener: ((e: { webviewPanel: { visible: boolean } }) => void) | null = null;
  let disposedListeners = 0;
  let viewColumn: number | undefined = 1;

  const webview = {
    options: {},
    html: '',
    cspSource: 'https://test.vscode-cdn.net',
    asWebviewUri: (uri: { path: string }) => ({ toString: () => `https://test.vscode-cdn.net${uri.path}` }),
    postMessage: vi.fn((msg: ExtensionToWebviewMessage) => {
      posted.push(msg);
      return Promise.resolve(true);
    }),
    onDidReceiveMessage: vi.fn((cb: (msg: WebviewToExtensionMessage) => void, _thisArg?: unknown, disposables?: Array<{ dispose: () => void }>) => {
      messageListener = cb;
      const d = {
        dispose: () => {
          disposedListeners += 1;
          if (messageListener === cb) messageListener = null;
        },
      };
      disposables?.push(d);
      return d;
    }),
  };

  let visible = true;
  const viewOrPanel = {
    webview,
    get visible() {
      return visible;
    },
    get viewColumn() {
      return viewColumn;
    },
    iconPath: undefined as unknown,
    reveal: vi.fn((...args: unknown[]) => {
      revealCalls.push(args);
    }),
    dispose: vi.fn(() => {
      disposeListener?.();
    }),
    onDidChangeVisibility: vi.fn((cb: () => void, _thisArg?: unknown, disposables?: Array<{ dispose: () => void }>) => {
      visibilityListener = cb;
      const d = {
        dispose: () => {
          disposedListeners += 1;
          if (visibilityListener === cb) visibilityListener = null;
        },
      };
      disposables?.push(d);
      return d;
    }),
    onDidChangeViewState: vi.fn(
      (
        cb: (e: { webviewPanel: { visible: boolean } }) => void,
        _thisArg?: unknown,
        disposables?: Array<{ dispose: () => void }>
      ) => {
        viewStateListener = cb;
        const d = {
          dispose: () => {
            disposedListeners += 1;
            if (viewStateListener === cb) viewStateListener = null;
          },
        };
        disposables?.push(d);
        return d;
      }
    ),
    onDidDispose: vi.fn((cb: () => void, _thisArg?: unknown, disposables?: Array<{ dispose: () => void }>) => {
      disposeListener = cb;
      const d = {
        dispose: () => {
          disposedListeners += 1;
          if (disposeListener === cb) disposeListener = null;
        },
      };
      disposables?.push(d);
      return d;
    }),
  };

  const harness: MockWebviewHarness = {
    posted,
    receive: (msg) => messageListener?.(msg),
    disposeCount: () => disposedListeners,
    triggerDispose: () => disposeListener?.(),
    triggerVisibility: (v) => {
      visible = v;
      visibilityListener?.();
    },
    triggerViewState: (v) => {
      visible = v;
      viewStateListener?.({ webviewPanel: { visible: v } });
    },
    revealCalls,
    setViewColumn: (col) => {
      viewColumn = col;
    },
  };

  return { viewOrPanel, harness };
}

const mockVscodeState = {
  workspaceFolders: undefined as Array<{ uri: { path: string } }> | undefined,
  writeFileMock: vi.fn(async (_uri: { path: string }, _bytes: Uint8Array) => undefined),
  showSaveDialogMock: vi.fn(async (_opts: unknown) => undefined as { path: string } | undefined),
  showInformationMessageMock: vi.fn(),
  showWarningMessageMock: vi.fn(),
  openExternalMock: vi.fn(async (_uri: { toString: () => string }) => true),
  clipboardWriteMock: vi.fn(async (_text: string) => undefined),
};

vi.mock('vscode', () => {
  return {
    Uri: {
      joinPath: (base: { path: string }, ...segments: string[]) => ({
        path: `${base.path}/${segments.join('/')}`,
      }),
      file: (p: string) => ({
        path: p,
        fsPath: p,
        scheme: 'file',
      }),
      parse: (u: string) => ({
        toString: () => u,
      }),
    },
    ViewColumn: { Active: -1, One: 1, Two: 2 },
    ConfigurationTarget: { Global: 1, Workspace: 2 },
    env: {
      language: 'en',
      openExternal: (uri: { toString: () => string }) => mockVscodeState.openExternalMock(uri),
      clipboard: {
        readText: vi.fn(async () => ''),
        writeText: (text: string) => mockVscodeState.clipboardWriteMock(text),
      },
    },
    commands: {
      executeCommand: vi.fn(async (cmd: string) => {
        if (cmd === 'inlineToolkit.sidebarView.focus') {
          harnesses.focusHook?.();
        }
      }),
    },
    workspace: {
      get workspaceFolders() {
        return mockVscodeState.workspaceFolders;
      },
      fs: {
        writeFile: (uri: { path: string }, bytes: Uint8Array) =>
          mockVscodeState.writeFileMock(uri, bytes),
      },
      getConfiguration: vi.fn(() => ({
        get: (key: string, fallback?: unknown) =>
          configStore.has(key) ? configStore.get(key) : fallback,
        inspect: (key: string) => ({
          globalValue: configStore.get(key),
          workspaceValue: undefined,
        }),
        update: vi.fn(async (key: string, value: unknown) => {
          if (value === undefined) {
            configStore.delete(key);
          } else {
            configStore.set(key, value);
          }
        }),
      })),
      onDidChangeConfiguration: vi.fn(
        (cb: (e: { affectsConfiguration: (section: string) => boolean }) => void) => {
          configChangeListener = cb;
          return {
            dispose: () => {
              if (configChangeListener === cb) configChangeListener = null;
            },
          };
        }
      ),
    },
    window: {
      createWebviewPanel: vi.fn(() => {
        const { viewOrPanel, harness } = createFakeWebview();
        harnesses.wide = harness;
        return viewOrPanel;
      }),
      showSaveDialog: (opts: unknown) => mockVscodeState.showSaveDialogMock(opts),
      showInformationMessage: (...args: unknown[]) =>
        mockVscodeState.showInformationMessageMock(...args),
      showWarningMessage: (...args: unknown[]) =>
        mockVscodeState.showWarningMessageMock(...args),
    },
  };
});

import { InlineToolkitWebviewController } from '../../src/providers/webviewProvider.js';

function createController(
  selectedText: string | null = null,
  editorContent: string | null = selectedText,
  sharedStorage?: Map<string, unknown>
) {
  const storage = sharedStorage ?? new Map<string, unknown>();
  const context = {
    extensionUri: { path: '/ext' },
    extension: {
      packageJSON: { version: '0.6.0' },
    },
    globalState: {
      get: (k: string) => storage.get(k),
      update: vi.fn(async (k: string, v: unknown) => {
        storage.set(k, v);
      }),
    },
  } as never;

  const editorTracker = {
    getSelectedText: vi.fn(() => selectedText),
    getSelectedOrFullText: vi.fn(() => editorContent),
    insertValues: vi.fn(async () => true),
  } as never;

  return new InlineToolkitWebviewController(context, editorTracker);
}

describe('InlineToolkitWebviewController lifecycle and state sync', () => {
  beforeEach(() => {
    configStore.clear();
    configChangeListener = null;
    harnesses.sidebar = null;
    harnesses.wide = null;
    harnesses.focusHook = null;
    mockVscodeState.workspaceFolders = undefined;
    mockVscodeState.writeFileMock.mockReset().mockResolvedValue(undefined);
    mockVscodeState.showSaveDialogMock.mockReset().mockResolvedValue(undefined);
    mockVscodeState.showInformationMessageMock.mockReset();
    mockVscodeState.showWarningMessageMock.mockReset();
    mockVscodeState.openExternalMock.mockReset().mockResolvedValue(true);
    mockVscodeState.clipboardWriteMock.mockReset().mockResolvedValue(undefined);
  });

  it('delivers pendingAction on ready instead of dropping it when sidebar is newly resolved', async () => {
    const controller = createController();
    harnesses.focusHook = () => {
      const { viewOrPanel, harness } = createFakeWebview();
      harnesses.sidebar = harness;
      controller.resolveWebviewView(viewOrPanel as never);
    };

    // Sidebar has never been opened; focus triggers resolveWebviewView, but JS has not sent ready yet.
    await controller.openPanel({ type: 'openTimestamp', value: '1764310700' });

    // Must NOT have posted action before ready
    expect(harnesses.sidebar!.posted).toHaveLength(0);

    // Once webview finishes loading and sends ready, init must carry the pending action
    harnesses.sidebar!.receive({ type: 'ready' });
    await vi.waitFor(() => {
      expect(harnesses.sidebar!.posted.some((m) => m.type === 'init')).toBe(true);
    });
    const initMsg = harnesses.sidebar!.posted.find((m) => m.type === 'init');
    expect(initMsg && initMsg.type === 'init' ? initMsg.action : null).toEqual({
      type: 'openTimestamp',
      value: '1764310700',
    });

    controller.dispose();
  });

  it('preserves wide panel draft when sidebar placeholder triggers collapseToSidebar', async () => {
    const controller = createController();
    const { viewOrPanel: sidebarView, harness: sidebar } = createFakeWebview();
    harnesses.sidebar = sidebar;
    controller.resolveWebviewView(sidebarView as never);
    sidebar.receive({ type: 'ready' });

    // Expand from sidebar (activeTool: timestamp)
    sidebar.receive({ type: 'expandToWide', draft: { activeTool: 'timestamp' } });
    await vi.waitFor(() => expect(harnesses.wide).not.toBeNull());
    harnesses.wide!.receive({ type: 'ready' });

    // User switches to password tool in wide panel
    harnesses.wide!.receive({ type: 'syncDraft', draft: { activeTool: 'password' } });

    // User clicks "Collapse to sidebar" from sidebar placeholder (even if stale draft were included)
    sidebar.receive({ type: 'collapseToSidebar', draft: { activeTool: 'timestamp' } });

    await vi.waitFor(() => {
      expect(sidebar.posted.some((m) => m.type === 'draftSync')).toBe(true);
    });
    const syncMsg = sidebar.posted.find((m) => m.type === 'draftSync');
    expect(syncMsg && syncMsg.type === 'draftSync' ? syncMsg.draft.activeTool : null).toBe(
      'password'
    );

    controller.dispose();
  });

  it('disposes per-panel listeners when wide panel closes', async () => {
    const controller = createController();
    await controller.openWidePanel();
    const firstWide = harnesses.wide!;
    expect(firstWide.disposeCount()).toBe(0);

    firstWide.triggerDispose();
    expect(firstWide.disposeCount()).toBeGreaterThanOrEqual(3);

    controller.dispose();
  });

  it('retains pendingAction until ready when a hidden wide panel is revealed by hover', async () => {
    const controller = createController();
    await controller.openWidePanel();
    const wide = harnesses.wide!;
    wide.receive({ type: 'ready' });
    await vi.waitFor(() => expect(wide.posted.some((m) => m.type === 'init')).toBe(true));
    wide.posted.length = 0;

    // User switches back to a code tab -> wide panel becomes hidden and VS Code releases its DOM
    wide.triggerViewState(false);

    // User clicks "Inspect in Panel" on a UUID v7 hover while wide panel is hidden
    await controller.openPanel({
      type: 'openUuidParse',
      value: '019a9f82-3b1c-7d2a-8e4f-1a2b3c4d5e6f',
    });

    // Must NOT post action to a destroyed webview before it sends ready again
    expect(wide.posted).toHaveLength(0);

    // Rebuilt wide webview finishes booting and sends ready -> receives action in init
    wide.receive({ type: 'ready' });
    await vi.waitFor(() => expect(wide.posted.some((m) => m.type === 'init')).toBe(true));
    const initMsg = wide.posted.find((m) => m.type === 'init');
    expect(initMsg && initMsg.type === 'init' ? initMsg.action : null).toEqual({
      type: 'openUuidParse',
      value: '019a9f82-3b1c-7d2a-8e4f-1a2b3c4d5e6f',
    });

    controller.dispose();
  });

  it('does not let placeholder sidebar ready steal pendingAction meant for wide panel', async () => {
    const controller = createController();
    const { viewOrPanel: sidebarView, harness: sidebar } = createFakeWebview();
    harnesses.sidebar = sidebar;
    controller.resolveWebviewView(sidebarView as never);

    // Open wide panel with a Hover action (wide panel has not sent ready yet)
    await controller.openWidePanel({ type: 'openTimestamp', value: '1764310700' });
    const wide = harnesses.wide!;

    // Sidebar mounts/reloads while wide panel is open and posts ready first
    sidebar.posted.length = 0;
    sidebar.receive({ type: 'ready' });
    await vi.waitFor(() => expect(sidebar.posted.some((m) => m.type === 'init')).toBe(true));
    const sidebarInit = sidebar.posted.find((m) => m.type === 'init');
    expect(sidebarInit && sidebarInit.type === 'init' ? sidebarInit.action : null).toBeNull();

    // Wide panel then finishes booting and posts ready -> must still receive the pending action
    wide.receive({ type: 'ready' });
    await vi.waitFor(() => expect(wide.posted.some((m) => m.type === 'init')).toBe(true));
    const wideInit = wide.posted.find((m) => m.type === 'init');
    expect(wideInit && wideInit.type === 'init' ? wideInit.action : null).toEqual({
      type: 'openTimestamp',
      value: '1764310700',
    });

    controller.dispose();
  });

  it('ignores delayed syncDraft from sidebar while wide panel is active', async () => {
    const controller = createController();
    const { viewOrPanel: sidebarView, harness: sidebar } = createFakeWebview();
    harnesses.sidebar = sidebar;
    controller.resolveWebviewView(sidebarView as never);
    sidebar.receive({ type: 'ready' });

    await controller.openWidePanel();
    const wide = harnesses.wide!;
    wide.receive({ type: 'ready' });
    wide.receive({ type: 'syncDraft', draft: { activeTool: 'uuid' } });

    // Stale debounced syncDraft arrives late from sidebar
    sidebar.receive({ type: 'syncDraft', draft: { activeTool: 'timestamp' } });

    // Closing wide panel should sync 'uuid' back to sidebar, NOT the stale 'timestamp'
    sidebar.posted.length = 0;
    wide.triggerDispose();
    await vi.waitFor(() => expect(sidebar.posted.some((m) => m.type === 'draftSync')).toBe(true));
    const syncMsg = sidebar.posted.find((m) => m.type === 'draftSync');
    expect(syncMsg && syncMsg.type === 'draftSync' ? syncMsg.draft.activeTool : null).toBe('uuid');

    controller.dispose();
  });

  it('syncs updated tool default settings into persisted draftState so reload does not revert them', async () => {
    const controller = createController();
    const { viewOrPanel: sidebarView, harness: sidebar } = createFakeWebview();
    harnesses.sidebar = sidebar;
    controller.resolveWebviewView(sidebarView as never);
    sidebar.receive({ type: 'ready' });

    sidebar.receive({
      type: 'syncDraft',
      draft: {
        activeTool: 'settings',
        uuid: {
          mode: 'gen',
          parseInput: '',
          count: 5,
          version: 'v4',
          uppercase: false,
          hyphens: true,
          quote: 'none',
        },
        password: {
          length: 20,
          batch: 5,
          useUpper: true,
          useLower: true,
          useNum: true,
          useSym: true,
          excludeAmbiguous: true,
        },
      },
    });

    // User changes uuid.defaultVersion -> v7 and password.defaultLength -> 32
    configStore.set('uuid.defaultVersion', 'v7');
    configStore.set('password.defaultLength', 32);
    configChangeListener?.({ affectsConfiguration: (s) => s === 'inlineToolkit' });

    // Simulate sidebar reload (hide + re-show -> ready)
    sidebar.posted.length = 0;
    sidebar.triggerVisibility(false);
    sidebar.triggerVisibility(true);
    sidebar.receive({ type: 'ready' });

    await vi.waitFor(() => expect(sidebar.posted.some((m) => m.type === 'init')).toBe(true));
    const initMsg = sidebar.posted.find((m) => m.type === 'init');
    expect(initMsg && initMsg.type === 'init' ? initMsg.draft?.uuid?.version : null).toBe('v7');
    expect(initMsg && initMsg.type === 'init' ? initMsg.draft?.password?.length : null).toBe(32);

    controller.dispose();
  });

  it('reveals an already-open wide panel in its existing viewColumn instead of moving it to ViewColumn.Active', async () => {
    const controller = createController();
    await controller.openWidePanel();
    const wide = harnesses.wide!;
    wide.setViewColumn(2);

    await controller.openWidePanel();
    expect(wide.revealCalls).toHaveLength(1);
    expect(wide.revealCalls[0]?.[0]).not.toBe(-1); // Must not force ViewColumn.Active (-1)
    expect(wide.revealCalls[0]?.[0]).toBe(2);

    controller.dispose();
  });

  it('sends current extension version in init payload for footer display', async () => {
    const controller = createController();
    const { viewOrPanel: sidebarView, harness: sidebar } = createFakeWebview();
    controller.resolveWebviewView(sidebarView as never);
    sidebar.receive({ type: 'ready' });

    await vi.waitFor(() => expect(sidebar.posted.some((m) => m.type === 'init')).toBe(true));
    const initMsg = sidebar.posted.find((m) => m.type === 'init');
    expect(initMsg && initMsg.type === 'init' ? initMsg.extensionVersion : null).toBe('0.6.0');

    controller.dispose();
  });

  it('saves files using sanitized basename, homedir fallback when no workspace, actual saved name toast, and error handling', async () => {
    const controller = createController();
    const { viewOrPanel: sidebarView, harness: sidebar } = createFakeWebview();
    controller.resolveWebviewView(sidebarView as never);
    sidebar.receive({ type: 'ready' });

    // Case 1: No workspace folder -> defaultUri falls back to os.homedir() + sanitized basename
    mockVscodeState.showSaveDialogMock.mockResolvedValueOnce({ path: '/tmp/renamed-qr.svg' });
    sidebar.receive({
      type: 'saveFile',
      defaultFileName: '../../qrcode.svg',
      contentBase64: Buffer.from('<svg/>').toString('base64'),
      filterName: 'SVG',
      extensions: ['svg'],
    });

    await vi.waitFor(() => expect(mockVscodeState.writeFileMock).toHaveBeenCalledTimes(1));
    const saveOpts = mockVscodeState.showSaveDialogMock.mock.calls[0]?.[0] as {
      defaultUri: { path: string };
    };
    expect(saveOpts.defaultUri.path).toBe(`${os.homedir()}/qrcode.svg`);
    expect(mockVscodeState.showInformationMessageMock).toHaveBeenCalledWith('Saved renamed-qr.svg');

    // Case 2: Write failure -> caught cleanly and reports warning toast
    mockVscodeState.showSaveDialogMock.mockResolvedValueOnce({ path: '/readonly/out.png' });
    mockVscodeState.writeFileMock.mockRejectedValueOnce(new Error('EACCES'));
    sidebar.receive({
      type: 'saveFile',
      defaultFileName: 'qrcode.png',
      contentBase64: Buffer.from('png').toString('base64'),
      filterName: 'PNG',
      extensions: ['png'],
    });

    await vi.waitFor(() => expect(mockVscodeState.showWarningMessageMock).toHaveBeenCalledTimes(1));
    expect(mockVscodeState.showWarningMessageMock.mock.calls[0]?.[0]).toContain('Failed to save');

    controller.dispose();
  });

  it('handles requestSelectionForQr, validates openExternalUrl schemes, and supports silent copy', async () => {
    const controllerWithSel = createController('https://inline-toolkit.dev');
    const { viewOrPanel: v1, harness: h1 } = createFakeWebview();
    controllerWithSel.resolveWebviewView(v1 as never);
    h1.receive({ type: 'ready' });
    await vi.waitFor(() => expect(h1.posted.some((m) => m.type === 'init')).toBe(true));
    h1.posted.length = 0;

    h1.receive({ type: 'requestSelectionForQr' });
    await vi.waitFor(() => expect(h1.posted).toHaveLength(1));
    expect(h1.posted[0]).toEqual({
      type: 'action',
      action: { type: 'openQrGenerate', value: 'https://inline-toolkit.dev' },
    });

    // openExternalUrl allows http/https and rejects unsafe schemes or multi-line/space-suffixed payloads
    h1.receive({ type: 'openExternalUrl', url: 'https://inline-toolkit.dev/docs' });
    h1.receive({ type: 'openExternalUrl', url: 'javascript:alert(1)' });
    h1.receive({ type: 'openExternalUrl', url: 'file:///etc/passwd' });
    h1.receive({ type: 'openExternalUrl', url: 'https://inline-toolkit.dev\nnot-a-url' });
    h1.receive({ type: 'openExternalUrl', url: 'https://inline-toolkit.dev extra text' });
    await vi.waitFor(() => expect(mockVscodeState.openExternalMock).toHaveBeenCalledTimes(1));
    const openedUri = mockVscodeState.openExternalMock.mock.calls[0]?.[0] as {
      toString: () => string;
    };
    expect(openedUri.toString()).toBe('https://inline-toolkit.dev/docs');

    // syncDraft must keep >32KB working buffers in RAM for same-session reload, strip hmacKey everywhere,
    // and never persist plaintext hmacKey or huge free-text buffers to globalState on disk
    const diskStorage = new Map<string, unknown>();
    const controllerDisk = createController('https://inline-toolkit.dev', 'https://inline-toolkit.dev', diskStorage);
    const { viewOrPanel: vDisk, harness: hDisk } = createFakeWebview();
    controllerDisk.resolveWebviewView(vDisk as never);
    hDisk.receive({ type: 'ready' });
    await vi.waitFor(() => expect(hDisk.posted.some((m) => m.type === 'init')).toBe(true));

    const midBuf = 'X'.repeat(40_000);
    hDisk.receive({
      type: 'syncDraft',
      draft: {
        activeTool: 'sha',
        base64: {
          mode: 'encode',
          input: midBuf,
          urlSafe: false,
          noPad: false,
          lineMode: false,
        },
        sha: {
          algo: 'sha256',
          input: 'ok',
          format: 'hex',
          uppercase: false,
          hmacKey: 'prod-webhook-secret',
          compareInput: '',
        },
      },
    });
    // Same-session hide/show preserves >32KB buffer in RAM while stripping hmacKey
    hDisk.posted.length = 0;
    hDisk.triggerVisibility(false);
    hDisk.triggerVisibility(true);
    hDisk.receive({ type: 'ready' });
    await vi.waitFor(() => expect(hDisk.posted.some((m) => m.type === 'init')).toBe(true));
    const sameSessionInit = hDisk.posted.find((m) => m.type === 'init');
    const sameSessionDraft =
      sameSessionInit && sameSessionInit.type === 'init' ? sameSessionInit.draft : undefined;
    expect(sameSessionDraft?.sha?.hmacKey).toBe('');
    expect(sameSessionDraft?.sha?.input).toBe('ok');
    expect(sameSessionDraft?.base64?.input).toBe(midBuf);
    controllerDisk.dispose();

    // Fresh controller restart (reading globalState from disk) must NOT contain hmacKey or >32KB buffer
    const restarted = createController(null, null, diskStorage);
    const { viewOrPanel: vRestart, harness: hRestart } = createFakeWebview();
    restarted.resolveWebviewView(vRestart as never);
    hRestart.receive({ type: 'ready' });
    await vi.waitFor(() => expect(hRestart.posted.some((m) => m.type === 'init')).toBe(true));
    const restartedInit = hRestart.posted.find((m) => m.type === 'init');
    const persisted =
      restartedInit && restartedInit.type === 'init' ? restartedInit.draft : undefined;
    expect(persisted?.sha?.hmacKey).toBe('');
    expect(persisted?.sha?.input).toBe('ok');
    expect(persisted?.base64?.input).toBe('');
    restarted.dispose();

    // silent copy writes clipboard without popping duplicate host toast
    h1.receive({ type: 'copy', text: 'data:image/png;base64,abc', silent: true });
    await vi.waitFor(() => expect(mockVscodeState.clipboardWriteMock).toHaveBeenCalledTimes(1));
    expect(mockVscodeState.showInformationMessageMock).not.toHaveBeenCalled();

    controllerWithSel.dispose();

    // Empty selection warns user
    const controllerNoSel = createController(null);
    const { viewOrPanel: v2, harness: h2 } = createFakeWebview();
    controllerNoSel.resolveWebviewView(v2 as never);
    h2.receive({ type: 'ready' });
    h2.receive({ type: 'requestSelectionForQr' });
    await vi.waitFor(() => expect(mockVscodeState.showWarningMessageMock).toHaveBeenCalledTimes(1));
    controllerNoSel.dispose();
  });

  it('handles requestEditorContentForJson by posting openJson action or warning when unavailable', async () => {
    const controllerWithDoc = createController(null, '{"from":"editor"}');
    const { viewOrPanel: v1, harness: h1 } = createFakeWebview();
    controllerWithDoc.resolveWebviewView(v1 as never);
    h1.receive({ type: 'ready' });
    await vi.waitFor(() => expect(h1.posted.some((m) => m.type === 'init')).toBe(true));
    h1.posted.length = 0;

    h1.receive({ type: 'requestEditorContentForJson' });
    await vi.waitFor(() => expect(h1.posted).toHaveLength(1));
    expect(h1.posted[0]).toEqual({
      type: 'action',
      action: { type: 'openJson', value: '{"from":"editor"}', fromEditorRequest: true },
    });

    h1.posted.length = 0;
    h1.receive({ type: 'requestEditorContentForJson', target: 'diffA' });
    await vi.waitFor(() => expect(h1.posted).toHaveLength(1));
    expect(h1.posted[0]).toEqual({
      type: 'action',
      action: {
        type: 'openJson',
        value: '{"from":"editor"}',
        target: 'diffA',
        fromEditorRequest: true,
      },
    });

    // Invalid target values must be dropped by boundary validation
    h1.posted.length = 0;
    h1.receive({ type: 'requestEditorContentForJson', target: 'unexpected' as never });
    await vi.waitFor(() => expect(h1.posted).toHaveLength(1));
    expect(h1.posted[0]).toEqual({
      type: 'action',
      action: { type: 'openJson', value: '{"from":"editor"}', fromEditorRequest: true },
    });
    controllerWithDoc.dispose();

    const controllerNoDoc = createController(null, null);
    const { viewOrPanel: v2, harness: h2 } = createFakeWebview();
    controllerNoDoc.resolveWebviewView(v2 as never);
    h2.receive({ type: 'ready' });
    h2.receive({ type: 'requestEditorContentForJson' });
    await vi.waitFor(() => expect(mockVscodeState.showWarningMessageMock).toHaveBeenCalledTimes(1));
    controllerNoDoc.dispose();

    // Whitespace-only or empty editor content must warn instead of overwriting JSON input
    const controllerBlank = createController(null, '   \n\t  ');
    const { viewOrPanel: v3, harness: h3 } = createFakeWebview();
    controllerBlank.resolveWebviewView(v3 as never);
    h3.receive({ type: 'ready' });
    await vi.waitFor(() => expect(h3.posted.some((m) => m.type === 'init')).toBe(true));
    h3.posted.length = 0;
    h3.receive({ type: 'requestEditorContentForJson' });
    await vi.waitFor(() => expect(mockVscodeState.showWarningMessageMock).toHaveBeenCalledTimes(2));
    expect(h3.posted).toHaveLength(0);
    controllerBlank.dispose();
  });

  it('handles requestEditorContentForUrl using selection first, single-line doc fallback, or warning when unavailable', async () => {
    // Case 1: Selected URL text -> posts openUrl action with requested tab
    const c1 = createController('https://github.com/treeyh/inline-toolkit/?a=1');
    const { viewOrPanel: v1, harness: h1 } = createFakeWebview();
    c1.resolveWebviewView(v1 as never);
    h1.receive({ type: 'ready' });
    await vi.waitFor(() => expect(h1.posted.some((m) => m.type === 'init')).toBe(true));
    h1.posted.length = 0;

    h1.receive({ type: 'requestEditorContentForUrl', tab: 'parse' });
    await vi.waitFor(() => expect(h1.posted).toHaveLength(1));
    expect(h1.posted[0]).toEqual({
      type: 'action',
      action: {
        type: 'openUrl',
        value: 'https://github.com/treeyh/inline-toolkit/?a=1',
        tab: 'parse',
      },
    });
    c1.dispose();

    // Case 2: No selection, single-line editor content -> falls back to trimmed document
    const c2 = createController(null, '  https://github.com/treeyh/inline-toolkit/  ');
    const { viewOrPanel: v2, harness: h2 } = createFakeWebview();
    c2.resolveWebviewView(v2 as never);
    h2.receive({ type: 'ready' });
    await vi.waitFor(() => expect(h2.posted.some((m) => m.type === 'init')).toBe(true));
    h2.posted.length = 0;

    h2.receive({ type: 'requestEditorContentForUrl', tab: 'codec' });
    await vi.waitFor(() => expect(h2.posted).toHaveLength(1));
    expect(h2.posted[0]).toEqual({
      type: 'action',
      action: {
        type: 'openUrl',
        value: 'https://github.com/treeyh/inline-toolkit/',
        tab: 'codec',
      },
    });
    c2.dispose();

    // Case 3: No selection, multi-line source file -> warns instead of dumping code file
    const c3 = createController(null, 'const a = 1;\nconst b = 2;\n');
    const { viewOrPanel: v3, harness: h3 } = createFakeWebview();
    c3.resolveWebviewView(v3 as never);
    h3.receive({ type: 'ready' });
    await vi.waitFor(() => expect(h3.posted.some((m) => m.type === 'init')).toBe(true));
    h3.posted.length = 0;

    h3.receive({ type: 'requestEditorContentForUrl', tab: 'parse' });
    await vi.waitFor(() => expect(mockVscodeState.showWarningMessageMock).toHaveBeenCalledTimes(1));
    expect(h3.posted).toHaveLength(0);
    c3.dispose();

    // Case 4: No selection, oversized single-line doc (>4096 chars, e.g. minified bundle) -> warns
    const c4 = createController(null, `https://github.com/${'a'.repeat(4100)}`);
    const { viewOrPanel: v4, harness: h4 } = createFakeWebview();
    c4.resolveWebviewView(v4 as never);
    h4.receive({ type: 'ready' });
    await vi.waitFor(() => expect(h4.posted.some((m) => m.type === 'init')).toBe(true));
    h4.posted.length = 0;

    h4.receive({ type: 'requestEditorContentForUrl', tab: 'parse' });
    await vi.waitFor(() => expect(mockVscodeState.showWarningMessageMock).toHaveBeenCalledTimes(2));
    expect(h4.posted).toHaveLength(0);
    c4.dispose();

    // Case 5: Whitespace-only editor doc -> warns
    const c5 = createController(null, '   \t  ');
    const { viewOrPanel: v5, harness: h5 } = createFakeWebview();
    c5.resolveWebviewView(v5 as never);
    h5.receive({ type: 'ready' });
    await vi.waitFor(() => expect(h5.posted.some((m) => m.type === 'init')).toBe(true));
    h5.posted.length = 0;

    h5.receive({ type: 'requestEditorContentForUrl', tab: 'codec' });
    await vi.waitFor(() => expect(mockVscodeState.showWarningMessageMock).toHaveBeenCalledTimes(3));
    expect(h5.posted).toHaveLength(0);
    c5.dispose();
  });

  it('never persists plaintext URL credentials to globalState on disk while keeping active edits in memory during the same session', async () => {
    const storage = new Map<string, unknown>();
    const controller = createController(null, null, storage);
    const { viewOrPanel: sidebarView, harness: sidebar } = createFakeWebview();
    controller.resolveWebviewView(sidebarView as never);
    sidebar.receive({ type: 'ready' });
    await vi.waitFor(() => expect(sidebar.posted.some((m) => m.type === 'init')).toBe(true));

    sidebar.receive({
      type: 'syncDraft',
      draft: {
        activeTool: 'url-enc',
        urlEnc: {
          tab: 'parse',
          parseInput: 'postgres://admin:ProdSecret99@db.internal:5432/orders?ssl=1',
          mode: 'encode',
          input: 'https://user:Token88@api.internal/v1',
          scope: 'component',
          plusSpace: false,
          rfc3986: false,
          lineMode: false,
          previewSorted: false,
        },
      },
    });

    // Same-session hide/show preserves active working URL in RAM
    sidebar.posted.length = 0;
    sidebar.triggerVisibility(false);
    sidebar.triggerVisibility(true);
    sidebar.receive({ type: 'ready' });
    await vi.waitFor(() => expect(sidebar.posted.some((m) => m.type === 'init')).toBe(true));
    const sameSession = sidebar.posted.find((m) => m.type === 'init');
    expect(sameSession && sameSession.type === 'init' ? sameSession.draft?.urlEnc?.parseInput : null).toBe(
      'postgres://admin:ProdSecret99@db.internal:5432/orders?ssl=1'
    );
    controller.dispose();

    // Disk persistence (fresh controller reading globalState) MUST redact credentials
    const restarted = createController(null, null, storage);
    const { viewOrPanel: v2, harness: h2 } = createFakeWebview();
    restarted.resolveWebviewView(v2 as never);
    h2.receive({ type: 'ready' });
    await vi.waitFor(() => expect(h2.posted.some((m) => m.type === 'init')).toBe(true));

    const reloaded = h2.posted.find((m) => m.type === 'init');
    const persistedUrl = reloaded && reloaded.type === 'init' ? reloaded.draft?.urlEnc : undefined;
    expect(persistedUrl?.parseInput).toBe('postgres://db.internal:5432/orders?ssl=1');
    expect(persistedUrl?.input).toBe('https://api.internal/v1');

    restarted.dispose();
  });

  it('preserves >32KB JSON draft across sidebar <-> wide transfer and same-session reload without persisting huge buffers to disk', async () => {
    const storage = new Map<string, unknown>();
    const hugeJson = `{"payload":"${'x'.repeat(40_000)}"}`;
    const controller = createController(null, null, storage);
    const { viewOrPanel: sidebarView, harness: sidebar } = createFakeWebview();
    harnesses.sidebar = sidebar;
    controller.resolveWebviewView(sidebarView as never);
    sidebar.receive({ type: 'ready' });

    // Expand to wide with >32KB JSON + plaintext hmacKey
    sidebar.receive({
      type: 'expandToWide',
      draft: {
        activeTool: 'json',
        json: { input: hugeJson, op: 'prettify', indent: '2' },
        sha: {
          algo: 'sha256',
          input: 'ok',
          format: 'hex',
          uppercase: false,
          hmacKey: 'secret-key',
          compareInput: '',
        },
      },
    });
    await vi.waitFor(() => expect(harnesses.wide).not.toBeNull());
    const wide = harnesses.wide!;
    wide.receive({ type: 'ready' });
    await vi.waitFor(() => expect(wide.posted.some((m) => m.type === 'init')).toBe(true));

    const wideInit = wide.posted.find((m) => m.type === 'init');
    expect(wideInit && wideInit.type === 'init' ? wideInit.draft?.json?.input : null).toBe(hugeJson);
    expect(wideInit && wideInit.type === 'init' ? wideInit.draft?.sha?.hmacKey : null).toBe('');

    // Collapse back to sidebar with >32KB JSON -> sidebar receives full buffer via draftSync
    sidebar.posted.length = 0;
    wide.receive({
      type: 'collapseToSidebar',
      draft: {
        activeTool: 'json',
        json: { input: hugeJson, op: 'minify', indent: '2' },
      },
    });
    await vi.waitFor(() => expect(sidebar.posted.some((m) => m.type === 'draftSync')).toBe(true));
    const syncMsg = sidebar.posted.find((m) => m.type === 'draftSync');
    expect(syncMsg && syncMsg.type === 'draftSync' ? syncMsg.draft.json?.input : null).toBe(hugeJson);

    // Same-session sidebar hide/re-show retains the >32KB working buffer in RAM
    sidebar.posted.length = 0;
    sidebar.triggerVisibility(false);
    sidebar.triggerVisibility(true);
    sidebar.receive({ type: 'ready' });
    await vi.waitFor(() => expect(sidebar.posted.some((m) => m.type === 'init')).toBe(true));
    const sameSessionInit = sidebar.posted.find((m) => m.type === 'init');
    expect(sameSessionInit && sameSessionInit.type === 'init' ? sameSessionInit.draft?.json?.input : null).toBe(
      hugeJson
    );
    controller.dispose();

    // Fresh restart reads persisted globalState -> huge buffer was NOT persisted to disk
    const restarted = createController(null, null, storage);
    const { viewOrPanel: v2, harness: h2 } = createFakeWebview();
    restarted.resolveWebviewView(v2 as never);
    h2.receive({ type: 'ready' });
    await vi.waitFor(() => expect(h2.posted.some((m) => m.type === 'init')).toBe(true));
    const reloadedInit = h2.posted.find((m) => m.type === 'init');
    expect(reloadedInit && reloadedInit.type === 'init' ? reloadedInit.draft?.json?.input : null).toBe('');

    restarted.dispose();
  });

  it('guards late sidebar expandToWide while wide is open and clears stale sidebar transfer draft on newer syncDraft', async () => {
    const hugeOld = `{"old":"${'y'.repeat(40_000)}"}`;
    const controller = createController();
    const { viewOrPanel: sidebarView, harness: sidebar } = createFakeWebview();
    harnesses.sidebar = sidebar;
    controller.resolveWebviewView(sidebarView as never);
    sidebar.receive({ type: 'ready' });

    // Open wide panel and edit JSON
    await controller.openWidePanel();
    const wide1 = harnesses.wide!;
    wide1.receive({ type: 'ready' });
    await vi.waitFor(() => expect(wide1.posted.some((m) => m.type === 'init')).toBe(true));
    wide1.receive({
      type: 'syncDraft',
      draft: { activeTool: 'json', json: { input: '{"active":"wide"}', op: 'prettify', indent: '2' } },
    });

    // Stale sidebar expandToWide arrives while wide panel is already open -> must NOT overwrite wide draft
    wide1.posted.length = 0;
    sidebar.receive({
      type: 'expandToWide',
      draft: { activeTool: 'timestamp' },
    });
    await new Promise((r) => setTimeout(r, 20));
    expect(wide1.posted.some((m) => m.type === 'draftSync')).toBe(false);

    // Hide sidebar, collapse wide with hugeOld -> stored in pendingSidebarTransferDraft
    sidebar.triggerVisibility(false);
    wide1.receive({
      type: 'collapseToSidebar',
      draft: { activeTool: 'json', json: { input: hugeOld, op: 'minify', indent: '2' } },
    });
    await vi.waitFor(() => expect(wide1.disposeCount()).toBeGreaterThanOrEqual(3));

    // Before sidebar ever wakes up, user reopens wide panel and syncs a newer small draft, then closes wide via tab X
    await controller.openWidePanel();
    const wide2 = harnesses.wide!;
    wide2.receive({ type: 'ready' });
    wide2.receive({
      type: 'syncDraft',
      draft: { activeTool: 'json', json: { input: '{"fresh":true}', op: 'sort', indent: '2' } },
    });
    wide2.triggerDispose();

    // Now sidebar becomes visible and sends ready -> must receive fresh draft, NOT stale hugeOld
    sidebar.posted.length = 0;
    sidebar.triggerVisibility(true);
    sidebar.receive({ type: 'ready' });
    await vi.waitFor(() => expect(sidebar.posted.some((m) => m.type === 'init')).toBe(true));
    const sidebarInit = sidebar.posted.find((m) => m.type === 'init');
    expect(sidebarInit && sidebarInit.type === 'init' ? sidebarInit.draft?.json?.input : null).toBe(
      '{"fresh":true}'
    );

    controller.dispose();
  });

  it('delivers >512KB collapseToSidebar draft once via one-shot handoff without pinning giant buffers in session or disk', async () => {
    const giantJson = `{"hiddenSidebar":"${'z'.repeat(600_000)}"}`;
    const controller = createController();
    const { viewOrPanel: sidebarView, harness: sidebar } = createFakeWebview();
    harnesses.sidebar = sidebar;
    controller.resolveWebviewView(sidebarView as never);
    sidebar.receive({ type: 'ready' });
    sidebar.triggerVisibility(false);

    await controller.openWidePanel();
    const wide = harnesses.wide!;
    wide.receive({ type: 'ready' });
    wide.receive({
      type: 'collapseToSidebar',
      draft: { activeTool: 'json', json: { input: giantJson, op: 'prettify', indent: '4' } },
    });
    await vi.waitFor(() => expect(wide.disposeCount()).toBeGreaterThanOrEqual(3));

    sidebar.posted.length = 0;
    sidebar.triggerVisibility(true);
    sidebar.receive({ type: 'ready' });
    await vi.waitFor(() => expect(sidebar.posted.some((m) => m.type === 'init')).toBe(true));
    const init1 = sidebar.posted.find((m) => m.type === 'init');
    expect(init1 && init1.type === 'init' ? init1.draft?.json?.input : null).toBe(giantJson);

    // One-shot handoff must be cleared so a subsequent reload drops the >512KB giant buffer
    sidebar.posted.length = 0;
    sidebar.triggerVisibility(false);
    sidebar.triggerVisibility(true);
    sidebar.receive({ type: 'ready' });
    await vi.waitFor(() => expect(sidebar.posted.some((m) => m.type === 'init')).toBe(true));
    const init2 = sidebar.posted.find((m) => m.type === 'init');
    expect(init2 && init2.type === 'init' ? init2.draft?.json?.input : null).toBe('');

    controller.dispose();
  });

  it('handles requestEditorContentForJwt and requestEditorContentForCrontab with selection, single-line fallback, or warning', async () => {
    const jwtSample = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxIn0.sig';
    const c1 = createController(jwtSample);
    const { viewOrPanel: v1, harness: h1 } = createFakeWebview();
    c1.resolveWebviewView(v1 as never);
    h1.receive({ type: 'ready' });
    await vi.waitFor(() => expect(h1.posted.some((m) => m.type === 'init')).toBe(true));
    h1.posted.length = 0;

    h1.receive({ type: 'requestEditorContentForJwt' });
    await vi.waitFor(() => expect(h1.posted).toHaveLength(1));
    expect(h1.posted[0]).toEqual({
      type: 'action',
      action: { type: 'openJwt', value: jwtSample },
    });
    c1.dispose();

    const c2 = createController(null, '  0 */6 * * 1-5  ');
    const { viewOrPanel: v2, harness: h2 } = createFakeWebview();
    c2.resolveWebviewView(v2 as never);
    h2.receive({ type: 'ready' });
    await vi.waitFor(() => expect(h2.posted.some((m) => m.type === 'init')).toBe(true));
    h2.posted.length = 0;

    h2.receive({ type: 'requestEditorContentForCrontab' });
    await vi.waitFor(() => expect(h2.posted).toHaveLength(1));
    expect(h2.posted[0]).toEqual({
      type: 'action',
      action: { type: 'openCrontab', value: '0 */6 * * 1-5' },
    });
    c2.dispose();

    const c3 = createController(null, 'const a = 1;\nconst b = 2;\n');
    const { viewOrPanel: v3, harness: h3 } = createFakeWebview();
    c3.resolveWebviewView(v3 as never);
    h3.receive({ type: 'ready' });
    await vi.waitFor(() => expect(h3.posted.some((m) => m.type === 'init')).toBe(true));
    h3.posted.length = 0;

    h3.receive({ type: 'requestEditorContentForJwt' });
    h3.receive({ type: 'requestEditorContentForCrontab' });
    await vi.waitFor(() => expect(mockVscodeState.showWarningMessageMock).toHaveBeenCalledTimes(2));
    expect(h3.posted).toHaveLength(0);
    c3.dispose();
  });

  it('preserves live JWT in RAM across same-session hide/show and placeholder collapse, while never persisting JWT to globalState on disk', async () => {
    const storage = new Map<string, unknown>();
    const prodJwt = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJwcm9kX2FkbWluIn0.liveSig';
    const controller = createController(null, null, storage);
    const { viewOrPanel: sidebarView, harness: sidebar } = createFakeWebview();
    harnesses.sidebar = sidebar;
    controller.resolveWebviewView(sidebarView as never);
    sidebar.receive({ type: 'ready' });
    await vi.waitFor(() => expect(sidebar.posted.some((m) => m.type === 'init')).toBe(true));

    // Expand to wide with live JWT -> wide receives in-memory token
    sidebar.receive({
      type: 'expandToWide',
      draft: {
        activeTool: 'jwt',
        jwt: {
          tab: 'parse',
          input: prodJwt,
          signAlg: 'HS256',
          signHeader: '{"alg":"HS256","typ":"JWT"}',
          signPayload: '{}',
          verifySecretB64: false,
          signSecretB64: false,
        },
      },
    });
    await vi.waitFor(() => expect(harnesses.wide).not.toBeNull());
    const wide = harnesses.wide!;
    wide.receive({ type: 'ready' });
    await vi.waitFor(() => expect(wide.posted.some((m) => m.type === 'init')).toBe(true));
    const wideInit = wide.posted.find((m) => m.type === 'init');
    expect(wideInit && wideInit.type === 'init' ? wideInit.draft?.jwt?.input : null).toBe(prodJwt);

    // Syncing draft in wide panel, then collapsing via sidebar placeholder keeps live JWT in RAM
    wide.receive({
      type: 'syncDraft',
      draft: {
        activeTool: 'jwt',
        jwt: {
          tab: 'parse',
          input: prodJwt,
          signAlg: 'HS256',
          signHeader: '{"alg":"HS256","typ":"JWT"}',
          signPayload: '{}',
          verifySecretB64: false,
          signSecretB64: false,
        },
      },
    });
    sidebar.posted.length = 0;
    sidebar.receive({ type: 'collapseToSidebar' });
    await vi.waitFor(() => expect(sidebar.posted.some((m) => m.type === 'draftSync')).toBe(true));
    const draftSyncIdx = sidebar.posted.findIndex((m) => m.type === 'draftSync');
    const wideClosedIdx = sidebar.posted.findIndex(
      (m) => m.type === 'wideStateChanged' && m.wideOpen === false
    );
    // Sidebar must receive the latest draft BEFORE unmounting the wide-open placeholder
    expect(draftSyncIdx).toBeGreaterThanOrEqual(0);
    expect(wideClosedIdx).toBeGreaterThan(draftSyncIdx);
    const collapsedSync = sidebar.posted[draftSyncIdx];
    expect(collapsedSync && collapsedSync.type === 'draftSync' ? collapsedSync.draft.jwt?.input : null).toBe(
      prodJwt
    );

    // Same-session sidebar hide/re-show (e.g. user went to Explorer to copy JWT_SECRET) preserves live JWT
    sidebar.posted.length = 0;
    sidebar.triggerVisibility(false);
    sidebar.triggerVisibility(true);
    sidebar.receive({ type: 'ready' });
    await vi.waitFor(() => expect(sidebar.posted.some((m) => m.type === 'init')).toBe(true));
    const sameSession = sidebar.posted.find((m) => m.type === 'init');
    expect(sameSession && sameSession.type === 'init' ? sameSession.draft?.jwt?.input : null).toBe(
      prodJwt
    );
    controller.dispose();

    // Disk persistence (fresh controller restart reading globalState) MUST NOT contain JWT Bearer token
    const restarted = createController(null, null, storage);
    const { viewOrPanel: v2, harness: h2 } = createFakeWebview();
    restarted.resolveWebviewView(v2 as never);
    h2.receive({ type: 'ready' });
    await vi.waitFor(() => expect(h2.posted.some((m) => m.type === 'init')).toBe(true));
    const reloaded = h2.posted.find((m) => m.type === 'init');
    expect(reloaded && reloaded.type === 'init' ? reloaded.draft?.jwt?.input : null).toBe('');

    restarted.dispose();
  });
});
