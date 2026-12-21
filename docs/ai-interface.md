# AI w przeglądarce — interfejs NL → intencja → komendy

Dokument opisuje warstwę „Asystent AI (eksperymentalny)” w Stolarzu: mały model językowy działa
lokalnie w przeglądarce (transformers.js + WebGPU/WASM), rozumie polskie polecenia i zwraca **wyłącznie
JSON intencji**. Model **nie liczy geometrii** — pozycje wylicza deterministyczny moduł
`public/js/nlp-geometry.js`, a wykonanie idzie przez istniejące komendy (`select`, `move`, `pos`,
`turn`, `focus`, `tpl`, `room`, `view`, …).

## 1. Przepływ

```
tekst PL (panel AI lub  nl "…" )
        │
        ▼
nlp.interpretDetailed(text)
  1) parser regułowy  nlp.parse(text)        ← zawsze, offline, bez modelu
  2) provider LLM     nlp.registerProvider   ← jeśli reguły nie rozpoznały
        │  system prompt + tekst użytkownika
        ▼
mały model (Qwen3-0.6B, ONNX, w przeglądarce) → JSON
        │
        ▼
parseJsonLoose → nlp.validateIntent (normalizacja + walidacja)
        │  błędny JSON? → 1 retry z przypomnieniem „previous reply was invalid”
        ▼
intencja { intent, target, landmark, … }
        │
        ├─ move_to → nlpGeometry.resolveMoveTo(room, openings, box, boxes)  ← deterministycznie
        │             → kąt ściany + (cx, cz) + kolizje/DRC → komendy select / turn / move
        └─ pozostałe → nlp.toCommands → select / turn / focus / tpl / room / view / undo / …
        │
        ▼
runCommand (app.js) → zmiana scenki + komunikat po polsku
```

## 2. Kontrakt JSON intencji

Model dostaje zwięzły `nlp.buildSystemPrompt()` (ok. 2,5 tys. znaków) i musi zwrócić **jeden obiekt JSON**
bez markdownu i komentarzy. Dozwolone intencje (walidowane w `nlp.validateIntent`):

| intencja | pola | uwagi |
|---|---|---|
| `move_to` | `target?`, `landmark`, `anchor?`, `corner?` | nowa; geometrię liczy `nlp-geometry.js` |
| `select` | `target` | wybiera mebel/grupę (po polskiej nazwie, kind lub appliance) |
| `toggle_open` | `action` (`open\|close\|toggle`), `target?`, `opening?` (`door\|window`) | otwiera/zamyka drzwi/szuflady mebla lub otwory pokoju |
| `set_shelves` | `count?`, `delta?`, `target?` | zmienia liczbę półek zaznaczonego mebla (np. „zmień na 3 półki”, „dodaj półkę”) |
| `focus` | `target?` | zaznacza (opcjonalnie) i kadruje kamerę |
| `rotate` | `axis` (`x\|y\|z`), `deg`, `target?` | obrót **względny** (domyślnie y, 90°) |
| `move` | `dx`, `dy`, `dz`, `target?` | przesunięcie względne w mm; „podnieś/opuść o N cm” → `dy ±N*10` |
| `add_template` | `kind`, `params:{width,height,depth}`, `place?` | szablon mebla; `place` = `{landmark, anchor?, corner?}` (np. „dodaj szafę w rogu”) |
| `add_opening` | `kind` (`window\|door\|garage\|roof`), `wall?`, `pos?`, `w?`, `winType?` | otwór w ścianie (okno/drzwi/brama); domyślnie okno na ścianie `back` |
| `delete` | `target?` | usuwa zaznaczony lub wskazany mebel |
| `undo`, `redo`, `help` | — | |
| `room` | `w`, `h`, `d` | mm |
| `view` | `mode` | `persp\|iso\|quad\|top\|front\|side` |
| `query` | `text`, `answer` | prośba o doprecyzowanie / odpowiedź po polsku |
| `answer` | `text` | tryb Q&A: krótka odpowiedź po polsku (max ~50 słów), bez wykonywania komend |
| `unknown` | — | nieznane/powitanie/podziękowanie → czytelny komunikat z przykładami |

