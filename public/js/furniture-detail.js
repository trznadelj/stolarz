// Okno „Szczegóły mebla”: podgląd 3D (osobny renderer three.js), rozkład, łączniki,
// x-ray, wymiary, miejsca wiercenia + tabele elementów, łączników i otworów.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import * as store from './store.js';
import * as scene from './scene.js';
import * as bom from './bom.js';
import * as i18n from './i18n.js';
import { computeDrilling, HOLE_TYPE_COLORS } from './drilling.js';
import { isConnType } from './connectors.js';
import {
  furnitureTarget, targetBox, explodeOffsets, connectorRows, holeSummary, drillingMarkers, groupPartRows, DETAIL_DEFAULTS
} from './furniture-detail-model.js';
import { furnitureDrawingSVG } from './detail-drawing.js';
import { xrayEdgeGeometry } from './scene-edges.js';
import { xrayConnectorMaterial, XRAY_CONN_SCALE } from './scene-materials.js';
import { tf } from './util.js';
import { fmt1 } from './format.js';

const $ = store.$;
const esc = store.escapeHtml;

let state = null; // aktywna sesja okna (renderer, wpisy podglądu, itd.)

// Nie-liczba → '—'; liczby zaokrąglone do 1 miejsca (wspólny fmt1 z format.js).
const fmt = (v) => (Number.isFinite(Number(v)) ? fmt1(v) : '—');

// ---------- tabele HTML ----------
function partsHTML(grouped) {
  if (!grouped.rows.length) return '<p class="hint">' + esc(i18n.t('fd.noParts')) + '</p>';
  let h = '<table class="bom fd-table"><thead><tr>' +
    '<th>#</th><th>' + esc(i18n.t('fd.col.kind')) + '</th><th>' + esc(i18n.t('fd.col.name')) + '</th>' +
    '<th>' + esc(i18n.t('fd.col.w')) + '</th><th>' + esc(i18n.t('fd.col.h')) + '</th><th>' + esc(i18n.t('fd.col.t')) + '</th>' +
    '<th>' + esc(i18n.t('fd.col.material')) + '</th><th>' + esc(i18n.t('fd.col.edges')) + '</th>' +
    '<th>' + esc(i18n.t('fd.col.qty')) + '</th><th>' + esc(i18n.t('fd.col.area')) + '</th></tr></thead><tbody>';
  grouped.rows.forEach((r, i) => {
    h += '<tr><td>' + (i + 1) + '</td><td>' + esc(r.kind) + '</td><td>' + esc(r.name) + '</td>' +
      '<td>' + fmt(r.w) + '</td><td>' + fmt(r.h) + '</td><td>' + fmt(r.t) + '</td>' +
      '<td>' + esc(r.mat) + '</td><td>' + esc(r.edges || '—') + '</td>' +
      '<td>' + r.qty + '</td><td>' + fmt(r.area) + '</td></tr>';
  });
  h += '</tbody><tfoot><tr><td colspan="8"><b>' + esc(i18n.t('fd.total')) + '</b></td><td><b>' + grouped.totalQty + '</b></td><td><b>' + fmt(grouped.totalArea) + '</b></td></tr></tfoot></table>';
  return h;
}

function connectorsHTML(rows) {
  if (!rows.length) return '<p class="hint">' + esc(i18n.t('fd.noConnectors')) + '</p>';
  let h = '<table class="bom fd-table"><thead><tr>' +
    '<th>' + esc(i18n.t('fd.col.type')) + '</th><th>' + esc(i18n.t('fd.col.sku')) + '</th>' +
    '<th>' + esc(i18n.t('fd.col.size')) + '</th><th>' + esc(i18n.t('fd.col.count')) + '</th></tr></thead><tbody>';
  let total = 0;
  rows.forEach((r) => {
    total += r.count;
    h += '<tr><td>' + esc(r.name) + '</td><td><code>' + esc(r.sku) + '</code></td><td>' + esc(r.dims) + '</td><td>' + r.count + '</td></tr>';
  });
  h += '</tbody><tfoot><tr><td colspan="3"><b>' + esc(i18n.t('fd.total')) + '</b></td><td><b>' + total + '</b></td></tr></tfoot></table>';
  return h;
}

