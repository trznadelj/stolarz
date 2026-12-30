// S735: opcjonalny licznik FPS — przelacznik w menu Tryb renderowania (#fps-toggle), licznik #fps-badge w rogu.
// Domyslnie OFF; stan w localStorage (stolarz_fps). Aktualizacja ~2x/s (rAF), zero stalego loopa gdy wylaczony.
// Nie zalezy od three/scene — lekki, dziala na desktopie i telefonie.
export const FPS_STORAGE_KEY = 'stolarz_fps';
export const FPS_BADGE_ID = 'fps-badge';
export const FPS_UPDATE_MS = 500;

export function readFpsPref(storage) {
  try { return !!(storage && storage.getItem(FPS_STORAGE_KEY) === '1'); } catch (e) { return false; }
}
export function writeFpsPref(storage, on) {
  try { if (storage) storage.setItem(FPS_STORAGE_KEY, on ? '1' : '0'); } catch (e) {}
  return !!on;
}
export function computeFps(frames, elapsedMs) {
  const f = Number(frames), ms = Number(elapsedMs);
  if (!(f > 0) || !(ms > 0)) return 0;
  return Math.round((f * 1000) / ms);
}
export function formatFps(fps) {
  const n = Number(fps);
  return 'FPS ' + (n > 0 ? Math.round(n) : '—');
}

// opts: { doc, win, storage } — w przegladarce wywolywane bez argumentow (app.js).
export function installFpsCounter(opts) {
  const o = opts || {};
  const doc = o.doc || (typeof document !== 'undefined' ? document : null);
  const win = o.win || (typeof window !== 'undefined' ? window : null);
  if (!doc || !win || typeof doc.getElementById !== 'function') return null;
  const storage = o.storage !== undefined ? o.storage : (function () { try { return win.localStorage || null; } catch (e) { return null; } })();
  let on = readFpsPref(storage);
  let badge = doc.getElementById(FPS_BADGE_ID);
  if (!badge && typeof doc.createElement === 'function' && doc.body) {
    badge = doc.createElement('div'); badge.id = FPS_BADGE_ID; badge.className = 'fps-badge'; badge.setAttribute('aria-live', 'off');
    doc.body.appendChild(badge);
  }
  const btn = doc.getElementById('fps-toggle');
  let running = false, frames = 0, last = 0, raf = 0;
  const now = () => (win.performance && typeof win.performance.now === 'function') ? win.performance.now() : Date.now();
  const paint = () => {
    if (btn) { btn.classList.toggle('active', on); btn.setAttribute('aria-pressed', on ? 'true' : 'false'); }
    if (badge) badge.classList.toggle('hidden', !on);
  };
  const tick = (t) => {
    if (!on) { running = false; raf = 0; return; }
    frames++;
    if (!last) last = t;
    const dt = t - last;
    if (dt >= FPS_UPDATE_MS) {
      if (badge) badge.textContent = formatFps(computeFps(frames, dt));
      frames = 0; last = t;
    }
    raf = (typeof win.requestAnimationFrame === 'function') ? win.requestAnimationFrame(tick) : setTimeout(() => tick(now()), 16);
  };
  const start = () => { if (running) return; running = true; frames = 0; last = 0; tick(now()); };
  const stop = () => { on = false; running = false; try { if (raf && typeof win.cancelAnimationFrame === 'function') win.cancelAnimationFrame(raf); } catch (e) {} raf = 0; };
  const setOn = (v) => { on = !!v; writeFpsPref(storage, on); paint(); if (on) start(); else stop(); return on; };
  if (btn) btn.onclick = () => setOn(!on);
  paint();
  if (on) start();
  return { isOn: () => on, setOn, toggle: () => setOn(!on), isRunning: () => running };
}
