# Status, ograniczenia i plan rozwoju

Dokument zbiera szczegóły techniczne przeniesione z README (landing page): znane ograniczenia, plan rozwoju, strukturę projektu, testy, format pliku i informacje o publikacji wiki.

## Ograniczenia i plan rozwoju

- Wymiarówka szuflad/systemów przesuwnych opiera się na katalogowych światłach i długościach (12,5/12,7/5/21 mm dla szuflad; systemy przesuwne wg parametrów z katalogu) — przed produkcją zawsze zweryfikuj z instrukcją konkretnego systemu.
- Mimośrody/konfirmaty szuflad są liczone w BOM i wycenie (bez otworów w 3D).
- Brak symulacji obciążenia i pełnej kinematyki okuć; ray tracing wymaga WebGL2.
- Filmy instruktażowe: głos Edge neural jest do zmiany na mniej „AI”, rozdzielczość 720p wystarcza na potrzeby testów.
- Oświetlenie offline (`?share=<id>`): HDRI-probe i fotki są generowane offline (Blender Cycles, pipeline w prywatnym repo `stolarz-offline`) i publikowane jako wyniki w `public/share/<id>/`. Dostępne warianty: `?share=kuchnia`, `?share=biuro` (dzień) oraz `?share=kuchnia-z-wyspa` (noc, `night: true` — nocny HDRI z ciepłymi lampami, aplikacja przechodzi w tryb nocny 22:00 i badge „Oświetlenie: offline HDRI (noc)”). W przeglądarce HDRI jest tylko środowiskiem obrazowym PBR (bez odbić lustrzanych z prawdziwego ray tracingu), a fotki to statyczne JPEG-i. Duże pliki `share/` (HDRI/fotki) nie są w precache service workera — trafiają do cache przy pierwszym pobraniu.

## Struktura projektu

```
stolarz/
├─ server.js              # serwer statyczny + API kont/zapisów (node:sqlite)
├─ public/
│  ├─ index.html          # główna aplikacja
│  ├─ assembly.html       # instrukcja składania (osobne okno, druk)
│  ├─ cut.html            # rozkrój płyt (osobne okno, druk)
│  ├─ app.js              # punkt wejścia frontendu, tryby, menu, dialogi
│  ├─ style.css
│  ├─ js/
│  │  ├─ store.js         # stan, undo/redo, projekt, materiały
│  │  ├─ scene.js         # Three.js: scena, kamery, render, światło, drawer/sliding
│  │  ├─ interaction.js   # zaznaczanie, przesuwanie, rozciąganie, ołówek
│  │  ├─ props.js         # panel właściwości (element, zestaw)
│  │  ├─ templates.js     # generatory szablonów i kreator korpusu
│  │  ├─ templates/*.js   # definicje poszczególnych szablonów
│  │  ├─ drawer-systems.js# katalog stelaży szuflad + wymiarówka
│  │  ├─ sliding-systems.js # katalog systemów drzwi przesuwnych + wymiarówka
│  │  ├─ bom.js           # BOM, okucia, wycena, oferta
│  │  ├─ cut.js           # model rozkroju (używany w testach/eksporcie)
│  │  ├─ cut-standalone.js# rozkrój w oknie cut.html (przeciąganie, DXF, CSV)
│  │  ├─ assembly-standalone.js # instrukcja składania (kroki, diagramy SVG)
│  │  ├─ assembly-diagram.js # rysunki techniczne instrukcji (izometria, cieniowanie, wymiary, rozstrzelenie, punkty łączeń)
│  │  ├─ drc.js           # kontrola poprawności projektu
│  │  ├─ plan.js          # rzut 2D (ściany, otwory, schody, wymiary)
│  │  ├─ plan-openings.js # otwory w rzucie: pozycja w mm, snap 10 mm, limity, walidacja
│  │  ├─ furniture-detail.js / furniture-detail-model.js # okno szczegółów mebla (rozkład, łączniki, x-ray, wymiary, wiercenia)
│  │  ├─ ceiling-light.js # oświetlenie sufitowe LED (taśmy cove: obwód / linia)
│  │  ├─ paintings.js     # obrazy: grafiki proceduralne + własne zdjęcie (dataURL)
│  │  ├─ hints.js         # samouczek, tryb nauki, pomoc, YOUTUBE_URL
│  │  ├─ appliances.js   # geometria dekoracji proceduralnych (AGD, elektryka, sof, prysznic, warsztat…)
│  │  ├─ rooms-data.js   # dane pomieszczeń przykładowych (wymiary, umeblowanie, otwory, parter)
│  │  ├─ wardrobe-wizard.js # kreator szafy przesuwnej (wnętrze sekcyjne + skos)
│  │  ├─ nlp.js           # język naturalny: parser regułowy + rejestr providerów LLM (patrz docs/llm.md)
│  │  ├─ photo-quote.js   # wycena ze zdjęcia: prompt, walidacja JSON, skalowanie, wycena wstępna
│  │  ├─ photo-quote-ui.js # okno „Wycena ze zdjęcia” (BYOK, tabela modułów, wycena)
│  │  ├─ raytrace.js, sun.js, materials.js, pbr-textures.js, hinge.js, decorations.js, pricing.js, i18n.js, ui.js, api.js
│  ├─ models/*.glb        # modele dekoracji i zawiasów
│  └─ icons/*.png         # ikony szablonów i dekoracji
├─ scripts/
│  ├─ smoke.mjs           # test dymny (headless Chrome)
│  ├─ render-icons.mjs    # generowanie ikon z modeli 3D
│  ├─ render-room-icons.mjs # miniatury pomieszczeń przykładowych (icons/rooms/*.png)
│  └─ verify-*.mjs        # skrypty weryfikacyjne (łączniki, instrukcja)
├─ docs/
│  ├─ llm.md              # warstwa językowa: intencje, provider LLM, modele poza gitem
│  ├─ youtube-scenariusz.md
│  └─ videos/README.md    # (MP4 poza gitem)
└─ package.json
```

