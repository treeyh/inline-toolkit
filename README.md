# Inline Toolkit

English | [简体中文](./README.zh-CN.md) | [繁體中文](./README.zh-TW.md) | [Español](./README.es.md) | [日本語](./README.ja.md) | [한국어](./README.ko.md) | [Français](./README.fr.md) | [Português (Brasil)](./README.pt-BR.md) | [Українська](./README.uk.md)

**100% offline, ultra-lightweight VS Code inline toolkit & developer utilities (DevTools)** with native inline code hover previews, multi-cursor insertion, and a dual Sidebar / Wide Editor panel.

Built for **VS Code (`>= 1.85.0`)** and compatible with **Open VSX** editors (**Cursor**, **Windsurf**, **VSCodium**).

---

![Inline Toolkit Overview](./media/demos/overview.png)

## Why Inline Toolkit?

- **100% Offline & Privacy-First** — Zero network requests, zero telemetry, strict Webview CSP (`default-src 'none'`). All calculations run locally.
- **Native Editor Workflow** — Hover over timestamps, UUID v7 strings, JWT tokens, or Crontab expressions right in your code to preview, copy, replace with ISO 8601 in place, or inspect in the panel; insert values across multiple cursors in one keystroke.
- **Dual Sidebar & Wide Panel** — Designed narrow-first (`280px–360px`) for the Activity Bar sidebar, with one-click expansion to a two-column Wide Editor Tab and automatic Light / Dark / High Contrast theme inheritance.
- **Ultra-Lightweight & Fast** — Single-file bundled Extension Host (`esbuild`) + Svelte 5 Runes Webview with lazy per-tool and per-locale code splitting.
- **9 Built-in Languages** — English (`en`), 简体中文 (`zh-cn`), 繁體中文 (`zh-tw`), Español (`es`), 日本語 (`ja`), 한국어 (`ko`), Français (`fr`), Português (Brasil) (`pt-br`), and Українська (`uk`).

---

## Features (v0.6.0)

### 1. Inline Code Hover Preview

![Inline Code Hover Preview & One-Click ISO Replace](./media/demos/hover-preview.gif)
- **Timestamps (`10 / 13 / 16 / 19` digits)**: Hover over Unix timestamps in seconds, milliseconds, microseconds, or nanoseconds (filtered by `inlineToolkit.hover.timestampYearRange`, default `[2000, 2100]`, to avoid false positives on phone or order numbers) to view:
  - Local formatted time (respecting `inlineToolkit.time.defaultFormat`)
  - UTC ISO 8601 time
  - All starred favorite timezones
  - Quick actions: **Copy Local**, **Replace ISO** (quote-aware with content verification before editing), and **Open Panel**
- **UUID v7**: Hover over RFC 9562 UUID v7 literals to decode the embedded creation timestamp (Local time, UTC ISO 8601, millisecond epoch) with a one-click **Inspect in Panel** link.
- **JWT Tokens**: Hover over JWT strings (`header.payload.signature`) to inspect algorithm (`alg`), `sub`, and `exp` with live validity/expiration status, plus one-click **Copy Payload** and **Open Panel** actions.
- **Crontab Expressions**: Hover over 5-field (Linux/K8s), 6-field (Spring/Quartz), or `@daily` / `@hourly` macro Cron schedules to view a localized human-readable summary and the next 3 trigger times, with **Copy Meaning** and **Open Panel** actions.
- **Git Diff Read-Only Support**: Hover previews also work in Git Diff panes (`git:` scheme) while automatically omitting write actions such as **Replace ISO**.

