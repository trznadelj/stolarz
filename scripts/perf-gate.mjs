#!/usr/bin/env node
// S525: PERF GATE — monitorowanie "zasożerności" strony per commit.
// Uruchamia scripts/perf-probe.mjs (S500) na staging dla wybranych scen, zapisuje wynik do historii
// (JSON per commit sha + wiersz w Markdown), porownuje z poprzednim wpisem i flaguje REGRESJE.
//
// Uzycie:
//   node scripts/perf-gate.mjs                          # sceny domyslne: / i kuchnia-ref-01
//   node scripts/perf-gate.mjs --scenes /,kuchnia-ref-01,kuchnia-wow,mieszkanie
//   node scripts/perf-gate.mjs --warn-only              # tylko raport, exit 0
//   opcje: --scenes a,b  --base URL  --history FILE  --md FILE  --commit SHA  --threshold 15
//          --timeout S (na scene, domyslnie 180)  --warn-only  --fps-strict  --out-dir DIR  --no-git
// Exit: 0 = OK (mozliwe warningi FPS), 1 = REGRESJA (chyba ze --warn-only), 2 = blad pomiaru/usage.
//
// Reguly: metryki primary (kazda > prog = REGRESJA): readyMs (gotowa scena), dcl, calls (draw calls),
// tris, transferKB. FPS jest flaky -> spadek > prog daje WARNING (nie wywala gata; --fps-strict wlacza).
// Prog szumu: zmiana > threshold% ORAZ absolutna roznica >= floor (readyMs 500 ms, dcl 300 ms,
// calls 5, tris 500, transferKB 50, FPS 1.0).
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEFAULT_THRESHOLD = 15;
// Mapa scen: klucz historii -> filtr --only dla perf-probe (nazwa/path targetu) + etykieta.
export const SCENES = {
  '/': { label: 'Strona główna (pusty pokój)', probeOnly: 'Strona', path: '/' },
  'home': { label: 'Strona główna (pusty pokój)', probeOnly: 'Strona', path: '/', alias: '/' },
  'kuchnia-ref-01': { label: 'Kuchnia ref-01 (Biały minimalizm z wyspą)', probeOnly: 'kuchnia-ref-01', path: '/?demo=kuchnia-ref-01' },
  'kuchnia-wow': { label: 'Kuchnia WOW', probeOnly: 'kuchnia-wow', path: '/?demo=kuchnia-wow' },
  'mieszkanie': { label: 'Mieszkanie w bloku', probeOnly: 'mieszkanie', path: '/?demo=mieszkanie' }
};
export const DEFAULT_SCENES = ['/', 'kuchnia-ref-01'];

// Metryki: dir 'up' = wzrost jest zly, 'down' = spadek jest zly; floor = prog szumu (absolutna roznica).
export const METRICS = [
  { key: 'readyMs', label: 'Gotowa scena', unit: 'ms', dir: 'up', floor: 500, primary: true },
  { key: 'dcl', label: 'DCL', unit: 'ms', dir: 'up', floor: 300, primary: true },
  { key: 'fps', label: 'FPS', unit: '', dir: 'down', floor: 1.0, primary: false, flaky: true },
  { key: 'calls', label: 'Draw calls', unit: '', dir: 'up', floor: 5, primary: true },
  { key: 'tris', label: 'Tris', unit: '', dir: 'up', floor: 500, primary: true },
  { key: 'transferKB', label: 'Transfer', unit: 'KB', dir: 'up', floor: 50, primary: true }
];

function num(v) { const n = Number(v); return Number.isFinite(n) ? n : null; }

