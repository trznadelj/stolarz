import * as store from './js/store.js';
import * as scene from './js/scene.js';
import * as interaction from './js/interaction.js';
import * as props from './js/props.js';
import * as templates from './js/templates.js';
import * as decorations from './js/decorations.js';
import * as plan from './js/plan.js';
import * as bom from './js/bom.js';
import * as cut from './js/cut.js';
import * as api from './js/api.js';
import * as ui from './js/ui.js';
import * as drc from './js/drc.js';
import * as i18n from './js/i18n.js';
import { preloadHingeModels } from './js/hinge.js';
import * as THREE from 'three';

const $ = store.$;

// Data (miesiąc + dzień) <-> dzień roku (1..365) dla panelu Słońce.
const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
function dayOfYear(m, d) { let s = 0; for (let i = 0; i < m - 1; i++) s += DAYS_IN_MONTH[i]; return s + d; }
function monthDayFromDoY(doy) {
  doy = Math.max(1, Math.min(365, doy));
  let rem = doy, m = 1;
  for (let i = 0; i < 12; i++) { if (rem <= DAYS_IN_MONTH[i]) { m = i + 1; break; } rem -= DAYS_IN_MONTH[i]; }
  return { month: m, day: rem };
}
function fillSunDays(month, selDay) {
  const dSel = $('sun-day');
  const ndays = DAYS_IN_MONTH[month - 1];
  dSel.innerHTML = '';
  for (let i = 1; i <= ndays; i++) {
    const o = document.createElement('option'); o.value = i; o.textContent = i;
    if (i === selDay) o.selected = true;
    dSel.appendChild(o);
  }
}
function populateSunDate(doy) {
  const md = monthDayFromDoY(doy);
  const mSel = $('sun-month');
  mSel.innerHTML = '';
  for (let i = 1; i <= 12; i++) {
    const o = document.createElement('option'); o.value = i; o.textContent = i18n.t('mon.' + i);
    if (i === md.month) o.selected = true;
    mSel.appendChild(o);
  }
  fillSunDays(md.month, md.day);
}

// Wysokość sufitu (Y) w punkcie x — uwzględnia skos zwykły lub łamany (płaski sufit + skos pod kątem).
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

const ROOM_PRESETS = [
  { name: 'Salon', w: 5000, h: 2500, d: 4000 },
  { name: 'Sypialnia', w: 3500, h: 2500, d: 4000 },
  { name: 'Biuro', w: 3000, h: 2500, d: 3000 },
  { name: 'Przedpokój', w: 2000, h: 2500, d: 4000 },
  { name: 'Garaż', w: 5000, h: 2600, d: 6000 },
  { name: 'Poddasze', w: 4000, h: 2600, d: 3500, slope: 900 },
  { name: 'Kuchnia', w: 4000, h: 2500, d: 3500 }
];

// Umeblowanie przykładowych pomieszczeń (kind, x, z, obrót Y w stopniach).
const ROOM_FURNISH = {
  'Salon': [
    { kind: 'rtv', x: 0, z: -1780, ry: 0, material: 'm-walnut18' },
    { kind: 'regal', x: -2080, z: -1830, ry: 0, material: 'm-oak-natural18' },
    { kind: 'witryna', x: 2080, z: -1780, ry: 0, material: 'm-sonoma18' },
    { kind: 'komoda', x: 0, z: 1770, ry: 180, material: 'm-white18' },
    { kind: 'stol', x: 1700, z: 800, ry: 0, material: 'm-oak-natural18' },
    { kind: 'krzeslo', x: 600, z: 800, ry: -90, material: 'm-oak-natural18' },
    { kind: 'krzeslo', x: 1700, z: 1600, ry: 180, material: 'm-oak-natural18' },
    { kind: 'krzeslo', x: 1700, z: 0, ry: 0, material: 'm-oak-natural18' },
    { dec: 'telewizor', x: 0, z: -1780, y: 450 },
    { dec: 'dywan', x: 0, z: -300 },
    { dec: 'wazon', x: 0, z: 1770, y: 800 },
    { dec: 'lampka', x: -300, z: 1770, y: 800 }
  ],
  'Sypialnia': [
    { kind: 'lozko', x: 0, z: -980, ry: 0, material: 'm-oak-natural18' },
    { kind: 'szafa-przesuwna', x: 1420, z: 0, ry: 90, material: 'm-whitegloss18' },
    { kind: 'komoda', x: -1520, z: 0, ry: -90, material: 'm-sonoma18' },
    { kind: 'nocna', x: -1025, z: -1500, ry: 0, material: 'm-oak-natural18' },
    { kind: 'nocna', x: 1025, z: -1500, ry: 0, material: 'm-oak-natural18' },
    { dec: 'dywan', x: 0, z: -980 },
    { dec: 'poduszki', x: 0, z: -980, y: 280 },
    { dec: 'lampka', x: -1025, z: -1500, y: 500 }
  ],
  'Biuro': [
    { kind: 'biurko', x: 0, z: -1180, ry: 0, material: 'm-oak-rustic18' },
    { kind: 'regal', x: -1080, z: -1330, ry: 0, material: 'm-sonoma18' },
    { kind: 'biurko-sz', x: 0, z: 1180, ry: 180, material: 'm-white18' },
    { dec: 'laptop', x: 0, z: -1180, y: 750 },
    { dec: 'lampka', x: 350, z: -1180, y: 750 },
    { dec: 'ksiazki', x: -1080, z: -1330, y: 900 },
    { dec: 'fotel-biurowy', x: 0, z: -500, ry: 180 }
  ],
  'Przedpokój': [
    { kind: 'szafa', x: 0, z: -1680, ry: 0, material: 'm-cream18' },
    { kind: 'regal', x: -820, z: 0, ry: -90, material: 'm-walnut18' },
    { dec: 'dywan', x: 0, z: -800 }
  ],
  'Garaż': [
    { kind: 'regal', x: -2000, z: -2830, ry: 0, material: 'm-grey18' },
    { kind: 'regal', x: 0, z: -2830, ry: 0, material: 'm-grey18' },
    { kind: 'regal', x: 2000, z: -2830, ry: 0, material: 'm-grey18' },
    { kind: 'szafka-wiszaca', x: -2340, z: -2200, ry: -90, material: 'm-anthracite18', y: 1700 },
    { dec: 'ksiazki', x: -2000, z: -2830, y: 900 }
  ],
  'Poddasze': [
    { kind: 'szafa', x: -1700, z: 1100, ry: -90, material: 'm-white18' },
    { kind: 'lozko', x: 200, z: -750, ry: 0, material: 'm-oak-natural18' },
    { kind: 'nocna', x: -1050, z: -1400, ry: 0, material: 'm-oak-natural18' },
    { dec: 'dywan', x: 200, z: -750 },
    { dec: 'poduszki', x: 200, z: -1250, y: 280 },
    { dec: 'lampka', x: -1050, z: -1400, y: 500 },
    { dec: 'lampa-sufitowa', x: -300, z: -300 }
  ],
  'Kuchnia': [
    { kind: 'szafka-kuchenna', x: -1050, z: -1450, ry: 0, material: 'm-white18' },
    { kind: 'szuflady-kuchnia', x: -450, z: -1450, ry: 0, material: 'm-white18' },
    { kind: 'szafka-kuchenna', x: 150, z: -1450, ry: 0, material: 'm-white18' },
    { kind: 'szuflady-kuchnia', x: 750, z: -1450, ry: 0, material: 'm-white18' },
    { kind: 'blat', x: -150, z: -1450, ry: 0, material: 'm-sonoma18' },
    { kind: 'szafka-wiszaca', x: -750, z: -1450, ry: 0, material: 'm-white18', y: 1700 },
    { kind: 'szafka-wiszaca', x: -150, z: -1450, ry: 0, material: 'm-white18', y: 1700 },
    { kind: 'slupek', x: 1750, z: -1450, ry: 0, material: 'm-white18' },
    { kind: 'stol', x: -600, z: 200, ry: 0, material: 'm-oak-natural18' },
    { kind: 'krzeslo', x: -600, z: -400, ry: 180, material: 'm-oak-natural18' },
    { kind: 'krzeslo', x: -600, z: 800, ry: 0, material: 'm-oak-natural18' },
    { kind: 'krzeslo', x: -1200, z: 200, ry: 90, material: 'm-oak-natural18' },
    { kind: 'krzeslo', x: 0, z: 200, ry: -90, material: 'm-oak-natural18' },
    { dec: 'mikrofalowka', x: 0, z: -1450, y: 740 },
    { dec: 'wazon', x: -450, z: -1450, y: 740 },
    { dec: 'obraz', x: 1750, z: -1740, y: 1600 }
  ]
};

