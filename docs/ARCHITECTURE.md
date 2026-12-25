# Architektura Stolarza

Dokument dla kontrybutorów: gdzie co leży, jak działa stan, jak uruchomić testy.
Model danych projektu opisuje [DATA-MODEL.md](DATA-MODEL.md), zasady współpracy — [../CONTRIBUTING.md](../CONTRIBUTING.md).

## Mapa repozytorium

```
server.js                 # serwer statyczny + API (projekty, zlecenia) — Node >= 22.5
server/                   # pomoce serwera: render.js (headless render), tls-config.js
public/                   # frontend (serwowany statycznie, PWA)
  index.html              # główny UI (canvas 3D, panele, menu)
  app.js                  # bootstrap: spina moduły, zdarzenia UI, tryby pracy, przykłady
  style.css
  sw.js                   # service worker (offline, generowany przez scripts/gen-sw.mjs)
  manifest.json
  cut.html / assembly.html / rozkroj-plyt.html / ...   # samodzielne strony narzędzi
  js/                     # moduły ES domenowe (patrz niżej)
    store.js              # wspólny stan, undo/redo, hooki, fabryki elementów, serialize/apply
    scene.js              # scena three.js, budowa meshy z elementów, itd.
    interaction.js        # mysz/klawiatura, zaznaczanie, przesuwanie, obrót
    templates.js + templates/  # szablony mebli (kind/icon/label/defaults) + generatory
    rooms-data.js         # przykładowe pomieszczenia: wymiary, meble, dekoracje, style, otwory
    decorations.js        # katalog dekoracji/modeli/AGD (DECORATIONS)
    appliances.js, props.js, cabinet-model.js, cabinet-presets.js, kitchen.js ...
    bom.js, cut.js, pricing.js, quote.js, production.js, production-package.js, versioning.js, measurement.js
    floor-library.js      # presety podłóg (panele/płytki/mikrocement/jodełka)
    i18n.js               # teksty PL/EN (parytet kluczy!)
    project-schema.js     # schemat projektu: wersja, normalizacja, migracje (S201)
    constants.js          # wspólne stałe domenowe (typy elementów, tryby, rodzaje materiałów)
    package.json          # {"type":"module"} — konieczne, by Node importował public/js/*.js jako ESM
  vendor/                 # biblioteki trzecie (three r160 + addony, bvh-csg, mesh-bvh, pathtracer, transformers) — patrz vendor/README.md
  models/ icons/ share/   # modele GLB, ikony, assety podglądu HDRI
  js/templates/           # po jednym module na szablon mebla
scripts/
  run-tests.mjs           # auto-discovery i uruchamianie testów (--fast / --batch)
  tests/                  # testy node --test (*.test.mjs), loader.mjs, register-loader.mjs, stubs/, fixtures/
  *.mjs                   # skrypty pomocnicze: smoke, e2e, generowanie ikon, sw, itd.
docs/                     # dokumentacja (ARCHITECTURE.md, DATA-MODEL.md, wiki/, renders/)
```

**Repo offline:** pipeline eksportu GLB → HDRI → fotki → manifest (`public/share/<id>/`) żyje w osobnym, prywatnym repozytorium `stolarz-offline` — nie ma go tutaj.

### Moduły domenowe — skrót

| Obszar | Moduły |
|---|---|
| Stan i historia | `store.js` (stan, `undoStack`/`redoStack`, `hooks`), `project-schema.js` |
| Scena 3D / geometria | `scene.js`, `scene-geometry.js`, `scene-materials.js`, `scene-edges.js`, `scene-handles.js`, `wall-geometry.js`, `plan*.js` |
| Meble | `cabinet.js`, `cabinet-model.js`, `cabinet-core.js`, `cabinet-presets.js`, `templates.js`, `templates/*` |
| Kuchnia / szafy | `kitchen.js`, `wardrobe.js`, `wardrobe-wizard.js`, `sliding-systems.js`, `drawer-systems.js` |
| Wycena i produkcja | `bom.js`, `cut.js`, `pricing.js`, `quote.js`, `quote-variants.js`, `production.js`, `production-package.js`, `working-drawing.js`, `drilling*.js` |
| Wersjonowanie i pomiar | `versioning.js`, `measurement.js`, `share-view.js` |
| Rzut 2D | `plan.js`, `plan-ui.js`, `plan-render.js`, `plan-openings.js`, `plan-dxf.js`, `plan-dxf-import.js`, `plan-elevations.js` |
| Podłogi | `floor-library.js` (presety), `scene.js` (materiał podłogi) |

