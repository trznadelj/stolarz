import { t } from './i18n.js';
// Wspólny stan, narzędzia, fabryki elementów, undo/redo.
export const UNITS = 'mm';
// Tryb demo: ustawiane na true przez workflow GitHub Pages (statyczna wersja).
export const DEMO = false;

export const HW_NAMES = {
  confirmat: 'Konfirmat',
  eccentric: 'Mimośród',
  hinge: 'Zawias',
  suspension: 'Zawieszenie'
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
  { id: 'm-mirror', name: 'Lustro', thickness: 4, kind: 'mirror', color: '#c8ccd4', price: 120 }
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
export let pickedGroup = true;
export let room = { width: 3000, height: 2500, depth: 4000 };
export let showRoom = true;
export let wallColor = '#e9e3d6';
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
    hingeCount: 2, hingeSide: 'left', hingeModel: 'blum-clip', hingeType: 'cup',
    edgeBanding: { top: false, bottom: false, left: false, right: true },
    transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }
  }, over || {});
}
export function newDrawer(over) {
  return Object.assign({
    id: newId(), type: 'drawer', name: 'Szuflada',
    width: 500, height: 150, depth: 400, frontThickness: 18, boardThickness: 18,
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

export function pushUndo() {
  undoStack.push(clone(state));
  if (undoStack.length > 120) undoStack.shift();
  redoStack = [];
  updateUndoButtons();
}
export function undo() {
  if (!undoStack.length) return;
  redoStack.push(clone(state));
  state = undoStack.pop();
  selectedId = null;
  hooks.afterStateChange();
}
export function redo() {
  if (!redoStack.length) return;
  undoStack.push(clone(state));
  state = redoStack.pop();
  selectedId = null;
  hooks.afterStateChange();
}
export function updateUndoButtons() {
  $('btn-undo').disabled = !undoStack.length;
  $('btn-redo').disabled = !redoStack.length;
}
export function setState(s) { state = s; }
export function setSelectedId(id) { selectedId = id; }
export function clearHistory() { undoStack = []; redoStack = []; }
export function setMultiSelect(arr) { multiSelect = arr; }
export function setXray(v) { xray = v; }
export function setGridSize(v) { gridSize = v; }
export function setLayer(v) { layer = v; }
export function setCollisionResist(v) { collisionResist = v; }
export function setSnapEnabled(v) { snapEnabled = v; }
export function setWorkMode(v) { workMode = v; }
export function setTool(v) { tool = v; }
export function setEdgeHighlight(v) { edgeHighlight = v; }
export function setPickedGroup(v) { pickedGroup = v; }
export function setRoom(r) { room = r; }
export function setShowRoom(v) { showRoom = v; }
export function setWallColor(v) { wallColor = v; }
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
  data.wallBand = clone(wallBand);
  data.baseboard = clone(baseboard);
  data.slope = slope;
  data.slopeAngle = slopeAngle;
  data.sun = clone(sun);
  data.openings = clone(openings);
  data.planWalls = clone(planWalls);
  data.planStairs = clone(planStairs);
  data.planLabels = clone(planLabels);
  data.layers = clone(layers);
  return data;
}
export function resetProjectDefaults() {
  room = { width: 3000, height: 2500, depth: 4000 };
  showRoom = true;
  wallColor = '#e9e3d6';
  wallBand = { enabled: false, height: 1200, color: '#a8c8d8' };
  baseboard = { enabled: true, height: 80, color: '#e8e2d6' };
  slope = 0;
  slopeAngle = 40;
  sun = { enabled: true, north: 0, hour: 12, day: 172 };
  openings = [];
  planWalls = [];
  planStairs = [];
  planLabels = [];
  setLayers(null);
}
export function applyProjectData(data) {
  if (!data) return;
  if (data.room && typeof data.room === 'object') room = clone(data.room);
  if (typeof data.showRoom === 'boolean') showRoom = data.showRoom;
  if (typeof data.wallColor === 'string') wallColor = data.wallColor;
  if (data.wallBand && typeof data.wallBand === 'object') wallBand = clone(data.wallBand);
  if (data.baseboard && typeof data.baseboard === 'object') baseboard = clone(data.baseboard);
  if (typeof data.slope === 'number') slope = data.slope;
  if (typeof data.slopeAngle === 'number') slopeAngle = data.slopeAngle;
  if (data.sun && typeof data.sun === 'object') sun = clone(data.sun);
  openings = Array.isArray(data.openings) ? clone(data.openings) : [];
  planWalls = Array.isArray(data.planWalls) ? clone(data.planWalls) : [];
  planStairs = Array.isArray(data.planStairs) ? clone(data.planStairs) : [];
  planLabels = Array.isArray(data.planLabels) ? clone(data.planLabels) : [];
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
