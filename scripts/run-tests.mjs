#!/usr/bin/env node
// S201: Auto-discovery testów Node — nowy test to po prostu plik scripts/tests/*.test.mjs.
// Nie trzeba dopisywać go ręcznie do package.json.
//
// Użycie:
//   node scripts/run-tests.mjs --fast     # lekkie testy (czysta logika) — npm test
//   node scripts/run-tests.mjs --batch    # wszystkie pliki testów — npm run test:batch
//   node scripts/run-tests.mjs --changed  # S466: tylko testy związane ze zmianami git diff main...HEAD
//   node scripts/run-tests.mjs --list     # wypisz pliki, które zostałyby uruchomione
//   node scripts/run-tests.mjs --update   # S492: nadpisz goldeny (STOLARZ_UPDATE_GOLDENS=1 dla testów; patrz scripts/tests/goldens.mjs)
//   node scripts/run-tests.mjs --batch --full  # S492: batch także z SKIP_BATCH (kruche/browser/serwerowe)
//   node scripts/run-tests.mjs --only s524,s540 # S546: filtruj pliki testow po wzorcu (substring, bez wzgledu na wielkosc liter; szuka we WSZYSTKICH testach, tez SKIP_*/@browser)
//   node scripts/run-tests.mjs --only /kitchen/ # S546: wzorzec regex miedzy /.../ (domyslnie flaga i)
//   node scripts/run-tests.mjs --batch --concurrency 8 # S546: rownoleglosc node --test (domyslnie 4; env STOLARZ_TEST_CONCURRENCY)
//   node scripts/run-tests.mjs --batch --shards 4     # S644: sharding plikow testow na 4 rownolegle procesy (env STOLARZ_TEST_SHARDS)
//
// Test wymagający przeglądarki (Chrome/puppeteer) oznacz w pierwszych linijkach komentarzem
//   // @browser
// a zostanie automatycznie pominięty w trybie --fast.
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawn, spawnSync, execFileSync } from 'node:child_process';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const TESTS_DIR = path.join(HERE, 'tests');

// Pliki wymagające Chrome/three.js/serwera/sieci lub zbyt wolne do trybu fast.
// Nowe testy NIE trafiają tutaj — są automatycznie wliczane do fast, chyba że mają znacznik @browser.
export const SKIP_FAST = Object.freeze([
  // przeglądarka / headless Chrome
  'vr-frame.test.mjs',
  // three.js / render / modele / serwer / sieć
  'ctx-menu.test.mjs', 'decorations.test.mjs', 'drag-height.test.mjs', 'drag-perf.test.mjs',
  'drc.test.mjs', 'eval.test.mjs', 'fitting-skus.test.mjs', 'geometry-sofa.test.mjs',
  'gltf-export.test.mjs', 'gltf.test.mjs', 'https.test.mjs', 'kitchen-undo.test.mjs',
  'lamp-brightness.test.mjs', 'lift-pose.test.mjs', 'llm-browser.test.mjs', 'mime.test.mjs',
  'module-library.test.mjs', 'obj-export.test.mjs', 'openings.test.mjs', 'pbr-textures.test.mjs',
  'render.test.mjs', 'rooms.test.mjs', 's118-kitchen.test.mjs', 's122-wall-hang-drc.test.mjs',
  's126-cutouts-drawing.test.mjs', 's129-sink-cutout.test.mjs', 's130-kitchen-fast.test.mjs',
  's131-fridge.test.mjs', 's132-install.test.mjs', 's133-catalog.test.mjs',
  's134-handles-catalog.test.mjs', 's139-kitchen-tall-skip.test.mjs', 's140-tall-oven.test.mjs',
  's141-hood-pipes.test.mjs', 's142-kitchen-mobile-preview.test.mjs', 'share-manifest.test.mjs',
  'sinks.test.mjs', 'user-library.test.mjs'
]);

