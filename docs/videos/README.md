# Filmy instruktażowe Stolarza

Cztery gotowe filmy MP4 (1280×720, 15 fps, H.264 + AAC, polski lektor Edge neural pl-PL-ZofiaNeural, napisy na ekranie):

1. **stolarz-1-pierwszy-mebel.mp4** — „Pierwszy mebel w 2 minuty": pusty projekt → szablon szafki → zmiana szerokości na 900 mm i materiału na dąb → niebieskie uchwyty i linie wymiarowe → widok izo + Foto → BOM i wycena → DRC.
2. **stolarz-2-rzut-do-mebli.mp4** — „Od rzutu parteru do 3D": wczytanie przykładowego Parteru → rzut 2D (ściany, okna, drzwi, schody, nazwy) → narzędzie Nazwa i ściana z wpisaniem długości 1800 mm → powrót do 3D (izo) → panel Warstwy (ukrywanie drzwi) → zapis/szkic.
3. **stolarz-3-warsztat-rozkroj-oferta.mp4** — „Od projektu do warsztatu": kuchnia z przykładu → BOM z marżą/VAT (zmiana marży na 30%) → Oferta → Rozkrój (cut.html: arkusze, odpad, wydruk/DXF) → Instrukcja składania (assembly.html: kroki + diagramy izo) → DRC.
4. **stolarz-4-prezentacja.mp4** — „Prezentacja — mieszkanie od strony użytkownika": kuchnia z przykładu → tryb Prezentacja → otwieranie szuflad i frontów szafek podwójnym kliknięciem → obrót prawym przyciskiem, zoom kółkiem, W/S, spacja → zmiana pory dnia w sekcji Słońce → tryb Foto.

## Publikacja na YouTube
- Tytuły i opis: zobacz docs/youtube-scenariusz.md.
- Link do filmu wpisz w public/js/hints.js → stała YOUTUBE_URL (pojawi się przycisk „▶ Film instruktażowy na YouTube" w Pomocy).
- Miniatury: np. klatka z 1. filmu (szafka w widoku Foto) + duży napis.

## Regeneracja
Filmy są generowane automatycznie (headless Chrome + CDP screencast + lektor Edge neural (msedge-tts) + ffmpeg-static):

    cd C:\openclaw\stolarz\.video_tools
    node videos.mjs          # wszystkie 4 filmy
    node videos.mjs v4       # tylko film (v1 / v2 / v3 / v4)

Głos: domyślnie pl-PL-ZofiaNeural; męski pl-PL-MarekNeural ustawisz zmienną VIDEO_VOICE (np. `$env:VIDEO_VOICE='pl-PL-MarekNeural'; node videos.mjs`), tempo — VIDEO_RATE. Przy braku internetu skrypt spada do SAPI „Microsoft Paulina Desktop" (tts.ps1).
Wymagania: uruchomiony serwer node server.js na porcie 3000, zainstalowany Chrome, internet (Edge TTS) lub SAPI, ffmpeg-static w .video_tools/node_modules.
Scenariusze i akcje: .video_tools/videos.mjs; nagrywanie/overlay/TTS/encode: .video_tools/recorder.mjs.
