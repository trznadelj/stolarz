# Checklista jakości wnętrza — co sprawdza AI (i człowiek)

Lista kontrolna dla projektów generowanych przez AI („Zaprojektuj wnętrze”) oraz dla każdego układu mebli w Stolarzu. Każdy punkt ma znacznik:

- **AUTO** — sprawdzane automatycznie przez **DRC** (menu ☰ → Warsztat → Kontrola, `runDRC()`) lub przez walidację/promp AI; w nawiasie nazwa reguły albo komunikatu.
- **OKO** — ocena człowieka (patrz na podglądzie 3D z dwóch kątów).

Celem jest **DRC = 0 błędów**; ostrzeżenia (`warning`) trzeba przejrzeć i świadomie zaakceptować lub poprawić.

## A. Dostęp i otwieranie (twarde / DRC)

- [ ] **Przejścia ≥ 700 mm** (w praktyce 70–80 cm) między meblami i wzdłuż drogi od drzwi. **AUTO:** `drc.passage` (luka 20–600 mm między meblami) oraz nowa reguła drogi od drzwi `drc.noAccess` (`planReachability`, siatka 100 mm, BFS, próg ~700 mm). **OKO:** czy 70–80 cm wystarcza na co dzień (taras, wózek, zakupy).
- [ ] **Strefa wejścia 900 × 900 mm przed każdymi drzwiami** wolna od mebli i dekoracji. **AUTO:** `drc.blocksOpening` (meble w pasie 600 mm od ściany na otworze), `planReachability` (start BFS tylko z strefy drzwi), prompt AI („900 × 900 mm”). **OKO:** czy skrzydło otwiera się bez zahaczania i da się wnieść mebel.
- [ ] **Drzwi szafek otwierają się ≥ 85–90° bez przeszkód.** **AUTO:** `doorSwingLimit` → `drc.doorSwingBlocked` (blokada poniżej 85°), `drc.doorHits` (skrzydło wchodzi w mebel przy otwieraniu), `drc.doorToWall` (drzwi w stronę ściany). **OKO:** uchwyty, promień otwarcia, czy nie zawadzają o lampę/krzesło.
- [ ] **Szuflady wysuwają się w całości** — także w szafach przesuwnych (żadne skrzydło ich nie zasłania). **AUTO:** `slidingDrawerCovered` → `drc.slideDrawerBlocked`, `drc.drawerHits` (szuflada w mebel), `modulesHaveShelfAboveDrawers` → `drc.shelfOverDrawers` (półka nad szufladami). **OKO:** czy szuflada nie uderza w uchwyt sąsiedniej szafki.
- [ ] **Meble stojące ≤ 2 cm od ściany** (bez szczeliny). **AUTO:** `drc.wallGap` (szczelina 12–150 mm → blenda/listwa maskująca). **OKO:** styki w narożnikach, czy 0–12 mm wygląda celowo.
- [ ] **Okna i klamki wolne** — nic wysokiego przed oknem, klamki i skrzydła mają miejsce. **AUTO:** `drc.blocksOpening` (meble zasłaniające okno/drzwi/bramę), `drc.socketOnOpening` (kontakt na oknie). **OKO:** klamki, skrzydła rozwierne, zasłony/rolety w puszkach.
- [ ] **Brak kolizji i nic poza pokojem.** **AUTO:** `drc.overlap` (przenikanie płyt), `decorFurnitureClashes` → `drc.decorHits` (dekoracja w mebel), `drc.outOfRoom`, `drc.inWall` (element w ścianie działowej), `drc.belowFloor`, `drc.unsupported`, `drc.floating`, `drc.gap`. **OKO:** wizualne przenikanie w 3D (np. liście rośliny w ścianie).
- [ ] **Skosy i poddasze** — meble pod skosem mają sensowną wysokość, strefa ruchu ma min. ~190–200 cm. **AUTO:** `drc.outOfRoom`, `drc.tipOver`, `drc.blocksOpening` (okna dachowe); brak osobnej reguły wysokości pod skosem. **OKO:** czy nie ma „martwego” kąta nad łóżkiem/biurkiem i czy szafa wchodzi pod skos.
- [ ] **Stabilność:** wysokie i wąskie meble przymocowane do ściany; szerokie drzwi mają 3 zawiasy. **AUTO:** `drc.tipOver`, `drc.doorWide` (drzwi > 650 mm).

