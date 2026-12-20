# Eksperyment: wycena kuchni ze zdjęcia (2026-12-20)

Cel: sprawdzić, ile da się odczytać z jednego zdjęcia kuchni (moduły, wymiary, styl, materiał)
i czy nadaje się to na wejście do wyceny w Stolarzu.

## Metoda

- Źródło zdjęć: Openverse API (licencje CC: by / by-sa), zapytania „kitchen cabinets”, „kitchen interior”,
  „fitted kitchen”, „kitchen units” — pobrano 20 zdjęć (`p01`–`p20`, katalog roboczy `.abuild/photos`, poza gitem).
- Oceniał model z vision (DeepSeek V4.1 Flash) — bez podanej skali i bez dodatkowych pytań.
- Dla każdego zdjęcia: stan, liczba widocznych modułów, ile modułów „pewnych” (typ + przybliżona szerokość),
  ile wątpliwych, obecność wzorca skali (zmywarka 60, mikrofalówka ~50, lodówka ~90), styl frontu, pewność materiału,
  przydatność do wyceny 0–1.

## Wyniki (20 zdjęć)

| Kategoria | Liczba | Udział |
|---|---|---|
| Gotowa kuchnia, pełny widok (przydatność ≥ 0,5) | 7 | 35% |
| Częściowo przydatne (remont, kadr wycinkowy, nietypowa konstrukcja) | 5 | 25% |
| Nieprzydatne (nie kuchnia: plakat, diorama, kredens, portret, detal) | 8 | 40% |

### Gotowe kuchnie (7 zdjęć)

| # | Moduły widoczne | Pewne | Wątpliwe | Wzorzec skali | Styl frontu | Materiał pewny |
|---|---|---|---|---|---|---|
| p01 | 9 | 5 | 4 | mikrofalówka ~50 | ramowy, dąb | nie |
| p03 | 12 | 8 | 4 | zmywarka 60, piec | ramowy, orzech | nie |
| p06 | 8 | 5 | 3 | zmywarka 60 | ramowy, klon | nie |
| p09 | 7 | 4 | 3 | mikrofalówka 60 | ramowy + witryna | nie |
| p13 | 9 | 6 | 3 | lodówka 90 | ramowy, dąb | nie |
| p15 | 5 | 4 | 1 | zlew ~80 | gładki, sklejka | nie |
| p19 | 9 | 6 | 3 | lodówka 90 | ramowy, dąb | nie |
| **Razem** | **59** | **38** | **21** | 7/7 | — | 0/7 |

**Wniosek liczbowy:** ~64% modułów odczytanych „pewnie”, ~36% wymaga korekty człowieka.
Wszystkie 7 zdjęć miało w kadrze jakiś przedmiot o standardowym wymiarze (lodówka/zmywarka/mikrofalówka) — bez tego
szerokości są zgadywane w całości.

## Co nam szkodzi (główne źródła błędu)

1. **Brak skali** — bez podanego wymiaru wzorcowego (szerokość ściany, zmywarka 60, lodówka 90) szerokości są
   szacowane z typowych 45/60 cm; błąd rzędu ±20–30% na module.
2. **Narożniki i słupek** — w większości zdjęć nie da się ustalić układu narożnika (prosty, skośny, „L”), głębokości
   (60 cm to założenie) ani wymiarów słupka.
3. **Stan wykończenia** — zdjęcia z remontu (brak frontów, odsłonięte stelaże) nie nadają się do wyceny frontów
   (p02, p18 — 2/20).
4. **Kadr** — 5/20 to zdjęcia wycinkowe (detal drzwi, róg kuchni, pojedyncza szafka) — nie da się z nich zrobić
   pełnej wyceny.
5. **Niewidoczne wnętrza** — liczba szuflad pod blatem, półki, cargo, rodzaj okuć (zawiasy, prowadnice) są poza kadrem.
6. **Materiał** — 0/7 przypadków dało się pewnie rozpoznać (dąb vs okleina dąb, akryl vs lakier); światło i balans
   bieli mylą. Materiał musi wskazać człowiek z listy.
