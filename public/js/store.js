import { t } from './i18n.js';
// Wspólny stan, narzędzia, fabryki elementów, undo/redo.
export const UNITS = 'mm';
// Tryb demo: ustawiane na true przez workflow GitHub Pages (statyczna wersja).
export const DEMO = false;

export const HW_NAMES = {
  confirmat: 'Konfirmat',
  eccentric: 'Mimośród',
  hinge: 'Zawias',
  suspension: 'Zawieszenie',
  cargo: 'System cargo'
};

export const DEFAULT_MATERIALS = [
  // Uni / gładkie (płyta laminowana 18 mm)
  { id: 'm-white18', name: 'Biała', thickness: 18, kind: 'plain', color: '#f2f1ec', price: 95 },
  { id: 'm-whitegloss18', name: 'Biały połysk', thickness: 18, kind: 'plain', color: '#f8f8f6', price: 135 },
  { id: 'm-cream18', name: 'Kremowa', thickness: 18, kind: 'plain', color: '#e9ddc6', price: 95 },
  { id: 'm-grey18', name: 'Szara', thickness: 18, kind: 'plain', color: '#b9b9b7', price: 105 },
  { id: 'm-grafit18', name: 'Grafit', thickness: 18, kind: 'plain', color: '#5b5f66', price: 115 },
  { id: 'm-anthracite18', name: 'Antracyt', thickness: 18, kind: 'plain', color: '#3a3d42', price: 115 },
  { id: 'm-black18', name: 'Czarny mat', thickness: 18, kind: 'plain', color: '#1c1d20', price: 120 },
  // Dekory drewna
  { id: 'm-sonoma18', name: 'Dąb Sonoma', thickness: 18, kind: 'wood', color: '#d9b98c', price: 130 },
  { id: 'm-oak-natural18', name: 'Dąb Naturalny', thickness: 18, kind: 'wood', color: '#c9a06a', price: 125 },
  { id: 'm-oak-rustic18', name: 'Dąb Rustykalny', thickness: 18, kind: 'wood', color: '#a67c50', price: 130 },
  { id: 'm-oak-sherwood18', name: 'Dąb Sherwood', thickness: 18, kind: 'wood', color: '#8a6a48', price: 135 },
  { id: 'm-buk18', name: 'Buk Bawaria', thickness: 18, kind: 'wood', color: '#d2a268', price: 125 },
  { id: 'm-ash18', name: 'Jesion', thickness: 18, kind: 'wood', color: '#d6c4a4', price: 120 },
  { id: 'm-walnut18', name: 'Orzech', thickness: 18, kind: 'wood', color: '#6b4f36', price: 140 },
  { id: 'm-wenge18', name: 'Wenge', thickness: 18, kind: 'wood', color: '#4a3a30', price: 145 },
  // Kamień / beton
  { id: 'm-concrete18', name: 'Beton', thickness: 18, kind: 'plain', color: '#b0ada6', price: 125 },
  { id: 'm-marble18', name: 'Marmur', thickness: 18, kind: 'plain', color: '#e8e6e0', price: 160 },
  // Płyta cienka
  { id: 'm-mdf3', name: 'MDF 3 mm', thickness: 3, kind: 'plain', color: '#cdc5b6', price: 40 },
  // Szkło
  { id: 'm-glass4', name: 'Szkło', thickness: 4, kind: 'glass', color: '#bcd4de', price: 90 },
  // Lustro
  { id: 'm-mirror', name: 'Lustro', thickness: 4, kind: 'mirror', color: '#c8ccd4', price: 120 },
  // Tkaniny (tapicerka, materace, pościel)
  { id: 'm-fabric-grey', name: 'Tkanina szara', thickness: 18, kind: 'plain', color: '#8e939b', price: 70 },
  { id: 'm-fabric-beige', name: 'Tkanina beżowa', thickness: 18, kind: 'plain', color: '#cfc2ad', price: 70 },
  { id: 'm-fabric-dark', name: 'Tkanina grafitowa', thickness: 18, kind: 'plain', color: '#4a4e55', price: 75 }
];

export const $ = (id) => document.getElementById(id);

