# Inline Toolkit

[English](./README.md) | [简体中文](./README.zh-CN.md) | [繁體中文](./README.zh-TW.md) | [Español](./README.es.md) | [日本語](./README.ja.md) | 한국어 | [Français](./README.fr.md) | [Português (Brasil)](./README.pt-BR.md) | [Українська](./README.uk.md)

**100% 오프라인 초경량 VS Code 인라인 도구 모음(DevTools & 생산성 유틸리티)**으로, 코드 호버 미리보기, 다중 커서 삽입, 사이드바 / 와이드 에디터 듀얼 패널을 제공합니다.

**VS Code(`>= 1.85.0`)** 용으로 제작되었으며 **Open VSX** 호환 편집기(**Cursor**, **Windsurf**, **VSCodium**)를 지원합니다.

---

![Inline Toolkit 개요](./media/demos/overview.png)

## 주요 장점

- **100% 오프라인 & 프라이버시 우선** — 네트워크 요청 0건, 텔레메트리 없음, 엄격한 Webview CSP(`default-src 'none'`). 모든 계산이 로컬에서 실행됩니다.
- **네이티브 에디터 워크플로** — 코드 속 타임스탬프, UUID v7, JWT 토큰, Crontab 표현식에 마우스를 올리면 즉시 미리보기, 복사, ISO 8601 제자리 대치, 패널 열기가 가능하며 여러 커서에 한 번에 값을 삽입할 수 있습니다.
- **사이드바 / 와이드 듀얼 패널** — 좁은 사이드바(`280px–360px`) 우선 레이아웃을 지원하고, 한 번의 클릭으로 2열 와이드 에디터 탭으로 확장되며 라이트 / 다크 / 고대비 테마를 자동 상속합니다.
- **초경량 & 지연 로딩** — `esbuild` 단일 번들 Extension Host + Svelte 5 Runes / Tailwind CSS v4 Webview로 구성되어 도구별·언어별 청크를 동적 `import()`로 분리 로드합니다.
- **9개 언어 기본 내장** — English (`en`), 简体中文 (`zh-cn`), 繁體中文 (`zh-tw`), Español (`es`), 日本語 (`ja`), 한국어 (`ko`), Français (`fr`), Português (Brasil) (`pt-br`), Українська (`uk`).

---

## 주요 기능 (v0.6.0)

### 1. 코드 호버 미리보기 (Inline Hover)

![코드 호버 미리보기 및 ISO 8601 원클릭 치환](./media/demos/hover-preview.gif)
- **타임스탬프 감지 (`10 / 13 / 16 / 19`자리)**: 초 / 밀리초 / 마이크로초 / 나노초 Unix 타임스탬프에 호버하면(전화번호·주문번호 오탐 방지를 위해 `inlineToolkit.hover.timestampYearRange` 기본 `[2000, 2100]` 적용) 다음 정보를 표시합니다:
  - 로컬 서식 시각 (`inlineToolkit.time.defaultFormat` 반영)
  - UTC ISO 8601 시각
  - 즐겨찾기(★)로 등록된 모든 시간대 시각
  - 빠른 작업: **로컬 복사**, **ISO로 변경** (기존 따옴표 유지 및 대치 전 문서 변경 여부 검증), **패널 열기**
- **UUID v7 감지**: RFC 9562 UUID v7 리터럴에 호버하면 내장된 생성 시각(로컬 시각, UTC ISO 8601, 밀리초 타임스탬프)을 디코딩하고 **패널에서 분석** 링크를 제공합니다.
- **JWT 토큰 감지**: JWT 문자열(`header.payload.signature`)에 호버하면 알고리즘(`alg`), `sub`, `exp` 및 유효/만료 상태를 표시하며 **Payload 복사**와 **패널 열기**를 원클릭으로 지원합니다.
- **Crontab 표현식 감지**: 5필드(Linux/K8s), 6필드(Spring/Quartz), `@daily` / `@hourly` 매크로 Cron 식에 호버하면 다국어 의미 설명과 다음 3회 실행 시각을 보여주며 **설명 복사**와 **패널 열기**를 제공합니다.
- **Git Diff 읽기 전용 지원**: Git Diff 뷰(`git:` 스킴)에서도 호버 미리보기를 지원하며, **ISO로 변경** 같은 쓰기 작업은 자동으로 숨깁니다.

