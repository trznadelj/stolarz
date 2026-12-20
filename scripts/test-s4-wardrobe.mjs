#!/usr/bin/env node
// Test headless S4 — dedykowany edytor szafy przesuwnej 2D (elewacja z wymiarami, skos lamany) + generowanie do 3D.
// Uruchom: node scripts/test-s4-wardrobe.mjs   (wymaga serwera http://localhost:3000)
import { launch } from 'puppeteer-core';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
const CAND = [process.env.CHROME_PATH, process.env.BROWSER_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'].filter(Boolean);
const BROWSER = CAND.find((p) => existsSync(p));
if (!BROWSER) { console.error('Brak przegladarki'); process.exit(2); }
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
  await page.evaluateOnNewDocument(() => { try { localStorage.setItem('stolarz-intro-done', '1'); localStorage.setItem('stolarz_profile', 'stolarz'); } catch (e) {} });
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  for (let i = 0; i < 80; i++) {
    const ok = await page.evaluate(async () => { try { const st = await import('/js/store.js'); return !!(st.state && document.getElementById('btn-wardrobe-2d')); } catch (e) { return false; } });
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
  const roomInfo = await page.evaluate(async () => { const st = await import('/js/store.js'); return { w: st.room.width, d: st.room.depth, h: st.room.height, els: st.state.elements.length }; });
  check(roomInfo.w === 4000 && roomInfo.d === 3500 && roomInfo.h === 2600 && roomInfo.els === 0, 'nowe pomieszczenie 4000 x 3500 x 2600 (puste)');

  // Kafelek na starcie + pozycja w kreatorach Szablonow
  await page.evaluate(() => document.getElementById('btn-templates').click());
  await sleep(350);
  const entry = await page.evaluate(() => { const b = document.getElementById('btn-wardrobe-2d'); return { tile: !!document.getElementById('btn-start-szafa'), entry: !!b, visible: !!(b && b.offsetParent !== null), hidden: b ? b.classList.contains('profile-hidden') : true }; });
  check(entry.tile && entry.entry && entry.visible && !entry.hidden, 'kafelek na starcie + pozycja w Szablonach (profil stolarz)');

  // Otwarcie edytora z Szablonow
  await page.evaluate(() => document.getElementById('btn-wardrobe-2d').click());
  await sleep(400);
  const opened = await page.evaluate(() => ({
    open: !document.getElementById('overlay-wardrobe').classList.contains('hidden'),
    svg: !!document.querySelector('#wd-canvas svg#wd-svg'),
    btns: ['wd-svg', 'wd-png', 'wd-insert', 'wd-example', 'wd-reset'].every((id) => !!document.getElementById(id))
  }));
  check(opened.open && opened.svg && opened.btns, 'edytor otwarty: rysunek SVG + przyciski eksportu/wstawienia');

  // Ustawienia: 2900 x 600, 3 skrzydla, skos lamany 1780-2488 (lewa), 1 skrzydlo sciete, 3 sekcje, polka pod stelaz
  const setVal = async (id, val) => {
    await page.evaluate((i, v) => { const el = document.getElementById(i); if (!el) throw new Error('brak ' + i); el.value = String(v); el.dispatchEvent(new Event('change', { bubbles: true })); }, id, val);
    await sleep(110);
  };
  const setChk = async (id, v) => {
    await page.evaluate((i, val) => { const el = document.getElementById(i); if (!el) throw new Error('brak ' + i); el.checked = !!val; el.dispatchEvent(new Event('change', { bubbles: true })); }, id, v);
    await sleep(110);
  };
  await setVal('wd-width', 2900);
  await setVal('wd-depth', 600);
  await setVal('wd-slope-mode', 'broken');
  await setVal('wd-slope-low', 1780);
  await setVal('wd-slope-high', 2488);
  await setVal('wd-slope-side', 'left');
  await setVal('wd-slope-angle', 40);
  await setVal('wd-doors', 3);
  await setVal('wd-cutdoor', 'low');
  await setChk('wd-trackshelf', true);
  await setChk('wd-plinth', true);
  await setVal('wd-sections', 3);
  // Nowy model wnętrza: sekcja 2 (indeks 2) = tylko szuflady (usuń domyślny drążek, dodaj szuflady x3)
  await page.evaluate(() => {
    const list = document.querySelector('.wd-mod-list[data-sec="2"]');
    const del = list && list.querySelector('.wd-mod-row button[data-act="del"]');
    if (del) del.click();
  });
  await sleep(150);
  await page.evaluate(() => { const b = document.querySelector('.wd-mod-add button[data-add="drawer"][data-sec="2"]'); if (b) b.click(); });
  await sleep(150);
  await page.evaluate(() => {
    const inp = document.querySelector('.wd-mod-list[data-sec="2"] .wd-mod-row[data-type="drawer"] input[data-field="count"]');
    if (inp) { inp.value = '3'; inp.dispatchEvent(new Event('change', { bubbles: true })); }
  });
  await sleep(150);

  const lay = await page.evaluate(async () => {
    const wd = await import('/js/wardrobe.js');
    const l = wd.computeLayout(wd.ensureWardrobeRun());
    return {
      W: l.W, D: l.D, H: l.H, low: l.low, drop: l.drop, mode: l.mode, slopeRun: l.slopeRun, angle: l.actualAngle,
      leafCount: l.leafCount, doorW: l.doorW, doorH: l.doorH, overlap: l.overlap, cutOn: l.cutOn,
      cutDoors: l.doors.filter((d) => d.cut).length, doors: l.doors.length,
      sections: l.sections.map((s) => s.type), shelves: l.sections.map((s) => s.shelves.length), drawers: l.sections.map((s) => s.drawers.length),
      track: l.track, plinthH: l.plinthH, warn: { over: l.overLimit, leaf: l.leafOver, forced: l.doorsForced, noFlat: l.noFlat }
    };
  });
  check(lay.W === 2900 && lay.D === 600 && lay.H === 2488 && lay.low === 1780 && lay.drop === 708, 'wymiary: 2900 x 600, skos lamany 1780-2488 (spadek 708)');
  check(lay.mode === 'broken' && Math.abs(lay.slopeRun - 708 / Math.tan(40 * Math.PI / 180)) < 2 && Math.abs(lay.angle - 40) < 0.2, 'skos lamany: odcinek skosny ' + Math.round(lay.slopeRun) + ' mm, kat ' + lay.angle.toFixed(1) + ' st.');
  check(lay.leafCount === 3 && Math.abs(lay.doorW - 981.3) < 1 && lay.cutOn && lay.cutDoors === 1 && lay.doors === 3, '3 skrzydla (981 mm), 1 skrzydlo sciete (trapez)');
  check(JSON.stringify(lay.sections) === JSON.stringify(['hanging', 'shelves', 'drawers']) && lay.drawers[2] === 3 && lay.shelves[1] === 3, '3 sekcje: wieszaki / polki (3) / szuflady (3)');
  check(!!lay.track && lay.plinthH === 80 && Math.abs(lay.track.x0 - lay.slopeRun) < 2 && Math.abs(lay.track.x1 - (2900 - 18)) < 2, 'polka pod stelaz pod plaskim sufitem, cokol 80 mm');
  check(!lay.warn.over && !lay.warn.leaf && !lay.warn.forced && !lay.warn.noFlat, 'brak ostrzezen (limit sciany 3960, skrzydlo <= 1200)');

  // Rysunek elewacji: wymiary i geometria
  const svgInfo = await page.evaluate(() => {
    const svg = document.querySelector('#wd-canvas svg');
    const txt = svg ? svg.textContent : '';
    const doors = svg ? svg.querySelectorAll('.wd-door') : [];
    const cut = svg ? svg.querySelector('.wd-door[data-cut="1"]') : null;
    const cutPoly = cut ? cut.querySelector('polygon') : null;
    const slope = svg ? svg.querySelector('.wd-slope') : null;
    return {
      svgLen: svg ? svg.outerHTML.length : 0, txt,
      doorCount: doors.length, cutCount: svg ? svg.querySelectorAll('.wd-door[data-cut="1"]').length : 0,
      cutPts: cutPoly ? cutPoly.getAttribute('points').trim().split(/\s+/).length : 0,
      slope: slope ? { low: slope.getAttribute('data-low'), high: slope.getAttribute('data-high'), run: slope.getAttribute('data-run'), side: slope.getAttribute('data-side') } : null,
      track: !!svg.querySelector('.wd-track'),
      root: svg ? { mode: svg.getAttribute('data-mode'), leaves: svg.getAttribute('data-leaves'), w: svg.getAttribute('data-w'), low: svg.getAttribute('data-low'), high: svg.getAttribute('data-high') } : null
    };
  });
  check(svgInfo.doorCount === 3 && svgInfo.cutCount === 1 && svgInfo.cutPts === 5, 'elewacja: 3 skrzydla (1 trapez sciete, 5 punktow)');
  check(svgInfo.slope && svgInfo.slope.low === '1780' && svgInfo.slope.high === '2488' && svgInfo.slope.side === 'left' && Math.abs(Number(svgInfo.slope.run) - 844) <= 2, 'linia skosu: 1780-2488, strona lewa, odcinek ~844 mm');
  check(svgInfo.track, 'rysunek: polka pod stelaz');
  check(/981/.test(svgInfo.txt) && /2900/.test(svgInfo.txt), 'lancuch skrzydelek (981) + szerokosc calkowita (2900)');
  check(/Skos 708/.test(svgInfo.txt) && /Niska 1780/.test(svgInfo.txt) && /Wysoka 2488/.test(svgInfo.txt) && /Skos 40/.test(svgInfo.txt), 'wymiary pionowe: Niska 1780 / Skos 708 / Wysoka 2488 + kat skosu');
  check(/Skrzyd.o 2348/.test(svgInfo.txt) && /Cok.. 80/.test(svgInfo.txt) && /Pas 40/.test(svgInfo.txt), 'lancuch pionowy: Cokol 80 / Skrzydlo 2348 / Pas 40');
  check(svgInfo.root && svgInfo.root.mode === 'broken' && svgInfo.root.leaves === '3' && svgInfo.root.w === '2900', 'atrybuty SVG (tryb, skrzydla, wymiary)');

  // Eksport SVG / PNG
  const exp = await page.evaluate(async () => {
    const wd = await import('/js/wardrobe.js');
    const svg = wd.exportSVGString();
    const png = await wd.elevationPNGDataURL(1200);
    return { svgLen: svg.length, svgOk: svg.indexOf('<svg') === 0 && svg.indexOf('</svg>') > 0, pngLen: png.length, pngHead: png.slice(0, 22) };
  });
  check(exp.svgOk && exp.svgLen > 5000, 'eksport SVG niepusty (' + exp.svgLen + ' znakow)');
  check(exp.pngHead === 'data:image/png;base64,' && exp.pngLen > 20000, 'eksport PNG niepusty (' + exp.pngLen + ' znakow dataURL)');

  // Zrzut ekranu elewacji 2D
  await sleep(350);
  await page.screenshot({ path: DIST + '/szafa_2d.png' });
  check(existsSync(DIST + '/szafa_2d.png'), 'zrzut _dist/szafa_2d.png');

  // Wstaw do projektu 3D
  await page.evaluate(() => document.getElementById('wd-insert').click());
  await sleep(1600);
  const proj = await page.evaluate(async () => {
    const st = await import('/js/store.js'); const drc = await import('/js/drc.js'); const sc = await import('/js/scene.js'); const bom = await import('/js/bom.js'); const cut = await import('/js/cut.js');
    const THREE = await import('three');
    const issues = drc.runDRC() || [];
    const wg = st.state.groups.filter((g) => g.wardrobeRun);
    const g = wg[0] || null;
    const els = g ? st.state.elements.filter((e) => e.groupId === g.id) : [];
    const doors = els.filter((e) => e.type === 'door' && e.doorType === 'sliding');
    const cutDoors = doors.filter((d) => d.cutDoor && Array.isArray(d.poly));
    const polys = cutDoors.map((d) => d.poly.length);
    let maxY = null, minY = null;
    if (g) {
      const b = new THREE.Box3();
      g.memberIds.forEach((id) => { const m = sc.elementGroups.get(id); if (m) { m.updateWorldMatrix(true, true); const bb = new THREE.Box3().setFromObject(m); if (!bb.isEmpty()) b.union(bb); } });
      if (!b.isEmpty()) { maxY = b.max.y; minY = b.min.y; }
    }
    let bomRows = 0; try { bomRows = ((bom.computeBOM() || {}).rows || []).length; } catch (e) {}
    let cutPanels = 0; try { cutPanels = (cut.collectPanels() || []).length; } catch (e) {}
    const p = g && g.assembly ? g.assembly.params : null;
    return {
      hidden: document.getElementById('overlay-wardrobe').classList.contains('hidden'),
      groups: wg.length, totalGroups: st.state.groups.length, totalEls: st.state.elements.length,
      kind: g && g.assembly ? g.assembly.kind : null,
      name: g ? g.name : '',
      params: p ? {
        width: p.width, height: p.height, depth: p.depth, doors: p.doors, slideSystem: p.slideSystem,
        interior: p.interior, builtIn: p.builtIn, trackShelf: p.trackShelf, plinthHeight: p.plinthHeight,
        slopedTop: p.slopedTop, matBody: p.materialId, matFront: p.doorMaterialId
      } : null,
      elCount: els.length,
      doorCount: doors.length, cutDoorCount: cutDoors.length, cutPolyLens: polys,
      slidingSystems: [...new Set(doors.map((d) => d.slideSystem))],
      maxY, minY,
      drcErrors: issues.filter((i) => i.kind === 'error').length,
      drcErrTexts: issues.filter((i) => i.kind === 'error').slice(0, 3).map((i) => i.text),
      bomRows, cutPanels,
      panels: sc.panelMeshes.length
    };
  });
  check(proj.hidden, 'po "Wstaw do projektu" edytor zamkniety');
  check(proj.groups === 1 && proj.kind === 'szafa-przesuwna' && /2900/.test(proj.name), 'wstawiono grupe szafa-przesuwna (' + proj.name + ')');
  const pt = proj.params;
  const st2 = pt && pt.slopedTop;
  check(!!pt && pt.width === 2900 && pt.depth === 600 && pt.height === 2488 && pt.doors === 3 && pt.slideSystem === 'sevroll-frame-line', 'parametry: 2900 x 600 x 2488, 3 skrzydla, system Sevroll');
  check(!!st2 && st2.low === 1780 && st2.high === 2488 && st2.side === 'left' && st2.cutDoors === 1 && st2.broken === true && Math.abs(st2.slopeRun - 844) <= 2, 'slopedTop: {low 1780, high 2488, left, cutDoors 1, broken, slopeRun ~844}');
  check(!!pt && pt.builtIn === true && pt.trackShelf === true && JSON.stringify(pt.interior) === JSON.stringify(['hanging', 'shelves', 'drawers']), 'builtIn + trackShelf + 3 sekcje (wieszaki/polki/szuflady)');
  check(proj.doorCount === 3 && proj.cutDoorCount === 1 && proj.cutPolyLens[0] === 5 && proj.slidingSystems.length === 1 && proj.slidingSystems[0] === 'sevroll-frame-line', '3 drzwi przesuwne (1 trapez, 5 punktow)');
  check(proj.maxY != null && proj.maxY <= roomInfo.h + 0.5 && proj.maxY <= 2488 + 10 && proj.minY >= -2, 'max y = ' + (proj.maxY != null ? Math.round(proj.maxY) : '?') + ' (min y = ' + (proj.minY != null ? Math.round(proj.minY * 10) / 10 : '?') + ') <= sufit ' + roomInfo.h + ' (wysokosc szafy 2488 + polowa plyty wierzchu)');
  check(proj.drcErrors === 0, 'DRC 0 bledow' + (proj.drcErrors ? ' ' + proj.drcErrTexts.join(' | ') : ''));
  check(proj.bomRows > 0 && proj.cutPanels > 0, 'BOM i rozkroj dzialaja (BOM ' + proj.bomRows + ' poz., rozkroj ' + proj.cutPanels + ' formatek)');
  check(proj.elCount > 25 && proj.panels > 20, 'scena 3D: elementy ' + proj.elCount + ', meshe ' + proj.panels);

  // Zrzut 3D po wstawieniu
  await sleep(900);
  await page.screenshot({ path: DIST + '/szafa_2d_projekt.png' });
  check(existsSync(DIST + '/szafa_2d_projekt.png'), 'zrzut _dist/szafa_2d_projekt.png');

  // Ponowne Wstaw z szersza szafa (3000) podmienia grupe bez duplikatow
  await page.evaluate(() => document.getElementById('btn-wardrobe-2d').click());
  await sleep(350);
  await setVal('wd-width', 3000);
  await sleep(200);
  await page.evaluate(() => document.getElementById('wd-insert').click());
  await sleep(1600);
  const proj2 = await page.evaluate(async () => {
    const st = await import('/js/store.js'); const drc = await import('/js/drc.js');
    const issues = drc.runDRC() || [];
    const wg = st.state.groups.filter((g) => g.wardrobeRun);
    const g = wg[0] || null;
    const els = g ? st.state.elements.filter((e) => e.groupId === g.id) : [];
    const doors = els.filter((e) => e.type === 'door' && e.doorType === 'sliding');
    const cutDoors = doors.filter((d) => d.cutDoor && Array.isArray(d.poly));
    const saved = st.serializeProject();
    return {
      hidden: document.getElementById('overlay-wardrobe').classList.contains('hidden'),
      groups: wg.length, totalGroups: st.state.groups.length, totalEls: st.state.elements.length,
      width: g && g.assembly ? g.assembly.params.width : null,
      slopedTop: g && g.assembly ? g.assembly.params.slopedTop : null,
      name: g ? g.name : '',
      doorCount: doors.length, cutCount: cutDoors.length, elCount: els.length,
      drcErrors: issues.filter((i) => i.kind === 'error').length,
      savedRun: saved.wardrobeRun ? { width: saved.wardrobeRun.width, sec: saved.wardrobeRun.sections.length, mode: saved.wardrobeRun.slope.mode, cut: saved.wardrobeRun.cutDoor } : null
    };
  });
  check(proj2.hidden && proj2.groups === 1 && proj2.totalGroups === proj.totalGroups, 'kolejne "Wstaw" podmienia grupe (nadal 1, grup lacznie ' + proj2.totalGroups + ', brak duplikatow)');
  check(proj2.width === 3000 && /3000/.test(proj2.name) && proj2.doorCount === 3 && proj2.cutCount === 1 && proj2.elCount === proj.elCount, 'aktualizacja szerokosci 2900 -> 3000 (3 drzwi, 1 trapez, elementy ' + proj2.elCount + ')');
  check(proj2.slopedTop && proj2.slopedTop.low === 1780 && proj2.slopedTop.high === 2488 && proj2.slopedTop.cutDoors === 1, 'slopedTop zachowany po aktualizacji');
  check(proj2.drcErrors === 0, 'DRC 0 bledow po aktualizacji');
  check(proj2.savedRun && proj2.savedRun.width === 3000 && proj2.savedRun.sec === 3 && proj2.savedRun.mode === 'broken' && proj2.savedRun.cut === 'low', 'stan wardrobeRun zapisany w projekcie (szer. 3000, 3 sekcje, skos lamany, skrzydlo sciete)');

  // Warianty skosu (czyste funkcje): prosty + skrzydlo sciete (wszystkie przyciete), lamany bez scietego, brak skosu z cokolem
  const variants = await page.evaluate(async () => {
    const wd = await import('/js/wardrobe.js'); const tpl = await import('/js/templates.js');
    const base = wd.ensureWardrobeRun();
    const clone = (o) => JSON.parse(JSON.stringify(o));
    const out = {};
    // prosty + cut
    let r = clone(base); r.width = 2400; r.doors = 3; r.slope = { mode: 'simple', low: 1500, high: 2400, side: 'left', angle: 40, slopeRun: 0 }; r.cutDoor = 'low'; r.plinth = true;
    let l = wd.computeLayout(r); let b = wd.buildWardrobeParams(l);
    let els = tpl.generateFor('szafa-przesuwna', b.params);
    out.simple = { mode: l.mode, leaves: l.leafCount, cutDoorPolys: els.filter((e) => e.cutDoor).length, doors: els.filter((e) => e.type === 'door' && e.doorType === 'sliding').length, slopes: els.filter((e) => e.noCollide).length, svg: wd.buildElevationSVG(l).length };
    // lamany bez scietego
    r = clone(base); r.width = 2900; r.doors = 3; r.slope = { mode: 'broken', low: 1780, high: 2488, side: 'right', angle: 40, slopeRun: 0 }; r.cutDoor = 'none'; r.plinth = true;
    l = wd.computeLayout(r); b = wd.buildWardrobeParams(l);
    els = tpl.generateFor('szafa-przesuwna', b.params);
    out.brokenNoCut = { cutDoorsParam: b.params.slopedTop.cutDoors, broken: b.params.slopedTop.broken, cutDoorPolys: els.filter((e) => e.cutDoor).length, doors: els.filter((e) => e.type === 'door' && e.doorType === 'sliding').length, noCollide: els.every((e) => e.noCollide), svgLen: wd.buildElevationSVG(l).length };
    // brak skosu + cokol
    r = clone(base); r.width = 2000; r.height = 2200; r.doors = 2; r.slope = { mode: 'none', low: 1500, high: 2200, side: 'left', angle: 40, slopeRun: 0 }; r.plinth = true; r.plinthHeight = 80; r.trackShelf = true;
    l = wd.computeLayout(r); b = wd.buildWardrobeParams(l);
    els = tpl.generateFor('szafa-przesuwna', b.params);
    out.flat = { sloped: b.params.slopedTop, builtIn: b.params.builtIn, plinthPanels: els.filter((e) => e.name === 'Cokół' || /plinth|Cok/i.test(e.name)).length, doors: els.filter((e) => e.type === 'door' && e.doorType === 'sliding').length, svgLen: wd.buildElevationSVG(l).length, plinthH: l.plinthH };
    // ostrzezenie: skrzydlo > 1200
    r = clone(base); r.width = 3200; r.doors = 2; r.slideSystem = 'sevroll-drive'; r.slope = { mode: 'none', low: 1500, high: 2400, side: 'left', angle: 40, slopeRun: 0 };
    l = wd.computeLayout(r);
    out.wide = { leafCount: l.leafCount, forced: l.doorsForced, leafW: l.doorW, svgLen: wd.buildElevationSVG(l).length };
    return out;
  });
  check(variants.simple.mode === 'simple' && variants.simple.cutDoorPolys === 3 && variants.simple.doors === 3 && variants.simple.svg > 3000, 'skos prosty + skrzydlo sciete: 3 skrzydla przyciete linia skosu');
  check(variants.brokenNoCut.broken === true && variants.brokenNoCut.cutDoorsParam === 0 && variants.brokenNoCut.cutDoorPolys === 0 && variants.brokenNoCut.doors === 3 && variants.brokenNoCut.noCollide, 'skos lamany bez skrzydla scietego: 3 drzwi (bez trapezow), geometria lamana');
  check(variants.flat.sloped === null && variants.flat.builtIn === true && variants.flat.plinthPanels === 1 && variants.flat.doors === 2, 'brak skosu + cokol: 2 drzwi + panel cokolu');
  check(variants.wide.leafCount === 3 && variants.wide.forced === true, 'szerokie skrzydlo: system wymusza 3 skrzydla zamiast 2 (limit szerokosci)');
  check(variants.simple.svg > 3000 && variants.brokenNoCut.svgLen > 3000 && variants.flat.svgLen > 3000 && variants.wide.svgLen > 3000, 'rysunki SVG dla wszystkich wariantow generuja sie poprawnie');

  check(errors.length === 0, '0 bledow konsoli' + (errors.length ? ': ' + errors.slice(0, 4).join(' | ') : ''));
  check(missing.length === 0, '0 bledow 404' + (missing.length ? ': ' + [...new Set(missing)].slice(0, 4).join(' | ') : ''));
} catch (e) {
  console.error('FAIL wyjatek: ' + (e && e.stack || e));
  failed = true;
} finally {
  await browser.close().catch(() => {});
}
console.log(failed ? '\nS4: FAIL' : '\nS4: OK');
process.exit(failed ? 1 : 0);
