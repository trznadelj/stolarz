// S473: num-sheet.js — wspólny bottom-sheet do wpisywania liczb (minus / duże pole / plus / chipy, 44+ px).
// Wzorzec z mobilnego bottom-sheetu kuchni (kd-sheet: duże −/pole mm/+, chipy kroku 50/100, akcent).
// Używany w panelu właściwości szafki i mebla (szerokość/wysokość/głębokość/grubość) na telefonie.
// Poza telefonem (lub gdy sheet jest niedostępny) zostaje dotychczasowe pole input type=number — fallback.
import * as i18n from './i18n.js';

export const NUM_SHEET_FIELDS = Object.freeze(['p-w', 'p-h', 'p-t', 'p-th', 'p-ft', 'as-width', 'as-height', 'as-depth', 'as-thickness', 'pencil-w', 'pencil-h', 'pencil-th', 'move-dist', 'cl-w', 'cl-h', 'cl-d', 'cl-plinth']); // S581: dystans przesunięcia; S597: szafa wnękowatrzałką // S577: pola W×H i grubości w HUD Ołówka
export const NUM_SHEET_CHIPS = Object.freeze({
  'p-w': [300, 400, 600, 800, 900],
  'p-h': [300, 600, 720, 900, 2100],
  'p-t': [300, 400, 500, 560],
  'p-th': [12, 15, 18, 20, 25],
  'p-ft': [16, 18, 19, 20],
  'as-width': [400, 600, 800, 1000, 1200],
  'as-height': [720, 900, 1200, 1800, 2100],
  'as-depth': [300, 400, 500, 600],
  'as-thickness': [12, 15, 18, 20, 25],
  'pencil-w': [300, 400, 600, 800, 1000],
  'pencil-h': [300, 400, 600, 720, 900, 1200],
  'pencil-th': [12, 15, 18, 20, 25],
  'move-dist': [-100, -10, 10, 100],
  'cl-w': [800, 1200, 1800, 2400, 3000],
  'cl-h': [2000, 2200, 2400, 2600, 2800],
  'cl-d': [400, 500, 550, 600, 650],
  'cl-plinth': [0, 50, 80, 100, 120]
});
export const NUM_SHEET_DEFAULT_STEP = 10;

function numOrNaN(v) {
  if (v === '' || v === null || v === undefined) return NaN;
  return Number(v);
}

// Normalizacja wartości: krok (np. 10 mm), zakres [min, max]; NaN → min (albo 0).
export function clampStep(value, min, max, step) {
  let v = Number(value);
  const st = Number(step) > 0 ? Number(step) : 1;
  const lo = numOrNaN(min), hi = numOrNaN(max);
  if (!Number.isFinite(v)) v = Number.isFinite(lo) ? lo : 0;
  v = Math.round(v / st) * st;
  if (Number.isFinite(lo)) v = Math.max(lo, v);
  if (Number.isFinite(hi)) v = Math.min(hi, v);
  return Math.round(v * 100) / 100;
}

// Jeden klik −/＋: wartość ± krok, dociągnięta do zakresu.
export function stepValue(value, dir, step, min, max) {
  const st = Number(step) > 0 ? Number(step) : 1;
  return clampStep(Number(value) + (Number(dir) < 0 ? -st : st), min, max, st);
}

// Chipy szybkich wartości dla pola (tylko te w dozwolonym zakresie min..max).
export function chipsForField(id, min, max) {
  const base = NUM_SHEET_CHIPS[id] || [];
  const lo = numOrNaN(min), hi = numOrNaN(max);
  return base.filter((v) => (!Number.isFinite(lo) || v >= lo) && (!Number.isFinite(hi) || v <= hi));
}

// Czy pole (input) obsługuje num-sheet? (id z listy wymiarów szafki/mebla)
export function numFieldTarget(target) {
  return !!(target && target.id && NUM_SHEET_FIELDS.indexOf(target.id) >= 0);
}

// Sheet tylko na telefonie (ten sam próg co arkusz właściwości #left/#right — 820 px).
export function isNumSheetEnabled(win) {
  try {
    if (!win || typeof win.matchMedia !== 'function') return false;
    return win.matchMedia('(max-width: 820px)').matches === true;
  } catch (e) { return false; }
}

function attrNum(el, name) {
  try {
    const v = el && typeof el.getAttribute === 'function' ? el.getAttribute(name) : null;
    if (v !== null && v !== undefined && v !== '') return Number(v);
  } catch (e) {}
  try { if (el && el[name] !== undefined && el[name] !== null && el[name] !== '') return Number(el[name]); } catch (e) {}
  return NaN;
}

