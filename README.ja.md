# Inline Toolkit

[English](./README.md) | [简体中文](./README.zh-CN.md) | [繁體中文](./README.zh-TW.md) | [Español](./README.es.md) | 日本語 | [한국어](./README.ko.md) | [Français](./README.fr.md) | [Português (Brasil)](./README.pt-BR.md) | [Українська](./README.uk.md)

**100% オフライン・超軽量な VS Code 開発者向けインラインツールボックス（DevTools & 効率化ツール）**。コードホバー解析、マルチカーソル挿入、サイドバー／ワイドエディタタブの 2 モードパネルを備えています。

**VS Code（`>= 1.85.0`）** 向けに設計され、**Open VSX** 互換エディタ（**Cursor**、**Windsurf**、**VSCodium**）にも対応しています。

---

![Inline Toolkit 概要](./media/demos/overview.png)

## 特長

- **100% オフライン & プライバシー重視** — ネットワーク通信ゼロ、テレメトリゼロ、厳格な Webview CSP（`default-src 'none'`）。すべての処理をローカルで完結します。
- **エディタ統合インライン体験** — コード内のタイムスタンプ、UUID v7、JWT トークン、Crontab 式にマウスホバーするだけでプレビュー、コピー、ISO 8601 へのインライン置換、パネル展開が可能。マルチカーソル一括挿入にも対応します。
- **サイドバー／ワイド 2 モード** — 狭いサイドバー（`280px–360px`）優先設計で、フッターからワンクリックで 2 カラムのワイドエディタタブへ拡張可能。ライト／ダーク／ハイコントラストの各テーマに自動追従します。
- **超軽量 & 遅延読み込み** — Extension Host は `esbuild` で単一ファイル化、Webview は Svelte 5 Runes + Tailwind CSS v4 で構築し、各ツールと言語パックを動的 `import()` で分割ロードします。
- **9 言語を標準搭載** — English (`en`)、简体中文 (`zh-cn`)、繁體中文 (`zh-tw`)、Español (`es`)、日本語 (`ja`)、한국어 (`ko`)、Français (`fr`)、Português (Brasil) (`pt-br`)、Українська (`uk`)。

---

## 機能一覧（v0.6.0）

### 1. コードホバープレビュー（Inline Hover）

![コードホバープレビューと ISO 8601 ワンクリック置換](./media/demos/hover-preview.gif)
- **タイムスタンプ検出（`10 / 13 / 16 / 19` 桁）**：秒・ミリ秒・マイクロ秒・ナノ秒の Unix タイムスタンプにホバーすると（電話番号や注文番号の誤検出を防ぐため `inlineToolkit.hover.timestampYearRange` 既定 `[2000, 2100]` で判定）、以下を表示します：
  - ローカル整形時刻（`inlineToolkit.time.defaultFormat` に準拠）
  - UTC ISO 8601 時刻
  - お気に入り登録済みタイムゾーン時刻
  - クイック操作：**ローカルコピー**、**ISO に置換**（既存の引用符を考慮し、置換前にドキュメント変更がないか検証）、**パネルで開く**
- **UUID v7 検出**：RFC 9562 UUID v7 リテラルにホバーすると埋め込み生成時刻（ローカル時刻、UTC ISO 8601、ミリ秒タイムスタンプ）を解析し、ワンクリックで **パネルで解析** できます。
- **JWT トークン検出**：JWT 文字列（`header.payload.signature`）にホバーするとアルゴリズム（`alg`）・`sub`・`exp` および有効／期限切れ状態を表示し、ワンクリックで **Payload をコピー**・**パネルで開く** が可能です。
- **Crontab 式検出**：5 フィールド（Linux/K8s）・6 フィールド（Spring/Quartz）・`@daily` / `@hourly` マクロの Cron 式にホバーすると自然言語の意味と次回 3 回の実行予定時刻を表示し、**意味をコピー**・**パネルで開く** を実行できます。
- **Git Diff 読み取り専用対応**：Git Diff ビュー（`git:` スキーム）でもタイムスタンプ・UUID v7・JWT・Crontab のホバー表示に対応し、**ISO に置換** などの書き込み操作を自動的に非表示にします。

