// S611: magazyn resztek z rozkroju — odpadki (wolne prostokąty) z arkuszy zapisujemy do magazynu,
// a optymalizator najpierw próbuje zmieścić nowe formatki w resztkach (patrz cut.js: opts.remnants).
// S639: próg odpadku 300×200 mm (minW/minH), resztka dziedziczy materiał i kierunek usłojenia (grain),
//       ręczne dodawanie/usuwanie resztek.
export const REMNANT_MIN = 200;
export const REMNANT_MIN_W = 300;
export const REMNANT_MIN_H = 200;
export const REMNANT_STORAGE_KEY = 'stolarz_remnants';
export const REMNANT_MAX_QTY = 99;

const num = (v, d) => { const n = Number(v); return Number.isFinite(n) ? n : d; };

// Próg resztki: liczba (min × min) lub {min, minW, minH}; domyślnie 300×200 mm.
export function remnantMin(min) {
  if (min && typeof min === 'object') {
    const minW = Math.max(1, Math.round(num(min.minW != null ? min.minW : (min.w != null ? min.w : (min.min != null ? min.min : REMNANT_MIN_W)), REMNANT_MIN_W)));
    const minH = Math.max(1, Math.round(num(min.minH != null ? min.minH : (min.h != null ? min.h : (min.min != null ? min.min : REMNANT_MIN_H)), REMNANT_MIN_H)));
    return { minW, minH };
  }
  if (min != null) { const m = Math.max(1, Math.round(num(min, REMNANT_MIN))); return { minW: m, minH: m }; }
  return { minW: REMNANT_MIN_W, minH: REMNANT_MIN_H };
}

// Resztka mieści się w progu, jeśli dłuższy bok ≥ max(minW,minH) i krótszy ≥ min(minW,minH).
export function remnantFitsMin(w, h, min) {
  const mp = remnantMin(min);
  const big = Math.max(mp.minW, mp.minH), small = Math.min(mp.minW, mp.minH);
  return Math.max(w, h) >= big && Math.min(w, h) >= small;
}

export function remnantKey(r) {
  if (!r) return '';
  return (r.matId || r.mat || '') + '|' + (Math.round(num(r.t, 0) * 10) / 10) + '|' + Math.round(num(r.w, 0)) + 'x' + Math.round(num(r.h, 0));
}

export function normalizeRemnant(r, min) {
  if (!r || typeof r !== 'object') return null;
  const w = Math.floor(num(r.w, 0)), h = Math.floor(num(r.h, 0));
  if (!remnantFitsMin(w, h, min)) return null;
  const t = Math.max(1, Math.round(num(r.t, 18)));
  const qty = Math.max(1, Math.min(REMNANT_MAX_QTY, Math.round(num(r.qty, 1))));
  const out = {
    id: r.id ? String(r.id) : null,
    matId: r.matId ? String(r.matId) : null,
    mat: r.mat ? String(r.mat) : '—',
    t, w, h, qty
  };
  if (r.grain === true) out.grain = true; // S639: resztka dziedziczy usłojenie materiału
  if (r.use === false) out.use = false;
  return out;
}

export function normalizeRemnants(list, min) {
  const arr = Array.isArray(list) ? list : [];
  const out = [];
  arr.forEach((r) => { const n = normalizeRemnant(r, min); if (n) out.push(n); });
  return out;
}

// Dodaje resztki (scala po kluczu materiał/grubość/wymiary; ilości się sumują).
export function addRemnants(base, add, min) {
  const out = normalizeRemnants(base, min).map((r) => Object.assign({}, r));
  normalizeRemnants(add, min).forEach((r) => {
    const key = remnantKey(r);
    const hit = out.find((x) => remnantKey(x) === key);
    if (hit) hit.qty = Math.min(REMNANT_MAX_QTY, hit.qty + r.qty);
    else out.push(r);
  });
  return out;
}

// Odejmuje resztki (po kluczu; ilość przycięta do zera, pozycje zerowe usuwane).
export function subtractRemnants(base, sub, min) {
  const out = normalizeRemnants(base, min).map((r) => Object.assign({}, r));
  normalizeRemnants(sub, min).forEach((r) => {
    const key = remnantKey(r);
    const hit = out.find((x) => remnantKey(x) === key);
    if (hit) hit.qty = Math.max(0, hit.qty - r.qty);
  });
  return out.filter((r) => r.qty > 0);
}

