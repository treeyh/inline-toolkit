# Inline Toolkit

[English](./README.md) | [简体中文](./README.zh-CN.md) | 繁體中文 | [Español](./README.es.md) | [日本語](./README.ja.md) | [한국어](./README.ko.md) | [Français](./README.fr.md) | [Português (Brasil)](./README.pt-BR.md) | [Українська](./README.uk.md)

**100% 本地離線、極速輕量的 VS Code 多功能內聯工具箱（DevTools & 通用效率工具）**，主打編輯器原生內聯程式碼懸停透視（Hover）、多游標批次插入以及側邊欄 / 寬螢幕雙模面板。

支援 **VS Code（`>= 1.85.0`）** 以及 **Open VSX** 生態編輯器（**Cursor**、**Windsurf**、**VSCodium**）。

---

![Inline Toolkit 介面總覽](./media/demos/overview.png)

## 核心特色

- **100% 離線與隱私安全** — 零網路請求、零遙測上報、嚴格 Webview CSP（`default-src 'none'`），全部計算皆於本地完成。
- **編輯器原生內聯體驗** — 滑鼠懸停在程式碼中的時間戳、UUID v7、JWT 權杖或 Crontab 運算式上即可即時預覽、複製、就地取代為 ISO 8601 或於面板展開；支援多游標一鍵批次插入。
- **側邊欄 / 寬螢幕雙模面板** — 專為窄側邊欄（`280px–360px`）深度最佳化，底部一鍵展開為編輯區雙欄寬螢幕分頁，原生繼承淺色 / 深色 / 高對比度主題。
- **極速輕量與按需分包** — Extension Host 由 `esbuild` 單檔打包，Webview 採用 Svelte 5 Runes + Tailwind CSS v4 建置，各工具頁與多語言包皆動態 `import()` 獨立分包。
- **內建 9 國語言** — English (`en`)、简体中文 (`zh-cn`)、繁體中文 (`zh-tw`)、Español (`es`)、日本語 (`ja`)、한국어 (`ko`)、Français (`fr`)、Português (Brasil) (`pt-br`)、Українська (`uk`)。

---

## 功能清單（v0.6.0）

### 1. 程式碼懸停透視（Inline Hover）

![程式碼懸停預覽與一鍵取代 ISO 8601](./media/demos/hover-preview.gif)
- **時間戳識別（`10 / 13 / 16 / 19` 位）**：懸停於秒 / 毫秒 / 微秒 / 奈秒時間戳上（依 `inlineToolkit.hover.timestampYearRange` 預設 `[2000, 2100]` 過濾，避免手機號/訂單號誤判），直接顯示：
  - 本地格式化時間（遵循 `inlineToolkit.time.defaultFormat`）
  - UTC ISO 8601 時間
  - 全部星標收藏時區時間
  - 快捷操作：**複製本地時間**、**取代為 ISO**（自動判斷是否已有引號，並於寫入前驗證文件內容未變更）、**於面板開啟**
- **UUID v7 識別**：懸停於 RFC 9562 UUID v7 字串上，自動反解內嵌建立時間（本地時間、UTC ISO 8601、毫秒時間戳），支援一鍵 **於面板解析**。
- **JWT 權杖識別**：懸停於 JWT 字串（`header.payload.signature`）上，即時預覽演算法（`alg`）、`sub`、`exp` 及有效/過期狀態，支援一鍵 **複製 Payload** 與 **於面板開啟**。
- **Crontab 運算式識別**：懸停於 5 欄（Linux/K8s）、6 欄（Spring/Quartz）或 `@daily` / `@hourly` 等巨集 Cron 運算式上，顯示多語言自然語意與最近 3 次觸發時間，支援 **複製語意說明** 與 **於面板開啟**。
- **Git Diff 唯讀檢視支援**：支援於 Git Diff 比對檢視（`git:` 方案）中懸停預覽時間戳、UUID v7、JWT 與 Crontab，並自動隱藏 **取代為 ISO** 等寫入操作。