### 2. Quick Commands & Multi-Cursor Insertion
| Command | Command ID | Default Keybinding | Description |
| :--- | :--- | :--- | :--- |
| **Inline Toolkit: Open Panel** | `inlineToolkit.openPanel` | `Ctrl+Alt+Shift+T` / `Cmd+Alt+Shift+T` | Open panel in default location (Sidebar or Wide Tab) with Smart Detect |
| **Inline Toolkit: Open in Wide Editor Tab** | `inlineToolkit.openWidePanel` | — | Open or focus the two-column Wide Editor Tab |
| **Inline Toolkit: Insert Current Timestamp** | `inlineToolkit.insertTimestamp` | — | Insert current Unix timestamp (`s` or `ms` per `time.defaultUnit`) at cursor(s) |
| **Inline Toolkit: Insert UUID** | `inlineToolkit.insertUuid` | — | Insert UUID v7 or v4 at cursor(s); supports unique UUID per cursor |
| **Inline Toolkit: Insert Strong Password** | `inlineToolkit.insertPassword` | — | Generate and insert CSPRNG strong password(s) at cursor(s) |
| **Inline Toolkit: Prettify / Minify / Sort JSON** | `inlineToolkit.json.prettify` / `inlineToolkit.json.minify` / `inlineToolkit.json.sortByKey` | — | Format, minify, or recursively sort JSON keys (selection-first, auto-fallback to full doc) |
| **Inline Toolkit: Escape / Unescape / Unicode JSON** | `inlineToolkit.json.escape` / `inlineToolkit.json.unescape` / `inlineToolkit.json.toUnicode` / `inlineToolkit.json.fromUnicode` | — | Escape/unescape JSON strings or convert single-line `\uXXXX` escapes (selection-first, auto-fallback) |
| **Inline Toolkit: Validate / Open in JSON Panel** | `inlineToolkit.json.validate` / `inlineToolkit.json.openInPanel` | — | Validate selected/document JSON or send it directly to the interactive JSON panel |

### 3. Panel Tools

![Multi-Cursor UUID, Offline QR Code & Wide Editor Panel](./media/demos/tools-showcase.gif)

#### Timestamp Converter (`timestamp`, `time-diff`, `time-calc`)

![Time Diff (A ↔ B) & Time Add/Sub (± Offset)](./media/demos/time-diff-calc.png)
- **Timestamp → Date & Live Unix Clock**: Auto-detects or manually selects `s` (10d) / `ms` (13d) / `μs` (16d) / `ns` (19d) with BigInt sub-millisecond precision, full IANA target timezone selector (Local + ★ Favorites + Popular + All IANA), DST indicator, custom format output, ISO 8601 with offset, UTC ISO 8601, localized relative time & weekday (`Intl.RelativeTimeFormat`), plus a real-time Unix clock (`s` / `ms` with **Pause / Resume**, **Copy**, and **Insert**).
- **Date → Timestamp**: Text input (`YYYY-MM-DD HH:mm:ss(.SSS)`), source IANA timezone with dynamic `UTC±` offsets and iterative DST-accurate UTC resolution, outputting `s` / `ms` / `μs` / `ns` + UTC & offset ISO 8601.
- **Diff / Calc (`time-diff`, `time-calc`)**: Compute calendar-accurate **Time Diff (A ↔ B)** (years/months/days/hours/minutes/seconds, total units, weekday/weekend counts, ISO 8601 duration) and **Time Add/Sub (± Offset)** with quick TTL presets (`+15m`, `+1h`, `+24h`, `+7d`, `+30d`, `+1y`), 8-unit offsets, and multi-format output.

#### Timezone Converter (`timezone`)
- Convert any base date/time across the full IANA timezone database (`Intl.supportedValuesOf('timeZone')`).
- **9-Language Search**: Search by IANA ID, abbreviations (`EST`, `JST`, `KST`, `IST`, ...), or localized city names (e.g. `New York`, `纽约`, `Nueva York`, `ニューヨーク`, `뉴욕`, `Londres`, `Nova York`, `Нью-Йорк`).
- **★ Favorite Sync**: Starring or unstarring a timezone syncs immediately to `inlineToolkit.time.favoriteTimezones`, updating the Settings page, Timestamp timezone dropdown, and Code Hover preview.

#### UUID Generator & Parser (`uuid`)
- **Generate**: Random **UUID v4** (default) and RFC 9562 monotonic **UUID v7** (`1–100` batch), with uppercase, hyphen, and quote (`none` / `'...'` / `"..."`) formatting, plus single or batch **Insert** / **Copy**.
- **Parse / Verify**: Validates standard and compact (32-hex) UUIDs, identifies version and variant, and decodes embedded timestamps from UUID v7.

#### Password Generator (`password`)
- **Cryptographically Secure**: Uses CSPRNG (`crypto.getRandomValues` / `node:crypto`) with unbiased rejection sampling — never `Math.random()`.
- **Flexible Length & Multi-Candidates**: Free length input `1–4096` synced with quick slider (`4–128`), generating `1 / 5 / 10 / 20` candidates simultaneously with individual **Insert** / **Copy**, **Refresh All**, and **Copy All**.
- **Charset & Entropy**: Uppercase, lowercase, digits, editable custom symbols, optional ambiguous-character filter (`0, O, 1, l, I`), and live entropy (`bits`) strength meter.

