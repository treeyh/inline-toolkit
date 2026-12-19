# Inline Toolkit

[English](./README.md) | [简体中文](./README.zh-CN.md) | [繁體中文](./README.zh-TW.md) | Español | [日本語](./README.ja.md) | [한국어](./README.ko.md) | [Français](./README.fr.md) | [Português (Brasil)](./README.pt-BR.md) | [Українська](./README.uk.md)

**Caja de herramientas 100% sin conexión y ultraligera para VS Code (DevTools y utilidades diarias)** con vista previa Hover directamente en el código, inserción multicursor y panel dual lateral / pestaña ancha.

Diseñada para **VS Code (`>= 1.85.0`)** y compatible con editores del ecosistema **Open VSX** (**Cursor**, **Windsurf**, **VSCodium**).

---

![Vista general de Inline Toolkit](./media/demos/overview.png)

## ¿Por qué Inline Toolkit?

- **100% sin conexión y privacidad ante todo** — Cero solicitudes de red, cero telemetría y CSP estricta en el Webview (`default-src 'none'`). Todos los cálculos se ejecutan localmente.
- **Flujo nativo en el editor** — Pasa el cursor sobre marcas temporales, cadenas UUID v7, tokens JWT o expresiones Crontab directamente en tu código para previsualizar, copiar, reemplazar por ISO 8601 en el sitio o analizar en el panel; inserta valores en múltiples cursores con una sola acción.
- **Panel lateral y pestaña ancha** — Optimizado primero para barra lateral estrecha (`280px–360px`), con expansión en un clic a pestaña ancha de dos columnas y adaptación automática a temas Claro / Oscuro / Alto contraste.
- **Ultraligero y rápido** — Extension Host empaquetado en un solo archivo (`esbuild`) + Webview con Svelte 5 Runes y carga diferida (`import()`) por herramienta y por idioma.
- **9 idiomas integrados** — English (`en`), 简体中文 (`zh-cn`), 繁體中文 (`zh-tw`), Español (`es`), 日本語 (`ja`), 한국어 (`ko`), Français (`fr`), Português (Brasil) (`pt-br`) y Українська (`uk`).

---

## Funciones (v0.6.0)

### 1. Vista previa Hover en el código

![Vista previa Hover y reemplazo ISO 8601](./media/demos/hover-preview.gif)
- **Marcas temporales (`10 / 13 / 16 / 19` dígitos)**: Pasa el cursor sobre marcas temporales Unix en segundos, milisegundos, microsegundos o nanosegundos (filtradas por `inlineToolkit.hover.timestampYearRange`, por defecto `[2000, 2100]`, para evitar falsos positivos con números de teléfono o pedido) para ver:
  - Hora local formateada (según `inlineToolkit.time.defaultFormat`)
  - Hora UTC ISO 8601
  - Todas las zonas horarias favoritas con estrella
  - Acciones rápidas: **Copiar local**, **Reemplazar ISO** (respeta comillas existentes y verifica que el documento no haya cambiado antes de editar) y **Abrir panel**
- **UUID v7**: Pasa el cursor sobre literales UUID v7 (RFC 9562) para decodificar la fecha de creación incrustada (hora local, UTC ISO 8601 y marca en ms) con acceso directo **Analizar en panel**.
- **Tokens JWT**: Pasa el cursor sobre tokens JWT (`header.payload.signature`) para ver el algoritmo (`alg`), `sub`, `exp` y su estado de vigencia/caducidad, con acciones rápidas **Copiar Payload** y **Abrir panel**.
- **Expresiones Crontab**: Pasa el cursor sobre expresiones Cron de 5 campos (Linux/K8s), 6 campos (Spring/Quartz) o macros (`@daily`, `@hourly`) para ver la descripción legible y las próximas 3 ejecuciones, con **Copiar descripción** y **Abrir panel**.
- **Soporte de solo lectura en Git Diff**: Las vistas previas Hover también funcionan en paneles Git Diff (esquema `git:`), omitiendo automáticamente acciones de escritura como **Reemplazar ISO**.

