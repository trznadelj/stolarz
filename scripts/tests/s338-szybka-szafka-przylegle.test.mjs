// S338: wygodne budowanie szafki z płyt — kreator „Szybka szafka z płyt” (wymiary zewnętrzne W/H/D,
// półki, drzwi, plecy, łączniki, cokół → luźne płyty + połączenia + zawiasy) oraz „Dodaj płytę przyległą”
// (PPM / Właściwości: z prawej, z lewej, nad, pod, z przodu, z tyłu — styk bez szczelin i auto-połączenie).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as drc from '../../public/js/drc.js';
import * as bom from '../../public/js/bom.js';
import {
  QUICK_CABINET_DEFAULTS, normalizeQuickCabinet, quickCabinetLayout, buildQuickCabinet,
  addQuickCabinet, quickCabinetPreview, openQuickCabinetDialog
} from '../../public/js/quick-cabinet.js';
import {
  ADJACENT_SIDES, ADJACENT_MENU, panelWorldBox, adjacentSpec, adjacentConnections,
  addAdjacentPanel, adjacentActionsHtml
} from '../../public/js/panel-adjacent.js';
import { elementGroups } from './stubs/scene-stub.mjs';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const APP = readAppSrc();
const PROPS = read('public/js/props.js');
const HTML = read('public/index.html');

const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= (eps == null ? 0.05 : eps), (msg || '') + ' (' + a + ' vs ' + b + ')');
const find = (els, name, type) => els.find((e) => (!type || e.type === type) && e.name === name);

// Bryły AABB jak w scene.js (płyty/drzwi = Box(width,height,thickness); łączniki = mały prostopadłościan).
function injectBoxes() {
  elementGroups.clear();
  (store.state.elements || []).forEach((el) => {
    const t = el.transform || {};
    let g = null;
    if (el.type === 'panel' || el.type === 'door' || el.type === 'frame') {
      g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.BoxGeometry(el.width || 100, el.height || 100, el.thickness || 18), new THREE.MeshBasicMaterial()));
    } else if (['confirmat', 'eccentric', 'through'].indexOf(el.type) >= 0) {
      g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.BoxGeometry(12, 12, 40), new THREE.MeshBasicMaterial()));
    }
    if (!g) return;
    g.position.set(t.x || 0, t.y || 0, t.z || 0);
    g.rotation.set(t.rx || 0, t.ry || 0, t.rz || 0);
    g.updateMatrixWorld(true);
    elementGroups.set(el.id, g);
  });
}

function putBuilt(built, gid) {
  built.elements.forEach((e) => { e.groupId = gid; });
  store.state.elements = store.state.elements.concat(built.elements);
  store.state.groups.push({ id: gid, name: built.groupName, memberIds: built.elements.map((e) => e.id) });
}

