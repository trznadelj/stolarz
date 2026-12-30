// S658/S672/S683/S725: stół na stelażu metalowym — prosta spawana rama (pierścień na płask + nogi pod ramą).
// Rama: 2 belki długie na całość (W - 2·inset) + 2 belki krótkie na styk między nimi (D - 2·inset - 2·s).
// Nogi pod ramą: legLen = frameHeight - s (łączenie T, naroża parowe bez węzłów 3-elementowych).
// Blat przykręcany od spodu 4/6 wkrętami do belek długich (metalTopScrew); nogi na stopkach regulowanych (metalFoot).
export const METAL_FRAME_PROFILES = Object.freeze({
  '40': { id: '40', size: 40, wall: 2, kgPerM: 2.33, hardwareKey: 'metalProfile40', sku: 'metal-profile-40x40x2', label: '40×40×2 mm', kind: 'tube' },
  '50': { id: '50', size: 50, wall: 2, kgPerM: 2.93, hardwareKey: 'metalProfile50', sku: 'metal-profile-50x50x2', label: '50×50×2 mm', kind: 'tube' },
  // S725: kątownik L 40×40×4 jako przekrój alternatywny (elementy proste wg S724).
  'L40': { id: 'L40', size: 40, wall: 4, kgPerM: 2.42, hardwareKey: 'metalAngleL40', sku: 'metal-angle-l-40x40x4', label: 'L 40×40×4 mm', kind: 'angle' }
});
// S725: biblioteka materiałów metalowych (kątownik L i płaskownik na stężenia) — ceny w pricing.js/shopping.js.
export const METAL_FRAME_STOCK = Object.freeze({
  metalAngleL40: { kgPerM: 2.42, sku: 'metal-angle-l-40x40x4' },
  metalFlat30x5: { kgPerM: 1.18, sku: 'metal-flat-30x5' }
});
export const METAL_FRAME_COLORS = ['black', 'white', 'brass'];
export const METAL_FRAME_VARIANTS = ['weld'];
export const METAL_FRAME_DEFAULTS = Object.freeze({
  width: 1600, depth: 850, height: 750, topThickness: 38, profile: '40', color: 'black', variant: 'weld'
});

const num = (v, d) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;

// Normalizacja parametrów stołu (W×D×H, blat 30–40 mm, profil 40/50/L40, kolor, zawsze wariant spawany).
export function normalizeMetalFrameParams(p) {
  const o = p || {};
  const width = clamp(Math.round(num(o.width, METAL_FRAME_DEFAULTS.width)), 600, 3200);
  const depth = clamp(Math.round(num(o.depth, METAL_FRAME_DEFAULTS.depth)), 450, 1400);
  const height = clamp(Math.round(num(o.height, METAL_FRAME_DEFAULTS.height)), 600, 1100);
  const topThickness = clamp(Math.round(num(o.topThickness, o.topT != null ? o.topT : METAL_FRAME_DEFAULTS.topThickness)), 30, 40);
  const rawP = String(o.profile != null ? o.profile : (o.frameProfile != null ? o.frameProfile : METAL_FRAME_DEFAULTS.profile)).trim().toUpperCase().replace(/\s+/g, '');
  let profile = METAL_FRAME_DEFAULTS.profile;
  if (METAL_FRAME_PROFILES[rawP]) profile = rawP;
  else if (/^(L|L-|KAT|ANGLE|KATOWNIK).*40/.test(rawP) || rawP === 'L40' || rawP === '40L') profile = 'L40';
  else if (rawP === '50') profile = '50';
  else if (rawP === '40') profile = '40';
  const color = METAL_FRAME_COLORS.indexOf(String(o.color || o.frameColor || '')) >= 0 ? String(o.color || o.frameColor) : METAL_FRAME_DEFAULTS.color;
  return { width, depth, height, topThickness, profile, color, variant: 'weld', materialId: o.materialId || null };
}

// Plan stelaża: pierścień (2 belki długie + 2 krótkie na styk) + 4 nogi pod ramą (łączenia T).
// Wszystkie cięcia 90°; lista cięć (cuts/sections), mb i kg, stopki 4, wkręty blatu 4 (<1600) lub 6 (>=1600).
export function metalFramePlan(p) {
  const q = normalizeMetalFrameParams(p);
  const prof = METAL_FRAME_PROFILES[q.profile];
  const s = prof.size;
  const topT = q.topThickness;
  const frameHeight = q.height - topT;
  const inset = clamp(Math.round(s * 1.2), 40, 80); // odsunięcie ramy od krawędzi blatu
  const legLen = Math.max(100, frameHeight - s);
  const railLong = Math.max(100, q.width - 2 * inset);
  const railShort = Math.max(100, q.depth - 2 * inset - 2 * s);
  const cuts = [
    { kind: 'railLong', len: r1(railLong), qty: 2, angle: 90 },
    { kind: 'railShort', len: r1(railShort), qty: 2, angle: 90 },
    { kind: 'leg', len: r1(legLen), qty: 4, angle: 90 }
  ];
  const sections = cuts.map((x) => Object.assign({}, x));
  const meters = r2(cuts.reduce((sum, x) => sum + x.len * x.qty, 0) / 1000);
  const kg = r2(meters * prof.kgPerM);
  const hardware = {};
  hardware[prof.hardwareKey] = meters;
  hardware.metalFoot = 4; // stopki regulowane pod nogami
  const topScrews = q.width >= 1600 ? 6 : 4; // 3 na belkę długą dla >=1600; 2 na belkę dla mniejszych
  hardware.metalTopScrew = topScrews;
  return {
    params: q, variant: 'weld', color: q.color, profile: q.profile, profileLabel: prof.label,
    profileKind: prof.kind || 'tube', size: s, wall: prof.wall, kgPerM: prof.kgPerM,
    hardwareKey: prof.hardwareKey, sku: prof.sku,
    width: q.width, depth: q.depth, height: q.height, topThickness: topT, frameHeight,
    inset, legLen: r1(legLen), railLong: r1(railLong), railShort: r1(railShort),
    cuts, sections, meters, kg, feet: 4, topScrews, hardware,
    stockReserve: { pct: 40, mb: r2(meters * 1.4) }
  };
}

export function metalFrameHardware(p) { return metalFramePlan(p).hardware; }

// Opis tekstowy stelaża (BOM/etykieta): wariant, kolor, przekrój, metry i kg.
export function metalFrameSpecText(p) {
  const pl = metalFramePlan(p);
  return pl.profileLabel + ', ' + pl.meters + ' mb (' + pl.kg + ' kg), spawany, ' + pl.color;
}
