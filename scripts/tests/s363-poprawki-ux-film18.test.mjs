// S363: poprawki UX po filmie 18 (prowadnice) — tolerancja trafienia krawędzi przy Prowadnicy (G),
// chowanie HUD Ołówka po zmianie narzędzia, wymiary/orientacja płyty z prowadnic (rz=0) i równe wymiary.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as guides from '../../public/js/guides.js';
import { resetStore, resetStorage } from './helpers.mjs';
import { readInteractionSrc } from './interaction-src.mjs';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const INTERACTION = readInteractionSrc();
const GUIDES = read('public/js/guides.js');
const APP = readAppSrc();
const SCENE = read('public/js/scene.js');

if (typeof globalThis.window.addEventListener !== 'function') globalThis.window.addEventListener = () => {};
const mkAxis = (o, ax, id) => guides.createGuide({ id, type: 'axis', origin: o, axis: ax });

// Prowadnice 300×250 na ścianie (XY): x 100..400, y 50..300 — w dowolnej kolejności.
function wallGuides(order) {
  const list = [
    mkAxis({ x: 0, y: 50, z: 0 }, 'x', 'gx50'),
    mkAxis({ x: 0, y: 300, z: 0 }, 'x', 'gx300'),
    mkAxis({ x: 100, y: 0, z: 0 }, 'y', 'gy100'),
    mkAxis({ x: 400, y: 0, z: 0 }, 'y', 'gy400')
  ];
  const idx = order || [0, 1, 2, 3];
  return idx.map((i) => list[i]);
}

function panelEuler(rect, thickness) {
  const sp = guides.guideRectPanelSpec(rect, thickness);
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(
    new THREE.Vector3(sp.u.x, sp.u.y, sp.u.z),
    new THREE.Vector3(sp.v.x, sp.v.y, sp.v.z),
    new THREE.Vector3(sp.normal.x, sp.normal.y, sp.normal.z)
  ));
  const e = new THREE.Euler().setFromQuaternion(q, 'XYZ');
  return { sp, e, deg: { x: e.x * 180 / Math.PI, y: e.y * 180 / Math.PI, z: e.z * 180 / Math.PI } };
}

test('S363: Prowadnica (G) — tolerancja trafienia tuż obok krawędzi płyty (raycast w tło łapie płytę)', async () => {
  assert.ok(GUIDES.includes('export function snapPointToBoxEdge'), 'czysta funkcja snapu startu do krawędzi');
  assert.ok(INTERACTION.includes('snapPointToBoxEdge'), 'interaction importuje snapPointToBoxEdge');
  assert.ok(INTERACTION.includes('export function pickPanelNearRay'), 'pomocnik zapasu trafienia');
  const m = INTERACTION.match(/const GUIDE_HIT_TOL_PX = (\d+)/);
  assert.ok(m, 'stała tolerancji w px');
  const tolPx = Number(m[1]);
  assert.ok(tolPx >= 6 && tolPx <= 8, 'tolerancja 6-8 px (jest ' + tolPx + ')');
  // najpierw dokładny raycast, potem zapas px→mm dopiero gdy brak trafienia
  const iExact = INTERACTION.indexOf('const h = hits.find((x) => isEffectivelyVisible(x.object) && x.face) || null;');
  const iNear = INTERACTION.indexOf('const near = pickPanelNearRay(raycaster.ray, tolWorld);');
  assert.ok(iExact > 0 && iNear > iExact, 'dokładny hit sprawdzany przed zapasem');
  assert.match(INTERACTION, /GUIDE_HIT_TOL_PX/, 'zapas liczony z px');
  assert.match(INTERACTION, /worldPerPixel\(cam, refOk \? ref : cam\.position\) \* GUIDE_HIT_TOL_PX/, 'tolerancja px→mm przez worldPerPixel');

  // zachowanie: promień 2 mm obok krawędzi płyty 300×250×18 łapie płytę w zasięgu 5 mm, a poza zasięgiem 1 mm nie
  const scene = await import('../../public/js/scene.js');
  const interaction = await import('../../public/js/interaction.js');
  const geo = new THREE.BoxGeometry(300, 250, 18);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial());
  mesh.userData.elId = null;
  mesh.position.set(250, 175, 0); // x 100..400, y 50..300
  mesh.updateMatrixWorld(true);
  scene.panelMeshes.push(mesh);
  try {
    const ray = new THREE.Ray(new THREE.Vector3(98, 175, 500), new THREE.Vector3(0, 0, -1)); // 2 mm przed lewą krawędzią (x=100)
    const near = interaction.pickPanelNearRay(ray, 5);
    assert.ok(near, 'klik 2 mm obok krawędzi trafia w płytę');
    assert.equal(near.object, mesh);
    assert.ok(Math.abs(near.point.x - 100) < 1e-6 && Math.abs(near.point.y - 175) < 1e-6, 'punkt na krawędzi płyty');
    assert.ok(Math.abs(Math.abs(near.normal.z) - 1) < 1e-6, 'normalna ściany płyty');
    assert.equal(interaction.pickPanelNearRay(ray, 1), null, 'poza tolerancją 1 mm → brak trafienia (tryb osi)');
    const far = new THREE.Ray(new THREE.Vector3(50, 175, 500), new THREE.Vector3(0, 0, -1));
    assert.equal(interaction.pickPanelNearRay(far, 7), null, '50 mm od krawędzi → brak trafienia');
    // ukryta płyta nie łapie
    mesh.visible = false;
    assert.equal(interaction.pickPanelNearRay(ray, 7), null, 'ukryta płyta nie łapie');
    mesh.visible = true;
  } finally {
    const i = scene.panelMeshes.indexOf(mesh);
    if (i >= 0) scene.panelMeshes.splice(i, 1);
  }
});

