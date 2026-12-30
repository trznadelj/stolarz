#!/usr/bin/env node
// S500: pomiar wydajności strony (baseline — bez optymalizacji).
// Headless Chrome/CDP przez puppeteer-core: czas do gotowej sceny, FPS (3s), renderer.info (draw calls/triangles),
// liczba requestów + transfer (gzip: encoded/transfer/decoded). Domyślnie mierzy staging LAN.
//
// Użycie:
//   node scripts/perf-probe.mjs                  # staging http://192.168.0.1:8090, 4 strony, FPS 3 s
//   node scripts/perf-probe.mjs --json            # wynik JSON na stdout
//   node scripts/perf-probe.mjs --md              # tabela markdown na stdout
//   node scripts/perf-probe.mjs --out perf.json   # zapisz JSON
//   opcje: --base URL  --fps 3  --timeout 180  --only mieszkanie  --browser PATH
// Env: PERF_BASE, BROWSER_PATH/CHROME_PATH, PERF_FPS.
import { existsSync, writeFileSync } from 'node:fs';
import { launch } from 'puppeteer-core';

const argv = process.argv.slice(2);
function arg(name, def) {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : def;
}
const BASE = (arg('--base', process.env.PERF_BASE || 'http://192.168.0.1:8090')).replace(/\/$/, '');
const FPS_SEC = Number(arg('--fps', process.env.PERF_FPS || 3)) || 3;
const WAIT_TIMEOUT = Number(arg('--timeout', 180)) * 1000;
const JSON_OUT = argv.includes('--json');
const MD_OUT = argv.includes('--md');
const OUT_FILE = arg('--out', '');
const ALL_TARGETS = [
  { name: 'Strona główna (pusty pokój)', path: '/', demo: false },
  { name: '?demo=kuchnia-wow', path: '/?demo=kuchnia-wow', demo: true },
  { name: '?demo=kuchnia-ref-01', path: '/?demo=kuchnia-ref-01', demo: true },
  { name: '?demo=mieszkanie', path: '/?demo=mieszkanie', demo: true }
];
const ONLY = arg('--only', '');
const TV = argv.includes('--tv') || process.env.PERF_TV === '1';
const TARGETS = ONLY ? ALL_TARGETS.filter((t) => t.name.toLowerCase().includes(ONLY.toLowerCase()) || t.path.includes(ONLY)) : ALL_TARGETS;

function findBrowser() {
  const cands = [
    arg('--browser', ''), process.env.BROWSER_PATH, process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'
  ].filter(Boolean);
  return cands.find((p) => existsSync(p)) || null;
}

function kb(n) { return Math.round((Number(n || 0) / 1024) * 10) / 10; }

async function probeTarget(browser, base, target, fpsSec) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 });
  const cdp = await page.createCDPSession();
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  try { await page.setBypassServiceWorker(true); } catch (e) {}
  const url = base + target.path + (TV ? (target.path.includes('?') ? '&' : '?') + 'tv=1' : '');
  const t0 = Date.now();
  let httpStatus = null;
  try {
    const resp = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: WAIT_TIMEOUT });
    httpStatus = resp ? resp.status() : null;
    await page.waitForFunction(async (isDemo) => {
      try {
        const st = await import('/js/store.js');
        if (!st || !st.state) return false;
        const sp = document.getElementById('splash');
        const hidden = !sp || sp.classList.contains('splash-hide') || sp.hidden || getComputedStyle(sp).display === 'none';
        if (!hidden) return false;
        const sc = await import('/js/scene.js');
        if (!sc || !sc.renderer) return false;
        if (isDemo && (st.state.elements || []).length < 20) return false;
        return true;
      } catch (e) { return false; }
    }, { timeout: WAIT_TIMEOUT, polling: 100 }, target.demo);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
    const readyMs = await page.evaluate(() => performance.now());
    const nav = await page.evaluate(() => {
      const n = performance.getEntriesByType('navigation')[0];
      return n ? { ttfb: Math.round(n.responseStart), dcl: Math.round(n.domContentLoadedEventEnd), load: Math.round(n.loadEventEnd), transfer: n.transferSize || 0, encoded: n.encodedBodySize || 0, decoded: n.decodedBodySize || 0 } : null;
    });
    const fps = await page.evaluate(async (ms) => new Promise((res) => {
      let frames = 0, maxDelta = 0, last = performance.now();
      const start = last;
      const tick = (t) => {
        frames++;
        const dt = t - last; if (dt > maxDelta) maxDelta = dt; last = t;
        if (t - start >= ms) res({ fps: Math.round((frames * 1000 / (t - start)) * 10) / 10, frames, elapsedMs: Math.round(t - start), maxFrameMs: Math.round(maxDelta * 10) / 10 });
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }), fpsSec * 1000);
    const info = await page.evaluate(async () => {
      const sc = await import('/js/scene.js');
      const R = sc.renderer;
      const r = R.info && R.info.render ? { calls: R.info.render.calls, triangles: R.info.render.triangles, lines: R.info.render.lines, points: R.info.render.points } : null;
      const m = R.info && R.info.memory ? { geometries: R.info.memory.geometries, textures: R.info.memory.textures } : null;
      let elements = 0;
      try { const st = await import('/js/store.js'); elements = (st.state.elements || []).length; } catch (e) {}
      return { render: r, memory: m, elements, pixelRatio: R.getPixelRatio ? R.getPixelRatio() : null, toneMapping: R.toneMapping };
    });
    const resources = await page.evaluate(() => performance.getEntriesByType('resource').map((e) => ({
      name: e.name.replace(location.origin, ''),
      type: e.initiatorType,
      transfer: e.transferSize || 0,
      encoded: e.encodedBodySize || 0,
      decoded: e.decodedBodySize || 0
    })));
    const sum = (key) => resources.reduce((a, r) => a + (Number(r[key]) || 0), 0);
    const req = {
      count: 1 + resources.length,
      transfer: (nav ? nav.transfer : 0) + sum('transfer'),
      encoded: (nav ? nav.encoded : 0) + sum('encoded'),
      decoded: (nav ? nav.decoded : 0) + sum('decoded'),
      jsCount: resources.filter((r) => /\.m?js(\?|$)/.test(r.name)).length,
      cssCount: resources.filter((r) => /\.css(\?|$)/.test(r.name)).length
    };
    req.gzipSavedPct = req.decoded > 0 ? Math.round((1 - req.encoded / req.decoded) * 1000) / 10 : null;
    return {
      target: target.name, path: target.path, url, httpStatus,
      readyMs: Math.round(readyMs), nav,
      fps, fpsSec,
      render: info.render, memory: info.memory, elements: info.elements,
      pixelRatio: info.pixelRatio, toneMapping: info.toneMapping,
      requests: req,
      resources,
      wallMs: Date.now() - t0
    };
  } catch (e) {
    return { target: target.name, path: target.path, url, httpStatus, error: String(e && e.message || e), wallMs: Date.now() - t0 };
  } finally {
    try { await page.close(); } catch (e) {}
  }
}

