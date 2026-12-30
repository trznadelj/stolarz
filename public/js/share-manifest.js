// Linki ?share=<id> — wypieczone oświetlenie (lightmapy + obrazy HDR offline) i zdjęcia wygenerowane pipeline'em offline.
// Czyste funkcje (bez DOM/three) — testowane w scripts/tests/share-manifest.test.mjs.

export const SHARE_ID_RE = /^[a-z0-9][a-z0-9-]{0,62}$/;
export const SHARE_FILE_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

export function isValidShareId(id) {
  return typeof id === 'string' && SHARE_ID_RE.test(id) && !id.includes('..');
}

export function isSafeShareFile(name) {
  return typeof name === 'string' && SHARE_FILE_RE.test(name) && !name.includes('..');
}

// ?share=kuchnia -> 'kuchnia' (tylko bezpieczne slugi; inaczej null)
export function parseShareId(search) {
  const q = new URLSearchParams(search || '');
  const raw = q.get('share');
  if (raw == null) return null;
  const id = String(raw).trim().toLowerCase();
  return isValidShareId(id) ? id : null;
}

function normalizeBase(base) {
  const b = String(base == null ? '' : base);
  if (!b) return '';
  return b.endsWith('/') ? b : b + '/';
}

// Ścieżki względne — działają i na GitHub Pages (/stolarz/), i lokalnie.
export function shareBasePath(id, base = '') {
  if (!isValidShareId(id)) return null;
  return normalizeBase(base) + 'share/' + id + '/';
}

export function shareManifestUrl(id, base = '') {
  const b = shareBasePath(id, base);
  return b ? b + 'manifest.json' : null;
}

export function shareAssetUrl(id, file, base = '') {
  const b = shareBasePath(id, base);
  if (!b || !isSafeShareFile(file)) return null;
  return b + file;
}

// S653: wpis baked ambient light (lightmapa podłogi) w manifeście:
//   { file, width, height, bounds: { minX, maxX, minZ, maxZ } (mm, opcjonalne), intensity (0..4), source? }
// Zwraca null przy braku lub błędnym wpisie (aplikacja działa wtedy na zwykłym oświetleniu).
export function parseShareLightmap(raw) {
  if (raw == null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (!isSafeShareFile(raw.file)) return null;
  const width = raw.width == null ? 1024 : Number(raw.width);
  const height = raw.height == null ? 1024 : Number(raw.height);
  if (!Number.isFinite(width) || !Number.isFinite(height)) return null;
  if (width < 64 || width > 8192 || height < 64 || height > 8192) return null;
  let bounds = null;
  if (raw.bounds != null) {
    if (typeof raw.bounds !== 'object' || Array.isArray(raw.bounds)) return null;
    const v = ['minX', 'maxX', 'minZ', 'maxZ'].map((k) => Number(raw.bounds[k]));
    if (!v.every((n) => Number.isFinite(n)) || !(v[1] > v[0]) || !(v[3] > v[2])) return null;
    bounds = { minX: v[0], maxX: v[1], minZ: v[2], maxZ: v[3] };
  }
  let intensity = raw.intensity == null ? 1 : Number(raw.intensity);
  if (!Number.isFinite(intensity)) intensity = 1;
  intensity = Math.max(0, Math.min(4, intensity));
  // S660: opcjonalny atlas ścian (UV2): { file, width, height, tileWidth?, tileHeight?, span? }
  let walls = null;
  if (raw.walls != null) {
    const w = raw.walls;
    if (typeof w === 'object' && !Array.isArray(w) && isSafeShareFile(w.file)) {
      const ww = Number(w.width) || 1280, wh = Number(w.height) || 800;
      if (Number.isFinite(ww) && Number.isFinite(wh) && ww >= 64 && ww <= 8192 && wh >= 64 && wh <= 8192) {
        walls = { file: w.file, width: Math.round(ww), height: Math.round(wh),
          tileWidth: Math.max(64, Math.round(Number(w.tileWidth) || ww / 2)),
          tileHeight: Math.max(64, Math.round(Number(w.tileHeight) || wh / 2)),
          span: Number.isFinite(Number(w.span)) ? Number(w.span) : 0 };
      }
    }
  }
  // S663: opcjonalny atlas mebli (UV1, prototyp): { file, width, height, intensity }
  let furniture = null;
  if (raw.furniture != null && typeof raw.furniture === 'object' && !Array.isArray(raw.furniture) && isSafeShareFile(raw.furniture.file)) {
    const fw = Number(raw.furniture.width) || 1024, fh = Number(raw.furniture.height) || 1024;
    if (Number.isFinite(fw) && Number.isFinite(fh) && fw >= 64 && fw <= 8192 && fh >= 64 && fh <= 8192) {
      const fi = Number(raw.furniture.intensity);
      furniture = { file: raw.furniture.file, width: Math.round(fw), height: Math.round(fh), intensity: Number.isFinite(fi) ? Math.max(0, Math.min(4, fi)) : 1 };
    }
  }
  return {
    file: raw.file,
    width: Math.round(width),
    height: Math.round(height),
    bounds,
    intensity,
    ...(walls ? { walls } : {}),
    ...(furniture ? { furniture } : {}),
    source: typeof raw.source === 'string' ? raw.source : ''
  };
}

// Normalizuje manifest z JSON (obiekt lub tekst). Zwraca null, gdy manifest jest niepoprawny.
export function parseShareManifest(raw) {
  let m = raw;
  if (typeof raw === 'string') {
    try { m = JSON.parse(raw); } catch (e) { return null; }
  }
  if (!m || typeof m !== 'object' || Array.isArray(m)) return null;
  if (!isValidShareId(String(m.id || '').trim().toLowerCase())) return null;
  const title = typeof m.title === 'string' ? m.title.trim() : '';
  if (!title) return null;
  if (typeof m.hdri !== 'string' || !isSafeShareFile(m.hdri)) return null;
  if (!Array.isArray(m.photos)) return null;
  const photos = [];
  for (const p of m.photos) {
    if (!isSafeShareFile(p)) return null;
    photos.push(p);
  }
  let night = false;
  if (m.night != null) {
    if (typeof m.night !== 'boolean') return null;
    night = m.night === true;
  }
  let demo = null;
  if (m.demo != null) {
    if (typeof m.demo !== 'string') return null;
    const d = m.demo.trim().toLowerCase();
    if (!isValidShareId(d)) return null;
    demo = d;
  }
  const lightmap = parseShareLightmap(m.lightmap); // S653: baked ambient light (opcjonalnie)
  const lightmapNight = parseShareLightmap(m.lightmapNight); // S661: nocna lightmapa (manifest.lightmapNight)
  return {
    id: String(m.id).trim().toLowerCase(),
    title,
    demo,
    generatedAt: typeof m.generatedAt === 'string' ? m.generatedAt : null,
    hdri: m.hdri,
    photos,
    night,
    ...(lightmap ? { lightmap } : {}),
    ...(lightmapNight ? { lightmapNight } : {}),
    notes: typeof m.notes === 'string' ? m.notes : ''
  };
}
