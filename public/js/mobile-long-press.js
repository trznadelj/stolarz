// S304: telefon - dlugie przytrzymanie (0,5 s) mebla otwiera menu kontekstowe (jak PPM).
// Wydzielone z app.js (limit < 6000 linii w strazniku S283).
export function bindLongPressCtxMenu(canvas, opts) {
  const o = opts || {};
  let press = null;
  const cancel = () => { if (press) { clearTimeout(press.timer); press = null; } };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' || e.button !== 0) return;
    cancel();
    if (o.isIgnored && o.isIgnored()) return;
    const hit = o.pick ? o.pick(e) : null;
    if (!(hit && hit.elId && (!o.hasEl || o.hasEl(hit.elId)))) return;
    const p = { elId: hit.elId, x: e.clientX, y: e.clientY, timer: 0 };
    p.timer = setTimeout(() => {
      press = null;
      if (o.onLongPress) o.onLongPress(p.x, p.y, p.elId);
    }, 500);
    press = p;
  }, true);
  canvas.addEventListener('pointermove', (e) => {
    if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) cancel();
  }, true);
  canvas.addEventListener('pointerup', () => cancel(), true);
  canvas.addEventListener('pointercancel', () => cancel(), true);
  return cancel;
}
