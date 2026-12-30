// Uniwersalny kreator mebli (szafy i szafki) — czysta logika modelu i układu (bez THREE/DOM).
// Układ lokalny mebla: x = 0 w środku szerokości, y = 0 na podłodze, z = 0 w środku głębokości (front +z).
import { slidingSystemById, slidingLeafTravel, DEFAULT_SLIDING_SYSTEM } from './sliding-systems.js';
import { normalizeConnType } from './connectors.js';
import { normalizeLift } from './aventos.js';
import { normalizeFrontStyle, normalizeFrontProfile, normalizeFrontEdge, normalizeFinish } from './front-style.js';
import { clampNum } from './util.js';

export const CABINET_KIND_KEY = 'mebel-generyczny';
export const CABINET_TYPES = ['skrzydlowa', 'przesuwna', 'wiszaca', 'dolna', 'regal', 'slupek', 'witryna', 'nocna', 'rtv'];
export const MODULE_TYPES = ['space', 'shelf', 'shelf-half', 'drawer-inner', 'drawer', 'rod', 'cargo'];
export const DEFAULT_T = 18;
export const SECTION_MIN_W = 120;
export const SLIDING_LEAF_GAP = 4;
export const SLIDING_ZONE = 8; // 2 * grubość płyty + luz

const TYPE_DEFAULTS = {
  skrzydlowa: { width: 1600, height: 2200, depth: 600, plinth: { enabled: false, height: 80, type: 'board' }, leaves: 2, mountY: 0 },
  przesuwna: { width: 2000, height: 2400, depth: 620, plinth: { enabled: true, height: 80, type: 'board' }, leaves: 3, mountY: 0 },
  wiszaca: { width: 800, height: 720, depth: 320, plinth: { enabled: false, height: 80, type: 'board' }, leaves: 2, mountY: 1450 },
  dolna: { width: 800, height: 820, depth: 560, plinth: { enabled: true, height: 100, type: 'legs' }, leaves: 2, mountY: 0 },
  regal: { width: 900, height: 1800, depth: 300, plinth: { enabled: true, height: 80, type: 'board' }, leaves: 2, mountY: 0 },
  slupek: { width: 500, height: 1600, depth: 420, plinth: { enabled: true, height: 80, type: 'board' }, leaves: 2, mountY: 0 },
  witryna: { width: 800, height: 1800, depth: 400, plinth: { enabled: false, height: 80, type: 'board' }, leaves: 2, mountY: 0, doorMaterialId: 'm-glass4' },
  nocna: { width: 450, height: 500, depth: 400, plinth: { enabled: true, height: 60, type: 'board' }, leaves: 2, mountY: 0 },
  rtv: { width: 1600, height: 500, depth: 400, plinth: { enabled: true, height: 80, type: 'board' }, leaves: 2, mountY: 0 }
};

let uidSeq = 0;
export function newModuleId() {
  uidSeq += 1;
  return 'm' + Date.now().toString(36) + '-' + uidSeq.toString(36);
}

export function cloneConfig(cfg) {
  try { return JSON.parse(JSON.stringify(cfg)); } catch (e) { return cfg; }
}

// Przykładowa (sensowna) konfiguracja dla danego typu mebla.
export function sampleConfig(type) {
  const ty = CABINET_TYPES.indexOf(type) >= 0 ? type : 'skrzydlowa';
  const d = TYPE_DEFAULTS[ty];
  const cfg = {
    kind: CABINET_KIND_KEY,
    type: ty,
    width: d.width, height: d.height, depth: d.depth, thickness: DEFAULT_T,
    materialId: null, doorMaterialId: d.doorMaterialId || null,
    plinth: { enabled: !!d.plinth.enabled, height: d.plinth.height, type: d.plinth.type },
    back: { type: 'mdf' },
    sections: [],
    doors: { perSection: [] },
    sliding: { leaves: d.leaves, system: DEFAULT_SLIDING_SYSTEM, mirrorLeaf: 0 },
    wall: 'back', wallOrder: 'ltr', offset: 0, mountY: d.mountY
  };
  const mk = (type2, extra) => Object.assign({ id: newModuleId(), type: type2, height: 0 }, extra || {});
  if (ty === 'skrzydlowa') {
    cfg.sections = [
      { width: 800, modules: [mk('rod', { height: 60 }), mk('space'), mk('shelf'), mk('space')] },
      { width: 800, modules: [mk('shelf'), mk('space'), mk('shelf'), mk('space'), mk('shelf'), mk('drawer-inner', { height: 150 }), mk('space')] }
    ];
    cfg.doors.perSection = [{ count: 1, rows: 1, splitH: 0 }, { count: 2, rows: 1, splitH: 0 }];
  } else if (ty === 'przesuwna') {
    cfg.sections = [
      { width: 1000, modules: [mk('shelf'), mk('space'), mk('rod', { height: 60 }), mk('space')] },
      { width: 1000, modules: [mk('rod', { height: 60 }), mk('space'), mk('shelf'), mk('space'), mk('shelf'), mk('drawer-inner', { height: 150 }), mk('space'), mk('drawer-inner', { height: 150 }), mk('space')] }
    ];
    cfg.doors.perSection = [{ count: 0, rows: 1, splitH: 0 }, { count: 0, rows: 1, splitH: 0 }];
  } else if (ty === 'wiszaca') {
    cfg.sections = [{ width: 800, modules: [mk('shelf'), mk('space'), mk('shelf'), mk('space')] }];
    cfg.doors.perSection = [{ count: 2, rows: 1, splitH: 0 }];
  } else if (ty === 'regal') {
    // otwarty regal: same polki i przestrzenie, bez drzwi
    cfg.sections = [{ width: 900, modules: [mk('space'), mk('shelf'), mk('space'), mk('shelf'), mk('space'), mk('shelf'), mk('space'), mk('shelf'), mk('space')] }];
    cfg.doors.perSection = [{ count: 0, rows: 1, splitH: 0 }];
  } else if (ty === 'slupek') {
    cfg.sections = [{ width: 500, modules: [mk('space'), mk('shelf'), mk('space'), mk('shelf'), mk('space'), mk('shelf'), mk('space'), mk('shelf'), mk('space')] }];
    cfg.doors.perSection = [{ count: 1, rows: 1, splitH: 0 }];
  } else if (ty === 'witryna') {
    // witryna: przeszklone drzwi (material frontu z TYPE_DEFAULTS), 4 polki
    cfg.sections = [{ width: 800, modules: [mk('space'), mk('shelf'), mk('space'), mk('shelf'), mk('space'), mk('shelf'), mk('space'), mk('shelf'), mk('space')] }];
    cfg.doors.perSection = [{ count: 2, rows: 1, splitH: 0 }];
  } else if (ty === 'nocna') {
    cfg.sections = [{ width: 450, modules: [mk('space'), mk('shelf'), mk('space'), mk('shelf'), mk('drawer-inner', { height: 140 }), mk('space')] }];
    cfg.doors.perSection = [{ count: 1, rows: 1, splitH: 0 }];
  } else if (ty === 'rtv') {
    cfg.sections = [{ width: 1600, modules: [mk('space'), mk('shelf'), mk('space')] }];
    cfg.doors.perSection = [{ count: 2, rows: 1, splitH: 0 }];
  } else {
    cfg.sections = [{ width: 800, modules: [mk('shelf'), mk('space'), mk('shelf'), mk('drawer-inner', { height: 150 }), mk('space')] }];
    cfg.doors.perSection = [{ count: 2, rows: 1, splitH: 0 }];
  }
  fitCabinetSections(cfg);
  return cfg;
}

