// S465: selekcja po undo/redo, Auto-płaszczyzna Ołówka nad podłogą, osadzenie offsetu prowadnicy na licu płyty,
// wpisywanie długości odcinka w narzędziu Linia (liczba + Enter, podgląd/HUD).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as linesMod from '../../public/js/lines.js';
import * as guides from '../../public/js/guides.js';
import * as pencilEmpty from '../../public/js/pencil-empty.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const LINES = read('public/js/interaction-lines.js');
const GUIDE = read('public/js/interaction-guide.js');
const STORE_SRC = read('public/js/store.js');

function fresh() {
  resetStore(store);
  i18n.setLang('pl');
  store.setSelectedSegment(null);
  store.setSelectedLineIds([]);
  store.setSelectedFaceId(null);
  store.setSelectedGuideIds([]);
  store.setSelectedGuideId(null);
  store.state.lines = [];
  store.state.faces = [];
  store.state.guides = [];
}

test('S465: undo/redo zachowuje zaznaczenie (gdy element nadal istnieje), czyści gdy zniknął', () => {
  fresh();
  const mat = store.state.materials[0].id;
  const el = store.newPanel({ name: 'P', width: 600, height: 400, thickness: 18, materialId: mat, grain: 0 });
  el.transform = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
  store.state.elements.push(el);
  store.setSelectedId(el.id);
  store.pushUndo('Przesunięcie');
  el.transform.x = 250;
  store.undo();
  assert.equal(store.selectedId, el.id, 'po Cofnij zaznaczenie zostaje');
  assert.equal(store.getEl(el.id).transform.x, 0, 'pozycja cofnięta');
  store.redo();
  assert.equal(store.selectedId, el.id, 'po Ponów zaznaczenie zostaje');
  assert.equal(store.getEl(el.id).transform.x, 250, 'pozycja ponowiona');
  store.undo();
  assert.equal(store.selectedId, el.id, 'drugie Cofnij nadal trzyma zaznaczenie');
  // zaznaczony element, który po undo nie istnieje → selekcja czyszczona
  const s2 = resetStore(store);
  store.setSelectedId('nie-ma');
  store.pushUndo('x');
  store.undo();
  assert.equal(store.selectedId, null, 'brak elementu po undo → selectedId=null');
  assert.ok(STORE_SRC.includes('function restoreSelectionAfterHistory(prev)') && STORE_SRC.includes('historySelectionSnapshot()'), 'store: selekcja po undo/redo przez S464 (element albo grupa/zestaw)');
  assert.ok(STORE_SRC.includes('guideId: selectedGuideId'), 'store: snapshot zapamietuje prowadnice (S465)');
});

test('S465: Ołówek Auto — kamera nad podłogą i patrzenie w dół wybiera podłogę XZ, nie ścianę pod podłogą', () => {
  const norm = (v) => { const l = Math.hypot(v.x, v.y, v.z) || 1; return { x: v.x / l, y: v.y / l, z: v.z / l }; };
  // domyślny widok 3/4: kamera nad podłogą, kierunek patrzenia w dół (~-0.47)
  const camDir = norm({ x: -1200, y: -1100, z: -1700 });
  const res = pencilEmpty.resolveEmptyStart({ rayOrigin: { x: 1200, y: 1100, z: 1700 }, rayDir: camDir, camDir, mode: 'auto', guides: [] });
  assert.ok(res, 'start znaleziony');
  assert.equal(res.plane.kind, 'xz', 'Auto → podłoga XZ');
  assert.equal(res.planeLabelKey, 'pencil.plane.xz', 'HUD: Podłoga (XZ)');
  assert.ok(Math.abs(res.point.y) < 0.5, 'punkt startu na podłodze y=0, nie pod nią: ' + res.point.y);
  assert.ok(Math.abs(res.plane.normal.y - 1) < 1e-6, 'normalna podłogi +Y');
  // domyślna kamera edytora 3/4 (camDir.y ≈ −0.27) też ma wybierać podłogę, nie ścianę
  const def = norm({ x: -0.35, y: -0.267, z: -0.9 });
  const resDef = pencilEmpty.resolveEmptyStart({ rayOrigin: { x: 1400, y: 1068, z: 3600 }, rayDir: def, camDir: def, mode: 'auto', guides: [] });
  assert.ok(resDef && resDef.plane.kind === 'xz', 'domyślny widok 3/4: Auto → podłoga XZ');
  // front (kamera prawie poziomo) — nadal ściana wg kamery (zachowanie z S376)
  const front = pencilEmpty.resolveEmptyStart({ rayOrigin: { x: 50, y: 100, z: 500 }, rayDir: { x: 0, y: -0.2, z: -0.98 }, camDir: { x: 0, y: -0.2, z: -0.98 }, mode: 'auto', guides: [] });
  assert.ok(front && front.planeLabelKey === 'pencil.plane.autoWall', 'front: ściana wg kamery bez zmian');
  // płytki kierunek kamery, ale promień kursorowy uderza w ścianę daleko pod podłogą → podłoga
  const shallowCam = norm({ x: 0, y: -0.25, z: -0.97 });
  const steepRay = norm({ x: 0, y: -0.9, z: -0.3 });
  const under = pencilEmpty.resolveEmptyStart({ rayOrigin: { x: 0, y: 600, z: 1000 }, rayDir: steepRay, camDir: shallowCam, mode: 'auto', guides: [] });
  assert.ok(under && under.plane.kind === 'xz' && Math.abs(under.point.y) < 0.5, 'ściana pod podłogą → podłoga y=0');
  assert.ok(read('public/js/pencil-empty.js').includes('S465: Auto w pustce — gdy kamera jest nad podloga'), 'pencil-empty: reguła Auto');
});

