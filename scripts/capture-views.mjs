#!/usr/bin/env node
// S507: zrzuty 4 ujęć (4 narożniki: obroty 0/90/180/270) dla każdego przykładu ?demo=<slug>.
// Headless Chrome/CDP (puppeteer-core) na staging (LAN, gzip). Tryb Szybki (bez świateł/raytrace), 960x540, DPR 1.
// Zapis: <out>/<slug>-<1..4>.png + <out>/_log.json + <out>/index.md
//
// Użycie:
//   node scripts/capture-views.mjs --out workspace/ujecia-28-12 --batch 1 --batch-size 6
//   node scripts/capture-views.mjs --out ... --slugs salon,kuchnia-ref-01 --resume
//   node scripts/capture-views.mjs --out ... --all
// Opcje: --base URL (domyslnie staging 192.168.0.1:8090), --width 960 --height 540, --timeout 90, --browser PATH, --resume
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { launch } from 'puppeteer-core';

const argv = process.argv.slice(2);
function arg(name, def) { const i = argv.indexOf(name); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : def; }
const BASE = (arg('--base', process.env.PERF_BASE || 'http://192.168.0.1:8090')).replace(/\/$/, '');
const OUT = path.resolve(arg('--out', '.'));
const W = Number(arg('--width', 960)) || 960;
const H = Number(arg('--height', 540)) || 540;
const TIMEOUT = (Number(arg('--timeout', 90)) || 90) * 1000;
const RESUME = argv.includes('--resume');
const CONCURRENCY = Math.max(1, Number(arg('--concurrency', 1)) || 1);
const VIEWS = [0, 90, 180, 270];
const BATCH = arg('--batch', '');

