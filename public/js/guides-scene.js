// S352: Rysowanie prowadnic w scenie Three.js (kreskowane linie + lekki podglad za przeszkodami).
import * as THREE from 'three';
import * as store from './store.js';
import { GUIDE_COLOR_HEX, GUIDE_EXTENT, guideEndpoints, guidesOf, asVec, normalizeDir, add, scale } from './guides.js';

let group = null;
let signature = '';
let guidePickLines = []; // S422: linie do klikania (raycast)
// S417: podswietlenie linii pod kursorem / zaznaczonej linii pomocniczej.
let hlHoverId = null;
let hlSelectedId = null;
const GUIDE_HOVER_HEX = 0xffe066;
const GUIDE_SELECTED_HEX = 0xffa63d;

export function guidesSceneVisible() {
  return !!(store.guidesVisible ? store.guidesVisible() : (store.showGuides && (store.workMode === 'construction' || store.workMode === 'furniture')));
}

function disposeObject(obj) {
  if (!obj) return;
  const geos = new Set();
  obj.traverse((o) => {
    if (o.geometry) geos.add(o.geometry);
    if (o.material) { const mats = Array.isArray(o.material) ? o.material : [o.material]; mats.forEach((m) => { if (m && m.dispose) m.dispose(); }); }
  });
  geos.forEach((g) => { if (g && g.dispose) g.dispose(); });
}

// S420: przyciecie linii do bryly gospodarza (plyty, z ktorej krawedzi powstal offset) + margines,
// zeby linie nie lataly przez caly pokoj. Bez gospodarza: granice pomieszczenia albo krotki odcinek.
function guideClipBox(guide) {
  const el = guide && guide.hostId && store.getEl ? store.getEl(guide.hostId) : null;
  if (el && el.transform) {
    const t = el.transform;
    const w = Number(el.width) || 0, h = Number(el.height) || 0;
    const d = (el.type === 'panel' || el.type === 'door') ? (Number(el.thickness) || 18) : (Number(el.depth) || Number(el.thickness) || 18);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(t.rx || 0, t.ry || 0, t.rz || 0, 'XYZ'));
    // S418: linia pionowa (prostopadla do lica plyty) nie jest przycinana do cienkiej plyty — idzie przez pomieszczenie.
    const gdir = normalizeDir(guide && guide.dir);
    const pnormal = new THREE.Vector3(0, 0, 1).applyQuaternion(q).normalize();
    const inHostPlane = !gdir || Math.abs(new THREE.Vector3(gdir.x, gdir.y, gdir.z).normalize().dot(pnormal)) < 0.7;
    if (w > 0 && h > 0 && d > 0 && inHostPlane) {
      const pos = new THREE.Vector3(t.x || 0, t.y || 0, t.z || 0);
      const box = new THREE.Box3();
      const m = 120;
      [-1, 1].forEach((sx) => [-1, 1].forEach((sy) => [-1, 1].forEach((sz) => {
        box.expandByPoint(new THREE.Vector3(sx * (w / 2 + m), sy * (h / 2 + m), sz * (d / 2 + m)).applyQuaternion(q).add(pos));
      })));
      return box;
    }
  }
  const r = store.room || {};
  if (r.width > 0 && r.depth > 0) {
    const hh = r.height > 0 ? r.height : 2400;
    return new THREE.Box3(new THREE.Vector3(-r.width / 2, 0, -r.depth / 2), new THREE.Vector3(r.width / 2, hh, r.depth / 2));
  }
  return null;
}
function clippedGuideEndpoints(guide, box, halfExtent) {
  const o = asVec(guide && guide.origin), dir = normalizeDir(guide && guide.dir);
  if (!o || !dir) return null;
  if (!box) {
    const h = Math.abs(Number(halfExtent) || 1400);
    return { a: add(o, scale(dir, -h)), b: add(o, scale(dir, h)) };
  }
  let tmin = -GUIDE_EXTENT, tmax = GUIDE_EXTENT;
  ['x', 'y', 'z'].forEach((ax) => {
    const lo = box.min[ax], hi = box.max[ax];
    if (Math.abs(dir[ax]) < 1e-9) {
      if (o[ax] < lo || o[ax] > hi) { tmin = 1; tmax = 0; return; }
      return;
    }
    let t1 = (lo - o[ax]) / dir[ax], t2 = (hi - o[ax]) / dir[ax];
    if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
  });
  if (!(tmax > tmin + 1)) {
    const h = 1400;
    return { a: add(o, scale(dir, -h)), b: add(o, scale(dir, h)) };
  }
  return { a: add(o, scale(dir, tmin)), b: add(o, scale(dir, tmax)) };
}
export function guideVisibleEndpoints(guide) { return clippedGuideEndpoints(guide, guideClipBox(guide)); }
function guideLabelText(guide) {
  if (!guide) return '';
  if (guide.type === 'offset' && Number(guide.offset) > 0) return (Math.round(Number(guide.offset) * 10) / 10) + ' mm';
  if (guide.type === 'axis' && guide.axis) return String(guide.axis).toUpperCase();
  return '';
}
function makeGuideLabelSprite(text, at) {
  if (!text || typeof document === 'undefined' || !document.createElement) return null;
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext && canvas.getContext('2d');
    if (!ctx) return null;
    const fontPx = 64, padX = 22, padY = 12;
    ctx.font = 'bold ' + fontPx + 'px system-ui,sans-serif';
    const tw = Math.ceil(ctx.measureText(text).width) || 80;
    canvas.width = Math.max(64, tw + padX * 2);
    canvas.height = fontPx + padY * 2;
    ctx.fillStyle = 'rgba(30,31,36,0.88)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold ' + fontPx + 'px system-ui,sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 3);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, transparent: true }));
    sp.position.copy(at);
    const hMm = 42;
    sp.scale.set(hMm * (canvas.width / canvas.height), hMm, 1);
    sp.renderOrder = 940;
    return sp;
  } catch (e) { return null; }
}