### 2. 快捷命令與多游標插入
| 命令名稱 | 命令 ID | 預設快捷鍵 | 說明 |
| :--- | :--- | :--- | :--- |
| **Inline Toolkit: 開啟面板** | `inlineToolkit.openPanel` | `Ctrl+Alt+Shift+T` / `Cmd+Alt+Shift+T` | 依預設位置（側邊欄或寬螢幕分頁）開啟面板並觸發智慧識別 |
| **Inline Toolkit: 於寬螢幕編輯區開啟** | `inlineToolkit.openWidePanel` | — | 於編輯區開啟或聚焦雙欄寬螢幕面板 |
| **Inline Toolkit: 插入目前時間戳** | `inlineToolkit.insertTimestamp` | — | 於游標處插入目前 Unix 時間戳（依 `time.defaultUnit` 輸出 `s` 或 `ms`） |
| **Inline Toolkit: 插入 UUID** | `inlineToolkit.insertUuid` | — | 依預設格式插入 UUID v7 或 v4；支援多游標每游標產生獨立值 |
| **Inline Toolkit: 插入強密碼** | `inlineToolkit.insertPassword` | — | 使用 CSPRNG 產生並直接插入強密碼（支援多游標） |
| **Inline Toolkit: 格式化 / 壓縮 / 排序 JSON** | `inlineToolkit.json.prettify` / `inlineToolkit.json.minify` / `inlineToolkit.json.sortByKey` | — | 格式化、壓縮或遞迴依 Key 排序 JSON（選取優先，無效自動回退全文） |
| **Inline Toolkit: 跳脫 / 去跳脫 / Unicode 轉換** | `inlineToolkit.json.escape` / `inlineToolkit.json.unescape` / `inlineToolkit.json.toUnicode` / `inlineToolkit.json.fromUnicode` | — | 跳脫/去跳脫 JSON 字串，或單行互轉 `\uXXXX` Unicode 跳脫（選取優先自動回退） |
| **Inline Toolkit: 驗證 JSON / 在 JSON 面板開啟** | `inlineToolkit.json.validate` / `inlineToolkit.json.openInPanel` | — | 驗證選取或全文 JSON，或一鍵送入 JSON 互動面板 |

### 3. 面板內建工具

![多游標 UUID 批次插入、離線 QR 碼與寬螢幕大窗示範](./media/demos/tools-showcase.gif)

#### 時間戳轉換與時間差/加減（`timestamp`、`time-diff`、`time-calc`）