export function defaultCabinetConfig(type) { return sampleConfig(type); }

export function normalizeModule(m) {
  if (!m || typeof m !== 'object') return null;
  const type = MODULE_TYPES.indexOf(m.type) >= 0 ? m.type : null;
  if (!type) return null;
  const out = { id: m.id ? String(m.id) : newModuleId(), type, height: Math.max(0, Math.round(Number(m.height) || 0)) };
  if (type === 'shelf-half') {
    out.half = m.half === 'depth' ? 'depth' : 'width';
    out.side = out.half === 'depth' ? (m.side === 'back' ? 'back' : 'front') : (m.side === 'right' ? 'right' : 'left');
    out.height = 0;
  } else if (type === 'drawer-inner') {
    if (out.height <= 0) out.height = 150;
    out.height = Math.max(60, Math.min(600, out.height));
    if (m.handle === false) out.handle = false; // S198: szuflady wewnętrzne domyślnie z uchwytem
  } else if (type === 'drawer') {
    out.count = Math.max(1, Math.min(8, Math.round(Number(m.count) || 1)));
    out.height = Math.max(0, Math.round(Number(m.height) || 0));
    if (m.zone && Number.isFinite(Number(m.zone.y0)) && Number.isFinite(Number(m.zone.y1))) out.zone = { y0: Number(m.zone.y0), y1: Number(m.zone.y1) };
    if (m.runner) out.runner = String(m.runner);
    if (m.connector) out.connector = String(m.connector);
    if (Number(m.depth) > 0) out.depth = Number(m.depth);
    if (Number(m.runnerLength) > 0) out.runnerLength = Number(m.runnerLength);
    if (Number(m.boardThickness) > 0) out.boardThickness = Number(m.boardThickness);
    if (Number(m.bottomThickness) > 0) out.bottomThickness = Number(m.bottomThickness);
    if (m.name) out.name = String(m.name);
    if (m.handle === false) out.handle = false;
    // S276: szuflady wpuszczone (front w korpusie, lico z czolem) - opcja per modul albo globalnie (cfg.drawerMount)
    if (m.mount === 'inset' || m.mount === 'internal') out.mount = 'inset';
  } else if (type === 'rod') {
    if (out.height <= 0) out.height = 60;
    out.height = Math.max(30, Math.min(200, out.height));
    if (Number(m.width) > 0) out.width = Number(m.width);
  } else if (type === 'cargo') {
    out.count = Math.max(1, Math.min(8, Math.round(Number(m.count) || 1)));
    if (out.height <= 0) out.height = 500;
    out.height = Math.max(160, Math.min(1600, out.height));
    if (Number(m.basketH) > 0) out.basketH = Math.max(40, Math.min(400, Number(m.basketH)));
    if (m.spread) out.spread = true;
    if (m.insetX != null && Number.isFinite(Number(m.insetX))) out.insetX = Number(m.insetX);
    if (m.cargoMaxima) out.cargoMaxima = true; // S157: Maxima - 2 kosze / 2 poziomy
  } else if (type === 'shelf') {
    out.height = 0;
  }
  return out;
}

// Dopasowuje szerokości pionów tak, aby suma + przegrody = szerokość wewnętrzna (auto-dopasowanie ostatniego).
export function fitCabinetSections(cfg) {
  if (!cfg || !Array.isArray(cfg.sections) || !cfg.sections.length) return cfg;
  const t = Number(cfg.thickness) || DEFAULT_T;
  const n = cfg.sections.length;
  const target = Math.max(n * 60, Math.round(Number(cfg.width) - 2 * t - (n - 1) * t));
  const minW = Math.min(SECTION_MIN_W, target / n);
  const widths = cfg.sections.map((s) => Math.max(minW, Number(s.width) || 0));
  const sum = widths.reduce((a, b) => a + b, 0);
  const delta = target - sum;
  if (widths[n - 1] + delta >= minW) {
    widths[n - 1] += delta;
  } else {
    widths[n - 1] = minW;
    const rest = Math.max(0, target - minW);
    const base = widths.slice(0, n - 1).reduce((a, b) => a + b, 0) || 1;
    for (let i = 0; i < n - 1; i++) widths[i] = rest * widths[i] / base;
  }
  let acc = 0;
  for (let i = 0; i < n; i++) {
    const w = i === n - 1 ? Math.round(target - acc) : Math.round(widths[i]);
    cfg.sections[i].width = w;
    acc += w;
  }
  return cfg;
}