7. **AGD** — wbudowane vs wolnostojące (mikrofala na blacie, piec z płytą) — 2–3 pomyłki w 7 zdjęciach.
8. **Śmieci w zestawie** — 40% zdjęć z wyszukiwarki „kuchnie” nie jest kuchniami (plakat, diorama, kredens,
   portret). Wejście „dowolne zdjęcie” wymaga odrzucania/zadawania pytań.

Koszt i czas modelu nie są problemem — problemem jest dokładność wymiarów i materiałów.

## Co z tego wynika dla produktu

To nie jest „wycena ze zdjęcia”, tylko **„szkic wyceny ze zdjęcia w minutę + korekta przez warsztat”**:

1. Wejście: zdjęcie + **szerokość ściany** (lub 1 wymiar wzorcowy) + pytanie o stan (gotowa kuchnia / remont).
2. Wynik: **edytowalna tabela modułów** z poziomem pewności (pewny / do sprawdzenia); człowiek poprawia ~1/3.
3. Rozpoznawanie „nie wiem” zamiast zgadywania; przy zdjęciu niepełnym — prośba o drugie ujęcie.
4. Materiał i styl frontu — wybór z listy przez człowieka (sugestia AI tylko jako podpowiedź).
5. Ewentualna ewaluacja rozszerzona: 50–100 zdjęć z prawdziwymi wymiarami (od warsztatów) i pomiar, ile modułów
   i o ile mm człowiek poprawia.

## Ograniczenia eksperymentu

- Ocena jednego modelu (vision) bez tuningu promptu, na zdjęciach z Openverse (nie od warsztatów, bez znanych
  wymiarów) — liczby traktować jako szacunek rzędu wielkości.
- Zdjęcia nie są w repo (licencje CC, katalog `.abuild/` poza gitem); metadane w `.abuild/photos/meta.json`.

## Prototyp w aplikacji (MVP)

Na podstawie wniosków z eksperymentu powstał prototyp „Wycena ze zdjęcia (eksperymentalne)” w aplikacji Stolarz.

### Jak korzystać

1. Menu ☰ → **📷 Wycena ze zdjęcia (eksperymentalne)** (pozycja obok „Asystent AI”, widoczna w każdym profilu).
2. Dodaj zdjęcie kuchni (plik lokalny, podgląd w oknie) i opcjonalnie wpisz **szerokość ściany w cm** (służy jako skala).
3. Wybierz stan: **Gotowa kuchnia** / **Remont** (trafia do promptu — remont obniża pewność i nie każe zgadywać brakujących frontów).
4. Kliknij **🔎 Analizuj**. Bez klucza API pojawi się komunikat i możliwość ręcznego dodania modułów do tabeli.
5. Sprawdź i popraw **edytowalną tabelę modułów**: typ, szerokość [cm], drzwi, szuflady, styl frontu, pewność (0–100%, zielony ✓ *pewny* ≥ 70% / bursztynowy ⚠ *do sprawdzenia*), notatka, usuń/dodaj wiersz.
6. Jeśli suma szerokości ciągu różni się od podanej ściany o więcej niż 5%, pojawia się podpowiedź i przycisk **Dopasuj proporcjonalnie do ściany** (skaluje szerokości modułów).
7. Wybierz materiał płyty (domyślnie 18 mm, z listy materiałów projektu) i kliknij **🧮 Przelicz wycenę** — wyświetli się wycena wstępna netto/VAT/brutto z zastrzeżeniem „do weryfikacji”.
8. Opcjonalnie: **🏗 Wstaw kuchnię do projektu** — mapuje moduły na typy kuchni (kitchen.js) i wstawia ciąg do bieżącego projektu (zastępuje poprzedni ciąg kuchni; moduły 'shelf' są pomijane).

### Ustawienia AI (BYOK)

W oknie, pod **Zaawansowane: ustawienia AI (API)**:

