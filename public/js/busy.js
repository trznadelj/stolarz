// busy.js — generyczny overlay postępu (spinner + tekst + opcjonalny %).
// Pokazuje się z opóźnieniem (domyślnie 280 ms), żeby nie mrugał przy szybkich operacjach.
// showBusy(tekst, { delay, percent }) / hideBusy(); zawsze wywołuj hideBusy() w finally.
import { t } from './i18n.js';

const DEFAULT_DELAY = 280;
let el = null;
let textEl = null;
let pctEl = null;
let barEl = null;
let fillEl = null;
let timer = null;
let visible = false;
let state = { pending: false, text: '', percent: null };

function ensureEl() {
  if (el && document.body && document.body.contains(el)) return el;
  if (typeof document === 'undefined' || !document.body) return null;
  el = document.createElement('div');
  el.id = 'busy-overlay';
  el.className = 'busy-overlay hidden';
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');
  el.setAttribute('aria-busy', 'true');
  el.innerHTML =
    '<div class="busy-box" role="alertdialog" aria-modal="false">' +
      '<div class="busy-spinner" aria-hidden="true"></div>' +
      '<div class="busy-text" id="busy-text"></div>' +
      '<div class="busy-progress" id="busy-progress" aria-hidden="true"><div class="busy-progress-fill" id="busy-progress-fill"></div></div>' +
      '<div class="busy-pct" id="busy-pct"></div>' +
    '</div>';
  document.body.appendChild(el);
  textEl = el.querySelector('#busy-text');
  pctEl = el.querySelector('#busy-pct');
  barEl = el.querySelector('#busy-progress');
  fillEl = el.querySelector('#busy-progress-fill');
  return el;
}

function syncDebug() {
  if (typeof window === 'undefined') return;
  window.__busy = { visible, pending: state.pending, text: state.text, percent: state.percent };
}

function paint(text, percent) {
  state.text = text;
  state.percent = typeof percent === 'number' && Number.isFinite(percent) ? percent : null;
  if (textEl) textEl.textContent = text;
  if (pctEl) pctEl.textContent = state.percent != null ? Math.round(state.percent) + '%' : '';
  if (barEl) barEl.classList.toggle('busy-indeterminate', state.percent == null);
  if (fillEl) fillEl.style.width = state.percent != null ? Math.max(0, Math.min(100, state.percent)) + '%' : '';
  syncDebug();
}

function reveal() {
  timer = null;
  const node = ensureEl();
  if (!node || !state.pending) return;
  node.classList.remove('hidden');
  node.setAttribute('aria-busy', 'true');
  visible = true;
  syncDebug();
}

// text: gotowy tekst (np. i18n.t('...')); opts: { delay=280, percent=null }
export function showBusy(text, opts) {
  const o = opts || {};
  const msg = text == null || text === '' ? t('busy.default') : String(text);
  const node = ensureEl();
  if (!node) return;
  state.pending = true;
  paint(msg, o.percent != null ? o.percent : null);
  if (visible) return;
  if (timer == null) {
    const delay = o.delay != null ? Math.max(0, Number(o.delay) || 0) : DEFAULT_DELAY;
    if (delay <= 0) reveal();
    else timer = setTimeout(reveal, delay);
  }
}

export function hideBusy() {
  state.pending = false;
  if (timer != null) { clearTimeout(timer); timer = null; }
  visible = false;
  if (el) {
    el.classList.add('hidden');
    el.removeAttribute('aria-busy');
  }
  syncDebug();
}

export function isBusyVisible() { return visible; }

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('pagehide', () => hideBusy());
}