test('S338: kreator — domyślna szafka 600×720×500×18 (1 półka, 2 drzwi, plecy z płyty)', () => {
  resetStore(store); i18n.setLang('pl');
  const b = buildQuickCabinet({});
  const els = b.elements;
  assert.equal(b.panels.length, 6, 'płyty: 2 boki, dno, wierzch, plecy, półka');
  assert.equal(b.doors.length, 2, 'drzwi: 2');
  assert.equal(b.connections.length, 12, '8 narożników (4 pary × 2) + 4 konfirmaty pleców');
  assert.equal(els.length, 20, 'razem 20 elementów');
  const L = find(b.panels, 'Bok lewy'), R = find(b.panels, 'Bok prawy');
  assert.ok(L && R && find(b.panels, 'Dno') && find(b.panels, 'Wierzch') && find(b.panels, 'Tył') && find(b.panels, 'Półka'), 'nazwy płyt');
  // boki pełne H, obrócone (szerokość = głębokość D)
  assert.equal(L.width, 500); assert.equal(L.height, 720); assert.equal(L.thickness, 18);
  near(L.transform.ry, Math.PI / 2); near(L.transform.x, -291); near(L.transform.y, 360); near(L.transform.z, 0);
  near(R.transform.x, 291);
  // dół/wierzch między bokami: W − 2T
  const bottom = find(b.panels, 'Dno'), top = find(b.panels, 'Wierzch');
  assert.equal(bottom.width, 564, 'dół = W − 2T'); assert.equal(bottom.height, 500); near(bottom.transform.rx, -Math.PI / 2); near(bottom.transform.y, 9);
  assert.equal(top.width, 564); near(top.transform.rx, Math.PI / 2); near(top.transform.y, 711);
  // plecy z płyty: między bokami, wpuszczone z tyłu (lico tyłu korpusu z tyłu), backBoard
  const back = find(b.panels, 'Tył');
  assert.equal(back.width, 564); assert.equal(back.height, 684, 'H − 2T'); assert.equal(back.thickness, 18);
  near(back.transform.z, -241, 0.05, 'plecy z tyłu'); assert.equal(back.backBoard, true);
  // półka między bokami, na środku wysokości, głębokość do pleców
  const shelf = find(b.panels, 'Półka');
  assert.equal(shelf.width, 564); assert.equal(shelf.height, 482, 'D − T (do lica pleców)'); near(shelf.transform.y, 360); near(shelf.transform.z, 9);
  near(shelf.transform.rx, -Math.PI / 2);
  // drzwi na froncie: 2 mm luzu na stronę, 2×2 mm między skrzydłami; 2 zawiasy na skrzydło
  const dl = find(b.doors, 'Drzwi lewe'), dr = find(b.doors, 'Drzwi prawe');
  assert.ok(dl && dr, 'drzwi lewe/prawe');
  assert.equal(dl.width, 296, '(W − 4×2)/2'); assert.equal(dl.height, 716, 'H − 2×2');
  near(dl.transform.x, -150); near(dr.transform.x, 150); near(dl.transform.z, 259, 0.05, 'drzwi przed korpusem');
  assert.equal(dl.hingeCount, 2); assert.equal(dr.hingeCount, 2);
  assert.equal(dl.hingeSide, 'left'); assert.equal(dr.hingeSide, 'right');
  assert.equal(b.groupName, 'Szafka z płyt');
  // domyślne łączniki: mimośród góra/dół w narożnikach + konfirmaty pleców
  assert.equal(b.connections.filter((c) => c.type === 'eccentric').length, 8);
  assert.equal(b.connections.filter((c) => c.type === 'confirmat').length, 4);
  assert.ok(b.connections.filter((c) => c.backFix).length === 4, '4 konfirmaty pleców (backFix)');
  // każdy łącznik ma parę płyt
  assert.ok(b.connections.every((c) => Array.isArray(c.panelIds) && c.panelIds.length === 2));
});