## B. Ergonomia

### Kuchnia

- [ ] **Blat roboczy 85–90 cm** od podłogi. **AUTO:** `drc.counterHeight` (górna płaszczyzna blatu poza 850–900 mm). **OKO:** wygoda użytkownika (wzrost domowników).
- [ ] **Szafki górne 140–150 cm** od podłogi (dolna krawędź), odległość blat–górne 450–650 mm. **AUTO:** `drc.counterGap` (odstęp blat–szafka wisząca). **OKO:** czy najwyższa półka jest w zasięgu ręki.
- [ ] **Okap 65–75 cm nad płytą** (dolna krawędź nad blatem/płytą) i nad samą płytą. **AUTO:** `drc.hoodOff` (okap w planie nad płytą). **OKO:** wysokość 65–75 cm nad płytą — DRC tego nie mierzy.
- [ ] **Ciąg roboczy: lodówka → zlew → płyta** (kolejność i odległości bez zbędnego biegania). **OKO** — brak reguły automatycznej.
- [ ] **Blat wypakowania 40–60 cm** między zlewem/płytą a narożnikiem lub lodówką. **OKO** — brak reguły automatycznej.
- [ ] **Przejście w kuchni** (wyspa vs ciąg) ≥ 70–80 cm. **AUTO:** `drc.passage`, `drc.noAccess`. **OKO:** wygoda przy otwartym zmywarce/piekarniku.

### Łóżko

- [ ] **Dostęp z boków ≥ 60–70 cm** (przy łóżku małżeńskim; przy pojedynczym min. 60 cm z jednej strony). **AUTO:** `drc.noAccess` (droga do przodu dużego mebla; łóżko to duża grupa), `drc.passage`. **OKO:** czy da się pościelić i wstać w nocy.
- [ ] **Lampki w zasięgu ręki** od łóżka (i włącznik). **OKO** — sprawdź odległość w 3D.
- [ ] **Szafki nocne po obu stronach** łóżka, na tej samej wysokości. **OKO** — element symetrii (patrz C).

### Biurko

- [ ] **75–90 cm wolnego za krzesłem** (strefa odsunięcia i przejścia). **AUTO:** `drc.noAccess` dla dużego biurka (strefa dostępu 700 mm przed frontem), `drc.passage`. **OKO:** czy da się wygodnie odsunąć krzesło.
- [ ] **Światło z boku** (nie z tyłu ani bezpośrednio z przodu) i brak odbić na ekranie. **OKO**.

### Łazienka

- [ ] **Kabina prysznicowa min. 90 × 90 cm** (i tyle miejsca na wejście). **OKO** — sprawdź wymiar dekoracji kabiny i czy drzwi się otwierają.
- [ ] **WC — min. 60 cm przed muszlą** i ≥ 20 cm z boku. **OKO** — `drc.noAccess` obejmuje tylko duże meble.
- [ ] **Ręcznik i akcesoria w zasięgu** (wieszak przy umywalce/prysznicu). **OKO**.
- [ ] **Front pralki/suszarki i szafek dostępny** — drzwi i szuflady otwierają się swobodnie. **AUTO:** `drc.doorSwingBlocked`, `drc.drawerHits`, `drc.passage`. **OKO:** czy da się załadować pralkę.

## C. Estetyka / feng-shui (ocena oka)

Tu DRC może tylko wspierać (przejścia, kolizje, strefa drzwi) — ostateczna ocena należy do człowieka.