// S464: walidacja wpisanej szerokości pionu (inline w Kreatorze mebla) zamiast cichego nadpisywania wyliczoną.
// Ostatni pion przejmuje różnicę (patrz fitCabinetSections): wpis inny niż wynikający z szerokości mebla = poza zakresem.
// Zwraca { ok, reason, width (wartość do ustawienia), expected, min, max }.
export function validateSectionWidth(cfg, si, value) {
  const sections = cfg && Array.isArray(cfg.sections) ? cfg.sections : [];
  const n = sections.length;
  const t = Number(cfg && cfg.thickness) || DEFAULT_T;
  const target = Math.max(n * 60, Math.round(Number(cfg && cfg.width) - 2 * t - (n - 1) * t));
  const minW = Math.min(SECTION_MIN_W, target / n);
  const minInt = Math.ceil(minW);
  const maxAll = Math.max(minInt, Math.floor(target - (n - 1) * minW));
  const w = Math.round(Number(value));
  const cur = sections.map((s) => Math.max(minW, Number(s.width) || 0));
  if (!(si >= 0 && si < n) || !Number.isFinite(w) || w <= 0) {
    return { ok: false, reason: 'invalid', width: null, expected: null, min: minInt, max: maxAll };
  }
  if (si === n - 1) {
    const expected = Math.round(target - cur.slice(0, n - 1).reduce((a, b) => a + b, 0));
    if (w === expected) return { ok: true, reason: null, width: w, expected, min: expected, max: expected };
    return { ok: false, reason: 'lastAuto', width: expected, expected, min: expected, max: expected };
  }
  const others = cur.reduce((acc, v, i) => (i === si || i === n - 1 ? acc : acc + v), 0);
  const maxW = Math.max(minInt, Math.round(target - others - minW));
  if (w > maxW) return { ok: false, reason: 'tooWide', width: maxW, expected: maxW, min: minInt, max: maxW };
  if (w < minInt) return { ok: false, reason: 'tooNarrow', width: minInt, expected: minInt, min: minInt, max: maxW };
  return { ok: true, reason: null, width: w, expected: null, min: minInt, max: maxW };
}

// S484: walidacja wnętrza pionu w Kreatorze (inline, wzorem validateSectionWidth po S464).
// (a) minimalna/maksymalna wysokość modułu, (b) overflow — suma wysokości > wnęka pionu, (c) konflikt szuflady frontowej z drzwiami.
export const MODULE_MIN_HEIGHT = Object.freeze({ space: 0, shelf: 0, 'shelf-half': 0, 'drawer-inner': 60, drawer: 90, rod: 30, cargo: 160 });
export const MODULE_MAX_HEIGHT = Object.freeze({ space: 4500, shelf: 0, 'shelf-half': 0, 'drawer-inner': 600, drawer: 2000, rod: 200, cargo: 1600 });

export function moduleHeightBounds(mod) {
  const type = mod && mod.type;
  const min = MODULE_MIN_HEIGHT[type] != null ? MODULE_MIN_HEIGHT[type] : 0;
  const max = MODULE_MAX_HEIGHT[type] != null ? MODULE_MAX_HEIGHT[type] : 4500;
  const autoZero = (type === 'space' || type === 'drawer');
  return { type: type || '', min, max, autoZero };
}

// Walidacja pojedynczej wysokości modułu (wpisanej w pole). Zwraca { ok, reason, height, min, max }.
// reason: 'tooLow' | 'tooHigh' | 'invalid' | null; height = wartość do zapisania (gdy ok) lub najbliższa poprawna.
export function validateModuleHeight(mod, value) {
  const bounds = moduleHeightBounds(mod);
  const raw = String(value == null ? '' : value).trim();
  const v = raw === '' ? NaN : Math.round(Number(raw));
  if (!Number.isFinite(v)) {
    return { ok: false, reason: 'invalid', height: bounds.autoZero ? 0 : bounds.min, min: bounds.min, max: bounds.max };
  }
  if (bounds.autoZero && v === 0) return { ok: true, reason: null, height: 0, min: bounds.min, max: bounds.max };
  if (bounds.min === 0 && bounds.max === 0) return { ok: true, reason: null, height: 0, min: 0, max: 0 };
  if (v < bounds.min) return { ok: false, reason: 'tooLow', height: bounds.min, min: bounds.min, max: bounds.max };
  if (v > bounds.max) return { ok: false, reason: 'tooHigh', height: bounds.max, min: bounds.min, max: bounds.max };
  return { ok: true, reason: null, height: v, min: bounds.min, max: bounds.max };
}

// Wnęka pionu (wewnętrzna wysokość korpusu) — jak w computeCabinetLayout (carcassH − 2×grubość).
export function sectionInnerHeight(cfg) {
  const t = Number(cfg && cfg.thickness) || DEFAULT_T;
  const H = Number(cfg && cfg.height) || 800;
  const isSliding = (cfg && cfg.type) === 'przesuwna';
  let plinthH = (cfg && cfg.plinth && cfg.plinth.enabled && cfg.type !== 'wiszaca') ? Number(cfg.plinth.height) || 0 : 0;
  plinthH = Math.max(0, Math.min(plinthH, H - 250));
  const carcassH = H - plinthH - (isSliding ? 0 : 0);
  return Math.max(10, carcassH - 2 * t);
}

