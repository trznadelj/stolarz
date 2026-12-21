# Third-party notices / Licencje i atrybucje

Projekt **Stolarz** jest udostępniany na licencji MIT (plik [`LICENSE`](LICENSE)).
Poniżej zestawienie zależności, zasobów i znaków towarowych użytych w projekcie.
Dokument ma charakter informacyjny — nie jest poradą prawną; przed publikacją
komercyjną zweryfikuj pozycje oznaczone **UWAGA**.

## 1. Biblioteki JavaScript (vendored lokalnie w `public/vendor/`)

Aplikacja wystartuje bez CDN — biblioteki są skopiowane do `public/vendor/`
i ładowane przez import map w `public/index.html`. Modele LLM i pliki `*.gguf` /
`*.onnx` nie należą do repozytorium (`.gitignore`).

| Biblioteka | Wersja | Licencja | Lokalizacja / źródło |
|---|---|---|---|
| three.js (+ addons: OrbitControls, RoomEnvironment, EffectComposer, GLTFLoader, BufferGeometryUtils…) | 0.160.0 | MIT | `public/vendor/three/` (nagłówek SPDX w `three.module.js`) |
| three-mesh-bvh | 0.7.3 | MIT | `public/vendor/three-mesh-bvh/` |
| three-gpu-pathtracer | 0.0.20 | MIT | `public/vendor/three-gpu-pathtracer/` |
| three-bvh-csg | 0.0.16 | MIT | `public/vendor/three-bvh-csg/` |
| @huggingface/transformers (+ onnxruntime-web WASM) | 3.8.1 | Apache-2.0 | `public/vendor/transformers/` — pełny tekst licencji w `public/vendor/transformers/LICENSE`; modele poza repo |

Copyright (wg plików źródłowych): three.js — © 2010-2023 three.js authors;
three-mesh-bvh / three-gpu-pathtracer / three-bvh-csg — © Garrett Johnson (gkjohnson).

Tekst licencji MIT dla bibliotek vendored (three.js, three-mesh-bvh, three-gpu-pathtracer, three-bvh-csg):

