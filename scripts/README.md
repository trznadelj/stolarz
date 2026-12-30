# scripts/ — przydatne skrypty

## Zdalnie (serwer domowy 192.168.0.1, kontener `stolarz-ci`)

Wymaga: remote `server` w git (bare `~/stolarz.git`) i klucza SSH (`STOLARZ_SERVER_KEY`, domyslnie `.openclaw/keys/server_key`).

- `node scripts/remote-run.mjs <task> [--branch ci] [--tail N] [--timeout S] [--update-baseline]` — generyczny runner: pushuje **HEAD** do `refs/heads/ci-work` (albo `ci`), uruchamia `npm run <task>` w kontenerze `stolarz-ci:latest` (chromium + /dev/dri) i pokazuje koniec logu + `summary`/`baseline`. Kod wyjscia = CI EXIT (albo 1 przy `BASELINE FAIL`, 124 przy timeout). `--timeout`/`STOLARZ_CI_TIMEOUT` (domyślnie 1800 s) ogranicza testy w kontenerze i SSH; `--update-baseline` zapisuje nowy baseline taska.
  - `npm run remote-run -- test:browser` — testy przegladarkowe na serwerze (lokalnie `npm run test:browser`).
  - `npm run remote-run -- icons:rooms` — render ikon pomieszczen na serwerze (lokalnie `npm run icons:rooms`).
  - `npm run remote-run -- test` — to samo co `npm run remote-test`, ale bez hooka (ref `ci-work`).
- `node scripts/remote-test.mjs [task]` — starszy wariant (push na `ci`, task domyslnie `test`; przy `test` aktualizuje staging na LAN).
- `node scripts/remote-encode.mjs <in> <out> [crf] [preset]` — ffmpeg lokalnie albo w `stolarz-ci:ffmpeg` (auto wg CPU).

**Baseline CI (S497):** `baseline-<task>.json` jest per task (`test`, `test:batch`) w `~/stolarz-ci/`; bieg porównuje `fail` (wzrost = FAIL), `tests` (spadek >5 = FAIL) i `skipped` (wzrost >3 = FAIL). `--update-baseline` używaj świadomie po zmianie liczby/zbioru testów: dodanie lub usunięcie pakietu testów, zmiana `SKIP_BATCH`/`SKIP_FAST`, nowy suite na main, albo po zaakceptowaniu znanych failów (np. `node scripts/remote-run.mjs test:batch --update-baseline`). Nie aktualizuj baseline, żeby ukryć nowe błędy — najpierw je napraw; po aktualizacji następny bieg powinien dać `=== CI BASELINE ok`.

Uwaga (S492): `ci-branch.sh` (kopia w repo `scripts/ci-branch.sh`, na serwerze `~/stolarz-ci/ci-branch.sh`) robi `git clone` do `~/stolarz-ci/work`, montuje npm cache `~/stolarz-ci/npm-cache` i `~/stolarz-ci/node_modules`; gdy hash `package-lock.json` jest ten sam co w `node_modules/.ci-lock-hash`, pomija `npm ci` (cache bazowy). Testy mają `timeout -k 15 $CI_TIMEOUT`; log dostaje `=== CI SUMMARY {json}` i `=== CI BASELINE ok|FAIL|updated|no-baseline` (baseline per task w `~/stolarz-ci/baseline-<task>.json`; ratchet: fail/tests/skipped). Wskazowka: `test:browser` i `icons:rooms` musza byc w `package.json` w commitcie (pushowany jest HEAD, nie working tree).

## Monitor zasobow

- `node scripts/res-monitor.mjs [--json] [--no-ssh]` — lokalnie (RAM, CPU, top 5 node/chrome) + serwer (uptime/load, free -m, nproc, CPU z /proc/stat). Wpis do `.openclaw/tmp/res-monitor.log`.

## Testy

