# Filmy instruktażowe Stolarza

Sześć gotowych filmów MP4 (1280×720, 15 fps, H.264 + AAC, polski lektor Edge neural, napisy na ekranie). Filmy 1–5 czytane głosem pl-PL-ZofiaNeural, film 6 — pl-PL-MarekNeural:

1. **stolarz-1-pierwszy-mebel.mp4** — „Pierwszy mebel w 2 minuty": pusty projekt → szablon szafki → zmiana szerokości na 900 mm i materiału na dąb → niebieskie uchwyty i linie wymiarowe → widok izo + Foto → BOM i wycena → DRC.
2. **stolarz-2-rzut-do-mebli.mp4** — „Od rzutu parteru do 3D": wczytanie przykładowego Parteru → rzut 2D (ściany, okna, drzwi, schody, nazwy) → narzędzie Nazwa i ściana z wpisaniem długości 1800 mm → powrót do 3D (izo) → panel Warstwy (ukrywanie drzwi) → zapis/szkic.
3. **stolarz-3-warsztat-rozkroj-oferta.mp4** — „Od projektu do warsztatu": kuchnia z przykładu → BOM z marżą/VAT (zmiana marży na 30%) → Oferta → Rozkrój (cut.html: arkusze, odpad, wydruk/DXF) → Instrukcja składania (assembly.html: kroki + diagramy izo) → DRC.
4. **stolarz-4-prezentacja.mp4** — „Prezentacja — mieszkanie od strony użytkownika": kuchnia z przykładu → tryb Prezentacja → otwieranie szuflad i frontów szafek podwójnym kliknięciem → obrót prawym przyciskiem, zoom kółkiem, W/S, spacja → zmiana pory dnia w sekcji Słońce → tryb Foto.
5. **stolarz-5-kuchnia-krok-po-kroku.mp4** — „Kuchnia krok po kroku": pełny projekt kuchni na przykładzie — pomieszczenie, zmiana szerokości szafki i materiału na Dąb Sonoma, DRC i kolizje, BOM z marżą/VAT, rozkrój, lista zakupów, instrukcja składania, Prezentacja i Foto.
6. **stolarz-6-kuchnia-diy-od-zera.mp4** — „Prosta kuchnia od zera" (ścieżka DIY, 79 s): profil Dom → nowe pomieszczenie → okno → kreator kuchni 2D (zlew, szuflady, szafka dolna, górna, okap) → „Wstaw do projektu" 3D → materiał Dąb Sonoma → profil DIY → BOM i wycena → rozkrój płyt → lista zakupów → instrukcja składania → Prezentacja (dzień, zmierzch, lampki) → outro z linkiem do GitHub.

### Wersja pod YouTube (film 6)
- **stolarz-6-kuchnia-diy-od-zera-yt.mp4** — 1920×1080 (scale lanczos z 720p, H.264 CRF 18, yuv420p, faststart), 79 s.
- **stolarz-6-kuchnia-diy-od-zera-yt.jpg** — miniatura 1280×720 (klatka z filmu + napis „Prosta kuchnia od zera").
- **stolarz-6-kuchnia-diy-od-zera-yt.txt** — tytuł, opis PL, rozdziały z timestampami, tagi i link do repozytorium.

## Publikacja na YouTube
- Tytuły i opis: zobacz docs/youtube-scenariusz.md.
- Link do filmu wpisz w public/js/hints.js → stała YOUTUBE_URL (pojawi się przycisk „▶ Film instruktażowy na YouTube" w Pomocy).
- Miniatury: np. klatka z 1. filmu (szafka w widoku Foto) + duży napis.

## Regeneracja
Filmy są generowane automatycznie (headless Chrome + CDP screencast + lektor Edge neural (msedge-tts) + ffmpeg-static):

    cd C:\openclaw\stolarz\.video_tools
    node videos.mjs          # filmy 1–4 (v1 / v2 / v3 / v4)
    node videos.mjs v4       # tylko wybrany film z videos.mjs
    node video_kuchnia.mjs   # film 5 (kuchnia krok po kroku)
    node video_kuchnia_diy.mjs  # film 6 (kuchnia DIY od zera)

Głos: domyślnie pl-PL-ZofiaNeural; męski pl-PL-MarekNeural ustawisz zmienną VIDEO_VOICE (np. `$env:VIDEO_VOICE='pl-PL-MarekNeural'; node videos.mjs`), tempo — VIDEO_RATE. Film 6 ma głos pl-PL-MarekNeural ustawiony w swojej definicji (video_kuchnia_diy.mjs). Przy braku internetu skrypt spada do SAPI „Microsoft Paulina Desktop" (tts.ps1).
Wymagania: uruchomiony serwer node server.js na porcie 3000, zainstalowany Chrome, internet (Edge TTS) lub SAPI, ffmpeg-static w .video_tools/node_modules.
Scenariusze i akcje: .video_tools/videos.mjs, .video_tools/video_kuchnia.mjs (v5), .video_tools/video_kuchnia_diy.mjs (v6); nagrywanie/overlay/TTS/encode: .video_tools/recorder.mjs.
