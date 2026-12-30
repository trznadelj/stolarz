import { readInteractionSrc } from './interaction-src.mjs';
import { readAppSrc } from './app-src.mjs';
// S427: domknięcie P2 z S423 (nietypowy mebel / poly):
// 1) BOM płyt poly — pole rzeczywistego obrysu (nie obwiednia), masa wg pola x grubości, liczba wierzchołków, grubość z elementu;
// 2) instrukcja dla pojedynczej płyty poly bez łączeń — krok „Płyta (poza zestawem)” bez korpusu/konfirmatów; odświeżanie starej karty;
// 3) linie pomocnicze na ukośnych krawędziach poly — snap startu i kierunek krawędzi + Delete usuwa zaznaczoną linię.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as bom from '../../public/js/bom.js';
import * as steps from '../../public/js/assembly-steps.js';
import * as i18n from '../../public/js/i18n.js';
import * as guides from '../../public/js/guides.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const INTER = readInteractionSrc();
const STEPS = read('public/js/assembly-steps.js');
const ASM = read('public/js/assembly-standalone.js');
const APP = readAppSrc();

const TRAP = [[-1000, -300], [1000, -300], [500, 300], [-500, 300]]; // bbox 2000×600 = 1.2 m², pole = 0.9 m²

function addPolyPanel(opts) {
  const o = opts || {};
  const el = store.newPanel({
    name: o.name || 'Płyta (trapez)', width: 2000, height: 600, thickness: o.thickness != null ? o.thickness : 18,
    materialId: store.state.materials[0].id, poly: o.poly || TRAP
  });
  el.transform = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
  store.state.elements.push(el);
  return el;
}

test('S427 (1): BOM płyty poly — pole obrysu zamiast obwiedni, masa pole x grubość, wierzchołki, grubość z elementu', () => {
  resetStore(store); i18n.setLang('pl');
  addPolyPanel({ thickness: 300 });
  const b = bom.computeBOM();
  const r = b.rows[0];
  assert.equal(r.poly, true, 'wiersz oznaczony jako poly');
  assert.equal(r.polyVerts, 4, 'liczba wierzchołków obrysu');
  assert.ok(Math.abs(r.area - 0.9) < 1e-6, 'pole rzeczywistego obrysu 0.9 m² (nie obwiednia 1.2): ' + r.area);
  assert.equal(bom.BOARD_DENSITY_KG_M3, 680);
  const expMass = 0.9 * 0.3 * 680; // 183.6 kg
  assert.ok(Math.abs(r.massKg - expMass) < 0.05, 'masa wg pola x grubości: ' + r.massKg + ' ~ ' + expMass);
  // materiał: grubość z elementu (300 mm), nie z definicji materiału (18 mm)
  assert.equal(b.materials.length, 1);
  const m = b.materials[0];
  assert.equal(m.name, 'Biała');
  assert.equal(m.thickness, 300, 'grubość materiału z elementu');
  assert.ok(Math.abs(m.area - 0.9) < 1e-6, 'materiał liczy pole obrysu: ' + m.area);
  assert.ok(Math.abs(m.mass - expMass) < 0.05, 'masa materiału: ' + m.mass);
  const txt = bom.bomText(false);
  assert.match(txt, /Biała \(300 mm\)/);
  assert.ok(!/Biała \(18 mm\)/.test(txt), 'bez „Biała (18 mm)” przy grubości 300');
  assert.ok(txt.includes('4 wierzch.') && txt.includes('0.9 m²') && txt.includes('183.6 kg'), 'tekst BOM: wierzchołki/pole/masa');
  const html = bom.bomHTML(false);
  assert.ok(html.includes('4 wierzch.') && html.includes('0.9 m²'), 'HTML BOM: wierzchołki i pole');
  assert.ok(html.includes('<td>Biała</td><td>Jednobarwna</td><td>300</td>'), 'tabela materiałów: Biała 300 mm');
  assert.ok(html.includes(txt.includes('183.6 kg') ? '183.6' : '183,6'), 'masa w tabeli materiałów');
  const parts = bom.bomPartsTableHTML(false);
  assert.equal((parts.match(/<th>/g) || []).length, 6, 'tabela części nadal 6 kolumn');
  assert.ok(parts.includes('bom-poly') && parts.includes('4 wierzch.'), 'panel BOM: wiersz poly z wierzchołkami');
  const csv = bom.bomCSV(false);
  assert.ok(csv.includes('Wielokat;Wierzcholki;Pole_m2;Masa_kg'), 'CSV: kolumny poly');
  assert.ok(csv.includes(';tak;4;0.9;183.6'), 'CSV: wartości poly');
  // helpers czyste
  assert.equal(bom.polyAreaMm2(TRAP), 900000, 'shoelace: 900 000 mm²');
  assert.deepEqual([...TRAP[0]], [-1000, -300]);
  // zwykły prostokątny panel bez zmian (18 mm, pole w*h, jedna pozycja materiału)
  resetStore(store); i18n.setLang('pl');
  const rect = store.newPanel({ name: 'Bok', width: 500, height: 700, thickness: 18, materialId: store.state.materials[0].id });
  rect.transform = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
  store.state.elements.push(rect);
  const b2 = bom.computeBOM();
  assert.equal(b2.rows[0].poly, false);
  assert.equal(b2.rows[0].polyVerts, 0);
  assert.ok(Math.abs(b2.rows[0].area - 0.35) < 1e-6, 'prostokąt: 0.35 m²');
  assert.equal(b2.materials[0].thickness, 18, 'zwykła płyta: grubość materiału 18');
});