// S492: kruche testy poza batchem (nadal w repo; uruchomisz je przez --batch --full albo --browser).
// Powody: headless Chrome/fake WebXR, spawn serwera/TLS/localhost portów, długi subprocess eval.
export const SKIP_BATCH = Object.freeze([
  'vr-frame.test.mjs',
  'eval.test.mjs',
  'https.test.mjs',
  'mime.test.mjs'
]);

// --browser: tylko pliki z markerem @browser (npm run test:browser).
export const BROWSER_MARK = '@browser';

export function hasBrowserMark(filePath) {
  try {
    const head = readFileSync(filePath, 'utf8').split(/\r?\n/).slice(0, 25).join('\n');
    return head.indexOf(BROWSER_MARK) >= 0;
  } catch (e) { return false; }
}

export function discoverTests(opts) {
  const o = opts || {};
  const dir = o.dir || TESTS_DIR;
  const mode = o.mode === 'batch' ? 'batch' : (o.mode === 'browser' ? 'browser' : 'fast');
  const only = compileOnlyPatterns(o.only);
  if (only.length) {
    // S546: --only przeszukuje WSZYSTKIE pliki testow (takze SKIP_FAST/SKIP_BATCH/@browser) — szybkie iterowanie.
    return readdirSync(dir).filter((f) => f.endsWith('.test.mjs')).sort().filter((f) => matchesOnly(f, only)).map((f) => path.join(dir, f));
  }
  const skip = new Set(SKIP_FAST);
  const skipBatch = new Set(SKIP_BATCH);
  const files = readdirSync(dir)
    .filter((f) => f.endsWith('.test.mjs'))
    .sort()
    .filter((f) => {
      const full = path.join(dir, f);
      if (mode === 'browser') return hasBrowserMark(full);
      if (hasBrowserMark(full)) return mode === 'batch' && !!o.includeSkipped;
      if (mode === 'fast' && skip.has(f)) return false;
      if (mode === 'batch' && !o.includeSkipped && skipBatch.has(f)) return false;
      return true;
    });
  return files.map((f) => path.join(dir, f));
}

// ---------- S492: flagi CLI / timeouty / goldeny ----------

export function parseCliArgs(argv) {
  const a = (argv || []).slice();
  const has = (x) => a.indexOf(x) >= 0;
  // S546: --only <wzorce po przecinku> / --only=<...> (mozna powtarzac), --concurrency N / --concurrency=N
  const only = [];
  let concurrency = null;
  let shards = null;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    if (x === '--only') { const v = a[++i]; if (v && !v.startsWith('--')) only.push(v); }
    else if (x.startsWith('--only=')) only.push(x.slice(7));
    else if (x === '--concurrency') { const v = Number(a[++i]); if (Number.isFinite(v) && v > 0) concurrency = Math.round(v); }
    else if (x.startsWith('--concurrency=')) { const v = Number(x.slice(14)); if (Number.isFinite(v) && v > 0) concurrency = Math.round(v); }
    else if (x === '--shards') { const v = Number(a[++i]); if (Number.isFinite(v) && v > 0) shards = Math.min(16, Math.max(1, Math.round(v))); }
    else if (x.startsWith('--shards=')) { const v = Number(x.slice(9)); if (Number.isFinite(v) && v > 0) shards = Math.min(16, Math.max(1, Math.round(v))); }
  }
  const changed = has('--changed');
  const mode = changed ? 'changed' : (has('--batch') ? 'batch' : (has('--browser') ? 'browser' : 'fast'));
  return {
    mode,
    changed,
    list: has('--list'),
    update: has('--update') || has('--update-goldens'),
    includeSkipped: has('--full') || has('--include-skipped'),
    only,
    concurrency,
    shards,
    help: has('--help') || has('-h')
  };
}

