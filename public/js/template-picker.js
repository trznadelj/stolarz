// S227: Ulubione i ostatnio używane szablony w wyborze mebli („Dodaj” → Szablony).
// Zapis per urządzenie w localStorage; brak zależności od DOM (łatwe testy).
export const FAVORITES_KEY = 'stolarz_tpl_favorites';
export const RECENTS_KEY = 'stolarz_tpl_recents';
export const RECENTS_MAX = 8;
export const FAVORITES_MAX = 40;

function activeStorage(storage) {
  if (storage) return storage;
  try { if (typeof localStorage !== 'undefined' && localStorage) return localStorage; } catch (e) {}
  return null;
}

function cleanList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const k of list) {
    if (typeof k !== 'string' || !k) continue;
    if (out.indexOf(k) >= 0) continue;
    out.push(k);
  }
  return out;
}

function readList(key, storage) {
  const s = activeStorage(storage);
  if (!s) return [];
  try {
    return cleanList(JSON.parse(s.getItem(key) || '[]'));
  } catch (e) { return []; }
}

function writeList(key, list, storage) {
  const s = activeStorage(storage);
  if (!s) return list;
  try { s.setItem(key, JSON.stringify(list)); } catch (e) {}
  return list;
}

export function loadFavorites(storage) {
  return readList(FAVORITES_KEY, storage);
}

export function isFavorite(kind, storage) {
  if (!kind) return false;
  return loadFavorites(storage).indexOf(kind) >= 0;
}

export function toggleFavorite(kind, storage) {
  if (!kind) return false;
  const list = loadFavorites(storage);
  const i = list.indexOf(kind);
  if (i >= 0) {
    list.splice(i, 1);
    writeList(FAVORITES_KEY, list, storage);
    return false;
  }
  list.unshift(kind);
  writeList(FAVORITES_KEY, list.slice(0, FAVORITES_MAX), storage);
  return true;
}

export function loadRecents(storage) {
  return readList(RECENTS_KEY, storage).slice(0, RECENTS_MAX);
}

// LRU: dodany szablon trafia na początek listy, bez duplikatów, maks. RECENTS_MAX.
export function recordRecent(kind, storage) {
  if (!kind || typeof kind !== 'string') return loadRecents(storage);
  const list = loadRecents(storage).filter((k) => k !== kind);
  list.unshift(kind);
  return writeList(RECENTS_KEY, list.slice(0, RECENTS_MAX), storage);
}

// Sekcje na górze pickera: Ulubione nad Ostatnio używanymi, przefiltrowane szukajką.
export function topSections(opts) {
  const o = opts || {};
  const allowed = typeof o.allowed === 'function' ? o.allowed : null;
  const ok = (kind) => !allowed || allowed(kind);
  const out = [];
  const favs = loadFavorites(o.storage).filter(ok);
  if (favs.length) out.push({ key: 'favorites', kinds: favs });
  const recents = loadRecents(o.storage).filter(ok);
  if (recents.length) out.push({ key: 'recents', kinds: recents });
  return out;
}