/** Zamienia wynik perf-probe (jeden target) na metryki sceny. */
export function normalizeProbe(probe) {
  const t = probe && Array.isArray(probe.targets) ? probe.targets[0] : null;
  const out = { scene: t ? (t.path || t.target || '') : '', error: null };
  if (!t) { out.error = 'brak targetu w wyniku perf-probe'; return out; }
  if (t.error || t.readyMs == null) { out.error = t.error || 'brak gotowej sceny (timeout?)'; return out; }
  out.readyMs = Math.round(t.readyMs);
  out.dcl = t.nav && num(t.nav.dcl) != null ? Math.round(t.nav.dcl) : null;
  out.fps = t.fps && num(t.fps.fps) != null ? Math.round(t.fps.fps * 10) / 10 : null;
  out.calls = t.render && num(t.render.calls) != null ? t.render.calls : null;
  out.tris = t.render && num(t.render.triangles) != null ? t.render.triangles : null;
  out.transferKB = t.requests && num(t.requests.transfer) != null ? Math.round(t.requests.transfer / 1024) : null;
  out.elements = num(t.elements);
  return out;
}

function pctDelta(prev, cur) { if (!prev || prev <= 0) return null; return Math.round(((cur - prev) / prev) * 1000) / 10; }

/**
 * Porownuje sceny biezace z poprzednimi. Zwraca { regressions, warnings, rows }.
 * rows: [{ scene, key, label, prev, cur, deltaPct, status: 'ok'|'regression'|'warning'|'no-prev' }]
 */
export function compareScenes(prevScenes, curScenes, opts = {}) {
  const threshold = num(opts.threshold) != null ? Number(opts.threshold) : DEFAULT_THRESHOLD;
  const fpsStrict = !!opts.fpsStrict;
  const regressions = [], warnings = [], rows = [];
  const prevAll = prevScenes || {};
  const curAll = curScenes || {};
  for (const scene of Object.keys(curAll)) {
    const cur = curAll[scene];
    const prev = prevAll[scene];
    if (!cur || cur.error || cur.readyMs == null) { rows.push({ scene, key: null, status: 'error', error: cur && cur.error }); continue; }
    if (!prev || prev.readyMs == null) {
      for (const m of METRICS) rows.push({ scene, key: m.key, label: m.label, prev: null, cur: cur[m.key], deltaPct: null, status: 'no-prev' });
      continue;
    }
    for (const m of METRICS) {
      const p = num(prev[m.key]), c = num(cur[m.key]);
      if (p == null || c == null) { rows.push({ scene, key: m.key, label: m.label, prev: p, cur: c, deltaPct: null, status: 'no-prev' }); continue; }
      const delta = c - p;
      const worse = m.dir === 'up' ? delta : -delta;
      const rawPct = pctDelta(p, c);
      const worsePct = rawPct == null ? null : (m.dir === 'up' ? rawPct : -rawPct);
      const isRegression = worse > 0 && Math.abs(delta) >= m.floor && Math.abs(worsePct == null ? 0 : worsePct) > threshold;
      let status = 'ok';
      if (isRegression) {
        if (m.primary || (m.flaky && fpsStrict)) { status = 'regression'; regressions.push({ scene, key: m.key, label: m.label, prev: p, cur: c, deltaPct: rawPct, worsePct, unit: m.unit }); }
        else { status = 'warning'; warnings.push({ scene, key: m.key, label: m.label, prev: p, cur: c, deltaPct: rawPct, worsePct, unit: m.unit, flaky: !!m.flaky }); }
      }
      rows.push({ scene, key: m.key, label: m.label, prev: p, cur: c, deltaPct: rawPct, worsePct, delta, status });
    }
  }
  return { regressions, warnings, rows };
}

/** Wiersz Markdown dla historii (jeden wiersz = komplet metryk jednej sceny w danym commicie). */
export function formatHistoryMarkdownRow({ timestamp, commit, scene, label, metrics, statusText }) {
  const m = metrics || {};
  const v = (x, d) => (x == null ? '—' : (d != null ? Number(x).toFixed(d) : String(x)));
  return '| ' + [
    String(timestamp || '').replace('T', ' ').slice(0, 19),
    commit || '—',
    scene,
    v(m.readyMs),
    v(m.dcl),
    v(m.fps, 1),
    v(m.calls),
    v(m.tris),
    v(m.transferKB),
    statusText || 'OK'
  ].join(' | ') + ' |';
}

