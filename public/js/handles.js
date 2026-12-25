// Katalog uchwytów meblowych (odpowiedniki dostępne w Leroy Merlin): gałki, uchwyty łukowe, profile krawędziowe.
// type: 'none' | 'knob' | 'bar' | 'profile' | 'gola'; finish: kolor (hex) do renderu 3D;
// len: rozstaw otworów montażowych (bar) / długość [mm]; size: średnica gałki [mm]; price: zł/szt.
// Otwory montażowe w płycie: gałka = 1 otwór w środku, uchwyt łukowy = 2 otwory w rozstawie len,
// profil krawędziowy i Gola = montaż bez wiercenia w licu frontu.
import {
  handleTypeById, normalizeHandleFinish, handleFinishById, normalizeHandleSpacing,
  normalizeKnobDiameter
} from './element-catalog.js';

export const HANDLE_HOLE_DIA = 5;
export const HANDLE_HOLE_DEPTH = 12;
export const HANDLES = [
  { id: 'none', sku: '', name: 'Brak uchwytu', type: 'none', finish: 0x000000, price: 0, mountHoles: 0 },
  { id: 'knob-black', sku: 'knob-black', name: 'Gałka okrągła czarna 30 mm', type: 'knob', finish: 0x1c1d20, size: 30, price: 9.9, mountHoles: 1 },
  { id: 'knob-steel', sku: 'knob-steel', name: 'Gałka okrągła inox 30 mm', type: 'knob', finish: 0xb9bec4, size: 30, price: 11.9, mountHoles: 1 },
  { id: 'knob-wood', sku: 'knob-wood', name: 'Gałka drewniana 35 mm', type: 'knob', finish: 0xc9a06a, size: 35, price: 12.9, mountHoles: 1 },
  { id: 'bar-128-black', sku: 'bar-128-black', name: 'Uchwyt łukowy czarny 128 mm', type: 'bar', finish: 0x1c1d20, len: 128, price: 14.9, mountHoles: 2 },
  { id: 'bar-160-steel', sku: 'bar-160-steel', name: 'Uchwyt łukowy inox 160 mm', type: 'bar', finish: 0xb9bec4, len: 160, price: 18.9, mountHoles: 2 },
  { id: 'bar-192-black', sku: 'bar-192-black', name: 'Uchwyt łukowy czarny 192 mm', type: 'bar', finish: 0x1c1d20, len: 192, price: 21.9, mountHoles: 2 },
  { id: 'bar-128-oak', sku: 'bar-128-oak', name: 'Uchwyt łukowy dąb 128 mm', type: 'bar', finish: 0xc9a06a, len: 128, price: 19.9, mountHoles: 2 },
  { id: 'profile-alu', sku: 'profile-alu', name: 'Uchwyt profilowy aluminiowy (krawędziowy)', type: 'profile', finish: 0xc7ccd2, price: 24.9, mountHoles: 0 },
  { id: 'profile-black', sku: 'profile-black', name: 'Uchwyt profilowy czarny (krawędziowy)', type: 'profile', finish: 0x23262b, price: 26.9, mountHoles: 0 },
  // Gola / J-profile: bezuchwytowe — listwa profilowa pod krawędzią frontu (cena orientacyjna za szt./front)
  { id: 'gola', sku: 'gola', name: 'Profil Gola (bezuchwytowy, listwa pod frontem)', labelKey: 'handle.gola', type: 'gola', finish: 0x23262b, price: 45, mountHoles: 0 },
  // Uchwyty z katalogu Belmeb (S156). Ceny orientacyjne netto zł/szt. (cena bazowa wspólna dla kolorów/rozstawów),
  // nadpisywane w cenniku warsztatu (PRICES.overrides.handles[id]); id = catalogId z element-catalog.js.
  { id: 'handle-inset', sku: 'belmeb-inset', name: 'Uchwyt wpuszczany (profil Gola, frez)', type: 'gola', finish: 0x23262b, price: 45, mountHoles: 0 },
  { id: 'handle-hexa', sku: 'belmeb-hexa', name: 'Uchwyt krawędziowy Hexa', type: 'profile', finish: 0xb9bec4, price: 29.9, mountHoles: 0 },
  { id: 'handle-flexa', sku: 'belmeb-flexa', name: 'Uchwyt skórzany Flexa', type: 'bar', finish: 0x6b4423, len: 128, price: 34.9, mountHoles: 2 },
  { id: 'handle-rail', sku: 'belmeb-rail-uu59', name: 'Uchwyt relingowy UU59/BEN', type: 'bar', finish: 0xb9bec4, len: 192, price: 39.9, mountHoles: 2 },
  { id: 'handle-profil3d', sku: 'belmeb-profil-3d', name: 'Uchwyt profilowy 3D (krawędziowy)', type: 'profile', finish: 0x23262b, price: 32.9, mountHoles: 0 }
];

