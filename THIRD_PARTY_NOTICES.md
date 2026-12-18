# Third-party notices / Licencje i atrybucje

Projekt **Stolarz** jest udostępniany na licencji MIT (plik `LICENSE`).
Poniżej zestawienie zależności, zasobów i znaków towarowych użytych w projekcie.
Dokument ma charakter informacyjny — nie jest poradą prawną; przed publikacją
komercyjną zweryfikuj pozycje oznaczone **UWAGA**.

## 1. Biblioteki JavaScript (ładowane z CDN, nie są w repo)

| Biblioteka | Wersja | Licencja | Źródło |
|---|---|---|---|
| three.js (+ addons: OrbitControls, RoomEnvironment, EffectComposer, GLTFLoader, BufferGeometryUtils…) | 0.160.0 | MIT | cdn.jsdelivr.net / threejs.org |
| three-mesh-bvh | 0.7.3 | MIT | cdn.jsdelivr.net |
| three-gpu-pathtracer | 0.0.20 | MIT | cdn.jsdelivr.net |
| three-bvh-csg | 0.0.16 | MIT | cdn.jsdelivr.net |

MIT wymaga dołączenia noty o prawach autorskich przy redystrybucji kodu.
Biblioteki ładowane są w przeglądarce z publicznego CDN (nie kopiujemy ich do repo);
ich nagłówki licencyjne pozostają w plikach źródłowych. Jeśli w przyszłości
zostaną zbundlowane (npm/vendor), należy skopiować ich pliki LICENSE do repo.

Autorzy (wg. plików pakietów): three.js — © 2010-2023 three.js authors;
three-mesh-bvh / three-gpu-pathtracer / three-bvh-csg — © Garrett Johnson (gkjohnson).

**Dev dependency**: `puppeteer-core` 26.x — Apache-2.0 (tylko narzędzia testowe/ikony; nie trafia do aplikacji).

**Przykłady w dokumentacji (`docs/llm.md`, nie są częścią aplikacji)**:
`@mlc-ai/web-llm` (Apache-2.0) i `@huggingface/transformers` (Apache-2.0) —
ładowane przez użytkownika opcjonalnie; modele LLM poza repo (`.gitignore`).

## 2. Zasoby graficzne i dźwiękowe

| Zasób | Źródło | Licencja / status |
|---|---|---|
| HDR **środowisko renderu** (venice_sunset_1k, kloppenheim_02_1k, kiara_1_dawn_1k, forest_slope_1k) | polyhaven.com (hotlink z dl.polyhaven.org) | **CC0 1.0** — bez wymaganej atrybucji (uprzejmościowo wymieniamy Poly Haven) |
| Modele GLB dekoracji (`public/models/*.glb`, 23 pliki: donica, dywan, fotel-biurowy, krzeslo-model, ksiazka/ksiazki, kwiatek, lampa-sufitowa, lampka, laptop, mikrofalowka, obraz, poduszki, telewizor, wazon, wazon-kwiaty, zlew) | Poly Pizza (poly.pizza) oraz renderahouse (wg. notatek projektu) | **UWAGA — do potwierdzenia**: Poly Pizza zawiera modele CC0 i CC-BY (wymagana atrybucja); część autorów/modeli może wymagać podania autora. Brak metadanych licencyjnych w plikach GLB. Zalecane: spisać autora i licencję każdego modelu, dodać atrybucje poniżej (sekcja 4) lub podmienić na CC0. |
| Modele zawiasów `hinge-*.glb` (5 plików) | wygenerowane w projekcie (THREE.GLTFExporter) | licencja projektu (MIT) |
| Ikony (`public/icons/*.png`), `favicon.svg`, `manifest.json` | wyrenderowane z własnych modeli/geometrii projektu (scripts/render-icons.mjs) | licencja projektu (MIT); glify emoji pochodzą z fontów systemowych (nie są redystrybuowane) |
| **Tekstury Kronospan** (dekor: m-sonoma18 itd. — `KRONO_DECORS` w `public/js/materials.js`) | hotlink z `kronospan.com/public/files/decors/kronodesign/...jpg` | **UWAGA — wysokie ryzyko**: zdjęcia dekorów są materiałem firmy Kronospan (Kronodesign). Brak licencji na wykorzystanie tych obrazów w zewnętrznej aplikacji. W kodzie istnieje proceduralny fallback (tekstury drewna generowane na canvas) — można wyłączyć ładowanie zdjęć Kronospan jednym przełącznikiem. Zalecane: uzyskać zgodę Kronospan albo wyłączyć hotlink / użyć własnych tekstur na publicznym demo. |
| **Filmy instruktażowe** (poza repo: `docs/videos/*.mp4`) — lektor Edge neural TTS (`pl-PL-ZofiaNeural`, opcjonalnie `pl-PL-MarekNeural`, msedge-tts) | synteza Microsoft Edge/Azure | **UWAGA**: warunki korzystania z głosów neuralnych Edge/Azure ograniczają użycie/redystrybucję syntezowanej mowy; przed publikacją filmów (YouTube itp.) sprawdź ToS lub użyj własnego nagrania / licencjonowanego TTS. Filmy są wyłączone z repo (`.gitignore`). |

## 3. Nazwy handlowe i znaki towarowe (użycie nominatywne)

W kodzie i UI występują nazwy producentów i systemów: **Sevroll** (DR FRAME LINE, DR, Drive),
**Leroy Merlin**, **Häfele**, **Blum** (CLIP top), **Hettich**, **Grass**, **Kronospan / Kronodesign**
oraz opisy systemów szuflad/przesuwnych/uchwytów. Użyto ich wyłącznie w sposób informacyjny
(na oznaczenie systemów, z którymi projekt może być kompatybilny) — **projekt nie jest powiązany
z tymi firmami ani przez nie autoryzowany**. Nazwy i logotypy są własnością ich właścicieli;
w UI nie używamy logo. Parametry katalogowe (wymiary, światła, ceny orientacyjne) są
przybliżone na podstawie ogólnodostępnych danych — należy je zweryfikować z aktualnymi
kartami producenta przed wyceną/produkcją.

## 4. Atrybucje modeli 3D (do uzupełnienia)

Wypełnij po weryfikacji stron źródłowych (Poly Pizza / renderahouse):

- `kwiatek.glb`, `donica.glb`, `telewizor.glb`, `mikrofalowka.glb`, `obraz.glb`, `wazon.glb`,
  `wazon-kwiaty.glb`, `poduszki.glb`, `dywan.glb`, `laptop.glb`, `ksiazka.glb`, `ksiazki.glb`,
  `lampka.glb`, `lampka-sufitowa.glb`, `krzeslo-model.glb`, `fotel-biurowy.glb`, `zlew.glb`:
  autor: ______, licencja: ______ (CC0 / CC-BY 4.0), link: ______
- `renderahouse`: model(e): ______, licencja: ______
