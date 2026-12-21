// Typy okien w otworach ścian pomieszczenia (wspólne dla sceny 3D, rzutu 2D i elewacji).
export const DEFAULT_WINDOW_TYPE = 'double';
export const WINDOW_TYPES = [
  { id: 'double', labelKey: 'win.type.double', icon: '🪟', w: 1200, h: 1200, sill: 1000, sashes: 2, openable: true },
  { id: 'single', labelKey: 'win.type.single', icon: '🪟', w: 800, h: 1200, sill: 1000, sashes: 1, openable: true },
  { id: 'fixed', labelKey: 'win.type.fixed', icon: '🪟', w: 1600, h: 1400, sill: 700, sashes: 1, openable: false },
  { id: 'triple', labelKey: 'win.type.triple', icon: '🪟', w: 1800, h: 1200, sill: 1000, sashes: 3, openable: true },
  { id: 'balcony', labelKey: 'win.type.balcony', icon: '🚪', w: 900, h: 2200, sill: 0, sashes: 1, openable: true },
  { id: 'small', labelKey: 'win.type.small', icon: '🪟', w: 600, h: 600, sill: 1500, sashes: 1, openable: true }
];

export function windowTypeById(id) {
  return WINDOW_TYPES.find((t) => t.id === id) || WINDOW_TYPES[0];
}

// Wymiary otworu okna: typ daje domyślne wymiary, zapisane o.w / o.h / o.sill (np. z projektu lub edycji w rzucie) mają pierwszeństwo.
export function windowDims(o) {
  const type = windowTypeById(o && o.winType);
  const wOverride = o && Number(o.w);
  const hOverride = o && Number(o.h);
  const sillOverride = o && o.sill != null ? Number(o.sill) : NaN;
  const w = wOverride > 0 ? wOverride : type.w;
  const h = hOverride > 0 ? hOverride : type.h;
  const sill = isFinite(sillOverride) && sillOverride >= 0 ? sillOverride : type.sill;
  return { type, w, h, sill, top: sill + h, sashes: type.sashes, openable: type.openable };
}