export const HISTORY_MD_HEADER = [
  '# Historia wydajności strony (perf gate S525)',
  '',
  'Generowane przez `node scripts/perf-gate.mjs` (staging 192.168.0.1:8090, headless Chrome, cache off, tryb domyslny).',
  'Kolizje mierzy `scripts/perf-probe.mjs` (S500): czas do gotowej sceny, DCL, FPS 3 s, draw calls/tris z `renderer.info`, transfer (gzip).',
  'Status: `OK` | `REGRESJA: <metryka> +X% (a → b)` (>15% i powyzej progu szumu) | `WARN FPS -X%` (FPS flaky).',
  '',
  '| Data | Commit | Scena | Gotowa (ms) | DCL (ms) | FPS | Draw calls | Tris | Transfer (KB) | Status |',
  '|---|---|---|---:|---:|---:|---:|---:|---:|---|',
  ''
].join('\n');

/** Dodaje/aktualizuje wpis commitu w historii JSON. Zwraca { history, prevScenes }. */
export function applyHistory(history, entry) {
  const h = history && Array.isArray(history.entries) ? history : { version: 1, entries: [] };
  const prevEntry = [...h.entries].reverse().find((e) => e.commit !== entry.commit && e.scenes && Object.keys(entry.scenes).some((s) => e.scenes[s] && !entry.scenes[s].error));
  const idx = h.entries.findIndex((e) => e.commit === entry.commit);
  if (idx >= 0) h.entries[idx] = entry; else h.entries.push(entry);
  return { history: h, prevScenes: prevEntry ? prevEntry.scenes : {} };
}

function argOf(argv, name, def) { const i = argv.indexOf(name); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : def; }

function resolveScenes(list) {
  return String(list || '').split(',').map((s) => s.trim()).filter(Boolean).map((raw) => {
    const key = raw === 'home' || raw === '/?' ? '/' : raw.replace(/^\?demo=/, '');
    const def = SCENES[raw] || SCENES[key];
    if (!def) throw new Error('nieznana scena: ' + raw + ' (dozwolone: ' + Object.keys(SCENES).join(', ') + ')');
    return { key: def.alias || key || raw, probeOnly: def.probeOnly, label: def.label };
  });
}

function gitCommit() {
  const cands = [process.env.STOLARZ_GIT, 'git', 'C:/openclaw/tools/git/cmd/git.exe', 'C:\\openclaw\\tools\\git\\cmd\\git.exe'].filter(Boolean);
  return new Promise((resolve) => {
    let i = 0;
    const tryNext = () => {
      if (i >= cands.length) return resolve(null);
      const exe = cands[i++];
      try {
        const c = spawn(exe, ['rev-parse', '--short', 'HEAD'], { windowsHide: true });
        let out = '';
        c.stdout.on('data', (d) => { out += d; });
        c.on('close', (code) => { const s = out.trim(); if (code === 0 && s) resolve(s); else tryNext(); });
        c.on('error', () => tryNext());
      } catch (e) { tryNext(); }
    };
    tryNext();
  });
}

function runProbe(probeScript, probeOnly, timeoutS, outFile, base) {
  return new Promise((resolve) => {
    const args = [probeScript, '--only', probeOnly, '--timeout', String(timeoutS), '--out', outFile];
    if (base) args.push('--base', base);
    const c = spawn(process.execPath, args, { windowsHide: true, cwd: path.dirname(path.dirname(probeScript)) });
    let err = '';
    c.stderr.on('data', (d) => { err += d; });
    c.on('close', (code) => {
      if (!existsSync(outFile)) return resolve({ ok: false, error: 'probe exit ' + code + (err ? ': ' + err.trim().slice(-200) : '') });
      try { resolve({ ok: true, probe: JSON.parse(readFileSync(outFile, 'utf8')) }); }
      catch (e) { resolve({ ok: false, error: 'zly JSON probe: ' + e.message }); }
    });
    c.on('error', (e) => resolve({ ok: false, error: 'spawn probe: ' + e.message }));
  });
}

