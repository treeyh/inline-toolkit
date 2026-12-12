# Inline Toolkit

[English](./README.md) | [简体中文](./README.zh-CN.md) | [繁體中文](./README.zh-TW.md) | [Español](./README.es.md) | [日本語](./README.ja.md) | [한국어](./README.ko.md) | [Français](./README.fr.md) | [Português (Brasil)](./README.pt-BR.md) | Українська

**100% офлайн і надлегкий набір інструментів розробника для VS Code (DevTools та щоденні утиліти)** із підказками при наведенні прямо в коді (Hover), мультикурсорною вставкою та подвійною панеллю: бічна панель / широка вкладка редактора.

Створено для **VS Code (`>= 1.85.0`)** і сумісно з редакторами **Open VSX** (**Cursor**, **Windsurf**, **VSCodium**).

---

![Огляд Inline Toolkit](./media/demos/overview.png)

## Чому Inline Toolkit?

- **100% офлайн і приватність** — Жодних мережевих запитів, жодної телеметрії, сувора CSP у Webview (`default-src 'none'`). Усі обчислення виконуються локально.
- **Нативна робота в редакторі** — Наводьте курсор на мітки часу, UUID v7, JWT-токени чи вирази Crontab прямо в коді для перегляду, копіювання, заміни на ISO 8601 або відкриття в панелі; вставляйте значення в кілька курсорів однією командою.
- **Бічна панель і широка вкладка** — Зручно у вузькій бічній панелі (`280px–360px`), розгортається в один клік у двоколонкову широку вкладку з автоматичним успадкуванням світлої / темної / контрастної теми.
- **Надлегкість і швидкість** — Однофайловий Extension Host (`esbuild`) + Webview на Svelte 5 Runes із відкладеним завантаженням інструментів і мовних пакетів.
- **9 вбудованих мов** — English (`en`), 简体中文 (`zh-cn`), 繁體中文 (`zh-tw`), Español (`es`), 日本語 (`ja`), 한국어 (`ko`), Français (`fr`), Português (Brasil) (`pt-br`) та Українська (`uk`).

---

## Можливості (v0.5.0)

### 1. Підказки при наведенні в коді (Inline Hover)

![Підказка при наведенні та заміна на ISO 8601](./media/demos/hover-preview.gif)
- **Мітки часу (`10 / 13 / 16 / 19` цифр)**: наводьте на Unix-мітки в секундах, мілісекундах, мікросекундах чи наносекундах (фільтрується за `inlineToolkit.hover.timestampYearRange`, типово `[2000, 2100]`), щоб бачити локальний час, UTC ISO 8601, обрані пояси та дії **Копіювати локальний**, **Замінити на ISO** й **Відкрити панель**.
- **UUID v7**: наводьте на RFC 9562 UUID v7 для декодування вбудованої мітки часу з переходом **Аналізувати в панелі**.
- **JWT-токени**: наводьте на JWT-рядки для перегляду `alg`, `sub`, `exp` та статусу терміну дії з діями **Копіювати Payload** і **Відкрити панель**.
- **Вирази Crontab**: наводьте на 5/6-польні Cron-вирази або макроси (`@daily`, `@hourly`) для перегляду локалізованого опису та наступних 3 запусків із **Копіювати опис** і **Відкрити панель**.

### 2. Швидкі команди та мультикурсорна вставка
| Команда | ID команди | Типова клавіша | Опис |
| :--- | :--- | :--- | :--- |
| **Inline Toolkit: Відкрити панель** | `inlineToolkit.openPanel` | `Ctrl+Alt+Shift+T` / `Cmd+Alt+Shift+T` | Відкрити панель у типовому місці з розумним розпізнаванням |
| **Inline Toolkit: Відкрити у широкій вкладці редактора** | `inlineToolkit.openWidePanel` | — | Відкрити або сфокусувати двоколонкову широку вкладку |
| **Inline Toolkit: Вставити поточну мітку часу** | `inlineToolkit.insertTimestamp` | — | Вставити поточну мітку часу Unix (`s` або `ms`) у курсори |
| **Inline Toolkit: Вставити UUID** | `inlineToolkit.insertUuid` | — | Вставити UUID v7 або v4 у курсори (унікальний для кожного курсора) |
| **Inline Toolkit: Вставити надійний пароль** | `inlineToolkit.insertPassword` | — | Згенерувати й вставити надійні паролі CSPRNG у курсори |
| **Inline Toolkit: Форматувати / Мініфікувати / Сортувати JSON** | `inlineToolkit.json.prettify` / `inlineToolkit.json.minify` / `inlineToolkit.json.sortByKey` | — | Форматує, мініфікує або рекурсивно сортує ключі JSON (пріоритет виділення, автоперехід) |
| **Inline Toolkit: Екранувати / Зняти екранування / Unicode JSON** | `inlineToolkit.json.escape` / `inlineToolkit.json.unescape` / `inlineToolkit.json.toUnicode` / `inlineToolkit.json.fromUnicode` | — | Екранує/знімає екранування JSON або перетворює однорядкові `\uXXXX` |
| **Inline Toolkit: Перевірити / Відкрити у панелі JSON** | `inlineToolkit.json.validate` / `inlineToolkit.json.openInPanel` | — | Перевіряє виділення/документ або відкриває його в інтерактивній панелі JSON |

