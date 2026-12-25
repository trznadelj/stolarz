// module-library.js — biblioteka gotowych modułów meblowych (szafy, kuchnie, garderoby).
// Każdy moduł to zestaw parametrów istniejącego szablonu (templates.js) — nie duplikujemy generatorów.
// Wstawianie jednym kliknięciem: insertLibraryModule(id) korzysta z templates.applyTemplate / generateFor.
import * as store from './store.js';
import * as templates from './templates.js';
import { t as tr } from './i18n.js';
import { sampleConfig, newModuleId } from './cabinet-model.js';

// Kategorie w oknie biblioteki (kolejność ma znaczenie).
export const LIBRARY_CATEGORIES = [
  { key: 'wardrobes', icon: '🚪' },
  { key: 'kitchen', icon: '🍳' },
  { key: 'walkin', icon: '👔' }
];

// Konfiguracja szafy 3-drzwiowej: 2 piony (2 skrzydła + 1 skrzydło) w uniwersalnym modelu mebla.
function threeDoorWardrobeConfig() {
  const mk = (type, extra) => Object.assign({ id: newModuleId(), type, height: 0 }, extra || {});
  const cfg = sampleConfig('skrzydlowa');
  cfg.width = 1200;
  cfg.height = 2000;
  cfg.depth = 600;
  cfg.plinth = { enabled: false, height: 0, type: 'panelLegs' };
  cfg.back = { type: 'board' };
  cfg.sections = [
    { width: 780, modules: [mk('rod', { height: 60 }), mk('space'), mk('shelf'), mk('space')] },
    { width: 384, modules: [mk('shelf'), mk('space'), mk('shelf'), mk('space'), mk('space')] }
  ];
  cfg.doors.perSection = [
    { count: 2, rows: 1, splitH: 0 },
    { count: 1, rows: 1, splitH: 0 }
  ];
  cfg.doors.overlay = true;
  return cfg;
}