## Testy i narzędzia

Testy są podzielone na trzy poziomy:

- **fast** — `npm test`: lekkie testy jednostkowe czystej logiki (bez three.js, przeglądarki i serwera): `cut`, `drilling`, `pricing`, `quote`, `quote-variants`, `bom`, `i18n`, `cnc`, `production`, `assembly`, `standards`, `selection-delete`, `working-drawing`, `nlp`, `nlp-geometry`, `demo-link`, `quality`, `analytics`, `photo-quote`, `ai-designer`, `furniture-detail`, `plan-dxf-import`, `plan-render`, `plan-openings`, `ceiling-light`, `vr`. Uruchamiaj w trakcie pracy i w podagentach (cel: kilkanaście sekund).
- **batch** — `npm run test:batch`: wszystkie testy node z `scripts/tests/*.test.mjs`, w tym cięższe i integracyjne (three.js: `decorations`, `drc`, `geometry-sofa`, `gltf-export`, `lift-pose`, `obj-export`, `openings`, `pbr-textures`, `rooms`; eksporty: `gltf`; serwer/TLS: `mime`, `https`; procesy potomne: `eval`; biblioteki/integracje: `fitting-skus`, `llm-browser`, `module-library`, `share-manifest`, `user-library`, `render`). Uruchamiaj przed commitem.
- **daily** — `npm run test:daily` (alias `npm run test:all`): `test:batch` + `smoke` (headless Chrome) + `test:e2e`. Uruchamiaj przed squash/push do GitHuba.

Nowe testy dopisuj do fast, jeśli testują czystą logikę i nie wymagają three.js/przeglądarki/serwera; cięższe i integracyjne zostają w batch (glob `scripts/tests/*.test.mjs` obejmuje je automatycznie). Nie przesadzaj z liczbą testów — zanim dodasz nowy plik, sprawdź, czy istniejący test już nie pokrywa przypadku.

```bash
npm install                # puppeteer-core (dev)
npm test                   # fast: czysta logika, w trakcie pracy / podagenty
npm run test:batch         # batch: wszystkie scripts/tests/*.test.mjs, przed commitem
npm run test:daily         # daily: batch + smoke + e2e, przed squash/push do GitHuba
npm run smoke              # test dymny: start strony, próbka Kuchnia, komendy, ołówek, kreator
node scripts/verify-connectors.mjs
node scripts/verify-assembly.mjs
```

