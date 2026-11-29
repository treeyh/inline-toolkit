import { describe, expect, it } from 'vitest';
import { buildWebviewHtml } from '../../src/providers/webviewHtml.js';

describe('Webview HTML & CSP generator', () => {
  it('enforces strict CSP allowing nonce + cspSource for dynamic Vite chunks with zero external URLs', () => {
    const html = buildWebviewHtml({
      cspSource: 'https://test.vscode-cdn.net',
      scriptUri: 'https://test.vscode-cdn.net/dist/webview/assets/index.js',
      styleUri: 'https://test.vscode-cdn.net/dist/webview/assets/index.css',
      nonce: 'abc123nonce',
      lang: 'zh-CN',
    });

    expect(html).toContain("default-src 'none'");
    expect(html).toContain("script-src 'nonce-abc123nonce' https://test.vscode-cdn.net");
    expect(html).toContain('nonce="abc123nonce"');
    expect(html).toContain('type="module"');
    expect(html).not.toContain('cdn.tailwindcss.com');
    expect(html).not.toContain('fonts.googleapis.com');
  });
});
