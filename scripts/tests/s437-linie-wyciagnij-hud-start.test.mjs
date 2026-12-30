import { readAppSrc } from './app-src.mjs';
import { readInteractionSrc } from './interaction-src.mjs';
// S437: ponowne dodanie prowadnicy z tym samym offsetem (spójna strona), wpis grubości Wyciągnij + podgląd bryły,
// pełna bryła podglądu trójkąta (runtime: scena + meshe + raycast), HUD domykania pętli i długości zaznaczonej linii, deferred start.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as linesMod from '../../public/js/lines.js';
import * as guides from '../../public/js/guides.js';
import * as linesScene from '../../public/js/lines-scene.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const INTER = readInteractionSrc();
const APP = readAppSrc();
const SCENE_SRC = read('public/js/scene.js');
const interaction = await import('../../public/js/interaction.js');

function fresh() {
  resetStore(store);
  i18n.setLang('pl');
  store.setSelectedSegment(null);
  store.setSelectedLineIds([]);
  store.setSelectedFaceId(null);
  store.setSelectedGuideIds([]);
  store.state.lines = [];
  store.state.faces = [];
  store.state.guides = [];
  linesScene.resetLinesScene();
}

test('S437: strona offsetu prowadnicy przy wpisaniu odległości zgodna z istniejącymi równoległymi (re-add po Delete)', () => {
  const edgeDir = { x: 1, y: 0, z: 0 };
  const normal = { x: 0, y: 1, z: 0 };
  const start = { x: 0, y: 0, z: 0 };
  const def = guides.defaultOffsetDir(edgeDir, normal);
  assert.deepEqual(def, { x: 0, y: 0, z: 1 }, 'domyślny offset w stronę +Z');
  assert.deepEqual(guides.preferredOffsetDir(edgeDir, normal, start, []), def, 'brak prowadnic → domyślny');
  // istniejąca równoległa prowadnica po stronie −Z (jak przy pierwszym rysowaniu myszą w górę ekranu)
  const existing = [{ id: 'g1', type: 'offset', origin: { x: 0, y: 0, z: -300 }, dir: { x: 1, y: 0, z: 0 }, offset: 300 }];
  const pref = guides.preferredOffsetDir(edgeDir, normal, start, existing);
  assert.deepEqual(pref, { x: 0, y: 0, z: -1 }, 'offset wraca na stronę istniejącej prowadnicy (−Z)');
  const off = guides.offsetGuideFromDrag({ start, edgeDir, planeNormal: normal, target: start, offset: 100, preferDir: pref });
  assert.ok(off, 'offset utworzony');
  assert.equal(off.offset, 100, 'odległość wpisana');
  assert.ok(Math.abs(off.origin.z + 100) < 0.05, 'nowa prowadnica po stronie −Z (z=−100): ' + off.origin.z);
  // prowadnica nierównoległa nie wpływa na wybór strony
  const other = [{ id: 'g2', type: 'axis', origin: { x: 0, y: 0, z: -300 }, dir: { x: 0, y: 0, z: 1 }, axis: 'z' }];
  assert.deepEqual(guides.preferredOffsetDir(edgeDir, normal, start, other), def, 'nierównoległa ignorowana');
  // prowadnica w innej płaszczyźnie nie wpływa
  const far = [{ id: 'g3', type: 'offset', origin: { x: 0, y: 500, z: -300 }, dir: { x: 1, y: 0, z: 0 }, offset: 300 }];
  assert.deepEqual(guides.preferredOffsetDir(edgeDir, normal, start, far), def, 'inna płaszczyzna ignorowana');
  // interaction korzysta z preferencji przy wpisanym offsecie bez ruchu myszy
  assert.ok(INTER.includes('preferredOffsetDir(edgeDir, toPlainV(s.normal), toPlainV(s.start), guidesOf(store.state))'), 'interaction: preferOffsetDir w podglądzie prowadnicy');
  assert.ok(INTER.includes('preferDir: preferDir || undefined'), 'interaction: preferDir przekazany do offsetGuideFromDrag');
});

