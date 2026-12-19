# Inline Toolkit

[English](./README.md) | [简体中文](./README.zh-CN.md) | [繁體中文](./README.zh-TW.md) | [Español](./README.es.md) | [日本語](./README.ja.md) | [한국어](./README.ko.md) | Français | [Português (Brasil)](./README.pt-BR.md) | [Українська](./README.uk.md)

**Boîte à outils VS Code 100 % hors ligne et ultra-légère (DevTools et utilitaires quotidiens)** avec aperçus au survol dans le code, insertion multi-curseur et double panneau Barre latérale / Onglet éditeur large.

Conçue pour **VS Code (`>= 1.85.0`)** et compatible avec les éditeurs **Open VSX** (**Cursor**, **Windsurf**, **VSCodium**).

---

![Aperçu d’Inline Toolkit](./media/demos/overview.png)

## Pourquoi Inline Toolkit ?

- **100 % hors ligne et respect de la vie privée** — Zéro requête réseau, zéro télémétrie, CSP Webview stricte (`default-src 'none'`). Tous les calculs sont locaux.
- **Flux natif dans l’éditeur** — Survolez les horodatages, UUID v7, jetons JWT ou expressions Crontab directement dans votre code pour prévisualiser, copier, remplacer par ISO 8601 sur place ou ouvrir dans le panneau ; insérez des valeurs sur plusieurs curseurs en un raccourci.
- **Double panneau latéral et large** — Pensé d’abord pour la barre latérale (`280px–360px`), avec agrandissement en un clic vers un onglet éditeur large sur deux colonnes et héritage automatique des thèmes Clair / Sombre / Contraste élevé.
- **Ultra-léger et rapide** — Extension Host compilé en un seul fichier (`esbuild`) + Webview Svelte 5 Runes avec découpage paresseux par outil et par langue.
- **9 langues intégrées** — English (`en`), 简体中文 (`zh-cn`), 繁體中文 (`zh-tw`), Español (`es`), 日本語 (`ja`), 한국어 (`ko`), Français (`fr`), Português (Brasil) (`pt-br`) et Українська (`uk`).

---

## Fonctionnalités (v0.6.0)

### 1. Aperçu au survol du code (Inline Hover)

![Aperçu au survol et remplacement ISO 8601](./media/demos/hover-preview.gif)
- **Horodatages (`10 / 13 / 16 / 19` chiffres)** : survolez les horodatages Unix en secondes, millisecondes, microsecondes ou nanosecondes (filtrés par `inlineToolkit.hover.timestampYearRange`, par défaut `[2000, 2100]`, pour éviter les faux positifs) pour voir l’heure locale, UTC ISO 8601, vos fuseaux favoris et les actions **Copier local**, **Remplacer ISO** et **Ouvrir panneau**.
- **UUID v7** : survolez les littéraux UUID v7 RFC 9562 pour décoder l’horodatage intégré avec un lien **Inspecter dans le panneau**.
- **Jetons JWT** : survolez les chaînes JWT pour voir `alg`, `sub`, `exp` et l’état d’expiration avec **Copier Payload** et **Ouvrir panneau**.
- **Expressions Crontab** : survolez les expressions Cron à 5/6 champs ou macros (`@daily`, `@hourly`) pour voir la description localisée et les 3 prochaines exécutions avec **Copier le sens** et **Ouvrir panneau**.
- **Support lecture seule Git Diff** : les aperçus au survol fonctionnent aussi dans les vues Git Diff (schéma `git:`), en masquant automatiquement les actions d’écriture comme **Remplacer ISO**.

