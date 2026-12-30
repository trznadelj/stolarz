#!/usr/bin/env node
// S515: mostek AI mebel -> subagent OpenClaw (testowo, nieprodukcyjnie).
// Lokalny serwer HTTP (node, bez zaleznosci) udajacy OpenAI chat/completions:
//   POST /v1/chat/completions  -> forwarduje ostatnia wiadomosc usera do sesji subagenta OpenClaw (CLI: openclaw agent)
//   GET  /v1/models            -> lista modeli (dla UI, ktore o nia pytaja)
//   GET  /health               -> { ok: true, dry, session }
// CORS: Access-Control-Allow-Origin: *; obsluga OPTIONS.
//
// Uzycie:
//   node scripts/ai-proxy.mjs --port 3100 --session agent:main:subagent:<uuid> [--timeout 120]
//   node scripts/ai-proxy.mjs --port 3100 --session dev3d --aliases scripts/ai-proxy-aliases.json
//   node scripts/ai-proxy.mjs --dry --port 3100          # echo bez OpenClaw (test)
// Opcje: --port (3100), --session (alias lub pelny session key), --aliases (JSON mapa alias->key),
//        --timeout (120 s), --cli (sciezka do openclaw.cmd; domyslnie env OPENCLAW_CLI -> agent-cli/openclaw.cmd -> openclaw),
//        --dry, --host (127.0.0.1).
import http from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const argv = process.argv.slice(2);
function arg(name, def) { const i = argv.indexOf(name); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : def; }
const PORT = Number(arg('--port', 3100)) || 3100;
const HOST = arg('--host', '127.0.0.1');
const TIMEOUT_S = Number(arg('--timeout', 120)) || 120;
const DRY = argv.includes('--dry');
const ALIASES_FILE = arg('--aliases', '');
const SESSION_RAW = arg('--session', 'dev3d');
const CLI_ARG = arg('--cli', '');

function resolveCli() {
  const cands = [
    CLI_ARG, process.env.OPENCLAW_CLI,
    'C:\\Users\\T8-N6\\.openclaw\\tmp\\agent-cli\\openclaw.cmd'
  ].filter(Boolean);
  return cands.find((p) => existsSync(p)) || 'openclaw';
}
function resolveSession(raw) {
  const v = String(raw || '').trim();
  if (!v) return '';
  if (v.startsWith('agent:')) return v;
  // Alias: mapa z --aliases (JSON) -> { "dev3d": "agent:main:subagent:<uuid>" }; fallback: alias jako key scoped.
  if (ALIASES_FILE && existsSync(ALIASES_FILE)) {
    try { const m = JSON.parse(readFileSync(ALIASES_FILE, 'utf8')); if (m && typeof m[v] === 'string') return m[v]; } catch (e) {}
  }
  return v;
}
const SESSION_KEY = resolveSession(SESSION_RAW);

function lastUserText(messages) {
  if (!Array.isArray(messages)) return '';
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (!m || m.role !== 'user') continue;
    const c = m.content;
    if (typeof c === 'string') return c;
    if (Array.isArray(c)) return c.map((p) => (typeof p === 'string' ? p : (p && typeof p.text === 'string' ? p.text : ''))).join('');
    return '';
  }
  return '';
}

function extractAnswer(stdout) {
  const raw = String(stdout || '').trim();
  if (!raw) return '';
  try {
    const j = JSON.parse(raw);
    const texts = [];
    const walk = (v, depth) => {
      if (!v || depth > 6) return;
      if (typeof v === 'string') return;
      if (Array.isArray(v)) { v.forEach((x) => walk(x, depth + 1)); return; }
      if (typeof v === 'object') {
        if (Array.isArray(v.payloads)) for (const p of v.payloads) { if (p && typeof p.text === 'string') texts.push(p.text); }
        if (!texts.length && typeof v.text === 'string') texts.push(v.text);
        for (const k of ['result', 'reply', 'message', 'output', 'data']) if (v[k] && typeof v[k] === 'object') walk(v[k], depth + 1);
      }
    };
    walk(j, 0);
    if (texts.length) return texts.join('\n').trim();
    if (typeof j.text === 'string') return j.text.trim();
    if (typeof j.content === 'string') return j.content.trim();
  } catch (e) {}
  return raw;
}

