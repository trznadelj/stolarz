// S419: linie (krawędzie) jak w SketchUpie + twarze z zamkniętej pętli + wyciąganie (push/pull) w płytę.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as schema from '../../public/js/project-schema.js';
import * as linesMod from '../../public/js/lines.js';
import * as linesScene from '../../public/js/lines-scene.js';
import { readInteractionSrc } from './interaction-src.mjs';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const APP = readAppSrc();
const HTML = read('public/index.html');
const INTER = readInteractionSrc();

function fresh() {
  resetStore(store);
  i18n.setLang('pl');
  store.setSelectedSegment(null);
  store.setSelectedLineIds([]);
  store.setSelectedFaceId(null);
  store.state.lines = [];
  store.state.faces = [];
  linesScene.resetLinesScene();
}

const RECT = [[0, 0, 0], [1000, 0, 0], [1000, 0, 600], [0, 0, 600]];
function addLoop(pts, opts) {
  const o = opts || {};
  const list = pts || RECT;
  const ids = [];
  store.pushUndo('linie');
  for (let i = 0; i < list.length; i++) {
    const a = list[i], b = list[(i + 1) % list.length];
    const gap = o.gap && i === list.length - 1 ? o.gap : 0;
    const ln = linesMod.addLine({ x: a[0], y: a[1], z: a[2] }, { x: b[0] + (gap ? gap : 0), y: b[1], z: b[2] });
    if (ln) ids.push(ln.id);
  }
  return ids;
}

test('S419 dane: state.lines/faces, dodawanie/usuwanie, undo, serializacja i migracja starych projektów', () => {
  fresh();
  assert.ok(Array.isArray(store.state.lines) && Array.isArray(store.state.faces), 'emptyState ma lines/faces');
  const l1 = linesMod.addLine({ x: 0, y: 0, z: 0 }, { x: 300, y: 0, z: 400 });
  assert.ok(l1 && l1.id && l1.a && l1.b, 'linia {id, a, b}');
  assert.equal(linesMod.lineLength(l1), 500, 'długość 3-4-5 = 500 mm');
  assert.equal(store.state.lines.length, 1);
  assert.equal(linesMod.addLine({ x: 5, y: 5, z: 5 }, { x: 5, y: 5, z: 5 }), null, 'zerowa linia odrzucona');
  // undo (store.pushUndo przed dodaniem)
  store.pushUndo('test undo');
  linesMod.addLine({ x: 0, y: 0, z: 0 }, { x: 0, y: 500, z: 0 });
  assert.equal(store.state.lines.length, 2);
  store.undo();
  assert.equal(store.state.lines.length, 1, 'undo cofa dodanie linii');
  // usuwanie
  linesMod.ensureLineData(store.state);
  linesMod.addLine({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 700 });
  assert.equal(store.state.lines.length, 2);
  assert.equal(linesMod.removeLines([store.state.lines[1].id]), 1);
  assert.equal(store.state.lines.length, 1, 'removeLines usuwa po id');
  // serializacja projektu (zapis) + wczytanie
  fresh();
  addLoop();
  const faces = linesMod.rebuildFaces();
  assert.equal(faces.length, 1);
  const saved = store.serializeProject();
  assert.equal(saved.lines.length, 4, 'serializeProject zapisuje linie');
  assert.equal(saved.faces.length, 1, 'serializeProject zapisuje twarze');
  const json = JSON.parse(JSON.stringify(saved));
  fresh();
  store.applyProjectData(json);
  assert.equal(store.state.lines.length, 4, 'applyProjectData wczytuje linie');
  assert.equal(store.state.faces.length, 1, 'applyProjectData wczytuje twarze');
  assert.equal(store.state.faces[0].pts.length, 4);
  // stare projekty bez lines/faces → puste listy (migracja)
  const old = schema.normalizeProject({ version: 2, name: 'Stary', materials: [], elements: [], hardware: [], groups: [] });
  assert.deepEqual(old.lines, [], 'stary projekt: lines = []');
  assert.deepEqual(old.faces, [], 'stary projekt: faces = []');
  // śmieciowe linie/twarze odrzucane w schemacie
  const bad = schema.normalizeProject({ version: 2, lines: [{ id: 'x', a: { x: 0, y: 0, z: 0 }, b: { x: 0, y: 0, z: 0 } }, { a: { x: 1, y: 2, z: 3 }, b: { x: 4, y: 5, z: 6 } }, null], faces: [{ pts: [{ x: 0, y: 0, z: 0 }] }] });
  assert.equal(bad.lines.length, 1, 'linia zerowa odrzucona, poprawna zostaje');
  assert.equal(bad.faces.length, 0, 'twarz z <3 punktami odrzucona');
});

