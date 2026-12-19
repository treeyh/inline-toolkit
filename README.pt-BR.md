# Inline Toolkit

[English](./README.md) | [简体中文](./README.zh-CN.md) | [繁體中文](./README.zh-TW.md) | [Español](./README.es.md) | [日本語](./README.ja.md) | [한국어](./README.ko.md) | [Français](./README.fr.md) | Português (Brasil) | [Українська](./README.uk.md)

**Caixa de ferramentas 100% offline e ultraleve para VS Code (DevTools e utilitários diários)** com prévia ao passar o mouse no código (Hover), inserção multicursor e painel duplo Barra Lateral / Aba Ampla do Editor.

Desenvolvida para **VS Code (`>= 1.85.0`)** e compatível com editores **Open VSX** (**Cursor**, **Windsurf**, **VSCodium**).

---

![Visão geral do Inline Toolkit](./media/demos/overview.png)

## Por que Inline Toolkit?

- **100% offline e foco em privacidade** — Zero requisições de rede, zero telemetria, CSP estrita no Webview (`default-src 'none'`). Todos os cálculos rodam localmente.
- **Fluxo nativo no editor** — Passe o mouse sobre timestamps, UUID v7, tokens JWT ou expressões Crontab direto no código para visualizar, copiar, substituir por ISO 8601 no local ou abrir no painel; insira valores em múltiplos cursores com um comando.
- **Painel lateral e aba ampla** — Projetado para a barra lateral (`280px–360px`), com expansão em um clique para uma aba ampla de duas colunas e herança automática de temas Claro / Escuro / Alto Contraste.
- **Ultraleve e rápido** — Extension Host empacotado em arquivo único (`esbuild`) + Webview Svelte 5 Runes com carregamento sob demanda por ferramenta e por idioma.
- **9 idiomas integrados** — English (`en`), 简体中文 (`zh-cn`), 繁體中文 (`zh-tw`), Español (`es`), 日本語 (`ja`), 한국어 (`ko`), Français (`fr`), Português (Brasil) (`pt-br`) e Українська (`uk`).

---

## Recursos (v0.6.0)

### 1. Prévia Hover no código

![Prévia Hover e substituição ISO 8601](./media/demos/hover-preview.gif)
- **Timestamps (`10 / 13 / 16 / 19` dígitos)**: passe o mouse sobre timestamps Unix em segundos, milissegundos, microssegundos ou nanossegundos (filtrados por `inlineToolkit.hover.timestampYearRange`, padrão `[2000, 2100]`) para ver hora local, UTC ISO 8601, fusos favoritos e ações **Copiar local**, **Substituir ISO** e **Abrir painel**.
- **UUID v7**: passe o mouse sobre UUIDs v7 RFC 9562 para decodificar o timestamp embutido com link **Inspecionar no painel**.
- **Tokens JWT**: passe o mouse sobre tokens JWT para visualizar `alg`, `sub`, `exp` e o status de expiração com ações **Copiar Payload** e **Abrir painel**.
- **Expressões Crontab**: passe o mouse sobre expressões Cron de 5/6 campos ou macros (`@daily`, `@hourly`) para ver o resumo localizado e as próximas 3 execuções com **Copiar resumo** e **Abrir painel**.
- **Suporte somente leitura no Git Diff**: as prévias Hover também funcionam em visualizações Git Diff (esquema `git:`), omitindo automaticamente ações de edição como **Substituir ISO**.