### 2. Comandos rápidos e inserción multicursor
| Comando | ID de comando | Atajo predeterminado | Descripción |
| :--- | :--- | :--- | :--- |
| **Inline Toolkit: Abrir panel** | `inlineToolkit.openPanel` | `Ctrl+Alt+Shift+T` / `Cmd+Alt+Shift+T` | Abre el panel en la ubicación predeterminada (barra lateral o pestaña ancha) con detección inteligente |
| **Inline Toolkit: Abrir en pestaña ancha** | `inlineToolkit.openWidePanel` | — | Abre o enfoca la pestaña ancha de dos columnas en el editor |
| **Inline Toolkit: Insertar marca temporal actual** | `inlineToolkit.insertTimestamp` | — | Inserta la marca temporal Unix actual (`s` o `ms` según `time.defaultUnit`) en el/los cursor(es) |
| **Inline Toolkit: Insertar UUID** | `inlineToolkit.insertUuid` | — | Inserta UUID v7 o v4 en los cursores; admite generar un UUID único por cursor |
| **Inline Toolkit: Insertar contraseña segura** | `inlineToolkit.insertPassword` | — | Genera e inserta contraseña(s) segura(s) CSPRNG en el/los cursor(es) |
| **Inline Toolkit: Formatear / Minificar / Ordenar JSON** | `inlineToolkit.json.prettify` / `inlineToolkit.json.minify` / `inlineToolkit.json.sortByKey` | — | Formatea, minifica u ordena claves JSON recursivamente (selección primero, respaldo automático) |
| **Inline Toolkit: Escapar / Desescapar / Unicode JSON** | `inlineToolkit.json.escape` / `inlineToolkit.json.unescape` / `inlineToolkit.json.toUnicode` / `inlineToolkit.json.fromUnicode` | — | Escapa/desescapa cadenas JSON o convierte escapes `\uXXXX` en una línea |
| **Inline Toolkit: Validar / Abrir en el panel JSON** | `inlineToolkit.json.validate` / `inlineToolkit.json.openInPanel` | — | Valida la selección o el documento, o ábrelo en el panel interactivo de JSON |

### 3. Herramientas del panel

![Inserción multicursor de UUID, código QR offline y panel ancho](./media/demos/tools-showcase.gif)

#### Conversor de marca temporal y Diferencia/Cálculo (`timestamp`, `time-diff`, `time-calc`)

![Diferencia temporal (A ↔ B) y Suma/Resta (± Desplazamiento)](./media/demos/time-diff-calc.png)
- **Marca temporal → Fecha y Reloj Unix en vivo**: Detección automática o selección manual de `s` (10d) / `ms` (13d) / `μs` (16d) / `ns` (19d) con precisión submilisegundo mediante `BigInt`, selector completo de zonas IANA (Local + ★ Favoritas + Populares + Todas las IANA), indicador DST, formato personalizado, ISO 8601 con desplazamiento, UTC ISO 8601, tiempo relativo + día de la semana (`Intl.RelativeTimeFormat`) y reloj Unix en vivo (`s`/`ms` con **Pausar/Reanudar**, **Copiar** e **Insertar**).
- **Fecha → Marca temporal**: Entrada de texto (`YYYY-MM-DD HH:mm:ss(.SSS)`), zona horaria IANA de origen con desplazamiento `UTC±` dinámico y resolución iterativa exacta de horario de verano (DST), devolviendo `s` / `ms` / `μs` / `ns` + ISO 8601 UTC y con desplazamiento.
- **Diferencia / Cálculo (`time-diff`, `time-calc`)**: Calcula **Diferencia temporal (A ↔ B)** exacta por calendario (años/meses/días/horas/minutos/segundos, totales, días laborables/fines de semana y duración ISO 8601) y **Suma/Resta (± Desplazamiento)** con preajustes TTL (`+15m`, `+1h`, `+24h`, `+7d`, `+30d`, `+1y`) y desplazamientos de 8 unidades.

