import { describe, expect, it } from 'vitest';
import {
  buildUrlFromParts,
  classifyUrlParamValue,
  decodeUrlText,
  encodeUrlText,
  exportUrlParamsAsJson,
  extractHashRouteParams,
  extractPathSegments,
  extractQueryPreviewPairs,
  hasMoreUrlDecodeLayers,
  importUrlParamsFromJson,
  parseQueryParams,
  parseRawQueryPairs,
  parseUrlFlexible,
  serializeQueryPairs,
  stripCredentialsFromUrlText,
  tryDecodeWholeEncodedUrl,
} from '../../src/shared/tools/urlCodec.js';

describe('urlCodec utilities', () => {
  it('distinguishes encodeURIComponent and encodeURI scopes', () => {
    const raw = 'https://inline-toolkit.dev/search?q=你好 世界&a=1';
    const comp = encodeUrlText(raw, 'component', false);
    const full = encodeUrlText(raw, 'uri', false);

    expect(comp).toContain('https%3A%2F%2F');
    expect(full).toContain('https://inline-toolkit.dev/search?q=');
    expect(full).toContain('%E4%BD%A0%E5%A5%BD%20%E4%B8%96%E7%95%8C');

    expect(decodeUrlText(comp, 'component', false)).toEqual({ ok: true, value: raw });
    expect(decodeUrlText(full, 'uri', false)).toEqual({ ok: true, value: raw });
  });

  it('supports form-style + space encoding and decoding', () => {
    const encoded = encodeUrlText('hello world+plus', 'component', true);
    expect(encoded).toBe('hello+world%2Bplus');
    expect(decodeUrlText(encoded, 'component', true)).toEqual({
      ok: true,
      value: 'hello world+plus',
    });
  });

  it('returns invalid error on malformed percent-encoding sequences', () => {
    expect(decodeUrlText('%E0%A4%A', 'component', false)).toEqual({
      ok: false,
      error: 'invalid',
    });
    expect(decodeUrlText('100%', 'uri', false)).toEqual({
      ok: false,
      error: 'invalid',
    });
  });

  it('extracts and decodes query parameters from full URLs and standalone query strings', () => {
    expect(
      parseQueryParams('https://inline-toolkit.dev/search?q=%E4%BD%A0%E5%A5%BD+world&lang=zh-cn#top', true)
    ).toEqual([
      { key: 'q', value: '你好 world' },
      { key: 'lang', value: 'zh-cn' },
    ]);

    expect(parseQueryParams('a=1&b=hello%20there', false)).toEqual([
      { key: 'a', value: '1' },
      { key: 'b', value: 'hello there' },
    ]);

    expect(parseQueryParams('plain text without query', false)).toEqual([]);
  });

  it('preserves raw + and % sequences when decodeValues is false and avoids double-decoding when true', () => {
    expect(
      parseQueryParams('https://inline-toolkit.dev/search?expr=a+b&pct=100%25', true, 20, false)
    ).toEqual([
      { key: 'expr', value: 'a+b' },
      { key: 'pct', value: '100%25' },
    ]);

    expect(
      parseQueryParams('https://inline-toolkit.dev/search?expr=a%2Bb&note=hello+world&pct=100%2520', true)
    ).toEqual([
      { key: 'expr', value: 'a+b' },
      { key: 'note', value: 'hello world' },
      { key: 'pct', value: '100%20' },
    ]);
  });

  it('handles lone UTF-16 surrogates safely during encoding without throwing URIError', () => {
    expect(encodeUrlText('\uD800', 'component', false)).toBe('%EF%BF%BD');
    expect(encodeUrlText('\uDC00', 'uri', false)).toBe('%EF%BF%BD');
    expect(encodeUrlText('a\uD800🚀\uDC00b', 'component', false)).toBe('a%EF%BF%BD%F0%9F%9A%80%EF%BF%BDb');
  });

  it('applies plusSpace only inside the query segment when scope is uri and preserves round-trip fidelity', () => {
    const demo = 'https://inline-toolkit.dev/search?q=你好世界 &lang=zh-cn&tag=a+b/c';
    const encDemo = encodeUrlText(demo, 'uri', true);
    expect(encDemo).toBe(
      'https://inline-toolkit.dev/search?q=%E4%BD%A0%E5%A5%BD%E4%B8%96%E7%95%8C+&lang=zh-cn&tag=a%2Bb/c'
    );
    expect(decodeUrlText(encDemo, 'uri', true)).toEqual({ ok: true, value: demo });

    const withPathAndHash = 'https://example.com/my path/c++?q=a b+c#sec 1';
    const encPath = encodeUrlText(withPathAndHash, 'uri', true);
    expect(encPath).toBe('https://example.com/my%20path/c++?q=a+b%2Bc#sec%201');
    expect(decodeUrlText(encPath, 'uri', true)).toEqual({ ok: true, value: withPathAndHash });

    // Must not double-decode %252B into +
    expect(decodeUrlText('https://example.com/?x=%252B', 'uri', true)).toEqual({
      ok: true,
      value: 'https://example.com/?x=%2B',
    });
  });

  it('strips # fragments before searching for ? in parseQueryParams and handles fallback/limit edge cases', () => {
    expect(parseQueryParams('a=1&b=2#ref?x=3', true)).toEqual([
      { key: 'a', value: '1' },
      { key: 'b', value: '2' },
    ]);
    expect(parseQueryParams('https://example.com/page#section?a=1&b=2', true)).toEqual([]);
    expect(parseQueryParams('bad=%E0%A4%A&token=a=b==&c=3', false, 2)).toEqual([
      { key: 'bad', value: '%E0%A4%A' },
      { key: 'token', value: 'a=b==' },
    ]);
  });

  it('supports RFC 3986 strict escaping, line-by-line mode, and multi-layer decode detection', () => {
    // RFC 3986 strict escapes ! ' ( ) * in component mode
    expect(encodeUrlText("hi!(a)*'", 'component', false, { rfc3986: true })).toBe(
      'hi%21%28a%29%2A%27'
    );
    expect(encodeUrlText("a b!'()*", 'component', true, { rfc3986: true })).toBe(
      'a+b%21%27%28%29%2A'
    );
    // In URI scope, rfc3986 does not corrupt URI structure
    expect(encodeUrlText('https://github.com/treeyh/inline-toolkit/', 'uri', false, { rfc3986: true })).toBe(
      'https://github.com/treeyh/inline-toolkit/'
    );

    // Line-by-line mode preserves line breaks while encoding/decoding each line independently
    expect(encodeUrlText('a b\nc&d', 'component', true, { lineMode: true })).toBe('a+b\nc%26d');
    expect(decodeUrlText('a+b\nc%26d', 'component', true, { lineMode: true })).toEqual({
      ok: true,
      value: 'a b\nc&d',
    });
    expect(decodeUrlText('ok\n%E0%A4%A', 'component', false, { lineMode: true })).toEqual({
      ok: false,
      error: 'invalid',
    });

    // Multi-layer decode detection
    const doubleEncoded = encodeUrlText(
      encodeUrlText('https://github.com/treeyh/inline-toolkit/?q=你好', 'component', false),
      'component',
      false
    );
    const once = decodeUrlText(doubleEncoded, 'component', false);
    expect(once.ok).toBe(true);
    if (once.ok) {
      expect(hasMoreUrlDecodeLayers(once.value, 'component', false, false)).toBe(true);
      const twice = decodeUrlText(once.value, 'component', false);
      expect(twice).toEqual({ ok: true, value: 'https://github.com/treeyh/inline-toolkit/?q=你好' });
      if (twice.ok) {
        expect(hasMoreUrlDecodeLayers(twice.value, 'component', false, false)).toBe(false);
      }
    }
    expect(hasMoreUrlDecodeLayers('100% done', 'component', false, false)).toBe(false);

    // Must NOT false-positive in scope='uri' + plusSpace=true when %2B and reserved %3A/%3D coexist
    const uriSingle = 'https://example.com/?expr=a%2Bb&filter=%7B%22a%22%3A1%7D';
    const uriDecoded = decodeUrlText(uriSingle, 'uri', true);
    expect(uriDecoded).toEqual({
      ok: true,
      value: 'https://example.com/?expr=a+b&filter={"a"%3A1}',
    });
    if (uriDecoded.ok) {
      expect(hasMoreUrlDecodeLayers(uriDecoded.value, 'uri', true, false)).toBe(false);
    }

    // Line-by-line multi-layer detection with CRLF must not false-positive on newline normalization
    expect(hasMoreUrlDecodeLayers('100%25\r\nplain', 'component', false, true)).toBe(true);
    expect(hasMoreUrlDecodeLayers('https://example.com/?a=%3A\r\nplain', 'uri', true, true)).toBe(
      false
    );
  });
});