test('S419 pętla → twarz: auto-tworzenie przy zamknięciu (planarna, ≥3 krawędzie, tolerancja ~1 mm)', () => {
  fresh();
  addLoop();
  const faces = linesMod.rebuildFaces();
  assert.equal(faces.length, 1, 'zamknięty prostokąt z 4 linii → 1 twarz');
  const f = faces[0];
  assert.equal(f.pts.length, 4, 'twarz ma 4 wierzchołki pętli');
  assert.equal(Math.round(linesMod.faceArea(f.pts)), 600000, 'pole 1000×600 = 600000 mm²');
  assert.ok(Math.abs(Math.abs(f.normal.y) - 1) < 1e-6 && f.normal.x === 0 && f.normal.z === 0, 'normalna prostopadła do podłogi (Y)');
  assert.equal(f.lineIds.length, 4, 'twarz pamięta krawędzie pętli');
  // pętla w pionie (ściana XY)
  fresh();
  addLoop([[0, 0, 0], [800, 0, 0], [800, 500, 0], [0, 500, 0]]);
  const fv = linesMod.rebuildFaces();
  assert.equal(fv.length, 1, 'zamknięta pętla w pionie → twarz');
  assert.ok(Math.abs(Math.abs(fv[0].normal.z) - 1) < 1e-6, 'normalna w Z (ściana)');
  assert.equal(Math.round(linesMod.faceArea(fv[0].pts)), 400000);
  // otwarty łańcuch → brak twarzy
  fresh();
  store.pushUndo('t');
  linesMod.addLine({ x: 0, y: 0, z: 0 }, { x: 1000, y: 0, z: 0 });
  linesMod.addLine({ x: 1000, y: 0, z: 0 }, { x: 1000, y: 0, z: 600 });
  linesMod.addLine({ x: 1000, y: 0, z: 600 }, { x: 0, y: 0, z: 600 });
  assert.equal(linesMod.rebuildFaces().length, 0, 'otwarty łańcuch (3 z 4 krawędzi) → brak twarzy');
  // domknięcie do istniejącego końca (snap) → twarz
  linesMod.addLine({ x: 0, y: 0, z: 600 }, { x: 0, y: 0, z: 0 });
  assert.equal(linesMod.rebuildFaces().length, 1, 'domknięcie pętli → twarz');
  // nieplanarna pętla → brak twarzy
  fresh();
  addLoop([[0, 0, 0], [1000, 0, 0], [1000, 0, 600], [0, 80, 600]]);
  assert.equal(linesMod.rebuildFaces().length, 0, 'pętla nieplanarna (80 mm) → brak twarzy');
  // pętla 2-krawędziowa (tam i z powrotem) → brak twarzy
  fresh();
  store.pushUndo('t');
  linesMod.addLine({ x: 0, y: 0, z: 0 }, { x: 500, y: 0, z: 0 });
  linesMod.addLine({ x: 500, y: 0, z: 0 }, { x: 0, y: 0, z: 0 });
  assert.equal(linesMod.rebuildFaces().length, 0, '2 krawędzie → brak twarzy (min. 3)');
  // tolerancja łączenia: szczelina 0.8 mm → pętla; 6 mm → brak
  fresh();
  addLoop(null, { gap: 0.8 });
  assert.equal(linesMod.rebuildFaces().length, 1, 'szczelina 0.8 mm ≤ tolerancja snapu → twarz');
  fresh();
  addLoop(null, { gap: 6 });
  assert.equal(linesMod.rebuildFaces().length, 0, 'szczelina 6 mm → brak twarzy');
  // linie pomocnicze (guides) NIE tworzą twarzy — tylko krawędzie (state.lines)
  fresh();
  store.state.guides = [
    { id: 'g1', ...linesMod.addLine({ x: 0, y: 0, z: 0 }, { x: 500, y: 0, z: 0 }) },
    { id: 'g2', a: { x: 500, y: 0, z: 0 }, b: { x: 500, y: 0, z: 500 } },
    { id: 'g3', a: { x: 500, y: 0, z: 500 }, b: { x: 0, y: 0, z: 500 } },
    { id: 'g4', a: { x: 0, y: 0, z: 500 }, b: { x: 0, y: 0, z: 0 } }
  ];
  store.state.lines = [];
  assert.equal(linesMod.rebuildFaces().length, 0, 'prowadnice (guides) nie tworzą twarzy');
});