- `node scripts/run-tests.mjs --fast` (`npm test`) — lekkie testy; `--batch` — wszystkie pliki (bez `SKIP_BATCH`: `vr-frame`/`eval`/`https`/`mime`), `--batch --full` — także z `SKIP_BATCH`/`@browser`; `--browser` (`npm run test:browser`) — tylko pliki z markerem `// @browser`; `--list` — podglad listy.
- `node scripts/run-tests.mjs --update` (alias `--update-goldens`) — nadpisuje goldeny (`scripts/tests/goldens/`, helper `scripts/tests/goldens.mjs`: `assertGolden(name, actual)`); bez flagi test porównuje i pokazuje pierwszą różnicę. Dodatkowo: `--test-timeout` per test (`STOLARZ_TEST_CASE_TIMEOUT_MS`, 5 min) i limit biegu (`STOLARZ_TEST_TIMEOUT_MS`, 30 min, kod 124).
- `--changed` (S466, S546) — tylko testy powiązane z `git diff main...HEAD` (graf importów + helpery kitchen-src/app-src/interaction-src; fallback: pełny batch). S546: zmiany tylko w `docs/`, `*.md`/`*.txt`, obrazach itp. są ignorowane (brak testów → komunikat i exit 0, bez pełnego batcha).
- `--only <wzorce>` (S546) — filtr plików testów: substring po przecinku (`--only s524,s540`) albo wzorzec `/regex/` (domyślnie flaga `i`); szuka we **wszystkich** testach (także `SKIP_FAST`/`SKIP_BATCH`/`@browser`), działa z każdym trybem (`--fast/--batch/--changed`) i z `--list`; brak trafień w biegu → exit 1. Do szybkiej pętli dev: `npm test -- --only s524` albo `node scripts/run-tests.mjs --only /kitchen/`.
- `--concurrency N` / env `STOLARZ_TEST_CONCURRENCY` (S546) — równoległość `node --test` (domyślnie 4, clamp 1–32); `--only` jednego ciężkiego pliku nie przyspieszy, ale `--batch`/`--fast` na maszynie z większą liczbą rdzeni tak (patrz `stolarz-s546-petla-dev.md`).
- `node scripts/capture-views.mjs --out <dir> [--batch N --batch-size K | --slugs a,b,c | --all] [--concurrency 2] [--timeout 90] [--resume]` (S507) — zrzuty 4 ujęć (4 narożniki: obroty 0/90/180/270 wokół sceny) dla przykładów `?demo=<slug>` na staging (headless Chrome/CDP, tryb Szybki `setFastRender(true)`, 960×540, DPR 1, UI ukryte): `<out>/<slug>-<1..4>.png`, `_log.json` i generowany `index.md`. Kolejność slugów = priorytet: pokoje → kuchnie ref-01..10 → WOW/U/szałwiowa/parter/reszta. `--concurrency 2` bezpieczne (3+ na ciężkich kuchniach = crash karty `Target closed`); `--resume` pomija gotowe komplety.

## Mostek AI mebel → subagent OpenClaw (S515, testowo)

`node scripts/ai-proxy.mjs --port 3100 --session dev3d [--aliases scripts/ai-proxy-aliases.json] [--timeout 120]` — lokalny serwer HTTP (node, bez zaleznosci) udajacy OpenAI `chat/completions`:
- `POST /v1/chat/completions` — przyjmuje `{model, messages, ...}`, wyciaga **ostatnia wiadomosc usera** i forwarduje do sesji subagenta OpenClaw przez CLI: `openclaw agent --session-key <key> --message-file <tmp> --json --timeout <N>`; zwraca `{choices:[{message:{role:'assistant', content}}], model, _proxy:{ms}}`.
- `GET /v1/models` (lista `openclaw`), `GET /health` (`{ok, dry, session}`). CORS: `Access-Control-Allow-Origin: *`, obsluga `OPTIONS`.
- `--session` = pelny session key (`agent:main:subagent:<uuid>`) albo alias z pliku `--aliases` (JSON: `{"dev3d":"agent:main:subagent:<uuid>"}`). `--dry` = echo `[dry] <ostatnia wiadomosc>` bez OpenClaw (test). `--cli` / env `OPENCLAW_CLI` = sciezka do CLI (domyslnie `C:\Users\T8-N6\.openclaw\tmp\agent-cli\openclaw.cmd`, potem `openclaw` z PATH).
- Test: `node --test scripts/tests/s515-ai-proxy.test.mjs` (dry: chat/completions, CORS/OPTIONS, 400 bez usera, /v1/models).

**Jak ustawic w Stolarzu (testowo, nieprodukcyjnie):** w panelu „Projektant AI” / ustawieniach AI (pola `api-base`, `api-model`, `api-key` — `public/js/ai-settings-ui.js`):
- **Base URL:** `http://localhost:3100/v1` (opcjonalnie z `/chat/completions` — `chatCompletionsUrl` nie dokleja drugi raz)
- **Model:** dowolny (np. `openclaw`) — proxy ignoruje model
- **Klucz API:** dowolny (np. `test`), byle nie pusty (UI wymaga klucza)

