// Lekki licznik odwiedzin dla demo na GitHub Pages (domyślnie counter.dev).
// Ładuje skrypt dostawcy tylko wtedy, gdy:
//  (a) w window.STOLARZ_ANALYTICS jest skonfigurowane ID (index.html),
//  (b) użytkownik nie włączył wykluczenia (localStorage lub ?no_stats=1),
//  (c) nie jesteśmy na localhost / 127.0.0.1 / file: (dev się nie liczy),
//  (d) navigator.onLine jest prawdą.
// Strona działa bez licznika — offline nic nie jest ładowane i nie ma błędów konsoli.

export const OPTOUT_KEY = 'stolarz_analytics_optout';
const SCRIPT_ID = 'stolarz-analytics-script';
const DEFAULT_PROVIDER = 'counter';

// Nadpisanie stanu w obrębie tej sesji (np. z parametru ?no_stats=...), zanim zapiszemy localStorage.
let sessionOptout = null;

// Czysta funkcja decyzyjna — testowana w scripts/tests/analytics.test.mjs.
// Zwraca true tylko, gdy wizytę należy policzyć.
export function shouldCount({ optout, hostname, online, id, protocol } = {}) {
  if (optout) return false;
  if (!id || !String(id).trim()) return false;
  if (online === false) return false;
  if (protocol === 'file:') return false;
  const h = String(hostname || '').trim().toLowerCase();
  if (!h) return false;
  if (h === 'localhost' || h === '127.0.0.1' || h === '0.0.0.0' || h === '::1' || h === '[::1]' || h.endsWith('.localhost') || h.endsWith('.local')) return false;
  return true;
}

// ?no_stats=1 -> true (wyklucz), ?no_stats=0 -> false (licz), brak parametru -> null.
export function parseNoStats(search) {
  try {
    const params = new URLSearchParams(search || '');
    if (!params.has('no_stats')) return null;
    const v = String(params.get('no_stats') || '').trim().toLowerCase();
    if (v === '0' || v === 'false' || v === 'no' || v === 'off') return false;
    return true;
  } catch (e) {
    return null;
  }
}

function readStoredOptout() {
  try {
    if (typeof localStorage === 'undefined') return false;
    return localStorage.getItem(OPTOUT_KEY) === '1';
  } catch (e) {
    return false;
  }
}

export function isOptout() {
  if (sessionOptout !== null) return sessionOptout;
  return readStoredOptout();
}

export function setOptout(on, persist = true) {
  sessionOptout = !!on;
  if (!persist) return;
  try {
    if (typeof localStorage === 'undefined') return;
    if (on) localStorage.setItem(OPTOUT_KEY, '1');
    else localStorage.removeItem(OPTOUT_KEY);
  } catch (e) {}
}

// Dostawcy. Dodanie kolejnego jest proste — wystarczy dopisać funkcję zwracającą element <script>:
//   goatcounter(id, doc) {
//     const s = doc.createElement('script');
//     s.async = true;
//     s.src = 'https://gc.zgo.at/count.js';
//     s.setAttribute('data-goatcounter', 'https://' + id + '.goatcounter.com/count');
//     return s;
//   },
//   plausible(id, doc) {
//     const s = doc.createElement('script');
//     s.async = true;
//     s.src = 'https://plausible.io/js/script.js';
//     s.setAttribute('data-domain', id);
//     return s;
//   }
// i ustawić w index.html window.STOLARZ_ANALYTICS = { provider: 'goatcounter' | 'plausible', id: '...' }.
const PROVIDERS = {
  counter(id, doc) {
    const s = doc.createElement('script');
    s.async = true;
    s.defer = true;
    s.src = 'https://cdn.counter.dev/script.js';
    s.setAttribute('data-id', id);
    // counter.dev oczekuje przesunięcia strefy w godzinach (np. -5, +1).
    s.setAttribute('data-utcoffset', String(-new Date().getTimezoneOffset() / 60));
    return s;
  }
};

function readConfig() {
  const cfg = (typeof window !== 'undefined' && window.STOLARZ_ANALYTICS) || {};
  const provider = String(cfg.provider || DEFAULT_PROVIDER).trim() || DEFAULT_PROVIDER;
  const id = cfg.id == null ? '' : String(cfg.id).trim();
  return { provider, id };
}

function isOnline() {
  return !(typeof navigator !== 'undefined' && navigator.onLine === false);
}

let loaded = false;

function removeScript() {
  if (typeof document === 'undefined') return;
  const el = document.getElementById ? document.getElementById(SCRIPT_ID) : null;
  if (el && el.parentNode) el.parentNode.removeChild(el);
  loaded = false;
}

// Ładuje skrypt dostawcy, jeśli wszystkie warunki są spełnione. Zwraca true, gdy wstrzyknięto skrypt.
export function loadAnalytics() {
  if (loaded) return false;
  if (typeof document === 'undefined' || !document.head) return false;
  const cfg = readConfig();
  const loc = (typeof window !== 'undefined' && window.location) || {};
  const ok = shouldCount({
    optout: isOptout(),
    hostname: loc.hostname,
    online: isOnline(),
    id: cfg.id,
    protocol: loc.protocol
  });
  const make = PROVIDERS[cfg.provider];
  if (!ok || !make) return false;
  try {
    const s = make(cfg.id, document);
    s.id = SCRIPT_ID;
    // Brak wyjątku/komunikatu, gdy skrypt nie może się załadować (adblock, brak sieci u dostawcy).
    s.onerror = () => {};
    (document.head || document.documentElement).appendChild(s);
    loaded = true;
    return true;
  } catch (e) {
    loaded = false;
    return false;
  }
}

export function syncOptoutToggle() {
  if (typeof document === 'undefined' || !document.getElementById) return null;
  const btn = document.getElementById('btn-analytics-optout');
  if (!btn) return null;
  const on = isOptout();
  btn.setAttribute('aria-checked', on ? 'true' : 'false');
  btn.classList.toggle('active', on);
  return btn;
}

function bindOptoutToggle() {
  const btn = syncOptoutToggle();
  if (!btn) return;
  btn.onclick = (e) => {
    if (e) { e.preventDefault(); e.stopPropagation(); }
    const next = !isOptout();
    setOptout(next);
    if (next) removeScript(); else loadAnalytics();
    syncOptoutToggle();
  };
}

// Inicjalizacja wołana z app.js po starcie UI.
export function initAnalytics() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  let search = '';
  let loc = null;
  try { loc = window.location; search = (loc && loc.search) || ''; } catch (e) {}
  const fromUrl = parseNoStats(search);
  if (fromUrl !== null) {
    setOptout(fromUrl);
    // Usuwamy parametr z adresu, żeby przełącznik w menu (i kolejne odświeżenie) działał zgodnie z wyborem.
    try {
      const params = new URLSearchParams(search);
      params.delete('no_stats');
      const q = params.toString();
      if (loc && window.history && window.history.replaceState) {
        window.history.replaceState(null, '', loc.pathname + (q ? '?' + q : '') + (loc.hash || ''));
      }
    } catch (e) {}
  }
  bindOptoutToggle();
  const injected = loadAnalytics();
  syncOptoutToggle();
  return injected;
}
