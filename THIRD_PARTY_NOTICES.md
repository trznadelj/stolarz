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
| Modele GLB dekoracji (`public/models/*.glb`, 14 plików: `donica`, `dywan`, `fotel-biurowy`, `krzeslo-model`, `ksiazka`, `ksiazki`, `lampa-sufitowa`, `lampka`, `laptop`, `mikrofalowka`, `poduszki`, `telewizor`, `wazon`, `zlew`) — rośliny, kwiaty oraz sprzęt kuchenny na blat (S299, w tym czajnik i toster) są modelami własnymi, patrz sekcje niżej | Poly Pizza (poly.pizza) oraz renderahouse (wg notatek projektu) | **UWAGA — do potwierdzenia**: Poly Pizza zawiera modele CC0 i CC-BY (wymagana atrybucja); część autorów/modeli może wymagać podania autora. Brak metadanych licencyjnych w plikach GLB. Zalecane: spisać autora i licencję każdego modelu, dodać atrybucje poniżej (sekcja 4) lub podmienić na CC0. |
| Model kota `kot.glb` (`public/models/kot.glb`) | „Ragdoll Pet” — lin-pycom (https://github.com/lin-pycom/ragdoll-pet) | **CC BY 4.0** (wymagana atrybucja — szczegóły w sekcji 4) |
| **Odgłosy kota** — sample `public/sounds/kot-miauczy.mp3` (miau) i `public/sounds/kot-mruczy.mp3` (mruczenie), odtwarzane po kliknięciu kota (S210) | Freesound: „Cat meow 1” (https://freesound.org/people/fthgurdy/sounds/528197/) i „Cat's short purr” (https://freesound.org/people/fthgurdy/sounds/528949/), autor **fthgurdy**; pobrane 2026-12-23 jako podgląd HQ MP3 (bez zmian w dźwięku) | **CC0 1.0** (Public Domain, https://creativecommons.org/publicdomain/zero/1.0/) — bez wymaganej atrybucji; podano informacyjnie |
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

### Rośliny i kwiaty — modele własne (S299, Blender, licencja projektu)

Modele generowane proceduralnie w Blenderze 4.4 (Python: krzywe liści i płatków, doniczki z obrotu bryły, proceduralne tekstury PBR w numpy — bez plików z zewnątrz), eksport GLB z wbudowanymi teksturami (JPEG) i normal mapami. Autor: projekt Stolarz; licencja: MIT (jak projekt) — bez wymaganej atrybucji. Zastąpiły modele z Poly Pizza (Quaternius / Isa Lousberg / Glen Faught / Poly by Google) w dekoracjach `kwiatek`, `wazon-kwiaty`, `kwiaty-w-wazonie`, `monstera-duza`, `monstera-mala`.

| Plik | Model | Trójkąty | Materiały |
|---|---|---|---|
| `public/models/monstera-duza.glb` | Monstera deliciosa w białej ceramicznej doniczce (13 sercowatych liści: 4 głębokie klapy + 4-6 owalnych dziur przy nerwie, młode liście mniej ponacinane) | 89 104 | Plant_Green, Plant_Stem, Pot_Ceramic, Soil |
| `public/models/monstera-mala.glb` | Młoda monstera (mniejsza doniczka, 10 liści, mniej fenestracji) | 59 412 | Plant_Green, Plant_Stem, Pot_Ceramic, Soil |
| `public/models/storczyk.glb` | Storczyk Phalaenopsis (3 duże białe kwiaty na pędzie, różowy wargowy płatek, żółty słupek, 2 pędy) | 14 016 | Orchid_Leaf, Orchid_Petal, Orchid_Lip, Orchid_Column, Plant_Stem, Pot_Ceramic, Soil |
| `public/models/kwiatek-render.glb` | Storczyk Phalaenopsis — wariant różowy (render dla `kwiatek`) | 14 016 | Orchid_Leaf, Orchid_Petal, Orchid_Lip, Orchid_Column, Plant_Stem, Pot_Ceramic, Soil |
| `public/models/kwiatek.glb` | Kalanchoe — różowe kwiaty w ceramicznej doniczce | 15 612 | Plant_Green, Kalanchoe_Petal, Flower_Center, Plant_Stem, Pot_Ceramic, Soil |
| `public/models/skrzydlokwiat.glb` | Skrzydłokwiat (Spathiphyllum) — białe spathe, spadiks, ciemne liście | 16 700 | Spath_Leaf, Spath_Flower, Spath_Spadix, Plant_Stem, Pot_Ceramic, Soil |
| `public/models/fikus.glb` | Fikus (Ficus elastica) — skórzaste liście na zdrewniałym pniu | 23 102 | Ficus_Leaf, Ficus_Bark, Pot_Ceramic, Soil |
| `public/models/palma.glb` | Palma areka — pierzaste liście, terakotowa doniczka | 41 680 | Palm_Leaf, Palm_Stem, Palm_Cane, Pot_Ceramic, Soil |
| `public/models/suchiatki.glb` | Suchiatki (trawa pampasowa) w ceramicznym wazonie | 19 768 | Pampas_Plume, Pampas_Leaf, Pampas_Stem, Pot_Ceramic, Soil |
| `public/models/wazon-kwiaty.glb` | Bukiet róż (live: 9 róż) w szklanym wazonie z wodą | 31 960 | Rose_Petal, Rose_Petal_Cream, Rose_Leaf, Rose_Stem, Glass_Vase, Vase_Water |
| `public/models/wazon-kwiaty-render.glb` | Bukiet róż — wariant render (13 róż, głębsza siatka płatków) | 49 326 | Rose_Petal, Rose_Petal_Cream, Rose_Leaf, Rose_Stem, Glass_Vase, Vase_Water |
| `public/models/kwiaty-w-wazonie.glb` | Tulipany (różowe i kremowe) w kamionkowym wazonie | 8 832 | Tulip_Petal_Pink, Tulip_Petal_Cream, Tulip_Leaf, Plant_Stem, Pot_Ceramic, Soil |

`monstera-srednia` nie ma pliku GLB — jest modelowana proceduralnie w `public/js/appliances.js` (`proc: 'monstera'`).

### Biblioteka dekoracji — sprzęt kuchenny na blat (S299 f2, Blender, licencja projektu)

Własne modele proceduralne (Blender 4.4, Python: bryły z fazowaniami + obroty bryły, proceduralne tekstury PBR wbudowane w GLB jako JPEG, podstawa y=0, skala rzeczywista). Nazwy i id generyczne — bez marek producentów. Licencja: MIT (jak projekt). Modele `czajnik` i `toster` zastąpiły wcześniejsze wersje proceduralne z `appliances.js` (dekoracje mają teraz `model: *.glb`).

| Plik | Model | Trójkąty | Rozmiar | Materiały |
|---|---|---|---|---|
| `public/models/robot-kuchenny.glb` | Robot kuchenny typu „wszystko w jednym” (miska stalowa, pokrywka z miarką, pochylony ekran dotykowy) | 4 716 | 363 KB | Robot_Graphite, Robot_Steel, Robot_Lid, Robot_Light, Robot_Screen |
| `public/models/mikser.glb` | Mikser planetarny (kremowy, misa stalowa, trzepaczka) | 5 736 | 300 KB | Mixer_Cream, Mixer_Steel, Mixer_Dark |
| `public/models/airfryer.glb` | Airfryer — frytkownica beztłuszczowa (koszyk z uchwytem, panel dotykowy) | 1 792 | 239 KB | Airfryer_Black, Airfryer_Grey, Airfryer_Screen, Airfryer_Dark |
| `public/models/blender.glb` | Blender kielichowy (szklany dzban, stalowe noże, czarna pokrywka) | 3 312 | 272 KB | Blender_Graphite, Blender_Steel, Blender_Black, Blender_Glass |
| `public/models/suszarka-do-wlosow.glb` | Suszarka do włosów (różowo-miedziana, dysza, rączka) | 3 036 | 212 KB | Dryer_Rose, Dryer_Dark, Dryer_Steel |
| `public/models/patelnia.glb` | Patelnia 26 cm z długim uchwytem | 2 344 | 196 KB | Pan_Nonstick, Pan_Steel, Pan_Handle |
| `public/models/garnek.glb` | Garnek 24 cm z pokrywką (szkło + stal, czarny uchwyt) | 3 136 | 231 KB | Pot_Steel, Pot_Knob, Pot_LidGlass |
| `public/models/czajnik.glb` | Czajnik elektryczny (stal + czarny plastik; zastąpił wersję proceduralną) | 3 464 | 220 KB | Kettle_Steel, Kettle_Black, Kettle_Dark |
| `public/models/toster.glb` | Toster 2-kromkowy (chrom + czarne płyty; zastąpił wersję proceduralną) | 2 608 | 201 KB | Toaster_Steel, Toaster_Black, Toaster_Dark |

### Biblioteka dekoracji — siedziska (S299 f2, Blender, licencja projektu)

Własne modele proceduralne (Blender 4.4, Python: bryły z fazowaniami, linie gięte z rurek, obroty bryły, tkaniny/polerowane metale z proceduralną teksturą PBR wbudowaną w GLB). Style generyczne — bez marek producentów (nazwy i id opisowe). Licencja: MIT (jak projekt).

| Plik | Model | Trójkąty | Rozmiar | Materiały |
|---|---|---|---|---|
| `public/models/krzeslo-tapicerowane.glb` | Krzesło tapicerowane (tkanina, drewniane nogi) | 1 924 | 128 KB | Chair_Fabric, Chair_Wood, Chair_Glide |
| `public/models/krzeslo-rattan.glb` | Krzesło rattanowe (plecionka na giętej ramie, poduszka) | 3 252 | 286 KB | Rattan_Frame, Rattan_Weave, Rattan_Cushion |
| `public/models/krzeslo-drewniane.glb` | Krzesło drewniane klasyczne (pionowe listwy w oparciu) | 2 140 | 98 KB | Chair_Oak |
| `public/models/krzeslo-biurowe-ergonomiczne.glb` | Krzesło biurowe ergonomiczne (gwiazda 5 ramion z kółkami, podłokietniki, zagłówek) | 6 108 | 258 KB | Office_Mesh, Office_Frame, Office_Chrome, Office_Glide |
| `public/models/stolek-barkowy.glb` | Stołek barowy 75 cm (drewniany, podnóżek) | 2 968 | 139 KB | Stool_Wood, Stool_Metal |
| `public/models/fotel-nowoczesny.glb` | Fotel nowoczesny (boucle, szerokie podłokietniki, drewniane nogi) | 1 976 | 124 KB | Lounge_Boucle, Lounge_Wood |

### Biblioteka dekoracji — drobne dekoracje (S299 f2, Blender, licencja projektu)

Własne modele proceduralne (Blender 4.4, Python: bryły obrotowe, rurki gięte, tkaniny/wosk/szkło z proceduralną teksturą PBR wbudowaną w GLB). Licencja: MIT (jak projekt).

| Plik | Model | Trójkąty | Rozmiar | Materiały |
|---|---|---|---|---|
| `public/models/swiece.glb` | Trzy świece na ceramicznej tacy (wosk, knoty) | 2 532 | 139 KB | Candle_Wax, Candle_Tray, Candle_Wick |
| `public/models/dyfuzor-zapachowy.glb` | Dyfuzor zapachowy z trzcinami (szkło + olejek) | 2 180 | 132 KB | Diffuser_Glass, Diffuser_Liquid, Diffuser_Reed, Diffuser_Cap |
| `public/models/kosz-wiklinowy.glb` | Kosz wiklinowy z uszami (ciemne płótno w środku) | 3 936 | 310 KB | Basket_Wicker, Basket_Rim, Basket_Inner |
| `public/models/kubek.glb` | Kubek ceramiczny (glazura, ucho) | 1 080 | 71 KB | Mug_Ceramic, Mug_Inside |
| `public/models/dzbanek.glb` | Dzbanek ceramiczny z uchem i wylewką | 2 364 | 108 KB | Pitcher_Ceramic, Pitcher_Inside |
| `public/models/tacka.glb` | Tacka drewniana z metalowymi uchwytami | 1 004 | 73 KB | Tray_Wood, Tray_Metal |

### Kot (ragdoll-pet, CC BY 4.0) i fotel gamingowy (Poly Pizza, CC-BY 3.0)

| Plik | Model | Autor | Licencja | Źródło |
|---|---|---|---|---|
| `public/models/kot.glb` | Ragdoll Cat — realistyczny kot ze szkieletem i 10 animacjami (idle, walk, run, sit, lie, sleep, lifted, stretch, groom, paw); ~222 tys. trójkątów, kompresja Draco (2,3 MB) | lin-pycom | CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/) | https://github.com/lin-pycom/ragdoll-pet |
| `public/models/fotel-gamingowy.glb` | That Expensive Chair (fotel gamingowy; usunięto węzły podnóżka i metki) | Vladimir Ilic | CC-BY 3.0 (https://creativecommons.org/licenses/by/3.0/) | https://poly.pizza/m/5osCtu2pLwv |

`kot.glb` to model „ragdoll-pet” (lin-pycom, CC BY 4.0) w formacie GLB, zmodyfikowany: usunięty shape key `blink` i geometria skompresowana Draco (bez decymacji); animacje i szkielet zachowane. `fotel-gamingowy.glb` pobrano 2026-12-21 z Poly Pizza; ukryto/usunięto węzły podnóżka i metki (modyfikacja w rozumieniu CC-BY 3.0), reszta bez zmian. Licencje CC BY 4.0 i CC-BY 3.0 wymagają podania autora, tytułu, źródła i licencji — powyższa tabela stanowi atrybucję.

Wypełnij po weryfikacji stron źródłowych (Poly Pizza / renderahouse):

- `donica.glb`, `telewizor.glb`, `mikrofalowka.glb`, `wazon.glb`,
  `poduszki.glb`, `dywan.glb`, `laptop.glb`, `ksiazka.glb`, `ksiazki.glb`,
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
| `public/models/miska-z-owocami.glb` | Bowl of Fruit (miska z owocami; 764 trójkąty) | sirkitree | CC-BY 3.0 (https://creativecommons.org/licenses/by/3.0/) | https://poly.pizza/m/2kBAnLbWgMJ |
| `public/models/butelka-wina.glb` | Bottle of wine (butelka wina; 608 trójkątów) | Poly by Google | CC-BY 3.0 (https://creativecommons.org/licenses/by/3.0/) | https://poly.pizza/m/65Hf2EMEo4s |
| `public/models/czajnik-tradycyjny.glb` | Kettle (czajnik z uchem; 618 trójkątów) | MilkAndBanana | CC0 1.0 (Public Domain) | https://poly.pizza/m/XggUrd5f03 |
| `public/models/stos-talerzy.glb` | Stack of Plates (stos talerzy; 580 trójkątów) | Jarlan Perez | CC-BY 3.0 (https://creativecommons.org/licenses/by/3.0/) | https://poly.pizza/m/9_UWf719-wI |
| `public/models/mlynek-do-pieprzu.glb` | Pepper Grinder (młynek do pieprzu; 1 625 trójkątów) | MilkAndBanana | CC0 1.0 (Public Domain) | https://poly.pizza/m/5YSOGQw7jt |
| `public/models/sloik.glb` | Glass Jar (szklany słoik; 304 trójkąty) | Jarlan Perez | CC-BY 3.0 (https://creativecommons.org/licenses/by/3.0/) | https://poly.pizza/m/8dGz3QaoAG- |

Warianty render dekoracji (S299): `kwiatek.glb` (kalanchoe) → `kwiatek-render.glb` (różowy storczyk), `wazon-kwiaty.glb` (9 róż) → `wazon-kwiaty-render.glb` (13 róż); w trybie live używane są lżejsze modele.

## 5. Analityka (opcjonalny licznik odwiedzin)

- **counter.dev** — skrypt zewnętrzny `https://cdn.counter.dev/script.js`, ładowany dynamicznie z CDN tylko po skonfigurowaniu `window.STOLARZ_ANALYTICS` w `public/index.html` i tylko poza `localhost`/offline. Domyślnie wyłączony (pusty `id`); nie trafia do repozytorium ani do precache service workera. Po włączeniu przeglądarka wysyła zapytania bezpośrednio do counter.dev (widoczne są m.in. ID witryny, przesunięcie strefy czasowej i standardowe dane HTTP). Właściciela wyklucza przełącznik w menu ☰ → Pomoc (zapis `localStorage`: `stolarz_analytics_optout`) lub parametr `?no_stats=1` — wtedy skrypt w ogóle nie jest ładowany. Kod integracji: `public/js/analytics.js`; w komentarzu opisano, jak podłączyć GoatCounter lub Plausible. Przed włączeniem sprawdź regulamin i politykę prywatności counter.dev.
