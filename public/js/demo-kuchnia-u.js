// S241 TYMCZASOWY PRZYKŁAD — kuchnia w U (3 ściany) dokładnie jak w filmie 13 v4.
// Do usunięcia w całości: ten plik + wpisy „S241” w app.js, demo-link.js, i18n.js, scripts/tests/s241-kuchnia-u.test.mjs.
// Pokój 3000×4000×2500; ciągi: lewa (narożna 128×60 LeMans II + szafka-kosz pod zlew 600 + szuflady 600),
// tył (odsunięcie 600: szuflady 600 + szafka 600 + szafka 560), prawa (alignEnd: zmywarka 600 + 2× szafka 600 + słupek AGD 600 piekarnik+mikrofala z 2 szufladami + narożna 128×60 Magic Corner II).
import * as store from './store.js';
import * as kitchen from './kitchen.js';
import * as decorations from './decorations.js';
import * as i18n from './i18n.js';

export const KUCHNIA_U_ROOM = { width: 3000, depth: 4000, height: 2500 };
export const KUCHNIA_U_MATERIAL = 'm-sonoma18'; // Dąb Sonoma (jak w filmie 13 v4)
// S241b: płyta indukcyjna na blacie ciągu Tył — nad szufladami 600 (offset 600 → środek s=900 od narożnika lewego).
// y = góra blatu 38 mm (TOP_TOP 859); szerokość 580 jak auto-płyta nad szafką pod piekarnik (600−20).
export const KUCHNIA_U_HOB = {
  dec: 'kuchenka-indukcyjna', width: 580, height: 40, depth: 520,
  x: -KUCHNIA_U_ROOM.width / 2 + kitchen.WALL_T + 600 + 300,
  z: -KUCHNIA_U_ROOM.depth / 2 + kitchen.WALL_T + kitchen.TOP_DEPTH / 2,
  y: kitchen.TOP_TOP
};

function addHob() {
  const dec = decorations.decorationById(KUCHNIA_U_HOB.dec);
  if (!dec) return null;
  const el = {
    id: store.newId(), type: 'appliance', appliance: dec.proc, name: i18n.t(dec.labelKey),
    materialId: dec.materialId || (store.state.materials[0] && store.state.materials[0].id) || null,
    width: KUCHNIA_U_HOB.width, height: KUCHNIA_U_HOB.height, depth: KUCHNIA_U_HOB.depth, grain: 0,
    transform: { x: KUCHNIA_U_HOB.x, y: KUCHNIA_U_HOB.y, z: KUCHNIA_U_HOB.z, rx: 0, ry: 0, rz: 0 }
  };
  store.state.elements.push(el);
  return el;
}

function mkItem(type, width, extra) {
  const tp = kitchen.KITCHEN_TYPES.find((t) => t.key === type);
  if (!tp) return null;
  const it = { id: store.newId('k'), type, width: width || tp.w, height: tp.h, depth: tp.d };
  if (tp.params && tp.params.doors != null) it.doors = tp.params.doors;
  if (tp.key === 'sink' || tp.sinkUnit) it.sinkDecor = true;
  if (tp.ovenTower) it.agdConfig = 'oven';
  if (extra) Object.assign(it, extra);
  return it;
}

function mkRun(wall, items) {
  const mat = KUCHNIA_U_MATERIAL;
  return {
    wall, offset: 0, upperOffset: 0, alignEnd: false,
    ceilingHeight: KUCHNIA_U_ROOM.height,
    items: items.filter(Boolean),
    material: mat, bodyMaterial: mat, topMaterial: mat,
    frontStyle: 'flat', frontProfile: 'rect', finish: 'mat',
    blatMode: 'monolith'
  };
}

// Buduje 3 ciągi w stanie i wstawia je do projektu (kolejność jak w filmie: lewa → tył → prawa).
export function buildKuchniaU() {
  const mat = KUCHNIA_U_MATERIAL;
  // S288: Ciąg 1 — ściana lewa: narożna 128×60 LeMans II (patent wychodzący z szafki), szafka-kosz pod zlew 600 (wysuwany front na całą wysokość), szuflady 600.
  const r1 = mkRun('left', [mkItem('corner-128-lemans'), mkItem('waste-sink', 600), mkItem('drawers', 600)]);
  kitchen.setKitchenRun(r1);
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });

  // Ciąg 2 — ściana tył (auto: odsunięcie 600 = drugie ramię narożnej 128×60): szuflady 600, szafka 600, szafka 560.
  const r2 = kitchen.addKitchenRun({ wall: 'back' });
  if (r2) {
    r2.material = mat; r2.bodyMaterial = mat; r2.topMaterial = mat;
    r2.items.push(mkItem('drawers', 600), mkItem('base-door', 600), mkItem('base-door', 560));
    kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  }

  // S288: Ciąg 3 — ściana prawa (auto: alignEnd, odsunięcie 0): zmywarka 600, 2× szafka 600, słupek AGD 600 (piekarnik + mikrofala + 2 szuflady u dołu), narożna 128×60 Magic Corner II.
  const r3 = kitchen.addKitchenRun({ wall: 'right' });
  if (r3) {
    r3.material = mat; r3.bodyMaterial = mat; r3.topMaterial = mat;
    r3.items.push(mkItem('dishwasher', 600), mkItem('base-door', 600), mkItem('base-door', 600), mkItem('tall-oven', 600, { agdConfig: 'oven+microwave', drawers: 2 }), mkItem('corner-128-magic'));
    kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  }
  // S241b: płyta indukcyjna na blacie (ciąg Tył, nad szufladami 600) — „Kuchnia w U nie ma kuchenki”.
  addHob();
  kitchen.setActiveKitchenRun(r1.id);
  return kitchen.getKitchenRuns();
}