// Otwory (drzwi/okna) dla przykładowych pomieszczeń.
const ROOM_OPENINGS = {
  'Salon': [
    { type: 'door', wall: 'front', pos: 0.15 },
    { type: 'window', wall: 'left', pos: 0.3 },
    { type: 'window', wall: 'right', pos: 0.7 }
  ],
  'Sypialnia': [
    { type: 'door', wall: 'front', pos: 0.25 },
    { type: 'window', wall: 'left', pos: 0.5 }
  ],
  'Biuro': [
    { type: 'door', wall: 'left', pos: 0.6 },
    { type: 'window', wall: 'back', pos: 0.5 }
  ],
  'Przedpokój': [
    { type: 'door', wall: 'front', pos: 0.2 },
    { type: 'door', wall: 'right', pos: 0.5 }
  ],
  'Garaż': [
    { type: 'garage', wall: 'front', pos: 0.5 },
    { type: 'window', wall: 'back', pos: 0.3 }
  ],
  'Poddasze': [
    { type: 'door', wall: 'front', pos: 0.5 },
    { type: 'window', wall: 'left', pos: 0.3 },
    { type: 'roof', wall: 'roof', pos: 0.5 }
  ],
  'Kuchnia': [
    { type: 'door', wall: 'front', pos: 0.25 },
    { type: 'window', wall: 'back', pos: 0.3 }
  ]
};

function placeFurniture(kind, x, z, ry, material, y) {
  const tpl = templates.getTemplate(kind);
  if (!tpl) return;
  const params = Object.assign({}, tpl.defaults);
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

function placeDecoration(decId, x, z, ry, y) {
  const dec = decorations.decorationById(decId);
  if (!dec) return;
  const el = {
    id: store.newId(), type: 'model', model: dec.model, name: i18n.t(dec.labelKey),
    materialId: store.state.materials[0].id, width: dec.width || 200, height: dec.height || 200, depth: 200, grain: 0, flat: !!dec.flat, hanging: !!dec.hanging,
    rot: dec.rot ? { rx: (dec.rot.rx || 0) * Math.PI / 180, ry: (dec.rot.ry || 0) * Math.PI / 180, rz: (dec.rot.rz || 0) * Math.PI / 180 } : null,
    transform: { x, y: dec.hanging ? ceilingYAt(x) : (y || 0), z, rx: 0, ry: ((ry || 0) * Math.PI) / 180, rz: 0 }
  };
  store.state.elements.push(el);
}

function furnishRoom(name) {
  const furn = ROOM_FURNISH[name];
  if (!furn) return;
  store.pushUndo();
  store.state.elements = [];
  store.state.groups = [];
  store.state.hardware = [];
  store.clearOpenings();
  (ROOM_OPENINGS[name] || []).forEach((o) => store.addOpening(o.type, o.wall, o.pos));
  furn.forEach((f) => {
    if (f.dec) placeDecoration(f.dec, f.x, f.z, f.ry || 0, f.y || 0);
    else placeFurniture(f.kind, f.x, f.z, f.ry || 0, f.material, f.y);
  });
  store.setSelectedId(null);
  store.setMultiSelect([]);
  afterStateChange();
  scene.updateRoom();
}

function afterStateChange() {
  $('project-name').value = store.state.name;
  scene.buildScene();
  scene.applyHighlight();
  scene.updateDimensions();
  scene.updateHandles();
  ui.refreshMaterialsList();
  ui.refreshHardwareList();
  props.refreshProps();
  store.updateUndoButtons();
}

function applyDecoration(id) {
  const dec = decorations.decorationById(id);
  if (!dec) return;
  store.pushUndo();
  const sx = decorations.spawnX();
  const el = {
    id: store.newId(), type: 'model', model: dec.model, name: i18n.t(dec.labelKey),
    materialId: store.state.materials[0].id, width: dec.width || 200, height: dec.height || 200, depth: 200, grain: 0, flat: !!dec.flat, hanging: !!dec.hanging,
    rot: dec.rot ? { rx: (dec.rot.rx || 0) * Math.PI / 180, ry: (dec.rot.ry || 0) * Math.PI / 180, rz: (dec.rot.rz || 0) * Math.PI / 180 } : null,
    transform: { x: sx, y: dec.hanging ? ceilingYAt(sx) : 0, z: 0, rx: 0, ry: 0, rz: 0 }
  };
  store.state.elements.push(el);
  store.setPickedGroup(false);
  afterStateChange();
  scene.setSelected(el.id);
}

function renderDecorations() {
  const grid = $('decorations-grid');
  if (!grid) return;
  grid.innerHTML = '';
  decorations.DECORATIONS.forEach((dec) => {
    const b = document.createElement('button');
    b.className = 'tpl-card';
    const icon = document.createElement('span');
    icon.className = 'tpl-icon';
    const img = document.createElement('img');
    img.src = 'icons/' + dec.id + '.png';
    img.alt = '';
    img.onerror = () => { icon.textContent = dec.icon || '🪑'; img.remove(); };
    icon.appendChild(img);
    const label = document.createElement('span');
    label.textContent = i18n.t(dec.labelKey);
    b.appendChild(icon);
    b.appendChild(label);
    b.onclick = () => { applyDecoration(dec.id); $('overlay-decorations').classList.add('hidden'); };
    grid.appendChild(b);
  });
}

function addElement(type) {
  if (type === 'frame') { templates.addFrameGroup(); return; }
  store.pushUndo();
  let el;
  if (type === 'confirmat' || type === 'eccentric') {
    const sel = store.getEl(store.selectedId);
    const pos = sel ? { x: sel.transform.x, y: sel.transform.y, z: sel.transform.z } : { x: 0, y: 0, z: 0 };
    el = store.newConnection(type, pos);
    el.panelIds = sel ? [sel.id] : [];
    store.state.elements.push(el);
    afterStateChange();
    scene.setSelected(el.id);
    return;
  }
  if (type === 'panel') el = store.newPanel({ name: i18n.t('n.panel') + ' ' + (store.state.elements.length + 1) });
  else if (type === 'door') el = store.newDoor({ name: i18n.t('n.door') + ' ' + (store.state.elements.length + 1) });
  else el = store.newDrawer({ name: i18n.t('n.drawer') + ' ' + (store.state.elements.length + 1) });
  el.transform.x = (Math.random() * 400) - 200;
  el.transform.z = (Math.random() * 400) - 200;
  el.transform.y = (el.height || 100) / 2;
  store.state.elements.push(el);
  afterStateChange();
  scene.setSelected(el.id);
}

function groupSelected() {
  const ids = (store.multiSelect || []).filter((id) => store.getEl(id));
  if (ids.length < 2) { alert('Zaznacz co najmniej 2 elementy (Ctrl+klik), aby je zgrupować.'); return; }
  store.pushUndo();
  const gid = store.newId('g');
  ids.forEach((id) => {
    const el = store.getEl(id);
    const oldGid = el.groupId;
    el.groupId = gid;
    if (oldGid) {
      const og = store.state.groups.find((g) => g.id === oldGid);
      if (og) {
        og.memberIds = og.memberIds.filter((mid) => mid !== id);
        if (og.memberIds.length < 2) store.state.groups = store.state.groups.filter((g) => g.id !== oldGid);
      }
    }
  });
  store.state.groups.push({ id: gid, name: 'Grupa ' + (store.state.groups.length + 1), memberIds: ids.slice() });
  store.setMultiSelect(ids.slice());
  store.setSelectedId(ids[ids.length - 1]);
  afterStateChange();
}

// Połączenie sąsiadujących płyt: otwiera okno wyboru typu i liczby łączników.
function connectSelected() {
  const ids = (store.multiSelect || []).filter((id) => {
    const el = store.getEl(id);
    return el && el.type === 'panel';
  });
  if (ids.length < 2) { alert('Zaznacz co najmniej 2 płyty (Ctrl+klik), aby je połączyć.'); return; }
  let pairs = 0;
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) if (touching(ids[i], ids[j])) pairs++;
  const info = $('connect-info');
  if (info) info.textContent = pairs
    ? ('Zaznaczono ' + ids.length + ' płyt, wykryto ' + pairs + ' styków.')
    : ('Zaznaczono ' + ids.length + ' płyt, ale NIE wykryto stykających się płyt — płyty zostaną tylko zgrupowane (bez łączników).');
  $('overlay-connect').classList.remove('hidden');
}