### 2. Comandos rápidos e inserção multicursor
| Comando | ID do comando | Atalho padrão | Descrição |
| :--- | :--- | :--- | :--- |
| **Inline Toolkit: Abrir painel** | `inlineToolkit.openPanel` | `Ctrl+Alt+Shift+T` / `Cmd+Alt+Shift+T` | Abre o painel no local padrão com detecção inteligente |
| **Inline Toolkit: Abrir em aba ampla do editor** | `inlineToolkit.openWidePanel` | — | Abre ou foca a aba ampla de duas colunas |
| **Inline Toolkit: Inserir timestamp atual** | `inlineToolkit.insertTimestamp` | — | Insere o timestamp Unix atual (`s` ou `ms`) nos cursores |
| **Inline Toolkit: Inserir UUID** | `inlineToolkit.insertUuid` | — | Insere UUID v7 ou v4 nos cursores (único por cursor opcional) |
| **Inline Toolkit: Inserir senha forte** | `inlineToolkit.insertPassword` | — | Gera e insere senhas fortes CSPRNG nos cursores |
| **Inline Toolkit: Formatar / Minificar / Ordenar JSON** | `inlineToolkit.json.prettify` / `inlineToolkit.json.minify` / `inlineToolkit.json.sortByKey` | — | Formata, minifica ou ordena chaves JSON (seleção prioritária, fallback automático) |
| **Inline Toolkit: Escapar / Desescapar / Unicode JSON** | `inlineToolkit.json.escape` / `inlineToolkit.json.unescape` / `inlineToolkit.json.toUnicode` / `inlineToolkit.json.fromUnicode` | — | Escapa/remove escape de strings JSON ou converte `\uXXXX` em linha única |
| **Inline Toolkit: Validar / Abrir no painel JSON** | `inlineToolkit.json.validate` / `inlineToolkit.json.openInPanel` | — | Valida a seleção/documento ou abre diretamente no painel interativo de JSON |

### 3. Ferramentas do painel

![UUID multicursor, QR offline e painel amplo](./media/demos/tools-showcase.gif)

- **Timestamp, Diferença e Cálculo (`timestamp`, `time-diff`, `time-calc`)**: conversão bidirecional `TS ↔ Data` (`s / ms / μs / ns` com `BigInt`), relógio Unix ao vivo com pausar/retomar, seletor IANA completo, cálculo de **Diferença de tempo (A ↔ B)** (calendário, dias úteis, duração ISO 8601) e **Soma/Subtração (± Deslocamento)** com predefinições TTL.

![Diferença de tempo (A ↔ B) e Soma/Subtração (± Deslocamento)](./media/demos/time-diff-calc.png)
- **Fuso horário (`timezone`)**: comparação em toda a base IANA, busca em 9 idiomas e sincronização `★` com Configurações e Hover.
- **UUID (`uuid`)**: geração em lote (`1–100`) v4 / v7 (RFC 9562) e análise/validação com decodificação de timestamp v7.
- **Senha (`password`)**: geração CSPRNG sem viés (`1–4096`), múltiplas candidatas (`1 / 5 / 10 / 20`), símbolos personalizados e medidor de entropia (`bits`).
- **QR Code (`qrcode`)**: gerador ISO/IEC 18004 offline (PNG, SVG, Data URL, Arte Unicode, Wi-Fi incl. **WPA3 / SAE**, contraste WCAG) e leitor offline (`jsqr`) com colar (`Ctrl/Cmd+V`), arrastar e inversão de cores.

![Ferramenta JSON — menu de contexto com fallback automático e painel amplo](./media/demos/json-toolkit.gif)

- **Ferramenta JSON & Diff Semântico (`json`, `json-diff`)**: entrada dupla (submenu de contexto `Inline Toolkit: JSON` com seleção prioritária + fallback automático para o documento inteiro, e painel lateral/amplo de altura total), 8 operações offline (formatar, minificar, ordenar chaves, validar, escapar, desescapar, JSON ↔ Unicode em linha única), alerta de inteiros grandes, e **JSON Diff Semântico** (ignorar ordem de chaves/arrays, tipo flexível, caminhos ignorados, visões Árvore/Linhas, exportação **RFC 6902 JSON Patch**).

![JSON Diff Semântico — Árvore/Linhas, caminhos ignorados e Patch RFC 6902](./media/demos/json-diff.png)
- **Base64 (`base64`)**: codificação/decodificação UTF-8, URL-Safe (`-_`), sem `=`, linha por linha e cópia de `Data URL`.
- **URL Analisador e Codec (`url-parse`, `url-enc`)**: edição bidirecional de componentes de URL, tabela de parâmetros Query (ordenação A→Z, importar/exportar JSON, URLs aninhadas, hash SPA, ocultação de credenciais) e codificação/decodificação `encodeURIComponent` / `encodeURI` / RFC 3986 / multicamadas.

![Analisador / Construtor de URL e parâmetros Query interativos](./media/demos/url-toolkit.png)