async function main() {
  const argv = process.argv.slice(2);
  if (argv.includes('--help') || argv.includes('-h')) {
    console.log('node scripts/perf-gate.mjs [--scenes /,kuchnia-ref-01,kuchnia-wow,mieszkanie] [--base URL] [--history FILE] [--md FILE] [--commit SHA] [--threshold 15] [--timeout 180] [--warn-only] [--fps-strict] [--out-dir DIR]');
    return 0;
  }
  const here = path.dirname(fileURLToPath(import.meta.url));
  const probeScript = path.join(here, 'perf-probe.mjs');
  const wsDir = path.join(os.homedir(), '.openclaw', 'workspace');
  const historyFile = path.resolve(argOf(argv, '--history', process.env.STOLARZ_PERF_HISTORY || path.join(wsDir, 'stolarz-perf-history.json')));
  const mdFile = path.resolve(argOf(argv, '--md', process.env.STOLARZ_PERF_HISTORY_MD || path.join(wsDir, 'stolarz-perf-history.md')));
  const base = argOf(argv, '--base', process.env.PERF_BASE || 'http://192.168.0.1:8090');
  const timeoutS = Number(argOf(argv, '--timeout', 180)) || 180;
  const threshold = Number(argOf(argv, '--threshold', DEFAULT_THRESHOLD)) || DEFAULT_THRESHOLD;
  const warnOnly = argv.includes('--warn-only');
  const fpsStrict = argv.includes('--fps-strict');
  const outDir = path.resolve(argOf(argv, '--out-dir', path.join(os.tmpdir(), 'stolarz-perf-gate')));
  const commitArg = argOf(argv, '--commit', '');
  let scenes;
  try { scenes = resolveScenes(argOf(argv, '--scenes', DEFAULT_SCENES.join(','))); }
  catch (e) { console.error('[perf-gate] ' + e.message); return 2; }
  const commit = commitArg || await gitCommit() || 'unknown';
  mkdirSync(outDir, { recursive: true });
  mkdirSync(path.dirname(historyFile), { recursive: true });
  mkdirSync(path.dirname(mdFile), { recursive: true });

  console.log('[perf-gate] commit=' + commit + ' base=' + base + ' scenes=' + scenes.map((s) => s.key).join(',') + ' threshold=' + threshold + '%');
  const entry = { commit, timestamp: new Date().toISOString(), base, sw: null, scenes: {} };
  const curScenes = {};
  for (const sc of scenes) {
    const outFile = path.join(outDir, 'probe-' + commit + '-' + sc.key.replace(/[^a-z0-9]+/gi, '_') + '.json');
    process.stdout.write('[perf-gate] ' + sc.key + ' ... ');
    const r = await runProbe(probeScript, sc.probeOnly, timeoutS, outFile, base);
    if (!r.ok) { console.error('FAIL ' + r.error); curScenes[sc.key] = { error: r.error }; entry.scenes[sc.key] = curScenes[sc.key]; continue; }
    if (!entry.sw) { try { const m = String(r.probe.swVersion || '').match(/stolarz-[0-9-]+/); if (m) entry.sw = m[0]; } catch (e) {} }
    const n = normalizeProbe(r.probe);
    if (n.error) { console.error('FAIL ' + n.error); curScenes[sc.key] = { error: n.error }; entry.scenes[sc.key] = curScenes[sc.key]; continue; }
    const metrics = { readyMs: n.readyMs, dcl: n.dcl, fps: n.fps, calls: n.calls, tris: n.tris, transferKB: n.transferKB, elements: n.elements };
    curScenes[sc.key] = metrics;
    entry.scenes[sc.key] = metrics;
    console.log('OK ready=' + metrics.readyMs + 'ms dcl=' + metrics.dcl + ' fps=' + metrics.fps + ' calls=' + metrics.calls + ' tris=' + metrics.tris + ' transfer=' + metrics.transferKB + 'KB');
  }
  let history = { version: 1, entries: [] };
  try { history = JSON.parse(readFileSync(historyFile, 'utf8')); } catch (e) {}
  const { history: h2, prevScenes } = applyHistory(history, entry);
  const cmp = compareScenes(prevScenes, curScenes, { threshold, fpsStrict });

  // Wiersze Markdown (dopisujemy do historii).
  const statusByScene = {};
  for (const r of cmp.rows) {
    if (!r.key) { if (!statusByScene[r.scene]) statusByScene[r.scene] = 'BLAD: ' + (r.error || 'brak danych'); continue; }
    if (r.status === 'regression') { statusByScene[r.scene] = (statusByScene[r.scene] ? statusByScene[r.scene] + '; ' : '') + 'REGRESJA: ' + r.key + ' ' + (r.deltaPct > 0 ? '+' : '') + r.deltaPct + '% (' + r.prev + ' → ' + r.cur + ')'; }
    else if (r.status === 'warning') { statusByScene[r.scene] = (statusByScene[r.scene] ? statusByScene[r.scene] + '; ' : '') + 'WARN FPS ' + (r.deltaPct > 0 ? '+' : '') + r.deltaPct + '% (flaky)'; }
  }
  let md = '';
  try { md = readFileSync(mdFile, 'utf8'); } catch (e) {}
  if (!md.trim()) md = HISTORY_MD_HEADER;
  for (const sc of scenes) {
    const cur = curScenes[sc.key];
    if (!cur || cur.error) { md += formatHistoryMarkdownRow({ timestamp: entry.timestamp, commit, scene: sc.key, label: sc.label, metrics: {}, statusText: 'BLAD: ' + (cur && cur.error || 'brak') }) + '\n'; continue; }
    md += formatHistoryMarkdownRow({ timestamp: entry.timestamp, commit, scene: sc.key, label: sc.label, metrics: cur, statusText: statusByScene[sc.key] || 'OK' }) + '\n';
  }
  writeFileSync(historyFile, JSON.stringify(h2, null, 1));
  writeFileSync(mdFile, md);
  console.log('[perf-gate] historia: ' + historyFile + ' + ' + mdFile);

  // Raport.
  if (!cmp.regressions.length && !cmp.warnings.length) console.log('[perf-gate] OK — brak regresji (prog ' + threshold + '%, progi szumu).');
  for (const w of cmp.warnings) console.log('[perf-gate] WARN ' + w.scene + ' ' + w.label + ': ' + w.prev + ' → ' + w.cur + ' (' + w.deltaPct + '%) — FPS flaky, nie wywala gata');
  for (const r of cmp.regressions) console.log('[perf-gate] REGRESJA ' + r.scene + ' ' + r.label + ': ' + r.prev + ' → ' + r.cur + ' (' + (r.deltaPct > 0 ? '+' : '') + r.deltaPct + '%)');
  const errs = Object.keys(curScenes).filter((k) => curScenes[k].error);
  if (errs.length) console.log('[perf-gate] bledy pomiaru: ' + errs.join(', '));
  if (cmp.regressions.length) { console.log('[perf-gate] WYNIK: REGRESJA' + (warnOnly ? ' (--warn-only → exit 0)' : ' → exit 1')); return warnOnly ? 0 : 1; }
  if (errs.length) { console.log('[perf-gate] WYNIK: blad pomiaru → exit 2'); return 2; }
  console.log('[perf-gate] WYNIK: OK');
  return 0;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().then((code) => process.exit(code)).catch((e) => { console.error('[perf-gate] blad: ' + (e && e.stack || e)); process.exit(2); });
}
