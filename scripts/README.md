# scripts/ — przydatne skrypty

## Zdalnie (serwer domowy 192.168.0.1, kontener `stolarz-ci`)

Wymaga: remote `server` w git (bare `~/stolarz.git`) i klucza SSH (`STOLARZ_SERVER_KEY`, domyslnie `.openclaw/keys/server_key`).

- `node scripts/remote-run.mjs <task> [--branch ci] [--tail N]` — generyczny runner: pushuje **HEAD** do `refs/heads/ci-work` (albo `ci`), uruchamia `npm run <task>` w kontenerze `stolarz-ci:latest` (chromium + /dev/dri) i pokazuje koniec logu. Kod wyjscia = CI EXIT.
  - `npm run remote-run -- test:browser` — testy przegladarkowe na serwerze (lokalnie `npm run test:browser`).
  - `npm run remote-run -- icons:rooms` — render ikon pomieszczen na serwerze (lokalnie `npm run icons:rooms`).
  - `npm run remote-run -- test` — to samo co `npm run remote-test`, ale bez hooka (ref `ci-work`).
- `node scripts/remote-test.mjs [task]` — starszy wariant (push na `ci`, task domyslnie `test`; przy `test` aktualizuje staging na LAN).
- `node scripts/remote-encode.mjs <in> <out> [crf] [preset]` — ffmpeg lokalnie albo w `stolarz-ci:ffmpeg` (auto wg CPU).

Uwaga: `ci-branch.sh` robi `git clone` + `npm ci` w kontenerze, wiec kazde uruchomienie trwa kilkadziesiat sekund. Wskazowka: `test:browser` i `icons:rooms` musza byc w `package.json` w commitcie (pushowany jest HEAD, nie working tree).

## Monitor zasobow

- `node scripts/res-monitor.mjs [--json] [--no-ssh]` — lokalnie (RAM, CPU, top 5 node/chrome) + serwer (uptime/load, free -m, nproc, CPU z /proc/stat). Wpis do `.openclaw/tmp/res-monitor.log`.

## Testy

- `node scripts/run-tests.mjs --fast` (`npm test`) — lekkie testy; `--batch` — wszystkie pliki; `--browser` (`npm run test:browser`) — tylko pliki z markerem `// @browser`; `--list` — podglad listy.