test('S427 (2): instrukcja dla pojedynczej płyty poly — krok „Płyta (poza zestawem)” bez korpusu i konfirmatów', () => {
  resetStore(store); i18n.setLang('pl');
  // nazwa „Wierzch” wcześniej wpadała w krok „Korpus” z tekstem o łącznikach
  addPolyPanel({ name: 'Wierzch', thickness: 300 });
  let b = bom.computeBOM();
  let st = steps.buildAssemblySteps(b.rows, { hardware: b.hardware });
  const poly = st.find((s) => s.key === 'polyPanel');
  assert.ok(poly, 'krok polyPanel dla pojedynczej płyty poly');
  assert.equal(poly.title, 'Płyta (poza zestawem)', 'tytuł bez „— —”');
  assert.ok(!/Korpus|Pozostałe/.test(poly.title));
  assert.ok(/4 wierzch\./.test(poly.text) && /0\.9 m²/.test(poly.text) && /300 mm/.test(poly.text), 'tekst: wierzchołki, pole, grubość: ' + poly.text);
  assert.ok(/bez łączenia/i.test(poly.text), 'brak bredzenia o konfirmatach — jasno, że płyta jest luzem');
  assert.ok(!/Korpus|Potwierdź|konfirmat|Kąt prosty|przekątne korpusu/i.test(poly.text));
  assert.ok(!st.some((s) => s.key === 'carcass' || s.key === 'other'), 'bez kroku Korpus / Pozostałe elementy');
  assert.deepEqual(poly.hl, ['P1']);
  // tytuł z nazwą grupy, gdy płyta poly jest w nazwanej grupie
  resetStore(store); i18n.setLang('pl');
  const gid = store.newId('g');
  const el = addPolyPanel({ name: 'Trapez blat' });
  el.groupId = gid; store.state.groups = [{ id: gid, name: 'Trapez blat', memberIds: [el.id] }];
  b = bom.computeBOM();
  st = steps.buildAssemblySteps(b.rows, { hardware: b.hardware });
  const p2 = st.find((s) => s.key === 'polyPanel');
  assert.ok(p2 && p2.title === 'Płyta — Trapez blat', 'tytuł z nazwą grupy: ' + (p2 && p2.title));
  // zwykła luźna płyta (bez poly) — nadal krok generic (S424 bez regresji)
  resetStore(store); i18n.setLang('pl');
  const plain = store.newPanel({ name: 'Płyta', width: 570, height: 210, thickness: 18, materialId: store.state.materials[0].id });
  plain.transform = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }; store.state.elements.push(plain);
  b = bom.computeBOM(); st = steps.buildAssemblySteps(b.rows, { hardware: b.hardware });
  assert.ok(st.some((s) => s.key === 'generic' && s.title.includes('Płyta (poza zestawem)')), 'luźna płyta bez poly: generic');
  assert.ok(!st.some((s) => s.key === 'polyPanel'), 'bez polyPanel dla zwykłej płyty');
  // EN
  i18n.setLang('en');
  resetStore(store);
  addPolyPanel({ name: 'Top', thickness: 300 });
  b = bom.computeBOM(); st = steps.buildAssemblySteps(b.rows, { hardware: b.hardware });
  const en = st.find((s) => s.key === 'polyPanel');
  assert.ok(en && /verts/.test(en.text) && /no connectors/i.test(en.text), 'EN: krok polyPanel: ' + (en && en.text));
  i18n.setLang('pl');
  // odświeżanie starej karty instrukcji: listener 'storage' od razu na starcie modułu + savedAt w danych
  assert.ok(ASM.includes("window.addEventListener('storage'") && ASM.includes("ev.key === 'stolarz_assembly_data' || ev.key === null"), 'stara karta reloaduje po nowym eksporcie (także po clear)');
  const iEarly = ASM.indexOf("addEventListener('storage'");
  const iIife = ASM.indexOf('(function () {');
  assert.ok(iEarly > 0 && iEarly < iIife, 'listener storage zarejestrowany przed rysowaniem (działa mimo wyjątku/bannera braku danych)');
  assert.equal((ASM.match(/addEventListener\('storage'/g) || []).length, 1, 'jeden listener storage');
  assert.ok(APP.includes("materials: b.materials || [], savedAt: Date.now() }));"), 'app.js: savedAt w danych instrukcji (każdy eksport to nowa wartość → storage event)');
  assert.ok(STEPS.includes("add('polyPanel', title, txt, g.name, [pr]);"), 'assembly-steps: dedykowany krok polyPanel');
});

