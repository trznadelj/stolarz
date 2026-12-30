// S483: stały przycisk „Cofnij” na telefonie (lewy dolny róg) + toast z akcją „Cofnij” zamiast okna confirm.
// Przycisk jest kopią stanu #btn-undo (disabled/title) — ta sama funkcja cofania (appUndo).
export const UNDO_FAB_ID = 'undo-fab';

export function bindUndoFab(doc, onUndo) {
  const d = doc || (typeof document !== 'undefined' ? document : null);
  if (!d || typeof d.getElementById !== 'function') return { sync() {}, click() { return false; } };
  const el = d.getElementById(UNDO_FAB_ID);
  if (!el) return { sync() {}, click() { return false; } };
  const run = () => { if (el.disabled) return false; if (typeof onUndo === 'function') onUndo(); return true; };
  if (typeof el.addEventListener === 'function') el.addEventListener('click', run);
  else el.onclick = run;
  return {
    el,
    sync(canUndo, label) {
      el.disabled = !canUndo;
      if (label) { el.title = label; if (typeof el.setAttribute === 'function') el.setAttribute('aria-label', label); }
    },
    click: run
  };
}

// Toast z przyciskiem „Cofnij” (akcja) — używany po usunięciu całego zestawu/mebla zamiast confirm().
// #toast jest wspólny (runtime.showToast nadpisuje textContent, więc zwykły toast sam czyści przycisk).
export function showUndoToast(doc, opts = {}) {
  const d = doc || (typeof document !== 'undefined' ? document : null);
  if (!d || typeof d.getElementById !== 'function') return false;
  const t = d.getElementById('toast');
  if (!t) return false;
  const msg = String(opts.message || '');
  const label = String(opts.undoLabel || '');
  if (opts.timeoutMs !== 0) {
    if (t._undoTimer) clearTimeout(t._undoTimer);
  }
  t.textContent = '';
  t.classList.remove('hidden');
  t.classList.add('toast-undo');
  const span = d.createElement('span');
  span.className = 'toast-msg';
  span.textContent = msg;
  if (t.appendChild) t.appendChild(span);
  let btn = null;
  if (label && typeof opts.onUndo === 'function') {
    btn = d.createElement('button');
    btn.type = 'button';
    btn.id = 'toast-undo';
    btn.className = 'toast-undo-btn';
    btn.textContent = label;
    if (typeof btn.setAttribute === 'function') btn.setAttribute('aria-label', label);
    const undo = () => { hide(); opts.onUndo(); };
    if (typeof btn.addEventListener === 'function') btn.addEventListener('click', undo);
    else btn.onclick = undo;
    if (t.appendChild) t.appendChild(btn);
  }
  const hide = () => {
    if (t._undoTimer) { clearTimeout(t._undoTimer); t._undoTimer = null; }
    t.classList.add('hidden');
    t.classList.remove('toast-undo');
  };
  const ms = opts.timeoutMs === 0 ? 0 : (Number(opts.timeoutMs) > 0 ? Number(opts.timeoutMs) : 5000);
  if (ms > 0) { if (t._undoTimer) clearTimeout(t._undoTimer); t._undoTimer = setTimeout(hide, ms); }
  return true;
}
