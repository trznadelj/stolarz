// Katalog uchwytów meblowych (odpowiedniki dostępne w Leroy Merlin): gałki, uchwyty łukowe, profile krawędziowe.
// type: 'none' | 'knob' | 'bar' | 'profile' | 'gola'; finish: kolor (hex) do renderu 3D;
// len: rozstaw otworów montażowych (bar) / długość [mm]; size: średnica gałki [mm]; price: zł/szt.
// Otwory montażowe w płycie: gałka = 1 otwór w środku, uchwyt łukowy = 2 otwory w rozstawie len,
// profil krawędziowy i Gola = montaż bez wiercenia w licu frontu.
import {
  handleTypeById, normalizeHandleFinish, handleFinishById, normalizeHandleSpacing,
  normalizeKnobDiameter
} from './element-catalog.js';
import { PRECISE_HANDLES } from './handles-precise.js'; // S558: precyzyjne modele uchwytów (Belmeb T5)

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
  // S443: mosiężny uchwyt łukowy 128 mm (kuchnie referencyjne z mosiądzem), Gola 128 i czarny profil Gola.
  { id: 'bar-128-brass', sku: 'bar-128-brass', name: 'Uchwyt łukowy mosiężny 128 mm', labelKey: 'handle.barBrass128', type: 'bar', finish: 0xb08d57, len: 128, price: 24.9, mountHoles: 2 },
  { id: 'gola-128', sku: 'gola-128', name: 'Profil Gola czarny 128 mm (bezuchwytowy)', labelKey: 'handle.gola128', type: 'gola', finish: 0x23262b, len: 128, price: 49, mountHoles: 0 },
  { id: 'gola-black', sku: 'gola-black', name: 'Profil Gola czarny (bezuchwytowy)', labelKey: 'handle.golaBlack', type: 'gola', finish: 0x23262b, price: 45, mountHoles: 0 },
  { id: 'profile-alu', sku: 'profile-alu', name: 'Uchwyt profilowy aluminiowy (krawędziowy)', type: 'profile', finish: 0xc7ccd2, price: 24.9, mountHoles: 0 },
  { id: 'profile-black', sku: 'profile-black', name: 'Uchwyt profilowy czarny (krawędziowy)', type: 'profile', finish: 0x23262b, price: 26.9, mountHoles: 0 },
  // Gola / J-profile: bezuchwytowe — listwa profilowa pod krawędzią frontu (cena orientacyjna za szt./front)
  { id: 'gola', sku: 'gola', name: 'Profil Gola (bezuchwytowy, listwa pod frontem)', labelKey: 'handle.gola', type: 'gola', finish: 0x23262b, price: 45, mountHoles: 0 },
  // S372: Kuchnia WOW — bezuchwytowe fronty: mosiężny profil Gola (akcent) i otwieranie push/tip-on (brak widocznego uchwytu).
  { id: 'gola-brass', sku: 'gola-brass', name: 'Profil Gola mosiężny (bezuchwytowy)', labelKey: 'handle.golaBrass', type: 'gola', finish: 0xb08d57, price: 65, mountHoles: 0 },
  { id: 'push', sku: 'push-tip-on', name: 'Otwieranie push (tip-on, bez uchwytu)', labelKey: 'handle.push', type: 'push', finish: 0x000000, price: 28, mountHoles: 0 },
  // Uchwyty z katalogu Belmeb (S156). Ceny orientacyjne netto zł/szt. (cena bazowa wspólna dla kolorów/rozstawów),
  // nadpisywane w cenniku warsztatu (PRICES.overrides.handles[id]); id = catalogId z element-catalog.js.
  { id: 'handle-inset', sku: 'belmeb-inset', name: 'Uchwyt wpuszczany (profil Gola, frez)', type: 'gola', finish: 0x23262b, price: 45, mountHoles: 0 },
  { id: 'handle-hexa', sku: 'belmeb-hexa', name: 'Uchwyt krawędziowy Hexa', type: 'profile', finish: 0xb9bec4, price: 29.9, mountHoles: 0 },
  { id: 'handle-flexa', sku: 'belmeb-flexa', name: 'Uchwyt skórzany Flexa', type: 'bar', finish: 0x6b4423, len: 128, price: 34.9, mountHoles: 2 },
  { id: 'handle-rail', sku: 'belmeb-rail-uu59', name: 'Uchwyt relingowy UU59/BEN', type: 'bar', finish: 0xb9bec4, len: 192, price: 39.9, mountHoles: 2 },
  { id: 'handle-profil3d', sku: 'belmeb-profil-3d', name: 'Uchwyt profilowy 3D (krawędziowy)', type: 'profile', finish: 0x23262b, price: 32.9, mountHoles: 0 },
  // S558: precyzyjne modele uchwytów z audytu T5 (Belmeb): RE10/UU17/NORD/UN34/Techno, GROOVE/HEXA/UKW-5, E6/MD15/B226/DIPO, MILAN/GG43
  ...PRECISE_HANDLES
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
    if (legacy.type === 'gola' || legacy.type === 'none' || legacy.type === 'push') return legacy;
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