test('S419 snap i oś: koniec / środek / na krawędzi, blokada osi X/Y/Z', () => {
  const lines = [{ id: 'l1', a: { x: 0, y: 0, z: 0 }, b: { x: 1000, y: 0, z: 0 } }];
  const e = linesMod.snapToLines({ x: 998, y: 1, z: 1 }, lines, 5);
  assert.equal(e.kind, 'end'); assert.ok(Math.abs(e.point.x - 1000) < 0.01);
  const m = linesMod.snapToLines({ x: 500, y: 1, z: 2 }, lines, 5);
  assert.equal(m.kind, 'mid'); assert.ok(Math.abs(m.point.x - 500) < 0.01);
  const on = linesMod.snapToLines({ x: 300, y: 2, z: 2 }, lines, 5);
  assert.equal(on.kind, 'on'); assert.ok(Math.abs(on.point.x - 300) < 0.01 && Math.abs(on.point.y) < 0.01);
  assert.equal(linesMod.snapToLines({ x: 500, y: 400, z: 0 }, lines, 5), null, 'daleko od linii → brak snapu');
  const base = new THREE.Vector3(100, 0, 100);
  const px = linesMod.constrainToAxis({ x: 400, y: 250, z: 700 }, base, 'x');
  assert.deepEqual([Math.round(px.x), Math.round(px.y), Math.round(px.z)], [400, 0, 100], 'oś X (czerwona): tylko X');
  const pz = linesMod.constrainToAxis({ x: 400, y: 250, z: 700 }, base, 'z');
  assert.deepEqual([Math.round(pz.x), Math.round(pz.y), Math.round(pz.z)], [100, 0, 700], 'oś Z (zielona): tylko Z');
  const py = linesMod.constrainToAxis({ x: 400, y: 250, z: 700 }, base, 'y');
  assert.deepEqual([Math.round(py.x), Math.round(py.y), Math.round(py.z)], [100, 250, 100], 'oś Y (niebieska, pion): tylko Y');
});