### 2. クイックコマンド & マルチカーソル挿入
| コマンド名 | コマンド ID | 既定ショートカット | 説明 |
| :--- | :--- | :--- | :--- |
| **Inline Toolkit: パネルを開く** | `inlineToolkit.openPanel` | `Ctrl+Alt+Shift+T` / `Cmd+Alt+Shift+T` | 既定位置（サイドバーまたはワイドタブ）でパネルを開きスマート検出を実行 |
| **Inline Toolkit: ワイドエディタタブで開く** | `inlineToolkit.openWidePanel` | — | エディタ領域に 2 カラムのワイドタブを開く／フォーカス |
| **Inline Toolkit: 現在のタイムスタンプを挿入** | `inlineToolkit.insertTimestamp` | — | カーソル位置に現在の Unix タイムスタンプを挿入（`time.defaultUnit` に従い `s` / `ms`） |
| **Inline Toolkit: UUID を挿入** | `inlineToolkit.insertUuid` | — | 既定フォーマットで UUID v7 / v4 を挿入（マルチカーソル個別生成に対応） |
| **Inline Toolkit: 強力パスワードを挿入** | `inlineToolkit.insertPassword` | — | CSPRNG で生成した強力パスワードをカーソル位置へ挿入（マルチカーソル対応） |
| **Inline Toolkit: JSON 整形 / 圧縮 / キーソート** | `inlineToolkit.json.prettify` / `inlineToolkit.json.minify` / `inlineToolkit.json.sortByKey` | — | JSON を整形・圧縮・再帰キーソート（選択範囲優先、無効時は全体へ自動フォールバック） |
| **Inline Toolkit: JSON エスケープ / 復元 / Unicode 変換** | `inlineToolkit.json.escape` / `inlineToolkit.json.unescape` / `inlineToolkit.json.toUnicode` / `inlineToolkit.json.fromUnicode` | — | JSON 文字列のエスケープ／復元、および 1 行 `\uXXXX` 相互変換 |
| **Inline Toolkit: JSON 検証 / JSON パネルで開く** | `inlineToolkit.json.validate` / `inlineToolkit.json.openInPanel` | — | 選択範囲または全体を検証、または JSON パネルへ直接送信 |

### 3. パネル内蔵ツール

![マルチカーソル UUID・オフライン QR コード・ワイドパネルデモ](./media/demos/tools-showcase.gif)

#### タイムスタンプ変換・時間差/加減算（`timestamp`, `time-diff`, `time-calc`）

![時間差（A ↔ B）および日時加減算（± オフセット）](./media/demos/time-diff-calc.png)
- **タイムスタンプ → 日時 & ライブ Unix 時計**：`s`（10 桁）／`ms`（13 桁）／`μs`（16 桁）／`ns`（19 桁）の自動判定・手動切替に対応し、`BigInt` でミリ秒未満の精度を保持。システムローカル + ★ お気に入り + 主要 + 全 IANA タイムゾーン選択、夏時間（DST）表示、カスタム書式、オフセット付き ISO 8601、UTC ISO 8601、多言語相対時間・曜日を出力し、ライブ Unix 時計（`s`/`ms` 切替・**一時停止/再開**・**コピー**・**挿入**）を内蔵します。
- **日時 → タイムスタンプ**：テキスト入力（`YYYY-MM-DD HH:mm:ss(.SSS)`）に対応。入力タイムゾーン一覧に `UTC±` オフセットを表示し、`Intl.DateTimeFormat.formatToParts` の反復収束により夏時間を含め正確な UTC を算出して `s` / `ms` / `μs` / `ns`・UTC / 選択タイムゾーン ISO 8601 を出力します。
- **時間差 / 加減算（`time-diff`, `time-calc`）**：カレンダー基準の **時間差（A ↔ B）**（年/月/日/時/分/秒、合計単位、平日/週末日数、ISO 8601 期間）および **日時加減算（± オフセット）**（`+15m`/`+1h`/`+24h`/`+7d`/`+30d`/`+1y` の TTL プリセットと 8 単位複合オフセット）に対応します。

