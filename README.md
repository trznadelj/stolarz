# Stolarz

**Darmowy projektant mebli w przeglądarce — od pomysłu do listy cięcia, wyceny i instrukcji składania.**

[![Licencja: MIT](https://img.shields.io/badge/licencja-MIT-blue.svg)](LICENSE)
[![PWA offline](https://img.shields.io/badge/PWA-offline-brightgreen.svg)](docs/ANDROID.md)
[![Demo online](https://img.shields.io/badge/demo-online-success.svg)](https://trznadelj.github.io/stolarz/)

**[Otwórz demo online →](https://trznadelj.github.io/stolarz/)** · [Dokumentacja](#dokumentacja) · [GitHub](https://github.com/trznadelj/stolarz)

<a href="docs/renders/kuchnia-render-20261220.png"><img src="docs/renders/kuchnia-render-20261220.png" alt="Render kuchni w Stolarzu" width="820"></a>

*Render przykładowej kuchni w Stolarzu (kliknij, aby otworzyć pełny plik).*

Stolarz to polska aplikacja webowa (PWA) do projektowania mebli na wymiar i aranżacji pomieszczeń: szafki, szafy (także przesuwne), komody, regały, biurka, stoły, kuchnie, łóżka. Rysujesz w 3D i rzucie 2D, a aplikacja pilnuje poprawności projektu i przygotowuje dokumenty potrzebne w warsztacie. Działa w przeglądarce bez instalacji i konta — a po zainstalowaniu jako PWA także offline.

## Przykładowe pomieszczenia

| Kuchnia | Salon | Sypialnia | Łazienka |
|---|---|---|---|
| ![Kuchnia](public/icons/rooms/kuchnia.png) | ![Salon](public/icons/rooms/salon.png) | ![Sypialnia](public/icons/rooms/sypialnia.png) | ![Łazienka](public/icons/rooms/lazienka.png) |
| Parter domu | Mieszkanie w bloku | Biuro | Przedpokój |
| ![Parter domu](public/icons/rooms/parter.png) | ![Mieszkanie w bloku](public/icons/rooms/mieszkanie.png) | ![Biuro](public/icons/rooms/biuro.png) | ![Przedpokój](public/icons/rooms/przedpokoj.png) |

| Salon boho | Sypialnia hotelowa | Kuchnia z wyspą |
|---|---|---|
| ![Salon boho](public/icons/rooms/salon-boho.png) | ![Sypialnia hotelowa](public/icons/rooms/sypialnia-hotelowa.png) | ![Kuchnia z wyspą](public/icons/rooms/kuchnia-z-wyspa.png) |

| Łazienka z wanną | Pokój niemowlaka | Pokój 5-latka |
|---|---|---|
| ![Łazienka z wanną](public/icons/rooms/lazienka-z-wanna.png) | ![Pokój niemowlaka](public/icons/rooms/niemowlak.png) | ![Pokój 5-latka](public/icons/rooms/pieciolatek.png) |

### Linki do demo (deep link)

`?demo=kuchnia&mode=prezentacja` otwiera wybrany przykład od razu w podanym trybie (prezentacja włącza czysty widok kinowy). Dostępne slugi: `kuchnia`, `salon`, `sypialnia`, `lazienka`, `biuro`, `przedpokoj`, `garaz`, `poddasze`, `poddasze-szafa`, `pralnia`, `pokoj-nastolatka` (alias `nastolatek`), `salon-wariant-2` (alias `salon2`), `salon-boho`, `sypialnia-hotelowa`, `kuchnia-z-wyspa`, `lazienka-z-wanna`, `pokoj-niemowlaka`, `pokoj-5-latka`, `parter`, `mieszkanie-blok` (alias `mieszkanie`). Tryby: `prezentacja`, `konstrukcja`, `ustawianie`, `rzut` (akceptowane też nazwy EN: `presentation`, `construction`, `furniture`, `plan`); opcjonalnie `view=persp|iso|quad|top|front|side`. W menu Przykłady jest przycisk „Kopiuj link do demo”.

`?share=<id>` (np. `?share=kuchnia`, `?share=biuro`, `?share=kuchnia-z-wyspa`) otwiera pomieszczenie z oświetleniem wygenerowanym offline: pobiera `share/<id>/manifest.json`, wczytuje przykład z pola `demo` w trybie prezentacja, ustawia HDRI (`hdri.hdr`) jako środowisko sceny (tryb Foto, `PMREMGenerator`) i pokazuje badge „Oświetlenie: offline HDRI” oraz przycisk „Zobacz zdjęcia (3)” z galerią renderów. Gdy manifest ma `night: true` (`?share=kuchnia-z-wyspa`), HDRI jest nocny (ciemne niebo za oknami + ciepłe lampy), aplikacja przechodzi w tryb nocny (godzina 22:00, światło lamp), a badge brzmi „Oświetlenie: offline HDRI (noc)”. Wyniki leżą w `public/share/<id>/` (`manifest.json`, `hdri.hdr`, `photo-*.jpg`); pipeline, który je generuje (eksport GLB → HDRI → fotki → manifest), jest w osobnym, prywatnym repo `stolarz-offline`. Brak manifestu lub HDRI → zwykłe oświetlenie i komunikat w konsoli (bez błędu w UI). Te same zestawy są też w menu ☰ → **Prezentacje (HDRI)** (`kuchnia`, `biuro`, `kuchnia-z-wyspa` — noc): wybór wczytuje pokój w trybie prezentacji z jakością Wysoką i oświetleniem HDRI.

## Dlaczego Stolarz

- **Zero instalacji** — wystarczy przeglądarka; na telefonie i komputerze działa jako instalowalna PWA offline, bez CDN przy starcie.
- **Od pomysłu do produkcji** — projekt zamienia się w listę elementów (BOM), wycenę i ofertę, rozkrój płyt, raport produkcyjny, etykiety i instrukcję składania.
- **Kontrola poprawności (DRC)** — kolizje, elementy w ścianach, skrzydła drzwi wchodzące w meble, otwory pod łączniki, zawiasy, stabilność i inne błędy z klikalnymi podpowiedziami.
- **Render, który wygląda** — słońce według pory dnia i orientacji, tryb Foto z HDR, ray tracing z odszumianiem, oświetlenie nocne z cieniami od lamp.
- **Asystent AI po polsku** — język naturalny (`nl "dodaj szafkę 80x220x60"`), parser regułowy offline i możliwość podłączenia własnego modelu LLM.
- **Otwarty kod** — licencja MIT, pełna dokumentacja po polsku i katalogi okuć oraz systemów meblowych.

## Tryby pracy

- **Rzut** — pełnoekranowy rysunek 2D: ściany, okna, drzwi, schody, nazwy pomieszczeń i wymiary.
- **Konstrukcja** — płyty, drzwi, szuflady, okucia i łączenia, DRC, lista elementów i wycena.
- **Ustawianie** — szablony mebli, dekoracje, pomieszczenie, kolizje i przyciąganie do krawędzi.
- **Prezentacja** — słońce i oświetlenie, tryby Normalny/Foto/Ray tracing, dzień/noc, widok dla klienta.

## Funkcje

- **Modelowanie 3D i rzut 2D (CAD)** — płyty, drzwi, szuflady, ramy i dekoracje; przesuwanie z kolizjami i przyciąganiem, ołówek, metr, warstwy, cofnij/ponów, widoki perspektywa/izometria/góra/przód/bok/4 widoki oraz pełnoekranowy rzut 2D ze ścianami, oknami, drzwiami i schodami.
- **Rzut 2D — okna i drzwi** — kliknięcie otworu w rzucie zaznacza go i pokazuje panel: pozycja w mm od początku ściany, szerokość, wysokość, parapet i typ okna; przeciąganie ze snapem 10 mm, linie pomocnicze wymiarów oraz drzwi wewnętrzne rysowane ze skrzydłem i łukiem otwarcia.
- **Szczegóły mebla 🔍** — ikona przy zaznaczonym meblu, PPM → „Szczegóły mebla” lub komenda `detail`: osobne okno 3D z rozkładem (exploded), elementami łączącymi, x-ray, wymiarami, miejscami wiercenia i listą elementów.
- **Szablony i katalogi** — szafki, szafy (w tym przesuwne i pod skosem), komody, regały, biurka, łóżka, stoły, krzesła, kuchnia i cargo; kreator korpusu, kreator szafy przesuwnej, stelaże szuflad (Leroy Merlin, Häfele, Blum, Hettich, Grass i inne), systemy przesuwne Sevroll, uchwyty, drążki i wieszaki.
- **Pomieszczenia i dekoracje** — gotowe przykłady (Kuchnia, Salon, Sypialnia, Łazienka, Łazienka z wanną — wanna wolnostojąca, mozaika i kosmetyki, Pokój niemowlaka, Pokój 5-latka, Przedpokój, Biuro, Garaż, Poddasze, Parter domu, Mieszkanie w bloku i inne), proceduralny sprzęt AGD, meble tapicerowane i narzędzia warsztatowe, modele GLB (m.in. deska do krojenia, ekspresy, kwiaty, owoce, butelka, czajnik, talerze), tekstury PBR i dekoracje Kronospan. Obrazy w ramie mają 4 wzory graficzne albo własne zdjęcie (JPG/PNG/WebP) i ramy do wyboru; zasłony rozsuwają się kliknięciem (Alt+klik lub klik w zaznaczone), a oświetlenie sufitowe LED (obwodowe/linia przez środek, ciepłe/białe, jasność) włącza się w panelu pomieszczenia lub komendą `ceiling`. Dekoracje mogą mieć wariant live i render (np. kwiatek, wazon z kwiatami) — wariant render włącza się w trybie Foto/ray tracing, przy eksporcie GLB/FBX/OBJ oraz pod adresem ?render=1 (dla eksportu do Blendera).
- **Dokumenty warsztatowe** — BOM i wycena z marżą/VAT (także **wycena per mebel**: kwota brutto każdego mebla + wiersz „Wspólne”, bez rozpisu na materiały i robociznę), oferta do druku, rozkrój płyt (arkusze 2800 × 2070 mm lub własne, DXF/CSV/wydruk), instrukcja składania z rysunkami izometrycznymi SVG, raport produkcyjny i etykiety płyt z kodami Code 128.
- **Prezentacja, PWA i VR** — tryby renderu Normalny/Foto/Ray tracing, dzień/noc, tryb kinowy, menu ☰ → Prezentacje (HDRI), zrzuty PNG, eksport FBX i rzutu do PNG/SVG, ekran startowy (splash) i okno postępu przy wczytywaniu, PWA na Android i WebXR na Meta Quest (VR wygląda jak prezentacja: czyste PBR, światła w mm, mniejszy panel i marker teleportu).

Pełny opis funkcji, trybów i interfejsu: **[docs/wiki/Funkcje.md](docs/wiki/Funkcje.md)**.

## Szybki start

**Użytkownik**

1. Otwórz **[demo online](https://trznadelj.github.io/stolarz/)** — projektowanie działa od razu w przeglądarce.
2. W przeglądarce wybierz „Zainstaluj aplikację” lub w menu ☰ aplikacji „Zainstaluj aplikację…”, aby korzystać z niej offline jak z aplikacji.

**Deweloper** (Node.js >= 22.5)

```bash
npm install
npm start            # http://localhost:3000
npm test             # fast: lekkie testy jednostkowe (czysta logika) - w trakcie pracy / podagenty
npm run test:batch   # batch: wszystkie testy node (three.js, rooms, serwer, spawn) - przed commitem
npm run test:daily   # daily: batch + smoke (headless Chrome) + e2e - przed squash/push do GitHuba
```

Testy mają trzy poziomy: **fast** (`npm test`) to szybkie testy czystej logiki (m.in. rozkrój, wycena, BOM, NLP, plan, i18n) do częstego uruchamiania w trakcie pracy i przez podagentów; **batch** (`npm run test:batch`) uruchamia wszystkie pliki `scripts/tests/*.test.mjs` (także testy three.js, pomieszczeń i serwera) przed commitem; **daily** (`npm run test:daily`, alias `test:all`) dokłada `smoke` i e2e i służy do uruchamiania przed squash/push do GitHuba. Nowe testy dopisuj do fast, jeśli testują czystą logikę i nie wymagają three.js/przeglądarki/serwera — nie przesadzaj z ich liczbą: najpierw sprawdź, czy istniejący test już nie pokrywa przypadku.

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

### Statystyki (opcjonalne)

Demo na GitHub Pages może korzystać z lekkiego licznika odwiedzin **[counter.dev](https://counter.dev/)** (zewnętrzny skrypt z CDN, domyślnie wyłączony). Aby go włączyć, wpisz swoje `data-id` z counter.dev w `public/index.html`:

```html
window.STOLARZ_ANALYTICS = { provider: 'counter', id: 'TWOJE-DATA-ID' };
```

Pusty `id` oznacza licznik wyłączony. Licznik nie ładuje się na `localhost`/`127.0.0.1`/`file:`, offline ani przy włączonym wykluczeniu. **Właściciel nie jest liczony**: w menu ☰ → Pomoc włącz „Nie licz moich wizyt w statystykach (tutaj)” (zapis w `localStorage`: `stolarz_analytics_optout`) albo wejdź z parametrem `?no_stats=1` (`?no_stats=0` wyłącza wykluczenie).

## Status i znane ograniczenia

- Wymiarówka szuflad i systemów przesuwnych opiera się na danych katalogowych (światła, długości) — przed produkcją zweryfikuj z instrukcją konkretnego systemu.
- Brak symulacji obciążenia i pełnej kinematyki okuć; ray tracing wymaga WebGL2 i jest zalecany na desktopie.
- Tekstury Kronospan są opcjonalne — można je wyłączyć parametrem `?krono=0` i przejść na proceduralne tekstury drewna.
- Wycena kuchni ze zdjęcia ma status eksperymentalny (BYOK).

Więcej: [docs/ROADMAP.md](docs/ROADMAP.md).

## Licencja

Kod na licencji **MIT** ([LICENSE](LICENSE)). Pełne informacje o zależnościach, zasobach i znakach towarowych: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