function doConnect() {
  $('overlay-connect').classList.add('hidden');
  const ids = (store.multiSelect || []).filter((id) => {
    const el = store.getEl(id);
    return el && el.type === 'panel';
  });
  if (ids.length < 2) return;
  const type = ($('connect-type') && $('connect-type').value) || 'confirmat';
  const n = Math.max(1, Math.round(Number(($('connect-points') && $('connect-points').value) || 1)));
  const conns = [];
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      conns.push.apply(conns, connectionsBetween(ids[i], ids[j], type, n));
    }
  }
  store.pushUndo();
  const gid = store.newId('g');
  ids.forEach((id) => {
    const el = store.getEl(id);
    const oldGid = el.groupId;
    el.groupId = gid;
    if (oldGid) {
      const og = store.state.groups.find((g) => g.id === oldGid);
      if (og) {
        og.memberIds = og.memberIds.filter((mid) => mid !== id);
        if (og.memberIds.length < 2) store.state.groups = store.state.groups.filter((g) => g.id !== oldGid);
      }
    }
  });
  const members = ids.slice();
  conns.forEach((c) => { c.groupId = gid; members.push(c.id); store.state.elements.push(c); });
  store.state.groups.push({ id: gid, name: 'Zestaw ' + (store.state.groups.length + 1), memberIds: members });
  store.setMultiSelect(ids.slice());
  store.setSelectedId(ids[ids.length - 1]);
  afterStateChange();
}

// Czy obwiednie dwóch płyt stykają się (odległość <= tol na każdej osi).
function touching(aId, bId) {
  const ga = scene.elementGroups.get(aId), gb = scene.elementGroups.get(bId);
  if (!ga || !gb) return false;
  const ba = new THREE.Box3().setFromObject(ga);
  const bb = new THREE.Box3().setFromObject(gb);
  const tol = 5;
  const gaps = [
    Math.max(ba.min.x, bb.min.x) - Math.min(ba.max.x, bb.max.x),
    Math.max(ba.min.y, bb.min.y) - Math.min(ba.max.y, bb.max.y),
    Math.max(ba.min.z, bb.min.z) - Math.min(ba.max.z, bb.max.z)
  ];
  return gaps.every((g) => g <= tol);
}

// Zwraca n łączników między dwiema stykającymi się płytami (rozłożonych wzdłuż linii styku).
function connectionsBetween(aId, bId, type, n) {
  const a = store.getEl(aId), b = store.getEl(bId);
  if (!a || !b) return [];
  const ga = scene.elementGroups.get(aId), gb = scene.elementGroups.get(bId);
  if (!ga || !gb) return [];
  const ba = new THREE.Box3().setFromObject(ga);
  const bb = new THREE.Box3().setFromObject(gb);
  const tol = 5;
  const gaps = ['x', 'y', 'z'].map((ax) => ({
    axis: ax,
    v: Math.max(ba.min[ax], bb.min[ax]) - Math.min(ba.max[ax], bb.max[ax]),
    min: Math.max(ba.min[ax], bb.min[ax]),
    max: Math.min(ba.max[ax], bb.max[ax])
  }));
  if (gaps.some((g) => g.v > tol)) return [];
  const joint = gaps.reduce((best, g) => (g.max - g.min) > (best.max - best.min) ? g : best, gaps[0]);
  const face = gaps.reduce((best, g) => (g.v > best.v ? g : best), gaps[0]);
  // Łeb konfirmatu / trzpień mimośrodu w stronę płyty cieńszej wzdłuż osi śruby (przewiercanej),
  // niezależnie od kolejności zaznaczania płyt.
  const ca = new THREE.Vector3(); ba.getCenter(ca);
  const cb = new THREE.Vector3(); bb.getCenter(cb);
  const axisVec = new THREE.Vector3(face.axis === 'x' ? 1 : 0, face.axis === 'y' ? 1 : 0, face.axis === 'z' ? 1 : 0);
  const aExt = ba.max[face.axis] - ba.min[face.axis];
  const bExt = bb.max[face.axis] - bb.min[face.axis];
  const towardA = aExt <= bExt;
  const delta = new THREE.Vector3().subVectors(towardA ? ca : cb, towardA ? cb : ca);
  const dir = axisVec.multiplyScalar(delta.dot(axisVec) >= 0 ? 1 : -1);
  const nPts = Math.max(1, Math.round(n || 1));
  const extent = joint.max - joint.min;
  const out = [];
  for (let k = 0; k < nPts; k++) {
    const t = (nPts === 1 || extent < 1) ? 0.5 : (k + 1) / (nPts + 1);
    const p = {};
    gaps.forEach((g) => { p[g.axis] = (g.axis === joint.axis) ? (g.min + (g.max - g.min) * t) : ((g.min + g.max) / 2); });
    const c = store.newConnection(type, { x: p.x, y: p.y, z: p.z });
    c.panelIds = [aId, bId];
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    const e = new THREE.Euler().setFromQuaternion(q, 'XYZ');
    c.transform.rx = e.x; c.transform.ry = e.y; c.transform.rz = e.z;
    out.push(c);
  }
  return out;
}

let clipboard = null;

function captureSelection() {
  if (!store.selectedId) return null;
  const el = store.getEl(store.selectedId);
  if (!el) return null;
  const isGroup = !!(store.pickedGroup && el.groupId);
  const ids = isGroup
    ? store.state.elements.filter((e) => e.groupId === el.groupId).map((e) => e.id)
    : [el.id];
  const els = ids.map((id) => store.clone(store.getEl(id))).filter(Boolean);
  let group = null;
  if (isGroup) {
    const g = store.getGroup(el.groupId);
    if (g) group = store.clone(g);
  }
  return { els, group, isGroup };
}

function pasteSelection(off) {
  if (!clipboard) return null;
  // Inteligentne przesunięcie: obok obrysu oryginału (po jego szerokości), żeby kopia nie nachodziła na niego
  // i nie zmieniała pozycji płyt względem siebie.
  let ox = off || 250, oz = 0;
  const box = new THREE.Box3();
  clipboard.els.forEach((e) => {
    const g = scene.elementGroups.get(e.id);
    if (g) { g.updateMatrixWorld(true); box.expandByObject(g); }
  });
  if (!box.isEmpty()) ox = (box.max.x - box.min.x) + 100;
  const newEls = clipboard.els.map((e) => {
    const c = store.clone(e);
    c.id = store.newId();
    c.transform = Object.assign({}, c.transform, { x: (c.transform.x || 0) + ox, z: (c.transform.z || 0) + oz });
    return c;
  });
  if (clipboard.isGroup && clipboard.group) {
    const gid = store.newId('g');
    newEls.forEach((e) => { e.groupId = gid; });
    const ng = store.clone(clipboard.group);
    ng.id = gid;
    ng.memberIds = newEls.map((e) => e.id);
    if (ng.assembly && ng.assembly.origin) {
      ng.assembly.origin = { x: (ng.assembly.origin.x || 0) + ox, y: ng.assembly.origin.y || 0, z: (ng.assembly.origin.z || 0) + oz };
    }
    store.state.groups.push(ng);
  }
  store.state.elements = store.state.elements.concat(newEls);
  return newEls;
}

