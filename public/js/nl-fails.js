// S708/S709: nieudane komendy nl (natural language) — zapis jako uwaga (feedback) + lokalna lista do przeglądu patternów.
// S709: szersze wykrywanie porażek (każdy wynik, który nie wygląda na sukces), błędy-obiekty, kolejka pending przy offline.
export const NL_FAILS_KEY = 'stolarz_nl_fails';
export const NL_FAILS_MAX = 100;
export const NL_PENDING_KEY = 'stolarz_nl_fails_pending';
export const NL_PENDING_MAX = 100;

const NL_FAIL_RE = /^(błąd|blad|error|unknown|brak|nie(?:\s|$)|niezn|nie\s*znal|nie\s*znalaz|nie\s*uda|nie\s*wiem|nie\s*mog|nie mog)/i;
const NL_FAIL_ANY_RE = /asystent\s+ai|wyłączon|wylaczon|nie znaleziono|nie uda|nie udalo|nie wiem|nie znalaz/i;

export function nlResultText(result) {
  if (result == null) return '';
  if (result instanceof Error) return String(result.message || result.name || 'Error');
  if (typeof result === 'object') {
    if (typeof result.message === 'string') return result.message;
    if (typeof result.error === 'string') return result.error;
    if (typeof result.text === 'string') return result.text;
    try { return JSON.stringify(result); } catch (e) { return String(result); }
  }
  return String(result);
}

export function isNlFailure(result) {
  if (result == null) return true;
  if (result instanceof Error) return true;
  if (typeof result === 'object') {
    if (result.ok === false || result.error || result.failed === true) return true;
    const tx = nlResultText(result).trim();
    return !tx || NL_FAIL_RE.test(tx) || NL_FAIL_ANY_RE.test(tx);
  }
  const s = String(result).trim();
  if (!s) return true;
  return NL_FAIL_RE.test(s) || NL_FAIL_ANY_RE.test(s);
}

export function normalizeNlFail(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const text = String(raw.text == null ? '' : raw.text).replace(/\s+/g, ' ').trim().slice(0, 500);
  if (!text) return null;
  const ts = Number(raw.ts) || Date.now();
  return {
    text,
    result: nlResultText(raw.result != null ? raw.result : '').slice(0, 300),
    tag: 'nl-fail',
    source: 'nl-fail',
    ts,
    iso: new Date(ts).toISOString()
  };
}

export function normalizeNlFails(list) {
  const arr = Array.isArray(list) ? list : [];
  const out = [];
  for (const raw of arr) { const n = normalizeNlFail(raw); if (n) out.push(n); }
  return out.slice(-NL_FAILS_MAX);
}

export function readNlFails(storage) {
  try {
    if (!storage || typeof storage.getItem !== 'function') return [];
    const raw = storage.getItem(NL_FAILS_KEY);
    if (!raw) return [];
    return normalizeNlFails(JSON.parse(raw));
  } catch (e) { return []; }
}

export function writeNlFails(storage, list) {
  try {
    if (!storage || typeof storage.setItem !== 'function') return false;
    storage.setItem(NL_FAILS_KEY, JSON.stringify(normalizeNlFails(list)));
    return true;
  } catch (e) { return false; }
}

// Kolejka nieudanych zgłoszeń (offline / brak backendu) — payload feedbacku czeka na następną udaną wysyłkę.
export function normalizePendingPayload(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const text = String(raw.text == null ? '' : raw.text).replace(/\s+/g, ' ').trim().slice(0, 500);
  if (!text) return null;
  const ctx = raw.context && typeof raw.context === 'object' ? raw.context : {};
  return { text, context: Object.assign({ source: 'nl-fail', tag: 'nl-fail', kind: 'nl-fail', rawCommand: text }, ctx) };
}

