// S454: podgląd demo na hover w oknie „Przykłady” (overlay-rooms).
// Najechanie myszką na kafelek (po ~350 ms) pokazuje duże okno z renderem i opisem;
// tylko gdy urządzenie ma myszkę (hover: hover + pointer: fine) — na dotyku nic nie robi.
import { exampleRenderPhoto } from './example-renders.js';

export const HOVER_DELAY_MS = 350;
export const PREVIEW_WIDTH = 400;
export const PREVIEW_GAP = 12;
export const PREVIEW_MARGIN = 8;
export const PREVIEW_IMG_RATIO = 900 / 625; // ikony pokoi: 900×625 (16:10)

// Slugi przykładów z opisami w i18n (pv.<slug>.desc) — kolejność jak w oknie Przykładów.
export const PV_SLUGS = Object.freeze([
  'nowe', 'salon', 'sypialnia', 'biuro', 'przedpokoj', 'lazienka', 'garaz', 'poddasze', 'poddasze-szafa',
  'kuchnia', 'pralnia', 'nastolatek', 'salon2', 'salon-boho', 'sypialnia-hotelowa', 'kuchnia-z-wyspa',
  'niemowlak', 'pieciolatek', 'lazienka-z-wanna',
  'parter', 'mieszkanie', 'kuchnia-szawlowa', 'kuchnia-wow',
  'kuchnia-ref-01', 'kuchnia-ref-02', 'kuchnia-ref-03', 'kuchnia-ref-04', 'kuchnia-ref-05',
  'kuchnia-ref-06', 'kuchnia-ref-07', 'kuchnia-ref-08', 'kuchnia-ref-09', 'kuchnia-ref-10'
]);

// Wymiary kart specjalnych, których podpis na kaflu nie jest wyrażony w metrach (Parter ma „szkic z rzutu”).
export const PV_EXTRA_SUB = Object.freeze({
  parter: '11,5 × 9,0 m',
  mieszkanie: '7,8 × 5,8 m'
});

// Najlepszy dostępny obraz przykładu: render offline 1600×900 jeśli jest, inaczej ikona 900×625.
export function previewImageFor(slug) {
  const s = String(slug || '');
  if (!s) return '';
  const photo = exampleRenderPhoto(s);
  return photo || ('icons/rooms/' + s + '.png');
}

// Podpis z wymiarami: nadpisanie dla kart specjalnych, w innym wypadku tekst z kafla (.tpl-sub).
export function previewSubFor(slug, cardSub) {
  if (PV_EXTRA_SUB[slug]) return PV_EXTRA_SUB[slug];
  return String(cardSub || '').trim();
}

// Opis z i18n (pv.<slug>.desc); brak klucza → pusty string (popup bez opisu).
export function previewDescFor(slug, tFn) {
  if (!slug || typeof tFn !== 'function') return '';
  const k = 'pv.' + slug + '.desc';
  const v = tFn(k);
  return v && v !== k ? String(v) : '';
}

// Pozycja popupu obok kafla: najpierw po prawej, potem po lewej, na końcu pod/na kaflu —
// zawsze w oknie z marginesem (popup nigdy nie wychodzi za ekran).
export function computePreviewPosition(anchor, size, viewport, gap = PREVIEW_GAP, margin = PREVIEW_MARGIN) {
  const vw = viewport.width, vh = viewport.height;
  const w = Math.min(size.width, vw - 2 * margin), h = Math.min(size.height, vh - 2 * margin);
  let left = anchor.right + gap;
  if (left + w > vw - margin) left = anchor.left - gap - w;
  if (left < margin) left = Math.max(margin, Math.min(vw - w - margin, anchor.left + (anchor.width - w) / 2));
  if (left + w > vw - margin) left = Math.max(margin, vw - w - margin);
  let top = anchor.top + (anchor.height - h) / 2;
  if (top + h > vh - margin) top = vh - h - margin;
  if (top < margin) top = margin;
  return { left: Math.round(left), top: Math.round(top) };
}

// Hover tylko z myszką: matchMedia('(hover: hover)') — na dotyku (hover: none) podgląd się nie pokazuje.
export function isHoverCapable(win) {
  try {
    if (!win || typeof win.matchMedia !== 'function') return false;
    return win.matchMedia('(hover: hover)').matches === true;
  } catch (e) { return false; }
}

