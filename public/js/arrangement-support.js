// S425: audyt edytora — które akcje „Dodaj półkę / szufladę / drzwi / przegrodę” naprawdę zmieniają zestaw.
// Rodzaje z ustalonym wnętrzem (kosze cargo, kosz na odpady, piekarnik, obudowa lodówki, słupki AGD) — bez martwych przycisków.
import { PARAM_DEFS, generateFor } from './templates.js';
import * as store from './store.js';

export const FIXED_INTERIOR_KINDS = Object.freeze([
  'szafka-cargo', 'szafka-cargo-wysoka', 'szafka-kosz', 'szafka-pod-piekarnik',
  'obudowa-lodowki', 'slupek-piekarnik', 'slupek-cargo-agd'
]);

// S425: szafki wiszące tylko drzwi/półki — bez szuflad (nawet gdy generator technicznie je zna).
export const WALL_NO_DRAWER_KINDS = Object.freeze(['szafka-wiszaca', 'szafka-pod-okap']);

const CACHE = {};

function signature(els) {
  return (els || []).map((e) => [
    e.type, e.appliance || '', e.doorType || '', e.doorMount || '',
    Math.round(Number(e.width) || 0), Math.round(Number(e.height) || 0), Math.round(Number(e.depth) || 0),
    Math.round(((e.transform && e.transform.x) || 0) * 10),
    Math.round(((e.transform && e.transform.y) || 0) * 10),
    Math.round(((e.transform && e.transform.z) || 0) * 10)
  ].join(':')).sort().join('|');
}

function changes(kind, base, patch) {
  try {
    const a = signature(generateFor(kind, Object.assign({}, base, patch)));
    const b = signature(generateFor(kind, Object.assign({}, base)));
    return a !== b;
  } catch (e) { return false; }
}

// Dla danego rodzaju: czy +półka / +szuflada / +drzwi faktycznie coś zmieniają (porównanie wygenerowanych elementów).
export function arrangementSupport(kind) {
  if (CACHE[kind]) return CACHE[kind];
  const fixed = FIXED_INTERIOR_KINDS.indexOf(kind) >= 0;
  const wallNoDrawer = WALL_NO_DRAWER_KINDS.indexOf(kind) >= 0;
  const out = { shelf: false, drawer: false, door: false, divider: !fixed, fixed, wallNoDrawer };
  const def = PARAM_DEFS[kind] ? PARAM_DEFS[kind].params : null;
  if (def && !fixed) {
    const mats = (store.state && store.state.materials) || [];
    const base = Object.assign({}, def, { materialId: def.materialId || (mats[0] && mats[0].id) || null });
    out.shelf = changes(kind, base, { shelfCount: (Number(base.shelfCount) || 0) + 1 });
    out.drawer = !wallNoDrawer && changes(kind, base, { drawers: (Number(base.drawers) || 0) + 1 });
    const d = Number(base.doors) || 0;
    out.door = kind !== 'regal' && changes(kind, base, { doors: d >= 2 ? 0 : d + 1 });
  }
  CACHE[kind] = out;
  return out;
}
