// @browser
// S453: lista „Połączenia (N)” w panelu zestawu (headless Chrome) — wybór łącznika, zmiana typu z wiersza,
// przeliczenie otworów/BOM/CNC, undo i zapis szkicu; bez konieczności trafiania w łącznik w 3D.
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

test('S453: komoda → lista Połączenia → zmiana łącznika (confirmat→mimośród→confirmat→przelotowe), BOM/CNC/undo/zapis', { timeout: 240000 }, async () => {
  const page = await browser.newPage();
  page.setDefaultNavigationTimeout(180000);
  await page.setViewport({ width: 1500, height: 900 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base + '/?new=1', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__stolarzBooted === true, { timeout: 180000 });
  const setup = await page.evaluate(async () => {
    try { localStorage.clear(); localStorage.setItem('stolarz-intro-done', '1'); } catch (e) {}
    document.querySelectorAll('.overlay').forEach((o) => o.classList.add('hidden'));
    const store = await import('./js/store.js');
    const templates = await import('./js/templates.js');
    const scene = await import('./js/scene.js');
    store.setRoom({ width: 4000, height: 2500, depth: 3500 });
    store.setOpenings([]);
    const res = templates.applyTemplate('komoda', { width: 1000, height: 800, depth: 420 }, { atX: 0, atZ: 0, noHook: true });
    scene.buildScene();
    const members = store.state.elements.filter((e) => e.groupId === res.gid);
    const panel = members.find((e) => e.type === 'panel');
    const conns = members.filter((e) => ['confirmat', 'eccentric', 'through'].includes(e.type));
    scene.setSelected(panel.id);
    return { gid: res.gid, panelId: panel.id, conns: conns.map((c) => ({ id: c.id, type: c.type })) };
  });
  assert.ok(setup.conns.length >= 4, 'komoda ma łączniki');
  assert.equal(setup.conns.every((c) => c.type === 'confirmat'), true, 'start: konfirmaty');
  await page.waitForSelector('#asm-conns-details', { timeout: 10000 });
  const summary = await page.$eval('#asm-conns-details summary', (el) => el.textContent);
  assert.ok(summary.includes('Połączenia (' + setup.conns.length + ')'), 'summary: Połączenia (N) — ' + summary);
  // rozwiń sekcję i sprawdź wiersze
  await page.evaluate(() => { const d = document.getElementById('asm-conns-details'); if (d) d.open = true; });
  await new Promise((r) => setTimeout(r, 120));
  const rows = await page.$$eval('#asm-conns-details .conn-row', (els) => els.length);
  assert.equal(rows, setup.conns.length, 'wiersz na każdy łącznik zestawu');
  const rowInfo = await page.$eval('#asm-conns-details .conn-row', (row) => ({
    id: row.dataset.connRow,
    hasPick: !!row.querySelector('[data-conn-pick]'),
    hasType: !!row.querySelector('select[data-conn-type]'),
    text: row.textContent.trim().slice(0, 80)
  }));
  assert.ok(rowInfo.hasPick && rowInfo.hasType, 'wiersz ma nazwę i select typu');
  assert.equal(rowInfo.id, setup.conns[0].id, 'pierwszy wiersz = pierwszy łącznik');

  // klik wiersza → zaznaczenie łącznika w 3D + panel #c-type + widoczny #btn-conn-toggle
  await page.click('#asm-conns-details .conn-row .conn-pick');
  await new Promise((r) => setTimeout(r, 200));
  const afterPick = await page.evaluate(async (id) => {
    const store = await import('./js/store.js');
    const scene = await import('./js/scene.js');
    const btn = document.getElementById('btn-conn-toggle');
    const connMeshes = scene.connectionMeshes.filter((m) => m.userData && m.userData.elId === id);
    return {
      selectedId: store.selectedId,
      hasType: !!document.querySelector('#c-type'),
      toggleVisible: !!btn && !btn.classList.contains('hidden'),
      meshVisible: connMeshes.some((m) => m.visible),
      groupPicked: store.pickedGroup
    };
  }, setup.conns[0].id);
  assert.equal(afterPick.selectedId, setup.conns[0].id, 'klik wiersza zaznacza łącznik (store.selectedId)');
  assert.equal(afterPick.hasType, true, 'panel łącznika z #c-type');
  assert.equal(afterPick.toggleVisible, true, '#btn-conn-toggle widoczny po wyborze łącznika z listy');
  assert.equal(afterPick.meshVisible, true, 'zaznaczony łącznik jest widoczny/podświetlony w 3D');

  // wróć do zestawu (panel z listą)
  await page.evaluate(async (pid) => { const scene = await import('./js/scene.js'); scene.setSelected(pid); }, setup.panelId);
  await page.waitForSelector('#asm-conns-details', { timeout: 10000 });
  await page.evaluate(() => { const d = document.getElementById('asm-conns-details'); if (d) d.open = true; });
  await new Promise((r) => setTimeout(r, 100));
  const cid = setup.conns[0].id;
  const setRowType = async (val) => {
    await page.evaluate((id, val) => {
      const sel = document.querySelector('select[data-conn-type="' + id + '"]');
      if (!sel) throw new Error('brak selecta wiersza');
      sel.value = val;
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    }, cid, val);
    await new Promise((r) => setTimeout(r, 200));
  };
  const snap = () => page.evaluate(async (id, gid) => {
    const store = await import('./js/store.js');
    const bom = await import('./js/bom.js');
    const drilling = await import('./js/drilling.js');
    const cnc = await import('./js/cnc.js');
    const el = store.getEl(id);
    const b = bom.computeBOM();
    const dm = drilling.computeDrilling(store.state.elements, null, { groups: store.state.groups });
    const types = {};
    for (const pid in dm) { const p = dm[pid]; const arr = p.drawer ? [].concat(p.drawer.front || [], p.drawer.side1 || [], p.drawer.side2 || [], p.drawer.back || [], p.drawer.bottom || []) : (p.whole || []); arr.forEach((h) => { types[h.type] = (types[h.type] || 0) + 1; }); }
    const panels = b.rows.filter((r) => r.w && r.h).map((r) => ({ nr: r.nr, name: r.name, w: r.w, h: r.h, t: r.t, holes: r.holes || [] }));
    const cncTypes = {}; let btl = '';
    for (const p of panels) { const o = cnc.cncOperations(p); o.vdrills.forEach((d) => { cncTypes[d.type] = (cncTypes[d.type] || 0) + 1; }); o.hdrills.forEach((d) => { cncTypes[d.type] = (cncTypes[d.type] || 0) + 1; }); }
    btl = cnc.buildBTL(panels);
    return { type: el && el.type, variant: (el && el.variant) || null, hw: { confirmat: b.hardware.confirmat, eccentric: b.hardware.eccentric, through: b.hardware.through }, types, cncTypes, btlLen: btl.length, btlTail: btl.slice(0, 200) };
  }, cid, setup.gid);
  const s0 = await snap();

  // confirmat → mimośród
  await setRowType('eccentric');
  const s1 = await snap();
  assert.equal(s1.type, 'eccentric', 'wiersz: zmiana na mimośród');
  assert.equal(s1.variant, 'ecc-15-34');
  assert.equal(s1.hw.confirmat, s0.hw.confirmat - 1, 'BOM: -1 konfirmat');
  assert.equal(s1.hw.eccentric, s0.hw.eccentric + 1, 'BOM: +1 mimośród');
  assert.equal(s1.types['eccentric-tunnel'], (s0.types['eccentric-tunnel'] || 0) + 1, 'wiercenia: tunel mimośrodu');
  assert.equal(s1.types['confirmat-face'], s0.types['confirmat-face'] - 1, 'wiercenia: -1 otwór konfirmatu');
  assert.equal(s1.cncTypes['eccentric-tunnel'], (s0.cncTypes['eccentric-tunnel'] || 0) + 1, 'CNC: tunel mimośrodu');
  assert.notEqual(s1.btlLen, s0.btlLen, 'CNC BTL zmieniony');

  // mimośród → konfirmat (powrót)
  await setRowType('confirmat');
  const s2 = await snap();
  assert.equal(s2.type, 'confirmat', 'powrót na konfirmat');
  assert.equal(s2.variant, null, 'konfirmat bez wariantu');
  assert.deepEqual(s2.types, s0.types, 'wiercenia wracają 1:1');
  assert.deepEqual(s2.hw, s0.hw, 'BOM wraca 1:1');

  // konfirmat → przelotowe
  await setRowType('through');
  const s3 = await snap();
  assert.equal(s3.type, 'through', 'zmiana na przelotowe');
  assert.equal(s3.variant, 'thr-m6-60');
  assert.equal(s3.hw.through, 1, 'BOM: 1 przelotowe');
  assert.equal(s3.types['through-face'], 1, 'wiercenia: otwór przelotowy w licu');
  assert.equal(s3.types['through-edge'], 1, 'wiercenia: otwór przelotowy w krawędzi');
  assert.equal(s3.cncTypes['through-face'], 1, 'CNC: through-face');
  assert.notEqual(s3.btlLen, s1.btlLen, 'CNC BTL dla przelotowego różny');
  await new Promise((r) => setTimeout(r, 800));
  const draftType = await page.evaluate((id) => {
    try { const d = JSON.parse(localStorage.getItem('stolarz_draft') || 'null'); const el = (d && d.elements || []).find((e) => e.id === id); return el ? el.type : null; } catch (e) { return null; }
  }, cid);
  assert.equal(draftType, 'through', 'zmiana typu zapisana w szkicu');

  // undo (przez store.undo + odświeżenie jak Ctrl+Z) wraca do konfirmatu
  await page.evaluate(async () => {
    const store = await import('./js/store.js');
    store.undo();
    if (store.hooks && store.hooks.afterStateChange) store.hooks.afterStateChange();
  });
  await new Promise((r) => setTimeout(r, 150));
  const sUndo = await snap();
  assert.equal(sUndo.type, 'confirmat', 'undo: łącznik wraca na konfirmat');
  assert.deepEqual(sUndo.types, s0.types, 'undo: wiercenia jak na starcie');
  assert.deepEqual(sUndo.hw, s0.hw, 'undo: BOM jak na starcie');

  // przycisk zbiorczy: wszystkie na mimośród (jeden undo)
  await page.evaluate(async (pid) => { const scene = await import('./js/scene.js'); scene.setSelected(pid); }, setup.panelId);
  await page.waitForSelector('#asm-conns-details', { timeout: 10000 });
  await page.evaluate(() => { const d = document.getElementById('asm-conns-details'); if (d) d.open = true; });
  await new Promise((r) => setTimeout(r, 100));
  await page.click('#btn-conn-all-eccentric');
  await new Promise((r) => setTimeout(r, 200));
  const bulk = await page.evaluate(async (gid) => {
    const store = await import('./js/store.js');
    const conns = store.state.elements.filter((e) => e.groupId === gid && ['confirmat', 'eccentric', 'through'].includes(e.type));
    return { total: conns.length, ecc: conns.filter((c) => c.type === 'eccentric').length, hw: (await import('./js/bom.js')).computeBOM().hardware.confirmat };
  }, setup.gid);
  assert.equal(bulk.ecc, bulk.total, 'zbiorczo: wszystkie łączniki na mimośród');
  assert.equal(bulk.hw, s0.hw.confirmat - setup.conns.length, 'BOM: mniej konfirmatów o liczbę łączników zestawu');
  await page.evaluate(async () => { const store = await import('./js/store.js'); store.undo(); if (store.hooks && store.hooks.afterStateChange) store.hooks.afterStateChange(); });
  await new Promise((r) => setTimeout(r, 150));
  const afterBulkUndo = await page.evaluate(async (gid) => {
    const store = await import('./js/store.js');
    const conns = store.state.elements.filter((e) => e.groupId === gid && ['confirmat', 'eccentric', 'through'].includes(e.type));
    return conns.filter((c) => c.type === 'confirmat').length;
  }, setup.gid);
  assert.equal(afterBulkUndo, setup.conns.length, 'undo zbiorczy: wszystkie znów konfirmat');

  assert.deepEqual(errors.filter((e) => !/404/.test(e)), [], 'brak błędów JS: ' + errors.join(' | '));
  await page.close();
});
