// S469: taśma okleiny — kolor i szerokość (domyślnie taśma = grubość płyty + 4 mm, np. 18 → 22 mm).
// Wartości można nadpisać per element w el.edgeBanding.color / el.edgeBanding.width (panel właściwości).
export const EDGE_SIDES = Object.freeze(['top', 'bottom', 'left', 'right']);
export const DEFAULT_EDGE_TAPE_EXTRA = 4;
export const DEFAULT_EDGE_THICKNESS = 2;
export const EDGE_TAPE_MIN = 8;
export const EDGE_TAPE_MAX = 80;

export function normalizeEdgeTapeWidth(v) {
  if (v == null || v === '') return null;
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  const r = Math.round(n);
  return r >= EDGE_TAPE_MIN && r <= EDGE_TAPE_MAX ? r : null;
}

export function resolveEdgeWidth(eb, thickness) {
  const custom = normalizeEdgeTapeWidth(eb && eb.width);
  if (custom != null) return custom;
  const t = Number(thickness);
  return Math.round((Number.isFinite(t) && t > 0 ? t : 18) + DEFAULT_EDGE_TAPE_EXTRA);
}

export function resolveEdgeColor(eb, fallbackMaterialName) {
  const c = eb && eb.color != null ? String(eb.color).trim() : '';
  if (c) return c;
  return fallbackMaterialName ? String(fallbackMaterialName) : '?';
}

export function edgeSides(eb) {
  return EDGE_SIDES.filter((s) => !!(eb && eb[s]));
}

// Czy tekst okleiny (np. z wiersza części szuflady) oznacza jakąkolwiek krawędź do oklejenia.
export function hasEdgeText(s) {
  const x = String(s == null ? '' : s).trim();
  return !!x && ['—', '-', '–', ''].indexOf(x) < 0;
}