### 2. 빠른 명령 및 다중 커서 삽입
| 명령 이름 | 명령 ID | 기본 단축키 | 설명 |
| :--- | :--- | :--- | :--- |
| **Inline Toolkit: 패널 열기** | `inlineToolkit.openPanel` | `Ctrl+Alt+Shift+T` / `Cmd+Alt+Shift+T` | 기본 위치(사이드바 또는 와이드 탭)로 패널을 열고 스마트 감지 실행 |
| **Inline Toolkit: 와이드 에디터 탭으로 열기** | `inlineToolkit.openWidePanel` | — | 편집기 영역에 2열 와이드 패널 열기 / 포커스 |
| **Inline Toolkit: 현재 타임스탬프 삽입** | `inlineToolkit.insertTimestamp` | — | 커서 위치에 현재 Unix 타임스탬프 삽입 (`time.defaultUnit`에 따라 `s` / `ms`) |
| **Inline Toolkit: UUID 삽입** | `inlineToolkit.insertUuid` | — | 기본 형식으로 UUID v7 또는 v4 삽입 (다중 커서별 고유 생성 지원) |
| **Inline Toolkit: 강력한 비밀번호 삽입** | `inlineToolkit.insertPassword` | — | CSPRNG로 생성한 강력한 비밀번호를 커서 위치에 삽입 (다중 커서 지원) |
| **Inline Toolkit: JSON 포맷팅 / 압축 / 키 정렬** | `inlineToolkit.json.prettify` / `inlineToolkit.json.minify` / `inlineToolkit.json.sortByKey` | — | JSON 포맷팅·압축·재귀 키 정렬(선택 영역 우선, 오류 시 전체 문서 자동 폴백) |
| **Inline Toolkit: JSON 이스케이프 / 해제 / Unicode 변환** | `inlineToolkit.json.escape` / `inlineToolkit.json.unescape` / `inlineToolkit.json.toUnicode` / `inlineToolkit.json.fromUnicode` | — | JSON 문자열 이스케이프/해제 및 한 줄 `\uXXXX` 상호 변환 |
| **Inline Toolkit: JSON 검증 / JSON 패널에서 열기** | `inlineToolkit.json.validate` / `inlineToolkit.json.openInPanel` | — | 선택 영역 또는 문서를 검증하거나 JSON 패널로 바로 전송 |

### 3. 패널 내장 도구

![다중 커서 UUID, 오프라인 QR 코드 및 와이드 패널 데모](./media/demos/tools-showcase.gif)

#### 타임스탬프 및 시간 차이/계산 (`timestamp`, `time-diff`, `time-calc`)

![시간 차이 (A ↔ B) 및 시간 가감 (± 오프셋)](./media/demos/time-diff-calc.png)
- **타임스탬프 → 날짜 & 실시간 Unix 시계**: `s`(10자리) / `ms`(13자리) / `μs`(16자리) / `ns`(19자리) 자동 감지 및 수동 선택, `BigInt` 기반 밀리초 미만 정밀도 유지, 시스템 로컬 + ★ 즐겨찾기 + 주요 + 전체 IANA 시간대 선택, 서머타임(DST) 표시, 사용자 서식, 오프셋 포함 ISO 8601, UTC ISO 8601, 다국어 상대 시각/요일 및 내장 실시간 Unix 시계(`s`/`ms` 전환, **일시정지/계속**, **복사**, **삽입**) 제공.
- **날짜 → 타임스탬프**: 텍스트 입력(`YYYY-MM-DD HH:mm:ss(.SSS)`)과 `UTC±` 오프셋이 표시되는 시간대 선택 지원; `Intl.DateTimeFormat.formatToParts` 반복 보정으로 서머타임을 정확히 반영해 `s` / `ms` / `μs` / `ns`와 UTC / 선택 시간대 ISO 8601 출력.
- **차이 / 가감 계산 (`time-diff`, `time-calc`)**: 달력 기준 **시간 차이 (A ↔ B)**(년/월/일/시/분/초, 총합 단위, 평일/주말 수, ISO 8601 기간)와 **시간 가감 (± 오프셋)**(빠른 TTL 프리셋 `+15m`/`+1h`/`+24h`/`+7d`/`+30d`/`+1y` 및 8단위 복합 오프셋) 지원.