- **JWT (`jwt`)**: inspeção e assinatura offline (`HS256 / HS384 / HS512`, remoção automática de `Bearer `, alertas `alg: none` / `exp` / timestamps em milissegundos, atalhos para Timestamp/UUID/JSON, segredos apenas em memória).

![Inspetor JWT — segmentos em 3 cores, claims e verificação HS256 offline](./media/demos/jwt-inspector.png)

- **Crontab (`crontab`)**: expressões de 5 campos (Linux/K8s), 6 campos (Spring/Quartz) e macros (`@daily`, etc.), descrição em 9 idiomas, próximas `5 / 10 / 20` execuções com precisão DST em qualquer fuso IANA e comparação nos fusos favoritos `★`.

![Analisador Crontab — grade 5/6 campos, resumo e fusos favoritos](./media/demos/crontab-parser.png)
- **Unicode (`unicode`)**: conversão `\uXXXX`, `\u{XXXX}`, `U+XXXX`, entidades HTML `&#xXXXX;` / `&#DDDD;` e inspetor de pontos de código / UTF-8.
- **Hash e HMAC (`md5`, `sha`)**: cálculo local de MD5 (32 / 16 car.), SHA-1 / SHA-256 / SHA-512, saída Hex / Base64, HMAC opcional e comparação em tempo real.
- **Bases e Bitwise (`radix`)**: conversor BigInt **Base 2–62** com `chmod` (SUID/SGID/Sticky), visões **Int / UInt 8 / 16 / 32 / 64 bits** e **Big / Little Endian**, grade de bits interativa e 9 operações bit a bit (`AND`, `OR`, `XOR`, `NOT`, `<<`, `>>`, `>>>`, `ROL`, `ROR`).

![Bases e Bitwise — BigInt Base 2–62, chmod, Endianness e grade de bits](./media/demos/radix-bitwise.png)

---

## Configuração

Todas as configurações ficam sob o namespace `inlineToolkit.*` e podem ser editadas na aba Configurações integrada ou na UI nativa do VS Code / `settings.json`:

| Configuração | Tipo | Padrão | Descrição |
| :--- | :--- | :--- | :--- |
| `inlineToolkit.ui.language` | `string` | `"auto"` | Idioma de exibição (`auto`, `en`, `zh-cn`, `zh-tw`, `es`, `ja`, `ko`, `fr`, `pt-br`, `uk`) |
| `inlineToolkit.ui.showCopyToast` | `boolean` | `true` | Exibir notificação após copiar ou inserir valores |
| `inlineToolkit.panel.defaultLocation` | `string` | `"sidebar"` | Local padrão de abertura (`sidebar` ou `editor`) |
| `inlineToolkit.smartDetect.mode` | `string` | `"banner"` | Reação ao detectar timestamp/UUID/JWT/Crontab (`banner`, `auto`, `off`) |
| `inlineToolkit.smartDetect.readClipboard` | `boolean` | `true` | Permitir leitura da área de transferência ao abrir o painel |
| `inlineToolkit.hover.enabled` | `boolean` | `true` | Ativar prévias ao passar o mouse no código |
| `inlineToolkit.hover.detectTimestamp` | `boolean` | `true` | Detectar timestamps de 10/13/16/19 dígitos no hover |
| `inlineToolkit.hover.detectUuidV7` | `boolean` | `true` | Detectar timestamp embutido de UUID v7 no hover |
| `inlineToolkit.hover.detectJwt` | `boolean` | `true` | Detectar tokens JWT no hover para visualizar claims e expiração |
| `inlineToolkit.hover.detectCrontab` | `boolean` | `true` | Detectar expressões Crontab no hover para visualizar agenda e próximas execuções |
| `inlineToolkit.hover.timestampYearRange` | `integer[]` | `[2000, 2100]` | Intervalo de anos UTC válido `[minYear, maxYear]` para hover de timestamp |
| `inlineToolkit.hover.excludeLanguages` | `string[]` | `["markdown", "plaintext"]` | IDs de linguagem excluídos das prévias de hover |
| `inlineToolkit.time.favoriteTimezones` | `string[]` | `["UTC", "America/New_York", "Asia/Tokyo"]` | Fusos IANA favoritos sincronizados entre painel e hover |
| `inlineToolkit.time.defaultFormat` | `string` | `"YYYY-MM-DD HH:mm:ss"` | Padrão de formatação (`YYYY`, `MM`, `DD`, `HH`, `mm`, `ss`, `SSS`) |
| `inlineToolkit.time.defaultUnit` | `string` | `"ms"` | Unidade padrão para inserção rápida e relógio (`s` ou `ms`) |
| `inlineToolkit.uuid.defaultVersion` | `string` | `"v4"` | Versão padrão de UUID para inserção rápida (`v4` ou `v7`) |
| `inlineToolkit.uuid.uppercase` | `boolean` | `false` | Formatar UUIDs inseridos rapidamente em maiúsculas |
| `inlineToolkit.uuid.hyphens` | `boolean` | `true` | Incluir hífens nos UUIDs inseridos rapidamente |
| `inlineToolkit.uuid.quote` | `string` | `"none"` | Estilo de aspas (`none`, `single`, `double`) |
| `inlineToolkit.uuid.multiCursorUnique` | `boolean` | `true` | Gerar um UUID diferente para cada cursor em inserção multicursor |
| `inlineToolkit.password.defaultLength` | `integer` | `20` | Comprimento padrão da senha (`1–4096`) |
| `inlineToolkit.password.defaultCandidateCount` | `integer` | `5` | Quantidade padrão de candidatas no painel (`1`, `5`, `10`, `20`) |
| `inlineToolkit.password.excludeAmbiguous` | `boolean` | `true` | Excluir caracteres ambíguos (`0, O, 1, l, I`) por padrão |
| `inlineToolkit.password.symbols` | `string` | `"!@#$%^&*-_=+"` | Conjunto personalizado de símbolos para geração de senhas |