### 3. Інструменти панелі

![Мультикурсорна вставка UUID, офлайн QR-код і широка панель](./media/demos/tools-showcase.gif)

- **Мітка часу (`timestamp`)**: живий годинник Unix із паузою/продовженням, двостороннє перетворення `TS ↔ Дата` (`s / ms / μs / ns` на `BigInt`), повний вибір IANA та обмін `⇅`.
- **Часовий пояс (`timezone`)**: порівняння по всій базі IANA, пошук 9 мовами та синхронізація `★` із налаштуваннями й підказками.
- **UUID (`uuid`)**: пакетна генерація (`1–100`) v4 / v7 (RFC 9562) та перевірка/декодування вбудованої мітки часу v7.
- **Пароль (`password`)**: криптостійка генерація CSPRNG (`1–4096`), кілька варіантів (`1 / 5 / 10 / 20`), власні символи й індикатор ентропії (`bits`).
- **QR-код (`qrcode`)**: офлайн-генератор ISO/IEC 18004 (PNG, SVG, Data URL, Unicode-арт, Wi-Fi, перевірка контрасту WCAG) та офлайн-сканер (`jsqr`) із вставкою (`Ctrl/Cmd+V`), перетягуванням та інверсією кольорів.

![Інструмент JSON — контекстне меню з автопереходом і широка панель](./media/demos/json-toolkit.gif)

- **Інструмент JSON (`json`)**: подвійний вхід (контекстне підменю `Inline Toolkit: JSON` із пріоритетом виділення й автопереходом на весь документ, а також бічна/широка панель на всю висоту), 8 офлайн-операцій (форматування, мініфікація, сортування ключів, перевірка, екранування, зняття екранування, однорядковий JSON ↔ Unicode) і попередження про великі цілі числа.
- **Base64 (`base64`)**: UTF-8 кодування/декодування, URL-Safe (`-_`), без `=`, порядковий режим і копіювання `Data URL`.
- **Парсер і кодек URL (`url-parse`, `url-enc`)**: двостороннє редагування компонентів URL, інтерактивна таблиця параметрів Query (сортування A→Z, імпорт/експорт JSON, вкладені URL, SPA hash-маршрути, приховування облікових даних) та кодування/декодування `encodeURIComponent` / `encodeURI` / RFC 3986 / багатошарове декодування.
- **JWT (`jwt`)**: офлайн-розбір і підпис (`HS256 / HS384 / HS512`, автовидалення `Bearer `, попередження `alg: none` / `exp`, переходи до Мітки часу/UUID/JSON, секрети лише в пам’яті).
- **Crontab (`crontab`)**: 5-польні (Linux/K8s), 6-польні (Spring/Quartz) вирази та макроси (`@daily` тощо), опис 9 мовами, наступні `5 / 10 / 20` запусків із урахуванням DST для будь-якого часового поясу IANA та порівняння за обраними поясами `★`.
- **Unicode (`unicode`)**: перетворення `\uXXXX`, `\u{XXXX}`, `U+XXXX`, HTML-сутностей `&#xXXXX;` / `&#DDDD;` та інспектор кодових точок і UTF-8.
- **Хеш і HMAC (`md5`, `sha`)**: локальне обчислення MD5 (32 / 16 симв.), SHA-1 / SHA-256 / SHA-512, вивід Hex / Base64, опціональний HMAC і порівняння хешу.

---

## Налаштування

Усі параметри розташовані у просторі імен `inlineToolkit.*` і можуть редагуватися у вбудованій вкладці «Налаштування» або у стандартних налаштуваннях VS Code / `settings.json`:

