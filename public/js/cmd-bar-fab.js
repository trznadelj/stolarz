// S700: gdy otwarta jest linia komend (#cmd-bar), FAB "+ Dodaj" przesuwa się w górę (klasa cmd-open na body).
export function initCmdBarFab(doc, win) {
  const d = doc || (typeof document !== 'undefined' ? document : null);
  if (!d || !d.body) return null;
  const bar = d.getElementById ? d.getElementById('cmd-bar') : null;
  if (!bar || !bar.classList) return null;
  const body = d.body;
  const MO = (win && win.MutationObserver) || (typeof MutationObserver !== 'undefined' ? MutationObserver : null);
  const isVisible = () => {
    if (bar.classList.contains('hidden')) return false;
    if (bar.style && bar.style.display === 'none') return false;
    return true;
  };
  const sync = () => {
    const on = isVisible();
    if (body.classList) body.classList.toggle('cmd-open', on);
    return on;
  };
  sync();
  let obs = null;
  if (MO) {
    try {
      obs = new MO(() => { sync(); });
      obs.observe(bar, { attributes: true, attributeFilter: ['class', 'style'] });
    } catch (e) { obs = null; }
  }
  return { sync, disconnect() { try { if (obs) obs.disconnect(); } catch (e) {} } };
}

if (typeof document !== 'undefined') {
  const boot = () => { try { initCmdBarFab(); } catch (e) {} };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
}
