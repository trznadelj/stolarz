// S641: rzeczywiste mechanizmy narożne 900×900 — karuzela 3/4 okrągła, Blum LeMans, Blum Magic Corner.
// Wymiary konstrukcyjne (mm) liczone z ramion i wysokości korpusu; własne SKU i ceny orientacyjne
// (pricing.js / fitting-skus.js) oraz opisy do kreatora kuchni.
export const CORNER900_MECHANISMS = ['karuzela', 'lemans', 'magic'];

export const CORNER900_SPECS = Object.freeze({
  karuzela: {
    id: 'karuzela', hardwareKey: 'karuzela34', sku: 'karuzela-3-4',
    nameKey: 'n.karuzela34', hintKey: 'kt.mechHint900Karuzela',
    trays: 2, trayThickness: 16, postDia: 140, trayClear: 26, basketCount: 3, basketH: 105, openAngle: 70
  },
  lemans: {
    id: 'lemans', hardwareKey: 'lemans', sku: 'blum-lemans',
    nameKey: 'n.lemans', hintKey: 'kt.mechHint900Lemans',
    basketW: 415, basketD: 420, basketH: 150, levels: 2, postDia: 34, armW: 24, openAngle: 100, travel: 420
  },
  magic: {
    id: 'magic', hardwareKey: 'magicCorner', sku: 'blum-magic-corner',
    nameKey: 'n.magicCorner', hintKey: 'kt.mechHint900Magic',
    rear: { w: 405, d: 380, h: 150, levels: 2 },
    front: { w: 405, d: 340, h: 150, levels: 2 },
    postDia: 34, armW: 24, openAngle: 90, travel: 420
  }
});

export function corner900Spec(mech) {
  const k = String(mech == null ? '' : mech).toLowerCase();
  if (k === 'karuzela' || k === 'carousel') return CORNER900_SPECS.karuzela;
  if (k === 'lemans') return CORNER900_SPECS.lemans;
  if (k === 'magic' || k === 'magic-corner' || k === 'magiccorner') return CORNER900_SPECS.magic;
  return null;
}

export function corner900Sku(mech) { const s = corner900Spec(mech); return s ? s.sku : ''; }
export function corner900HardwareKey(mech) { const s = corner900Spec(mech); return s ? s.hardwareKey : ''; }

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Wymiary (mm) dla korpusu narożnego A×B, wysokość h, płyta t.
export function corner900Dims(mech, dims) {
  const spec = corner900Spec(mech);
  const A = Math.max(600, Number(dims && dims.armA) || 900);
  const B = Math.max(600, Number(dims && dims.armB) || 900);
  const h = Math.max(400, Number(dims && dims.height) || 720);
  const t = Math.max(14, Number(dims && dims.thickness) || 18);
  const clearA = A - 2 * t, clearB = B - 2 * t;
  const minClear = Math.min(clearA, clearB);
  const mechH = Math.max(240, h - 2 * t - 120);
  const base = {
    mech: spec ? spec.id : 'none', A, B, h, t, clearA, clearB,
    hardwareKey: spec ? spec.hardwareKey : '', sku: spec ? spec.sku : '', height: Math.max(220, h - 2 * t - 60)
  };
  if (!spec) return Object.assign(base, { trayRadius: 0, trays: 0 });
  if (spec.id === 'karuzela') {
    const trayRadius = clamp(Math.round(minClear / 2 - spec.trayClear), 240, 420);
    return Object.assign(base, {
      trayRadius, trayDia: 2 * trayRadius, trays: spec.trays, trayThickness: spec.trayThickness,
      postDia: spec.postDia, basketCount: spec.basketCount, basketH: spec.basketH, openAngle: spec.openAngle,
      trayHeight: Math.max(220, h - 2 * t - 60), trayYs: [-0.26, 0.26]
    });
  }
  if (spec.id === 'lemans') {
    const basketW = clamp(Math.round(clearA * 0.48), 260, Math.min(430, spec.basketW));
    const basketD = clamp(Math.round(Math.min(clearB, 520) - 90), 280, spec.basketD);
    return Object.assign(base, {
      basketW, basketD, basketH: spec.basketH, levels: spec.levels, postDia: spec.postDia, armW: spec.armW,
      openAngle: spec.openAngle, travel: spec.travel, mechHeight: mechH,
      levelYs: [-0.24, 0.24]
    });
  }
  const rearW = clamp(Math.round(clearA * 0.47), 280, spec.rear.w);
  const frontW = clamp(Math.round(clearA * 0.47), 260, spec.front.w);
  const basketD = clamp(Math.round(Math.min(clearB, 500) - 120), 300, spec.rear.d);
  const frontD = clamp(Math.round(Math.min(clearB, 500) - 160), 260, spec.front.d);
  return Object.assign(base, {
    rear: { w: rearW, d: basketD, h: spec.rear.h, levels: spec.rear.levels },
    front: { w: frontW, d: frontD, h: spec.front.h, levels: spec.front.levels },
    postDia: spec.postDia, armW: spec.armW, openAngle: spec.openAngle, travel: spec.travel, mechHeight: mechH
  });
}
