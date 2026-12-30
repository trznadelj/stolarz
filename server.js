'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');
const { DatabaseSync } = require('node:sqlite');
const render = require('./server/render.js');
const aiProxy = require('./server/ai-proxy.js'); // S650: lokalne proxy /api/ai → OpenClaw
const { resolveTlsConfig, buildHttpsRedirect } = require('./server/tls-config.js');

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const ROOT = __dirname;
const TLS = resolveTlsConfig({ root: ROOT });
const HTTPS_PORT = Number(process.env.HTTPS_PORT || PORT);
const HTTP_REDIRECT_PORT = Number(process.env.HTTP_REDIRECT_PORT || (PORT + 1));
const PUBLIC_DIR = path.join(ROOT, 'public');
const DATA_DIR = path.join(ROOT, 'data');
const DB_PATH = path.join(DATA_DIR, 'stolarz.db');

fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT UNIQUE NOT NULL, pass TEXT NOT NULL, created_at INTEGER NOT NULL)');
db.exec('CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL, created_at INTEGER NOT NULL)');
db.exec('CREATE TABLE IF NOT EXISTS projects (id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, name TEXT NOT NULL, data TEXT NOT NULL, updated_at INTEGER NOT NULL)');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.wasm': 'application/wasm',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.hdr': 'application/octet-stream',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.glb': 'model/gltf-binary'
};

function makeSalt() { return crypto.randomBytes(16).toString('hex'); }
function hashPassword(password, salt) { return crypto.scryptSync(password, salt, 64).toString('hex'); }
function verifyPassword(password, stored) {
  const parts = String(stored).split(':');
  if (parts.length !== 2) return false;
  const a = Buffer.from(hashPassword(password, parts[0]), 'hex');
  const b = Buffer.from(parts[1], 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function makeToken() { return crypto.randomBytes(32).toString('hex'); }
function uuid() { return crypto.randomBytes(16).toString('hex'); }

const MAX_BODY_BYTES = 100 * 1024 * 1024; // 100 MB — GLB całej sceny z teksturami (base64) bywa duży

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    let done = false;
    const chunks = [];
    req.on('data', (c) => {
      if (done) return;
      size += c.length;
      if (size > MAX_BODY_BYTES) {
        done = true;
        const err = new Error('payload too large');
        err.statusCode = 413;
        reject(err);
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (done) return;
      done = true;
      try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); }
      catch (e) { const err = new Error('invalid json'); err.statusCode = 400; reject(err); }
    });
    req.on('error', (e) => { if (!done) { done = true; reject(e); } });
  });
}

function json(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body) });
  res.end(body);
}

function authUserId(req) {
  const h = req.headers['authorization'] || '';
  if (h.startsWith('Bearer ')) {
    const token = h.slice(7).trim();
    const row = db.prepare('SELECT user_id FROM sessions WHERE token = ?').get(token);
    if (row) return row.user_id;
  }
  return null;
}

function requireAuth(req, res) {
  const uid = authUserId(req);
  if (uid == null) { json(res, 401, { error: 'unauthorized' }); return null; }
  return uid;
}

function serveStatic(req, res, urlPath) {
  let p = decodeURIComponent(urlPath.split('?')[0]);
  if (p === '/' || p === '') p = '/index.html';
  let file = path.normalize(path.join(PUBLIC_DIR, p));
  if (!file.startsWith(PUBLIC_DIR)) { res.writeHead(403); res.end('forbidden'); return; }
  fs.readFile(file, (err, data) => {
    if (err) {
      if (p === '/index.html') { res.writeHead(404); res.end('index.html not found'); return; }
      res.writeHead(404); res.end('not found'); return;
    }
    const ext = path.extname(file).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-store', 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' });
    res.end(data);
  });
}

function now() { return Math.floor(Date.now() / 1000); }