function callOpenclaw(message, timeoutMs) {
  return new Promise((resolve) => {
    const cli = resolveCli();
    const tmp = path.join(os.tmpdir(), 'ai-proxy-' + process.pid + '-' + Date.now() + '.txt');
    try { writeFileSync(tmp, message, 'utf8'); } catch (e) { return resolve({ ok: false, error: 'tmp write: ' + e.message }); }
    const args = ['agent', '--session-key', SESSION_KEY, '--message-file', tmp, '--json', '--timeout', String(TIMEOUT_S)];
    const useShell = process.platform === 'win32' && /\.(cmd|bat)$/i.test(cli);
    let child;
    try { child = spawn(cli, args, { shell: useShell, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }); }
    catch (e) { try { unlinkSync(tmp); } catch (x) {} return resolve({ ok: false, error: 'spawn: ' + e.message }); }
    let out = '', err = '', settled = false;
    const finish = (r) => { if (settled) return; settled = true; try { unlinkSync(tmp); } catch (x) {} clearTimeout(timer); resolve(r); };
    const timer = setTimeout(() => { try { child.kill(); } catch (e) {} finish({ ok: false, error: 'timeout ' + Math.round(timeoutMs / 1000) + 's' }); }, timeoutMs + 5000);
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.on('error', (e) => finish({ ok: false, error: 'spawn: ' + e.message }));
    child.on('close', (code) => {
      if (code !== 0) return finish({ ok: false, error: 'openclaw exit ' + code + (err ? ': ' + String(err).trim().slice(-300) : '') });
      const text = extractAnswer(out);
      if (!text) return finish({ ok: false, error: 'pusta odpowiedz CLI' + (err ? ': ' + String(err).trim().slice(-200) : '') });
      finish({ ok: true, content: text });
    });
  });
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Max-Age': '600'
};
function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body) }, CORS));
  res.end(body);
}
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let n = 0; const chunks = [];
    req.on('data', (c) => { n += c.length; if (n > limit) { reject(new Error('body too large')); req.destroy(); return; } chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://' + (req.headers.host || HOST + ':' + PORT));
  if (req.method === 'OPTIONS') { res.writeHead(204, CORS); res.end(); return; }
  if (req.method === 'GET' && url.pathname === '/health') { sendJson(res, 200, { ok: true, dry: DRY, session: SESSION_KEY }); return; }
  if (req.method === 'GET' && (url.pathname === '/v1/models' || url.pathname === '/models')) {
    sendJson(res, 200, { object: 'list', data: [{ id: 'openclaw', object: 'model', created: 0, owned_by: 'openclaw-proxy' }] });
    return;
  }
  if (req.method !== 'POST' || (url.pathname !== '/v1/chat/completions' && url.pathname !== '/chat/completions')) {
    sendJson(res, 404, { error: { message: 'not found: ' + req.method + ' ' + url.pathname, type: 'invalid_request_error' } });
    return;
  }
  let body;
  try { body = JSON.parse(await readBody(req, 2 * 1024 * 1024) || '{}'); }
  catch (e) { sendJson(res, 400, { error: { message: 'invalid JSON: ' + e.message, type: 'invalid_request_error' } }); return; }
  const last = lastUserText(body.messages);
  if (!last || !last.trim()) { sendJson(res, 400, { error: { message: 'brak wiadomosci user w messages', type: 'invalid_request_error' } }); return; }
  const model = String(body.model || 'openclaw');
  const started = Date.now();
  console.log('[ai-proxy] ' + new Date().toISOString() + ' chat model=' + model + ' chars=' + last.length + (DRY ? ' (dry)' : ' session=' + SESSION_KEY));
  let answer;
  if (DRY) answer = { ok: true, content: '[dry] ' + last };
  else if (!SESSION_KEY) answer = { ok: false, error: 'brak --session (session key lub alias w --aliases)' };
  else answer = await callOpenclaw(last, TIMEOUT_S * 1000);
  if (!answer.ok) {
    console.error('[ai-proxy] blad: ' + answer.error);
    const code = /timeout/i.test(answer.error) ? 504 : 502;
    sendJson(res, code, { error: { message: answer.error, type: 'proxy_error' } });
    return;
  }
  sendJson(res, 200, {
    id: 'chatcmpl-' + Date.now().toString(36), object: 'chat.completion', created: Math.floor(Date.now() / 1000), model,
    choices: [{ index: 0, message: { role: 'assistant', content: answer.content }, finish_reason: 'stop' }],
    usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
    _proxy: { ms: Date.now() - started, dry: DRY, session: DRY ? undefined : SESSION_KEY }
  });
});

server.listen(PORT, HOST, () => {
  console.log('[ai-proxy] http://' + HOST + ':' + PORT + ' dry=' + DRY + ' session=' + (SESSION_KEY || '(brak)') + ' cli=' + resolveCli());
});
