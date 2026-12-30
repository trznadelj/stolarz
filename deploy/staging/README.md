# Staging (192.168.0.1:8090 / https://192.168.0.1:8443)

Staging to kontener `stolarz-staging-web` (`nginx:alpine`) + `stolarz-staging-api` (`node:24-alpine`), zdefiniowane w `/home/stolarz/stolarz-staging/docker-compose.yml` na serwerze. `public` z main jest montowane do `/usr/share/nginx/html`, a niniejszy `nginx/default.conf` do `/etc/nginx/conf.d/default.conf`.

## Gzip (S504)
Staging nie ma buildu — strona ładuje ~247 modułów ES osobno (~6 MB JS). Bez kompresji to ~6 MB na każde wejście; z gzip ~1,8 MB (~72% mniej, `encoded != decoded`).
Konfiguracja: `deploy/staging/nginx/default.conf` — w obu blokach `server` (80 i 443):

```nginx
gzip on;
gzip_vary on;
gzip_proxied any;
gzip_comp_level 5;
gzip_min_length 256;
gzip_types text/css text/plain text/javascript application/javascript application/json application/manifest+json image/svg+xml;
```

`text/html` jest kompresowane zawsze przy `gzip on` (nie dopisuj do `gzip_types` — nginx ostrzega o duplikacie).

## Wdrożenie zmiany konfiguracji nginx
```bash
ssh stolarz@192.168.0.1
cd ~/stolarz-staging/nginx
cp default.conf default.conf.bak-$(date +%Y%m%d-%H%M%S)
# skopiuj deploy/staging/nginx/default.conf -> ~/stolarz-staging/nginx/default.conf
docker exec stolarz-staging-web nginx -t && docker exec stolarz-staging-web nginx -s reload
# gdy nginx -t zawiedzie: przywróć backup i reload
```
Uwaga: `nginx -t` uruchamiaj w działającym kontenerze (host `api` jest rozwiązywany tylko w sieci compose).

## Weryfikacja
```bash
bash ~/stage-verify.sh
curl -s -o /dev/null -D - -H 'Accept-Encoding: gzip' http://192.168.0.1:8090/app.js | grep -i -E 'HTTP/|content-encoding|vary'
```
`/js/app.js` nie istnieje (SPA fallback zwraca `index.html` jako `text/html`); realny bundle to `/app.js` i moduły `/js/*.js`.

## Wgranie nowego public
`bash ~/stage-deploy.sh` (rozpakowuje `~/public-head.tar.gz` do `~/stolarz-staging/repo/public`, restartuje `web`, sprawdza `sw.js` i gzip).

## Po deployu: perf gate (S525)
Po każdym deployu na staging odpal na stacji roboczej:
```bash
node scripts/perf-gate.mjs
```
Mierzy `scripts/perf-probe.mjs` (S500) dla `/` i `?demo=kuchnia-ref-01`, dopisuje wpis do historii (`~/.openclaw/workspace/stolarz-perf-history.json` + `.md`) i zwraca exit 1 przy regresji >15% (czas gotowej sceny, DCL, draw calls, tris, transfer; FPS tylko warning). Szczegóły i opcje (`--scenes`, `--warn-only`, `--threshold`) — w `scripts/README.md` (sekcja „Perf gate”).
