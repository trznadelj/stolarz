// window-sill.js — wspólna geometria parapetu okna (płyta pod oknem wystająca do wnętrza).
// Używane przez scene.js (siatka parapetu), kitchen.js (rozstaw zlewu względem parapetu) i testy.
// Układ: z = 0 to lico ściany (strona wnętrza), +z w głąb pomieszczenia; y = 0 to podłoga.

export const SILL_DEPTH = 60;   // głębokość płyty parapetu (od lica ściany)
export const SILL_OFFSET = 10;  // odstęp płyty od lica ściany (cień/montaż)
export const SILL_THICK = 28;   // grubość płyty

// Maksymalny zasięg parapetu od lica ściany (mm). Wszystko, co stoi na blacie pod oknem
// i sięga powyżej dolnej krawędzi parapetu, musi mieć z > SILL_PROTRUSION.
export const SILL_PROTRUSION = SILL_DEPTH + SILL_OFFSET; // 70 mm

// Strefa parapetu w przekroju (współrzędne względem lica ściany):
//   z ∈ [SILL_OFFSET, SILL_PROTRUSION],  y ∈ [sillY - SILL_THICK, sillY].
// Dla okien bez parapetu (sillY <= 0, np. drzwi balkonowe) zwraca hasSill: false.
export function sillClearanceFor(sillY, counterTop) {
  const y = Number(sillY);
  if (!(y > 0)) {
    return { hasSill: false, protrusion: 0, thickness: 0, top: 0, bottom: 0, zMin: 0, zMax: 0, gapAboveCounter: Infinity };
  }
  const top = y;
  const bottom = y - SILL_THICK;
  const ct = Number(counterTop);
  return {
    hasSill: true,
    protrusion: SILL_PROTRUSION,
    thickness: SILL_THICK,
    top,
    bottom,
    zMin: SILL_OFFSET,
    zMax: SILL_PROTRUSION,
    gapAboveCounter: Number.isFinite(ct) ? bottom - ct : Infinity // ile miejsca między blatem a spodem parapetu
  };
}

// Czy prostopadłościan (Box3-podobny: {min:{x,y,z}, max:{x,y,z}}) przecina bryłę parapetu?
// wallAxis: 'back' | 'left' | 'right' | 'front' — ściana, w której jest okno; wallPos: położenie lica ściany
// (dla back/front to z, dla left/right to x); sillY: wysokość górnej krawędzi parapetu (= dół okna).
export function sillIntersectsBox(box, opts) {
  if (!box || !opts) return false;
  const cl = sillClearanceFor(opts.sillY, opts.counterTop);
  if (!cl.hasSill) return false;
  const axis = opts.wallAxis || 'back';
  const wallPos = Number(opts.wallPos) || 0;
  const lo = Number(opts.spanMin), hi = Number(opts.spanMax);
  let sLo, sHi; // zakres wzdłuż ściany
  if (axis === 'back' || axis === 'front') {
    sLo = box.min.x; sHi = box.max.x;
  } else {
    sLo = box.min.z; sHi = box.max.z;
  }
  if (Number.isFinite(lo) && Number.isFinite(hi)) {
    if (sHi <= lo || sLo >= hi) return false;
  }
  // zakres głębokości od lica ściany (zawsze dodatni w stronę wnętrza)
  let dMin, dMax;
  if (axis === 'back') {
    dMin = box.min.z - wallPos; dMax = box.max.z - wallPos;
  } else if (axis === 'front') {
    dMin = wallPos - box.max.z; dMax = wallPos - box.min.z;
  } else if (axis === 'left') {
    dMin = box.min.x - wallPos; dMax = box.max.x - wallPos;
  } else {
    dMin = wallPos - box.max.x; dMax = wallPos - box.min.x;
  }
  if (dMax <= cl.zMin || dMin >= cl.zMax) return false;
  if (box.max.y <= cl.bottom || box.min.y >= cl.top) return false;
  return true;
}