test('S338: kreator — parametry W/H/D/T, 2 półki, 1 drzwi (otwierane w prawo), HDF 4, cokół 100, mimośród góra/konfirmat dół', () => {
  resetStore(store); i18n.setLang('pl');
  const b = buildQuickCabinet({ width: 800, height: 720, depth: 560, thickness: 18, shelves: 2, doors: 1, openSide: 'right', back: 'hdf', plinth: 100, connTop: 'eccentric', connBottom: 'confirmat' });
  const W = 800, H = 720, D = 560, T = 18, pl = 100;
  const L = find(b.panels, 'Bok lewy'), R = find(b.panels, 'Bok prawy');
  assert.equal(L.width, D); assert.equal(L.height, H, 'boki pełne H (cokół nie skraca boków)'); near(L.transform.x, -(W / 2 - T / 2)); near(R.transform.x, W / 2 - T / 2);
  const bottom = find(b.panels, 'Dno'), top = find(b.panels, 'Wierzch');
  assert.equal(bottom.width, W - 2 * T); near(bottom.transform.y, pl + T / 2); near(top.transform.y, H - T / 2);
  // HDF 4 wpuszczone w tył (12 mm), bez konfirmatów pleców
  const back = find(b.panels, 'Tył (HDF)');
  assert.ok(back, 'plecy HDF'); assert.equal(back.thickness, 4); assert.equal(back.materialId, 'm-hdf4');
  assert.equal(back.width, W - 2 * T); assert.equal(back.height, H - pl - 2 * T); near(back.transform.z, -D / 2 + 12);
  assert.ok(store.state.materials.some((m) => m.id === 'm-hdf4' && m.thickness === 4), 'materiał HDF 4 mm w projekcie');
  // półki: równe pasma między dnem a wierzchem, głębokość do HDF
  const shelves = b.panels.filter((p) => p.name === 'Półka');
  assert.equal(shelves.length, 2);
  const innerH = H - pl - 2 * T, yB = pl + T;
  near(shelves[0].transform.y, yB + innerH / 3, 0.1); near(shelves[1].transform.y, yB + (2 * innerH) / 3, 0.1);
  assert.equal(shelves[0].width, W - 2 * T); assert.equal(shelves[0].height, D - 14, 'półka do lica HDF'); near(shelves[0].transform.z, 7);
  // cokół: płyta między bokami, przy froncie (cofnięta 10 mm), od podłogi do spodu dna
  const plinth = find(b.panels, 'Cokół');
  assert.ok(plinth, 'cokół'); assert.equal(plinth.width, W - 2 * T); assert.equal(plinth.height, pl); near(plinth.transform.y, pl / 2); near(plinth.transform.z, D / 2 - 10 - T / 2);
  // 1 drzwi: w świetle W/H z luzem 2 mm, na froncie, zawiasy po przeciwnej stronie niż otwieranie
  assert.equal(b.doors.length, 1);
  const d = b.doors[0];
  assert.equal(d.width, W - 4); assert.equal(d.height, H - pl - 4); near(d.transform.x, 0); near(d.transform.y, (pl + 2 + H - 2) / 2); near(d.transform.z, D / 2 + T / 2);
  assert.equal(d.hingeSide, 'left', 'otwierane w prawo → zawiasy z lewej'); assert.equal(d.hingeCount, 3, 'szerokie skrzydło 796 mm (>650) → 3 zawiasy (DRC doorWide)');
  // łączniki: mimośród góra (4) + konfirmat dół (4), bez konfirmatów pleców HDF
  const ecc = b.connections.filter((c) => c.type === 'eccentric'), conf = b.connections.filter((c) => c.type === 'confirmat');
  assert.equal(ecc.length, 4); assert.equal(conf.length, 4);
  assert.equal(b.connections.length, 8);
  assert.ok(ecc.every((c) => Math.abs(Math.abs(c.transform.x) - (W / 2 - T)) < 0.1), 'mimośrody na licu wewnętrznym boków (W/2 − T)');
  const eccYs = ecc.map((c) => c.transform.y);
  assert.ok(eccYs.every((y) => Math.abs(y - (H - T / 2)) < 0.1), 'mimośrody u góry na wysokości wierzchu');
  const confYs = conf.map((c) => c.transform.y);
  assert.ok(confYs.every((y) => Math.abs(y - (pl + 20)) < 0.1), 'konfirmaty u dołu 20 mm od spodu');
});

