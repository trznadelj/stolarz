// S329: wspólne, bezpieczne wrappers localStorage (bez DOM i three.js).
// Działają w przeglądarce i w testach Node (moga działać na wstrzykniętym storage).

// Zwraca podany storage albo globalny localStorage; null gdy niedostępny lub zablokowany.
export function getStorage(storage) {
  if (storage) return storage;
  try { if (typeof localStorage !== 'undefined' && localStorage) return localStorage; } catch (e) {}
  try { if (typeof globalThis !== 'undefined' && globalThis.localStorage) return globalThis.localStorage; } catch (e) {}
  return null;
}

// Odczyt JSON pod kluczem; brak klucza / błąd parsowania → fallback.
export function readJson(key, fallback, storage) {
  const s = getStorage(storage);
  if (!s) return fallback;
  try {
    const raw = s.getItem(key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch (e) { return fallback; }
}

// Zapis JSON pod kluczem; zwraca true gdy udało się zapisać.
export function writeJson(key, value, storage) {
  const s = getStorage(storage);
  if (!s) return false;
  try { s.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
}

// Usuwa klucz; zwraca true gdy storage był dostępny.
export function removeKey(key, storage) {
  const s = getStorage(storage);
  if (!s) return false;
  try { s.removeItem(key); return true; } catch (e) { return false; }
}
