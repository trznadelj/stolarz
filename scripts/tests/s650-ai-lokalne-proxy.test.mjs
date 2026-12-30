// S650: lokalne proxy /api/ai → OpenClaw + fallback BYOK w ai-http/ai-designer/photo-quote/AI mebel.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import './helpers.mjs';
const require = createRequire(import.meta.url);
const aiProxy = require('../../server/ai-proxy.js');
import {
  LOCAL_AI_URL, localAiUrl, localAiFlag, isLocalRequest, localChatHeaders,
  hasLocalAi, resetLocalAiCache
} from '../../public/js/ai-http.js';
import { buildDesignRequest, requestDesign } from '../../public/js/ai-designer.js';
import { buildFurnitureRequest, requestFurniture } from '../../public/js/app-ai-furniture.js';
import { postChatCompletion, chatHeaders, chatCompletionsUrl } from '../../public/js/ai-http.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const SERVER = read('server.js');

function mockRes(status, obj) {
  const text = typeof obj === 'string' ? obj : JSON.stringify(obj);
  return { ok: status >= 200 && status < 300, status, async text() { return text; }, async json() { return typeof obj === 'string' ? JSON.parse(obj) : obj; } };
}

test('S650: proxy /api/ai — wyłączone bez OPENCLAW_AI_URL (503, czytelny błąd), status GET', async () => {
  const cfg = aiProxy.aiProxyConfig({});
  assert.equal(cfg.enabled, false);
  const r = await aiProxy.requestAiProxy({ messages: [{ role: 'user', content: 'hi' }] }, { env: {}, fetchImpl: async () => { throw new Error('nie wolno wołać'); } });
  assert.equal(r.status, 503);
  assert.equal(r.body.code, 'local_ai_disabled');
  assert.match(r.body.error.message, /OPENCLAW_AI_URL/);
  assert.equal(r.body.enabled, false);
  const st = aiProxy.aiProxyStatus({});
  assert.equal(st.enabled, false);
  assert.ok(SERVER.includes("pathname === '/api/ai' || pathname === '/api/ai/chat'"), 'server.js: trasy /api/ai i /api/ai/chat');
  assert.ok(SERVER.includes('aiProxy.requestAiProxy(b, { env: process.env, fetchImpl: globalThis.fetch })'), 'server.js: proxy z env');
  assert.ok(SERVER.includes("if (!st.enabled) return json(res, 503, { enabled: false"), 'server.js: GET /api/ai 503 gdy wyłączone');
});

test('S650: proxy /api/ai — format OpenAI request → OpenClaw → choices[message.content]', async () => {
  let seen = null;
  const fetchImpl = async (url, opts) => {
    seen = { url, opts, body: JSON.parse(opts.body) };
    return mockRes(200, { choices: [{ message: { role: 'assistant', content: '{"ok":true}' }, finish_reason: 'stop' }], usage: { total_tokens: 7 } });
  };
  const env = { OPENCLAW_AI_URL: 'http://127.0.0.1:18789/v1', OPENCLAW_AI_AGENT: 'main', OPENCLAW_AI_TOKEN: 'local-token' };
  const cfg = aiProxy.aiProxyConfig(env);
  assert.equal(cfg.url, 'http://127.0.0.1:18789/v1/chat/completions', 'krótkie /v1 uzupełnione o /chat/completions');
  assert.equal(cfg.agent, 'main');
  const r = await aiProxy.requestAiProxy({ model: 'from-client', messages: [{ role: 'system', content: 's' }, { role: 'user', content: 'hi' }], temperature: 0.2, max_tokens: 100 }, { env, fetchImpl });
  assert.equal(r.status, 200);
  assert.ok(seen && seen.url === 'http://127.0.0.1:18789/v1/chat/completions', 'POST do OPENCLAW_AI_URL');
  assert.equal(seen.opts.method, 'POST');
  assert.equal(seen.opts.headers.Authorization, 'Bearer local-token', 'token jako Bearer');
  assert.equal(seen.opts.headers['x-openclaw-agent'], 'main', 'nagłówek agenta');
  assert.equal(seen.body.model, 'main', 'model = OPENCLAW_AI_AGENT');
  assert.equal(seen.body.stream, false);
  assert.deepEqual(seen.body.messages, [{ role: 'system', content: 's' }, { role: 'user', content: 'hi' }], 'messages przekazane');
  assert.equal(seen.body.temperature, 0.2);
  assert.equal(seen.body.max_tokens, 100);
  assert.equal(r.body.object, 'chat.completion');
  assert.equal(r.body.choices[0].message.role, 'assistant');
  assert.equal(r.body.choices[0].message.content, '{"ok":true}');
  assert.equal(r.body.choices[0].finish_reason, 'stop');
  assert.equal(r.body.usage.total_tokens, 7);
  assert.ok(r.body.id.startsWith('chatcmpl-local-'), 'id lokalnej odpowiedzi');
  // różne formaty odpowiedzi upstream OpenClaw → zawsze choices[message.content]
  assert.equal(aiProxy.extractAssistantContent({ reply: 'hej' }), 'hej');
  assert.equal(aiProxy.extractAssistantContent({ message: { content: 'x' } }), 'x');
  assert.equal(aiProxy.extractAssistantContent({ message: 'y' }), 'y');
  const norm = aiProxy.normalizeUpstreamResponse({ reply: 'hej' }, cfg, { model: 'x' });
  assert.equal(norm.choices[0].message.content, 'hej');
  assert.equal(norm.model, 'main');
  // URL z {agent}
  const cfg2 = aiProxy.aiProxyConfig({ OPENCLAW_AI_URL: 'http://127.0.0.1:18789/api/{agent}/chat/completions', OPENCLAW_AI_AGENT: 'dev 3d' });
  assert.equal(cfg2.url, 'http://127.0.0.1:18789/api/dev%203d/chat/completions');
});