test('S427 (3): prowadnice na ukośnych krawędziach poly — snap startu i kierunek krawędzi', () => {
  const poly = [[-500, -300], [500, -300], [300, 300], [-300, 300]];
  const hd = 9; // grubość 18 / 2
  const dirR = guides.normalizeDir({ x: -200, y: 600, z: 0 }); // prawy ukośny bok (500,-300)→(300,300)
  // punkt tuż przy ukośnej krawędzi na licu +Z
  const snap = guides.snapPointToPolyEdge({ x: 435, y: -100, z: hd }, poly, hd, 20);
  assert.ok(snap, 'snap na ukośną krawędź trapezu');
  assert.ok(Math.abs(snap.point.z - hd) < 1e-9, 'snap zostaje na licu płyty (z = grubość/2)');
  const onEdge = guides.length(guides.cross(guides.sub(snap.point, { x: 500, y: -300, z: hd }), dirR));
  assert.ok(onEdge < 1e-6, 'punkt leży na prostej ukośnej krawędzi: ' + onEdge);
  assert.ok(snap.point.x < 500 && snap.point.y > -300 && snap.point.y < 300, 'punkt na odcinku (nie w rogu): ' + JSON.stringify(snap.point));
  assert.ok(Math.abs(guides.dot(snap.dir, dirR)) > 0.999, 'kierunek krawędzi = ukośny bok');
  assert.equal(guides.snapPointToPolyEdge({ x: 0, y: 0, z: hd }, poly, hd, 20), null, 'środek płyty: brak krawędzi');
  // górna pozioma krawędź nadal snapuje
  const top = guides.snapPointToPolyEdge({ x: 0, y: 298, z: hd }, poly, hd, 10);
  assert.ok(top && Math.abs(top.point.y - 300) < 1e-9, 'górna krawędź y=300');
  // kierunki krawędzi w płaszczyźnie (normalna +Z) — dla ukośnego boku
  const dirs = guides.polyEdgeDirsAt(snap.point, poly, hd, { x: 0, y: 0, z: 1 }, 1);
  assert.ok(dirs.length >= 1 && Math.abs(guides.dot(dirs[0], dirR)) > 0.999, 'kierunek ukośnej krawędzi w offsetcie prowadnicy');
  assert.ok(dirs.every((d) => Math.abs(d.z) < 1e-9), 'bez kierunku prostopadłego do płaszczyzny (Z)');
  assert.equal(guides.polyEdgeDirsAt({ x: 0, y: 0, z: hd }, poly, hd, { x: 0, y: 0, z: 1 }, 5).length, 0, 'środek: brak kierunków krawędzi');
  // krawędzie pionowe (grubość) nie wchodzą do płaszczyzny lica
  const dirsEdge = guides.polyEdgeDirsAt({ x: 300, y: 300, z: hd }, poly, hd, { x: 0, y: 0, z: 1 }, 1);
  assert.ok(dirsEdge.length >= 1 && dirsEdge.every((d) => Math.abs(d.z) < 1e-9), 'narożnik: tylko krawędzie w płaszczyźnie');
  // integracja w interaction.js
  assert.ok(INTER.includes('snapPointToPolyEdge, polyEdgeDirsAt'), 'import helperów poly w interaction.js');
  assert.ok(INTER.includes('const ps = snapPointToPolyEdge(toPlainV(local), polyL, d / 2, edgeTol);'), 'start prowadnicy snapuje do obrysu poly');
  assert.ok(INTER.includes('const dirsL = polyEdgeDirsAt(toPlainV(local), el.poly, d / 2, toPlainV(normal), tol);'), 'offset prowadnicy wzdłuż ukośnej krawędzi');
  assert.ok(INTER.includes("if (el && Array.isArray(el.poly) && el.poly.length >= 3) return; // S427: poly ma własne krawędzie"), 'pickPanelNearRay nie łapie pudełka AABB dla poly');
});