test('S419 push/pull: wyciągnięcie twarzy → płyta poly o grubości t (do góry / w dół), linie zostają', () => {
  fresh();
  addLoop();
  const faces = linesMod.rebuildFaces();
  const face = faces[0];
  const before = store.state.elements.length;
  const el = linesMod.extrudeFace(face, 18);
  assert.ok(el, 'wyciągnięcie tworzy element');
  assert.equal(store.state.elements.length, before + 1, 'płyta dodana do projektu');
  assert.equal(el.type, 'panel', 'to normalna płyta (panel)');
  assert.equal(el.thickness, 18, 'grubość 18 mm');
  assert.equal(el.materialId, store.state.materials[0].id, 'materiał domyślny (pierwszy)');
  assert.ok(Array.isArray(el.poly) && el.poly.length === 4, 'płyta poly z pętli (4 punkty)');
  assert.equal(Math.round(el.width * 10) / 10, 600, 'gabaryt lokalny X = 600');
  assert.equal(Math.round(el.height * 10) / 10, 1000, 'gabaryt lokalny Y = 1000');
  assert.equal(el.origin, 'extrude');
  // świat: płyta leży na płaszczyźnie twarzy i ma grubość 18 mm w górę (y 0..18)
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(el.transform.rx, el.transform.ry, el.transform.rz, 'XYZ'));
  const box = new THREE.Box3();
  el.poly.forEach((pt) => {
    [-9, 9].forEach((zz) => {
      const v = new THREE.Vector3(pt[0], pt[1], zz).applyQuaternion(q).add(new THREE.Vector3(el.transform.x, el.transform.y, el.transform.z));
      box.expandByPoint(v);
    });
  });
  assert.ok(Math.abs(box.min.y - 0) < 0.05 && Math.abs(box.max.y - 18) < 0.05, 'płyta od y=0 do y=18 (w górę): ' + box.min.y + '..' + box.max.y);
  assert.ok(Math.abs(box.min.x) < 0.05 && Math.abs(box.max.x - 1000) < 0.05, 'X 0..1000');
  assert.ok(Math.abs(box.min.z) < 0.05 && Math.abs(box.max.z - 600) < 0.05, 'Z 0..600');
  assert.equal(store.state.lines.length, 4, 'krawędzie pętli zostają (jak w SketchUpie)');
  assert.equal(store.state.faces.length, 1, 'twarz zostaje');
  // drugi kierunek: grubość ujemna → w dół (y -18..0)
  const el2 = linesMod.extrudeFace(face, -18);
  assert.ok(el2 && el2.thickness === 18, 'ujemna grubość → płyta grubości 18 w dół');
  assert.ok(el2.transform.y < 0, 'środek poniżej płaszczyzny (' + el2.transform.y + ')');
  // grubość 30 → y 0..30
  const el3 = linesMod.extrudeFace(face, 30);
  assert.equal(el3.thickness, 30);
  assert.ok(Math.abs(el3.transform.y - 15) < 0.05, 'środek płyty 30 mm na y=15 (' + el3.transform.y + ')');
  // zebranie błędów: brak twarzy / zerowa grubość
  assert.equal(linesMod.extrudeFace(null, 18), null);
  assert.equal(linesMod.extrudeFace(face, 0), null, 'grubość 0 → nic');
  // pole twarzy do propsów
  const ai = linesMod.faceAreaInfo(face.pts);
  assert.equal(ai.mm2, 600000); assert.equal(ai.cm2, 6000);
});

test('S419 scena: linie i twarze widoczne i klikalne (raycast), zaznaczenie podświetla', () => {
  fresh();
  addLoop();
  const faces = linesMod.rebuildFaces();
  const sc = new THREE.Scene();
  const grp = linesScene.syncLines(sc);
  sc.updateMatrixWorld(true);
  assert.ok(grp && grp.name === 'lines-group', 'grupa linii/twarzy w scenie');
  assert.equal(linesScene.linePickObjects().length, 4, '4 klikalne krawędzie (walce)');
  assert.equal(linesScene.facePickObjects().length, 1, '1 klikalna twarz');
  assert.equal(grp.children.length, 6, '4 linie + twarz + obrys twarzy');
  // klikalność: promień z góry trafia w twarz, promień w krawędź trafia w linię
  const rcF = new THREE.Raycaster(); rcF.set(new THREE.Vector3(200, 500, 150), new THREE.Vector3(0, -1, 0));
  const fh = rcF.intersectObjects(linesScene.facePickObjects(), false);
  assert.ok(fh.length >= 1 && fh[0].object.userData.faceId === faces[0].id, 'twarz klikalna (faceId)');
  const rcL = new THREE.Raycaster(); rcL.set(new THREE.Vector3(500, 50, 0), new THREE.Vector3(0, -1, 0));
  const lh = rcL.intersectObjects(linesScene.linePickObjects(), false);
  assert.ok(lh.length >= 1 && lh[0].object.userData.lineId, 'krawędź klikalna (lineId)');
  // zaznaczenie krawędzi → kolor podświetlenia
  const baseColor = linesScene.linePickObjects()[0].material.color.getHex();
  store.setSelectedLineIds([store.state.lines[0].id]);
  linesScene.refreshLinesScene();
  const sel = linesScene.linePickObjects().find((m) => m.userData.lineId === store.state.lines[0].id);
  assert.notEqual(sel.material.color.getHex(), baseColor, 'zaznaczona linia ma inny kolor (podświetlenie)');
  assert.equal(sel.material.color.getHex(), 0xff8a1f);
  // zaznaczenie twarzy → większa nieprzezroczystość + kolor
  const fop0 = linesScene.facePickObjects()[0].material.opacity;
  store.setSelectedLineIds([]);
  store.setSelectedFaceId(faces[0].id);
  linesScene.refreshLinesScene();
  assert.ok(linesScene.facePickObjects()[0].material.opacity > fop0, 'zaznaczona twarz jest wyraźniejsza');
  // hover twarzy (push/pull)
  linesScene.setHoverFace(faces[0].id);
  assert.equal(linesScene.getHoverFace(), faces[0].id);
  linesScene.resetLinesScene();
  assert.equal(linesScene.linePickObjects().length, 0, 'reset sceny czyści obiekty');
});

