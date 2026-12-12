# Inline Toolkit

[English](./README.md) | [简体中文](./README.zh-CN.md) | [繁體中文](./README.zh-TW.md) | [Español](./README.es.md) | [日本語](./README.ja.md) | [한국어](./README.ko.md) | Français | [Português (Brasil)](./README.pt-BR.md) | [Українська](./README.uk.md)

**Boîte à outils VS Code 100 % hors ligne et ultra-légère (DevTools et utilitaires quotidiens)** avec aperçus au survol dans le code, insertion multi-curseur et double panneau Barre latérale / Onglet éditeur large.

Conçue pour **VS Code (`>= 1.85.0`)** et compatible avec les éditeurs **Open VSX** (**Cursor**, **Windsurf**, **VSCodium**).

---

![Aperçu d’Inline Toolkit](./media/demos/overview.png)

## Pourquoi Inline Toolkit ?

- **100 % hors ligne et respect de la vie privée** — Zéro requête réseau, zéro télémétrie, CSP Webview stricte (`default-src 'none'`). Tous les calculs sont locaux.
- **Flux natif dans l’éditeur** — Survolez les horodatages ou les UUID v7 directement dans votre code pour prévisualiser, copier, remplacer par ISO 8601 sur place ou ouvrir dans le panneau ; insérez des valeurs sur plusieurs curseurs en un raccourci.
- **Double panneau latéral et large** — Pensé d’abord pour la barre latérale (`280px–360px`), avec agrandissement en un clic vers un onglet éditeur large sur deux colonnes et héritage automatique des thèmes Clair / Sombre / Contraste élevé.
- **Ultra-léger et rapide** — Extension Host compilé en un seul fichier (`esbuild`) + Webview Svelte 5 Runes avec découpage paresseux par outil et par langue.
- **9 langues intégrées** — English (`en`), 简体中文 (`zh-cn`), 繁體中文 (`zh-tw`), Español (`es`), 日本語 (`ja`), 한국어 (`ko`), Français (`fr`), Português (Brasil) (`pt-br`) et Українська (`uk`).

---

## Fonctionnalités (v0.4.0)

### 1. Aperçu au survol du code (Inline Hover)

![Aperçu au survol et remplacement ISO 8601](./media/demos/hover-preview.gif)
- **Horodatages (`10 / 13 / 16 / 19` chiffres)** : survolez les horodatages Unix en secondes, millisecondes, microsecondes ou nanosecondes (filtrés par `inlineToolkit.hover.timestampYearRange`, par défaut `[2000, 2100]`, pour éviter les faux positifs) pour voir l’heure locale, UTC ISO 8601, vos fuseaux favoris et les actions **Copier local**, **Remplacer ISO** et **Ouvrir panneau**.
- **UUID v7** : survolez les littéraux UUID v7 RFC 9562 pour décoder l’horodatage intégré avec un lien **Inspecter dans le panneau**.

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

- **Horodatage (`timestamp`)** : horloge Unix en direct avec pause/reprise, conversion bidirectionnelle `TS ↔ Date` (`s / ms / μs / ns` avec `BigInt`), sélecteur IANA complet et inversion `⇅`.
- **Fuseaux horaires (`timezone`)** : comparaison sur toute la base IANA, recherche en 9 langues et synchronisation `★` avec les paramètres et le survol.
- **UUID (`uuid`)** : génération par lots (`1–100`) v4 / v7 (RFC 9562) et analyse/vérification avec extraction d’horodatage v7.
- **Mot de passe (`password`)** : génération CSPRNG sans biais (`1–4096`), multi-candidats (`1 / 5 / 10 / 20`), symboles personnalisés et calcul d’entropie (`bits`).
- **Code QR (`qrcode`)** : générateur ISO/IEC 18004 hors ligne (PNG, SVG, Data URL, Art Unicode, Wi-Fi, contrôle WCAG) et lecteur hors ligne (`jsqr`) avec collage (`Ctrl/Cmd+V`), glisser-déposer et inversion de couleurs.

![Outil JSON — menu contextuel avec repli auto et panneau pleine hauteur](./media/demos/json-toolkit.gif)

