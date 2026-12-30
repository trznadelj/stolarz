#!/bin/bash
# Weryfikacja stagingu (serwer 192.168.0.1). S504: sprawdza tez Content-Encoding: gzip.
cd /home/stolarz/stolarz-staging/repo/public || exit 1
for f in js/nav-back.js js/tv-mode.js js/feedback.js sw.js; do printf '%s ' "$f"; curl -s -o /dev/null -w '%{http_code}\n' "http://127.0.0.1:8090/$f"; done
for f in index.html app.js style.css manifest.json; do
  printf '%s ' "$f"
  curl -s -o /dev/null -D - -H 'Accept-Encoding: gzip' "http://127.0.0.1:8090/$f" | tr -d '\r' | awk -F': ' 'NR==1{printf "%s ", $2} tolower($1)=="content-encoding"{printf "gzip=%s ", $2} END{print ""}'
done
grep -o '"display"[^,]*' manifest.json | head -3
echo "health: $(curl -s http://127.0.0.1:8090/api/health)"
