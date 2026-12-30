// S470: pasek „Co dalej?” po zbudowaniu mebla z kreatora (Szybka szafka z płyt).
// Stały, wyraźny punkt wejścia w istniejące widoki Warsztatu: Lista części, Zakupy, Rozkrój, Instrukcja.
// Nie tworzy nowych widoków — klika istniejące przyciski (#btn-bom, #btn-shop, #btn-cut-menu, #btn-assembly-menu).
export const BUILD_NEXT_TARGETS = Object.freeze([
  { id: 'bn-bom', target: 'btn-bom', key: 'btn.bom' },
  { id: 'bn-shop', target: 'btn-shop', key: 'shop.btn' },
  { id: 'bn-cut', target: 'btn-cut-menu', key: 'btn.cutMenu' },
  { id: 'bn-assembly', target: 'btn-assembly-menu', key: 'btn.assemblyMenu' }
]);

export function initBuildNext(ctx) {
  const doc = (typeof document !== 'undefined' ? document : null);
  const $ = (id) => (ctx && typeof ctx.$ === 'function' ? ctx.$(id) : (doc ? doc.getElementById(id) : null));
  const bar = $('build-next');
  if (!bar || typeof bar.addEventListener !== 'function') {
    return { show() {}, hide() {}, visible: () => false };
  }
  const setBodyClass = (on) => {
    const body = (ctx && ctx.doc && ctx.doc.body) || (doc && doc.body) || (bar.ownerDocument && bar.ownerDocument.body);
    if (body && body.classList) body.classList.toggle('build-next-on', !!on);
  };
  const show = () => {
    bar.classList.remove('hidden');
    bar.setAttribute('aria-hidden', 'false');
    setBodyClass(true);
  };
  const hide = () => {
    bar.classList.add('hidden');
    bar.setAttribute('aria-hidden', 'true');
    setBodyClass(false);
  };
  bar.addEventListener('click', (e) => {
    const tgt = e && e.target;
    if (!tgt || typeof tgt.closest !== 'function') return;
    if (tgt.closest('#bn-close')) { hide(); return; }
    const btn = tgt.closest('[data-bn-target]');
    if (!btn) return;
    const id = btn.getAttribute('data-bn-target');
    const target = id ? $(id) : null;
    if (target && typeof target.click === 'function') target.click();
  });
  hide();
  return { show, hide, visible: () => !bar.classList.contains('hidden') };
}
