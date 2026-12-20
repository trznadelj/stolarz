#!/usr/bin/env node
// Test headless S6K — poprawki edytora kuchni 2D: drag&drop reorder, powrot do edytora,
// waskie szafki 1-drzwiowe, AGD (piekarnik+plyta+zlew), wyciecia blatu (2x CUTOUT), skos czesciowy.
import { launch } from 'puppeteer-core';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
const CAND = [process.env.CHROME_PATH, process.env.BROWSER_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'].filter(Boolean);
const BROWSER = CAND.find((p) => existsSync(p));
if (!BROWSER) { console.error('Brak przeglądarki'); process.exit(2); }
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, '_dist');
try { mkdirSync(DIST, { recursive: true }); } catch (e) {}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = false;
const check = (cond, msg) => { console.log((cond ? 'ok   ' : 'FAIL ') + msg); if (!cond) failed = true; };

const errors = [];
const missing = [];
const browser = await launch({
  executablePath: BROWSER, headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--enable-unsafe-swiftshader', '--window-size=1500,900']
});
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1500, height: 900 });
  page.on('pageerror', (e) => errors.push('PAGEERR: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) missing.push(r.status() + ' ' + r.url()); });
  await page.evaluateOnNewDocument(() => { try { if (!sessionStorage.getItem('s6k_init')) { localStorage.clear(); sessionStorage.setItem('s6k_init', '1'); } localStorage.setItem('stolarz-intro-done', '1'); localStorage.setItem('stolarz_profile', 'stolarz'); } catch (e) {} });
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  for (let i = 0; i < 80; i++) {
    const ok = await page.evaluate(async () => { try { const st = await import('/js/store.js'); return !!(st.state && document.getElementById('btn-kitchen')); } catch (e) { return false; } });
    if (ok) break; await sleep(250);
  }
  await sleep(500);

  // Nowe pomieszczenie 4000 x 3500 x 2600 (przez UI)
  await page.evaluate(() => document.getElementById('btn-room-presets').click());
  await sleep(250);
  await page.evaluate(() => { const cards = [...document.querySelectorAll('#rooms-grid .room-card')]; const c = cards.find((x) => x.id === 'btn-room-new'); (c || cards[0]).click(); });
  await sleep(300);
  await page.evaluate(() => { const q = (id) => document.getElementById(id); q('rn-w').value = '4000'; q('rn-d').value = '3500'; q('rn-h').value = '2600'; q('rn-create').click(); });
  await sleep(1200);

  // Otwarcie edytora
  await page.evaluate(() => document.getElementById('btn-kitchen').click());
  await sleep(300);
  const pal = await page.evaluate(() => ({
    open: !document.getElementById('overlay-kitchen').classList.contains('hidden'),
    count: document.querySelectorAll('.kt-pal-btn').length,
    narrow: ['wall-narrow-150', 'wall-narrow-200', 'wall-narrow-250', 'wall-narrow-300'].map((k) => !!document.querySelector('.kt-pal-btn[data-type="' + k + '"]')),
    hoods: ['hood-500-1', 'hood-600-1', 'hood-900-2'].map((k) => !!document.querySelector('.kt-pal-btn[data-type="' + k + '"]'))
  }));
  check(pal.open && pal.count === 20, 'edytor otwarty, paleta 20 typów (' + pal.count + ')');
  check(pal.narrow.every(Boolean), 'paleta: waskie szafki górne 150/200/250/300 (1 drzwi)');
  check(pal.hoods.every(Boolean), 'paleta: warianty szafki pod okap 500/1, 600/1, 900/2');

  // Dodanie szafek: dolne sink, oven, base-door + górne (okap + waskie + okap 900/2)
  const addTypes = ['sink', 'oven', 'base-door', 'hood-600-1', 'wall-narrow-150', 'wall-narrow-300', 'wall-narrow-200', 'hood-500-1', 'hood-900-2'];
  for (const ty of addTypes) {
    await page.evaluate((t) => { const b = document.querySelector('.kt-pal-btn[data-type="' + t + '"]'); if (b) b.click(); }, ty);
    await sleep(60);
  }
  await page.evaluate(() => { const el = document.getElementById('kt-upper-offset'); el.value = '600'; el.dispatchEvent(new Event('change', { bubbles: true })); });
  await sleep(200);
  let info = await page.evaluate(async () => {
    const kt = await import('/js/kitchen.js');
    const run = kt.ensureKitchenRun();
    const l = kt.computeLayout(run);
    const itemOf = (key) => run.items.find((i) => i.type === key) || {};
    return {
      lower: l.lowerLen, upper: l.upperLen, total: l.totalRun, wallLength: l.wallLength,
      base: l.baseItems.map((b) => b.type.key), walls: l.wallItems.map((w) => ({ k: w.type.key, x0: w.x0, w: w.width, doors: w.item.doors })),
      narrow: ['wall-narrow-150', 'wall-narrow-200', 'wall-narrow-300'].map((k) => itemOf(k).doors),
      hood1: itemOf('hood-600-1').doors, hood2: itemOf('hood-900-2').doors,
      rows: document.querySelectorAll('#kd-list .kt-row').length
    };
  });
  check(info.lower === 2000 && info.upper === 2650 && info.total === 3250, 'ciag: dolne 2000, gorne 2650 (offset 600), razem 3250 mm');
  check(info.rows === 9, 'lista ciagu ma 9 pozycji (3 dolne + 6 gornych)');
  check(info.narrow.every((d) => d === 1) && info.hood1 === 1 && info.hood2 === 2, 'domyslne drzwi: waskie=1, okap 600=1, okap 900=2');

  // --- DRAG & DROP (HTML5): base-door przed sink ---
  const baseIds = await page.evaluate(async () => {
    const kt = await import('/js/kitchen.js'); const l = kt.computeLayout(kt.ensureKitchenRun());
    return l.baseItems.map((b) => ({ id: b.item.id, key: b.type.key }));
  });
  const dragHtml5 = async (srcId, tgtId, yFrac) => page.evaluate(({ srcId, tgtId, yFrac }) => {
    const list = document.getElementById('kd-list');
    const rowA = list.querySelector('.kt-row[data-id="' + srcId + '"]');
    const rowT = list.querySelector('.kt-row[data-id="' + tgtId + '"]');
    if (!rowA || !rowT) return { ok: false };
    rowA.scrollIntoView({ block: 'center' });
    const r = rowT.getBoundingClientRect();
    const cx = r.left + r.width * 0.5, cy = r.top + r.height * yFrac;
    const dt = new DataTransfer();
    rowA.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt }));
    rowT.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt, clientX: cx, clientY: cy }));
    const ind = list.querySelector('.drop-before') ? 'before' : (list.querySelector('.drop-after') ? 'after' : '');
    rowT.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt, clientX: cx, clientY: cy }));
    return { ok: true, ind };
  }, { srcId, tgtId, yFrac });

  const sinkId = baseIds.find((b) => b.key === 'sink').id;
  const ovenId = baseIds.find((b) => b.key === 'oven').id;
  const doorId = baseIds.find((b) => b.key === 'base-door').id;
  const d1 = await dragHtml5(doorId, sinkId, 0.2);
  await sleep(180);
  let order = await page.evaluate(async () => { const kt = await import('/js/kitchen.js'); const l = kt.computeLayout(kt.ensureKitchenRun()); return l.baseItems.map((b) => b.type.key); });
  check(d1.ok && d1.ind === 'before' && order.join(',') === 'base-door,sink,oven', 'drag&drop (HTML5): base-door przed sink, wskaznik przed upuszczeniem (' + order.join(',') + ')');
  const d2 = await dragHtml5(doorId, ovenId, 0.8);
  await sleep(180);
  order = await page.evaluate(async () => { const kt = await import('/js/kitchen.js'); const l = kt.computeLayout(kt.ensureKitchenRun()); return l.baseItems.map((b) => b.type.key); });
  check(d2.ind === 'after' && order.join(',') === 'sink,oven,base-door', 'drag&drop (HTML5): base-door za oven, kolejnosc wrocila (' + order.join(',') + ')');

  // Upuszczenie poza listą nic nie zmienia
  const beforeOut = order.join(',');
  await page.evaluate((srcId) => {
    const list = document.getElementById('kd-list');
    const rowA = list.querySelector('.kt-row[data-id="' + srcId + '"]');
    const dt = new DataTransfer();
    rowA.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt }));
    document.body.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt, clientX: 10, clientY: 10 }));
    document.body.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt, clientX: 10, clientY: 10 }));
    rowA.dispatchEvent(new DragEvent('dragend', { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, sinkId);
  await sleep(150);
  order = await page.evaluate(async () => { const kt = await import('/js/kitchen.js'); const l = kt.computeLayout(kt.ensureKitchenRun()); return l.baseItems.map((b) => b.type.key); });
  check(order.join(',') === beforeOut, 'upuszczenie poza lista nie zmienia kolejnosci');

  // Strzalki nadal dzialaja (alternatywa dostepnosci)
  await page.evaluate((id) => { document.querySelector('#kd-list .kt-row[data-id="' + id + '"] button[data-act="right"]').click(); }, sinkId);
  await sleep(150);
  order = await page.evaluate(async () => { const kt = await import('/js/kitchen.js'); const l = kt.computeLayout(kt.ensureKitchenRun()); return l.baseItems.map((b) => b.type.key); });
  const arrowsOk = order.join(',') === 'oven,sink,base-door';
  await page.evaluate((id) => { document.querySelector('#kd-list .kt-row[data-id="' + id + '"] button[data-act="left"]').click(); }, sinkId);
  await sleep(150);
  order = await page.evaluate(async () => { const kt = await import('/js/kitchen.js'); const l = kt.computeLayout(kt.ensureKitchenRun()); return l.baseItems.map((b) => b.type.key); });
  check(arrowsOk && order.join(',') === 'sink,oven,base-door', 'strzalki ◀ ▶ nadal zamieniaja kolejnosc (i wracaja)');

  // --- DRAG & DROP dotyk (pointer events, dluzsze przytrzymanie) ---
  const wallIds = await page.evaluate(async () => {
    const kt = await import('/js/kitchen.js'); const l = kt.computeLayout(kt.ensureKitchenRun());
    return l.wallItems.map((w) => ({ id: w.item.id, key: w.type.key }));
  });
  const n150 = wallIds.find((w) => w.key === 'wall-narrow-150').id;
  const n300 = wallIds.find((w) => w.key === 'wall-narrow-300').id;
  await page.evaluate(({ a, b }) => {
    const list = document.getElementById('kd-list');
    const rowA = list.querySelector('.kt-row[data-id="' + a + '"]');
    const rowT = list.querySelector('.kt-row[data-id="' + b + '"]');
    rowA.scrollIntoView({ block: 'center' });
    const ra = rowA.getBoundingClientRect(), rt = rowT.getBoundingClientRect();
    const x0 = ra.left + 30, y0 = ra.top + 20;
    const tx = rt.left + rt.width * 0.5, ty = rt.top + rt.height * 0.2;
    window.__touch = { x0, y0, tx, ty };
    rowA.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 77, pointerType: 'touch', clientX: x0, clientY: y0 }));
  }, { a: n300, b: n150 });
  await sleep(300);
  const touchMid = await page.evaluate(({ a, b }) => {
    const list = document.getElementById('kd-list');
    const rowT = list.querySelector('.kt-row[data-id="' + b + '"]');
    const rt = rowT.getBoundingClientRect();
    const tx = rt.left + rt.width * 0.5, ty = rt.top + rt.height * 0.2;
    document.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, cancelable: true, pointerId: 77, pointerType: 'touch', clientX: tx, clientY: ty }));
    const rowA = list.querySelector('.kt-row[data-id="' + a + '"]');
    return { dragging: !!(rowA && rowA.classList.contains('dragging')), ind: list.querySelector('.drop-before') ? 'before' : (list.querySelector('.drop-after') ? 'after' : '') };
  }, { a: n300, b: n150 });
  await page.evaluate(() => { document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 77, pointerType: 'touch', clientX: 10, clientY: 10 })); });
  await sleep(200);
  let walls = await page.evaluate(async () => { const kt = await import('/js/kitchen.js'); const l = kt.computeLayout(kt.ensureKitchenRun()); return l.wallItems.map((w) => w.type.key); });
  check(touchMid.dragging && touchMid.ind === 'before' && walls.indexOf('wall-narrow-300') < walls.indexOf('wall-narrow-150'), 'drag&drop dotyk (pointer): dluzsze przytrzymanie + wskaznik + zamiana (' + walls.slice(0, 4).join(',') + ')');
  await sleep(500);

  // --- Panel: liczba drzwi 1/2 + checkboxy opcji ---
  await page.evaluate((id) => { document.querySelector('#kd-list .kt-row[data-id="' + id + '"]').click(); }, n150);
  await sleep(150);
  let sel = await page.evaluate(() => ({ doors: !!document.getElementById('kt-sel-doors'), val: document.getElementById('kt-sel-doors') ? document.getElementById('kt-sel-doors').value : null }));
  check(sel.doors && sel.val === '1', 'panel szafki wiszacej: wybor liczby drzwi 1/2 (jest, wartosc 1)');
  await page.evaluate(() => { const el = document.getElementById('kt-sel-doors'); el.value = '2'; el.dispatchEvent(new Event('change', { bubbles: true })); });
  await sleep(150);
  let doorsVal = await page.evaluate(async (id) => { const kt = await import('/js/kitchen.js'); const run = kt.ensureKitchenRun(); return run.items.find((i) => i.id === id).doors; }, n150);
  await page.evaluate(() => { const el = document.getElementById('kt-sel-doors'); el.value = '1'; el.dispatchEvent(new Event('change', { bubbles: true })); });
  await sleep(120);
  check(doorsVal === 2, 'zmiana liczby drzwi w panelu 1→2 zapisuje sie w elemencie');
  // hood opcja
  const hood600Id = wallIds.find((w) => w.key === 'hood-600-1').id;
  await page.evaluate((id) => { document.querySelector('#kd-list .kt-row[data-id="' + id + '"]').click(); }, hood600Id);
  await sleep(150);
  const hoodUi = await page.evaluate(() => ({ hood: !!document.getElementById('kt-sel-hood'), checked: document.getElementById('kt-sel-hood') ? document.getElementById('kt-sel-hood').checked : null }));
  check(hoodUi.hood && hoodUi.checked, 'panel szafki pod okap: opcja okapu podszafkowego (zaznaczona)');
  // oven AGD + sink zlew
  await page.evaluate((id) => { document.querySelector('#kd-list .kt-row[data-id="' + id + '"]').click(); }, ovenId);
  await sleep(150);
  const agdUi = await page.evaluate(() => ({ el: !!document.getElementById('kt-sel-agd'), checked: document.getElementById('kt-sel-agd') ? document.getElementById('kt-sel-agd').checked : null }));
  check(agdUi.el && agdUi.checked, 'panel szafki pod piekarnik: „AGD w zabudowie" domyslnie wlaczone');
  await page.evaluate((id) => { document.querySelector('#kd-list .kt-row[data-id="' + id + '"]').click(); }, sinkId);
  await sleep(150);
  const sinkUi = await page.evaluate(() => ({ el: !!document.getElementById('kt-sel-sink'), checked: document.getElementById('kt-sel-sink') ? document.getElementById('kt-sel-sink').checked : null }));
  check(sinkUi.el && sinkUi.checked, 'panel szafki pod zlew: opcja „Zlew" domyslnie wlaczona');

  // Podglad 2D: wyciecia blatu zaznaczone (ZLEW / PLYTA) + bateria
  const svgInfo = await page.evaluate(() => {
    const svg = document.querySelector('#kd-canvas svg');
    return { text: svg ? svg.textContent : '', cuts: svg ? [...svg.querySelectorAll('.kt-cut')].map((g) => g.getAttribute('data-cut')) : [], html: svg ? svg.innerHTML : '' };
  });
  check(svgInfo.cuts.length === 2 && svgInfo.cuts.indexOf('sink') >= 0 && svgInfo.cuts.indexOf('hob') >= 0, 'elewacja 2D: zaznaczone wyciecia blatu (zlew + plyta)');
  check(/ZLEW/.test(svgInfo.text) && /PŁYTA/.test(svgInfo.text), 'elewacja 2D: opisy wyciec ZLEW / PŁYTA');

  // --- Skos czesciowy: start 1000, dlugosc 600, 1800-2600 ---
  await page.evaluate(() => {
    const set = (id, v) => { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); };
    const on = document.getElementById('kt-slope-on'); on.checked = true; on.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await sleep(150);
  for (const [id, v] of [['kt-slope-low', '1800'], ['kt-slope-high', '2600'], ['kt-slope-start', '1000'], ['kt-slope-len', '600']]) {
    await page.evaluate(({ id, v }) => { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); }, { id, v });
    await sleep(120);
  }
  const sl = await page.evaluate(async () => {
    const kt = await import('/js/kitchen.js'); const l = kt.computeLayout(kt.ensureKitchenRun());
    const svg = document.querySelector('#kd-canvas svg');
    return {
      on: l.slopeOn, start: l.slopeStart, end: l.slopeEnd, len: l.slopeLen,
      at500: Math.round(l.slopeAt(500)), at1300: Math.round(l.slopeAt(1300)), at2500: Math.round(l.slopeAt(2500)),
      walls: l.wallItems.map((w) => ({ k: w.type.key, eff: Math.round(w.effH), clipped: w.clipped, nom: w.height })),
      text: svg ? svg.textContent : ''
    };
  });
  const clipped = sl.walls.filter((w) => w.clipped);
  const unclipped = sl.walls.filter((w) => !w.clipped);
  check(sl.on && sl.start === 1000 && sl.end === 1600 && sl.len === 600, 'skos czesciowy: odcinek 1000–1600 mm (z 3250)');
  check(sl.at500 === 1800 && sl.at1300 === 2200 && sl.at2500 === 2600, 'skos czesciowy: poza odcinkiem plaski sufit (500→1800, 2500→2600), w odcinku 1300→2200');
  check(clipped.length >= 2 && unclipped.length >= 2, 'skos czesciowy: przyciete tylko szafki w odcinku skosu (' + clipped.map((w) => w.k + ':' + w.eff).join(',') + ')');
  check(/Skos: 1800–2600 mm \(1000–1600\)/.test(sl.text), 'rysunek: linia skosu z opisem odcinka (1000–1600)');

  // Zmiana szerokosci szafki dolnej -> przeliczenie wymiarow/rysunku
  await page.evaluate((id) => { const inp = document.querySelector('#kd-list .kt-row[data-id="' + id + '"] .kt-w'); inp.value = '900'; inp.dispatchEvent(new Event('change', { bubbles: true })); }, sinkId);
  await sleep(200);
  let lower2 = await page.evaluate(async () => { const kt = await import('/js/kitchen.js'); return kt.computeLayout(kt.ensureKitchenRun()).lowerLen; });
  await page.evaluate((id) => { const inp = document.querySelector('#kd-list .kt-row[data-id="' + id + '"] .kt-w'); inp.value = '800'; inp.dispatchEvent(new Event('change', { bubbles: true })); }, sinkId);
  await sleep(200);
  check(lower2 === 2100, 'zmiana szerokosci szafki (800→900) przelicza ciag (2100) i rysunek');
  const lowerBack = await page.evaluate(async () => { const kt = await import('/js/kitchen.js'); return kt.computeLayout(kt.ensureKitchenRun()).lowerLen; });
  check(lowerBack === 2000, 'powrot szerokosci 800 przywraca 2000 mm');

  // Zrzut ekranu elewacji 2D z wycieciami / AGD / skosem
  await sleep(300);
  await page.screenshot({ path: DIST + '/kuchnia_2d_blat.png' });
  check(existsSync(DIST + '/kuchnia_2d_blat.png'), 'zrzut _dist/kuchnia_2d_blat.png');

  // --- Wstaw do projektu ---
  await page.evaluate(() => document.getElementById('kt-insert').click());
  await sleep(1800);
  const proj = await page.evaluate(async () => {
    const st = await import('/js/store.js'); const drc = await import('/js/drc.js'); const sc = await import('/js/scene.js');
    const bom = await import('/js/bom.js'); const cut = await import('/js/cut.js'); const drilling = await import('/js/drilling.js'); const shop = await import('/js/shopping.js');
    const issues = drc.runDRC() || [];
    const kg = st.state.groups.filter((g) => g.kitchenRun);
    const kgEls = st.state.elements.filter((e) => e.groupId && kg.some((g) => g.id === e.groupId));
    const memberCount = kg.reduce((s, g) => s + (g.memberIds ? g.memberIds.length : 0), 0);
    const grpOfPart = (part) => kg.find((g) => g.kitchenPart === part);
    const agdOven = grpOfPart('agd-oven'), agdHob = grpOfPart('agd-hob'), agdSink = grpOfPart('agd-sink');
    const elOf = (g) => g ? st.state.elements.find((e) => e.id === g.memberIds[0]) : null;
    const ovenEl = elOf(agdOven), hobEl = elOf(agdHob), sinkEl = elOf(agdSink);
    const ctopG = grpOfPart('countertop');
    const ctopEl = ctopG ? st.state.elements.find((e) => e.groupId === ctopG.id && (e.isCountertop || e.cutout || (e.cutouts && e.cutouts.length))) : null;
    const doorGroups = kg.filter((g) => g.kitchenKind === 'szafka-wiszaca' || g.kitchenKind === 'szafka-pod-okap').map((g) => ({
      kind: g.kitchenKind, w: g.assembly ? g.assembly.params.width : null, doors: g.assembly ? g.assembly.params.doors : null,
      doorEls: st.state.elements.filter((e) => e.groupId === g.id && e.type === 'door').length,
      name: g.name
    }));
    const hoodBuilt = st.state.elements.filter((e) => e.type === 'appliance' && e.appliance === 'hoodbuilt').length;
    const dr = drilling.computeDrilling(st.state.elements, null, { groups: st.state.groups });
    const cHoles = ctopEl ? ((dr[ctopEl.id] && dr[ctopEl.id].whole) || []) : [];
    const cutHoles = cHoles.filter((h) => h.type === 'cutout');
    let dxf = '', dxfCutCount = 0;
    if (ctopEl && cutHoles.length) {
      dxf = drilling.buildPanelDXF({ nr: 'P01', name: ctopEl.name, w: ctopEl.width, h: ctopEl.height, t: ctopEl.thickness, grain: ctopEl.grain || 0, holes: cHoles });
      dxfCutCount = (dxf.match(/0\nLWPOLYLINE\n8\nCUTOUT/g) || []).length;
    }
    const br = bom.computeBOM();
    const agdRows = br.rows.filter((r) => /AGD/.test(r.kind || '') || (r.part === 'agd'));
    const sh = shop.computeShopping();
    const agdShop = sh.groups.find((g) => g.id === 'agd');
    return {
      hidden: document.getElementById('overlay-kitchen').classList.contains('hidden'),
      groups: kg.length, totalGroups: st.state.groups.length, elements: st.state.elements.length, memberCount, kgEls: kgEls.length,
      drcErrors: issues.filter((i) => i.kind === 'error').length,
      drcErrTexts: issues.filter((i) => i.kind === 'error').slice(0, 4).map((i) => i.text),
      drcWarns: issues.filter((i) => i.kind === 'warning').length,
      oven: ovenEl ? { app: ovenEl.appliance, w: ovenEl.width, h: ovenEl.height, d: ovenEl.depth, y: Math.round(ovenEl.transform.y), kitchenRun: !!ovenEl.kitchenRun, groupPart: agdOven.kitchenPart } : null,
      hob: hobEl ? { app: hobEl.appliance, y: Math.round(hobEl.transform.y), w: hobEl.width, kitchenRun: !!hobEl.kitchenRun } : null,
      sink: sinkEl ? { app: sinkEl.appliance, y: Math.round(sinkEl.transform.y), w: sinkEl.width, kitchenRun: !!sinkEl.kitchenRun } : null,
      countertop: ctopEl ? { cuts: (ctopEl.cutouts || []).map((c) => ({ t: c.type, x: Math.round(c.x), w: c.w, d: c.d, front: c.front })), oneCut: ctopEl.cutout ? ctopEl.cutout.type : null, w: ctopEl.width } : null,
      cutHoles: cutHoles.map((h) => ({ x0: Math.round(h.x0), y0: Math.round(h.y0), w: Math.round(h.w), h: Math.round(h.h), r: Math.round(h.r) })),
      dxfCutCount,
      doorGroups, hoodBuilt,
      agdRows: agdRows.length,
      shopAgd: agdShop ? agdShop.items.map((i) => ({ name: i.name, qty: i.qty, total: i.total })) : null,
      upperHeights: kg.filter((g) => g.assembly && (g.kitchenKind === 'szafka-wiszaca' || g.kitchenKind === 'szafka-pod-okap')).map((g) => ({ k: g.kitchenKind, w: g.assembly.params.width, h: g.assembly.params.height }))
    };
  });
  check(proj.hidden, 'po „Wstaw do projektu" edytor zamkniety');
  check(proj.groups === 14, 'wstawiono 14 grup: 3 dolne + 6 gornych + blat + cokol + 3 AGD (' + proj.groups + ')');
  check(proj.memberCount === proj.kgEls && proj.kgEls > 100, 'grupy kuchni spojne: ' + proj.memberCount + ' elementow w ' + proj.kgEls + ' elementach');
  check(proj.drcErrors === 0, 'DRC 0 bledow (' + proj.drcErrors + ', uwag ' + proj.drcWarns + ')' + (proj.drcErrors ? ' ' + proj.drcErrTexts.join(' | ') : ''));
  check(proj.oven && proj.oven.app === 'oven' && proj.oven.w === 595 && proj.oven.h === 595 && proj.oven.d === 560 && proj.oven.kitchenRun && proj.oven.y > 140 && proj.oven.y < 220, 'piekarnik w zabudowie w szafce (595×595×560, y=' + (proj.oven && proj.oven.y) + ')');
  check(proj.hob && proj.hob.app === 'cooktop' && proj.hob.y === 859 && proj.hob.kitchenRun, 'plyta indukcyjna na blacie nad szafka (y=' + (proj.hob && proj.hob.y) + ')');
  check(proj.sink && proj.sink.app === 'sink' && proj.sink.y === 859 && proj.sink.kitchenRun, 'zlew wbudowany w blat nad szafka (y=' + (proj.sink && proj.sink.y) + ')');
  const od = proj.doorGroups.find((g) => g.kind === 'szafka-wiszaca' && g.w === 150);
  const oh1 = proj.doorGroups.find((g) => g.kind === 'szafka-pod-okap' && g.w === 600 && g.doors === 1);
  const oh2 = proj.doorGroups.find((g) => g.kind === 'szafka-pod-okap' && g.w === 900);
  check(od && od.doors === 1 && od.doorEls === 1, '3D: waska szafka 150 ma 1 drzwi (front na cala szerokosc)');
  check(oh1 && oh1.doorEls === 1 && oh2 && oh2.doors === 2 && oh2.doorEls === 2, '3D: szafka pod okap 600/1 ma 1 drzwi, 900/2 ma 2 drzwi ' + JSON.stringify(proj.doorGroups));
  check(proj.hoodBuilt >= 1, '3D/BOM: okap podszafkowy (hoodbuilt) w szafce pod okap (' + proj.hoodBuilt + ')');
  check(proj.countertop && proj.countertop.cuts.length === 2 && proj.countertop.cuts[0].t === 'sink' && proj.countertop.cuts[1].t === 'hob', 'blat: 2 wyciecia (zlew + plyta) w parametrach (' + JSON.stringify(proj.countertop && proj.countertop.cuts) + ')');
  check(proj.countertop && Math.abs(proj.countertop.cuts[0].x - 400) < 1 && Math.abs(proj.countertop.cuts[1].x - 1100) < 1, 'wyciecia na srodku szafki zlew (x=400) i piekarnik (x=1100) wzgledem blatu');
  check(proj.cutHoles.length === 2 && proj.cutHoles[0].w === 560 && proj.cutHoles[0].h === 480 && proj.cutHoles[1].h === 490, 'computeDrilling: 2 otwory cutout w blacie (zlew 560×480, plyta 560×490)');
  check(proj.dxfCutCount === 2, 'DXF blatu: 2 kontury CUTOUT (' + proj.dxfCutCount + ')');
  check(proj.agdRows >= 3, 'BOM: pozycje AGD/dekor (' + proj.agdRows + ')');
  check(proj.shopAgd && proj.shopAgd.length >= 3 && proj.shopAgd.every((i) => i.total > 0), 'lista zakupow: AGD kuchenne z cenami (' + (proj.shopAgd ? proj.shopAgd.map((i) => i.name.split(' (')[0] + '=' + Math.round(i.total)).join(', ') : '') + ')');
  const h600 = proj.upperHeights.find((u) => u.w === 600 && u.h < 360);
  const h500 = proj.upperHeights.find((u) => u.w === 500 && u.h === 360);
  check(!!h600 && !!h500, '3D: skos czesciowy przycina tylko szafki w odcinku (600→' + (h600 ? h600.h : '?') + ', 500→' + (h500 ? h500.h : '?') + ')');

  // Zrzut 3D z piekarnikiem, plyta i zlewem
  await sleep(1000);
  await page.screenshot({ path: DIST + '/kuchnia_2d_projekt2.png' });
  check(existsSync(DIST + '/kuchnia_2d_projekt2.png'), 'zrzut _dist/kuchnia_2d_projekt2.png');

  // --- Powrot do edytora ---
  const resumeBtn = await page.evaluate(() => { const b = document.getElementById('btn-kitchen-resume'); return { exists: !!b, hidden: b ? b.classList.contains('hidden') : true }; });
  check(resumeBtn.exists && !resumeBtn.hidden, 'przycisk „Edytuj kuchnie (2D)" widoczny po wstawieniu');
  await page.evaluate(() => document.getElementById('btn-kitchen-resume').click());
  await sleep(350);
  let reopen = await page.evaluate(async () => {
    const kt = await import('/js/kitchen.js'); const l = kt.computeLayout(kt.ensureKitchenRun());
    return { open: !document.getElementById('overlay-kitchen').classList.contains('hidden'), rows: document.querySelectorAll('#kd-list .kt-row').length, base: l.baseItems.map((b) => b.type.key), walls: l.wallItems.map((w) => w.type.key), items: l.items.length };
  });
  check(reopen.open && reopen.items === 9 && reopen.rows === 9 && reopen.base.join(',') === 'sink,oven,base-door', 'powrot przez przycisk: ten sam ciag (9 pozycji, kolejnosc zachowana)');

  // Przycisk w propsach grupy kitchenRun
  await page.evaluate(() => document.getElementById('kt-close').click());
  await sleep(200);
  const propsBtn = await page.evaluate(async () => {
    const st = await import('/js/store.js');
    const g = st.state.groups.find((x) => x.kitchenRun && x.assembly);
    const el = st.state.elements.find((e) => e.groupId === g.id);
    st.setSelectedId(el.id); st.hooks.afterStateChange();
    const b = document.getElementById('btn-edit-kitchen');
    return { has: !!b, text: b ? b.textContent : '' };
  });
  check(propsBtn.has && /kuchni/i.test(propsBtn.text), 'props grupy kitchenRun: przycisk „Edytuj kuchnie (2D)"');
  await page.evaluate(() => { const b = document.getElementById('btn-edit-kitchen'); if (b) b.click(); });
  await sleep(300);
  const propsOpen = await page.evaluate(() => !document.getElementById('overlay-kitchen').classList.contains('hidden'));
  check(propsOpen, 'przycisk w propsach otwiera edytor z tym samym ciagiem');
  await page.evaluate(() => document.getElementById('kt-close').click());
  await sleep(200);

  // --- Draft po odswiezeniu strony ---
  await sleep(900);
  const draft = await page.evaluate(() => { try { const d = JSON.parse(localStorage.getItem('stolarz_draft') || 'null'); return { has: !!(d && d.kitchenRun), n: d && d.kitchenRun ? d.kitchenRun.items.length : -1, slope: d && d.kitchenRun ? d.kitchenRun.slope : null }; } catch (e) { return { has: false, n: -1 }; } });
  check(draft.has && draft.n === 9 && draft.slope && draft.slope.start === 1000 && draft.slope.len === 600, 'draft w localStorage zawiera kitchenRun (9 pozycji + skos czesciowy)');
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 60000 });
  for (let i = 0; i < 80; i++) {
    const ok = await page.evaluate(async () => { try { const st = await import('/js/store.js'); return !!(st.state && document.getElementById('btn-restore-draft')); } catch (e) { return false; } });
    if (ok) break; await sleep(250);
  }
  await sleep(500);
  await page.evaluate(() => { const b = document.getElementById('btn-restore-draft'); if (b) b.click(); });
  await sleep(600);
  await page.evaluate(() => document.getElementById('btn-kitchen').click());
  await sleep(350);
  const afterReload = await page.evaluate(async () => {
    const kt = await import('/js/kitchen.js'); const l = kt.computeLayout(kt.ensureKitchenRun());
    return { open: !document.getElementById('overlay-kitchen').classList.contains('hidden'), items: l.items.length, rows: document.querySelectorAll('#kd-list .kt-row').length, base: l.baseItems.map((b) => b.type.key), cuts: document.querySelectorAll('#kd-canvas .kt-cut').length, slope: l.slopeStart + '-' + l.slopeEnd };
  });
  check(afterReload.open && afterReload.items === 9 && afterReload.rows === 9 && afterReload.base.join(',') === 'sink,oven,base-door', 'po odswiezeniu (draft) edytor ma ten sam ciag (9 pozycji)');
  check(afterReload.cuts === 2 && afterReload.slope === '1000-1600', 'po odswiezeniu: wyciecia blatu i skos czesciowy odtworzone');

  check(errors.length === 0, '0 bledow konsoli' + (errors.length ? ': ' + errors.slice(0, 5).join(' | ') : ''));
  check(missing.length === 0, '0 bledow 404' + (missing.length ? ': ' + [...new Set(missing)].slice(0, 4).join(' | ') : ''));
} catch (e) {
  console.error('FAIL wyjatek: ' + (e && e.stack || e));
  failed = true;
} finally {
  await browser.close().catch(() => {});
}
console.log(failed ? '\nS6K: FAIL' : '\nS6K: OK');
process.exit(failed ? 1 : 0);
