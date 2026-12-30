import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const conf = fs.readFileSync(path.join(ROOT, 'deploy/staging/nginx/default.conf'), 'utf8');
const blocks = conf.split(/server\s*\{/).slice(1);

test('S504: konfiguracja stagingu ma gzip w kazdym bloku server', () => {
  assert.ok(blocks.length >= 2, 'oczekiwane 2 bloki server (80 i 443)');
  for (const b of blocks) {
    assert.match(b, /gzip\s+on;/, 'gzip on w bloku server');
    assert.match(b, /gzip_vary\s+on;/);
    assert.match(b, /gzip_proxied\s+any;/);
    assert.match(b, /gzip_min_length\s+256;/);
    const m = b.match(/gzip_types\s+([^;]+);/);
    assert.ok(m, 'gzip_types w bloku server');
    for (const t of ['text/css', 'text/javascript', 'application/javascript', 'application/json', 'image/svg+xml']) {
      assert.ok(m[1].split(/\s+/).includes(t), 'gzip_types zawiera ' + t);
    }
    assert.ok(!m[1].split(/\s+/).includes('text/html'), 'text/html jest domyslne (duplicate warning)');
  }
});

test('S504: staging ma http2 na 443 i fallback SPA', () => {
  assert.match(conf, /listen\s+443\s+ssl;/);
  assert.match(conf, /http2\s+on;/);
  assert.match(conf, /location\s+\/\s*\{\s*try_files\s+\$uri\s+\$uri\/\s+\/index\.html;\s*\}/);
});

test('S504: stage-deploy.sh sprawdza gzip po wdrozeniu', () => {
  const sh = fs.readFileSync(path.join(ROOT, 'deploy/staging/stage-deploy.sh'), 'utf8');
  assert.match(sh, /Accept-Encoding:\s*gzip/);
  assert.match(sh, /Content-Encoding|content-encoding/);
  assert.match(sh, /GZIP FAIL/);
});

test('S504: stage-verify.sh sprawdza Content-Encoding', () => {
  const sh = fs.readFileSync(path.join(ROOT, 'deploy/staging/stage-verify.sh'), 'utf8');
  assert.match(sh, /Accept-Encoding:\s*gzip/);
  for (const f of ['index.html', 'app.js', 'style.css', 'manifest.json']) assert.ok(sh.includes(f), f);
});