// Odpadki z planu rozkroju: wolne prostokąty spełniające próg (domyślnie 300×200 mm).
// Resztka dziedziczy materiał (matId/mat/t) i kierunek usłojenia (grain) z arkusza.
export function collectRemnants(plan, opts) {
  const o = opts || {};
  const mp = remnantMin(o.min != null || o.minSize != null ? { min: o.min != null ? o.min : o.minSize } : { minW: o.minW, minH: o.minH });
  const out = [];
  (Array.isArray(plan) ? plan : []).forEach((g) => {
    if (!g || g.long || !Array.isArray(g.boards)) return;
    const grain = g.grain === true;
    g.boards.forEach((b) => {
      const waste = Array.isArray(b && b.waste) ? b.waste : [];
      waste.forEach((fr) => {
        const w = Math.floor(num(fr.w, 0)), h = Math.floor(num(fr.h, 0));
        if (!remnantFitsMin(w, h, { minW: mp.minW, minH: mp.minH })) return;
        const key = (g.matId || g.mat || '') + '|' + Math.round(num(g.t, 18)) + '|' + w + 'x' + h;
        const hit = out.find((x) => x._key === key);
        if (hit) hit.qty += 1;
        else {
          const rec = { _key: key, id: null, matId: g.matId || null, mat: g.mat || '—', t: Math.max(1, Math.round(num(g.t, 18))), w, h, qty: 1 };
          if (grain) rec.grain = true;
          out.push(rec);
        }
      });
    });
  });
  return out.map((r) => { const c = Object.assign({}, r); delete c._key; return c; });
}

// Zużycie resztek przez plan (każda pozycja plan.remnantUse = 1 sztuka).
export function consumeRemnants(inventory, plan, min) {
  const used = Array.isArray(plan && plan.remnantUse) ? plan.remnantUse : [];
  if (!used.length) return normalizeRemnants(inventory, min);
  return subtractRemnants(inventory, used.map((r) => Object.assign({ qty: 1 }, r)), min);
}

// Pełna aktualizacja magazynu po wygenerowaniu rozkroju:
// 1) zużyte resztki znikają, 2) offcuts z poprzedniego planu (prevPlanAdded) są zastępowane nowymi,
// 3) nowe odpadki (spełniające próg) trafiają do magazynu.
export function updateInventoryFromPlan(inventory, plan, prevPlanAdded, opts) {
  const o = opts || {};
  const mp = remnantMin(o.min != null || o.minSize != null ? { min: o.min != null ? o.min : o.minSize } : { minW: o.minW, minH: o.minH });
  let inv = normalizeRemnants(inventory, mp);
  inv = consumeRemnants(inv, plan, mp);
  const added = collectRemnants(plan, { minW: mp.minW, minH: mp.minH });
  // Resztki z aktualnego planu: nie duplikuj tych samych wymiarów przy kolejnym przeliczeniu (max ilość).
  added.forEach((r) => {
    const key = remnantKey(r);
    const hit = inv.find((x) => remnantKey(x) === key);
    if (hit) { if (r.qty > hit.qty) hit.qty = Math.min(REMNANT_MAX_QTY, r.qty); if (r.grain && !hit.grain) hit.grain = true; }
    else inv.push(r);
  });
  return { inventory: inv, added };
}

export function remnantsSummary(list, min) {
  const arr = normalizeRemnants(list, min);
  const qty = arr.reduce((s, r) => s + (r.use === false ? 0 : r.qty), 0);
  const areaM2 = arr.reduce((s, r) => s + (r.use === false ? 0 : (r.w * r.h * r.qty) / 1e6), 0);
  return { unique: arr.length, qty, areaM2: Math.round(areaM2 * 100) / 100 };
}

export function loadRemnants(storage, min) {
  const st = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!st) return [];
  try { return normalizeRemnants(JSON.parse(st.getItem(REMNANT_STORAGE_KEY) || '[]'), min); } catch (e) { return []; }
}
export function saveRemnants(list, storage, min) {
  const st = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
  const arr = normalizeRemnants(list, min);
  if (st) { try { st.setItem(REMNANT_STORAGE_KEY, JSON.stringify(arr)); } catch (e) {} }
  return arr;
}
