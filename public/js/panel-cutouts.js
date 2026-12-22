// Wycięcia w blacie/płycie — wspólne, czyste funkcje (bez DOM i three.js).
// Model wycięcia: { type: 'custom' | 'sink' | 'hob', x, front, w, d, r } (mm),
// x = środek od lewej krawędzi płyty, front = odstęp od krawędzi frontowej (lokalne -Y).

export const CUT_TYPES = ['sink', 'hob', 'custom'];

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

// Normalizuje pojedyncze wycięcie płyty. Zwraca null, gdy nie ma sensownych wymiarów (puste / niepełne).
export function normalizeCutout(c, W, D) {
  if (!c) return null;
  const w = num(c.w), d = num(c.d);
  if (!(w >= 20) || !(d >= 20)) return null;
  const width = Math.max(20, num(W) || 0), depth = Math.max(20, num(D) || 0);
  const cw = Math.min(w, width), cd = Math.min(d, depth);
  const type = CUT_TYPES.indexOf(c.type) >= 0 ? c.type : 'custom';
  let r = c.r === null || c.r === undefined || c.r === '' ? 0 : num(c.r);
  if (r == null) r = 0;
  r = Math.max(0, Math.min(r, Math.min(cw, cd) / 2 - 1));
  const xIn = num(c.x);
  const x = xIn == null ? width / 2 : Math.max(0, Math.min(width, xIn));
  const fIn = num(c.front);
  const front = fIn == null ? 0 : Math.max(0, Math.min(depth, fIn));
  return { type, w: cw, d: cd, r, x, front };
}

// Lista wycięć płyty (el.cutouts albo pojedyncze el.cutout — zgodność ze starszymi projektami).
export function panelCutouts(el) {
  if (!el) return [];
  const list = (Array.isArray(el.cutouts) && el.cutouts.length) ? el.cutouts : (el.cutout ? [el.cutout] : []);
  return list.filter(Boolean).map((c) => Object.assign({ type: c.type || 'custom', r: c.r != null ? c.r : 0 }, c));
}

// Zapis listy wycięć na płycie: el.cutouts + el.cutout (pierwsze) albo usunięcie pól, gdy pusto.
export function setPanelCutouts(el, cuts) {
  if (!el) return [];
  const W = el.width || 0, D = el.height || 0;
  const clean = (cuts || []).map((c) => normalizeCutout(c, W, D)).filter(Boolean);
  if (clean.length) {
    el.cutouts = clean;
    el.cutout = clean[0];
  } else {
    delete el.cutouts;
    delete el.cutout;
  }
  return clean;
}

// Najmniejszy margines wycięcia od krawędzi płyty (mm) — do ostrzeżeń w panelu właściwości.
export function minCutoutMargin(c, W, D) {
  if (!c) return null;
  const w = Number(W) || 0, d = Number(D) || 0;
  const left = c.x - c.w / 2, right = w - (c.x + c.w / 2);
  const front = c.front, back = d - (c.front + c.d);
  return Math.min(left, right, front, back);
}