#### 시간대 변환 (`timezone`)
- `Intl.supportedValuesOf('timeZone')` 기반 전체 IANA 시간대 데이터베이스에서 임의의 기준 시각을 실시간 비교.
- **9개 언어 검색**: IANA ID, 약어(`EST`, `JST`, `KST`, `IST` 등), 9개 언어 도시명(예: `뉴욕`, `New York`, `纽约`, `Nueva York`, `ニューヨーク`, `Londres`, `Nova York`, `Нью-Йорк`)으로 검색 및 비교 카드 추가.
- **★ 즐겨찾기 연동**: 별표를 켜거나 끄면 `inlineToolkit.time.favoriteTimezones`에 즉시 저장되어 설정, 타임스탬프 선택기, 코드 호버에 실시간 반영.

#### UUID 생성/분석 (`uuid`)
- **일괄 생성**: 랜덤 **UUID v4(기본)** 및 RFC 9562 단조 증가 **UUID v7** `1–100`개 일괄 생성; 대문자, 하이픈, 따옴표(`none` / `'...'` / `"..."`) 서식 및 개별/전체 **삽입**·**복사** 지원.
- **분석 / 검증**: 하이픈 포함 및 32자리 축약 UUID 유효성 검증, 버전·변형 판별, UUID v7 내장 밀리초 타임스탬프 디코딩.

#### 비밀번호 생성 (`password`)
- **암호학적으로 안전한 난수**: `crypto.getRandomValues` / `node:crypto`와 편향 없는 거부 샘플링(Rejection Sampling)을 사용하며 `Math.random()`을 절대 사용하지 않습니다.
- **자유 길이 & 다중 후보**: `1–4096`자리 자유 입력과 슬라이더(`4–128`) 양방향 연동, `1 / 5 / 10 / 20`개 후보 동시 생성, 항목별 **삽입**·**복사**, **모두 새로고침**, **모두 복사** 제공.
- **문자 집합 & 엔트로피**: 대문자, 소문자, 숫자, 편집 가능한 특수문자 집합, 혼동 문자(`0, O, 1, l, I`) 제외 옵션, 실시간 엔트로피(`bits`) 및 강도 미터 표시.

#### QR 코드 생성 및 읽기 (`qrcode`)
- **오프라인 생성**: 내장 ISO/IEC 18004 인코더(`L / M / Q / H` 오류 복원, `128–1024 px`, 여백·색상 및 실시간 WCAG 대비율 검사), 에디터 선택 영역 불러오기, Wi-Fi 템플릿 생성기(**WPA3 / SAE** 포함), **PNG / SVG / Data URL / Unicode 아트** 저장 및 복사 지원.
- **오프라인 읽기 (`jsqr`)**: 클립보드 붙여넣기(`Ctrl/Cmd+V`), 드래그 앤 드롭, 파일 선택, Data URL 디코딩 지원; 반전 전처리 토글, 인식 영역 표시 및 스마트 콘텐츠 분류(URL, Wi-Fi, UUID, 타임스탬프, JSON, 이메일) 제공.

#### JSON 도구 및 시맨틱 Diff (`json`, `json-diff`)

![JSON 도구 — 우클릭 자동 폴백 및 전체 높이 와이드 패널](./media/demos/json-toolkit.gif)
- **이중 진입점**: 편집기 우클릭 하위 메뉴(`Inline Toolkit: JSON`) 및 명령 팔레트(**선택 영역 우선, 오류 시 전체 문서 자동 폴백**)와 사이드바/전체 높이 와이드 패널 모두 지원.
- **8가지 오프라인 작업**: 포맷팅, 압축, 재귀 키 정렬, 검증(줄/열 및 구조 통계), 이스케이프, 이스케이프 해제, 한 줄 **JSON → Unicode** / **Unicode → JSON**, 16자리 이상 큰 정수 정밀도 경고 및 QR JSON 바로 열기.
- **JSON 시맨틱 Diff (`json-diff`)**: 두 JSON(A vs B)을 **키 순서 무시**, **배열 순서 무시**, **느슨한 타입 비교**, **무시 경로(와일드카드 지원)** 옵션으로 비교하고, **시맨틱 트리** / **정규화 줄 Diff** 전환, 차이 유형 필터링 및 **RFC 6902 JSON Patch** 내보내기 지원.

![JSON 시맨틱 Diff — 트리/줄 비교, 무시 경로 및 RFC 6902 패치](./media/demos/json-diff.png)

#### Base64 인코딩/디코딩 (`base64`)
- UTF-8 안전 변환, **URL-Safe(`-_`)**, **`=` 패딩 생략**, **줄 단위 처리**, `⇅` 방향 전환, 원클릭 `Data URL` 복사 지원.

#### URL 파싱·빌더 및 인코딩/디코딩 (`url-parse`, `url-enc`)