export const MODULE_LIBRARY = [
  // ── Szafy ──
  {
    id: 'szafa-2d-800',
    category: 'wardrobes',
    kind: 'szafa',
    icon: '🚪',
    labelKey: 'lib.mod.szafa2d800',
    specKey: 'lib.spec.szafa2d800',
    dims: { w: 800, h: 2000, d: 600 },
    params: { width: 800, height: 2000, depth: 600, doors: 2, shelfCount: 1, hangingRail: true }
  },
  {
    id: 'szafa-3d-1200',
    category: 'wardrobes',
    kind: 'mebel-generyczny',
    icon: '🚪',
    labelKey: 'lib.mod.szafa3d1200',
    specKey: 'lib.spec.szafa3d1200',
    dims: { w: 1200, h: 2000, d: 600 },
    params: threeDoorWardrobeConfig
  },
  {
    id: 'szafa-przesuwna-2000',
    category: 'wardrobes',
    kind: 'szafa-przesuwna',
    icon: '🚪',
    labelKey: 'lib.mod.szafaPrzesuwna2000',
    specKey: 'lib.spec.szafaPrzesuwna2000',
    dims: { w: 2000, h: 2200, d: 620 },
    params: { width: 2000, height: 2200, depth: 620, doors: 2, hangingRail: true }
  },
  {
    id: 'szafka-nocna',
    category: 'wardrobes',
    kind: 'nocna',
    icon: '🛏️',
    labelKey: 'lib.mod.szafkaNocna',
    specKey: 'lib.spec.szafkaNocna',
    dims: { w: 450, h: 500, d: 400 },
    params: { width: 450, height: 500, depth: 400, drawers: 2 }
  },
  {
    id: 'komoda-1000',
    category: 'wardrobes',
    kind: 'komoda',
    icon: '🗃️',
    labelKey: 'lib.mod.komoda1000',
    specKey: 'lib.spec.komoda1000',
    dims: { w: 1000, h: 800, d: 420 },
    params: { width: 1000, height: 800, depth: 420, drawers: 4 }
  },

  // ── Kuchnie ──
  {
    id: 'szafka-dolna-600',
    category: 'kitchen',
    kind: 'szafka-kuchenna',
    icon: '🍽️',
    labelKey: 'lib.mod.szafkaDolna600',
    specKey: 'lib.spec.szafkaDolna600',
    dims: { w: 600, h: 720, d: 560 },
    params: { width: 600, height: 720, depth: 560, doors: 2, drawers: 0, shelfCount: 1, legsOn: true, legs: 100, noTop: true }
  },
  {
    id: 'szafka-pod-zlew-800',
    category: 'kitchen',
    kind: 'szafka-pod-zlew',
    icon: '🍽',
    labelKey: 'lib.mod.szafkaPodZlew800',
    specKey: 'lib.spec.szafkaPodZlew800',
    dims: { w: 800, h: 720, d: 560 },
    params: { width: 800, height: 720, depth: 560, doors: 2, drawers: 0, shelfCount: 0 }
  },
  {
    id: 'szafka-wiszaca-600',
    category: 'kitchen',
    kind: 'szafka-wiszaca',
    icon: '🧺',
    labelKey: 'lib.mod.szafkaWiszaca600',
    specKey: 'lib.spec.szafkaWiszaca600',
    dims: { w: 600, h: 700, d: 320 },
    params: { width: 600, height: 700, depth: 320, doors: 2, shelfCount: 1 }
  },
  {
    id: 'slupek-kuchenny-600',
    category: 'kitchen',
    kind: 'szafka',
    icon: '▮',
    labelKey: 'lib.mod.slupekKuchenny600',
    specKey: 'lib.spec.slupekKuchenny600',
    dims: { w: 600, h: 2100, d: 560 },
    params: { width: 600, height: 2100, depth: 560, doors: 2, drawers: 0, shelfCount: 4, legs: 0 }
  },
  {
    id: 'szuflady-kuchenne-600',
    category: 'kitchen',
    kind: 'szuflady-kuchnia',
    icon: '🗄️',
    labelKey: 'lib.mod.szufladyKuchenne600',
    specKey: 'lib.spec.szufladyKuchenne600',
    dims: { w: 600, h: 720, d: 560 },
    params: { width: 600, height: 720, depth: 560, doors: 0, drawers: 4, shelfCount: 0 }
  },
  {
    id: 'szafka-cargo-300',
    category: 'kitchen',
    kind: 'szafka-cargo',
    icon: '🥫',
    labelKey: 'lib.mod.szafkaCargo300',
    specKey: 'lib.spec.szafkaCargo300',
    dims: { w: 300, h: 720, d: 560 },
    params: { width: 300, height: 720, depth: 560, doors: 1, shelfCount: 3 }
  },
  // S157: kosze kuchenne Belmeb / GTV — cargo 150, Maxima (2 kosze), segregacja odpadów 2×15 / 3×15.
  {
    id: 'szafka-cargo-150',
    category: 'kitchen',
    kind: 'szafka-cargo',
    icon: '🥫',
    labelKey: 'kt.type.cargo150',
    specKey: 'tpl.cargo',
    dims: { w: 150, h: 720, d: 560 },
    params: { width: 150, height: 720, depth: 560, doors: 1, shelfCount: 3 }
  },
  {
    id: 'szafka-cargo-maxima-300',
    category: 'kitchen',
    kind: 'szafka-cargo',
    icon: '🥫',
    labelKey: 'kt.type.cargoMaxima',
    specKey: 'tpl.cargo',
    dims: { w: 300, h: 720, d: 560 },
    params: { width: 300, height: 720, depth: 560, doors: 1, shelfCount: 2, cargoMaxima: true }
  },
  {
    id: 'szafka-kosz-2x15-450',
    category: 'kitchen',
    kind: 'szafka-kosz',
    icon: '♻️',
    labelKey: 'kt.type.waste2x15',
    specKey: 'tpl.wasteCabinet',
    dims: { w: 450, h: 720, d: 560 },
    params: { width: 450, height: 720, depth: 560, doors: 0, wasteConfig: '2x15' }
  },
  {
    id: 'szafka-kosz-3x15-600',
    category: 'kitchen',
    kind: 'szafka-kosz',
    icon: '♻️',
    labelKey: 'kt.type.waste3x15',
    specKey: 'tpl.wasteCabinet',
    dims: { w: 600, h: 720, d: 560 },
    params: { width: 600, height: 720, depth: 560, doors: 0, wasteConfig: '3x15' }
  },

  // ── Garderoby ──
  {
    id: 'garderoba-otwarta-2400',
    category: 'walkin',
    kind: 'garderoba',
    icon: '👔',
    labelKey: 'lib.mod.garderobaOtwarta2400',
    specKey: 'lib.spec.garderobaOtwarta2400',
    dims: { w: 2400, h: 2200, d: 600 },
    params: { width: 2400, height: 2200, depth: 600, sections: 3, shelfCount: 4, drawerCount: 3 }
  },
  {
    // Garderoba narożna w L: dwa skrzydła z szablonu garderoba, drugie obrócone o 90°.
    id: 'garderoba-narozna',
    category: 'walkin',
    icon: '👔',
    labelKey: 'lib.mod.garderobaNarozna',
    specKey: 'lib.spec.garderobaNarozna',
    dims: { w: 1800, h: 2200, d: 600 },
    parts: [
      {
        kind: 'garderoba',
        params: { width: 1800, height: 2200, depth: 600, sections: 2, shelfCount: 4, drawerCount: 2 },
        offset: { dx: 0, dz: 0 },
        ryDeg: 0
      },
      {
        kind: 'garderoba',
        params: { width: 1200, height: 2200, depth: 600, sections: 2, shelfCount: 4, drawerCount: 2 },
        offset: { dx: 600, dz: 900 },
        ryDeg: 90
      }
    ]
  }
];

