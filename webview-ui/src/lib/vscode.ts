import {
  cloneForPostMessage,
  type ExtensionToWebviewMessage,
  type PanelDraftState,
  type WebviewToExtensionMessage,
} from '@shared/protocol';

interface VsCodeWebviewApi<TState = unknown> {
  postMessage(message: unknown): void;
  getState(): TState | undefined;
  setState(state: TState): void;
}

declare function acquireVsCodeApi<TState = unknown>(): VsCodeWebviewApi<TState>;

let apiInstance: VsCodeWebviewApi<PanelDraftState> | null = null;

function getVsCodeApi(): VsCodeWebviewApi<PanelDraftState> | null {
  if (apiInstance) {
    return apiInstance;
  }
  if (typeof acquireVsCodeApi === 'function') {
    apiInstance = acquireVsCodeApi<PanelDraftState>();
    return apiInstance;
  }
  return null;
}

export function postToExtension(message: WebviewToExtensionMessage): void {
  const api = getVsCodeApi();
  if (api) {
    api.postMessage(cloneForPostMessage(message));
  }
}

export function readPersistedDraft(): PanelDraftState | undefined {
  return getVsCodeApi()?.getState();
}

export function writePersistedDraft(draft: PanelDraftState): void {
  getVsCodeApi()?.setState(cloneForPostMessage(draft));
}

export function onExtensionMessage(
  handler: (message: ExtensionToWebviewMessage) => void
): () => void {
  const listener = (event: MessageEvent<ExtensionToWebviewMessage>) => {
    if (event.data && typeof event.data === 'object' && 'type' in event.data) {
      handler(event.data);
    }
  };
  window.addEventListener('message', listener);
  return () => window.removeEventListener('message', listener);
}
