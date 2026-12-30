// S573: toast po pobraniu paczki ZIP — „Paczka ZIP pobrana: N plików” nad oknem (inline !important, 4 s).
// Retest T1: #toast chował się pod overlayem / znikał, zanim paczka zdążyła się zbudować.
export function showPkgToast(doc, msg, ms) {
  const d = doc || (typeof document !== 'undefined' ? document : null);
  if (!d || typeof d.getElementById !== 'function') return false;
  const tEl = d.getElementById('toast');
  if (!tEl) return false;
  try { tEl.textContent = msg; } catch (e) {}
  try { tEl.classList.remove('hidden'); } catch (e) {}
  try { tEl.style.setProperty('display', 'block', 'important'); tEl.style.setProperty('z-index', '4000', 'important'); } catch (e) {}
  try { if (d.body && d.body.classList) d.body.classList.add('pkg-toast'); } catch (e) {}
  clearTimeout(showPkgToast._t);
  showPkgToast._t = setTimeout(() => {
    try {
      if (d.body && d.body.classList) d.body.classList.remove('pkg-toast');
      tEl.style.removeProperty('display'); tEl.style.removeProperty('z-index');
      tEl.classList.add('hidden');
    } catch (e) {}
  }, Number(ms) > 0 ? Number(ms) : 4000);
  return true;
}