test('S650: proxy /api/ai — błędy upstreamu są czytelne (401, zły JSON, pusty content, timeout, sieć)', async () => {
  const env = { OPENCLAW_AI_URL: 'http://127.0.0.1:18789/v1/chat/completions' };
  const body = { messages: [{ role: 'user', content: 'hi' }] };
  let r = await aiProxy.requestAiProxy(body, { env, fetchImpl: async () => mockRes(401, { error: { message: 'bad token' } }) });
  assert.equal(r.status, 401);
  assert.equal(r.body.code, 'local_ai_upstream_error');
  assert.match(r.body.error.message, /bad token/);
  r = await aiProxy.requestAiProxy(body, { env, fetchImpl: async () => mockRes(200, 'to nie json') });
  assert.equal(r.status, 502); assert.equal(r.body.code, 'local_ai_bad_response');
  r = await aiProxy.requestAiProxy(body, { env, fetchImpl: async () => mockRes(200, { choices: [{ message: { content: '' } }] }) });
  assert.equal(r.status, 502); assert.equal(r.body.code, 'local_ai_empty_response');
  r = await aiProxy.requestAiProxy(body, { env, fetchImpl: async () => { const e = new Error('aborted'); e.name = 'AbortError'; throw e; } });
  assert.equal(r.status, 504); assert.equal(r.body.code, 'local_ai_timeout');
  r = await aiProxy.requestAiProxy(body, { env, fetchImpl: async () => { throw new Error('ECONNREFUSED'); } });
  assert.equal(r.status, 502); assert.equal(r.body.code, 'local_ai_unreachable'); assert.match(r.body.error.message, /ECONNREFUSED/);
  r = await aiProxy.requestAiProxy({ messages: [] }, { env, fetchImpl: async () => mockRes(200, {}) });
  assert.equal(r.status, 400); assert.equal(r.body.code, 'invalid_request_error');
});

