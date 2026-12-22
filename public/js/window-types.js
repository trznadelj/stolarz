// Typy okien w otworach ścian pomieszczenia (wspólne dla sceny 3D, rzutu 2D i elewacji).
export const DEFAULT_WINDOW_TYPE = 'double';
export const WINDOW_TYPES = [
  { id: 'double', labelKey: 'win.type.double', icon: '🪟', w: 1200, h: 1200, sill: 1000, sashes: 2, openable: true, style: 'casement' },
  { id: 'single', labelKey: 'win.type.single', icon: '🪟', w: 800, h: 1200, sill: 1000, sashes: 1, openable: true, style: 'casement' },
  { id: 'fixed', labelKey: 'win.type.fixed', icon: '🪟', w: 1600, h: 1400, sill: 700, sashes: 1, openable: false, style: 'fixed' },
  { id: 'triple', labelKey: 'win.type.triple', icon: '🪟', w: 1800, h: 1200, sill: 1000, sashes: 3, openable: true, style: 'casement' },
  { id: 'high', labelKey: 'win.type.high', icon: '🪟', w: 1200, h: 2200, sill: 0, sashes: 1, openable: true, style: 'casement' },
  { id: 'balcony', labelKey: 'win.type.balcony', icon: '🚪', w: 900, h: 2200, sill: 0, sashes: 1, openable: true, style: 'casement' },
  { id: 'terrace', labelKey: 'win.type.terrace', icon: '🚪', w: 2400, h: 2300, sill: 0, sashes: 2, maxSashes: 4, openable: true, style: 'sliding' },
  { id: 'vent', labelKey: 'win.type.vent', icon: '🪟', w: 1200, h: 1400, sill: 900, sashes: 2, openable: true, style: 'casement', vent: true },
  { id: 'small', labelKey: 'win.type.small', icon: '🪟', w: 600, h: 600, sill: 1500, sashes: 1, openable: true, style: 'casement' }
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
  return {
    type, w, h, sill, top: sill + h, sashes: type.sashes, openable: type.openable,
    style: type.style || 'casement', vent: !!type.vent, maxSashes: type.maxSashes || type.sashes
  };
}

// Wspólne stałe ramy/skrzydła (mm) — używane przez scenę 3D i testy układu okna.
export const WINDOW_FRAME_T = 60;
export const WINDOW_SASH_T = 46;
export const WINDOW_GAP = 8;

// Układ okna w lokalnym układzie okna (X wzdłuż ściany od -w/2 do w/2, Y w górę od 0 do h):
// rama zewnętrzna, skrzydła, szyby, klamka, wywietrznik. Wszystkie typy okien przechodzą przez tę funkcję,
// dzięki czemu 3D (scene.js) i testy liczą ten sam podział.
export function windowLayout(o) {
  const d = windowDims(o);
  const w = d.w, h = d.h;
  const frameT = WINDOW_FRAME_T, sashT = WINDOW_SASH_T, gap = WINDOW_GAP;
  const innerW = Math.max(40, w - 2 * frameT), innerH = Math.max(40, h - 2 * frameT);
  const base = { ...d, frameT, sashT, innerW, innerH, leaves: [], panes: [], handle: null, ventRect: null };

  if (d.style === 'fixed') {
    // Stałe: szyba wprost w ramie, bez skrzydeł i klamki.
    const pane = { x0: -innerW / 2, x1: innerW / 2, y0: frameT, y1: h - frameT, w: innerW, h: innerH };
    return { ...base, kind: 'fixed', sashes: 0, panes: [pane], handle: null };
  }

  if (d.style === 'sliding') {
    // Drzwi tarasowe/przesuwne: 2–4 panele do podłogi, naprzemienne tory, pierwszy panel ruchomy.
    const n = Math.max(2, Math.min(d.maxSashes || 4, Math.max(d.sashes || 2, Math.round(w / 1200))));
    const leafW = Math.max(20, (innerW - gap * (n - 1)) / n);
    const leaves = [];
    for (let i = 0; i < n; i++) {
      const x = -innerW / 2 + i * (leafW + gap);
      const track = i % 2 === 0 ? 1 : -1;
      leaves.push({ x, w: leafW, h: innerH, pivot: i === 0, hinge: 'slide', track, travel: i === 0 ? leafW * 0.92 : 0 });
    }
    const handle = d.openable && leaves.length
      ? { x: leaves[0].x + leafW - sashT / 2, y: Math.min(innerH * 0.5, 1050), w: 16, h: 140 }
      : null;
    return { ...base, kind: 'sliding', sashes: n, leaves, handle };
  }

  // Skrzydła uchylne: 1–3 skrzydła; pierwsze otwierane (zawias z lewej), pozostałe stałe.
  const n = Math.max(1, Math.min(3, d.sashes || 1));
  const leafW = Math.max(20, (innerW - gap * (n - 1)) / n);
  const leaves = [];
  for (let i = 0; i < n; i++) {
    const x = -innerW / 2 + i * (leafW + gap);
    leaves.push({ x, w: leafW, h: innerH, pivot: i === 0 && d.openable, hinge: i === 0 ? 'left' : 'fixed', track: 0, travel: 0 });
  }
  const handle = d.openable && leaves.length
    ? { x: leaves[0].x + leafW - sashT / 2, y: innerH * 0.5, w: 16, h: 90 }
    : null;
  const ventRect = d.vent
    ? { x: -Math.min(260, innerW * 0.4) / 2, y: h - frameT - 34, w: Math.min(260, innerW * 0.4), h: 24 }
    : null;
  return { ...base, kind: 'casement', sashes: n, leaves, handle, ventRect };
}
