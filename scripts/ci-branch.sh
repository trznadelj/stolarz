#!/bin/bash
# S274/S492: uruchamia testy na wskazanym branchu z bare repo ~/stolarz.git (wywolane z hooka po pushu).
# Po sukcesie (task=test, branch=ci) aktualizuje staging na LAN (~/stolarz-staging/repo).
# S492: timeout testow (CI_TIMEOUT, domyslnie 1800 s), cache bazowy (npm cache + node_modules wg hash package-lock),
#       summary JSON (=== CI SUMMARY) i mocniejszy baseline (=== CI BASELINE; ratchet fail/tests/skipped).
unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE GIT_PREFIX GIT_OBJECT_DIRECTORY GIT_ALTERNATE_OBJECT_DIRECTORIES GIT_COMMON_DIR
BRANCH="${1:-ci}"
LOG=~/stolarz-ci/last-ci.log
WORK=~/stolarz-ci/work
TASK="${CI_TASK:-test}"
CACHE_DIR=~/stolarz-ci/npm-cache
TIMEOUT="${CI_TIMEOUT:-1800}"
UPDATE_BASELINE="${CI_BASELINE_UPDATE:-0}"
set -e
mkdir -p "$CACHE_DIR"
# Sprzatanie: testy w kontenerze pisza do work/data jako root - usun przez kontener (docker ma roota).
if [ -d "$WORK" ]; then
  docker run --rm --entrypoint sh -v "$HOME/stolarz-ci:/ci" stolarz-ci:latest -c 'rm -rf /ci/work' >/dev/null 2>&1 || true
  rm -rf "$WORK" 2>/dev/null || true
fi
mkdir -p "$WORK"
git clone -q --branch "$BRANCH" --single-branch ~/stolarz.git "$WORK"
cd "$WORK"
COMMIT=$(git rev-parse --short HEAD)
echo "=== CI $(date -Is) branch=$BRANCH task=$TASK commit=$COMMIT timeout=${TIMEOUT}s" > "$LOG"
LOCK_HASH=$(sha256sum package-lock.json | awk '{print $1}')
EXIT=0
# S492: npm cache w ~/stolarz-ci/npm-cache (szybszy npm ci) + reuse node_modules gdy package-lock bez zmian.
docker run --rm --device /dev/dri:/dev/dri \
  -v "$WORK":/app -v ~/stolarz-ci/node_modules:/app/node_modules -v "$CACHE_DIR":/root/.npm \
  -e BROWSER_PATH=/usr/bin/chromium -e SMOKE_TIMEOUT=300000 -e npm_config_cache=/root/.npm \
  -e CI_TIMEOUT="$TIMEOUT" -e CI_TASK="$TASK" -e LOCK_HASH="$LOCK_HASH" \
  -w /app stolarz-ci:latest bash -lc '
set -e
if [ -f node_modules/.ci-lock-hash ] && [ "$(cat node_modules/.ci-lock-hash 2>/dev/null)" = "$LOCK_HASH" ]; then
  echo "[ci] node_modules cache hit (lock=$LOCK_HASH)"
else
  echo "[ci] npm ci (cache miss, lock=$LOCK_HASH)"
  npm ci --prefer-offline --no-audit --no-fund --silent
  printf "%s\\n" "$LOCK_HASH" > node_modules/.ci-lock-hash
fi
timeout -k 15 "$CI_TIMEOUT" npm run "$CI_TASK"
' >> "$LOG" 2>&1 || EXIT=$?
echo "=== CI EXIT=$EXIT $(date -Is)" >> "$LOG"
# S492: summary + baseline (mocniejszy baseline: fail / tests / skipped vs baseline taska)
TESTS=$(grep -aE '^ℹ tests [0-9]+' "$LOG" | tail -1 | awk '{print $3}' || true)
PASS=$(grep -aE '^ℹ pass [0-9]+' "$LOG" | tail -1 | awk '{print $3}' || true)
FAIL=$(grep -aE '^ℹ fail [0-9]+' "$LOG" | tail -1 | awk '{print $3}' || true)
SKIPPED=$(grep -aE '^ℹ skipped [0-9]+' "$LOG" | tail -1 | awk '{print $3}' || true)
DUR=$(grep -aE '^ℹ duration_ms [0-9.]+' "$LOG" | tail -1 | awk '{print $3}' || true)
SUM=$(printf '{"task":"%s","commit":"%s","tests":%s,"pass":%s,"fail":%s,"skipped":%s,"durationMs":%s}' "$TASK" "$COMMIT" "${TESTS:-0}" "${PASS:-0}" "${FAIL:-0}" "${SKIPPED:-0}" "${DUR:-0}")
echo "=== CI SUMMARY $SUM" >> "$LOG"
SLUG=$(printf '%s' "$TASK" | tr ':/@.' '____')
BASELINE=~/stolarz-ci/baseline-${SLUG}.json
if [ "$UPDATE_BASELINE" = "1" ] || { [ "$TASK" = "test" ] && [ "$BRANCH" = "ci" ]; }; then
  printf '%s\n' "$SUM" > "$BASELINE"
  echo "=== CI BASELINE updated ($(basename "$BASELINE"))" >> "$LOG"
elif [ -f "$BASELINE" ]; then
  python3 - "$BASELINE" "$SUM" >> "$LOG" 2>&1 <<'PY' || true
import json,sys
base=json.load(open(sys.argv[1])); cur=json.loads(sys.argv[2])
reasons=[]
if cur.get('fail',0)>base.get('fail',0): reasons.append('fail %d>%d'%(cur['fail'],base['fail']))
if base.get('tests',0) and cur.get('tests',0)<base['tests']-5: reasons.append('tests %d<%d'%(cur['tests'],base['tests']))
if cur.get('skipped',0)>base.get('skipped',0)+3: reasons.append('skipped %d>%d'%(cur['skipped'],base['skipped']))
print('=== CI BASELINE '+('FAIL '+'; '.join(reasons) if reasons else 'ok'))
PY
  if grep -aq '^=== CI BASELINE FAIL' "$LOG"; then
    if [ "$EXIT" = "0" ]; then EXIT=3; fi
  elif ! grep -aq '^=== CI BASELINE ' "$LOG"; then
    echo "=== CI BASELINE no-baseline" >> "$LOG"
  fi
else
  echo "=== CI BASELINE no-baseline (uzyj remote-run --update-baseline)" >> "$LOG"
fi
if [ "$EXIT" = "0" ] && [ "$TASK" = "test" ] && [ "$BRANCH" = "ci" ]; then
  cd ~/stolarz-staging/repo
  git fetch -q ~/stolarz.git "$BRANCH"
  git reset -q --hard FETCH_HEAD
  echo "=== STAGING $(git rev-parse --short HEAD) $(date -Is)" >> "$LOG"
fi
exit $EXIT
