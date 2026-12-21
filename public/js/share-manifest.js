// Linki ?share=<id> — offline HDRI + zdjęcia wygenerowane pipeline'em offline.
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
  return {
    id: String(m.id).trim().toLowerCase(),
    title,
    demo,
    generatedAt: typeof m.generatedAt === 'string' ? m.generatedAt : null,
    hdri: m.hdri,
    photos,
    night,
    notes: typeof m.notes === 'string' ? m.notes : ''
  };
}