test('S338: kreator — wariant bez pleców, bez drzwi, bez półek, T=16; normalizacja/clamp parametrów', () => {
  resetStore(store); i18n.setLang('pl');
  const b = buildQuickCabinet({ width: 400, height: 500, depth: 300, thickness: 16, shelves: 0, doors: 0, back: 'none' });
  assert.equal(b.panels.length, 4, 'boki + dno + wierzch');
  assert.equal(b.doors.length, 0); assert.equal(b.connections.length, 8);
  const bottom = find(b.panels, 'Dno'), L = find(b.panels, 'Bok lewy');
  assert.equal(bottom.width, 400 - 2 * 16); assert.equal(bottom.thickness, 16); assert.equal(L.width, 300); assert.equal(L.height, 500); assert.equal(L.thickness, 16);
  near(L.transform.x, -(200 - 8));
  // bez pleców nie ma konfirmatów pleców — tylko narożniki
  assert.equal(b.connections.filter((c) => c.backFix).length, 0);
  // normalizacja: ujemne/za małe wymiary i nieznane opcje → sensowne wartości domyślne
  const n = normalizeQuickCabinet({ width: -5, height: 'abc', depth: 10, thickness: 1, shelves: 99, doors: 7, back: 'xyz', connTop: 'nope', connBottom: 'eccentric', plinth: -50 });
  assert.equal(n.width, 200); assert.equal(n.height, 720); assert.equal(n.depth, 200); assert.equal(n.thickness, 12);
  assert.equal(n.shelves, 10); assert.equal(n.doors, 2); assert.equal(n.back, 'board'); assert.equal(n.connTop, 'confirmat'); assert.equal(n.connBottom, 'eccentric'); assert.equal(n.plinth, 0);
  const lay = quickCabinetLayout({ width: 600, height: 720, depth: 500, shelves: 1, doors: 2 });
  assert.equal(lay.innerW, 564); assert.equal(lay.innerH, 684); assert.equal(lay.shelfYs.length, 1); assert.equal(lay.doors.length, 2);
});

test('S338: kreator — 2 półki, 3 płyty w środku: pozycje równomierne i bez nakładania', () => {
  const b = buildQuickCabinet({ width: 600, height: 1200, shelves: 2, doors: 0, back: 'board' });
  const shelves = b.panels.filter((p) => p.name === 'Półka');
  assert.equal(shelves.length, 2);
  const innerH = 1200 - 36, yB = 18;
  near(shelves[0].transform.y, yB + innerH / 3, 0.1); near(shelves[1].transform.y, yB + (2 * innerH) / 3, 0.1);
  assert.ok(shelves[1].transform.y - shelves[0].transform.y > 18, 'półki się nie nakładają');
});

test('S338: kreator — BOM i DRC OK (0 błędów i 0 ostrzeżeń dla domyślnej szafki)', () => {
  resetStore(store); i18n.setLang('pl');
  const built = buildQuickCabinet({});
  putBuilt(built, 'g-qc');
  injectBoxes();
  const issues = drc.runDRC();
  assert.equal(issues.filter((i) => i.kind === 'error').length, 0, 'DRC bez błędów: ' + issues.map((i) => i.text).join(' | '));
  assert.equal(issues.length, 0, 'DRC bez ostrzeżeń: ' + issues.map((i) => i.text).join(' | '));
  const sum = bom.bomSummary();
  assert.equal(sum.parts, 8, '6 płyt + 2 drzwi');
  assert.equal(sum.connectorPairs, 6, 'pary łączników: 4 narożniki + 2 pary pleców');
  assert.equal(sum.hingePairs, 2, '2 pary zawiasów (drzwi lewe/prawe)');
  assert.equal(sum.jointQty, 16, '12 łączników + 4 zawiasy');
  const b = bom.computeBOM();
  assert.ok(b.rows.length >= 8, 'wiersze BOM');
  const fits = bom.fittingsList ? bom.fittingsList() : null;
  assert.ok(sum.fitCost > 0, 'koszt okuć > 0');
  // 2 półki w BOM? 1 półka = 4 bolce: sprawdzamy przez fitQty (32+?) — wystarczy, że BOM liczy elementy i okucia
  assert.ok(sum.fitQty > 0);
});

test('S338: kreator — DRC OK także dla wariantu z cokołem, HDF, 1 drzwiami (ecc góra, konfirmat dół)', () => {
  resetStore(store); i18n.setLang('pl');
  const built = buildQuickCabinet({ width: 800, height: 720, depth: 560, shelves: 2, doors: 1, openSide: 'right', back: 'hdf', plinth: 100, connTop: 'eccentric', connBottom: 'confirmat' });
  putBuilt(built, 'g-qc2');
  injectBoxes();
  const issues = drc.runDRC();
  assert.equal(issues.length, 0, 'DRC: ' + issues.map((i) => i.kind + ' ' + i.text).join(' | '));
});