// Delegacja na siatce #rooms-grid: mouseover/mousemove → timer 350 ms → popup przy kaflu.
// Popup ma pointer-events: none (CSS), więc klik trafia w kafelek; znika po zjechaniu, kliku, scrollu i Esc.
export function bindRoomsHoverPreview(ctx) {
  const doc = (typeof document !== 'undefined' ? document : null);
  const win = (typeof window !== 'undefined' ? window : null);
  const grid = ctx && typeof ctx.$ === 'function' ? ctx.$('rooms-grid') : (doc && doc.getElementById('rooms-grid'));
  if (!doc || !win || !grid || typeof grid.addEventListener !== 'function') return null;
  const t = (k) => (ctx && ctx.i18n && typeof ctx.i18n.t === 'function' ? ctx.i18n.t(k) : k);
  let el = null, timer = 0, current = null, shown = false;

  const ensureEl = () => {
    if (el && el.parentNode) return el;
    el = doc.createElement('div');
    el.id = 'demo-preview';
    el.className = 'pv-pop';
    el.setAttribute('role', 'tooltip');
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<div class="pv-imgwrap"><img class="pv-img" alt=""></div>' +
      '<div class="pv-body"><div class="pv-head"><b class="pv-title"></b><span class="pv-sub"></span></div><p class="pv-desc"></p></div>';
    if (doc.body) doc.body.appendChild(el);
    return el;
  };
  const hide = () => {
    if (timer) { clearTimeout(timer); timer = 0; }
    current = null;
    if (el) { el.classList.remove('show'); el.setAttribute('aria-hidden', 'true'); }
    shown = false;
  };
  const show = (card) => {
    const slug = card.getAttribute('data-pv-slug');
    if (!slug) return;
    const titleEl = card.querySelector('b');
    const subEl = card.querySelector('.tpl-sub');
    const name = titleEl ? titleEl.textContent.trim() : '';
    const pop = ensureEl();
    pop.querySelector('.pv-title').textContent = name;
    pop.querySelector('.pv-sub').textContent = previewSubFor(slug, subEl ? subEl.textContent : '');
    pop.querySelector('.pv-desc').textContent = previewDescFor(slug, t);
    const img = pop.querySelector('.pv-img');
    const src = previewImageFor(slug);
    if (img.getAttribute('src') !== src) { img.src = src; img.alt = name; }
    pop.classList.add('show');
    const r = card.getBoundingClientRect();
    const size = { width: pop.offsetWidth || PREVIEW_WIDTH, height: pop.offsetHeight || 360 };
    const pos = computePreviewPosition({ left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }, size, { width: win.innerWidth, height: win.innerHeight });
    pop.style.left = pos.left + 'px';
    pop.style.top = pos.top + 'px';
    pop.setAttribute('aria-hidden', 'false');
    shown = true;
  };
  const cardFrom = (ev) => {
    const tgt = ev && ev.target;
    if (!tgt || typeof tgt.closest !== 'function') return null;
    const c = tgt.closest('button.room-card[data-pv-slug]');
    return c && grid.contains(c) ? c : null;
  };
  const schedule = (card) => {
    if (current === card && (timer || shown)) return;
    if (timer) clearTimeout(timer);
    if (shown) { if (el) el.classList.remove('show'); shown = false; }
    current = card;
    timer = setTimeout(() => { timer = 0; if (current === card) show(card); }, HOVER_DELAY_MS);
  };

  grid.addEventListener('mouseover', (ev) => { if (!isHoverCapable(win)) return; const c = cardFrom(ev); if (c) schedule(c); });
  grid.addEventListener('mousemove', (ev) => {
    if (!isHoverCapable(win)) return;
    const c = cardFrom(ev);
    if (!c) { if (current) hide(); return; }
    if (c !== current) schedule(c);
  });
  grid.addEventListener('mouseout', (ev) => {
    const c = cardFrom(ev);
    if (!c) return;
    const to = ev.relatedTarget;
    if (to && c.contains(to)) return;
    hide();
  });
  grid.addEventListener('mouseleave', hide);
  grid.addEventListener('mousedown', hide, true);
  grid.addEventListener('click', hide, true);
  grid.addEventListener('scroll', hide, true);
  doc.addEventListener('keydown', (ev) => { if (ev && ev.key === 'Escape') hide(); });
  win.addEventListener('scroll', hide, true);
  win.addEventListener('resize', hide);
  const ov = doc.getElementById('overlay-rooms');
  if (ov && typeof MutationObserver === 'function') {
    try { new MutationObserver(() => { if (ov.classList.contains('hidden')) hide(); }).observe(ov, { attributes: true, attributeFilter: ['class'] }); } catch (e) {}
  }
  return { hide };
}
