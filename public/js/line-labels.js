// S422: pomiary zaznaczonych linii (krawędzie + linie pomocnicze) — etykiety 3D i karta w propsach.
// Długość krawędzi = odległość końców; linia pomocnicza = widoczny odcinek (guideEndpoints/clip) albo odstęp (offset).
import { lineLength } from './lines.js';
import { guideEndpoints } from './guides.js';
import { guideVisibleEndpoints } from './guides-scene.js';

export function fmtMm(v) {
  const r = Math.round((Number(v) || 0) * 10) / 10;
  return r + ' mm';
}

export function guideMeasure(g) {
  if (!g) return 0;
  if (g.type === 'offset' && Number(g.offset) > 0) return Math.round(Number(g.offset) * 10) / 10;
  let ep = null;
  try { ep = guideVisibleEndpoints(g); } catch (e) { ep = null; }
  if (!ep) ep = guideEndpoints(g);
  if (!ep || !ep.a || !ep.b) return 0;
  return Math.round(Math.hypot(ep.b.x - ep.a.x, ep.b.y - ep.a.y, ep.b.z - ep.a.z) * 10) / 10;
}

export function guideMid(g) {
  let ep = null;
  try { ep = guideVisibleEndpoints(g); } catch (e) { ep = null; }
  if (!ep) ep = guideEndpoints(g);
  if (!ep || !ep.a || !ep.b) return null;
  return { x: (ep.a.x + ep.b.x) / 2, y: (ep.a.y + ep.b.y) / 2, z: (ep.a.z + ep.b.z) / 2 };
}

// Podsumowanie: pozycje z długościami (krawędzie wg kolejności w state.lines, potem linie pomocnicze) + suma.
export function selectedMeasurements(state, lineIds, guideIds, opts) {
  const o = opts || {};
  const lid = Array.isArray(lineIds) ? lineIds : [];
  const gid = Array.isArray(guideIds) ? guideIds : [];
  const lines = (state && Array.isArray(state.lines)) ? state.lines : [];
  const guides = (state && Array.isArray(state.guides)) ? state.guides : [];
  const items = [];
  lines.forEach((l, idx) => {
    if (!l || lid.indexOf(l.id) < 0) return;
    const length = lineLength(l);
    items.push({ kind: 'line', id: l.id, index: idx + 1, length, mid: { x: (l.a.x + l.b.x) / 2, y: (l.a.y + l.b.y) / 2, z: (l.a.z + l.b.z) / 2 } });
  });
  guides.forEach((g, idx) => {
    if (!g || gid.indexOf(g.id) < 0) return;
    items.push({ kind: 'guide', id: g.id, index: idx + 1, length: guideMeasure(g), offset: (g.type === 'offset' && Number(g.offset) > 0), mid: guideMid(g) });
  });
  const total = Math.round(items.reduce((a, it) => a + (Number(it.length) || 0), 0) * 10) / 10;
  return { items, total, lineCount: items.filter((x) => x.kind === 'line').length, guideCount: items.filter((x) => x.kind === 'guide').length };
}