Wymagany Chrome/Edge (ścieżka `BROWSER_PATH` lub domyślne lokalizacje). Ikony: `EDGE_PATH=... node scripts/render-icons.mjs` (generuje `public/icons/*.png` w trybie `?icon=kind`: ciemne tło + krawędzie). Miniatury pomieszczeń: `node scripts/render-room-icons.mjs` (`public/icons/rooms/*.png`, 900×625, tryb `?room-icon=<slug>`).

Narzędzia do filmów (poza repozytorium, katalog `.video_tools/`): `videos.mjs` (scenariusze), `recorder.mjs` (CDP screencast + lektor Edge neural `pl-PL-ZofiaNeural`/`pl-PL-MarekNeural` + ffmpeg), `node videos.mjs v1|v2|v3|v4` (wymaga `node server.js` na porcie 3000).

## Format pliku

Projekty zapisywane są jako czytelny JSON (`.stolarz.json`) — elementy, grupy/zestawy z parametrami, otwory, ściany i nazwy rzutu, pomieszczenie, ustawienia słońca, materiały. Autoszkic trafia do `localStorage` (menu Plik → Przywróć szkic).

## Wygląd prezentacji w dzień (2026-12-21)

Tryb Prezentacji (dzień, bez `?share`) dostrojony pod render Cycles/AgX:
- tonemapping `AgXToneMapping` + ekspozycja 1.24, po `OutputPass` lekki grade (kontrast 1.42, nasycenie 1.28, ciepły balans) tylko w prezentacji;
- mniej płaskiego wypełnienia: hemi 0.28 (ciepłe), ambient 0.05, dir 0.5 (ciepły), światła z okien ×0.42 i cieplejsze, słońce ×1.65;
- środowisko studyjne przyciemnione przy budowie PMREM (×0.28) — vendored three r160 nie obsługuje `scene.environmentIntensity`;
- tło stonowane (`#8f8c87`) zamiast błękitu; tryby edycji, noc (lampy), raytrace/Foto i `?share` bez zmian.
- Efekt (demo Kuchnia, 1280×720): średnia jasność 190.3 → 166.9 (photo-1.jpg: 165.1); kolor R/G/B 174/166/153 vs 168/165/155; bez przepaleń >250.

## Jakość obrazu i FPS w prezentacji (2026-12-21)

- Antyaliasing: `EffectComposer` dostaje docelowy target z MSAA (WebGL2, `HalfFloatType`, `samples: 4` / 2 w Niskiej) — wcześniej render szedł przez compositor bez próbek, więc `antialias: true` renderera nie działał (schodki). Fallback dla słabszych GPU: FXAA (pass na końcu łańcucha, włączany w Niskiej lub gdy MSAA niedostępne).
- Cienie: `renderer.shadowMap.autoUpdate = false` + `needsUpdate` tylko po zmianach sceny, światła, widoczności ścian lub animacji (statyczna prezentacja nie przelicza mapy co klatkę). Mapa słońca 2048² (Auto po adaptacji / Niska: 1024).
- Jakość: menu Tryb renderowania → Auto (adaptacyjna) / Wysoka / Niska (`localStorage stolarz_quality`, domyślnie Auto). Auto w prezentacji mierzy FPS (~1,5 s, histereza) i schodzi stopniowo: DPR min(dpr×1.5, 2) → 1.5 → 1.0 → 0.75 → bez SSAO → cienie 1024; przy >50 FPS wraca. W edycji Auto ma DPR ≤ 1.5 i bez adaptacji; Wysoka = MSAA 4× + DPR max 2 + SSAO + cienie 2048; Niska = DPR 1.0 + MSAA 2×/FXAA + bez SSAO + cienie 1024.
- Podgląd/testy: `window.__renderStats` (profil, dpr, msaa, ssao, shadowSize, shadowAutoUpdate, shadowUpdates, fxaa, fps), `scene.debugQualitySample(fps)`; testy w `scripts/tests/quality.test.mjs` i `npm run smoke`.

## Nowości 21.12 — notatki techniczne