#### タイムゾーン変換（`timezone`）
- `Intl.supportedValuesOf('timeZone')` による全 IANA タイムゾーン間で任意の基準時刻を一括比較。
- **9 言語検索**：IANA ID、略称（`EST`、`JST`、`KST`、`IST` など）、9 言語の都市名（例：`ニューヨーク`、`New York`、`纽约`、`Nueva York`、`뉴욕`、`Londres`、`Nova York`、`Нью-Йорк`）で検索・カード追加が可能。
- **★ お気に入り連動**：星印を切り替えると `inlineToolkit.time.favoriteTimezones` に即座に同期され、設定画面・タイムスタンプ変換・コードホバーに自動反映されます。

#### UUID 生成/解析（`uuid`）
- **一括生成**：ランダム **UUID v4（既定）** と RFC 9562 単調増加 **UUID v7** を `1–100` 件生成。大文字、ハイフン、引用符（なし／`'...'`／`"..."`）書式切替と、単体／一括の **挿入**・**コピー** に対応。
- **解析・検証**：ハイフンあり／32 桁コンパクト形式の UUID を検証し、バージョン・バリアント判定および UUID v7 の埋め込み時刻デコードを行います。

#### パスワード生成（`password`）
- **暗号論的安全ランダム**：`crypto.getRandomValues` / `node:crypto` + 棄却サンプリング（モジュロ偏りなし）を使用し、`Math.random()` は一切使用しません。
- **自由長 & 複数候補**：`1–4096` 文字の自由入力とスライダー（`4–128`）が双方向連動。`1 / 5 / 10 / 20` 件の候補を同時生成し、各候補の **挿入**・**コピー**、**すべて更新**、**すべてコピー** を提供。
- **文字種 & エントロピー**：英大文字・英小文字・数字・編集可能な記号セット・紛らわしい文字（`0, O, 1, l, I`）除外、リアルタイムのエントロピー（bits）と強度ゲージ表示。

#### QR コード生成・読取（`qrcode`）
- **オフライン生成**：内蔵 ISO/IEC 18004 エンコーダ（誤り訂正 `L / M / Q / H`、`128–1024 px`、余白・配色および WCAG コントラスト比チェック）、エディタ選択範囲からの生成、Wi-Fi テンプレート（**WPA3 / SAE** 対応）、**PNG / SVG / Data URL / Unicode アート** の保存・コピーに対応。
- **オフライン読取（`jsqr`）**：クリップボード貼り付け（`Ctrl/Cmd+V`）、ドラッグ＆ドロップ、ファイル選択、Data URL からローカル解析。反転前処理トグル、検出枠ハイライト、コンテンツ自動分類（URL / Wi-Fi / UUID / タイムスタンプ / JSON / メール）に対応。

#### JSON ツール & セマンティック Diff（`json`, `json-diff`）

![JSON ツール：右クリック自動フォールバックと全高ワイドパネル](./media/demos/json-toolkit.gif)
- **デュアルエントリ**：エディタの右クリックサブメニュー（`Inline Toolkit: JSON`）・コマンドパレット（**選択範囲優先、無効時はドキュメント全体へ自動フォールバック**）と、サイドバー／全高ワイドパネルの両方に対応。
- **8 つのオフライン操作**：整形、圧縮、再帰的キーソート、検証（行/列・構造統計）、エスケープ、アンエスケープ、1 行 **JSON → Unicode** / **Unicode → JSON**、16 桁超の整数精度警告、QR 読取からのワンクリック遷移。
- **JSON セマンティック Diff（`json-diff`）**：2 つの JSON（A vs B）を **キー順序無視**・**配列順序無視**・**緩やかな型比較**・**無視パス（ワイルドカード対応）** で比較し、**セマンティックツリー** と **正規化行差分** の切替表示、差分種別フィルタ、**RFC 6902 JSON Patch** エクスポートに対応。

![JSON セマンティック Diff — ツリー/行差分・無視パス・RFC 6902 パッチ](./media/demos/json-diff.png)

#### Base64 変換（`base64`）
- UTF-8 対応のエンコード／デコード、**URL-Safe（`-_`）**、**`=` パディング省略**、**行単位モード**、`⇅` 入替、ワンクリック `Data URL` コピー。

