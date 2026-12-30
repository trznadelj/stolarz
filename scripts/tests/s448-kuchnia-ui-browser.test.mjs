// @browser
// S448: test przeglądarkowy (headless Chrome) — każda poprawiona kontrolka edytora 2D kuchni
// realnie zmienia elewację SVG i zapisuje szkic (localStorage stolarz_draft).
import test from 'node:test';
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
const CANDIDATES = [
  process.env.BROWSER_PATH, process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
].filter(Boolean);
const BROWSER = CANDIDATES.find((p) => existsSync(p));

test('S448: edytor 2D kuchni w przeglądarce — zmiany elewacji i zapis szkicu', { timeout: 180000 }, async () => {
  assert.ok(BROWSER, 'brak Chrome/Edge');
  const srv = createServer(async (req, res) => {
    let p = decodeURIComponent((req.url || '/').split('?')[0]);
    if (p === '/api/health') { res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"ok":false}'); return; }
    if (p === '/') p = '/index.html';
    const fp = path.normalize(path.join(PUBLIC, p));
    if (!fp.startsWith(PUBLIC) || !existsSync(fp)) { res.writeHead(404); res.end('404'); return; }
    res.writeHead(200, { 'content-type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream', 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' });
    res.end(await readFile(fp));
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  const browser = await launch({ executablePath: BROWSER, headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--enable-unsafe-swiftshader', '--window-size=1500,900'] });
  const errors = [];
  try {
    const page = await browser.newPage();
    page.setDefaultNavigationTimeout(120000);
    await page.setViewport({ width: 1500, height: 900 });
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
    await page.goto('http://127.0.0.1:' + port + '/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__stolarzBooted === true, { timeout: 120000 });
    await page.evaluate(async () => {
      const store = await import('./js/store.js');
      const kitchen = await import('./js/kitchen.js');
      if (store.setReadOnly) store.setReadOnly(false);
      if (store.clearHistory) store.clearHistory();
      store.setRoom({ width: 4000, height: 2500, depth: 3500 });
      store.setOpenings([]);
      kitchen.setKitchenRun({
        wall: 'back', wallLength: 3960, offset: 0, upperOffset: 0, ceilingHeight: 2500,
        material: 'm-white18', bodyMaterial: 'm-white18', topMaterial: 'm-sonoma18',
        slope: { enabled: false, low: 1600, high: 2500, side: 'left', start: 0, len: 0 },
        items: [
          { id: 'k1', type: 'base-door', width: 600, height: 720, depth: 560 },
          { id: 'w1', type: 'wall-door', width: 600, height: 700, depth: 320 }
        ]
      });
      kitchen.initKitchen();
      kitchen.openKitchen();
      try { localStorage.removeItem('stolarz_draft'); } catch (e) {}
    });
    await page.waitForSelector('#kd-canvas svg', { timeout: 20000 });
    const svgNow = () => page.evaluate(() => document.querySelector('#kd-canvas svg').innerHTML);
    const clickRow = async (id) => { await page.click('.kt-row[data-id="' + id + '"] .kt-name'); await new Promise((r) => setTimeout(r, 30)); };
    const setVal = async (id, v) => {
      await page.evaluate((id, v) => {
        const el = document.getElementById(id);
        if (!el) throw new Error('brak kontrolki #' + id);
        if (el.type === 'checkbox') el.checked = !!v; else el.value = String(v);
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }, id, v);
      await new Promise((r) => setTimeout(r, 30));
    };
    const saved = async () => page.evaluate(() => { try { return JSON.parse(localStorage.getItem('stolarz_draft') || 'null'); } catch (e) { return null; } });
    const waitSave = () => new Promise((r) => setTimeout(r, 700));
    const kdata = (d) => {
      const k = d && d.kitchenRun;
      return k || null;
    };

    // P1: wysokość szafki dolnej — pole zablokowane z komunikatem (720 mm)
    await clickRow('k1');
    const hRO = await page.$eval('#kt-sel-h', (el) => ({ readOnly: el.readOnly, disabled: el.disabled }));
    assert.equal(hRO.readOnly, true, 'kt-sel-h tylko do odczytu dla szafki dolnej');
    assert.equal(hRO.disabled, false, 'pole nie jest disabled (fokus nie ucieka na szerokość)');
    assert.equal(await page.evaluate(() => !!document.querySelector('.kt-height-locked')), true, 'komunikat o stałej wysokości');
    const sBase = await svgNow();

    // P1: drzwi 0 = otwarte półki
    await setVal('kt-sel-doors', 0);
    const sDoors0 = await svgNow();
    assert.notEqual(sDoors0, sBase, 'drzwi 0 zmieniają elewację');
    assert.ok(sDoors0.includes('data-doors="0"'), 'SVG: data-doors=0');
    await waitSave();
    let d = await saved();
    assert.ok(d && kdata(d) && kdata(d).items.find((i) => i.id === 'k1').doors === 0, 'zapis: doors=0 w szkicu');

    // powrót do 2 drzwi
    await setVal('kt-sel-doors', 2);
    assert.ok((await svgNow()).includes('data-doors="2"'), 'powrót do 2 drzwi');
    await waitSave();

    // P2: styl frontu — nadpisanie shaker i wykończenie gloss widoczne w 2D
    const sFlat = await svgNow();
    await setVal('kt-sel-frontstyle', 'shaker');
    const sShaker = await svgNow();
    assert.notEqual(sShaker, sFlat, 'styl shaker zmienia elewację');
    assert.ok(sShaker.includes('data-style="shaker"'), 'SVG: shaker');
    await setVal('kt-sel-finish', 'gloss');
    const sGloss = await svgNow();
    assert.ok(sGloss.includes('kt-finish-gloss') && sGloss.includes('data-finish="gloss"'), 'SVG: połysk');
    assert.equal(await page.evaluate(() => !!document.querySelector('.kt-override')), true, 'komunikat nadpisania');
    await waitSave();
    d = await saved();
    let it1 = kdata(d).items.find((i) => i.id === 'k1');
    assert.equal(it1.frontStyle, 'shaker', 'zapis: frontStyle=shaker');
    assert.equal(it1.finish, 'gloss', 'zapis: finish=gloss');

    // globalny styl ciągu → flat nie zmienia szafki z nadpisaniem; po „Jak w ciągu” dziedziczy
    await page.select('#kt-front-style', 'flat');
    await new Promise((r) => setTimeout(r, 30));
    assert.ok((await svgNow()).includes('data-style="shaker"'), 'override wygrywa nad stylem ciągu');
    await setVal('kt-sel-frontstyle', '');
    const sInherit = await svgNow();
    assert.equal(sInherit.includes('data-style="shaker"'), false, 'po „Jak w ciągu” szafka dziedziczy flat');
    assert.notEqual(sInherit, sGloss, 'zmiana nadpisania zmienia elewację');
    await waitSave();

    // P2: materiały w elewacji + brak duplikatu kt-mat-body
    assert.equal(await page.evaluate(() => !!document.querySelector('#kt-mat-body')), false, 'brak duplikatu kt-mat-body');
    const sMat0 = await svgNow();
    await setVal('kt-mat-all', 'm-grafit18');
    const sMat1 = await svgNow();
    assert.notEqual(sMat1, sMat0, 'materiał korpusów zmienia elewację');
    assert.ok(sMat1.includes('data-body-material="m-grafit18"'), 'SVG: materiał korpusu');
    await setVal('kt-mat-top', 'm-grafit18');
    const sMat2 = await svgNow();
    assert.ok(sMat2.includes('data-top-material="m-grafit18"'), 'SVG: materiał blatu');
    await waitSave();
    d = await saved();
    assert.equal(kdata(d).material, 'm-grafit18', 'zapis: materiał kuchni');
    assert.equal(kdata(d).topMaterial, 'm-grafit18', 'zapis: materiał blatu');

    // P1: blat — ręczny wpis 30 mm nadpisuje preset Laminat 38; zmiana presetu resetuje
    assert.equal(await page.$eval('#kt-blat-thickness', (el) => el.disabled), false, 'laminat: pole grubości aktywne');
    assert.equal(await page.evaluate(() => !!document.querySelector('.kt-blat-free')), true, 'podpowiedź o nadpisaniu presetu');
    await setVal('kt-blat-thickness', 30);
    assert.ok((await svgNow()).includes('Blat 30'), 'Laminat 38 → 30 mm działa w elewacji');
    await waitSave();
    d = await saved();
    assert.equal(kdata(d).topThickness, 30, 'zapis: grubość blatu 30');
    assert.equal(kdata(d).blatThicknessCustom, true, 'zapis: nadpisanie presetu');
    await setVal('kt-blat-preset', 'drewno40');
    assert.ok((await svgNow()).includes('Blat 40'), 'preset drewno40 resetuje grubość do 40');
    await setVal('kt-blat-thickness', 30);
    const sBlat = await svgNow();
    assert.ok(sBlat.includes('Blat 30'), 'elewacja pokazuje Blat 30');
    await waitSave();
    d = await saved();
    assert.equal(kdata(d).topThickness, 30, 'zapis: grubość blatu 30');
    assert.equal(kdata(d).blatPreset, 'drewno40', 'zapis: preset drewno40');

    // P1/P2: wysokość szafki wiszącej, upperOffset, skos
    await clickRow('w1');
    const sWall0 = await svgNow();
    assert.equal(await page.$eval('#kt-sel-h', (el) => el.disabled), false, 'wysokość szafki wiszącej edytowalna');
    await setVal('kt-sel-h', 500);
    const sWall1 = await svgNow();
    assert.notEqual(sWall1, sWall0, 'zmiana wysokości wiszącej zmienia elewację');
    await waitSave();
    d = await saved();
    assert.equal(kdata(d).items.find((i) => i.id === 'w1').height, 500, 'zapis: wysokość 500');
    await setVal('kt-upper-offset', 300);
    const sOff = await svgNow();
    assert.notEqual(sOff, sWall1, 'upperOffset zmienia elewację');
    await waitSave();
    d = await saved();
    assert.equal(kdata(d).upperOffset, 300, 'zapis: upperOffset 300');
    await page.evaluate(() => { const el = document.getElementById('kt-slope-on'); el.checked = true; el.dispatchEvent(new Event('change', { bubbles: true })); });
    await new Promise((r) => setTimeout(r, 30));
    const sSlope = await svgNow();
    assert.notEqual(sSlope, sOff, 'skos zmienia elewację');
    await setVal('kt-slope-low', 1500);
    assert.notEqual(await svgNow(), sSlope, 'zmiana wysokości skosu zmienia elewację');
    await waitSave();
    d = await saved();
    assert.equal(kdata(d).slope.enabled, true, 'zapis: skos włączony');
    assert.equal(kdata(d).slope.low, 1500, 'zapis: skos low 1500');

    const realErrors = errors.filter((e) => !/favicon|api\/health|net::ERR|Failed to load resource.*404/.test(e));
    assert.deepEqual(realErrors, [], 'brak błędów konsoli: ' + realErrors.join(' | '));
  } finally {
    await browser.close();
    srv.close();
  }
});
