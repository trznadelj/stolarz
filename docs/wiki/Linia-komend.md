# Linia komend

Otwórz linię komend przez `~` (tylda), przycisk w menu hamburgera albo skrót **Ctrl+K**. Wpisz `help`, aby zobaczyć ściągawkę.

- Jednostki długości: **mm**.
- Osie: lewo `−X`, prawo `+X`, przód `+Z`, tył `−Z`, góra `+Y`, dół `−Y`.
- Polecenia bez zaznaczenia działają na zaznaczonym elemencie/meblu (zaznacz kliknięciem lub przez `select`, `find`).

## Elementy i szablony

| Polecenie | Działanie |
|---|---|
| `panel`, `door`, `drawer`, `frame` | dodaj element (płytę, drzwi, szufladę, ramę) |
| `confirmat`, `eccentric` | dodaj łącznik |
| `cabinet`, `wardrobe`, `shelf`, `chest`, `chestdrawer`, `chestmix`, `tv`, `nightstand` | dodaj szablon |
| `tpl <kind> [klucz=wartość ...]` | dodaj szablon z parametrami, np. `tpl szafka width=900` |
| `set [klucz=wartość ...]` | zmień parametry zaznaczonego zestawu na żywo |
| `add [shelf\|drawer\|door\|divider]` | dodaj część do zaznaczonego zestawu |
| `ungroup` / `explode` | rozgrupuj / rozdziel zestaw |
| `delete` / `del` | usuń zaznaczone |
| `clone` / `duplicate` | duplikuj zaznaczone w miejscu |
| `group` | zgrupuj wielokrotny wybór (Ctrl+klik) |
| `copy` / `paste` | schowek |
| `undo` / `redo` | cofnij / ponów |

## Zaznaczanie i informacje

| Polecenie | Działanie |
|---|---|
| `select` / `sel` `[next\|prev\|<typ> [n]\|<nazwa>]` | zaznacz element |
| `none` / `deselect` | odznacz wszystko |
| `find <tekst>` / `find type <typ>` | zaznacz wszystkie pasujące elementy (multi-select) |
| `info` | właściwości zaznaczonego |
| `ls` / `list` [typ] | lista elementów |
| `stats` | licznik FPS / draw calls / trójkątów |
| `name <tekst>` | zmień nazwę zaznaczonego |

## Przekształcenia

| Polecenie | Działanie |
|---|---|
| `move` / `mv [x] [y] [z]` | przesuń zaznaczone względnie (mm) |
| `pos` / `at [x] [y] [z]` | ustaw pozycję bezwzględną (mm) |
| `up [h]`, `down [h]`, `left [d]`, `right [d]`, `far [d]`, `near [d]` | przesuń zaznaczone / kamerę |
| `floor` | opuść zaznaczone (lub grupę) na podłogę |
| `size` / `resize` / `dim [w] [h] [t]` | zmień wymiary zaznaczonego |
| `rotate` / `rot [x\|y\|z] [deg]` | obróć o 90° lub ustaw kąt bezwzględny |
| `array <n> <x\|y\|z> <krok>` | powtórz zaznaczenie, np. `array 4 y 180` |
| `mirror [x\|z]` | odbij zaznaczone / grupę |
| `axis [free\|x\|y\|z\|auto]` | blokada kierunku ruchu |
| `tool [move\|resize\|pencil\|measure]` | aktywne narzędzie (ołówek, metr) |

## Materiały i wykończenia

| Polecenie | Działanie |
|---|---|
| `material <id>` / `mat <id>` | ustaw materiał zaznaczonego |
| `mats` / `materials` | lista materiałów |
| `edge [top\|bottom\|left\|right\|all] [on\|off]` | okleina krawędzi |

## Widok, pomieszczenie, światło

| Polecenie | Działanie |
|---|---|
| `view [persp\|iso\|top\|left\|front\|side\|quad]` | wybierz widok 3D |
| `render [tryb]` | tryb renderu |
| `frame` | dopasuj kamerę do pomieszczenia / sceny |
| `room [w] [h] [d]` | wymiary pomieszczenia (mm) |
| `sun [godzina] [dzień]` | ustaw słońce |
| `north <deg>` | orientacja północy |

## Dokumenty i kontrole

| Polecenie | Działanie |
|---|---|
| `bom` | lista elementów (BOM) |
| `offer` / `quote` / `wycena` | oferta / wycena |
| `cut` | rozkrój płyt |
| `drc` | kontrola poprawności projektu |

## Język naturalny i LLM

| Polecenie | Działanie |
|---|---|
| `nl "…"` / `powiedz "…"` | zrozumienie języka naturalnego (parser regułowy + provider LLM) |
| `llm` | status modelu językowego |

Przykłady:

```text
nl "dodaj szafkę 80x220x60"
nl "przesuń o 20 cm w lewo"
nl "pomieszczenie 4 x 3.5 x 2.5 m"
nl "widok z góry"
```

Parser regułowy działa offline. Podłączenie modelu LLM w przeglądarce (WebLLM, transformers.js lub zdalne API) opisuje [docs/llm.md](https://github.com/trznadelj/stolarz/blob/main/docs/llm.md). Model nie liczy geometrii — zwraca intencję JSON, którą wykonują komendy i waliduje DRC/kolizje.

## Inne

- `help` / `?` — ściągawka komend.
- Resize na żywo: podczas przeciągania wpisz liczbę i naciśnij `Enter` (dokładny wymiar), `Esc` anuluje.
- Każde inne polecenie jest wykonywane jako JavaScript; dostępne obiekty: `store`, `scene`, `templates`, `bom`, `api`, `ui`, `addElement`.