### `move_to` — landmarki

`landmark` ∈ `pod_oknem | prawa_sciana | lewa_sciana | przednia_sciana | tylna_sciana | rog | przy`.

- `pod_oknem` — stawia mebel plecami do ściany z oknem, wyśrodkowany pod oknem (najbliższe okno
  względem aktualnej pozycji mebla). Jeśli mebel jest za wysoki i zasłania szybę → warning
  `blocks_window` (DRC to zgłosi).
- `prawa_sciana`, `lewa_sciana`, `przednia_sciana`, `tylna_sciana` — plecami do wskazanej ściany,
  na środku ściany (z przesuwaniem wzdłuż ściany, gdy miejsce zajęte).
- `rog` — opcjonalne `corner`: `lewy_przod | prawy_przod | lewy_tyl | prawy_tyl`. Bez `corner`
  wybierany jest najbliższy narożnik. Preferowana jest ściana, do której mebel jest już obrócony;
  inaczej dłuższa z dwóch ścian narożnika. `nextCorner: true` („nie ten róg”, „inny róg”) wybiera
  kolejny wolny narożnik w cyklu (4 rogi).
- `przy` — wymaga `anchor` (np. `"lodowka"`, `"stol"`). Mebel jest dostawiany z 10 mm odstępu
  obok kotwicy: przy tej samej ścianie (jeśli kotwica stoi przy ścianie) lub po +X/−X/+Z/−Z.

Przykłady:

```json
{"intent":"move_to","target":"szafka","landmark":"pod_oknem"}
{"intent":"move_to","target":"szafka","landmark":"prawa_sciana"}
{"intent":"move_to","target":"stol","landmark":"pod_oknem"}
{"intent":"move_to","target":"szafka","landmark":"przy","anchor":"lodowka"}
{"intent":"move_to","target":"szafka","landmark":"rog","corner":"lewy_przod"}
{"intent":"rotate","target":"szafka","axis":"y","deg":90}
{"intent":"select","target":"szafka"}
{"intent":"add_opening","kind":"window","wall":"back"}
{"intent":"move","target":"szafka","dx":0,"dy":200,"dz":0}
```

### Walidacja i naprawa

`validateIntent` normalizuje m.in. `"pod oknem"` → `pod_oknem`, `"prawy tyl"` → `prawy_tyl`,
liczby jako stringi (`"90"` → `90`), sprawdza enumy i wymagane pola (`przy` bez `anchor` → `null`).
Błędny JSON lub intencja → `interpretDetailed` ponawia raz z dopiskiem o błędzie; po drugim błędzie
zwraca `reason: "invalid_response"` (UI prosi o przeformułowanie). Brak modelu → `model_not_ready`
(czytelny komunikat + fallback regułowy, który zadziałał już wcześniej, jeśli pasował).

## 3. Wybór modelu i providera

Sprawdzone przez Hugging Face API (`/api/models/.../tree/main/onnx`) — dostępne pliki ONNX:

| repo | pliki (rozmiar) | ocena |
|---|---|---|
| **`onnx-community/Qwen3-0.6B-ONNX`** | `model_q4f16.onnx` **543 MB**, `model_quantized.onnx` 589 MB, `model_q4.onnx` 877 MB | szybki, domyślny na WASM |
| **`onnx-community/Qwen3-1.7B-ONNX`** | `model_q4f16.onnx` **1360 MB**, `model_q4.onnx` 2048 MB, `model_quantized.onnx` 1662 MB | mądrzejszy, domyślny na WebGPU |
| `onnx-community/Qwen2.5-1.5B-Instruct` | `model_q4f16.onnx` 1165 MB, `model_quantized.onnx` 1506 MB | nieużywany |
| `onnx-community/gemma-3-1b-it-ONNX-GQA` | `model_q4f16.onnx` 728 MB, `model_quantized.onnx` 1455 MB | większy, licencja Gemma |