// S337: okucia poza łącznikami (zawiasy, uchwyty, bolce podpółkowe, prowadnice, systemy).
function isFittingRow(r) {
  return !!r && ['confirmat', 'eccentric', 'through'].indexOf(r.key) < 0;
}
function fittingsHTML(rows) {
  const list = (rows || []).filter(isFittingRow);
  if (!list.length) return '<p class="hint">' + esc(i18n.t('fd.noFittings')) + '</p>';
  let h = '<table class="bom fd-table"><thead><tr>' +
    '<th>' + esc(i18n.t('fd.col.name')) + '</th><th>' + esc(i18n.t('fd.col.sku')) + '</th>' +
    '<th>' + esc(i18n.t('fd.col.count')) + '</th></tr></thead><tbody>';
  let total = 0;
  list.forEach((r) => {
    total += Number(r.qty) || 0;
    h += '<tr><td>' + esc(r.name) + '</td><td><code>' + esc(r.sku || '—') + '</code></td><td>' + (Number(r.qty) || 0) + (r.unit ? ' ' + esc(r.unit) : '') + '</td></tr>';
  });
  h += '</tbody><tfoot><tr><td colspan="2"><b>' + esc(i18n.t('fd.total')) + '</b></td><td><b>' + total + '</b></td></tr></tfoot></table>';
  return h;
}

function drillsHTML(summary) {
  if (!summary.rows.length) return '<p class="hint">' + esc(i18n.t('fd.noDrills')) + '</p>';
  let h = '<table class="bom fd-table"><thead><tr>' +
    '<th>' + esc(i18n.t('fd.col.type')) + '</th><th>' + esc(i18n.t('fd.col.dia')) + '</th>' +
    '<th>' + esc(i18n.t('fd.col.depth')) + '</th><th>' + esc(i18n.t('fd.col.count')) + '</th></tr></thead><tbody>';
  summary.rows.forEach((r) => {
    h += '<tr><td>' + esc(r.label) + '</td><td>' + fmt(r.dia) + '</td><td>' + fmt(r.depth) + '</td><td>' + r.count + '</td></tr>';
  });
  h += '</tbody><tfoot><tr><td colspan="3"><b>' + esc(i18n.t('fd.total')) + '</b></td><td><b>' + summary.total + '</b></td></tr></tfoot></table>';
  return h;
}

// ---------- podgląd 3D ----------
function makeTextSprite(text, colorCss, hMm, created) {
  const fontPx = 96, padX = 30, padY = 18;
  const probe = document.createElement('canvas').getContext('2d');
  probe.font = 'bold ' + fontPx + 'px Arial, sans-serif';
  const tw = Math.ceil(probe.measureText(String(text)).width) || 120;
  const c = document.createElement('canvas');
  c.width = Math.max(64, tw + padX * 2); c.height = fontPx + padY * 2;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(255,255,255,0.86)'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.font = 'bold ' + fontPx + 'px Arial, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = colorCss || '#d32f2f';
  ctx.fillText(String(text), c.width / 2, c.height / 2 + 4);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
  created.push(tex);
  const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, transparent: true });
  created.push(mat);
  const sp = new THREE.Sprite(mat);
  const h = hMm || 70;
  sp.scale.set(h * (c.width / c.height), h, 1);
  sp.renderOrder = 1300;
  return sp;
}

function buildDimLine(p1, p2, label, labelPos, k, color, created) {
  const g = new THREE.Group();
  const dir = new THREE.Vector3().subVectors(p2, p1).normalize();
  const len = p1.distanceTo(p2);
  const head = Math.min(len * 0.28, k * 1.25);
  const lm = new THREE.LineBasicMaterial({ color, depthTest: false, depthWrite: false, transparent: true });
  created.push(lm);
  const geo = new THREE.BufferGeometry().setFromPoints([p1.clone().addScaledVector(dir, head), p2.clone().addScaledVector(dir, -head)]);
  created.push(geo);
  const body = new THREE.Line(geo, lm);
  body.renderOrder = 1290; g.add(body);
  const a1 = new THREE.ArrowHelper(dir.clone().negate(), p1.clone().addScaledVector(dir, head), head, color, head, head * 0.5);
  const a2 = new THREE.ArrowHelper(dir, p2.clone().addScaledVector(dir, -head), head, color, head, head * 0.5);
  [a1, a2].forEach((a) => {
    a.traverse((o) => {
      o.renderOrder = 1290;
      if (o.geometry) created.push(o.geometry);
      if (o.material) { created.push(o.material); o.material.depthTest = false; o.material.depthWrite = false; o.material.transparent = true; }
    });
    g.add(a);
  });
  const sp = makeTextSprite(label, '#c62828', k, created);
  sp.position.copy(labelPos);
  g.add(sp);
  return g;
}