test('S363: zaokrąglanie prowadnic — start tuż obok krawędzi (99,4 mm) snapuje do równej krawędzi (100 mm)', () => {
  // lokalnie: płyta 300×250 (pół 150×125×9), klik 0,6 mm od lewej krawędzi i 0,4 mm od dołu
  const half = { x: 150, y: 125, z: 9 };
  const snapped = guides.snapPointToBoxEdge({ x: -149.4, y: -124.6, z: 9 }, half, 2);
  assert.ok(snapped);
  assert.deepEqual(snapped.point, { x: -150, y: -125, z: 9 }, 'dokładnie narożnik/krawędź');
  assert.equal(guides.snapPointToBoxEdge({ x: -140, y: -110, z: 9 }, half, 2), null, 'środek ściany bez snapu do krawędzi');

  // świat: płyta 300×250 centered (250,175,0) (x 100..400, y 50..300) — klik 100,6 / 50,4 → lokalnie (-149,4; -124,6) → (100,50)
  const pos = new THREE.Vector3(250, 175, 0);
  const local = new THREE.Vector3(100.6, 50.4, 0).sub(pos);
  const s = guides.snapPointToBoxEdge({ x: local.x, y: local.y, z: 0 }, { x: 150, y: 125, z: 9 }, 2);
  assert.ok(s);
  assert.deepEqual(s.point, { x: -150, y: -125, z: 0 });
  const world = new THREE.Vector3(s.point.x, s.point.y, s.point.z).add(pos);
  assert.equal(world.x, 100);
  assert.equal(world.y, 50);

  // cztery prowadnice z osiowo równych wartości dają dokładnie 300×250 (bez 301×251)
  const rect = guides.detectGuideRectangle(wallGuides([2, 0, 3, 1]));
  assert.ok(rect);
  assert.equal(rect.width, 300);
  assert.equal(rect.height, 250);
  assert.equal(rect.area, 75000);
  const keys = rect.corners.map((c) => [c.x, c.y, c.z].join(',')).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  assert.deepEqual(keys, ['100,50,0', '100,300,0', '400,50,0', '400,300,0']);
  // Metr: przecięcia/punkty na prowadnicach dokładne (ΔY = 250, nie 251/−1)
  const p1 = guides.snapGuidesOnPlane({ x: 99.6, y: 50.4, z: 0 }, wallGuides(), 10, { normal: { x: 0, y: 0, z: 1 }, constant: 0 }, { planeTol: 50 });
  const p2 = guides.snapGuidesOnPlane({ x: 400.4, y: 300.2, z: 0 }, wallGuides(), 10, { normal: { x: 0, y: 0, z: 1 }, constant: 0 }, { planeTol: 50 });
  assert.ok(p1 && p2);
  assert.deepEqual(p1.point, { x: 100, y: 50, z: 0 });
  assert.deepEqual(p2.point, { x: 400, y: 300, z: 0 });
  assert.equal(p2.point.y - p1.point.y, 250, 'ΔY dokładnie 250 mm');
  assert.equal(p2.point.x - p1.point.x, 300, 'ΔX dokładnie 300 mm');
});