test('S465: prowadnica — klik w krawędź cienkiej płyty liczy offset na licu (wierzchu blatu), nie 150 mm nad nim', () => {
  // płyta pozioma 800×600×18: lokalne +Z → światowe +Y, wierzch na y=18
  const el = { id: 'p1', type: 'panel', width: 800, height: 600, thickness: 18, transform: { x: 0, y: 9, z: 0, rx: -Math.PI / 2, ry: 0, rz: 0 } };
  const camPos = { x: 0, y: 1200, z: 900 };
  // klik w ścianę boczną: punkt na krawędzi (x=150, y≈5), normalna boczna +X
  const fix = guides.panelFacePlaneForGuide({ x: 150, y: 5, z: 0 }, { x: 1, y: 0, z: 0 }, el, camPos);
  assert.ok(fix, 'korekta lica dla ściany bocznej');
  assert.ok(Math.abs(fix.point.y - 18) < 0.05, 'start na wierzchu blatu y=18 (nie 5 / nie 168): ' + fix.point.y);
  assert.ok(Math.abs(fix.point.x - 150) < 0.05, 'wzdłuż krawędzi x bez zmian');
  assert.ok(Math.abs(fix.normal.y - 1) < 1e-6, 'normalna lica +Y (offset w płaszczyźnie blatu)');
  // offset 150 od krawędzi w tej płaszczyźnie nie zmienia y (zostaje 18, a nie 168)
  const off = guides.offsetGuideFromDrag({ start: fix.point, edgeDir: { x: 0, y: 0, z: 1 }, planeNormal: fix.normal, target: { x: 150, y: 168, z: 30 }, offset: 150 });
  // start na krawędzi równoległej do Z; rzut celu na płaszczyznę y=18 → perp w X
  const off2 = guides.offsetGuideFromDrag({ start: fix.point, edgeDir: { x: 1, y: 0, z: 0 }, planeNormal: fix.normal, target: { x: 150, y: 18, z: 300 }, offset: 150 });
  assert.ok(off && off2, 'offset policzony');
  assert.ok(Math.abs(off2.origin.y - 18) < 0.05, 'prowadnica w płaszczyźnie blatu y=18: ' + off2.origin.y);
  assert.equal(off2.offset, 150, 'odstęp 150 mm');
  // klik już w lico (normalna +Y) → bez korekty; inne typy (szafka) → bez korekty
  assert.equal(guides.panelFacePlaneForGuide({ x: 0, y: 18, z: 0 }, { x: 0, y: 1, z: 0 }, el, camPos), null, 'lizo bez zmian');
  assert.equal(guides.panelFacePlaneForGuide({ x: 1, y: 5, z: 0 }, { x: 1, y: 0, z: 0 }, { id: 'c', type: 'cabinet', transform: el.transform }, camPos), null, 'szafka bez zmian');
  assert.ok(GUIDE.includes('panelFacePlaneForGuide(toPlainV(hitPoint), toPlainV(normal), el'), 'interaction-guide używa korekty lica');
});