// S546: wzorce --only — substring (case-insensitive) albo /regex/flags (domyslnie flaga i).
export function compileOnlyPatterns(list) {
  const out = [];
  for (const raw of (list || [])) {
    for (const part of String(raw).split(',')) {
      const t = part.trim();
      if (!t) continue;
      const m = t.match(/^\/(.+)\/([a-z]*)$/i);
      if (m) { try { out.push(new RegExp(m[1], m[2] || 'i')); continue; } catch (e) {} }
      out.push(t.toLowerCase());
    }
  }
  return out;
}
export function matchesOnly(filePath, patterns) {
  if (!patterns || !patterns.length) return true;
  const posix = String(filePath || '').replace(/\\/g, '/');
  const low = posix.toLowerCase();
  const base = path.basename(low);
  for (const p of patterns) {
    if (p instanceof RegExp) { if (p.test(posix) || p.test(base)) return true; }
    else if (low.includes(p) || base.includes(p)) return true;
  }
  return false;
}

// Zwraca kopię env z STOLARZ_UPDATE_GOLDENS=1, gdy podano --update/--update-goldens.
export function updateGoldensEnv(args, env) {
  const base = Object.assign({}, env || process.env);
  if (args && args.update) base.STOLARZ_UPDATE_GOLDENS = '1';
  return base;
}

export function overallTimeoutMs(opts) {
  const o = opts || {};
  const raw = o.timeoutMs != null ? o.timeoutMs : (process.env.STOLARZ_TEST_TIMEOUT_MS || 1800000);
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 1800000;
}

export function caseTimeoutMs(opts) {
  const o = opts || {};
  const raw = o.caseTimeoutMs != null ? o.caseTimeoutMs : (process.env.STOLARZ_TEST_CASE_TIMEOUT_MS || 300000);
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 300000;
}

// Argumenty node --test (w tym timeout per test, S492).
export function buildTestNodeArgs(files, opts) {
  const o = opts || {};
  const concRaw = o.concurrency != null && o.concurrency !== '' ? o.concurrency : process.env.STOLARZ_TEST_CONCURRENCY;
  const conc = Math.min(32, Math.max(1, Math.round(Number(concRaw) || 4)));
  const args = ['--import', './scripts/tests/register-loader.mjs', '--test', '--test-concurrency=' + conc]; // S546: domyslnie 4, env/--concurrency
  const ct = caseTimeoutMs(o);
  if (ct > 0) args.push('--test-timeout=' + ct);
  return args.concat((files || []).map((f) => path.relative(o.root || ROOT, f).replace(/\\/g, '/')));
}