## Bootstrap i testy

```bash
npm install
npm start          # node server.js → http://localhost:3000
npm test           # fast: lekkie testy czystej logiki (~514 testów)
npm run test:batch # wszystkie scripts/tests/*.test.mjs (three.js, rooms, serwer, ...)
npm run test:daily # batch + smoke (Chrome) + e2e
```

**Auto-discovery testów (S201):** `npm test` i `npm run test:batch` wołają `scripts/run-tests.mjs`, który sam znajduje `scripts/tests/*.test.mjs`. Nowy test = po prostu nowy plik w `scripts/tests/` (bez ręcznej rejestracji w `package.json`). Test wymagający Chrome/puppeteera oznacz w pierwszych linijkach komentarzem `// @browser` — tryb fast go pominie. Lista `SKIP_FAST` w `scripts/run-tests.mjs` zawiera starsze testy wymagające three.js/serwera/sieci (uruchamiane w batch). Podgląd listy: `node scripts/run-tests.mjs --fast --list`.

Loader testów (`scripts/tests/register-loader.mjs` → `loader.mjs`) mapuje `three` na `public/vendor/three/three.module.js`, `three-bvh-csg`/`three-mesh-bvh` na vendor, a `scene.js` na lekki stub (`stubs/scene-stub.mjs`) w testach czystych; pliki `public/**/*.js` ładuje jako ESM (root `package.json` ma `type: commonjs`, dlatego `public/js/package.json` ma `{"type":"module"}`).

## Store i hooki

`public/js/store.js` to jedyne źródło prawdy o projekcie:

- `state` — projekt: `{ version, name, units, materials, elements, hardware, groups, ... }`;
- moduły globalne stanu poza `state` (zapisywane przez `serializeProject`): `room`, `wallColor`, `floorColor`, `floorType`, `floorPreset`, `wallBand`, `baseboard`, `ceilingLight`, `slope`, `slopeAngle`, `sun`, `lampBrightness`, `openings`, `planWalls`, `planStairs`, `planLabels`, `planBg`, `layers`;
- mutacje: `pushUndo(label)` przed zmianą, potem `hooks.afterStateChange()` (odświeżenie sceny/DRC/paneli);
- `hooks` (obiekt funkcyjny, ustawiany w `app.js`): `afterStateChange`, `afterProjectLoad`, `refreshProps`, `draftSoon`, `deleteSelected`, `ungroup`, `deleteAssembly`, `onEdit`;
- zapis: `serializeProject()` → `project-schema.serializeProject` (walidacja + stempel `version`); odczyt: `applyProjectData(data)` → `project-schema.normalizeProject` (migracje, defaulty, ochrona przed niebezpiecznymi polami) i `setState`;
- wersjonowanie/hash: `versioning.js` (`contentHash` pomija `versioning` i `_serverId`); link read-only dekoduje ten sam format i woła `applyProjectData`.

## Jednostki

- **Długości:** milimetry (mm) wszędzie w danych (`width`, `height`, `depth`, `thickness`, `transform.x/y/z`, wymiary pokoju, otwory).
- **Kąty w UI:** stopnie (0–360, `normDeg`, `degToRad`, `radToDeg`).
- **Kąty w danych:** `transform.rx`, `transform.ry`, `transform.rz` są w **radianach** (konwencja three.js, Euler XYZ). Wyjątki: `group.assembly.rotation` oraz znak w `rotateElementsY` (uwaga na znak przy `applyYawDeg`), `planBg.rot` w stopniach. Nie zapisuj stopni do `transform.ry`.

## Konwencje commitów

- Message po polsku, z numerem sprintu/zadania i dopiskiem: `S201: krótki opis zmiany (S201, AI-assisted)`.
- Commituj tylko swoje zmiany (hunks); nie commituj cudzych plików roboczych (`BACKLOG.md`, `.video_tools/`, `.openclaw/`).
- Bez `git push` bez polecenia.
- Więcej zasad (i18n, ceny, zależności): [../CONTRIBUTING.md](../CONTRIBUTING.md).
