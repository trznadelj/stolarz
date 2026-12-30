// S728: podmenu X-ray w menu Trybu renderowania — chevron (#xray-more) otwiera wybór łączników (#render-xray-sub).
// Filtr (#xray-conn-filter) i handler onchange bez zmian (app-runtime.js).
export function initRenderXraySub(doc) {
  const d = doc || (typeof document !== 'undefined' ? document : null);
  if (!d || typeof d.getElementById !== 'function') return null;
  const more = d.getElementById('xray-more');
  const sub = d.getElementById('render-xray-sub');
  if (!more || !sub) return null;
  const isOpen = () => !sub.classList.contains('hidden');
  const setOpen = (open) => {
    sub.classList.toggle('hidden', !open);
    more.setAttribute('aria-expanded', open ? 'true' : 'false');
  };
  more.onclick = (e) => {
    if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
    setOpen(!isOpen());
  };
  const renderBtn = d.getElementById('render-btn');
  if (renderBtn && typeof renderBtn.addEventListener === 'function') renderBtn.addEventListener('click', () => setOpen(false));
  return { isOpen, setOpen };
}