// Efektywna wysokość pasma modułu — te same zasady co computeModuleBands (do sumy overflow).
function interiorBandHeight(mod, t) {
  const m = mod || {};
  const type = m.type;
  const h = Number(m.height) || 0;
  if (type === 'space') return h > 0 ? h : 0;
  if (type === 'shelf' || type === 'shelf-half') return t;
  if (type === 'drawer-inner') return Math.max(60, h || 150);
  if (type === 'drawer') return m.zone ? 0 : (h > 0 ? h : Math.max(90, (Number(m.count) || 1) * 150 + ((Number(m.count) || 1) + 1) * 3));
  if (type === 'rod') return Math.max(30, h || 60);
  if (type === 'cargo') return Math.max(160, h || 500);
  return 0;
}

// Walidacja wnętrza pionu: minimalne/maksymalne wysokości modułów, overflow (suma > wnęka),
// konflikt szuflady frontowej ('drawer') z drzwiami w tym pionie (lub drzwiami przesuwnymi w całym meblu).
// Zwraca { ok, si, innerH, total, overflow, overBy, moduleErrors: { [mid]: { code, min, max, height, type } }, errors: [...], conflicts: [...] }.
export function validateSectionInterior(cfg, si) {
  const c = cfg || {};
  const t = Number(c.thickness) || DEFAULT_T;
  const sections = Array.isArray(c.sections) ? c.sections : [];
  const index = Math.max(0, Math.min(sections.length - 1, Number(si) || 0));
  const sec = sections[index] || { modules: [] };
  const mods = Array.isArray(sec.modules) ? sec.modules : [];
  const innerH = sectionInnerHeight(c);
  const moduleErrors = {};
  const errors = [];
  let total = 0;
  mods.forEach((mod) => {
    if (!mod) return;
    const mid = mod.id || '';
    const type = mod.type || '';
    total += interiorBandHeight(mod, t);
    const bounds = moduleHeightBounds(mod);
    const raw = Number(mod.height);
    const explicit = Number.isFinite(raw) ? raw : 0;
    // Wartości 0 = auto dla space/drawer; dla pozostałych typów 0 oznacza wartość domyślną (150/60/500) — nie błąd.
    if (bounds.min > 0 && explicit > 0 && (explicit < bounds.min || explicit > bounds.max)) {
      const code = explicit < bounds.min ? 'tooLow' : 'tooHigh';
      const e = { code, mid, type, min: bounds.min, max: bounds.max, height: explicit };
      if (mid) moduleErrors[mid] = e;
      errors.push(e);
    }
  });
  const overflow = total > innerH + 0.5;
  const overBy = overflow ? Math.round((total - innerH) * 10) / 10 : 0;
  // Konflikt: szuflada frontowa (drawer) + drzwi w pionie (count > 0 / strefy drzwi) albo drzwi przesuwne.
  const ds = c.doors && Array.isArray(c.doors.perSection) ? c.doors.perSection[index] : null;
  const hasSectionDoors = !!ds && ((Number(ds.count) || 0) > 0 || (Array.isArray(ds.zones) && ds.zones.length > 0));
  const hasSlidingDoors = c.type === 'przesuwna';
  const conflicts = [];
  mods.forEach((mod) => {
    if (!mod || mod.type !== 'drawer') return;
    if (hasSectionDoors || hasSlidingDoors) {
      conflicts.push({ code: 'drawerDoorConflict', si: index, mid: mod.id || '', type: 'drawer', doors: hasSectionDoors ? (Number(ds.count) || 0) : 0, sliding: hasSlidingDoors });
    }
  });
  return {
    ok: !overflow && errors.length === 0 && conflicts.length === 0,
    si: index, innerH, total: Math.round(total * 10) / 10, overflow, overBy,
    moduleErrors, errors, conflicts,
    hasSectionDoors, hasSlidingDoors, doorCount: ds ? (Number(ds.count) || 0) : 0
  };
}

export function validateCabinetInterior(cfg) {
  const c = cfg || {};
  const sections = Array.isArray(c.sections) ? c.sections : [];
  return sections.map((_, i) => validateSectionInterior(c, i));
}