export function getLibraryModule(id) {
  return MODULE_LIBRARY.find((m) => m.id === id) || null;
}

export function libraryModulesFor(category) {
  return MODULE_LIBRARY.filter((m) => m.category === category);
}

export function libraryCategoryLabel(cat) {
  return tr('lib.cat.' + cat.key);
}

export function libraryModuleLabel(item) {
  return tr(item.labelKey);
}

export function libraryModuleSpec(item) {
  return tr(item.specKey);
}

export function libraryModuleDims(item) {
  if (item.dims) return item.dims;
  const tpl = templates.getTemplate(item.kind);
  const d = (tpl && tpl.defaults) || {};
  const p = typeof item.params === 'function' ? item.params() : (item.params || {});
  return {
    w: p.width != null ? p.width : d.width,
    h: p.height != null ? p.height : d.height,
    d: p.depth != null ? p.depth : d.depth
  };
}

export function resolveModuleParams(item) {
  return typeof item.params === 'function' ? item.params() : (item.params || {});
}

function resolvePartParams(part) {
  return typeof part.params === 'function' ? part.params() : (part.params || {});
}

// Wstawia gotowy moduł jednym kliknięciem. Zwraca { id, groups } albo null.
export function insertLibraryModule(id) {
  const item = getLibraryModule(id);
  if (!item) return null;
  const label = libraryModuleLabel(item);
  if (!Array.isArray(item.parts) || !item.parts.length) {
    const g = templates.applyTemplate(item.kind, resolveModuleParams(item), { label });
    return g ? { id: item.id, groups: [g.gid] } : null;
  }
  const parts = item.parts;
  const first = templates.applyTemplate(parts[0].kind, resolvePartParams(parts[0]), { label: label + ' A', noHook: true });
  if (!first) return null;
  const gids = [first.gid];
  for (let i = 1; i < parts.length; i++) {
    const part = parts[i];
    const off = part.offset || {};
    const res = templates.applyTemplate(part.kind, resolvePartParams(part), {
      label: label + ' ' + String.fromCharCode(65 + i),
      atX: first.spawnX + (off.dx || 0),
      atZ: (off.dz || 0),
      ryDeg: part.ryDeg || 0,
      noUndo: true,
      noHook: true
    });
    if (res) gids.push(res.gid);
  }
  store.setSelectedId(null);
  store.setMultiSelect([]);
  store.hooks.afterStateChange();
  return { id: item.id, groups: gids };
}
