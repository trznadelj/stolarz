// S318: Mieszkanie w bloku — drzwi nie otwieraly sie (klik w Prezentacji nic nie robil,
// a skrzydla w Pokoju stawaly na 1 stopniu). Przyczyny:
//  1) doorSwingObstacles rozszerzal bryle sciany dzialowej o pol grubosci takze WZDLUZ sciany —
//     koniec sciany wchodzil 60 mm w otwor drzwi i blokowal skrzydlo od 1 stopnia,
//  2) skrzydlo mialo szerokosc otworu (800 mm w otworze 800 mm) — nawet z poprawna bryla sciany
//     skrzydlo zahaczalo o oscieznice; teraz 780 mm (2x10 mm luzu),
//  3) w Prezentacji klik w drzwi pomieszczenia (element) nie robil nic — teraz otwiera/zamyka.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as cabinet from '../../public/js/cabinet.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as decorations from '../../public/js/decorations.js';
import * as i18n from '../../public/js/i18n.js';
import { applianceGroup } from '../../public/js/appliances.js';
import { drawerDims } from '../../public/js/drawer-systems.js';
import { elementGroups } from './stubs/scene-stub.mjs';
import {
  ROOM_PRESETS, ROOM_FURNISH, ROOM_OPENINGS, ROOM_KITCHEN_RUN,
  PARTER_DOORS, PARTER_OPENINGS, PARTER_STAIRS, PARTER_LABELS, parterWallSegments,
  MIESZKANIE, MIESZKANIE_DOORS, MIESZKANIE_OPENINGS, MIESZKANIE_LABELS, MIESZKANIE_FURNISH, mieszkanieWallSegments
} from '../../public/js/rooms-data.js';
import { doorSwingLimit, doorSwingObstacles } from '../../public/js/door-swing.js';
import { readInteractionSrc } from './interaction-src.mjs';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');

const metaMap = new Map(); // elId -> wymiary dekoracji (dla modeli GLB: width/height/depth z katalogu)
const SOLID = ['panel', 'door', 'drawer', 'frame'];

// Wysokość sufitu w punkcie x (skos) — kopia z app.js (potrzebna dla dekoracji wiszących).
function ceilingYAt(x) {
  const room = store.room || {};
  const w = room.width || 0;
  const hh = room.height || 2500;
  const slopeDrop = Math.min(store.slope || 0, hh - 200);
  if (slopeDrop <= 0 || w <= 0) return hh;
  const slopeAngle = Math.max(5, Math.min(85, store.slopeAngle || 40)) * Math.PI / 180;
  const slopeRun = slopeDrop / Math.tan(slopeAngle);
  if (slopeRun >= w) return hh - (slopeDrop * (x + w / 2)) / w;
  if (x <= w / 2 - slopeRun) return hh;
  return hh - (slopeDrop * (x - (w / 2 - slopeRun))) / slopeRun;
}

// placeFurniture z app.js: generuje mebel z szablonu, obraca -ry i przesuwa do (x, z).
function placeFurniture(kind, x, z, ry, material, y, overrides) {
  const tpl = templates.getTemplate(kind);
  if (!tpl) return;
  const params = Object.assign({}, tpl.defaults, overrides || {});
  if (material) params.materialId = material;
  const els = templates.generateFor(kind, params);
  const gid = store.newId('g');
  const rad = (ry * Math.PI) / 180;
  const cos = Math.cos(rad), sin = Math.sin(rad);
  const yRot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -rad);
  els.forEach((e) => {
    e.groupId = gid;
    const cx = e.transform.x, cz = e.transform.z;
    e.transform.x = cx * cos - cz * sin + x;
    e.transform.z = cx * sin + cz * cos + z;
    if (y) e.transform.y += y;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(e.transform.rx || 0, e.transform.ry || 0, e.transform.rz || 0, 'XYZ'));
    q.premultiply(yRot);
    const ne = new THREE.Euler().setFromQuaternion(q, 'XYZ');
    e.transform.rx = ne.x; e.transform.ry = ne.y; e.transform.rz = ne.z;
  });
  store.state.elements = store.state.elements.concat(els);
  store.state.groups.push({ id: gid, name: tpl.label(), memberIds: els.map((e) => e.id), assembly: { kind, params, origin: { x, y: y || 0, z }, rotation: ry || 0 } });
}

