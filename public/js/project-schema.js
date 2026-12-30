// S201: Schemat projektu Stolarza — wersja, walidacja, migracje i bezpieczna serializacja.
// Moduł czysty (bez DOM/three.js), importowany przez store.js i testy.
//
// Zasady:
//  - nieznane pola najwyższego poziomu są odrzucane (allowlista KNOWN_FIELDS),
//  - niebezpieczne klucze (__proto__, constructor, prototype) są usuwane w całym drzewie,
//  - wartości nienumeryczne w polach liczbowych są zastępowane domyślnymi,
//  - migracje starych projektów (v1 -> v2) uzupełniają brakujące pola bez utraty danych.

import { normalizeGuides } from './guides.js';

export const PROJECT_SCHEMA_ID = 'stolarz-project';
export const PROJECT_SCHEMA_VERSION = 2;

const MAX_DEPTH = 24;
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

// Pola najwyższego poziomu zapisywane w projekcie (patrz serializeProject w store.js).
export const KNOWN_FIELDS = Object.freeze([
  'schema', 'version', 'name', 'units',
  'materials', 'elements', 'hardware', 'groups',
  'room', 'showRoom', 'handleMode', 'noHandles', 'wallColor', 'floorColor', 'floorType', 'floorPreset',
  'wallBand', 'baseboard', 'ceilingLight', 'slope', 'slopeAngle', 'sun', 'lampBrightness',
  'openings', 'planWalls', 'planStairs', 'planLabels', 'planBg', 'layers', 'guides', 'hiddenFaces',
  'cabinetConfig', 'kitchenRun', 'kitchenRuns', 'wardrobeRun', 'measurement', 'versioning', 'pricelist',
  'importedModels', '_serverId'
]);
export const MAX_IMPORTED_MODELS_BYTES = 5 * 1024 * 1024; // S634: limit 5 MB na modele użytkownika w projekcie

const FLOOR_TYPES = ['planks', 'tiles', 'microcement'];
const WALLS = ['back', 'front', 'left', 'right'];
const MATERIAL_CATS = ['uni', 'oak', 'ash', 'beech', 'walnut', 'pine', 'exotic', 'stone', 'fabric', 'glass', 'thin'];
const LAYER_IDS = ['panels', 'doors', 'joints', 'decor'];
const LAYER_DEFAULTS = { panels: true, doors: true, joints: false, decor: true };
const DIM_TYPES = ['panel', 'door', 'drawer', 'model', 'appliance', 'decor'];

function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }

// Rekurencyjny, bezpieczny klon: usuwa funkcje, symbole, undefined i niebezpieczne klucze.
export function sanitizeValue(v, depth) {
  const d = depth || 0;
  if (v === null || v === undefined) return null;
  const t = typeof v;
  if (t === 'string' || t === 'boolean') return v;
  if (t === 'number') return Number.isFinite(v) ? v : null;
  if (t === 'bigint') return Number(v);
  if (t !== 'object') return null; // funkcje, symbole
  if (d >= MAX_DEPTH) return null;
  if (Array.isArray(v)) return v.map((x) => sanitizeValue(x, d + 1));
  const out = {};
  Object.keys(v).forEach((k) => {
    if (DANGEROUS_KEYS.has(k)) return;
    const val = v[k];
    if (val === undefined || typeof val === 'function' || typeof val === 'symbol') return;
    out[k] = sanitizeValue(val, d + 1);
  });
  return out;
}

function num(v, def, min, max) {
  const n = typeof v === 'number' ? v : (typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN);
  if (!Number.isFinite(n)) return def;
  if (min != null && n < min) return min;
  if (max != null && n > max) return max;
  return n;
}
function bool(v, def) { return typeof v === 'boolean' ? v : !!def; }
function str(v, def) { return typeof v === 'string' ? v : (def == null ? '' : def); }
function color(v, def) { return (typeof v === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(v)) ? v : def; }
function arr(v) { return Array.isArray(v) ? v : []; }

export function normalizeTransform(raw, legacy) {
  const t = isObj(raw) ? raw : {};
  const l = isObj(legacy) ? legacy : {};
  const pick = (k, def) => num(t[k] !== undefined ? t[k] : l[k], def);
  return {
    x: pick('x', 0), y: pick('y', 0), z: pick('z', 0),
    rx: pick('rx', 0), ry: pick('ry', 0), rz: pick('rz', 0)
  };
}

