// Biblioteka okuć z kodami katalogowymi (SKU) — jednym źródłem są istniejące katalogi:
// handles.js (uchwyty), drawer-systems.js (prowadnice/boxy), connectors.js (mimośrody,
// przeloty, konfirmaty) oraz pricing.js (modele zawiasów).
// Kody to oznaczenia katalogowe typu (pochodne od id/typu z repo), a NIE wymyślone
// numery katalogowe producentów — przy zamówieniu potwierdź kod u dostawcy.
import { handleById, HANDLES } from './handles.js';
import { drawerSystemById, DRAWER_SYSTEMS } from './drawer-systems.js';
import { eccentricVariant, throughVariant, ECCENTRIC_VARIANTS, THROUGH_VARIANTS, DOWEL_SPEC } from './connectors.js';
import { PRICES } from './pricing.js';
import { GRILLE_TYPES, LOCK_TYPES, LATCH_SKU, BUMPER_SKU } from './hardware-small.js';

export const CONFIRMAT_SKU = 'confirmat-7x50';

export const HARDWARE_SKUS = {
  confirmat: CONFIRMAT_SKU,
  // S162: wkret do prowadnic szuflad 4x16 mm (plyta)
  runnerScrew: 'belmeb-wkret-4x16',
  // S169: kolek meblowy 8x30 mm (2 szt. do kazdego mimosrodu)
  dowel: DOWEL_SPEC.sku,
  // S178: bolec podpolkowy (podporka polki w otworze O5, 4 szt. na polke)
  shelfPin: 'belmeb-bolec-polkowy',
  suspension: 'suspension-bracket',
  // S471: szyna montażowa, kołek rozporowy i wkręt do zawieszenia szafki wiszącej
  suspensionRail: 'belmeb-szyna-zawieszkowa',
  wallPlug: 'belmeb-kolek-rozporowy',
  wallScrew: 'belmeb-wkret-do-zawieszek',
  cargo: 'cargo-basket',
  cargoTall: 'cargo-tall-fullheight', // S671: cargo pełnej wysokości
  waste: 'waste-bin-2x30',
  // S157: warianty cargo (150-500), Maxima, segregacja odpadów, ociekacz GTV i reling
  cargo150: 'cargo-basket-150',
  cargo200: 'cargo-basket-200',
  cargo250: 'cargo-basket-250',
  cargo300: 'cargo-basket-300',
  cargo400: 'cargo-basket-400',
  cargo500: 'cargo-basket-500',
  cargo600: 'cargo-basket-600',
  cargoMaxima: 'cargo-maxima',
  waste2x15: 'waste-bin-2x15',
  waste3x15: 'waste-bin-3x15',
  ociekacz: 'gtv-drainer-basic',
  reling: 'reling-kitchen',
  // S233: mechanizmy narożne (karuzela 3/4 do 128×68, LeMans i Magic corner do 900×900)
  karuzela34: 'karuzela-3-4',
  lemans: 'blum-lemans',
  magicCorner: 'blum-magic-corner',
  // S582 (K-12): mechanizmy do narożnej 128×60 — osobne SKU
  karuzela34_128: 'karuzela-3-4-128',
  lemans_128: 'blum-lemans-128',
  magicCorner_128: 'blum-magic-corner-128',
  // S658: stół na stelażu metalowym
  metalProfile40: 'metal-profile-40x40x2',
  metalProfile50: 'metal-profile-50x50x2',
  metalAngleL40: 'metal-angle-l-40x40x4',
  metalFlat30x5: 'metal-flat-30x5',
  metalFoot: 'metal-foot-adjustable',
  metalTopScrew: 'metal-top-screw-5x40', // S672: wkręt do blatu 5×40
  gasLift: 'gas-lift',
  legs: 'leg-adjustable',
  aventosHk: 'aventos-hk',
  aventosHl: 'aventos-hl',
  aventosHf: 'aventos-hf',
  liftStrut: 'aventos-strut',
  flapHinge: 'flap-hinge',
  // S160: oswietlenie meblowe Belmeb
  lightLedMb: 'led-strip-24v',
  lightAluMb: 'led-profile-opal',
  lightCobMb: 'cob-strip-24v',
  lightPsu30: 'led-psu-30w',
  lightPsu60: 'led-psu-60w',
  lightPsu100: 'led-psu-100w',
  lightSensorPir: 'sensor-pir',
  lightSensorTouch: 'sensor-touch',
  lightSensorIr: 'sensor-ir',
  lightDimmer: 'dimmer-touch',
  // S161: kratki meblowe K-1/K-2/K-3, zamki Siso/GTV/Master, zatrzask, odbojniki
  grilleK1: GRILLE_TYPES[0].sku, grilleK2: GRILLE_TYPES[1].sku, grilleK3: GRILLE_TYPES[2].sku,
  lockSiso: LOCK_TYPES[0].sku, lockGtv: LOCK_TYPES[1].sku, lockMaster: LOCK_TYPES[2].sku,
  latch: LATCH_SKU, bumper: BUMPER_SKU
};