### 2. Commandes rapides et insertion multi-curseur
| Commande | ID de commande | Raccourci par défaut | Description |
| :--- | :--- | :--- | :--- |
| **Inline Toolkit : Ouvrir le panneau** | `inlineToolkit.openPanel` | `Ctrl+Alt+Shift+T` / `Cmd+Alt+Shift+T` | Ouvre le panneau à l’emplacement par défaut avec détection intelligente |
| **Inline Toolkit : Ouvrir dans un onglet éditeur large** | `inlineToolkit.openWidePanel` | — | Ouvre ou active l’onglet éditeur large sur deux colonnes |
| **Inline Toolkit : Insérer l’horodatage actuel** | `inlineToolkit.insertTimestamp` | — | Insère l’horodatage Unix actuel (`s` ou `ms`) aux curseurs |
| **Inline Toolkit : Insérer un UUID** | `inlineToolkit.insertUuid` | — | Insère un UUID v7 ou v4 aux curseurs (unique par curseur en option) |
| **Inline Toolkit : Insérer un mot de passe fort** | `inlineToolkit.insertPassword` | — | Génère et insère un ou plusieurs mots de passe forts CSPRNG |
| **Inline Toolkit : Formater / Minifier / Trier JSON** | `inlineToolkit.json.prettify` / `inlineToolkit.json.minify` / `inlineToolkit.json.sortByKey` | — | Formate, minifie ou trie les clés JSON (sélection prioritaire, repli auto sur tout le document) |
| **Inline Toolkit : Échapper / Déséchapper / Unicode JSON** | `inlineToolkit.json.escape` / `inlineToolkit.json.unescape` / `inlineToolkit.json.toUnicode` / `inlineToolkit.json.fromUnicode` | — | Échappe/déséchappe des chaînes JSON ou convertit les séquences `\uXXXX` sur une ligne |
| **Inline Toolkit : Valider / Ouvrir dans le panneau JSON** | `inlineToolkit.json.validate` / `inlineToolkit.json.openInPanel` | — | Valide la sélection ou le document, ou l’ouvre directement dans le panneau JSON |

### 3. Outils du panneau

![UUID multi-curseur, QR hors ligne et panneau large](./media/demos/tools-showcase.gif)

- **Horodatage, Différence et Calcul (`timestamp`, `time-diff`, `time-calc`)** : conversion bidirectionnelle `TS ↔ Date` (`s / ms / μs / ns` avec `BigInt`), horloge Unix en direct avec pause/reprise, sélecteur IANA complet, calcul de **Différence temporelle (A ↔ B)** (calendrier, jours ouvrés, durée ISO 8601) et **Ajout/Soustraction (± Décalage)** avec préréglages TTL.

![Différence temporelle (A ↔ B) et Ajout/Soustraction (± Décalage)](./media/demos/time-diff-calc.png)
- **Fuseaux horaires (`timezone`)** : comparaison sur toute la base IANA, recherche en 9 langues et synchronisation `★` avec les paramètres et le survol.
- **UUID (`uuid`)** : génération par lots (`1–100`) v4 / v7 (RFC 9562) et analyse/vérification avec extraction d’horodatage v7.
- **Mot de passe (`password`)** : génération CSPRNG sans biais (`1–4096`), multi-candidats (`1 / 5 / 10 / 20`), symboles personnalisés et calcul d’entropie (`bits`).
- **Code QR (`qrcode`)** : générateur ISO/IEC 18004 hors ligne (PNG, SVG, Data URL, Art Unicode, Wi-Fi dont **WPA3 / SAE**, contrôle WCAG) et lecteur hors ligne (`jsqr`) avec collage (`Ctrl/Cmd+V`), glisser-déposer et inversion de couleurs.

![Outil JSON — menu contextuel avec repli auto et panneau pleine hauteur](./media/demos/json-toolkit.gif)

- **Outil JSON & Diff sémantique (`json`, `json-diff`)** : double entrée (sous-menu contextuel `Inline Toolkit: JSON` avec sélection prioritaire + repli automatique sur le document complet, et panneau latéral/large pleine hauteur), 8 opérations hors ligne (formater, minifier, trier les clés, valider, échapper, déséchapper, JSON ↔ Unicode sur une ligne), alerte grands entiers, et **Diff JSON sémantique** (ignorer ordre clés/tableaux, typage souple, chemins ignorés, vues Arbre/Lignes, export **RFC 6902 JSON Patch**).

![JSON Diff sémantique — Arbre/Lignes, chemins ignorés et Patch RFC 6902](./media/demos/json-diff.png)
- **Base64 (`base64`)** : encodage/décodage UTF-8, URL-Safe (`-_`), sans `=`, ligne par ligne et copie `Data URL`.
- **URL Analyseur & Codec (`url-parse`, `url-enc`)** : édition bidirectionnelle des composants d’URL, tableau de paramètres Query (tri A→Z, import/export JSON, URLs imbriquées, hash SPA, masquage des identifiants) et encodage/décodage `encodeURIComponent` / `encodeURI` / RFC 3986 / multi-couches.

