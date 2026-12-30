'use strict';
// S650: lokalne proxy /api/ai — OpenAI-compatible {messages, model?} → lokalny OpenClaw (agent/subagent).
// Konfiguracja env: OPENCLAW_AI_URL (pełny endpoint chat/completions lub .../v1; wymagane),
// OPENCLAW_AI_AGENT (nazwa agenta; domyślnie "main"), OPENCLAW_AI_TOKEN/OPENCLAW_AI_KEY (opcjonalny Bearer),
// OPENCLAW_AI_TIMEOUT_MS (domyślnie 60000). Brak OPENCLAW_AI_URL = endpoint wyłączony (503).
const DEFAULT_TIMEOUT_MS = 60000;

function aiProxyConfig(env) {
  const e = env || process.env || {};
  const rawUrl = String(e.OPENCLAW_AI_URL || '').trim();
  const agent = String(e.OPENCLAW_AI_AGENT || '').trim() || 'main';
  const token = String(e.OPENCLAW_AI_TOKEN || e.OPENCLAW_AI_KEY || '').trim();
  const rawTimeout = Number(e.OPENCLAW_AI_TIMEOUT_MS);
  const timeoutMs = Number.isFinite(rawTimeout) && rawTimeout > 0 ? Math.max(1000, Math.min(600000, Math.round(rawTimeout))) : DEFAULT_TIMEOUT_MS;
  let url = rawUrl;
  if (url) {
    url = url.replace(/\{agent\}/g, encodeURIComponent(agent));
    if (/\/v1\/?$/i.test(url)) url = url.replace(/\/+$/, '') + '/chat/completions';
  }
  return { enabled: !!rawUrl, url, agent, token, timeoutMs };
}

function contentText(c) {
  if (typeof c === 'string') return c;
  if (Array.isArray(c)) return c.map((p) => (typeof p === 'string' ? p : (p && typeof p.text === 'string' ? p.text : ''))).join('');
  return '';
}

function buildUpstreamPayload(body, cfg) {
  const b = body || {};
  const messages = Array.isArray(b.messages) ? b.messages : [];
  const payload = { model: String(b.model || '').trim() && !cfg.agent ? String(b.model).trim() : (cfg.agent || String(b.model || '').trim() || 'openclaw'), messages, stream: false };
  if (b.temperature != null && Number.isFinite(Number(b.temperature))) payload.temperature = Number(b.temperature);
  if (b.max_tokens != null && Number.isFinite(Number(b.max_tokens))) payload.max_tokens = Number(b.max_tokens);
  if (b.top_p != null && Number.isFinite(Number(b.top_p))) payload.top_p = Number(b.top_p);
  return payload;
}

function extractAssistantContent(json) {
  if (!json) return '';
  const choices = json.choices;
  if (Array.isArray(choices) && choices.length) {
    const first = choices[0] || {};
    const msg = first.message || first.delta || {};
    const c = contentText(msg.content) || contentText(first.text) || contentText(first.content);
    if (c) return c;
  }
  if (json.message) {
    const c = contentText(typeof json.message === 'string' ? json.message : json.message.content);
    if (c) return c;
  }
  for (const k of ['content', 'reply', 'text', 'output', 'result', 'response']) {
    const c = contentText(json[k]);
    if (c) return c;
  }
  if (json.data) return extractAssistantContent(json.data);
  return '';
}

function normalizeUpstreamResponse(json, cfg, body) {
  const content = extractAssistantContent(json);
  if (!content) return null;
  const first = (json && Array.isArray(json.choices) && json.choices[0]) || {};
  return {
    id: (json && json.id) || ('chatcmpl-local-' + Date.now().toString(36)),
    object: 'chat.completion',
    created: (json && Number(json.created)) || Math.floor(Date.now() / 1000),
    model: (json && json.model) || cfg.agent || (body && body.model) || 'openclaw',
    choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: first.finish_reason || 'stop' }],
    usage: (json && json.usage) || undefined
  };
}

function err(status, type, message, extra) {
  return { status, body: Object.assign({ error: { message, type }, code: type }, extra || {}) };
}

async function requestAiProxy(body, opts) {
  const o = opts || {};
  const cfg = aiProxyConfig(o.env || process.env);
  const fetchImpl = o.fetchImpl || (typeof fetch === 'function' ? fetch : null);
  if (!cfg.enabled) return err(503, 'local_ai_disabled', 'Local AI proxy is disabled (set OPENCLAW_AI_URL)', { enabled: false });
  if (!body || !Array.isArray(body.messages) || !body.messages.length) return err(400, 'invalid_request_error', 'messages[] is required');
  if (!fetchImpl) return err(503, 'local_ai_unavailable', 'fetch is not available');
  const payload = buildUpstreamPayload(body, cfg);
  const headers = { 'Content-Type': 'application/json', 'Accept': 'application/json', 'x-openclaw-agent': cfg.agent };
  if (cfg.token) headers.Authorization = 'Bearer ' + cfg.token;
  let timer = null, controller = null;
  if (typeof AbortController !== 'undefined') { controller = new AbortController(); timer = setTimeout(() => { try { controller.abort(); } catch (e) {} }, cfg.timeoutMs); }
  let res;
  try {
    res = await fetchImpl(cfg.url, { method: 'POST', headers, body: JSON.stringify(payload), signal: controller ? controller.signal : undefined });
  } catch (e) {
    if (timer) clearTimeout(timer);
    const aborted = !!(e && (e.name === 'AbortError' || /abort/i.test(String(e.message || ''))));
    return aborted
      ? err(504, 'local_ai_timeout', 'Local AI timeout after ' + cfg.timeoutMs + ' ms')
      : err(502, 'local_ai_unreachable', 'Local AI connection failed: ' + String((e && e.message) || e).slice(0, 300));
  }
  if (timer) clearTimeout(timer);
  let text = '';
  try { text = (typeof res.text === 'function') ? await res.text() : JSON.stringify(await res.json()); } catch (e) { text = ''; }
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
  if (!res.ok) {
    let msg = '';
    if (data && data.error) msg = typeof data.error === 'string' ? data.error : (data.error.message || '');
    if (!msg && data && data.message) msg = String(data.message);
    if (!msg) msg = text || ('HTTP ' + res.status);
    const st = Number(res.status) >= 400 && Number(res.status) < 600 ? Number(res.status) : 502;
    return err(st, 'local_ai_upstream_error', String(msg).slice(0, 500), { upstreamStatus: res.status });
  }
  if (!data) return err(502, 'local_ai_bad_response', 'Local AI returned invalid JSON');
  const normalized = normalizeUpstreamResponse(data, cfg, body);
  if (!normalized) return err(502, 'local_ai_empty_response', 'Local AI response has no assistant content');
  return { status: 200, body: normalized };
}

function aiProxyStatus(env) {
  const c = aiProxyConfig(env);
  return { enabled: c.enabled, agent: c.agent, urlConfigured: !!c.url, timeoutMs: c.timeoutMs };
}

module.exports = { DEFAULT_TIMEOUT_MS, aiProxyConfig, buildUpstreamPayload, extractAssistantContent, normalizeUpstreamResponse, requestAiProxy, aiProxyStatus };