| Параметр | Тип | Типово | Опис |
| :--- | :--- | :--- | :--- |
| `inlineToolkit.ui.language` | `string` | `"auto"` | Мова інтерфейсу (`auto`, `en`, `zh-cn`, `zh-tw`, `es`, `ja`, `ko`, `fr`, `pt-br`, `uk`) |
| `inlineToolkit.ui.showCopyToast` | `boolean` | `true` | Показувати сповіщення після копіювання або вставки значень |
| `inlineToolkit.panel.defaultLocation` | `string` | `"sidebar"` | Типове розташування панелі (`sidebar` або `editor`) |
| `inlineToolkit.smartDetect.mode` | `string` | `"banner"` | Реакція при виявленні мітки часу/UUID/JWT/Crontab (`banner`, `auto`, `off`) |
| `inlineToolkit.smartDetect.readClipboard` | `boolean` | `true` | Дозволити читання буфера обміну при відкритті панелі |
| `inlineToolkit.hover.enabled` | `boolean` | `true` | Увімкнути попередній перегляд при наведенні в коді |
| `inlineToolkit.hover.detectTimestamp` | `boolean` | `true` | Розпізнавати 10/13/16/19-значні мітки часу при наведенні |
| `inlineToolkit.hover.detectUuidV7` | `boolean` | `true` | Розпізнавати вбудовану мітку часу UUID v7 при наведенні |
| `inlineToolkit.hover.detectJwt` | `boolean` | `true` | Розпізнавати JWT-токени при наведенні (claims та термін дії) |
| `inlineToolkit.hover.detectCrontab` | `boolean` | `true` | Розпізнавати вирази Crontab при наведенні (розклад і наступні запуски) |
| `inlineToolkit.hover.timestampYearRange` | `integer[]` | `[2000, 2100]` | Допустимий діапазон років UTC `[minYear, maxYear]` для підказок |
| `inlineToolkit.hover.excludeLanguages` | `string[]` | `["markdown", "plaintext"]` | Ідентифікатори мов файлів, виключені з підказок при наведенні |
| `inlineToolkit.time.favoriteTimezones` | `string[]` | `["UTC", "America/New_York", "Asia/Tokyo"]` | Обрані пояси IANA, синхронізовані між панеллю та наведенням |
| `inlineToolkit.time.defaultFormat` | `string` | `"YYYY-MM-DD HH:mm:ss"` | Шаблон форматування (`YYYY`, `MM`, `DD`, `HH`, `mm`, `ss`, `SSS`) |
| `inlineToolkit.time.defaultUnit` | `string` | `"ms"` | Типова одиниця для швидкої вставки й годинника (`s` або `ms`) |
| `inlineToolkit.uuid.defaultVersion` | `string` | `"v4"` | Типова версія UUID для швидкої вставки (`v4` або `v7`) |
| `inlineToolkit.uuid.uppercase` | `boolean` | `false` | Форматувати швидко вставлені UUID великими літерами |
| `inlineToolkit.uuid.hyphens` | `boolean` | `true` | Включати дефіси у швидко вставлені UUID |
| `inlineToolkit.uuid.quote` | `string` | `"none"` | Стиль лапок (`none`, `single`, `double`) |
| `inlineToolkit.uuid.multiCursorUnique` | `boolean` | `true` | Генерувати унікальний UUID для кожного курсора |
| `inlineToolkit.password.defaultLength` | `integer` | `20` | Типова довжина пароля (`1–4096`) |
| `inlineToolkit.password.defaultCandidateCount` | `integer` | `5` | Типова кількість варіантів на панелі (`1`, `5`, `10`, `20`) |
| `inlineToolkit.password.excludeAmbiguous` | `boolean` | `true` | Виключати схожі символи (`0, O, 1, l, I`) за замовчуванням |
| `inlineToolkit.password.symbols` | `string` | `"!@#$%^&*-_=+"` | Власний набір спецсимволів для генерації паролів |

---

## Конфіденційність

- **Жодних мережевих запитів**: Inline Toolkit не виконує зовнішніх HTTP/WebSocket-запитів і зберігає всі ресурси локально.
- **Доступ до буфера обміну**: читає буфер обміну лише при відкритті панелі **та** коли увімкнено `inlineToolkit.smartDetect.readClipboard` (типово `true`; можна вимкнути будь-коли в Налаштуваннях).

---

## Дорожня карта

У каталозі заплановано **8 категорій / 37 інструментів** (**17 доступно у v0.5.0**):
- **Час**: Мітка часу *(Доступно)*, Часовий пояс *(Доступно)*, Інфо часу, Різниця часу, Кальк. часу
- **Генератори**: UUID *(Доступно)*, Пароль *(Доступно)*, Випадковий рядок, Штрихкод, Генератор QR *(Доступно)*, Сканер QR *(Доступно)*
- **Кодування / Декодування**: Інструмент JSON *(Доступно)*, Base64 *(Доступно)*, URL-кодек *(Доступно)*, JWT *(Доступно)*, Unicode *(Доступно)*, HTML-сутності, ASCII
- **Хеш**: MD5 *(Доступно)*, SHA1 *(Доступно)*, SHA256 *(Доступно)*, SHA512 *(Доступно)*
- **Шифрування**: AES, DES, 3DES, RC4, Rabbit · **URL**: Парсер URL *(Доступно)* · **Математика**: Системи числення, Тригонометрія, Перм. і комб., Випадкове число, Просте число · **Інше**: Crontab *(Доступно)*, Конвертер одиниць, Серіалізація, Курс валют

---

## Встановлення та розробка

Знайдіть **`Inline Toolkit`** у VS Code Marketplace / Open VSX або встановіть `inline-toolkit-0.5.0.vsix` через **`Extensions: Install from VSIX...`**.

```bash
pnpm install && pnpm run build && pnpm test && pnpm run typecheck && pnpm run package
```

## Ліцензія

[MIT](./LICENSE)
