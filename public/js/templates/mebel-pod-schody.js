import { t as tr } from '../i18n.js';
import * as store from '../store.js';
import { tplPanel, tplDoor, makeShelfEl, makeCornerConnections, raiseAll, EB_NONE } from '../cabinet-core.js';

// S400/S671: „Mebel pod schody" — szafka pod skosem schodów; KAŻDA szafka to cargo na pełną wysokość
// (wysuwany front pullout + 1–3 kosze cargo na całej wysokości szafki, prowadnice cargo pełnej wysokości).
// Wysokość rośnie wzdłuż długości (W); niska strona = slopeSide ('left' = lewa, 'right' = prawa).
// Warianty: liczba koszy w szafce (cargoBaskets 1–3, domyślnie 2) + opcjonalna półka nad cargo (cargoShelf).
export const kind = 'mebel-pod-schody';
export const icon = '🪜';
export function label() { return tr('tpl.stairsCabinet'); }

export const MODULE_TYPES = Object.freeze(['cargo']);
export const STAIRS_LIMITS = Object.freeze({
  width: [600, 5000], depth: [300, 700], heightLow: [100, 2400], heightHigh: [100, 2400],
  modules: [1, 6], thickness: [12, 25], cargoBaskets: [1, 3]
});

export const defaults = {
  materialId: null, width: 2400, depth: 400, thickness: 18,
  heightLow: 900, heightHigh: 2100, slopeSide: 'left',
  modules: 3, moduleTypes: ['cargo', 'cargo', 'cargo'],
  cargoBaskets: 2, cargoShelf: false,
  handleModel: 'bar-128-black', connectionTop: 'confirmat', connectionBottom: 'confirmat',
  backType: 'board', backMount: 'rear', topOverlap: 'sides', legs: 0
};

// Walidacja i normalizacja parametrów (czysta funkcja — testy s400/s671).
// Zwraca { ok, errors, params } z przyciętymi wartościami. Wysokość wysoka < niska → zamiana miejscami.
export function normalizeStairsParams(raw) {
  const s = raw || {};
  const errors = [];
  const num = (v, def, lim, key) => {
    if (v === undefined || v === null || v === '') return def;
    const n = Number(v);
    if (!Number.isFinite(n)) { errors.push({ code: key + '_invalid', msg: key + ': liczba' }); return def; }
    if (n < lim[0]) { errors.push({ code: key + '_range', msg: key + ' < ' + lim[0] }); return lim[0]; }
    if (n > lim[1]) { errors.push({ code: key + '_range', msg: key + ' > ' + lim[1] }); return lim[1]; }
    return n;
  };
  const width = Math.round(num(s.width, defaults.width, STAIRS_LIMITS.width, 'width'));
  const depth = Math.round(num(s.depth, defaults.depth, STAIRS_LIMITS.depth, 'depth'));
  const thickness = Math.round(num(s.thickness, defaults.thickness, STAIRS_LIMITS.thickness, 'thickness'));
  let heightLow = Math.round(num(s.heightLow, defaults.heightLow, STAIRS_LIMITS.heightLow, 'heightLow'));
  let heightHigh = Math.round(num(s.heightHigh, defaults.heightHigh, STAIRS_LIMITS.heightHigh, 'heightHigh'));
  if (heightHigh < heightLow) {
    errors.push({ code: 'height_order', msg: 'heightHigh < heightLow — zamieniono' });
    const tmp = heightLow; heightLow = heightHigh; heightHigh = tmp;
  }
  const modules = Math.round(num(s.modules, defaults.modules, STAIRS_LIMITS.modules, 'modules'));
  const slopeSide = s.slopeSide === 'right' ? 'right' : 'left';
  const cargoBaskets = Math.round(num(s.cargoBaskets, defaults.cargoBaskets, STAIRS_LIMITS.cargoBaskets, 'cargoBaskets'));
  const cargoShelf = s.cargoShelf === true || s.cargoShelf === 'true' || s.cargoShelf === 1 || s.cargoShelf === '1';
  // S671: każda szafka to cargo pełnej wysokości (stare moduleTypes shelves/drawers/doors → cargo).
  const moduleTypes = [];
  for (let i = 0; i < modules; i++) moduleTypes.push('cargo');
  return { ok: errors.length === 0, errors, params: { width, depth, thickness, heightLow, heightHigh, slopeSide, modules, moduleTypes, cargoBaskets, cargoShelf } };
}