test('S427 (3b): Delete usuwa pojedynczą linię pomocniczą zaznaczoną kliknięciem (tryb Przesuń)', async () => {
  resetStore(store);
  i18n.setLang('pl');
  store.setSelectedId(null);
  store.setSelectedGuideId(null);
  const g1 = guides.addGuide(store.state, guides.createGuide({ type: 'axis', origin: { x: 0, y: 0, z: 0 }, axis: 'x' }));
  const g2 = guides.addGuide(store.state, guides.createGuide({ type: 'line', a: { x: 0, y: 0, z: 0 }, b: { x: 200, y: 300, z: 0 } })); // ukośna
  // symulacja klawiatury: przechwyć listenery keydown rejestrowane przez interaction.js
  const handlers = [];
  const prevAdd = globalThis.window.addEventListener;
  globalThis.window.addEventListener = function (type, fn) { if (type === 'keydown') handlers.push(fn); else if (typeof prevAdd === 'function') { try { prevAdd.call(this, type, fn); } catch (e) {} } };
  globalThis.window.__S256_NO_AUTO_INIT = true;
  let inter;
  try { inter = await import('../../public/js/interaction.js'); } finally { globalThis.window.addEventListener = prevAdd; }
  assert.ok(handlers.length > 0, 'interaction zarejestrował keydown');
  const fireDelete = () => {
    let prevented = false;
    const ev = { key: 'Delete', code: 'Delete', target: {}, preventDefault() { prevented = true; }, stopImmediatePropagation() {}, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false };
    handlers.forEach((fn) => { try { fn(ev); } catch (e) {} });
    return prevented;
  };
  // klik w trybie Przesuń → selectGuide (zaznaczenie pojedynczej linii)
  store.setTool('move');
  assert.equal(inter.selectGuide(g2.id), true, 'zaznacz ukośną prowadnicę');
  assert.equal(store.selectedGuideId, g2.id);
  assert.equal((store.selectedGuideIds || []).length, 0, 'tryb Przesuń: zaznaczenie pojedyncze (selectedGuideId)');
  assert.equal(fireDelete(), true, 'Delete przechwycony');
  assert.equal((store.state.guides || []).some((g) => g.id === g2.id), false, 'Delete usuwa zaznaczoną ukośną linię pomocniczą');
  assert.equal((store.state.guides || []).some((g) => g.id === g1.id), true, 'inna linia zostaje');
  assert.equal(store.selectedGuideId, null, 'zaznaczenie wyczyszczone');
  // Undo przywraca
  store.undo();
  assert.equal((store.state.guides || []).some((g) => g.id === g2.id), true, 'Undo przywraca linię');
  // Esc czyści zaznaczenie pojedyncze
  assert.equal(inter.selectGuide(g1.id), true);
  const evEsc = { key: 'Escape', target: {}, preventDefault() {}, stopImmediatePropagation() {} };
  handlers.forEach((fn) => { try { fn(evEsc); } catch (e) {} });
  assert.equal(store.selectedGuideId, null, 'Esc czyści zaznaczenie prowadnicy');
  assert.ok(INTER.includes('const oneGuide = !!store.selectedGuideId'), 'obsługa pojedynczo zaznaczonej prowadnicy w Delete');
  assert.ok(INTER.includes('else if (oneGuide) deleteSelectedGuide();'), 'Delete woła deleteSelectedGuide');
});

test('S427: i18n PL/EN, limity plików', () => {
  i18n.setLang('pl');
  assert.match(i18n.t('bom.polyInfo'), /wierzch/);
  assert.match(i18n.t('asm.step.poly.text'), /wierzch.*bez łączenia/i);
  i18n.setLang('en');
  assert.match(i18n.t('bom.polyInfo'), /verts/);
  assert.match(i18n.t('asm.step.poly.title'), /Panel — \{g\}/);
  i18n.setLang('pl');
  assert.equal(i18n.checkI18nParity().ok, true, 'parytet i18n PL/EN');
  assert.ok(readAppSrc().split('\n').length < 5400, 'app.js < 5400');
  assert.ok(read('public/js/scene.js').split('\n').length < 5100, 'scene.js < 5100');
});
