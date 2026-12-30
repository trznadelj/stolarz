#!/usr/bin/env node
// Generuje miniatury pomieszczeń przykładowych (public/icons/rooms/<slug>.png) w headless Chrome/Edge.
// Każdy przykład wczytuje się w trybie ?room-icon=<slug> (widok 3/4, ściana i drzwi od strony kamery ukryte).
// Wymaga: npm i -D puppeteer-core
// Użycie:  node scripts/render-room-icons.mjs
// Filtr:   ROOM_ICONS=salon,kuchnia node scripts/render-room-icons.mjs
// Kadry:   ROOM_ICON_SHOTS=detail,wide node scripts/render-room-icons.mjs — dodatkowo <slug>-detail.png / <slug>-wide.png (biblioteka kadrów S476)
// Przeglądarka: BROWSER_PATH albo EDGE_PATH (domyślnie Chrome/Edge w standardowej lokalizacji).

import { launch } from 'puppeteer-core';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');
const OUT = path.join(PUBLIC, 'icons', 'rooms');
const CANDIDATES = [
  process.env.BROWSER_PATH,
  process.env.EDGE_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
].filter(Boolean);
const BROWSER = CANDIDATES.find((p) => existsSync(p));
if (!BROWSER) { console.error('Brak przeglądarki (ustaw BROWSER_PATH).'); process.exit(2); }

const WIDTH = 900, HEIGHT = 625;
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.json': 'application/json', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.wasm': 'application/wasm'
};

const srv = createServer(async (req, res) => {
  let p = decodeURIComponent((req.url || '/').split('?')[0]);
  if (p === '/') p = '/index.html';
  const fp = path.normalize(path.join(PUBLIC, p));
  if (!fp.startsWith(PUBLIC) || !existsSync(fp)) { res.writeHead(404); res.end('404'); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream', 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' });
  res.end(await readFile(fp));
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const port = srv.address().port;

// Lista przykładów z ROOM_IMAGES w public/app.js (kolejność jak w aplikacji).
const appSrc = await readFile(path.join(PUBLIC, 'app.js'), 'utf8');
const m = appSrc.match(/const ROOM_IMAGES = \{([^}]*)\}/);
const allSlugs = m ? Array.from(m[1].matchAll(/:\s*'([^']+)'/g)).map((x) => x[1]) : [];
if (!allSlugs.length) allSlugs.push('nowe', 'salon', 'sypialnia', 'biuro', 'przedpokoj', 'lazienka', 'garaz', 'poddasze', 'poddasze-szafa', 'kuchnia', 'pralnia', 'nastolatek', 'salon2');
if (!allSlugs.includes('mieszkanie')) allSlugs.push('mieszkanie'); // kafelek "Mieszkanie w bloku" (poza ROOM_IMAGES)
// S241b: kafelki przykładów kuchni (poza ROOM_IMAGES) — osobne miniatury w ?room-icon=<slug>.
for (const s of ['kuchnia-szawlowa', 'kuchnia-wow', 'kuchnia-ref-01', 'kuchnia-ref-02', 'kuchnia-ref-03', 'kuchnia-ref-04', 'kuchnia-ref-05', 'kuchnia-ref-06', 'kuchnia-ref-07', 'kuchnia-ref-08', 'kuchnia-ref-09', 'kuchnia-ref-10']) if (!allSlugs.includes(s)) allSlugs.push(s);
const filter = (process.env.ROOM_ICONS || '').split(',').map((s) => s.trim()).filter(Boolean);
const slugs = filter.length ? allSlugs.filter((s) => filter.includes(s)) : allSlugs;
// S476: kadry z biblioteki scen (public/js/shot-library.js) — domyślnie tylko kadr podstawowy (hero), bez zmiany istniejących ikon.
const shotKinds = (process.env.ROOM_ICON_SHOTS || '').split(',').map((s) => s.trim()).filter(Boolean);
const jobs = slugs.flatMap((slug) => (shotKinds.length ? [''].concat(shotKinds) : ['']).map((shot) => ({ slug, shot })));