#### URL 解析・構築 & エンコード・デコード（`url-parse`, `url-enc`）

![URL 解析・構築とインタラクティブ Query パラメータ表](./media/demos/url-toolkit.png)
- **URL 解析・構築**：プロトコル・ホスト・ポート・パス・ハッシュをリアルタイム双方向編集でき、インタラクティブな **クエリパラメータ表**（A→Z ソート、JSON 入出力、フラグパラメータ、ネスト URL 解析、SPA ハッシュルートパラメータ、保存時の認証情報自動マスク）を備えます。
- **URL エンコード・デコード**：**`encodeURIComponent`** / **`encodeURI`** 切替、**RFC 3986** 厳格モード、フォーム形式の `+` 空白変換、**多層デコード**、`⇅` 入替、および A→Z ソート・個別コピー・**JSON コピー**対応のクエリパラメータプレビューを提供。

#### JWT 解析・署名（`jwt`）

![JWT インスペクタ — 3 色ハイライト・クレーム・ローカル HS256 検証](./media/demos/jwt-inspector.png)
- **オフライン解析・検証**：`Bearer ` プレフィックスを自動除去し、3 色ハイライト表示とセキュリティ警告（`alg: none`、`exp` 欠落、`exp`/`iat`/`nbf` のミリ秒タイムスタンプ誤設定）を提示。標準クレーム（`exp` / `iat` / `nbf` / `jti` / `sub`）からタイムスタンプ・UUID・JSON パネルへワンクリック連携し、**HS256 / HS384 / HS512** をローカル検証します（Base64 シークレット対応、シークレットおよび生トークンはディスクに保存されません）。
- **署名・生成モード**：オフラインで Header / Payload を編集し、クイック有効期限プリセット（`+15m` / `+1h` / `+24h` / `+7d`）付きで HS256 / HS384 / HS512 トークンを署名生成できます。

#### Crontab 解析・次回実行計算（`crontab`）

![Crontab 解析 — 5/6 フィールド編集・自然言語要約・お気に入りタイムゾーン比較](./media/demos/crontab-parser.png)
- **5 フィールド / 6 フィールド / マクロ対応**：標準 5 フィールド（Linux / K8s）、秒付き 6 フィールド（Spring / Quartz）、`@daily` / `@hourly` / `@weekly` などのマクロに対応し、フィールド入力ボックスとの双方向同期とプリセットを提供。
- **自然言語要約 & DST 対応スケジュール**：9 言語の自然言語解説を生成し、任意の IANA タイムゾーンで夏時間（DST）を正確に考慮した次回 `5 / 10 / 20` 回の実行時刻を計算。★ お気に入りタイムゾーンとの一括比較にも対応します。

#### Unicode 変換（`unicode`）
- `\uXXXX`・ES6 `\u{XXXX}`・`U+XXXX`・HTML `&#xXXXX;` / `&#DDDD;` の相互変換、非 ASCII 限定フィルタ、大文字切替、`⇅` 入替、**コードポイント & UTF-8 16 進インスペクタ**。

#### ハッシュ & HMAC（`md5`, `sha`）
- ローカルで **MD5**（32 / 16 桁）および統合 **SHA**（**SHA-1 / SHA-256 / SHA-512**）を計算。**Hex / Base64** 出力、大文字切替、任意の **HMAC** キー、リアルタイム **ハッシュ比較** に対応。

#### 進数変換 & ビット演算（`radix`）

![進数変換 & ビット演算 — BigInt 2–62 進・chmod・エンディアン・Bit グリッド](./media/demos/radix-bitwise.png)
- **任意精度 BigInt 進数変換**：**2–62 進数**（2 / 8 / 10 / 16 進およびカスタム基数）を無劣化変換。桁区切り・大文字・プレフィックス切替や Unix **`chmod`** 権限（SUID/SGID/Sticky 含む）解析に対応。
- **固定幅整数 & ビット演算**：**Int / UInt 8 / 16 / 32 / 64 ビット** 2 の補数表示、**Big / Little Endian** バイト順、クリック切替可能な **Bit グリッド**、9 種類のビット演算（`AND`, `OR`, `XOR`, `NOT`, `<<`, `>>`, `>>>`, `ROL`, `ROR`）を提供。