test('S419 UI i okablowanie: narzędzie Linia (L) i Wyciągnij (P), props z polem powierzchni, limity linii, i18n', () => {
  assert.ok(HTML.includes('id="tool-line"') && HTML.includes('data-i18n="tool.line"'), 'przycisk Linia w menu Narzędzia');
  assert.ok(HTML.includes('id="tool-pushpull"'), 'przycisk Wyciągnij (push/pull) w menu Narzędzia');
  assert.ok(/id="toolq-line"[^>]*data-tool="line"/.test(HTML), 'szybki przycisk Linia w pasku narzędzi');
  assert.ok(INTER.includes('function handleLineToolDown') && INTER.includes('function handlePushPullDown'), 'interaction: narzędzia Linia i Push/Pull');
  assert.ok(INTER.includes('function handleLineFaceClick') && INTER.includes('function deleteSelectedLines') && INTER.includes('export function cancelLine'), 'interaction: zaznaczanie i usuwanie linii');
  assert.ok(INTER.includes("window.addEventListener('keydown', onLinesKey)"), 'interaction: klawiatura linii (strzałki = oś, Delete, Enter, Esc)');
  assert.ok(INTER.includes('linesMod.rebuildFaces()') && INTER.includes('linesScene.refreshLinesScene()'), 'interaction: auto-twarz po zamknięciu pętli');
  assert.ok(APP.includes("e.code === 'KeyL' && !e.shiftKey") && APP.includes("setToolUI('line')"), 'app.js: skrót L = Linia');
  assert.ok(APP.includes("e.code === 'KeyP' && !e.shiftKey") && APP.includes("setToolUI('pushpull')"), 'app.js: skrót P = Wyciągnij (S423: bez warunku zaznaczonej twarzy; Ołówek = O)');
  assert.ok(APP.includes("line: { icon: '╱', key: 'tool.line' }") && APP.includes("pushpull: { icon: '⬆', key: 'tool.pushpull' }"), 'app.js: TOOL_META dla nowych narzędzi');
  assert.ok(APP.includes('interaction.cancelLine'), 'app.js: zmiana narzędzia anuluje sesję linii');
  assert.ok(APP.split('\n').length < 5400, 'app.js < 5400 linii (' + APP.split('\n').length + ')');
  const SCENE = read('public/js/scene.js');
  assert.ok(SCENE.includes("from './lines-scene.js'") && SCENE.includes('syncLines(scene)'), 'scene.js synchronizuje linie/twarze');
  assert.ok(SCENE.split('\n').length < 5100, 'scene.js < 5100 linii (' + SCENE.split('\n').length + ')');
  const PROPS = read('public/js/props.js');
  assert.ok(PROPS.includes('btn-face-extrude') && PROPS.includes('p-face-area') && PROPS.includes("t('lines.extrudeBtn')"), 'props: karta twarzy z polem i „Wyciągnij”');
  assert.ok(PROPS.includes('btn-lines-delete') && PROPS.includes("t('lines.selTitle')"), 'props: karta zaznaczonych linii');
  assert.ok(PROPS.includes('from \'./lines.js\'') && PROPS.includes('extrudeFace'), 'props: wyciąganie z modułu lines.js');
  // i18n PL/EN — klucze istnieją i są przetłumaczone
  i18n.setLang('pl');
  const pl = ['tool.line', 'tool.lineTitle', 'tool.lineDesc', 'tool.lineHint', 'tool.lineStart', 'tool.lineHud', 'tool.pushpull', 'tool.pushpullTitle', 'tool.pushpullHint', 'tool.pushHud', 'lines.faceTitle', 'lines.area', 'lines.extrudeBtn', 'lines.extrudeHint', 'lines.undoExtrude', 'lines.undoAdd', 'lines.undoDelete', 'lines.extrudeName', 'lines.selTitle', 'lines.length', 'lines.deleteBtn'].map((k) => i18n.t(k));
  i18n.setLang('en');
  const en = ['tool.line', 'tool.lineTitle', 'tool.lineDesc', 'tool.lineHint', 'tool.lineStart', 'tool.lineHud', 'tool.pushpull', 'tool.pushpullTitle', 'tool.pushpullHint', 'tool.pushHud', 'lines.faceTitle', 'lines.area', 'lines.extrudeBtn', 'lines.extrudeHint', 'lines.undoExtrude', 'lines.undoAdd', 'lines.undoDelete', 'lines.extrudeName', 'lines.selTitle', 'lines.length', 'lines.deleteBtn'].map((k) => i18n.t(k));
  const keys = ['tool.line', 'tool.lineTitle', 'tool.lineDesc', 'tool.lineHint', 'tool.lineStart', 'tool.lineHud', 'tool.pushpull', 'tool.pushpullTitle', 'tool.pushpullHint', 'tool.pushHud', 'lines.faceTitle', 'lines.area', 'lines.extrudeBtn', 'lines.extrudeHint', 'lines.undoExtrude', 'lines.undoAdd', 'lines.undoDelete', 'lines.extrudeName', 'lines.selTitle', 'lines.length', 'lines.deleteBtn'];
  pl.forEach((v, i) => { assert.ok(v && v !== keys[i], 'PL klucz ' + keys[i]); assert.ok(en[i] && en[i] !== keys[i], 'EN klucz ' + keys[i]); });
  assert.equal(i18n.t('lines.faceTitle'), 'Face (plane)');
  assert.ok(i18n.checkI18nParity().ok, 'parytet i18n PL/EN');
  i18n.setLang('pl');
  assert.equal(i18n.t('lines.faceTitle'), 'Twarz (płaszczyzna)');
  assert.match(i18n.t('tool.lineHint'), /Linia/);
});

test('S427: linia pomocnicza startuje z ukośnej krawędzi płyty poly (snap + kierunek)', async () => {
  const guides = await import('../../public/js/guides.js');
  const poly = [[-500, -300], [500, -300], [300, 300], [-300, 300]];
  const snap = guides.snapPointToPolyEdge({ x: 435, y: -100, z: 9 }, poly, 9, 20);
  assert.ok(snap && Math.abs(snap.point.z - 9) < 1e-9, 'snap do obrysu poly na licu płyty');
  const dir = guides.normalizeDir({ x: -200, y: 600, z: 0 });
  assert.ok(Math.abs(guides.dot(snap.dir, dir)) > 0.999, 'kierunek ukośnej krawędzi');
  const dirs = guides.polyEdgeDirsAt(snap.point, poly, 9, { x: 0, y: 0, z: 1 }, 1);
  assert.ok(dirs.length && Math.abs(guides.dot(dirs[0], dir)) > 0.999, 'kierunki krawędzi poly w płaszczyźnie');
  assert.ok(INTER.includes('snapPointToPolyEdge') && INTER.includes('polyEdgeDirsAt'), 'interaction.js: prowadnica po ukośnej krawędzi poly');
});