// S387: globalny tryb uchwytów w projekcie — 'auto' (jak dotąd, per element), 'none' (bez uchwytów), 'push' (tip-on).
export const HANDLE_MODES = Object.freeze(['auto', 'none', 'push']);
export const DEFAULT_HANDLE_MODE = 'auto';
export function normalizeHandleMode(mode) {
  return (mode === 'none' || mode === 'push') ? mode : 'auto';
}
// Czy element ma własny, świadomy uchwyt (nadpisanie trybu projektu)?
// handleOverride=true ustawia UI przy zmianie uchwytu w elemencie; starsze projekty bez tego pola:
// liczymy jawne handle:false, typ/kolor/rozstaw z katalogu albo handleModel inny niż domyślny.
export function elementHandleOverride(el) {
  if (!el) return false;
  if (el.handleOverride === true) return true;
  if (el.handle === false) return true;
  if (el.handleType || el.handleColor != null || el.handleLen != null || el.handleDia != null) return true;
  if (typeof el.handleModel === 'string' && el.handleModel && el.handleModel !== DEFAULT_HANDLE) return true;
  return false;
}
// S603: wymuszony tryb „fronty bez uchwytów” — nadpisuje także jawne uchwyty ustawione w elemencie.
export const NO_HANDLES_MODE = 'noneAll';
function isHardNoHandles(mode) { return mode === NO_HANDLES_MODE || mode === 'noHandles'; }
// Rozstrzygnij model uchwytu elementu z trybem projektu (S387).
export function resolveHandleModel(el, projectMode) {
  if (isHardNoHandles(projectMode)) return 'none';
  const mode = normalizeHandleMode(projectMode);
  if (mode === 'auto' || elementHandleOverride(el)) {
    return (el && el.handle === false) ? 'none' : ((el && el.handleModel) || DEFAULT_HANDLE);
  }
  return mode === 'none' ? 'none' : 'push';
}

export function handleSpecFor(el, projectMode) {
  if (isHardNoHandles(projectMode)) return handleById('none');
  const mode = normalizeHandleMode(projectMode);
  if (mode !== 'auto' && !elementHandleOverride(el)) return handleById(mode === 'none' ? 'none' : 'push');
  if (el && el.handle === false) return handleById('none');
  const legacy = handleById(el && el.handleModel);
  // S561: jawnie wybrany precyzyjny model (handleModel z katalogu S558) ma pierwszeństwo nad starymi polami handleType/handleColor/handleLen/handleDia
  if (legacy && legacy.precise) return legacy;
  if (el && handleTypeById(el.handleType)) return handleSpecFromCatalog(el);
  if (legacy.type === 'gola' || legacy.type === 'none' || legacy.type === 'push') return legacy;
  if (el && (el.handleColor != null || el.handleLen != null || el.handleDia != null)) return handleSpecFromCatalog(el);
  return legacy;
}