export function newId(prefix) { return (prefix || 'e') + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
export function clone(o) { return JSON.parse(JSON.stringify(o)); }
export function round(n, d) { const m = Math.pow(10, d || 2); return Math.round(n * m) / m; }
export function escapeHtml(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

export let state = null;
export let selectedId = null;
export let undoStack = [];
export let redoStack = [];
let undoLabels = [];
let redoLabels = [];
export let multiSelect = [];
export let xray = false;
export let gridSize = 1;
export let layer = 'all'; // (legacy) filtr warstwy wyboru
export const LAYER_IDS = ['panels', 'doors', 'joints', 'decor'];
export let layers = {
  panels: { visible: true, selectable: true },
  doors: { visible: true, selectable: true },
  joints: { visible: false, selectable: true },
  decor: { visible: true, selectable: true }
};
export function layerOfElement(el) {
  const t = el && el.type;
  if (t === 'door') return 'doors';
  if (t === 'confirmat' || t === 'eccentric') return 'joints';
  if (t === 'model' || t === 'appliance' || t === 'decor' || t === 'decoration') return 'decor';
  return 'panels';
}
export function setLayerProp(id, prop, val) {
  if (!layers[id] || (prop !== 'visible' && prop !== 'selectable')) return;
  layers[id][prop] = !!val;
}
export function setLayers(next) {
  const base = { panels: true, doors: true, joints: false, decor: true };
  LAYER_IDS.forEach((id) => {
    const src = next && next[id] ? next[id] : {};
    layers[id] = {
      visible: src.visible !== undefined ? !!src.visible : base[id],
      selectable: src.selectable !== undefined ? !!src.selectable : true
    };
  });
}
export let collisionResist = true;
export let snapEnabled = true; // przyciąganie do krawędzi sąsiadów
export let workMode = 'construction'; // 'construction' | 'furniture' | 'presentation'
export let tool = 'move'; // 'move' | 'resize' — narzędzie aktywne (przesuń / rozciągnij)
export let edgeHighlight = false;
export let bwMode = false; // tryb czarno-bialy (szkic techniczny) — pass w scene.js
export let showFurnitureDims = false; // wymiary mebli w rzutach (izo/góra/przód/bok) w trybie Ustawianie
export let pickedGroup = true;
export let room = { width: 3000, height: 2500, depth: 4000 };
export let showRoom = true;
export let wallColor = '#e9e3d6';
export let floorColor = '#b07a45'; // kolor podłogi (deski lub płytki)
export let floorType = 'planks'; // 'planks' | 'tiles'
export let wallBand = { enabled: false, height: 1200, color: '#a8c8d8' };
export let baseboard = { enabled: true, height: 80, color: '#e8e2d6' }; // listwy przypodłogowe (domyślnie włączone)
export let slope = 0; // skos sufitu (spadek w mm od jednej ściany do drugiej)
export let slopeAngle = 40; // kąt skosu (stopnie) — dla skosu łamanego (poddasze)
export let sun = { enabled: true, north: 0, hour: 12, day: 172 };
export let token = (typeof localStorage !== 'undefined' && localStorage.getItem('stolarz_token')) || null;
export let username = (typeof localStorage !== 'undefined' && localStorage.getItem('stolarz_user')) || null;

export const hooks = { afterStateChange: () => {}, afterProjectLoad: () => {}, refreshProps: () => {}, deleteSelected: () => {}, ungroup: () => {}, deleteAssembly: () => {} };

export function getEl(id) { return state && state.elements ? state.elements.find((e) => e.id === id) || null : null; }
export function getGroup(id) { return state && state.groups ? state.groups.find((g) => g.id === id) || null : null; }
export function materialDef(id) { return state && state.materials ? state.materials.find((m) => m.id === id) || state.materials[0] : null; }
// Materiały z rysunkiem drewna mają kierunek słojów; płyty jednolite (plain/glass/mirror) — nie.
export function materialHasGrain(md) { return !!(md && md.kind === 'wood'); }

export function emptyState(name) {
  return {
    version: 1,
    name: name || 'Nowy projekt',
    units: UNITS,
    materials: clone(DEFAULT_MATERIALS),
    elements: [],
    hardware: [],
    groups: []
  };
}

export function newPanel(over) {
  return Object.assign({
    id: newId(), type: 'panel', name: 'Płyta',
    width: 600, height: 400, thickness: 18,
    materialId: DEFAULT_MATERIALS[0].id, grain: 0,
    edgeBanding: { top: true, bottom: true, left: false, right: false },
    transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }
  }, over || {});
}
export function newDoor(over) {
  return Object.assign({
    id: newId(), type: 'door', name: 'Drzwi',
    width: 500, height: 700, thickness: 18,
    materialId: DEFAULT_MATERIALS[0].id, grain: 0,
    hingeCount: 2, hingeSide: 'left', hingeModel: 'blum-clip', hingeType: 'cup', handle: true, handleModel: 'bar-128-black',
    edgeBanding: { top: false, bottom: false, left: false, right: true },
    transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }
  }, over || {});
}
export function newDrawer(over) {
  return Object.assign({
    id: newId(), type: 'drawer', name: 'Szuflada',
    width: 500, height: 150, depth: 400, frontThickness: 18, boardThickness: 18, bottomThickness: 16, runner: 'lm-rolkowa', connector: 'confirmat', handle: true, handleModel: 'bar-128-black',
    materialId: DEFAULT_MATERIALS[0].id, grain: 0,
    transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }
  }, over || {});
}

