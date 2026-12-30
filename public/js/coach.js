// S486: „Pierwszy projekt w 4 dotknięciach” — dymki-coach po pierwszym dodaniu elementu.
// Kroki: 1 wybierz szablon → 2 ustaw wymiary → 3 otwórz Listę części → 4 zobacz listę zakupów/rozkrój.
// Dymek jest przyklejony do istniejącego elementu (bez blokowania UI), można pominąć; stan w localStorage (raz na przeglądarkę).
import * as i18n from './i18n.js';

export const COACH_STORAGE_KEY = 'stolarz_coach_v1';
export const COACH_STEPS = Object.freeze([
  { n: 1, key: 'coach.step1', anchors: ['#btn-templates', '#fab-add', '#btn-more'] },
  { n: 2, key: 'coach.step2', anchors: ['#as-width', '#p-w', '#btn-panel-right', '#btn-more'] },
  { n: 3, key: 'coach.step3', anchors: ['#bn-bom', '#btn-bom', '#btn-more'] },
  { n: 4, key: 'coach.step4', anchors: ['#bn-shop', '#bn-cut', '#btn-shop', '#btn-cut', '#btn-more'] }
]);

// S502: środowiska, w których coach NIE może się pokazać (demo z URL, Prezentacja/TV/readonly).
export function coachBlockReason(doc, win) {
  try {
    if (win && win.location && /[?&]demo=/.test(String(win.location.search || ''))) return 'demo-url';
  } catch (e) {}
  try {
    const body = doc && doc.body;
    if (body && body.classList) {
      if (body.classList.contains('mode-presentation')) return 'presentation';
      if (body.classList.contains('tv-mode')) return 'tv';
      if (body.classList.contains('readonly-mode')) return 'readonly';
    }
  } catch (e) {}
  return '';
}

export function coachSeen(storage) {
  try { return !!(storage && storage.getItem(COACH_STORAGE_KEY) === '1'); } catch (e) { return false; }
}
export function markCoachSeen(storage) {
  try { if (storage) storage.setItem(COACH_STORAGE_KEY, '1'); } catch (e) {}
}

// Pozycja dymku przy elemencie: pod elementem, a gdy brak miejsca — nad nim; zawsze w oknie z marginesem.
export function coachPosition(anchor, size, viewport, margin = 8, gap = 12) {
  const vw = viewport.width, vh = viewport.height;
  const w = Math.min(size.width, vw - 2 * margin), h = size.height;
  let left = anchor.left + anchor.width / 2 - w / 2;
  left = Math.max(margin, Math.min(vw - w - margin, left));
  let top = anchor.bottom + gap;
  if (top + h > vh - margin) top = anchor.top - gap - h;
  if (top < margin) top = Math.min(margin, Math.max(margin, vh - h - margin));
  return { left: Math.round(left), top: Math.round(top) };
}

// Pierwszy widoczny element z listy selektorów (reuse istniejących przycisków/pól — bez nowych punktów wejścia).
export function pickCoachAnchor(doc, selectors) {
  const d = doc || (typeof document !== 'undefined' ? document : null);
  if (!d || typeof d.querySelector !== 'function') return null;
  for (const sel of selectors || []) {
    let el = null;
    try { el = d.querySelector(sel); } catch (e) { el = null; }
    if (!el) continue;
    try {
      const r = typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect() : null;
      if (r && r.width > 0 && r.height > 0) return el;
    } catch (e) {}
  }
  return null;
}