![時間差（A ↔ B）與時間加減（± 偏移）](./media/demos/time-diff-calc.png)
- **時間戳 → 時間 & 即時 Unix 時鐘**：自動識別或手動指定 `s`（10 位）/ `ms`（13 位）/ `μs`（16 位）/ `ns`（19 位），使用 `BigInt` 保留微秒/奈秒亞毫秒精度；支援系統本地 + `★` 收藏 + 熱門 + 完整 IANA 目標時區選擇與夏令時間（DST）標示，輸出自訂格式、帶偏移 ISO 8601、UTC ISO 8601 與多語言相對時間/星期，並內建即時 Unix 時間戳卡片（`s`/`ms` 切換、**暫停/繼續**、一鍵 **複製**/**插入**）。
- **時間 → 時間戳**：支援文字輸入（`YYYY-MM-DD HH:mm:ss(.SSS)`）；來源時區下拉選單完整顯示 `UTC±` 時差，基於 `Intl.DateTimeFormat.formatToParts` 迭代反算精確 UTC 時刻（正確處理夏令時間切換），輸出秒/毫秒/微秒/奈秒及 UTC/目標時區 ISO 8601。
- **差值 / 加減（`time-diff`、`time-calc`）**：支援精確日曆拆解的 **時間差（A ↔ B）**（年/月/日/時/分/秒、總計各單位、工作日/週末天數統計與 ISO 8601 持續時間）以及 **時間加減（± 偏移）**（內建 `+15m`/`+1h`/`+24h`/`+7d`/`+30d`/`+1y` 快捷 TTL 預設與 8 單位複合偏移）。

#### 時區轉換（`timezone`）
- 基於原生 `Intl.supportedValuesOf('timeZone')` 涵蓋完整 IANA 時區資料庫，支援任意基準時間跨時區即時對比。
- **9 國語言檢索**：支援依 IANA ID、時區縮寫（`EST`、`JST`、`KST`、`IST` 等）及 9 國語言城市名（如 `紐約`、`New York`、`Nueva York`、`ニューヨーク`、`뉴욕`、`Londres`、`Nova York`、`Нью-Йорк`）搜尋加入對比卡片。
- **`★` 星標聯動**：點亮/取消收藏時區將即時同步寫入 `inlineToolkit.time.favoriteTimezones`，聯動更新內建設定頁、時間戳時區下拉選單與程式碼 Hover 浮窗。

#### UUID 產生/解析（`uuid`）
- **批次產生**：支援隨機 **UUID v4（預設）** 與 RFC 9562 單調遞增 **UUID v7**，一次產生 `1–100` 筆；支援大小寫、連字號開關、引號包裹（無 / 單引號 / 雙引號），以及單筆或全部 **插入** / **複製**。
- **解析與驗證**：支援標準帶連字號及 32 位無連字號 UUID 驗證，識別版本號與變體，並自動反解 UUID v7 內嵌的毫秒時間戳與對應時間。

#### 密碼產生（`password`）
- **密碼學安全隨機源**：採用 `crypto.getRandomValues` / `node:crypto` 搭配無偏拒絕採樣（Rejection Sampling），絕不使用 `Math.random()`。
- **自由長度與多候選**：支援手動輸入 `1–4096` 位長度並與快捷滑桿（`4–128`）雙向聯動；支援同時產生 `1 / 5 / 10 / 20` 組候選密碼，候選清單上方提供 **全部重新整理** 與 **複製全部**，每組支援獨立 **插入** / **複製**。
- **字元集與熵值評估**：支援大寫、小寫、數字、自訂特殊符號集、排除易混淆字元（`0, O, 1, l, I`），即時計算資訊熵（bits）與強度進度條。

#### QR 碼產生與讀取（`qrcode`）
- **本地離線產生**：內建 ISO/IEC 18004 QR 碼編碼器（支援 `L / M / Q / H` 容錯、`128–1024 px`、邊距與配色及即時 WCAG 對比度檢查），支援 **讀取編輯器選取區**、Wi-Fi 範本建構器（含 **WPA3 / SAE**），並可 **儲存/複製 PNG、SVG、Data URL、Unicode 字元畫**。
- **本地離線讀取（`jsqr`）**：支援直接貼上截圖（`Ctrl/Cmd+V`）、拖放圖片、檔案選取與 Data URL 解析，提供反色前處理開關、定位框高亮與智慧內容分類（URL、Wi-Fi、UUID、時間戳、JSON、Email）。

#### JSON 工具與語意 Diff（`json`、`json-diff`）

![JSON 工具：編輯器右鍵自動回退與寬螢幕全高面板](./media/demos/json-toolkit.gif)
- **雙入口體驗**：支援在編輯器中透過右鍵子選單（`Inline Toolkit: JSON`）與命令選擇區原地執行（**選取範圍優先，無效時自動回退整份文件**），也支援側邊欄 / 寬螢幕雙欄全高面板互動處理。
- **8 項離線操作**：格式化、壓縮、遞迴依 Key 排序、驗證（含行列定位與結構統計）、跳脫、去跳脫、單行 **JSON → Unicode** / **Unicode → JSON**，並提供 16 位以上大整數精度警示與 QR 碼 JSON 一鍵開啟。
- **JSON 語意 Diff（`json-diff`）**：離線比對兩份 JSON（A vs B），支援 **忽略鍵順序**、**忽略陣列順序**、**寬鬆型別比較** 與 **忽略路徑（支援萬用字元）**；提供 **語意樹檢視** 與 **規範化行對比檢視**，支援依差異類型篩選並一鍵匯出 **RFC 6902 JSON Patch**。

![JSON 語意 Diff：語意樹/行對比、忽略路徑與 RFC 6902 補丁匯出](./media/demos/json-diff.png)

#### Base64 編解碼（`base64`）
- 支援 UTF-8 安全編解碼、**URL-Safe（`-_`）**、**省略 `=` 填充**、**逐行模式**、`⇅` 雙向互換、位元組計數及一鍵複製 `Data URL`。

#### URL 解析/建構與編解碼（`url-parse`、`url-enc`）

![URL 解析建構與互動式 Query 參數表](./media/demos/url-toolkit.png)
- **URL 解析與建構**：支援協定、主機、埠號、路徑與錨點即時雙向編輯，內建互動式 **Query 參數表**（支援 A→Z 排序、JSON 匯入/匯出、Flag 旗標參數、巢狀 URL 下鑽解析、SPA Hash 路由參數解析，並於草稿保存時自動遮蔽 URL 帳密）。
- **URL 編解碼**：支援 **`encodeURIComponent`** 與 **`encodeURI`** 模式切換、**RFC 3986** 嚴格編碼、表單 `+` 空格處理、**多層遞迴解碼**、`⇅` 雙向互換，以及支援 **A→Z 排序**、單值複製與 **複製 JSON** 的 Query 參數預覽。

#### JWT 解析與簽發（`jwt`）

![JWT 離線解析、三段色彩標示與本地 HS256 驗簽](./media/demos/jwt-inspector.png)
- **本地離線解析與驗簽**：自動移除 `Bearer ` 前綴，提供三段色彩標示與安全/聲明警示（`alg: none`、缺少 `exp`、`exp`/`iat`/`nbf` 誤傳毫秒時間戳提示），標準聲明（`exp`、`iat`、`nbf`、`jti`、`sub`）可一鍵跳轉至時間戳 / UUID / JSON 面板；本地支援 **HS256 / HS384 / HS512** 驗簽與 Base64 金鑰，金鑰與原始 Token 僅存於記憶體、不寫入磁碟。
- **簽發與建構模式**：離線編輯 Header / Payload 並透過快捷過期預設（`+15m`、`+1h`、`+24h`、`+7d`）簽發 HS256 / HS384 / HS512 權杖。

#### Crontab 解析與排程推演（`crontab`）

![Crontab 5/6 欄解析、自然語意說明與收藏時區觸發時刻](./media/demos/crontab-parser.png)
- **5 欄 / 6 欄與巨集**：支援標準 5 欄（Linux / K8s）、含秒 6 欄（Spring / Quartz）及 `@daily` / `@hourly` / `@weekly` 巨集，提供欄位輸入框雙向同步與常用預設範本。
- **多語言語意與 DST 精準推演**：提供 9 國語言自然語意說明，精確跨越夏令時間（DST）計算任意 IANA 時區下未來 `5 / 10 / 20` 次觸發時刻，並可與 `★` 收藏時區同步對照。

#### Unicode 編解碼（`unicode`）
- 支援 `\uXXXX`、ES6 `\u{XXXX}`、`U+XXXX`、HTML `&#xXXXX;` / `&#DDDD;` 互轉，提供僅編碼非 ASCII、大寫十六進位、`⇅` 雙向互換及 **碼位與 UTF-8 十六進位檢視表**。

#### 雜湊與 HMAC（`md5`、`sha`）
- 本地計算 **MD5**（32 位 / 16 位）與整合 **SHA** 面板（**SHA-1 / SHA-256 / SHA-512**），支援 **Hex / Base64** 輸出、大小寫切換、可選 **HMAC** 金鑰及 **雜湊值即時比對**。

#### 進位轉換與位元運算（`radix`）

![進位轉換與位元運算：BigInt 2–62 進位、chmod 權限、位元組序與互動式 Bit 網格](./media/demos/radix-bitwise.png)
- **BigInt 任意精度進位轉換**：支援 **2–62 進位**（二進位 / 八進位 / 十進位 / 十六進位 / 自訂進位）無損互轉，支援分組分隔、大小寫與前綴開關，並內建 Unix **`chmod`** 八進位/符號權限解析（含 SUID/SGID/Sticky）。
- **定寬整數與位元運算**：支援 **Int / UInt 8 / 16 / 32 / 64 位元** 補數檢視、**大端 / 小端（Big / Little Endian）** 位元組序、互動式 **Bit 網格** 逐位翻轉，以及 9 種位元運算（`AND`、`OR`、`XOR`、`NOT`、`<<`、`>>`、`>>>`、`ROL`、`ROR`）。

#### 全域搜尋、智慧識別與內建設定
- **全域雙語檢索**：頂部搜尋框同時依目前介面語言與英文檢索全部工具與設定項目，點擊設定項目自動跳轉並高亮定位。
- **智慧識別（Smart Detect）**：開啟面板時依設定偵測編輯器選取區或剪貼簿中的時間戳、UUID、JWT 或 Crontab 運算式，支援頂部提示條或自動切換填入。
- **內建設定頁**：與 VS Code `settings.json` 即時雙向同步，支援 JSON 預覽、直達 `settings.json` 與一鍵重設預設值。

---

## 設定項目一覽

所有設定皆位於 `inlineToolkit.*` 命名空間下，可於內建設定頁或 VS Code 原生設定 / `settings.json` 中編輯：

| 設定項目 | 型別 | 預設值 | 說明 |
| :--- | :--- | :--- | :--- |
| `inlineToolkit.ui.language` | `string` | `"auto"` | 介面與懸停浮窗顯示語言（`auto`、`en`、`zh-cn`、`zh-tw`、`es`、`ja`、`ko`、`fr`、`pt-br`、`uk`） |
| `inlineToolkit.ui.showCopyToast` | `boolean` | `true` | 複製或插入後是否顯示右下角通知 |
| `inlineToolkit.panel.defaultLocation` | `string` | `"sidebar"` | 透過快捷鍵或命令開啟面板的預設位置（`sidebar` 側邊欄 / `editor` 寬螢幕分頁） |
| `inlineToolkit.smartDetect.mode` | `string` | `"banner"` | 偵測到時間戳/UUID/JWT/Crontab 時的處理模式（`banner` / `auto` / `off`） |
| `inlineToolkit.smartDetect.readClipboard` | `boolean` | `true` | 開啟面板時是否允許讀取系統剪貼簿進行智慧識別 |
| `inlineToolkit.hover.enabled` | `boolean` | `true` | 程式碼懸停透視總開關 |
| `inlineToolkit.hover.detectTimestamp` | `boolean` | `true` | 懸停時識別 10/13/16/19 位時間戳 |
| `inlineToolkit.hover.detectUuidV7` | `boolean` | `true` | 懸停時識別 UUID v7 並反解內嵌建立時間 |
| `inlineToolkit.hover.detectJwt` | `boolean` | `true` | 懸停時識別 JWT 權杖並預覽聲明與過期時間 |
| `inlineToolkit.hover.detectCrontab` | `boolean` | `true` | 懸停時識別 Crontab 運算式並預覽排程與後續觸發時間 |
| `inlineToolkit.hover.timestampYearRange` | `integer[]` | `[2000, 2100]` | 時間戳懸停識別的有效 UTC 年份區間 `[最小年份, 最大年份]` |
| `inlineToolkit.hover.excludeLanguages` | `string[]` | `["markdown", "plaintext"]` | 排除程式碼懸停透視的檔案語言 ID 清單 |
| `inlineToolkit.time.favoriteTimezones` | `string[]` | `["UTC", "America/New_York", "Asia/Tokyo"]` | 收藏的常用 IANA 時區（同步顯示於面板與懸停浮窗） |
| `inlineToolkit.time.defaultFormat` | `string` | `"YYYY-MM-DD HH:mm:ss"` | 預設日期時間格式範本（支援 `YYYY`、`MM`、`DD`、`HH`、`mm`、`ss`、`SSS`） |
| `inlineToolkit.time.defaultUnit` | `string` | `"ms"` | 快捷插入時間戳與即時時鐘的預設單位（`s` 或 `ms`） |
| `inlineToolkit.uuid.defaultVersion` | `string` | `"v4"` | 快捷插入 UUID 的預設版本（`v4` 或 `v7`） |
| `inlineToolkit.uuid.uppercase` | `boolean` | `false` | 快捷插入 UUID 時使用大寫字母 |
| `inlineToolkit.uuid.hyphens` | `boolean` | `true` | 快捷插入 UUID 時包含連字號 |
| `inlineToolkit.uuid.quote` | `string` | `"none"` | 快捷插入 UUID 時的引號包裹方式（`none` / `single` / `double`） |
| `inlineToolkit.uuid.multiCursorUnique` | `boolean` | `true` | 多游標插入時是否為每個游標產生互不相同的 UUID |
| `inlineToolkit.password.defaultLength` | `integer` | `20` | 預設產生的密碼長度（`1–4096`） |
| `inlineToolkit.password.defaultCandidateCount` | `integer` | `5` | 面板預設同時產生的候選密碼數量（`1`、`5`、`10`、`20`） |
| `inlineToolkit.password.excludeAmbiguous` | `boolean` | `true` | 預設排除易混淆字元（`0, O, 1, l, I`） |
| `inlineToolkit.password.symbols` | `string` | `"!@#$%^&*-_=+"` | 密碼產生使用的自訂特殊符號集 |

---

## 路線圖規劃

面板「全部工具目錄」預規劃 **8 大分類共 38 項工具**（**v0.6.0 已上線 21 項**）：

- **時間**：時間戳轉換 *（已上線）*、時區轉換 *（已上線）*、時間差 *（已上線）*、時間計算 *（已上線）*、時間資訊
- **產生器**：UUID 產生/解析 *（已上線）*、密碼產生 *（已上線）*、隨機字串、條碼、QR 碼產生 *（已上線）*、讀取 QR 碼 *（已上線）*
- **編碼解碼**：JSON 工具 *（已上線）*、JSON 語意 Diff *（已上線）*、Base64 *（已上線）*、URL 編解碼 *（已上線）*、JWT 解析 *（已上線）*、Unicode *（已上線）*、HTML 實體、ASCII
- **雜湊**：MD5 *（已上線）*、SHA1 *（已上線）*、SHA256 *（已上線）*、SHA512 *（已上線）*
- **加解密**：AES、DES、3DES、RC4、Rabbit
- **URL**：URL 解析 *（已上線）*
- **數學**：進位與位元運算 *（已上線）*、三角函數、排列組合、亂數、質數
- **其他**：Crontab *（已上線）*、單位轉換、序列化、匯率查詢 *（未來涉及聯網的功能預設關閉，需使用者明確啟用）*

---

## 安裝方式

### 從擴充功能市集安裝（VS Code Marketplace / Open VSX）
在擴充功能檢視（`Ctrl+Shift+X` / `Cmd+Shift+X`）中搜尋 **`Inline Toolkit`** 並點擊安裝。

### 從本地 `.vsix` 安裝
1. 開啟命令選擇區（`Ctrl+Shift+P` / `Cmd+Shift+P`）。
2. 執行 **`Extensions: Install from VSIX...`**，選擇本地打包產生的 `inline-toolkit-0.6.0.vsix`。

---

## 本地開發與建置

環境需求：**Node.js 20+** 與 **pnpm**。

```bash
# 安裝工作區相依套件（包含 Extension Host 與 webview-ui）
pnpm install

# 建置擴充功能後端（esbuild）與前端 Webview（Vite + Svelte 5 + Tailwind v4）
pnpm run build

# 執行單元測試與一致性測試（Vitest）
pnpm test

# 執行 TypeScript 與 Svelte 5 型別檢查
pnpm run typecheck

# 打包產生 .vsix 安裝檔
pnpm run package
```

建置完成後，可於專案根目錄執行 `code --extensionDevelopmentPath=.` 啟動擴充功能開發宿主視窗，或安裝打包產生的 `.vsix` 進行實機測試。

---

## 隱私說明

- **零網路請求**：本擴充功能不發起任何外部 HTTP / WebSocket 請求，所有程式碼、樣式與多語言資源皆本地打包。
- **剪貼簿存取**：僅在開啟面板且 `inlineToolkit.smartDetect.readClipboard` 開啟時讀取系統剪貼簿用於智慧識別（可隨時於設定中關閉）。
- **敏感狀態僅留存記憶體**：HMAC 金鑰與 JWT 驗簽/簽發金鑰嚴格保留於 Webview 記憶體；作用中 JWT 權杖、URL 帳密及大型草稿（`>32 KB`）僅暫存於同會話 Extension Host 記憶體，絕不寫入磁碟（`globalState` / `webview.setState`）。

---

## 授權條款

[MIT](./LICENSE)