**Wybór modelu: Qwen3 0.6B lub Qwen3 1.7B (ONNX, transformers.js 3.8.1)**
- W okienku AI jest prosty select `#ai-model` (zapamiętany w `localStorage` `stolarz_ai_model`): „Qwen3 0.6B — szybki, ~0,5 GB” i „Qwen3 1.7B — mądrzejszy, ~1,4 GB”. Domyślnie **1.7B gdy WebGPU jest dostępne**, a **0.6B na WASM** (opcja 1.7B jest wtedy wyłączona z dopiskiem „wymaga WebGPU”).
- Łańcuch backendu (oba modele): `webgpu` + `q4f16` gdy adapter ma `shader-f16` → `webgpu` + `q4` gdy adapter istnieje bez `shader-f16` (np. Firefox) → `wasm` + `q8` przy braku/błędzie WebGPU. 1.7B nie jest ładowany na WASM — przy błędzie WebGPU następuje fallback do 0.6B WASM.
- Rozmiary pobierania: 0.6B ~543 MB (q4f16) / ~877 MB (q4) / ~589 MB (q8 WASM); 1.7B ~1360 MB (q4f16) / ~2048 MB (q4). Rozmiar i nazwa modelu są pokazywane w statusie okienka (również w trakcie pobierania).
- Cache jest **per model**: transformers.js trzyma pliki per repo, a markery w `localStorage` to `stolarz_ai_cached_<modelKey>` (`writeModelCached/readModelCached/modelCacheKey`); stary pojedynczy marker jest usuwany. Zmiana modelu resetuje załadowany generator i pokazuje komunikat „zmieniono model — pobierz/załaduj ponownie”; kolejne polecenie pobiera/wczytuje nowy model.
- Wydajność: serwer wysyła COOP/COEP → `crossOriginIsolated=true`, więc WASM używa `numThreads = min(4, hardwareConcurrency)`. Dla WASM prompt jest kompaktowy, historia max 2 tury, `max_new_tokens: 96`; WebGPU 0.6B ma 128, WebGPU 1.7B ma **256** (w trybie komend generacja jest przerywana po pierwszym kompletnym obiekcie JSON: `TextStreamer` + `InterruptableStoppingCriteria`). `q8` zostaje dla WASM; `q4` to fallback WebGPU bez f16.
- Wybór jest w testowalnych helperach `backendForAdapter`, `resolveModelKey`, `modelInfo`, `maxNewTokensFor`; debug/podgląd pokazuje nazwę modelu, `device` i `dtype` (np. `Qwen3-1.7B · webgpu · q4f16`).
- Qwen3 obsługuje polski i tryb „bez myślenia”: provider dopisuje `/no_think` do wiadomości użytkownika
  i usuwa ewentualne bloki `<think>…</think>` z odpowiedzi. Generacja: `do_sample: false`;
  limit tokenów zależy od modelu/backendu (256 dla 1.7B WebGPU, 128 dla 0.6B WebGPU, 96 dla WASM).

Provider: `public/js/llm-browser.js`, rejestrowany przez `nlp.registerProvider('browser', fn)`.
- `import('../vendor/transformers/transformers.min.js')` jest **leniwy** — przy starcie PWA nie ładuje
  transformers.js ani modelu (zero CDN przy starcie).
- Pliki runtime transformers.js 3.8.1 są w repo: `public/vendor/transformers/`
  (`transformers.min.js`, `ort-wasm-simd-threaded.jsep.mjs`, `ort-wasm-simd-threaded.jsep.wasm`, `LICENSE`).
  `env.backends.onnx.wasm.wasmPaths` wskazuje na lokalny katalog (nie CDN).
