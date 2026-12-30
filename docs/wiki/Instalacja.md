# Instalacja i uruchomienie

## Demo online

Działająca wersja: <https://trznadelj.github.io/stolarz/> (GitHub Pages).

## Uruchomienie lokalne

Wymagania: **Node.js >= 22.5** (backend używa `node:sqlite`).

```bash
git clone https://github.com/trznadelj/stolarz.git
cd stolarz
node server.js
# http://localhost:3000
```

Zmienne środowiskowe: `PORT` (domyślnie 3000), `HOST` (domyślnie 0.0.0.0).

Frontend w `public/` można też hostować na dowolnym serwerze statycznym (np. GitHub Pages). Logowanie i zapis projektów na serwerze wymagają backendu `server.js`; bez niego projekty zapisują się w `localStorage` i jako pliki `.stolarz.json`.

## PWA, offline i Android

- Aplikacja jest instalowalną PWA (manifest `public/manifest.json`, service worker `public/sw.js`). Biblioteki leżą lokalnie w `public/vendor/` — start bez CDN.
- Po każdej zmianie plików w `public/` odśwież cache: `npm run gen-sw`.
- Pakowanie jako TWA do Google Play: [docs/ANDROID.md](https://github.com/trznadelj/stolarz/blob/main/docs/ANDROID.md).
- **VR / Meta Quest (WebXR):** w menu hamburgera wybierz „VR / Oculus”; uruchamiaj w Meta Quest Browser (na desktopie Chrome z *WebXR API Emulator*).

## Testy i narzędzia

```bash
npm install
npm run smoke                     # test dymny (headless Chrome)
# weryfikacja łączników/montażu: testy w scripts/tests (S537: stare verify-*.mjs usunięte)
```

Domyślnie używany jest Chrome/Edge z typowych lokalizacji; można wskazać `BROWSER_PATH` / `EDGE_PATH`.

Ikony i miniatury:

```bash
node scripts/render-icons.mjs       # public/icons/*.png
node scripts/render-room-icons.mjs  # public/icons/rooms/*.png
```

## Dokumentacja w repozytorium

- [README](https://github.com/trznadelj/stolarz#readme) — strona projektu (demo, funkcje, szybki start).
- [docs/wiki/Funkcje.md](https://github.com/trznadelj/stolarz/blob/main/docs/wiki/Funkcje.md) — pełny opis funkcji i interfejsu.
- [docs/ROADMAP.md](https://github.com/trznadelj/stolarz/blob/main/docs/ROADMAP.md) — status, ograniczenia i szczegóły techniczne.
- [docs/llm.md](https://github.com/trznadelj/stolarz/blob/main/docs/llm.md) — warstwa językowa (NL → intencja → komendy), podłączanie modeli LLM.
- [docs/ANDROID.md](https://github.com/trznadelj/stolarz/blob/main/docs/ANDROID.md) — PWA + TWA, Google Play, VR.
- [docs/wiki/](https://github.com/trznadelj/stolarz/tree/main/docs/wiki) — źródła stron wiki (publikacja: skopiuj pliki do repo wiki; S537: skrypt `wiki-publish.mjs` usunięty).