test('S437: Wyciągnij — wpis grubości (37) nie przełącza trybu/narzędzia i pokazuje podgląd; snap do siatki', () => {
  fresh();
  // '3' nie może przełączyć trybu (Digit3 = Mebel) ani zrzucić narzędzia na Przesuń — klawisze Wyciągnij są przechwytywane
  const iPush = INTER.indexOf("if (store.tool === 'pushpull') {");
  const iNext = INTER.indexOf('// Delete/Backspace', iPush);
  const block = INTER.slice(iPush, iNext);
  assert.ok(block.includes('const swallowKey = () =>') && block.includes('e.stopImmediatePropagation()'), 'blokada propagacji klawiszy 0-9/-/Backspace/Enter');
  assert.ok(block.includes("if (/^[0-9]$/.test(e.key)) { swallowKey();"), 'cyfry przechwycone w Wyciągnij');
  assert.ok(block.includes('swallowKey();') && block.includes('commitPushPull(fid,'), 'Enter zatwierdza wpisaną grubość');
  assert.ok(INTER.includes('function pushPullTypedValue(st)'), 'wspólna wartość wpisana/domyślna');
  assert.ok(INTER.includes('if (face) setPushPreview(face, val); else disposePushPreview();'), 'podgląd bryły z wpisaną grubością na hover');
  assert.ok(INTER.includes('if (face && st.previewKey !== key) setPushPreview(face, val);'), 'podgląd nie przebudowuje się co ruch myszy');
  // snap grubości do siatki przy przeciąganiu (wpis z klawiatury bez snapu)
  assert.equal(linesMod.snapThicknessToGrid(37, 10), 40, '37 → 40 (siatka 10 mm)');
  assert.equal(linesMod.snapThicknessToGrid(-37, 10), -40, '−37 → −40');
  assert.equal(linesMod.snapThicknessToGrid(37, 0), 37, 'bez siatki zostaje 37');
  assert.ok(INTER.includes('linesMod.snapThicknessToGrid(along, store.gridSize)'), 'przeciąganie: snap do store.gridSize');
  assert.ok(INTER.includes("commitPushPull(fid, (st.typed !== ''"), 'Enter używa wpisanej wartości bez snapu');
});

test('S437: podgląd bryły trójkąta — runtime scena/meshe: pełna bryła (góra, dół, 3 ściany) i raycast', () => {
  fresh();
  const TRI = [{ x: 0, y: 0, z: 0 }, { x: 800, y: 0, z: 0 }, { x: 0, y: 0, z: 600 }];
  const wrap = interaction.__pushPreviewForTests({ id: 'fc-tri', pts: TRI }, 37);
  assert.ok(wrap && wrap.userData.isPushPreview, 'podgląd zbudowany (flaga isPushPreview)');
  const sc = new THREE.Scene();
  sc.add(wrap);
  assert.equal(sc.children.length, 1, 'grupa podglądu w scenie');
  const mesh = wrap.children.find((c) => c.isMesh);
  const edges = wrap.children.find((c) => c.isLineSegments);
  assert.ok(mesh && mesh.material && mesh.material.isMeshStandardMaterial, 'siatka z materiałem świetlnym');
  assert.ok(edges && edges.geometry, 'krawędzie podglądu');
  const geo = mesh.geometry;
  const pos = geo.attributes.position;
  assert.equal(pos.count, 24, 'trójkąt: 2 podstawy (6 wierzchołków) + 3 ściany (18) = 24');
  geo.computeBoundingBox();
  assert.ok(Math.abs(geo.boundingBox.min.y) < 0.05 && Math.abs(geo.boundingBox.max.y - 37) < 0.05, 'bryła y 0..37');
  // normalne trójkątów: góra (+Y), dół (−Y), 3 ściany boczne poziome
  const nor = geo.attributes.normal;
  let up = 0, down = 0, horiz = 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i + 2 < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i); b.fromBufferAttribute(pos, i + 1); c.fromBufferAttribute(pos, i + 2);
    const fn = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    const vn = new THREE.Vector3().fromBufferAttribute(nor, i);
    assert.ok(vn.length() > 0.9 && fn.dot(vn) > 0.9, 'normalna wierzchołka zgodna z trójkątem');
    if (fn.y > 0.9) up++; else if (fn.y < -0.9) down++; else horiz++;
  }
  assert.ok(up >= 1 && down >= 1, 'górna i dolna podstawa');
  assert.ok(horiz >= 6, '3 ściany boczne (6 trójkątów): ' + horiz);
  // raycast: z góry w górną podstawę, z dołu w dolną, z boku w ściany
  sc.updateMatrixWorld(true);
  const rc = new THREE.Raycaster();
  rc.set(new THREE.Vector3(100, 300, 100), new THREE.Vector3(0, -1, 0));
  let hits = rc.intersectObject(mesh, false);
  assert.ok(hits.length && Math.abs(hits[0].point.y - 37) < 0.05, 'promień z góry trafia w górną podstawę (y=37)');
  rc.set(new THREE.Vector3(100, -300, 100), new THREE.Vector3(0, 1, 0));
  hits = rc.intersectObject(mesh, false);
  assert.ok(hits.length && Math.abs(hits[0].point.y) < 0.05, 'promień z dołu trafia w dolną podstawę (y=0)');
  rc.set(new THREE.Vector3(-200, 10, 100), new THREE.Vector3(1, 0, 0));
  hits = rc.intersectObject(mesh, false);
  assert.ok(hits.length && Math.abs(hits[0].point.x) < 0.05, 'ściana x=0 trafiona z boku');
  rc.set(new THREE.Vector3(1200, 10, 100), new THREE.Vector3(-1, 0, 0));
  hits = rc.intersectObject(mesh, false);
  assert.ok(hits.length && Math.abs(hits[0].point.x - 800 * (1 - 100 / 600)) < 0.5, 'ukośna ściana trafiona z boku');
  assert.equal(interaction.__pushPreviewForTests({ id: 'x', pts: TRI }, 0), null, 'grubość 0 → brak bryły');
  assert.ok(INTER.includes('linesMod.facePrismGeometry(face.pts, t)'), 'podgląd buduje pełną bryłę z facePrismGeometry');
  const prevSrc = INTER.slice(INTER.indexOf('function buildPushPreview'), INTER.indexOf('export function __pushPreviewForTests'));
  assert.ok(prevSrc && !prevSrc.includes('new THREE.ExtrudeGeometry'), 'podgląd Wyciągnij bez ExtrudeGeometry');
});