![URL 파싱·빌더 및 대화형 Query 파라미터 표](./media/demos/url-toolkit.png)
- **URL 파싱 / 빌드**: 프로토콜, 호스트, 포트, 경로, 해시를 실시간 양방향 편집하고 대화형 **쿼리 파라미터 표**(A→Z 정렬, JSON 가져오기/내보내기, 플래그 파라미터, 중첩 URL 분석, SPA 해시 라우트 파라미터, 저장 시 인증 정보 자동 마스킹)를 제공합니다.
- **URL 인코딩 / 디코딩**: **`encodeURIComponent`** / **`encodeURI`** 범위 전환, **RFC 3986** 엄격 모드, `+` 공백 옵션, **다중 디코딩**, `⇅` 방향 전환 및 A→Z 정렬·개별 복사·**JSON 복사**를 지원하는 쿼리 파라미터 미리보기 제공.

#### JWT 분석 및 서명 (`jwt`)

![JWT 분석기 — 3색 구간 강조, 클레임 및 로컬 HS256 검증](./media/demos/jwt-inspector.png)
- **오프라인 분석 및 검증**: `Bearer ` 접두사 자동 제거, 3색 구간 강조, 보안·클레임 경고(`alg: none`, `exp` 누락, `exp`/`iat`/`nbf` 밀리초 타임스탬프 오기입), 표준 클레임(`exp` / `iat` / `nbf` / `jti` / `sub`)의 타임스탬프·UUID·JSON 패널 원클릭 연동, 로컬 **HS256 / HS384 / HS512** 서명 검증 지원(Base64 시크릿 지원, 시크릿과 원본 토큰은 디스크에 저장되지 않음).
- **서명 / 생성 모드**: 오프라인에서 Header / Payload를 편집하고 빠른 만료 프리셋(`+15m`, `+1h`, `+24h`, `+7d`)으로 HS256 / HS384 / HS512 토큰을 서명 생성합니다.

#### Crontab 분석 및 다음 실행 계산 (`crontab`)

![Crontab 분석기 — 5/6필드 편집, 자연어 요약 및 즐겨찾기 시간대 비교](./media/demos/crontab-parser.png)
- **5필드 / 6필드 및 매크로**: 표준 5필드(Linux / K8s), 초 포함 6필드(Spring / Quartz), `@daily` / `@hourly` / `@weekly` 매크로를 지원하며 필드 입력 상자 양방향 동기화와 자주 쓰는 프리셋을 제공합니다.
- **자연어 요약 및 DST 정확 스케줄**: 9개 언어 자연어 설명을 생성하고, 모든 IANA 시간대에서 서머타임(DST)을 정확히 반영해 다음 `5 / 10 / 20`회 실행 시각을 계산하며 `★` 즐겨찾기 시간대와 비교할 수 있습니다.

#### Unicode 인코딩/디코딩 (`unicode`)
- `\uXXXX`, ES6 `\u{XXXX}`, `U+XXXX`, HTML `&#xXXXX;` / `&#DDDD;` 상호 변환, 비-ASCII 필터, 대문자 옵션, `⇅` 전환 및 **코드 포인트 / UTF-8 16진수 검사기** 제공.

#### 해시 및 HMAC (`md5`, `sha`)
- 로컬 **MD5**(32/16자리) 및 통합 **SHA**(**SHA-1 / SHA-256 / SHA-512**) 계산, **Hex / Base64** 출력, 대소문자 전환, 선택적 **HMAC** 키 및 실시간 **해시 비교** 지원.

#### 진법 변환 및 비트 연산 (`radix`)

![진법 변환 및 비트 연산 — BigInt 2–62진법, chmod, 엔디안 및 비트 그리드](./media/demos/radix-bitwise.png)
- **임의 정밀도 BigInt 진법 변환**: **2–62진법**(2/8/10/16진 및 사용자 정의 기수) 무손실 변환, 자리 구분·대문자·접두사 옵션 및 Unix **`chmod`** 권한(SUID/SGID/Sticky 포함) 디코딩 지원.
- **고정 폭 정수 및 비트 연산**: **Int / UInt 8 / 16 / 32 / 64비트** 2의 보수 보기, **Big / Little Endian** 바이트 순서, 클릭 토글 **비트 그리드** 및 9가지 비트 연산(`AND`, `OR`, `XOR`, `NOT`, `<<`, `>>`, `>>>`, `ROL`, `ROR`) 제공.