#### Zonas horarias (`timezone`)
- Convierte cualquier fecha/hora base a través de la base de datos IANA completa (`Intl.supportedValuesOf('timeZone')`).
- **Búsqueda en 9 idiomas**: Busca por ID IANA, abreviaturas (`EST`, `JST`, `KST`, `IST`, ...) o nombres de ciudad localizados (p. ej. `Nueva York`, `New York`, `纽约`, `ニューヨーク`, `뉴욕`, `Londres`, `Nova York`, `Нью-Йорк`).
- **Sincronización con ★ Favoritas**: Marcar o desmarcar una zona se sincroniza inmediatamente con `inlineToolkit.time.favoriteTimezones`, actualizando Ajustes, el selector de Marcas temporales y la vista Hover.

#### Generador y analizador UUID (`uuid`)
- **Generar**: **UUID v4** aleatorio (predeterminado) y **UUID v7** monotónico (RFC 9562) en lotes de `1–100`, con opciones de mayúsculas, guiones y comillas (`none` / `'...'` / `"..."`), además de **Insertar** / **Copiar** individual o en lote.
- **Analizar / Verificar**: Valida UUID estándar y compactos (32 hex), identifica versión y variante, y decodifica la marca temporal incrustada en UUID v7.

#### Generador de contraseñas (`password`)
- **Criptográficamente seguro**: Usa CSPRNG (`crypto.getRandomValues` / `node:crypto`) con muestreo por rechazo sin sesgo — nunca `Math.random()`.
- **Longitud libre y múltiples candidatas**: Longitud manual de `1–4096` sincronizada con el deslizador (`4–128`), generando `1 / 5 / 10 / 20` candidatas simultáneas con **Insertar** / **Copiar** por fila, **Regenerar todo** y **Copiar todo**.
- **Caracteres y entropía**: Mayúsculas, minúsculas, dígitos, conjunto editable de símbolos especiales, filtro opcional de caracteres ambiguos (`0, O, 1, l, I`) y medidor de entropía (`bits`) en tiempo real.

#### Generador y lector QR (`qrcode`)
- **Generación sin conexión**: Codificador ISO/IEC 18004 integrado (corrección `L / M / Q / H`, `128–1024 px`, margen, colores personalizados con verificación WCAG), lectura desde selección del editor, constructor Wi-Fi (incl. **WPA3 / SAE**) y exportación/copia como **PNG**, **SVG**, **Data URL** o **Arte Unicode**.
- **Lectura sin conexión (`jsqr`)**: Decodifica códigos QR localmente pegando capturas (`Ctrl/Cmd+V`), arrastrando imágenes, eligiendo archivos o pegando Data URL, con preprocesamiento invertido, polígono de detección y clasificación inteligente (URL, Wi-Fi, UUID, Timestamp, JSON, Email).

#### Herramienta JSON y Diff Semántico (`json`, `json-diff`)

![Herramienta JSON — menú contextual con respaldo automático y panel ancho](./media/demos/json-toolkit.gif)
- **Doble entrada**: Submenú contextual en el editor (`Inline Toolkit: JSON`) y comandos con **selección primero y respaldo automático al documento completo**, además del panel lateral/ancho de altura completa.
- **8 operaciones offline**: Formatear, minificar, ordenar claves recursivamente, validar (línea/columna y estadísticas), escapar, desescapar, **JSON → Unicode** y **Unicode → JSON** en una línea, aviso de enteros grandes (16+ dígitos) y apertura desde lector QR.
- **JSON Diff Semántico (`json-diff`)**: Compara dos JSON (A vs B) con **Ignorar orden de claves**, **Ignorar orden de arreglos**, **Comparación flexible de tipos** y **Rutas ignoradas (con comodines)**; alterna entre vista de **Árbol semántico** y **Diff de líneas canónico**, filtra por tipo y exporta **RFC 6902 JSON Patch**.

![JSON Diff Semántico — Árbol/Líneas, Rutas Ignoradas y Parche RFC 6902](./media/demos/json-diff.png)

#### Base64 (`base64`)
- Codificación/decodificación UTF-8 con **URL-Safe (`-_`)**, **sin relleno `=`**, **modo línea por línea**, intercambio `⇅` y exportación rápida a `Data URL`.