// decorationElement z app.js (proceduralne AGD + modele GLB).
function decorationElement(dec, x, z, ry, y) {
  if (dec.proc) {
    const pel = {
      id: store.newId(), type: 'appliance', appliance: dec.proc, name: i18n.t(dec.labelKey),
      materialId: dec.materialId || store.state.materials[0].id, width: dec.width || 600, height: dec.height || 200, depth: dec.depth || 500, grain: 0,
      transform: { x, y: dec.hanging ? ceilingYAt(x) : (y || 0), z, rx: 0, ry: ((ry || 0) * Math.PI) / 180, rz: 0 }
    };
    if (dec.art) pel.art = dec.art;
    if (dec.color) pel.color = dec.color;
    if (dec.faucetType) { pel.faucetType = dec.faucetType; pel.faucetMount = dec.faucetMount || 'deck'; if (dec.faucetColor) pel.faucetColor = dec.faucetColor; }
    if (dec.grilleType) pel.grilleType = dec.grilleType;
    if (dec.frame) pel.frame = dec.frame;
    if (dec.matte !== undefined) pel.matte = dec.matte;
    if (dec.wallGap != null) pel.wallGap = dec.wallGap;
    metaMap.set(pel.id, { w: pel.width, h: pel.height, d: pel.depth, dec });
    return pel;
  }
  const el = {
    id: store.newId(), type: 'model', model: dec.model, name: i18n.t(dec.labelKey),
    materialId: store.state.materials[0].id, width: dec.width || 200, height: dec.height || 200, depth: 200, grain: 0, flat: !!dec.flat, hanging: !!dec.hanging,
    rot: dec.rot ? { rx: (dec.rot.rx || 0) * Math.PI / 180, ry: (dec.rot.ry || 0) * Math.PI / 180, rz: (dec.rot.rz || 0) * Math.PI / 180 } : null,
    transform: { x, y: dec.hanging ? ceilingYAt(x) : (y || 0), z, rx: 0, ry: ((ry || 0) * Math.PI) / 180, rz: 0 }
  };
  metaMap.set(el.id, { w: dec.width || 200, h: dec.height || 200, d: dec.depth || 200, dec });
  return el;
}

function placeDecoration(decId, x, z, ry, y, over) {
  const dec = decorations.decorationById(decId);
  if (!dec) return;
  const el = decorationElement(dec, x, z, ry, y);
  if (over) {
    if (over.w) el.width = over.w;
    if (over.h) el.height = over.h;
    if (over.d) el.depth = over.d;
    ['art', 'frame', 'matte', 'color', 'image', 'imageAspect', 'lightOn', 'open', 'curtainOpen', 'sinkType', 'sinkColor', 'sinkDrainSide', 'faucetType', 'faucetColor', 'faucetMount', 'catWalk', 'catWalkArea'].forEach((k) => { if (over[k] !== undefined) el[k] = over[k]; });
  }
  store.state.elements.push(el);
}

function furnishRoom(name) {
  const furn = ROOM_FURNISH[name];
  if (!furn) return;
  store.state.elements = [];
  store.state.groups = [];
  store.state.hardware = [];
  store.clearOpenings();
  store.clearPlanWalls();
  store.setPlanStairs([]);
  store.setPlanLabels([{ x: 0, z: 0, name }]);
  kitchen.setKitchenRun(ROOM_KITCHEN_RUN[name] ? JSON.parse(JSON.stringify(ROOM_KITCHEN_RUN[name])) : null);
  (ROOM_OPENINGS[name] || []).forEach((o) => store.addOpening(o.type, o.wall, o.pos, o.w, o));
  furn.forEach((f) => {
    if (f.kitchenRun) kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
    else if (f.dec) placeDecoration(f.dec, f.x, f.z, f.ry || 0, f.y || 0, f);
    else if (f.cabinet) cabinet.placeCabinetConfig(f.cabinet, { x: f.x, z: f.z, y: f.y || 0, ry: f.ry || 0, material: f.material, openDoors: f.openDoors });
    else placeFurniture(f.kind, f.x, f.z, f.ry || 0, f.material, f.y, f.overrides);
  });
}

