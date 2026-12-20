#!/usr/bin/env node
// Test headless S3 — dedykowany edytor kuchni 2D (elewacja z wymiarami) + generowanie do 3D.
// Uruchom: node .video_tools/test-s3-kuchnia.mjs   (wymaga serwera http://localhost:3000)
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
  await page.evaluateOnNewDocument(() => { try { localStorage.setItem('stolarz-intro-done', '1'); localStorage.setItem('stolarz_profile', 'stolarz'); } catch (e) {} });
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
  const roomInfo = await page.evaluate(async () => { const st = await import('/js/store.js'); return { w: st.room.width, d: st.room.depth, h: st.room.height, els: st.state.elements.length }; });
  check(roomInfo.w === 4000 && roomInfo.d === 3500 && roomInfo.h === 2600 && roomInfo.els === 0, 'nowe pomieszczenie 4000×3500×2600 (puste)');

  // Otwarcie edytora z menu
  await page.evaluate(() => document.getElementById('btn-kitchen').click());
  await sleep(300);
  const opened = await page.evaluate(() => ({
    open: !document.getElementById('overlay-kitchen').classList.contains('hidden'),
    pal: document.querySelectorAll('.kt-pal-btn').length,
    svg: !!document.querySelector('#kd-canvas svg')
  }));
  check(opened.open && opened.pal === 20 && opened.svg, 'edytor otwarty: paleta 20 typów + rysunek SVG');

  // Dodanie 6 różnych szafek dolnych
  const addTypes = ['base-door', 'drawers', 'sink', 'oven', 'cargo', 'waste'];
  for (const t of addTypes) {
    const okBtn = await page.evaluate((ty) => { const b = document.querySelector('.kt-pal-btn[data-type="' + ty + '"]'); if (!b) return false; b.click(); return true; }, t);
    if (!okBtn) check(false, 'brak przycisku palety: ' + t);
    await sleep(70);
  }
  let lay = await page.evaluate(async () => { const kt = await import('/js/kitchen.js'); const l = kt.computeLayout(kt.ensureKitchenRun()); return { n: l.items.length, lower: l.lowerLen, upper: l.upperLen, total: l.totalRun, types: l.baseItems.map((b) => b.type.key), nums: l.baseItems.map((b) => b.num), status: document.querySelector('.kd-status').textContent }; });
  check(lay.n === 6 && lay.lower === 3350, 'dodano 6 szafek różnych typów: suma dolnych 3350 mm (' + lay.types.join(',') + ')');
  check(/3350/.test(lay.status), 'pasek statusu pokazuje sumę 3350 mm');

  // Zmiana szerokości pierwszej szafki 600 -> 700
  const firstId = await page.evaluate(async () => { const kt = await import('/js/kitchen.js'); return kt.computeLayout(kt.ensureKitchenRun()).baseItems[0].item.id; });
  await page.evaluate((id) => { const inp = document.querySelector('.kt-row[data-id="' + id + '"] .kt-w'); inp.value = '700'; inp.dispatchEvent(new Event('change', { bubbles: true })); }, firstId);
  await sleep(200);
  lay = await page.evaluate(async () => { const kt = await import('/js/kitchen.js'); const l = kt.computeLayout(kt.ensureKitchenRun()); const svg = document.querySelector('#kd-canvas svg'); return { lower: l.lowerLen, firstW: l.baseItems[0].width, svgText: svg ? svg.textContent : '', status: document.querySelector('.kd-status').textContent }; });
  check(lay.firstW === 700 && lay.lower === 3450, 'zmiana szerokości 600→700: suma 3450 mm');
  check(/Razem: 3450 mm/.test(lay.svgText) && /3450/.test(lay.status), 'rysunek i status pokazują 3450 mm');
  const dimChainOk = /600/.test(lay.svgText) && /700/.test(lay.svgText) && /800/.test(lay.svgText) && /450/.test(lay.svgText);
  check(dimChainOk, 'łańcuch wymiarów poziomego zawiera szerokości szafek (700/600/800/450)');
  check(/Cokół 100/.test(lay.svgText) && /Korpus 720/.test(lay.svgText) && /Blat 38/.test(lay.svgText), 'łańcuch pionowy: Cokół 100 / Korpus 720 / Blat 38');

  // Przesunięcie w prawo pierwszego elementu (zamiana z K2)
  await page.evaluate((id) => { document.querySelector('.kt-row[data-id="' + id + '"] button[data-act="right"]').click(); }, firstId);
  await sleep(180);
  const afterMove = await page.evaluate(async () => { const kt = await import('/js/kitchen.js'); const l = kt.computeLayout(kt.ensureKitchenRun()); return { types: l.baseItems.map((b) => b.type.key), lower: l.lowerLen, nums: l.baseItems.map((b) => b.num) }; });
  check(afterMove.types[0] === 'drawers' && afterMove.types[1] === 'base-door' && afterMove.lower === 3450, 'przesunięcie w prawo: kolejność K1/K2 zamieniona, suma bez zmian');

  // Usunięcie szafki cargo
  const cargoId = await page.evaluate(async () => { const kt = await import('/js/kitchen.js'); const l = kt.computeLayout(kt.ensureKitchenRun()); const c = l.baseItems.find((b) => b.type.key === 'cargo'); return c ? c.item.id : null; });
  check(!!cargoId, 'znaleziono szafkę cargo do usunięcia');
  await page.evaluate((id) => { document.querySelector('.kt-row[data-id="' + id + '"] button[data-act="del"]').click(); }, cargoId);
  await sleep(180);
  lay = await page.evaluate(async () => { const kt = await import('/js/kitchen.js'); const l = kt.computeLayout(kt.ensureKitchenRun()); return { n: l.items.length, lower: l.lowerLen, types: l.baseItems.map((b) => b.type.key) }; });
  check(lay.n === 5 && lay.lower === 3150, 'usunięcie cargo: 5 szafek, suma 3150 mm');

  // Górne: wisząca z drzwiami + pod okap
  for (const t of ['wall-door', 'hood']) { await page.evaluate((ty) => document.querySelector('.kt-pal-btn[data-type="' + ty + '"]').click(), t); await sleep(80); }
  await page.evaluate(() => { const el = document.getElementById('kt-upper-offset'); el.value = '600'; el.dispatchEvent(new Event('change', { bubbles: true })); });
  await sleep(180);
  lay = await page.evaluate(async () => { const kt = await import('/js/kitchen.js'); const l = kt.computeLayout(kt.ensureKitchenRun()); return { upper: l.upperLen, total: l.totalRun, wall: l.wallLength, over: l.overLimit, wallItems: l.wallItems.map((w) => ({ t: w.type.key, x0: w.x0, eff: w.effH })) }; });
  check(lay.upper === 1200 && lay.total === 3150 && lay.wall === 3960 && !lay.over, 'górne 2 szafki (1200 mm), odsunięcie 600 mm, razem 3150 ≤ 3960 mm');

  // Limit długości ściany: przekroczenie -> ostrzeżenie
  await page.evaluate(() => { const el = document.getElementById('kt-wall-len'); el.value = '3000'; el.dispatchEvent(new Event('change', { bubbles: true })); });
  await sleep(160);
  const overInfo = await page.evaluate(async () => { const kt = await import('/js/kitchen.js'); const l = kt.computeLayout(kt.ensureKitchenRun()); return { over: l.overLimit, warn: !!document.querySelector('.kd-warn'), txt: document.querySelector('.kd-status').textContent }; });
  check(overInfo.over && overInfo.warn && /przekracza/.test(overInfo.txt), 'ostrzeżenie: ciąg przekracza długość ściany');
  await page.evaluate(() => { const el = document.getElementById('kt-wall-len'); el.value = '3960'; el.dispatchEvent(new Event('change', { bubbles: true })); });
  await sleep(160);

  // Skos: 1800-2600, przycięcie szafki górnej
  await page.evaluate(() => { const el = document.getElementById('kt-slope-on'); el.checked = true; el.dispatchEvent(new Event('change', { bubbles: true })); });
  await sleep(150);
  await page.evaluate(() => { const a = document.getElementById('kt-slope-low'); a.value = '1800'; a.dispatchEvent(new Event('change', { bubbles: true })); });
  await sleep(150);
  await page.evaluate(() => { const b = document.getElementById('kt-slope-high'); b.value = '2600'; b.dispatchEvent(new Event('change', { bubbles: true })); });
  await sleep(180);
  lay = await page.evaluate(async () => {
    const kt = await import('/js/kitchen.js'); const l = kt.computeLayout(kt.ensureKitchenRun());
    const svg = document.querySelector('#kd-canvas svg');
    const wdEl = svg ? svg.querySelector('.kt-item[data-type="wall-door"]') : null;
    return { slopeOn: l.slopeOn, low: l.slopeLow, high: l.slopeHigh, walls: l.wallItems.map((w) => ({ t: w.type.key, nom: w.height, eff: Math.round(w.effH), clipped: w.clipped })), svgText: svg ? svg.textContent : '', svgH: wdEl ? wdEl.getAttribute('data-height') : null, items: l.items.length };
  });
  const wd = lay.walls.find((w) => w.t === 'wall-door');
  check(lay.slopeOn && lay.low === 1800 && lay.high === 2600 && wd && wd.clipped && wd.eff < wd.nom && Number(lay.svgH) === wd.eff, 'skos 1800–2600: szafka górna przycięta (' + (wd ? wd.nom + '→' + wd.eff : '?') + ' mm)');
  check(/Skos: 1800–2600 mm/.test(lay.svgText), 'rysunek zawiera linię i opis skosu');
  const expectedData = await page.evaluate(async () => {
    const kt = await import('/js/kitchen.js'); const l = kt.computeLayout(kt.ensureKitchenRun());
    return { lower: l.lowerLen, wallSum: l.upperLen, wdEff: l.wallItems.find((w) => w.type.key === 'wall-door').effH, counterRuns: l.counterRuns.map((r) => r.x1 - r.x0), plinthRuns: l.plinthRuns.map((r) => r.x1 - r.x0) };
  });

  // Eksport SVG/PNG
  const exp = await page.evaluate(async () => {
    const kt = await import('/js/kitchen.js');
    const svg = kt.exportSVGString();
    const png = await kt.elevationPNGDataURL(1200);
    return { svgLen: svg.length, svgOk: svg.indexOf('<svg') === 0 && svg.indexOf('</svg>') > 0, pngLen: png.length, pngHead: png.slice(0, 22), hasBtns: !!document.getElementById('kt-svg') && !!document.getElementById('kt-png') };
  });
  check(/Pas 591/.test(lay.svgText) && /Górne 471/.test(lay.svgText), 'łańcuch pionowy po dodaniu górnych: Pas 591 / Górne 471 (przycięte skosem)');
  check(exp.svgOk && exp.svgLen > 5000 && exp.hasBtns, 'eksport SVG niepusty (' + exp.svgLen + ' znaków) + przyciski SVG/PNG');
  check(exp.pngHead === 'data:image/png;base64,' && exp.pngLen > 20000, 'eksport PNG niepusty (' + exp.pngLen + ' znaków dataURL)');

  // Zrzut ekranu elewacji 2D
  await sleep(250);
  await page.screenshot({ path: DIST + '/kuchnia_2d.png' });
  check(existsSync(DIST + '/kuchnia_2d.png'), 'zrzut _dist/kuchnia_2d.png');

  // Wstaw do projektu 3D
  await page.evaluate(() => document.getElementById('kt-insert').click());
  await sleep(1500);
  const proj = await page.evaluate(async () => {
    const st = await import('/js/store.js'); const drc = await import('/js/drc.js'); const sc = await import('/js/scene.js'); const bom = await import('/js/bom.js'); const cut = await import('/js/cut.js');
    const THREE = await import('three');
    const issues = drc.runDRC() || [];
    const kg = st.state.groups.filter((g) => g.kitchenRun);
    const lowerG = kg.filter((g) => g.assembly && g.assembly.origin && (g.kitchenPart == null) && (g.assembly.params && g.assembly.params.width) && ['szafka-kuchenna', 'szuflady-kuchnia', 'szafka-pod-zlew', 'szafka-pod-piekarnik', 'szafka-kosz'].indexOf(g.kitchenKind) >= 0);
    const lower = lowerG.slice().sort((a, b) => a.assembly.origin.x - b.assembly.origin.x);
    const boxes = lower.map((g) => {
      const b = new THREE.Box3();
      g.memberIds.forEach((id) => { const m = sc.elementGroups.get(id); if (m) { m.updateWorldMatrix(true, true); const bb = new THREE.Box3().setFromObject(m); if (!bb.isEmpty()) b.union(bb); } });
      return { name: g.name, kind: g.kitchenKind, minX: b.min.x, maxX: b.max.x, w: g.assembly.params.width, cx: g.assembly.origin.x, y: g.assembly.origin.y, h: g.assembly.params.height };
    });
    const gaps = [];
    for (let i = 1; i < boxes.length; i++) gaps.push(Math.round((boxes[i].minX - boxes[i - 1].maxX) * 10) / 10);
    const upper = kg.filter((g) => ['szafka-wiszaca', 'szafka-pod-okap'].indexOf(g.kitchenKind) >= 0).map((g) => ({ kind: g.kitchenKind, y: g.assembly.origin.y, h: g.assembly.params.height, x: g.assembly.origin.x }));
    const ctopG = kg.find((g) => g.kitchenPart === 'countertop');
    let ctop = null;
    if (ctopG) {
      const el = st.state.elements.find((e) => e.id === ctopG.memberIds[0] && e.isCountertop) || st.state.elements.find((e) => e.groupId === ctopG.id && e.isCountertop);
      if (el) {
        const m = sc.elementGroups.get(el.id); let maxY = null;
        if (m) { m.updateWorldMatrix(true, true); maxY = new THREE.Box3().setFromObject(m).max.y; }
        ctop = { width: ctopG.assembly.params.width, height: ctopG.assembly.params.height, thickness: ctopG.assembly.params.thickness, maxY };
      }
    }
    const plinthG = kg.find((g) => g.kitchenPart === 'plinth');
    const kgMemberCount = kg.reduce((s, g) => s + g.memberIds.length, 0);
    const kgEls = st.state.elements.filter((e) => e.groupId && kg.some((g) => g.id === e.groupId)).length;
    let bomRows = 0; try { bomRows = ((bom.computeBOM() || {}).rows || []).length; } catch (e) {}
    let cutPanels = 0; try { cutPanels = (cut.collectPanels() || []).length; } catch (e) {}
    return {
      hidden: document.getElementById('overlay-kitchen').classList.contains('hidden'),
      groups: kg.length, totalGroups: st.state.groups.length, elements: st.state.elements.length,
      drcErrors: issues.filter((i) => i.kind === 'error').length,
      drcErrTexts: issues.filter((i) => i.kind === 'error').slice(0, 3).map((i) => i.text),
      drcWarns: issues.filter((i) => i.kind === 'warning').length,
      panels: sc.panelMeshes.length, boxes, gaps, upper, ctop, plinth: plinthG ? { width: plinthG.assembly.params.width, height: plinthG.assembly.params.height } : null,
      kgMemberCount, kgEls, bomRows, cutPanels,
      groupNames: kg.map((g) => g.name)
    };
  });
  check(proj.hidden, 'po „Wstaw do projektu" edytor zamknięty');
  check(proj.groups === 12, 'wstawiono 12 grup ciągu: 5 dolnych + 2 górne + blat + cokół + 3 AGD (piekarnik, płyta, zlew) (' + proj.groups + ')');
  check(proj.elements > 80 && proj.panels > 80, 'scena 3D: elementy ' + proj.elements + ', meshe ' + proj.panels);
  check(proj.kgMemberCount === proj.kgEls && proj.kgMemberCount > 0, 'spójność grup: ' + proj.kgMemberCount + ' elementów w grupach kuchni');
  check(proj.boxes.length === 5, '5 dolnych szafek w 3D');
  const touchOk = proj.gaps.every((g) => Math.abs(g) <= 1.5);
  check(touchOk, 'kolejne szafki stykają się w X (przerwy: ' + JSON.stringify(proj.gaps) + ' mm)');
  const centersOk = proj.boxes.every((b, i) => i === 0 || Math.abs((b.cx - proj.boxes[i - 1].cx) - (b.w + proj.boxes[i - 1].w) / 2) < 1.5);
  check(centersOk, 'środki szafek w odstępach (w1+w2)/2 — ciąg bez szczelin');
  check(Math.abs(proj.ctop.width - expectedData.lower) < 1 && proj.ctop.height === 840 && proj.ctop.thickness === 38, 'blat: szerokość ' + Math.round(proj.ctop.width) + ' mm, montaż 840, grubość 38 (top ' + (proj.ctop.maxY != null ? Math.round(proj.ctop.maxY) : '?') + ' mm)');
  check(proj.ctop.maxY != null && Math.abs(proj.ctop.maxY - 859) < 1.5, 'górna płaszczyzna blatu ≈ 859 mm');
  check(proj.plinth && Math.abs(proj.plinth.width - expectedData.lower) < 1 && proj.plinth.height === 100, 'cokół: szerokość ciągu, wysokość 100 mm');
  const upperOk = proj.upper.length === 2 && proj.upper.every((u) => u.y === 1450) && proj.upper.some((u) => u.kind === 'szafka-wiszaca' && Math.abs(u.h - Math.round(expectedData.wdEff)) <= 1) && proj.upper.some((u) => u.kind === 'szafka-pod-okap' && u.h === 360);
  check(upperOk, 'szafki górne na y=1450, wysokość przycięta skosem (' + JSON.stringify(proj.upper.map((u) => ({ k: u.kind, y: u.y, h: u.h }))) + ')');
  check(proj.drcErrors === 0, 'DRC 0 błędów (' + proj.drcErrors + '; uwag: ' + proj.drcWarns + ')' + (proj.drcErrors ? ' ' + proj.drcErrTexts.join(' | ') : ''));
  check(proj.bomRows > 0 && proj.cutPanels > 0, 'BOM i rozkrój działają na wygenerowanych grupach (BOM ' + proj.bomRows + ' poz., rozkrój ' + proj.cutPanels + ' formatek)');

  // Zrzut 3D po wstawieniu
  await sleep(900);
  await page.screenshot({ path: DIST + '/kuchnia_2d_projekt.png' });
  check(existsSync(DIST + '/kuchnia_2d_projekt.png'), 'zrzut _dist/kuchnia_2d_projekt.png');

  // Ponowne wstawienie aktualizuje poprzedni ciąg (bez duplikatów)
  await page.evaluate(() => document.getElementById('btn-kitchen').click());
  await sleep(300);
  const firstId2 = await page.evaluate(async () => { const kt = await import('/js/kitchen.js'); return kt.computeLayout(kt.ensureKitchenRun()).baseItems[0].item.id; });
  await page.evaluate((id) => { const inp = document.querySelector('.kt-row[data-id="' + id + '"] .kt-w'); inp.value = '700'; inp.dispatchEvent(new Event('change', { bubbles: true })); }, firstId2);
  await sleep(200);
  await page.evaluate(() => document.getElementById('kt-insert').click());
  await sleep(1500);
  const proj2 = await page.evaluate(async () => {
    const st = await import('/js/store.js'); const drc = await import('/js/drc.js');
    const issues = drc.runDRC() || [];
    const kg = st.state.groups.filter((g) => g.kitchenRun);
    const ctopG = kg.find((g) => g.kitchenPart === 'countertop');
    const firstG = kg.filter((g) => g.assembly && g.assembly.kind === 'szuflady-kuchnia' || g.assembly && g.assembly.kind === 'szafka-kuchenna').slice().sort((a, b) => a.assembly.origin.x - b.assembly.origin.x)[0];
    return { groups: kg.length, totalGroups: st.state.groups.length, elements: st.state.elements.length, drcErrors: issues.filter((i) => i.kind === 'error').length, ctopW: ctopG ? ctopG.assembly.params.width : null, firstW: firstG ? firstG.assembly.params.width : null, hidden: document.getElementById('overlay-kitchen').classList.contains('hidden') };
  });
  check(proj2.hidden && proj2.groups === 12 && proj2.totalGroups === proj.totalGroups, 'kolejne „Wstaw" podmienia grupy (nadal 12, brak duplikatów, grup łącznie ' + proj2.totalGroups + ')');
  check(proj2.firstW === 700 && Math.abs(proj2.ctopW - (expectedData.lower + 100)) < 1, 'aktualizacja szerokości 600→700: blat ' + Math.round(proj2.ctopW) + ' mm');
  check(proj2.drcErrors === 0, 'DRC 0 błędów po aktualizacji');
  const persist = await page.evaluate(async () => { const st = await import('/js/store.js'); const saved = st.serializeProject(); return { has: !!(saved.kitchenRun && Array.isArray(saved.kitchenRun.items)), n: saved.kitchenRun && saved.kitchenRun.items ? saved.kitchenRun.items.length : -1, wall: saved.kitchenRun ? saved.kitchenRun.wall : null }; });
  check(persist.has && persist.n === 7 && persist.wall === 'back', 'stan ciągu zapisany w projekcie (kitchenRun.items: ' + persist.n + ', ściana: ' + persist.wall + ')');

  check(errors.length === 0, '0 błędów konsoli' + (errors.length ? ': ' + errors.slice(0, 4).join(' | ') : ''));
  check(missing.length === 0, '0 błędów 404' + (missing.length ? ': ' + [...new Set(missing)].slice(0, 4).join(' | ') : ''));
} catch (e) {
  console.error('FAIL wyjątek: ' + (e && e.stack || e));
  failed = true;
} finally {
  await browser.close().catch(() => {});
}
console.log(failed ? '\nS3: FAIL' : '\nS3: OK');
process.exit(failed ? 1 : 0);
