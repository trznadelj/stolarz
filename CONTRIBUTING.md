# Współpraca przy Stolarzu (CONTRIBUTING)

Krótki przewodnik dla kontrybutorów. Architektura: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Model danych: [docs/DATA-MODEL.md](docs/DATA-MODEL.md).

## Zasady

- **Teksty PL/EN w parze** — każdy nowy tekst UI dodawaj do `public/js/i18n.js` w obu językach (te same klucze w PL i EN; test `i18n.test.mjs` pilnuje parytetu).
- **Ceny tylko w `public/js/pricing.js`** — nie wpisuj kwot w innych modułach ani w szablonach.
- **Bez cen zakupu i danych osobowych (PII) w publicznym JS** — frontend jest publiczny; dane wrażliwe należą do backendu.
- **Bez nowych zależności runtime** — aplikacja działa z vendored `three` (`public/vendor/`) i bez CDN; nowe biblioteki tylko wyjątkowo i po uzgodnieniu. `puppeteer-core` jest wyłącznie devDependency do testów/ikon.
- **Bez zmian zachowania przy porządkach** — refaktor/dokumentacja nie może zmieniać działania aplikacji.
- **Nieznane pola projektu** — jeśli dodajesz nowe pole do stanu projektu, dopisz je do `KNOWN_FIELDS` w `public/js/project-schema.js`, `serializeProject`/`applyProjectData` w `store.js` i opisz w `docs/DATA-MODEL.md`.
- **Committed message** po polsku z numerem zadania: `S201: opis (S201, AI-assisted)`. Commituj tylko swoje zmiany; bez pusha bez polecenia.

## Nowy szablon mebla

1. Utwórz `public/js/templates/<nazwa>.js`:
   ```js
   import { t as tr } from '../i18n.js';
   export const kind = 'moj-szablon';
   export const icon = '🧰';
   export function label() { return tr('tpl.mojSzablon'); }
   export const defaults = { materialId: null, width: 600, height: 720, depth: 300, thickness: 18, doors: 1, shelfCount: 1 };
   ```
2. Zaimportuj moduł w `public/js/templates.js` i zarejestruj w `TEMPLATES` (obok `szafka`, `szafa`, ...). Generator `generate(cfg)` zwraca listę elementów (płyty, drzwi, szuflady) w układzie lokalnym; grupę i pozycję składa `templates.generateFor`.
3. Dodaj klucze `tpl.*` w `i18n.js` (PL + EN). Ikona: jeśli nowa — `public/icons/`.
4. Test: `scripts/tests/<nazwa>.test.mjs` (czysta logika — trafi automatycznie do `npm test`).

## Nowa dekoracja / model

1. Model GLB do `public/models/` (lub proceduralna funkcja w `public/js/props.js` / `appliances.js` dla AGD).
2. Wpis w `DECORATIONS` w `public/js/decorations.js`:
   ```js
   { id: 'moja-dekoracja', labelKey: 'dec.mojaDekoracja', icon: '🪴', model: 'moja-dekoracja.glb', width: 300, height: 600, depth: 300, keywords: 'roślina doniczka' }
   ```
   Dla sprzętu proceduralnego: `proc: 'faucet'` itd. (zamiast `model`).
3. Klucz `dec.*` w `i18n.js` (PL + EN). Jeśli model ma wariant render/live — `scripts/render-*.mjs` i `LAMP_MODELS`/lista renderów w `decorations.js`.
4. Licencję/model źródło dopisz do `THIRD_PARTY_NOTICES.md`.

## Nowe pomieszczenie przykładowe

1. `ROOM_PRESETS` + `SAMPLE_STYLE` (lub `MIESZKANIE_STYLE`) w `public/js/rooms-data.js`.
2. Umeblowanie w `ROOM_FURNISH[nazwa]`: `{ kind, x, z, ry, material, overrides? }` dla mebli, `{ dec, x, z, y?, ry?, w?, h?, d?, ... }` dla dekoracji.
3. Otwory w `ROOM_OPENINGS[nazwa]`; dla większych układów `planWalls`/`planLabels`.
4. Slug demo w `app.js` (mapa `?demo=`), ikona w `public/icons/rooms/` (`scripts/render-room-icons.mjs`), ewentualnie test w `scripts/tests/`.
5. Wymiary mebli nie powinny wchodzić w ściany ani blokować przejść (patrz `docs/design-checklist.md`).

## Nowy test

- Po prostu plik `scripts/tests/<co>.test.mjs` — `npm test` (fast) i `npm run test:batch` (wszystkie) same go znajdą (`scripts/run-tests.mjs`). Bez rejestracji w `package.json`.
- `npm test` = lekka czysta logika (bez three.js/DOM/Chrome/serwera). Test wymagający przeglądarki oznacz `// @browser` w pierwszych linijkach — fast go pominie. Testy three.js/serwera, które mają iść tylko w batch, dodaj do `SKIP_FAST` w `scripts/run-tests.mjs`.
- Import modułów: `import * as x from '../../public/js/x.js';` (loader w `register-loader.mjs` mapuje `three` na vendor i stubuje `scene.js`). Przykłady: `scripts/tests/s197-floor-library.test.mjs`, `s201-repo-structure.test.mjs`.

## Hooki git (S466)

```bash
git config core.hooksPath .githooks
```

- `.githooks/pre-commit` (<2 s): limity długości (`public/app.js` < 5400, `public/js/scene.js` < 5100, `public/js/templates.js` < 2400, `public/js/appliances.js` < 3150), `node --check` stagingowanych `.js`/`.mjs`.
- `public/sw.js`: commit deva jest odrzucany przez `.githooks/commit-msg`, chyba że komunikat commita zawiera `sw` i `bump` (np. `chore(sw): bump cache po S467`). SW bumpuje Frodo przez `gen-sw`.
- Wyłączenie: `SKIP_HOOKS=1 git commit ...`.

## Uruchamianie

```bash
npm install
npm start          # http://localhost:3000
npm test           # fast (czysta logika)
node scripts/run-tests.mjs --changed  # S466: tylko testy powiązane z git diff main...HEAD (fallback: pełny batch)
npm run test:batch # wszystkie testy node
npm run test:daily # batch + smoke + e2e (przed push)
```