**Ostrzezenia:** to mostek testowy (dev/LAN) — subagent widzi prompt jako zwykla wiadomosc w swojej sesji i moze wykonac dowolne narzedzia; nie wystawiaj poza localhost i nie uzywaj produkcyjnie. Strona Stolarza po `http://192.168.0.1:8090` zadziala (mixed content nie dotyczy http→http), ale na `https://192.168.0.1:8443` przegladarka zablokuje żądania do `http://localhost:3100` (mixed content); do HTTPS trzeba by proxy za HTTPS albo podpiac pod ten sam origin.
## Perf gate — monitorowanie „zasożerności” per commit (S525)

`node scripts/perf-gate.mjs [--scenes /,kuchnia-ref-01] [--base URL] [--threshold 15] [--warn-only] [--fps-strict] [--timeout 180]` — uruchamia `scripts/perf-probe.mjs` (S500) na staging (192.168.0.1:8090) dla wybranych scen i:
- **zapisuje historię:** `~/.openclaw/workspace/stolarz-perf-history.json` (wpis per commit sha: `scenes[slug] = { readyMs (gotowa scena), dcl, fps, calls (draw calls), tris, transferKB, elements }`, plus `timestamp`, `base`, `sw`) i **dopisuje wiersz** do `~/.openclaw/workspace/stolarz-perf-history.md` (tabela: Data | Commit | Scena | Gotowa (ms) | DCL (ms) | FPS | Draw calls | Tris | Transfer (KB) | Status).
- **porównuje z poprzednim wpisem** (poprzedni inny commit, ktory ma te scenę) i flaguje **REGRESJĘ**, gdy metryka pogorszyła się **>15%** *i* przekroczyła próg szumu: `readyMs` ≥ 500 ms, `dcl` ≥ 300 ms, `calls` ≥ 5, `tris` ≥ 500, `transferKB` ≥ 50 KB. **FPS** (flaky) daje tylko `WARN FPS -X%`; wywala dopiero z `--fps-strict`. Progi metryk: `METRICS` w skrypcie, próg %: `--threshold` (dom. 15).
- **kody wyjścia:** `0` OK (także z warningami FPS), `1` REGRESJA (chyba że `--warn-only`), `2` błąd pomiaru/usage (np. timeout sceny).
- **sceny:** `/` (pusty pokój, ~10 s), `kuchnia-ref-01` (~80 s), `kuchnia-wow` (~60 s), `mieszkanie` (~160 s — najcięższe; włączaj świadomie, np. `--scenes /,kuchnia-ref-01,mieszkanie --timeout 300`). Domyślnie: `/` + `kuchnia-ref-01`.
- **po każdym deployu na staging** (na stacji roboczej, nie w kontenerze): `node scripts/perf-gate.mjs` → jeśli `REGRESJA`, sprawdź w `stolarz-perf-history.md` ktory commit/delta; porównaj z commitami z `git log` między wpisami. Na serwerze/CI bez Chrome headless nie odpalaj — gate jest lokalny (staging LAN).
- **Jak czytać historię:** `stolarz-perf-history.json` = źródło (do wykresów/diffów, `entries[]` rośnie w czasie); `stolarz-perf-history.md` = kronika (każdy bieg dopisuje wiersze; przy powtórce tego samego commita JSON jest aktualizowany, a w MD dochodzi nowy wiersz). Szum: FPS jest niemiarodajny (headless/GPU), patrz na `Gotowa (ms)`, `Draw calls`, `Tris`, `Transfer`.
- **Test:** `node --test scripts/tests/s525-perf-gate.test.mjs` (normalizacja probe, progi szumu, FPS-flaky/`--fps-strict`, brak prev, historia per commit, wiersz MD).
 5d84417 (feat(S525): perf-gate.mjs — perf gate na staging przez perf-probe (sceny /,kuchnia-ref-01,kuchnia-wow,mieszkanie), historia per commit (workspace/stolarz-perf-history.json + .md), regresja >15% z progiem szumu (gotowa scena/DCL/draw calls/tris/transfer; FPS flaky=warning, --fps-strict), exit 1 / --warn-only; README scripts + deploy/staging; test s525 (AI-assisted))