test('S338: kreator — dodanie do projektu: grupa, zaznaczenie bryły, fit, przesunięcie obok istniejących', () => {
  resetStore(store); i18n.setLang('pl');
  let after = 0; const selCalls = []; const frameCalls = [];
  const ctx = { afterStateChange: () => after++, setSelected: (id) => selCalls.push(id), frameElements: (ids) => frameCalls.push(ids) };
  const r = addQuickCabinet({ width: 600, height: 720, depth: 500 }, ctx);
  assert.equal(after, 1); assert.equal(store.state.groups.length, 1);
  const grp = store.state.groups[0];
  assert.equal(grp.name, 'Szafka z płyt'); assert.equal(grp.memberIds.length, r.elements.length);
  assert.ok(!grp.assembly, 'luźna grupa (bez assembly) — pojedyncze płyty edytowalne');
  assert.equal(store.selectedId, r.panels[0].id, 'zaznaczony pierwszy element bryły');
  assert.equal(store.pickedGroup, true, 'cała bryła zaznaczona (grupa)');
  assert.equal(store.multiSelect.length, 0);
  assert.equal(selCalls[0], r.panels[0].id);
  assert.equal(frameCalls.length, 1); assert.equal(frameCalls[0].length, r.elements.length, 'fit na całą bryłę');
  assert.ok(r.elements.every((e) => e.groupId === grp.id));
  // druga szafka trafia obok pierwszej (nie nakłada się)
  const r2 = addQuickCabinet({}, { afterStateChange: () => {} });
  assert.ok(r2.spawnX > r.spawnX + 600, 'druga szafka przesunięta w prawo: ' + r2.spawnX);
  const b1 = Math.max.apply(null, r.panels.map((p) => panelWorldBox(p).max.x));
  const b2 = Math.min.apply(null, r2.panels.map((p) => panelWorldBox(p).min.x));
  assert.ok(b2 >= b1 - 0.5, 'bryły się nie nakładają');
});

test('S338: dialog kreatora — podgląd wymiarów, fallback bez DOM, podpięcie w Dodaj', () => {
  resetStore(store); i18n.setLang('pl');
  const pv = quickCabinetPreview({});
  assert.match(pv.main, /600 × 720 × 500/);
  assert.match(pv.main, /12/); assert.match(pv.main, /4/);
  assert.match(pv.parts, /Boki 720 × 500/); assert.match(pv.parts, /dół\/góra 564 × 500/);
  assert.match(pv.parts, /564 × 482/); assert.match(pv.parts, /296 × 716/);
  i18n.setLang('en');
  const pvEn = quickCabinetPreview({});
  assert.match(pvEn.main, /External 600 × 720 × 500/); assert.match(pvEn.parts, /Sides 720 × 500/);
  i18n.setLang('pl');
  // bez DOM (getElementById → null) dialog od razu buduje szafkę z domyślnymi parametrami
  let after = 0, framed = 0;
  const ov = openQuickCabinetDialog({ afterStateChange: () => after++, frameElements: () => framed++ });
  assert.equal(ov, null); assert.equal(after, 1); assert.equal(framed, 1);
  assert.equal(store.state.groups.length, 1);
  // S355: kreator „Szafka z płyt” nie jest w panelu Dodaj — wejście jest w oknie Szablony
  assert.doesNotMatch(HTML, /data-add="quick-cabinet"/, 'brak kafelka w Dodaj');
  assert.match(HTML, /id="btn-quick-cabinet"/, 'przycisk Szafka z płyt w Szablonach');
  assert.match(HTML, /data-i18n="tpl\.quickCabinet"/);
  assert.match(HTML, /id="overlay-quick-cabinet"/);
  for (const id of ['qc-w', 'qc-h', 'qc-d', 'qc-t', 'qc-shelves', 'qc-doors', 'qc-open', 'qc-back', 'qc-conn-top', 'qc-conn-bottom', 'qc-plinth', 'qc-preview', 'btn-qc-build', 'btn-qc-cancel']) {
    assert.ok(HTML.includes('id="' + id + '"'), 'dialog: pole ' + id);
  }
  assert.match(APP, /openQuickCabinetDialog/, 'app.js podpina dialog');
  assert.match(APP, /btn-quick-cabinet/, 'app.js wiąże przycisk w Szablonach');
  assert.doesNotMatch(APP, /type === 'quick-cabinet'/, 'app.js nie ma quick-cabinet w Dodaj');
});