function addRoomDoors(list) {
  list.forEach((d) => {
    const door = store.newDoor({
      name: d.mat === 'm-glass4' ? 'Drzwi tarasowe' : 'Drzwi', width: d.w, height: 2050, thickness: d.th || 40,
      hingeCount: 0, materialId: d.mat || 'm-white18', grain: 0, edgeBanding: { top: true, bottom: true, left: true, right: true }
    });
    door.transform = { x: d.x, y: 1025, z: d.z, rx: 0, ry: d.ry || 0, rz: 0 };
    store.state.elements.push(door);
  });
}

function fresh() {
  resetStore(store);
  metaMap.clear();
  elementGroups.clear();
  i18n.setLang('pl');
  store.setShowRoom(true);
  store.state.elements = [];
  store.state.groups = [];
  store.state.hardware = [];
}

function loadPreset(p) {
  fresh();
  store.setRoom({ width: p.w, height: p.h, depth: p.d });
  store.setSlope(p.slope || 0);
  store.setSlopeAngle(p.slopeAngle || 40);
  furnishRoom(p.name);
}

function loadParter() {
  fresh();
  store.clearOpenings();
  PARTER_OPENINGS.forEach((o) => store.addOpening(o.type, o.wall, o.pos, o.w));
  store.setRoom({ width: 11450, height: 2700, depth: 8950 });
  store.clearPlanWalls();
  parterWallSegments().forEach((w) => store.addPlanWall(Object.assign({ t: 120, h: 0 }, w)));
  store.setPlanStairs(PARTER_STAIRS);
  store.setPlanLabels(PARTER_LABELS);
  addRoomDoors(PARTER_DOORS);
}

function loadMieszkanie() {
  fresh();
  store.clearOpenings();
  MIESZKANIE_OPENINGS.forEach((o) => store.addOpening(o.type, o.wall, o.pos, o.w));
  store.setRoom({ width: MIESZKANIE.w, height: MIESZKANIE.h, depth: MIESZKANIE.d });
  store.clearPlanWalls();
  mieszkanieWallSegments().forEach((w) => store.addPlanWall(Object.assign({ t: 120, h: 0 }, w)));
  store.setPlanLabels(MIESZKANIE_LABELS);
  addRoomDoors(MIESZKANIE_DOORS);
  MIESZKANIE_FURNISH.forEach((f) => {
    if (f.dec) placeDecoration(f.dec, f.x, f.z, f.ry || 0, f.y || 0, f);
    else if (f.cabinet) cabinet.placeCabinetConfig(f.cabinet, { x: f.x, z: f.z, y: f.y || 0, ry: f.ry || 0, material: f.material, openDoors: f.openDoors });
    else placeFurniture(f.kind, f.x, f.z, f.ry || 0, f.material, f.y, f.overrides);
  });
}

function buildBoxes() {
  return store.state.elements.map((el) => {
    if (['confirmat', 'through', 'eccentric', 'leg', 'hardware'].indexOf(el.type) >= 0) return null;
    const t = el.transform || {};
    let g = null;
    if (el.type === 'panel' || el.type === 'frame') {
      g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.BoxGeometry(el.width || 100, el.height || 100, el.thickness || el.depth || 18), new THREE.MeshBasicMaterial()));
    } else if (el.type === 'door') {
      g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.BoxGeometry(el.width || 600, el.height || 2000, el.thickness || 18), new THREE.MeshBasicMaterial()));
    } else if (el.type === 'drawer') {
      g = new THREE.Group();
      if (el.dimsV === 2) {
        const dv = drawerDims(el);
        const yB = -dv.frontH / 2 + 22;
        const m = new THREE.Mesh(new THREE.BoxGeometry(dv.boxOuterW, dv.sideH, dv.boxDepth), new THREE.MeshBasicMaterial());
        m.position.set(0, yB + dv.sideH / 2, -dv.boxDepth / 2);
        g.add(m);
      } else {
        g.add(new THREE.Mesh(new THREE.BoxGeometry(el.width || 400, el.height || 200, el.depth || 500), new THREE.MeshBasicMaterial()));
      }
    } else if (el.type === 'appliance') {
      g = new THREE.Group();
      try { applianceGroup(el, g); } catch (e) { g = null; }
      if (g && !g.children.length && el.appliance !== 'sink') {
        g.add(new THREE.Mesh(new THREE.BoxGeometry(el.width || 600, el.height || 800, el.depth || 600), new THREE.MeshBasicMaterial()));
      }
    } else if (el.type === 'model') {
      const mm = metaMap.get(el.id) || { w: el.width || 200, h: el.height || 200, d: 200 };
      const w = el.width && el.width !== 200 ? el.width : mm.w;
      const h = el.height && el.height !== 200 ? el.height : mm.h;
      const d = el.depth && el.depth !== 200 ? el.depth : mm.d;
      g = new THREE.Group();
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial());
      if (el.flat) { m.scale.y = 0.02; m.position.y = 12; } else { m.position.y = el.hanging ? 0 : h / 2; }
      g.add(m);
    }
    if (!g || !g.children.length) return null;
    g.position.set(t.x || 0, t.y || 0, t.z || 0);
    g.rotation.set(t.rx || 0, t.ry || 0, t.rz || 0);
    g.updateMatrixWorld(true);
    const b = new THREE.Box3();
    const tmp = new THREE.Box3();
    g.traverse((o) => {
      if (!o.isMesh) return;
      if (o.userData && (o.userData.isHardware || o.userData.isEdgeBand || o.userData.noCollide)) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
      b.union(tmp);
    });
    if (b.isEmpty()) return null;
    return { el, b };
  }).filter(Boolean);
}