- Model nie trafia do repo (`.gitignore`: `public/models-llm/`, `*.gguf`, `*.onnx`, `*.safetensors`).
  Jest pobierany **na żądanie** z Hugging Face i cache'owany w przeglądarce przez transformers.js
  (`env.useBrowserCache = true`, Cache API) — po pobraniu działa offline.
- Service worker (`scripts/gen-sw.mjs`) nie duplikuje plików z `huggingface.co` w swoim cache
  (model ma własny cache); pliki lokalne (w tym wasm) są w precache.
- Postęp pobierania: `progress_callback` agreguje `loaded/total` plików i emituje stan
  (`progress`, `loadedBytes`, `totalBytes`) do UI. Gdy WebGPU(q4f16/q4) zawiedzie, provider automatycznie
  ponawia na WASM (q8).

Aktualizacja transformers.js: pobierz z npm `@huggingface/transformers@3.8.1` pliki
`dist/transformers.min.js`, `dist/ort-wasm-simd-threaded.jsep.mjs`, `dist/ort-wasm-simd-threaded.jsep.wasm`,
`LICENSE` do `public/vendor/transformers/` i uruchom `npm run gen-sw`.

## 4. Deterministyczna geometria (`public/js/nlp-geometry.js`)

Czysty moduł (bez three/store/DOM) — testowany w Node. Układ jak w scenie: pokój wyśrodkowany w (0,0),
`x ∈ [-W/2, W/2]`, `z ∈ [-D/2, D/2]`; ściany `front` (z=+D/2), `back` (z=-D/2), `left` (x=-W/2),
`right` (x=+W/2). Lokalny przód mebla to +Z; wynikowy `ryDeg` to obrót w konwencji Three.js
(`transform.ry`): 0 = przód +Z, 90 = +X, 180 = −Z, 270 = −X. Dla ścian: front 180°, back 0°, left 90°,
right 270°. Dla zestawów parametrycznych `assembly.rotation` ma odwrotną konwencję (`rotateElements`),
więc app przelicza ją w `rotateSelectionBy`.

`resolveMoveTo({intent, room, openings, box, currentRotationDeg, boxes, anchorBox})`:
1. Normalizuje otwory (`windowDims`, domyślne szerokości okien/drzwi/bram).
2. Wybiera ścianę i orientację (landmark / okno / róg / kotwica).
3. Liczy footprint po obrocie (`rotatedFootprint`) i pozycję: środek pod oknem, środek ściany,
   narożnik (przy obu ścianach) lub obok kotwicy.
4. Sprawdza kandydatów: wnętrze pokoju, kolizje AABB z innymi meblami (2 mm tolerancji), zasłanianie
   otworów (reguły jak DRC 5b: okno > 300 mm w pionie, drzwi > 100 mm, odległość od ściany ≤ 600 mm).
   Przy kolizji przesuwa wzdłuż ściany co 50 mm (najmniejsza zmiana). Dla `pod_oknem` zasłonięcie
   wybranego okna jest dozwolone z warningiem `blocks_window`; inne otwory są odrzucane.
5. Zwraca `{ok, cx, cz, ryDeg, w, d, h, wall, corner, warnings}` lub `{ok:false, error}`
   (`no_window`, `no_space`, `too_wide`, `anchor_not_found`, `invalid_landmark`, …).

`resolveTarget({elements, groups, query, selectedId})` dopasowuje polskie nazwy („szafkę”, „stół”,
„lodówkę”) do grup (po `assembly.kind`, nazwie grupy, nazwach/appliance członków) lub pojedynczych
elementów; zaznaczony mebel ma pierwszeństwo, jeśli pasuje.

Wykonanie: `select <target>` → `turn y <delta>` → ponowny pomiar AABB → `move dx dy dz`. Wszystko
przez istniejące komendy w `app.js`; `move`/`pos`/`turn` działają na całą zaznaczoną grupę
(aktualizują `assembly.origin`/generują zestaw), a nie tylko na pojedynczą płytę.

