# Inline Toolkit

[English](./README.md) | 简体中文 | [繁體中文](./README.zh-TW.md) | [Español](./README.es.md) | [日本語](./README.ja.md) | [한국어](./README.ko.md) | [Français](./README.fr.md) | [Português (Brasil)](./README.pt-BR.md) | [Українська](./README.uk.md)

**100% 本地离线、极速轻量的 VS Code 多功能内联工具箱（DevTools & 效率工具）**，主打编辑器原生内联代码悬停透视（Hover）、多光标批量插入以及侧边栏 / 宽屏双模面板。

支持 **VS Code（`>= 1.85.0`）** 以及 **Open VSX** 生态编辑器（**Cursor**、**Windsurf**、**VSCodium**）。

---

![Inline Toolkit 界面总览](./media/demos/overview.png)

## 核心特色

- **100% 离线与隐私安全** — 零网络请求、零遥测上报、严格 Webview CSP（`default-src 'none'`），全部计算均在本地完成。
- **编辑器原生内联体验** — 鼠标悬停在代码中的时间戳或 UUID v7 上即可直接预览、复制、就地替换为 ISO 8601 或在面板中展开；支持多光标一键批量插入。
- **侧边栏 / 宽屏双模面板** — 针对窄侧边栏（`280px–360px`）深度优化，底部一键展开为编辑区双列宽屏 Tab，原生继承浅色 / 深色 / 高对比度主题。
- **极速轻量与按需分包** — Extension Host 由 `esbuild` 单文件打包，Webview 基于 Svelte 5 Runes + Tailwind CSS v4 构建，各工具页与多语言包均动态 `import()` 独立分包。
- **内置 9 国语言** — English (`en`)、简体中文 (`zh-cn`)、繁體中文 (`zh-tw`)、Español (`es`)、日本語 (`ja`)、한국어 (`ko`)、Français (`fr`)、Português (Brasil) (`pt-br`)、Українська (`uk`)。

---

## 功能清单（v0.4.0）

### 1. 代码悬停透视（Inline Hover）

![代码悬停预览与一键替换 ISO 8601](./media/demos/hover-preview.gif)
- **时间戳识别（`10 / 13 / 16 / 19` 位）**：悬停在秒 / 毫秒 / 微秒 / 纳秒时间戳上（按 `inlineToolkit.hover.timestampYearRange` 默认 `[2000, 2100]` 过滤，避免手机号/订单号误判），直接展示：
  - 本地格式化时间（遵循 `inlineToolkit.time.defaultFormat`）
  - UTC ISO 8601 时间
  - 全部星标收藏时区时间
  - 快捷操作：**复制本地时间**、**替换为 ISO**（自动识别是否已有引号，并在写入前校验文档内容未变更）、**在面板打开**
- **UUID v7 识别**：悬停在 RFC 9562 UUID v7 字符串上，自动反解内嵌创建时间（本地时间、UTC ISO 8601、毫秒时间戳），支持一键 **在面板解析**。

### 2. 快捷命令与多光标插入
| 命令名称 | 命令 ID | 默认快捷键 | 说明 |
| :--- | :--- | :--- | :--- |
| **Inline Toolkit: 打开工具面板** | `inlineToolkit.openPanel` | `Ctrl+Alt+Shift+T` / `Cmd+Alt+Shift+T` | 按默认位置（侧边栏或宽屏 Tab）打开面板并触发智能识别 |
| **Inline Toolkit: 在宽屏大窗打开** | `inlineToolkit.openWidePanel` | — | 在编辑区打开或聚焦双列宽屏面板 |
| **Inline Toolkit: 插入当前时间戳** | `inlineToolkit.insertTimestamp` | — | 在光标处插入当前 Unix 时间戳（按 `time.defaultUnit` 输出 `s` 或 `ms`） |
| **Inline Toolkit: 插入 UUID** | `inlineToolkit.insertUuid` | — | 按默认格式插入 UUID v7 或 v4；支持多光标每光标生成独立值 |
| **Inline Toolkit: 插入强随机密码** | `inlineToolkit.insertPassword` | — | 使用 CSPRNG 生成并直接插入强密码（支持多光标） |
| **Inline Toolkit: 格式化 / 压缩 / 排序 JSON** | `inlineToolkit.json.prettify` / `inlineToolkit.json.minify` / `inlineToolkit.json.sortByKey` | — | 格式化、压缩或递归按 Key 排序 JSON（选区优先，选区非法自动回退全文） |
| **Inline Toolkit: 转义 / 去转义 / Unicode 转换** | `inlineToolkit.json.escape` / `inlineToolkit.json.unescape` / `inlineToolkit.json.toUnicode` / `inlineToolkit.json.fromUnicode` | — | 转义/去转义 JSON 字符串，或单行互转 `\uXXXX` Unicode 转义（选区优先自动回退） |
| **Inline Toolkit: 校验 JSON / 在 JSON 面板打开** | `inlineToolkit.json.validate` / `inlineToolkit.json.openInPanel` | — | 校验选区或全文 JSON，或一键送入 JSON 交互面板 |