- [ ] **Wejście „otwarte”**: nie stawiaj wielkiej szafy ani sofy **plecami do drzwi/wejścia**; pierwszy widok ma zapraszać. **AUTO (częściowo):** `drc.blocksOpening`, `drc.noAccess` (drożność). **OKO:** orientacja i pierwsze wrażenie.
- [ ] **Równowaga**: duże meble rozłożone na różnych ścianach, zostaw „oddech” (wolna przestrzeń), nie zatłaczaj jednego narożnika. **OKO**; pomocniczo `drc.passage`, `drc.wallGap`.
- [ ] **Osie i symetria**: obraz nad komodą, lampki po obu stronach łóżka, TV na osi kanapy, stół na osi pomieszczenia. **OKO**.
- [ ] **Paleta 2–3 kolory + drewno** (spójne materiały frontów, blatu i podłogi). **OKO**.
- [ ] **Rośliny w narożnikach przy oknie** — nie na wejściu ani na drodze. **OKO**; pomocniczo `drc.decorHits` i `drc.noAccess`.
- [ ] **Obraz nad meblem** (komodą, kanapą, łóżkiem) — proporcja i wysokość (środek ~145–150 cm). **OKO**.
- [ ] **Dywan obejmuje strefę wypoczynku** (kanapa/fotel/stolik na dywanie, nie „pływa” obok). **OKO**; technicznie dywan leży płasko i nie koliduje (`decorFurnitureClashes`).
- [ ] **TV nie naprzeciw okna** (odbicia i kontrświatło). **OKO**.
- [ ] **Środek pokoju na strefę dzienną**, ciężkie meble przy ścianach. **AUTO:** `drc.wallGap`, `drc.passage`; prompt AI. **OKO**.

## D. Światło i elektryka

- [ ] **Lampa w zasięgu** przy łóżku, kanapie, biurku i stole (oraz włącznik). **OKO**; pomocniczo `drc.noAccess`.
- [ ] **Gniazdka i przełączniki nie na drzwiach.** **AUTO:** `electricalBoxOnDoor` → `drc.socketOnDoor`; `drc.socketOnOpening` (także na oknach i bramie).
- [ ] **Gniazdka blisko biurka, TV i lamp** (bez przedłużaczy przez pokój). **OKO** — brak reguły odległości.
- [ ] **Gniazdka nie zasłonięte meblem** (np. za szafą). **OKO**; pomocniczo `drc.decorHits`.
- [ ] **Światło z boku biurka**, bez odbić na monitorze; oświetlenie warstwowe (główne + robocze + nastrojowe). **OKO**.

## E. Zasady dla AI-gen („Zaprojektuj wnętrze”)

- [ ] **Tylko szablony i dekoracje z biblioteki** (`kind` / `dec`), zero wymyślonych typów. **AUTO:** `validateDesignerResponse` / `normalizeDesignerItem` (odrzuca `unknown_kind`, `invalid`).
- [ ] **Tylko JSON** (bez markdownu, komentarzy i tekstu poza obiektem). **AUTO:** `parseDesignerResponse` + `validateDesignerResponse`; prompt systemowy.
- [ ] **Wymiary w mm**, środek pokoju = (0, 0), `ry_deg` wg opisanych ścian. **AUTO:** `normalizeRoom`, `buildDesignPrompt`.
- [ ] **Ciężkie meble przy ścianach** (szafa, regał, RTV, łóżko, biurko, kanapa, TV, obrazy). **AUTO:** `wallDockCandidates` / `snapToWall`, `planPlacement`; prompt AI. **OKO:** wyjątki (wyspa, stół).
- [ ] **Środek na strefę dzienną**, nie zastawiaj wejścia. **AUTO (częściowo):** `openingBlocked`, `planReachability`; prompt AI. **OKO:** kompozycja.
- [ ] **Strefa 900 × 900 mm przed drzwiami, przejścia 700 mm, 500–600 mm przed frontami szaf, nie zasłaniaj okien.** **AUTO:** `planPlacement` (marginesy i unikanie otworów) + DRC: `drc.blocksOpening`, `drc.passage`, `drc.noAccess`, `drc.doorSwingBlocked`. **OKO:** końcowa kontrola.
- [ ] **Po wygenerowaniu: DRC = 0 błędów** (ostrzeżenia przejrzyj), **zrzut z 2 kątów** (od drzwi i z naprzeciwka). **AUTO:** licznik błędów DRC w podsumowaniu AI; **OKO:** zrzuty i akceptacja wizualna.
- [ ] **Do sprawdzenia ręcznie po wstawieniu:** symetria, paleta kolorów, feng-shui — podsumowanie AI przypomina o tym jedną linijką (`ad.manualCheck`).