// ── S318: otwieranie drzwi w Mieszkaniu w bloku ────────────────────────────────
const ROOM_DOOR_TYPES = ['door'];

// Limit otwarcia skrzydla liczony tak jak scene.maxOpenAngleFor (S182/S244b/S275/S306).
function maxOpenAngleFor(el, boxes) {
  const g = el.groupId ? store.getGroup(el.groupId) : null;
  const runId = g && g.kitchenRunId ? g.kitchenRunId : null;
  const swBoxes = [], swDecor = [];
  for (const bx of boxes) {
    const x = bx.el;
    if (!x || x.id === el.id) continue;
    if (x.noCollide) continue;
    if (['confirmat', 'through', 'eccentric'].indexOf(x.type) >= 0) continue;
    if (x.appliance === 'sink') continue;
    if (el.groupId && x.groupId === el.groupId) continue;
    if (x.isCountertop) {
      const xg = x.groupId ? store.getGroup(x.groupId) : null;
      if (!runId || (xg && xg.kitchenRunId === runId)) continue;
    }
    if (x.groupId) swBoxes.push({ el: x, b: bx.b, tight: false });
    else swDecor.push({ el: x, b: bx.b });
  }
  const obs = doorSwingObstacles(el, { room: store.room, planWalls: store.planWalls, boxes: swBoxes, decorBoxes: swDecor });
  const t = el.transform || {};
  const swingDoor = {
    x: t.x || 0, z: t.z || 0, width: el.width, thickness: el.thickness || 18,
    rx: t.rx || 0, ry: t.ry || 0, rz: t.rz || 0, hingeSide: el.hingeSide,
    pivotZ: -(el.thickness || 18) / 2
  };
  const res = doorSwingLimit(swingDoor, obs, { maxAngle: 110, step: 1, hingeOut: el.thickness || 18, clearance: 60 });
  return { limit: res.blocked ? Math.max(0, res.angle - 1) : 110, blocked: res.blocked, obstacle: res.obstacle, collisionAngle: res.blocked ? res.angle : null };
}

function mieszkanieRoomDoors() {
  return (store.state.elements || []).filter((e) => e && e.type === 'door' && ROOM_DOOR_TYPES.indexOf(e.type) >= 0 && !e.groupId);
}

test('S318a: kazde drzwi w Mieszkaniu w bloku otwieraja sie co najmniej do 80 stopni (limit z prawdziwych brylek)', () => {
  fresh();
  loadMieszkanie();
  const boxes = buildBoxes();
  const doors = mieszkanieRoomDoors();
  assert.equal(doors.length, MIESZKANIE_DOORS.length, 'drzwi pomieszczenia w Mieszkaniu: ' + doors.length);
  assert.equal(doors.length, 3, '3 drzwi wewnetrzne');
  for (const d of doors) {
    const r = maxOpenAngleFor(d, boxes);
    assert.ok(r.limit >= 80, 'drzwi @x=' + d.transform.x + ',z=' + d.transform.z + ': maxOpenAngle=' + r.limit + ' (blokada: ' + (r.obstacle ? (r.obstacle.label || 'sciana') : '-') + ')');
    assert.ok(r.limit > 0, 'maxOpenAngle > 0');
  }
});

