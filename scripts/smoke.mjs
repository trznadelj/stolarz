#!/usr/bin/env node
// Smoke test regresyjny Stolarza: serwer statyczny + headless Chrome/Edge.
// Użycie: node scripts/smoke.mjs [--shot plik.png]
// Wymaga: npm i -D puppeteer-core. Przeglądarka: BROWSER_PATH albo Edge/Chrome w domyślnej lokalizacji.

import { launch } from 'puppeteer-core';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.glb': 'model/gltf-binary',
  '.ico': 'image/x-icon'
};
const CANDIDATES = [
  process.env.BROWSER_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
].filter(Boolean);
const BROWSER = CANDIDATES.find((p) => existsSync(p));
if (!BROWSER) { console.error('Brak przeglądarki (ustaw BROWSER_PATH).'); process.exit(2); }

const shotArg = process.argv.indexOf('--shot');
const shotPath = shotArg > 0 ? process.argv[shotArg + 1] : null;

const srv = createServer(async (req, res) => {
  let p = decodeURIComponent((req.url || '/').split('?')[0]);
  if (p === '/') p = '/index.html';
  const fp = path.normalize(path.join(PUBLIC, p));
  if (!fp.startsWith(PUBLIC) || !existsSync(fp)) { res.writeHead(404); res.end('404'); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream' });
  res.end(await readFile(fp));
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const port = srv.address().port;

const errors = [];
const missing = [];
let failed = false;
const check = (cond, msg) => { console.log((cond ? 'ok   ' : 'FAIL ') + msg); if (!cond) failed = true; };

const browser = await launch({ executablePath: BROWSER, headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--enable-unsafe-swiftshader', '--window-size=1500,900'] });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1500, height: 900 });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('PAGEERR: ' + e.message));
  page.on('response', (r) => { if (r.status() >= 400) missing.push(r.status() + ' ' + r.url()); });

  await page.goto('http://127.0.0.1:' + port + '/', { waitUntil: 'networkidle2', timeout: 60000 });
  await new Promise((r) => setTimeout(r, 800));
  check(!!(await page.$('#canvas')), 'strona startowa i canvas');

  // próbka Kuchnia
  await page.click('#btn-intro-sample');
  await new Promise((r) => setTimeout(r, 1800));

  const run = (cmd) => page.evaluate((c) => {
    const inp = document.getElementById('cmd-input');
    inp.value = c;
    inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    return document.getElementById('cmd-output').textContent;
  }, cmd);

  const ls0 = await run('ls');
  check(/elem/.test(ls0), 'komenda ls: ' + ls0);

  // ołówek: narysuj prostokąt na blacie w widoku z góry (próbka Kuchnia)
  await run('view top');
  await new Promise((r) => setTimeout(r, 300));
  const beforePencil = await run('ls');
  // punkt na największej poziomej płycie (blat w kuchni) — wyznaczony z kamery, nie sztywne piksele
  const pt = await page.evaluate(async () => {
    const st = await import('/js/store.js'); const sc = await import('/js/scene.js'); const THREE = await import('three');
    let best = null, area = 0;
    st.state.elements.forEach((e) => {
      if (e.type !== 'panel') return;
      const rx = Math.abs(e.transform.rx || 0);
      const flat = Math.abs(rx - Math.PI / 2) < 0.06;
      const a = (e.width || 0) * (e.height || 0);
      if (flat && a > area) { area = a; best = e; }
    });
    if (!best) return null;
    const v = new THREE.Vector3(best.transform.x, best.transform.y, best.transform.z).project(sc.camera);
    const cv = document.getElementById('canvas'); const r = cv.getBoundingClientRect();
    return { x: r.left + (v.x * 0.5 + 0.5) * r.width, y: r.top + (-v.y * 0.5 + 0.5) * r.height, name: best.name, w: best.width, h: best.height };
  });
  check(!!pt, 'ołówek: cel (blat) znaleziony' + (pt ? ' — ' + pt.name + ' ' + Math.round(pt.w) + '×' + Math.round(pt.h) : ''));
  await page.evaluate(() => document.getElementById('tool-pencil').click());
  if (pt) {
    await page.mouse.move(pt.x - 26, pt.y - 10);
    await page.mouse.down();
    await page.mouse.move(pt.x, pt.y, { steps: 4 });
    await page.mouse.move(pt.x + 26, pt.y + 10, { steps: 4 });
    await page.mouse.up();
  }
  await new Promise((r) => setTimeout(r, 500));
  const afterPencil = await run('ls');
  check(beforePencil !== afterPencil, 'ołówek: nowa płyta (' + beforePencil + ' -> ' + afterPencil + ')');

  // podstawowe komendy
  for (const cmd of ['view quad', 'view top', 'view persp', 'select panel 1', 'info', 'axis x', 'axis free', 'room 5000 2600 4000', 'sun 14 200', 'north 90']) {
    const out = await run(cmd);
    check(!!out && !/error/i.test(out), 'komenda: ' + cmd + ' -> ' + out.slice(0, 60));
  }

  // szablon + kreator
  await run('tpl szafka width=800');
  await run('select panel 1');
  const addShelf = await run('add shelf');
  check(/dodano/.test(addShelf), 'kreator: add shelf');
  const addDivider = await run('add divider');
  check(/dodano/.test(addDivider), 'kreator: add divider');

  if (shotPath) await page.screenshot({ path: shotPath });

  check(errors.length === 0, 'brak błędów konsoli' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  check(missing.length === 0, 'brak błędów 404' + (missing.length ? ': ' + [...new Set(missing)].slice(0, 5).join(' | ') : ''));
} catch (e) {
  console.error('FAIL wyjątek: ' + (e && e.message));
  failed = true;
} finally {
  await browser.close();
  srv.close();
}
console.log(failed ? '\nSMOKE: FAIL' : '\nSMOKE: OK');
process.exit(failed ? 1 : 0);