test('S363: „Płyta z prowadnic” — orientacja kanoniczna: w=300 poziom, h=250 pion, rz=0 (niezależnie od kolejności prowadnic)', async () => {
  const orders = [[0, 1, 2, 3], [2, 0, 3, 1], [3, 2, 1, 0], [1, 3, 0, 2]];
  for (const order of orders) {
    const rect = guides.detectGuideRectangle(wallGuides(order));
    assert.ok(rect, 'prostokąt wykryty');
    assert.equal(rect.width, 300, 'szerokość pozioma 300 (kolejność ' + order + ')');
    assert.equal(rect.height, 250, 'wysokość pionowa 250 (kolejność ' + order + ')');
    assert.deepEqual(rect.u, { x: 1, y: 0, z: 0 }, 'oś szerokości +X');
    assert.deepEqual(rect.v, { x: 0, y: 1, z: 0 }, 'oś wysokości +Y');
    assert.deepEqual(rect.normal, { x: 0, y: 0, z: 1 });
    const { sp, deg } = panelEuler(rect, 18);
    assert.equal(sp.width, 300);
    assert.equal(sp.height, 250);
    assert.ok(Math.abs(deg.x) < 1e-6 && Math.abs(deg.y) < 1e-6 && Math.abs(deg.z) < 1e-6, 'rz=0 (i rx=ry=0) dla osiowo wyrównanych prowadnic');
  }

  // oś Z poziomej płyty: szerokość wzdłuż X, poprawny obrót (prawoskrętny układ)
  const floor = [
    mkAxis({ x: 0, y: 0, z: 0 }, 'x', 'fx0'), mkAxis({ x: 0, y: 0, z: 300 }, 'x', 'fx1'),
    mkAxis({ x: 0, y: 0, z: 0 }, 'z', 'fz0'), mkAxis({ x: 600, y: 0, z: 0 }, 'z', 'fz1')
  ];
  for (const order of [[0, 1, 2, 3], [2, 0, 3, 1], [1, 2, 0, 3]]) {
    const r = guides.detectGuideRectangle(order.map((i) => floor[i]));
    assert.ok(r);
    assert.equal(r.width, 600, 'pozioma płyta: szerokość wzdłuż X');
    assert.equal(r.height, 300);
    const { sp } = panelEuler(r, 18);
    assert.deepEqual(sp.position, { x: 300, y: 9, z: 150 }, 'grubość w górę (+Y)');
  }

  // obrócony prostokąt (45°) w XZ — nadal poprawnie obrócona płyta (prawoskrętna baza, bez zamiany osi)
  const d1 = guides.normalizeDir({ x: 1, y: 0, z: 1 }), d2 = guides.normalizeDir({ x: 1, y: 0, z: -1 });
  const p0 = { x: 0, y: 0, z: 0 };
  const p1 = guides.add(p0, guides.scale(d1, 400));
  const p3 = guides.add(p0, guides.scale(d2, 200));
  const p2 = guides.add(p1, guides.scale(d2, 200));
  const rot = [
    guides.createGuide({ a: p0, b: p1 }), guides.createGuide({ a: p3, b: p2 }),
    guides.createGuide({ a: p0, b: p3 }), guides.createGuide({ a: p1, b: p2 })
  ];
  const r3 = guides.detectGuideRectangle(rot);
  assert.ok(r3);
  assert.ok(Math.abs(r3.width - 400) < 0.5 && Math.abs(r3.height - 200) < 0.5, 'obrócony 400×200');
  const n = guides.cross(r3.u, r3.v);
  assert.ok(Math.abs(n.x - r3.normal.x) < 1e-6 && Math.abs(n.y - r3.normal.y) < 1e-6 && Math.abs(n.z - r3.normal.z) < 1e-6, 'u × v = normalna (prawoskrętna baza)');

  // interaction.createPanelFromGuides (dryRun) — wymiary i opcje płyty
  if (typeof globalThis.window.addEventListener !== 'function') globalThis.window.addEventListener = () => {};
  const inter = await import('../../public/js/interaction.js');
  const interactionFile = readInteractionSrc();
  const imp = interactionFile.split('\n').find((l) => l.includes("from './guides.js'")) || '';
  assert.ok(imp.includes('snapPointToBoxEdge'), 'import snapPointToBoxEdge');
  resetStore(store); resetStorage(); i18n.setLang('pl');
  store.state.guides = wallGuides([2, 0, 3, 1]);
  const dry = inter.createPanelFromGuides({ dryRun: true, thickness: 18 });
  assert.equal(dry.ok, true);
  assert.equal(dry.width, 300, 'toast: 300 × 250, nie 250 × 300');
  assert.equal(dry.height, 250);
  assert.equal(dry.rect.width, 300);
  assert.equal(dry.rect.height, 250);
});