// --- Płyta przyległa -------------------------------------------------------
function resetWithPanel(el, gid) {
  resetStore(store); i18n.setLang('pl');
  if (gid) { el.groupId = gid; store.state.groups.push({ id: gid, name: 'Grupa', memberIds: [el.id] }); }
  store.state.elements.push(el);
  store.setSelectedId(el.id);
  return el;
}

test('S338: płyta przyległa — 6 kierunków: styk bez szczelin, wymiary i orientacja grubości', () => {
  const base = { width: 600, height: 400, thickness: 18 };
  const build = () => store.newPanel({ name: 'Płyta', width: 600, height: 400, thickness: 18, transform: { x: 0, y: 300, z: 50, rx: 0, ry: 0, rz: 0 } });
  const expectExt = { right: [18, 400, 18], left: [18, 400, 18], up: [600, 18, 18], down: [600, 18, 18], front: [600, 400, 18], back: [600, 400, 18] };
  assert.equal(ADJACENT_MENU.length, 6);
  for (const side of ['right', 'left', 'up', 'down', 'front', 'back']) {
    const sel = resetWithPanel(build());
    const before = panelWorldBox(sel);
    const r = addAdjacentPanel(side, {});
    assert.ok(r && r.panel, side + ': nowa płyta');
    const el = r.panel;
    const nb = panelWorldBox(el);
    const ext = [nb.max.x - nb.min.x, nb.max.y - nb.min.y, nb.max.z - nb.min.z];
    expectExt[side].forEach((v, i) => near(ext[i], v, 0.1, side + ' wymiar osi ' + i));
    const sd = ADJACENT_SIDES[side];
    const axis = ['x', 'y', 'z'][sd.axis];
    // styk: krawędź nowej = krawędź zaznaczonej, bez szczeliny i bez przenikania
    const gap = sd.sign > 0 ? nb.min[axis] - before.max[axis] : before.min[axis] - nb.max[axis];
    near(gap, 0, 0.05, side + ': styk bez szczeliny');
    for (const ax of ['x', 'y', 'z']) {
      if (ax === axis) continue;
      near(nb.min[ax], before.min[ax], 0.05, side + ': pokrycie ' + ax + ' min');
      near(nb.max[ax], before.max[ax], 0.05, side + ': pokrycie ' + ax + ' max');
    }
    // grubość (lokalne Z) skierowana wzdłuż osi przesunięcia
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(el.transform.rx, el.transform.ry, el.transform.rz, 'XYZ'));
    const zDir = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    near(Math.abs(zDir[axis]), 1, 0.01, side + ': grubość wzdłuż osi');
    // łączniki: 2 konfirmaty z parą płyt, zaznaczona nowa płyta
    assert.equal(r.connections.length, 2, side + ': 2 łączniki');
    assert.ok(r.connections.every((c) => c.type === 'confirmat' && c.panelIds[0] === sel.id && c.panelIds[1] === el.id));
    assert.equal(store.selectedId, el.id); assert.equal(store.multiSelect.length, 0);
    assert.equal(el.width * el.height * el.thickness > 0, true);
  }
});