#### グローバル検索・スマート検出・内蔵設定
- **グローバル検索**：現在の表示言語と英語の両方でツールと設定項目を同時検索。
- **スマート検出**：パネル起動時に選択範囲やクリップボードのタイムスタンプ・UUID・JWT・Crontab 式を検出し、上部バナー表示または自動入力を実行。
- **内蔵設定**：VS Code の `settings.json` とリアルタイム双方向同期し、JSON プレビューとワンクリック初期化を備えます。

---

## 設定項目一覧

すべての設定は `inlineToolkit.*` 名前空間に属し、内蔵設定タブまたは VS Code 標準設定／`settings.json` から変更できます：

| 設定キー | 型 | 既定値 | 説明 |
| :--- | :--- | :--- | :--- |
| `inlineToolkit.ui.language` | `string` | `"auto"` | UI およびホバー表示言語（`auto`, `en`, `zh-cn`, `zh-tw`, `es`, `ja`, `ko`, `fr`, `pt-br`, `uk`） |
| `inlineToolkit.ui.showCopyToast` | `boolean` | `true` | コピーまたは挿入後に通知トーストを表示 |
| `inlineToolkit.panel.defaultLocation` | `string` | `"sidebar"` | ショートカット／コマンド起動時の既定位置（`sidebar` または `editor`） |
| `inlineToolkit.smartDetect.mode` | `string` | `"banner"` | タイムスタンプ／UUID／JWT／Crontab 検出時の動作（`banner`, `auto`, `off`） |
| `inlineToolkit.smartDetect.readClipboard` | `boolean` | `true` | パネル起動時のスマート検出でクリップボード読み取りを許可 |
| `inlineToolkit.hover.enabled` | `boolean` | `true` | コードホバープレビューを有効化 |
| `inlineToolkit.hover.detectTimestamp` | `boolean` | `true` | ホバー時に 10/13/16/19 桁タイムスタンプを検出 |
| `inlineToolkit.hover.detectUuidV7` | `boolean` | `true` | ホバー時に UUID v7 の埋め込み時刻を検出 |
| `inlineToolkit.hover.detectJwt` | `boolean` | `true` | ホバー時に JWT トークンを検出しクレームと有効期限を表示 |
| `inlineToolkit.hover.detectCrontab` | `boolean` | `true` | ホバー時に Crontab 式を検出しスケジュールと次回実行時刻を表示 |
| `inlineToolkit.hover.timestampYearRange` | `integer[]` | `[2000, 2100]` | 誤検出防止のための有効な UTC 年範囲 `[最小年, 最大年]` |
| `inlineToolkit.hover.excludeLanguages` | `string[]` | `["markdown", "plaintext"]` | ホバープレビューから除外する言語 ID リスト |
| `inlineToolkit.time.favoriteTimezones` | `string[]` | `["UTC", "America/New_York", "Asia/Tokyo"]` | パネルとホバーに連動するお気に入り IANA タイムゾーン |
| `inlineToolkit.time.defaultFormat` | `string` | `"YYYY-MM-DD HH:mm:ss"` | 既定の日時フォーマットテンプレート（`YYYY`, `MM`, `DD`, `HH`, `mm`, `ss`, `SSS`） |
| `inlineToolkit.time.defaultUnit` | `string` | `"ms"` | クイック挿入とライブ時計の既定単位（`s` または `ms`） |
| `inlineToolkit.uuid.defaultVersion` | `string` | `"v4"` | クイック挿入時の既定 UUID バージョン（`v4` または `v7`） |
| `inlineToolkit.uuid.uppercase` | `boolean` | `false` | クイック挿入する UUID を大文字化 |
| `inlineToolkit.uuid.hyphens` | `boolean` | `true` | クイック挿入する UUID にハイフンを含める |
| `inlineToolkit.uuid.quote` | `string` | `"none"` | クイック挿入する UUID の引用符スタイル（`none`, `single`, `double`） |
| `inlineToolkit.uuid.multiCursorUnique` | `boolean` | `true` | マルチカーソル挿入時に各カーソルへ個別の UUID を生成 |
| `inlineToolkit.password.defaultLength` | `integer` | `20` | 既定のパスワード長（`1–4096`） |
| `inlineToolkit.password.defaultCandidateCount` | `integer` | `5` | パネルに表示する既定の候補数（`1`, `5`, `10`, `20`） |
| `inlineToolkit.password.excludeAmbiguous` | `boolean` | `true` | 紛らわしい文字（`0, O, 1, l, I`）を既定で除外 |
| `inlineToolkit.password.symbols` | `string` | `"!@#$%^&*-_=+"` | パスワード生成のカスタム記号セット |