// Jedna prowadnica jako grupa linii kreskowanej. preview=true: pojedyncza linia zawsze widoczna (podglad narzedzia).
export function makeGuideLineObject(guide, opts) {
  const o = opts || {};
  const ep = clippedGuideEndpoints(guide, o.clipBox !== false ? guideClipBox(guide) : null, o.halfExtent);
  if (!ep) return null;
  const geo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(ep.a.x, ep.a.y, ep.a.z),
    new THREE.Vector3(ep.b.x, ep.b.y, ep.b.z)
  ]);
  const g = new THREE.Group();
  const dash = { color: GUIDE_COLOR_HEX, dashSize: o.dashSize || 55, gapSize: o.gapSize || 32, transparent: true, depthWrite: false };
  const addLine = (depthTest, opacity, order) => {
    const mat = new THREE.LineDashedMaterial(Object.assign({}, dash, { opacity, depthTest }));
    const line = new THREE.Line(geo, mat);
    line.computeLineDistances();
    line.renderOrder = order;
    line.userData.baseOpacity = opacity;
    line.userData.baseColor = GUIDE_COLOR_HEX;
    g.add(line);
    return line;
  };
  if (o.preview) {
    g.add(addLine(false, 0.98, 930));
  } else {
    g.add(addLine(o.depthTest !== false, 0.95, 910));
    if (o.ghost !== false) g.add(addLine(false, o.ghostOpacity != null ? o.ghostOpacity : 0.18, 909));
  }
  const lbl = guideLabelText(guide);
  if (lbl) {
    const mid = new THREE.Vector3((ep.a.x + ep.b.x) / 2, (ep.a.y + ep.b.y) / 2, (ep.a.z + ep.b.z) / 2);
    const lineLen = Math.hypot(ep.b.x - ep.a.x, ep.b.y - ep.a.y, ep.b.z - ep.a.z);
    const sprite = makeGuideLabelSprite(lbl, new THREE.Vector3().lerpVectors(new THREE.Vector3(ep.a.x, ep.a.y, ep.a.z), mid, Math.min(1, (lineLen > 1 ? 0.5 : 0))));
    if (sprite) g.add(sprite);
  }
  g.userData.guideId = (guide && guide.id) || '';
  g.children.forEach((ch) => { if (ch && ch.isLine) ch.userData.guideId = g.userData.guideId; });
  return g;
}

// S417: kolor/opactosc linii wg stanu (hover / zaznaczona).
function applyGuideHighlight() {
  if (!group) return;
  group.children.forEach((ch) => {
    const id = ch && ch.userData ? ch.userData.guideId : '';
    const selList = (store.selectedGuideIds || []);
    const selected = !!((hlSelectedId && id === hlSelectedId) || (id && selList.indexOf(id) >= 0)); // S422: multi-zaznaczenie
    const hover = !!(hlHoverId && id === hlHoverId);
    const color = selected ? GUIDE_SELECTED_HEX : (hover ? GUIDE_HOVER_HEX : GUIDE_COLOR_HEX);
    if (ch.children) ch.children.forEach((line) => {
      if (!line || !line.isLine || !line.material) return;
      line.material.color.setHex(color);
      const base = line.userData && line.userData.baseOpacity != null ? line.userData.baseOpacity : 0.95;
      line.material.opacity = (selected || hover) ? Math.max(base, 0.45) : base;
      line.material.needsUpdate = true;
    });
  });
}
export function setGuideHighlight(hoverId, selectedId) {
  hlHoverId = hoverId || null;
  hlSelectedId = selectedId || null;
  applyGuideHighlight();
}
export function getGuideHighlight() { return { hoverId: hlHoverId, selectedId: hlSelectedId }; }

// Synchronizuje grupe prowadnic ze stanem (przebudowa tylko gdy zmienil sie stan lub lista).
export function syncGuides(scene) {
  if (!scene) return null;
  if (!group) {
    group = new THREE.Group();
    group.name = 'guides-group';
    scene.add(group);
  }
  const list = guidesOf(store.state);
  const sig = JSON.stringify(list) + '|' + JSON.stringify(store.selectedGuideIds || []);
  if (sig !== signature) {
    for (let i = group.children.length - 1; i >= 0; i--) {
      const ch = group.children[i];
      group.remove(ch);
      disposeObject(ch);
    }
    guidePickLines = [];
    list.forEach((guide) => {
      const obj = makeGuideLineObject(guide);
      if (obj) { group.add(obj); obj.children.forEach((ch) => { if (ch && ch.isLine) guidePickLines.push(ch); }); }
    });
    signature = sig;
  }
  applyGuideHighlight();
  group.visible = guidesSceneVisible();
  return group;
}

// S422: linie pomocnicze do klikania (raycast).
export function guidePickObjects() { return guidePickLines; }
// Do testow / ewentualnego resetu sceny.
export function getGuidesGroup() { return group; }
export function resetGuidesScene() {
  if (group && group.parent) group.parent.remove(group);
  if (group) disposeObject(group);
  group = null;
  signature = '';
  hlHoverId = null;
  hlSelectedId = null;
  guidePickLines = [];
}