// Wpis katalogowy HANDLES dla elementu (BOM / cennik / SKU): typ z katalogu (S156) → jego wpis bazowy
// (id = catalogId), inaczej jak dotąd model legacy (handleModel). S387: z trybem projektu.
export function handleEntryFor(el, projectMode) {
  const spec = handleSpecFor(el, projectMode);
  if (spec && spec.type === 'none') return handleById('none');
  if (spec && spec.type === 'push') return handleById('push');
  if (spec && spec.config && spec.catalogId) {
    const row = HANDLES.find((h) => h.id === spec.catalogId);
    if (row) return row;
  }
  return handleById((spec && spec.id) || (el && el.handleModel));
}

// Rozstaw otworów montażowych uchwytu (mm) wzdłuż frontu — przycięty do dostępnej długości frontu.
export function handleHoleSpacing(spec, spanLimit) {
  // S561: HEXA (profil z 2 śrubami od frontu) ma otwory w rozstawie c/c z precise
  if (spec && spec.precise) {
    if (spec.mountHoles !== 2) return 0;
    const cc = Number(spec.precise.cc) || Number(spec.len) || 128;
    return Math.min(spanLimit || cc, cc);
  }
  if (!spec || spec.type !== 'bar') return 0;
  const len = spec.len || 128;
  return Math.min(spanLimit || len, len);
}

// Punkty otworów montażowych uchwytu względem środka frontu (lokalne X w prawo, Y w górę).
// horizontal=true: uchwyt poziomy (szuflada/front wysuwany), false: pionowy (drzwi).
export function handleHoleOffsets(spec, horizontal, spanLimit) {
  if (!spec) return [];
  if (spec.type === 'knob') return [{ x: 0, y: 0 }];
  if (spec.type === 'bar' || (spec.precise && spec.mountHoles === 2)) {
    const off = handleHoleSpacing(spec, spanLimit) / 2;
    return horizontal ? [{ x: -off, y: 0 }, { x: off, y: 0 }] : [{ x: 0, y: -off }, { x: 0, y: off }];
  }
  return [];
}

// S561: długość odcinka profilu krawędziowego ciętego na wymiar (UKW-5) — światło frontu minus 2×10 mm, max długość profilu.
export function handleCutLength(spec, el) {
  const p = spec && spec.precise;
  if (!p || !p.cut) return 0;
  const w = el && Number(el.width) ? Number(el.width) : 0;
  return Math.max(80, Math.min(p.total || 3500, (w ? w - 20 : 900)));
}
// S561: opis mocowania (klucz i18n) i grupa w liście wyboru (do grupowania opcji w props).
export const HANDLE_MOUNT_KEYS = {
  'front-2-screws': 'handle.mount.front2',
  'front-1-screw': 'handle.mount.front1',
  'edge-groove': 'handle.mount.edgeGroove',
  'front-hex': 'handle.mount.frontHex',
  'routed-recess': 'handle.mount.routedRecess',
  'push-recess': 'handle.mount.pushRecess'
};
export function handleMountKey(spec) { return (spec && spec.precise && HANDLE_MOUNT_KEYS[spec.precise.mount]) || ''; }
export const HANDLE_GROUPS = [
  { key: 'edge', labelKey: 'handle.group.edge' },
  { key: 'bar', labelKey: 'handle.group.bar' },
  { key: 'inset', labelKey: 'handle.group.inset' },
  { key: 'knob', labelKey: 'handle.group.knob' },
  { key: 'other', labelKey: 'handle.group.other' }
];
export function handleGroupKey(h) {
  if (!h) return 'other';
  if (h.type === 'knob') return 'knob';
  if (h.precise) {
    if (h.precise.mount === 'edge-groove' || h.precise.family === 'hexa' || h.type === 'profile' && h.precise.family === 'groove') return 'edge';
    if (h.precise.mount === 'routed-recess' || h.precise.mount === 'push-recess') return 'inset';
    if (h.precise.family === 'hexa') return 'edge';
    if (h.precise.family === 're10' || h.precise.family === 'uu17' || h.precise.family === 'nord' || h.precise.family === 'un34' || h.precise.family === 'techno') return 'bar';
  }
  if (h.type === 'bar') return 'bar';
  if (h.type === 'profile' || h.type === 'gola') return 'edge';
  if (h.type === 'knob') return 'knob';
  return 'other';
}