---

## ロードマップ

「全ツール一覧」ドロワーには **8 カテゴリ・全 38 ツール** の計画を収録しています（**v0.6.0 で 21 ツールを提供済み**）：

- **時間**：タイムスタンプ *（利用可）*、タイムゾーン *（利用可）*、時間差 *（利用可）*、日時計算 *（利用可）*、日時情報
- **生成**：UUID 生成/解析 *（利用可）*、パスワード生成 *（利用可）*、ランダム文字列、バーコード、QR 生成 *（利用可）*、QR 読取 *（利用可）*
- **エンコード**：JSON ツール *（利用可）*、JSON Diff *（利用可）*、Base64 *（利用可）*、URL 変換 *（利用可）*、JWT *（利用可）*、Unicode *（利用可）*、HTML 実体、ASCII
- **ハッシュ**：MD5 *（利用可）*、SHA1 *（利用可）*、SHA256 *（利用可）*、SHA512 *（利用可）*
- **暗号化**：AES、DES、3DES、RC4、Rabbit
- **URL**：URL 解析 *（利用可）*
- **数学**：進数・ビット演算 *（利用可）*、三角関数、順列・組合せ、乱数、素数判定
- **その他**：Crontab *（利用可）*、単位変換、シリアライズ、為替レート *（将来的な通信機能は既定オフ・オプトイン方式）*

---

## インストール

### VS Code Marketplace / Open VSX からインストール
拡張機能ビュー（`Ctrl+Shift+X` / `Cmd+Shift+X`）で **`Inline Toolkit`** を検索し、**Install** をクリックします。

### ローカル `.vsix` パッケージからインストール
1. コマンドパレット（`Ctrl+Shift+P` / `Cmd+Shift+P`）を開きます。
2. **`Extensions: Install from VSIX...`** を実行し、`inline-toolkit-0.6.0.vsix` を選択します。

---

## 開発・ビルド

**Node.js 20+** と **pnpm** が必要です。

```bash
# 依存関係をインストール（Extension Host + webview-ui ワークスペース）
pnpm install

# Extension Host (esbuild) と Webview UI (Vite + Svelte 5 + Tailwind v4) をビルド
pnpm run build

# ユニットテスト・整合性テストを実行 (Vitest)
pnpm test

# TypeScript と Svelte 5 コンポーネントの型チェック
pnpm run typecheck

# .vsix パッケージを作成
pnpm run package
```

ビルド後、プロジェクトルートで `code --extensionDevelopmentPath=.` を実行して Extension Development Host を起動するか、生成された `.vsix` をインストールして動作確認できます。

---

## プライバシー

- **ネットワーク通信ゼロ**：外部への HTTP / WebSocket 通信は一切行わず、すべてのアセットをローカルに同梱しています。
- **クリップボード参照**：パネル起動時に `inlineToolkit.smartDetect.readClipboard` が有効な場合のみスマート検出目的で参照します（設定からいつでもオフにできます）。
- **機密データのメモリ限定保持**：HMAC キーと JWT シークレットは Webview メモリ内のみに保持され、編集中の JWT トークン・URL 認証情報・大容量テキスト（`>32 KB`）も同一セッションの Extension Host RAM 内のみで保持され、ディスク（`globalState` / `webview.setState`）へは一切書き込まれません。

---

## ライセンス

[MIT](./LICENSE)