test('S318b: skrzydlo drzwi ma luz w otworze (w < szerokosc otworu) — nie blokuje sie o oscieznice', () => {
  // otwory w scianach dzialowych Mieszkania maja 800 mm; skrzydlo 780 mm (2x10 mm luzu)
  for (const d of MIESZKANIE_DOORS) {
    assert.equal(d.w, 780, 'skrzydlo 780 mm w otworze 800 mm @x=' + d.x);
  }
  // otwor drzwi sypialni: sciana -3900..-1450 (przerwa 800) — skrzydlo z luzem
  const gap = 800;
  MIESZKANIE_DOORS.forEach((d) => assert.ok(d.w < gap, 'luz w otworze @x=' + d.x));
});

test('S318c: doorSwingObstacles nie wysuwa konca sciany dzialowej w glab otworu drzwi', () => {
  const el = { id: 'd', type: 'door', width: 780, thickness: 40, height: 2050, hingeSide: 'left', transform: { x: -1050, y: 1025, z: 500, rx: 0, ry: Math.PI, rz: 0 } };
  const walls = mieszkanieWallSegments().map((w) => Object.assign({ t: 120, h: 0 }, w));
  const obs = doorSwingObstacles(el, { room: { width: MIESZKANIE.w, depth: MIESZKANIE.d }, planWalls: walls, wallLabels: { left: 'L', right: 'R', back: 'B', front: 'F' }, partitionLabel: 'P' });
  const wallObs = obs.filter((o) => o.label === 'P');
  // otwor sypialni to x -1450..-650; zadna bryla sciany nie moze wchodzic w ten przedzial
  for (const o of wallObs) {
    const overlapsGap = o.maxX > -1450 && o.minX < -650 && o.maxZ > 440 && o.minZ < 560;
    assert.equal(overlapsGap, false, 'bryla sciany w otworze drzwi: ' + JSON.stringify(o));
  }
  // a sama sciana -3900..-1450 konczy sie dokladnie na krawedzi otworu (bez +60 mm)
  const left = wallObs.find((o) => Math.abs(o.maxX + 1450) < 1);
  assert.ok(left, 'bryla sciany po lewej stronie otworu konczy sie na x=-1450');
  // sciana prostopadla x=-1700: grubosc zostaje (+/-60), dlugosc bez rozszerzenia
  const el2 = { id: 'd2', type: 'door', width: 780, thickness: 40, height: 2050, hingeSide: 'left', transform: { x: -1700, y: 1025, z: 2100, rx: 0, ry: Math.PI / 2, rz: 0 } };
  const obs2 = doorSwingObstacles(el2, { room: { width: MIESZKANIE.w, depth: MIESZKANIE.d }, planWalls: walls, wallLabels: { left: 'L', right: 'R', back: 'B', front: 'F' }, partitionLabel: 'P' });
  for (const o of obs2.filter((x) => x.label === 'P' && x.minX >= -1761 && x.maxX <= -1639)) {
    assert.equal(o.maxX <= -1640 + 1 && o.minX >= -1760 - 1, true, 'grubosc sciany x=-1700: ' + JSON.stringify(o));
    const overlapsGap2 = o.maxZ > 1700 && o.minZ < 2500 && o.maxX > -1760 && o.minX < -1640;
    assert.equal(overlapsGap2, false, 'bryla sciany w otworze drzwi lazienki: ' + JSON.stringify(o));
  }
});