export function newConnection(type, pos) {
  return {
    id: newId(), type, name: type === 'confirmat' ? t('hw.confirmat') : t('hw.eccentric'),
    transform: { x: (pos && pos.x) || 0, y: (pos && pos.y) || 0, z: (pos && pos.z) || 0, rx: 0, ry: 0, rz: 0 }
  };
}

// Zbiór id elementów dla zakresu eksportu/BOM: null/'all' → null (wszystko), 'selection' → zaznaczone + całe ich meble (groupId).
export function scopeIds(scope) {
  if (!scope || scope === 'all') return null;
  if (scope instanceof Set) return scope;
  if (Array.isArray(scope)) return new Set(scope);
  if (scope === 'selection') {
    const ids = new Set();
    const sel = [selectedId].concat(multiSelect || []).filter(Boolean);
    const gids = new Set();
    sel.forEach((id) => { const e = getEl(id); if (e && e.groupId) gids.add(e.groupId); });
    state.elements.forEach((e) => { if (sel.indexOf(e.id) >= 0 || (e.groupId && gids.has(e.groupId))) ids.add(e.id); });
    return ids;
  }
  return null;
}

// Kolizja prostokąta (Box3-podobny {min:{x,y,z},max:{...}}) ze ścianami działowymi (planWalls).
// Zwraca true, gdy element realnie wchodzi w ścianę (penetracja > eps mm na wszystkich osiach; dotknięcie licem = 0 → brak kolizji).
export function wallHit(box, eps) {
  const e = eps == null ? 4 : eps;
  const walls = planWalls || [];
  if (!walls.length || !box) return false;
  const roomH = (state.room && state.room.height) || 2600;
  const A = { cx: (box.min.x + box.max.x) / 2, cz: (box.min.z + box.max.z) / 2, hx: Math.abs(box.max.x - box.min.x) / 2, hz: Math.abs(box.max.z - box.min.z) / 2 };
  for (const pw of walls) {
    const y0 = pw.lintel ? Math.min(pw.y0 || 2050, roomH - 10) : 0;
    const y1 = pw.h || roomH;
    if (Math.min(box.max.y, y1) - Math.max(box.min.y, y0) <= e) continue;
    const dx = pw.x2 - pw.x1, dz = pw.z2 - pw.z1;
    const L = Math.hypot(dx, dz);
    if (L < 1) continue;
    const ux = dx / L, uz = dz / L;
    const vx = -uz, vz = ux;
    const wt = (pw.t || 120) / 2;
    const W = { cx: (pw.x1 + pw.x2) / 2, cz: (pw.z1 + pw.z2) / 2, hx: L / 2, hz: wt };
    const projA = (ax, az) => { const c = A.cx * ax + A.cz * az; const ex = Math.abs(ax) * A.hx + Math.abs(az) * A.hz; return [c - ex, c + ex]; };
    const projW = (ax, az) => { const c = W.cx * ax + W.cz * az; const ex = Math.abs(ax * ux + az * uz) * W.hx + Math.abs(ax * vx + az * vz) * W.hz; return [c - ex, c + ex]; };
    const overlap = (ax, az) => { const a = projA(ax, az), b = projW(ax, az); return Math.min(a[1], b[1]) - Math.max(a[0], b[0]); };
    if (overlap(1, 0) > e && overlap(0, 1) > e && overlap(ux, uz) > e && overlap(vx, vz) > e) return true;
  }
  return false;
}

