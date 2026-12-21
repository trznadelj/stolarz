#!/usr/bin/env node
// Testy e2e Stolarza (headless Chrome/Chromium, puppeteer-core).
// Wymaga działającego serwera: BASE_URL (domyślnie http://localhost:3000).
// Przeglądarka: CHROME_PATH / BROWSER_PATH albo domyślne lokalizacje Chrome/Edge.
import { launch } from 'puppeteer-core';
import { existsSync } from 'node:fs';

const BASE = (process.env.BASE_URL || process.env.E2E_URL || 'http://localhost:3000').replace(/\/$/, '');
const CANDIDATES = [
  process.env.CHROME_PATH,
  process.env.BROWSER_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/chromium-freeworld',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
].filter(Boolean);
const BROWSER = CANDIDATES.find((p) => existsSync(p));
if (!BROWSER) { console.error('Brak przeglądarki (ustaw CHROME_PATH).'); process.exit(2); }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = false;
const check = (cond, msg) => { console.log((cond ? 'ok   ' : 'FAIL ') + msg); if (!cond) failed = true; };

const errors = [];
const missing = [];
function attach(page, label) {
  page.on('pageerror', (e) => errors.push(label + ' PAGEERR: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(label + ' CONSOLE: ' + m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) missing.push(label + ' ' + r.status() + ' ' + r.url()); });
}

async function waitForApp(page) {
  for (let i = 0; i < 80; i++) {
    const ok = await page.evaluate(async () => {
      try { const st = await import('/js/store.js'); return !!(st.state && document.getElementById('btn-room-presets')); } catch (e) { return false; }
    });
    if (ok) return;
    await sleep(250);
  }
  throw new Error('aplikacja nie wystartowala w ciagu 20 s');
}

async function openPreset(page, namePart) {
  await page.evaluate(() => document.getElementById('btn-room-presets').click());
  await sleep(250);
  const info = await page.evaluate((nm) => {
    const cards = [...document.querySelectorAll('#rooms-grid .room-card')];
    const c = cards.find((x) => ((x.querySelector('b')?.textContent || x.textContent || '').includes(nm)));
    if (!c) return { found: false, names: cards.map((x) => (x.querySelector('b')?.textContent || x.textContent || '').trim()) };
    c.click();
    return { found: true, id: c.id || '' };
  }, namePart);
  if (!info.found) throw new Error('brak karty „' + namePart + '” w: ' + (info.names || []).join(' | '));
  await sleep(2000);
  return info;
}

async function stateInfo(page) {
  return page.evaluate(async () => {
    const st = await import('/js/store.js');
    const drc = await import('/js/drc.js');
    const sc = await import('/js/scene.js');
    const issues = drc.runDRC() || [];
    return {
      elements: st.state.elements.length,
      groups: st.state.groups.length,
      panels: sc.panelMeshes.length,
      room: { w: st.room.width, d: st.room.depth, h: st.room.height },
      slope: st.slope,
      drcErrors: issues.filter((i) => i.kind === 'error').length,
      drcTotal: issues.length
    };
  });
}

async function popupPage(browser, urlPart, action) {
  const targetP = browser.waitForTarget((t) => t.type() === 'page' && t.url().includes(urlPart), { timeout: 15000 }).catch(() => null);
  await action();
  const target = await targetP;
  if (target) {
    const p = await target.page();
    if (p) return p;
  }
  // fallback (np. zablokowany popup): otwórz stronę bezpośrednio (dane już w localStorage)
  const p = await browser.newPage();
  await p.goto(BASE + '/' + urlPart, { waitUntil: 'domcontentloaded', timeout: 60000 });
  return p;
}

console.log('E2E BASE_URL=' + BASE + ' CHROME=' + BROWSER);
const browser = await launch({
  executablePath: BROWSER,
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--enable-unsafe-swiftshader', '--window-size=1500,900']
});
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1500, height: 900 });
  attach(page, 'main');
  await page.evaluateOnNewDocument(() => { try { localStorage.setItem('stolarz-intro-done', '1'); localStorage.setItem('stolarz_profile', 'stolarz'); } catch (e) {} });

  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await waitForApp(page);
  await sleep(600);
  check(!!(await page.$('#canvas')), 'strona startowa: canvas');
  check(await page.evaluate(() => !document.getElementById('overlay-intro') || document.getElementById('overlay-intro').classList.contains('hidden')), 'strona startowa: intro pominięte');
  check(errors.length === 0 && missing.length === 0, 'strona startowa: 0 błędów konsoli / 404');

  // 1) Kuchnia
  const kuchniaCard = await openPreset(page, 'Kuchnia');
  const kuchnia = await stateInfo(page);
  check(kuchniaCard.found && kuchnia.elements > 100, 'Kuchnia: zaladowany przyklad (' + kuchnia.elements + ' elem., ' + kuchnia.panels + ' mesh)');
  check(kuchnia.room.w === 4000 && kuchnia.room.d === 3500, 'Kuchnia: wymiary 4000 x 3500');
  check(kuchnia.drcErrors === 0, 'Kuchnia: DRC 0 bledow (lacznie ' + kuchnia.drcTotal + ' uwag)');

  // 1b) Biuro (regresja: przykład pusty przez brak connectionEuler w generateDesk)
  const biuroCard = await openPreset(page, 'Biuro');
  const biuro = await stateInfo(page);
  check(biuroCard.found && biuro.elements > 50, 'Biuro: zaladowany przyklad (' + biuro.elements + ' elem., ' + biuro.panels + ' mesh)');
  check(biuro.room.w === 3000 && biuro.room.d === 3000, 'Biuro: wymiary 3000 x 3000');
  check(biuro.drcErrors === 0, 'Biuro: DRC 0 bledow (lacznie ' + biuro.drcTotal + ' uwag)');

  // 2) Raytrace start/stop
  const rt = await page.evaluate(async () => {
    const sc = await import('/js/scene.js');
    let res = null, err = null;
    try {
      res = await sc.startRaytrace();
      await new Promise((r) => setTimeout(r, 400));
    } catch (e) { err = String(e && e.message || e); }
    const active = sc.isRaytracing();
    try { sc.stopRaytrace(); } catch (e) { err = (err || '') + ' stop: ' + String(e && e.message || e); }
    await new Promise((r) => setTimeout(r, 150));
    return { ok: !!(res && res.ok), reason: res && (res.reason || res.error), active, after: sc.isRaytracing(), err };
  });
  check(rt.err == null, 'Raytrace: start/stop bez wyjatku' + (rt.err ? ' (' + rt.err + ')' : ''));
  check(rt.active === rt.ok, 'Raytrace: stan aktywny zgodny z wynikiem start (' + rt.ok + (rt.reason ? ', ' + rt.reason : '') + ')');
  check(rt.after === false, 'Raytrace: zatrzymany (isRaytracing=false)');

  // 3) BOM
  await page.evaluate(() => document.getElementById('btn-bom').click());
  await sleep(400);
  const bomOverlay = await page.evaluate(() => {
    const ov = document.getElementById('overlay-bom');
    const c = document.getElementById('bom-content');
    return { open: !!ov && !ov.classList.contains('hidden'), len: c ? c.innerHTML.length : 0, text: c ? c.textContent.replace(/\s+/g, ' ').trim().slice(0, 120) : '' };
  });
  check(bomOverlay.open && bomOverlay.len > 1000, 'BOM: okno otwarte z zawartoscia (' + bomOverlay.len + ' znakow)');

  // 3b) Raport produkcyjny + etykiety plyt (dane, kod kreskowy, przyciski druku/PDF/CSV)
  const prodOverlay = await page.evaluate(() => {
    const btn = document.getElementById('btn-production');
    if (btn) btn.click();
    const ov = document.getElementById('overlay-production');
    const c = document.getElementById('prod-content');
    const html = c ? c.innerHTML : '';
    return {
      btn: !!btn,
      open: !!ov && !ov.classList.contains('hidden'),
      len: html.length,
      hasParts: html.includes('data-section="parts"'),
      hasEdges: html.includes('data-section="edges"'),
      hasAssembly: html.includes('data-section="assembly"') && html.includes('<svg'),
      labelsBtn: !!document.getElementById('prod-labels'),
      printBtn: !!document.getElementById('prod-print'),
      csvBtn: !!document.getElementById('prod-csv')
    };
  });
  check(prodOverlay.btn && prodOverlay.open && prodOverlay.len > 1500 && prodOverlay.hasParts && prodOverlay.hasEdges && prodOverlay.hasAssembly, 'Raport produkcyjny: okno z tabela elementow, okleinami i rysunkiem (' + prodOverlay.len + ' znakow)');
  check(prodOverlay.labelsBtn && prodOverlay.printBtn && prodOverlay.csvBtn, 'Raport produkcyjny: przyciski etykiet, druku/PDF i CSV');
  const labelsInfo = await page.evaluate(async () => {
    const b = await import('/js/bom.js');
    const prod = await import('/js/production.js');
    const st = await import('/js/store.js');
    const rows = b.computeBOM().rows;
    const doc = prod.panelLabelsHTMLFromRows(rows, { project: st.state.name });
    return { len: doc.length, labels: (doc.match(/class="lbl"/g) || []).length, codes: (doc.match(/data-code="/g) || []).length, svg: (doc.match(/<svg/g) || []).length, print: doc.includes('window.print()'), grid: doc.includes('lbl-grid') };
  });
  check(labelsInfo.labels > 0 && labelsInfo.codes >= labelsInfo.labels && labelsInfo.svg === labelsInfo.labels && labelsInfo.print && labelsInfo.grid, 'Etykiety plyt: ' + labelsInfo.labels + ' etykiet z kodem kreskowym SVG i drukiem');
  await page.evaluate(() => document.getElementById('overlay-production').classList.add('hidden'));

  // 4) Instrukcja skladania (nowa karta assembly.html)
  const asmPage = await popupPage(browser, 'assembly.html', async () => { await page.evaluate(() => document.getElementById('btn-assembly').click()); });
  attach(asmPage, 'assembly');
  await sleep(900);
  const asm = await asmPage.evaluate(() => ({
    diagrams: document.querySelectorAll('.step-diagram').length,
    polygons: document.querySelectorAll('.step-diagram polygon').length,
    textLen: (document.getElementById('content')?.textContent || '').length
  }));
  check(asm.diagrams > 0 && asm.polygons > 0 && asm.textLen > 0, 'Instrukcja: assembly.html wyrenderowana (' + asm.diagrams + ' diagramow, ' + asm.polygons + ' wielokatow)');
  const asmLabels = await asmPage.evaluate(() => ({ btn: !!document.getElementById('labels-open') }));
  check(asmLabels.btn, 'Instrukcja: przycisk etykiet plyt w dokumentach produkcyjnych');
  await asmPage.close().catch(() => {});

  // 5) Rozkroj plyt (nowa karta cut.html)
  await page.evaluate(() => document.getElementById('btn-bom').click());
  await sleep(300);
  const cutPage = await popupPage(browser, 'cut.html', async () => { await page.evaluate(() => document.getElementById('btn-cut').click()); });
  attach(cutPage, 'cut');
  await sleep(900);
  const cutInfo = await cutPage.evaluate(() => {
    let data = null;
    try { data = JSON.parse(localStorage.getItem('stolarz_cut_data') || 'null'); } catch (e) {}
    const cv = document.getElementById('canvas');
    return { panels: data && data.panels ? data.panels.length : 0, summary: (document.getElementById('summary')?.textContent || '').trim(), canvasW: cv ? cv.width : 0 };
  });
  check(cutInfo.panels > 0 && cutInfo.summary.length > 0, 'Rozkroj: cut.html z danymi (' + cutInfo.panels + ' formatek, „' + cutInfo.summary.slice(0, 70) + '”)');
  const cutUi = await cutPage.evaluate(() => {
    const c = document.getElementById('criterion');
    return {
      criteria: c ? c.options.length : 0,
      fmt: document.getElementById('fmt') ? document.getElementById('fmt').value : '',
      trimOn: !!(document.getElementById('trimOn') && document.getElementById('trimOn').checked),
      rot: !!(document.getElementById('rot') && document.getElementById('rot').checked),
      ignoreGrain: !!document.getElementById('ignoreGrain')
    };
  });
  check(cutUi.criteria === 3 && cutUi.fmt === '2800x2070' && cutUi.trimOn && cutUi.rot && cutUi.ignoreGrain,
    'Rozkroj: kryteria (3), format 2800×2070, trimmer i obrót elementów (' + JSON.stringify(cutUi) + ')');
  const cutCrit = await cutPage.evaluate(() => {
    const c = document.getElementById('criterion');
    c.value = 'cuts';
    c.dispatchEvent(new Event('change'));
    return { criterion: window.__cutState ? window.__cutState().criterion : '', summary: (document.getElementById('summary')?.textContent || '') };
  });
  check(cutCrit.criterion === 'cuts' && /Najmniej cięć|Fewest cuts/.test(cutCrit.summary),
    'Rozkroj: kryterium „Najmniej cięć” przelicza układ (' + cutCrit.summary.slice(0, 80) + ')');
  await cutPage.close().catch(() => {});

  // 6) Poddasze — szafa pod skos
  const podCard = await openPreset(page, 'szafa pod skos');
  const pod = await stateInfo(page);
  check(podCard.found && pod.elements > 0, 'Poddasze — szafa pod skos: zaladowany przyklad (' + pod.elements + ' elem., ' + pod.panels + ' mesh)');
  check(pod.room.w === 4000 && pod.room.d === 4200 && pod.room.h === 2500 && pod.slope === 1600, 'Poddasze — szafa pod skos: wymiary/skos (' + JSON.stringify(pod.room) + ', slope=' + pod.slope + ')');
  check(pod.drcErrors === 0, 'Poddasze — szafa pod skos: DRC 0 bledow (lacznie ' + pod.drcTotal + ' uwag)');

  // 6a) Poddasze: lozko z podnoszonym stelazem (obrot -90) unosi sie w gore, nie na bok
  const podLift = await page.evaluate(async () => {
    const st = await import('/js/store.js');
    const sc = await import('/js/scene.js');
    const grp = st.state.groups.find((g) => g.assembly && g.assembly.kind === 'lozko');
    if (!grp) return { ok: false };
    const parts = st.state.elements.filter((e) => e.groupId === grp.id && e.liftPart);
    parts.forEach((e) => { e.open = 1; });
    for (let i = 0; i < 140; i++) sc.updateAnimations();
    const res = parts.map((e) => { const g = sc.elementGroups.get(e.id); return { dx: g.position.x - e.transform.x, dy: g.position.y - e.transform.y, dz: g.position.z - e.transform.z }; });
    parts.forEach((e) => { e.open = 0; e._liftOpen = 0; });
    for (let i = 0; i < 20; i++) sc.updateAnimations();
    return { ok: true, n: parts.length, ry: grp.assembly.rotation, maxDy: Math.max(...res.map((r) => r.dy)), maxAbsDz: Math.max(...res.map((r) => Math.abs(r.dz))) };
  });
  check(podLift.ok && podLift.n > 0 && podLift.maxDy > 500 && podLift.maxAbsDz < 0.5, 'Poddasze: lozko (obrot -90) unosi stelaz w gore, nie na bok (' + JSON.stringify(podLift) + ')');

  // 6aa) Poddasze (bez szafy pod skos): lozko przy przesunietym origin obraca sie wokol zawiasu przy zaglowku
  const pod2Card = await openPreset(page, 'Poddasze');
  const pod2Lift = await page.evaluate(async () => {
    const st = await import('/js/store.js');
    const sc = await import('/js/scene.js');
    const grp = st.state.groups.find((g) => g.assembly && g.assembly.kind === 'lozko');
    if (!grp) return { ok: false };
    const parts = st.state.elements.filter((e) => e.groupId === grp.id && e.liftPart);
    const sorted = parts.slice().sort((a, b) => a.transform.z - b.transform.z);
    const head = sorted[0];
    const foot = sorted[sorted.length - 1];
    parts.forEach((e) => { e.open = 1; });
    for (let i = 0; i < 140; i++) sc.updateAnimations();
    const gh = sc.elementGroups.get(head.id), gf = sc.elementGroups.get(foot.id);
    const out = {
      ok: true, n: parts.length,
      headDist: Math.hypot(gh.position.x - head.transform.x, gh.position.y - head.transform.y, gh.position.z - head.transform.z),
      footDy: gf.position.y - foot.transform.y,
      footDx: Math.abs(gf.position.x - foot.transform.x)
    };
    parts.forEach((e) => { e.open = 0; e._liftOpen = 0; });
    for (let i = 0; i < 20; i++) sc.updateAnimations();
    return out;
  });
  check(pod2Card.found && pod2Lift.ok && pod2Lift.headDist < 0.5 && pod2Lift.footDy > 500 && pod2Lift.footDx < 0.5, 'Poddasze: lozko przykladu obraca sie wokol zawiasu przy zaglowku (' + JSON.stringify(pod2Lift) + ')');

  // 6ab) Delete przy zaznaczonym calym obiekcie usuwa cala grupe (wszystkie elementy + wpis grupy)
  const delGroup = await page.evaluate(async () => {
    const st = await import('/js/store.js');
    const sc = await import('/js/scene.js');
    const grp = st.state.groups.find((g) => g.assembly && g.assembly.kind === 'lozko');
    if (!grp) return { ok: false };
    const gid = grp.id;
    const members = st.state.elements.filter((e) => e.groupId === gid);
    const beforeTotal = st.state.elements.length;
    const first = members[0];
    st.setPickedGroup(true);
    st.setMultiSelect([first.id]);
    sc.setSelected(first.id);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
    return {
      ok: true, members: members.length, beforeTotal,
      afterTotal: st.state.elements.length,
      leftInGroup: st.state.elements.filter((e) => e.groupId === gid).length,
      groupLeft: !!st.state.groups.find((g) => g.id === gid),
      selected: st.selectedId
    };
  });
  check(delGroup.ok && delGroup.members > 1 && delGroup.afterTotal === delGroup.beforeTotal - delGroup.members && delGroup.leftInGroup === 0 && !delGroup.groupLeft && !delGroup.selected, 'Delete na zaznaczonej grupie usuwa caly obiekt (' + JSON.stringify(delGroup) + ')');

  // 6b) Pokój nastolatka: szafa z kreatora mebla (mebel-generyczny) + DRC 0 błędów
  const nastCard = await openPreset(page, 'Pokój nastolatka');
  const nast = await page.evaluate(async () => {
    const st = await import('/js/store.js');
    const drc = await import('/js/drc.js');
    const issues = drc.runDRC() || [];
    const cab = st.state.groups.find((g) => g.assembly && g.assembly.kind === 'mebel-generyczny');
    const els = cab ? st.state.elements.filter((e) => e.groupId === cab.id) : [];
    return {
      elements: st.state.elements.length,
      cabinet: !!cab,
      w: cab ? cab.assembly.params.width : 0,
      h: cab ? cab.assembly.params.height : 0,
      d: cab ? cab.assembly.params.depth : 0,
      doors: els.filter((e) => e.type === 'door').length,
      shelves: els.filter((e) => e.type === 'panel' && /półk|shelf/i.test(e.name || '')).length,
      drawers: els.filter((e) => e.type === 'drawer').length,
      rail: els.filter((e) => e.type === 'appliance' && e.appliance === 'hanger-rail').length,
      drcErrors: issues.filter((i) => i.kind === 'error').length,
      drcTotal: issues.length,
      drcErr: issues.filter((i) => i.kind === 'error').slice(0, 3).map((i) => i.text)
    };
  });
  check(nastCard.found && nast.cabinet && nast.elements > 50, 'Pokój nastolatka: szafa z kreatora (mebel-generyczny) wczytana (' + nast.elements + ' elem.)');
  check(nast.w === 1400 && nast.h === 2500 && nast.d === 620 && nast.doors === 2 && nast.rail === 2 && nast.drawers === 2 && nast.shelves >= 5, 'Pokój nastolatka: szafa przesuwna 1400×2500×620, 2 skrzydła, 2 drążki, półki i 2 szuflady (' + JSON.stringify({ doors: nast.doors, shelves: nast.shelves, rail: nast.rail, drawers: nast.drawers }) + ')');
  check(nast.drcErrors === 0, 'Pokój nastolatka: DRC 0 błędów' + (nast.drcErrors ? ': ' + nast.drcErr.join(' | ') : ' (łącznie ' + nast.drcTotal + ' uwag)'));

  // 7) Nowe pomieszczenie (kreator wymiarów)
  await page.evaluate(() => document.getElementById('btn-room-presets').click());
  await sleep(250);
  const newCard = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('#rooms-grid .room-card')];
    const c = cards.find((x) => x.id === 'btn-room-new') || cards[0];
    if (!c) return false;
    c.click();
    return true;
  });
  await sleep(350);
  const newDlg = await page.evaluate(() => ({ open: !document.getElementById('overlay-room-new').classList.contains('hidden') }));
  check(newCard && newDlg.open, 'Nowe pomieszczenie: otwarty dialog wymiarow');
  await page.evaluate(() => {
    const q = (id) => document.getElementById(id);
    q('rn-w').value = '5200'; q('rn-d').value = '3800'; q('rn-h').value = '2700';
    q('rn-create').click();
  });
  await sleep(1500);
  const created = await page.evaluate(async () => {
    const st = await import('/js/store.js');
    const drc = await import('/js/drc.js');
    const issues = drc.runDRC() || [];
    return { dlgHidden: document.getElementById('overlay-room-new').classList.contains('hidden'), room: st.room, elements: st.state.elements.length, drcErrors: issues.filter((i) => i.kind === 'error').length };
  });
  check(created.dlgHidden && created.room.width === 5200 && created.room.depth === 3800 && created.room.height === 2700 && created.elements === 0, 'Nowe pomieszczenie: utworzone 5200 x 3800 x 2700 (0 elem.)');
  check(created.drcErrors === 0, 'Nowe pomieszczenie: DRC 0 bledow');

  // 7b) Szuflada: kierunek usłojenia frontu (props #p-grain -> frontGrain, scena, BOM, rozkrój)
  const drawerGrain = await page.evaluate(async () => {
    const st = await import('/js/store.js');
    const props = await import('/js/props.js');
    const cutMod = await import('/js/cut.js');
    const bomMod = await import('/js/bom.js');
    const matMod = await import('/js/materials.js');
    const wood = st.state.materials.find((m) => m.kind === 'wood');
    const plain = st.state.materials.find((m) => m.kind === 'plain');
    const el = st.newDrawer({ name: 'Szuflada E2E', width: 500, height: 150, depth: 450, dimsV: 2, materialId: (wood || plain).id, frontGrain: 0 });
    st.state.elements.push(el);
    st.setSelectedId(el.id);
    props.refreshProps();
    const sel = document.getElementById('p-grain');
    const label = sel ? ((sel.closest('.props-field') && sel.closest('.props-field').querySelector('label') || {}).textContent || '') : '';
    const before = sel ? sel.value : null;
    if (sel) { sel.value = '90'; sel.dispatchEvent(new Event('change', { bubbles: true })); }
    const after = el.frontGrain;
    props.refreshProps();
    const sel2 = document.getElementById('p-grain');
    const afterRefresh = sel2 ? sel2.value : null;
    const front = cutMod.collectPanels().find((x) => x.name === el.name + ' — front');
    const frontRow = bomMod.computeBOM().rows.find((r) => r.elId === el.id && r.part === 'front');
    const frontMatName = matMod.materialFor(el, st.drawerFrontGrain(el)).name;
    const bodyMatName = matMod.materialFor(el).name;
    // płyta jednolita: brak kontrolki usłojenia
    el.materialId = (plain || wood).id;
    props.refreshProps();
    const plainHasSelect = !!document.getElementById('p-grain');
    // porzadki: usun testowa szuflade
    st.state.elements = st.state.elements.filter((x) => x.id !== el.id);
    st.setSelectedId(null);
    props.refreshProps();
    return { hasSelect: !!sel, label, before, after, afterRefresh, cutGrain: front ? front.grain : null, cutRot: front ? front.rotatable : null, bomGrainDir: frontRow ? frontRow.grainDir : null, bomGrain: frontRow ? frontRow.grain : null, frontMatName, bodyMatName, plainHasSelect };
  });
  check(drawerGrain.hasSelect && drawerGrain.before === '0' && drawerGrain.after === 90 && drawerGrain.afterRefresh === '90', 'Szuflada: select usłojenia frontu ustawia frontGrain=90 (' + JSON.stringify({ before: drawerGrain.before, after: drawerGrain.after, afterRefresh: drawerGrain.afterRefresh, label: drawerGrain.label }) + ')');
  check(drawerGrain.cutGrain === 90 && drawerGrain.cutRot === false, 'Szuflada: rozkrój frontu z usłojeniem 90');
  check(drawerGrain.bomGrainDir === 90 && !!drawerGrain.bomGrain, 'Szuflada: BOM frontu z kierunkiem 90');
  check(/:90$/.test(drawerGrain.frontMatName || '') && /:0$/.test(drawerGrain.bodyMatName || ''), 'Szuflada: tekstura frontu 90°, skrzyni 0° (' + drawerGrain.frontMatName + ' / ' + drawerGrain.bodyMatName + ')');
  check(drawerGrain.plainHasSelect === false, 'Szuflada: płyta jednolita bez kontrolki usłojenia');

  // 7c) Prowadnice w BOM / liście zakupów / produkcji wg systemu i standardowej długości (+ DRC dla starej długości)
  const runners = await page.evaluate(async () => {
    const st = await import('/js/store.js');
    const bomMod = await import('/js/bom.js');
    const shopMod = await import('/js/shopping.js');
    const prodMod = await import('/js/production.js');
    const drc = await import('/js/drc.js');
    const a = st.newDrawer({ name: 'Szuflada E2E 500', dimsV: 2, runner: 'lm-rolkowa', runnerLength: 500, depth: 500 });
    const b = st.newDrawer({ name: 'Szuflada E2E 450', dimsV: 2, runner: 'lm-rolkowa', runnerLength: 450, depth: 450 });
    const c = st.newDrawer({ name: 'Szuflada E2E 480', dimsV: 2, runner: 'lm-rolkowa', runnerLength: 480, depth: 480 });
    st.state.elements.push(a, b, c);
    const res = {};
    try {
      const bomRes = bomMod.computeBOM();
      res.runners = bomRes.runners.filter((r) => r.id === 'lm-rolkowa').map((r) => ({ length: r.length, count: r.count }));
      res.text = bomMod.bomText(false);
      res.csv = bomMod.bomCSV(false);
      res.html = bomMod.bomHTML(false);
      const sh = shopMod.computeShopping();
      const fit = sh.groups.find((g) => g.id === 'fittings');
      res.shopNames = fit ? fit.items.filter((it) => /Prowadnica rolkowa/.test(it.name)).map((it) => it.name + ' x' + it.qty) : [];
      res.prod = prodMod.runnerList();
      const issues = drc.runDRC() || [];
      res.drcLegacy = issues.filter((i) => i.elId === c.id && /450 mm/.test(i.text)).map((i) => i.text);
    } catch (e) { res.err = String(e && e.message || e); }
    st.state.elements = st.state.elements.filter((x) => x.id !== a.id && x.id !== b.id && x.id !== c.id);
    return res;
  });
  const r500 = (runners.runners || []).find((r) => r.length === 500);
  const r450 = (runners.runners || []).find((r) => r.length === 450);
  check(!runners.err && r500 && r500.count === 1 && r450 && r450.count === 2, 'Prowadnice: BOM grupuje po systemie i standardowej długości (500:1, 450:2 — w tym legacy 480→450)' + (runners.err ? ' err=' + runners.err : ''));
  check((runners.text || '').includes('500 mm') && (runners.text || '').includes('450 mm') && (runners.html || '').includes('500 mm') && (runners.csv || '').includes('500 mm;1') && (runners.csv || '').includes('450 mm;2'), 'Prowadnice: długość w BOM (tekst/HTML/CSV)');
  check((runners.shopNames || []).some((n) => /500 mm x1$/.test(n)) && (runners.shopNames || []).some((n) => /450 mm x2$/.test(n)), 'Prowadnice: lista zakupów rozróżnia długości (' + (runners.shopNames || []).join(' | ') + ')');
  check((runners.prod || []).some((r) => r.length === 500 && r.count === 1) && (runners.prod || []).some((r) => r.length === 450 && r.count === 2), 'Prowadnice: lista produkcyjna rozróżnia długości');
  check((runners.drcLegacy || []).length > 0, 'Prowadnice: DRC ostrzega o niestandardowej długości z podpowiedzią standardu' + ((runners.drcLegacy && runners.drcLegacy.length) ? ' (' + runners.drcLegacy[0] + ')' : ''));

  // 8) Zbiorczo: 0 bledow konsoli/404 na wszystkich stronach
  check(errors.length === 0, '0 bledow konsoli' + (errors.length ? ': ' + errors.slice(0, 5).join(' | ') : ''));
  check(missing.length === 0, '0 bledow 404' + (missing.length ? ': ' + [...new Set(missing)].slice(0, 5).join(' | ') : ''));
} catch (e) {
  console.error('FAIL wyjatek: ' + (e && e.stack || e));
  failed = true;
} finally {
  await browser.close().catch(() => {});
}
console.log(failed ? '\nE2E: FAIL' : '\nE2E: OK');
process.exit(failed ? 1 : 0);
