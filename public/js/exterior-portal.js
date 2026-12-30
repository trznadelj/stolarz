// S422: otoczenie (scene-exterior: niebo/drzewa/krzewy/płot) widoczne TYLKO przez okna — portale stencil.
// Poza obszarem okien otoczenie nie jest rysowane → tło neutralne (jednolity kolor). Działa w normal/photo (composer),
// dzień/noc; widok z zewnątrz w edycji działa (ściany + okna z widokiem na zewnątrz przez szybę).
import * as THREE from 'three';
import * as store from './store.js';
import { windowDims } from './window-types.js';

export const PORTAL_GROUP_NAME = 'exterior-portals';
export const PORTAL_STENCIL_REF = 1;

// Prostokąty okien w ścianach (front/back/left/right) — układ świata (mm).
export function windowPortalQuads(openings, room) {
  const w = (room && Number(room.width)) || 3000, d = (room && Number(room.depth)) || 4000;
  const out = [];
  (openings || []).forEach((o) => {
    if (!o || o.type !== 'window') return;
    const wd = windowDims(o);
    const ww = Number(wd.w) || 0, wh = Number(wd.h) || 0, sill = Number(wd.sill) || 0;
    if (!(ww > 0 && wh > 0)) return;
    const pos = Number.isFinite(Number(o.pos)) ? Number(o.pos) : 0.5;
    const c = pos - 0.5;
    const wall = (o.wall === 'left' || o.wall === 'right' || o.wall === 'back') ? o.wall : 'front';
    const alongX = wall === 'front' || wall === 'back';
    const cx = alongX ? c * w : (wall === 'left' ? -w / 2 : w / 2);
    const cz = alongX ? (wall === 'front' ? d / 2 : -d / 2) : c * d;
    out.push({ id: o.id || null, kind: 'window', wall, cx, cz, w: ww, h: wh, y: sill + wh / 2, alongX });
  });
  return out;
}

// Okna dachowe (typ 'roof') na skosie — jak w scene.js (mkSlopedCeiling): lokalny układ skosu (s wzdłuż, z w poprzek).
export function roofPortalQuads(openings, room, slope, slopeAngleDeg) {
  const roofs = (openings || []).filter((o) => o && o.type === 'roof');
  if (!roofs.length) return [];
  const w = (room && Number(room.width)) || 3000;
  const d = (room && Number(room.depth)) || 4000;
  const hh = (room && Number(room.height)) || 2500;
  const slopeDrop = Math.min(Number(slope) || 0, hh - 200);
  if (!(slopeDrop > 0)) return [];
  const ang = Math.max(5, Math.min(85, Number(slopeAngleDeg) || 40)) * Math.PI / 180;
  const slopeRun = slopeDrop / Math.tan(ang);
  let L, angle, cx, cy;
  if (slopeRun >= w) { L = Math.sqrt(w * w + slopeDrop * slopeDrop); angle = Math.atan2(slopeDrop, w); cx = 0; cy = hh - slopeDrop / 2; }
  else { L = Math.sqrt(slopeRun * slopeRun + slopeDrop * slopeDrop); angle = Math.atan2(slopeDrop, slopeRun); cx = w / 2 - slopeRun / 2; cy = hh - slopeDrop / 2; }
  const sorted = roofs.slice().sort((a, b) => ((a.pos || 0.5) - (b.pos || 0.5)));
  const wins = [];
  const roofWinH = Math.max(240, Math.min(1000, L - 200));
  if (sorted.length === 1) {
    const o = sorted[0];
    const roofWinW = Math.max(400, Math.min(780, d - 300));
    const c = (o.pos || 0.5) * (L - roofWinH);
    const s0 = -L / 2 + c, s1 = s0 + roofWinH;
    wins.push({ o, s0, s1, z0: -roofWinW / 2, z1: roofWinW / 2 });
  } else {
    const n = sorted.length, gap = 200, margin = 140;
    const roofWinW = Math.max(400, Math.min(780, (d - 2 * margin - (n - 1) * gap) / n));
    const total = n * roofWinW + (n - 1) * gap;
    const zStart = -total / 2;
    const s0 = -L / 2 + (L - roofWinH) / 2, s1 = s0 + roofWinH;
    for (let k = 0; k < n; k++) { const z0 = zStart + k * (roofWinW + gap); wins.push({ o: sorted[k], s0, s1, z0, z1: z0 + roofWinW }); }
  }
  return wins.map((win) => ({
    id: (win.o && win.o.id) || null, kind: 'roof',
    sMid: (win.s0 + win.s1) / 2, zMid: (win.z0 + win.z1) / 2, w: win.s1 - win.s0, h: win.z1 - win.z0,
    slope: { cx, cy, angle }
  }));
}