![Analyseur / Constructeur URL et paramètres Query interactifs](./media/demos/url-toolkit.png)

- **JWT (`jwt`)** : inspection et signature locales (`HS256 / HS384 / HS512`, retrait automatique de `Bearer `, alertes `alg: none` / `exp` / horodatages en millisecondes, liens vers Horodatage/UUID/JSON, secret en mémoire uniquement).

![Inspecteur JWT — segments 3 couleurs, claims et vérification HS256 hors ligne](./media/demos/jwt-inspector.png)

- **Crontab (`crontab`)** : expressions 5 champs (Linux/K8s), 6 champs (Spring/Quartz) et macros (`@daily`, etc.), description en 9 langues, prochaines `5 / 10 / 20` exécutions compatibles DST sur tout fuseau IANA et comparaison avec les fuseaux favoris `★`.

![Analyseur Crontab — grille 5/6 champs, résumé et fuseaux favoris](./media/demos/crontab-parser.png)
- **Unicode (`unicode`)** : conversion `\uXXXX`, `\u{XXXX}`, `U+XXXX`, entités HTML `&#xXXXX;` / `&#DDDD;` et inspecteur de points de code / UTF-8.
- **Hachage et HMAC (`md5`, `sha`)** : calcul local MD5 (32 / 16 car.), SHA-1 / SHA-256 / SHA-512, sortie Hex / Base64, HMAC optionnel et comparaison en direct.
- **Bases & Opérations binaires (`radix`)** : convertisseur BigInt **Base 2–62** avec `chmod` (SUID/SGID/Sticky), vues **Int / UInt 8 / 16 / 32 / 64 bits** & **Big / Little Endian**, grille de bits interactive et 9 opérations bit à bit (`AND`, `OR`, `XOR`, `NOT`, `<<`, `>>`, `>>>`, `ROL`, `ROR`).

![Bases & Bitwise — BigInt Base 2–62, chmod, Endianness et grille de bits](./media/demos/radix-bitwise.png)

---

## Configuration

Tous les paramètres se trouvent sous l’espace de noms `inlineToolkit.*` et peuvent être modifiés dans l’onglet Paramètres intégré ou dans les paramètres natifs de VS Code / `settings.json` :

| Paramètre | Type | Défaut | Description |
| :--- | :--- | :--- | :--- |
| `inlineToolkit.ui.language` | `string` | `"auto"` | Langue d’affichage (`auto`, `en`, `zh-cn`, `zh-tw`, `es`, `ja`, `ko`, `fr`, `pt-br`, `uk`) |
| `inlineToolkit.ui.showCopyToast` | `boolean` | `true` | Afficher une notification après la copie ou l’insertion d’une valeur |
| `inlineToolkit.panel.defaultLocation` | `string` | `"sidebar"` | Emplacement d’ouverture par défaut (`sidebar` ou `editor`) |
| `inlineToolkit.smartDetect.mode` | `string` | `"banner"` | Comportement à la détection d’un horodatage/UUID/JWT/Crontab (`banner`, `auto`, `off`) |
| `inlineToolkit.smartDetect.readClipboard` | `boolean` | `true` | Autoriser la lecture du presse-papiers à l’ouverture du panneau |
| `inlineToolkit.hover.enabled` | `boolean` | `true` | Activer les aperçus au survol dans le code |
| `inlineToolkit.hover.detectTimestamp` | `boolean` | `true` | Détecter les horodatages 10/13/16/19 chiffres au survol |
| `inlineToolkit.hover.detectUuidV7` | `boolean` | `true` | Détecter l’horodatage intégré des UUID v7 au survol |
| `inlineToolkit.hover.detectJwt` | `boolean` | `true` | Détecter les jetons JWT au survol (claims et expiration) |
| `inlineToolkit.hover.detectCrontab` | `boolean` | `true` | Détecter les expressions Crontab au survol (planning et prochaines exécutions) |
| `inlineToolkit.hover.timestampYearRange` | `integer[]` | `[2000, 2100]` | Plage d’années UTC valide `[minYear, maxYear]` pour le survol d’horodatage |
| `inlineToolkit.hover.excludeLanguages` | `string[]` | `["markdown", "plaintext"]` | Identifiants de langage exclus des aperçus au survol |
| `inlineToolkit.time.favoriteTimezones` | `string[]` | `["UTC", "America/New_York", "Asia/Tokyo"]` | Fuseaux IANA favoris synchronisés entre le panneau et le survol |
| `inlineToolkit.time.defaultFormat` | `string` | `"YYYY-MM-DD HH:mm:ss"` | Modèle de format par défaut (`YYYY`, `MM`, `DD`, `HH`, `mm`, `ss`, `SSS`) |
| `inlineToolkit.time.defaultUnit` | `string` | `"ms"` | Unité par défaut pour l’insertion rapide et l’horloge (`s` ou `ms`) |
| `inlineToolkit.uuid.defaultVersion` | `string` | `"v4"` | Version UUID par défaut pour l’insertion rapide (`v4` ou `v7`) |
| `inlineToolkit.uuid.uppercase` | `boolean` | `false` | Formater les UUID insérés rapidement en majuscules |
| `inlineToolkit.uuid.hyphens` | `boolean` | `true` | Inclure les tirets dans les UUID insérés rapidement |
| `inlineToolkit.uuid.quote` | `string` | `"none"` | Style de guillemets (`none`, `single`, `double`) |
| `inlineToolkit.uuid.multiCursorUnique` | `boolean` | `true` | Générer un UUID distinct par curseur en insertion multi-curseur |
| `inlineToolkit.password.defaultLength` | `integer` | `20` | Longueur par défaut des mots de passe (`1–4096`) |
| `inlineToolkit.password.defaultCandidateCount` | `integer` | `5` | Nombre de candidats par défaut (`1`, `5`, `10`, `20`) |
| `inlineToolkit.password.excludeAmbiguous` | `boolean` | `true` | Exclure les caractères ambigus (`0, O, 1, l, I`) par défaut |
| `inlineToolkit.password.symbols` | `string` | `"!@#$%^&*-_=+"` | Jeu personnalisé de symboles pour la génération de mots de passe |

