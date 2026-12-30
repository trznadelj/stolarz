// S279: audyt kolizji i DRC we wszystkich przykładach (pokoje z rooms-data.js + dema ?demo=...).
// Ładuje każdy przykład do store tak jak aplikacja (furnishRoom / placeFurniture / placeDecoration /
// placeCabinetConfig / kitchen.insertKitchenIntoProject / buildKuchniaU / buildKuchniaSzawlowa),
// buduje bryły AABB elementów (applianceGroup dla AGD, płyty/szuflady wg wymiarów jak w scene.js),
// wstrzykuje je do stubu scene.elementGroups i uruchamia drc.runDRC().
// Asercje: 0 błędów DRC, brak kolizji AABB (meble-meble, dekoracje-meble), brak elementów w otworach i poza pokojem.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as cabinet from '../../public/js/cabinet.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as decorations from '../../public/js/decorations.js';
import * as i18n from '../../public/js/i18n.js';
import * as drc from '../../public/js/drc.js';
import { applianceGroup } from '../../public/js/appliances.js';
import { drawerDims } from '../../public/js/drawer-systems.js';
import { windowDims } from '../../public/js/window-types.js';
import { elementGroups } from './stubs/scene-stub.mjs';
import {
  ROOM_PRESETS, ROOM_FURNISH, ROOM_OPENINGS, ROOM_KITCHEN_RUN,
  PARTER_DOORS, PARTER_OPENINGS, PARTER_STAIRS, PARTER_LABELS, parterWallSegments,
  MIESZKANIE, MIESZKANIE_DOORS, MIESZKANIE_OPENINGS, MIESZKANIE_LABELS, MIESZKANIE_FURNISH, mieszkanieWallSegments
} from '../../public/js/rooms-data.js';
import { buildKuchniaSzawlowa, KUCHNIA_SZAWLOWA_ROOM } from '../../public/js/demo-kuchnia-szawlowa.js';
import { buildKuchniaWow, KUCHNIA_WOW_ROOM } from '../../public/js/demo-kuchnia-wow.js';
import { demoSlugForName } from '../../public/js/demo-link.js';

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

function loadKuchniaSzawlowa() {
  fresh();
  kitchen.setKitchenRun(null);
  buildKuchniaSzawlowa();
}

// S372: Kuchnia WOW (2026) — słupki fluted, oliwka mat, lastryko, zellige, fronty bezuchwytowe.
function loadKuchniaWow() {
  fresh();
  store.setRoom({ width: KUCHNIA_WOW_ROOM.width, height: KUCHNIA_WOW_ROOM.height, depth: KUCHNIA_WOW_ROOM.depth });
  kitchen.setKitchenRun(null);
  buildKuchniaWow();
}

// Bryły AABB jak w scene.js: płyty/stelaże — BoxGeometry(width, height, thickness),
// szuflady — skrzynia wg drawerDims (front bez kolizji), AGD — applianceGroup, modele — gabaryt z katalogu dekoracji.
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

function injectBoxes() {
  const boxes = buildBoxes();
  boxes.forEach(({ el, b }) => {
    // wstrzykujemy gotową bryłę świata jako mesh w grupie (stub scene.elementGroups czyta z niej w drc.box)
    const g = new THREE.Group();
    const box = new THREE.Box3();
    box.copy(b);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
    mesh.geometry.boundingBox = new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 0));
    mesh.geometry.boundingBox.copy(b);
    mesh.matrixWorld = new THREE.Matrix4();
    mesh.updateMatrixWorld = () => {};
    g.traverse = (cb) => { cb(mesh); };
    g.updateMatrixWorld = () => {};
    elementGroups.set(el.id, g);
  });
  return boxes;
}

const overlapExempt = (a, b) => {
  const ga = a.groupId ? store.getGroup(a.groupId) : null;
  const gb = b.groupId ? store.getGroup(b.groupId) : null;
  const topA = !!(a.isCountertop || (ga && ga.kitchenPart === 'countertop'));
  const topB = !!(b.isCountertop || (gb && gb.kitchenPart === 'countertop'));
  if (topA && topB && ga && gb && ga.id === gb.id) return true;
  const cabA = !!(ga && ga.kitchenRun && ga.kitchenItemId && ga.kitchenPart !== 'countertop');
  const cabB = !!(gb && gb.kitchenRun && gb.kitchenItemId && gb.kitchenPart !== 'countertop');
  return (topA && cabB) || (topB && cabA);
};