export function confirmatSku() { return CONFIRMAT_SKU; }

export function eccentricSku(id) {
  const v = eccentricVariant(id);
  return (v && (v.sku || v.id)) || 'ecc-15-34';
}

export function throughSku(id) {
  const v = throughVariant(id);
  return (v && (v.sku || v.id)) || 'thr-m6-60';
}

export function handleSku(id) {
  const h = handleById(id);
  if (!h || h.type === 'none') return '';
  return h.sku || h.id;
}

export function runnerSku(sysOrId, length) {
  const sys = (sysOrId && typeof sysOrId === 'object') ? sysOrId : drawerSystemById(sysOrId);
  if (!sys) return '';
  const base = sys.sku || sys.id;
  const len = Math.round(Number(length) || 0);
  return len > 0 ? base + '-' + len : base;
}

export function hingeSku(modelOrId) {
  if (modelOrId && typeof modelOrId === 'object') return modelOrId.sku || modelOrId.id || '';
  const model = (PRICES.hinges || []).find((h) => h.id === modelOrId);
  if (model) return model.sku || model.id;
  return modelOrId || '';
}

export function slidingSku(sysOrId) {
  const id = (sysOrId && typeof sysOrId === 'object') ? (sysOrId.sku || sysOrId.id) : sysOrId;
  return id || '';
}

export function hardwareSku(type) {
  return HARDWARE_SKUS[type] || type || '';
}

// Jednolity dostęp do kodu SKU pozycji okucia (typ + opcjonalny wariant/długość).
export function fittingSku(type, id, length) {
  if (type === 'handle') return handleSku(id);
  if (type === 'runner') return runnerSku(id, length);
  if (type === 'eccentric') return eccentricSku(id);
  if (type === 'through') return throughSku(id);
  if (type === 'hinge') return hingeSku(id);
  if (type === 'confirmat') return confirmatSku();
  if (type === 'sliding') return slidingSku(id);
  return hardwareSku(type);
}

// Katalog okuć (do podglądu/testów): pozycje z kodem SKU, producentem i typem.
export function fittingCatalog() {
  const out = [];
  HANDLES.forEach((h) => {
    if (h.type === 'none') return;
    out.push({ type: 'handle', id: h.id, sku: h.sku || h.id, brand: '', name: h.name });
  });
  DRAWER_SYSTEMS.forEach((s) => {
    if (s.id === 'custom' || !s.id) return;
    out.push({ type: 'runner', id: s.id, sku: s.sku || s.id, brand: s.brand || '', name: s.name });
  });
  ECCENTRIC_VARIANTS.forEach((v) => {
    out.push({ type: 'eccentric', id: v.id, sku: v.sku || v.id, brand: '', name: 'Ø' + v.camDia + ' × ' + v.boltLen + ' mm' });
  });
  THROUGH_VARIANTS.forEach((v) => {
    out.push({ type: 'through', id: v.id, sku: v.sku || v.id, brand: '', name: 'M' + v.boltDia + ' × ' + v.length + ' mm' });
  });
  (PRICES.hinges || []).forEach((h) => {
    out.push({ type: 'hinge', id: h.id, sku: h.sku || h.id, brand: h.brand || '', name: h.name });
  });
  out.push({ type: 'confirmat', id: 'confirmat', sku: CONFIRMAT_SKU, brand: '', name: 'Konfirmat 7×50 mm' });
  out.push({ type: 'runnerScrew', id: 'runnerScrew', sku: HARDWARE_SKUS.runnerScrew, brand: '', name: 'Wkręt do prowadnic 4×16 mm' });
  out.push({ type: 'dowel', id: 'dowel', sku: DOWEL_SPEC.sku, brand: 'Belmeb', name: 'Kołek meblowy Ø8×30' });
  out.push({ type: 'shelfPin', id: 'shelfPin', sku: HARDWARE_SKUS.shelfPin, brand: 'Belmeb', name: 'Bolec podpółkowy (podpórka)' });
  GRILLE_TYPES.forEach((g) => out.push({ type: 'grille', id: g.id, sku: g.sku, brand: g.brand, name: 'Kratka meblowa ' + g.short }));
  LOCK_TYPES.forEach((l) => out.push({ type: 'lock', id: l.id, sku: l.sku, brand: l.brand, name: 'Zamek meblowy ' + l.brand }));
  out.push({ type: 'latch', id: 'latch', sku: LATCH_SKU, brand: 'Belmeb', name: 'Zatrzask magnetyczny/rolkowy' });
  out.push({ type: 'bumper', id: 'bumper', sku: BUMPER_SKU, brand: 'Belmeb', name: 'Odbojnik silikonowy' });
  return out;
}