function copySelection() { clipboard = captureSelection(); }

function pasteSelectionAction() {
  if (!clipboard) return;
  store.pushUndo();
  const newEls = pasteSelection(250);
  if (newEls && newEls.length) {
    store.setPickedGroup(!!clipboard.isGroup);
    store.setMultiSelect(newEls.map((e) => e.id));
    store.setSelectedId(newEls[newEls.length - 1].id);
  }
  afterStateChange();
}

function duplicateSelected() {
  if (!store.selectedId) return;
  clipboard = captureSelection();
  store.pushUndo();
  const newEls = pasteSelection(250);
  if (newEls && newEls.length) {
    store.setPickedGroup(!!(clipboard && clipboard.isGroup));
    store.setMultiSelect(newEls.map((e) => e.id));
    store.setSelectedId(newEls[newEls.length - 1].id);
  }
  afterStateChange();
}

async function exportFBX() {
  try {
    const { FBXExporter } = await import('three/addons/exporters/FBXExporter.js');
    const group = new THREE.Group();
    scene.elementGroups.forEach((g) => { if (g) group.add(g.clone(true)); });
    const exporter = new FBXExporter();
    const result = exporter.parse(group, { binary: true });
    store.download('projekt.fbx', result, 'application/octet-stream');
  } catch (e) {
    alert('Eksport FBX nie powiódł się: ' + (e && e.message));
  }
}

function deleteSelected() {
  if (!store.selectedId) return;
  store.pushUndo();
  const el = store.getEl(store.selectedId);
  const gid = el && el.groupId;
  const removedId = store.selectedId;
  store.state.elements = store.state.elements.filter((e) => e.id !== removedId);
  removeConnectionsFor([removedId]);
  if (gid) {
    const g = store.state.groups.find((x) => x.id === gid);
    if (g) {
      g.memberIds = g.memberIds.filter((id) => id !== store.selectedId);
      if (g.memberIds.length < 2) store.state.groups = store.state.groups.filter((x) => x.id !== gid);
    }
  }
  store.setSelectedId(null);
  afterStateChange();
}

// Usuwa łączniki (konfirmaty/mimośrody) powiązane z usuniętymi płytami.
function removeConnectionsFor(panelIds) {
  const idSet = new Set(panelIds);
  store.state.elements = store.state.elements.filter((e) => {
    if (e.type !== 'confirmat' && e.type !== 'eccentric') return true;
    if (!e.panelIds || !e.panelIds.length) return true;
    return !e.panelIds.some((p) => idSet.has(p));
  });
}

function ungroup(groupId) {
  store.pushUndo();
  store.state.elements.forEach((e) => { if (e.groupId === groupId) delete e.groupId; });
  store.state.groups = store.state.groups.filter((g) => g.id !== groupId);
  afterStateChange();
}

function deleteAssembly(groupId) {
  const grp = store.getGroup(groupId);
  if (!grp) return;
  if (!confirm('Usunąć cały zestaw "' + grp.name + '"?')) return;
  store.pushUndo();
  const removedIds = store.state.elements.filter((e) => e.groupId === groupId).map((e) => e.id);
  store.state.elements = store.state.elements.filter((e) => e.groupId !== groupId);
  removeConnectionsFor(removedIds);
  store.state.groups = store.state.groups.filter((g) => g.id !== groupId);
  store.setSelectedId(null);
  store.setMultiSelect([]);
  afterStateChange();
}

// Rozgrupowuje wygenerowany zestaw: przestaje być generowany, elementy stają się ręczne (niezależne).
function detachAssembly(groupId) {
  const grp = store.getGroup(groupId);
  if (!grp || !grp.assembly) return;
  store.pushUndo();
  delete grp.assembly;
  store.state.elements.forEach((e) => { if (e.groupId === groupId) delete e.groupId; });
  store.state.groups = store.state.groups.filter((g) => g.id !== groupId);
  store.setSelectedId(null);
  store.setMultiSelect([]);
  afterStateChange();
}

function addHardware(type) {
  store.pushUndo();
  const existing = store.state.hardware.find((h) => h.type === type);
  if (existing) existing.count += 1;
  else store.state.hardware.push({ id: store.newId('h'), type, count: 1 });
  afterStateChange();
}

function showHelp() {
  $('help-content').innerHTML =
    '<p><b>Commands (English):</b></p>' +
    '<div class="help-row"><code>panel</code> <code>door</code> <code>drawer</code> <code>frame</code> — add element</div>' +
    '<div class="help-row"><code>confirmat</code> <code>eccentric</code> — add connector</div>' +
    '<div class="help-row"><code>cabinet</code> <code>wardrobe</code> <code>shelf</code> <code>chest</code> — add template</div>' +
    '<div class="help-row"><code>move [x] [y] [z]</code> — move selected (mm, relative)</div>' +
    '<div class="help-row"><code>size [w] [h] [d]</code> — resize selected</div>' +
    '<div class="help-row"><code>rotate [x|y|z]</code> — rotate selected 90°</div>' +
    '<div class="help-row"><code>up [h]</code> <code>down [h]</code> <code>left [d]</code> <code>right [d]</code> <code>far [d]</code> <code>near [d]</code> — move camera (left/right/far/near względem kierunku patrzenia)</div>' +
    '<div class="help-row"><code>delete</code> / <code>del</code> — delete selected</div>' +
    '<div class="help-row"><code>group</code> — group multi-selected (Ctrl+click)</div>' +
    '<div class="help-row"><code>help</code> — show this help</div>' +
    '<p style="margin-top:10px">Any other input runs as JavaScript. Available: <code>store</code>, <code>scene</code>, <code>templates</code>, <code>bom</code>, <code>api</code>, <code>ui</code>, <code>addElement</code>.</p>';
  $('overlay-help').classList.remove('hidden');
}