function auditDemo(d) {
  d.load();
  const boxes = injectBoxes();
  const issues = drc.runDRC();
  const errors = issues.filter((i) => i.kind === 'error').map((i) => i.text);
  const warnings = issues.filter((i) => i.kind !== 'error').map((i) => i.text);

  // AABB meble-meble (płyty, drzwi, szuflady, stelaże) — przenikanie > 1 mm we wszystkich osiach
  const solids = boxes.filter((x) => SOLID.indexOf(x.el.type) >= 0);
  const solidHits = [];
  for (let i = 0; i < solids.length; i++) {
    for (let j = i + 1; j < solids.length; j++) {
      const a = solids[i], b = solids[j];
      if (a.el.noCollide || b.el.noCollide) continue;
      if (overlapExempt(a.el, b.el)) continue;
      const ox = Math.min(a.b.max.x, b.b.max.x) - Math.max(a.b.min.x, b.b.min.x);
      const oy = Math.min(a.b.max.y, b.b.max.y) - Math.max(a.b.min.y, b.b.min.y);
      const oz = Math.min(a.b.max.z, b.b.max.z) - Math.max(a.b.min.z, b.b.min.z);
      if (ox > 1 && oy > 1 && oz > 1) solidHits.push((a.el.name || a.el.type) + ' × ' + (b.el.name || b.el.type));
    }
  }

  // AABB dekoracje-meble (ten sam algorytm co DRC: decorFurnitureClashes)
  const fBoxes = (arr) => arr.map((x) => ({ el: x.el, b: x.b }));
  const decorBoxes = boxes.filter((x) => drc.isDecorationElement(x.el));
  const furniBoxes = boxes.filter((x) => SOLID.indexOf(x.el.type) >= 0);
  const decorHits = drc.decorFurnitureClashes(fBoxes(decorBoxes), fBoxes(furniBoxes)).map((c) => (c.decor.name || '') + ' × ' + (c.furniture.name || ''));

  // Elementy w otworach (okna/drzwi w ścianach pokoju) — bryła stała w świetle otworu
  const room = store.room || {};
  const openingHits = [];
  if (room.width > 0 && room.depth > 0) {
    (store.openings || []).forEach((o) => {
      if (o.type === 'roof') return;
      const alongX = o.wall === 'front' || o.wall === 'back';
      const len = alongX ? room.width : room.depth;
      const c = ((o.pos || 0.5) - 0.5) * len;
      const wd = o.type === 'window' ? windowDims(o) : null;
      const oLen = o.w || (o.type === 'garage' ? 2600 : (wd ? wd.w : 900));
      const c0 = c - oLen / 2, c1 = c + oLen / 2;
      const y0 = wd ? wd.sill : 0;
      const y1 = wd ? wd.sill + wd.h : (o.type === 'garage' ? 2200 : 2000);
      solids.forEach(({ el, b }) => {
        if (el.type === 'door') return;
        const u0 = alongX ? b.min.x : b.min.z;
        const u1 = alongX ? b.max.x : b.max.z;
        const ovU = Math.min(u1, c1) - Math.max(u0, c0);
        const ovY = Math.min(b.max.y, y1) - Math.max(b.min.y, y0);
        if (ovU <= 10 || ovY <= 100) return;
        // tak jak DRC 5b: bryła musi stać przy ścianie z otworem (0..600 mm od lica)
        let dist;
        if (o.wall === 'front') dist = room.depth / 2 - b.min.z;
        else if (o.wall === 'back') dist = b.max.z + room.depth / 2;
        else if (o.wall === 'left') dist = b.min.x + room.width / 2;
        else dist = room.width / 2 - b.max.x;
        if (dist < -25 || dist > 600) return;
        openingHits.push((el.name || el.type) + ' — ' + o.type + '/' + o.wall + ' (' + Math.round(dist) + ' mm)');
      });
    });
  }

  // Bryły stałe poza pokojem (obwiednia zewnętrzna + tolerancja 25 mm)
  const outside = [];
  if (room.width > 0 && room.depth > 0) {
    const hw = room.width / 2, hd = room.depth / 2, tol = 25;
    solids.forEach(({ el, b }) => {
      if (el.type === 'door') return;
      if (b.max.x > hw + tol || b.min.x < -hw - tol || b.max.z > hd + tol || b.min.z < -hd - tol) outside.push(el.name || el.type);
    });
  }
  return { slug: d.slug, errors, warnings, solidHits, decorHits, openingHits, outside, nEls: store.state.elements.length };
}

const DEMOS = ROOM_PRESETS.map((p) => ({ slug: demoSlugForName(p.name), name: p.name, load: () => loadPreset(p) }));
DEMOS.push(
  { slug: 'parter', name: 'Parter', load: loadParter },
  { slug: 'mieszkanie-blok', name: 'Mieszkanie w bloku', load: loadMieszkanie },
  { slug: 'kuchnia-szawlowa', name: 'Kuchnia szałwiowa (U)', load: loadKuchniaSzawlowa },
  { slug: 'kuchnia-wow', name: 'Kuchnia WOW (2026)', load: loadKuchniaWow }
);

let cached = null;
function auditAll() {
  if (!cached) cached = DEMOS.map(auditDemo);
  return cached;
}

test('S279: wszystkie przykłady (pokoje + dema) — DRC bez błędów', () => {
  const res = auditAll();
  assert.equal(res.length, 22, 'liczba przykładów (18 pokoi + 4 dema; S549: usunięto kuchnia-u)');
  const bad = res.filter((r) => r.errors.length);
  const lines = bad.map((r) => r.slug + ' (' + r.nEls + ' el.): ' + r.errors.join(' | '));
  assert.equal(bad.length, 0, 'DRC błędy w przykładach:\n' + lines.join('\n'));
});

test('S279: wszystkie przykłady — brak kolizji AABB (meble, dekoracje, otwory, poza pokojem)', () => {
  const res = auditAll();
  const bad = [];
  res.forEach((r) => {
    if (r.solidHits.length) bad.push(r.slug + ' meble: ' + r.solidHits.slice(0, 5).join(' | '));
    if (r.decorHits.length) bad.push(r.slug + ' dekoracje: ' + r.decorHits.slice(0, 5).join(' | '));
    if (r.openingHits.length) bad.push(r.slug + ' otwory: ' + r.openingHits.slice(0, 5).join(' | '));
    if (r.outside.length) bad.push(r.slug + ' poza pokojem: ' + r.outside.slice(0, 5).join(' | '));
  });
  assert.equal(bad.length, 0, 'Kolizje AABB w przykładach:\n' + bad.join('\n'));
});