export function normalizeCabinetConfig(input) {
  const src = input && typeof input === 'object' ? input : {};
  const type = CABINET_TYPES.indexOf(src.type) >= 0 ? src.type : 'skrzydlowa';
  const def = sampleConfig(type);
  const cfg = {
    kind: CABINET_KIND_KEY,
    cabinetKind: typeof src.cabinetKind === 'string' ? src.cabinetKind : null, // S267: rodzaj szafki (np. szafka-wiszaca) do reguły zawiasów
    type,
    width: clampNum(src.width, def.width, 80, 6000),
    height: clampNum(src.height, def.height, 50, 4500),
    depth: clampNum(src.depth, def.depth, 80, 1200),
    thickness: clampNum(src.thickness, DEFAULT_T, 12, 25),
    materialId: src.materialId || null,
    doorMaterialId: src.doorMaterialId || null,
    topMaterialId: src.topMaterialId || null, // S317: materiał gładkiego blatu (wierzch)
    // S237: styl frontu (flat / shaker / milled), profil frezu (rect / diamond / arch) i wykończenie (mat / gloss)
    frontStyle: normalizeFrontStyle(src.frontStyle),
    frontProfile: normalizeFrontProfile(src.frontProfile),
    frontEdge: normalizeFrontEdge(src.frontEdge), // S620
    finish: normalizeFinish(src.finish),
    topOverlap: src.topOverlap === 'top' ? 'top' : 'sides',
    noTop: !!src.noTop,
    topRails: src.topRails === true, // S582 (K-10): listwy gornej w szafkach noTop
    doorMount: src.doorMount === 'internal' ? 'internal' : 'external',
    drawerMount: (src.drawerMount === 'inset' || src.drawerMount === 'internal') ? 'inset' : 'external',
    doorOpenDir: src.doorOpenDir === 'right' ? 'right' : 'left',
    lift: normalizeLift(src.lift),
    connections: src.connections === false ? false : true,
    partitionConnectors: src.partitionConnectors === true, // S615: złącza przegród (2× góra + 2× dół na przegrodę)
    connectionTop: normalizeConnType(src.connectionTop),
    connectionBottom: normalizeConnType(src.connectionBottom),
    runner: src.runner || null,
    drawerThickness: clampNum(src.drawerThickness, 16, 12, 25),
    drawerConnector: src.drawerConnector === 'eccentric' ? 'eccentric' : 'confirmat',
    connectionVariant: src.connectionVariant || null,
    drawerConnVariant: src.drawerConnVariant || null,
    hangers: src.hangers != null ? clampNum(src.hangers, 0, 0, 12) : null,
    railStyle: src.railStyle === 'panel' ? 'panel' : 'appliance',
    railInset: clampNum(src.railInset, 30, 0, 400),
    plinth: {
      enabled: type === 'wiszaca' ? false : (src.plinth ? !!src.plinth.enabled : !!def.plinth.enabled),
      height: clampNum(src.plinth && src.plinth.height, def.plinth.height, 0, 300),
      type: src.plinth && src.plinth.type === 'legs' ? 'legs' : (src.plinth && src.plinth.type === 'panelLegs' ? 'panelLegs' : 'board')
    },
    back: {
      type: src.back && src.back.type === 'board' ? 'board' : 'mdf',
      mount: src.back && src.back.mount === 'groove' ? 'groove' : 'rear'
    },
    sections: [],
    doors: { perSection: [], overlay: false, gap: 4, mirror: false, drawerGap: 3 },
    sliding: {
      leaves: Math.round(clampNum(src.sliding && src.sliding.leaves, def.sliding.leaves, 2, 4)),
      system: (src.sliding && src.sliding.system) || def.sliding.system,
      // mirrorLeaf: numer skrzydła (1..4) z lustrzaną taflą; 0 = brak
      mirrorLeaf: Math.round(clampNum(src.sliding && src.sliding.mirrorLeaf, 0, 0, 4))
    },
    wall: ['back', 'front', 'left', 'right'].indexOf(src.wall) >= 0 ? src.wall : 'back',
    wallOrder: (src.wallOrder === 'legacy' || src.wallOrder === 'ltr') ? src.wallOrder : 'ltr',
    offset: Math.max(0, Number(src.offset) || 0),
    mountY: clampNum(src.mountY, def.mountY, 0, 4000)
  };
  const secs = Array.isArray(src.sections) && src.sections.length ? src.sections : def.sections;
  cfg.sections = secs.map((s) => ({
    width: Math.max(SECTION_MIN_W, Math.round(Number(s && s.width) || 400)),
    modules: (Array.isArray(s && s.modules) ? s.modules : []).map(normalizeModule).filter(Boolean)
  }));
  const dd = src.doors && typeof src.doors === 'object' ? src.doors : {};
  const per = Array.isArray(dd.perSection) ? dd.perSection : [];
  const normZone = (z) => (z && Number.isFinite(Number(z.y0)) && Number.isFinite(Number(z.y1)) ? { y0: Number(z.y0), y1: Number(z.y1) } : null);
  const normZones = (zs) => (Array.isArray(zs) ? zs : []).map((z) => ({
    count: Math.max(1, Math.min(2, Math.round(Number(z && z.count) || 1))),
    y0: Number(z && z.y0) || 0,
    y1: Number(z && z.y1) || 0,
    name: z && z.name ? String(z.name) : null
  })).filter((z) => z.y1 > z.y0);
  cfg.doors.perSection = cfg.sections.map((s, i) => {
    const d = per[i] || { count: (def.doors.perSection[i] || { count: 0 }).count || 0, rows: 1, splitH: 0 };
    const out = {
      count: Math.max(0, Math.min(2, Math.round(Number(d.count) || 0))),
      rows: Number(d.rows) === 2 ? 2 : 1,
      splitH: Math.max(0, Math.round(Number(d.splitH) || 0))
    };
    if (d.openDir === 'left' || d.openDir === 'right') out.openDir = d.openDir;
    if (d.pullout) out.pullout = true;
    if (d.name) out.name = String(d.name);
    const z = normZone(d.zone);
    if (z) out.zone = z;
    const zs = normZones(d.zones);
    if (zs.length) out.zones = zs;
    return out;
  });
  cfg.doors.overlay = !!dd.overlay;
  cfg.doors.gap = clampNum(dd.gap, 4, 0, 30);
  cfg.doors.mirror = !!dd.mirror;
  cfg.doors.drawerGap = clampNum(dd.drawerGap, 3, 0, 20);
  fitCabinetSections(cfg);
  return cfg;
}

function shrinkToFit(heights, mods, avail, t, skip) {
  const shelfIdx = [];
  const soft = [];
  mods.forEach((m, i) => {
    if (skip && skip.indexOf(i) >= 0) return;
    if (m.type === 'shelf' || m.type === 'shelf-half') shelfIdx.push(i);
    else soft.push(i);
  });
  const shelfH = shelfIdx.length * t;
  const softSum = soft.reduce((a, i) => a + heights[i], 0);
  const room = Math.max(0, avail - shelfH);
  if (softSum <= room + 0.01) return false;
  const k = room / softSum;
  soft.forEach((i) => { heights[i] = heights[i] * k; });
  return true;
}