function markdownTable(res) {
  const rows = res.targets.map((r) => {
    if (r.error) return '| ' + r.target + ' | BŁĄD: ' + r.error.replace(/\|/g, '/').slice(0, 80) + ' | - | - | - | - | - | - |';
    return '| ' + r.target + ' | ' + r.readyMs + ' | ' + (r.nav ? r.nav.dcl : '?') + ' / ' + (r.nav ? r.nav.load : '?') + ' | ' + r.fps.fps + ' (' + r.fps.maxFrameMs + ' ms max) | ' + (r.render ? r.render.calls : '?') + ' | ' + (r.render ? r.render.triangles : '?') + ' | ' + r.requests.count + ' | ' + kb(r.requests.transfer) + ' | ' + kb(r.requests.decoded) + ' | ' + (r.requests.gzipSavedPct == null ? '?' : r.requests.gzipSavedPct + '%') + ' |';
  });
  return ['| Strona | Gotowa scena (ms) | DCL/Load (ms) | FPS (3s) | draw calls | triangles | requesty | transfer gzip (KB) | decoded (KB) | gzip% |',
    '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|',
    ...rows].join('\n');
}

async function main() {
  const exe = findBrowser();
  if (!exe) { console.error('perf-probe: brak Chrome/Edge (ustaw BROWSER_PATH/--browser)'); process.exit(2); }
  let swVersion = null;
  try { const r = await fetch(BASE + '/sw.js'); const t = await r.text(); const m = t.match(/stolarz-[0-9-]+/); swVersion = m ? m[0] : null; } catch (e) {}
  const browser = await launch({
    executablePath: exe,
    headless: 'new',
    args: ['--no-sandbox', '--ignore-certificate-errors', '--window-size=1280,800', '--hide-scrollbars', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--no-first-run', '--no-default-browser-check']
  });
  const out = { timestamp: new Date().toISOString(), base: BASE, swVersion, browser: exe, fpsSec: FPS_SEC, targets: [] };
  try {
    for (const t of TARGETS) {
      if (!JSON_OUT && !MD_OUT) console.error('[perf-probe] ' + t.name + ' ...');
      out.targets.push(await probeTarget(browser, BASE, t, FPS_SEC));
      if (OUT_FILE) writeFileSync(OUT_FILE, JSON.stringify(out, null, 2));
    }
  } finally {
    try { await browser.close(); } catch (e) {}
  }
  if (OUT_FILE) writeFileSync(OUT_FILE, JSON.stringify(out, null, 2));
  if (JSON_OUT) console.log(JSON.stringify(out, null, 2));
  else if (MD_OUT) console.log(markdownTable(out));
  else {
    console.log('=== perf-probe ' + BASE + ' sw=' + (swVersion || '?') + ' (' + new Date().toISOString() + ')');
    console.log(markdownTable(out));
  }
}
main().catch((e) => { console.error('perf-probe:', e && e.stack || e); process.exit(1); });