### 3. 面板内置工具

![多光标 UUID 批量插入、离线二维码与宽屏大窗演示](./media/demos/tools-showcase.gif)

#### 时间戳转换（`timestamp`）
- **实时 Unix 时间戳卡片**：支持 `s`（秒）/ `ms`（毫秒）实时切换，支持 **暂停 / 继续**（暂停冻结当前时刻，切换 `s`/`ms` 无损对应同一时刻），一键 **复制** 与 **插入**。
- **时间戳 → 时间**：自动识别或手动指定 `s`（10 位）/ `ms`（13 位）/ `μs`（16 位）/ `ns`（19 位），使用 `BigInt` 保留微秒/纳秒亚毫秒精度；支持系统本地 + `★` 收藏 + 热门 + 完整 IANA 目标时区选择与夏令时（DST）标识，输出自定义格式、带偏移 ISO 8601、UTC ISO 8601 以及基于 `Intl.RelativeTimeFormat` 的多语言相对时间与星期。
- **时间 → 时间戳**：支持文本输入（`YYYY-MM-DD HH:mm:ss(.SSS)`）；源时区下拉列表完整显示 `UTC±` 时差，基于 `Intl.DateTimeFormat.formatToParts` 迭代反算精确 UTC 时刻（正确处理夏令时切换），输出秒/毫秒/微秒/纳秒及 UTC/目标时区 ISO 8601。
- **`⇅` 一键互换**：自动切换转换方向并携带当前转换结果和所选时区。

#### 时区对比（`timezone`）
- 基于原生 `Intl.supportedValuesOf('timeZone')` 覆盖完整 IANA 时区库，支持任意基准时间跨时区实时对比。
- **9 国语言检索**：支持按 IANA ID、时区缩写（`EST`、`JST`、`KST`、`IST` 等）及 9 国语言城市名（如 `纽约`、`New York`、`Nueva York`、`ニューヨーク`、`뉴욕`、`Londres`、`Nova York`、`Нью-Йорк`）搜索添加对比卡片。
- **`★` 星标联动**：点亮/取消收藏时区会实时同步写入 `inlineToolkit.time.favoriteTimezones`，联动更新内置设置页、时间戳时区下拉框和代码 Hover 浮窗。

#### UUID 生成与解析（`uuid`）
- **批量生成**：支持随机 **UUID v4（默认）** 与 RFC 9562 单调递增 **UUID v7**，一次生成 `1–100` 条；支持大小写、连字符开关、引号包裹（无 / 单引号 / 双引号），以及单条或全部 **插入** / **复制**。
- **解析与校验**：支持标准带连字符及 32 位无连字符 UUID 校验，识别版本号与变体，并自动反解 UUID v7 内嵌的毫秒时间戳与对应时间。

#### 密码生成（`password`）
- **密码学安全随机源**：使用 `crypto.getRandomValues` / `node:crypto` 配合无偏拒绝采样（Rejection Sampling），严禁 `Math.random()`。
- **自由长度与多候选**：支持手动输入 `1–4096` 位长度并与快捷滑块（`4–128`）双向联动；支持 `1 / 5 / 10 / 20` 个候选密码同时生成，候选列表上方提供 **全部刷新** 与 **复制全部**，每条支持独立 **插入** / **复制**。
- **字符集与熵值评估**：支持大小写、数字、自定义特殊符号池、排除易混淆字符（`0, O, 1, l, I`），实时计算信息熵（bits）与强度进度条。

#### 二维码生成与识别（`qrcode`）
- **本地离线生成**：内置 ISO/IEC 18004 二维码编码器（支持 `L / M / Q / H` 容错、`128–1024 px`、静区边距、自定义颜色及实时 WCAG 对比度检测），支持 **读取编辑器选区**、Wi-Fi 模板构建器，以及 **保存/复制 PNG、SVG、Data URL、Unicode 字符画**。
- **本地离线识别（`jsqr`）**：支持直接粘贴截图（`Ctrl/Cmd+V`）、拖拽图片、本地选择图片与 Data URL 解析；提供深色反色预处理开关、定位框高亮以及智能内容分类（URL、Wi-Fi、UUID、时间戳、JSON、邮箱）和快捷联动操作。