## 5. UI „dla babci” — pływające okienko czatu

- W menu hamburgera (☰) jedna pozycja-przełącznik: **„Asystent AI (eksperymentalny)”**.
  Włączenie otwiera pływające okienko, ponowne kliknięcie przy otwartym okienku wyłącza asystenta
  (`nlp.setProvider(null)`); gdy okienko jest zamknięte/zminimalizowane, przełącznik je przywraca.
- Okienko (`#overlay-ai`, bez blokującej scenę nakładki) można **przesuwać za nagłówek** (pointer
  events — działa też dotykiem), pozycja jest zapamiętywana w `localStorage` (`stolarz_ai_pos`)
  i clampowana do viewportu (także po `resize`). Przyciski: minimalizacja (`#ai-min`) i zamknięcie
  (`#ai-close`).
- Wnętrze: select modelu (`#ai-model`: Qwen3 0.6B / 1.7B), pasek statusu modelu (nazwa, rozmiar, device/dtype) + postęp pobierania + przycisk **Pobierz model**, lista wiadomości
  jako bąbelki użytkownik/asystent z autoscrollem, pole `#ai-input` + **Wyślij** (`#ai-send`, Enter
  wysyła). Historia jest widoczna w okienku; `nl "…"` z linii komend dopisuje swoje tury do historii.
- Regułowe polecenia w czacie działają od razu, bez pobierania modelu; gdy zdanie wymaga modelu,
  pierwsze wysłanie uruchamia pobieranie z progresem (na żądanie), a po pobraniu model jest w cache
  (kolejne uruchomienia offline).
- **Kontekst rozmowy:** do system promptu modelu trafia okno ostatnich 4 tur (8 wiadomości) plus
  `Last target/selection`. Parser regułowy również rozumie „ją/jej/go/ten mebel” oraz prefiksy typu
  „a teraz” — bierze ostatnie zaznaczenie/ostatni target (np. „przestaw szafkę pod okno” → „a teraz
  obróć ją o 90 stopni” → „przesuń ją o 20 cm w lewo”).
- Linia komend: `nl "…"` / `powiedz "…"` używa reguł, a przy włączonym asystencie i gotowym modelu
  także modelu. `llm` pokazuje status providera i modelu. Komendy `select`, `turn`, `focus`
  działają też ręcznie.
- **Podgląd (debug):** mały przycisk `ⓘ` (`#ai-debug-toggle`) w nagłówku — domyślnie wyłączony. Po włączeniu pod każdą odpowiedzią asystenta widać: źródło (reguły / model), model + `device` + `dtype`, czas ms, surowy output modelu (JSON, błąd lub `(pusty)`), powód błędu (`empty_output` / `parse_error` / `invalid_intent`), zwalidowaną intencję, wygenerowane komendy, ostrzeżenia (np. `blocks_window`, `avoided_collision`) i umiejscowienie. `interpretDetailed` zwraca `debug`, a `nl` z linii komend dodatkowo loguje `[AI]` do konsoli. Stan podglądu w `localStorage` (`stolarz_ai_debug`).
- **Q&A / rozmowa:** pytania („jak dodać szafkę?”, „co to DRC?”, „gdzie lista części?”) dostają odpowiedź w bąbelku asystenta (`intent: answer`) z kontekstem aplikacji w prompcie (Szablony, komendy, BOM, DRC, rozkrój, render, asystent) bez wykonywania komend. Prompt Q&A pozwala na naturalną odpowiedź do ~120 słów, z zakazem halucynacji („nie wiem, sprawdź w Pomocy”), a heurystyki (np. „a o 5 metrów możesz?”) nadal działają przed modelem. Częste pytania, powitania i podziękowania obsługuje parser regułowy (bez modelu). Jeśli model przy pytaniu zwróci komendę, jest odrzucana (retry / komunikat „spróbuję inaczej”).
- **Zbieranie nieudanych do eval:** w podglądzie (po włączeniu `ⓘ`) przy odpowiedzi są przyciski „Zapisz nieudane do eval” (wpis do `localStorage` `stolarz_ai_eval_failures`) i „Pobierz nieudane (JSONL)”. Plik można uzupełnić o `expect` i dopisać do zbioru przez `npm run eval -- --promote-failures <plik>`.
- Stan przełącznika w `localStorage` (`stolarz_ai_enabled`).

