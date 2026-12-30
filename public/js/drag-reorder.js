// S655: wspólny helper zmiany kolejności przez przeciąganie (drag & drop na rysunku SVG / planie 2D / liście).
// Czysty moduł (bez DOM) — używany przez wardrobe.js i (docelowo) kitchen-ui.js.
export const DRAG_THRESHOLD = 8;

// Zwraca nową tablicę z elementem przeniesionym z indeksu `from` na pozycję `to` (indeks w tablicy po usunięciu).
export function reorderByDrop(list, from, to) {
  const arr = Array.isArray(list) ? list.slice() : [];
  const n = arr.length;
  if (!n) return arr;
  let a = Number(from), b = Number(to);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return arr;
  a = Math.max(0, Math.min(n - 1, Math.round(a)));
  b = Math.max(0, Math.min(n - 1, Math.round(b)));
  if (a === b) return arr;
  const item = arr.splice(a, 1)[0];
  arr.splice(b, 0, item);
  return arr;
}

// Próg ruchu (px) — dopiero po przekroczeniu 8 px startuje przeciąganie (krótki tap = klik).
export function dragExceeded(dx, dy, threshold) {
  const th = Number(threshold) > 0 ? Number(threshold) : DRAG_THRESHOLD;
  return Math.sqrt((Number(dx) || 0) * (Number(dx) || 0) + (Number(dy) || 0) * (Number(dy) || 0)) >= th;
}

// Indeks wstawienia w tablicy po usunięciu elementu: `above` = wskaźnik nad celem (wizualnie wyżej).
// `fromIdx`/targetIdx to indeksy w oryginalnej tablicy (przed usunięciem).
export function dropInsertIndex(list, fromIdx, targetIdx, above) {
  const n = Array.isArray(list) ? list.length : 0;
  if (!n) return 0;
  const a = Math.max(0, Math.min(n - 1, Number(fromIdx) || 0));
  const t = Math.max(0, Math.min(n - 1, Number(targetIdx) || 0));
  const reducedTarget = t - (a < t ? 1 : 0);
  return Math.max(0, Math.min(n - 1, reducedTarget + (above ? 1 : 0)));
}

// Która strona wskaźnika dla wskaźnika wstawienia (klasa CSS): 'before' (górna krawędź), 'after' (dolna) lub ''.
export function dropSide(fromIdx, targetIdx, above) {
  if (!Number.isFinite(Number(fromIdx)) || !Number.isFinite(Number(targetIdx))) return '';
  if (Number(fromIdx) === Number(targetIdx)) return '';
  return above ? 'before' : 'after';
}