#### 전체 검색, 스마트 감지 및 내장 설정
- **전체 검색**: 현재 표시 언어와 영어로 도구 및 설정 항목을 동시에 검색.
- **스마트 감지**: 패널을 열 때 선택 영역이나 클립보드의 타임스탬프, UUID, JWT 토큰, Crontab 표현식을 감지하여 상단 배너로 안내하거나 자동 입력.
- **내장 설정**: VS Code `settings.json`과 실시간 양방향 동기화, JSON 미리보기, 원클릭 초기화 지원.

---

## 설정 옵션

모든 설정은 `inlineToolkit.*` 네임스페이스 아래에 있으며 내장 설정 탭 또는 VS Code 설정 UI / `settings.json`에서 변경할 수 있습니다:

| 설정 | 타입 | 기본값 | 설명 |
| :--- | :--- | :--- | :--- |
| `inlineToolkit.ui.language` | `string` | `"auto"` | UI 및 호버 미리보기 언어 (`auto`, `en`, `zh-cn`, `zh-tw`, `es`, `ja`, `ko`, `fr`, `pt-br`, `uk`) |
| `inlineToolkit.ui.showCopyToast` | `boolean` | `true` | 복사 또는 삽입 후 알림 토스트 표시 |
| `inlineToolkit.panel.defaultLocation` | `string` | `"sidebar"` | 단축키/명령으로 패널을 열 때 기본 위치 (`sidebar` 또는 `editor`) |
| `inlineToolkit.smartDetect.mode` | `string` | `"banner"` | 타임스탬프/UUID/JWT/Crontab 감지 시 동작 모드 (`banner`, `auto`, `off`) |
| `inlineToolkit.smartDetect.readClipboard` | `boolean` | `true` | 패널 열기 시 스마트 감지를 위한 시스템 클립보드 읽기 허용 |
| `inlineToolkit.hover.enabled` | `boolean` | `true` | 코드 호버 미리보기 활성화 |
| `inlineToolkit.hover.detectTimestamp` | `boolean` | `true` | 호버 시 10/13/16/19자리 타임스탬프 감지 |
| `inlineToolkit.hover.detectUuidV7` | `boolean` | `true` | 호버 시 UUID v7 내장 생성 시각 감지 |
| `inlineToolkit.hover.detectJwt` | `boolean` | `true` | 호버 시 JWT 토큰을 감지하여 클레임과 만료 시각 미리보기 |
| `inlineToolkit.hover.detectCrontab` | `boolean` | `true` | 호버 시 Crontab 표현식을 감지하여 스케줄과 다음 실행 시각 미리보기 |
| `inlineToolkit.hover.timestampYearRange` | `integer[]` | `[2000, 2100]` | 오탐 방지를 위한 유효 UTC 연도 범위 `[최소연도, 최대연도]` |
| `inlineToolkit.hover.excludeLanguages` | `string[]` | `["markdown", "plaintext"]` | 코드 호버 미리보기에서 제외할 파일 언어 ID 목록 |
| `inlineToolkit.time.favoriteTimezones` | `string[]` | `["UTC", "America/New_York", "Asia/Tokyo"]` | 패널과 코드 호버에 연동되는 즐겨찾기 IANA 시간대 |
| `inlineToolkit.time.defaultFormat` | `string` | `"YYYY-MM-DD HH:mm:ss"` | 기본 날짜/시간 형식 템플릿 (`YYYY`, `MM`, `DD`, `HH`, `mm`, `ss`, `SSS`) |
| `inlineToolkit.time.defaultUnit` | `string` | `"ms"` | 빠른 타임스탬프 삽입 및 실시간 시계 기본 단위 (`s` 또는 `ms`) |
| `inlineToolkit.uuid.defaultVersion` | `string` | `"v4"` | 빠른 삽입 기본 UUID 버전 (`v4` 또는 `v7`) |
| `inlineToolkit.uuid.uppercase` | `boolean` | `false` | 빠른 삽입 UUID 대문자 변환 |
| `inlineToolkit.uuid.hyphens` | `boolean` | `true` | 빠른 삽입 UUID 하이픈 포함 |
| `inlineToolkit.uuid.quote` | `string` | `"none"` | 빠른 삽입 UUID 따옴표 스타일 (`none`, `single`, `double`) |
| `inlineToolkit.uuid.multiCursorUnique` | `boolean` | `true` | 다중 커서 삽입 시 커서마다 고유 UUID 생성 |
| `inlineToolkit.password.defaultLength` | `integer` | `20` | 기본 생성 비밀번호 길이 (`1–4096`) |
| `inlineToolkit.password.defaultCandidateCount` | `integer` | `5` | 패널 기본 후보 비밀번호 개수 (`1`, `5`, `10`, `20`) |
| `inlineToolkit.password.excludeAmbiguous` | `boolean` | `true` | 기본적으로 혼동 문자 (`0, O, 1, l, I`) 제외 |
| `inlineToolkit.password.symbols` | `string` | `"!@#$%^&*-_=+"` | 비밀번호 생성용 사용자 지정 특수문자 집합 |