// Kolejnosc = priorytet: pokoje -> kuchnie referencyjne -> WOW/reszta.
const ALL = [
  ['salon', 'Salon'], ['sypialnia', 'Sypialnia'], ['kuchnia', 'Kuchnia'], ['lazienka', 'Łazienka'],
  ['biuro', 'Biuro'], ['pralnia', 'Pralnia'], ['pokoj-nastolatka', 'Pokój nastolatka'],
  ['przedpokoj', 'Przedpokój'], ['garaz', 'Garaż'], ['poddasze', 'Poddasze'],
  ['mieszkanie-blok', 'Mieszkanie w bloku'],
  ['kuchnia-ref-01', 'Kuchnia ref 01 — Biały minimalizm z wyspą'], ['kuchnia-ref-02', 'Kuchnia ref 02 — Dąb skandynawski'],
  ['kuchnia-ref-03', 'Kuchnia ref 03 — Oliwka z mosiądzem'], ['kuchnia-ref-04', 'Kuchnia ref 04 — Lastryko + fluted dąb'],
  ['kuchnia-ref-05', 'Kuchnia ref 05 — Shaker ecru'], ['kuchnia-ref-06', 'Kuchnia ref 06 — U z okapem'],
  ['kuchnia-ref-07', 'Kuchnia ref 07 — Mała kuchnia L'], ['kuchnia-ref-08', 'Kuchnia ref 08 — Industrialny grafit'],
  ['kuchnia-ref-09', 'Kuchnia ref 09 — Japandi z trawertynem'], ['kuchnia-ref-10', 'Kuchnia ref 10 — Wyspa z jadalnią'],
  ['kuchnia-wow', 'Kuchnia WOW (2026)'], ['kuchnia-szawlowa', 'Kuchnia szałwiowa (U)'],
  ['parter', 'Parter'], ['poddasze-szafa-pod-skos', 'Poddasze — szafa pod skos'], ['salon-wariant-2', 'Salon — wariant 2'],
  ['salon-boho', 'Salon boho'], ['sypialnia-hotelowa', 'Sypialnia hotelowa'], ['kuchnia-z-wyspa', 'Kuchnia z wyspą'],
  ['pokoj-niemowlaka', 'Pokój niemowlaka'], ['pokoj-5-latka', 'Pokój 5-latka'], ['lazienka-z-wanna', 'Łazienka z wanną']
];
const LABEL = new Map(ALL);
function pickTargets() {
  const slugsArg = arg('--slugs', '');
  if (slugsArg) {
    const want = slugsArg.split(',').map((s) => s.trim()).filter(Boolean);
    return want.map((s) => [s, LABEL.get(s) || s]);
  }
  if (BATCH) {
    const n = Number(BATCH) || 1; const size = Number(arg('--batch-size', 6)) || 6;
    return ALL.slice((n - 1) * size, n * size);
  }
  return ALL;
}
function findBrowser() {
  return [arg('--browser', ''), process.env.BROWSER_PATH, process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'].filter(Boolean).find((p) => existsSync(p)) || null;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function captureSlug(browser, slug, label) {
  const t0 = Date.now();
  const page = await browser.newPage();
  await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });
  const cdp = await page.createCDPSession();
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  const rec = { slug, label, url: BASE + '/?demo=' + encodeURIComponent(slug), ok: false, error: null, views: [] };
  try {
    const resp = await page.goto(rec.url, { waitUntil: 'domcontentloaded', timeout: TIMEOUT });
    rec.httpStatus = resp ? resp.status() : null;
    await page.waitForFunction(async () => {
      try {
        const st = await import('/js/store.js');
        if (!st || !st.state) return false;
        const sp = document.getElementById('splash');
        const hidden = !sp || sp.classList.contains('splash-hide') || sp.hidden || getComputedStyle(sp).display === 'none';
        if (!hidden) return false;
        const sc = await import('/js/scene.js');
        return !!(sc && sc.renderer);
      } catch (e) { return false; }
    }, { timeout: TIMEOUT, polling: 150 });
    // Czekaj az scena sie ustabilizuje (liczba elementow bez zmian 4 s i brak oczekujacych otworow paneli).
    const deadline = Date.now() + TIMEOUT;
    let last = -1, since = Date.now(), elements = 0;
    while (Date.now() < deadline) {
      const st = await page.evaluate(async () => {
        try { const s = await import('/js/store.js'); const sc = await import('/js/scene.js'); return { n: (s.state.elements || []).length, holes: sc.pendingPanelHolesCount ? sc.pendingPanelHolesCount() : 0 }; }
        catch (e) { return { n: 0, holes: 0 }; }
      });
      elements = st.n;
      if (st.n !== last || st.holes > 0) { last = st.n; since = Date.now(); }
      else if (st.n > 0 && Date.now() - since > 2500) break;
      await sleep(300);
    }
    rec.elements = elements;
    rec.readyMs = Date.now() - t0;
    console.log('[stage] ' + slug + ' ready elems=' + elements + ' t=' + Math.round(rec.readyMs / 1000) + 's');
    // Tryb Szybki, DPR 1, ramka pokoju + 4 narozniki (obroty 0/90/180/270 wzgledem startu).
    const setup = await page.evaluate(async (views) => {
      const sc = await import('/js/scene.js');
      if (sc.stopRaytrace) sc.stopRaytrace();
      if (sc.setHdriMode) sc.setHdriMode(false);
      if (sc.setPhotoreal) sc.setPhotoreal(false);
      if (sc.setFastRender) sc.setFastRender(true);
      const R = sc.renderer;
      R.setPixelRatio(1);
      if (sc.updateSize) sc.updateSize();
      sc.frameRoom({ zoom: 0.86 });
      if (!document.getElementById('s507-hide-ui')) { const stl = document.createElement('style'); stl.id = 's507-hide-ui'; stl.textContent = 'body *{visibility:hidden !important;} canvas{visibility:visible !important;}'; document.head.appendChild(stl); }
      const st = sc.getCamState();
      const t = st.target, p = st.pos;
      const r = Math.hypot(p[0] - t[0], p[2] - t[2]);
      const baseA = Math.atan2(p[2] - t[2], p[0] - t[0]);
      window.__s507 = { states: views.map((deg) => { const a = baseA + (deg + 45) * Math.PI / 180; return { pos: [t[0] + Math.cos(a) * r, p[1], t[2] + Math.sin(a) * r], target: t }; }), views };
      return { r: Math.round(r), camY: Math.round(p[1]), target: t, pixelRatio: R.getPixelRatio ? R.getPixelRatio() : null, fast: sc.isFastRender ? sc.isFastRender() : null };
    }, VIEWS);
    console.log('[stage] ' + slug + ' setup-ok');
    rec.setup = setup;
    const canvas = await page.$('canvas');
    if (!canvas) throw new Error('brak canvas');
    const rect = await page.evaluate(async () => { const mod = await import('/js/scene.js'); const cv = mod.renderer.domElement; const r = cv.getBoundingClientRect(); return { x: Math.max(0, r.x), y: Math.max(0, r.y), width: Math.min(window.innerWidth - Math.max(0, r.x), r.width), height: Math.min(window.innerHeight - Math.max(0, r.y), r.height), cw: cv.width, ch: cv.height }; });
    rec.rect = rect;
    for (let i = 0; i < VIEWS.length; i++) {
      await page.evaluate(async (idx) => {
        const sc = await import('/js/scene.js');
        const stt = window.__s507.states[idx];
        if (sc.setCamState) sc.setCamState(stt);
        else { sc.camera.position.set(stt.pos[0], stt.pos[1], stt.pos[2]); sc.camera.lookAt(stt.target[0], stt.target[1], stt.target[2]); sc.controls.target.set(stt.target[0], stt.target[1], stt.target[2]); sc.controls.update(); }
        if (sc.renderFrame) sc.renderFrame();
      }, i);
      await sleep(180);
      await page.evaluate(async () => { const sc = await import('/js/scene.js'); if (sc.renderFrame) sc.renderFrame(); });
      await sleep(80);
      console.log('[stage] ' + slug + ' view' + (i + 1) + ' rendered');
      const file = slug + '-' + (i + 1) + '.png';
      const clip = rect && rect.width > 0 && rect.height > 0 ? { x: rect.x, y: rect.y, width: Math.round(rect.width), height: Math.round(rect.height) } : undefined;
      await page.screenshot({ path: path.join(OUT, file), type: 'png', clip });
      rec.views.push(file);
    }
    rec.ok = true;
  } catch (e) {
    rec.error = String(e && e.message || e).slice(0, 300);
  } finally {
    rec.totalMs = Date.now() - t0;
    try { await page.close(); } catch (e) {}
  }
  return rec;
}

