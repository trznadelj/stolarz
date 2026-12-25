// „Zamów wycenę” (concierge) — walidacja formularza, wykrywanie backendu (/api/health)
// i wysyłka zlecenia do POST /api/orders. Czyste funkcje + podpięcie UI.
// Testy: scripts/tests/order-form.test.mjs. Backend: prywatne repo stolarz-server.
import * as i18n from './i18n.js';

export const HEALTH_TIMEOUT_MS = 2000;
export const MAX_NOTES = 2000;
export const ORDER_SOURCE = 'stolarz-web';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^[+0-9()\-.\s]+$/;

export function textOf(v) {
  return typeof v === 'string' ? v.trim() : (typeof v === 'number' && isFinite(v) ? String(v) : '');
}

export function isValidPhone(v) {
  const s = textOf(v);
  if (!s || s.length > 40) return false;
  if (!PHONE_RE.test(s)) return false;
  const digits = s.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

export function isValidEmail(v) {
  const s = textOf(v);
  return s.length > 0 && s.length <= 200 && EMAIL_RE.test(s);
}

// Zwraca { ok, errors } — errors mapuje pole na klucz i18n.
export function validateOrderForm(values) {
  const v = values || {};
  const errors = {};
  if (!textOf(v.name)) errors.name = 'order.err.name';
  const phone = textOf(v.phone);
  const email = textOf(v.email);
  if (!phone && !email) errors.contact = 'order.err.contact';
  else {
    if (phone && !isValidPhone(phone)) errors.phone = 'order.err.phone';
    if (email && !isValidEmail(email)) errors.email = 'order.err.email';
  }
  if (!textOf(v.city)) errors.city = 'order.err.city';
  if (v.consent !== true) errors.consent = 'order.err.consent';
  return { ok: Object.keys(errors).length === 0, errors };
}

export function buildOrderPayload(values, opts) {
  const v = values || {};
  const o = opts || {};
  const contact = {
    name: textOf(v.name),
    phone: textOf(v.phone),
    email: textOf(v.email),
    city: textOf(v.city)
  };
  const deadline = textOf(v.deadline);
  const budget = textOf(v.budget);
  const notes = textOf(v.notes);
  if (deadline) contact.deadline = deadline;
  if (budget) contact.budget = budget;
  if (notes) contact.notes = notes.slice(0, MAX_NOTES);
  return {
    project: o.project && typeof o.project === 'object' ? o.project : {},
    contact,
    consent: true,
    lang: o.lang === 'en' ? 'en' : 'pl',
    source: o.source || ORDER_SOURCE
  };
}

// Backend jest dostępny tylko gdy /api/health odpowie 200 z JSON-em { ok: true, service: 'stolarz-orders' }.
// Na Cloudflare (SPA fallback) przychodzi index.html z 200 i niepoprawnym JSON-em → false.
export async function isBackendAvailable(fetchImpl, opts) {
  const o = opts || {};
  const f = fetchImpl || (typeof fetch === 'function' ? fetch : null);
  if (typeof f !== 'function') return false;
  const timeoutMs = o.timeoutMs != null ? o.timeoutMs : HEALTH_TIMEOUT_MS;
  const AC = o.AbortController || (typeof AbortController !== 'undefined' ? AbortController : null);
  const ctrl = AC ? new AC() : null;
  let timer = null;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => {
      if (ctrl) { try { ctrl.abort(); } catch (e) {} }
      resolve(false);
    }, timeoutMs);
  });
  const check = (async () => {
    try {
      const headers = { Accept: 'application/json' };
      const init = { method: 'GET', headers, cache: 'no-store' };
      if (ctrl) init.signal = ctrl.signal;
      const res = await f('/api/health', init);
      if (!res || !res.ok) return false;
      let data = null;
      try { data = await res.json(); } catch (e) { return false; }
      return !!(data && data.ok === true && data.service === 'stolarz-orders');
    } catch (e) {
      return false;
    }
  })();
  try {
    return await Promise.race([check, timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function setOrderButtonVisible(btn, visible) {
  if (!btn || !btn.classList) return;
  btn.classList.toggle('hidden', !visible);
}

export async function refreshOrderButton(btn, fetchImpl, opts) {
  const ok = await isBackendAvailable(fetchImpl, opts);
  setOrderButtonVisible(btn, ok);
  return ok;
}

// POST /api/orders → { ok, status, id?, number?, message? }
export async function submitOrder(payload, fetchImpl) {
  const f = fetchImpl || (typeof fetch === 'function' ? fetch : null);
  if (typeof f !== 'function') return { ok: false, error: 'no_fetch', message: '' };
  try {
    const res = await f('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload)
    });
    let data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    if (res && res.ok && data && data.number) {
      return { ok: true, status: res.status, id: data.id, number: data.number, orderStatus: data.status };
    }
    const message = data && typeof data.message === 'string' ? data.message : '';
    const error = data && typeof data.error === 'string' ? data.error : ('http_' + ((res && res.status) || 0));
    return { ok: false, status: res ? res.status : 0, error, message };
  } catch (e) {
    return { ok: false, status: 0, error: 'network', message: '' };
  }
}

const FIELD_IDS = {
  name: 'order-name',
  phone: 'order-phone',
  email: 'order-email',
  city: 'order-city',
  deadline: 'order-deadline',
  budget: 'order-budget',
  notes: 'order-notes',
  consent: 'order-consent'
};
const ERROR_ORDER = ['name', 'contact', 'phone', 'email', 'city', 'consent'];

export function initOrderForm(deps) {
  const d = deps || {};
  const $ = (id) => (typeof document !== 'undefined' ? document.getElementById(id) : null);
  const btn = $('btn-order-quote');
  const overlay = $('overlay-order');
  if (!btn || !overlay) return null;

  const form = $('order-form');
  const errEl = $('order-error');
  const successEl = $('order-success');
  const successText = $('order-success-text');
  const submitBtn = $('order-submit');
  const fields = {};
  Object.keys(FIELD_IDS).forEach((k) => { fields[k] = $(FIELD_IDS[k]); });

  let submitting = false;

  const showErr = (msg) => {
    if (!errEl) return;
    errEl.textContent = msg || '';
    errEl.classList.toggle('hidden', !msg);
  };
  const markInvalid = (keys) => {
    keys.forEach((k) => {
      if (k === 'contact') {
        if (fields.phone) fields.phone.classList.add('invalid');
        if (fields.email) fields.email.classList.add('invalid');
      } else if (fields[k]) fields[k].classList.add('invalid');
    });
  };
  const clearMarks = () => {
    Object.keys(fields).forEach((k) => { if (fields[k]) fields[k].classList.remove('invalid'); });
  };
  const setSending = (on) => {
    submitting = !!on;
    if (submitBtn) {
      submitBtn.disabled = !!on;
      submitBtn.classList.toggle('sending', !!on);
      submitBtn.textContent = i18n.t(on ? 'order.sending' : 'order.submit');
    }
    if (form) form.classList.toggle('sending', !!on);
  };
  const readValues = () => ({
    name: fields.name ? fields.name.value : '',
    phone: fields.phone ? fields.phone.value : '',
    email: fields.email ? fields.email.value : '',
    city: fields.city ? fields.city.value : '',
    deadline: fields.deadline ? fields.deadline.value : '',
    budget: fields.budget ? fields.budget.value : '',
    notes: fields.notes ? fields.notes.value : '',
    consent: !!(fields.consent && fields.consent.checked)
  });
  const resetForm = () => {
    if (form) { try { form.reset(); } catch (e) {} }
    clearMarks();
    showErr('');
    setSending(false);
  };

  const open = () => {
    if (submitting) return;
    resetForm();
    if (form) form.classList.remove('hidden');
    if (successEl) successEl.classList.add('hidden');
    overlay.classList.remove('hidden');
    if (fields.name && fields.name.focus) { try { fields.name.focus(); } catch (e) {} }
  };
  const close = () => { overlay.classList.add('hidden'); };

  const onSubmit = async (ev) => {
    if (ev && ev.preventDefault) ev.preventDefault();
    if (submitting) return;
    clearMarks();
    showErr('');
    const values = readValues();
    const v = validateOrderForm(values);
    if (!v.ok) {
      markInvalid(Object.keys(v.errors));
      let firstMsg = '';
      for (const k of ERROR_ORDER) {
        if (v.errors[k]) { firstMsg = v.errors[k]; break; }
      }
      showErr(i18n.t(firstMsg || 'order.err.send'));
      return;
    }
    setSending(true);
    let project = {};
    try {
      project = typeof d.getProject === 'function' ? d.getProject() : (d.project || {});
    } catch (e) {
      project = {};
    }
    const payload = buildOrderPayload(values, {
      project,
      lang: typeof d.getLang === 'function' ? d.getLang() : i18n.getLang(),
      source: d.source || ORDER_SOURCE
    });
    const r = await submitOrder(payload, d.fetchImpl);
    setSending(false);
    if (!r.ok) {
      const msg = (r.message && i18n.getLang() === 'pl') ? r.message : i18n.t('order.err.send');
      showErr(msg);
      return;
    }
    if (form) form.classList.add('hidden');
    if (successText) {
      successText.textContent = i18n.t('order.success').replace('{number}', r.number || '');
    }
    if (successEl) successEl.classList.remove('hidden');
  };

  btn.addEventListener('click', open);
  if (form) form.addEventListener('submit', onSubmit);
  const again = $('order-again');
  if (again) again.addEventListener('click', () => { resetForm(); if (form) form.classList.remove('hidden'); if (successEl) successEl.classList.add('hidden'); });

  // Przycisk widoczny tylko gdy backend odpowie poprawnie na /api/health (timeout 2 s).
  // Na produkcji (Cloudflare, SPA fallback) /api/health zwróci index.html → ukryty.
  // Pierwsze sprawdzenie może wypaść w trakcie ciężkiego startu sceny (timeout 2 s) — dlatego
  // ponawiamy po załadowaniu strony, po chwili i przy otwieraniu menu, dopóki przycisk jest ukryty.
  const check = () => refreshOrderButton(btn, d.fetchImpl);
  const retryIfHidden = () => { if (btn.classList && btn.classList.contains('hidden')) check(); };
  check();
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('load', () => { setTimeout(retryIfHidden, 0); }, { once: true });
  }
  const menuBtn = $('btn-file');
  if (menuBtn && menuBtn.addEventListener) menuBtn.addEventListener('click', retryIfHidden);
  const retryTimer = setTimeout(retryIfHidden, 4000);
  if (retryTimer && typeof retryTimer.unref === 'function') retryTimer.unref();

  return { open, close, submit: () => onSubmit(null), refresh: check };
}