---

## 로드맵

전체 도구 목록에는 **8개 카테고리 / 총 38개 도구**가 계획되어 있습니다 (**v0.6.0에 21개 제공**):

- **시간**: 타임스탬프 *(사용 가능)*, 시간대 변환 *(사용 가능)*, 시간 차이 *(사용 가능)*, 시간 계산 *(사용 가능)*, 시간 정보
- **생성기**: UUID 생성/분석 *(사용 가능)*, 비밀번호 생성 *(사용 가능)*, 랜덤 문자열, 바코드, QR 생성 *(사용 가능)*, QR 읽기 *(사용 가능)*
- **인코딩/디코딩**: JSON 도구 *(사용 가능)*, JSON Diff *(사용 가능)*, Base64 *(사용 가능)*, URL 변환 *(사용 가능)*, JWT *(사용 가능)*, Unicode *(사용 가능)*, HTML 엔티티, ASCII
- **해시**: MD5 *(사용 가능)*, SHA1 *(사용 가능)*, SHA256 *(사용 가능)*, SHA512 *(사용 가능)*
- **암호화**: AES, DES, 3DES, RC4, Rabbit
- **URL**: URL 파싱 *(사용 가능)*
- **수학**: 진법 및 비트 연산 *(사용 가능)*, 삼각함수, 순열/조합, 난수, 소수 판별
- **기타**: Crontab *(사용 가능)*, 단위 변환, 직렬화, 환율 조회 *(추후 네트워크가 필요한 도구는 기본 비활성화·명시적 옵트인 방식)*

---

## 설치 방법

### VS Code Marketplace / Open VSX에서 설치
확장 보기(`Ctrl+Shift+X` / `Cmd+Shift+X`)에서 **`Inline Toolkit`** 을 검색한 뒤 **Install**을 클릭합니다.

### 로컬 `.vsix` 패키지로 설치
1. 명령 팔레트(`Ctrl+Shift+P` / `Cmd+Shift+P`)를 엽니다.
2. **`Extensions: Install from VSIX...`** 를 실행하고 `inline-toolkit-0.6.0.vsix` 파일을 선택합니다.

---

## 로컬 개발 및 빌드

**Node.js 20+** 및 **pnpm**이 필요합니다.

```bash
# 워크스페이스 의존성 설치 (Extension Host + webview-ui 포함)
pnpm install

# Extension Host (esbuild) 및 Webview UI (Vite + Svelte 5 + Tailwind v4) 빌드
pnpm run build

# 단위 테스트 및 일관성 테스트 실행 (Vitest)
pnpm test

# TypeScript 및 Svelte 5 타입 검사
pnpm run typecheck

# .vsix 패키지 생성
pnpm run package
```

빌드 후 프로젝트 루트에서 `code --extensionDevelopmentPath=.` 를 실행해 Extension Development Host 창을 띄우거나, 생성된 `.vsix`를 설치하여 테스트할 수 있습니다.

---

## 개인정보 보호

- **네트워크 요청 없음**: 외부 HTTP/WebSocket 통신을 전혀 수행하지 않으며 모든 리소스가 로컬에 번들링되어 있습니다.
- **클립보드 접근**: 패널을 열 때 `inlineToolkit.smartDetect.readClipboard`가 활성화된 경우에만 스마트 감지 목적으로 클립보드를 읽습니다 (설정에서 언제든 끌 수 있습니다).
- **민감 데이터 메모리 전용 보관**: HMAC 키와 JWT 시크릿은 Webview 메모리에서만 유지되며, 작업 중인 JWT 토큰·URL 인증 정보·대용량 버퍼(`>32 KB`) 역시 현재 세션의 Extension Host RAM에만 보관되고 디스크(`globalState` / `webview.setState`)에 기록되지 않습니다.

---

## 라이선스

[MIT](./LICENSE)