```
MIT License

Copyright (c) 2010-2023 Three.js Authors
Copyright (c) Garrett Johnson

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

**Dev dependency**: `puppeteer-core` 26.x — Apache-2.0 (tylko narzędzia testowe/ikony; nie trafia do aplikacji).

**Przykłady w dokumentacji** (`docs/llm.md`, nie są częścią aplikacji):
`@mlc-ai/web-llm` (Apache-2.0) i `@huggingface/transformers` (Apache-2.0) —
ładowane przez użytkownika opcjonalnie; modele LLM poza repo (`.gitignore`).

## 2. Zasoby graficzne i dźwiękowe

| Zasób | Źródło | Licencja / status |
|---|---|---|
| HDR **środowisko renderu** (`venice_sunset_1k`, `kloppenheim_02_1k`, `kiara_1_dawn_1k`, `forest_slope_1k`) | polyhaven.com (hotlink z `dl.polyhaven.org`, `public/js/scene.js`) | **CC0 1.0** — bez wymaganej atrybucji (uprzejmościowo wymieniamy Poly Haven) |
| Modele GLB dekoracji (`public/models/*.glb`, 20 plików: `donica`, `dywan`, `fotel-biurowy`, `krzeslo-model`, `ksiazka`, `ksiazki`, `kwiatek`, `lampa-sufitowa`, `lampka`, `laptop`, `mikrofalowka`, `monstera-duza`, `monstera-srednia`, `monstera-mala`, `obraz`, `poduszki`, `telewizor`, `wazon`, `wazon-kwiaty`, `zlew`) | Poly Pizza (poly.pizza) oraz renderahouse (wg notatek projektu) | **UWAGA — do potwierdzenia**: Poly Pizza zawiera modele CC0 i CC-BY (wymagana atrybucja); część autorów/modeli może wymagać podania autora. Brak metadanych licencyjnych w plikach GLB. Zalecane: spisać autora i licencję każdego modelu, dodać atrybucje poniżej (sekcja 4) lub podmienić na CC0. |
| Model kota `kot.glb` (`public/models/kot.glb`) | „Cat” — elkiotbear, poly.pizza (https://poly.pizza/m/ovFy5UldDq) | **CC-BY 3.0** (wymagana atrybucja — szczegóły w sekcji 4) |
| Model fotela gamingowego `fotel-gamingowy.glb` (`public/models/fotel-gamingowy.glb`) | „That Expensive Chair” — Vladimir Ilic, poly.pizza (https://poly.pizza/m/5osCtu2pLwv) | **CC-BY 3.0** (wymagana atrybucja — szczegóły w sekcji 4) |
| Domyślne obrazy dekoracji `obraz*` (abstrakcja, botanika, geometria, pejzaż) | generowane proceduralnie na canvasie w `public/js/paintings.js` | licencja projektu (MIT) — bez plików zewnętrznych |
| Modele zawiasów `hinge-*.glb` (`public/models/`, 16 plików) | wygenerowane w projekcie (THREE.GLTFExporter) | licencja projektu (MIT) |
| Ikony (`public/icons/*.png`), `favicon.svg`, `manifest.json` | wyrenderowane z własnych modeli/geometrii projektu (`scripts/render-icons.mjs`) | licencja projektu (MIT); glify emoji pochodzą z fontów systemowych (nie są redystrybuowane) |
| **Tekstury Kronospan** (dekory `KRONO_DECORS` w `public/js/materials.js`) | hotlink z `kronospan.com/public/files/decors/kronodesign/…jpg` | **UWAGA — wysokie ryzyko**: zdjęcia dekorów są materiałem firmy Kronospan (Kronodesign). Brak licencji na wykorzystanie tych obrazów w zewnętrznej aplikacji. W kodzie działa proceduralny fallback (tekstury drewna generowane na canvas). Wyłączenie bez zmian w kodzie: parametr `?krono=0` w adresie albo `localStorage.setItem('stolarz_krono','0')` — aplikacja przechodzi wtedy na proceduralne tekstury drewna. Zalecane: uzyskać zgodę Kronospan albo wyłączyć hotlink / użyć własnych tekstur na publicznym demo. |
| **Filmy instruktażowe** (poza repo: `docs/videos/*.mp4`, opis w [docs/videos/README.md](docs/videos/README.md)) — lektor Edge neural TTS (`pl-PL-ZofiaNeural`, `pl-PL-MarekNeural`, msedge-tts) | synteza Microsoft Edge/Azure | **UWAGA**: warunki korzystania z głosów neuralnych Edge/Azure ograniczają użycie/redystrybucję syntezowanej mowy; przed publikacją filmów (YouTube itp.) sprawdź ToS lub użyj własnego nagrania / licencjonowanego TTS. Filmy są wyłączone z repo (`.gitignore`). |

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

### Rośliny doniczkowe — monstery (Poly Pizza, CC0 1.0)

| Plik | Model | Autor | Licencja | Źródło |
|---|---|---|---|---|
| `public/models/monstera-duza.glb` | Monstera Plant (duża, doniczkowa; 5 900 trójkątów) | Isa Lousberg | CC0 1.0 (Public Domain) | https://poly.pizza/m/pkmHvN1O2V |
| `public/models/monstera-srednia.glb` | Monstera Plant (średnia, doniczkowa; 3 108 trójkątów) | Isa Lousberg | CC0 1.0 (Public Domain) | https://poly.pizza/m/mhLLD0UJ5n |
| `public/models/monstera-mala.glb` | Small Monstera (mała, doniczkowa; 1 156 trójkątów) | Isa Lousberg | CC0 1.0 (Public Domain) | https://poly.pizza/m/DPlE9zBfHb |

Modele pobrane 2026-12-21 z Poly Pizza w formacie GLB. Licencja CC0 1.0 nie wymaga atrybucji — autor i źródło podane informacyjnie.

### Kot i fotel gamingowy (Poly Pizza, CC-BY 3.0)

| Plik | Model | Autor | Licencja | Źródło |
|---|---|---|---|---|
| `public/models/kot.glb` | Cat (siedzący kot, low-poly) | elkiotbear | CC-BY 3.0 (https://creativecommons.org/licenses/by/3.0/) | https://poly.pizza/m/ovFy5UldDq |
| `public/models/fotel-gamingowy.glb` | That Expensive Chair (fotel gamingowy; usunięto węzły podnóżka i metki) | Vladimir Ilic | CC-BY 3.0 (https://creativecommons.org/licenses/by/3.0/) | https://poly.pizza/m/5osCtu2pLwv |

Modele pobrane 2026-12-21 z Poly Pizza w formacie GLB. Licencja CC-BY 3.0 wymaga podania autora, tytułu, źródła i licencji — powyższa tabela stanowi atrybucję. `kot.glb` bez zmian; w `fotel-gamingowy.glb` ukryto/usunięto węzły podnóżka i metki (modyfikacja w rozumieniu CC-BY 3.0), reszta bez zmian.

Wypełnij po weryfikacji stron źródłowych (Poly Pizza / renderahouse):

- `kwiatek.glb`, `donica.glb`, `telewizor.glb`, `mikrofalowka.glb`, `obraz.glb`, `wazon.glb`,
  `wazon-kwiaty.glb`, `poduszki.glb`, `dywan.glb`, `laptop.glb`, `ksiazka.glb`, `ksiazki.glb`,
  `lampka.glb`, `lampa-sufitowa.glb`, `krzeslo-model.glb`, `fotel-biurowy.glb`, `zlew.glb`:
  autor: ______, licencja: ______ (CC0 / CC-BY 4.0), link: ______
- `renderahouse`: model(e): ______, licencja: ______

### Wystrój kuchni i salonu (Poly Pizza, CC0 1.0 / CC-BY 3.0)

Modele pobrane 2026-12-21 z Poly Pizza w formacie GLB (pliki bez zmian). Licencja CC-BY 3.0 wymaga podania autora, tytułu, źródła i licencji — poniższa tabela stanowi atrybucję. CC0 1.0 nie wymaga atrybucji (autor i źródło informacyjnie).

| Plik | Model | Autor | Licencja | Źródło |
|---|---|---|---|---|
| `public/models/deska-do-krojenia.glb` | Charcuterie Board (deska z uchwytem; 380 trójkątów) | MilkAndBanana | CC0 1.0 (Public Domain) | https://poly.pizza/m/dWcWYR8y4j |
| `public/models/chleb.glb` | Loaf of Bread (bochenek chleba; 1 120 trójkątów) | Jarlan Perez | CC-BY 3.0 (https://creativecommons.org/licenses/by/3.0/) | https://poly.pizza/m/adck7D-hul0 |
| `public/models/ekspres-do-kawy.glb` | Coffee Machine (ekspres ciśnieniowy; 872 trójkąty) | J-Toastie | CC-BY 3.0 (https://creativecommons.org/licenses/by/3.0/) | https://poly.pizza/m/7kKSsnCcNC |
| `public/models/ekspres-przelewowy.glb` | Coffee Machine (ekspres przelewowy; 1 978 trójkątów) | J-Toastie | CC-BY 3.0 (https://creativecommons.org/licenses/by/3.0/) | https://poly.pizza/m/EWVe4TaOiB |
| `public/models/kwiaty-w-wazonie.glb`, `public/models/wazon-kwiaty-render.glb` | Flower Vase (kwiaty w wazonie; 2 394 trójkąty) | Glen Faught | CC-BY 3.0 (https://creativecommons.org/licenses/by/3.0/) | https://poly.pizza/m/69MP7keI4UF |
| `public/models/kwiatek-render.glb` | Orchid (storczyk w doniczce; 5 432 trójkąty) | Poly by Google | CC-BY 3.0 (https://creativecommons.org/licenses/by/3.0/) | https://poly.pizza/m/0gEtIcRV4do |
| `public/models/miska-z-owocami.glb` | Bowl of Fruit (miska z owocami; 764 trójkąty) | sirkitree | CC-BY 3.0 (https://creativecommons.org/licenses/by/3.0/) | https://poly.pizza/m/2kBAnLbWgMJ |
| `public/models/butelka-wina.glb` | Bottle of wine (butelka wina; 608 trójkątów) | Poly by Google | CC-BY 3.0 (https://creativecommons.org/licenses/by/3.0/) | https://poly.pizza/m/65Hf2EMEo4s |
| `public/models/czajnik-tradycyjny.glb` | Kettle (czajnik z uchem; 618 trójkątów) | MilkAndBanana | CC0 1.0 (Public Domain) | https://poly.pizza/m/XggUrd5f03 |
| `public/models/stos-talerzy.glb` | Stack of Plates (stos talerzy; 580 trójkątów) | Jarlan Perez | CC-BY 3.0 (https://creativecommons.org/licenses/by/3.0/) | https://poly.pizza/m/9_UWf719-wI |
| `public/models/mlynek-do-pieprzu.glb` | Pepper Grinder (młynek do pieprzu; 1 625 trójkątów) | MilkAndBanana | CC0 1.0 (Public Domain) | https://poly.pizza/m/5YSOGQw7jt |
| `public/models/sloik.glb` | Glass Jar (szklany słoik; 304 trójkąty) | Jarlan Perez | CC-BY 3.0 (https://creativecommons.org/licenses/by/3.0/) | https://poly.pizza/m/8dGz3QaoAG- |

Warianty render dekoracji: `kwiatek.glb` → `kwiatek-render.glb` (storczyk), `wazon-kwiaty.glb` → `wazon-kwiaty-render.glb` (bukiet w wazonie); w trybie live używane są lżejsze modele.

## 5. Analityka (opcjonalny licznik odwiedzin)

- **counter.dev** — skrypt zewnętrzny `https://cdn.counter.dev/script.js`, ładowany dynamicznie z CDN tylko po skonfigurowaniu `window.STOLARZ_ANALYTICS` w `public/index.html` i tylko poza `localhost`/offline. Domyślnie wyłączony (pusty `id`); nie trafia do repozytorium ani do precache service workera. Po włączeniu przeglądarka wysyła zapytania bezpośrednio do counter.dev (widoczne są m.in. ID witryny, przesunięcie strefy czasowej i standardowe dane HTTP). Właściciela wyklucza przełącznik w menu ☰ → Pomoc (zapis `localStorage`: `stolarz_analytics_optout`) lub parametr `?no_stats=1` — wtedy skrypt w ogóle nie jest ładowany. Kod integracji: `public/js/analytics.js`; w komentarzu opisano, jak podłączyć GoatCounter lub Plausible. Przed włączeniem sprawdź regulamin i politykę prywatności counter.dev.