- presety: **DeepSeek** (https://api.deepseek.com) i **OpenRouter** (https://openrouter.ai/api/v1); można też wpisać własny base URL;
- model (pole z podpowiedziami, np. deepseek-flash, deepseek-chat, deepseek/deepseek-v4.1-flash-1214, gemini-flash, gpt-4o-mini);
- klucz API (pole hasłowe). Klucz, base URL i model zapisują się **wyłącznie w localStorage tej przeglądarki** (stolarz_pq_api_key, stolarz_pq_api_base, stolarz_pq_api_model); klucz nie trafia do repozytorium ani na serwer. Przycisk **Usuń klucz** czyści wpis.

Zapytanie idzie bezpośrednio z przeglądarki do {base URL}/chat/completions (format zgodny z OpenAI: messages z tekstem promptu i image_url jako data URL zdjęcia; zdjęcie jest wcześniej zmniejszane do max 1600 px). Niektóre providery mogą blokować CORS w przeglądarce — wtedy użyj OpenRoutera lub własnego proxy.

### Prompt i schemat odpowiedzi

Prompt (buildPrompt w public/js/photo-quote.js) wymaga **tylko JSON** z polami:

- modules[]: id, type (base_door|base_drawers|base_corner|sink|hob|oven|dishwasher|fridge|tall|wall_door|wall_open|wall_glass|hood|shelf|other), width_mm (lub width_est_cm), height_mm, doors, drawers, front_style (flat|framed|glass|none|unknown), material_guess, confidence 0–1, notes;
- wall_width_mm, assumptions[], needs_better_photo (bool), issues[].

Odpowiedź jest parsowana przez parseJsonLoose z nlp.js (toleruje blok markdown) i normalizowana walidatorem: aliasy typów (base-door → base_door, wall_cabinet → wall_door itd.), domyślne szerokości/drzwi/szuflady, zakresy pewności (także 0–100 → 0–1), unikalne ID, cm→mm, lista ostrzeżeń. Brak tablicy modules = błąd schematu.

### Wycena wstępna — założenia

- korpus z modułu: 2 × gł. × wys. + 2 × szer. × gł. + szer. × wys. przy wys. 72 cm i gł. 60 cm; fronty: szer. × 72 cm (pomijane dla fridge, dishwasher, wall_open, shelf i front_style: none);
- płyta 18 mm w cenie z cennika warsztatu (pricing.js / boardPriceM2, domyślnie m-white18); można wybrać inny materiał 18 mm z projektu;
- okucia: 2 zawiasy na drzwi (domyślny model z pricing.PRICES.hinges), 1 kpl prowadnic (lm-rolkowa, 500 mm) na szufladę, 1 uchwyt (bar-128-black) na front drzwi/szuflady;
- robocizna: moduły × 1,0 h + drzwi × 0,35 h + szuflady × 0,45 h × stawka pricing.PRICES.laborRate;
- marża, rabat i VAT z cennika warsztatu (pricing.PRICES), te same wzory netto/VAT/brutto co w quote.js. Każda wycena ma zastrzeżenie „wycena wstępna, do weryfikacji”.

Do porównania z szerokością ściany brany jest ciąg kuchni: max(suma modułów dolnych, suma modułów górnych) — szafki górne nie są doliczane do dolnych (stoją nad nimi).

### Pliki i testy

- public/js/photo-quote.js — czysta logika: prompt, buildApiRequest/requestPhotoQuote, parsowanie/walidacja, widthDelta/scaleModulesToWall, computePhotoQuote, modulesToKitchenRun, ustawienia localStorage;
- public/js/photo-quote-ui.js — okno, tabela, ustawienia BYOK, render wyceny, callback wstawienia do projektu;
- scripts/tests/photo-quote.test.mjs + fixtures scripts/tests/fixtures/photo-quote-{good,partial,bad}.json — testy bez sieci (mock fetch), w npm test;
- index.html, style.css, app.js, i18n.js — menu, okno, style, integracja, teksty PL/EN.

### Co można dodać później

- ewaluacja na 50–100 zdjęciach z prawdziwymi wymiarami (ile modułów i o ile mm poprawia człowiek),
- wymagana szerokość ściany + pytanie o drugie ujęcie przy needs_better_photo,
- zapis/edycja modułów przed wyceną, eksport wyceny do CSV/oferty, warianty A/B,
- lepsze szacowanie wysokości (np. słupek 210 cm), blat i cokół jako osobne pozycje, wybór modelu zawiasów/prowadnic w UI,
- cache/podsumowanie kosztów zapytań, obsługa wielu zdjęć (przód/bok) i adaptacja promptu pod remont,
- ewentualnie integracja z prawdziwym BOM zamiast szacunku powierzchniowego.