// ---------- S644: sharding plikow testow (batch) ----------
export function availableCores() { try { return Math.max(1, (typeof os.availableParallelism === 'function' ? os.availableParallelism() : ((os.cpus() || []).length)) || 1); } catch (e) { return 1; } }
export function shardCountFor(opts, totalFiles, env) {
  const o = opts || {}; const e = env || process.env || {}; const n = Math.max(0, Number(totalFiles) || 0);
  const raw = (o.shards != null && o.shards !== '') ? o.shards : e.STOLARZ_TEST_SHARDS;
  if (raw != null && raw !== '' && Number.isFinite(Number(raw)) && Number(raw) >= 1) return Math.max(1, Math.min(16, Math.round(Number(raw)), Math.max(1, n)));
  if (n < 8) return 1;
  const cores = availableCores();
  return Math.max(1, Math.min(4, Math.floor(cores / 2), Math.ceil(n / 8)));
}
export function shardConcurrencyFor(shards, opts, env) {
  const o = opts || {}; const e = env || process.env || {}; const n = Math.max(1, Math.round(Number(shards) || 1));
  const raw = e.STOLARZ_TEST_SHARD_CONCURRENCY;
  if (raw != null && raw !== '' && Number.isFinite(Number(raw)) && Number(raw) >= 1) return Math.min(32, Math.max(1, Math.round(Number(raw))));
  if (o.concurrency != null && o.concurrency !== '') { const total = Math.min(32, Math.max(1, Math.round(Number(o.concurrency) || 4))); return Math.max(1, Math.min(32, Math.floor(total / n) || 1)); }
  return Math.max(1, Math.min(4, Math.floor(availableCores() / n) || 1));
}
// Podzial plikow na shardy: zachlanny po rozmiarze pliku (wiekszy plik = ciezszy test), rownolegle obciazenie.
export function shardFiles(files, shards) {
  const arr = (files || []).slice();
  const n = Math.max(1, Math.min(Math.max(1, arr.length), Math.round(Number(shards) || 1)));
  const buckets = Array.from({ length: n }, () => []);
  if (!arr.length) return buckets;
  const weighted = arr.map((f, i) => { let size = 1; try { size = Math.max(1, statSync(f).size); } catch (e) {} return { f, i, size }; }).sort((a, b) => b.size - a.size || a.i - b.i);
  const loads = new Array(n).fill(0);
  weighted.forEach((w) => { let bi = 0; for (let k = 1; k < n; k++) if (loads[k] < loads[bi]) bi = k; buckets[bi].push(w); loads[bi] += w.size; });
  return buckets.map((b) => b.sort((a, c) => a.i - c.i).map((w) => w.f));
}
// Parsuje podsumowanie node --test (spec: „ℹ tests N”, TAP: „# tests N”); zwraca null gdy brak.
export function parseTestSummary(text) {
  const clean = String(text || '').replace(/\x1b\[[0-9;]*m/g, '');
  const num = (name) => { const m = clean.match(new RegExp('(?:^|\\n)\\s*(?:ℹ|#)\\s*' + name + '\\s+(\\d+(?:\\.\\d+)?)')); return m ? Number(m[1]) : null; };
  const tests = num('tests'), pass = num('pass'), fail = num('fail'), skipped = num('skipped'), durationMs = num('duration_ms');
  if (tests == null && pass == null && fail == null) return null;
  return { tests: tests || 0, pass: pass || 0, fail: fail || 0, skipped: skipped || 0, durationMs: durationMs == null ? 0 : durationMs };
}

// ---------- S466: --changed (git diff main...HEAD -> powiązane testy) ----------

export function gitExecutable() {
  if (process.env.STOLARZ_GIT) return process.env.STOLARZ_GIT;
  if (existsSync('C:/openclaw/tools/git/cmd/git.exe')) return 'C:/openclaw/tools/git/cmd/git.exe';
  return 'git';
}

// Zwraca listę zmienionych plików (posix, względem root) z git diff base...HEAD; null gdy git zawiódł.
export function gitChangedFiles(root, base) {
  const b = base || process.env.STOLARZ_CHANGED_BASE || 'main';
  try {
    const out = execFileSync(gitExecutable(), ['diff', '--name-only', '--diff-filter=ACMRD', b + '...HEAD'], {
      cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']
    });
    return out.split(/\r?\n/).map((s) => s.trim()).filter(Boolean).map((s) => s.replace(/\\/g, '/'));
  } catch (e) { return null; }
}

function toPosix(p) { return p.split(path.sep).join('/'); }

function walkSourceFiles(root, dir, out) {
  let entries = [];
  try { entries = readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
  for (const e of entries) {
    if (e.name === 'node_modules' || e.name === '.git' || e.name === 'vendor') continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walkSourceFiles(root, full, out);
    else if (/\.(js|mjs)$/.test(e.name)) out.push(toPosix(path.relative(root, full)));
  }
}

function extractImports(text) {
  const out = [];
  const re = /(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
  let m;
  while ((m = re.exec(text))) out.push(m[1] || m[2]);
  return out;
}

function extractPathRefs(text) {
  const out = new Set();
  const re = /(?:public|scripts)\/[A-Za-z0-9_./-]+\.(?:js|mjs|css|html|json)/g;
  let m;
  while ((m = re.exec(text))) out.add(m[0]);
  return out;
}

function resolveRelImport(root, fromRel, spec) {
  if (!spec || !spec.startsWith('.')) return null;
  let target = path.posix.normalize(path.posix.join(path.posix.dirname(fromRel), spec));
  if (target === '..' || target.startsWith('../')) return null;
  if (target.startsWith('./')) target = target.slice(2);
  for (const c of [target, target + '.js', target + '.mjs', target + '/index.js']) {
    if (existsSync(path.join(root, c))) return c;
  }
  return null;
}

// Pomocnicze moduły testowe, które czytają wiele plików źródłowych (wildcardy).
const TEST_HELPER_DEPS = Object.freeze({
  'scripts/tests/kitchen-src.mjs': ['public/js/kitchen.js', 'public/js/kitchen/'],
  'scripts/tests/app-src.mjs': ['public/app.js', 'public/js/app-'],
  'scripts/tests/interaction-src.mjs': ['public/js/interaction']
});

function buildSourceGraph(root) {
  const files = new Set();
  if (existsSync(path.join(root, 'public/app.js'))) files.add('public/app.js');
  const found = [];
  walkSourceFiles(root, path.join(root, 'public/js'), found);
  found.forEach((f) => files.add(f));
  const reverse = new Map();
  for (const f of files) {
    let txt = '';
    try { txt = readFileSync(path.join(root, f), 'utf8'); } catch (e) {}
    for (const spec of extractImports(txt)) {
      const dep = resolveRelImport(root, f, spec);
      if (dep && files.has(dep)) {
        if (!reverse.has(dep)) reverse.set(dep, new Set());
        reverse.get(dep).add(f);
      }
    }
  }
  return { files, reverse };
}

function affectedSourceFiles(changed, graph) {
  const affected = new Set();
  const queue = [changed];
  while (queue.length) {
    const f = queue.shift();
    if (affected.has(f)) continue;
    affected.add(f);
    const rev = graph.reverse.get(f);
    if (rev) for (const r of rev) if (!affected.has(r)) queue.push(r);
  }
  return affected;
}

function buildTestIndex(root, testFiles) {
  const byTest = new Map();
  for (const abs of testFiles) {
    const rel = toPosix(path.relative(root, abs));
    let content = '';
    try { content = readFileSync(abs, 'utf8'); } catch (e) { continue; }
    const refs = new Set();
    const wildcards = new Set();
    for (const spec of extractImports(content)) {
      const r = resolveRelImport(root, rel, spec);
      if (!r) continue;
      refs.add(r);
      const ws = TEST_HELPER_DEPS[r];
      if (ws) ws.forEach((w) => wildcards.add(w));
    }
    for (const r of extractPathRefs(content)) { if (existsSync(path.join(root, r))) refs.add(r); }
    byTest.set(rel, { abs, content, refs, wildcards });
  }
  return byTest;
}

// Plan dla --changed. Zwraca { tests (abs), relTests, fallback, reason, changedFiles }.
// opts: { root, base, changedFiles?, testsDir?, batchTests? }.
export function changedTestPlan(opts) {
  const o = opts || {};
  const root = o.root || ROOT;
  const testsDir = o.testsDir || (o.root ? path.join(root, 'scripts/tests') : TESTS_DIR);
  const batchTests = o.batchTests || discoverTests({ mode: 'batch', dir: testsDir });
  const fallbackFull = (reason, changedFiles) => ({
    tests: batchTests, relTests: batchTests.map((f) => toPosix(path.relative(root, f))),
    fallback: true, reason, changedFiles: changedFiles || []
  });
  let changed = o.changedFiles;
  if (!changed) changed = gitChangedFiles(root, o.base);
  if (changed == null) return fallbackFull('git-diff-failed');
  changed = changed.map((p) => String(p).replace(/\\/g, '/').replace(/^\.\//, '')).filter(Boolean);
  if (!changed.length) return fallbackFull('no-changed-files', []);

  const graph = buildSourceGraph(root);
  const testIndex = buildTestIndex(root, batchTests);
  const matched = new Set();
  const unmapped = [];
  const ignored = [];
  const IGNORE_CHANGED = /^docs\/|\.(md|txt|ya?ml|png|jpe?g|gif|webp|svg|ico|zip|psd)$/i; // S546: docs/obrazy nie wymuszaja pelnego batcha

  for (const ch of changed) {
    if (IGNORE_CHANGED.test(ch)) { ignored.push(ch); continue; }
    if (/^scripts\/tests\/.*\.test\.mjs$/.test(ch) && existsSync(path.join(root, ch))) {
      matched.add(ch);
      continue;
    }
    const affected = affectedSourceFiles(ch, graph);
    const changedBase = path.posix.basename(ch);
    const changedStem = changedBase.replace(/\.(js|mjs|css|html|json)$/i, '').toLowerCase();
    const changedExists = existsSync(path.join(root, ch));
    let hitAny = false;
    for (const [testRel, t] of testIndex) {
      let hit = false;
      for (const f of affected) if (t.refs.has(f)) { hit = true; break; }
      if (!hit) {
        // wildcardy helperów (kitchen-src/app-src/interaction-src) dotyczą tylko bezpośrednio zmienionego pliku —
        // nie propagujemy ich przez app.js (inaczej każda zmiana modułu importowanego przez app.js mapowałaby ~100 testów app-src)
        for (const wc of t.wildcards) if (ch === wc || ch.startsWith(wc)) { hit = true; break; }
      }
      if (!hit && changedExists && t.content.includes(changedBase)) hit = true;
      if (!hit && changedExists && changedStem.length >= 4 && path.posix.basename(testRel).toLowerCase().includes(changedStem)) hit = true;
      if (hit) { matched.add(testRel); hitAny = true; }
    }
    if (!hitAny) unmapped.push(ch);
  }

  if (unmapped.length) return fallbackFull('unmapped: ' + unmapped.slice(0, 5).join(', '), changed);
  if (!matched.size && ignored.length && !o.changedFiles) { /* tylko pliki ignorowane (docs itp.) */ }
  if (!matched.size) { if (ignored.length) return { tests: [], relTests: [], fallback: false, reason: 'ignored: ' + ignored.slice(0, 5).join(', '), changedFiles: changed, ignored }; return fallbackFull('no-matching-tests', changed); }

  const absByRel = new Map(batchTests.map((f) => [toPosix(path.relative(root, f)), f]));
  const tests = [];
  for (const rel of [...matched].sort()) {
    if (absByRel.has(rel)) tests.push(absByRel.get(rel));
    else if (existsSync(path.join(root, rel))) tests.push(path.join(root, rel)); // np. zmieniony test @browser
  }
  return { tests, relTests: tests.map((f) => toPosix(path.relative(root, f))), fallback: false, reason: '', changedFiles: changed };
}

function runTestFilesSingle(files, o) {
  const nodeArgs = buildTestNodeArgs(files, o);
  const env = updateGoldensEnv(o, process.env);
  const timeout = overallTimeoutMs(o);
  const res = spawnSync(process.execPath, nodeArgs, { cwd: ROOT, stdio: 'inherit', env, timeout, killSignal: 'SIGKILL' });
  if (res.error) {
    if (res.error.code === 'ETIMEDOUT') {
      console.error('run-tests: TIMEOUT po ' + Math.round(timeout / 1000) + ' s (STOLARZ_TEST_TIMEOUT_MS) — przerwano testy');
      return 124;
    }
    console.error(res.error.message);
    return 1;
  }
  if (res.signal === 'SIGKILL' || res.signal === 'SIGTERM') {
    console.error('run-tests: przerwano sygnałem ' + res.signal + ' (timeout ' + Math.round(timeout / 1000) + ' s)');
    return 124;
  }
  return typeof res.status === 'number' ? res.status : 1;
}
function runShard(files, opts, shardConc, idx, total) {
  return new Promise((resolve) => {
    const nodeArgs = buildTestNodeArgs(files, Object.assign({}, opts, { concurrency: shardConc }));
    const env = updateGoldensEnv(opts, process.env);
    env.STOLARZ_TEST_SHARD = (idx + 1) + '/' + total;
    const timeout = overallTimeoutMs(opts);
    let child;
    try { child = spawn(process.execPath, nodeArgs, { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] }); }
    catch (e) { resolve({ code: 1, signal: null, stdout: '', stderr: String(e && e.message || e), timedOut: false }); return; }
    let stdout = '', stderr = '', timedOut = false, done = false;
    let timer = null;
    const finish = (res) => { if (done) return; done = true; if (timer) clearTimeout(timer); resolve(res); };
    timer = setTimeout(() => { timedOut = true; try { child.kill('SIGKILL'); } catch (e) {} }, timeout);
    child.stdout.on('data', (d) => { stdout += d.toString(); });
    child.stderr.on('data', (d) => { stderr += d.toString(); });
    child.on('error', (e) => finish({ code: 1, signal: null, stdout, stderr: stderr + String(e && e.message || e), timedOut }));
    child.on('close', (code, signal) => finish({ code: typeof code === 'number' ? code : (timedOut ? 124 : 1), signal, stdout, stderr, timedOut }));
  });
}
async function runTestFilesSharded(files, opts, shards) {
  const buckets = shardFiles(files, shards).filter((b) => b.length);
  if (!buckets.length) return 0;
  const perConc = shardConcurrencyFor(buckets.length, opts, process.env);
  console.log('run-tests: sharding ' + files.length + ' plików → ' + buckets.length + ' shardów (rdzenie: ' + availableCores() + ', node --test-concurrency=' + perConc + '/shard)');
  const t0 = Date.now();
  const results = await Promise.all(buckets.map((b, i) => runShard(b, opts, perConc, i, buckets.length)));
  const totals = { tests: 0, pass: 0, fail: 0, skipped: 0 };
  const missing = [];
  results.forEach((r, i) => {
    console.log('--- shard ' + (i + 1) + '/' + buckets.length + ' (' + buckets[i].length + ' plików) ---');
    if (r.stdout) process.stdout.write(r.stdout.endsWith('\n') ? r.stdout : r.stdout + '\n');
    if (r.stderr) process.stderr.write(r.stderr.endsWith('\n') ? r.stderr : r.stderr + '\n');
    const s = parseTestSummary(r.stdout) || parseTestSummary(r.stdout + '\n' + r.stderr);
    if (!s) missing.push(i + 1);
    else { totals.tests += s.tests; totals.pass += s.pass; totals.fail += s.fail; totals.skipped += s.skipped; }
    if (r.timedOut) console.error('run-tests: shard ' + (i + 1) + ': TIMEOUT po ' + Math.round(overallTimeoutMs(opts) / 1000) + ' s');
  });
  const wallMs = Date.now() - t0;
  const failedShards = results.filter((r) => r.code !== 0).length;
  const aggFail = totals.fail + missing.length;
  console.log('ℹ tests ' + totals.tests);
  console.log('ℹ suites 0');
  console.log('ℹ pass ' + totals.pass);
  console.log('ℹ fail ' + aggFail);
  console.log('ℹ cancelled 0');
  console.log('ℹ skipped ' + totals.skipped);
  console.log('ℹ todo 0');
  console.log('ℹ duration_ms ' + wallMs);
  console.log('run-tests: shards ' + buckets.length + ' — wall ' + (wallMs / 1000).toFixed(1) + ' s, błędy shardów: ' + failedShards + (missing.length ? ', brak summary: ' + missing.join(',') : ''));
  if (results.some((r) => r.timedOut)) return 124;
  return (failedShards || missing.length) ? 1 : 0;
}
function runTestFiles(files, opts) {
  if (!files.length) {
    console.error('run-tests: brak plików testów w scripts/tests/*.test.mjs');
    return 1;
  }
  const o = opts || {};
  if (o.update) console.log('run-tests: --update — goldeny będą nadpisywane (STOLARZ_UPDATE_GOLDENS=1)');
  const shards = o.mode === 'batch' ? shardCountFor(o, files.length, process.env) : 1;
  if (shards <= 1) return runTestFilesSingle(files, o);
  return runTestFilesSharded(files, o, shards);
}

async function main() {
  const args = process.argv.slice(2);
  const opts = parseCliArgs(args);
  if (opts.help) {
    console.log('użycie: node scripts/run-tests.mjs [--fast|--batch|--browser|--changed] [--only wzorzec1,wzorzec2|/regex/] [--concurrency N] [--shards N] [--list] [--full] [--update|--update-goldens]');
    console.log('  --only       S546: filtruj pliki testow (substring lub /regex/; obejmuje tez SKIP_*/@browser; dziala z kazdym trybem)');
    console.log('  --concurrency S546: rownoleglosc node --test (domyslnie 4, env STOLARZ_TEST_CONCURRENCY, max 32)');
    console.log('  --shards     S644: batch na N rownoleglych shardow (domyslnie wg rdzeni, max 4; env STOLARZ_TEST_SHARDS, 1 = bez shardingu)');
    return 0;
  }
  const onlyPatterns = compileOnlyPatterns(opts.only);
  if (opts.mode === 'changed') {
    const plan = changedTestPlan({});
    let files = plan.tests;
    if (onlyPatterns.length) files = files.filter((f) => matchesOnly(path.relative(ROOT, f).replace(/\\/g, '/'), onlyPatterns));
    const relTests = onlyPatterns.length ? files.map((f) => path.relative(ROOT, f).replace(/\\/g, '/')) : plan.relTests;
    if (!plan.fallback && !plan.tests.length) {
      console.log('run-tests: changed — brak testów do uruchomienia (' + (plan.reason || 'brak zmian') + ')');
      return 0;
    }
    if (opts.list) {
      relTests.forEach((f) => console.log(f));
      console.log('#' + files.length + ' (' + (plan.fallback && !onlyPatterns.length ? 'batch' : 'changed') + ')');
      return 0;
    }
    if (onlyPatterns.length && !files.length) { console.error('run-tests: --only nie pasuje do żadnego testu z listy changed (' + opts.only.join(',') + ')'); return 1; }
    console.log('run-tests: changed' + (plan.fallback ? ' (fallback: pełny batch — ' + plan.reason + ')' : '') + (onlyPatterns.length ? ' + --only' : '') + ' → ' + files.length + ' plików testów');
    return runTestFiles(files, opts);
  }
  const mode = opts.mode;
  const files = discoverTests({ mode, includeSkipped: opts.includeSkipped, only: opts.only });
  if (onlyPatterns.length && !files.length && !opts.list) { console.error('run-tests: --only nie pasuje do żadnego testu (' + opts.only.join(',') + ')'); return 1; }
  if (opts.list) {
    files.forEach((f) => console.log(path.relative(ROOT, f).replace(/\\/g, '/')));
    console.log('#' + files.length + ' (' + mode + ')' + (opts.includeSkipped ? ' full' : ''));
    return 0;
  }
  if (!files.length) {
    console.error('run-tests: brak plików testów w scripts/tests/*.test.mjs');
    return 1;
  }
  console.log('run-tests: ' + mode + ' — ' + files.length + ' plików testów' + (opts.includeSkipped ? ' (full: z SKIP_BATCH)' : ''));
  return runTestFiles(files, opts);
}

const invokedDirectly = process.argv[1] && existsSync(process.argv[1]) &&
  pathToFileURL(process.argv[1]).href === import.meta.url;
if (invokedDirectly) {
  Promise.resolve().then(() => main()).then((code) => { process.exitCode = typeof code === 'number' ? code : 0; }).catch((err) => { console.error(err && err.stack || err); process.exitCode = 1; }); // S644: bez process.exit (nie urywa buforowanego stdout shardow)
}
