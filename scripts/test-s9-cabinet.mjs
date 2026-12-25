#!/usr/bin/env node
// Test headless S9 — uniwersalny kreator mebli (szafy i szafki):
// model (piony + lista elementów), elewacja SVG, generator 3D, BOM/DRC, Wstaw do projektu, edycja grupy,
// warianty: szafa przesuwna, szafka wisząca, szafka dolna. Zrzuty: _dist/mebel_kreator.png, _dist/mebel_kreator_3d.png.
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
  await page.evaluateOnNewDocument(() => { try { if (!sessionStorage.getItem('s9_init')) { localStorage.clear(); sessionStorage.setItem('s9_init', '1'); } localStorage.setItem('stolarz-intro-done', '1'); localStorage.setItem('stolarz_profile', 'stolarz'); } catch (e) {} });
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  for (let i = 0; i < 90; i++) {
    const ok = await page.evaluate(async () => { try { const st = await import('/js/store.js'); return !!(st.state && document.getElementById('btn-templates')); } catch (e) { return false; } });
    if (ok) break; await sleep(250);
  }
  await sleep(500);

  // Nowe pomieszczenie 4200 x 3200 x 2600 (przez UI)
  await page.evaluate(() => document.getElementById('btn-room-presets').click());
  await sleep(250);
  await page.evaluate(() => { const cards = [...document.querySelectorAll('#rooms-grid .room-card')]; const c = cards.find((x) => x.id === 'btn-room-new'); (c || cards[0]).click(); });
  await sleep(300);
  await page.evaluate(() => { const q = (id) => document.getElementById(id); q('rn-w').value = '4200'; q('rn-d').value = '3200'; q('rn-h').value = '2600'; q('rn-create').click(); });
  await sleep(1200);

  // Wejście: Szablony → sekcja Kreatory → karta "Kreator mebla — uniwersalny"
  await page.evaluate(() => document.getElementById('btn-templates').click());
  await sleep(350);
  const cardInfo = await page.evaluate(() => {
    const b = document.getElementById('btn-cabinet');
    const sec = document.getElementById('tpl-creators');
    return { open: !document.getElementById('overlay-templates').classList.contains('hidden'), hasSec: !!sec && !!sec.querySelector('#btn-cabinet'), text: b ? b.textContent : '', hidden: b ? b.classList.contains('hidden') || b.classList.contains('profile-hidden') : null };
  });
  check(cardInfo.open && cardInfo.hasSec, 'Szablony: karta kreatora w sekcji #tpl-creators');
  check(/Kreator mebla/.test(cardInfo.text) && cardInfo.hidden === false, 'karta "Kreator mebla — uniwersalny" widoczna w profilu stolarz');
  await page.evaluate(() => document.getElementById('btn-cabinet').click());
  await sleep(400);

  const ed = await page.evaluate(() => ({
    open: !document.getElementById('overlay-cabinet').classList.contains('hidden'),
    tplHidden: document.getElementById('overlay-templates').classList.contains('hidden'),
    type: !!document.getElementById('cb-type'),
    palette: [...document.querySelectorAll('.cb-mod-pal .kt-pal-btn')].map((b) => b.dataset.addMod),
    secs: document.querySelectorAll('.cb-sec-row').length,
    svg: !!document.querySelector('#cb-canvas svg#cb-svg-el'),
    modRows: document.querySelectorAll('.cb-mod-row').length
  }));
  check(ed.open && ed.tplHidden && ed.type && ed.svg, 'overlay #overlay-cabinet otwarty z Szablonów, edytor + SVG');
  check(JSON.stringify(ed.palette) === JSON.stringify(['space', 'shelf', 'shelf-half', 'drawer-inner', 'rod', 'cargo']), 'paleta modułów: ' + ed.palette.join(', '));
  check(ed.secs === 2 && ed.modRows > 0, 'start: 2 piony, lista elementów (' + ed.modRows + ')');

  const setInput = async (sel, val, evt) => {
    await page.evaluate((s, v, ev) => { const el = document.querySelector(s); if (!el) return; if (el.type === 'checkbox') el.checked = !!v; else el.value = v; el.dispatchEvent(new Event(ev || 'change', { bubbles: true })); }, sel, val, evt || 'change');
    await sleep(120);
  };

  // UI: wymiary
  await setInput('#cb-width', '1600');
  let sv = await page.evaluate(() => { const s = document.querySelector('#cb-canvas svg#cb-svg-el'); return s ? { w: s.dataset.w, h: s.dataset.h, secs: s.dataset.sections, type: s.dataset.type } : null; });
  check(sv && sv.w === '1600' && sv.h === '2200' && sv.secs === '2', 'UI: zmiana szerokosci -> elewacja 1600 x 2200, 2 piony');

  // UI: typ przesuwna → skrzydła przesuwne w SVG, sekcja drzwi przesuwnych; powrót do skrzydlowej
  await setInput('#cb-type', 'przesuwna');
  let slv = await page.evaluate(() => ({
    type: document.querySelector('#cb-canvas svg#cb-svg-el').dataset.type,
    slides: document.querySelectorAll('#cb-canvas .cb-slide').length,
    leaves: !!document.getElementById('cb-slide-leaves'),
    systems: document.querySelectorAll('#cb-slide-system option').length
  }));
  check(slv.type === 'przesuwna' && slv.slides >= 2 && slv.leaves && slv.systems >= 4, 'UI: typ przesuwna -> ' + slv.slides + ' skrzydła w elewacji, systemy ' + slv.systems);
  await setInput('#cb-type', 'skrzydlowa');

  // UI: paleta — dodanie cargo do pionu 1, kolejność (▲), usuwanie
  await page.evaluate(() => document.querySelector('.cb-sec-row[data-sec="0"]').click());
  await sleep(150);
  const beforeAdd = await page.evaluate(async () => (await import('/js/store.js')).state.cabinetConfig.sections[0].modules.map((m) => m.type));
  await page.evaluate(() => document.querySelector('.kt-pal-btn[data-add-mod="cargo"]').click());
  await sleep(180);
  const afterAdd = await page.evaluate(async () => (await import('/js/store.js')).state.cabinetConfig.sections[0].modules.map((m) => m.type));
  check(afterAdd.length === beforeAdd.length + 1 && afterAdd[afterAdd.length - 1] === 'cargo', 'UI: dodanie Cargo z palety do pionu 1 (' + afterAdd.join(',') + ')');
  // ▲ przesuwa cargo w górę
  await page.evaluate(() => { const rows = [...document.querySelectorAll('.cb-mod-row')]; const r = rows.find((x) => x.dataset.type === 'cargo'); r.querySelector('button[data-act="up"]').click(); });
  await sleep(180);
  const afterUp = await page.evaluate(async () => (await import('/js/store.js')).state.cabinetConfig.sections[0].modules.map((m) => m.type));
  check(afterUp[afterUp.length - 2] === 'cargo', 'UI: ▲ przesuwa Cargo wyżej (' + afterUp.join(',') + ')');
  // drag & drop: ostatni element na początek listy
  const dnd = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('.cb-mod-row')];
    const list = document.querySelector('.cb-mod-list');
    const dragRow = rows[rows.length - 1];
    const targetRow = rows[0];
    const before = rows.map((r) => r.dataset.type);
    const dt = new DataTransfer();
    dragRow.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt }));
    const rect = targetRow.getBoundingClientRect();
    targetRow.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt, clientX: rect.left + 20, clientY: rect.top + 2 }));
    targetRow.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt, clientX: rect.left + 20, clientY: rect.top + 2 }));
    dragRow.dispatchEvent(new DragEvent('dragend', { bubbles: true, cancelable: true, dataTransfer: dt }));
    return { before, dropTarget: list ? true : false };
  });
  await sleep(250);
  const afterDnd = await page.evaluate(async () => (await import('/js/store.js')).state.cabinetConfig.sections[0].modules.map((m) => m.type));
  check(dnd.dropTarget && afterDnd[0] === dnd.before[dnd.before.length - 1], 'UI: drag & drop — ostatni element na górę (' + afterDnd.join(',') + ')');

  // UI: drzwi pionu — 1 drzwi z podziałem pionowym (2 rzędy, wysokość 700)
  await setInput('#cb-door-count', '1');
  await setInput('#cb-door-rows', '2');
  const splitVisible = await page.evaluate(() => !!document.getElementById('cb-door-split'));
  await setInput('#cb-door-split', '700');
  let doorUi = await page.evaluate(() => {
    const gs = [...document.querySelectorAll('#cb-canvas .cb-door:not(.cb-slide)')].filter((g) => g.dataset.section === '0');
    return { split: !!document.getElementById('cb-door-split'), rows: gs.map((g) => ({ row: g.dataset.row, w: +g.dataset.w, h: +g.dataset.h, side: g.dataset.side })) };
  });
  check(splitVisible && doorUi.split && doorUi.rows.length === 2 && doorUi.rows[0].row === '0' && doorUi.rows[1].row === '1', 'UI: 1 pion — 2 drzwi z podziałem pionowym (2 rzędy)');
  check(Math.abs(doorUi.rows[0].h - 698) <= 1 && Math.abs(doorUi.rows[1].h - 1492) <= 1, 'UI: podział 700 mm (bez cokołu, drzwi 2194) -> górne ' + doorUi.rows[0].h + ', dolne ' + doorUi.rows[1].h);

  // UI: dodanie / usunięcie pionu, auto-dopasowanie szerokości
  await page.evaluate(() => document.getElementById('cb-add-sec').click());
  await sleep(200);
  let secs3 = await page.evaluate(async () => { const st = await import('/js/store.js'); const c = st.state.cabinetConfig; return { n: c.sections.length, widths: c.sections.map((s) => s.width), inner: c.width - 2 * c.thickness }; });
  check(secs3.n === 3 && Math.abs(secs3.widths.reduce((a, b) => a + b, 0) + 2 * 18 - secs3.inner) <= 0.5, 'UI: dodanie pionu (3) + dopasowanie szerokości (' + secs3.widths.join('+') + ')');
  await page.evaluate(() => { const b = document.querySelector('.cb-sec-row[data-sec="2"] button[data-act="del-sec"]'); if (b) b.click(); });
  await sleep(200);
  await setInput('.cb-sec-row[data-sec="0"] input[data-sec-w="0"]', '500');
  const fitW = await page.evaluate(async () => { const st = await import('/js/store.js'); const c = st.state.cabinetConfig; return { n: c.sections.length, w: c.sections.map((s) => s.width), inner: c.width - 2 * c.thickness }; });
  check(fitW.n === 2 && Math.abs(fitW.w[0] - 500) <= 1 && Math.abs(fitW.w[0] + fitW.w[1] + 18 - fitW.inner) <= 0.5, 'UI: edycja szerokości pionu 1 -> 500, pion 2 auto-dopasowany do ' + fitW.w[1]);

  // ── Konfiguracja docelowa (a): 2 piony 800+800 (auto 800+746), pion A: cargo+2x szuflada+polka+auto,
  //    pion B: drazek+auto+polka+polka-polowka+2x szuflada+przestrzen; drzwi: A 1, B 2 z podzialem 2 rzedy (700)
  const buildCfg = await page.evaluate(async () => {
    const cabinet = await import('/js/cabinet.js');
    const st = await import('/js/store.js');
    const cfg = {
      kind: 'mebel-generyczny', type: 'skrzydlowa', width: 1600, height: 2200, depth: 600, thickness: 18,
      materialId: null, doorMaterialId: null,
      plinth: { enabled: true, height: 80, type: 'board' }, back: { type: 'mdf' },
      sliding: { leaves: 3, system: 'sevroll-frame-line' }, wall: 'back', offset: 0, mountY: 0,
      sections: [
        { width: 800, modules: [
          { type: 'space', height: 0 }, { type: 'shelf', height: 0 },
          { type: 'drawer-inner', height: 150 }, { type: 'drawer-inner', height: 150 },
          { type: 'cargo', height: 600, count: 1 }
        ] },
        { width: 800, modules: [
          { type: 'rod', height: 60 }, { type: 'space', height: 0 }, { type: 'shelf', height: 0 },
          { type: 'shelf-half', half: 'width', side: 'right' },
          { type: 'drawer-inner', height: 150 }, { type: 'drawer-inner', height: 150 }, { type: 'space', height: 120 }
        ] }
      ],
      doors: { perSection: [ { count: 1, rows: 1, splitH: 0 }, { count: 2, rows: 2, splitH: 700 } ] }
    };
    const cfgNorm = JSON.parse(JSON.stringify(cfg));
    // nadaj stabilne id modułom
    cfgNorm.sections.forEach((s, si) => s.modules.forEach((m, mi) => { m.id = 'a' + si + '-' + mi; }));
    st.state.cabinetConfig = cfgNorm;
    cabinet.renderAll();
    const lay = (await import('/js/cabinet-model.js')).computeCabinetLayout(cfgNorm);
    return { lay: { widths: lay.sections.map((s) => s.w), innerH: lay.innerH, yBot: lay.yBot, yTop: lay.yTop, warnings: lay.warnings, doors: lay.doors.map((d) => ({ section: d.section, row: d.row, rows: d.rows, side: d.side, w: d.w, h: d.h, y: d.y })) } };
  });
  await sleep(300);
  check(Math.abs(buildCfg.lay.widths[0] - 800) <= 0.5 && Math.abs(buildCfg.lay.widths[1] - 746) <= 0.5, 'model: piony 800+800 -> auto-dopasowanie 800 + 746 (przegroda 18)');
  check(buildCfg.lay.doors.length === 5, 'model: drzwi 5 (A: 1, B: 2x2 z podziałem) -> ' + buildCfg.lay.doors.length);
  const dA = buildCfg.lay.doors.find((d) => d.section === 0);
  const dBu = buildCfg.lay.doors.find((d) => d.section === 1 && d.row === 0 && d.side === 'left');
  const dBl = buildCfg.lay.doors.find((d) => d.section === 1 && d.row === 1 && d.side === 'left');
  check(Math.abs(dBu.h - 698) <= 0.6 && Math.abs(dBl.h - 1412) <= 0.6 && Math.abs(dA.h - 2114) <= 0.6, 'model: drzwi A h=' + dA.h.toFixed(1) + ', B góra ' + dBu.h.toFixed(1) + ' / dół ' + dBl.h.toFixed(1));
  check(Math.abs((dBu.y + dBu.h / 2) - 2197) <= 0.5 && Math.abs((dBl.y - dBl.h / 2) - 83) <= 0.5, 'model: drzwi B góra do 2197, dół od 83 (cokół 80 + 3)');

  // Elewacja SVG — wymiary, elementy, drzwi, etykiety
  const svgInfo = await page.evaluate(() => {
    const svg = document.querySelector('#cb-canvas svg#cb-svg-el');
    if (!svg) return null;
    const txt = svg.textContent || '';
    const secs = [...svg.querySelectorAll('.cb-sec')].map((g) => ({ i: +g.dataset.section, w: +g.dataset.w, x0: +g.dataset.x0, x1: +g.dataset.x1 }));
    const items = [...svg.querySelectorAll('.cb-item')].map((g) => ({ sec: +g.dataset.section, type: g.dataset.type, h: +g.dataset.h }));
    const doors = [...svg.querySelectorAll('.cb-door:not(.cb-slide)')].map((g) => ({ sec: +g.dataset.section, row: g.dataset.row, side: g.dataset.side, w: +g.dataset.w, h: +g.dataset.h }));
    const dims = [...svg.querySelectorAll('[data-dim]')].map((g) => g.dataset.dim);
    return {
      w: svg.dataset.w, h: svg.dataset.h, secs, items, doors, dims, txt,
      viewBox: svg.getAttribute('viewBox')
    };
  });
  check(!!svgInfo && svgInfo.secs.length === 2 && svgInfo.secs[0].w === 800 && svgInfo.secs[1].w === 746, 'SVG: 2 piony o szerokości 800 i 746 (data-w)');
  check(/800/.test(svgInfo.txt) && /746/.test(svgInfo.txt), 'SVG: łańcuch szerokości z etykietami 800 / 746');
  const cntItems = {};
  svgInfo.items.forEach((it) => { cntItems[it.type] = (cntItems[it.type] || 0) + 1; });
  check(cntItems.shelf === 2 && cntItems['shelf-half'] === 1 && cntItems['drawer-inner'] === 4 && cntItems.rod === 1 && cntItems.cargo === 1 && cntItems.space >= 3,
    'SVG: elementy — półki 2, półka-połówka 1, szuflady wewn. 4, drążek 1, cargo 1, przestrzenie ' + cntItems.space);
  check(/Półka/.test(svgInfo.txt) && /Półka-połówka/.test(svgInfo.txt) && /Szuflada wewn\./.test(svgInfo.txt) && /Drążek/.test(svgInfo.txt) && /Cargo/.test(svgInfo.txt), 'SVG: etykiety elementów (Półka, Półka-połówka, Szuflada wewn., Drążek, Cargo)');
  check(svgInfo.doors.length === 5 && svgInfo.doors.filter((d) => d.sec === 1 && d.row === '0').length === 2 && svgInfo.doors.filter((d) => d.sec === 1 && d.row === '1').length === 2, 'SVG: drzwi 5 (pion A 1, pion B 2+2 z podziałem pionowym)');
  check(Math.abs(svgInfo.doors.find((d) => d.sec === 1 && d.row === '0').h - 698) <= 1, 'SVG: drzwi górne 698, dolne 1412 (data-h)');
  check(svgInfo.dims.indexOf('total') >= 0 && svgInfo.dims.indexOf('totalH') >= 0 && svgInfo.dims.some((x) => x.indexOf('section-0') === 0) && svgInfo.dims.some((x) => x.indexOf('items-') === 0) && svgInfo.dims.indexOf('doorUpper') >= 0 && svgInfo.dims.indexOf('doorLower') >= 0, 'SVG: łańcuchy wymiarów (total, totalH, section, items, doorUpper/doorLower)');
  check(/G 36\d/.test(svgInfo.txt) && /D 36\d/.test(svgInfo.txt), 'SVG: etykiety drzwi z podziałem (G/D)');
  await sleep(300);
  await page.screenshot({ path: DIST + '/mebel_kreator.png' });
  check(existsSync(DIST + '/mebel_kreator.png'), 'zrzut _dist/mebel_kreator.png (elewacja)');

  // Wstaw do projektu
  await page.evaluate(() => document.getElementById('cb-insert').click());
  await sleep(1800);
  const proj = await page.evaluate(async () => {
    const st = await import('/js/store.js'); const drc = await import('/js/drc.js'); const sc = await import('/js/scene.js');
    const bom = await import('/js/bom.js'); const cut = await import('/js/cut.js'); const drill = await import('/js/drilling.js');
    const hinge = await import('/js/hinge.js');
    const issues = drc.runDRC() || [];
    const wg = st.state.groups.filter((g) => g.cabinetRun);
    const g = wg[0] || null;
    const els = g ? st.state.elements.filter((e) => e.groupId === g.id) : [];
    const byType = {};
    els.forEach((e) => { const k = e.type + (e.appliance ? ':' + e.appliance : ''); byType[k] = (byType[k] || 0) + 1; });
    const doors = els.filter((e) => e.type === 'door');
    const drw = els.filter((e) => e.type === 'drawer');
    const panels = els.filter((e) => e.type === 'panel');
    let maxY = null, minY = null;
    if (g) {
      const THREE = await import('three');
      const b = new THREE.Box3();
      g.memberIds.forEach((id) => { const m = sc.elementGroups.get(id); if (m) { m.updateWorldMatrix(true, true); const bb = new THREE.Box3().setFromObject(m); if (!bb.isEmpty()) b.union(bb); } });
      if (!b.isEmpty()) { maxY = b.max.y; minY = b.min.y; }
    }
    let bomRes = null, cutPanels = 0, drillCount = 0;
    try { bomRes = bom.computeBOM(); } catch (e) { bomRes = { err: String(e) }; }
    try { cutPanels = (cut.collectPanels() || []).length; } catch (e) {}
    try { const dm = drill.computeDrilling(st.state.elements, null, { groups: st.state.groups }); drillCount = Object.keys(dm || {}).length; } catch (e) {}
    const p = g && g.assembly ? g.assembly.params : null;
    return {
      hidden: document.getElementById('overlay-cabinet').classList.contains('hidden'),
      groups: wg.length, totalGroups: st.state.groups.length, kind: g && g.assembly ? g.assembly.kind : null, name: g ? g.name : '',
      gid: g ? g.id : null,
      elCount: els.length, byType,
      doorCount: doors.length, drawerCount: drw.length, panelCount: panels.length,
      hingeOk: doors.every((d) => (d.hingeCount || 0) >= Math.max(hinge.hingeCountForHeight(d.height, d.width, { wall: !!d.wallFront }), d.width > 650 ? 3 : 0)),
      hingeTotal: doors.reduce((a, d) => a + (d.hingeCount || 0), 0),
      doorRows: doors.map((d) => ({ name: d.name, w: Math.round(d.width), h: Math.round(d.height), hc: d.hingeCount, side: d.hingeSide })),
      drwInfo: drw.map((d) => ({ w: Math.round(d.width), h: Math.round(d.height), d: Math.round(d.depth), z: Math.round(d.transform.z), ft: d.frontThickness })),
      cargoCount: els.filter((e) => e.appliance === 'cargo-basket').length,
      railCount: els.filter((e) => e.appliance === 'hanger-rail').length,
      partW: panels.filter((p2) => Math.abs(p2.thickness - 18) < 0.01 && p2.height > 1500 && p2.width < 700).length,
      maxY, minY,
      sections: p ? p.sections.map((s) => ({ width: s.width, types: s.modules.map((m) => m.type) })) : null,
      paramsOK: !!p && p.type === 'skrzydlowa' && p.plinth && p.plinth.enabled === true && p.plinth.height === 80 && p.sections.length === 2,
      drcErrors: issues.filter((i) => i.kind === 'error').length,
      drcErrTexts: issues.filter((i) => i.kind === 'error').slice(0, 5).map((i) => i.text),
      drcWarns: issues.filter((i) => i.kind === 'warning').map((i) => i.text).slice(0, 12),
      bomRows: bomRes && bomRes.rows ? bomRes.rows.length : -1,
      bomHw: bomRes && bomRes.hardware ? bomRes.hardware : null,
      cutPanels, drillCount,
      meshes: sc.panelMeshes ? sc.panelMeshes.length : 0
    };
  });
  check(proj.hidden, 'po "Wstaw do projektu" edytor zamknięty');
  check(proj.groups === 1 && proj.kind === 'mebel-generyczny' && /Mebel na wymiar/.test(proj.name), 'wstawiono grupę mebel-generyczny (cabinetRun): ' + proj.name);
  check(proj.paramsOK && proj.sections[0].types.join(',') === 'space,shelf,drawer-inner,drawer-inner,cargo' && proj.sections[1].types.join(',') === 'rod,space,shelf,shelf-half,drawer-inner,drawer-inner,space', 'assembly.params: sekcje i lista elementów zapisane');
  check(proj.panelCount === 10 && proj.partW >= 1, '3D: panele ' + proj.panelCount + ' (boki, dno, wierzch, plecy, przegroda, 2 półki, półka-połówka, cokół)');
  check(proj.doorCount === 5 && proj.drawerCount === 4 && proj.cargoCount === 1 && proj.railCount === 1, '3D: drzwi 5, szuflady wewn. 4, cargo 1, drążek 1');
  check(proj.hingeOk, 'drzwi: zawiasy wg wysokości (razem ' + proj.hingeTotal + ')');
  check(proj.drawerCount === 4 && proj.drwInfo.every((d) => d.ft === 16 && d.h === 142), 'szuflady wewnętrzne: front 16 mm, wysokość 142 (150 - 8)');
  check(proj.drcErrors === 0, 'DRC 0 błędów' + (proj.drcErrors ? ': ' + proj.drcErrTexts.join(' | ') : '') + (proj.drcWarns.length ? ' (uwag ' + proj.drcWarns.length + ': ' + proj.drcWarns.slice(0, 3).join(' | ') + ')' : ''));
  check(proj.bomRows > 5 && proj.cutPanels > 5 && proj.drillCount > 5, 'BOM (' + proj.bomRows + ' poz.), rozkrój (' + proj.cutPanels + ' formatek), wiercenia (' + proj.drillCount + ' płyt)');
  check(proj.bomHw && proj.bomHw.hinge > 0 && proj.bomHw.cargo >= 1, 'BOM okucia: zawiasy ' + (proj.bomHw && proj.bomHw.hinge) + ', cargo ' + (proj.bomHw && proj.bomHw.cargo));
  check(proj.maxY != null && proj.maxY <= 2200 + 12 && proj.minY >= -2, '3D: wysokość grupy ' + Math.round(proj.minY) + '..' + Math.round(proj.maxY) + ' mm');
  check(proj.meshes > 10, 'scena 3D: meshe ' + proj.meshes);
  await sleep(700);
  await page.screenshot({ path: DIST + '/mebel_kreator_3d.png' });
  check(existsSync(DIST + '/mebel_kreator_3d.png'), 'zrzut _dist/mebel_kreator_3d.png (3D)');

  // Edycja grupy: "Edytuj w kreatorze mebla" → zmiana szerokości 1800 → Zastosuj (podmiana bez duplikatów)
  const openEdit = await page.evaluate(async (gid) => {
    const st = await import('/js/store.js');
    const res = st.hooks.openCabinetGroup ? st.hooks.openCabinetGroup(gid) : false;
    return { res, open: !document.getElementById('overlay-cabinet').classList.contains('hidden'), btn: document.getElementById('cb-insert') ? document.getElementById('cb-insert').textContent : '', editing: document.getElementById('cb-insert') ? document.getElementById('cb-insert').dataset.editing : null };
  }, proj.gid);
  check(openEdit.open && openEdit.editing === '1' && /Zastosuj/.test(openEdit.btn), 'edycja grupy: kreator otwarty z parametrami grupy (' + openEdit.btn.trim() + ')');
  await sleep(250);
  await setInput('#cb-width', '1800');
  await sleep(200);
  await page.evaluate(() => document.getElementById('cb-insert').click());
  await sleep(1500);
  const proj2 = await page.evaluate(async (oldGid) => {
    const st = await import('/js/store.js'); const drc = await import('/js/drc.js');
    const issues = drc.runDRC() || [];
    const wg = st.state.groups.filter((g) => g.cabinetRun);
    const g = wg[0] || null;
    const els = g ? st.state.elements.filter((e) => e.groupId === g.id) : [];
    const ids = new Set(st.state.elements.map((e) => e.id));
    const orphanGroups = (st.state.groups || []).filter((gg) => gg.assembly && gg.assembly.kind === 'mebel-generyczny').length;
    return {
      hidden: document.getElementById('overlay-cabinet').classList.contains('hidden'),
      groups: wg.length, sameId: g ? g.id === oldGid : false, genGroups: orphanGroups,
      elCount: els.length, width: g && g.assembly ? g.assembly.params.width : null,
      secW: g && g.assembly ? g.assembly.params.sections.map((s) => s.width) : null,
      doors: els.filter((e) => e.type === 'door').length, drawers: els.filter((e) => e.type === 'drawer').length,
      badMembers: g ? g.memberIds.filter((id) => !ids.has(id)).length : -1,
      memberMismatch: g ? Math.abs(g.memberIds.length - els.length) : -1,
      drcErrors: issues.filter((i) => i.kind === 'error').length,
      totalEls: st.state.elements.length, totalGroups: st.state.groups.length
    };
  }, proj.gid);
  check(proj2.hidden && proj2.groups === 1 && proj2.sameId && proj2.genGroups === 1, 'Zastosuj: podmieniona ta sama grupa (bez duplikatów), grup mebel-generyczny = ' + proj2.genGroups);
  check(proj2.width === 1800 && proj2.secW && proj2.secW[0] === 800 && proj2.secW[1] === 946, 'Zastosuj: nowa szerokość 1800 -> piony ' + (proj2.secW || []).join(' + '));
  check(proj2.doors === 5 && proj2.drawers === 4 && proj2.badMembers === 0 && proj2.memberMismatch === 0 && proj2.drcErrors === 0, 'Zastosuj: elementy odbudowane (drzwi ' + proj2.doors + ', szuflady ' + proj2.drawers + '), DRC 0 błędów');

  // ── Wariant (b1): szafa przesuwna
  const varRun = await page.evaluate(async (which) => {
    const cabinet = await import('/js/cabinet.js');
    const model = await import('/js/cabinet-model.js');
    const st = await import('/js/store.js');
    const cfg = model.sampleConfig(which);
    if (which === 'przesuwna') { cfg.width = 2000; cfg.height = 2400; cfg.depth = 620; cfg.sliding.leaves = 3; cfg.sliding.system = 'sevroll-frame-line'; cfg.plinth = { enabled: true, height: 80, type: 'board' }; cfg.doors.perSection.forEach((d) => { d.count = 0; }); }
    if (which === 'wiszaca') { cfg.width = 800; cfg.height = 720; cfg.depth = 320; cfg.mountY = 1450; cfg.plinth = { enabled: false, height: 80, type: 'board' }; }
    if (which === 'dolna') { cfg.width = 800; cfg.height = 820; cfg.depth = 560; cfg.plinth = { enabled: true, height: 100, type: 'legs' }; }
    cabinet.openCabinet();
    st.state.cabinetConfig = cfg;
    cabinet.renderAll();
    return cfg.type;
  }, 'przesuwna');
  await sleep(400);
  const slSvg = await page.evaluate(() => {
    const svg = document.querySelector('#cb-canvas svg#cb-svg-el');
    return { type: svg.dataset.type, slides: svg.querySelectorAll('.cb-slide').length, txt: svg.textContent };
  });
  check(varRun === 'przesuwna' && slSvg.type === 'przesuwna' && slSvg.slides === 3, 'wariant przesuwna: elewacja ze skrzydłami (' + slSvg.slides + ')');
  await page.evaluate(() => document.getElementById('cb-insert').click());
  await sleep(1500);
  const slProj = await page.evaluate(async () => {
    const st = await import('/js/store.js'); const drc = await import('/js/drc.js'); const bom = await import('/js/bom.js');
    const issues = drc.runDRC() || [];
    const wg = st.state.groups.filter((g) => g.cabinetRun);
    const g = wg[0] || null;
    const els = g ? st.state.elements.filter((e) => e.groupId === g.id) : [];
    const doors = els.filter((e) => e.type === 'door');
    let br = null; try { br = bom.computeBOM(); } catch (e) {}
    const oz = g && g.assembly && g.assembly.origin ? g.assembly.origin.z : 0;
    const xs = doors.map((d) => ({ x: Math.round(d.transform.x), z: Math.round((d.transform.z - oz) * 10) / 10 }));
    return {
      groups: wg.length, genGroups: (st.state.groups || []).filter((gg) => gg.assembly && gg.assembly.kind === 'mebel-generyczny').length,
      type: g && g.assembly ? g.assembly.params.type : null,
      sliding: doors.filter((d) => d.doorType === 'sliding').map((d) => ({ w: Math.round(d.width), h: Math.round(d.height), sys: d.slideSystem, z: Math.round(d.transform.z) })),
      hinges: doors.reduce((a, d) => a + (d.hingeCount || 0), 0),
      panelCount: els.filter((e) => e.type === 'panel').length,
      drcErrors: issues.filter((i) => i.kind === 'error').length, drcErr: issues.filter((i) => i.kind === 'error').slice(0, 3).map((i) => i.text),
      bomRows: br && br.rows ? br.rows.length : -1,
      slidingBom: br && br.sliding ? br.sliding.length : 0,
      xs
    };
  });
  check(slProj.groups === 1 && slProj.genGroups === 1 && slProj.type === 'przesuwna', 'wariant przesuwna: wstawiona (podmieniła poprzedni mebel, 1 grupa)');
  check(slProj.sliding.length === 3 && slProj.sliding.every((d) => d.sys === 'sevroll-frame-line') && slProj.hinges === 0, 'wariant przesuwna: 3 skrzydła przesuwne (bez zawiasów)');
  check(slProj.xs.every((d) => Math.abs(d.z) <= 310), 'wariant przesuwna: skrzydła w obrysie głębokości 620 (z=' + slProj.xs.map((d) => d.z).join(',') + ')');
  check(slProj.drcErrors === 0, 'wariant przesuwna: DRC 0 błędów' + (slProj.drcErrors ? ' ' + slProj.drcErr.join(' | ') : ''));
  check(slProj.bomRows > 5 && slProj.slidingBom >= 1, 'wariant przesuwna: BOM (' + slProj.bomRows + ' poz., systemy przesuwne ' + slProj.slidingBom + ')');

  // ── Wariant (b2): szafka wisząca (bez cokołu, montaż na ścianie, zawieszenie w BOM)
  await page.evaluate(async () => {
    const cabinet = await import('/js/cabinet.js'); const model = await import('/js/cabinet-model.js'); const st = await import('/js/store.js');
    const cfg = model.sampleConfig('wiszaca');
    cfg.width = 800; cfg.height = 720; cfg.depth = 320; cfg.mountY = 1450; cfg.plinth = { enabled: false, height: 80, type: 'board' };
    cabinet.openCabinet(); st.state.cabinetConfig = cfg; cabinet.renderAll();
  });
  await sleep(300);
  await page.evaluate(() => document.getElementById('cb-insert').click());
  await sleep(1400);
  const wiProj = await page.evaluate(async () => {
    const st = await import('/js/store.js'); const drc = await import('/js/drc.js'); const bom = await import('/js/bom.js');
    const issues = drc.runDRC() || [];
    const wg = st.state.groups.filter((g) => g.cabinetRun);
    const g = wg[0] || null;
    const els = g ? st.state.elements.filter((e) => e.groupId === g.id) : [];
    let br = null; try { br = bom.computeBOM(); } catch (e) {}
    const plinth = els.filter((e) => e.name === 'Cokół' || /cokół/i.test(e.name || ''));
    const legs = els.filter((e) => e.type === 'leg');
    const ys = els.filter((e) => e.transform).map((e) => e.transform.y);
    return {
      groups: wg.length, type: g && g.assembly ? g.assembly.params.type : null,
      plinth: plinth.length, legs: legs.length, elCount: els.length,
      minY: Math.min(...ys), hasSusp: (st.state.hardware || []).filter((h) => h.type === 'suspension').reduce((a, h) => a + h.count, 0),
      bomHw: br && br.hardware ? br.hardware : null,
      drcErrors: issues.filter((i) => i.kind === 'error').length, drcErr: issues.filter((i) => i.kind === 'error').slice(0, 3).map((i) => i.text),
      top: g && g.assembly ? g.assembly.params.height + g.assembly.params.mountY : null
    };
  });
  check(wiProj.groups === 1 && wiProj.type === 'wiszaca' && wiProj.plinth === 0 && wiProj.legs === 0, 'wariant wisząca: bez cokołu i nóżek');
  check(wiProj.minY >= 1440, 'wariant wisząca: elementy nad podłogą (min y ~ ' + Math.round(wiProj.minY) + ' mm, montaż 1450)');
  check(wiProj.hasSusp >= 2 && wiProj.bomHw && wiProj.bomHw.suspension >= 2, 'wariant wisząca: zawieszenie w BOM (' + (wiProj.bomHw && wiProj.bomHw.suspension) + ')');
  check(wiProj.drcErrors === 0, 'wariant wisząca: DRC 0 błędów' + (wiProj.drcErrors ? ' ' + wiProj.drcErr.join(' | ') : ''));

  // ── Wariant (b3): szafka dolna (nóżki 100 mm)
  await page.evaluate(async () => {
    const cabinet = await import('/js/cabinet.js'); const model = await import('/js/cabinet-model.js'); const st = await import('/js/store.js');
    const cfg = model.sampleConfig('dolna');
    cfg.width = 800; cfg.height = 820; cfg.depth = 560; cfg.plinth = { enabled: true, height: 100, type: 'legs' };
    cabinet.openCabinet(); st.state.cabinetConfig = cfg; cabinet.renderAll();
  });
  await sleep(300);
  const doSvg = await page.evaluate(() => { const svg = document.querySelector('#cb-canvas svg#cb-svg-el'); return { type: svg.dataset.type, txt: svg.textContent }; });
  check(doSvg.type === 'dolna' && /Nóżki/.test(doSvg.txt), 'wariant dolna: elewacja z nóżkami');
  await page.evaluate(() => document.getElementById('cb-insert').click());
  await sleep(1400);
  const doProj = await page.evaluate(async () => {
    const st = await import('/js/store.js'); const drc = await import('/js/drc.js'); const bom = await import('/js/bom.js');
    const issues = drc.runDRC() || [];
    const wg = st.state.groups.filter((g) => g.cabinetRun);
    const g = wg[0] || null;
    const els = g ? st.state.elements.filter((e) => e.groupId === g.id) : [];
    let br = null; try { br = bom.computeBOM(); } catch (e) {}
    const legs = els.filter((e) => e.type === 'leg');
    const doors = els.filter((e) => e.type === 'door');
    return {
      groups: wg.length, type: g && g.assembly ? g.assembly.params.type : null,
      legs: legs.length, legH: legs.length ? legs[0].height : 0, doors: doors.length,
      drawers: els.filter((e) => e.type === 'drawer').length,
      bomRows: br && br.rows ? br.rows.length : -1, bomLegs: br && br.hardware ? br.hardware.legs : 0,
      hingeTotal: doors.reduce((a, d) => a + (d.hingeCount || 0), 0),
      drcErrors: issues.filter((i) => i.kind === 'error').length, drcErr: issues.filter((i) => i.kind === 'error').slice(0, 3).map((i) => i.text),
      warnings: issues.filter((i) => i.kind === 'warning').map((i) => i.text).slice(0, 6)
    };
  });
  check(doProj.groups === 1 && doProj.type === 'dolna' && doProj.legs >= 4 && doProj.legH === 100, 'wariant dolna: wstawiona z nóżkami (' + doProj.legs + ' × ' + doProj.legH + ' mm)');
  check(doProj.doors >= 1 && doProj.drawers >= 1 && doProj.bomRows > 5 && doProj.bomLegs >= 4, 'wariant dolna: drzwi ' + doProj.doors + ', szuflady ' + doProj.drawers + ', BOM ' + doProj.bomRows + ' poz., nóżki w BOM ' + doProj.bomLegs);
  check(doProj.drcErrors === 0, 'wariant dolna: DRC 0 błędów' + (doProj.drcErrors ? ' ' + doProj.drcErr.join(' | ') : ''));

  // Podsumowanie konsoli
  check(errors.length === 0, '0 błędów konsoli' + (errors.length ? ': ' + errors.slice(0, 5).join(' | ') : ''));
  check(missing.length === 0, '0 błędów 404/HTTP' + (missing.length ? ': ' + missing.slice(0, 5).join(' | ') : ''));
} catch (e) {
  console.error('EXCEPTION', e && e.stack || e);
  failed = true;
} finally {
  await browser.close();
}
console.log(failed ? 'S9_CABINET_FAIL' : 'S9_CABINET_OK');
process.exit(failed ? 1 : 0);
