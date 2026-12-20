# Status, ograniczenia i plan rozwoju

Dokument zbiera szczegóły techniczne przeniesione z README (landing page): znane ograniczenia, plan rozwoju, strukturę projektu, testy, format pliku i informacje o publikacji wiki.

## Ograniczenia i plan rozwoju

- Wymiarówka szuflad/systemów przesuwnych opiera się na katalogowych światłach i długościach (12,5/12,7/5/21 mm dla szuflad; systemy przesuwne wg parametrów z katalogu) — przed produkcją zawsze zweryfikuj z instrukcją konkretnego systemu.
- Mimośrody/konfirmaty szuflad są liczone w BOM i wycenie (bez otworów w 3D).
- Brak symulacji obciążenia i pełnej kinematyki okuć; ray tracing wymaga WebGL2.
- Filmy instruktażowe: głos Edge neural jest do zmiany na mniej „AI”, rozdzielczość 720p wystarcza na potrzeby testów.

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

```bash
npm install                # puppeteer-core (dev)
npm run smoke              # test dymny: start strony, próbka Kuchnia, komendy, ołówek, kreator
node scripts/verify-connectors.mjs
node scripts/verify-assembly.mjs
```

Wymagany Chrome/Edge (ścieżka `BROWSER_PATH` lub domyślne lokalizacje). Ikony: `EDGE_PATH=... node scripts/render-icons.mjs` (generuje `public/icons/*.png` w trybie `?icon=kind`: ciemne tło + krawędzie). Miniatury pomieszczeń: `node scripts/render-room-icons.mjs` (`public/icons/rooms/*.png`, 900×625, tryb `?room-icon=<slug>`).

Narzędzia do filmów (poza repozytorium, katalog `.video_tools/`): `videos.mjs` (scenariusze), `recorder.mjs` (CDP screencast + lektor Edge neural `pl-PL-ZofiaNeural`/`pl-PL-MarekNeural` + ffmpeg), `node videos.mjs v1|v2|v3|v4` (wymaga `node server.js` na porcie 3000).

## Format pliku

Projekty zapisywane są jako czytelny JSON (`.stolarz.json`) — elementy, grupy/zestawy z parametrami, otwory, ściany i nazwy rzutu, pomieszczenie, ustawienia słońca, materiały. Autoszkic trafia do `localStorage` (menu Plik → Przywróć szkic).

## Historia

Repo git: `git log --oneline`. Commit-y po każdej większej zmianie (lokalnie; push na GitHub Pages z `main`).

## Wiki

Strony wiki (dokumentacja użytkownika) są w [`docs/wiki/`](docs/wiki/): `Home.md`, `Instalacja.md`, `Funkcje.md`, `Linia-komend.md`, `FAQ.md`. Aby je opublikować, włącz Wiki w ustawieniach repozytorium, skopiuj pliki do repo `trznadelj/stolarz.wiki.git` lub uruchom `node scripts/wiki-publish.mjs` (klonuje wiki do katalogu tymczasowego i kopiuje strony; bez pusha — wypchnij ręcznie).