function buildDimensions(box, created) {
  const g = new THREE.Group();
  const cx = box.center.x, cy = box.center.y, cz = box.center.z;
  const min = new THREE.Vector3(box.min.x - cx, box.min.y - cy, box.min.z - cz);
  const max = new THREE.Vector3(box.max.x - cx, box.max.y - cy, box.max.z - cz);
  const maxDim = Math.max(box.size.x, box.size.y, box.size.z, 1);
  const off = maxDim * 0.14, k = Math.max(30, maxDim * 0.06), lo = off * 0.6;
  const COL = 0xd32f2f;
  g.add(buildDimLine(new THREE.Vector3(min.x, min.y - off, 0), new THREE.Vector3(max.x, min.y - off, 0), Math.round(box.size.x) + ' mm', new THREE.Vector3(0, min.y - off - lo, 0), k, COL, created));
  g.add(buildDimLine(new THREE.Vector3(max.x + off, min.y, 0), new THREE.Vector3(max.x + off, max.y, 0), Math.round(box.size.y) + ' mm', new THREE.Vector3(max.x + off + lo, 0, 0), k, COL, created));
  g.add(buildDimLine(new THREE.Vector3(min.x - off, 0, min.z), new THREE.Vector3(min.x - off, 0, max.z), Math.round(box.size.z) + ' mm', new THREE.Vector3(min.x - off - lo, 0, 0), k, COL, created));
  g.visible = false;
  return g;
}

// S165: klon elementu do podglądu bez serializowania geometrii z userData.
// Object3D.clone(true) robi JSON.stringify(userData) — BufferGeometry w edgeSourceGeometry
// kopiowałaby się jako ogromny obiekt, a klon traciłby źródło czystych krawędzi.
function clonePreviewNode(src) {
  const ud = src.userData;
  const edgeSrc = ud && ud.edgeSourceGeometry;
  const holeRings = ud && ud.holeRings;
  if (edgeSrc) {
    const clean = Object.assign({}, ud);
    delete clean.edgeSourceGeometry;
    src.userData = clean;
  }
  const c = src.clone(false);
  if (edgeSrc) {
    src.userData = ud;
    c.userData.edgeSourceGeometry = edgeSrc;
  }
  // S180: pierścienie otworów (X-ray) jawnie przeniesione do klonu — obrys płyty + otwory w licu/kieszeni.
  if (holeRings && holeRings.length) c.userData.holeRings = holeRings;
  if (ud && ud.isPanelPlate) c.userData.isPanelPlate = true;
  return c;
}

function clonePreviewTree(src) {
  // S165: linie krawędzi z głównego widoku nie są kopiowane — X-ray tworzy własne, czyste obrysy.
  if (src.userData && src.userData.isEdgeLines) return null;
  const c = clonePreviewNode(src);
  for (const ch of src.children) {
    const cc = clonePreviewTree(ch);
    if (cc) c.add(cc);
  }
  return c;
}