#### Analizador / Constructor y Codec URL (`url-parse`, `url-enc`)

![Analizador / Constructor URL y tabla interactiva de parámetros Query](./media/demos/url-toolkit.png)
- **Analizar / Construir URL**: Edición bidireccional en vivo de protocolo, host, puerto, ruta y hash con tabla interactiva de **parámetros Query** (ordenación A→Z, importación/exportación JSON, flags, análisis de URLs anidadas, parámetros de ruta hash SPA y anonimización automática de credenciales al persistir).
- **Codificar / Decodificar URL**: Alterna entre **`encodeURIComponent`** y **`encodeURI`**, modo estricto **RFC 3986**, modo `+` para espacios, **decodificación multicapa**, intercambio `⇅` y vista previa de **parámetros Query** con orden A→Z, copia por valor y **Copiar JSON**.

#### Inspector y Firmador JWT (`jwt`)

![Inspector JWT — segmentos en 3 colores, claims y verificación HS256 offline](./media/demos/jwt-inspector.png)
- **Análisis y verificación sin conexión**: Elimina automáticamente el prefijo `Bearer `, resalta las 3 partes por color, alerta sobre riesgos (`alg: none`, ausencia de `exp`, timestamps en milisegundos en `exp`/`iat`/`nbf`), enlaza claims estándar (`exp`, `iat`, `nbf`, `jti`, `sub`) hacia Marca temporal / UUID / JSON y verifica firmas **HS256 / HS384 / HS512** localmente (con soporte Base64; ni los secretos ni los tokens se guardan en disco).
- **Modo Firmar / Construir**: Crea y firma tokens HS256 / HS384 / HS512 offline con atajos rápidos de expiración (`+15m`, `+1h`, `+24h`, `+7d`).

#### Analizador Crontab y Próximas Ejecuciones (`crontab`)

![Analizador Crontab — cuadrícula 5/6 campos, resumen legible y zonas favoritas](./media/demos/crontab-parser.png)
- **5 campos, 6 campos y macros**: Compatible con expresiones de 5 campos (Linux / K8s), 6 campos con segundos (Spring / Quartz) y macros (`@daily`, `@hourly`, `@weekly`) con campos editables bidireccionales y plantillas frecuentes.
- **Resumen legible y cálculo exacto con DST**: Descripción natural en 9 idiomas, cálculo preciso de las próximas `5 / 10 / 20` ejecuciones respetando cambios de horario de verano (DST) en cualquier zona IANA y comparación en tus zonas `★` favoritas.

#### Unicode (`unicode`)
- Convierte `\uXXXX`, ES6 `\u{XXXX}`, `U+XXXX` y entidades HTML `&#xXXXX;` / `&#DDDD;` con filtro no-ASCII, mayúsculas, intercambio `⇅` e **inspector de puntos de código y hex UTF-8**.

#### Hash y HMAC (`md5`, `sha`)
- Cálculo local de **MD5** (32 y 16 caracteres) y panel unificado **SHA** (**SHA-1 / SHA-256 / SHA-512**), con salida **Hex / Base64**, **HMAC** opcional y **comparación de hash** en tiempo real.

#### Bases numéricas y Bitwise (`radix`)

![Bases y Bitwise — BigInt Base 2–62, chmod, Endianness y Cuadrícula de Bits](./media/demos/radix-bitwise.png)
- **Conversor BigInt de precisión arbitraria**: Convierte enteros entre **Base 2–62** (Binario / Octal / Decimal / Hex / base personalizada) con agrupación, mayúsculas, prefijos y decodificador Unix **`chmod`** (incl. SUID/SGID/Sticky).
- **Ancho fijo y operaciones bit a bit**: Vistas **Int / UInt 8 / 16 / 32 / 64 bits** en complemento a dos, orden de bytes **Big / Little Endian**, cuadrícula interactiva de **Bits** y 9 operaciones bit a bit (`AND`, `OR`, `XOR`, `NOT`, `<<`, `>>`, `>>>`, `ROL`, `ROR`).