export function pushUndo(label) {
  undoStack.push(clone(state));
  undoLabels.push(label || '');
  if (undoStack.length > 120) { undoStack.shift(); undoLabels.shift(); }
  redoStack = [];
  redoLabels = [];
  updateUndoButtons();
}
export function undo() {
  if (!undoStack.length) return;
  redoStack.push(clone(state));
  redoLabels.push(undoLabels.length ? undoLabels[undoLabels.length - 1] : '');
  state = undoStack.pop();
  if (undoLabels.length) undoLabels.pop();
  selectedId = null;
  hooks.afterStateChange();
}
export function redo() {
  if (!redoStack.length) return;
  undoStack.push(clone(state));
  undoLabels.push(redoLabels.length ? redoLabels[redoLabels.length - 1] : '');
  state = redoStack.pop();
  if (redoLabels.length) redoLabels.pop();
  selectedId = null;
  hooks.afterStateChange();
}
export function updateUndoButtons() {
  const bu = $('btn-undo'), br = $('btn-redo');
  if (bu) {
    bu.disabled = !undoStack.length;
    const lbl = undoLabels.length ? undoLabels[undoLabels.length - 1] : '';
    bu.title = lbl ? ('Cofnij: ' + lbl) : 'Cofnij ostatnią zmianę';
  }
  if (br) {
    br.disabled = !redoStack.length;
    const lbl = redoLabels.length ? redoLabels[redoLabels.length - 1] : '';
    br.title = lbl ? ('Ponów: ' + lbl) : 'Ponów cofniętą zmianę';
  }
}
export function setState(s) { state = s; }
export function setSelectedId(id) { selectedId = id; }
export function clearHistory() { undoStack = []; redoStack = []; undoLabels = []; redoLabels = []; }
export function setMultiSelect(arr) { multiSelect = arr; }
export function setXray(v) { xray = v; }
export function setGridSize(v) { gridSize = v; }
export function setLayer(v) { layer = v; }
export function setCollisionResist(v) { collisionResist = v; }
export function setSnapEnabled(v) { snapEnabled = v; }
export function setWorkMode(v) { workMode = v; }
export function setTool(v) { tool = v; }
export function setEdgeHighlight(v) { edgeHighlight = v; }
export function setBwMode(v) { bwMode = !!v; }
export function setShowFurnitureDims(v) { showFurnitureDims = v; }
export function setPickedGroup(v) { pickedGroup = v; }
export function setRoom(r) { room = r; }
export function setShowRoom(v) { showRoom = v; }
export function setWallColor(v) { wallColor = v; }
export function setFloorColor(v) { floorColor = v; }
export function setFloorType(v) { floorType = v === 'tiles' ? 'tiles' : 'planks'; }
export function setWallBand(v) { wallBand = v; }
export function setBaseboard(v) { baseboard = v; }
// Ściany rysowane w rzucie (wielopokojowe mieszkanie): odcinki w mm [x1,z1,x2,z2,grubość, wysokość].
export let planWalls = [];
export function addPlanWall(w) { planWalls.push(w); }
export function clearPlanWalls() { planWalls = []; }
export function removeLastPlanWall() { return planWalls.pop(); }
// Schody (klatka) rysowane w rzucie: { x1, z1, x2, z2 } — obrys klatki.
export let planStairs = [];
export function setPlanStairs(list) { planStairs = list || []; }
// Nazwy pomieszczeń na rzucie: { x, z, name }.
export let planLabels = [];
export function addPlanLabel(l) { planLabels.push(l); }
export function setPlanLabels(list) { planLabels = list || []; }
export function removeLastPlanLabel() { return planLabels.pop(); }
// Tło rysunku na rzucie (architekci): { image, w, h, scale (mm/px), cx, cz, rot (deg), opacity, visible, name }.
export let planBg = null;
export function setPlanBg(bg) { planBg = bg ? clone(bg) : null; }
export function patchPlanBg(patch) { if (!planBg) return null; planBg = Object.assign({}, planBg, patch || {}); return planBg; }
export function setSlope(v) { slope = v; }
export function setSlopeAngle(v) { slopeAngle = v; }
export function setSun(s) { sun = s; }