function normalizeEdgeBanding(raw) {
  const e = isObj(raw) ? raw : {};
  const out = { top: !!e.top, bottom: !!e.bottom, left: !!e.left, right: !!e.right };
  // S469: kolor i szerokość taśmy okleiny (zachowaj przy zapisie/odczycie projektu).
  if (e.color != null && String(e.color).trim()) out.color = String(e.color).trim().slice(0, 60);
  if (e.width != null && e.width !== '') {
    const w = Number(e.width);
    if (Number.isFinite(w) && w >= 8 && w <= 80) out.width = Math.round(w);
  }
  return out;
}

function defaultId(prefix, i) { return prefix + '-s201-' + (i + 1); }

// S357: obrys wielokąta płyty (el.poly = [[x, y], ...] w układzie lokalnym, mm) — tylko skończone liczby,
// zaokrąglenie do 0,1 mm, usunięcie kolejnych duplikatów i powtórzonego punktu zamknięcia; min. 3 punkty.
function normalizePoly(raw) {
  if (!Array.isArray(raw)) return null;
  const pts = [];
  for (const p of raw) {
    if (!Array.isArray(p) || p.length < 2) continue;
    if (typeof p[0] !== 'number' || typeof p[1] !== 'number' || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue;
    pts.push([Math.round(Math.max(-100000, Math.min(100000, p[0])) * 10) / 10, Math.round(Math.max(-100000, Math.min(100000, p[1])) * 10) / 10]);
  }
  const out = [];
  for (const pt of pts) {
    const q = out[out.length - 1];
    if (q && Math.abs(q[0] - pt[0]) < 0.1 && Math.abs(q[1] - pt[1]) < 0.1) continue;
    out.push(pt);
  }
  while (out.length > 1) {
    const a = out[0], b = out[out.length - 1];
    if (Math.abs(a[0] - b[0]) < 0.1 && Math.abs(a[1] - b[1]) < 0.1) out.pop(); else break;
  }
  if (out.length < 3 || out.length > 256) return null;
  return out;
}

// S360: wycięcia w płycie (el.cuts = [[[x, y], ...], ...] w układzie lokalnym płyty, mm) — każdy wielokąt
// sanityzowany jak el.poly; błędne pomijane, maks. 64 wycięcia.
function normalizeCuts(raw) {
  if (!Array.isArray(raw)) return null;
  const out = [];
  for (const poly of raw) {
    const p = normalizePoly(poly);
    if (p) out.push(p);
    if (out.length >= 64) break;
  }
  return out;
}

export function normalizeElement(raw, i) {
  if (!isObj(raw)) return null;
  const el = sanitizeValue(raw);
  el.id = str(el.id) || defaultId('e', i || 0);
  // migracja: 'decoration' -> 'decor'
  if (el.type === 'decoration') el.type = 'decor';
  el.type = str(el.type) || 'panel';
  el.name = str(el.name);
  // S357: płyta o dowolnym obrysie (el.poly) — sanityzacja punktów; błędny obrys odrzucamy (zostaje prostokąt width×height).
  if (raw.poly !== undefined) {
    const poly = normalizePoly(el.poly);
    if (poly) el.poly = poly; else delete el.poly;
  }
  // S593: promienie zaokrąglenia narożników konturu (el.polyRadii[idx], mm) — równoległe do el.poly
  if (el.poly && Array.isArray(raw.polyRadii)) {
    el.polyRadii = el.poly.map((_, i) => { const v = Number(raw.polyRadii[i]); return Number.isFinite(v) ? Math.max(0, Math.min(5000, Math.round(v))) : 0; });
    if (!el.polyRadii.some((v) => v > 0)) delete el.polyRadii;
  } else { delete el.polyRadii; }
  if (raw.cuts !== undefined) {
    const cuts = normalizeCuts(el.cuts);
    if (cuts && cuts.length) el.cuts = cuts; else delete el.cuts;
  }
  // migracja: stary transform lub pola x/y/z/ry na poziomie elementu
  const legacy = { x: raw.x, y: raw.y, z: raw.z, rx: raw.rx, ry: raw.ry, rz: raw.rz };
  el.transform = normalizeTransform(raw.transform, legacy);
  if (!isObj(raw.transform)) { delete el.x; delete el.y; delete el.z; delete el.rx; delete el.ry; delete el.rz; }
  if (DIM_TYPES.indexOf(el.type) >= 0) {
    el.width = num(el.width, 600, 0.1, 100000);
    el.height = num(el.height, 400, 0.1, 100000);
    if (el.type !== 'panel' && el.type !== 'door') el.depth = num(el.depth, 400, 0.1, 100000);
  } else {
    ['width', 'height', 'depth', 'thickness'].forEach((k) => {
      if (el[k] !== undefined) el[k] = num(el[k], 0, 0, 100000);
    });
  }
  if (el.thickness !== undefined) el.thickness = num(el.thickness, 18, 0, 10000);
  if (el.grain !== undefined) el.grain = (Number(el.grain) === 90) ? 90 : 0;
  if (el.frontGrain !== undefined) el.frontGrain = (Number(el.frontGrain) === 90) ? 90 : 0;
  if (el.materialId !== undefined) el.materialId = str(el.materialId);
  if (el.type === 'panel' || el.type === 'door') {
    el.edgeBanding = normalizeEdgeBanding(el.edgeBanding);
  } else if (el.edgeBanding !== undefined) {
    el.edgeBanding = normalizeEdgeBanding(el.edgeBanding);
  }
  if (el.groupId !== undefined && typeof el.groupId !== 'string') el.groupId = null;
  if (el.groupId === null) delete el.groupId;
  return el;
}

export function normalizeMaterial(raw, i) {
  if (!isObj(raw)) return null;
  const m = sanitizeValue(raw);
  m.id = str(m.id);
  if (!m.id) return null;
  m.name = str(m.name, m.id);
  m.thickness = num(m.thickness, 18, 0, 1000);
  m.kind = str(m.kind, 'plain');
  m.color = color(m.color, '#cccccc');
  m.price = num(m.price, 0, 0, 1e9);
  if (m.category !== undefined) {
    if (MATERIAL_CATS.indexOf(m.category) < 0) delete m.category;
  }
  return m;
}

function normalizeGroup(raw, i) {
  if (!isObj(raw)) return null;
  const g = sanitizeValue(raw);
  g.id = str(g.id) || defaultId('g', i || 0);
  g.name = str(g.name);
  g.memberIds = arr(g.memberIds).filter((x) => typeof x === 'string');
  if (g.assembly !== undefined && !isObj(g.assembly)) delete g.assembly;
  return g;
}

function normalizeOpening(raw, i) {
  if (!isObj(raw)) return null;
  const o = sanitizeValue(raw);
  o.id = str(o.id) || defaultId('o', i || 0);
  o.type = (o.type === 'door') ? 'door' : 'window';
  o.wall = WALLS.indexOf(o.wall) >= 0 ? o.wall : 'back';
  o.pos = num(o.pos, 0.5, 0, 1);
  o.open = num(o.open, 0, 0, 1);
  ['w', 'h', 'sill'].forEach((k) => { if (o[k] !== undefined) o[k] = num(o[k], 0, 0, 100000); });
  return o;
}

function normalizeLayerSet(raw) {
  const out = {};
  LAYER_IDS.forEach((id) => {
    const src = isObj(raw && raw[id]) ? raw[id] : {};
    out[id] = {
      visible: src.visible !== undefined ? !!src.visible : !!LAYER_DEFAULTS[id],
      selectable: src.selectable !== undefined ? !!src.selectable : true
    };
  });
  return out;
}

function normalizeRoom(raw) {
  const r = isObj(raw) ? raw : {};
  return {
    width: num(r.width, 3000, 100, 100000),
    height: num(r.height, 2500, 100, 100000),
    depth: num(r.depth, 4000, 100, 100000)
  };
}

function normalizeCeilingLight(raw) {
  if (!isObj(raw)) return { enabled: false, variant: 'perimeter', color: 'warm', brightness: 75 };
  const c = sanitizeValue(raw);
  c.enabled = !!c.enabled;
  if (typeof c.variant !== 'string') c.variant = 'perimeter';
  if (typeof c.color !== 'string') c.color = 'warm';
  c.brightness = num(c.brightness, 75, 0, 100);
  return c;
}

function normalizeSun(raw) {
  const s = isObj(raw) ? raw : {};
  return {
    enabled: bool(s.enabled, true),
    north: num(s.north, 0, 0, 360),
    hour: num(s.hour, 12, 0, 24),
    day: num(s.day, 172, 1, 366)
  };
}

// S419: linie (krawędzie): { id, a:{x,y,z}, b:{x,y,z} } — współrzędne świata w mm.
function normalizeVec3(raw) {
  if (!isObj(raw)) return null;
  const p = { x: num(raw.x, 0, -1e7, 1e7), y: num(raw.y, 0, -1e7, 1e7), z: num(raw.z, 0, -1e7, 1e7) };
  return p;
}
function normalizeLines(raw) {
  const out = [];
  arr(raw).forEach((l) => {
    if (!isObj(l)) return;
    const a = normalizeVec3(l.a), b = normalizeVec3(l.b);
    if (!a || !b) return;
    const len = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    if (!(len > 0.01)) return;
    out.push({ id: str(l.id, 'l' + out.length), a, b });
    if (out.length >= 4000) return;
  });
  return out;
}
// S419: płaszczyzny (twarze): { id, pts:[{x,y,z}], normal:{x,y,z}, lineIds:[id...] }.
function normalizeFaces(raw) {
  const out = [];
  arr(raw).forEach((f) => {
    if (!isObj(f) || !Array.isArray(f.pts) || f.pts.length < 3) return;
    const pts = f.pts.map(normalizeVec3).filter(Boolean);
    if (pts.length < 3 || pts.length > 64) return;
    const p = { id: str(f.id, 'f' + out.length), pts, normal: normalizeVec3(f.normal) || { x: 0, y: 1, z: 0 }, lineIds: arr(f.lineIds).map((x) => str(x)).filter(Boolean) };
    out.push(p);
  });
  return out;
}

function normalizePlanBg(raw) {
  if (!isObj(raw) || typeof raw.image !== 'string' || !raw.image) return null;
  const b = sanitizeValue(raw);
  b.w = num(b.w, 0, 0, 1e7);
  b.h = num(b.h, 0, 0, 1e7);
  b.scale = num(b.scale, 1, 0.0001, 1e6);
  b.cx = num(b.cx, 0);
  b.cz = num(b.cz, 0);
  b.rot = num(b.rot, 0, -3600, 3600);
  b.opacity = num(b.opacity, 0.5, 0, 1);
  b.visible = bool(b.visible, true);
  b.name = str(b.name);
  return b;
}

// Normalizuje dane projektu do bieżącej wersji schematu.
// Zwraca nowy obiekt (bez referencji do wejścia) lub null, gdy wejście nie jest projektem.
// opts.defaultMaterials — tablica materiałów do wstawienia, gdy projekt nie ma żadnych.
// S634: sanityzacja osadzonych modeli użytkownika (base64) z limitem łącznym 5 MB.
function normalizeImportedModels(raw) {
  if (!isObj(raw)) return {};
  const out = {};
  let total = 0;
  for (const key of Object.keys(raw)) {
    if (DANGEROUS_KEYS.has(key) || !/^[A-Za-z0-9._-]{1,120}$/.test(key)) continue;
    const rec = raw[key];
    if (!isObj(rec)) continue;
    const format = str(rec.format).toLowerCase();
    if (['obj', 'fbx', 'glb', 'gltf'].indexOf(format) < 0) continue;
    const data = str(rec.data);
    if (!data) continue;
    const size = Math.max(0, Math.round(Number(rec.size) || Math.floor(data.length * 3 / 4)));
    if (total + size > MAX_IMPORTED_MODELS_BYTES) continue;
    total += size;
    const item = { format, name: str(rec.name).slice(0, 200), size, data };
    if (rec.height != null && Number.isFinite(Number(rec.height))) item.height = Math.max(1, Math.round(Number(rec.height)));
    if (typeof rec.mtl === 'string' && rec.mtl) item.mtl = rec.mtl.slice(0, 500000);
    out[key] = item;
  }
  return out;
}

export function normalizeProject(obj, opts) {
  let raw = obj;
  if (typeof raw === 'string') {
    try { raw = JSON.parse(raw); } catch (e) { return null; }
  }
  if (!isObj(raw)) return null;
  const o = opts || {};
  const srcVersion = Math.max(1, parseInt(raw.version, 10) || 1);

  const out = { schema: PROJECT_SCHEMA_ID, version: PROJECT_SCHEMA_VERSION, name: str(raw.name, 'Nowy projekt'), units: 'mm' };

  // Materiały
  let mats = arr(raw.materials).map(normalizeMaterial).filter(Boolean);
  if (!mats.length && Array.isArray(o.defaultMaterials) && o.defaultMaterials.length) {
    mats = sanitizeValue(o.defaultMaterials);
  }
  out.materials = mats;

  // Elementy (migracja v1 -> v2: transform, edgeBanding, decoration -> decor)
  out.elements = arr(raw.elements).map(normalizeElement).filter(Boolean);
  out.hardware = arr(raw.hardware).filter(isObj).map((h) => sanitizeValue(h));
  out.groups = arr(raw.groups).map(normalizeGroup).filter(Boolean);

  // Pomieszczenie i wyświetlanie
  out.room = normalizeRoom(raw.room);
  out.showRoom = bool(raw.showRoom, true);
  // S387: globalny tryb uchwytów — 'auto' (domyślnie, jak w starych projektach), 'none', 'push'.
  out.handleMode = (raw.handleMode === 'none' || raw.handleMode === 'push') ? raw.handleMode : 'auto';
  out.noHandles = raw.noHandles === true; // S603: tylko jawne true włącza fronty bez uchwytów
  out.wallColor = color(raw.wallColor, '#e9e3d6');
  out.floorColor = color(raw.floorColor, '#b07a45');
  out.floorType = FLOOR_TYPES.indexOf(raw.floorType) >= 0 ? raw.floorType : 'planks';
  out.floorPreset = str(raw.floorPreset);
  out.wallBand = isObj(raw.wallBand) ? sanitizeValue(raw.wallBand) : { enabled: false, height: 1200, color: '#a8c8d8' };
  out.baseboard = isObj(raw.baseboard) ? sanitizeValue(raw.baseboard) : { enabled: true, height: 80, color: '#e8e2d6' };
  out.ceilingLight = normalizeCeilingLight(raw.ceilingLight);
  out.slope = num(raw.slope, 0, 0, 100000);
  out.slopeAngle = num(raw.slopeAngle, 40, 0, 89);
  out.sun = normalizeSun(raw.sun);
  out.lampBrightness = num(raw.lampBrightness, 1, 0, 2);

  // Rzut 2D
  out.openings = arr(raw.openings).map(normalizeOpening).filter(Boolean);
  out.planWalls = arr(raw.planWalls).filter(isObj).map((w) => {
    const c = sanitizeValue(w);
    ['x1', 'z1', 'x2', 'z2'].forEach((k) => { c[k] = num(c[k], 0); });
    if (c.t !== undefined) c.t = num(c.t, 120, 1, 1000);
    return c;
  });
  out.planStairs = arr(raw.planStairs).filter(isObj).map((s) => {
    const c = sanitizeValue(s);
    ['x1', 'z1', 'x2', 'z2'].forEach((k) => { if (c[k] !== undefined) c[k] = num(c[k], 0); });
    return c;
  });
  out.planLabels = arr(raw.planLabels).filter(isObj).map((l) => {
    const c = sanitizeValue(l);
    c.x = num(c.x, 0); c.z = num(c.z, 0); c.name = str(c.name);
    return c;
  });
  out.planBg = normalizePlanBg(raw.planBg);
  out.layers = normalizeLayerSet(raw.layers);
  // S352: prowadnice (linie pomocnicze) - stare projekty bez pola dostaja pusta liste.
  out.guides = normalizeGuides(raw.guides);
  // S419: linie (krawędzie) i płaszczyzny (twarze) — stare projekty bez pól dostają puste listy.
  out.lines = normalizeLines(raw.lines);
  out.faces = normalizeFaces(raw.faces);
  out.hiddenFaces = arr(raw.hiddenFaces).map((x) => str(x)).filter(Boolean).slice(0, 500); // S697: ukryte twarze (klucze pętli)
  out.importedModels = normalizeImportedModels(raw.importedModels); // S634: osadzone modele użytkownika

  // Pola domenowe (zachowywane, sanityzowane)
  ['cabinetConfig', 'kitchenRun', 'kitchenRuns', 'wardrobeRun', 'measurement', 'versioning', 'pricelist'].forEach((k) => {
    if (raw[k] !== undefined && raw[k] !== null) out[k] = sanitizeValue(raw[k]);
  });
  if (raw._serverId !== undefined) {
    if (typeof raw._serverId === 'string' || typeof raw._serverId === 'number') out._serverId = raw._serverId;
  }

  // Jeśli wejście miało nowszą wersję schematu, zachowaj ją (zgodność w przód).
  if (srcVersion > PROJECT_SCHEMA_VERSION) out.version = srcVersion;
  return out;
}

// Bezpieczna serializacja: normalizuje stan i stempluje aktualną wersję schematu.
export function serializeProject(state) {
  const norm = normalizeProject(state);
  const out = norm || { schema: PROJECT_SCHEMA_ID, version: PROJECT_SCHEMA_VERSION, name: 'Nowy projekt', units: 'mm', materials: [], elements: [], hardware: [], groups: [] };
  delete out._serverId;
  out.schema = PROJECT_SCHEMA_ID;
  out.version = PROJECT_SCHEMA_VERSION;
  return out;
}
