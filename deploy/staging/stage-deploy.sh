#!/bin/bash
# Wgranie public/ na staging (uruchamiane na serwerze 192.168.0.1, kopia robocza w /home/stolarz/).
# Zrodlo: /home/stolarz/public-head.tar.gz (public/ z main) — patrz deploy/staging/README.md.
set -e
cd /home/stolarz/stolarz-staging/repo
rm -rf public.new public.old
mkdir -p public.new
tar -xzf /home/stolarz/public-head.tar.gz -C public.new --strip-components=1
mv public public.old
mv public.new public
rm -rf public.old
cd /home/stolarz/stolarz-staging
docker compose restart web
sleep 3
curl -s http://127.0.0.1:8090/sw.js | grep -m1 'const CACHE'
curl -s -o /dev/null -w 'index:%{http_code}\n' http://127.0.0.1:8090/
# S504: gzip musi byc aktywny (inaczej staging oddaje 6 MB JS zamiast ~1.8 MB).
ce=$(curl -s -o /dev/null -D - -H 'Accept-Encoding: gzip' http://127.0.0.1:8090/app.js | tr -d '\r' | awk -F': ' 'tolower($1)=="content-encoding"{print $2}')
if [ "$ce" != "gzip" ]; then echo "GZIP FAIL: /app.js Content-Encoding='$ce'"; exit 1; fi
echo "gzip: ok"
