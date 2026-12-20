#!/usr/bin/env node
// Test headless S10 — wszystkie szafki/szafy z jednego szablonu (presety -> generateGenericCabinet).
// Dla kazdego kindu: applyTemplate dziala, grupa ma elementy, BOM sie liczy, DRC 0 bledow na pustym pomieszczeniu,
// zmiana parametru (width + shelfCount) przebudowuje. Porownanie liczb elementow z old generatorem (baseline).
// Zrzuty: _dist/s10_szafka.png, _dist/s10_komoda.png, _dist/s10_szafka_kuchenna.png.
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

// Old generator (HEAD przed S10) — liczby elementow i wierszy BOM dla domyslnych parametrow.
const BASELINE = {
 "szafka": {
  "els": 19,
  "bomRows": 7
 },
 "szafka-kuchenna": {
  "els": 21,
  "bomRows": 13
 },
 "szafka-pod-zlew": {
  "els": 20,
  "bomRows": 6
 },
 "szuflady-kuchnia": {
  "els": 20,
  "bomRows": 24
 },
 "szafka-wiszaca": {
  "els": 20,
  "bomRows": 8
 },
 "szafka-cargo": {
  "els": 16,
  "bomRows": 5
 },
 "szafka-cargo-wysoka": {
  "els": 15,
  "bomRows": 6
 },
 "szafka-pod-piekarnik": {
  "els": 13,
  "bomRows": 9
 },
 "szafka-kosz": {
  "els": 19,
  "bomRows": 5
 },
 "szafka-lustro": {
  "els": 20,
  "bomRows": 8
 },
 "szafka-przedpokoj": {
  "els": 29,
  "bomRows": 13
 },
 "szafka-pod-okap": {
  "els": 20,
  "bomRows": 7
 },
 "szafka-pod-skos": {
  "els": 25,
  "bomRows": 10
 },
 "komoda": {
  "els": 21,
  "bomRows": 25
 },
 "komoda-d": {
  "els": 21,
  "bomRows": 9
 },
 "komoda-mix": {
  "els": 23,
  "bomRows": 19
 },
 "nocna": {
  "els": 19,
  "bomRows": 15
 },
 "rtv": {
  "els": 20,
  "bomRows": 8
 },
 "slupek": {
  "els": 22,
  "bomRows": 30
 },
 "witryna": {
  "els": 22,
  "bomRows": 10
 },
 "obudowa-lodowki": {
  "els": 13,
  "bomRows": 9
 },
 "szafa": {
  "els": 27,
  "bomRows": 9
 },
 "garderoba": {
  "els": 34,
  "bomRows": 26
 },
 "szafa-przesuwna": {
  "els": 29,
  "bomRows": 11
 },
 "szafka-narozna": {
  "els": 15,
  "bomRows": 7
 },
 "regal": {
  "els": 20,
  "bomRows": 8
 }
};
const MAPPED = ['szafka', 'szafka-kuchenna', 'szafka-pod-zlew', 'szuflady-kuchnia', 'szafka-wiszaca', 'szafka-cargo', 'szafka-cargo-wysoka', 'szafka-pod-piekarnik', 'szafka-kosz', 'szafka-lustro', 'szafka-pod-okap', 'komoda', 'komoda-d', 'komoda-mix', 'nocna', 'rtv', 'slupek', 'witryna', 'obudowa-lodowki', 'szafa', 'regal'];
const EXCEPTIONS = ['szafa-przesuwna', 'szafka-pod-skos', 'szafka-narozna', 'szafka-przedpokoj', 'garderoba'];
const SHELF_CAPABLE = ['szafka', 'szafka-kuchenna', 'szafka-pod-zlew', 'szuflady-kuchnia', 'szafka-wiszaca', 'komoda-d', 'komoda-mix', 'rtv', 'slupek', 'witryna', 'szafka-lustro', 'szafka-pod-okap', 'szafa', 'regal'];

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
  await page.evaluateOnNewDocument(() => { try { if (!sessionStorage.getItem('s10_init')) { localStorage.clear(); sessionStorage.setItem('s10_init', '1'); } localStorage.setItem('stolarz-intro-done', '1'); localStorage.setItem('stolarz_profile', 'stolarz'); } catch (e) {} });
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  for (let i = 0; i < 90; i++) {
    const ok = await page.evaluate(async () => { try { const st = await import('/js/store.js'); return !!(st.state && document.getElementById('btn-templates')); } catch (e) { return false; } });
    if (ok) break; await sleep(250);
  }
  await sleep(500);

  // Puste pomieszczenie 6000 x 4000 x 2600 (przez UI)
  await page.evaluate(() => document.getElementById('btn-room-presets').click());
  await sleep(250);
  await page.evaluate(() => { const cards = [...document.querySelectorAll('#rooms-grid .room-card')]; const c = cards.find((x) => x.id === 'btn-room-new'); (c || cards[0]).click(); });
  await sleep(300);
  await page.evaluate(() => { const q = (id) => document.getElementById(id); q('rn-w').value = '6000'; q('rn-d').value = '4000'; q('rn-h').value = '2600'; q('rn-create').click(); });
  await sleep(1200);

  const allKinds = MAPPED.concat(EXCEPTIONS);
  const results = [];
  for (const kind of allKinds) {
    const res = await page.evaluate(async (k, isMapped) => {
      const st = await import('/js/store.js');
      const tpl = await import('/js/templates.js');
      const bom = await import('/js/bom.js');
      const drc = await import('/js/drc.js');
      const cp = await import('/js/cabinet-presets.js');
      st.applyProjectData(st.emptyState('S10 ' + k));
      st.clearHistory(); st.setSelectedId(null); st.setMultiSelect([]);
      st.hooks.afterStateChange();
      const emptyCount = st.state.elements.length;
      const tplDef = tpl.getTemplate(k);
      const preset = cp.getCabinetPreset(k);
      let applyErr = null;
      try { tpl.applyTemplate(k); } catch (e) { applyErr = String(e && e.stack || e); }
      const grp = st.state.groups[st.state.groups.length - 1];
      const els = grp ? st.state.elements.filter((e) => e.groupId === grp.id) : [];
      const byType = {};
      els.forEach((e) => { const kk = e.type + (e.appliance ? ':' + e.appliance : ''); byType[kk] = (byType[kk] || 0) + 1; });
      let bomRows = -1, bomErr = null;
      try { bomRows = (bom.computeBOM() || { rows: [] }).rows.length; } catch (e) { bomErr = String(e && e.message || e); }
      let drcErrors = -1, drcWarns = -1, drcErrTexts = [], drcErr = null;
      try { const iss = drc.runDRC() || []; const errs = iss.filter((i) => i.kind === 'error'); drcErrors = errs.length; drcWarns = iss.filter((i) => i.kind === 'warning').length; drcErrTexts = errs.slice(0, 4).map((i) => i.text); } catch (e) { drcErr = String(e && e.message || e); }
      const handlesOk = els.filter((e) => e.type === 'door' || e.type === 'drawer').every((e) => e.handle === false || !!e.handleModel || (e.type === 'door' && (e.doorType === 'sliding' || e.doorType === 'pullout')));
      const panels = els.filter((e) => e.type === 'panel');
      const doors = els.filter((e) => e.type === 'door');
      const drawers = els.filter((e) => e.type === 'drawer');
      const sig = (arr) => JSON.stringify(arr.map((e) => [e.type, Math.round((e.width || 0) * 10) / 10, Math.round((e.height || 0) * 10) / 10, Math.round((e.depth || e.thickness || 0) * 10) / 10, Math.round((e.transform ? e.transform.x : 0) * 10) / 10]));
      let widthRebuilt = false, widthDelta = 0, widthErr = null;
      const gid = grp ? grp.id : null;
      if (gid) {
        try {
          const p0 = grp.assembly.params;
          const s0 = sig(els);
          tpl.updateAssemblyParams(gid, { width: (Number(p0.width) || 600) + 200 });
          const grp2 = st.getGroup(gid);
          const els2 = st.state.elements.filter((e) => e.groupId === gid);
          const s2 = sig(els2);
          widthRebuilt = s2 !== s0 && !!grp2 && Number(grp2.assembly.params.width) === (Number(p0.width) || 600) + 200 && els2.length > 0;
          widthDelta = els2.length - els.length;
        } catch (e) { widthErr = String(e && e.message || e); }
      }
      return {
        kind: k, hasTpl: !!tplDef, isMapped: !!isMapped, isPreset: !!preset, applyErr,
        emptyCount, groups: st.state.groups.length, groupEls: els.length, els: els.length,
        byType, doors: doors.length, drawers: drawers.length, panels: panels.length,
        handlesOk, bomRows, bomErr, drcErrors, drcWarns, drcErrTexts, drcErr,
        widthRebuilt, widthDelta, widthErr
      };
    }, kind, MAPPED.indexOf(kind) >= 0);
    results.push(res);
  }

  console.log('\n== Porownanie z old generatorem (domyslne parametry) ==');
  for (const r of results) {
    const b = BASELINE[r.kind];
    const diff = b ? (r.els - b.els) : 0;
    const bomDiff = b ? (r.bomRows - b.bomRows) : 0;
    console.log((r.isMapped ? 'GEN ' : 'WYJ ') + r.kind.padEnd(22) + ' el=' + String(r.els).padStart(2) + ' (old ' + String(b ? b.els : '?').padStart(2) + ', diff ' + (diff > 0 ? '+' : '') + diff + ')' +
      ' BOM=' + r.bomRows + ' (old ' + (b ? b.bomRows : '?') + ', diff ' + (bomDiff > 0 ? '+' : '') + bomDiff + ')' +
      ' DRC err=' + r.drcErrors + ' warn=' + r.drcWarns + ' | ' + JSON.stringify(r.byType));
    check(r.isMapped ? (r.hasTpl && r.isPreset) : r.hasTpl, r.kind + (r.isMapped ? ': szablon + preset generic' : ': wyjatek (stary generator)'));
    check(!r.applyErr && r.groupEls > 0 && r.groups === 1, r.kind + ': applyTemplate dziala, grupa ma elementy (' + r.groupEls + ')');
    check(r.emptyCount === 0, r.kind + ': start na pustym pomieszczeniu');
    check(r.bomRows > 0 && !r.bomErr, r.kind + ': BOM sie liczy (' + r.bomRows + ' poz.)' + (r.bomErr ? ' ERR ' + r.bomErr : ''));
    check(r.drcErrors === 0, r.kind + ': DRC 0 bledow (err=' + r.drcErrors + ', warn=' + r.drcWarns + ')' + (r.drcErr ? ' ERR ' + r.drcErr : '') + (r.drcErrTexts.length ? ': ' + r.drcErrTexts.join(' | ') : ''));
    if (r.isMapped) {
      check(r.handlesOk, r.kind + ': fronty maja uchwyty/model uchwytu');
      check(r.widthRebuilt && !r.widthErr, r.kind + ': zmiana width (+200) przebudowuje grupe' + (r.widthErr ? ' ERR ' + r.widthErr : ''));
    }
    if (b) check(r.els === b.els, r.kind + ': liczba elementow jak w starym generatorze (' + r.els + ' / ' + b.els + ', diff ' + diff + ')');
    if (r.kind === 'szafka' || r.kind === 'komoda' || r.kind === 'szafka-kuchenna' || r.kind === 'komoda-mix' || r.kind === 'szuflady-kuchnia') {
      check(r.doors + r.drawers > 0, r.kind + ': ma fronty (drzwi ' + r.doors + ', szuflady ' + r.drawers + ', panele ' + r.panels + ')');
    }
    if (r.kind === 'szafka-kuchenna') check(r.drawers === 1 && r.doors === 2 && r.byType.leg === 4, 'szafka-kuchenna: 1 szuflada + 2 drzwi + 4 nozki');
    if (r.kind === 'komoda') check(r.drawers === 4 && r.doors === 0, 'komoda: 4 szuflady z frontami');
  }

  console.log('\n== Zmiana shelfCount (+1) ==');
  for (const kind of SHELF_CAPABLE) {
    const sr = await page.evaluate(async (k) => {
      const st = await import('/js/store.js'); const tpl = await import('/js/templates.js');
      st.applyProjectData(st.emptyState('S10 shelf ' + k)); st.clearHistory(); st.hooks.afterStateChange();
      tpl.applyTemplate(k);
      const grp = st.state.groups[st.state.groups.length - 1];
      const n0 = st.state.elements.filter((e) => e.groupId === grp.id).length;
      const p0 = grp.assembly.params;
      tpl.updateAssemblyParams(grp.id, { shelfCount: (Number(p0.shelfCount) || 0) + 1 });
      const n1 = st.state.elements.filter((e) => e.groupId === grp.id).length;
      return { n0, n1, delta: n1 - n0 };
    }, kind);
    check(sr && sr.delta > 0, kind + ': shelfCount+1 przebudowuje (elementy ' + (sr ? sr.n0 + ' -> ' + sr.n1 + ' (delta ' + sr.delta + ')' : '?') + ')');
  }

  console.log('\n== Props: arrangementAdd ==');
  const arr = await page.evaluate(async () => {
    const st = await import('/js/store.js'); const tpl = await import('/js/templates.js');
    const out = {};
    for (const kind of ['szafka', 'komoda-mix']) {
      st.applyProjectData(st.emptyState('S10 arr ' + kind)); st.clearHistory(); st.hooks.afterStateChange();
      tpl.applyTemplate(kind);
      const g = st.state.groups[st.state.groups.length - 1];
      const p0 = Object.assign({}, g.assembly.params);
      tpl.arrangementAdd(g.id, 'shelf');
      const p1 = Object.assign({}, st.getGroup(g.id).assembly.params);
      tpl.arrangementAdd(g.id, 'drawers');
      const p2 = Object.assign({}, st.getGroup(g.id).assembly.params);
      tpl.arrangementAdd(g.id, 'door');
      const p3 = Object.assign({}, st.getGroup(g.id).assembly.params);
      const els = st.state.elements.filter((e) => e.groupId === g.id);
      out[kind] = { shelf: [p0.shelfCount || 0, p1.shelfCount || 0], drawers: [p1.drawers || 0, p2.drawers || 0], doors: [p2.doors || 0, p3.doors || 0], els: els.length };
    }
    return out;
  });
  for (const kind of Object.keys(arr)) {
    const a = arr[kind];
    check(a.shelf[1] === a.shelf[0] + 1, kind + ': arrangementAdd shelf (' + a.shelf.join(' -> ') + ')');
    check(a.drawers[1] === a.drawers[0] + 1, kind + ': arrangementAdd drawers (' + a.drawers.join(' -> ') + ')');
    check(a.doors[1] === (a.doors[0] >= 2 ? 0 : a.doors[0] + 1), kind + ': arrangementAdd door (' + a.doors.join(' -> ') + ')');
    check(a.els > 0, kind + ': elementy po arrangementAdd (' + a.els + ')');
  }

  // Zrzuty 2-3: szafka, komoda, szafka-kuchenna
  for (const [kind, file] of [['szafka', 's10_szafka.png'], ['komoda', 's10_komoda.png'], ['szafka-kuchenna', 's10_szafka_kuchenna.png']]) {
    const info = await page.evaluate(async (k) => {
      const st = await import('/js/store.js'); const tpl = await import('/js/templates.js'); const sc = await import('/js/scene.js');
      st.applyProjectData(st.emptyState('S10 shot ' + k)); st.clearHistory(); st.hooks.afterStateChange();
      st.setRoom({ width: 3000, height: 2600, depth: 3000 });
      sc.updateRoom();
      tpl.applyTemplate(k);
      const grp = st.state.groups[st.state.groups.length - 1];
      const els = st.state.elements.filter((e) => e.groupId === grp.id);
      const door = els.find((e) => e.type === 'door');
      const panel = els.find((e) => e.type === 'panel' && e.height > 300);
      sc.setSelected(null);
      sc.focusElement(door ? door.id : (panel ? panel.id : els[0].id));
      sc.frameRoom({ zoom: 0.55 });
      return { n: els.length };
    }, kind);
    await sleep(900);
    await page.screenshot({ path: path.join(DIST, file) });
    check(existsSync(path.join(DIST, file)), 'zrzut _dist/' + file + ' (' + info.n + ' elem.)');
  }

  check(errors.length === 0, '0 bledow konsoli' + (errors.length ? ': ' + errors.slice(0, 5).join(' | ') : ''));
  check(missing.length === 0, '0 bledow 404' + (missing.length ? ': ' + [...new Set(missing)].slice(0, 5).join(' | ') : ''));
} catch (e) {
  console.error('FAIL wyjatek: ' + (e && e.stack || e));
  failed = true;
} finally {
  await browser.close().catch(() => {});
}
console.log(failed ? '\nS10: FAIL' : '\nS10: OK');
process.exit(failed ? 1 : 0);