#### JSON 工具（`json`）

![JSON 工具：编辑器右键自动回退与宽屏全高面板](./media/demos/json-toolkit.gif)
- **双入口体验**：支持在编辑器中通过右键子菜单（`Inline Toolkit: JSON`）与命令面板原地执行（**选区优先，选区非法自动回退整篇文档**），也支持侧边栏 / 宽屏双列全高面板交互处理。
- **8 项离线操作**：格式化、压缩、递归按 Key 排序、校验（含行列报错定位与结构统计）、转义、去转义（支持裸转义对象/数组）、单行 **JSON → Unicode** / **Unicode → JSON**，并支持 16 位以上大整数精度风险提示及二维码 JSON 一键跳转。

#### Base64 编解码（`base64`）
- 支持 UTF-8 安全编解码、**URL-Safe（`-_`）**、**省略 `=` 填充**、**逐行处理**、`⇅` 双向互换、字节数统计以及一键复制 `Data URL`。

#### URL 编解码（`url-enc`）
- 支持 **`encodeURIComponent`** 与 **`encodeURI`** 模式切换、表单风格 `+` 空格转换、`⇅` 双向互换以及 **Query 参数解析预览**（支持单值快捷复制）。

#### Unicode 编解码（`unicode`）
- 支持 `\uXXXX`、ES6 `\u{XXXX}`、`U+XXXX`、HTML `&#xXXXX;` / `&#DDDD;` 互转，提供仅编码非 ASCII、大写十六进制开关、`⇅` 双向互换以及 **码点与 UTF-8 十六进制速览表**。

#### 哈希与 HMAC（`md5`、`sha`）
- 本地计算 **MD5**（32 位 / 16 位）与统一 **SHA** 面板（**SHA-1 / SHA-256 / SHA-512**），支持 **Hex / Base64** 输出、大小写切换、可选 **HMAC** 密钥以及 **哈希值实时比对校验**。

#### 全局搜索、智能识别与内置设置
- **全局双语检索**：顶部搜索框同时按当前界面语言和英文检索全部工具与设置项，点击设置项自动跳转并高亮定位。
- **智能识别（Smart Detect）**：打开面板时按配置检测编辑器选区或剪贴板中的时间戳/UUID，支持顶部提示条或自动切换填入。
- **内置设置页**：与 VS Code `settings.json` 实时双向同步，支持 JSON 预览、直达 `settings.json` 与一键重置默认。

---

## 配置项一览

所有配置项均位于 `inlineToolkit.*` 下，可在内置设置页或 VS Code 原生设置 / `settings.json` 中编辑：

| 配置项 | 类型 | 默认值 | 说明 |
| :--- | :--- | :--- | :--- |
| `inlineToolkit.ui.language` | `string` | `"auto"` | 界面与 Hover 语言（`auto`、`en`、`zh-cn`、`zh-tw`、`es`、`ja`、`ko`、`fr`、`pt-br`、`uk`） |
| `inlineToolkit.ui.showCopyToast` | `boolean` | `true` | 复制或插入后是否显示通知提示 |
| `inlineToolkit.panel.defaultLocation` | `string` | `"sidebar"` | 快捷键/命令默认打开位置（`sidebar` 侧边栏 / `editor` 宽屏 Tab） |
| `inlineToolkit.smartDetect.mode` | `string` | `"banner"` | 检测到选区/剪贴板内容时的行为（`banner` 提示条 / `auto` 自动填入 / `off` 关闭） |
| `inlineToolkit.smartDetect.readClipboard` | `boolean` | `true` | 打开面板时是否允许读取系统剪贴板用于智能识别 |
| `inlineToolkit.hover.enabled` | `boolean` | `true` | 代码悬停透视总开关 |
| `inlineToolkit.hover.detectTimestamp` | `boolean` | `true` | 悬停识别 10/13/16/19 位时间戳 |
| `inlineToolkit.hover.detectUuidV7` | `boolean` | `true` | 悬停识别 UUID v7 并显示内嵌时间 |
| `inlineToolkit.hover.timestampYearRange` | `integer[]` | `[2000, 2100]` | 时间戳悬停有效 UTC 年份区间 `[minYear, maxYear]`（防误判） |
| `inlineToolkit.hover.excludeLanguages` | `string[]` | `["markdown", "plaintext"]` | 排除代码悬停透视的文件语言 ID 列表 |
| `inlineToolkit.time.favoriteTimezones` | `string[]` | `["UTC", "America/New_York", "Asia/Tokyo"]` | 星标收藏的 IANA 时区（联动面板与代码 Hover） |
| `inlineToolkit.time.defaultFormat` | `string` | `"YYYY-MM-DD HH:mm:ss"` | 默认日期时间格式模板（支持 `YYYY`、`MM`、`DD`、`HH`、`mm`、`ss`、`SSS`） |
| `inlineToolkit.time.defaultUnit` | `string` | `"ms"` | 快捷插入时间戳与实时卡片默认单位（`s` 或 `ms`） |
| `inlineToolkit.uuid.defaultVersion` | `string` | `"v4"` | 快捷插入 UUID 默认版本（`v4` 或 `v7`） |
| `inlineToolkit.uuid.uppercase` | `boolean` | `false` | 快捷插入 UUID 是否转为大写 |
| `inlineToolkit.uuid.hyphens` | `boolean` | `true` | 快捷插入 UUID 是否包含连字符 |
| `inlineToolkit.uuid.quote` | `string` | `"none"` | 快捷插入 UUID 引号包裹样式（`none` / `single` / `double`） |
| `inlineToolkit.uuid.multiCursorUnique` | `boolean` | `true` | 多光标插入时是否为每个光标生成独立 UUID |
| `inlineToolkit.password.defaultLength` | `integer` | `20` | 默认密码长度（`1–4096`） |
| `inlineToolkit.password.defaultCandidateCount` | `integer` | `5` | 面板默认候选密码数量（`1`、`5`、`10`、`20`） |
| `inlineToolkit.password.excludeAmbiguous` | `boolean` | `true` | 默认排除易混淆字符（`0, O, 1, l, I`） |
| `inlineToolkit.password.symbols` | `string` | `"!@#$%^&*-_=+"` | 密码生成的自定义特殊符号池 |

