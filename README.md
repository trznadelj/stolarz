# Stolarz

**Darmowy projektant mebli w przeglądarce — od pomysłu do listy cięcia, wyceny i instrukcji składania.**

[![Licencja: MIT](https://img.shields.io/badge/licencja-MIT-blue.svg)](LICENSE)
[![PWA offline](https://img.shields.io/badge/PWA-offline-brightgreen.svg)](docs/ANDROID.md)
[![Demo online](https://img.shields.io/badge/demo-online-success.svg)](https://stolarz.app/)

**[Otwórz demo online →](https://stolarz.app/)** · [Dokumentacja](#dokumentacja) · [GitHub](https://github.com/trznadelj/stolarz)

<a href="docs/renders/kuchnia-wow-20261227.png"><img src="docs/renders/kuchnia-wow-20261227.png" alt="Kuchnia WOW (2026) w Stolarzu" width="820"></a>

*Kuchnia WOW (2026) — przykładowa kuchnia w Stolarzu (kliknij, aby otworzyć pełny plik).*

Stolarz to polska aplikacja webowa (PWA) do projektowania mebli na wymiar i aranżacji pomieszczeń: szafki, szafy (także przesuwne), komody, regały, biurka, stoły, kuchnie, łóżka. Rysujesz w 3D i rzucie 2D, a aplikacja pilnuje poprawności projektu i przygotowuje dokumenty potrzebne w warsztacie. Działa w przeglądarce bez instalacji i konta — na komputerze, telefonie, telewizorze Samsung (Tizen) oraz w VR/AR — a po zainstalowaniu jako PWA także offline.

## Przykładowe pomieszczenia

| Kuchnia | Salon | Sypialnia | Łazienka |
|---|---|---|---|
| ![Kuchnia](public/icons/rooms/kuchnia.png) | ![Salon](public/icons/rooms/salon.png) | ![Sypialnia](public/icons/rooms/sypialnia.png) | ![Łazienka](public/icons/rooms/lazienka.png) |
| Parter domu | Mieszkanie w bloku | Biuro | Przedpokój |
| ![Parter domu](public/icons/rooms/parter.png) | ![Mieszkanie w bloku](public/icons/rooms/mieszkanie.png) | ![Biuro](public/icons/rooms/biuro.png) | ![Przedpokój](public/icons/rooms/przedpokoj.png) |

| Salon boho | Sypialnia hotelowa | Kuchnia z wyspą |
|---|---|---|
| ![Salon boho](public/icons/rooms/salon-boho.png) | ![Sypialnia hotelowa](public/icons/rooms/sypialnia-hotelowa.png) | ![Kuchnia z wyspą](public/icons/rooms/kuchnia-z-wyspa.png) |

| Kuchnia w U | Kuchnia szałwiowa | Pokój nastolatka |
|---|---|---|
| ![Kuchnia w U](public/icons/rooms/kuchnia-u.png) | ![Kuchnia szałwiowa](public/icons/rooms/kuchnia-szawlowa.png) | ![Pokój nastolatka](public/icons/rooms/nastolatek.png) |

| Łazienka z wanną | Pokój niemowlaka | Pokój 5-latka |
|---|---|---|
| ![Łazienka z wanną](public/icons/rooms/lazienka-z-wanna.png) | ![Pokój niemowlaka](public/icons/rooms/niemowlak.png) | ![Pokój 5-latka](public/icons/rooms/pieciolatek.png) |

### Linki do demo (deep link)

`?demo=kuchnia&mode=prezentacja` otwiera wybrany przykład od razu w podanym trybie (prezentacja włącza czysty widok kinowy). Dostępne slugi: `kuchnia`, `salon`, `sypialnia`, `lazienka`, `biuro`, `przedpokoj`, `garaz`, `poddasze`, `poddasze-szafa`, `pralnia`, `pokoj-nastolatka` (alias `nastolatek`), `salon-wariant-2` (alias `salon2`), `salon-boho`, `sypialnia-hotelowa`, `kuchnia-z-wyspa`, `kuchnia-u`, `kuchnia-szawlowa`, `lazienka-z-wanna`, `pokoj-niemowlaka`, `pokoj-5-latka`, `parter`, `mieszkanie-blok` (alias `mieszkanie`, `blok`). Tryby: `prezentacja`, `mebel` (alias `konstrukcja`), `pokoj` (alias `ustawianie`), `rzut`; akceptowane są też nazwy EN: `presentation`, `construction`, `furniture`, `plan`. Opcjonalnie `view=persp|iso|quad|top|front|side`. W menu Przykłady jest przycisk „Kopiuj link do demo”.

`?share=<id>` (np. `?share=kuchnia`, `?share=biuro`, `?share=kuchnia-z-wyspa`) otwiera pomieszczenie z oświetleniem wygenerowanym offline: pobiera `share/<id>/manifest.json`, wczytuje przykład z pola `demo` w trybie prezentacja, ustawia HDRI (`hdri.hdr`) jako środowisko sceny (tryb Foto, `PMREMGenerator`) i pokazuje badge „Oświetlenie: offline HDRI” oraz przycisk „Zobacz zdjęcia (3)” z galerią renderów. Gdy manifest ma `night: true` (`?share=kuchnia-z-wyspa`), HDRI jest nocny (ciemne niebo za oknami + ciepłe lampy), aplikacja przechodzi w tryb nocny (godzina 22:00, światło lamp), a badge brzmi „Oświetlenie: offline HDRI (noc)”. Wyniki leżą w `public/share/<id>/` (`manifest.json`, `hdri.hdr`, `photo-*.jpg`); pipeline, który je generuje (eksport GLB → HDRI → fotki → manifest), jest w osobnym, prywatnym repo `stolarz-offline`. Brak manifestu lub HDRI → zwykłe oświetlenie i komunikat w konsoli (bez błędu w UI). Te same zestawy są też w menu ☰ → **Prezentacje (HDRI)** (`kuchnia`, `biuro`, `kuchnia-z-wyspa` — noc): wybór wczytuje pokój w trybie prezentacji z jakością Wysoką i oświetleniem HDRI.

## Dlaczego Stolarz

- **Zero instalacji** — wystarczy przeglądarka; na telefonie i komputerze działa jako instalowalna PWA offline, bez CDN przy starcie.
- **Na każdym ekranie** — komputer, telefon, telewizor Samsung Tizen z pilotem, gogle VR (Meta Quest) oraz AR na telefonie z Androidem i ARCore.
- **Od pomysłu do produkcji** — projekt zamienia się w listę elementów (BOM), wycenę i ofertę, listę zakupów, rozkrój płyt, raport produkcyjny, etykiety, paczkę produkcyjną ZIP i instrukcję składania.
- **Kontrola poprawności (DRC)** — kolizje, elementy w ścianach, skrzydła drzwi wchodzące w meble, otwory pod łączniki, zawiasy, stabilność i inne błędy z klikalnymi podpowiedziami.
- **Render, który wygląda** — słońce według pory dnia i orientacji, tryb Auto z detekcją GPU/FPS, HDRI, Foto, ray tracing z odszumianiem, oświetlenie nocne z cieniami od lamp i pierwszoosobowe chodzenie po projekcie.
- **Asystent AI po polsku** — język naturalny (`nl "dodaj szafkę 80x220x60"`), parser regułowy offline i możliwość podłączenia własnego modelu LLM.
- **Otwarty kod** — licencja MIT, pełna dokumentacja po polsku i katalogi okuć oraz systemów meblowych.

## Tryby pracy

- **Rzut** — pełnoekranowy rysunek 2D: ściany (także działowe), okna, drzwi, schody, nazwy pomieszczeń i wymiary; edycja otworów, rysowanie ścian, import DXF oraz eksport rzutu do PNG/SVG/DXF.
- **Mebel** — płyty, drzwi, szuflady, okucia i łączenia, DRC, lista elementów (BOM) i wycena; wejście w tryb izoluje zaznaczony mebel, żeby wygodnie pracować nad jego konstrukcją.
- **Pokój** — szablony mebli, dekoracje, pomieszczenie, kolizje i przyciąganie do krawędzi; tu też zaczyna się montaż w AR, gdy mebel jest zaznaczony.
- **Prezentacja** — słońce i oświetlenie, render Auto/Normalny/Szybki/HDRI/Foto/Raytracing, dzień/noc, tryb kinowy, pełny ekran i widok dla klienta. Paleta **Nawigacja** przełącza **Orbitę** i **Chodzenie**. W Chodzeniu: joystick (lewy) i rozglądanie (prawy) na telefonie albo WASD/QE/A/D + mysz na komputerze, kółko = przód/tył, C = kucanie, Shift+kółko lub pinch = lornetka; kolizje działają, a Wstecz zamyka warstwy zamiast od razu wychodzić ze Stolarza.

Za **Prezentacją** w pasku trybów pojawiają się segmenty **VR** i **AR** — tylko na kompatybilnych urządzeniach. VR jest pokazywany na goglach (np. Meta Quest), a AR na telefonach z WebXR/ARCore. W trybie Pokój, z zaznaczonym meblem, AR uruchamia **montaż w AR** krok po kroku w skali 1:1; bez zaznaczenia stawia w AR cały pokój.

### Tryb TV

Na telewizorze Samsung (Tizen/SmartTV) Stolarz włącza **tryb TV** automatycznie; można go też wymusić parametrem `?tv=1` (albo wyłączyć `?tv=0`). Ekran startowy ma duże kafle (Przykłady, Nowy projekt, Wczytaj), galeria przykładów działa z pilota (D-pad, OK, Powrót), a w podglądzie i Prezentacji jest dock akcji: Dzień/Noc, Ujęcia, Obróć, Pełny ekran i Menu. Tryb działa też w 960×540 (w przeglądarce TV wystarczy zoom 200%).

W Prezentacji na TV jest też przycisk **🚶 Chodź / ■ Stop** (tryb chodzenia pierwszej osoby): strzałki ▲▼ idą przód/tył, ◀▶ obracają, OK otwiera drzwi na wprost, a Powrót wraca do orbity. Na pilocie **Play** włącza chodzenie (a poza Prezentacją: otwiera Przykłady / podgląd 3D / Prezentację), **Pause/Stop** je wyłącza i cofa o ekran. Strzałki pilota działają także po kliknięciu modelu wskaznikiem myszy (ruch kursora jest tłumaczony na nawigację).

## Funkcje

- **Modelowanie 3D i rzut 2D (CAD)** — płyty, drzwi, szuflady, ramy i dekoracje; przesuwanie z kolizjami i przyciąganiem, ołówek, metr, warstwy, cofnij/ponów, widoki perspektywa/izometria/góra/przód/bok/4 widoki, czarno-biały szkic techniczny (także w 4 widokach) oraz pełnoekranowy rzut 2D ze ścianami, oknami, drzwiami i schodami. W panelu Dodaj → **Szafka z płyt** kreator z wymiarów zewnętrznych W/H/D/T buduje gotową bryłę z luźnych płyt (boki, dno, góra, półki, plecy, drzwi, cokół) z łącznikami i zawiasami, a PPM / Właściwości płyty → **Dodaj płytę przyległą** (z prawej, z lewej, nad, pod, z przodu, z tyłu) dostawia dopasowaną płytę ze stykiem i połączeniem — bez wpisywania wymiarów.
- **Rzut 2D — okna i drzwi** — kliknięcie otworu w rzucie zaznacza go i pokazuje panel: pozycja w mm od początku ściany, szerokość, wysokość, parapet i typ okna; przeciąganie ze snapem 10 mm, linie pomocnicze wymiarów oraz drzwi wewnętrzne rysowane ze skrzydłem i łukiem otwarcia.
- **Szczegóły mebla 🔍** — ikona przy zaznaczonym meblu, PPM → „Szczegóły mebla” lub komenda `detail`: osobne okno 3D z rozkładem (exploded), elementami łączącymi, x-ray, wymiarami, miejscami wiercenia i listą elementów.
- **Szablony i katalogi** — szafki, szafy (w tym przesuwne i pod skosem), komody, regały, biurka, łóżka, stoły, krzesła, kuchnia i cargo; kreator korpusu, kreator szafy przesuwnej, stelaże szuflad (Leroy Merlin, Häfele, Blum, Hettich, Grass i inne), systemy przesuwne Sevroll, uchwyty, drążki i wieszaki.
- **Kuchnie na wymiar** — narożna 128×60 z karuzelą 3/4 albo systemami LeMans II / Magic Corner II (wieloosiowe kosze), narożna 900×900 (LeMans / Magic Corner), blat L/U z jednego monolitu (presety grubości i krawędzi, łączenie mitrą 45°), wyspa i półwysep (okap wyspowy, hokery), fronty shaker/MDF/lakier, szafka szklana z LED, słupki 2200, cargo, spiżarka, lodówka podblatowa i zmywarka 450; widoczne wnętrze lodówki, drzwi lodówki do zabudowy (2 skrzydła), płytki metro / 60×120 / 120×120 / kamień.
- **Meble i okucia** — szuflady inset/external (wpuszczane lub nakładane), drzwi wewnętrzne (inset) z geometrią zawiasów inset, zawiasy dobierane do wysokości (wąskie drzwi do 500 mm — maks. 3, górne — 2), tył MDF/HDF 3 mm zamiast płyty na konfirmaty oraz łączenie górnej płyty na mimośrodach.
- **Pomieszczenia i dekoracje** — gotowe przykłady (Kuchnia, Kuchnia w U, Kuchnia szałwiowa, Kuchnia z wyspą, Salon, Sypialnia, Sypialnia hotelowa, Łazienka, Łazienka z wanną — wanna wolnostojąca, mozaika i kosmetyki, Pokój niemowlaka, Pokój 5-latka, Pokój nastolatka, Przedpokój, Biuro, Garaż, Poddasze, Pralnia, Parter domu, Mieszkanie w bloku i inne), proceduralny sprzęt AGD, meble tapicerowane i narzędzia warsztatowe, modele GLB (m.in. deska do krojenia, ekspresy, kwiaty, owoce, butelka, czajnik, talerze), akcesoria biurkowe (monitor, klawiatura i mysz), tekstury PBR i dekoracje Kronospan. Obrazy w ramie mają 4 wzory graficzne albo własne zdjęcie (JPG/PNG/WebP) i ramy do wyboru; zasłony rozsuwają się kliknięciem (Alt+klik lub klik w zaznaczone), a oświetlenie sufitowe LED (obwodowe/linia przez środek, ciepłe/białe, jasność) włącza się w panelu pomieszczenia lub komendą `ceiling`. Dekoracje mogą mieć wariant live i render (np. kwiatek, wazon z kwiatami) — wariant render włącza się w trybie Foto/ray tracing, przy eksporcie GLB/FBX/OBJ oraz pod adresem ?render=1 (dla eksportu do Blendera).
- **Warsztat** — jedno okno z zakładkami: **Płyty i rozkrój** (BOM, rozkrój arkuszy 2800 × 2070 mm lub własnych, DXF/CSV/wydruk, paczka produkcyjna ZIP), **Zakupy i cena** (lista zakupów, wycena z marżą/VAT, cennik warsztatu, oferta do druku; także **wycena per mebel**: kwota brutto każdego mebla + wiersz „Wspólne”, bez rozpisu na materiały i robociznę), **Montaż** (instrukcja składania z wkrętarką, kątownikiem i wizualnymi krokami, karta pomiaru) i **Kontrola/DRC**. Paczka produkcyjna ZIP zawiera m.in. DXF/CSV rozkroju, rysunki płyt PDF, etykiety Code 128, raport produkcyjny, instrukcję i kartę pomiaru; pliki CNC (BTL, WoodWop, TCN, G-code) są dostępne w oknie instrukcji składania.
- **Prezentacja, PWA, VR/AR i TV** — render **Auto** (detekcja GPU/FPS), Normalny, Szybki, HDRI (czyste światło z mapy), Foto (pełne światło + SSAO + cienie), Raytracing z odszumianiem; dzień/noc, tryb kinowy, pełny ekran, paleta **Nawigacja** (Orbita/Chodzenie), menu ☰ → Prezentacje (HDRI), zrzuty PNG, eksport FBX i rzutu do PNG/SVG, ekran startowy (splash) i okno postępu; PWA na Android, VR na Meta Quest i AR 1:1 na telefonie (w tym montaż w AR).
- **Wydajność i UX** — tryb renderu **Auto** wykrywa GPU i mierzy FPS na starcie (ręczny wybór jest zapamiętywany w `localStorage`), **Szybki** wyłącza cienie, HDRI i lampy; czarno-biały szkic techniczny (także w 4 widokach), ekran powitalny z przyciskiem **Zobacz przykłady**, pogrupowane Przykłady oraz Cofnij/Ponów.

Pełny opis funkcji, trybów i interfejsu: **[docs/wiki/Funkcje.md](docs/wiki/Funkcje.md)**.

## Szybki start

**Użytkownik**

1. Otwórz **[demo online](https://stolarz.app/)** — projektowanie działa od razu w przeglądarce.
2. W przeglądarce wybierz „Zainstaluj aplikację” lub w menu ☰ aplikacji „Zainstaluj aplikację…”, aby korzystać z niej offline jak z aplikacji.

### Dev quickstart

```bash
npm install
npm start                  # node server.js → http://localhost:3000
npm test                   # fast: node scripts/run-tests.mjs --fast (1020+ testów)
npm run test:batch         # wszystkie testy Node (three.js, rooms, serwer)
npm run test:browser       # tylko testy z markerem // @browser (Chrome)
npm run test:daily         # batch + smoke (headless Chrome) + e2e
node scripts/run-tests.mjs --changed  # S466: tylko testy powiązane ze zmianami git diff main...HEAD
node scripts/run-tests.mjs --fast --update  # S492: nadpisz goldeny (snapshoty) po świadomej zmianie
node scripts/run-tests.mjs --batch --full   # S492: batch także z SKIP_BATCH (kruche/browser/serwer; domyślnie pomijane)
```

Struktura katalogów i architektura: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) · model danych projektu: [docs/DATA-MODEL.md](docs/DATA-MODEL.md) · zasady współpracy (szablony, dekoracje, pokoje, testy): [CONTRIBUTING.md](CONTRIBUTING.md). Nowy test to po prostu nowy plik w `scripts/tests/*.test.mjs` — auto-discovery (`scripts/run-tests.mjs`) wlicza go bez rejestracji; testy wymagające Chrome oznacz `// @browser`. Krótka ściąga skryptów (testy, ikony, CI, monitor): [scripts/README.md](scripts/README.md).

**Deweloper** (Node.js >= 22.5)

```bash
npm install
npm start                  # http://localhost:3000
npm test                   # fast: node scripts/run-tests.mjs --fast (1020+) - w trakcie pracy / podagenty
npm run test:batch         # batch: wszystkie testy node (three.js, rooms, serwer, spawn) - przed commitem
npm run test:browser       # browser: tylko pliki // @browser (Chrome)
npm run test:daily         # daily: batch + smoke (headless Chrome) + e2e - przed squash/push do GitHuba
```

### Hooki git (S466)

```bash
git config core.hooksPath .githooks
```

`.githooks/pre-commit` (szybki, <2 s) sprawdza przed commitem: limity długości plików (`public/app.js` < 5400, `public/js/scene.js` < 5100 — dawny próg 5450, `public/js/templates.js` < 2400, `public/js/appliances.js` < 3150), składnię `node --check` wszystkich stagingowanych `.js`/`.mjs` oraz `public/sw.js` — commit deva ze zmianą SW jest odrzucany przez `.githooks/commit-msg`, chyba że komunikat zawiera `sw` i `bump` (np. `chore(sw): bump cache po S467`); SW bumpuje Frodo przez `gen-sw`. Wyłączenie: `SKIP_HOOKS=1 git commit ...`. `node scripts/run-tests.mjs --changed` uruchamia tylko testy powiązane ze zmianami z `git diff main...HEAD` (po importach/grafie/nazwie; fallback: pełny batch), a `--changed --list` je wypisuje.

Testy mają trzy poziomy: **fast** (`npm test`, `node scripts/run-tests.mjs --fast`; obecnie 1020+ testów) to szybkie testy czystej logiki (m.in. rozkrój, wycena, BOM, NLP, plan, i18n) do częstego uruchamiania w trakcie pracy i przez podagentów; **batch** (`npm run test:batch`) uruchamia wszystkie pliki `scripts/tests/*.test.mjs` (także testy three.js, pomieszczeń i serwera) przed commitem; **daily** (`npm run test:daily`, alias `test:all`) dokłada `smoke` i e2e i służy do uruchamiania przed squash/push do GitHuba. Nowe testy (plik `scripts/tests/<nazwa>.test.mjs`) są wykrywane automatycznie przez `scripts/run-tests.mjs` — trafiają do fast, jeśli testują czystą logikę i nie wymagają three.js/przeglądarki/serwera; testy z Chrome oznacz `// @browser`, a cięższe (three.js/serwer) dopisz do `SKIP_FAST` w runnerze (idą wtedy tylko w batch). Testy oznaczone `// @browser` uruchomisz przez `npm run test:browser` (albo `node scripts/run-tests.mjs --browser`), a listę plików wypisze `node scripts/run-tests.mjs --list`. Nie przesadzaj z liczbą testów: najpierw sprawdź, czy istniejący test już nie pokrywa przypadku.

#### Goldeny (`--update`) i stabilizacja CI (S492)

- **Goldeny/snapshoty:** helper `scripts/tests/goldens.mjs` (`assertGolden('nazwa.json', dane)`); pliki lądują w `scripts/tests/goldens/` (albo `STOLARZ_GOLDENS_DIR`). Zwykły bieg porównuje (CRLF→LF, końcowy newline) i pokazuje pierwszą różnicę; świadome odświeżenie: **`node scripts/run-tests.mjs --update`** (alias `--update-goldens`; działa z `--fast`/`--batch`/`--changed`; ustawia `STOLARZ_UPDATE_GOLDENS=1` dla testów).
- **Kruche testy poza batchem:** `SKIP_BATCH` w `scripts/run-tests.mjs` (`vr-frame` — headless Chrome/fake WebXR, `eval` — spawn eval-ai, `https`/`mime` — spawn serwera/portów localhost). Pliki zostają w repo; `npm run test:batch` je pomija, `node scripts/run-tests.mjs --batch --full` (lub `--browser` dla `@browser`) je włącza.
- **Timeouty:** `run-tests.mjs` ustawia `--test-timeout` per test (`STOLARZ_TEST_CASE_TIMEOUT_MS`, domyślnie 5 min) i limit całego biegu (`STOLARZ_TEST_TIMEOUT_MS`, domyślnie 30 min; kod 124). `remote-run.mjs` ma `--timeout <s>` (`STOLARZ_CI_TIMEOUT`, domyślnie 1800 s) + timeout SSH; CI w kontenerze używa `timeout -k 15` na `npm run`.
- **CI (serwer):** `scripts/ci-branch.sh` (kopia w repo; na serwerze `~/stolarz-ci/ci-branch.sh`) montuje npm cache `~/stolarz-ci/npm-cache` i używa `node_modules` z `~/stolarz-ci/node_modules` ponownie, gdy hash `package-lock.json` się nie zmienił (`node_modules/.ci-lock-hash`) — szybszy `npm ci`. Po biegu emituje `=== CI SUMMARY {json}` i porównuje do baseline taska (`~/stolarz-ci/baseline-<task>.json`): `fail` > baseline, spadek `tests` o >5 albo wzrost `skipped` o >3 → `=== CI BASELINE FAIL` (kod 3 / remote-run czerwony). Nowy baseline: `node scripts/remote-run.mjs test --update-baseline` (dla `ci`/`test` baseline aktualizuje się sam).
- `remote-run.mjs` pokazuje na końcu `summary` i `baseline` (zamiast tylko tail) i zwraca nie-zero przy `BASELINE FAIL`.
- **Baseline — kiedy `--update-baseline`:** baseline jest per task (`test`, `test:batch`) w `~/stolarz-ci/baseline-<task>.json` na serwerze; zwykły bieg porównuje `fail` (nie może wzrosnąć), `tests` (spadek >5 = FAIL) i `skipped` (wzrost >3 = FAIL). Aktualizuj baseline **świadomie**, po zmianie liczby/zbioru testów (np. dodanie/usunięcie całego pakietu testów, zmiana `SKIP_BATCH`/`SKIP_FAST`, nowy suite na main) albo po zaakceptowaniu znanych failów — komendą `node scripts/remote-run.mjs test:batch --update-baseline` (dla `test` na ref `ci` baseline aktualizuje się sam). Nie używaj `--update-baseline` do ukrywania nowych błędów — najpierw napraw testy. Po aktualizacji kolejny bieg powinien pokazać `=== CI BASELINE ok`; jeśli chcesz podnieść baseline po dodaniu testów, zrób to na zielonym main (`fail=0`).

Zmienne środowiskowe: `PORT` (domyślnie 3000), `HOST` (domyślnie 0.0.0.0). Frontend z `public/` można też hostować na dowolnym serwerze statycznym (np. GitHub Pages); konto i zapis projektów na serwerze wymagają backendu `server.js`. Szczegóły: [docs/wiki/Instalacja.md](docs/wiki/Instalacja.md) i [docs/ANDROID.md](docs/ANDROID.md).

## Dokumentacja

| Dokument | Zawartość |
|---|---|
| [Wiki użytkownika](docs/wiki/Home.md) | Instalacja, funkcje, linia komend, FAQ |
| [Funkcje — szczegóły](docs/wiki/Funkcje.md) | Tryby pracy, modelowanie, render, szablony, DRC, BOM, interfejs, sterowanie |
| [Linia komend](docs/wiki/Linia-komend.md) | Polecenia, składnia i przykłady |
| [FAQ](docs/wiki/FAQ.md) | Najczęstsze pytania |
| [docs/ANDROID.md](docs/ANDROID.md) | PWA, TWA do Google Play, VR / Meta Quest |
| [docs/llm.md](docs/llm.md) | Warstwa językowa i podłączanie modeli LLM |
| [docs/ai-interface.md](docs/ai-interface.md) | Interfejs AI |
| [docs/design-checklist.md](docs/design-checklist.md) | Checklista jakości wnętrza: dostęp od drzwi, ergonomia, feng-shui, światło, zasady AI |
| [docs/photo-quote-experiment.md](docs/photo-quote-experiment.md) | Eksperymentalna wycena kuchni ze zdjęcia |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Status, znane ograniczenia, plan rozwoju i szczegóły techniczne |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Mapa repo, bootstrap, store/hooki, jednostki, testy |
| [docs/DATA-MODEL.md](docs/DATA-MODEL.md) | Schemat projektu: elementy, dekoracje, szablony, pokój, wersjonowanie |
| [docs/wzornik-zawias-35.md](docs/wzornik-zawias-35.md) | Wzornik STL do zawiasów Ø35 (jig, otwory 35/8/5 mm) |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Jak dodać szablon, dekorację, pokój, test; zasady |

### Statystyki (opcjonalne)

Demo na GitHub Pages może korzystać z lekkiego licznika odwiedzin **[counter.dev](https://counter.dev/)** (zewnętrzny skrypt z CDN, domyślnie wyłączony). Aby go włączyć, wpisz swoje `data-id` z counter.dev w `public/index.html`:

```html
window.STOLARZ_ANALYTICS = { provider: 'counter', id: 'TWOJE-DATA-ID' };
```

Pusty `id` oznacza licznik wyłączony. Licznik nie ładuje się na `localhost`/`127.0.0.1`/`file:`, offline ani przy włączonym wykluczeniu. **Właściciel nie jest liczony**: w menu ☰ → Pomoc włącz „Nie licz moich wizyt w statystykach (tutaj)” (zapis w `localStorage`: `stolarz_analytics_optout`) albo wejdź z parametrem `?no_stats=1` (`?no_stats=0` wyłącza wykluczenie).

## Status i znane ograniczenia

- Wymiarówka szuflad i systemów przesuwnych opiera się na danych katalogowych (światła, długości) — przed produkcją zweryfikuj z instrukcją konkretnego systemu.
- Brak symulacji obciążenia i pełnej kinematyki okuć; ray tracing wymaga WebGL2 i jest zalecany na desktopie.
- VR/AR działają przez WebXR i wymagają HTTPS: VR na goglach (np. Meta Quest), AR w Chrome na Androidzie z ARCore; segmenty pojawiają się tylko na kompatybilnych urządzeniach.
- Tryb TV jest przystosowany do pilota D-pad (Samsung Tizen); na innych urządzeniach można go wymusić parametrem `?tv=1`.
- Tekstury Kronospan są opcjonalne — można je wyłączyć parametrem `?krono=0` i przejść na proceduralne tekstury drewna.
- Wycena kuchni ze zdjęcia ma status eksperymentalny (BYOK).

Więcej: [docs/ROADMAP.md](docs/ROADMAP.md).

## Licencja

Kod na licencji **MIT** ([LICENSE](LICENSE)). Pełne informacje o zależnościach, zasobach i znakach towarowych: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