---

## Privacidade

- **Zero requisições de rede**: o Inline Toolkit não realiza chamadas HTTP/WebSocket externas e empacota todos os recursos localmente.
- **Acesso à área de transferência**: lê a área de transferência apenas ao abrir o painel **e** quando `inlineToolkit.smartDetect.readClipboard` estiver ativado (`true` por padrão; desativável a qualquer momento nas Configurações).
- **Dados sensíveis apenas em memória**: chaves HMAC e segredos JWT permanecem na memória do Webview; tokens JWT ativos, credenciais de URL e buffers grandes (`>32 KB`) ficam apenas na RAM da sessão atual e nunca são gravados em disco.

---

## Roadmap

O diretório planeja **8 categorias / 38 ferramentas** (**21 disponíveis na v0.6.0**):
- **Tempo**: Timestamp *(Disponível)*, Fuso horário *(Disponível)*, Dif. de tempo *(Disponível)*, Cálc. de tempo *(Disponível)*, Info de tempo
- **Geradores**: UUID *(Disponível)*, Senha *(Disponível)*, Texto aleatório, Cód. de barras, Gerador de QR *(Disponível)*, Leitor de QR *(Disponível)*
- **Codificar / Decodificar**: Ferramenta JSON *(Disponível)*, JSON Diff *(Disponível)*, Base64 *(Disponível)*, Codec URL *(Disponível)*, JWT *(Disponível)*, Unicode *(Disponível)*, Entidades HTML, ASCII
- **Hash**: MD5 *(Disponível)*, SHA1 *(Disponível)*, SHA256 *(Disponível)*, SHA512 *(Disponível)*
- **Criptografia**: AES, DES, 3DES, RC4, Rabbit · **URL**: Analisador URL *(Disponível)* · **Matemática**: Bases e Bitwise *(Disponível)*, Trigonometria, Perm. e Comb., Número aleatório, Teste primo · **Outros**: Crontab *(Disponível)*, Conversor de unidades, Serialização, Câmbio

---

## Instalação e desenvolvimento

Pesquise por **`Inline Toolkit`** no VS Code Marketplace / Open VSX ou instale `inline-toolkit-0.6.0.vsix` via **`Extensions: Install from VSIX...`**.

```bash
pnpm install && pnpm run build && pnpm test && pnpm run typecheck && pnpm run package
```

## Licença

[MIT](./LICENSE)