function runCommand(text) {
  const t = String(text).trim();
  if (!t) return '';
  const parts = t.split(/\s+/);
  const cmd = parts[0].toLowerCase();
  const args = parts.slice(1);

  if (cmd === 'help' || cmd === '?') { showHelp(); return i18n.t('cmd.help'); }

  const elMap = { panel: 'panel', door: 'door', drawer: 'drawer', frame: 'frame', confirmat: 'confirmat', eccentric: 'eccentric' };
  if (elMap[cmd] && args.length === 0) { addElement(elMap[cmd]); return i18n.t('cmd.added') + ': ' + elMap[cmd]; }

  const tplMap = { cabinet: 'szafka', wardrobe: 'szafa', shelf: 'regal', chest: 'komoda', chestdrawer: 'komoda-d', chestmix: 'komoda-mix', tv: 'rtv', nightstand: 'nocna' };
  if (tplMap[cmd] && args.length === 0) { templates.applyTemplate(tplMap[cmd]); return i18n.t('cmd.template') + ': ' + tplMap[cmd]; }

  if (cmd === 'delete' || cmd === 'del') {
    if (!store.selectedId) return i18n.t('cmd.nothing');
    deleteSelected();
    return i18n.t('cmd.deleted');
  }

  if (cmd === 'move' || cmd === 'mv') {
    const el = store.getEl(store.selectedId);
    if (!el) return i18n.t('cmd.nothing');
    const dx = parseFloat(args[0]) || 0;
    const dy = args.length > 1 ? (parseFloat(args[1]) || 0) : 0;
    const dz = args.length > 2 ? (parseFloat(args[2]) || 0) : 0;
    el.transform.x = store.round(el.transform.x + dx, 1);
    el.transform.y = store.round(el.transform.y + dy, 1);
    el.transform.z = store.round(el.transform.z + dz, 1);
    store.hooks.afterStateChange();
    return i18n.t('cmd.moved') + ' ' + dx + ', ' + dy + ', ' + dz;
  }

  if (cmd === 'size' || cmd === 'resize') {
    const el = store.getEl(store.selectedId);
    if (!el) return i18n.t('cmd.nothing');
    const w = parseFloat(args[0]), h = parseFloat(args[1]), d = parseFloat(args[2]);
    if (!isNaN(w)) el.width = w;
    if (!isNaN(h)) el.height = h;
    if (!isNaN(d)) { if (el.type === 'panel' || el.type === 'door') el.thickness = d; else if (el.type === 'drawer' || el.type === 'frame') el.depth = d; }
    store.hooks.afterStateChange();
    return i18n.t('cmd.resized');
  }

  if (cmd === 'rotate' || cmd === 'rot') {
    if (!store.selectedId) return i18n.t('cmd.nothing');
    const axis = ['x', 'y', 'z'].indexOf((args[0] || 'y').toLowerCase()) >= 0 ? args[0].toLowerCase() : 'y';
    interaction.rotateSelected(axis);
    return i18n.t('cmd.rotated') + ' ' + axis;
  }

  if (cmd === 'group') { groupSelected(); return i18n.t('cmd.grouped'); }

  // ruch kamery: up/down/left/right/far/near (kierunki zależne od patrzenia kamery)
  if (['up', 'down', 'left', 'right', 'far', 'near'].indexOf(cmd) >= 0) {
    const d = parseFloat(args[0]) || 0;
    const cam = scene.camera, tgt = scene.controls.target;
    const fwd = new THREE.Vector3().subVectors(tgt, cam.position); fwd.y = 0; fwd.normalize();
    const useXForward = Math.abs(fwd.x) >= Math.abs(fwd.z);
    const fwdSign = (useXForward ? fwd.x : fwd.z) >= 0 ? 1 : -1;
    const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0));
    const sideSign = (useXForward ? right.z : right.x) >= 0 ? 1 : -1;
    // wektor ruchu wzdłuż osi głównych świata (kamera tylko wybiera, która oś to lewo/prawo i przód/tył)
    let vec;
    if (cmd === 'up') vec = new THREE.Vector3(0, d, 0);
    else if (cmd === 'down') vec = new THREE.Vector3(0, -d, 0);
    else if (cmd === 'left') vec = useXForward ? new THREE.Vector3(0, 0, -sideSign * d) : new THREE.Vector3(-sideSign * d, 0, 0);
    else if (cmd === 'right') vec = useXForward ? new THREE.Vector3(0, 0, sideSign * d) : new THREE.Vector3(sideSign * d, 0, 0);
    else if (cmd === 'far') vec = useXForward ? new THREE.Vector3(fwdSign * d, 0, 0) : new THREE.Vector3(0, 0, fwdSign * d);
    else vec = useXForward ? new THREE.Vector3(-fwdSign * d, 0, 0) : new THREE.Vector3(0, 0, -fwdSign * d); // near
    // zaznaczony obiekt ma pierwszeństwo; kamera tylko gdy nic nie jest zaznaczone
    const el = store.getEl(store.selectedId);
    if (el) {
      el.transform.x = store.round(el.transform.x + vec.x, 1);
      el.transform.y = store.round(el.transform.y + vec.y, 1);
      el.transform.z = store.round(el.transform.z + vec.z, 1);
      store.hooks.afterStateChange();
      return i18n.t('cmd.moved') + ' ' + cmd + ' ' + d;
    }
    if (cmd === 'far' || cmd === 'near') vec.multiplyScalar(-1); // kamera: far/near działają odwrotnie
    cam.position.add(vec);
    tgt.add(vec);
    scene.controls.update();
    return 'kamera ' + cmd + ' ' + d;
  }

  try {
    const fn = new Function('store', 'scene', 'templates', 'bom', 'api', 'ui', 'addElement', 'return (' + t + ');');
    const r = fn(store, scene, templates, bom, api, ui, addElement);
    return r === undefined ? '✓ ok' : String(r);
  } catch (err) {
    return i18n.t('cmd.error') + ': ' + err.message + ' — ' + i18n.t('cmd.helpHint');
  }
}

function renderTemplates() {
  const grid = $('templates-grid');
  grid.innerHTML = '';
  templates.TEMPLATES.forEach((t) => {
    const b = document.createElement('button');
    b.className = 'tpl-card';
    const icon = document.createElement('span');
    icon.className = 'tpl-icon';
    const img = document.createElement('img');
    img.src = 'icons/' + t.kind + '.png';
    img.alt = '';
    img.onerror = () => { icon.textContent = t.icon || '🪑'; img.remove(); };
    icon.appendChild(img);
    const label = document.createElement('span');
    label.textContent = t.label();
    b.appendChild(icon);
    b.appendChild(label);
    b.onclick = () => { templates.applyTemplate(t.kind); $('overlay-templates').classList.add('hidden'); };
    grid.appendChild(b);
  });
}

function selectAll() {
  const ids = store.state.elements.filter((el) => ['panel', 'door', 'drawer', 'frame'].indexOf(el.type) >= 0).map((el) => el.id);
  if (!ids.length) return;
  store.setMultiSelect(ids.slice());
  store.setPickedGroup(false);
  scene.setSelected(ids[0]);
}

let ctxTargetId = null;
let ctxPending = null;
let savedMouseButtons = null;