export let openings = [];
export function addOpening(type, wall, pos, w) { const o = { id: newId('o'), type, wall, pos: pos || 0.5, open: 0 }; if (w) o.w = w; openings.push(o); }
export function clearOpenings() { openings = []; }

// Pełny zapis projektu: elementy + ustawienia pomieszczenia, otwory i dane rzutu 2D.
export function serializeProject() {
  const data = clone(state);
  delete data._serverId;
  data.room = clone(room);
  data.showRoom = showRoom;
  data.wallColor = wallColor;
  data.floorColor = floorColor;
  data.floorType = floorType;
  data.wallBand = clone(wallBand);
  data.baseboard = clone(baseboard);
  data.slope = slope;
  data.slopeAngle = slopeAngle;
  data.sun = clone(sun);
  data.openings = clone(openings);
  data.planWalls = clone(planWalls);
  data.planStairs = clone(planStairs);
  data.planLabels = clone(planLabels);
  data.planBg = planBg ? clone(planBg) : null;
  data.layers = clone(layers);
  return data;
}
export function resetProjectDefaults() {
  room = { width: 3000, height: 2500, depth: 4000 };
  showRoom = true;
  wallColor = '#e9e3d6';
  floorColor = '#b07a45';
  floorType = 'planks';
  wallBand = { enabled: false, height: 1200, color: '#a8c8d8' };
  baseboard = { enabled: true, height: 80, color: '#e8e2d6' };
  slope = 0;
  slopeAngle = 40;
  sun = { enabled: true, north: 0, hour: 12, day: 172 };
  openings = [];
  planWalls = [];
  planStairs = [];
  planLabels = [];
  planBg = null;
  setLayers(null);
}
export function applyProjectData(data) {
  if (!data) return;
  if (data.room && typeof data.room === 'object') room = clone(data.room);
  if (typeof data.showRoom === 'boolean') showRoom = data.showRoom;
  if (typeof data.wallColor === 'string') wallColor = data.wallColor;
  if (typeof data.floorColor === 'string') floorColor = data.floorColor;
  if (data.floorType === 'tiles' || data.floorType === 'planks') floorType = data.floorType;
  if (data.wallBand && typeof data.wallBand === 'object') wallBand = clone(data.wallBand);
  if (data.baseboard && typeof data.baseboard === 'object') baseboard = clone(data.baseboard);
  if (typeof data.slope === 'number') slope = data.slope;
  if (typeof data.slopeAngle === 'number') slopeAngle = data.slopeAngle;
  if (data.sun && typeof data.sun === 'object') sun = clone(data.sun);
  openings = Array.isArray(data.openings) ? clone(data.openings) : [];
  planWalls = Array.isArray(data.planWalls) ? clone(data.planWalls) : [];
  planStairs = Array.isArray(data.planStairs) ? clone(data.planStairs) : [];
  planLabels = Array.isArray(data.planLabels) ? clone(data.planLabels) : [];
  if ('planBg' in data) {
    const pb = data.planBg;
    if (pb && pb.image) planBg = clone(pb);
    else if (pb && typeof pb === 'object' && planBg) planBg = Object.assign({}, planBg, pb, { image: planBg.image });
    else planBg = null;
  } else {
    planBg = null;
  }
  setLayers(data.layers);
  setState(data);
}

export function download(filename, text, mime) {
  const blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 200);
}

export function setUser(t, u) {
  token = t; username = u;
  try {
    if (t) { localStorage.setItem('stolarz_token', t); localStorage.setItem('stolarz_user', u); }
    else { localStorage.removeItem('stolarz_token'); localStorage.removeItem('stolarz_user'); }
  } catch (e) {}
  if (DEMO) {
    $('user-name').textContent = 'Tryb demo';
    $('btn-login').classList.add('hidden');
    $('btn-register').classList.add('hidden');
    $('btn-logout').classList.add('hidden');
    return;
  }
  $('user-name').textContent = u || 'niezalogowany';
  $('btn-login').classList.toggle('hidden', !!t);
  $('btn-register').classList.toggle('hidden', !!t);
  $('btn-logout').classList.toggle('hidden', !t);
}