await mkdir(OUT, { recursive: true });
const browser = await launch({
  executablePath: BROWSER,
  headless: 'new',
  protocolTimeout: Math.max(600000, Number(process.env.ROOM_ICON_PROTOCOL_TIMEOUT || 0) || 0), // S311: screenshot pod SwiftShader bywa wolny
  args: ['--no-sandbox', '--use-gl=angle', '--enable-unsafe-swiftshader', '--window-size=' + WIDTH + ',' + HEIGHT]
});
let failed = false;
try {
  for (const { slug, shot } of jobs) {
    // Świeża karta na każdy przykład - zwalnia pamięć WebGL po ciężkich scenach.
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (e) => { errors.push(e.message); console.error('  pageerror ' + slug + ': ' + e.message); });
    page.on('crash', () => console.error('  crash ' + slug));
    page.on('console', (m) => { if (m.type() === 'error') console.error('  console.error ' + slug + ': ' + m.text().slice(0, 300)); });
    try {
      await page.setViewport({ width: WIDTH, height: HEIGHT, deviceScaleFactor: 1 });
      const navTimeout = Math.max(30000, Number(process.env.ROOM_ICON_NAV_TIMEOUT || 0) || 240000);
      await page.goto('http://127.0.0.1:' + port + '/?room-icon=' + encodeURIComponent(slug) + (shot ? '&shot=' + encodeURIComponent(shot) : ''), { waitUntil: 'domcontentloaded', timeout: navTimeout });
      // Polling z Node (evaluate) — przy ciężkich scenach i wolnym rAF in-page waitForFunction potrafi nie zdążyć.
      let iconReady = false;
      const readyTimeout = Math.max(60000, Number(process.env.ROOM_ICON_TIMEOUT || 0) || 240000);
      const deadline = Date.now() + readyTimeout;
      while (Date.now() < deadline) {
        try { if (await page.evaluate(() => window.__roomIconReady === true)) { iconReady = true; break; } } catch (e2) {}
        await new Promise((r) => setTimeout(r, 500));
      }
      if (!iconReady) {
        try { console.error('  state ' + slug + ': ' + JSON.stringify(await page.evaluate(() => ({ frames: window.__roomIconFrames, ready: window.__roomIconReady })))); } catch (e2) {}
        console.error('FAIL ' + slug + ': scena nie jest gotowa (timeout ' + readyTimeout + ' ms)' + (errors.length ? ' błędy: ' + errors.slice(0, 2).join(' | ') : ''));
        failed = true;
        continue;
      }
      await new Promise((r) => setTimeout(r, 500));
      // S311: zatrzymaj pętlę rAF przed zrzutem — inaczej screenshot canvasu (WebGL/SwiftShader) potrafi czekać minutami.
      await page.evaluate(() => { window.__roomIconPause = true; });
      await new Promise((r) => setTimeout(r, 300));
      const canvas = await page.$('#canvas');
      if (!canvas) { console.error('brak #canvas dla ' + slug); failed = true; continue; }
      const shotLabel = slug + (shot ? ':' + shot : '');
      await canvas.screenshot({ path: path.join(OUT, slug + (shot ? '-' + shot : '') + '.png') });
      console.log('ok', shotLabel, errors.length ? '(błędy: ' + errors.slice(0, 2).join(' | ') + ')' : '');
    } catch (e) {
      console.error('FAIL ' + slug + ': ' + (e && e.message));
      failed = true;
    } finally {
      await page.close().catch(() => {});
    }
  }
} finally {
  // S298: browser.close() w headless Chromium potrafi wisieć - kończymy z twardym limitem
  const bp = (typeof browser.process === 'function') ? browser.process() : null;
  await Promise.race([browser.close().catch(() => {}), new Promise((r) => setTimeout(r, 5000))]);
  try { if (bp && !bp.killed) bp.kill('SIGKILL'); } catch (e) {}
  try { srv.close(); if (typeof srv.closeAllConnections === 'function') srv.closeAllConnections(); } catch (e) {}
}
console.log(failed ? '\nROOM ICONS: FAIL' : '\nROOM ICONS: OK');
process.exit(failed ? 1 : 0);