test('S338: płyta przyległa — bok obrócony (ry=90°): z prawej = kolejny bok, nad = pozioma półka na krawędzi', () => {
  const mk = (y) => store.newPanel({ name: 'Bok', width: 500, height: 720, thickness: 18, transform: { x: -291, y: y == null ? 360 : y, z: 0, rx: 0, ry: Math.PI / 2, rz: 0 } });
  // z prawej: ta sama orientacja i wymiary, styk przy x = -282
  resetWithPanel(mk());
  let r = addAdjacentPanel('right', {});
  near(r.panel.transform.x, -273, 0.1); near(r.panel.transform.ry, Math.PI / 2, 0.01);
  assert.equal(r.panel.width, 500); assert.equal(r.panel.height, 720); assert.equal(r.panel.thickness, 18);
  let nb = panelWorldBox(r.panel);
  near(nb.min.x, -282, 0.05, 'styk z bokiem'); near(nb.max.x, -264, 0.05);
  // nad: pozioma płyta na górnej krawędzi boku (grubość w Y)
  resetWithPanel(mk());
  r = addAdjacentPanel('up', {});
  nb = panelWorldBox(r.panel);
  near(nb.min.y, 720, 0.05, 'styk na górze'); near(nb.max.y, 738, 0.05);
  near(nb.min.x, -300, 0.05); near(nb.max.x, -282, 0.05); near(nb.min.z, -250, 0.05); near(nb.max.z, 250, 0.05);
  // z przodu: pionowa płyta przed bokiem (grubość w Z)
  resetWithPanel(mk());
  r = addAdjacentPanel('front', {});
  nb = panelWorldBox(r.panel);
  near(nb.min.z, 250, 0.05); near(nb.max.z, 268, 0.05); near(nb.min.y, 0, 0.05); near(nb.max.y, 720, 0.05);
});

test('S338: płyta przyległa — krótki styk = 1 łącznik; grupa zachowana (płyta i łączniki w grupie)', () => {
  const small = store.newPanel({ name: 'Mała', width: 100, height: 100, thickness: 18, transform: { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 } });
  resetWithPanel(small);
  const r1 = addAdjacentPanel('right', {});
  assert.equal(r1.connections.length, 1, 'krótka linia styku → 1 konfirmat');
  // grupa
  const sel = store.newPanel({ name: 'Bok', width: 500, height: 720, thickness: 18, transform: { x: 0, y: 360, z: 0, rx: 0, ry: Math.PI / 2, rz: 0 } });
  resetWithPanel(sel, 'g-adj');
  const r2 = addAdjacentPanel('right', {});
  assert.equal(r2.panel.groupId, 'g-adj', 'nowa płyta w tej samej grupie');
  assert.ok(r2.connections.every((c) => c.groupId === 'g-adj'), 'łączniki w grupie');
  const grp = store.getGroup('g-adj');
  assert.ok(grp.memberIds.includes(r2.panel.id));
  assert.ok(r2.connections.every((c) => grp.memberIds.includes(c.id)));
  // materiał i okleina dziedziczone
  sel.materialId = store.state.materials[2] ? store.state.materials[2].id : sel.materialId;
  sel.edgeBanding = { top: true, bottom: false, left: true, right: false };
  store.setSelectedId(sel.id);
  const r3 = addAdjacentPanel('front', {});
  assert.equal(r3.panel.materialId, sel.materialId);
  assert.deepEqual(r3.panel.edgeBanding, sel.edgeBanding);
});

test('S338: płyta przyległa — DRC i BOM OK po dodaniu (konfirmaty trafiają w obie płyty, brak dryfu łączników)', () => {
  for (const side of ['right', 'left', 'front', 'back', 'up', 'down']) {
    const y = side === 'down' ? 218 : 200;
    const sel = store.newPanel({ name: 'Płyta', width: 600, height: 400, thickness: 18, transform: { x: 0, y, z: 0, rx: 0, ry: 0, rz: 0 } });
    resetWithPanel(sel);
    const r = addAdjacentPanel(side, { afterStateChange: () => {} });
    injectBoxes();
    const issues = drc.runDRC();
    assert.equal(issues.length, 0, side + ' DRC: ' + issues.map((i) => i.kind + ' ' + i.text).join(' | '));
    const sum = bom.bomSummary();
    assert.equal(sum.parts, 2, side + ': 2 płyty w BOM');
    assert.equal(sum.jointQty, 2, side + ': 2 konfirmaty');
    assert.ok(r.connections.every((c) => c.type === 'confirmat'));
  }
});

