// Katalog typów połączeń i wariantów (mimośród, połączenia przelotowe).
// Wspólne dla sceny 3D, wierceń, DRC, BOM, wyceny i UI.
import { t } from './i18n.js';

export const CONNECTION_TYPES = ['confirmat', 'eccentric', 'through'];
export function isConnType(type) { return type === 'confirmat' || type === 'eccentric' || type === 'through'; }
export function normalizeConnType(type) { return (type === 'eccentric' || type === 'through') ? type : 'confirmat'; }

// Warianty mimośrodu (tarcza Ø12/Ø15, różne długości bolca/śruby) — wg oferty Leroy Merlin.
// Wymiarówka (mm):
//  camDia/camDepth   — kieszeń pod tarczę mimośrodu (Ø12×12 albo Ø15×14), wiercona w licu płyty A,
//  boltLen/boltDia   — długość i średnica trzpienia (śruby) wkręcanego w krawędź płyty B,
//  camOffset         — przesunięcie środka kieszeni tarczy względem osi trzpienia w licu płyty A,
//  faceDia/faceDepth — otwór przelotowy na łeb trzpienia w płycie A (Ø8 × 12).
// Trzpień jest wkręcony w krawędź płyty B na głębokość boltLen, a jego łeb wchodzi w otwór Ø8
// i współpracuje z tarczą w kieszeni (oś tarczy równoległa do osi trzpienia, przesunięta o camOffset).
export const ECCENTRIC_VARIANTS = [
  { id: 'ecc-12-24', sku: 'ecc-12-24', camDia: 12, camDepth: 12, camOffset: 5, boltLen: 24, boltDia: 5, price: 0.9 },
  { id: 'ecc-12-34', sku: 'ecc-12-34', camDia: 12, camDepth: 12, camOffset: 5, boltLen: 34, boltDia: 5, price: 1.0 },
  { id: 'ecc-15-16', sku: 'ecc-15-16', camDia: 15, camDepth: 14, camOffset: 6, boltLen: 16, boltDia: 5, price: 1.0 },
  { id: 'ecc-15-24', sku: 'ecc-15-24', camDia: 15, camDepth: 14, camOffset: 6, boltLen: 24, boltDia: 5, price: 1.1 },
  { id: 'ecc-15-34', sku: 'ecc-15-34', camDia: 15, camDepth: 14, camOffset: 6, boltLen: 34, boltDia: 5, price: 1.2 },
  { id: 'ecc-15-44', sku: 'ecc-15-44', camDia: 15, camDepth: 14, camOffset: 6, boltLen: 44, boltDia: 6, price: 1.5 }
];
export const DEFAULT_ECCENTRIC_VARIANT = 'ecc-15-34';
export function eccentricVariant(id) {
  return ECCENTRIC_VARIANTS.find((v) => v.id === id) || ECCENTRIC_VARIANTS.find((v) => v.id === DEFAULT_ECCENTRIC_VARIANT);
}

// Warianty połączenia przelotowego (śruba M6 z nakrętką, różne długości).
export const THROUGH_VARIANTS = [
  { id: 'thr-m6-40', sku: 'thr-m6-40', boltDia: 6, holeDia: 6.5, length: 40, price: 0.8 },
  { id: 'thr-m6-60', sku: 'thr-m6-60', boltDia: 6, holeDia: 6.5, length: 60, price: 1.0 },
  { id: 'thr-m6-80', sku: 'thr-m6-80', boltDia: 6, holeDia: 6.5, length: 80, price: 1.2 }
];
export const DEFAULT_THROUGH_VARIANT = 'thr-m6-60';
export function throughVariant(id) {
  return THROUGH_VARIANTS.find((v) => v.id === id) || THROUGH_VARIANTS.find((v) => v.id === DEFAULT_THROUGH_VARIANT);
}

export function connectorSpec(el) {
  const type = el && el.type;
  if (type === 'eccentric') {
    const v = eccentricVariant(el.variant);
    return {
      kind: 'eccentric', variantId: v.id, camDia: v.camDia, camDepth: v.camDepth, camR: v.camDia / 2 - 0.1,
      camOffset: v.camOffset != null ? v.camOffset : (v.camDia >= 15 ? 6 : 5),
      faceDia: 8, faceDepth: 12, edgeDia: v.boltDia, edgeDepth: v.boltLen,
      boltLen: v.boltLen, boltDia: v.boltDia, price: v.price
    };
  }
  if (type === 'through') {
    const v = throughVariant(el.variant);
    return { kind: 'through', variantId: v.id, boltDia: v.boltDia, holeDia: v.holeDia, length: v.length, price: v.price };
  }
  return { kind: 'confirmat', faceDia: 8, edgeDia: 5, price: 0.4 };
}

export function connectionName(type, variantId) {
  if (type === 'eccentric') {
    const v = eccentricVariant(variantId);
    return t('hw.eccentric') + ' Ø' + v.camDia + '×' + v.boltLen;
  }
  if (type === 'through') {
    const v = throughVariant(variantId);
    return t('hw.through') + ' M' + v.boltDia + '×' + v.length;
  }
  return t('hw.confirmat');
}
