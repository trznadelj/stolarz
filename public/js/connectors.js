// Katalog typów połączeń i wariantów (mimośród, połączenia przelotowe).
// Wspólne dla sceny 3D, wierceń, DRC, BOM, wyceny i UI.
import { t } from './i18n.js';

export const CONNECTION_TYPES = ['confirmat', 'eccentric', 'through'];
export function isConnType(type) { return type === 'confirmat' || type === 'eccentric' || type === 'through'; }
export function normalizeConnType(type) { return (type === 'eccentric' || type === 'through') ? type : 'confirmat'; }

// S173: mimośród Minifix 15 (MM11-34-EU) — śruba w LICU płyty A, tunel Ø8×34 w KRAWĘDZI płyty B, tarcza w LICU B:
//  - płyta A (lico bez tunelu — lico dotyka krawędzi drugiej płyty): ślepy otwór Ø5×12 w LICU (gwint śruby) +
//    2 otwory Ø8×12,5 w LICU na kołki Ø8×30 (po obu stronach śruby, ±30 mm wzdłuż linii złącza; otwór 12,5 mm
//    w płycie 18 mm zostawia ~5,5 mm materiału — kołek nie przebija płyty na wylot) — wszystkie osie
//    prostopadłe do lica A (równoległe, w jednej linii: kołek–śruba–kołek);
//  - płyta B (z krawędzią przy złączu): tunel Ø8×34 w KRAWĘDZI (oś = oś śruby/kołków, 34 mm w głąb do kieszeni) +
//    2 otwory Ø8×12,5 w tej samej krawędzi na kołki; kieszeń Ø15×14 w LICU płyty B od strony WEWNĘTRZNEJ, środek
//    34 mm od krawędzi (na końcu tunelu, dokładnie na osi śruby/tunelu), oś kieszeni prostopadła do lica
//    (prostopadła do osi śruby) — tarcza z krzyżakiem widoczna/obracalna od wnętrza szafki;
//  - brak otworu Ø8 w licu przy śrubie; brak tunelu Ø8×34 w krawędzi płyty A.
// S176: otwory na kołki Ø8×12,5 (nie 15) w płycie 18 mm — kołek cofnięty, nie przebija płyty na wylot.
export const DOWEL_SPEC = { count: 2, dia: 8, len: 30, holeDia: 8, holeDepth: 12.5, offset: 30, sku: 'belmeb-kolek-8x30' };

export const ECCENTRIC_VARIANTS = [
  { id: 'ecc-12-24', sku: 'ecc-12-24', camDia: 12, camDepth: 12, camDist: 34, boltLen: 24, boltDia: 5, price: 0.9 },
  { id: 'ecc-12-34', sku: 'ecc-12-34', camDia: 12, camDepth: 12, camDist: 34, boltLen: 34, boltDia: 5, price: 1.0 },
  { id: 'ecc-15-16', sku: 'ecc-15-16', camDia: 15, camDepth: 14, camDist: 34, boltLen: 16, boltDia: 5, price: 1.0 },
  { id: 'ecc-15-24', sku: 'ecc-15-24', camDia: 15, camDepth: 14, camDist: 34, boltLen: 24, boltDia: 5, price: 1.1 },
  { id: 'ecc-15-34', sku: 'ecc-15-34', camDia: 15, camDepth: 14, camDist: 34, boltLen: 34, boltDia: 5, price: 1.2 },
  { id: 'ecc-15-44', sku: 'ecc-15-44', camDia: 15, camDepth: 14, camDist: 34, boltLen: 44, boltDia: 6, price: 1.5 }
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

// S179: wymiary śruby konfirmat 7×50 (NTP/Hex 4) wg rysunku technicznego.
// Łeb stożkowy Ø9,5 (wys. 2,8 mm) z gniazdem Hex 4 (w świetle 4 mm, gł. 4 mm), wpuszczony 0,6 mm pod lico;
// szyjka i trzpień Ø7 (rdzeń gwintu Ø4,6), gwint gruby o skoku 4,6 mm (9 zwojów), długość całkowita 50 mm.
export const CONFIRMAT_SPEC = {
  headDia: 9.5, headHeight: 2.8, hexAF: 4, hexDepth: 4, headRecess: 0.6,
  shaftDia: 7, coreDia: 4.6, length: 50, threadPitch: 4.6, threadHeight: 1.6, threadTurns: 9,
  edgeDia: 5, edgeDepth: 34, faceDia: 8, price: 0.4
};

export function connectorSpec(el) {
  const type = el && el.type;
  if (type === 'eccentric') {
    const v = eccentricVariant(el.variant);
    return {
      kind: 'eccentric', variantId: v.id,
      camDia: v.camDia, camDepth: v.camDepth, camR: v.camDia / 2,
      camDist: 34,                            // od krawędzi płyty B do środka kieszeni = długość tunelu Ø8×34
      tunnelDia: 8, tunnelDepth: 34,          // tunel Ø8×34 w KRAWĘDZI płyty B (do kieszeni tarczy)
      faceDia: 5, faceDepth: 12,              // ślepy otwór Ø5×12 w LICU płyty A (gwint śruby)
      screwDia: 5, screwDepth: 12,            // (te same wymiary śruby MM11-34-EU)
      boltLen: v.boltLen, boltDia: v.boltDia, price: v.price,
      dowels: { count: DOWEL_SPEC.count, dia: DOWEL_SPEC.dia, len: DOWEL_SPEC.len, holeDepth: DOWEL_SPEC.holeDepth, offset: DOWEL_SPEC.offset }
    };
  }
  if (type === 'through') {
    const v = throughVariant(el.variant);
    return { kind: 'through', variantId: v.id, boltDia: v.boltDia, holeDia: v.holeDia, length: v.length, price: v.price };
  }
  // S179: konfirmat 7×50 (NTP/Hex 4) — łeb Ø9,5 z gniazdem Hex 4 wpuszczony równo z licem, trzpień Ø7, L=50 mm.
  // Wiercenia bez zmian (S176): otwór Ø8 w licu, Ø5×34 w krawędzi.
  return { kind: 'confirmat', headFlush: true, ...CONFIRMAT_SPEC };
}

// S337: para płyt/elementów łącznika do listy w panelu właściwości (m.in. rozróżnienie 22 mimośrodów).
export function connectorPairKey(el) {
  if (!el || !Array.isArray(el.panelIds)) return '';
  const ids = el.panelIds.filter(Boolean);
  return ids.length ? ids.slice().sort().join('|') : '';
}
export function connectorPairLabel(el, elements) {
  if (!el || !isConnType(el.type)) return '';
  const ids = Array.isArray(el.panelIds) ? el.panelIds.filter(Boolean) : [];
  if (!ids.length) return '';
  const all = elements || [];
  const names = [];
  ids.forEach((id) => {
    const p = all.find((e) => e && e.id === id);
    if (p) names.push(p.name || p.id);
  });
  return names.join(' ↔ ');
}

// S487: nazwa typu połączenia przelotowego do DRC/panelu połączeń, np. „przelotowe M6×60”.
export function throughLabel(variantOrEl) {
  const id = variantOrEl && typeof variantOrEl === 'object' ? (variantOrEl.variant != null ? variantOrEl.variant : variantOrEl.id) : variantOrEl;
  const v = throughVariant(id);
  return String(t('thr.label')).split('{dia}').join(String(v.boltDia)).split('{len}').join(String(v.length));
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
