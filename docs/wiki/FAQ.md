# FAQ

### Czy Stolarz jest darmowy?

Tak — kod jest na licencji **MIT** ([LICENSE](https://github.com/trznadelj/stolarz/blob/main/LICENSE)). Przegląd zależności i atrybucji: [THIRD_PARTY_NOTICES.md](https://github.com/trznadelj/stolarz/blob/main/THIRD_PARTY_NOTICES.md).

### Czy mogę korzystać bez internetu?

Tak. Aplikacja jest PWA: po zainstalowaniu service workera działa offline, a biblioteki (three.js, addons, pathtracer itd.) są lokalnie w `public/vendor/` — bez CDN przy starcie. Szczegóły: [Instalacja](Instalacja).

### Czy potrzebuję konta?

Nie, żeby projektować. Konto i zapis projektów na serwerze wymagają backendu `server.js` (`node:sqlite`). Na GitHub Pages (bez backendu) projekty zapisują się w `localStorage` i jako pliki `.stolarz.json`. W menu hamburgera jest „Historia szkiców” (do 5 autozapisanych wersji).

### Gdzie trafiają moje projekty?

Projekty zapisują się jako czytelny JSON (`.stolarz.json`) — elementy, grupy, otwory, ściany, pomieszczenie, słońce, materiały. Autoszkic trafia do `localStorage`. Przy koncie — do bazy SQLite na serwerze.

### Jakie formaty eksportu są dostępne?

- Projekt: `.stolarz.json`
- 3D: FBX
- Rozkrój: DXF, CSV, wydruk
- Rzut 2D: PNG, SVG, DXF
- Dokumenty: BOM CSV, oferta/wycena, raport produkcyjny, etykiety płyt (PDF/druk), instrukcja składania (PDF/druk PL/EN)

### Czy działa na telefonie i w Google Play?

Tak — to PWA („Dodaj do ekranu głównego”), a do Google Play pakuje się ją jako TWA. Instrukcja krok po kroku: [docs/ANDROID.md](https://github.com/trznadelj/stolarz/blob/main/docs/ANDROID.md).

### Czy jest tryb VR?

Tak — WebXR `immersive-vr` („VR / Oculus” w menu hamburgera, skala 1:1, teleport, smooth locomotion, snap turn, panel 3D). Najprościej w Meta Quest Browser; na desktopie z rozszerzeniem WebXR API Emulator.

### Ray tracing jest wolny / nie działa na moim sprzęcie.

Ray tracing (pathtracer) wymaga WebGL2 i jest ciężki — na telefonach może być niedostępny lub wolny; aplikacja wtedy wraca do trybu Normalnego. Na desktopie użyj trybu Foto.

### Dlaczego tekstury Kronospan są opcjonalne?

Zdjęcia dekorów Kronospan są hotlinkowane z kronospan.com i są materiałem chronionym. Można je wyłączyć bez zmian w kodzie: `?krono=0` w adresie lub `localStorage.setItem('stolarz_krono','0')` — aplikacja przejdzie na proceduralne tekstury drewna.

### Czy wymiarówka szuflad i systemów przesuwnych jest gotowa do produkcji?

Opiera się na katalogowych światłach i długościach (szuflady: 12,5/12,7/5/21 mm; systemy przesuwne: parametry katalogowe). Przed produkcją zawsze zweryfikuj z instrukcją konkretnego systemu. Brak symulacji obciążenia i pełnej kinematyki okuć.

### Czy mogę podłączyć własny model LLM?

Tak — `nlp.registerProvider(name, fn)` i `nlp.setProvider(name)`; komenda `nl "…"` najpierw używa parsera regułowego, a gdy nie rozpozna zdania, providera LLM. Modele nie trafiają do repo (`public/models-llm/`, `*.gguf`, `*.onnx` są w `.gitignore`). Szczegóły i przykłady: [docs/llm.md](https://github.com/trznadelj/stolarz/blob/main/docs/llm.md).

### Gdzie są filmy instruktażowe?

Scenariusze: [docs/youtube-scenariusz.md](https://github.com/trznadelj/stolarz/blob/main/docs/youtube-scenariusz.md). Pliki MP4 są poza gitem (generator w `.video_tools/`). Link do filmu ustawia się w `YOUTUBE_URL` w `public/js/hints.js`.

### Gdzie znajdę pełną listę funkcji i komend?

- [Funkcje](Funkcje)
- [Linia komend](Linia-komend)
- [README](https://github.com/trznadelj/stolarz#readme)