export function readNlPending(storage) {
  try {
    if (!storage || typeof storage.getItem !== 'function') return [];
    const raw = storage.getItem(NL_PENDING_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr.map(normalizePendingPayload).filter(Boolean).slice(-NL_PENDING_MAX);
  } catch (e) { return []; }
}

export function writeNlPending(storage, queue) {
  try {
    if (!storage || typeof storage.setItem !== 'function') return false;
    const clean = (Array.isArray(queue) ? queue : []).map(normalizePendingPayload).filter(Boolean).slice(-NL_PENDING_MAX);
    storage.setItem(NL_PENDING_KEY, JSON.stringify(clean));
    return true;
  } catch (e) { return false; }
}

export function enqueueNlPending(storage, payload) {
  const clean = normalizePendingPayload(payload);
  if (!clean) return readNlPending(storage);
  const q = readNlPending(storage);
  q.push(clean);
  while (q.length > NL_PENDING_MAX) q.shift();
  writeNlPending(storage, q);
  return q;
}

// Ponów wysyłkę kolejki (po udanym zgłoszeniu lub jawnie). Zwraca { flushed, pending }.
export async function flushNlPending(storage, submit) {
  const q = readNlPending(storage);
  if (!q.length || typeof submit !== 'function') return { flushed: 0, pending: q.length };
  const rest = [];
  let flushed = 0;
  for (const payload of q) {
    try { await submit(payload); flushed++; } catch (e) { rest.push(payload); }
  }
  writeNlPending(storage, rest);
  return { flushed, pending: rest.length };
}

// Proste grupowanie po znormalizowanej frazie (licznik powtarzających się wypowiedzi).
export function nlFailPatterns(list, limit) {
  const arr = normalizeNlFails(list);
  const map = new Map();
  for (const e of arr) {
    const key = e.text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    if (!key) continue;
    const cur = map.get(key);
    if (cur) { cur.count++; cur.ts = Math.max(cur.ts, e.ts); }
    else map.set(key, { text: e.text, count: 1, ts: e.ts });
  }
  const out = [...map.values()].sort((a, b) => (b.count - a.count) || (b.ts - a.ts));
  return out.slice(0, Math.max(1, Number(limit) || 10));
}

function makeDefaultSubmit(win) {
  return async (payload) => {
    const m = await import('./feedback.js');
    const data = await m.submitFeedback(payload);
    if (data && data.id && win) { try { if (typeof m.rememberFeedbackId === 'function') m.rememberFeedbackId(win, data.id); } catch (e) {} }
    return data;
  };
}

export async function recordNlFailure(utterance, result, opts) {
  const o = opts || {};
  const text = String(utterance == null ? '' : utterance).replace(/\s+/g, ' ').trim().slice(0, 500);
  if (!text) return { saved: false };
  let storage = o.storage || null;
  if (!storage) {
    try { storage = (o.win && o.win.localStorage) || (typeof localStorage !== 'undefined' ? localStorage : null); } catch (e) { storage = null; }
  }
  const win = o.win || (typeof window !== 'undefined' ? window : null);
  const now = o.now != null ? Number(o.now) : Date.now();
  const entry = normalizeNlFail({ text, result: o.resultText != null ? o.resultText : result, ts: now });
  let list = readNlFails(storage);
  list.push(entry);
  while (list.length > NL_FAILS_MAX) list.shift();
  writeNlFails(storage, list);
  try { if (win) win.__nlFails = list.slice(); } catch (e) {}
  try { if (typeof window !== 'undefined') window.__nlFails = list.slice(); } catch (e) {}
  const payload = {
    text,
    context: {
      source: 'nl-fail',
      tag: 'nl-fail',
      kind: 'nl-fail',
      rawCommand: text,
      nlResult: entry.result,
      ts: entry.ts,
      iso: entry.iso
    }
  };
  const submitFn = typeof o.submit === 'function' ? async (p) => o.submit(p) : makeDefaultSubmit(win);
  let queued = false;
  let flushed = 0;
  let feedback = null;
  try {
    feedback = await submitFn(payload);
    try { const fl = await flushNlPending(storage, submitFn); flushed = fl.flushed; } catch (e) {}
  } catch (e) {
    enqueueNlPending(storage, payload);
    queued = true;
  }
  const pending = readNlPending(storage).length;
  return { saved: true, entry, fails: list, payload, feedback, queued, flushed, pending };
}

export function shouldRecordNlFailure(result) { return isNlFailure(result); }