function loadLog(file) { try { return JSON.parse(readFileSync(file, 'utf8')); } catch (e) { return { entries: [] }; } }
function writeIndex(file, entries) {
  const bySlug = new Map(entries.map((e) => [e.slug, e]));
  const lines = ['# Ujęcia demo — ' + new Date().toISOString().slice(0, 16).replace('T', ' ') + ' (S507)', '',
    'Headless Chrome (staging 192.168.0.1:8090, gzip), tryb Szybki (bez świateł/raytrace), 960×540, DPR 1; 4 narożniki (obroty 0/90/180/270).',
    'Skrypt: `scripts/capture-views.mjs`. Kolumny: slug, nazwa, czas do gotowej sceny, elementy, pliki.', ''];
  const done = [], fail = [];
  for (const [slug, label] of ALL) {
    const e = bySlug.get(slug);
    if (!e) continue;
    if (e.ok) done.push(e); else fail.push(e);
  }
  lines.push('## Komplety (' + done.length + ')', '', '| Slug | Nazwa | Gotowa (s) | Elementy | Pliki |', '|---|---|---:|---:|---|');
  for (const e of done) lines.push('| ' + e.slug + ' | ' + e.label + ' | ' + (e.readyMs ? (e.readyMs / 1000).toFixed(1) : '—') + ' | ' + (e.elements ?? '—') + ' | ' + e.views.map((v) => '[' + v + '](' + v + ')').join(' ') + ' |');
  if (fail.length) {
    lines.push('', '## Nieudane (' + fail.length + ')', '');
    for (const e of fail) lines.push('- ' + e.slug + ' — ' + (e.error || 'błąd'));
  }
  lines.push('', '## Pokoje/refy wg priorytetu', '', ALL.map(([s]) => '\`' + s + '\`').join(' · '));
  return lines.join('\n') + '\n';
}

const targets = pickTargets();
if (!targets.length) { console.error('Brak slugow (sprawdz --batch/--slugs/--all)'); process.exit(2); }
mkdirSync(OUT, { recursive: true });
const logFile = path.join(OUT, '_log.json');
const log = loadLog(logFile);
const browser = await launch({
  executablePath: findBrowser(),
  headless: 'new',
  protocolTimeout: 45000,
  args: ['--no-sandbox', '--window-size=' + W + ',' + H, '--hide-scrollbars', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--no-first-run', '--no-default-browser-check', ...(process.argv.includes('--swiftshader') ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [])]
});
let nOk = 0, nFail = 0;
try {
  const queue = targets.filter(([slug]) => !(RESUME && VIEWS.every((_, i) => existsSync(path.join(OUT, slug + '-' + (i + 1) + '.png')))));
  for (const [slug] of targets) if (!queue.find((q) => q[0] === slug)) console.log('[skip] ' + slug);
  let qi = 0;
  const worker = async () => {
    while (qi < queue.length) {
      const [slug, label] = queue[qi++];
      console.log('[capture] ' + slug + ' ...');
      const rec = await captureSlug(browser, slug, label);
      const idx = log.entries.findIndex((e) => e.slug === slug);
      if (idx >= 0) log.entries[idx] = rec; else log.entries.push(rec);
      writeFileSync(logFile, JSON.stringify({ updatedAt: new Date().toISOString(), entries: log.entries }, null, 1));
      writeFileSync(path.join(OUT, 'index.md'), writeIndex(path.join(OUT, 'index.md'), log.entries));
      if (rec.ok) { nOk++; console.log('OK ' + slug + ' ' + (rec.totalMs / 1000).toFixed(1) + 's elems=' + rec.elements + ' ready=' + ((rec.readyMs || 0) / 1000).toFixed(1) + 's'); }
      else { nFail++; console.log('FAIL ' + slug + ' ' + (rec.error || '')); }
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, () => worker()));
} finally {
  try { await browser.close(); } catch (e) {}
}
console.log('[done] ok=' + nOk + ' fail=' + nFail + ' out=' + OUT);
process.exit(nFail ? 1 : 0);
