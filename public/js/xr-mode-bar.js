// S246: segmenty VR/AR w pasku trybow (za Prezentacja) — widoczne tylko na kompatybilnych urzadzeniach.
// Sprawdza navigator.xr.isSessionSupported('immersive-vr' / 'immersive-ar') asynchronicznie.
// S272: to jedyne wejscie do VR/AR (pozycje w menu Pomoc usuniete). Klikniecie wola onEnter(kind).

// S272: Montuj w AR = tryb Pokoj (furniture) z zaznaczonym meblem -> AR startuje montaz krok po kroku.
// Bez zaznaczenia (albo w innym trybie) AR startuje widok pokoju 1:1.
export function arEntryMode(opts) {
  const o = opts || {};
  return (o.workMode === 'furniture' && !!o.selectedId) ? 'assembly' : 'room';
}

// S272: podpowiedz (aria-label / title) segmentu AR zaleznie od tego, co zrobi klikniecie.
export function arLabelKeys(assembly) {
  return assembly ? { label: 'ar.menuAssembly', title: 'ar.assembly.enterTitle' } : { label: 'ar.enter', title: 'ar.enterTitle' };
}

export async function xrSupported(nav, type) {
  try {
    if (!nav || !nav.xr || typeof nav.xr.isSessionSupported !== 'function') return false;
    return !!(await nav.xr.isSessionSupported(type));
  } catch (e) { return false; }
}

// S246b: wiele telefonow z Androidem raportuje immersive-vr=true (Cardboard), choc VR nie ma tam sensu.
// VR pokazujemy tylko, gdy UA wyglada na gogle VR (Oculus/Quest/Pico/Meta Quest/inne VR); AR zostaje dla telefonow.
export function looksLikeVrDevice(nav) {
  const ua = nav && typeof nav.userAgent === 'string' ? nav.userAgent : '';
  if (!ua) return false;
  return /OculusBrowser|Quest|Pico|VR/i.test(ua);
}

export async function detectXrSupport(nav, secure) {
  if (secure === false) return { vr: false, ar: false };
  const [vrSupported, ar] = await Promise.all([
    xrSupported(nav, 'immersive-vr'),
    xrSupported(nav, 'immersive-ar')
  ]);
  // VR tylko na goglach (zwykly telefon z Cardboard nie dostaje segmentu VR).
  const vr = vrSupported && looksLikeVrDevice(nav);
  return { vr, ar };
}

function kindOf(btn) {
  if (!btn) return '';
  if (btn.dataset && btn.dataset.xr) return btn.dataset.xr;
  return btn.getAttribute ? (btn.getAttribute('data-xr') || '') : '';
}

export function applyXrSupport(root, support) {
  const doc = root || (typeof document !== 'undefined' ? document : null);
  if (!doc || !doc.querySelectorAll) return;
  const list = doc.querySelectorAll('.mode-xr-btn');
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    const kind = kindOf(b);
    const ok = kind === 'vr' ? !!(support && support.vr) : kind === 'ar' ? !!(support && support.ar) : false;
    if (b.classList) b.classList.toggle('xr-supported', ok);
    if (b.setAttribute) {
      b.setAttribute('aria-hidden', ok ? 'false' : 'true');
      b.setAttribute('tabindex', ok ? '0' : '-1');
    }
  }
}

export function bindXrModeButtons(root, onEnter) {
  const doc = root || (typeof document !== 'undefined' ? document : null);
  if (!doc || !doc.querySelectorAll) return;
  const list = doc.querySelectorAll('.mode-xr-btn');
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    b.onclick = (e) => {
      if (e && e.preventDefault) e.preventDefault();
      if (onEnter) onEnter(kindOf(b), b);
    };
  }
}

export async function initXrModeBar(options) {
  const opts = options || {};
  const doc = opts.document || (typeof document !== 'undefined' ? document : null);
  const nav = opts.navigator || (typeof navigator !== 'undefined' ? navigator : null);
  const secure = opts.secure === false ? false : true;
  bindXrModeButtons(doc, opts.onEnter);
  const support = await detectXrSupport(nav, secure);
  applyXrSupport(doc, support);
  return support;
}