- **Okno szczegółów mebla** (`furniture-detail.js`, `furniture-detail-model.js`): otwierane ikoną 🔍 przy zaznaczeniu (`#btn-furniture-detail`), z menu PPM albo komendą `detail`; własny renderer three.js, suwak rozkładu (exploded), przełączniki łączników, x-ray, wymiarów i miejsc wiercenia oraz tabele elementów, łączników i otworów. Testy: `furniture-detail.test.mjs`, smoke.
- **Rzut 2D — okna i drzwi**: `plan-openings.js` liczy pozycję otworu w mm od początku ściany i snap (10 mm), waliduje szerokość/wysokość/parapet oraz typ okna (`window-types.js`); panel `#plan-opening-panel` (pozycja, wymiary, typ) działa z przeciąganiem w `plan.js` i undo. Drzwi wewnętrzne (luźne elementy `door`) rysuje `collectInternalDoors` w `plan-render.js` (skrzydło + łuk), a linie pomocnicze wymiarów `dimLine` w `working-drawing.js` (odstęp od elementu + przedłużenie za grot).
- **Wycena per mebel**: `bom.furnitureBreakdown(scope, totals)` zwraca koszt bezpośredni per grupa + `common`; `quote.js` przelicza to na kwoty brutto (tylko kwota mebla + „Wspólne”, bez podziału na materiały/robociznę) i domyka sumę do wyceny całkowitej.
- **Oświetlenie sufitowe LED** (`ceiling-light.js`): `store.ceilingLight` (`enabled`, `variant: perimeter|line`, `color: warm|white`, `brightness 0..100`); obwód 220 mm od ścian albo linia przez środek (0,68 dłuższej ściany); tylko płaski sufit (pomijane przy skosie). Panel pomieszczenia + komenda `ceiling [on|off] [perimeter|line] [warm|white] [0-100]`; przykłady Salon boho i Kuchnia z wyspą mają włączone.
- **Dekoracje**: `paintings.js` — 4 style proceduralne + własne zdjęcie (JPG/PNG/WebP → dataURL, max 1024 px) i ramy `wood|black|gold|white`; zasłony `curtains` z animowanym `curtainOpen` (Alt+klik / klik w zaznaczone); nowe modele GLB (deski, ekspresy, kwiaty, miska z owocami, butelka, czajnik, talerze, słoik, młynek itd.) z wariantem live/render (`?render=1`); wanna wolnostojąca, mozaika i kosmetyki.
- **Nowe pokoje i slugi `?demo=`**: Łazienka z wanną (`lazienka-z-wanna`), Pokój niemowlaka (`pokoj-niemowlaka`), Pokój 5-latka (`pokoj-5-latka`); aliasy bez zmian (`nastolatek`, `salon2`, `poddasze-szafa`, `mieszkanie`, …).
- **Prezentacje HDRI i UI**: menu ☰ → Prezentacje (HDRI) (`kuchnia`, `biuro`, `kuchnia-z-wyspa` noc) ustawia tryb prezentacja + jakość Wysoka i ładuje `?share=` (`share-view.js`); splash z logo w `index.html` (`window.__hideSplash`) oraz `busy.js` — nakładka postępu z procentem przy wczytywaniu pokoi/prezentacji.
- **VR**: `vr.js` używa wyglądu prezentacji (AgX, studyjne env, słońce ×1,65), czystych materiałów PBR, świateł w mm, mniejszego panelu i małego pierścienia teleportu. Testy: `vr.test.mjs`, `vr-frame.test.mjs`.
- **DRC `drc.noAccess`** (droga od drzwi, `planReachability`): przykłady nie mają ostrzeżeń noAccess (Salon boho, Pralnia, Salon — wariant 2, Mieszkanie w bloku poprawione; smoke sprawdza 0 ostrzeżeń).

## Historia

Repo git: `git log --oneline`. Commit-y po każdej większej zmianie (lokalnie; push na GitHub Pages z `main`).

## Wiki

Strony wiki (dokumentacja użytkownika) są w [`docs/wiki/`](docs/wiki/): `Home.md`, `Instalacja.md`, `Funkcje.md`, `Linia-komend.md`, `FAQ.md`. Aby je opublikować, włącz Wiki w ustawieniach repozytorium, skopiuj pliki do repo `trznadelj/stolarz.wiki.git` lub uruchom `node scripts/wiki-publish.mjs` (klonuje wiki do katalogu tymczasowego i kopiuje strony; bez pusha — wypchnij ręcznie).