#### QR Code Generator & Reader (`qrcode`)
- **Offline Generator**: Built-in ISO/IEC 18004 QR encoder (`L / M / Q / H` error correction, `128–1024 px`, custom quiet zone and colors with live WCAG contrast ratio check), one-click **From Selection**, Wi-Fi payload builder (including **WPA3 / SAE**), and export/copy as **PNG**, **SVG**, **Data URL**, or **Unicode Art**.
- **Offline Reader (`jsqr`)**: Decode QR codes locally via clipboard paste (`Ctrl/Cmd+V`), drag-and-drop, file picker, or Data URL with **Invert Preprocessing** for light-on-dark QR codes, bounding polygon preview, and smart content classification (URL, Wi-Fi, UUID, Timestamp, JSON, Email).

#### JSON Toolkit & Semantic Diff (`json`, `json-diff`)

![JSON Toolkit — Context Menu Auto-Fallback & Wide Full-Height Panel](./media/demos/json-toolkit.gif)
- **Dual Entry Points**: Use native editor right-click submenu (`Inline Toolkit: JSON`) & Command Palette commands (selection-first with automatic fallback to full document), or open the interactive **JSON** sidebar/wide panel (full-height dual panes in wide mode).
- **8 Offline Operations**: Prettify, Minify, Recursive Key Sort, Validate (with line/column & structure stats), Escape, Unescape (including bare escaped payloads), single-line **JSON → Unicode** & **Unicode → JSON**, plus 16+ digit integer precision warnings and QR-to-JSON quick open.
- **JSON Semantic Diff (`json-diff`)**: Compare two JSON documents (A vs B) with **Ignore Key Order**, **Ignore Array Order**, **Loose Type**, and **Ignore Paths** (wildcards supported), switch between **Semantic Tree** and **Canonical Line Diff** views, filter by diff type, and export **RFC 6902 JSON Patch**.

![JSON Semantic Diff — Tree/Line Views, Ignore Paths & RFC 6902 Patch](./media/demos/json-diff.png)

#### Base64 Codec (`base64`)
- UTF-8 safe encode/decode with **URL-Safe (`-_`)**, **Omit `=` Padding**, **Line-by-Line** mode, `⇅` swap, byte-length counter, and one-click `data:text/plain;charset=utf-8;base64,...` copy.

#### URL Parser / Builder & Codec (`url-parse`, `url-enc`)

![URL Parser / Builder & Interactive Query Parameters](./media/demos/url-toolkit.png)
- **URL Parse / Build**: Edit protocol, host, port, path, and hash live with an interactive **Query Parameters** table (A→Z sort, JSON import/export, flag params, nested URL drill-down, SPA hash-route params, and automatic credential redaction when persisted).
- **URL Encode / Decode**: Switch between **`encodeURIComponent`** and **`encodeURI`** scopes, toggle **RFC 3986** strict mode, form-style `+` space handling, **Multi-layer Decode**, `⇅` swap, and inspect parsed **Query Parameters** with A→Z sorting, per-value copy, and **Copy JSON**.

#### JWT Inspector & Signer (`jwt`)

![JWT Inspector — 3-Color Segments, Claims & Offline HS256 Verification](./media/demos/jwt-inspector.png)
- **Offline Parse & Verify**: Auto-strips `Bearer ` prefixes, displays 3-color segment highlighting, flags security & claim risks (`alg: none`, missing `exp`, millisecond-level `exp`/`iat`/`nbf` timestamps), links standard claims (`exp`, `iat`, `nbf`, `jti`, `sub`) to Timestamp / UUID / JSON panels, and verifies **HS256 / HS384 / HS512** signatures locally (with Base64 secret support; secrets and raw tokens are never persisted to disk).
- **Sign / Build Mode**: Craft and sign HS256 / HS384 / HS512 tokens locally with quick expiration presets (`+15m`, `+1h`, `+24h`, `+7d`).

#### Crontab Parser & Next Runs (`crontab`)

![Crontab Parser — 5/6-Field Grid, Human Summary & Favorite Timezone Runs](./media/demos/crontab-parser.png)
- **5-Field, 6-Field & Macros**: Supports standard 5-field (Linux / K8s), 6-field with seconds (Spring / Quartz), and `@daily` / `@hourly` / `@weekly` macros with bidirectional field boxes and common presets.
- **Human Summary & DST-Accurate Schedule**: Generates 9-language human-readable explanations, calculates the next `5 / 10 / 20` trigger times accurately across DST transitions in any IANA timezone, and compares them across your `★` Favorite Timezones.