test('S318d: w Prezentacji klik w drzwi otwiera/zamyka skrzydlo (nie tylko zaznacza)', async () => {
  const SRC = readInteractionSrc();
  assert.ok(/lel\.type === 'door'/.test(SRC), 'interaction.js: Prezentacja obsluguje klik w drzwi');
  const RECT = { left: 0, top: 0, width: 800, height: 600, right: 800, bottom: 600 };
  const CANVAS = { getBoundingClientRect: () => RECT, style: {}, addEventListener() {} };
  globalThis.document.getElementById = (id) => (id === 'canvas' ? CANVAS : null);
  if (globalThis.window) { globalThis.window.addEventListener = () => {}; globalThis.window.matchMedia = () => ({ matches: false }); }
  resetStore(store);
  store.setRoom({ width: 4000, height: 2500, depth: 3500 });
  store.setWorkMode('presentation');
  store.setTool('move');
  store.setPickedGroup(false); store.setMultiSelect([]); store.setSelectedId(null);
  const elementGroups = new Map();
  const raycasterMeshes = [];
  const scene3 = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 800 / 600, 1, 20000);
  camera.position.set(0, 3000, 0); camera.up.set(0, 0, -1); camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld(true); camera.updateProjectionMatrix();
  const setSelected = (id) => { store.setSelectedId(id); };
  const src = SRC.replace(/^import .*$/gm, '').replace(/^export /gm, '');
  const fn = new Function(
    'THREE', 'store', 'raycaster', 'pointer', 'elementGroups', 'raycasterMeshes', 'connectionMeshes', 'panelMeshes',
    'camera', 'controls', 'buildScene', 'applyHighlight', 'setSelected', 'updateDimensions', 'handleMeshes', 'updateHandles',
    'showDragArrow', 'hideDragArrow', 'isQuadView', 'getQuadCamera', 'showFaceHighlight', 'hideFaceHighlight',
    'pickOpening', 'toggleOpening', 'setHoverElement', 'toggleLamp', 'toggleCurtain', 'toggleCeilingLights', 'toggleLightsNearSwitch', 'pokeCat', 'isLampElement', 'isCurtainElement', 'isSwitchElement', 'isCatElement',
    'wallDockLimit', 'markShadowsDirty', 'elementWorldBox', 'positionElementGroup', 'threeScene', 'rotateAssembly', 'rotateGroup',
    'i18nText', 'findSupportTop', 'isSupportElement', 'shouldAutoHeight', 'SUPPORT_HYSTERESIS',
    'isCoverElement', 'snapCoverToOpening', 'applyCoverFit', 'collectSnapTargets', 'hideMagnetGuide',
    src + '\nreturn { onPointerDown, onPointerMove, onDoubleClick, isDblclickTarget };'
  )(
    THREE, store, new THREE.Raycaster(), new THREE.Vector2(), elementGroups, raycasterMeshes, [], [],
    camera, { enabled: true }, () => {}, () => {}, setSelected, () => {}, [], () => {},
    () => {}, () => {}, () => false, () => camera, () => {}, () => {},
    () => null, () => {}, () => {}, () => {}, () => {}, () => {}, () => {}, () => {}, () => false, () => false, () => false, () => false,
    () => 0, () => {}, () => null, () => {}, scene3, () => {}, () => {},
    (k) => k, () => null, () => false, () => false, 0,
    () => false, () => null, () => {},
    () => [], () => {}
  );
  const el = { id: 'd1', type: 'door', name: 'Drzwi', width: 780, height: 2050, thickness: 40, materialId: 'm-white18', grain: 0, hingeCount: 0, hingeSide: 'left', handle: false, open: 0, transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } };
  store.state.elements.push(el);
  const g = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(780, 2050, 40), new THREE.MeshStandardMaterial());
  mesh.userData.elId = 'd1'; g.add(mesh); g.position.set(0, 0, 0); g.userData.elId = 'd1'; g.updateMatrixWorld(true);
  elementGroups.set('d1', g); raycasterMeshes.push(mesh);
  const v = new THREE.Vector3(0, 0, 0).project(camera);
  const x = (v.x + 1) / 2 * RECT.width, y = (1 - v.y) / 2 * RECT.height;
  const ev = (extra) => Object.assign({ target: CANVAS, button: 0, clientX: x, clientY: y, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, pointerType: 'mouse' }, extra || {});
  fn.onPointerDown(ev());
  assert.equal(el.open, 1, 'klik w Prezentacji otwiera drzwi pomieszczenia');
  assert.equal(store.selectedId, null, 'Prezentacja nie zaznacza');
  fn.onPointerDown(ev());
  assert.equal(el.open, 0, 'drugi klik zamyka drzwi');
});