function initPreview(target, box, markers) {
  const overlay = state.overlay;
  const oldCanvas = $('fd-canvas');
  if (!oldCanvas || !oldCanvas.parentElement) return;
  // Świeży canvas przy każdym otwarciu: dispose() woła forceContextLoss() na starym kontekście,
  // a canvas po utracie kontekstu nie da się pewnie ponownie zainicjalizować WebGLRendererem.
  const canvas = document.createElement('canvas');
  canvas.id = 'fd-canvas';
  oldCanvas.parentElement.replaceChild(canvas, oldCanvas);
  const wrap = canvas.parentElement;
  const w = Math.max(300, wrap.clientWidth || 900);
  const h = Math.max(240, wrap.clientHeight || 380);
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  } catch (e) {
    const hint = $('fd-hint');
    if (hint) hint.textContent = i18n.t('fd.previewError');
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h, false);
  renderer.setClearColor(0xe9edf2, 1);
  try { renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0; } catch (e) {}

  const pScene = new THREE.Scene();
  pScene.background = new THREE.Color(0xe9edf2);
  pScene.add(new THREE.HemisphereLight(0xffffff, 0x8d97a5, 1.1));
  pScene.add(new THREE.AmbientLight(0xffffff, 0.35));
  const d1 = new THREE.DirectionalLight(0xffffff, 1.8); d1.position.set(0.8, 1.4, 1.1); pScene.add(d1);
  const d2 = new THREE.DirectionalLight(0xffffff, 0.6); d2.position.set(-1.0, 0.5, -0.8); pScene.add(d2);
  let envRT = null;
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    pScene.environment = envRT.texture;
    if ('environmentIntensity' in pScene) pScene.environmentIntensity = 0.45;
    pmrem.dispose();
  } catch (e) { envRT = null; }

  const camera = new THREE.PerspectiveCamera(35, w / h, 1, 200000);
  const maxDim = Math.max(box.size.x, box.size.y, box.size.z, 1);
  const radius = maxDim * 0.62;
  const fov = (camera.fov * Math.PI) / 180;
  const dist = (radius * 1.35) / Math.sin(fov / 2);
  const dir = new THREE.Vector3(0.85, 0.55, 1.4).normalize();
  camera.position.copy(dir.clone().multiplyScalar(dist));
  camera.near = Math.max(1, dist / 200);
  camera.far = dist * 30;
  camera.updateProjectionMatrix();

  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, 0, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = Math.max(50, radius * 0.2);
  controls.maxDistance = dist * 4;
  controls.update();

  const root = new THREE.Group();
  pScene.add(root);

  const created = [];
  const uniqueMats = [];
  const matCache = new Map();
  const entries = [];
  const entryById = new Map();
  const connMat = new THREE.MeshBasicMaterial({ color: 0xff7a1a, depthTest: false, depthWrite: false, transparent: true, opacity: 0.95 });
  connMat.userData.fdConn = true;
  created.push(connMat);
  // S188: materiały łączników w X-ray podglądu (jaskrawe, bez cieniowania, na wierzchu).
  const xrayConnMats = new Map();
  const xrayConnMat = (kind) => {
    const key = (kind === 'dowel' || kind === 'eccentric' || kind === 'through') ? kind : 'confirmat';
    let mat = xrayConnMats.get(key);
    if (!mat) { mat = xrayConnectorMaterial(key); xrayConnMats.set(key, mat); created.push(mat); }
    return mat;
  };

  const cloneMat = (src, flags) => {
    if (Array.isArray(src)) return src.map((x) => cloneMat(x, flags));
    if (!src) return src;
    if (matCache.has(src.uuid)) return matCache.get(src.uuid);
    const m = src.clone();
    m.userData = Object.assign({}, m.userData, {
      fdOrig: { transparent: !!src.transparent, opacity: src.opacity != null ? src.opacity : 1, depthWrite: src.depthWrite !== false },
      fdConn: !!(flags && flags.conn), fdLine: !!(flags && flags.line)
    });
    matCache.set(src.uuid, m);
    uniqueMats.push(m);
    created.push(m);
    return m;
  };

  target.members.forEach((el) => {
    const srcG = scene.elementGroups.get(el.id);
    if (!srcG) return;
    const isConn = isConnType(el.type);
    const clone = clonePreviewTree(srcG);
    if (!clone) return;
    clone.position.set(0, 0, 0);
    clone.visible = true;
    clone.traverse((o) => { if (o !== clone) o.visible = true; });
    const meshes = [];
    clone.traverse((o) => {
      if (o !== clone && o.isMesh) meshes.push(o);
      if (o.material) {
        const isMesh = !!o.isMesh;
        o.material = cloneMat(o.material, { conn: isConn && isMesh, line: !isMesh });
      }
    });
    const tr = el.transform || {};
    const base = new THREE.Vector3((tr.x || 0) - box.center.x, (tr.y || 0) - box.center.y, (tr.z || 0) - box.center.z);
    const anchor = new THREE.Group();
    anchor.position.copy(base);
    anchor.add(clone);
    root.add(anchor);
    const entry = { el, anchor, clone, base, isConnector: isConn, meshes };
    entries.push(entry);
    entryById.set(el.id, entry);
  });

  const baseExplode = explodeOffsets(target.members, 1);

  // Wymiary
  const dimGroup = buildDimensions(box, created);
  root.add(dimGroup);

  // Markery otworów (dzieci kotwic elementów → jadą z rozkładem)
  const drillMeshes = [];
  const markerGeo = new Map();
  const markerMat = new Map();
  markers.forEach((mk) => {
    const en = entryById.get(mk.elId);
    if (!en || en.isConnector) return;
    const rad = Math.max(6, (mk.dia || 5) * 0.55);
    const gkey = rad.toFixed(1);
    let geo = markerGeo.get(gkey);
    if (!geo) { geo = new THREE.SphereGeometry(rad, 14, 10); markerGeo.set(gkey, geo); created.push(geo); }
    const col = HOLE_TYPE_COLORS[mk.type] || '#ff5cc8';
    let mat = markerMat.get(col);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(col), depthTest: false, depthWrite: false, transparent: true, opacity: 0.95 });
      markerMat.set(col, mat); created.push(mat);
    }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(mk.pos[0], mk.pos[1], mk.pos[2]);
    mesh.renderOrder = 1200;
    mesh.visible = false;
    // S209: marker w układzie PŁYTY — musi być dzieckiem klonu z obrotem elementu
    // (boki mają ry=90°, dno/wierzch rx=-90°); wcześniej wisiał na nieobróconej kotwicy i „uciekał” w bok.
    en.clone.add(mesh);
    drillMeshes.push(mesh);
  });

  // Krawędzie dla x-ray (tworzone leniwie)
  const edgeMat = new THREE.LineBasicMaterial({ color: 0x0b2239, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false });
  edgeMat.userData.fdEdge = true;
  created.push(edgeMat);
  // S209: krawędzie w widoku bryły (domyślnie WŁĄCZONE w szczegółach) — czyste obrysy płyt,
  // z testem głębokości, więc ukryte krawędzie nie prześwitują (jak tryb „Krawędzie” w głównym widoku).
  const edgeMatSolid = new THREE.LineBasicMaterial({ color: 0x15171a, transparent: true, opacity: 0.92, depthTest: true, depthWrite: false });
  edgeMatSolid.userData.fdEdge = true;
  created.push(edgeMatSolid);
  function ensureEdges(o) {
    if (o.userData.fdEdges || !o.geometry) return;
    // S165: tylko obrysy płyt z geometrii bazowej (przed CSG) — bez triangulacji i bez oklein/okuć.
    const eg = xrayEdgeGeometry(o);
    if (!eg) return;
    created.push(eg);
    const line = new THREE.LineSegments(eg, edgeMat);
    line.renderOrder = 950;
    line.visible = false;
    line.userData.fdEdgeLine = true;
    o.add(line);
    o.userData.fdEdges = line;
  }

  state.renderer = renderer;
  state.controls = controls;
  state.previewScene = pScene;
  state.camera = camera;
  state.root = root;
  state.entries = entries;
  state.baseExplode = baseExplode;
  state.uniqueMats = uniqueMats;
  state.connMat = connMat;
  state.created = created;
  state.envRT = envRT;
  state.dimGroup = dimGroup;
  state.drillMeshes = drillMeshes;
  state.canvas = canvas;
  state.onResize = () => {
    if (!state || !state.renderer) return;
    const ww = Math.max(300, wrap.clientWidth || 900), hh = Math.max(240, wrap.clientHeight || 380);
    state.renderer.setSize(ww, hh, false);
    state.camera.aspect = ww / hh;
    state.camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', state.onResize);

  state.setExplode = (pct) => {
    if (!state) return;
    const f = Math.max(0, Math.min(100, Number(pct) || 0)) / 100;
    state.entries.forEach((en) => {
      const off = state.baseExplode[en.el.id] || { x: 0, y: 0, z: 0 };
      en.anchor.position.set(en.base.x + off.x * f, en.base.y + off.y * f, en.base.z + off.z * f);
    });
  };
  // S188: wspólny wygląd łączników — X-ray ma priorytet nad "Łączniki", potem oryginalne materiały.
  state.applyConnectorLook = () => {
    if (!state) return;
    const xr = !!state.xrayOn, cOn = !!state.connectorsOn;
    state.entries.forEach((en) => {
      if (!en.isConnector) return;
      en.anchor.visible = xr || cOn;
      en.anchor.scale.setScalar(xr ? 1 : (cOn ? 1.8 : 1));
      en.meshes.forEach((m) => {
        if (!m.userData.fdOrigMat) m.userData.fdOrigMat = m.material;
        if (xr) {
          m.material = xrayConnMat(m.userData && m.userData.isDowel ? 'dowel' : en.el.type);
          m.renderOrder = 1100;
          m.scale.setScalar(en.anchor.scale.x * XRAY_CONN_SCALE);
          m.visible = true;
        } else if (cOn) {
          m.material = state.connMat;
          m.renderOrder = 1100;
          m.scale.setScalar(1);
          m.visible = true;
        } else {
          m.material = m.userData.fdOrigMat;
          m.renderOrder = 0;
          m.scale.setScalar(1);
        }
      });
    });
  };
  state.applyConnectors = (on) => {
    if (!state) return;
    state.connectorsOn = !!on;
    state.applyConnectorLook();
  };
  // S209: wspólny wygląd linii krawędzi — X-ray ma priorytet (granatowe, bez testu głębokości),
  // inaczej czarne obrysy z testem głębokości (tryb „Krawędzie”, domyślnie włączony w szczegółach).
  const applyEdgeLook = () => {
    if (!state) return;
    const xr = !!state.xrayOn, ed = !!state.edgesOn;
    state.entries.forEach((en) => {
      if (en.isConnector) return;
      en.clone.traverse((o) => {
        if (!o.isMesh) return;
        ensureEdges(o);
        const line = o.userData.fdEdges;
        if (!line) return;
        line.material = xr ? edgeMat : edgeMatSolid;
        line.visible = xr || ed;
      });
    });
  };
  state.applyEdges = (on) => {
    if (!state) return;
    state.edgesOn = !!on;
    applyEdgeLook();
  };
  state.applyXray = (on) => {
    if (!state) return;
    state.xrayOn = !!on;
    state.applyConnectorLook();
    state.uniqueMats.forEach((m) => {
      if (m.userData.fdConn || m.userData.fdLine || !m.userData.fdOrig) return;
      const o = m.userData.fdOrig;
      m.transparent = on ? true : o.transparent;
      m.opacity = on ? 0.35 : o.opacity;
      m.depthWrite = on ? false : o.depthWrite;
      m.needsUpdate = true;
    });
    applyEdgeLook();
  };
  state.applyDimensions = (on) => { if (state) state.dimGroup.visible = !!on; };
  state.applyDrills = (on) => { if (state) state.drillMeshes.forEach((m) => { m.visible = !!on; }); };

  // S209: krawędzie domyślnie ON (niezależnie od trybu Mebel w głównym widoku).
  applyEdgeLook();

  const loop = () => {
    if (!state || state.loopId !== loopId) return;
    if (state.overlay.classList.contains('hidden')) { dispose(); return; }
    state.raf = requestAnimationFrame(loop);
    state.controls.update();
    state.renderer.render(state.previewScene, state.camera);
  };
  const loopId = {};
  state.loopId = loopId;
  loop();
}