#### Unicode Codec (`unicode`)
- Encode/decode `\uXXXX`, ES6 `\u{XXXX}`, `U+XXXX`, and HTML `&#xXXXX;` / `&#DDDD;` formats with non-ASCII filter, uppercase toggle, `⇅` swap, and a **Code Point & UTF-8 Hex Inspector**.

#### Hash & HMAC (`md5`, `sha`)
- Local **MD5** (32-char & 16-char) and unified **SHA** (**SHA-1 / SHA-256 / SHA-512**) digest calculators supporting **Hex / Base64** output, uppercase toggle, optional **HMAC** secret key, and live **Hash Compare** verification.

#### Radix & Bitwise (`radix`)

![Radix & Bitwise — BigInt Base 2–62, Unix chmod, Endianness & Bit Grid](./media/demos/radix-bitwise.png)
- **Arbitrary-Precision BigInt Converter**: Convert signed or unsigned integers across **Base 2–62** (Binary / Octal / Decimal / Hex / custom radix) with grouping, uppercase, and prefix toggles plus Unix **`chmod`** octal/symbolic permission decoding (including SUID/SGID/Sticky).
- **Fixed-Width & Bitwise Ops**: Inspect **Int / UInt 8 / 16 / 32 / 64-bit** two's-complement views, **Big / Little Endian** byte order, interactive **Bit Grid** toggling, and 9 bitwise operations (`AND`, `OR`, `XOR`, `NOT`, `<<`, `>>`, `>>>`, `ROL`, `ROR`).

#### Global Search, Smart Detect & Built-in Settings
- **Global Search**: Filter tools and settings simultaneously in both your active display language and English.
- **Smart Detect**: Optionally inspects editor selection or clipboard when opening the panel to show a fill banner or auto-fill matching timestamps, UUIDs, JWT tokens, or Crontab expressions.
- **Built-in Settings**: Live two-way sync with VS Code `settings.json`, JSON preview, and one-click reset.

---

## Configuration

All settings are under the `inlineToolkit.*` namespace and can be edited either in the built-in Settings tab or VS Code's native Settings UI / `settings.json`:

| Setting | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `inlineToolkit.ui.language` | `string` | `"auto"` | Display language (`auto`, `en`, `zh-cn`, `zh-tw`, `es`, `ja`, `ko`, `fr`, `pt-br`, `uk`) |
| `inlineToolkit.ui.showCopyToast` | `boolean` | `true` | Show notification toast after copying or inserting values |
| `inlineToolkit.panel.defaultLocation` | `string` | `"sidebar"` | Default open location (`sidebar` or `editor`) |
| `inlineToolkit.smartDetect.mode` | `string` | `"banner"` | Reaction when timestamp/UUID/JWT/Crontab is detected (`banner`, `auto`, `off`) |
| `inlineToolkit.smartDetect.readClipboard` | `boolean` | `true` | Allow reading clipboard for Smart Detect on panel open |
| `inlineToolkit.hover.enabled` | `boolean` | `true` | Enable inline code hover previews |
| `inlineToolkit.hover.detectTimestamp` | `boolean` | `true` | Detect 10/13/16/19-digit timestamps on hover |
| `inlineToolkit.hover.detectUuidV7` | `boolean` | `true` | Detect UUID v7 embedded timestamps on hover |
| `inlineToolkit.hover.detectJwt` | `boolean` | `true` | Detect JWT tokens on hover to preview claims and expiration |
| `inlineToolkit.hover.detectCrontab` | `boolean` | `true` | Detect Crontab expressions on hover to preview schedule and next runs |
| `inlineToolkit.hover.timestampYearRange` | `integer[]` | `[2000, 2100]` | Valid UTC year range `[minYear, maxYear]` for timestamp hover |
| `inlineToolkit.hover.excludeLanguages` | `string[]` | `["markdown", "plaintext"]` | Language IDs excluded from hover previews |
| `inlineToolkit.time.favoriteTimezones` | `string[]` | `["UTC", "America/New_York", "Asia/Tokyo"]` | Starred IANA timezones synced across panel and hover |
| `inlineToolkit.time.defaultFormat` | `string` | `"YYYY-MM-DD HH:mm:ss"` | Default format template (`YYYY`, `MM`, `DD`, `HH`, `mm`, `ss`, `SSS`) |
| `inlineToolkit.time.defaultUnit` | `string` | `"ms"` | Default unit for quick timestamp insert and live clock (`s` or `ms`) |
| `inlineToolkit.uuid.defaultVersion` | `string` | `"v4"` | Default UUID version for quick insert (`v4` or `v7`) |
| `inlineToolkit.uuid.uppercase` | `boolean` | `false` | Format quick-inserted UUIDs in uppercase |
| `inlineToolkit.uuid.hyphens` | `boolean` | `true` | Include hyphens in quick-inserted UUIDs |
| `inlineToolkit.uuid.quote` | `string` | `"none"` | Quote style for quick-inserted UUIDs (`none`, `single`, `double`) |
| `inlineToolkit.uuid.multiCursorUnique` | `boolean` | `true` | Generate a distinct UUID for each cursor during multi-cursor insert |
| `inlineToolkit.password.defaultLength` | `integer` | `20` | Default password length (`1–4096`) |
| `inlineToolkit.password.defaultCandidateCount` | `integer` | `5` | Default candidate count in panel (`1`, `5`, `10`, `20`) |
| `inlineToolkit.password.excludeAmbiguous` | `boolean` | `true` | Exclude ambiguous characters (`0, O, 1, l, I`) by default |
| `inlineToolkit.password.symbols` | `string` | `"!@#$%^&*-_=+"` | Custom symbol pool for password generation |

