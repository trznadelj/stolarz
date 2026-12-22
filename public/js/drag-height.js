// Mądre dobieranie wysokości przy przeciąganiu w płaszczyźnie XZ (S117).
// Czysta logika (bez three.js) — łatwa do testów. interaction.js podaje bboxy z elementGroups.

export const SUPPORT_HYSTERESIS = 20; // mm — zapas, zanim obiekt spadnie z krawędzi blatu
export const SUPPORT_MAX_RISE = 600;  // mm — nie skaczemy na powierzchnie wyżej niż maxY obiektu + 600
export const SUPPORT_SAMPLE_SCALE = 0.7; // próbki footprintu: środek + 4 punkty na 70% półosi
export const SUPPORT_SAMPLE_DIST = 10;   // mm — margines na wjechanie na powierzchnię (nowy kandydat)
export const SUPPORT_MIN_COVER = 3;      // z 5 próbek musi leżeć w obrysie powierzchni

export const SUPPORT_TYPES = ['panel', 'door', 'drawer', 'frame', 'model', 'appliance'];

// Czy element może być powierzchnią, na której stanie przeciągany obiekt?
// Wyklucza przeciągane elementy, całą ich grupę (własne płyty/nogi/uchwyty), dywany i rzeczy wiszące.
export function isSupportElement(el, opts) {
  if (!el) return false;
  const o = opts || {};
  if (o.memberIds && o.memberIds.has && o.memberIds.has(el.id)) return false;
  if (o.groupId && el.groupId && el.groupId === o.groupId) return false;
  if (el.noCollide || el.flat || el.hanging) return false;
  if (el.type === 'model' && el.flat) return false;
  return SUPPORT_TYPES.indexOf(el.type) >= 0;
}

// Wysokość auto-dobierania stosujemy tylko w swobodnym ruchu w XZ (Swobodnie / Auto / brak),
// NIE gdy użytkownik jawnie zablokował oś X, Y lub Z.
export function shouldAutoHeight(opts) {
  const o = opts || {};
  const axes = o.axes;
  if (!axes || axes[0] !== 'x' || axes[1] !== 'z') return false;
  const lock = o.axisLock || '';
  return lock !== 'x' && lock !== 'y' && lock !== 'z';
}

// 5 próbek w XZ: środek + 4 punkty w rogach footprintu (w skali 0.7 półosi).
export function footprintSamples(box, scale) {
  const k = scale == null ? SUPPORT_SAMPLE_SCALE : scale;
  const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2;
  const hx = (box.max.x - box.min.x) / 2 * k, hz = (box.max.z - box.min.z) / 2 * k;
  return [
    { x: cx, z: cz },
    { x: cx - hx, z: cz - hz },
    { x: cx + hx, z: cz - hz },
    { x: cx - hx, z: cz + hz },
    { x: cx + hx, z: cz + hz }
  ];
}

function covers(cand, samples, margin, minCover) {
  const b = cand && cand.box;
  if (!b) return false;
  const x0 = b.min.x - margin, x1 = b.max.x + margin;
  const z0 = b.min.z - margin, z1 = b.max.z + margin;
  let n = 0;
  for (const s of samples) if (s.x >= x0 && s.x <= x1 && s.z >= z0 && s.z <= z1) n++;
  return n >= (minCover == null ? SUPPORT_MIN_COVER : minCover);
}

// Zwraca najwyższą powierzchnię (top Y), na której powinien stanąć obiekt.
// box — bbox przeciąganych elementów w aktualnej pozycji XZ (Y jeszcze sprzed auto-korekty),
// candidates — [{ id, box }] statycznych powierzchni,
// prevTop — aktualnie wspierający top (z poprzedniej klatki; 0 = podłoga).
// Histereza: trzymanie dotychczasowej powierzchni używa marginesu +hysteresis,
// wejście na nową powierzchnię wymaga próbek w obrysie (margines +SUPPORT_SAMPLE_DIST).
export function findSupportTop(opts) {
  const o = opts || {};
  const box = o.box;
  if (!box || !box.min || !box.max) return 0;
  const floor = o.floor == null ? 0 : o.floor;
  const hyst = o.hysteresis == null ? SUPPORT_HYSTERESIS : o.hysteresis;
  const maxRise = o.maxRise == null ? SUPPORT_MAX_RISE : o.maxRise;
  const prevTop = o.prevTop == null ? floor : o.prevTop;
  const minCover = o.minCover == null ? SUPPORT_MIN_COVER : o.minCover;
  const samples = footprintSamples(box);
  const cap = box.max.y + maxRise;
  const cands = (o.candidates || []).filter((c) => {
    if (!c || !c.box || !isFinite(c.box.max.y)) return false;
    if (c.box.max.x <= c.box.min.x || c.box.max.z <= c.box.min.z) return false;
    const top = c.box.max.y;
    return top > floor + 1 && top <= cap + 0.01;
  });
  let best = floor;
  // 1) Trzymaj dotychczasową powierzchnię dopóki obiekt wyraźnie z niej nie zjechał (histereza).
  if (prevTop > floor + 1) {
    const stay = cands.some((c) => Math.abs(c.box.max.y - prevTop) <= 0.5 && covers(c, samples, hyst, minCover));
    if (stay) best = Math.max(best, prevTop);
  }
  // 2) Nowe powierzchnie pod obiektem — wybierz najwyższą.
  const entryMargin = o.entryMargin == null ? SUPPORT_SAMPLE_DIST : o.entryMargin;
  for (const c of cands) {
    const top = c.box.max.y;
    if (top > best && covers(c, samples, entryMargin, minCover)) best = top;
  }
  return best;
}