// ---------- cykl życia okna ----------
export function dispose() {
  if (!state) return;
  const s = state;
  state = null;
  if (s.raf) { try { cancelAnimationFrame(s.raf); } catch (e) {} }
  if (s.onResize) window.removeEventListener('resize', s.onResize);
  if (s.onKey) window.removeEventListener('keydown', s.onKey);
  if (s.controls) { try { s.controls.dispose(); } catch (e) {} }
  if (s.created) s.created.forEach((x) => { try { if (x && x.dispose) x.dispose(); } catch (e) {} });
  if (s.envRT) { try { s.envRT.dispose(); } catch (e) {} }
  if (s.renderer) { try { s.renderer.dispose(); if (s.renderer.forceContextLoss) s.renderer.forceContextLoss(); } catch (e) {} }
  if (s.overlay) s.overlay.classList.add('hidden');
  const cbs = ['fd-xray', 'fd-connectors', 'fd-dimensions', 'fd-drills', 'fd-edges', 'fd-explode'];
  cbs.forEach((id) => { const el = $(id); if (el) { el.onchange = null; el.oninput = null; } });
  ['fd-tab-3d', 'fd-tab-2d'].forEach((id) => { const el = $(id); if (el) el.onclick = null; });
}

export function open(selectedId) {
  const overlay = $('overlay-furniture-detail');
  if (!overlay) return false;
  const target = furnitureTarget(store.state.elements, store.state.groups, selectedId || store.selectedId);
  if (!target || !target.members.length) return false;
  dispose();

  const box = targetBox(target.members) || { min: { x: 0, y: 0, z: 0 }, max: { x: 0, y: 0, z: 0 }, center: { x: 0, y: 0, z: 0 }, size: { x: 0, y: 0, z: 0 } };
  const scope = new Set(target.members.map((m) => m.id));
  let partsData = { rows: [], totalQty: 0, totalArea: 0 };
  try {
    const b = bom.computeBOM(scope);
    partsData = groupPartRows((b.rows || []).filter((r) => r.elId && scope.has(r.elId)));
  } catch (e) { console.warn('fd bom:', e); }
  const connRows = connectorRows(target.members);
  let fittingRows = [];
  try { fittingRows = bom.fittingsList(scope) || []; } catch (e) { console.warn('fd fittings:', e); }
  let drillMap = {};
  try { drillMap = computeDrilling(store.state.elements, scope, { groups: store.state.groups, handleMode: (store.getEffectiveHandleMode ? store.getEffectiveHandleMode() : store.state.handleMode) }); } catch (e) { console.warn('fd drilling:', e); }
  const holes = holeSummary(drillMap, target.members, i18n.getLang());
  const markers = drillingMarkers(drillMap, target.members);
  let drawingSvg = '';
  try { drawingSvg = furnitureDrawingSVG(target.members, { name: target.name, drillMap }); } catch (e) { console.warn('fd drawing:', e); }

  const title = $('fd-title');
  if (title) title.textContent = i18n.t(target.isGroup ? 'fd.title' : 'fd.titleElement') + ' — ' + target.name;
  const partsWrap = $('fd-parts');
  const partsTitle = partsWrap && partsWrap.parentElement ? partsWrap.parentElement.querySelector('summary span') : null;
  if (partsTitle) partsTitle.textContent = i18n.t(target.isGroup ? 'fd.parts' : 'fd.partsSingle');
  const summary = $('fd-summary');
  if (summary) {
    summary.innerHTML = esc(tf('fd.summary', {
      name: target.name,
      w: Math.round(box.size.x), h: Math.round(box.size.y), d: Math.round(box.size.z),
      parts: partsData.rows.length, qty: partsData.totalQty,
      connectors: connRows.reduce((s, r) => s + r.count, 0),
      holes: holes.total
    }));
  }
  const pEl = $('fd-parts'); if (pEl) pEl.innerHTML = partsHTML(partsData);
  const cEl = $('fd-connectors-table'); if (cEl) cEl.innerHTML = connectorsHTML(connRows);
  const fEl = $('fd-fittings-table'); if (fEl) fEl.innerHTML = fittingsHTML(fittingRows);
  const dEl = $('fd-drills-table'); if (dEl) dEl.innerHTML = drillsHTML(holes);
  const drEl = $('fd-drawing'); if (drEl) drEl.innerHTML = drawingSvg;
  const cc = $('fd-connectors-count'); if (cc) cc.textContent = '(' + connRows.reduce((s, r) => s + r.count, 0) + ')';
  const fc = $('fd-fittings-count'); if (fc) fc.textContent = '(' + fittingRows.filter(isFittingRow).reduce((s, r) => s + (Number(r.qty) || 0), 0) + ')';
  const dc = $('fd-drills-count'); if (dc) dc.textContent = '(' + holes.total + ')';

  const hint = $('fd-hint'); if (hint) hint.textContent = i18n.t('fd.hint');
  ['fd-xray', 'fd-connectors', 'fd-dimensions', 'fd-drills', 'fd-edges'].forEach((id) => { const cb = $(id); if (cb) cb.checked = false; });
  // S209: krawędzie w szczegółach domyślnie WŁĄCZONE (niezależnie od trybu Mebel).
  const edgesCb = $('fd-edges'); if (edgesCb) edgesCb.checked = !!DETAIL_DEFAULTS.edges;
  const sl = $('fd-explode'); if (sl) sl.value = '0';
  const out = $('fd-explode-val'); if (out) out.textContent = '0%';

  overlay.classList.remove('hidden');
  state = { overlay, entries: [], drillMeshes: [], targetName: target.name, edgesOn: !!DETAIL_DEFAULTS.edges, view: DETAIL_DEFAULTS.view || '3d' };

  const bindToggle = (id, fn) => {
    const cb = $(id);
    if (!cb) return;
    cb.onchange = () => { if (state && state[fn]) state[fn](cb.checked); };
  };
  bindToggle('fd-xray', 'applyXray');
  bindToggle('fd-connectors', 'applyConnectors');
  bindToggle('fd-dimensions', 'applyDimensions');
  bindToggle('fd-drills', 'applyDrills');
  bindToggle('fd-edges', 'applyEdges');
  // S209: przełącznik widoku 3D ↔ rysunek techniczny 2D (zakładki w nagłówku).
  const setView = (v) => {
    const mode = v === '2d' ? '2d' : '3d';
    if (state) state.view = mode;
    const body = overlay.querySelector('.fd-body');
    if (body) {
      body.classList.toggle('fd-mode-2d', mode === '2d');
      // przełączenie na rysunek 2D pokazuje go od góry (także na telefonie po przewinięciu sekcji)
      if (mode === '2d') body.scrollTop = 0;
    }
    [['fd-tab-3d', mode === '3d'], ['fd-tab-2d', mode === '2d']].forEach(([id, on]) => {
      const b = $(id);
      if (!b) return;
      b.classList.toggle('active', !!on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    if (mode === '3d' && state && state.onResize) state.onResize();
  };
  [['fd-tab-3d', '3d'], ['fd-tab-2d', '2d']].forEach(([id, v]) => {
    const b = $(id);
    if (b) b.onclick = () => setView(v);
  });
  setView(DETAIL_DEFAULTS.view || '3d');
  const slider = $('fd-explode');
  if (slider) {
    slider.oninput = () => {
      const v = Number(slider.value) || 0;
      const o = $('fd-explode-val'); if (o) o.textContent = Math.round(v) + '%';
      if (state && state.setExplode) state.setExplode(v);
    };
  }
  const closeBtn = overlay.querySelector('.close');
  if (closeBtn) closeBtn.onclick = () => dispose();
  overlay.onpointerdown = (e) => { if (e.target === overlay) dispose(); };
  state.onKey = (e) => { if (e.key === 'Escape' && state && !state.overlay.classList.contains('hidden')) dispose(); };
  window.addEventListener('keydown', state.onKey);

  initPreview(target, box, markers);
  return true;
}

export function close() { dispose(); }

export function isOpen() { return !!state && !state.overlay.classList.contains('hidden'); }

// Stan podglądu do testów/smoke.
export function debugInfo() {
  if (!state) return { open: false };
  const entries = state.entries || [];
  const baseExp = state.baseExplode || {};
  let displaced = 0, transparent = 0, connectorEntries = 0, connectorVisible = 0;
  entries.forEach((en) => {
    const off = baseExp[en.el.id];
    if (off && en.anchor && en.anchor.position) {
      const bx = en.base.x, by = en.base.y, bz = en.base.z;
      const d = Math.hypot(en.anchor.position.x - bx, en.anchor.position.y - by, en.anchor.position.z - bz);
      if (d > 1) displaced++;
    }
    if (en.isConnector) { connectorEntries++; if (en.anchor.visible) connectorVisible++; }
  });
  (state.uniqueMats || []).forEach((m) => {
    if (m.userData && m.userData.fdOrig && m.userData.fdOrig.transparent === false && m.transparent && m.opacity <= 0.4 && !m.userData.fdConn) transparent++;
  });
  let edgesVisible = 0;
  entries.forEach((en) => { if (en.isConnector) return; en.clone.traverse((o) => { if (o.userData && o.userData.fdEdges && o.userData.fdEdges.visible) edgesVisible++; }); });
  const dimVisible = !!(state.dimGroup && state.dimGroup.visible);
  const drillVisible = (state.drillMeshes || []).filter((m) => m.visible).length;
  return {
    open: isOpen(),
    target: state.targetName || '',
    entries: entries.length,
    connectorEntries, connectorVisible,
    displaced,
    transparent, edgesVisible,
    dimensionsVisible: dimVisible,
    drillMarkers: (state.drillMeshes || []).length,
    drillVisible,
    edgesOn: !!state.edgesOn,
    view: state.view || '3d',
    explorePct: (() => { const sl = $('fd-explode'); return sl ? Number(sl.value) : 0; })(),
    canvas: state.canvas ? { w: state.canvas.width, h: state.canvas.height } : null,
    renderer: !!state.renderer
  };
}
