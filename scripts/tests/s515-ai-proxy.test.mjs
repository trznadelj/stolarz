import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PROXY = path.join(ROOT, 'scripts/ai-proxy.mjs');

function freePort() {
  return new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
}
async function waitHealth(port, ms = 8000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try { const r = await fetch('http://127.0.0.1:' + port + '/health'); if (r.ok) return await r.json(); } catch (e) {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('proxy nie wystartowal');
}

test('S515: ai-proxy (dry) — chat/completions, CORS, bledy', async (t) => {
  const port = await freePort();
  const child = spawn(process.execPath, [PROXY, '--dry', '--port', String(port), '--session', 'dev3d'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(() => { try { child.kill(); } catch (e) {} });
  const health = await waitHealth(port);
  assert.equal(health.ok, true);
  assert.equal(health.dry, true);

  const body = { model: 'openclaw', messages: [{ role: 'system', content: 'sys' }, { role: 'user', content: 'Cześć, zrób szafkę 600x2000' }] };
  const r = await fetch('http://127.0.0.1:' + port + '/v1/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer x' }, body: JSON.stringify(body) });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('access-control-allow-origin'), '*');
  const j = await r.json();
  assert.equal(j.object, 'chat.completion');
  assert.equal(j.choices[0].message.role, 'assistant');
  assert.match(j.choices[0].message.content, /szafkę 600x2000/);
  assert.equal(j.model, 'openclaw');

  const opt = await fetch('http://127.0.0.1:' + port + '/v1/chat/completions', { method: 'OPTIONS' });
  assert.equal(opt.status, 204);
  assert.equal(opt.headers.get('access-control-allow-origin'), '*');
  assert.match(opt.headers.get('access-control-allow-methods') || '', /POST/);

  const bad = await fetch('http://127.0.0.1:' + port + '/v1/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: 'x', messages: [{ role: 'system', content: 'only system' }] }) });
  assert.equal(bad.status, 400);
  const bj = await bad.json();
  assert.ok(bj.error && bj.error.message);

  const models = await fetch('http://127.0.0.1:' + port + '/v1/models');
  assert.equal(models.status, 200);
  const mj = await models.json();
  assert.equal(mj.object, 'list');
  assert.ok(Array.isArray(mj.data) && mj.data.length >= 1);
});

test('S515: ai-proxy — alias i --session-key w argach CLI', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync(PROXY, 'utf8');
  assert.match(src, /'--session-key'/);
  assert.match(src, /'--message-file'/);
  assert.match(src, /'--json'/);
  assert.match(src, /'--timeout'/);
  assert.match(src, /Access-Control-Allow-Origin/);
});