test('S363: HUD Ołówka znika po zmianie narzędzia (hidePencilHud + setToolUI)', async () => {
  assert.ok(INTERACTION.includes('export function hidePencilHud'), 'interaction eksportuje hidePencilHud');
  assert.match(APP, /setToolUI = \(t\) => \{[\s\S]{0,900}if \(t !== 'pencil'\) \{[^\n]*hidePencilHud/, 'setToolUI chowa HUD Ołówka dla narzędzi innych niż Ołówek');
  assert.match(APP, /setToolUI = \(t\) => \{[\s\S]{0,900}t === 'pencil' && interaction\.showPencilHudIdle/, 'tryb Ołówka nadal pokazuje HUD');
  assert.ok(INTERACTION.includes('export function cancelPencil'), 'cancelPencil dostępny dla app.js');

  if (typeof globalThis.window.addEventListener !== 'function') globalThis.window.addEventListener = () => {};
  const inter = await import('../../public/js/interaction.js');
  // podsłuch elementów DOM tworzonych przez HUD Ołówka (minimalny DOM z helpers.mjs)
  const created = [];
  const origCreate = globalThis.document.createElement;
  globalThis.document.createElement = (tag) => {
    const el = origCreate(tag);
    if (el) created.push(el);
    return el;
  };
  try {
    resetStore(store); resetStorage(); i18n.setLang('pl');
    store.setTool('pencil');
    inter.showPencilHudIdle();
    const hud = created.find((e) => e && e.id === 'pencil-hud');
    assert.ok(hud, 'HUD Ołówka utworzony');
    assert.equal(hud.style.display, 'block', 'HUD widoczny przy Ołówku');
    // zmiana narzędzia na Metr: app.js woła cancelPencil + hidePencilHud
    store.setTool('measure');
    assert.equal(inter.hidePencilHud(), true, 'HUD znaleziony i schowany');
    assert.equal(hud.style.display, 'none', 'HUD Ołówka schowany po przełączeniu na Metr');
    // w trybie Metra showPencilHudIdle nie pokazuje HUD Ołówka
    inter.showPencilHudIdle();
    assert.equal(hud.style.display, 'none', 'HUD pozostaje schowany poza Ołówkiem');
  } finally {
    globalThis.document.createElement = origCreate;
  }
});

test('S363: źródła, i18n PL/EN parytet i limity rozmiaru plików', () => {
  assert.ok(GUIDES.includes('function canonicalRectAxes') && GUIDES.includes('canonicalRectAxes(best.u, v, normal)'), 'kanoniczne osie prostokąta z prowadnic');
  assert.ok(GUIDES.includes("widthAlongU: horizontal ? best.kind === 'u' : best.kind !== 'u'"), 'zamiana szerokość/wysokość razem z osiami');
  assert.match(INTERACTION, /let best = null;[\s\S]{0,2200}localRay\.intersectBox\(exp, p\)/, 'ray do lokalnego pudełka siatki');
  assert.match(INTERACTION, /const snapped = snapPointToBoxEdge\(toPlainV\(local\), \{ x: w \/ 2, y: hh \/ 2, z: d \/ 2 \}/, 'start Prowadnicy snapuje do krawędzi płyty');
  assert.ok(!GUIDES.includes('width: round(best.width, 1), height: round(best.height, 1),'), 'stare wymiary bez kanonizacji usunięte');
  assert.equal(i18n.checkI18nParity().ok, true, 'parytet PL/EN zachowany (bez nowych kluczy)');
  const appLines = APP.split('\n').length;
  const sceneLines = SCENE.split('\n').length;
  assert.ok(appLines < 5400, 'app.js < 5400 (jest ' + appLines + ')');
  assert.ok(sceneLines < 5450, 'scene.js < 5450 (jest ' + sceneLines + ')');
});