function pauseRightOrbit() {
  if (!savedMouseButtons) savedMouseButtons = scene.controls.mouseButtons;
  scene.controls.mouseButtons = { LEFT: savedMouseButtons.LEFT, MIDDLE: savedMouseButtons.MIDDLE, RIGHT: null };
}
function resumeRightOrbit() {
  if (savedMouseButtons) { scene.controls.mouseButtons = savedMouseButtons; savedMouseButtons = null; }
}
function hideCtxMenu() {
  const m = $('ctx-menu');
  if (m) m.classList.add('hidden');
  ctxTargetId = null;
  resumeRightOrbit();
}
function showCtxMenu(e, elId) {
  const menu = $('ctx-menu');
  if (!menu) return;
  ctxTargetId = elId;
  const el = store.getEl(elId);
  const grp = (el && el.groupId) ? store.getGroup(el.groupId) : null;
  const item = (label, act, danger) => '<div class="ctx-item' + (danger ? ' danger' : '') + '" data-act="' + act + '">' + label + '</div>';
  let html = (grp && grp.assembly)
    ? item('↻ Obróć Y (cały zestaw)', 'rot:y')
    : item('↻ Obróć X', 'rot:x') + item('↻ Obróć Y', 'rot:y') + item('↻ Obróć Z', 'rot:z');
  html += '<div class="ctx-sep"></div>' + item('⧉ Duplikuj', 'dup');
  if (grp) {
    html += '<div class="ctx-sep"></div>';
    html += grp.assembly ? item('Rozgrupuj (ręczna edycja)', 'detach') : item('Rozgrupuj', 'ungroup');
  }
  html += '<div class="ctx-sep"></div>' + item('Usuń', 'delete', true);
  menu.innerHTML = html;
  menu.style.left = Math.min(e.clientX, window.innerWidth - 200) + 'px';
  menu.style.top = e.clientY + 'px';
  menu.classList.remove('hidden');
  resumeRightOrbit();
}
function ctxRotate(elId, axis) {
  const el = store.getEl(elId);
  if (!el) return;
  if (el.groupId) {
    const grp = store.getGroup(el.groupId);
    if (grp && grp.assembly) { if (axis === 'y') templates.rotateAssembly(el.groupId); return; }
    if (templates.rotateGroup(el.groupId, axis)) return;
  }
  store.pushUndo();
  const key = axis === 'x' ? 'rx' : (axis === 'y' ? 'ry' : 'rz');
  el.transform[key] = ((el.transform[key] || 0) + Math.PI / 2) % (Math.PI * 2);
  if (el.transform[key] < 0) el.transform[key] += Math.PI * 2;
  afterStateChange();
}
function initContextMenu() {
  const canvas = $('canvas');
  const menu = $('ctx-menu');
  if (!canvas || !menu) return;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 2) return;
    const hit = interaction.pick(e);
    if (hit && hit.elId && store.getEl(hit.elId)) {
      ctxPending = { elId: hit.elId, x: e.clientX, y: e.clientY };
      pauseRightOrbit();
    } else {
      ctxPending = null;
    }
  }, true);
  canvas.addEventListener('contextmenu', (e) => {
    if (ctxPending) {
      e.preventDefault();
      showCtxMenu(e, ctxPending.elId);
      ctxPending = null;
    }
  });
  canvas.addEventListener('pointerup', (e) => { if (e.button === 2) resumeRightOrbit(); });
  menu.addEventListener('click', (e) => {
    const it = e.target.closest('.ctx-item');
    if (!it) return;
    const act = it.dataset.act;
    const elId = ctxTargetId;
    hideCtxMenu();
    if (!elId) return;
    const el = store.getEl(elId);
    if (act === 'delete') { store.setSelectedId(elId); store.hooks.deleteSelected(); }
    else if (act === 'dup') { store.setSelectedId(elId); store.setPickedGroup(!!(el && el.groupId)); duplicateSelected(); }
    else if (act === 'detach') { if (el && el.groupId) store.hooks.detachAssembly(el.groupId); }
    else if (act === 'ungroup') { if (el && el.groupId) store.hooks.ungroup(el.groupId); }
    else if (act.indexOf('rot:') === 0) ctxRotate(elId, act.slice(4));
  });
  document.addEventListener('click', (e) => { if (!menu.classList.contains('hidden') && !menu.contains(e.target)) hideCtxMenu(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hideCtxMenu(); });
}