#### Búsqueda global, detección inteligente y ajustes integrados
- **Búsqueda global**: Filtra herramientas y ajustes simultáneamente en tu idioma activo y en inglés.
- **Detección inteligente**: Analiza opcionalmente la selección del editor o el portapapeles al abrir el panel para mostrar una barra de relleno o rellenar automáticamente marcas temporales, UUID, tokens JWT o expresiones Crontab.
- **Ajustes integrados**: Sincronización bidireccional en vivo con `settings.json`, vista previa JSON y restablecimiento en un clic.

---

## Configuración

Todos los ajustes viven bajo el espacio de nombres `inlineToolkit.*` y pueden modificarse en el panel de Ajustes o en la configuración nativa de VS Code / `settings.json`:

| Ajuste | Tipo | Valor predeterminado | Descripción |
| :--- | :--- | :--- | :--- |
| `inlineToolkit.ui.language` | `string` | `"auto"` | Idioma de interfaz y vistas Hover (`auto`, `en`, `zh-cn`, `zh-tw`, `es`, `ja`, `ko`, `fr`, `pt-br`, `uk`) |
| `inlineToolkit.ui.showCopyToast` | `boolean` | `true` | Mostrar notificación tras copiar o insertar valores |
| `inlineToolkit.panel.defaultLocation` | `string` | `"sidebar"` | Ubicación predeterminada al abrir el panel (`sidebar` o `editor`) |
| `inlineToolkit.smartDetect.mode` | `string` | `"banner"` | Comportamiento al detectar marca temporal/UUID/JWT/Crontab (`banner`, `auto`, `off`) |
| `inlineToolkit.smartDetect.readClipboard` | `boolean` | `true` | Permitir leer el portapapeles para la detección inteligente al abrir el panel |
| `inlineToolkit.hover.enabled` | `boolean` | `true` | Activar vista previa Hover en el código |
| `inlineToolkit.hover.detectTimestamp` | `boolean` | `true` | Detectar marcas temporales de 10/13/16/19 dígitos al pasar el cursor |
| `inlineToolkit.hover.detectUuidV7` | `boolean` | `true` | Detectar UUID v7 y mostrar su marca temporal incrustada |
| `inlineToolkit.hover.detectJwt` | `boolean` | `true` | Detectar tokens JWT al pasar el cursor para ver claims y caducidad |
| `inlineToolkit.hover.detectCrontab` | `boolean` | `true` | Detectar expresiones Crontab al pasar el cursor para ver horario y próximas ejecuciones |
| `inlineToolkit.hover.timestampYearRange` | `integer[]` | `[2000, 2100]` | Rango de años UTC válido `[añoMín, añoMáx]` para evitar falsos positivos |
| `inlineToolkit.hover.excludeLanguages` | `string[]` | `["markdown", "plaintext"]` | IDs de lenguaje excluidos de la vista previa Hover |
| `inlineToolkit.time.favoriteTimezones` | `string[]` | `["UTC", "America/New_York", "Asia/Tokyo"]` | Zonas IANA favoritas sincronizadas entre panel y Hover |
| `inlineToolkit.time.defaultFormat` | `string` | `"YYYY-MM-DD HH:mm:ss"` | Plantilla de formato de fecha/hora (`YYYY`, `MM`, `DD`, `HH`, `mm`, `ss`, `SSS`) |
| `inlineToolkit.time.defaultUnit` | `string` | `"ms"` | Unidad predeterminada para inserción rápida y reloj en vivo (`s` o `ms`) |
| `inlineToolkit.uuid.defaultVersion` | `string` | `"v4"` | Versión UUID predeterminada para inserción rápida (`v4` o `v7`) |
| `inlineToolkit.uuid.uppercase` | `boolean` | `false` | Formatear en mayúsculas los UUID insertados rápidamente |
| `inlineToolkit.uuid.hyphens` | `boolean` | `true` | Incluir guiones en los UUID insertados rápidamente |
| `inlineToolkit.uuid.quote` | `string` | `"none"` | Estilo de comillas para UUID insertados rápidamente (`none`, `single`, `double`) |
| `inlineToolkit.uuid.multiCursorUnique` | `boolean` | `true` | Generar un UUID único por cada cursor en inserción multicursor |
| `inlineToolkit.password.defaultLength` | `integer` | `20` | Longitud predeterminada de contraseña (`1–4096`) |
| `inlineToolkit.password.defaultCandidateCount` | `integer` | `5` | Cantidad predeterminada de candidatas en el panel (`1`, `5`, `10`, `20`) |
| `inlineToolkit.password.excludeAmbiguous` | `boolean` | `true` | Excluir caracteres ambiguos (`0, O, 1, l, I`) por defecto |
| `inlineToolkit.password.symbols` | `string` | `"!@#$%^&*-_=+"` | Conjunto personalizado de símbolos especiales |

