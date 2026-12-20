import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { resolveTlsConfig, hostnameFromHostHeader, buildHttpsRedirect } = require('../../server/tls-config.js');

test('resolveTlsConfig: domyślnie .certs/key.pem + cert.pem → HTTPS dopiero gdy oba istnieją', () => {
  const root = path.resolve('C:/example/stolarz');
  const key = path.join(root, '.certs', 'key.pem');
  const cert = path.join(root, '.certs', 'cert.pem');
  const both = (p) => p === key || p === cert;
  const r = resolveTlsConfig({ root, env: {}, exists: both });
  assert.equal(r.enabled, true);
  assert.equal(r.keyPath, key);
  assert.equal(r.certPath, cert);
  assert.equal(resolveTlsConfig({ root, env: {}, exists: (p) => p === key }).enabled, false);
  assert.equal(resolveTlsConfig({ root, env: {}, exists: (p) => p === cert }).enabled, false);
  assert.equal(resolveTlsConfig({ root, env: {}, exists: () => false }).enabled, false);
  assert.equal(resolveTlsConfig({ root, env: { HTTPS: '0' }, exists: () => true }).enabled, false);
});

test('resolveTlsConfig: HTTPS_KEY/HTTPS_CERT z env (względne i absolutne)', () => {
  const root = path.resolve('C:/example/stolarz');
  const rel = resolveTlsConfig({ root, env: { HTTPS_KEY: 'certs/k.pem', HTTPS_CERT: 'certs/c.pem' }, exists: () => true });
  assert.equal(rel.enabled, true);
  assert.equal(rel.keyPath, path.resolve(root, 'certs/k.pem'));
  assert.equal(rel.certPath, path.resolve(root, 'certs/c.pem'));
  const abs = path.resolve('C:/tmp/abs-key.pem');
  const absR = resolveTlsConfig({ root, env: { HTTPS_KEY: abs, HTTPS_CERT: abs }, exists: () => true });
  assert.equal(absR.keyPath, abs);
  assert.equal(absR.certPath, abs);
});

test('redirect HTTP→HTTPS: zachowuje host/path/query, obsługuje IPv6', () => {
  assert.equal(hostnameFromHostHeader('192.0.2.10:3001'), '192.0.2.10');
  assert.equal(hostnameFromHostHeader('localhost:3001'), 'localhost');
  assert.equal(hostnameFromHostHeader('[::1]:3001'), '[::1]');
  assert.equal(hostnameFromHostHeader(''), 'localhost');
  assert.equal(buildHttpsRedirect('/index.html?a=1', '192.0.2.10:3001', 3000), 'https://192.0.2.10:3000/index.html?a=1');
  assert.equal(buildHttpsRedirect('foo', 'localhost:3001', 3000), 'https://localhost:3000/foo');
  assert.equal(buildHttpsRedirect('/x', '[::1]:3001', 3000), 'https://[::1]:3000/x');
});

test('HTTPS live: serwer startuje po HTTPS i HTTP 301 → HTTPS (jeśli .certs istnieje)', { skip: !existsSync(path.join(ROOT, '.certs', 'cert.pem')) || !existsSync(path.join(ROOT, '.certs', 'key.pem')) }, async () => {
  const freePort = () => new Promise((resolve, reject) => {
    const s = net.createServer();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
  });
  const httpsPort = await freePort();
  let redirPort = await freePort();
  if (redirPort === httpsPort) redirPort = await freePort();
  const child = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: Object.assign({}, process.env, { PORT: String(httpsPort), HTTP_REDIRECT_PORT: String(redirPort), HOST: '127.0.0.1' }),
    stdio: 'ignore'
  });
  try {
    let ready = false;
    for (let i = 0; i < 60; i++) {
      try {
        await new Promise((resolve, reject) => {
          const q = https.request({ host: '127.0.0.1', port: httpsPort, path: '/', rejectUnauthorized: false, method: 'HEAD' }, (r) => { r.resume(); r.statusCode ? resolve() : reject(new Error('status')); });
          q.on('error', reject); q.end();
        });
        ready = true;
        break;
      } catch (e) {}
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.ok(ready, 'HTTPS powinien wystartować');
    const root = await new Promise((resolve, reject) => {
      const q = https.request({ host: '127.0.0.1', port: httpsPort, path: '/index.html', rejectUnauthorized: false, method: 'HEAD' }, (r) => {
        resolve({ status: r.statusCode, coop: r.headers['cross-origin-opener-policy'], coep: r.headers['cross-origin-embedder-policy'] });
        r.resume();
      });
      q.on('error', reject); q.end();
    });
    assert.equal(root.status, 200);
    assert.equal(root.coop, 'same-origin');
    assert.equal(root.coep, 'require-corp');
    const redir = await new Promise((resolve, reject) => {
      const q = http.request({ host: '127.0.0.1', port: redirPort, path: '/foo?x=1', method: 'GET' }, (r) => {
        resolve({ status: r.statusCode, location: r.headers.location });
        r.resume();
      });
      q.on('error', reject); q.end();
    });
    assert.equal(redir.status, 301);
    assert.equal(redir.location, 'https://127.0.0.1:' + httpsPort + '/foo?x=1');
  } finally {
    try { child.kill(); } catch (e) {}
  }
});
