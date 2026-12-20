// Biblioteka okuć z kodami katalogowymi (SKU) — jednym źródłem są istniejące katalogi:
// handles.js (uchwyty), drawer-systems.js (prowadnice/boxy), connectors.js (mimośrody,
// przeloty, konfirmaty) oraz pricing.js (modele zawiasów).
// Kody to oznaczenia katalogowe typu (pochodne od id/typu z repo), a NIE wymyślone
// numery katalogowe producentów — przy zamówieniu potwierdź kod u dostawcy.
import { handleById, HANDLES } from './handles.js';
import { drawerSystemById, DRAWER_SYSTEMS } from './drawer-systems.js';
import { eccentricVariant, throughVariant, ECCENTRIC_VARIANTS, THROUGH_VARIANTS } from './connectors.js';
import { PRICES } from './pricing.js';

export const CONFIRMAT_SKU = 'confirmat-7x50';

export const HARDWARE_SKUS = {
  confirmat: CONFIRMAT_SKU,
  suspension: 'suspension-bracket',
  cargo: 'cargo-basket',
  waste: 'waste-bin-2x30',
  gasLift: 'gas-lift',
  legs: 'leg-adjustable'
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
  return out;
}