function maskMaterial() {
  return new THREE.MeshBasicMaterial({
    colorWrite: false, depthWrite: false, depthTest: false, side: THREE.DoubleSide, fog: false, toneMapped: false,
    stencilWrite: true, stencilRef: PORTAL_STENCIL_REF, stencilFunc: THREE.AlwaysStencilFunc,
    stencilFail: THREE.ReplaceStencilOp, stencilZFail: THREE.ReplaceStencilOp, stencilZPass: THREE.ReplaceStencilOp
  });
}

export function buildPortalMask(openings, room, opts) {
  const o = opts || {};
  const group = new THREE.Group();
  group.name = PORTAL_GROUP_NAME;
  const mat = maskMaterial();
  windowPortalQuads(openings, room).forEach((q) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(q.w, q.h), mat);
    m.position.set(q.cx, q.y, q.cz);
    if (!q.alongX) m.rotation.y = Math.PI / 2;
    m.renderOrder = -1000;
    m.frustumCulled = false;
    m.userData.isExteriorPortal = true;
    m.userData.portalKind = 'window';
    group.add(m);
  });
  roofPortalQuads(openings, room, o.slope, o.slopeAngle).forEach((q) => {
    const sg = new THREE.Group();
    sg.position.set(q.slope.cx, q.slope.cy, 0);
    sg.rotation.z = -q.slope.angle;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(q.w, q.h), mat);
    m.rotation.x = -Math.PI / 2; // płaszczyzna skosu (lokalne x–z), normalna w górę skosu
    m.position.set(q.sMid, 0, q.zMid);
    m.renderOrder = -1000;
    m.frustumCulled = false;
    m.userData.isExteriorPortal = true;
    m.userData.portalKind = 'roof';
    sg.add(m);
    group.add(sg);
  });
  return group;
}

// Materiały otoczenia: test stencil (Equal 1) — rysowane tylko w obszarze portali okien.
export function applyExteriorStencil(root) {
  if (!root || !root.traverse) return 0;
  const seen = new Set();
  let n = 0;
  root.traverse((o) => {
    if (!o || !o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    mats.forEach((m) => {
      if (!m || seen.has(m)) return;
      seen.add(m);
      m.stencilWrite = true;
      m.stencilRef = PORTAL_STENCIL_REF;
      m.stencilFunc = THREE.EqualStencilFunc;
      m.stencilFail = THREE.KeepStencilOp;
      m.stencilZFail = THREE.KeepStencilOp;
      m.stencilZPass = THREE.KeepStencilOp;
      m.needsUpdate = true;
      n++;
    });
  });
  return n;
}

export function exteriorStencilActive(root) {
  let ok = false;
  if (root && root.traverse) root.traverse((o) => { const m = o && o.material; if (m && m.stencilWrite && m.stencilFunc === THREE.EqualStencilFunc) ok = true; });
  return ok;
}

let portalGroup = null;
let portalSig = '';
let portalScene = null;

// Synchronizuje maskę portali ze stanem okien/pokoju i widocznością otoczenia (wołane w pętli renderu).
export function syncExteriorPortal(worldScene, exteriorGroup) {
  if (!worldScene) return null;
  portalScene = worldScene;
  if (!portalGroup || portalGroup.parent !== worldScene) {
    if (portalGroup && portalGroup.parent) portalGroup.parent.remove(portalGroup);
    portalGroup = null;
    portalSig = '';
  }
  const sig = JSON.stringify({
    w: windowPortalQuads(store.openings || [], store.room || {}),
    r: roofPortalQuads(store.openings || [], store.room || {}, (store.slope || 0), store.slopeAngle)
  });
  if (!portalGroup || sig !== portalSig) {
    if (portalGroup && portalGroup.parent) portalGroup.parent.remove(portalGroup);
    portalGroup = buildPortalMask(store.openings || [], store.room || {}, { slope: store.slope || 0, slopeAngle: store.slopeAngle });
    worldScene.add(portalGroup);
    portalSig = sig;
  }
  const vis = !!(exteriorGroup && exteriorGroup.visible);
  portalGroup.visible = vis;
  return portalGroup;
}

export function getPortalGroup() { return portalGroup; }
export function resetExteriorPortal() {
  if (portalGroup && portalGroup.parent) portalGroup.parent.remove(portalGroup);
  portalGroup = null; portalSig = ''; portalScene = null;
}
