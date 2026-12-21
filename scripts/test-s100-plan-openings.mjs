#!/usr/bin/env node
// Test headless S100 — okna w rzucie 2D: zaznaczenie, przesuwanie (drag), pozycja w mm, rozmiar (szer./wys./parapet), typ, undo, 3D.
// Uruchom: node scripts/test-s100-plan-openings.mjs
import { launch } from 'puppeteer-core';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json', '.glb': 'model/gltf-binary', '.hdr': 'application/octet-stream', '.wasm': 'application/wasm', '.ico': 'image/x-icon' };
const CAND = [process.env.BROWSER_PATH, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'].filter(Boolean);
const BROWSER = CAND.find((p) => existsSync(p));
if (!BROWSER) { console.error('Brak przegladarki (ustaw BROWSER_PATH).'); process.exit(2); }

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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = false;
const check = (cond, msg) => { console.log((cond ? 'ok   ' : 'FAIL ') + msg); if (!cond) failed = true; };

const browser = await launch({ executablePath: BROWSER, headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--enable-unsafe-swiftshader', '--window-size=1500,900'] });
const page = await browser.newPage();
await page.setViewport({ width: 1500, height: 900 });
const errors = [];
const missing = [];
page.on('pageerror', (e) => errors.push('PAGEERR: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });
page.on('response', (r) => { if (r.status() >= 400) missing.push(r.status() + ' ' + r.url()); });
await page.evaluateOnNewDocument(() => { try { localStorage.setItem('stolarz-intro-done', '1'); localStorage.setItem('stolarz_profile', 'stolarz'); } catch (e) {} });

try {
  await page.goto('http://127.0.0.1:' + port + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(async () => { try { const st = await import('/js/store.js'); return !!(st.state && document.getElementById('btn-plan')); } catch (e) { return false; } }, { timeout: 60000 });
  await sleep(500);

  // Probka Kuchnia (okno 1200x1200 na scianie back)
  await page.evaluate(() => document.getElementById('btn-room-presets').click());
  await sleep(300);
  const picked = await page.evaluate(() => {
    const c = [...document.querySelectorAll('#rooms-grid .room-card')].find((x) => { const b = x.querySelector('b'); return b && b.textContent.trim() === 'Kuchnia'; });
    if (c) c.click();
    return !!c;
  });
  check(picked, 'wczytano probke Kuchnia');
  await sleep(1600);

  await page.evaluate(() => { const b = document.querySelector('.mode-btn[data-mode="plan"]'); if (b) b.click(); });
  await sleep(700);

  const geom = () => page.evaluate(async () => {
    const st = await import('/js/store.js');
    const rend = await import('/js/plan-render.js');
    const plan = await import('/js/plan.js');
    const sc = await import('/js/scene.js');
    const cv = document.getElementById('plan-full-canvas');
    const rect = cv.getBoundingClientRect();
    const m = rend.computePlanModel();
    const ext = rend.planWorldExtents(m);
    const margin = rend.PLAN_MARGIN;
    const minX = ext.minX - margin, maxX = ext.maxX + margin, minZ = ext.minZ - margin, maxZ = ext.maxZ + margin;
    const pad = 24;
    const s = Math.min((cv.width - 2 * pad) / (maxX - minX), (cv.height - 2 * pad) / (maxZ - minZ));
    const cxW = (minX + maxX) / 2, czW = (minZ + maxZ) / 2;
    const o = st.openings.find((x) => x.type === 'window');
    const mo = m.openings.find((x) => x.id === o.id) || m.openings.find((x) => x.type === 'window');
    const sx = cv.width / 2 + (mo.cx - cxW) * s;
    const sy = cv.height / 2 + (mo.cz - czW) * s;
    const worldToPx = (wx, wz) => ({ x: rect.left + cv.width / 2 + (wx - cxW) * s, y: rect.top + cv.height / 2 + (wz - czW) * s });
    const opMeshes = sc.openingMeshes.filter((mesh) => mesh.userData && mesh.userData.openingId === o.id);
    const glassW = Math.max(0, ...opMeshes.map((mesh) => (mesh.geometry && mesh.geometry.parameters && mesh.geometry.parameters.width) || 0));
    const glassH = Math.max(0, ...opMeshes.map((mesh) => (mesh.geometry && mesh.geometry.parameters && mesh.geometry.parameters.height) || 0));
    const piv = sc.openingPivots.get(o.id);
    const wg = piv && piv.pivot ? piv.pivot.parent : null;
    return {
      id: o.id, pos: o.pos, w: o.w, h: o.h, sill: o.sill, winType: o.winType,
      center: (o.pos || 0.5) * st.room.width, roomW: st.room.width, roomD: st.room.depth, roomH: st.room.height,
      cx: { x: rect.left + sx, y: rect.top + sy },
      cv: { w: cv.width, h: cv.height, left: rect.left, top: rect.top },
      worldToPx: { minX, maxX, minZ, maxZ, s, cxW, czW, pad },
      modelLen: mo ? mo.len : null, modelH: mo ? mo.h : null, modelSill: mo ? mo.sill : null,
      glassW, glassH,
      pivotX: wg && wg.position ? wg.position.x : null,
      pivotY: wg && wg.position ? wg.position.y : null,
      svg: plan.exportSVGString(),
      selected: plan.getSelectedOpeningId ? plan.getSelectedOpeningId() : null
    };
  });

  let g0 = await geom();
  check(!!g0.id && g0.modelLen === 1200 && g0.modelH === 1200 && g0.modelSill === 1000, 'Kuchnia: okno 1200x1200, parapet 1000 w modelu rzutu');

  // Klik okna w rzucie -> zaznaczenie + panel z polami
  await page.mouse.click(g0.cx.x, g0.cx.y);
  await sleep(250);
  const panel = await page.evaluate(() => {
    const p = document.getElementById('plan-opening-panel');
    const val = (id) => (document.getElementById(id) || {}).value;
    return {
      visible: !!p && !p.classList.contains('hidden'),
      title: (document.getElementById('opening-panel-title') || {}).textContent || '',
      w: val('opening-w'), h: val('opening-h'), sill: val('opening-sill'), posmm: val('opening-pos-mm'), type: val('opening-win-type'),
      range: (document.getElementById('opening-range') || {}).textContent || '',
      scroll: p ? p.getBoundingClientRect().width : 0
    };
  });
  check(panel.visible && panel.title === 'Okno' && panel.scroll > 100, 'klik okna w rzucie: panel widoczny (' + panel.scroll + 'px)');
  check(panel.w === '1200' && panel.h === '1200' && panel.sill === '1000' && Math.abs(Number(panel.posmm) - Math.round(g0.center)) <= 1 && panel.type === 'double', 'panel: pola szer./wys./parapet/środek/typ (' + panel.w + '/' + panel.h + '/' + panel.sill + ', środek ' + panel.posmm + ' mm, ' + panel.type + ')');
  check(/4000/.test(panel.range), 'panel: informacja o długości ściany i zakresie (' + panel.range + ')');

  // Zmiana pozycji liczba mm -> okno przesuwa sie w store, planie i 3D
  const target = Math.round(g0.center) + 300;
  await page.evaluate((v) => {
    const el = document.getElementById('opening-pos-mm');
    el.value = String(v);
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, target);
  await sleep(350);
  const g1 = await geom();
  check(Math.abs(g1.center - target) < 1.5, 'pozycja z mm: środek ' + Math.round(g1.center) + ' mm (cel ' + target + ')');
  check(Math.abs((g1.pivotX - g0.pivotX) - 300) < 1.5, '3D: okno przesunięte o 300 mm wzdłuż ściany (pivotX ' + Math.round(g0.pivotX) + ' → ' + Math.round(g1.pivotX) + ')');
  check(Math.abs((g1.cx.x - g0.cx.x) - 300 * g1.worldToPx.s) < 2, '2D: rzut przesunięty razem z modelem');
  check(g1.selected === g1.id, 'po edycji okno nadal zaznaczone');

  // Zmiana szerokosci 1200 -> 1400 (otwór w ścianie + szyba 3D + etykieta w SVG)
  await page.evaluate(() => {
    const el = document.getElementById('opening-w');
    el.value = '1400';
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await sleep(350);
  const g2 = await geom();
  check(g2.w === 1400 && g2.modelLen === 1400, 'szerokość 1400: store o.w=' + g2.w + ', model len=' + g2.modelLen);
  check(g2.glassW > g1.glassW + 50, '3D: szyba szersza (' + Math.round(g1.glassW) + ' → ' + Math.round(g2.glassW) + ' mm)');
  check(g2.svg.includes('1400×1200'), 'SVG rzutu: etykieta okna 1400×1200');

  // Zmiana wysokosci i parapetu (1000, 1100 -> góra 2100 <= 2500)
  await page.evaluate(() => {
    const h = document.getElementById('opening-h'); h.value = '1000'; h.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await sleep(250);
  await page.evaluate(() => {
    const s = document.getElementById('opening-sill'); s.value = '1100'; s.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await sleep(350);
  const g3 = await geom();
  check(g3.h === 1000 && g3.sill === 1100 && g3.modelH === 1000 && g3.modelSill === 1100, 'wysokość 1000 / parapet 1100: store i model (' + g3.h + '/' + g3.sill + ')');
  check(g3.glassH < g2.glassH - 150, '3D: szyba niższa (' + Math.round(g2.glassH) + ' → ' + Math.round(g3.glassH) + ' mm)');
  check(g3.svg.includes('1400×1000'), 'SVG rzutu: etykieta okna 1400×1000');

  // Walidacje: szerokosc > sciana i wysokosc > sciana - parapet -> bez zmiany store + komunikat
  await page.evaluate(() => {
    const el = document.getElementById('opening-w'); el.value = '5000'; el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await sleep(250);
  const badW = await page.evaluate(async () => {
    const st = await import('/js/store.js');
    const o = st.openings.find((x) => x.type === 'window');
    return { w: o.w, msg: (document.getElementById('opening-msg') || {}).textContent || '', field: (document.getElementById('opening-w') || {}).value };
  });
  check(badW.w === 1400 && badW.msg.length > 0 && badW.field === '1400', 'walidacja: szerokość 5000 odrzucona (' + badW.msg + ')');
  await page.evaluate(() => {
    const el = document.getElementById('opening-h'); el.value = '2000'; el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await sleep(250);
  const badH = await page.evaluate(async () => {
    const st = await import('/js/store.js');
    const o = st.openings.find((x) => x.type === 'window');
    return { h: o.h || 1000, msg: (document.getElementById('opening-msg') || {}).textContent || '', field: (document.getElementById('opening-h') || {}).value };
  });
  check(badH.h === 1000 && badH.msg.length > 0 && badH.field === '1000', 'walidacja: wysokość 2000 przy parapecie 1100 odrzucona (' + badH.msg + ')');

  // Typ okna: single -> domyslne 800x1200, parapet 1000, nadpisania usuniete
  await page.evaluate(() => {
    const el = document.getElementById('opening-win-type'); el.value = 'single'; el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await sleep(350);
  const g4 = await geom();
  const afterType = await page.evaluate(() => ({
    w: (document.getElementById('opening-w') || {}).value, h: (document.getElementById('opening-h') || {}).value, sill: (document.getElementById('opening-sill') || {}).value
  }));
  check(g4.winType === 'single' && g4.w === undefined && g4.modelLen === 800 && g4.modelSill === 1000, 'typ okna single: 800x1200, parapet 1000 (nadpisania usunięte)');
  check(afterType.w === '800' && afterType.h === '1200' && afterType.sill === '1000', 'panel po zmianie typu: ' + afterType.w + '/' + afterType.h + '/' + afterType.sill);

  // Przeciaganie okna mysza w rzucie (snap 10 mm, live 3D)
  let gd = await geom();
  await page.mouse.move(gd.cx.x, gd.cx.y);
  await page.mouse.down();
  await page.mouse.move(gd.cx.x + 90, gd.cx.y, { steps: 8 });
  await page.mouse.up();
  await sleep(350);
  const g5 = await geom();
  const snapOk = Math.abs(g5.center / 10 - Math.round(g5.center / 10)) < 0.02;
  check(Math.abs(g5.center - gd.center) > 50 && snapOk, 'drag okna w rzucie: przesunięte, snap 10 mm (środek ' + Math.round(gd.center) + ' → ' + Math.round(g5.center) + ' mm)');
  const dragField = await page.evaluate(() => document.getElementById('opening-pos-mm').value);
  check(Math.abs(Math.round(g5.center) - Number(dragField)) <= 1, 'panel śledzi przeciąganie (pole mm = ' + dragField + ', środek ' + Math.round(g5.center) + ')');
  check(g5.selected === g5.id, 'po przeciąganiu okno zaznaczone');

  // Drag za koniec sciany -> clamp do krawedzi (srodek = L - szer./2)
  const maxC = g5.roomW - g5.modelLen / 2;
  // px dla x = w/2 + 500 (za koncem sciany, w marginesie rysunku)
  const vw = g5.worldToPx;
  const pxX = g5.cv.left + g5.cv.w / 2 + ((g5.roomW / 2 + 500) - vw.cxW) * vw.s;
  const pxY = g5.cv.top + g5.cv.h / 2 + ((-g5.roomD / 2) - vw.czW) * vw.s;
  await page.mouse.move(g5.cx.x, g5.cx.y);
  await page.mouse.down();
  await page.mouse.move(pxX, pxY, { steps: 10 });
  await page.mouse.up();
  await sleep(350);
  const g6 = await geom();
  check(Math.abs(g6.center - maxC) <= 1, 'drag za koniec ściany: clamp do krawędzi (środek ' + Math.round(g6.center) + ' ≤ ' + Math.round(maxC) + ' mm)');

  // Drag za poczatek sciany -> clamp do min (szer./2)
  const minC = g6.modelLen / 2;
  const pxX0 = g5.cv.left + g5.cv.w / 2 + ((-g5.roomW / 2 - 500) - vw.cxW) * vw.s;
  await page.mouse.move(g6.cx.x, g6.cx.y);
  await page.mouse.down();
  await page.mouse.move(pxX0, pxY, { steps: 10 });
  await page.mouse.up();
  await sleep(350);
  const g7 = await geom();
  check(Math.abs(g7.center - minC) <= 1, 'drag za początek ściany: clamp do krawędzi (środek ' + Math.round(g7.center) + ' = ' + Math.round(minC) + ' mm)');

  // Undo (Ctrl+Z) przywraca poprzednia pozycje otworu (i 3D)
  await page.keyboard.down('Control');
  await page.keyboard.press('z');
  await page.keyboard.up('Control');
  await sleep(400);
  const g8 = await geom();
  check(Math.abs(g8.center - g6.center) <= 1.5 && g8.center > minC + 50, 'undo (Ctrl+Z): pozycja okna wrócona (' + Math.round(g7.center) + ' → ' + Math.round(g8.center) + ' mm)');
  check(Math.abs((g8.pivotX - g7.pivotX) - (g8.center - g7.center)) < 2, 'undo: 3D odświeżone (pivotX ' + Math.round(g7.pivotX) + ' → ' + Math.round(g8.pivotX) + ', środek ' + Math.round(g7.center) + ' → ' + Math.round(g8.center) + ')');

  // Lista otworów w panelu Pokój: pola pozycji (mm) i rozmiaru + edycja
  const listInfo = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('#room-openings .opening-row')];
    const row = rows.find((r) => r.querySelector('.opening-wintype')) || rows[0];
    if (!row) return { ok: false };
    const has = (cls) => !!row.querySelector(cls);
    return { ok: true, posmm: has('.opening-posmm'), w: has('.opening-w'), h: has('.opening-h'), sill: has('.opening-sill'), wintype: has('.opening-wintype'), rows: rows.length };
  });
  check(listInfo.ok && listInfo.posmm && listInfo.w && listInfo.h && listInfo.sill && listInfo.wintype, 'lista otworów: pola pozycji mm, szer., wys., parapetu i typu (' + listInfo.rows + ' wiersze)');
  await page.evaluate(() => {
    const rows = [...document.querySelectorAll('#room-openings .opening-row')];
    const row = rows.find((r) => r.querySelector('.opening-wintype')) || rows[0];
    const el = row.querySelector('.opening-w'); el.value = '900'; el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await sleep(350);
  const g9 = await geom();
  check(g9.modelLen === 900 && g9.w === 900, 'lista otworów: zmiana szerokości na 900 działa (model ' + g9.modelLen + ')');
  await page.evaluate(() => {
    const rows = [...document.querySelectorAll('#room-openings .opening-row')];
    const row = rows.find((r) => r.querySelector('.opening-wintype')) || rows[0];
    const el = row.querySelector('.opening-pos'); el.value = '0.5'; el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await sleep(350);
  const g10 = await geom();
  check(Math.abs(g10.center - 2000) <= 20, 'lista otworów: suwak pozycji ustawia środek ~2000 mm (' + Math.round(g10.center) + ')');

  check(errors.length === 0, 'brak bledow konsoli/strony' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  check(missing.length === 0, 'brak bledow 404' + (missing.length ? ': ' + missing.slice(0, 3).join(' | ') : ''));
} catch (e) {
  console.log('FAIL wyjatek testu: ' + (e && e.stack || e));
  failed = true;
} finally {
  await browser.close();
  srv.close();
}
console.log(failed ? 'S100 FAIL' : 'S100 OK');
process.exit(failed ? 1 : 0);