- **Outil JSON (`json`)** : double entrée (sous-menu contextuel `Inline Toolkit: JSON` avec sélection prioritaire + repli automatique sur le document complet, et panneau latéral/large pleine hauteur) avec 8 opérations hors ligne (formater, minifier, trier les clés, valider, échapper, déséchapper, JSON ↔ Unicode sur une ligne) et alerte grands entiers.
- **Base64 (`base64`)** : encodage/décodage UTF-8, URL-Safe (`-_`), sans `=`, ligne par ligne et copie `Data URL`.
- **Codec URL (`url-enc`)** : modes `encodeURIComponent` / `encodeURI`, gestion `+` pour les espaces et aperçu des paramètres Query.
- **Unicode (`unicode`)** : conversion `\uXXXX`, `\u{XXXX}`, `U+XXXX`, entités HTML `&#xXXXX;` / `&#DDDD;` et inspecteur de points de code / UTF-8.
- **Hachage et HMAC (`md5`, `sha`)** : calcul local MD5 (32 / 16 car.), SHA-1 / SHA-256 / SHA-512, sortie Hex / Base64, HMAC optionnel et comparaison en direct.

---

## Configuration

Tous les paramètres se trouvent sous l’espace de noms `inlineToolkit.*` et peuvent être modifiés dans l’onglet Paramètres intégré ou dans les paramètres natifs de VS Code / `settings.json` :

| Paramètre | Type | Défaut | Description |
| :--- | :--- | :--- | :--- |
| `inlineToolkit.ui.language` | `string` | `"auto"` | Langue d’affichage (`auto`, `en`, `zh-cn`, `zh-tw`, `es`, `ja`, `ko`, `fr`, `pt-br`, `uk`) |
| `inlineToolkit.ui.showCopyToast` | `boolean` | `true` | Afficher une notification après la copie ou l’insertion d’une valeur |
| `inlineToolkit.panel.defaultLocation` | `string` | `"sidebar"` | Emplacement d’ouverture par défaut (`sidebar` ou `editor`) |
| `inlineToolkit.smartDetect.mode` | `string` | `"banner"` | Comportement à la détection d’un horodatage/UUID (`banner`, `auto`, `off`) |
| `inlineToolkit.smartDetect.readClipboard` | `boolean` | `true` | Autoriser la lecture du presse-papiers à l’ouverture du panneau |
| `inlineToolkit.hover.enabled` | `boolean` | `true` | Activer les aperçus au survol dans le code |
| `inlineToolkit.hover.detectTimestamp` | `boolean` | `true` | Détecter les horodatages 10/13/16/19 chiffres au survol |
| `inlineToolkit.hover.detectUuidV7` | `boolean` | `true` | Détecter l’horodatage intégré des UUID v7 au survol |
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

---

## Feuille de route

Le répertoire prévoit **8 catégories / 36 outils** (**14 disponibles en v0.4.0**) :
- **Temps** : Horodatage *(Disponible)*, Fuseaux *(Disponible)*, Infos temps, Diff. temps, Calcul temps
- **Générateurs** : UUID *(Disponible)*, Mot de passe *(Disponible)*, Chaîne aléatoire, Code-barres, Générateur QR *(Disponible)*, Lecteur QR *(Disponible)*
- **Encodage / Décodage** : Outil JSON *(Disponible)*, Base64 *(Disponible)*, Codec URL *(Disponible)*, Unicode *(Disponible)*, Entités HTML, ASCII
- **Hachage** : MD5 *(Disponible)*, SHA1 *(Disponible)*, SHA256 *(Disponible)*, SHA512 *(Disponible)*
- **Crypto** : AES, DES, 3DES, RC4, Rabbit · **URL** : Analyseur URL · **Maths** : Conversion base, Trigonométrie, Perm. & Comb., Nombre aléatoire, Primalité · **Autre** : Crontab, Convertisseur d’unités, Sérialisation, Taux de change

---

## Installation et développement

Recherchez **`Inline Toolkit`** sur VS Code Marketplace / Open VSX ou installez `inline-toolkit-0.4.0.vsix` via **`Extensions: Install from VSIX...`**.

```bash
pnpm install && pnpm run build && pnpm test && pnpm run typecheck && pnpm run package
```

## Licence

[MIT](./LICENSE)
