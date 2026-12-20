# Stolarz — projektowanie mebli 3D i rzut 2D

**Demo online:** <https://trznadelj.github.io/stolarz/>

Aplikacja webowa (PWA) do projektowania mebli na wymiar: szafki, szafy (w tym przesuwne), komody, regały, biurka, stoły, kuchnie, łóżka, a także aranżacji pomieszczeń (pokój, kuchnia, salon, parter domu). Wszystko po polsku, z wizualizacją 3D, rzutem 2D, kontrolą poprawności (DRC), listą elementów (BOM), ofertą, rozkrojem płyt i instrukcją składania.

## Android / PWA

Aplikacja jest instalowalną PWA (offline, biblioteki lokalnie w `public/vendor` — zero CDN przy starcie, service worker `public/sw.js` precache'uje 292 pliki i jest generowany przez `npm run gen-sw`), z przyciskiem „Zainstaluj aplikację…” w hamburgerze, gotową do zapakowania jako TWA w Google Play. Test offline (headless): po instalacji SW i przełączeniu w tryb offline aplikacja ładuje się z cache bez błędów. Pełna instrukcja: **[docs/ANDROID.md](docs/ANDROID.md)** (ikonki, manifest TWA w `android/`, assetlinks, Play Console, aktualizacje).

**VR / Meta Quest (WebXR):** w hamburgerze jest pozycja „VR / Oculus” (WebXR `immersive-vr`, skala 1:1, teleport, smooth locomotion na lewym drążku, snap turn na prawym, panel 3D w goglach). Uruchamiaj w **Meta Quest Browser** na goglach Meta Quest (lub w Chrome z rozszerzeniem *WebXR API Emulator* na desktopie). Na zwykłym telefonie/desktopie bez XR przycisk pokazuje komunikat o wymaganiach.

## Szybki start

Wymagania: Node.js >= 22.5 (aplikacja działa też jako statyczne pliki — patrz niżej).

```bash
cd C:\\openclaw\\stolarz      # na Windowsie (lub odpowiedni katalog w WSL/Linux)
node server.js                 # http://localhost:3000
```

Zmienne środowiskowe: `PORT` (domyślnie 3000), `HOST` (domyślnie 0.0.0.0).
Frontend w `public/` można też hostować na dowolnym serwerze statycznym (GitHub Pages); logowanie i zapis projektów wymagają backendu `server.js` z `node:sqlite`.

## Tryby pracy

Na górnym pasku przełączasz tryby (zakładki):

- **Rzut** (pierwsza zakładka od lewej) — pełnoekranowy rzut 2D (CAD).
- **Konstrukcja** — płyty, drzwi, szuflady, okucia i łączenia, lista elementów, DRC, X-ray, krawędzie; pomieszczenie pokazywane jest jako szkic (obrys + siatka podłogi 10 cm / 1 m) zamiast pełnego renderu.
- **Ustawianie** — szablony mebli, dekoracje, pokój (ściany, otwory, skosy, listwy), kolizje i przyciąganie do krawędzi.
- **Prezentacja** — słońce i oświetlenie, tryby renderu (Normalny / Foto / Ray tracing z odszumianiem), dekoracje, widok jak dla klienta (przycisk **Widok** z wyborem perspektywa/izometria/4 widoki/góra/przód/bok oraz przycisk **Krawędzie** są dostępne także w prezentacji); **nocą** (słońce pod horyzontem) zapalają się źródła światła — ciepłe punktowe światło w każdej lampce i lampie sufitowej (lub jedno światło zastępcze, gdy lamp brak) — przy minimalnym ambient/hemisphere, żeby ocenić mieszkanie nocą; ukryta linia komend; kliknięcie otwiera drzwi/szuflady, ale nie zaznacza mebli (bez uchwytów skalowania i niebieskiego podświetlenia).
- **Rzut** — pełnoekranowy rzut 2D (CAD): ściany działowe, okna, drzwi, schody, nazwy pomieszczeń, wymiary, rysowanie ścian z wpisywaniem długości i snapem 45°; w rzucie nie są rysowane fronty mebli.

Widoki 3D: perspektywa, izometria (obracana prawym przyciskiem myszy — bryłę można obejrzeć z każdej strony), góra/przód/bok, 4 widoki (quad) — każdy z własną kamerą i zoomem.

## Funkcje

### Modelowanie i edycja
- Elementy: **płyta**, **drzwi** (zawiasy, uchwyty, drzwi przesuwne), **szuflada**, **rama**; dekoracje (modele GLB + sprzęt AGD).
- Zaznaczanie pojedynczych elementów lub całych zestawów (szablonów), wielokrotna selekcja (Ctrl), grupowanie/rozgrupowanie.
- Przesuwanie z kolizjami i przyciąganiem do krawędzi/siatki, blokada osi (X/Y/Z/dominantna), rozciąganie krawędzią/rogiem jak w SketchUpie, zmiana wymiarów z klawiatury (type-to-set).
- Ołówek: rysowanie nowej płyty prostokątem na istniejącej płycie (snap do narożników/krawędzi).
- Etykiety wymiarów: wysokiej rozdzielczości napisy (canvas 96 px), wysokość zależna od wielkości obiektu (max ~78 mm, dla drobnych płyt proporcjonalnie mniej), szerokość dopasowana do długości tekstu.
- Język naturalny: `nl "dodaj szafkę 80x220x60"`, `nl "przesuń o 20 cm w lewo"` (parser regułowy + gotowy rejestr providerów LLM — `docs/llm.md`); modele LLM poza gitem (`public/models-llm/`, `*.gguf`, `*.onnx`).
- **Metr** (narzędzie 📏): pomiar odległości między dwoma klikniętymi punktami (łapie krawędzie/narożniki bryły, snap 5 mm), wynik w mm i cm na etykiecie przy pomiarze.
- Obrót o 90° (X/Y/Z, przycisk R), kopiuj/wklej (Ctrl+C/V), duplikuj, lustro, szyk (array), cofnij/ponów.
- Warstwy: Meble / Drzwi / Łączenia / Dekoracje — widoczność i możliwość zaznaczania.
- Menu kontekstowe PPM: obrót, duplikuj, rozgrupuj, **usuń cały mebel**, usuń element.

### 3D, światło, render
- Materiały: płyty meblowe (jednobarwne, drewnopodobne z usłojeniem) z proceduralnymi mapami PBR (kolor + normalna + roughness) dla drewna, laminatu i kamienia/betonu, tekstury Kronospan, podłoga z desek, ściany z kolorem/pasem płytek/listwami przypodłogowymi.
- Słońce: pora dnia, dzień roku, północ (orientacja), cień dopasowany do pomieszczenia; tryb Foto (środowisko studyjne/HDRI) i Ray tracing (three-gpu-pathtracer) z odszumianiem.
- Widok za oknem (sceneria), przekroje widoczności ścian, X-ray, podświetlenie krawędzi.
- Pomieszczenie: wymiary, **kolor ścian, kolor i typ podłogi (deski/płytki)**, skosy (proste i łamane), okna (rama PVC + skrzydło uchylne na zawiasie wg szerokości otworu; klik otwiera), drzwi, **brama garażowa segmentowa** (5 paneli — klik otwiera: panele odrywają się kolejno od dołu, każdy jedzie w górę, w łuku obraca się o 90° i kładzie poziomo pod sufitem w głąb pomieszczenia; całość ~4–5 s), okna dachowe (obrotowe jak Fakro/Velux — obrót wokół poziomej osi przez środek skrzydła: górna połowa chowa się do wnętrza, dolna wychodzi na zewnątrz; połać domknięta po bokach okna), schody, nazwy pomieszczeń, widok za oknem.

### Szablony i systemy
- Szablony: szafka, szafa, szafa przesuwna, regał, komoda (z drzwiami/szufladami), RTV, nocna, wisząca, witryna, słupek, biurko (zwykłe/podblatowe), **łóżko** (rama z nogami, boki, podnóżek, dno skrzyni i **podnoszony stelaż lift-up** z 11 lamel, materac 200 mm, kołdra, 2 poduszki — podwójny klik podnosi stelaż), stół, krzesło, półka wisząca, lamele, blat, szafka kuchenna, szuflady kuchenne, **cargo** (wysuwana: pełny front + 3 kosze druciane) i **spiżarka cargo** (wysoka, 5 koszy), **szafka pod piekarnik** (korpus 600 z niską szufladą pod piekarnikiem), **szafka z lustrem** (`szafka-lustro`: lustrzane drzwi na zawiasach, np. nad umywalką), **szafka do przedpokoju** (szafka na buty, otwarte siedzisko z poduszką ~468 mm, wnęka z drążkiem i wieszakami, zamykana szafka u góry).
- Kreator korpusu: dodawanie półek, szuflad, drzwi, przegród; parametry (wymiary, grubości, materiały, połączenia, okleina, plecy, uchwyty).
- **Nóżki meblowe (opcja `legs` w mm)** dla szafek, komód, RTV i szafek nocnych: 4 (lub 6 przy szer. ≥ 1500) nóżek pod korpusem, korpus podniesiony o wysokość nóżek; nóżki w BOM/rozstroju, pole „Nóżki (mm)” w panelu parametrów zestawu.
- **Kreator szafy przesuwnej** (Szablony → „Kreator szafy przesuwnej”): wymiary, liczba drzwi, system prowadnic, wnętrze dzielone na sekcje (wieszaki / półki / wieszaki + szuflady / szuflady) oraz **szafa pod skosem** (boki różnej wysokości, ścięty tył i wypełnienie frontu, skośny blat; drzwi o wysokości strony niskiej).
- Szuflady u dołu + drzwi u góry (`drawersBottom`) — np. słupek w kącie kuchni: 2 drzwi, 2 szuflady na dole.
- **Szuflady** wg katalogu stelaży (Leroy Merlin: prowadnica rolkowa 12,5 mm/stronę, kulkowa pełny wysuw 12,7 mm; Häfele/Blum/Hettich/Grass: TANDEM 560H, MOVENTO, TANDEMBOX, LEGRABOX, AvanTech YOU, InnoTech Atira, Nova Pro Scala, Drawer 6000, systemy metalowe 42 mm; własna skrzynia wg prowadnicy standardowej). Automatyczna wymiarówka: fronty zewnętrzne, szerokość/długość/głębokość skrzyni, boki, tył, dno 16 mm, długość prowadnicy, łączenia (konfirmaty lub mimośrody), wycena.
- **Szafy przesuwne** wg systemów Sevroll (DR FRAME LINE, DR, Drive) i standardowych systemów dostępnych w Leroy Merlin; parametry: światło góra/dół, zakładka skrzydeł, liczba skrzydeł, tory, limit szerokości/ciężaru skrzydła.
- **Uchwyty** (katalog `public/js/handles.js`, odpowiedniki Leroy Merlin): gałki okrągłe 30/35 mm (czarna, inox, drewniana), uchwyty łukowe 128/160/192 mm (czarny, inox, dąb), profile krawędziowe (aluminium, czarny) lub brak — wybór w parametrach zestawu i pojedynczego elementu; liczone w BOM („Uchwyty”) i wycenie.
- **Akcesoria szaf**: drążek na ubrania, **wieszaki** na drążku (liczba 0–12, proceduralne, prostopadłe do drążka z lekkim odchyleniem), szuflady wewnętrzne, listwa LED.
- Dekoracje: modele GLB (rośliny, lampy, elektronika, 4 telewizory 32″–75″, wazony, obrazy, poduszki, dywan) oraz proceduralne: sprzęt AGD (zlew z baterią i ociekaczem, indukcja, okap, lodówka), **elektryka** (gniazdko, gniazdko podwójne, przełącznik, przełącznik podwójny), **tapicerowane** (sofa 3-osobowa, sofa 2-osobowa, fotel), **drukarka** biurowa, **piekarnik do zabudowy**, **prysznic** (narożna kabina: brodzik, szklane ścianki, słup, deszczownia), **szczotka do WC** (pojemnik + trzonek),  **monitor** biurowy (32″), **klawiatura**, **myszka**, **dywanik**, narzędzia warsztatowe: **wiertarka**, **skrzynka narzędziowa**, **kontener na kołach** (4 szuflady) i **tablica narzędziowa** (perforowana, z zawieszonymi narzędziami); **okap podszafkowy** (pod szafką wiszącą — zamiast komina), **osłony okien**: **roleta** i **żaluzje** (dekoracje na ścianę, szerokość dopasowuje się w próbkach); **talerze**, **stojak na noże** (kuchnia); **monstera** (duży kwiat doniczkowy — proceduralny: doniczka, łodygi, duże liście). Szafka z lustrem to szablon **`szafka-lustro`** (drzwi na zawiasach z materiałem lustra — otwierają się).
- Przykładowe pomieszczenia: Salon (sofa przy lewej ścianie, TV na prawej naprzeciwko sofy, dywan między nimi, roleta + żaluzje), Sypialnia (szafa przesuwna bliżej drzwi — szerokie przejście przy łóżku), Biuro (biurko z monitorem, szafka wisząca, szafka z drukarką), Przedpokój (**szafa przesuwna 1900 na wymiar na całą tylną ścianę**, szafka z siedziskiem i wieszakami na lewej ścianie, szafka na buty z **lustrem 700×1100** nad nią, dywaniki),  **Łazienka** (szafka pod umywalką **wisząca** — 480 mm prześwitu, blat na ~1000 mm, **szafka z lustrem** nad nią, **prysznic**, pralka, WC na prawej ścianie, wysoka szafka 350 w narożniku, **kafelki na ścianach** — pas płytek 2100 mm, roleta), Garaż (blat roboczy z narzędziami, **kontenery na kołach** pod blatem, tablica narzędziowa, **krzesło**, drugie drzwi), Poddasze (szafki nocne zawieszone niżej z 2 szufladami, **kontakty nad nimi**), Kuchnia (słupek 650 w lewym kącie — 2 drzwi + 2 szuflady na dole, lodówka w prawym kącie (uchywy dostępne od strony pokoju), **duże okno 1200 nad zlewem** (jedna szafka wisząca mniej), **okap podszafkowy pod szafką wiszącą** nad piekarnikiem zamiast komina, **kwiatek i talerze na stole**, stojak na noże i żaluzje, stół z krzesłami w narożniku przy oknie — nie blokuje przejścia; poszczególne pomieszczenia mają dobrane kolory ścian i podłóg: deski/płytki); okna z **roletami/żaluzjami** w Salonie, Sypialni, Biurze, Łazience i Kuchni; sofa w Salonie przy ścianie, dywan nie wchodzi pod nią; przykładowy **Parter domu** (rzut 11450 × 8950 mm: pokój, łazienka, kotłownia, pom. gosp., hol, wiatrołap, schody, salon, kuchnia — bez garażu i skosów) oraz **Mieszkanie w bloku** (2 pokoje, ~45 m²: **pokój dzienny z otwartą kuchnią** — aneks kuchenny wzdłuż ściany przy oknie (zlew, indukcja, piekarnik, okap, lodówka, szafki, blat, stolik z 2 krzesłami) połączony z częścią dzienną (**telewizor 75″ na ścianie** nad RTV, sofa, regał, komoda, dywan, **monstera**), **mniejsza sypialnia** (łóżko 1600, szafa przesuwna 1400), łazienka (szafka z lustrem, prysznic, WC, pralka), przedpokój (szafa 700 z siedziskiem i wieszakami, **szafka na buty 800**, **duże lustro** 700×1300); drzwi wejściowe prowadzą do przedpokoju i dalej tylko do pokoju dziennego — **ściana hall–kuchnia pełna** (wejście nie przez kuchnię); drzwi wewnętrzne bez kolizji z meblami, **listwy przypodłogowe także na ścianach działowych**, okna z roletami/żaluzjami).

### Kontrola i dokumenty
- **DRC**: kolizje/nałożenia, **elementy wchodzące w ściany działowe z planu** (te same ściany uczestniczą też w kolizjach 3D — element w ścianie podświetla się na czerwono), **skrzydła drzwi wchodzące przy otwieraniu w meble**, otwory pod łączniki i wymiary łączników (mimośród, konfirmat), **plecy z płyty bez łączeń (konfirmat/mimośród — generatory wkręcają je automatycznie w boki)**, zawiasy wg wymiarów drzwi, zasłanianie okien/drzwi, elementy poza pomieszczeniem, szczeliny, stabilność (kotwienie wysokich mebli), półki > 900 mm, zdublowane łączniki, zły typ łączenia w szkle/lustrze i inne.
- **BOM** (lista elementów): płyty i części szuflad (front/bok/tył/dno), okucia, stelaże, materiały z powierzchnią, marża i VAT, wycena, oferta do druku, eksport CSV.
- **Zakres eksportu — tylko zaznaczenie**: w oknie BOM checkbox „Tylko zaznaczenie (całe meble)” ogranicza listę, wycenę, CSV, ofertę, rozkrój płyt i instrukcję składania do zaznaczonych elementów (z automatycznym doliczeniem całych ich zestawów po `groupId`; Ctrl+klik = wiele mebli).
- **Rozkrój płyt**: automatyczne układanie na arkuszach w standardowym formacie 2800 × 2070 mm (lub własnym), wybór kryterium (ułożenie idealne / najmniej cięć / minimalny odpad), obrót elementów bez usłojenia i opcja „usłojenie bez znaczenia”, docinanie krawędzi (trimmer) z cięciami formatującymi, pełna lista cięć gilotynowych (z odcinaniem odpadu), odpad per materiał, przeciąganie wykrojów (w tym między płytami, z autoprzewijaniem), wydruk, DXF, CSV.
- **Instrukcja składania**: osobne okno z krokami (przygotowanie, korpus, półki, plecy, drzwi/fronty, **szuflady — osobny krok + krok na każdą szufladę**, nogi, wykończenie), rysunki izometryczne SVG (cieniowanie ścianek, bieżący krok bursztynowy, kontekst przygaszony, wymiarowanie gabarytowe, numery pozycji bez nakładania, punkty łączeń z wierceń, przełącznik widok złożony/rozstrzelony), legenda elementów kroku z wymiarami, lista elementów, wydruk (PL/EN).

### Pomoc i nauka
- Samouczek (coach marks), Tryb nauki z zadaniami, podpowiedzi w dymkach (tooltip po najechaniu na sekcje i przyciski), animowane mini-instrukcje w Pomocy, linia komend (np. `tpl szafka`, `select panel 1`, `up 100`, `view iso`, `room 4000 2500 3500`, `help`).
- Filmy instruktażowe (4 scenariusze: pierwszy mebel, rzut → 3D, warsztat/BOM/oferta/rozkrój/instrukcja, prezentacja) — generator w `.video_tools/` (poza repozytorium), MP4 w `docs/videos/` (poza gitem), scenariusze w `docs/youtube-scenariusz.md`; link do filmu ustawia się w `YOUTUBE_URL` w `public/js/hints.js`.

## Interfejs — uproszczenia

- **Asysty wyświetlania (menu 🎚)**: X-ray, Krawędzie, Kolizje i Przyciąganie do krawędzi zebrane w jednym rozwijanym menu zamiast czterech osobnych przełączników; w Prezentacji zostaje tylko Krawędzie, w Rzucie grupa jest ukryta.
- **Wymiary mebli (tryb Ustawianie)**: przełącznik „Wymiary mebli” w menu Asysty — w widokach izometrycznym, góra, przód i bok pokazuje niebieskie linie wymiarowe z wartościami (mm) dla każdego mebla w pomieszczeniu: izo = szer. × wys. × głęb., góra = szer. × głęb., przód = szer. × wys., bok = głęb. × wys. W perspektywie i widoku 4-kierunkowym wymiary są ukryte; zaznaczony element nadal ma swoje czerwone wymiary.
- **Przykłady w osobnym oknie**: przycisk „Przykłady…” w hamburgerze otwiera okno z dużymi miniaturami z renderów w trybie normalnym (`icons/rooms/<slug>.png`): Salon, Sypialnia, Biuro, Przedpokój, Łazienka, Garaż, Poddasze, Kuchnia, Pralnia, Pokój nastolatka, Salon — wariant 2, Parter — dom, Mieszkanie w bloku. Miniatury generuje `node scripts/render-room-icons.mjs` (widok 3/4, ściana i drzwi od strony kamery ukryte).
- **Język w osobnym oknie wyboru**: „Język…” w hamburgerze otwiera okno z dwiema dużymi kartami (🇵🇱 Polski / 🇬🇧 English); wybór od razu zmienia język interfejsu.
- **Menu główne pod hamburgerem ☰** (lewy górny róg, jak w Androidzie) — zastąpiło przycisk „Plik”; pozycje bez ikon (tekst): nowy, otwórz, zapisz, pobierz, FBX, import, **linia komend**, lista elementów, kontrola, przykłady, język, tryb nauki, pomoc i konto. Menu „Widok” zniknęło — wybór widoku jest pod ikoną 👁.
- **Skróty klawiszowe**: `1–4` tryby zadań, `K` krawędzie, `C` kolizje, `G` siatka (cykl), `F` kadruj, `H` tryb kinowy (prezentacja), `R` obrót, `Ctrl+K` linia komend, `Esc` zamyka okno / wychodzi z trybu kinowego, `Del` usuwa; ściągawka w Pomocy.
- **Pasek kontekstowy zaznaczenia**: nad wybranym meblem unosi się mały pasek (duplikuj, obróć 90°, na podłogę, usuń).
- **Klikalne DRC**: kliknięcie błędu kontroli zamyka okno, zaznacza element (lub grupę) i podjeżdża kamerą; elementy z błędami są podświetlone jako linki.
- **Prezentacja**: przycisk ☀️/🌙 Dzień/Noc przełącza oświetlenie, a ⛶ (lub `H`) włącza tryb kinowy — ukrywa pasek i panele (Esc/H wraca).
- **Noc w każdym trybie**: po zachodzie słońca lub po wyłączeniu słońca ambient jest szczątkowy (AmbientLight 0.002, Hemisphere 0.008, DirectionalLight 0.02), niebo ciemne, a światło dają wyłącznie lampy w pomieszczeniu (`PointLight` w miejscach `lampka.glb` / `lampa-sufitowa.glb`, natężenie ~2,6 mln cd w skali mm) — **lampy rzucają cienie** (mapa 512/2048, near 180 mm klipsuje klosz lampy); przy braku lamp jedno łagodne światło pod sufitem (też z cieniem). W trybie **Foto** nocą HDRI/środowisko jest wyłączone (`environment = null`, `environmentIntensity 0.02`, `dirLight 0.02`, ekspozycja 1.5), w **raytrace** `environmentIntensity` spada z 6.0 do 0.8 — ciemność i lampy działają w Normalnym, Foto i Ray tracingu.
- **Wartość i masa**: w panelu właściwości widać wartość brutto i szacunkową masę płyt zaznaczonego mebla/elementu; przy braku zaznaczenia — całego projektu.
- **Wyszukiwanie w linii komend**: `find <tekst>` / `find type <typ>` zaznacza wszystkie pasujące elementy (multi-select).
- **Rzut 2D: Pobierz PNG** — eksport aktualnego rzutu (białe tło) do pliku PNG z nazwą projektu.
- **Podświetlenie mebla pod kursorem** (Ustawianie): delikatny niebieski odcień całej grupy po najechaniu.
- **Wymiary pomieszczenia** w rzutach: gdy opcja „Wymiary mebli” jest włączona, rysowane są też szerokość/głębokość/wysokość pomieszczenia (niebieskie linie poza obrysem).
- **Drzwi pomieszczeń**: klamka (lever) z różą i szyjką po obu stronach skrzydła zamiast walca; **listwa LED w szafie przesuwnej** świeci liniowo (rząd punktów świetlnych na szerokości listwy, łączna moc 1300).
- **Lampy w próbkach**: każde pomieszczenie ma lampę sufitową (dodane m.in. Kuchnia, Łazienka, Przedpokój, Garaż, Pralnia, Pokój nastolatka, Sypialnia, Biuro, Poddasze) oraz kuchnia i łazienka w Mieszkaniu.
- **Tryb Foto**: przyciemniony (ekspozycja 0.74 dnia / 1.05 nocą, środowisko 0.44/0.38 dnia, dirLight 1.45) — mniej przepaleń na jasnych frontach.
- **Ujęcia kamery (prezentacja)**: sekcja „Ujęcia (prezentacja)” — 4 sloty (Zapisz / Idź) zapisane w `localStorage` (`stolarz_shots`).
- **Historia szkiców**: do 5 autozapisanych wersji (`stolarz_draft_hist`, nowa wersja najwyżej co 15 s) z listą data/godzina/liczba elementów i przywracaniem; przycisk „Historia szkiców…” w hamburgerze.
- **Cofnij/Ponów z nazwą akcji**: tooltip „Cofnij: Przesunięcie / Usunięcie / Obrót / Duplikowanie…”.
- **Inteligentne wstawianie mebli** (Ustawianie): po przeciągnięciu mebel dociska się licem do ściany (luka 1–40 mm) albo staje na blacie innego mebla.
- **Nowe szablony**: Szafka pod zlew 800 (bez blatu), Regał schodkowy (4 otwarte kolumny o rosnącej wysokości) i **Biurko narożne** (blat w L + 3 płyty wsporcze); ikony renderowane jak pozostałe.
- **Rysunek techniczny** (przycisk 📐 na pasku kontekstowym zaznaczenia): okno z widokiem z przodu i z boku mebla, wymiarami gabarytowymi W×H×D (mm) i przyciskiem Drukuj/PDF.
- **Raport produkcyjny i etykiety płyt**: w oknie Listy elementów (BOM) przycisk 📄 Raport produkcyjny otwiera raport dla warsztatu (podsumowanie: liczba elementów, powierzchnia płyt, metry okleiny, okucia; tabela elementów z numerem BOM, wymiarami, materiałem, okleiną, pozycją na arkuszu rozkroju i kodem; lista oklein, prowadnic, katalog okuć i rysunek złożeniowy) z przyciskami Drukuj/PDF i Pobierz CSV. Przycisk 🏷 Etykiety płyt generuje arkusz A4 (2 kolumny) z etykietami każdej płyty: numer P#, nazwa, wymiary, materiał, okleina, mebel, pozycja na arkuszu oraz kod kreskowy Code 128 — do druku/PDF; etykiety są też dostępne w instrukcji składania.
- **Kopiuj/Wklej styl** w panelu właściwości: przenosi materiał, słój, okleinę, model uchwytu/zawiasu i system prowadnic z jednego mebla/elementu na drugi (eyedropper).
- **DRC — Napraw automatycznie**: dodaje brakujące zawiasy (wg wysokości skrzydła) i konfirmaty pleców z płyty.
- **Zrzut prezentacji PNG**: przycisk 📷 w pasku (tryb Prezentacja) zapisuje aktualny widok (też Foto/Ray tracing) do pliku `<projekt>_prezentacja.png`.
- **DRC**: dodatkowo wąskie przejścia między meblami (< 60 cm) i niedostępna długość prowadnicy w wybranym systemie szuflad; katalog stelaży powiększony o Prowadnicę rolkową pełny wysuw (Leroy) i Häfele Matrix Box P.
- **Rzut: eksport SVG** (obok PNG) — SVG z osadzonym rysunkiem; **`stats`** w linii komend włącza licznik FPS / draw calls / trójkątów.
- **Ikony szablonów i dekoracji** renderowane z modeli 3D (`?icon=<kind>`, `scripts/render-icons.mjs`) — z wyraźnym ciemnym konturem (inverted hull) wokół każdej płyty, żeby bryła była czytelna w szablonach.
- **Zwijane panele boczne** — przyciski ◧ / ◨ są teraz w samych panelach (prawy górny róg panelu); po zwinięciu panelu nad widokiem 3D lewituje mały przycisk ◧ / ◨ przy krawędzi ekranu, którym można go z powrotem otworzyć. Stan zapamiętany (`localStorage`: `stolarz_hide_left/right`).
- **Zwijane sekcje** lewego panelu — stan otwarcia każdej sekcji jest zapamiętywany (`stolarz_sec_<id>`).
- **Pasek górny na laptopach**: poniżej 1500 px narzędzia są ikonowe, Cofnij/Ponów zwijają się do strzałek, a przyciski i zakładki trybów są węższe; poniżej 1366 px znika napis „Stolarz” (zostaje ikona 🪚). Dzięki temu w Konstrukcji nic nie wychodzi poza ekran (test: 1280/1366/1440 px → 0 px przepełnienia).

## Sterowanie

- **LPM** — zaznacz / przeciągnij, aby przesunąć; kliknięcie krawędzi/płyty w trybie rozciągania.
- **PPM** — przesuwanie kamery (pan); na elemencie otwiera menu kontekstowe (w tym „Usuń cały mebel”) tylko po kliknięciu bez przeciągania. **Shift + PPM** zawsze przesuwa kamerę — także nad meblem (nigdy nie blokuje i nie pokazuje menu). W trybie Rzut PPM przesuwa widok.
- **Kółko** — zoom (w rzutach podąża za kursorem).
- **Shift** — blokada do dominującej osi; **Ctrl** — wielokrotny wybór.
- **W/A/S/D** — chodzenie kamerą (W/S przód/tył, A/D obrót, Q/E przesuw boczny), **Spacja** — podskok.
- **R** — obrót o 90°, **Delete** — usuń, **Ctrl+Z / Ctrl+Y** — cofnij/ponów, **Ctrl+C/V** — kopiuj/wklej, **Ctrl+S** — zapisz.
- **F1/?** — pomoc; `~` lub przycisk linii komend — konsola poleceń.

## Struktura projektu

```
stolarz/
├─ server.js              # serwer statyczny + API kont/zapisów (node:sqlite)
├─ public/
│  ├─ index.html          # główna aplikacja
│  ├─ assembly.html       # instrukcja składania (osobne okno, druk)
│  ├─ cut.html            # rozkrój płyt (osobne okno, druk)
│  ├─ app.js              # punkt wejścia frontendu, tryby, menu, dialogi
│  ├─ style.css
│  ├─ js/
│  │  ├─ store.js         # stan, undo/redo, projekt, materiały
│  │  ├─ scene.js         # Three.js: scena, kamery, render, światło, drawer/sliding
│  │  ├─ interaction.js   # zaznaczanie, przesuwanie, rozciąganie, ołówek
│  │  ├─ props.js         # panel właściwości (element, zestaw)
│  │  ├─ templates.js     # generatory szablonów i kreator korpusu
│  │  ├─ templates/*.js   # definicje poszczególnych szablonów
│  │  ├─ drawer-systems.js# katalog stelaży szuflad + wymiarówka
│  │  ├─ sliding-systems.js # katalog systemów drzwi przesuwnych + wymiarówka
│  │  ├─ bom.js           # BOM, okucia, wycena, oferta
│  │  ├─ cut.js           # model rozkroju (używany w testach/eksporcie)
│  │  ├─ cut-standalone.js# rozkrój w oknie cut.html (przeciąganie, DXF, CSV)
│  │  ├─ assembly-standalone.js # instrukcja składania (kroki, diagramy SVG)
│  │  ├─ assembly-diagram.js # rysunki techniczne instrukcji (izometria, cieniowanie, wymiary, rozstrzelenie, punkty łączeń)
│  │  ├─ drc.js           # kontrola poprawności projektu
│  │  ├─ plan.js          # rzut 2D (ściany, otwory, schody, wymiary)
│  │  ├─ hints.js         # samouczek, tryb nauki, pomoc, YOUTUBE_URL
│  │  ├─ appliances.js   # geometria dekoracji proceduralnych (AGD, elektryka, sof, prysznic, warsztat…)
│  │  ├─ rooms-data.js   # dane pomieszczeń przykładowych (wymiary, umeblowanie, otwory, parter)
│  │  ├─ wardrobe-wizard.js # kreator szafy przesuwnej (wnętrze sekcyjne + skos)
│  │  ├─ nlp.js           # język naturalny: parser regułowy + rejestr providerów LLM (patrz docs/llm.md)
│  │  ├─ raytrace.js, sun.js, materials.js, pbr-textures.js, hinge.js, decorations.js, pricing.js, i18n.js, ui.js, api.js
│  ├─ models/*.glb        # modele dekoracji i zawiasów
│  └─ icons/*.png         # ikony szablonów i dekoracji
├─ scripts/
│  ├─ smoke.mjs           # test dymny (headless Chrome)
│  ├─ render-icons.mjs    # generowanie ikon z modeli 3D
│  ├─ render-room-icons.mjs # miniatury pomieszczeń przykładowych (icons/rooms/*.png)
│  └─ verify-*.mjs        # skrypty weryfikacyjne (łączniki, instrukcja)
├─ docs/
│  ├─ llm.md              # warstwa językowa: intencje, provider LLM, modele poza gitem
│  ├─ youtube-scenariusz.md
│  └─ videos/README.md    # (MP4 poza gitem)
└─ package.json
```

## Testy i narzędzia

```bash
npm install                # puppeteer-core (dev)
npm run smoke              # test dymny: start strony, próbka Kuchnia, komendy, ołówek, kreator
node scripts/verify-connectors.mjs
node scripts/verify-assembly.mjs
```

Wymagany Chrome/Edge (ścieżka `BROWSER_PATH` lub domyślne lokalizacje). Ikony: `EDGE_PATH=... node scripts/render-icons.mjs` (generuje `public/icons/*.png` w trybie `?icon=kind`: ciemne tło + krawędzie). Miniatury pomieszczeń: `node scripts/render-room-icons.mjs` (`public/icons/rooms/*.png`, 900×625, tryb `?room-icon=<slug>`).

Narzędzia do filmów (poza repozytorium, katalog `.video_tools/`): `videos.mjs` (scenariusze), `recorder.mjs` (CDP screencast + lektor Edge neural `pl-PL-ZofiaNeural`/`pl-PL-MarekNeural` + ffmpeg), `node videos.mjs v1|v2|v3|v4` (wymaga `node server.js` na porcie 3000).

## Format pliku

Projekty zapisywane są jako czytelny JSON (`.stolarz.json`) — elementy, grupy/zestawy z parametrami, otwory, ściany i nazwy rzutu, pomieszczenie, ustawienia słońca, materiały. Autoszkic trafia do `localStorage` (menu Plik → Przywróć szkic).

## Ograniczenia i plan rozwoju

- Wymiarówka szuflad/systemów przesuwnych opiera się na katalogowych światłach i długościach (12,5/12,7/5/21 mm dla szuflad; systemy przesuwne wg parametrów z katalogu) — przed produkcją zawsze zweryfikuj z instrukcją konkretnego systemu.
- Mimośrody/konfirmaty szuflad są liczone w BOM i wycenie (bez otworów w 3D).
- Brak symulacji obciążenia i pełnej kinematyki okuć; ray tracing wymaga WebGL2.
- Filmy instruktażowe: głos Edge neural jest do zmiany na mniej „AI”, rozdzielczość 720p wystarcza na potrzeby testów.

## Licencja i atrybucje

Kod projektu jest na licencji **MIT** (plik `LICENSE`). Zestawienie zależności, zasobów i znaków towarowych: **`THIRD_PARTY_NOTICES.md`**.

- **Biblioteki (CDN, nie w repo)**: three.js 0.160 + addons (MIT), three-mesh-bvh 0.7.3 (MIT), three-gpu-pathtracer 0.0.20 (MIT), three-bvh-csg 0.0.16 (MIT); dev: puppeteer-core (Apache-2.0).
- **HDR środowiska**: Poly Haven — **CC0**.
- **Modele GLB** (`public/models/*.glb`, dekoracje): Poly Pizza / renderahouse — **licencje do potwierdzenia per model** (Poly Pizza bywa CC-BY — wtedy wymagana atrybucja; lista do uzupełnienia w `THIRD_PARTY_NOTICES.md`). Modele zawiasów i ikony — własne (MIT).
- **Tekstury Kronospan** (zdjęcia dekorów hotlinkowane z kronospan.com): **materiał chroniony** — do użytku publicznego wymagana zgoda lub wyłączenie. Można wyłączyć bez zmian w kodzie: `?krono=0` w adresie lub `localStorage.setItem('stolarz_krono','0')` (aplikacja przechodzi wtedy na proceduralne tekstury drewna).
- **Filmy (poza repo)**: głos Edge neural TTS — sprawdź warunki użycia przed publikacją; lepiej własne nagranie/licencjonowany TTS.
- **Nazwy handlowe** (Sevroll, Leroy Merlin, Häfele, Blum, Hettich, Grass, Kronospan/Kronodesign): użycie wyłącznie informacyjne/kompatybilnościowe, **bez powiązań i afiliacji**; parametry katalogowe poglądowe — weryfikuj z kartami producentów.

## Historia

Repo git: `git log --oneline`. Commit-y po każdej większej zmianie (lokalnie; push na GitHub Pages z `main`).