function fieldLabel(target) {
  try {
    const box = target.closest ? target.closest('.props-field') : null;
    const lab = box && box.querySelector ? box.querySelector('label') : null;
    if (lab && lab.textContent) return String(lab.textContent).trim();
  } catch (e) {}
  try { return String((target.getAttribute && target.getAttribute('aria-label')) || target.id || ''); } catch (e) { return ''; }
}

function dispatchValue(target, value) {
  const v = String(value);
  target.value = v;
  let Ev = null;
  try { Ev = typeof Event === 'function' ? Event : null; } catch (e) { Ev = null; }
  let fired = false;
  if (Ev && typeof target.dispatchEvent === 'function') {
    try {
      target.dispatchEvent(new Ev('input', { bubbles: true }));
      target.dispatchEvent(new Ev('change', { bubbles: true }));
      fired = true;
    } catch (e) { fired = false; }
  }
  if (!fired) {
    // Fallback dla środowisk bez Event/dispatchEvent (stuby w testach): wołamy handlery bezpośrednio.
    try { if (typeof target.oninput === 'function') target.oninput({ target }); } catch (e) {}
    try { if (typeof target.onchange === 'function') target.onchange({ target }); } catch (e) {}
  }
}

// Tworzy (leniwie) bottom-sheet i zwraca kontroler: { open(target), close(), isOpen(), el }.
export function createNumSheet(opts = {}) {
  const doc = opts.doc || (typeof document !== 'undefined' ? document : null);
  const win = opts.win || (typeof window !== 'undefined' ? window : null);
  const t = typeof opts.t === 'function' ? opts.t : (k) => i18n.t(k);
  if (!doc || typeof doc.createElement !== 'function') return null;
  let current = null;
  let step = NUM_SHEET_DEFAULT_STEP, min = NaN, max = NaN;

  const mk = (tag, cls) => { const n = doc.createElement(tag); if (cls) n.className = cls; return n; };
  const overlay = mk('div', 'num-sheet hidden');
  overlay.id = 'num-sheet';
  overlay.setAttribute('aria-hidden', 'true');
  const backdrop = mk('div', 'ns-backdrop');
  const panel = mk('div', 'ns-panel');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-labelledby', 'ns-title');
  const head = mk('div', 'ns-head');
  const title = mk('b', 'ns-title'); title.id = 'ns-title';
  const closeBtn = mk('button', 'ns-close'); closeBtn.type = 'button'; closeBtn.textContent = '✕'; closeBtn.setAttribute('aria-label', t('ns.close'));
  if (head.appendChild) { head.appendChild(title); head.appendChild(closeBtn); }
  const chipsWrap = mk('div', 'ns-chips'); chipsWrap.setAttribute('role', 'group'); chipsWrap.setAttribute('aria-label', t('ns.quick'));
  const row = mk('div', 'ns-row');
  const minus = mk('button', 'ns-step ns-minus'); minus.type = 'button'; minus.textContent = '−'; minus.setAttribute('aria-label', t('ns.minus'));
  const valBox = mk('label', 'ns-val');
  const input = mk('input', 'ns-input'); input.id = 'ns-input'; input.type = 'number'; input.setAttribute('inputmode', 'decimal'); input.setAttribute('enterkeyhint', 'done');
  const unit = mk('span', 'ns-unit'); unit.textContent = t('ns.unit');
  if (valBox.appendChild) { valBox.appendChild(input); valBox.appendChild(unit); }
  const plus = mk('button', 'ns-step ns-plus'); plus.type = 'button'; plus.textContent = '+'; plus.setAttribute('aria-label', t('ns.plus'));
  if (row.appendChild) { row.appendChild(minus); row.appendChild(valBox); row.appendChild(plus); }
  const actions = mk('div', 'ns-actions');
  const okBtn = mk('button', 'ns-ok primary'); okBtn.type = 'button'; okBtn.textContent = t('ns.ok');
  const cancelBtn = mk('button', 'ns-cancel'); cancelBtn.type = 'button'; cancelBtn.textContent = t('ns.cancel');
  if (actions.appendChild) { actions.appendChild(okBtn); actions.appendChild(cancelBtn); }
  if (panel.appendChild) { panel.appendChild(head); panel.appendChild(chipsWrap); panel.appendChild(row); panel.appendChild(actions); }
  if (overlay.appendChild) { overlay.appendChild(backdrop); overlay.appendChild(panel); }
  const body = doc.body || (typeof doc.getElementById === 'function' ? doc.body : null);
  if (body && body.appendChild) body.appendChild(overlay);

  const setVal = (v) => { input.value = String(v); };
  const readVal = () => Number(input.value);

  const close = () => {
    overlay.classList.add('hidden');
    overlay.setAttribute('aria-hidden', 'true');
    current = null;
    try { if (body && body.classList) body.classList.remove('num-sheet-open'); } catch (e) {}
  };
  const apply = () => {
    const target = current;
    const v = clampStep(readVal(), min, max, step);
    close();
    if (target) dispatchValue(target, v);
    return v;
  };
  const open = (target) => {
    if (!target) return false;
    current = target;
    min = attrNum(target, 'min'); max = attrNum(target, 'max');
    const st = attrNum(target, 'step');
    step = Number.isFinite(st) && st > 0 ? st : NUM_SHEET_DEFAULT_STEP;
    const raw = Number(target.value);
    title.textContent = fieldLabel(target);
    // chipy
    try { chipsWrap.textContent = ''; } catch (e) {}
    const chipVals = chipsForField(target.id, min, max);
    chipVals.forEach((v) => {
      const b = mk('button', 'ns-chip'); b.type = 'button'; b.textContent = String(v);
      b.setAttribute('aria-label', String(v) + ' ' + t('ns.unit'));
      b.onclick = () => setVal(v);
      if (chipsWrap.appendChild) chipsWrap.appendChild(b);
    });
    if (chipsWrap.style) chipsWrap.style.display = chipVals.length ? '' : 'none';
    input.setAttribute('min', Number.isFinite(min) ? String(min) : '');
    input.setAttribute('max', Number.isFinite(max) ? String(max) : '');
    input.setAttribute('step', String(step));
    input.setAttribute('aria-label', title.textContent || '');
    setVal(Number.isFinite(raw) ? raw : '');
    overlay.classList.remove('hidden');
    overlay.setAttribute('aria-hidden', 'false');
    try { if (body && body.classList) body.classList.add('num-sheet-open'); } catch (e) {}
    try { if (input.focus) input.focus(); if (input.select) input.select(); } catch (e) {}
    return true;
  };

  minus.onclick = () => setVal(stepValue(readVal(), -1, step, min, max));
  plus.onclick = () => setVal(stepValue(readVal(), +1, step, min, max));
  okBtn.onclick = apply;
  cancelBtn.onclick = close;
  closeBtn.onclick = close;
  backdrop.onclick = close;
  try { overlay.onkeydown = (ev) => { if (ev && ev.key === 'Escape') { if (ev.preventDefault) ev.preventDefault(); close(); } }; } catch (e) {}
  try { if (doc.addEventListener) doc.addEventListener('keydown', (ev) => { if (ev && ev.key === 'Escape' && current) close(); }); } catch (e) {}

  return {
    el: overlay, input, minus, plus, chips: chipsWrap, okBtn, cancelBtn, closeBtn, backdrop, title,
    open, close, apply,
    isOpen: () => !!(current && overlay.classList && !overlay.classList.contains('hidden'))
  };
}