test('S650: ai-http — transport lokalny /api/ai gdy brak klucza; BYOK z kluczem bez zmian', async () => {
  const prevWin = globalThis.window;
  try {
    delete globalThis.window;
    resetLocalAiCache();
    assert.equal(LOCAL_AI_URL, '/api/ai');
    assert.equal(localAiUrl(), '/api/ai');
    assert.deepEqual(localChatHeaders(), { 'Content-Type': 'application/json' });
    // BYOK: klucz → deepseek + Bearer (bez sondowania /api/ai)
    const reqByok = buildDesignRequest({ apiKey: 'sk-test', userPrompt: 'x', room: { width: 3000, depth: 3000, height: 2500 } });
    assert.equal(reqByok.url, 'https://api.deepseek.com/chat/completions');
    assert.equal(reqByok.headers.Authorization, 'Bearer sk-test');
    // lokalny jawny opts.localAi → /api/ai bez Authorization
    const reqLocal = buildDesignRequest({ localAi: true, userPrompt: 'x', room: { width: 3000, depth: 3000, height: 2500 } });
    assert.equal(reqLocal.url, '/api/ai');
    assert.equal(reqLocal.headers.Authorization, undefined);
    assert.equal(isLocalRequest({ localAi: true }), true);
    // fallback: brak klucza → GET /api/ai (dostępny) → POST /api/ai (bez Authorization)
    const calls = [];
    const fetchImpl = async (url, opts) => {
      calls.push({ url, method: opts && opts.method, headers: (opts && opts.headers) || {} });
      if (opts && opts.method === 'GET') return mockRes(200, { enabled: true, agent: 'main' });
      return mockRes(200, { choices: [{ message: { role: 'assistant', content: '{"action":"ask","questions":["Jaki styl?"]}' } }] });
    };
    const res = await requestFurniture({ userText: 'komoda', apiKey: '', fetchImpl });
    assert.equal(res.ok, true, JSON.stringify(res));
    assert.equal(res.step.action, 'ask');
    assert.equal(calls[0].url, '/api/ai'); assert.equal(calls[0].method, 'GET');
    assert.equal(calls[1].url, '/api/ai'); assert.equal(calls[1].method, 'POST');
    assert.equal(calls[1].headers.Authorization, undefined, 'lokalny transport bez Bearer');
    assert.equal(globalThis.window, undefined);
    // BYOK z kluczem: requestFurniture bije w deepseek z Authorization
    const calls2 = [];
    const fetchByok = async (url, opts) => { calls2.push({ url, headers: opts.headers }); return mockRes(200, { choices: [{ message: { content: '{"action":"ask","questions":["q"]}' } }] }); };
    const res2 = await requestFurniture({ userText: 'komoda', apiKey: 'sk-test', fetchImpl: fetchByok });
    assert.equal(res2.ok, true);
    assert.equal(calls2[0].url, 'https://api.deepseek.com/chat/completions');
    assert.equal(calls2[0].headers.Authorization, 'Bearer sk-test');
    // brak klucza i niedostępny endpoint (503) → czytelny no_api_key (nie wisi)
    resetLocalAiCache();
    const calls3 = [];
    const fetchDown = async (url, opts) => { calls3.push({ url, method: opts.method }); return mockRes(503, { enabled: false, error: { message: 'Local AI proxy is disabled (set OPENCLAW_AI_URL)' } }); };
    const res3 = await requestFurniture({ userText: 'komoda', apiKey: '', fetchImpl: fetchDown });
    assert.equal(res3.ok, false); assert.equal(res3.error, 'no_api_key');
    assert.equal(calls3.length, 1, 'tylko GET sondy, bez POST');
    // bezpośredni błąd endpointu przy jawnym localAi → czytelny komunikat w postChatCompletion
    const r4 = await postChatCompletion({ url: '/api/ai', headers: localChatHeaders(), body: {} }, async () => mockRes(503, { error: { message: 'Local AI proxy is disabled (set OPENCLAW_AI_URL)' } }), (c) => ({ ok: true, data: c }));
    assert.equal(r4.ok, false); assert.equal(r4.error, 'http_503'); assert.match(r4.message, /Local AI proxy is disabled/);
    // window.__AI_LOCAL=true → lokalny transport bez klucza
    resetLocalAiCache();
    globalThis.window = { __AI_LOCAL: true };
    assert.equal(localAiFlag(), true);
    assert.equal(await hasLocalAi(), true);
    const calls4 = [];
    const fetchLocal = async (url, opts) => { calls4.push({ url, headers: opts.headers }); return mockRes(200, { choices: [{ message: { content: '{"items":[]}' } }] }); };
    const res4 = await requestDesign({ apiKey: '', userPrompt: 'x', room: { width: 3000, depth: 3000, height: 2500 }, fetchImpl: fetchLocal });
    assert.equal(calls4[0].url, '/api/ai');
    assert.equal(calls4[0].headers.Authorization, undefined);
    assert.ok(res4 && typeof res4 === 'object');
  } finally {
    if (prevWin === undefined) delete globalThis.window; else globalThis.window = prevWin;
    resetLocalAiCache();
  }
});

test('S650: źródła — fallback lokalny w modułach AI i UI (bez psucia BYOK)', () => {
  const aiDes = read('public/js/ai-designer.js');
  const pq = read('public/js/photo-quote.js');
  const furn = read('public/js/app-ai-furniture.js');
  const adUi = read('public/js/ai-designer-ui.js');
  const pqUi = read('public/js/photo-quote-ui.js');
  for (const [name, src] of [['ai-designer', aiDes], ['photo-quote', pq], ['app-ai-furniture', furn]]) {
    assert.ok(src.includes('hasLocalAi'), name + ': detekcja lokalnego AI');
    assert.ok(src.includes('localAiUrl()'), name + ': URL /api/ai');
    assert.ok(src.includes('localChatHeaders()'), name + ': nagłówki lokalne (bez Authorization)');
    assert.ok(src.includes('localAi:'), name + ': przekazanie flagi localAi');
  }
  assert.ok(adUi.includes("if (!settings.apiKey && !(await hasLocalAi()))") && pqUi.includes("if (!settings.apiKey && !(await hasLocalAi()))"), 'UI: brak klucza przepuszcza lokalne AI');
  assert.ok(furn.includes("hasLocalAi(c.fetchImpl)"), 'AI mebel: lokalny fallback w onDescribe');
  assert.ok(chatHeaders('sk').Authorization === 'Bearer sk', 'BYOK bez zmian');
  assert.equal(chatCompletionsUrl('https://api.deepseek.com'), 'https://api.deepseek.com/chat/completions');
});