test('S437: HUD Linii — jawne domykanie pętli, długość po segmencie i zaznaczonej linii', () => {
  assert.ok(INTER.includes("const closeTxt = ((lineChain.count || 0) >= 2) ? (' · ' + i18nText('tool.lineClose')) : '';"), 'HUD pokazuje „domknij pętlę → twarz” od 2. krawędzi');
  assert.ok(INTER.includes('showTypedHint(lineHudText(Math.round(a.distanceTo(b))));'), 'po dodaniu odcinka HUD pokazuje jego długość (nie 0 mm)');
  assert.ok(INTER.includes('function showLineSelectionHud()') && INTER.includes("i18nText('lines.selTitle') + ': ' + fmtMm(m.total)"), 'HUD zaznaczonej linii z długością');
  assert.ok(INTER.includes('showLineSelectionHud();'), 'wywołanie HUD po zaznaczeniu linii');
  assert.ok(INTER.includes("guideSelectedHudMain.textContent = i18nText('guide.selected.hud') + (g ? (' · ' + fmtMm(guideMeasure(g))) : '')"), 'HUD zaznaczonej prowadnicy z długością');
  assert.ok(INTER.includes('selectedMeasurements(store.state, [], cur)'), 'HUD wielu zaznaczonych prowadnic');
  i18n.setLang('pl');
  assert.match(i18n.t('tool.lineClose'), /domknij pętlę.*twarz/);
  i18n.setLang('en');
  assert.match(i18n.t('tool.lineClose'), /close loop.*face/);
  i18n.setLang('pl');
});

test('S437/S621: start - modele/dekoracje/zawiasy lazy (bez preloadu na starcie), zbiorcza odbudowa sceny po GLB', () => {
  assert.ok(APP.includes('function afterSplash(task)'), 'afterSplash w app.js');
  assert.ok(!APP.includes('afterSplash(() => scene.loadModels(decorations.modelFilenames(false)))'), 'S621: brak preloadu 54 GLB na starcie');
  assert.ok(!APP.includes('afterSplash(renderDecorations);'), 'S621: karty dekoracji dopiero przy otwarciu okna');
  assert.ok(!APP.includes('preloadHingeModels().then'), 'S621: brak preloadu zawiasów na starcie');
  assert.ok(APP.includes("if (renderModelsUrl) { scene.setRenderModels(true); scene.loadModels(decorations.modelFilenames(true)); }"), 'render=1 ładuje modele od razu');
  assert.ok(SCENE_SRC.includes('if (!modelCache.has(modelFile) && !modelLoading.has(modelFile)) loadModels([modelFile]);'), 'S621/S646: modele dekoracji ładowane na żądanie w buildScene (jeden wariant)');
  assert.ok(SCENE_SRC.includes('function scheduleModelsRefresh()') && SCENE_SRC.includes('scheduleModelsRefresh();'), 'scene: zbiorcza odbudowa po modelach');
  assert.ok(!SCENE_SRC.includes('modelLoading.delete(filename);\n      buildScene();'), 'scene: brak synchronicznej odbudowy per model');
});