// Wysokości pasm modułów (od góry do dołu). Zwraca { heights, overflow }.
function computeModuleBands(mods, avail, t) {
  const bands = mods.map((m) => {
    if (m.type === 'space') return m.height > 0 ? m.height : 0;
    if (m.type === 'shelf' || m.type === 'shelf-half') return t;
    if (m.type === 'drawer-inner') return Math.max(60, m.height || 150);
    if (m.type === 'drawer') return m.zone ? 0 : (m.height > 0 ? m.height : Math.max(90, (m.count || 1) * 150 + ((m.count || 1) + 1) * 3));
    if (m.type === 'rod') return Math.max(30, m.height || 60);
    if (m.type === 'cargo') return Math.max(160, m.height || 500);
    return 0;
  });
  const heights = bands.slice();
  const auto = [];
  mods.forEach((m, i) => { if (m.type === 'space' && !(m.height > 0)) auto.push(i); });
  let overflow = false;
  if (auto.length) {
    const rest = avail - heights.reduce((a, b) => a + b, 0);
    if (rest >= 0) {
      auto.forEach((i) => { heights[i] = rest / auto.length; });
    } else {
      auto.forEach((i) => { heights[i] = 0; });
      overflow = shrinkToFit(heights, mods, avail, t, auto) || overflow;
    }
  } else {
    const total = heights.reduce((a, b) => a + b, 0);
    const leftover = avail - total;
    if (Math.abs(leftover) > 0.5) {
      const spaces = mods.map((m, i) => (m.type === 'space' ? i : -1)).filter((i) => i >= 0);
      if (spaces.length) {
        const last = spaces[spaces.length - 1];
        if (heights[last] + leftover >= 40) {
          heights[last] += leftover;
        } else {
          const spSum = spaces.reduce((a, i) => a + heights[i], 0) || 1;
          const target = spSum + leftover;
          if (target <= 0) {
            spaces.forEach((i) => { heights[i] = 0; });
            overflow = shrinkToFit(heights, mods, avail, t, spaces) || overflow;
          } else {
            spaces.forEach((i) => { heights[i] = heights[i] * target / spSum; });
          }
        }
      } else if (leftover < 0) {
        overflow = shrinkToFit(heights, mods, avail, t, []) || overflow;
      }
    }
  }
  return { heights, overflow };
}