## 6. Fallback i komunikaty

- Reguły (`nlp.parse`) działają zawsze — także bez AI, bez modelu i bez WebGPU.
- Model nie pobrany / nie wczytany → `ai.notReady` (komunikat z instrukcją: menu ☰ → Asystent AI).
- Brak WebGPU → nadal próbuje WASM; status pokazuje „WASM — bez WebGPU”, a pobieranie idzie w tle.
- Błąd pobierania/ładowania → status `Błąd modelu: …`, przycisk pobierania zostaje do ponowienia;
  reguły nadal działają.
- Po HTTP w sieci LAN (non-secure context) Cache API jest niedostępne: provider ustawia
  `env.useBrowserCache = false`, model normalnie się pobiera, ale bez cache (ponownie po każdym otwarciu).
  UI pokazuje ostrzeżenie; pełne offline wymaga HTTPS albo `localhost`.
- Błędna odpowiedź modelu → 1 retry, potem czytelna prośba o przeformułowanie.
- Brak okna / brak miejsca / brak mebla → komunikaty `ai.err.*` / `ai.targetNotFound` po polsku.
- Model nie ma dostępu do geometrii sceny — nie może „wymyślić” współrzędnych; jedyne wyjście to
  intencja z landmarkiem, którą waliduje i wykonuje kod.
- Historia rozmowy służy tylko do rozwiązywania zaimków („ją/jej/go/ten mebel”) → `target`/zaznaczenie.
  Walidacja odrzuca `move_to` z landmarkiem/anchor, którego nie ma w bieżącym zdaniu (historia nie
  może wstrzykiwać starych ścian, okien ani kotwic); przy odrzuceniu jest retry, potem `invalid_response`.

## 7. Testy

- `scripts/tests/nlp.test.mjs` — mapowanie polskich zdań na intencje, walidacja/normalizacja,
  prompt, `toCommands`, `interpretDetailed` z mock providerem (JSON w markdownie, retry, błędy,
  reguły przed modelem).
- `scripts/tests/nlp-geometry.test.mjs` — landmarki, okna na ścianach, obrót footprintu, kolizje
  i przesuwanie wzdłuż ściany, narożniki, dostawianie przy kotwicy, `resolveTarget`.
- `scripts/tests/https.test.mjs` — wybór trybu TLS (`.certs`/env/`HTTPS=0`) i budowa redirectu HTTP→HTTPS.
- `scripts/tests/mime.test.mjs` — `Content-Type` dla `.mjs`/`.wasm` i nagłówki COOP/COEP z `server.js`.
- `scripts/tests/eval.test.mjs` — integralność zbioru eval (150–250 zdań) i 100% reguł.
- `npm run eval` — harness eval (reguły offline; `--model` opcjonalnie przez transformers.js w Node); `npm run eval -- --model --limit 20`. Wyniki: trafność intencji, parametrów, dokładne trafienia, średni czas ms, lista błędów i `scripts/eval/failures.jsonl`. Flagi: `--add "zdanie" --expect '{...}'`, `--promote-failures <plik>`, `--json`.
- `npm test`, `npm run smoke` (headless Chrome: start PWA, `crossOriginIsolated=true`, komendy, AI, brak błędów konsoli/404).

## 8. Ograniczenia

