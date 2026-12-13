# Stolarz — prosty CAD do projektowania mebli

**Demo online (testowe wdrożenie):** <https://trznadelj.github.io/stolarz/>

Aplikacja webowa do projektowania prostych mebli (szafki, szafy, regały) z
wizualizacją 3D i eksportem listy elementów (BOM).

## Uruchomienie

Wymagane: Node.js >= 22.5 (wbudowany moduł `node:sqlite`).

```bash
cd /mnt/c/openclaw/stolarz   # pod WSL
# lub
cd C:\openclaw\stolarz        # na Windowsie

node server.js
```

Otwórz w przeglądarce: <http://localhost:3000>

Zmienne środowiskowe:
- `PORT` — port (domyślnie 3000)
- `HOST` — adres nasłuchiwania (domyślnie 0.0.0.0)

## Funkcje

- Elementy 3D: **płyta**, **drzwi** (z zawiasami), **szuflada**, **rama** — każdy z możliwością zmiany wymiarów.
- Materiały: płyta meblowa 18/14 mm, typ jednobarwna lub drewnopodobna, kierunek usłojenia (poziomo/pionowo).
- Połączenia i okucia: konfirmat, mimośród, zawieszenie, zawiasy.
- Okleinowanie (obrzeże) per krawędź płyty.
- Cofnij / ponów (Ctrl+Z / Ctrl+Y).
- Szablony: szafka, szafa, regał.
- Zapis projektów (konta użytkowników, baza SQLite) oraz pobieranie/wgrywanie plików JSON.
- Eksport listy elementów (BOM): wymiary, materiał, kierunek cięcia/usłojenia, okleina, ilości okuć.

## Format pliku

Projekty zapisywane są jako czytelny JSON (rozszerzenie `.stolarz.json`).

## Sterowanie w 3D

- Lewy przycisk myszy — zaznacz / przeciągnij, aby przesunąć element.
- Prawy przycisk myszy — obrót kamery.
- Kółko — zoom.
- **Shift** podczas przeciągania — blokada do dominującej osi (X lub Z).
- Selektory "Oś" na pasku — stała blokada przesuwu do osi X lub Z.
- **R** — obróć zaznaczony element o 90° (wokół Z); przyciski ↻ X/Y/Z w panelu właściwości.
- Delete — usuń zaznaczony element.
- Elementy przesuwane **przyciągają się** do krawędzi innych, gdy są blisko (10 mm).

## Struktura

- `server.js` — backend (Node, bez zależności, baza `node:sqlite`).
- `public/app.js` — punkt wejścia frontendu.
- `public/js/` — moduły ES: `store.js` (stan, undo/redo), `scene.js` (Three.js), `interaction.js` (zaznaczanie/przesuw/obrót/przyciąganie), `props.js` (panel właściwości), `templates.js` (szablony, rama jako grupa), `bom.js` (lista elementów), `api.js` (konta/zapis), `ui.js` (panele boczne), `materials.js` (tekstury).
- `data/stolarz.db` — baza SQLite (tworzona automatycznie, ignorowana w git).

## Kontrola wersji

Repozytorium git: `git log --oneline` pokazuje historię. Commit-y po każdej większej zmianie.

## Status / roadmap

v0.1 (MVP): płyty, drzwi, szuflada, rama, okucia, szablony, BOM, undo/redo, konta, zapis JSON.
Planowane: szafy przesuwne, automatyczne rozmieszczanie konfirmatów, lepsze okleinowanie w 3D, wydruk.