## Szybka procedura po wygenerowaniu układu

1. Uruchom **Kontrola** (DRC): błędy = 0; przejrzyj ostrzeżenia (`passage`, `noAccess`, `blocksOpening`, `doorSwingBlocked`, `wallGap`, `counterHeight`, `counterGap`, `hoodOff`).
2. Sprawdź strefę drzwi 900 × 900 mm, przejścia ≥ 700 mm i dostęp do frontów szaf/szuflad.
3. Otwórz drzwi szafek, szuflady i skrzydła drzwi w 3D — czy nic nie blokuje.
4. Przejdź listę C (estetyka/feng-shui) i D (światło/elektryka).
5. Zrób zrzuty z dwóch kątów (perspektywa od drzwi + z naprzeciwka) i popraw to, co widzisz.

## Quick EN version

```text
A. ACCESS (mostly AUTO via DRC):
- Walkways >= 700 mm; door entry zone 900 x 900 mm clear (drc.passage, drc.noAccess, drc.blocksOpening).
- Cabinet doors open >= 85-90 deg without obstacles (doorSwingLimit, drc.doorSwingBlocked, drc.doorHits).
- Drawers pull out fully, also behind sliding wardrobe doors (slidingDrawerCovered, drc.slideDrawerBlocked).
- No shelf directly above drawers; 500-600 mm clear in front of cabinet fronts (drc.shelfOverDrawers).
- Furniture <= 2 cm from walls (drc.wallGap); windows and handles free (drc.blocksOpening).
- No overlaps / nothing outside the room / slopes respected (drc.overlap, drc.decorHits, drc.outOfRoom, drc.inWall).
- Tall narrow pieces anchored to the wall (drc.tipOver).

B. ERGONOMICS (mostly EYE): kitchen counter 85-90 cm (AUTO drc.counterHeight),
upper cabinets 140-150 cm, worktop gap 450-650 mm (AUTO drc.counterGap), hood 65-75 cm above
the hob and centred (AUTO drc.hoodOff for position), fridge -> sink -> hob flow, 40-60 cm
landing space; bed side clearance 60-70 cm, bedside lamps within reach; desk 75-90 cm behind
the chair, light from the side; shower 90 x 90 cm, 60 cm in front of the WC, towel in reach.

C. AESTHETICS / FENG-SHUI (EYE): open entrance — no large wardrobe or sofa with its back to
the door; balance (large pieces on different walls, breathing space); symmetry (picture above
a sideboard, lamps both sides of the bed, TV on the sofa axis); palette of 2-3 colours plus
wood; plants in corners near windows (not at the entrance/on the route); picture above
furniture; rug covers the seating zone; TV not opposite a window.

D. LIGHT & ELECTRICS: lamp within reach; sockets/switches not on doors or windows
(AUTO electricalBoxOnDoor -> drc.socketOnDoor, drc.socketOnOpening); sockets near desk/TV/lamp
(EYE); sockets not hidden behind furniture (EYE).

E. AI-GEN RULES: library templates/decorations only, JSON only, dimensions in mm, heavy
furniture against walls, centre for the living zone; after generation DRC = 0 errors
(warnings reviewed) and screenshots from 2 angles; manual check line: symmetry, palette,
feng-shui (ad.manualCheck).
```
