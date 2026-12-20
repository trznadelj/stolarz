import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const port = srv.address().port;
      srv.close(() => resolve(port));
    });
  });
}

test('server.js: poprawne Content-Type dla .mjs i .wasm (transformers.js)', async () => {
  const port = await freePort();
  const base = 'http://127.0.0.1:' + port;
  const child = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: Object.assign({}, process.env, { PORT: String(port), HOST: '127.0.0.1', HTTPS: '0' }),
    stdio: 'ignore'
  });
  try {
    let ready = false;
    for (let i = 0; i < 80; i++) {
      try {
        const r = await fetch(base + '/');
        if (r.ok) { ready = true; break; }
      } catch (e) {}
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.ok(ready, 'serwer powinien wystartować na wolnym porcie');
    const rootRes = await fetch(base + '/');
    assert.equal(rootRes.headers.get('cross-origin-opener-policy'), 'same-origin');
    assert.equal(rootRes.headers.get('cross-origin-embedder-policy'), 'require-corp');

    const mjs = await fetch(base + '/vendor/transformers/ort-wasm-simd-threaded.jsep.mjs', { method: 'HEAD' });
    assert.equal(mjs.status, 200);
    const mjsType = mjs.headers.get('content-type') || '';
    assert.match(mjsType, /text\/javascript/);

    const wasm = await fetch(base + '/vendor/transformers/ort-wasm-simd-threaded.jsep.wasm', { method: 'HEAD' });
    assert.equal(wasm.status, 200);
    const wasmType = wasm.headers.get('content-type') || '';
    assert.equal(wasmType, 'application/wasm');
  } finally {
    try { child.kill(); } catch (e) {}
  }
});