// Delegacja w kontenerze panelu właściwości (#props): focus na polu wymiaru na telefonie → bottom-sheet.
// Poza telefonem lub przy błędzie nic nie robi → zwykłe pole pozostaje fallbackiem.
export function bindNumSheetFields(root, opts = {}) {
  const doc = opts.doc || (typeof document !== 'undefined' ? document : null);
  const win = opts.win || (typeof window !== 'undefined' ? window : null);
  if (!root || !doc || !win || typeof root.addEventListener !== 'function') return { enabled: false, open: () => false, close: () => {} };
  if (root.__numSheetBound) return root.__numSheetBound;
  let sheet = null;
  const ensure = () => { if (!sheet) sheet = createNumSheet({ doc, win, t: opts.t }); return sheet; };
  const openFor = (target) => {
    if (!numFieldTarget(target) || !isNumSheetEnabled(win)) return false;
    try {
      const s = ensure();
      if (s && s.open(target)) {
        try { if (typeof target.blur === 'function') target.blur(); } catch (e) {}
        return true;
      }
    } catch (e) { /* fallback: zostaje zwykłe pole */ }
    return false;
  };
  root.addEventListener('focusin', (ev) => { openFor(ev && ev.target); });
  const ctrl = { enabled: true, open: openFor, close: () => { if (sheet) sheet.close(); }, sheet: () => sheet };
  try { root.__numSheetBound = ctrl; } catch (e) {}
  return ctrl;
}
