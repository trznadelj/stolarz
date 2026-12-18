# Stolarz na Android (PWA + TWA) — instrukcja

Aplikacja jest **PWA** (Progressive Web App): działa offline, instaluje się z przeglądarki („Dodaj do ekranu głównego"), a do Google Play pakujemy ją jako **TWA** (Trusted Web Activity) — cienki natywny wrapper otwierający tę samą aplikację webową w pełnym ekranie. **Kod jest wspólny** dla wersji webowej i Android (jeden `public/`).

## Co już jest w repo
- `public/vendor/` — wszystkie biblioteki (three.js 0.160 + addons, three-mesh-bvh, three-gpu-pathtracer, three-bvh-csg) lokalnie; `index.html` używa importmapy na pliki lokalne → **zero CDN** przy starcie.
- `public/manifest.json` — nazwa, ikony 192/512 + maskable, `display: standalone`, `start_url: ./` (działa też na GitHub Pages w podkatalogu `/stolarz/`).
- `public/sw.js` — service worker generowany przez `npm run gen-sw`: precachuje **wszystkie** pliki `public/` (292 pliki, ~9 MB), network-first dla tego samego originu z fallbackiem offline (`./index.html`), runtime cache dla cross-origin.
- Ikony aplikacji: `public/icons/app-192.png`, `app-512.png`, `app-maskable-512.png`.
- CSS mobilny: `overscroll-behavior: none`, `touch-action: manipulation`, safe-area (notch/pasek), wysuwane panele na ≤820 px.
- Szablony TWA: `android/twa-manifest.json`, `android/assetlinks.template.json`.

## Test offline lokalnie
```bash
npm start                 # http://localhost:3000
npm run gen-sw            # po każdej zmianie plików w public/ (podbija CACHE)
```
Chrome → DevTools → Application → Service Workers (zaznacz Offline) → przeładuj: aplikacja ma wstać z cache. Na telefonie: otwórz w Chrome → menu → „Dodaj do ekranu głównego" (instaluje jako PWA standalone).

## Publikacja jako TWA w Google Play
Wymagania: Node 18+, JDK 17, Android SDK (Bubblewrap sam zaproponuje instalację), konto Google Play (25 USD jednorazowo).

1. **Hosting HTTPS**: wgraj `public/` na swoją domenę (np. `https://stolarz.pl/`) lub użyj GitHub Pages (`https://trznadelj.github.io/stolarz/`).
2. **Digital Asset Links** — plik `https://<host>/.well-known/assetlinks.json` (dokładnie w katalogu głównym domeny!), na podstawie `android/assetlinks.template.json`:
   - `package_name`: `pl.stolarz.app` (lub własny),
   - `sha256_cert_fingerprints`: odcisk klucza podpisującego (Bubblewrap wypisze go po `init`, albo `keytool -list -v -keystore android.keystore`).
   - Dla GitHub Pages w podkatalogu (`trznadelj.github.io/stolarz/`): plik musi być pod `https://trznadelj.github.io/.well-known/assetlinks.json` → utwórz repo `trznadelj.github.io` z plikiem `.well-known/assetlinks.json`; inaczej TWA otworzy się z paskiem adresu (fallback Custom Tabs). Najprościej: własna domena.
3. **Bubblewrap**:
   ```bash
   npm i -g @bubblewrap/cli
   bubblewrap init --manifest https://trznadelj.github.io/stolarz/manifest.json
   # (albo skopiuj android/twa-manifest.json i popraw host/startUrl/fullScopeUrl/packageId/iconUrl)
   bubblewrap build          # → app-release-signed.apk + app-release-bundle.aab
   bubblewrap validate       # sprawdza manifest i assetlinks
   ```
   W `twa-manifest.json` ustaw: `packageId`, `host`, `startUrl` (`/stolarz/` lub `/`), `fullScopeUrl`, `iconUrl`, `maskableIconUrl`, `webManifestUrl`, `appVersionCode` (podbijaj przy każdej publikacji).
4. **Play Console**: Utwórz aplikację → wgraj `app-release-bundle.aab` (Play App Signing zalecany) → uzupełnij:
   - ikona 512×512 (`public/icons/app-512.png`), feature graphic 1024×500, min. 4 zrzuty telefonu + 2 tabletu (zrób z aplikacji, tryb Prezentacja),
   - opis krótki (80 zn.) i pełny (4000 zn.), kategoria (Narzędzia / Produktywność),
   - polityka prywatności (URL) — aplikacja działa offline; dane projektu zostają w `localStorage` urządzenia; ewentualne konto (logowanie/rejestracja) to opcjonalna funkcja serwerowa — opisz w polityce,
   - Data Safety: brak sprzedaży danych; opcjonalne konto = e-mail/login.
5. **Aktualizacje**: po zmianie kodu wgraj nową wersję na hosting, uruchom `npm run gen-sw` (nowy CACHE; SW `skipWaiting` + `clients.claim`), podbij `appVersionCode` w TWA i zbuduj nowy AAB (opcjonalnie: aktualizacje treści web nie wymagają nowego AAB, tylko zmiany na hostingu + SW).

## VR / Meta Quest (WebXR)
- Aplikacja ma tryb VR (WebXR `immersive-vr`) — pozycja **VR / Oculus** w menu hamburgera. Najprościej uruchomić ją w **Meta Quest Browser** na goglach Meta Quest (Quest 2/3/Pro); na desktopie bez gogli można testować w Chrome z rozszerzeniem **WebXR API Emulator**.
- W VR scena (pomieszczenie + meble) jest w skali 1:1 (mm → m), działają: teleport (wskaźnik w dół + spust, zielony/czerwony pierścień na podłodze i blokadą ścian/mepli), smooth locomotion lewym drążkiem, snap turn 35° prawym drążkiem oraz panel 3D przed graczem (Dzień/Noc, Wymiary, tryb Mebel/Pokój/Prezentacja, Wyjście z VR). Po wyjściu wraca zwykły interfejs, kamera i pętla renderowania.
- W VR raytracing/pathtracer jest wyłączony, cienie mają niższą rozdzielczość, a pixelRatio = 1 (wydajność).

## Alternatywy
- **PWABuilder** (https://www.pwabuilder.com): wpisz URL działającej PWA → gotowy pakiet AAB (Android) bez ręcznego Bubblewrap.
- **Capacitor** (`@capacitor/android`): gdy potrzebne natywne funkcje (zapis/otwieranie plików, udostępnianie, druk) — wrap `public/` jako WebView + plugin `@capacitor/filesystem`, `@capacitor/share`, `@capacitor/browser`.

## Wydajność i ograniczenia na Androidzie
- WebGL 2: Normalny/Foto działają na średnich tabletach; **Ray tracing** (pathtracer) jest ciężki — na telefonach może być niedostępny/wolny (aplikacja pokazuje komunikat i wraca do Normalnego). Zalecany tablet ≥ 8", 4 GB RAM, Chrome 120+.
- Modele GLB dekoracji ładują się z `public/models` (lokalnie, offline). Pierwsze uruchomienie po instalacji może chwilę potrwać (Service Worker precache ~9 MB).
- Dotyk: obrót 1 palec / pinch zoom (OrbitControls), przyciski ≥ 44 px w panelach, panele wysuwane (☰ / ⚙).