// Pełny układ mebla: piony, elementy (pasma), drzwi (zwykłe lub przesuwne), ostrzeżenia.
export function computeCabinetLayout(input) {
  const cfg = normalizeCabinetConfig(input);
  const t = cfg.thickness, W = cfg.width, H = cfg.height, D = cfg.depth;
  const isSliding = cfg.type === 'przesuwna';
  let plinthH = (cfg.plinth.enabled && cfg.type !== 'wiszaca') ? cfg.plinth.height : 0;
  plinthH = Math.max(0, Math.min(plinthH, H - 250));
  const slidingZone = isSliding ? (2 * t + SLIDING_ZONE) : 0;
  const bodyD = Math.max(120, D - slidingZone);
  const bodyZ = isSliding ? -slidingZone / 2 : 0;
  const carcassH = H - plinthH;
  const innerW = W - 2 * t;
  const innerH = Math.max(10, carcassH - 2 * t);
  const innerD = Math.max(10, bodyD - 2 * t);
  const yBot = plinthH + t;
  const yTop = plinthH + carcassH - t;
  const warnings = [];
  const sections = [];
  let x = -W / 2 + t;
  for (let i = 0; i < cfg.sections.length; i++) {
    const sec = cfg.sections[i];
    const w = sec.width;
    const cx = x + w / 2;
    const x0 = x, x1 = x + w;
    const mb = computeModuleBands(sec.modules, innerH, t);
    if (mb.overflow) warnings.push({ code: 'overflow', section: i });
    let cursor = yTop;
    const items = [];
    for (let k = 0; k < sec.modules.length; k++) {
      const band = mb.heights[k];
      const y1 = cursor;
      let y0 = cursor - band;
      if (y0 < yBot) y0 = yBot;
      const h = y1 - y0;
      if (band > 0.5 && h > 0.5) {
        items.push({ mod: sec.modules[k], type: sec.modules[k].type, band: h, y0, y1, height: h });
      }
      cursor = y0;
      if (cursor <= yBot + 0.01) { cursor = yBot; break; }
    }
    for (const m of sec.modules) {
      if (m.type === 'drawer' && m.zone) {
        const ya = Math.max(0, Math.min(m.zone.y0, m.zone.y1));
        const yb = Math.max(0, Math.max(m.zone.y0, m.zone.y1));
        if (yb - ya > 0.5) items.push({ mod: m, type: 'drawer', band: yb - ya, y0: ya, y1: yb, height: yb - ya });
      }
    }
    items.sort((a, b) => b.y1 - a.y1);
    if (!mb.overflow && !sec.modules.some((m) => m.type === 'space')) {
      const sumBands = mb.heights.reduce((a, b) => a + b, 0);
      if (Math.abs(sumBands - innerH) > 1) warnings.push({ code: 'noSpace', section: i });
    }
    sections.push({ index: i, x0, x1, cx, w, modules: sec.modules, items });
    x = x1 + t;
  }
  // drzwi
  const doors = [];
  const doorBottom = cfg.doorMount === 'internal' ? plinthH + t + 3 : plinthH + 3;
  const doorTop = cfg.doorMount === 'internal' ? H - t - 3 : H - 3;
  const doorAreaH = Math.max(20, doorTop - doorBottom);
  let sliding = null;
  if (isSliding) {
    const sys = slidingSystemById(cfg.sliding.system);
    const overlap = sys.overlap || 30;
    const want = cfg.sliding.leaves;
    const minForWidth = Math.max(2, Math.ceil((innerW - overlap) / Math.max(200, (sys.maxLeafW || 1100) - overlap)));
    const leafCount = Math.max(want, minForWidth);
    const doorW = Math.max(100, (innerW + overlap * (leafCount - 1)) / leafCount);
    const topClear = sys.topClear || 40;
    const bottomClear = sys.bottomClear || 15;
    const doorH = Math.max(150, H - plinthH - topClear - bottomClear);
    const yc = plinthH + bottomClear + doorH / 2;
    const gap = SLIDING_LEAF_GAP;
    const zFront = D / 2 - t / 2;
    const zBack = D / 2 - 1.5 * t - gap;
    const leafPositions = [];
    for (let i = 0; i < leafCount; i++) leafPositions.push({ xL: -innerW / 2 + doorW / 2 + i * (doorW - overlap), front: i % 2 === 0 });
    leafPositions.forEach((lp, i) => {
      const front = lp.front;
      const xL = lp.xL;
      const z = front ? zFront : zBack;
      const tr = slidingLeafTravel(xL, doorW, front, front ? 1 : -1, innerW, leafPositions);
      doors.push({ sliding: true, index: i, front, x: xL, y: yc, w: doorW, h: doorH, z, slideDir: tr.slideDir, slideTravel: tr.slideTravel, system: sys.id, overlap, mirror: cfg.sliding.mirrorLeaf === i + 1 });
    });
    sliding = { leafCount, doorW, doorH, overlap, topClear, bottomClear, yc, zFront, zBack, system: sys.id, systemName: sys.name, maxLeafW: sys.maxLeafW, maxWeightKg: sys.maxWeightKg, mirrorLeaf: cfg.sliding.mirrorLeaf };
  } else {
    const gap = cfg.doors.gap;
    // S373: nakladane fronty takze dla mebli z wieloma pionami (np. szafka wiszaca w Biurze) —
    // drzwi zachodza na wspolny słupek, zamiast go pokazywać między skrzydłami. Wyjątek: ciągi z witrynami/zonami
    // (kuchnia) zostaja w starym ukladzie.
    const hasComplexFronts = sections.some((s, si) => { const d = cfg.doors.perSection[si]; return !!(d && (d.pullout || (d.zones && d.zones.length))); });
    const overlay = !!cfg.doors.overlay && (sections.length === 1 || !hasComplexFronts);
    const zDoor = cfg.doorMount === 'internal' ? D / 2 - t / 2 : D / 2 + t / 2;
    const pushRow = (si, ds, cnt, xList, w1, y0, y1, row, rowsN, nameOverride, pullout) => {
      const hh = y1 - y0;
      if (hh < 1) return;
      const yc = (y0 + y1) / 2;
      const openDir = (ds && ds.openDir) || cfg.doorOpenDir;
      for (let si2 = 0; si2 < cnt; si2++) {
        let side;
        if (cnt === 1) side = openDir === 'right' ? 'right' : 'left';
        else side = si2 === 0 ? 'left' : 'right';
        const ent = { section: si, row, rows: rowsN, count: cnt, side, x: xList[si2], y: yc, w: w1, h: hh, z: zDoor };
        if (nameOverride) ent.name = nameOverride;
        if (pullout) ent.pullout = true;
        if (cfg.doors.mirror) ent.mirror = true;
        doors.push(ent);
      }
    };
    const splitRows = (si, ds, cnt, xList, w1, y0, y1, nameOverride, pullout) => {
      const rowsN = ds.rows === 2 ? 2 : 1;
      const areaH = Math.max(20, y1 - y0);
      if (rowsN === 2) {
        const splitH = ds.splitH > 0 ? Math.max(120, Math.min(areaH - 120, ds.splitH)) : areaH / 2;
        const h1 = Math.max(40, splitH - gap / 2);
        pushRow(si, ds, cnt, xList, w1, y1 - h1, y1, 0, 2, nameOverride, pullout);
        const h2 = Math.max(40, areaH - splitH - gap / 2);
        pushRow(si, ds, cnt, xList, w1, y0, y0 + h2, 1, 2, nameOverride, pullout);
      } else {
        pushRow(si, ds, cnt, xList, w1, y0, y1, 0, 1, nameOverride, pullout);
      }
    };
    const sizesFor = (si, cnt) => {
      const sec = sections[si];
      if (overlay) {
        if (sections.length === 1) {
          const dw = cfg.doorMount === 'internal' ? innerW - 6 : W - 6;
          if (cnt === 1) return { xList: [sec.cx], w1: dw };
          const half = (dw - 12) / 2;
          return { xList: [sec.cx - half / 2 - 3, sec.cx + half / 2 + 3], w1: half };
        }
        // S373: wielopionowy uklad nakladany — każde skrzydlo obejmuje pol słupka z każdej strony;
        // skrzydla dwoch sasiadujacych pionow spotykaja sie w polowie slupka z 4 mm szczelina.
        const isFirst = si === 0, isLast = si === sections.length - 1;
        const spanX0 = isFirst ? -W / 2 : sec.x0 - t / 2;
        const spanX1 = isLast ? W / 2 : sec.x1 + t / 2;
        const span = spanX1 - spanX0;
        const margin = cfg.doorMount === 'internal' ? 3 : 3;
        if (cnt === 1) return { xList: [(spanX0 + spanX1) / 2], w1: Math.max(40, span - 2 * margin) };
        const w1 = Math.max(40, (span - 2 * margin - gap) / 2);
        return { xList: [spanX0 + margin + w1 / 2, spanX1 - margin - w1 / 2], w1 };
      }
      const w1 = cnt === 1 ? (sec.w - 2 * gap) : (sec.w - 3 * gap) / 2;
      const xList = cnt === 1 ? [sec.cx] : [sec.cx - w1 / 2 - gap / 2, sec.cx + w1 / 2 + gap / 2];
      return { xList, w1 };
    };
    for (let i = 0; i < sections.length; i++) {
      const ds = cfg.doors.perSection[i] || { count: 0, rows: 1, splitH: 0 };
      const sec = sections[i];
      if (ds.zones && ds.zones.length) {
        for (const zn of ds.zones) {
          const cnt = zn.count === 2 ? 2 : 1;
          const sz = sizesFor(i, cnt);
          splitRows(i, ds, cnt, sz.xList, sz.w1, zn.y0, zn.y1, zn.name, false);
        }
        continue;
      }
      const count = ds.count === 2 ? 2 : (ds.count === 1 ? 1 : 0);
      if (!count && !ds.pullout) continue;
      const y0 = ds.zone ? Math.min(ds.zone.y0, ds.zone.y1) : doorBottom;
      const y1 = ds.zone ? Math.max(ds.zone.y0, ds.zone.y1) : doorTop;
      if (ds.pullout) {
        const sz = sizesFor(i, 1);
        let xp = sz.xList[0], wp = sz.w1;
        if (!overlay) { wp = sec.w - 2 * gap; xp = sec.cx; }
        pushRow(i, ds, 1, [xp], wp, y0, y1, 0, 1, ds.name || null, true);
      } else {
        const cnt = count === 2 ? 2 : 1;
        const sz = sizesFor(i, cnt);
        splitRows(i, ds, cnt, sz.xList, sz.w1, y0, y1, ds.name || null, false);
      }
    }
  }
  return {
    cfg, t, W, H, D, type: cfg.type,
    plinthH, carcassH, bodyD, bodyZ, innerW, innerH, innerD, yBot, yTop,
    sections, doors, sliding, warnings,
    doorBottom, doorTop, doorAreaH
  };
}

