# Filmy instruktażowe na YouTube — scenariusze

Cel: 3 krótkie filmy (60–100 s) jako uzupełnienie samouczka w aplikacji. Nagrywać dopiero, gdy UI jest stabilne.
Rozdzielczość 1920×1080 (lub 2560×1440), 30/60 fps, przeglądarka w trybie ciemnym, powiększenie UI 110–125%.

## Film 1 — „Stolarz w 2 minuty: pierwszy mebel" (60–80 s)
1. 0:00–0:07 — hook: pusty pokój + wciągnięcie szafki, tekst na ekranie „Zaprojektuj szafkę w 2 minuty".
2. 0:07–0:20 — intro: wybór „Zacznij pusty projekt" → zakładki trybów (Konstrukcja / Ustawianie / Prezentacja / Rzut).
3. 0:20–0:40 — szablon: Szablony → „Szafka" → parametry (szerokość, wysokość, półki, drzwi, materiał) — pokazać zmianę szerokości i koloru.
4. 0:40–0:55 — przesuwanie i rozciąganie: niebieski uchwyt, wpisanie wymiaru z klawiatury, „Ruch po".
5. 0:55–1:10 — widok: izo / 4 widoki, tryb Foto, słońce.
6. 1:10–1:25 — Plik → Lista elementów (BOM) + wycena/oferta, DRC (0 błędów).
7. 1:25–1:30 — CTA: „Otwórz Stolarza: [link]".
Lektor (PL): krótkie zdania, bez żargonu; napisy PL + EN.

## Film 2 — „Od rzutu domu do mebli" (90–120 s)
1. 0:00–0:10 — Plik → Przykładowe → „Parter — dom"; zakładka Rzut.
2. 0:10–0:40 — rzut 2D: ściany, okna, drzwi, schody, nazwy pomieszczeń, zoom kółkiem, pan środkowym.
3. 0:40–1:00 — powrót do 3D: nadproża, okna, drzwi (otwieranie kliknięciem), warstwy (ukryj dekoracje/łączenia).
4. 1:00–1:20 — wstawianie mebli z szablonów w pokojach, DRC (zasłanianie okien, stabilizacja).
5. 1:20–1:35 — zapis projektu (JSON / autoszkic „Przywróć szkic").
6. 1:35–1:45 — CTA + zachęta do komentarzy.

## Film 3 — „Od projektu do warsztatu: rozkrój, oferta, instrukcja" (90–120 s)
1. 0:00–0:10 — hook: kuchnia z przykładu → BOM.
2. 0:10–0:35 — BOM: marża/VAT, oferta do druku (PDF), klient/wykonawca.
3. 0:35–1:00 — Rozkrój: płyty, odpad per materiał, przesuwanie elementów, DXF/CSV, druk.
4. 1:00–1:30 — Instrukcja składania: kroki, diagramy izo, druk.
5. 1:30–1:45 — DRC: łączenia (mimośród/konfirmat), półki >900, kotwienie; „0 błędów = spokojna głowa".
6. 1:45–2:00 — CTA.

## Film 4 — „Prezentacja — mieszkanie od strony użytkownika" (60–75 s)
1. 0:00–0:08 — klik „Prezentacja": gotowe wnętrze (kuchnia z przykładu) oglądane od strony klienta.
2. 0:08–0:20 — szuflady: podwójne kliknięcie wysuwa fronty (2 szuflady).
3. 0:20–0:32 — fronty szafek górnych: podwójne kliknięcie otwiera i zamyka skrzydła.
4. 0:32–0:44 — kamera: obrót prawym przyciskiem, zoom kółkiem, W/S (bliżej/cofnięcie), spacja — podskok.
5. 0:44–0:54 — sekcja Słońce: zmiana godziny (17:00) zmienia światło i cienie.
6. 0:54–1:05 — tryb Foto: materiały, odbicia, miękkie światło.
7. 1:05–1:12 — CTA: wczytaj przykład i obejrzyj swój projekt w trybie Prezentacja.

## Produkcja
- Nagrywanie: gotowe filmy MP4 (docs/videos) generuje .video_tools/videos.mjs (wersja robocza 1280×720, lektor Edge neural pl-PL); do publikacji można nagrać ręcznie w OBS Studio / ShareX (1920×1080), mikrofon + cichy podkład (muzyka bez tantiem, np. YouTube Audio Library).
- Montaż: DaVinci Resolve (darmowy); napisy: auto + korekta; eksport H.264 1080p.
- Miniatury: zrzut z aplikacji + duży napis („2 MINUTY", „RZUT → MEBLE", „ROZK RÓJ I OFERTA").
- Opis/tagi: Stolarz, projektowanie mebli, stolarstwo DIY, rozkrój płyt, Fusion/SketchUp alternatywa, meble na wymiar, DRC.
- Link do filmów wpisać w public/js/hints.js → stała YOUTUBE_URL (pojawi się przycisk w Pomocy) oraz w intro.

## Checklist przed publikacją
- [ ] brak danych prywatnych na ekranie (ścieżki, e-maile)
- [ ] wersja PL i napisy EN
- [ ] link w aplikacji (hints.js) i w opisie filmu
- [ ] film 1 opublikowany jako pierwszy (najkrótszy, najlepszy hook)
