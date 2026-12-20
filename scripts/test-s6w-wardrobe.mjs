#!/usr/bin/env node
// Test headless S6W — kreator szafy przesuwnej 2D: opcja w Szablonach, edycja z props grupy (podmiana grupy),
// częściowy skos (start + długość) w 2D/3D oraz uporządkowana lista modułów wnętrza (szuflady na dole, półki, drążek).
// Uruchom: node scripts/test-s6w-wardrobe.mjs   (wymaga serwera http://localhost:3000)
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

  // Nowe pomieszczenie 4000 x 3500 x 2600
  await page.evaluate(() => document.getElementById('btn-room-presets').click());
  await sleep(250);
  await page.evaluate(() => { const cards = [...document.querySelectorAll('#rooms-grid .room-card')]; const c = cards.find((x) => x.id === 'btn-room-new'); (c || cards[0]).click(); });
  await sleep(300);
  await page.evaluate(() => { const q = (id) => document.getElementById(id); q('rn-w').value = '4000'; q('rn-d').value = '3500'; q('rn-h').value = '2600'; q('rn-create').click(); });
  await sleep(1200);

  // (d) Opcja z Szablonów widoczna i opisana
  await page.evaluate(() => document.getElementById('btn-templates').click());
  await sleep(350);
  const tplOpt = await page.evaluate(() => {
    const b = document.getElementById('btn-wardrobe-2d');
    const ov = document.getElementById('overlay-templates');
    return { present: !!b, visible: !!(b && ov && !ov.classList.contains('hidden') && b.offsetParent !== null), text: b ? b.textContent.replace(/\s+/g, ' ').trim() : '', cls: b ? b.className : '' };
  });
  check(tplOpt.present && tplOpt.visible && /Szafa przesuwna/i.test(tplOpt.text) && /kreator 2D/i.test(tplOpt.text), 'Szablony: widoczna opcja "Szafa przesuwna — kreator 2D" (' + tplOpt.text.slice(0, 80) + ')');

  // Otwarcie z Szablonów
  await page.evaluate(() => document.getElementById('btn-wardrobe-2d').click());
  await sleep(400);
  const opened = await page.evaluate(() => ({
    open: !document.getElementById('overlay-wardrobe').classList.contains('hidden'),
    tplHidden: document.getElementById('overlay-templates').classList.contains('hidden'),
    svg: !!document.querySelector('#wd-canvas svg#wd-svg')
  }));
  check(opened.open && opened.tplHidden && opened.svg, 'kreator 2D otwarty z Szablonów');

  const setVal = async (id, val) => {
    await page.evaluate((i, v) => { const el = document.getElementById(i); if (!el) throw new Error('brak ' + i); el.value = String(v); el.dispatchEvent(new Event('change', { bubbles: true })); }, id, val);
    await sleep(110);
  };
  const setChk = async (id, v) => {
    await page.evaluate((i, val) => { const el = document.getElementById(i); if (!el) throw new Error('brak ' + i); el.checked = !!val; el.dispatchEvent(new Event('change', { bubbles: true })); }, id, v);
    await sleep(110);
  };

  // Wymiary + częściowy skos (start 300, długość 1100) 1700–2400, lewa strona, ścięte skrzydła
  await setVal('wd-width', 2600);
  await setVal('wd-depth', 600);
  await setVal('wd-slope-mode', 'broken');
  await setVal('wd-slope-low', 1700);
  await setVal('wd-slope-high', 2400);
  await setVal('wd-slope-side', 'left');
  await setVal('wd-slope-start', 300);
  await setVal('wd-slope-run', 1100);
  await setVal('wd-doors', 3);
  await setVal('wd-cutdoor', 'low');
  await setChk('wd-trackshelf', true);
  await setChk('wd-plinth', true);

  // (c) Wnętrze: 1 sekcja z listą modułów: Szuflady x2 (dół), Półka, Półka, Drążek (góra)
  await setVal('wd-sections', 1);
  await sleep(150);
  const clickIn = async (sel) => { const ok = await page.evaluate((s) => { const el = document.querySelector(s); if (!el) return false; el.click(); return true; }, sel); await sleep(150); return ok; };
  // sekcja 0 domyślnie: [drążek] — dodaj szuflady, ustaw 2, przesuń na dół
  await clickIn('.wd-mod-add button[data-add="drawer"][data-sec="0"]');
  await page.evaluate(() => {
    const inp = document.querySelector('.wd-mod-list[data-sec="0"] .wd-mod-row[data-type="drawer"] input[data-field="count"]');
    if (inp) { inp.value = '2'; inp.dispatchEvent(new Event('change', { bubbles: true })); }
  });
  await sleep(160);
  await clickIn('.wd-mod-list[data-sec="0"] .wd-mod-row[data-type="drawer"] button[data-act="down"]');
  // dodaj półkę -> przesuń pod drążek (nad szuflady)
  await clickIn('.wd-mod-add button[data-add="shelf"][data-sec="0"]');
  await clickIn('.wd-mod-list[data-sec="0"] .wd-mod-row[data-type="shelf"] button[data-act="down"]');
  // druga półka -> też pod drążek
  await clickIn('.wd-mod-add button[data-add="shelf"][data-sec="0"]');
  const shelfRows = await page.evaluate(() => [...document.querySelectorAll('.wd-mod-list[data-sec="0"] .wd-mod-row[data-type="shelf"]')].map((r) => r.dataset.mid));
  const topShelfMid = shelfRows[0];
  await clickIn('.wd-mod-list[data-sec="0"] .wd-mod-row[data-mid="' + topShelfMid + '"] button[data-act="down"]');

  const mods = await page.evaluate(async () => {
    const wd = await import('/js/wardrobe.js');
    const run = wd.ensureWardrobeRun();
    const l = wd.computeLayout(run);
    const sec = l.sections[0];
    const svg = document.querySelector('#wd-canvas svg#wd-svg');
    return {
      mods: run.sectionModules[0].map((m) => ({ type: m.type, count: m.count || 0 })),
      type: sec.type, drawers: sec.drawers.length, shelves: sec.shelves.length, rails: sec.rails.length,
      drawerY1: Math.max(...sec.drawers.map((d) => d.y1)), drawerY0: Math.min(...sec.drawers.map((d) => d.y0)),
      shelfMin: Math.min(...sec.shelves), shelfMax: Math.max(...sec.shelves), railY: sec.rails[0],
      svgDrawers: svg ? [...svg.querySelectorAll('.wd-drawer')].map((g) => ({ y0: Number(g.getAttribute('data-y0')), y1: Number(g.getAttribute('data-y1')) })) : [],
      svgShelves: svg ? [...svg.querySelectorAll('.wd-shelf')].map((g) => Number(g.getAttribute('data-y'))) : [],
      svgRails: svg ? [...svg.querySelectorAll('.wd-rail')].map((g) => Number(g.getAttribute('data-y'))) : [],
      slope: l.skos ? { start: l.slopeStart, end: l.slopeEnd, off: l.slopeOffset, run: l.slopeRun, angle: l.actualAngle, ceil0: l.ceilAt(100), ceilA: l.ceilAt(300), ceilM: l.ceilAt(850), ceilB: l.ceilAt(1400), ceilR: l.ceilAt(2000) } : null,
      cutDoors: l.doors.filter((d) => d.cut).length,
      cutLeaves: l.doors.map((d) => ({ i: d.i + 1, cut: !!d.cut, pts: d.pts.length })),
      layoutMods: sec.modules.map((m) => m.type)
    };
  });
  check(mods.mods.map((m) => m.type).join(',') === 'drawer,shelf,shelf,rail' && mods.mods[0].count === 2, 'lista modułów: [Szuflady x2, Półka, Półka, Drążek] (od dołu)');
  check(mods.type === 'mixed' && mods.drawers === 2 && mods.shelves === 2 && mods.rails === 1, 'układ 2D: 2 szuflady, 2 półki, 1 drążek');
  check(mods.drawerY1 < mods.shelfMin && mods.shelfMax < mods.railY && mods.drawerY0 < 60, 'kolejność Y: szuflady (' + Math.round(mods.drawerY0) + '-' + Math.round(mods.drawerY1) + ') < półki (' + Math.round(mods.shelfMin) + '-' + Math.round(mods.shelfMax) + ') < drążek (' + Math.round(mods.railY) + ')');
  check(mods.svgDrawers.length === 2 && mods.svgShelves.length === 2 && mods.svgRails.length === 1 &&
    Math.max(...mods.svgDrawers.map((d) => d.y1)) < Math.min(...mods.svgShelves) && Math.max(...mods.svgShelves) < mods.svgRails[0], 'rysunek SVG: szuflady na dole, nad nimi półki, drążek u góry');

  // (b) częściowy skos w 2D
  const sl = mods.slope;
  check(!!sl && sl.off === 300 && Math.abs(sl.start - 300) < 0.5 && Math.abs(sl.end - 1400) < 0.5 && Math.abs(sl.run - 1100) < 0.5, 'skos częściowy: odcinek 300–1400 mm (długość 1100)');
  check(!!sl && sl.ceil0 === 2400 && sl.ceilA === 1700 && Math.abs(sl.ceilM - 2050) < 1 && sl.ceilB === 2400 && sl.ceilR === 2400, 'wysokość sufitu: płasko 2400 przed/po skosie, 1700→2400 na odcinku');
  check(mods.cutDoors === 2 && mods.cutLeaves[0].cut && mods.cutLeaves[1].cut && !mods.cutLeaves[2].cut, 'ścięte tylko skrzydła w odcinku skosu (2 z 3), 3. skrzydło pełne');

  const svgSlope = await page.evaluate(() => {
    const g = document.querySelector('#wd-canvas svg .wd-slope');
    const cut = document.querySelectorAll('#wd-canvas svg .wd-door[data-cut="1"]').length;
    return g ? { run: g.getAttribute('data-run'), start: g.getAttribute('data-start'), low: g.getAttribute('data-low'), high: g.getAttribute('data-high'), cut } : null;
  });
  check(!!svgSlope && svgSlope.run === '1100' && svgSlope.start === '300' && svgSlope.low === '1700' && svgSlope.high === '2400' && svgSlope.cut === 2, 'SVG: linia skosu tylko na odcinku (data-run 1100, data-start 300), 2 skrzydła ścięte');

  // Wariant skosu prostego z częściowym skrajnym odcinkiem (czyste funkcje)
  const simpleVar = await page.evaluate(async () => {
    const wd = await import('/js/wardrobe.js'); const tpl = await import('/js/templates.js');
    const base = JSON.parse(JSON.stringify(wd.ensureWardrobeRun()));
    const r = Object.assign({}, base, { width: 2600, doors: 3, cutDoor: 'low', slideSystem: 'sevroll-frame-line', plinth: true, trackShelf: true,
      slope: { mode: 'simple', low: 1600, high: 2300, side: 'left', angle: 40, slopeRun: 1000, slopeStart: 400 },
      sections: ['hanging'], sectionModules: [[{ id: 'ms1', type: 'rail', height: 0 }]] });
    const l = wd.computeLayout(r);
    const b = wd.buildWardrobeParams(l);
    const els = tpl.generateFor('szafa-przesuwna', b.params);
    const d = els.filter((e) => e.type === 'door' && e.doorType === 'sliding');
    let maxT = -1e9;
    els.forEach((e) => { if (e.transform) maxT = Math.max(maxT, e.transform.y + (e.height || 0) / 2); });
    return {
      start: l.slopeOffset, a: l.slopeStart, b: l.slopeEnd, run: l.slopeRun, ceilPre: l.ceilAt(100), ceilLow: l.ceilAt(400), ceilEnd: l.ceilAt(1400), ceilPost: l.ceilAt(2000),
      cut: d.filter((x) => x.cutDoor).length, doors: d.length, svgLen: wd.buildElevationSVG(l).length,
      paramStart: b.params.slopedTop.start, paramRun: b.params.slopedTop.slopeRun, paramBroken: b.params.slopedTop.broken, maxT
    };
  });
  check(simpleVar.start === 400 && Math.abs(simpleVar.a - 400) < 0.5 && Math.abs(simpleVar.b - 1400) < 0.5 && simpleVar.run === 1000, 'skos prosty częściowy: odcinek 400–1400 mm');
  check(simpleVar.ceilPre === 2300 && simpleVar.ceilLow === 1600 && Math.abs(simpleVar.ceilEnd - 2300) < 0.5 && simpleVar.ceilPost === 2300, 'skos prosty częściowy: płaski sufit 2300 przed/po, spadek na odcinku');
  check(simpleVar.cut === 2 && simpleVar.doors === 3 && simpleVar.svgLen > 3000 && simpleVar.paramStart === 400 && simpleVar.paramRun === 1000 && simpleVar.paramBroken === false, 'skos prosty częściowy w 3D: 2 ścięte skrzydła, params.start=400, slopeRun=1000');

  // Zrzut 2D z listą modułów
  await sleep(300);
  await page.screenshot({ path: DIST + '/szafa_2d_wnetrze.png' });
  check(existsSync(DIST + '/szafa_2d_wnetrze.png'), 'zrzut _dist/szafa_2d_wnetrze.png');

  // Wstaw do projektu (grupa A)
  await page.evaluate(() => document.getElementById('wd-insert').click());
  await sleep(1600);
  const proj = await page.evaluate(async () => {
    const st = await import('/js/store.js'); const drc = await import('/js/drc.js'); const sc = await import('/js/scene.js'); const bom = await import('/js/bom.js'); const i18n = await import('/js/i18n.js');
    const THREE = await import('three');
    const t = (k) => i18n.t(k);
    const issues = drc.runDRC() || [];
    const wg = st.state.groups.filter((g) => g.wardrobeRun);
    const g = wg[0] || null;
    const els = g ? st.state.elements.filter((e) => e.groupId === g.id) : [];
    const doors = els.filter((e) => e.type === 'door' && e.doorType === 'sliding');
    const cutDoors = doors.filter((d) => d.cutDoor);
    const dr = els.filter((e) => e.type === 'drawer');
    const sh = els.filter((e) => e.name === t('n.shelf'));
    const rl = els.filter((e) => e.name === t('n.hangingRail'));
    const back = els.find((e) => e.backBoard && Array.isArray(e.poly));
    let maxY = null, minY = null;
    if (g) {
      const b = new THREE.Box3();
      g.memberIds.forEach((id) => { const m = sc.elementGroups.get(id); if (m) { m.updateWorldMatrix(true, true); const bb = new THREE.Box3().setFromObject(m); if (!bb.isEmpty()) b.union(bb); } });
      if (!b.isEmpty()) { maxY = b.max.y; minY = b.min.y; }
    }
    const bomRows = ((bom.computeBOM() || {}).rows || []);
    const p = g && g.assembly ? g.assembly.params : null;
    return {
      hidden: document.getElementById('overlay-wardrobe').classList.contains('hidden'),
      groups: wg.length, totalGroups: st.state.groups.length, gid: g ? g.id : null,
      params: p ? { width: p.width, slopedTop: p.slopedTop, interiorModules: p.interiorModules, interior: p.interior } : null,
      elCount: els.length, doorCount: doors.length, cutCount: cutDoors.length,
      drawers: dr.length, drawerYs: dr.map((e) => e.transform.y).sort((a, b) => a - b),
      shelves: sh.length, shelfYs: sh.map((e) => e.transform.y).sort((a, b) => a - b),
      rails: rl.length, railYs: rl.map((e) => e.transform.y),
      backPoly: back ? back.poly.length : 0,
      maxY, minY,
      drcErrors: issues.filter((i) => i.kind === 'error').length,
      drcTexts: issues.filter((i) => i.kind === 'error').slice(0, 3).map((i) => i.text),
      bomRows: bomRows.length,
      bomDrawers: bomRows.filter((r) => r.name && /Szuflada/.test(r.name)).length,
      bomShelves: bomRows.filter((r) => r.name && /Półka/.test(r.name)).length,
      bomRail: bomRows.filter((r) => r.name && /Drążek|Drazek/.test(r.name)).length
    };
  });
  check(proj.hidden && proj.groups === 1 && proj.params && proj.params.width === 2600, 'po "Wstaw" grupa szafa-przesuwna 2600 mm');
  check(proj.doorCount === 3 && proj.cutCount === 2 && proj.backPoly >= 6, '3D: 3 skrzydła (2 ścięte), tył z obrysem częściowego skosu (' + proj.backPoly + ' pkt)');
  check(proj.maxY != null && proj.maxY <= 2600.5 && proj.maxY <= 2400 + 10 && proj.minY >= -2, '3D: max y = ' + (proj.maxY != null ? Math.round(proj.maxY) : '?') + ' <= sufit 2600 (wysokość szafy 2400)');
  check(proj.drawers === 2 && proj.shelves === 2 && proj.rails === 1, '3D: 2 szuflady, 2 półki, 1 drążek');
  check(proj.drawerYs.length === 2 && proj.drawerYs[1] < proj.shelfYs[0] && proj.shelfYs[proj.shelfYs.length - 1] < proj.railYs[0] && proj.drawerYs[0] < 200,
    '3D Y: szuflady (' + proj.drawerYs.map((y) => Math.round(y)).join(', ') + ') < półki (' + proj.shelfYs.map((y) => Math.round(y)).join(', ') + ') < drążek (' + proj.railYs.map((y) => Math.round(y)).join(', ') + ')');
  check(proj.bomDrawers >= 2 && proj.bomShelves >= 2 && proj.bomRail >= 1, 'BOM: szuflady ' + proj.bomDrawers + ', półki ' + proj.bomShelves + ', drążek ' + proj.bomRail);
  check(proj.drcErrors === 0, 'DRC 0 błędów' + (proj.drcErrors ? ' ' + proj.drcTexts.join(' | ') : ''));
  check(!!(proj.params && proj.params.interiorModules && proj.params.interiorModules[0].map((m) => m.type + (m.count || '')).join(',') === 'drawer2,shelf,shelf,rail'), 'params.interiorModules przeniesione do grupy');

  // Zrzut 3D
  await sleep(900);
  await page.screenshot({ path: DIST + '/szafa_2d_projekt2.png' });
  check(existsSync(DIST + '/szafa_2d_projekt2.png'), 'zrzut _dist/szafa_2d_projekt2.png');

  // (a) Edycja z props grupy: przycisk "Edytuj w kreatorze 2D" -> prefill -> zmiana -> Zastosuj podmienia TĘ grupę
  const regalBefore = await page.evaluate(async () => {
    const st = await import('/js/store.js'); const tpl = await import('/js/templates.js'); const props = await import('/js/props.js');
    tpl.applyTemplate('regal', { width: 800, height: 1800, depth: 350 });
    const g = st.state.groups.find((x) => x.wardrobeRun);
    const el = st.state.elements.find((e) => e.groupId === g.id);
    st.setSelectedId(el.id);
    props.refreshProps();
    const btn = document.getElementById('btn-edit-wardrobe-2d');
    return { totalGroups: st.state.groups.length, gid: g.id, regalIds: st.state.groups.filter((x) => !x.wardrobeRun).map((x) => x.id), btn: !!btn, btnText: btn ? btn.textContent.trim() : '' };
  });
  check(regalBefore.btn && /Edytuj w kreatorze 2D/i.test(regalBefore.btnText), 'props grupy: przycisk "Edytuj w kreatorze 2D" (' + regalBefore.btnText + ')');
  await page.evaluate(() => document.getElementById('btn-edit-wardrobe-2d').click());
  await sleep(450);
  const pref = await page.evaluate(() => {
    const val = (id) => { const el = document.getElementById(id); return el ? el.value : null; };
    const chk = (id) => { const el = document.getElementById(id); return el ? el.checked : null; };
    const rows = [...document.querySelectorAll('.wd-mod-list[data-sec="0"] .wd-mod-row')].map((r) => ({ type: r.dataset.type, count: r.querySelector('input[data-field="count"]') ? Number(r.querySelector('input[data-field="count"]').value) : null }));
    const ins = document.getElementById('wd-insert');
    return {
      open: !document.getElementById('overlay-wardrobe').classList.contains('hidden'),
      width: val('wd-width'), depth: val('wd-depth'), low: val('wd-slope-low'), high: val('wd-slope-high'), side: val('wd-slope-side'), start: val('wd-slope-start'), run: val('wd-slope-run'), mode: val('wd-slope-mode'), cut: val('wd-cutdoor'),
      doors: val('wd-doors'), track: chk('wd-trackshelf'), plinth: chk('wd-plinth'),
      rows, insText: ins ? ins.textContent.trim() : '', insEditing: ins ? ins.getAttribute('data-editing') : null
    };
  });
  check(pref.open && pref.width === '2600' && pref.depth === '600' && pref.mode === 'broken' && pref.low === '1700' && pref.high === '2400' && pref.start === '300' && pref.run === '1100' && pref.cut === 'low' && pref.doors === '3' && pref.track === true && pref.plinth === true,
    'prefill z grupy: 2600 x 600, skos 1700–2400, start 300, długość 1100, 3 drzwi, ścięte, cokół i półka stelaża');
  check(pref.rows.map((r) => r.type).join(',') === 'rail,shelf,shelf,drawer' && pref.rows[pref.rows.length - 1].count === 2, 'prefill listy modułów: drążek, półka, półka, szuflady x2');
  check(/Zastosuj/i.test(pref.insText) && pref.insEditing === '1', 'przycisk zapisu w trybie edycji: "Zastosuj"');

  await setVal('wd-width', 2800);
  await sleep(200);
  await page.evaluate(() => document.getElementById('wd-insert').click());
  await sleep(1600);
  const after = await page.evaluate(async () => {
    const st = await import('/js/store.js'); const drc = await import('/js/drc.js');
    const issues = drc.runDRC() || [];
    const wg = st.state.groups.filter((g) => g.wardrobeRun);
    const g = wg[0] || null;
    const els = g ? st.state.elements.filter((e) => e.groupId === g.id) : [];
    const p = g && g.assembly ? g.assembly.params : null;
    return {
      hidden: document.getElementById('overlay-wardrobe').classList.contains('hidden'),
      groups: wg.length, totalGroups: st.state.groups.length, gid: g ? g.id : null,
      regalIds: st.state.groups.filter((x) => !x.wardrobeRun).map((x) => x.id),
      width: p ? p.width : null, name: g ? g.name : '',
      slopedTop: p ? p.slopedTop : null, mods: p && p.interiorModules ? p.interiorModules[0].map((m) => m.type + (m.count || '')).join(',') : null,
      elCount: els.length,
      doors: els.filter((e) => e.type === 'door' && e.doorType === 'sliding').length,
      cut: els.filter((e) => e.cutDoor).length,
      drcErrors: issues.filter((i) => i.kind === 'error').length
    };
  });
  check(after.hidden && after.groups === 1 && after.totalGroups === regalBefore.totalGroups && after.gid === regalBefore.gid, 'cykl edycji: grupa podmieniona na miejscu (ta sama grupa, liczba grup bez zmian: ' + after.totalGroups + ')');
  check(JSON.stringify(after.regalIds) === JSON.stringify(regalBefore.regalIds), 'cykl edycji: inne grupy nietknięte');
  check(after.width === 2800 && /2800/.test(after.name) && after.slopedTop && after.slopedTop.start === 300 && Math.abs(after.slopedTop.slopeRun - 1100) < 0.5 && after.mods === 'drawer2,shelf,shelf,rail', 'po "Zastosuj": szerokość 2800, skos częściowy i lista modułów zachowane');
  check(after.doors === 3 && after.cut === 2 && after.elCount > 20 && after.drcErrors === 0, 'po "Zastosuj": 3 skrzydła (2 ścięte), ' + after.elCount + ' elementów, DRC 0 błędów');

  // Stary interior (typy sekcji) mapuje się na listę modułów (Poddasze / stary kreator)
  const legacy = await page.evaluate(async () => {
    const tpl = await import('/js/templates.js'); const wd = await import('/js/wardrobe.js');
    const p = Object.assign({}, tpl.getTemplate('szafa-przesuwna').defaults, { materialId: 'm-white18', width: 2400, height: 2200, depth: 600, thickness: 18, doors: 3, slideSystem: 'sevroll-frame-line',
      interior: ['hanging', 'shelves', 'drawers'], interiorShelfCount: 3, interiorDrawerCount: 2, builtIn: true, plinthHeight: 80, trackShelf: true, slopedTop: null });
    const els = tpl.generateFor('szafa-przesuwna', p);
    const shelves = els.filter((e) => e.name === 'Półka').length;
    const drawers = els.filter((e) => e.type === 'drawer').length;
    const rails = els.filter((e) => e.name === 'Drążek na wieszaki' || /Drążek/.test(e.name)).length;
    const lay = wd.computeLayout({ width: 2400, height: 2200, depth: 600, doors: 3, slideSystem: 'sevroll-frame-line', slideSystem_: '', slope: { mode: 'none', low: 1500, high: 2200, side: 'left', angle: 40, slopeRun: 0, slopeStart: 0 }, cutDoor: 'none', plinth: true, plinthHeight: 80, trackShelf: true, sections: ['hanging', 'shelves', 'mixed'], interiorShelfCount: 3, interiorDrawerCount: 2, wall: 'back', offset: 0, wallLength: 3000 });
    return { shelves, drawers, rails, mods: lay.sections.map((s) => s.modules.map((m) => m.type).join('+')).join(' | '), types: lay.sections.map((s) => s.type) };
  });
  check(legacy.shelves >= 3 && legacy.drawers >= 2 && legacy.rails >= 1, 'stary interior (hanging/shelves/drawers) mapowany na moduły: półki ' + legacy.shelves + ', szuflady ' + legacy.drawers + ', drążki ' + legacy.rails);
  check(legacy.mods === 'rail | shelf+shelf+shelf | drawer+shelf+rail' && JSON.stringify(legacy.types) === JSON.stringify(['hanging', 'shelves', 'mixed']), 'mapowanie starego interior w computeLayout: ' + legacy.mods);

  check(errors.length === 0, '0 błędów konsoli' + (errors.length ? ': ' + errors.slice(0, 4).join(' | ') : ''));
  check(missing.length === 0, '0 błędów 404' + (missing.length ? ': ' + [...new Set(missing)].slice(0, 4).join(' | ') : ''));
} catch (e) {
  console.error('FAIL wyjątek: ' + (e && e.stack || e));
  failed = true;
} finally {
  await browser.close().catch(() => {});
}
console.log(failed ? '\nS6W: FAIL' : '\nS6W: OK');
process.exit(failed ? 1 : 0);
