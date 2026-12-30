// S207: przyblizony "color bleed" (kolor odbity) dla trybu ?share=<id> (wypieczone oswietlenie offline).
// Realtime PBR + oswietlenie srodowiskowe (PMREM) nie liczy global illumination - kolorowa sciana/podloga/fronty
// nie przenosza koloru na sasiednie powierzchnie. Tu liczymy tanie, miekkie swiatla odbite:
//  - HemisphereLight: sky = kolor scian (z domieszka akcentu i pasa plytek), ground = kolor podlogi,
//  - 1-2 PointLight (bez cieni): akcent (np. zielone fronty kuchni) i cieplo podlogi.
// Wszystko addytywne i stonowane - tryb nocny i lampy uzytkownika dzialaja bez zmian.

export const SHARE_BOUNCE_ENABLED = true;

export const SHARE_BOUNCE = {
  wallMix: 0.40,       // ile dominujacego akcentu mebli wchodzi w kolor "sky" hemisfery
  bandMix: 0.22,       // ile koloru pasa plytek (backsplash) w "sky"
  floorWhiteMix: 0.20, // rozjasnienie koloru podlogi (odbicie jest jasniejsze od samej podlogi)
  accentMinSat: 0.18,  // minimalne nasycenie, zeby kolor mebla byl akcentem (biale/szare pomijamy)
  accentDesat: 0.22,   // rozjasnienie akcentu (mix z biela) - bez "radioaktywnych" kolorow
  hemiDay: 0.28,
  hemiNight: 0.16,
  accentDay: 420000,
  accentNight: 240000,
  floorDay: 220000,
  floorNight: 130000,
  pointRangeFactor: 0.9,
  pointMinRange: 2500,
  pointMaxRange: 9000
};

export function parseHex(hex) {
  const s = String(hex || '').trim().replace('#', '');
  const v = s.length === 3 ? s.split('').map((c) => c + c).join('') : s;
  if (!/^[0-9a-fA-F]{6}$/.test(v)) return null;
  return { r: parseInt(v.slice(0, 2), 16), g: parseInt(v.slice(2, 4), 16), b: parseInt(v.slice(4, 6), 16) };
}

export function rgbToHex(rgb) {
  const h = (x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0');
  return '#' + h(rgb.r) + h(rgb.g) + h(rgb.b);
}

export function mixRgb(a, b, t) {
  const k = Math.max(0, Math.min(1, t));
  return { r: a.r + (b.r - a.r) * k, g: a.g + (b.g - a.g) * k, b: a.b + (b.b - a.b) * k };
}

export function mixHex(a, b, t) {
  const ca = parseHex(a), cb = parseHex(b);
  if (!ca || !cb) return a;
  return rgbToHex(mixRgb(ca, cb, t));
}

export function rgbSaturation(rgb) {
  const mx = Math.max(rgb.r, rgb.g, rgb.b), mn = Math.min(rgb.r, rgb.g, rgb.b);
  return mx <= 0 ? 0 : (mx - mn) / mx;
}

export function rgbLuminance(rgb) {
  return (0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b) / 255;
}

// Zbiera z projektu dominujacy kolorowy akcent (fronty/meble) wazony powierzchnia i nasyceniem.
export function pickAccent(storeLike, cfg = SHARE_BOUNCE) {
  const state = storeLike && storeLike.state;
  if (!state || !Array.isArray(state.elements) || !Array.isArray(state.materials)) return null;
  const mats = new Map(state.materials.map((m) => [m.id, m]));
  const byColor = new Map();
  for (const el of state.elements) {
    if (!el) continue;
    const ids = [el.materialId, el.frontMaterial].filter(Boolean);
    const area = Math.max(1, (el.width || 600) * (el.height || 400));
    for (const id of new Set(ids)) {
      const m = mats.get(id);
      const rgb = m && parseHex(m.color);
      if (!rgb) continue;
      const sat = rgbSaturation(rgb);
      if (sat < cfg.accentMinSat) continue;
      const hex = rgbToHex(rgb);
      const cur = byColor.get(hex) || { hex, rgb, weight: 0, cx: 0, cz: 0, cy: 0, wsum: 0 };
      cur.weight += area * (sat - cfg.accentMinSat);
      const x = (el.transform && el.transform.x) || 0;
      const y = (el.transform && el.transform.y) || 0;
      const z = (el.transform && el.transform.z) || 0;
      cur.cx += x * area; cur.cy += (y + (el.height || 400) * 0.5) * area; cur.cz += z * area;
      cur.wsum += area;
      byColor.set(hex, cur);
    }
  }
  let best = null;
  for (const c of byColor.values()) if (!best || c.weight > best.weight) best = c;
  if (!best) return null;
  return {
    hex: best.hex,
    rgb: best.rgb,
    weight: best.weight,
    x: best.wsum ? best.cx / best.wsum : 0,
    y: best.wsum ? best.cy / best.wsum : 0,
    z: best.wsum ? best.cz / best.wsum : 0
  };
}

// Czysta funkcja: z kolorow pokoju liczy specyfikacje swiatel odbitych (bez THREE - latwo testowac).
export function collectBounceSpec(storeLike, opts = {}) {
  const cfg = Object.assign({}, SHARE_BOUNCE, opts.config || {});
  const night = !!(opts && opts.night);
  const room = Object.assign({ width: 3000, height: 2500, depth: 4000 }, (storeLike && storeLike.room) || {});
  const white = { r: 255, g: 255, b: 255 };
  const wallHex = parseHex(storeLike && storeLike.wallColor) ? storeLike.wallColor : '#e9e3d6';
  const bandRaw = storeLike && storeLike.wallBand && storeLike.wallBand.enabled ? storeLike.wallBand.color : null;
  const bandHex = parseHex(bandRaw) ? bandRaw : null;
  const floorHex = parseHex(storeLike && storeLike.floorColor) ? storeLike.floorColor : '#b07a45';
  const accent = pickAccent(storeLike, cfg);
  const accentSoft = accent ? mixRgb(accent.rgb, white, cfg.accentDesat) : null;
  const accentSoftHex = accentSoft ? rgbToHex(accentSoft) : null;

  let skyHex = wallHex;
  if (accentSoftHex) skyHex = mixHex(skyHex, accentSoftHex, cfg.wallMix);
  if (bandHex) skyHex = mixHex(skyHex, bandHex, cfg.bandMix);
  const groundHex = mixHex(floorHex, '#ffffff', cfg.floorWhiteMix);

  const diag = Math.sqrt(room.width * room.width + room.depth * room.depth);
  const range = Math.max(cfg.pointMinRange, Math.min(cfg.pointMaxRange, Math.round(diag * cfg.pointRangeFactor)));
  const points = [];
  if (accentSoftHex) {
    points.push({
      role: 'accent',
      color: accentSoftHex,
      intensity: night ? cfg.accentNight : cfg.accentDay,
      distance: range,
      x: Math.round(accent.x),
      y: Math.round(Math.max(700, Math.min(room.height - 300, accent.y || room.height * 0.5))),
      z: Math.round(accent.z)
    });
  }
  points.push({
    role: 'floor',
    color: mixHex(floorHex, '#ffffff', 0.30),
    intensity: night ? cfg.floorNight : cfg.floorDay,
    distance: range,
    x: 0,
    y: Math.round(room.height * 0.30),
    z: 0
  });

  return {
    night,
    hemi: { sky: skyHex, ground: groundHex, intensity: night ? cfg.hemiNight : cfg.hemiDay },
    points,
    colors: { wall: wallHex, band: bandHex, floor: floorHex, accent: accent ? accent.hex : null }
  };
}