function bindEvents() {
  document.querySelectorAll('.elbtn[data-add]').forEach((b) => b.addEventListener('click', () => addElement(b.dataset.add)));
  document.querySelectorAll('.hwbtn').forEach((b) => b.addEventListener('click', () => addHardware(b.dataset.hw)));
  $('btn-templates').onclick = () => { renderTemplates(); $('overlay-templates').classList.remove('hidden'); };
  $('btn-decorations').onclick = () => { renderDecorations(); $('overlay-decorations').classList.remove('hidden'); };
  $('btn-group').onclick = groupSelected;
  $('btn-select-all').onclick = selectAll;
  const btnConnect = $('btn-connect');
  if (btnConnect) btnConnect.onclick = connectSelected;
  const btnConnectDo = $('btn-connect-do');
  if (btnConnectDo) btnConnectDo.onclick = doConnect;
  const btnConnectCancel = $('btn-connect-cancel');
  if (btnConnectCancel) btnConnectCancel.onclick = () => $('overlay-connect').classList.add('hidden');
  initContextMenu();
  const togglePanel = (which) => {
    const el = $(which);
    const open = el.classList.contains('open');
    ['left', 'right'].forEach((p) => { const e = $(p); if (e) e.classList.remove('open'); });
    if (!open) el.classList.add('open');
  };
  $('btn-panel-left').onclick = () => togglePanel('left');
  $('btn-panel-right').onclick = () => togglePanel('right');

  $('btn-new').onclick = api.newProject;
  $('btn-save').onclick = api.saveProject;
  $('btn-open').onclick = api.openProjects;
  $('btn-download').onclick = api.downloadProject;
  $('btn-fbx').onclick = exportFBX;
  $('file-import').onchange = (e) => { if (e.target.files[0]) api.importProject(e.target.files[0]); e.target.value = ''; };
  $('btn-file').onclick = (e) => { e.stopPropagation(); $('file-menu').classList.toggle('hidden'); };
  $('file-menu').addEventListener('click', () => $('file-menu').classList.add('hidden'));
  document.addEventListener('click', () => $('file-menu').classList.add('hidden'));
  $('btn-view').onclick = (e) => { e.stopPropagation(); $('view-menu').classList.toggle('hidden'); };
  $('view-menu').addEventListener('click', (e) => {
    if (e.target.closest('select')) return;
    $('view-menu').classList.add('hidden');
  });
  document.addEventListener('click', (e) => {
    if (e.target.closest('#view-menu') || e.target.closest('#btn-view')) return;
    $('view-menu').classList.add('hidden');
  });
  $('btn-cmd').onclick = () => {
    const c = $('cmd-bar');
    c.classList.toggle('hidden');
    if (!c.classList.contains('hidden')) $('cmd-input').focus();
  };
  $('btn-undo').onclick = store.undo;
  $('btn-redo').onclick = store.redo;
  const renderBOM = () => { $('bom-content').innerHTML = bom.bomHTML($('bom-group').checked) + bom.pricingHTML(); };
  $('btn-bom').onclick = () => { renderBOM(); $('overlay-bom').classList.remove('hidden'); };
  $('cmd-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const out = runCommand($('cmd-input').value);
      $('cmd-output').textContent = out || '';
      $('cmd-input').value = '';
      e.preventDefault();
    }
  });
  $('btn-drc').onclick = () => { $('drc-content').innerHTML = drc.drcHTML(); $('overlay-drc').classList.remove('hidden'); };
  $('btn-help').onclick = showHelp;
  $('lang-select').onchange = (e) => { i18n.setLang(e.target.value); i18n.applyI18n(); renderDecorations(); afterStateChange(); };
  $('bom-group').onchange = renderBOM;
  $('bom-copy').onclick = () => { navigator.clipboard.writeText(bom.bomText($('bom-group').checked)); alert('Skopiowano do schowka.'); };
  $('bom-csv').onclick = () => store.download('bom.csv', bom.bomCSV($('bom-group').checked), 'text/csv;charset=utf-8');
  $('bom-print').onclick = () => window.print();
  $('btn-cut').onclick = () => {
    $('overlay-bom').classList.add('hidden');
    const panels = cut.collectPanels();
    localStorage.setItem('stolarz_cut_data', JSON.stringify({ panels }));
    window.open('cut.html', '_blank');
  };
  $('btn-login').onclick = () => api.openAuth('login');
  $('btn-register').onclick = () => api.openAuth('register');
  $('btn-logout').onclick = api.logout;
  $('auth-form').onsubmit = api.submitAuth;
  $('btn-add-material').onclick = () => {
    store.pushUndo();
    const id = store.newId('m');
    store.state.materials.push({ id, name: 'Nowy materiał', thickness: 18, kind: 'plain', color: '#cccccc' });
    afterStateChange();
  };
  $('axis-lock').onchange = (e) => interaction.setAxisLock(e.target.value);
  interaction.setAxisLock($('axis-lock').value);
  $('grid-size').onchange = (e) => store.setGridSize(Number(e.target.value) || 0);
  $('layer-select').onchange = (e) => { store.setLayer(e.target.value); scene.updateConnectionVisibility(); };
  $('render-mode').onchange = (e) => setRenderMode(e.target.value);
  $('view-select').onchange = (e) => scene.setView(e.target.value);
  $('collision-resist').onchange = (e) => store.setCollisionResist(e.target.checked);
  $('snap-enabled').onchange = (e) => store.setSnapEnabled(e.target.checked);
  $('tool-move').onclick = () => { store.setTool('move'); $('tool-move').classList.add('active'); $('tool-resize').classList.remove('active'); scene.hideFaceHighlight(); };
  $('tool-resize').onclick = () => { store.setTool('resize'); $('tool-resize').classList.add('active'); $('tool-move').classList.remove('active'); };

  // Tryby pracy: prezentacja / ustawianie mebli / konstrukcja mebli.
  const MODE_SECTIONS = {
    presentation: ['sec-decorations', 'sec-sun'],
    furniture: ['sec-room', 'sec-templates', 'sec-decorations', 'sec-materials', 'sec-controls'],
    construction: ['sec-elements', 'sec-hardware', 'sec-templates', 'sec-materials', 'sec-controls']
  };
  const MODE_TOOLBAR_HIDE = {
    presentation: ['tool-group', 'collision-label', 'snap-label', 'grid-size', 'layer-select', 'btn-xray', 'btn-edges'],
    furniture: ['layer-select', 'btn-xray'],
    construction: []
  };
  const applyWorkMode = (mode) => {
    store.setWorkMode(mode);
    // w trybie prezentacji zawsze narzędzie Przesuń (tylko oglądanie)
    if (mode === 'presentation') {
      store.setTool('move');
      $('tool-move').classList.add('active');
      $('tool-resize').classList.remove('active');
    }
    const sections = ['sec-elements', 'sec-hardware', 'sec-materials', 'sec-templates', 'sec-decorations', 'sec-room', 'sec-sun', 'sec-controls'];
    const visible = MODE_SECTIONS[mode] || MODE_SECTIONS.construction;
    sections.forEach((id) => { const el = $(id); if (el) el.style.display = visible.indexOf(id) >= 0 ? '' : 'none'; });
    ['tool-group', 'collision-label', 'snap-label', 'axis-lock', 'grid-size', 'layer-select', 'btn-xray', 'btn-edges'].forEach((id) => { const el = $(id); if (el) el.style.display = ''; });
    (MODE_TOOLBAR_HIDE[mode] || []).forEach((id) => { const el = $(id); if (el) el.style.display = 'none'; });
    document.body.classList.toggle('mode-presentation', mode === 'presentation');
    document.querySelectorAll('.mode-btn').forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));
  };
  document.querySelectorAll('.mode-btn').forEach((b) => { b.onclick = () => applyWorkMode(b.dataset.mode); });
  applyWorkMode(store.workMode || 'construction');
  const applyRoom = () => {
    store.setRoom({ width: Number($('room-w').value) || 0, height: Number($('room-h').value) || 0, depth: Number($('room-d').value) || 0 });
    scene.updateGrid();
    scene.updateRoom();
    scene.buildScene();
    scene.applyHighlight();
  };
  $('room-w').oninput = applyRoom;
  $('room-h').oninput = applyRoom;
  $('room-d').oninput = applyRoom;
  $('room-show').onchange = (e) => { store.setShowRoom(e.target.checked); scene.updateRoom(); };
  $('wall-color').oninput = (e) => { store.setWallColor(e.target.value); scene.updateRoom(); };
  const applyBand = () => { store.setWallBand({ enabled: $('band-enabled').checked, height: Number($('band-height').value) || 0, color: $('band-color').value }); scene.updateRoom(); };
  $('band-enabled').onchange = applyBand;
  $('band-height').oninput = applyBand;
  $('band-color').oninput = applyBand;
  $('slope').oninput = (e) => { store.setSlope(Number(e.target.value) || 0); scene.updateRoom(); };
  $('slope-angle').oninput = (e) => { store.setSlopeAngle(Math.max(5, Math.min(85, Number(e.target.value) || 40))); scene.updateRoom(); };
  const applySun = () => {
    const month = Number($('sun-month').value) || 6;
    const day = Number($('sun-day').value) || 21;
    store.setSun({
      enabled: $('sun-enabled').checked,
      north: Number($('sun-north').value) || 0,
      hour: Number($('sun-hour').value) || 0,
      day: dayOfYear(month, day)
    });
    scene.updateSun();
    const h = Number($('sun-hour').value) || 0;
    const hh = Math.floor(h), mm = Math.round((h - hh) * 60);
    const hv = $('sun-hour-val');
    if (hv) hv.textContent = String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
  };
  $('sun-enabled').onchange = applySun;
  $('sun-north').onchange = applySun;
  $('sun-hour').oninput = applySun;
  $('sun-month').onchange = () => { fillSunDays(Number($('sun-month').value), 1); applySun(); };
  $('sun-day').onchange = applySun;
  let openingPos = 0.25;
  const nextPos = () => { openingPos += 0.25; if (openingPos > 0.75) openingPos = 0.25; return openingPos; };
  $('btn-room-door').onclick = () => { store.addOpening('door', 'front', nextPos()); scene.updateRoom(); renderOpenings(); };
  $('btn-room-window').onclick = () => { store.addOpening('window', 'back', nextPos()); scene.updateRoom(); renderOpenings(); };
  $('btn-room-roof').onclick = () => { store.addOpening('roof', 'roof', nextPos()); scene.updateRoom(); renderOpenings(); };
  $('btn-room-clear').onclick = () => { store.clearOpenings(); scene.updateRoom(); renderOpenings(); };
  plan.initPlan($('plan-canvas'), () => { scene.updateRoom(); renderOpenings(); });
  $('btn-plan').onclick = () => { plan.drawPlan($('plan-canvas')); $('overlay-plan').classList.remove('hidden'); };
  function renderOpenings() {
    const wrap = $('room-openings');
    const list = store.openings || [];
    if (!list.length) { wrap.innerHTML = ''; return; }
    const walls = ['front', 'back', 'left', 'right'];
    const wallLabel = (w) => i18n.t('room.wall.' + w);
    wrap.innerHTML = '<div class="hint" style="margin-top:6px;font-weight:600">' + i18n.t('room.openings') + '</div>' +
      list.map((o, i) => {
        const isRoof = o.type === 'roof';
        const wallSel = walls.map((w) => '<option value="' + w + '"' + (o.wall === w ? ' selected' : '') + '>' + wallLabel(w) + '</option>').join('');
        const label = o.type === 'door' ? i18n.t('room.door') : (o.type === 'garage' ? i18n.t('room.garage') : (isRoof ? i18n.t('room.roofWindow') : i18n.t('room.window')));
        const wallCtrl = isRoof ? '<span class="opening-wall-label">' + i18n.t('room.roof') + '</span>' : '<select class="opening-wall">' + wallSel + '</select>';
        return '<div class="opening-row" data-oi="' + i + '">' +
          '<span class="opening-label">' + label + '</span>' +
          wallCtrl +
          '<input type="range" class="opening-pos" min="0.05" max="0.95" step="0.01" value="' + (o.pos || 0.5) + '" title="' + i18n.t('room.position') + '">' +
          '<button class="opening-del" title="' + i18n.t('p.delete') + '">✕</button></div>';
      }).join('');
    wrap.querySelectorAll('.opening-row').forEach((row) => {
      const i = Number(row.dataset.oi);
      const wallSelEl = row.querySelector('.opening-wall');
      if (wallSelEl) wallSelEl.onchange = (e) => { store.openings[i].wall = e.target.value; scene.updateRoom(); };
      row.querySelector('.opening-pos').oninput = (e) => { store.openings[i].pos = Number(e.target.value); scene.updateRoom(); };
      row.querySelector('.opening-del').onclick = () => { store.openings.splice(i, 1); renderOpenings(); scene.updateRoom(); };
    });
  }
  const introDismiss = () => { const o = $('overlay-intro'); if (o) o.classList.add('hidden'); try { localStorage.setItem('stolarz-intro-done', '1'); } catch (e) {} };
  const loadSampleRoom = (name) => {
    const p = ROOM_PRESETS.find((x) => x.name === name);
    if (!p) return;
    $('room-w').value = p.w; $('room-h').value = p.h; $('room-d').value = p.d;
    const slopeVal = p.slope || 0;
    $('slope').value = slopeVal;
    store.setSlope(slopeVal);
    $('slope-angle').value = 40;
    store.setSlopeAngle(40);
    applyRoom();
    furnishRoom(name);
    renderOpenings();
  };
  const be = $('btn-intro-blank'); if (be) be.onclick = introDismiss;
  const bs = $('btn-intro-sample'); if (bs) bs.onclick = () => { introDismiss(); loadSampleRoom('Kuchnia'); };
  const bc = $('btn-intro-close'); if (bc) bc.onclick = introDismiss;
  let introDone = false;
  try { introDone = localStorage.getItem('stolarz-intro-done') === '1'; } catch (e) {}
  if (!introDone) { const o = $('overlay-intro'); if (o) o.classList.remove('hidden'); }

  const rp = $('file-room-presets');
  rp.innerHTML = ROOM_PRESETS.map((p, i) => '<button class="file-item" data-room="' + i + '">' + p.name + ' (' + (p.w / 1000) + ' × ' + (p.d / 1000) + ' m)</button>').join('');
  rp.querySelectorAll('button').forEach((b) => {
    b.onclick = () => {
      const p = ROOM_PRESETS[Number(b.dataset.room)];
      $('room-w').value = p.w; $('room-h').value = p.h; $('room-d').value = p.d;
      const slopeVal = p.slope || 0;
      $('slope').value = slopeVal;
      store.setSlope(slopeVal);
      $('slope-angle').value = 40;
      store.setSlopeAngle(40);
      applyRoom();
      furnishRoom(p.name);
      renderOpenings();
    };
  });
  $('btn-xray').onclick = () => {
    store.setXray(!store.xray);
    $('btn-xray').classList.toggle('active', store.xray);
    scene.buildScene();
  };
  $('btn-edges').onclick = () => {
    store.setEdgeHighlight(!store.edgeHighlight);
    $('btn-edges').classList.toggle('active', store.edgeHighlight);
    scene.buildScene();
  };
  async function setRenderMode(mode) {
    if (mode === 'normal') {
      scene.stopRaytrace();
      scene.setPhotoreal(false);
    } else if (mode === 'photo') {
      scene.stopRaytrace();
      scene.setPhotoreal(true);
    } else {
      // raytrace: 'ray-fast' | 'ray-smooth' | 'ray-best' (+ opcjonalny przyrostek '-denoise')
      const denoise = mode.endsWith('-denoise');
      const base = denoise ? mode.slice(0, -8) : mode; // '-denoise'.length === 8
      scene.setDenoise(denoise);
      const spp = base === 'ray-fast' ? 1 : (base === 'ray-smooth' ? 3 : 6);
      scene.setRayQuality(spp);
      if (scene.isPhotoreal()) scene.setPhotoreal(false);
      if (!scene.isRaytracing()) {
        if (!scene.raytraceSupported()) { alert(i18n.t('raytrace.unsupported')); $('render-mode').value = 'normal'; return; }
        const r = await scene.startRaytrace();
        if (!r.ok) { alert(i18n.t('raytrace.unsupported')); $('render-mode').value = 'normal'; return; }
      }
    }
  }

  document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => $(b.dataset.close).classList.add('hidden')));
  document.querySelectorAll('.overlay').forEach((o) => o.addEventListener('mousedown', (e) => { if (e.target === o) o.classList.add('hidden'); }));

  const canvas = $('canvas');
  canvas.addEventListener('pointerdown', interaction.onPointerDown);
  window.addEventListener('pointermove', interaction.onPointerMove);
  window.addEventListener('pointerup', interaction.onPointerUp);
  canvas.addEventListener('dblclick', interaction.onDoubleClick);

  window.addEventListener('keydown', (e) => {
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE'].includes(e.code)) { scene.setKey(e.code, true); }
    if (e.code === 'Space') { e.preventDefault(); scene.jump(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); store.undo(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); store.redo(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); api.saveProject(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { e.preventDefault(); selectAll(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') { e.preventDefault(); copySelection(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') { e.preventDefault(); pasteSelectionAction(); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSelected(); }
    else if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); interaction.rotateSelected(e.shiftKey ? 'y' : 'z'); }
  });
  window.addEventListener('keyup', (e) => {
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE'].includes(e.code)) { scene.setKey(e.code, false); }
  });

  $('project-name').oninput = (e) => { store.state.name = e.target.value; };
  window.addEventListener('resize', scene.updateSize);
}