// Szybkie liczniki elementów układu (do podglądu/statusu).
export function countLayoutModules(lay) {
  const c = { space: 0, shelf: 0, 'shelf-half': 0, 'drawer-inner': 0, drawer: 0, rod: 0, cargo: 0 };
  lay.sections.forEach((s) => s.items.forEach((it) => { c[it.type] = (c[it.type] || 0) + 1; }));
  return c;
}


// --- Wspolny uklad modulow wnetrza (szafa przesuwna, garderoba, stary edytor) ---
export function normalizeInteriorModule(m) {
  if (!m || typeof m !== 'object') return null;
  let type = String(m.type || '');
  if (type === 'rail' || type === 'hanging' || type === 'drazek') type = 'rail';
  else if (type === 'shelf' || type === 'shelves' || type === 'polka') type = 'shelf';
  else if (type === 'drawer' || type === 'drawers' || type === 'szuflady') type = 'drawer';
  else if (!type) type = Number(m.count) > 0 ? 'drawer' : 'shelf';
  else return null;
  const out = { type, height: Math.max(0, Number(m.height) || 0) };
  if (m.id) out.id = m.id;
  if (type === 'drawer') out.count = Math.max(1, Math.min(8, Math.round(Number(m.count) || 3)));
  return out;
}

export function legacyModulesForType(type, p) {
  const sn = Math.max(1, Math.min(10, Math.round(Number(p && p.interiorShelfCount) || 3)));
  const dn = Math.max(1, Math.min(8, Math.round(Number(p && p.interiorDrawerCount) || 3)));
  if (type === 'shelves') { const out = []; for (let i = 0; i < sn; i++) out.push({ type: 'shelf', height: 0 }); return out; }
  if (type === 'drawers') return [{ type: 'drawer', count: dn, height: 0 }];
  if (type === 'mixed') return [{ type: 'drawer', count: dn, height: 0 }, { type: 'shelf', height: 0 }, { type: 'rail', height: 0 }];
  return [{ type: 'rail', height: 0 }];
}

// Układa moduły sekcji od dołu do góry w przedziale [yBot, yTop]. Skaluje sumę wysokości do wnętrza,
// zwraca pozycje półek, drążków i szuflad (współrzędne przekazane przez wołającego: mm).
export function layoutInteriorModules(mods, yBot, yTop, tIn) {
  const t = tIn || 18;
  const list = (Array.isArray(mods) ? mods : []).map((m) => normalizeInteriorModule(m)).filter(Boolean);
  const avail = Math.max(10, yTop - yBot);
  const reqs = list.map((m) => {
    if (m.type === 'drawer') return m.height > 0 ? m.height : Math.max(60, m.count * 150);
    if (m.type === 'shelf') return m.height > 0 ? m.height : 320;
    return m.height > 0 ? m.height : 900;
  });
  const sum = reqs.reduce((a, b) => a + b, 0) || 1;
  const scale = avail / sum;
  const out = { items: [], shelfYs: [], railYs: [], drawers: [], topShelves: [] };
  let y = yBot;
  for (let i = 0; i < list.length; i++) {
    const m = list[i];
    const band = reqs[i] * scale;
    const y0 = y, y1 = y + band;
    const item = { mod: m, type: m.type, y0, y1, band };
    if (m.type === 'drawer') {
      const cnt = Math.max(1, Math.min(8, Number(m.count) || 3));
      const gap = 3;
      const dh = Math.max(10, (band - (cnt + 1) * gap) / cnt);
      const rects = [];
      for (let k = 0; k < cnt; k++) {
        const a = y0 + gap + k * (dh + gap);
        const b = Math.min(y1, a + dh);
        if (b - a < 5) continue;
        rects.push({ y0: a, y1: b, dh: b - a });
        out.drawers.push({ y0: a, y1: b, dh: b - a });
      }
      item.drawers = rects;
      // Blat/półka nad szufladami: gdy nad modułem szuflad jest jeszcze inny moduł, płyta leży
      // bezpośrednio na górnej szufladzie (a nie dopiero pod sufitem następnego pasma „półki”).
      if (i < list.length - 1) {
        const tsy = Math.min(yTop - t / 2, y1 + t / 2);
        if (tsy >= y1 - 0.01) { item.topShelfY = tsy; out.topShelves.push(tsy); }
      }
    } else if (m.type === 'shelf') {
      const sy = Math.max(yBot + t / 2, Math.min(yTop - t / 2, y1 - t / 2));
      item.shelfY = sy;
      out.shelfYs.push(sy);
    } else {
      const ry = Math.max(y0 + 20, Math.min(y1 - 30, y1 - 70));
      item.railY = ry;
      out.railYs.push(ry);
    }
    out.items.push(item);
    y = y1;
  }
  return out;
}