test('S465: Linia — wpisywanie długości z klawiatury (liczba + Enter), podgląd i HUD', () => {
  assert.equal(linesMod.parseLineLength('150'), 150);
  assert.equal(linesMod.parseLineLength('150,5'), 150.5);
  assert.equal(linesMod.parseLineLength('150.5'), 150.5);
  assert.equal(linesMod.parseLineLength('0'), 0);
  assert.equal(linesMod.parseLineLength(''), 0);
  assert.equal(linesMod.parseLineLength('.'), 0);
  assert.equal(linesMod.parseLineLength('-20'), 0);
  const A = { x: 0, y: 0, z: 0 };
  const t1 = linesMod.lineTargetAtLength(A, { x: 80, y: 0, z: 60 }, null, 250);
  assert.ok(Math.abs(Math.hypot(t1.x, t1.y, t1.z) - 250) < 1e-6, 'długość 250 w kierunku kursora');
  assert.ok(Math.abs(t1.x - 200) < 0.01 && Math.abs(t1.z - 150) < 0.01, 'kierunek (80,60) zachowany');
  const t2 = linesMod.lineTargetAtLength(A, { x: -80, y: 0, z: 0 }, null, 120);
  assert.ok(Math.abs(t2.x + 120) < 1e-6 && t2.y === 0 && t2.z === 0, 'ujemny kierunek X: −120');
  const t3 = linesMod.lineTargetAtLength(A, { x: 80, y: 0, z: 0 }, 'y', 100);
  assert.ok(Math.abs(t3.y - 100) < 1e-6 && t3.x === 0, 'oś Y wymuszona strzałką: (0,100,0)');
  const t4 = linesMod.lineTargetAtLength(A, null, null, 90);
  assert.ok(Math.abs(t4.x - 90) < 1e-6, 'brak kierunku → domyślnie +X');
  // integracja: klawisze cyfr/Backspace/Enter w narzędziu Linia + podgląd/HUD
  const keyBlk = LINES.slice(LINES.indexOf("if (store.tool === 'line' && S.lineChain)"), LINES.indexOf('// Push/Pull: wpisywanie'));
  assert.ok(keyBlk.includes("/^[0-9]$/.test(key) || /^(Digit|Numpad)[0-9]$/.test(code)"), 'cyfry (key i code) przechwycone w Linii');
  assert.ok(keyBlk.includes('S.lineChain.typed = (S.lineChain.typed || \'\') + dk;') && keyBlk.includes('refreshLineTypedPreview();'), 'dopisywanie cyfr + podgląd');
  assert.ok(keyBlk.includes("if (key === 'Backspace' || code === 'Backspace')") && keyBlk.includes('S.lineChain.typed.slice(0, -1)'), 'Backspace usuwa cyfrę');
  assert.ok(keyBlk.includes('const typedLen = linesMod.parseLineLength(S.lineChain.typed);') && keyBlk.includes('addLineSegmentTo(target);'), 'Enter z liczbą dodaje odcinek o wpisanej długości');
  assert.ok(keyBlk.includes('else {') && keyBlk.includes('endLineChain();'), 'Enter bez liczby kończy łańcuch jak wcześniej');
  assert.ok(LINES.includes('function refreshLineTypedPreview()') && LINES.includes('function typedLineAim()') && LINES.includes('linesMod.lineTargetAtLength(c.last, raw, c.axis, typedLen)'), 'podgląd celu z wpisanej długości');
  assert.ok(LINES.includes("i18nText('tool.lineTypeHint')"), 'HUD pokazuje wpisaną długość');
  i18n.setLang('pl');
  assert.match(i18n.t('tool.lineTypeHint'), /wpisana długość.*Enter/i);
  i18n.setLang('en');
  assert.match(i18n.t('tool.lineTypeHint'), /typed length.*Enter/i);
  assert.ok(i18n.checkI18nParity().ok, 'parytet i18n PL/EN');
  i18n.setLang('pl');
});