function bootIcon(kind) {
  document.body.classList.add('icon-mode');
  store.setState(store.emptyState('icon'));
  scene.initThree();
  scene.setPhotoreal(true);
  scene.setIconMode(true);
  scene.hideHelpers();
  const dec = decorations.decorationById(kind);
  if (dec) {
    scene.loadModels([dec.model]);
    store.state.elements = [{
      id: store.newId(), type: 'model', model: dec.model, name: dec.labelKey,
      materialId: store.state.materials[0].id, width: 200, height: dec.height || 450, depth: 200, grain: 0,
      flat: !!dec.flat, hanging: !!dec.hanging,
      rot: dec.rot ? { rx: (dec.rot.rx || 0) * Math.PI / 180, ry: (dec.rot.ry || 0) * Math.PI / 180, rz: (dec.rot.rz || 0) * Math.PI / 180 } : null,
      transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }
    }];
    scene.buildScene();
    let f = 0;
    function loop() { requestAnimationFrame(() => { scene.controls.update(); scene.renderFrame(); if (f < 90) { scene.frameIcon(); f++; } loop(); }); }
    loop();
    return;
  }
  const params = templates.PARAM_DEFS[kind] ? templates.PARAM_DEFS[kind].params : {};
  const els = templates.generateFor(kind, Object.assign({}, params));
  const wood = store.state.materials.find((m) => m.kind === 'wood');
  if (wood) els.forEach((e) => { e.materialId = wood.id; });
  store.state.elements = els;
  scene.buildScene();
  scene.frameIcon();
  function loop() { requestAnimationFrame(loop); scene.controls.update(); scene.renderFrame(); }
  loop();
}

function boot() {
  const iconKind = new URLSearchParams(location.search).get('icon');
  if (iconKind && templates.PARAM_DEFS[iconKind]) { bootIcon(iconKind); return; }
  store.setState(store.emptyState(i18n.t('project.name')));
  scene.initThree();
  scene.loadModels(decorations.modelFilenames());
  renderDecorations();
  bindEvents();
  $('lang-select').value = i18n.getLang();
  i18n.applyI18n();
  $('room-w').value = store.room.width || '';
  $('room-h').value = store.room.height || '';
  $('room-d').value = store.room.depth || '';
  $('room-show').checked = !!store.showRoom;
  scene.updateRoom();
  $('sun-enabled').checked = store.sun.enabled !== false;
  $('sun-north').value = store.sun.north || 0;
  $('sun-hour').value = store.sun.hour != null ? store.sun.hour : 12;
  populateSunDate(store.sun.day || 172);
  scene.updateSun();
  afterStateChange();
  preloadHingeModels().then(() => afterStateChange()).catch(() => {});
  store.setUser(store.token, store.username);
  if (!store.DEMO && store.token) { api.api('/api/me').then((r) => store.setUser(store.token, r.username)).catch(() => store.setUser(null, null)); }
  function loop() { requestAnimationFrame(loop); scene.controls.update(); scene.updateAnimations(); scene.updateRoomVisibility(); scene.renderFrame(); }
  loop();
}

store.hooks.afterStateChange = afterStateChange;
store.hooks.refreshProps = props.refreshProps;
store.hooks.deleteSelected = deleteSelected;
store.hooks.ungroup = ungroup;
store.hooks.deleteAssembly = deleteAssembly;
store.hooks.detachAssembly = detachAssembly;

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
boot();