// Coach: dymek #coach-bubble z licznikiem „n/4”, „Pomiń” i „Dalej”/„Gotowe”. Nie blokuje UI (brak backdrops).
export function initCoach(opts = {}) {
  const doc = opts.doc || (typeof document !== 'undefined' ? document : null);
  const win = opts.win || (typeof window !== 'undefined' ? window : null);
  const $ = typeof opts.$ === 'function' ? opts.$ : (id) => (doc && doc.getElementById ? doc.getElementById(id) : null);
  let storage = opts.storage || null;
  if (!storage && win) { try { storage = win.localStorage || null; } catch (e) { storage = null; } }
  const t = typeof opts.t === 'function' ? opts.t : (k) => i18n.t(k);
  const noop = { seen: true, open() { return false; }, next() {}, prev() {}, skip() {}, finish() {}, projectChanged() { return false; }, notifyBomOpen() {}, activeStep: () => 0, visible: () => false, el: null };
  if (!doc || !win || typeof doc.createElement !== 'function') return noop;
  if (coachSeen(storage)) return noop;

  let step = 0, el = null, finished = false, observed = false, sessionBlocked = false; // S502: zablokowany w tej sesji (przykład/demo/Prezentacja)
  let countEl = null, titleEl = null, textEl = null, nextBtn = null, skipBtn = null, prevBtn = null;

  const build = () => {
    if (el) return el;
    el = doc.createElement('div');
    el.id = 'coach-bubble';
    el.className = 'coach-bubble hidden';
    el.setAttribute('role', 'note');
    el.setAttribute('aria-live', 'polite');
    const head = doc.createElement('div'); head.className = 'cb-head';
    countEl = doc.createElement('span'); countEl.className = 'cb-count';
    skipBtn = doc.createElement('button'); skipBtn.type = 'button'; skipBtn.className = 'cb-skip'; skipBtn.id = 'cb-skip';
    if (typeof skipBtn.setAttribute === 'function') skipBtn.setAttribute('aria-label', t('coach.skip'));
    const on = (node, ev, fn) => { if (typeof node.addEventListener === 'function') node.addEventListener(ev, fn); else node['on' + ev] = fn; };
    on(skipBtn, 'click', () => skip());
    const skipWrap = skipBtn;
    if (head.appendChild) { head.appendChild(countEl); head.appendChild(skipWrap); }
    titleEl = doc.createElement('b'); titleEl.className = 'cb-title'; titleEl.id = 'cb-title';
    textEl = doc.createElement('p'); textEl.className = 'cb-text'; textEl.id = 'cb-text';
    const actions = doc.createElement('div'); actions.className = 'cb-actions';
    prevBtn = doc.createElement('button'); prevBtn.type = 'button'; prevBtn.className = 'cb-prev'; prevBtn.id = 'cb-prev';
    on(prevBtn, 'click', () => prev());
    nextBtn = doc.createElement('button'); nextBtn.type = 'button'; nextBtn.className = 'cb-next'; nextBtn.id = 'cb-next';
    on(nextBtn, 'click', () => next());
    if (actions.appendChild) { actions.appendChild(prevBtn); actions.appendChild(nextBtn); }
    if (el.appendChild) { el.appendChild(head); el.appendChild(titleEl); el.appendChild(textEl); el.appendChild(actions); }
    const body = doc.body || null;
    if (body && body.appendChild) body.appendChild(el);
    return el;
  };

  const position = () => {
    if (!el || !step) return;
    const def = COACH_STEPS[step - 1];
    const anchorEl = pickCoachAnchor(doc, def ? def.anchors : []);
    const w = el.offsetWidth || 300, h = el.offsetHeight || 140;
    const vp = { width: win.innerWidth || 1024, height: win.innerHeight || 768 };
    let pos;
    if (anchorEl) {
      const r = anchorEl.getBoundingClientRect();
      pos = coachPosition({ left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }, { width: w, height: h }, vp);
    } else {
      pos = { left: Math.round((vp.width - w) / 2), top: Math.round(vp.height - h - 16) };
      if (pos.left < 8) pos.left = 8;
      if (pos.top < 8) pos.top = 8;
    }
    if (el.style) { el.style.left = pos.left + 'px'; el.style.top = pos.top + 'px'; }
  };

  const hide = () => { if (el) { el.classList.add('hidden'); } step = 0; };

  const open = (n) => {
    if (finished || coachSeen(storage)) return false;
    if (sessionBlocked || coachBlockReason(doc, win)) return false; // S502: bez coacha w demo/Prezentacji
    const num = Math.max(1, Math.min(COACH_STEPS.length, Number(n) || 1));
    const def = COACH_STEPS[num - 1];
    build();
    step = num;
    const total = COACH_STEPS.length;
    countEl.textContent = t('coach.counter').replace('{n}', String(num)).replace('{total}', String(total));
    titleEl.textContent = t(def.key + '.title');
    textEl.textContent = t(def.key + '.text');
    nextBtn.textContent = num >= total ? t('coach.done') : t('coach.next');
    skipBtn.textContent = t('coach.skip');
    prevBtn.textContent = t('coach.prev');
    if (prevBtn.style) prevBtn.style.display = num > 1 ? '' : 'none';
    el.classList.remove('hidden');
    el.setAttribute('aria-hidden', 'false');
    position();
    if (!observed && doc.getElementById) {
      observed = true;
      const bom = doc.getElementById('overlay-bom');
      if (bom && typeof MutationObserver === 'function' && bom.classList) {
        try {
          new MutationObserver(() => { if (step === 3 && !bom.classList.contains('hidden')) open(4); }).observe(bom, { attributes: true, attributeFilter: ['class'] });
        } catch (e) {}
      }
      if (typeof win.addEventListener === 'function') {
        win.addEventListener('resize', () => { if (step) position(); });
        win.addEventListener('scroll', () => { if (step) position(); }, true);
      }
    }
    return true;
  };
  const finish = () => { finished = true; markCoachSeen(storage); hide(); };
  const skip = () => { finish(); };
  const next = () => {
    if (!step) return;
    if (step >= COACH_STEPS.length) { finish(); return; }
    open(step + 1);
  };
  const prev = () => { if (step > 1) open(step - 1); };

  // Po pierwszym dodaniu elementu (szablon, kreator, pierwsza płyta) → krok 2/4 (krok 1 „wybierz szablon” jest już zrobiony).
  const projectChanged = (count) => {
    if (finished || coachSeen(storage)) return false;
    const blocked = coachBlockReason(doc, win);
    if (sessionBlocked || blocked) { if ((Number(count) || 0) > 0) sessionBlocked = true; return false; } // S502: przykład/demo/Prezentacja — coach milczy
    const introOv = doc.getElementById ? doc.getElementById('overlay-intro') : null;
    if (introOv && introOv.classList && !introOv.classList.contains('hidden')) return false; // S486: nie zasłaniaj ekranu powitania
    const n = Number(count) || 0;
    if (n > 0 && step === 0) return open(2);
    return false;
  };
  const notifyBomOpen = () => { if (step === 3) open(4); };

  // S502: zmiana trybu (z applyWorkMode) — w Prezentacji/TV/readonly coach znika; gdy projekt ma już elementy (przykład), milczy do końca sesji.
  const onModeChange = (mode, count) => {
    const n = Number(count) || 0;
    if (mode === 'presentation' || coachBlockReason(doc, win)) {
      if (n > 0) sessionBlocked = true;
      if (step) hide();
      return true;
    }
    return false;
  };

  return {
    el: () => el,
    open, next, prev, skip, finish, projectChanged, notifyBomOpen, onModeChange, position,
    blocked: () => sessionBlocked || !!coachBlockReason(doc, win),
    activeStep: () => step,
    visible: () => !!(el && !el.classList.contains('hidden'))
  };
}