---

## 路线图规划

面板「全部工具目录」预规划 **8 大分类共 36 项工具**（**v0.4.0 已上线 14 项**）：

- **时间**：时间戳转换 *（已上线）*、时区对比 *（已上线）*、时间信息、时间差、时间计算
- **生成器**：UUID 生成/解析 *（已上线）*、强密码生成 *（已上线）*、随机字符串、条形码、二维码生成 *（已上线）*、二维码识别 *（已上线）*
- **编码解码**：JSON 工具 *（已上线）*、Base64 *（已上线）*、URL 编解码 *（已上线）*、Unicode *（已上线）*、HTML 实体、ASCII
- **哈希**：MD5 *（已上线）*、SHA1 *（已上线）*、SHA256 *（已上线）*、SHA512 *（已上线）*
- **加解密**：AES、DES、3DES、RC4、Rabbit
- **URL**：URL 解析
- **数学**：进制转换、三角函数、排列组合、随机数、质数检测
- **其他**：Crontab、单位换算、序列化、汇率查询 *（未来涉及联网的功能将默认关闭，需用户显式开启）*

---

## 安装方式

### 从插件商店安装（VS Code Marketplace / Open VSX）
在扩展面板（`Ctrl+Shift+X` / `Cmd+Shift+X`）中搜索 **`Inline Toolkit`** 并点击安装。

### 从本地 `.vsix` 安装
1. 打开命令面板（`Ctrl+Shift+P` / `Cmd+Shift+P`）。
2. 执行 **`Extensions: Install from VSIX...`**，选择本地打包生成的 `inline-toolkit-0.4.0.vsix`。

---

## 本地开发与构建

环境要求：**Node.js 20+** 与 **pnpm**。

```bash
# 安装工作区依赖（包含 Extension Host 与 webview-ui）
pnpm install

# 构建插件后端（esbuild）与前端 Webview（Vite + Svelte 5 + Tailwind v4）
pnpm run build

# 运行单元测试与一致性测试（Vitest）
pnpm test

# 运行 TypeScript 与 Svelte 5 类型检查
pnpm run typecheck

# 打包生成 .vsix 安装包
pnpm run package
```

构建完成后，可在项目根目录运行 `code --extensionDevelopmentPath=.` 启动扩展开发宿主窗口，或安装打包生成的 `.vsix` 进行实机测试。

---

## 隐私说明

- **零网络请求**：插件不发起任何外部 HTTP / WebSocket 请求，所有代码、样式与多语言资源全部本地打包。
- **剪贴板读取**：仅在打开面板且 `inlineToolkit.smartDetect.readClipboard` 开启时读取剪贴板用于智能识别（可随时在设置中关闭）。

---

## 开源协议

[MIT](./LICENSE)