---

## Roadmap

The All Tools Directory plans **8 categories / 38 tools** (**21 available in v0.6.0**):

- **Time**: Timestamp *(Available)*, Timezone *(Available)*, Time Diff *(Available)*, Time Calc *(Available)*, Time Info
- **Generators**: UUID Gen/Parse *(Available)*, Password Gen *(Available)*, Random String, Barcode, QR Generator *(Available)*, QR Reader *(Available)*
- **Encode / Decode**: JSON Toolkit *(Available)*, JSON Diff *(Available)*, Base64 *(Available)*, URL Codec *(Available)*, JWT *(Available)*, Unicode *(Available)*, HTML Entities, ASCII
- **Hash**: MD5 *(Available)*, SHA1 *(Available)*, SHA256 *(Available)*, SHA512 *(Available)*
- **Crypto**: AES, DES, 3DES, RC4, Rabbit
- **URL**: URL Parser *(Available)*
- **Math**: Radix & Bitwise *(Available)*, Trigonometry, Perm & Comb, Random Number, Prime Check
- **Other**: Crontab *(Available)*, Unit Converter, Serialization, Exchange Rate *(opt-in network access, disabled by default)*

---

## Installation

### From VS Code Marketplace / Open VSX
Search for **`Inline Toolkit`** in the Extensions view (`Ctrl+Shift+X` / `Cmd+Shift+X`) and click **Install**.

### From a Local `.vsix` Package
1. Open the Command Palette (`Ctrl+Shift+P` / `Cmd+Shift+P`).
2. Run **`Extensions: Install from VSIX...`** and select `inline-toolkit-0.6.0.vsix`.

---

## Development

Requires **Node.js 20+** and **pnpm**.

```bash
# Install dependencies (workspace includes extension + webview-ui)
pnpm install

# Build Extension Host (esbuild) and Webview UI (Vite + Svelte 5 + Tailwind v4)
pnpm run build

# Run unit & consistency tests (Vitest)
pnpm test

# Type-check Extension Host and Svelte 5 components
pnpm run typecheck

# Package .vsix
pnpm run package
```

To test locally in VS Code after building, launch an Extension Development Host with `code --extensionDevelopmentPath=.` or install the packaged `.vsix`.

---

## Privacy

- **Zero network requests**: Inline Toolkit makes no external HTTP/WebSocket calls and bundles all assets locally.
- **Clipboard access**: Only reads the system clipboard when opening the panel **and** `inlineToolkit.smartDetect.readClipboard` is enabled (`true` by default; disable anytime in Settings).
- **Memory-only sensitive state**: HMAC keys and JWT secrets remain strictly in Webview memory; active JWT tokens, URL credentials, and oversized (`>32 KB`) working buffers stay in Extension Host RAM for the current session only and are never written to disk (`globalState` / `webview.setState`).

---

## License

[MIT](./LICENSE)
