# Inline Toolkit

100% offline, ultra-lightweight VS Code inline toolkit & developer utilities (DevTools) with inline hover previews, multi-cursor insertion, and dual sidebar/wide panel.

## Features (v0.1.0)

- **Inline Code Hover Preview**: Hover over 10/13/16/19-digit Unix timestamps or UUID v7 strings to preview local time, UTC, and starred timezones, copy local time, replace with ISO 8601, or inspect in the panel.
- **Quick & Multi-Cursor Commands**:
  - `Inline Toolkit: Open Panel` (`Ctrl+Alt+Shift+T` / `Cmd+Alt+Shift+T`)
  - `Inline Toolkit: Open in Wide Editor Tab`
  - `Inline Toolkit: Insert Current Timestamp`
  - `Inline Toolkit: Insert UUID` (multi-cursor unique or identical)
  - `Inline Toolkit: Insert Strong Password` (CSPRNG)
- **Dual Sidebar / Wide Editor Panel**:
  - **Timestamp**: Live `s`/`ms` clock with pause/resume, bidirectional conversion (10/13/16/19 digits ↔ wall clock with IANA timezone & DST support), and one-click direction swap.
  - **Timezone**: Compare any base wall-clock time across IANA timezones with 6-language city/abbreviation search and starred timezone sync.
  - **UUID**: RFC 9562 UUID v7 (monotonic) & v4 batch generator (1–100) + UUID validator & v7 embedded timestamp decoder.
  - **Password**: CSPRNG rejection-sampled multi-candidate generator (length 1–4096) with custom symbols, ambiguous character filter, and entropy strength meter.
  - **Settings & 6 Languages**: Real-time sync with VS Code settings in English, 简体中文, 繁體中文, Español, 日本語, and 한국어.