---

## Hoja de ruta

El directorio completo incluye **8 categorías / 38 herramientas** planificadas (**21 disponibles en v0.6.0**):

- **Tiempo**: Marca temporal *(Disponible)*, Zonas horarias *(Disponible)*, Diferencia *(Disponible)*, Cálculo *(Disponible)*, Info temporal
- **Generadores**: Generar UUID *(Disponible)*, Contraseña *(Disponible)*, Cadena azar, Cód. barras, Generar QR *(Disponible)*, Leer QR *(Disponible)*
- **Codificación**: Herramienta JSON *(Disponible)*, JSON Diff *(Disponible)*, Base64 *(Disponible)*, URL Codec *(Disponible)*, JWT *(Disponible)*, Unicode *(Disponible)*, Entidad HTML, ASCII
- **Hash**: MD5 *(Disponible)*, SHA1 *(Disponible)*, SHA256 *(Disponible)*, SHA512 *(Disponible)*
- **Cifrado**: AES, DES, 3DES, RC4, Rabbit
- **URL**: Analizar URL *(Disponible)*
- **Matemáticas**: Bases y Bitwise *(Disponible)*, Trigonometría, Permutación, Núm. azar, Primos
- **Otros**: Crontab *(Disponible)*, Unidades, Serializar, Divisas *(acceso de red opcional, desactivado por defecto)*

---

## Instalación

### Desde VS Code Marketplace / Open VSX
Busca **`Inline Toolkit`** en la vista de Extensiones (`Ctrl+Shift+X` / `Cmd+Shift+X`) y haz clic en **Install**.

### Desde un paquete `.vsix` local
1. Abre la paleta de comandos (`Ctrl+Shift+P` / `Cmd+Shift+P`).
2. Ejecuta **`Extensions: Install from VSIX...`** y selecciona `inline-toolkit-0.6.0.vsix`.

---

## Desarrollo

Requiere **Node.js 20+** y **pnpm**.

```bash
# Instalar dependencias (el workspace incluye extensión + webview-ui)
pnpm install

# Compilar Extension Host (esbuild) y Webview UI (Vite + Svelte 5 + Tailwind v4)
pnpm run build

# Ejecutar pruebas unitarias y de consistencia (Vitest)
pnpm test

# Comprobar tipos en TypeScript y componentes Svelte 5
pnpm run typecheck

# Empaquetar .vsix
pnpm run package
```

Tras compilar, ejecuta `code --extensionDevelopmentPath=.` desde la raíz del proyecto para abrir una ventana Extension Development Host, o instala el archivo `.vsix` generado.

---

## Privacidad

- **Cero solicitudes de red**: Inline Toolkit no realiza llamadas HTTP/WebSocket externas y empaqueta todos sus recursos localmente.
- **Acceso al portapapeles**: Solo lee el portapapeles del sistema al abrir el panel **y** cuando `inlineToolkit.smartDetect.readClipboard` está activado (`true` por defecto; desactívalo en cualquier momento en Ajustes).
- **Estado sensible solo en memoria**: Las claves HMAC y secretos JWT permanecen exclusivamente en memoria del Webview; los tokens JWT activos, credenciales URL y textos grandes (`>32 KB`) solo se conservan en RAM del Extension Host durante la sesión actual y nunca se escriben en disco.

---

## Licencia

[MIT](./LICENSE)