async function handleApi(req, res, url) {
  const method = req.method;
  const pathname = url.pathname;

  // S650: lokalne proxy AI (OpenAI-compatible) → OpenClaw; bez wymagania logowania w Stolarzu (dev/lokalny agent).
  if (pathname === '/api/ai' || pathname === '/api/ai/chat') {
    if (method === 'GET') {
      const st = aiProxy.aiProxyStatus(process.env);
      if (!st.enabled) return json(res, 503, { enabled: false, error: { message: 'Local AI proxy is disabled (set OPENCLAW_AI_URL)', type: 'local_ai_disabled' }, code: 'local_ai_disabled' });
      return json(res, 200, { enabled: true, agent: st.agent, urlConfigured: st.urlConfigured, timeoutMs: st.timeoutMs });
    }
    if (method !== 'POST') return json(res, 405, { error: { message: 'method not allowed', type: 'invalid_request_error' }, code: 'invalid_request' });
    const b = await readBody(req);
    const out = await aiProxy.requestAiProxy(b, { env: process.env, fetchImpl: globalThis.fetch });
    return json(res, out.status, out.body);
  }

  // Auth endpoints
  if (pathname === '/api/register' && method === 'POST') {
    const b = await readBody(req);
    const u = String(b.username || '').trim();
    const pw = String(b.password || '');
    if (u.length < 2 || u.length > 40 || pw.length < 4) return json(res, 400, { error: 'invalid credentials (username 2-40 chars, password min 4)' });
    const exists = db.prepare('SELECT id FROM users WHERE username = ?').get(u);
    if (exists) return json(res, 409, { error: 'username taken' });
    const salt = makeSalt();
    db.prepare('INSERT INTO users (username, pass, created_at) VALUES (?, ?, ?)').run(u, salt + ':' + hashPassword(pw, salt), now());
    return json(res, 200, { ok: true });
  }

  if (pathname === '/api/login' && method === 'POST') {
    const b = await readBody(req);
    const u = String(b.username || '').trim();
    const pw = String(b.password || '');
    const user = db.prepare('SELECT id, pass FROM users WHERE username = ?').get(u);
    if (!user || !verifyPassword(pw, user.pass)) return json(res, 401, { error: 'invalid username or password' });
    const token = makeToken();
    db.prepare('INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)').run(token, user.id, now());
    return json(res, 200, { token, username: u });
  }

  if (pathname === '/api/logout' && method === 'POST') {
    const h = req.headers['authorization'] || '';
    if (h.startsWith('Bearer ')) db.prepare('DELETE FROM sessions WHERE token = ?').run(h.slice(7).trim());
    return json(res, 200, { ok: true });
  }

  // Authenticated
  const uid = requireAuth(req, res);
  if (uid == null) return;

  if (pathname === '/api/me' && method === 'GET') {
    const user = db.prepare('SELECT username FROM users WHERE id = ?').get(uid);
    return json(res, 200, { username: user ? user.username : null });
  }

  // Render offline (fotorealizm) przez Blendera (Cycles) — headless `blender -b`.
  if (pathname === '/api/render' && method === 'POST') {
    const b = await readBody(req);
    const glb = String(b.glb || '');
    if (!glb) return json(res, 400, { error: 'missing glb (base64)' });
    let buf;
    try { buf = Buffer.from(glb, 'base64'); } catch (e) { return json(res, 400, { error: 'invalid glb base64' }); }
    if (buf.length < 12 || buf.readUInt32LE(0) !== 0x46546c67) return json(res, 400, { error: 'not a valid GLB' });
    const tmpIn = path.join(os.tmpdir(), 'stolarz_render_' + Date.now() + '.glb');
    fs.writeFileSync(tmpIn, buf);
    try {
      const result = await render.renderWithBlender({
        input: tmpIn,
        width: Number(b.width) || 1920,
        height: Number(b.height) || 1080,
        samples: Number(b.samples) || 256,
        camera: b.camera || null,
        post: b.post || null,
        timeoutMs: Number(b.timeoutMs) || 900000
      });
      if (!result.ok) return json(res, 200, { ok: false, message: result.message });
      const png = fs.readFileSync(result.output);
      try { fs.unlinkSync(result.output); } catch (e) {}
      return json(res, 200, { ok: true, png: png.toString('base64') });
    } finally {
      try { fs.unlinkSync(tmpIn); } catch (e) {}
    }
  }

  if (pathname === '/api/projects' && method === 'GET') {
    const rows = db.prepare('SELECT id, name, updated_at FROM projects WHERE user_id = ? ORDER BY updated_at DESC').all(uid);
    return json(res, 200, rows.map((r) => ({ id: r.id, name: r.name, updatedAt: r.updated_at })));
  }

  if (pathname === '/api/project' && method === 'POST') {
    const b = await readBody(req);
    const name = String(b.name || 'Bez nazwy').slice(0, 200);
    const id = uuid();
    const data = JSON.stringify(b.data || {});
    db.prepare('INSERT INTO projects (id, user_id, name, data, updated_at) VALUES (?, ?, ?, ?, ?)').run(id, uid, name, data, now());
    return json(res, 200, { id });
  }

  const projMatch = pathname.match(/^\/api\/project\/([0-9a-f]{32})$/);
  if (projMatch) {
    const id = projMatch[1];
    const own = db.prepare('SELECT id FROM projects WHERE id = ? AND user_id = ?').get(id, uid);
    if (!own) return json(res, 404, { error: 'project not found' });
    if (method === 'GET') {
      const row = db.prepare('SELECT id, name, data, updated_at FROM projects WHERE id = ?').get(id);
      let data = {};
      try { data = JSON.parse(row.data); } catch (e) { data = {}; }
      return json(res, 200, { id: row.id, name: row.name, data, updatedAt: row.updated_at });
    }
    if (method === 'PUT') {
      const b = await readBody(req);
      const name = String(b.name || 'Bez nazwy').slice(0, 200);
      const data = JSON.stringify(b.data || {});
      db.prepare('UPDATE projects SET name = ?, data = ?, updated_at = ? WHERE id = ?').run(name, data, now(), id);
      return json(res, 200, { ok: true });
    }
    if (method === 'DELETE') {
      db.prepare('DELETE FROM projects WHERE id = ?').run(id);
      return json(res, 200, { ok: true });
    }
  }

  return json(res, 404, { error: 'not found' });
}