---

## Confidentialité

- **Zéro requête réseau** : Inline Toolkit n’effectue aucun appel HTTP/WebSocket externe et embarque toutes ses ressources localement.
- **Accès au presse-papiers** : lit le presse-papiers uniquement à l’ouverture du panneau **et** si `inlineToolkit.smartDetect.readClipboard` est activé (`true` par défaut ; désactivable à tout moment dans les Paramètres).
- **État sensible uniquement en mémoire** : les clés HMAC et secrets JWT restent en mémoire Webview ; les jetons JWT actifs, identifiants URL et tampons volumineux (`>32 Ko`) restent uniquement en RAM de session et ne sont jamais écrits sur disque.

---

## Feuille de route

Le répertoire prévoit **8 catégories / 38 outils** (**21 disponibles en v0.6.0**) :
- **Temps** : Horodatage *(Disponible)*, Fuseaux *(Disponible)*, Diff. temps *(Disponible)*, Calcul temps *(Disponible)*, Infos temps
- **Générateurs** : UUID *(Disponible)*, Mot de passe *(Disponible)*, Chaîne aléatoire, Code-barres, Générateur QR *(Disponible)*, Lecteur QR *(Disponible)*
- **Encodage / Décodage** : Outil JSON *(Disponible)*, JSON Diff *(Disponible)*, Base64 *(Disponible)*, Codec URL *(Disponible)*, JWT *(Disponible)*, Unicode *(Disponible)*, Entités HTML, ASCII
- **Hachage** : MD5 *(Disponible)*, SHA1 *(Disponible)*, SHA256 *(Disponible)*, SHA512 *(Disponible)*
- **Crypto** : AES, DES, 3DES, RC4, Rabbit · **URL** : Analyseur URL *(Disponible)* · **Maths** : Bases & Bitwise *(Disponible)*, Trigonométrie, Perm. & Comb., Nombre aléatoire, Primalité · **Autre** : Crontab *(Disponible)*, Convertisseur d’unités, Sérialisation, Taux de change

---

## Installation et développement

Recherchez **`Inline Toolkit`** sur VS Code Marketplace / Open VSX ou installez `inline-toolkit-0.6.0.vsix` via **`Extensions: Install from VSIX...`**.

```bash
pnpm install && pnpm run build && pnpm test && pnpm run typecheck && pnpm run package
```

## Licence

[MIT](./LICENSE)