// S400/S671: skośna góra równoległa do biegu schodów, wąska głębokość; każda szafka = wysokie cargo
// (front pullout na pełną wysokość + kosze cargo na całej wysokości; opcjonalna półka nad cargo).
export function generateStairsCabinet(params) {
  const p = params || {};
  const matId = p.materialId || store.state.materials[0].id;
  const q = normalizeStairsParams(p).params;
  const w = q.width, d = q.depth, t = q.thickness, h = q.heightHigh, loH = q.heightLow;
  const drop = h - loH;
  const lowLeft = q.slopeSide !== 'right';
  const okSkos = drop > 1;
  const yb = -h / 2;
  const ebSide = { top: true, bottom: true, left: true, right: false };
  const ebFlat = { top: true, bottom: true, left: true, right: true };
  const ebPart = { top: true, bottom: true, left: true, right: false };
  const topAt = (x) => h - (lowLeft ? ((w / 2 - x) / w) : ((x + w / 2) / w)) * drop; // wysokość nad dnem korpusu
  const topLocal = (x) => yb + topAt(x); // ta sama linia w lokalnym Y (przed raiseAll)
  const els = [];
  // S673: płyty stykają się bez przenikania — boki/plecy/przegrody kończą się pod spodem skośnego blatu,
  // dno między bokami i przed plecami (bez wchodzenia w plecy), przegrody stoją na dnie (nie w dnie).
  const skosAng = okSkos ? Math.atan2(drop, w) : 0;
  const topUnder = okSkos ? (t / 2) / Math.cos(skosAng) : t;
  // S673: wysokość boku/pleców wg najniższego punktu spodu skośnego blatu na szerokości płyty (bez przenikania).
  const hLMin = lowLeft ? topAt(-w / 2) : topAt(-w / 2 + t);
  const hRMin = lowLeft ? topAt(w / 2 - t) : topAt(w / 2);
  const hL = hLMin - topUnder, hR = hRMin - topUnder;
  els.push(tplPanel(tr('n.leftSide'), d, hL, t, matId, -w / 2 + t / 2, yb + hL / 2, 0, 0, Math.PI / 2, 0, ebSide));
  els.push(tplPanel(tr('n.rightSide'), d, hR, t, matId, w / 2 - t / 2, yb + hR / 2, 0, 0, Math.PI / 2, 0, ebSide));
  const backHL = topAt(-w / 2 + t) - topUnder, backHR = topAt(w / 2 - t) - topUnder;
  const backH = Math.max(backHL, backHR);
  const back = tplPanel(tr('n.back'), w - 2 * t, backH, t, matId, 0, yb + backH / 2, -d / 2 + t / 2, 0, 0, 0, EB_NONE);
  if (okSkos) back.cut = lowLeft ? { left: Math.max(0, backH - backHL), right: 0 } : { left: 0, right: Math.max(0, backH - backHR) };
  back.backBoard = true; back.noEdgeBands = true;
  els.push(back);
  els.push(tplPanel(tr('n.bottom'), w - 2 * t, d - t, t, matId, 0, yb + t / 2, t / 2, -Math.PI / 2, 0, 0, ebFlat));
  if (okSkos) {
    const Ltop = Math.hypot(w, drop);
    const ang = Math.atan2(drop, w) * (lowLeft ? 1 : -1);
    els.push(tplPanel(tr('n.top'), Ltop, d, t, matId, 0, yb + (loH + h) / 2, 0, Math.PI / 2, ang, 0, ebFlat));
  } else {
    els.push(tplPanel(tr('n.top'), w - 2 * t, d, t, matId, 0, yb + h - t / 2, 0, Math.PI / 2, 0, 0, ebFlat));
  }
  const innerD = d - 2 * t;
  const N = q.modules;
  const bayW = w / N;
  for (let i = 1; i < N; i++) { // przegrody między modułami (od górnej krawędzi dna do spodu skośnej góry)
    const bx = -w / 2 + i * bayW;
    const hTopMin = Math.min(topAt(bx - t / 2), topAt(bx + t / 2)) - topUnder;
    const hDiv = Math.max(t + 20, hTopMin - t);
    els.push(tplPanel(tr('n.partition'), innerD, hDiv, t, matId, bx, yb + t + hDiv / 2, 0, 0, Math.PI / 2, 0, ebPart));
  }
  const gap = 2;
  const zFront = d / 2 + t / 2;
  const innerBottom = yb + t;
  const ceilAt = (x) => topLocal(x) - topUnder - 1;
  const addSlopeFiller = (cx0, cx1, bottomY, zPos) => {
    const topL = topLocal(cx0) - 1, topR = topLocal(cx1) - 1;
    const topMax = Math.max(topL, topR);
    const hFill = topMax - bottomY;
    if (hFill < 10) return;
    const fill = tplPanel(tr('n.slopedFilling'), cx1 - cx0, hFill, t, matId, (cx0 + cx1) / 2, bottomY + hFill / 2, zPos, 0, 0, 0, EB_NONE);
    fill.cut = { left: Math.max(0, topMax - topL), right: Math.max(0, topMax - topR) };
    fill.noEdgeBands = true;
    els.push(fill);
  };
  for (let i = 0; i < N; i++) {
    const mLeft = i === 0 ? -w / 2 + t : -w / 2 + i * bayW + t / 2;
    const mRight = i === N - 1 ? w / 2 - t : -w / 2 + (i + 1) * bayW - t / 2;
    const mW = Math.max(30, mRight - mLeft), mCx = (mLeft + mRight) / 2;
    const ceilMin = Math.min(ceilAt(mLeft), ceilAt(mRight));
    const avail = Math.max(40, ceilMin - innerBottom);
    const frontW = Math.max(20, mW - 2 * gap);
    // S671: cargo na pełną wysokość szafki (opcjonalnie krótsze + półka nad cargo).
    const shelfReserve = q.cargoShelf ? Math.min(320, Math.max(0, avail - 260)) : 0;
    const cargoH = Math.max(120, Math.floor(avail - 2 * gap - shelfReserve));
    const cargoTravel = Math.max(100, Math.round(innerD * 0.85));
    const cg = store.newId('cg');
    const doorH = cargoH;
    const doorCy = innerBottom + gap + doorH / 2;
    const front = tplDoor(tr('n.cargoFront') + ' ' + (i + 1), frontW, doorH, t, matId, store.round(mCx, 1), store.round(doorCy, 1), zFront, 0, 'left');
    front.doorType = 'pullout';
    front.cargoGroup = cg; front.cargoUnit = String(i + 1); front.cargoTall = true; front.cargoTravel = cargoTravel;
    front.hingeCount = 0; front.handle = true;
    els.push(front);
    if (q.cargoShelf) {
      const shelfY = innerBottom + gap + doorH + gap + 16 + t / 2;
      els.push(makeShelfEl(store.round(mCx, 1), shelfY, Math.max(20, mW - 2), innerD, t, matId, 0));
    } else {
      addSlopeFiller(mCx - frontW / 2, mCx + frontW / 2, innerBottom + gap + doorH + gap, zFront);
    }
    // kosze cargo na całej wysokości (1–3; domyślnie 2)
    const nB = q.cargoBaskets;
    const bw = Math.max(60, mW - 26), bd = Math.max(120, innerD - 50);
    const bh = Math.max(100, Math.min(220, Math.floor((cargoH - 70) / Math.max(1, nB)) - 18));
    const bz = d / 2 - t - 14 - bd / 2;
    const yLo = innerBottom + gap + bh / 2 + 8;
    const yHi = innerBottom + gap + cargoH - bh / 2 - 8;
    for (let k = 0; k < nB; k++) {
      const cy = nB === 1 ? (yLo + yHi) / 2 : yLo + (k * (yHi - yLo)) / (nB - 1);
      els.push({
        id: store.newId(), type: 'appliance', appliance: 'cargo-basket',
        cargoGroup: cg, cargoUnit: String(i + 1), cargoTall: true, cargoTravel,
        name: tr('n.cargoBasket') + ' ' + (i + 1) + '.' + (k + 1),
        width: store.round(bw, 1), height: store.round(bh, 1), depth: store.round(bd, 1), materialId: matId, grain: 0,
        cargoWidth: Math.round(mW), cargoTiers: 1,
        transform: { x: store.round(mCx, 1), y: store.round(cy, 1), z: store.round(bz, 1), rx: 0, ry: 0, rz: 0 }
      });
    }
  }
  const conns = makeCornerConnections(p.connectionTop || 'confirmat', p.connectionBottom || 'confirmat', w, h, d, t, p.topOverlap || 'sides', okSkos);
  const all = els.concat(conns);
  raiseAll(all, h / 2);
  return all;
}