- Qwen3-0.6B jest mały: sporadycznie może pomylić landmark lub zwrócić niepełny JSON — dlatego
  walidacja + retry + deterministyczne wykonanie i fallback regułowy są obowiązkowe.
- Pierwsze pobranie to ~543–589 MB na WebGPU/WASM (lub ~877 MB przy WebGPU `q4` bez `shader-f16`) i wymaga internetu; potem offline (Cache API).
- WASM bez WebGPU jest wyraźnie wolniejszy (kilka–kilkanaście sekund na zapytanie).
- Rozwiązywanie kolizji jest AABB (jak DRC), nie dokładne dla brył obróconych o kąty inne niż 90°.
- `move_to` stawia mebel na podłodze (Y=0); szafki wiszące trzeba dosunąć ręcznie.
- Na WASM (bez WebGPU) czasy zależą od wątków/CPU; cel < 20 s jest wspierany przez COOP/COEP + wątki, kompaktowy prompt, krótszą historię i stop po JSON, ale na słabym CPU może być wolniej. WebGPU (q4f16/q4) jest znacznie szybsze.

## 9. HTTPS dla LAN (WebGPU, service worker, cache modelu)

- `node server.js` domyślnie działa po HTTP (localhost). Gdy istnieją `.certs/key.pem` + `.certs/cert.pem` (lub `HTTPS_KEY`/`HTTPS_CERT`), serwer startuje po **HTTPS na 3000**, a HTTP na **3001** odpowiada `301` na `https://<host>:3000` (z zachowaniem ścieżki i query). `HTTPS=0` wymusza HTTP (testy).
- `npm run cert` generuje certy dla `localhost`, `127.0.0.1` i wykrytych LAN IPv4: używa `mkcert` z `MKCERT_PATH` lub PATH, a w razie braku pobiera release GitHub amd64 do `.tools/` (lub `STOLARZ_TOOLS_DIR`), uruchamia `mkcert -install` (jeśli brak uprawnień → instrukcja ręczna) i zapisuje `.certs/cert.pem` + `.certs/key.pem`; fallback: `openssl` (self-signed). `.certs/` jest w `.gitignore`.
- Zaufanie: na komputerze, gdzie wykonano `mkcert -install`, HTTPS działa bez ostrzeżeń. Na telefonie/innej maszynie trzeba zainstalować root CA z `mkcert -CAROOT` (`rootCA.pem`) jako certyfikat zaufany (lub zaakceptować ostrzeżenie przy self-signed). HTTPS jest potrzebne, żeby przeglądarka miała secure context (WebGPU, service worker, Cache API modelu).

## 10. Eval harness (`npm run eval`)

- `scripts/eval/commands.jsonl` — ok. 210 polskich zdań (reguły + 17 przypadków model-only): jednostki, zaimki, pytania Q&A, „nie ten róg”, powitania, półki, dodawanie z pozycją, otwieranie drzwi, otwory, szafa/szafka.
- `scripts/eval-ai.mjs`: tryb reguł (offline, ~0.1 ms/zdanie) i opcjonalny `--model` (transformers.js w Node, Qwen3-0.6B q8 WASM); raport trafności intencji/parametrów/dokładnych trafień i średniego czasu; nieudane zapisuje do `scripts/eval/failures.jsonl` (gitignore).
- Pętla doskonalenia: `--add "zdanie" --expect '{"intent":...}'` dopisuje case do zbioru; `--promote-failures <plik>` dopisuje wpisy z polem `expect`; UI (podgląd) zapisuje nieudane do `localStorage` i eksportuje JSONL.
- Aktualny wynik reguł: **100% intencji, 100% parametrów, 193/193 dokładnych trafień** (17 model-only pominiętych).
- Model nie jest trenowany/fine-tunowany w tym zadaniu — kontrakt jest promptowy; ewentualny fine-tuning
  (mały adapter LoRA) to przyszły krok.
