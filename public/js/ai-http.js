// ai-http.js — wspólne helpery liczbowe i HTTP (chat/completions) dla ai-designer.js i photo-quote.js.
// Czyste funkcje bez DOM; klucz API tylko z argumentów.

const DEFAULT_BASE_URL = 'https://api.deepseek.com';

export function toNum(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string') {
    const s = v.trim().replace(',', '.');
    if (!s) return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

export const toNumber = toNum;

export function positive(v) {
  const n = toNum(v);
  return n != null && n > 0 ? n : null;
}

export { clamp } from './util.js';

export function chatCompletionsUrl(baseUrl, fallbackBaseUrl) {
  let b = String(baseUrl || '').trim() || String(fallbackBaseUrl || '').trim() || DEFAULT_BASE_URL;
  b = b.replace(/\/+$/, '');
  if (/\/chat\/completions$/i.test(b)) return b;
  return b + '/chat/completions';
}

export function chatHeaders(apiKey) {
  return { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + apiKey };
}
// S650: lokalne proxy /api/ai (OpenClaw) — używane tylko gdy brak klucza BYOK (albo jawnie opts.localAi).
export const LOCAL_AI_URL = '/api/ai';
export function localAiUrl() { return LOCAL_AI_URL; }
export function localAiFlag() {
  try { if (typeof window !== 'undefined' && window.__AI_LOCAL != null) return !!window.__AI_LOCAL; } catch (e) {}
  return null;
}
export function isLocalRequest(opts) { return !!(opts && opts.localAi === true); }
export function localChatHeaders() { return { 'Content-Type': 'application/json' }; }
let localAiProbePromise = null;
export function resetLocalAiCache() { localAiProbePromise = null; }
export async function hasLocalAi(fetchImpl) {
  const flag = localAiFlag();
  if (flag !== null) return flag;
  const f = fetchImpl || (typeof fetch === 'function' ? fetch : null);
  if (!f) return false;
  if (localAiProbePromise) return localAiProbePromise;
  localAiProbePromise = (async () => {
    try {
      const res = await f(LOCAL_AI_URL, { method: 'GET', headers: { 'Accept': 'application/json' } });
      if (!res) return false;
      const ok = (typeof res.ok === 'boolean') ? res.ok : (Number(res.status) >= 200 && Number(res.status) < 300);
      if (!ok) return false;
      let data = null;
      try { if (typeof res.json === 'function') data = await res.json(); else if (typeof res.text === 'function') data = JSON.parse(await res.text()); } catch (e) { data = null; }
      if (data && data.enabled !== true) return false; // S650: endpoint musi zglosic {enabled:true}
      return true;
    } catch (e) { return false; }
  })();
  return localAiProbePromise;
}

export function extractAssistantText(json) {
  const msg = json && json.choices && json.choices[0] && json.choices[0].message;
  if (!msg) return '';
  const c = msg.content;
  if (typeof c === 'string') return c;
  if (Array.isArray(c)) {
    return c.map((p) => (typeof p === 'string' ? p : (p && typeof p.text === 'string' ? p.text : ''))).join('');
  }
  return '';
}

/** Wysyła gotowe żądanie chat/completions i parsuje treść odpowiedzi parseContent(content). */
export async function postChatCompletion(req, fetchImpl, parseContent) {
  let res;
  try {
    res = await fetchImpl(req.url, { method: 'POST', headers: req.headers, body: JSON.stringify(req.body) });
  } catch (e) {
    return { ok: false, error: 'network', message: String((e && e.message) || e) };
  }
  let text = '';
  try {
    if (typeof res.text === 'function') text = await res.text();
    else if (typeof res.json === 'function') text = JSON.stringify(await res.json());
  } catch (e) { text = ''; }
  if (!res.ok) {
    let msg = '';
    try {
      const j = JSON.parse(text);
      msg = (j.error && (j.error.message || (typeof j.error === 'string' ? j.error : ''))) || j.message || '';
    } catch (e) { msg = text; }
    return { ok: false, error: 'http_' + res.status, status: res.status, message: String(msg || ('HTTP ' + res.status)).slice(0, 400) };
  }
  let json = null;
  try { json = JSON.parse(text); } catch (e) { return { ok: false, error: 'bad_api_json', message: text.slice(0, 200) }; }
  const content = extractAssistantText(json);
  if (!content || !content.trim()) return { ok: false, error: 'empty_response' };
  const parsed = parseContent(content);
  if (!parsed.ok) return { ok: false, error: parsed.error, raw: content.slice(0, 2000) };
  return { ok: true, data: parsed.data, raw: content };
}