function lanIps() {
  const out = [];
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const n of nets[name]) {
      if (n && n.family === 'IPv4' && !n.internal) out.push(n.address);
    }
  }
  return out;
}

const requestHandler = async (req, res) => {
  let url;
  try {
    const proto = req.socket && req.socket.encrypted ? 'https' : 'http';
    url = new URL(req.url, proto + '://' + (req.headers.host || 'localhost'));
  } catch (e) {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('bad request');
    return;
  }
  try {
    if (url.pathname.startsWith('/api/')) {
      await handleApi(req, res, url);
    } else {
      serveStatic(req, res, url.pathname);
    }
  } catch (e) {
    const code = e && e.statusCode ? e.statusCode : 500;
    json(res, code, { error: String(e && e.message ? e.message : e) });
  }
};

if (TLS.enabled) {
  const https = require('https');
  const httpsOptions = { key: fs.readFileSync(TLS.keyPath), cert: fs.readFileSync(TLS.certPath) };
  const httpsServer = https.createServer(httpsOptions, requestHandler);
  const redirectServer = http.createServer((req, res) => {
    const target = buildHttpsRedirect(req.url || '/', req.headers.host, HTTPS_PORT);
    res.writeHead(301, { Location: target, 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Redirecting to ' + target + '\n');
  });
  httpsServer.listen(HTTPS_PORT, HOST, () => {
    console.log('Stolarz server running at https://localhost:' + HTTPS_PORT + ' (HTTPS; bind ' + HOST + ')');
    console.log('  cert: ' + TLS.certPath);
    console.log('  key:  ' + TLS.keyPath);
    console.log('  HTTP redirect: http://localhost:' + HTTP_REDIRECT_PORT + ' -> https://localhost:' + HTTPS_PORT);
    if (HOST === '0.0.0.0' || HOST === '::') {
      lanIps().forEach((ip) => {
        console.log('  LAN: https://' + ip + ':' + HTTPS_PORT);
        console.log('  LAN (HTTP->HTTPS): http://' + ip + ':' + HTTP_REDIRECT_PORT + ' -> https://' + ip + ':' + HTTPS_PORT);
      });
    }
  });
  redirectServer.listen(HTTP_REDIRECT_PORT, HOST, () => {
    console.log('Stolarz HTTP redirect listening on http://' + HOST + ':' + HTTP_REDIRECT_PORT + ' -> https://...:' + HTTPS_PORT);
  });
} else {
  if (process.env.HTTPS_KEY || process.env.HTTPS_CERT) {
    console.warn('HTTPS_KEY/HTTPS_CERT wskazane, ale plików brakuje — startuję po HTTP.');
  }
  const server = http.createServer(requestHandler);
  server.listen(PORT, HOST, () => {
    console.log('Stolarz server running at http://' + HOST + ':' + PORT);
    if (HOST === '0.0.0.0' || HOST === '::') {
      lanIps().forEach((ip) => console.log('  LAN: http://' + ip + ':' + PORT));
    }
  });
}