describe('URL parser, bidirectional builder, and query helpers', () => {
  it('parses full URLs preserving duplicate keys, valueless flags, path segments, and origin', () => {
    const raw =
      'https://github.com/treeyh/inline-toolkit/issues?ts=1764310700&tag=prod&tag=cn&debug&filter=%7B%22paid%22%3Atrue%7D&redirect=https%3A%2F%2Fgithub.com%2Ftreeyh%2Finline-toolkit%2Freleases%3Fcode%3D9527#summary';
    const parsed = parseUrlFlexible(raw);

    expect(parsed.ok).toBe(true);
    expect(parsed.mode).toBe('full');
    expect(parsed.protocol).toBe('https:');
    expect(parsed.host).toBe('github.com');
    expect(parsed.port).toBe('');
    expect(parsed.origin).toBe('https://github.com');
    expect(parsed.pathname).toBe('/treeyh/inline-toolkit/issues');
    expect(parsed.hash).toBe('#summary');
    expect(extractPathSegments(parsed.pathname)).toEqual(['treeyh', 'inline-toolkit', 'issues']);
    expect(parsed.params).toEqual([
      { enabled: true, key: 'ts', value: '1764310700', hasEquals: true },
      { enabled: true, key: 'tag', value: 'prod', hasEquals: true },
      { enabled: true, key: 'tag', value: 'cn', hasEquals: true },
      { enabled: true, key: 'debug', value: '', hasEquals: false },
      { enabled: true, key: 'filter', value: '{"paid":true}', hasEquals: true },
      {
        enabled: true,
        key: 'redirect',
        value: 'https://github.com/treeyh/inline-toolkit/releases?code=9527',
        hasEquals: true,
      },
    ]);

    expect(serializeQueryPairs(parsed.params)).toContain('tag=prod&tag=cn&debug&');
  });

  it('handles protocol-relative, bare host auto-prefix, relative path, pure query, and empty/invalid inputs', () => {
    expect(parseUrlFlexible('').mode).toBe('empty');

    const bare = parseUrlFlexible('github.com/treeyh/inline-toolkit/?tab=readme');
    expect(bare.ok).toBe(true);
    expect(bare.mode).toBe('autoProto');
    expect(bare.protocol).toBe('https:');
    expect(bare.host).toBe('github.com');
    expect(bare.params).toEqual([{ enabled: true, key: 'tab', value: 'readme', hasEquals: true }]);

    const protoRel = parseUrlFlexible('//github.com/treeyh/inline-toolkit/?v=1');
    expect(protoRel.ok).toBe(true);
    expect(protoRel.mode).toBe('full');
    expect(protoRel.protocol).toBe('//');
    expect(protoRel.protocolRelative).toBe(true);

    const rel = parseUrlFlexible('/treeyh/inline-toolkit/issues?page=2&open');
    expect(rel.ok).toBe(true);
    expect(rel.mode).toBe('relative');
    expect(rel.pathname).toBe('/treeyh/inline-toolkit/issues');
    expect(rel.params).toEqual([
      { enabled: true, key: 'page', value: '2', hasEquals: true },
      { enabled: true, key: 'open', value: '', hasEquals: false },
    ]);

    const queryOnly = parseUrlFlexible('a=1&b=hello+world&flag');
    expect(queryOnly.ok).toBe(true);
    expect(queryOnly.mode).toBe('queryOnly');
    expect(queryOnly.hadLeadingQuestion).toBe(false);
    expect(queryOnly.params).toEqual([
      { enabled: true, key: 'a', value: '1', hasEquals: true },
      { enabled: true, key: 'b', value: 'hello world', hasEquals: true },
      { enabled: true, key: 'flag', value: '', hasEquals: false },
    ]);

    const invalid = parseUrlFlexible('not a valid url with spaces');
    expect(invalid.ok).toBe(false);
    expect(invalid.mode).toBe('invalid');
  });

  it('detects single and multi-layer whole-URL percent encoding without mis-parsing as bare host', () => {
    const single = 'https%3A%2F%2Fgithub.com%2Ftreeyh%2Finline-toolkit%2F%3Fq%3D1';
    const parsed = parseUrlFlexible(single);
    expect(parsed.ok).toBe(false);
    expect(parsed.wholeEncodedTarget).toBe('https://github.com/treeyh/inline-toolkit/?q=1');

    const double = encodeURIComponent(single);
    expect(tryDecodeWholeEncodedUrl(double)).toBe('https://github.com/treeyh/inline-toolkit/?q=1');
    expect(tryDecodeWholeEncodedUrl('https://github.com/treeyh/inline-toolkit/')).toBeNull();
  });

  it('extracts SPA hash route params and OAuth implicit hash params', () => {
    const spa = parseUrlFlexible(
      'https://github.com/treeyh/inline-toolkit/?a=1#/oauth/callback?code=auth_9527&state=ok&debug'
    );
    expect(spa.hashRoute).toBe('#/oauth/callback');
    expect(spa.hashParams).toEqual([
      { enabled: true, key: 'code', value: 'auth_9527', hasEquals: true },
      { enabled: true, key: 'state', value: 'ok', hasEquals: true },
      { enabled: true, key: 'debug', value: '', hasEquals: false },
    ]);

    const oauth = extractHashRouteParams('#access_token=tok123&expires_in=3600');
    expect(oauth.hashRoute).toBe('#');
    expect(oauth.hashParams).toHaveLength(2);
    expect(oauth.hashParams[0]?.key).toBe('access_token');
  });

  it('reports security and edge warnings for credentials, Punycode IDN, and >2048 length', () => {
    const longUrl =
      'https://dev_admin:s3cr3t!@xn--nxasmq6b.github.com:8080/treeyh/inline-toolkit/?' +
      'x='.padEnd(2060, 'a');
    const parsed = parseUrlFlexible(longUrl);
    expect(parsed.ok).toBe(true);
    expect(parsed.username).toBe('dev_admin');
    expect(parsed.password).toBe('s3cr3t!');
    expect(parsed.warnings.auth).toBe(true);
    expect(parsed.warnings.idn).toBe('xn--nxasmq6b.github.com');
    expect(parsed.warnings.longLen).toBe(longUrl.length);
  });

  it('rebuilds URLs bidirectionally from edited components and enabled query params', () => {
    const builtFull = buildUrlFromParts({
      protocol: 'https',
      host: 'github.com',
      port: '8443',
      username: 'user',
      password: 'p@ss',
      pathname: 'treeyh/inline-toolkit/',
      hash: 'top',
      params: [
        { enabled: true, key: 'a', value: '1', hasEquals: true },
        { enabled: false, key: 'skip', value: '2', hasEquals: true },
        { enabled: true, key: 'debug', value: '', hasEquals: false },
      ],
    });
    expect(builtFull.url).toBe(
      'https://user:p%40ss@github.com:8443/treeyh/inline-toolkit/?a=1&debug#top'
    );
    expect(builtFull.origin).toBe('https://github.com:8443');
    expect(builtFull.warnings.auth).toBe(true);

    const builtRel = buildUrlFromParts({
      protocol: '',
      host: '',
      port: '',
      username: '',
      password: '',
      pathname: '/treeyh/inline-toolkit/',
      hash: '',
      params: [{ enabled: true, key: 'page', value: '2', hasEquals: true }],
    });
    expect(builtRel.mode).toBe('relative');
    expect(builtRel.url).toBe('/treeyh/inline-toolkit/?page=2');

    const builtQuery = buildUrlFromParts({
      protocol: '',
      host: '',
      port: '',
      username: '',
      password: '',
      pathname: '',
      hash: '',
      params: [{ enabled: true, key: 'k', value: 'v', hasEquals: true }],
      preserveNoQuestionMark: true,
    });
    expect(builtQuery.mode).toBe('queryOnly');
    expect(builtQuery.url).toBe('k=v');
  });

  it('exports and imports query parameters as JSON preserving order, duplicate keys, valueless flags, and __proto__ safety', () => {
    const rows = parseRawQueryPairs('z=1&tag=prod&tag=cn&debug&__proto__=safe');
    const sorted = [...rows].sort((a, b) => a.key.localeCompare(b.key));
    const json = exportUrlParamsAsJson(sorted);
    const parsedObj = JSON.parse(json) as Record<string, unknown>;
    expect(Object.keys(parsedObj)).toEqual(['__proto__', 'debug', 'tag', 'z']);
    expect(parsedObj.tag).toEqual(['prod', 'cn']);
    expect(parsedObj.debug).toBeNull();
    expect(parsedObj.z).toBe('1');

    const imp = importUrlParamsFromJson('{"tag":["prod","cn"],"debug":null,"page":2,"meta":{"ok":true}}');
    expect(imp.ok).toBe(true);
    if (imp.ok) {
      expect(serializeQueryPairs(imp.rows)).toBe(
        'tag=prod&tag=cn&debug&page=2&meta=%7B%22ok%22%3Atrue%7D'
      );
    }

    expect(importUrlParamsFromJson('[1,2]').ok).toBe(false);
    expect(importUrlParamsFromJson('{bad').ok).toBe(false);

    // Codec preview extraction includes valueless flags and all params (untruncated)
    const previewPairs = extractQueryPreviewPairs(
      'https://github.com/treeyh/inline-toolkit/?z=1&flag&a=hello+world',
      true,
      true
    );
    expect(previewPairs).toEqual([
      { enabled: true, key: 'z', value: '1', hasEquals: true },
      { enabled: true, key: 'flag', value: '', hasEquals: false },
      { enabled: true, key: 'a', value: 'hello world', hasEquals: true },
    ]);
  });

  it('classifies query param values for smart cross-tool jumps', () => {
    expect(classifyUrlParamValue('https://github.com/treeyh/inline-toolkit/')).toEqual({
      kind: 'nestedUrl',
      target: 'https://github.com/treeyh/inline-toolkit/',
    });
    expect(
      classifyUrlParamValue('https%3A%2F%2Fgithub.com%2Ftreeyh%2Finline-toolkit%2F')
    ).toEqual({
      kind: 'nestedUrl',
      target: 'https://github.com/treeyh/inline-toolkit/',
    });
    expect(classifyUrlParamValue('{"paid":true}')).toEqual({
      kind: 'json',
      target: '{"paid":true}',
    });
    expect(classifyUrlParamValue('1764310700', [2000, 2100])).toEqual({
      kind: 'timestamp',
      target: '1764310700',
    });
    expect(classifyUrlParamValue('9876543210', [2000, 2100])).toBeNull();
    expect(classifyUrlParamValue('019a9f82-3b1c-7d2a-8e4f-1a2b3c4d5e6f')).toEqual({
      kind: 'uuid',
      target: '019a9f82-3b1c-7d2a-8e4f-1a2b3c4d5e6f',
    });
    expect(classifyUrlParamValue('plain-value')).toBeNull();
  });

  it('handles file:/// round-trip, protocol with ://, bare/unbracketed IPv6, pure hash, slash in query, and host-cleared auth warning', () => {
    // 1) file:/// preserves scheme when editing query params
    const fileParsed = parseUrlFlexible('file:///home/user/test.txt?a=1#L10');
    expect(fileParsed.ok).toBe(true);
    expect(fileParsed.protocol).toBe('file:');
    expect(fileParsed.host).toBe('');
    expect(fileParsed.pathname).toBe('/home/user/test.txt');
    const fileRebuilt = buildUrlFromParts({
      protocol: fileParsed.protocol,
      host: fileParsed.host,
      port: fileParsed.port,
      username: fileParsed.username,
      password: fileParsed.password,
      pathname: fileParsed.pathname,
      hash: fileParsed.hash,
      params: [{ enabled: true, key: 'a', value: '2', hasEquals: true }],
    });
    expect(fileRebuilt.mode).toBe('full');
    expect(fileRebuilt.url).toBe('file:///home/user/test.txt?a=2#L10');

    // 2) Protocol input containing :// is normalized cleanly without producing https://://
    const protoNorm = buildUrlFromParts({
      protocol: 'https://',
      host: 'github.com',
      port: '',
      username: '',
      password: '',
      pathname: '/treeyh/inline-toolkit/',
      hash: '',
      params: [],
    });
    expect(protoNorm.url).toBe('https://github.com/treeyh/inline-toolkit/');
    expect(protoNorm.origin).toBe('https://github.com');

    // 3) Bare IPv6 parsing and unbracketed IPv6 host rebuilding
    const bareIpv6 = parseUrlFlexible('[::1]:8080/api?a=1');
    expect(bareIpv6.ok).toBe(true);
    expect(bareIpv6.mode).toBe('autoProto');
    expect(bareIpv6.host).toBe('[::1]');
    expect(bareIpv6.port).toBe('8080');
    const rebuiltIpv6 = buildUrlFromParts({
      protocol: 'http:',
      host: '::1',
      port: '8080',
      username: '',
      password: '',
      pathname: '/api',
      hash: '',
      params: [],
    });
    expect(rebuiltIpv6.url).toBe('http://[::1]:8080/api');
    expect(rebuiltIpv6.origin).toBe('http://[::1]:8080');

    // 4) Non-hierarchical URIs and plain emails must NOT be parsed as https:// credentials
    expect(parseUrlFlexible('mailto:user@github.com?subject=hi').ok).toBe(false);
    expect(parseUrlFlexible('sip:alice@atlanta.com').ok).toBe(false);
    expect(parseUrlFlexible('user@github.com').ok).toBe(false);

    // 5) Pure hash fragment round-trip (#top and SPA #/route?k=v)
    const hashOnly = parseUrlFlexible('#top');
    expect(hashOnly.ok).toBe(true);
    expect(hashOnly.mode).toBe('relative');
    expect(hashOnly.hash).toBe('#top');
    const spaHashOnly = parseUrlFlexible('#/oauth/callback?code=123&state=ok');
    expect(spaHashOnly.ok).toBe(true);
    expect(spaHashOnly.hashRoute).toBe('#/oauth/callback');
    expect(spaHashOnly.hashParams).toHaveLength(2);
    const builtHashOnly = buildUrlFromParts({
      protocol: '',
      host: '',
      port: '',
      username: '',
      password: '',
      pathname: '',
      hash: 'top',
      params: [],
    });
    expect(builtHashOnly.url).toBe('#top');
    expect(builtHashOnly.mode).toBe('relative');

    // 6) Unprefixed query strings with / or :// in values still parse as queryOnly,
    // while bare host paths containing = still parse as autoProto
    const slashQuery = parseUrlFlexible('path=/v1/users&page=2');
    expect(slashQuery.ok).toBe(true);
    expect(slashQuery.mode).toBe('queryOnly');
    expect(slashQuery.params).toEqual([
      { enabled: true, key: 'path', value: '/v1/users', hasEquals: true },
      { enabled: true, key: 'page', value: '2', hasEquals: true },
    ]);
    const urlValQuery = parseUrlFlexible('foo=1&redirect=https://github.com/a');
    expect(urlValQuery.ok).toBe(true);
    expect(urlValQuery.mode).toBe('queryOnly');
    expect(parseUrlFlexible('github.com/a=b').mode).toBe('autoProto');

    // 7) Clearing host must clear auth warning even if local username/password fields still hold text
    const clearedHost = buildUrlFromParts({
      protocol: 'https:',
      host: '',
      port: '',
      username: 'admin',
      password: 'secret',
      pathname: '/api',
      hash: '',
      params: [],
    });
    expect(clearedHost.url).toBe('/api');
    expect(clearedHost.warnings.auth).toBe(false);
  });

  it('strips plaintext credentials from URLs before persistence without corrupting @ in paths or queries', () => {
    expect(stripCredentialsFromUrlText('https://admin:S3cr3t!@prod.db:5432/app?ssl=true')).toBe(
      'https://prod.db:5432/app?ssl=true'
    );
    expect(stripCredentialsFromUrlText('postgres://admin:S3cr3t!@prod.db:5432/app')).toBe(
      'postgres://prod.db:5432/app'
    );
    expect(stripCredentialsFromUrlText('//user:pass@cdn.example.com/a.js')).toBe(
      '//cdn.example.com/a.js'
    );
    expect(stripCredentialsFromUrlText('user:pass@api.example.com:8080/v1')).toBe(
      'api.example.com:8080/v1'
    );
    // Whole-URL percent-encoded credentials are wiped completely
    expect(
      stripCredentialsFromUrlText(
        encodeURIComponent('https://admin:S3cr3t!@prod.db:5432/app')
      )
    ).toBe('');
    // Safe URLs with @ in path or query must remain intact
    const safeUrl = 'https://github.com/@treeyh/inline-toolkit?email=dev@github.com';
    expect(stripCredentialsFromUrlText(safeUrl)).toBe(safeUrl);
    // Multi-line codec input redacts only credentialed lines
    expect(
      stripCredentialsFromUrlText('https://admin:pw@a.com/1\nhttps://github.com/treeyh/inline-toolkit/')
    ).toBe('https://a.com/1\nhttps://github.com/treeyh/inline-toolkit/');
  });
});
