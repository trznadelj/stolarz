// @browser
// S452: testy przeglądarkowe (headless Chrome): auto-restore szkicu po reloadzie + bezpieczniki,
// pola wysokość/szerokość, grubość blatu 30 mm nadpisująca preset (z zapisem).
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch } from 'puppeteer-core';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PUBLIC = path.join(ROOT, 'public');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json', '.hdr': 'application/octet-stream', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.ico': 'image/x-icon' };
const CANDIDATES = [process.env.BROWSER_PATH, process.env.CHROME_PATH, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'].filter(Boolean);
const BROWSER = CANDIDATES.find((p) => existsSync(p));
let srv = null, browser = null, base = '';
before(async () => {
  assert.ok(BROWSER, 'brak Chrome/Edge');
  srv = createServer(async (req, res) => {
    let p = decodeURIComponent((req.url || '/').split('?')[0]);
    if (p === '/api/health') { res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"ok":false}'); return; }
    if (p === '/') p = '/index.html';
    const fp = path.normalize(path.join(PUBLIC, p));
    if (!fp.startsWith(PUBLIC) || !existsSync(fp)) { res.writeHead(404); res.end('404'); return; }
    res.writeHead(200, { 'content-type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream', 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' });
    res.end(await readFile(fp));
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  base = 'http://127.0.0.1:' + srv.address().port;
  browser = await launch({ executablePath: BROWSER, headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--enable-unsafe-swiftshader', '--window-size=1500,900'] });
});
after(async () => { if (browser) await browser.close(); if (srv) srv.close(); });

async function newPage(url) {
  const page = await browser.newPage();
  page.setDefaultNavigationTimeout(180000);
  await page.setViewport({ width: 1500, height: 900 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__stolarzBooted === true, { timeout: 180000 });
  await new Promise((r) => setTimeout(r, 400));
  return { page, errors };
}

test('S452 P0: komoda zapisuje się, po reloadzie wraca automatycznie (bez dublowania), ?new=1 nie przywraca', { timeout: 360000 }, async () => {
  const { page, errors } = await newPage(base + '/');
  await page.evaluate(async () => {
    try { localStorage.clear(); localStorage.setItem('stolarz-intro-done', '1'); } catch (e) {}
    document.querySelectorAll('.overlay').forEach((o) => o.classList.add('hidden'));
    const store = await import('./js/store.js');
    const templates = await import('./js/templates.js');
    store.setRoom({ width: 4000, height: 2500, depth: 3500 });
    store.setOpenings([]);
    templates.applyTemplate('komoda', { width: 1000, height: 800, depth: 420 }, { atX: 650, atZ: 0, noHook: true });
    store.state.name = 'MOJ-SZKIC-KOMODA';
    store.hooks.afterStateChange && store.hooks.afterStateChange();
    store.hooks.draftSoon && store.hooks.draftSoon();
  });
  await new Promise((r) => setTimeout(r, 900));
  const saved = await page.evaluate(async () => {
    const store = await import('./js/store.js');
    const d = JSON.parse(localStorage.getItem('stolarz_draft') || 'null');
    return { n: store.state.elements.length, dN: d && d.elements ? d.elements.length : 0, name: d && d.name };
  });
  assert.ok(saved.n > 10 && saved.dN === saved.n, 'draft zapisany: ' + JSON.stringify(saved));
  await page.close();

  const r = await newPage(base + '/');
  const freshReload = await r.page.evaluate(async () => {
    const store = await import('./js/store.js');
    return { n: store.state.elements.length, toast: !!document.getElementById('toast-undo') };
  });
  assert.equal(freshReload.n, 0, 'S539: po reloadzie nic sie nie laduje automatycznie (pusty pokoj)');
  assert.equal(freshReload.toast, true, 'S539: jest toast z przyciskiem "Przywroc"');
  assert.equal(await acceptDraftRestore(r.page), true, 'klik "Przywroc" dziala');
  const afterReload = await r.page.evaluate(async () => {
    const store = await import('./js/store.js');
    const d = JSON.parse(localStorage.getItem('stolarz_draft') || 'null');
    return { n: store.state.elements.length, name: store.state.name, dN: d && d.elements ? d.elements.length : 0, undo: store.undoStack.length };
  });
  assert.equal(afterReload.n, saved.n, 'po "Przywroc" wczytany projekt (bez dubli)');
  assert.equal(afterReload.name, 'MOJ-SZKIC-KOMODA', 'nazwa projektu wczytana');
  assert.equal(afterReload.dN, saved.n, 'szkic nie jest dublowany');
  assert.equal(afterReload.undo, 0, 'historia undo wyczyszczona po przywroceniu');
  await r.page.close();

  const n = await newPage(base + '/?new=1');
  const fresh = await n.page.evaluate(async () => {
    const store = await import('./js/store.js');
    const d = JSON.parse(localStorage.getItem('stolarz_draft') || 'null');
    return { n: store.state.elements.length, dN: d && d.elements ? d.elements.length : 0 };
  });
  assert.equal(fresh.n, 0, '?new=1 nie przywraca szkicu');
  assert.equal(fresh.dN, saved.n, 'szkic w localStorage nietknięty');
  assert.deepEqual(errors.filter((e) => !/404/.test(e)), [], 'brak błędów JS');
  await n.page.close();
});

test('S452 P0: ?demo= nie przywraca szkicu i nie nadpisuje go; sam kitchenRun wraca po reloadzie', { timeout: 360000 }, async () => {
  const { page, errors } = await newPage(base + '/?new=1');
  await page.evaluate(async () => {
    try { localStorage.clear(); localStorage.setItem('stolarz-intro-done', '1'); } catch (e) {}
    const store = await import('./js/store.js');
    const templates = await import('./js/templates.js');
    store.setRoom({ width: 4000, height: 2500, depth: 3500 });
    store.setOpenings([]);
    templates.applyTemplate('komoda', { width: 1000, height: 800, depth: 420 }, { atX: 650, atZ: 0, noHook: true });
    store.state.name = 'MOJ-SZKIC-DEMO';
    store.hooks.afterStateChange && store.hooks.afterStateChange();
    store.hooks.draftSoon && store.hooks.draftSoon();
  });
  await new Promise((r) => setTimeout(r, 900));
  const saved = await page.evaluate(async () => { const store = await import('./js/store.js'); return { n: store.state.elements.length }; });
  await page.goto(base + '/?demo=lazienka&mode=ustawianie', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__stolarzBooted === true, { timeout: 180000 });
  await new Promise((r) => setTimeout(r, 800));
  const demo = await page.evaluate(async () => {
    const store = await import('./js/store.js');
    const d = JSON.parse(localStorage.getItem('stolarz_draft') || 'null');
    return { n: store.state.elements.length, name: store.state.name, dN: d && d.elements ? d.elements.length : 0, dName: d && d.name };
  });
  assert.notEqual(demo.name, 'MOJ-SZKIC-DEMO', '?demo= nie przywraca użytkowego szkicu');
  assert.equal(demo.dName, 'MOJ-SZKIC-DEMO', 'demo nie nadpisuje szkicu użytkownika');
  assert.equal(demo.dN, saved.n, 'szkic użytkownika ma nadal tyle samo elementów');
  await page.close();

  // sam kitchenRun w szkicu (bez elementów 3D) — wraca po reloadzie
  const k = await newPage(base + '/?new=1');
  await k.page.evaluate(async () => {
    const store = await import('./js/store.js');
    const kitchen = await import('./js/kitchen.js');
    store.setState(store.emptyState('KUCHNIA-SAMA'));
    store.setRoom({ width: 4000, height: 2500, depth: 3500 });
    kitchen.setKitchenRun({ wall: 'back', wallLength: 3960, offset: 0, upperOffset: 0, ceilingHeight: 2500, material: 'm-white18', bodyMaterial: 'm-white18', topMaterial: 'm-sonoma18', items: [{ id: 'k1', type: 'base-door', width: 600, height: 720, depth: 560 }] });
    localStorage.setItem('stolarz_draft', JSON.stringify(store.serializeProject()));
  });
  await k.page.goto(base + '/', { waitUntil: 'domcontentloaded' });
  await k.page.waitForFunction(() => window.__stolarzBooted === true, { timeout: 180000 });
  await new Promise((r) => setTimeout(r, 400));
  assert.equal(await acceptDraftRestore(k.page), true, 'S539: toast + Przywroc po reloadzie');
  const kr = await k.page.evaluate(async () => {
    const store = await import('./js/store.js');
    return { items: store.state.kitchenRun && store.state.kitchenRun.items ? store.state.kitchenRun.items.length : 0, n: store.state.elements.length };
  });
  assert.equal(kr.items, 1, 'sam ciąg kuchni przywrócony po reloadzie');
  assert.equal(kr.n, 0, 'brak elementów 3D nadal OK');
  await k.page.close();
  assert.deepEqual(errors.filter((e) => !/404/.test(e)), [], 'brak błędów JS');
});

test('S452 P1: wysokość readonly nie podmienia szerokości; blat Laminat 38 → 30 mm działa i wraca po reloadzie', { timeout: 360000 }, async () => {
  const { page, errors } = await newPage(base + '/?new=1');
  await page.evaluate(async () => {
    try { localStorage.clear(); localStorage.setItem('stolarz-intro-done', '1'); } catch (e) {}
    document.querySelectorAll('.overlay').forEach((o) => o.classList.add('hidden'));
    const store = await import('./js/store.js');
    const kitchen = await import('./js/kitchen.js');
    kitchen.setKitchenRun({ wall: 'back', wallLength: 3960, offset: 0, upperOffset: 0, ceilingHeight: 2500, material: 'm-white18', bodyMaterial: 'm-white18', topMaterial: 'm-sonoma18', slope: { enabled: false, low: 1600, high: 2500, side: 'left', start: 0, len: 0 }, items: [{ id: 'k1', type: 'base-door', width: 600, height: 720, depth: 560 }] });
    kitchen.initKitchen(); kitchen.openKitchen();
  });
  await page.waitForSelector('#kd-canvas svg', { timeout: 30000 });
  await page.click('.kt-row[data-id="k1"] .kt-name');
  await new Promise((r) => setTimeout(r, 100));
  const hr = await page.$eval('#kt-sel-h', (el) => ({ readOnly: el.readOnly, disabled: el.disabled }));
  assert.equal(hr.readOnly, true, 'wysokość szafki dolnej readonly');
  assert.equal(hr.disabled, false, 'wysokość nie disabled');

  // realne wpisanie 800 w Wysokość nie może zmienić Szerokości
  await page.click('#kt-sel-h');
  await page.keyboard.type('800');
  await page.keyboard.press('Tab');
  await new Promise((r) => setTimeout(r, 120));
  let cur = await page.evaluate(async () => { const k = await import('./js/kitchen.js'); const it = k.getKitchenRun().items[0]; return { w: it.width, h: it.height }; });
  assert.equal(cur.w, 600, 'wpis w Wysokość nie zmienia szerokości');
  assert.equal(cur.h, 720, 'wysokość nadal 720');

  // szerokość 700 → w=700, h=720, tytuł 700×720
  await page.click('#kt-sel-w');
  await page.keyboard.down('Control');
  await page.keyboard.press('KeyA');
  await page.keyboard.up('Control');
  await page.keyboard.type('700');
  await page.keyboard.press('Tab');
  await new Promise((r) => setTimeout(r, 150));
  cur = await page.evaluate(async () => { const k = await import('./js/kitchen.js'); const it = k.getKitchenRun().items[0]; return { w: it.width, h: it.height, svg: document.querySelector('#kd-canvas svg').innerHTML }; });
  assert.equal(cur.w, 700, 'szerokość 700');
  assert.equal(cur.h, 720, 'wysokość 720');
  assert.ok(cur.svg.includes('700×720'), 'elewacja: tytuł 700×720');

  // grubość blatu Laminat 38 → 30
  await page.evaluate(() => { const el = document.getElementById('kt-blat-thickness'); if (!el) throw new Error('brak kt-blat-thickness'); el.value = '30'; el.dispatchEvent(new Event('change', { bubbles: true })); });
  await new Promise((r) => setTimeout(r, 120));
  const blat = await page.evaluate(async () => { const k = await import('./js/kitchen.js'); const r = k.getKitchenRun(); return { th: k.counterMetrics(r).thickness, svg: document.querySelector('#kd-canvas svg').innerHTML, custom: !!r.blatThicknessCustom, preset: r.blatPreset }; });
  assert.equal(blat.th, 30, 'grubość blatu 30 mm przy Laminacie 38');
  assert.equal(blat.custom, true, 'flaga nadpisania presetu');
  assert.equal(blat.preset, 'laminat38');
  assert.ok(blat.svg.includes('Blat 30'), 'elewacja: Blat 30');
  await new Promise((r) => setTimeout(r, 800));
  await page.close();

  const r2 = await newPage(base + '/');
  assert.equal(await acceptDraftRestore(r2.page), true, 'S539: toast + Przywroc po reloadzie');
  const rth = await r2.page.evaluate(async () => { const k = await import('./js/kitchen.js'); const r = k.getKitchenRun(); return { th: k.counterMetrics(r).thickness, custom: !!r.blatThicknessCustom, items: r.items ? r.items.length : 0, w: r.items && r.items[0] ? r.items[0].width : 0 }; });
  assert.equal(rth.items, 1, 'ciąg kuchni po reloadzie');
  assert.equal(rth.w, 700, 'szerokość 700 po reloadzie');
  assert.equal(rth.th, 30, 'grubość 30 mm zachowana po reloadzie');
  assert.equal(rth.custom, true, 'flaga nadpisania zachowana');
  await r2.page.close();
  assert.deepEqual(errors.filter((e) => !/404/.test(e)), [], 'brak błędów JS');
});

async function acceptDraftRestore(page) {
  const btn = await page.$('#toast-undo');
  if (!btn) return false;
  await btn.click();
  await new Promise((r) => setTimeout(r, 400));
  return true;
}