test('S338: płyta przyległa — akcje w Właściwościach i menu kontekstowym (PPM / długie przytrzymanie) + i18n', () => {
  const html = adjacentActionsHtml();
  for (const side of ['left', 'right', 'up', 'down', 'front', 'back']) assert.ok(html.includes('data-adj="' + side + '"'), 'przycisk ' + side);
  assert.ok(html.includes('id="p-adj-actions"'));
  i18n.setLang('en');
  assert.match(adjacentActionsHtml(), /Panel right/);
  i18n.setLang('pl');
  assert.match(adjacentActionsHtml(), /Płyta z prawej/);
  assert.match(PROPS, /adjacentActionsHtml\(\)/, 'props renderuje szybkie akcje');
  assert.match(PROPS, /bindAdjacentActions\(wrap/, 'props wiąże przyciski');
  assert.match(APP, /ADJACENT_MENU/, 'menu kontekstowe ma akcje przyległe');
  assert.match(APP, /adj:' \+ s/, 'pozycje menu adj:');
  assert.match(APP, /act\.indexOf\('adj:'\) === 0/, 'obsługa kliknięcia adj:');
  assert.match(APP, /addAdjacentPanel\(act\.slice\(4\)/, 'akcja woła addAdjacentPanel');
  // pełny parytet PL/EN i klucze
  for (const lang of ['pl', 'en']) {
    i18n.setLang(lang);
    for (const k of ['tpl.quickCabinet', 'tpl.quickCabinetDesc', 'p.adjTitle', 'p.adjHint', 'p.adjLeft', 'p.adjRight', 'p.adjUp', 'p.adjDown', 'p.adjFront', 'p.adjBack', 'p.adjUndo',
      'qc.title', 'qc.hint', 'qc.width', 'qc.height', 'qc.depth', 'qc.thickness', 'qc.shelves', 'qc.doors', 'qc.openSide', 'qc.back', 'qc.connTop', 'qc.connBottom', 'qc.plinth', 'qc.build', 'qc.group', 'qc.undo', 'qc.prevMain', 'qc.prevParts', 'n.backHDF']) {
      const v = i18n.tIn(k, lang);
      assert.ok(v && v !== k, lang + ': brak klucza ' + k);
    }
  }
  i18n.setLang('pl');
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
  assert.equal(i18n.tIn('tpl.quickCabinet', 'pl'), 'Szafka z płyt — kreator');
  assert.equal(i18n.tIn('qc.group', 'pl'), 'Szafka z płyt');
  assert.equal(i18n.tIn('p.adjRight', 'pl'), 'Płyta z prawej');
  assert.equal(i18n.tIn('p.adjRight', 'en'), 'Panel right');
});

test('S338: limity plików (app.js < 5400, scene.js bez zmian) i moduły istnieją', () => {
  const appLines = APP.split(/\r?\n/).length;
  assert.ok(appLines < 5400, 'app.js ma ' + appLines + ' linii (prog < 5400)');
  const sceneLines = read('public/js/scene.js').split(/\r?\n/).length;
  assert.ok(sceneLines < 5100, 'scene.js ma ' + sceneLines + ' linii (prog < 5100)');
  assert.ok(read('public/js/quick-cabinet.js').includes('export function buildQuickCabinet'), 'moduł quick-cabinet.js');
  assert.ok(read('public/js/panel-adjacent.js').includes('export function addAdjacentPanel'), 'moduł panel-adjacent.js');
});