export const DEFAULT_HANDLE = 'bar-128-black';

export function handleById(id) {
  return HANDLES.find((h) => h.id === id) || HANDLES.find((h) => h.id === DEFAULT_HANDLE) || HANDLES[1];
}

// Kształty z katalogu element-catalog.js (S134) dla starszych typów modeli.
const LEGACY_SHAPE = { knob: 'round', bar: 'arc', profile: 'edge' };

// Czy element ma ustawione pola katalogu uchwytów (typ / kolor / rozstaw / średnica).
export function hasCatalogHandleFields(el) {
  if (!el) return false;
  return !!(handleTypeById(el.handleType) || el.handleColor != null || el.handleLen != null || el.handleDia != null);
}

// Specyfikacja uchwytu z katalogu (element-catalog.js): kształt + wykończenie PBR + rozstaw/średnica.
// Zwraca obiekt zgodny z geometrią scene-handles.js (type: knob|bar|profile, shape, len, size, finish...).
export function handleSpecFromCatalog(el) {
  const e = el || {};
  const legacy = handleById(e.handleModel);
  let typeId = handleTypeById(e.handleType) ? e.handleType : null;
  if (!typeId) {
    if (legacy.type === 'gola' || legacy.type === 'none') return legacy;
    typeId = LEGACY_SHAPE[legacy.type] || 'bar';
  }
  const t = handleTypeById(typeId);
  if (!t) return legacy;
  const isKnob = t.category === 'knobs';
  const finishId = normalizeHandleFinish(e.handleColor, typeId);
  const fin = handleFinishById(finishId);
  // Typy bez otworów montażowych (krawędziowe, wpuszczane) nie mają rozstawu; reszta wg listy typu.
  const edgeLike = !isKnob && (t.mountHoles === 0 || t.id === 'edge');
  const spacing = isKnob || edgeLike ? 0 : normalizeHandleSpacing(e.handleLen, typeId);
  const dia = isKnob ? normalizeKnobDiameter(e.handleDia) : 0;
  return {
    id: (isKnob ? 'knob-' : 'handle-') + typeId + '-' + finishId + (isKnob ? '-' + dia : (spacing ? '-' + spacing : '')),
    catalogId: (isKnob ? 'knob-' : 'handle-') + typeId,
    type: isKnob ? 'knob' : (edgeLike ? 'profile' : 'bar'),
    shape: t.id,
    finishId,
    finish: fin.hex,
    metalness: fin.metalness,
    roughness: fin.roughness,
    len: isKnob ? 0 : spacing,
    spacing,
    size: dia,
    mountHoles: t.mountHoles,
    config: true,
    price: legacy.price || 0
  };
}

export function handleSpecFor(el) {
  if (el && el.handle === false) return handleById('none');
  if (el && handleTypeById(el.handleType)) return handleSpecFromCatalog(el);
  const legacy = handleById(el && el.handleModel);
  if (legacy.type === 'gola' || legacy.type === 'none') return legacy;
  if (el && (el.handleColor != null || el.handleLen != null || el.handleDia != null)) return handleSpecFromCatalog(el);
  return legacy;
}

// Wpis katalogowy HANDLES dla elementu (BOM / cennik / SKU): typ z katalogu (S156) → jego wpis bazowy
// (id = catalogId), inaczej jak dotąd model legacy (handleModel).
export function handleEntryFor(el) {
  const spec = handleSpecFor(el);
  if (spec && spec.type === 'none') return handleById('none');
  if (spec && spec.config && spec.catalogId) {
    const row = HANDLES.find((h) => h.id === spec.catalogId);
    if (row) return row;
  }
  return handleById(el && el.handleModel);
}

// Rozstaw otworów montażowych uchwytu (mm) wzdłuż frontu — przycięty do dostępnej długości frontu.
export function handleHoleSpacing(spec, spanLimit) {
  if (!spec || spec.type !== 'bar') return 0;
  const len = spec.len || 128;
  return Math.min(spanLimit || len, len);
}

// Punkty otworów montażowych uchwytu względem środka frontu (lokalne X w prawo, Y w górę).
// horizontal=true: uchwyt poziomy (szuflada/front wysuwany), false: pionowy (drzwi).
export function handleHoleOffsets(spec, horizontal, spanLimit) {
  if (!spec) return [];
  if (spec.type === 'knob') return [{ x: 0, y: 0 }];
  if (spec.type === 'bar') {
    const off = handleHoleSpacing(spec, spanLimit) / 2;
    return horizontal ? [{ x: -off, y: 0 }, { x: off, y: 0 }] : [{ x: 0, y: -off }, { x: 0, y: off }];
  }
  return [];
}
