// S644: sharding testów na serwerze (batch) — podział plików na N shardów, równoległe procesy, agregacja summary.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  parseCliArgs, shardCountFor, shardConcurrencyFor, shardFiles, parseTestSummary, availableCores, discoverTests
} from '../run-tests.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const RUNNER = fs.readFileSync(path.join(ROOT, 'scripts/run-tests.mjs'), 'utf8');

test('S644: --shards w parseCliArgs i domyslny podzial wg rdzeni (max 4)', () => {
  assert.equal(parseCliArgs(['--batch', '--shards', '3']).shards, 3);
  assert.equal(parseCliArgs(['--batch', '--shards=5']).shards, 5);
  assert.equal(parseCliArgs(['--batch', '--shards', '0']).shards, null, '0 ignorowane');
  assert.equal(parseCliArgs(['--batch']).shards, null);
  assert.equal(parseCliArgs(['--batch', '--shards', '99']).shards, 16, 'clamp 16');
  // jawnie: liczba shardow ograniczona liczba plikow
  assert.equal(shardCountFor({ shards: 4 }, 100, {}), 4);
  assert.equal(shardCountFor({ shards: 4 }, 2, {}), 2);
  // env STOLARZ_TEST_SHARDS
  assert.equal(shardCountFor({}, 100, { STOLARZ_TEST_SHARDS: '3' }), 3);
  assert.equal(shardCountFor({}, 100, { STOLARZ_TEST_SHARDS: '1' }), 1);
  // malo plikow -> 1 shard (bez narzutu)
  assert.equal(shardCountFor({}, 3, {}), 1);
  // domyslnie: 1..4, nie wiecej niz ceil(n/8) i floor(rdzenie/2)
  const cores = availableCores();
  const auto = shardCountFor({}, 120, {});
  assert.ok(auto >= 1 && auto <= 4, 'auto shards 1..4: ' + auto);
  assert.equal(auto, Math.max(1, Math.min(4, Math.floor(cores / 2), Math.ceil(120 / 8))), 'auto = min(4, rdzenie/2, pliki/8)');
});

test('S644: shardConcurrencyFor — rownoleglosc node --test na shard (nie przeladowuje rdzeni)', () => {
  const cores = availableCores();
  const c = shardConcurrencyFor(4, {}, {});
  assert.ok(c >= 1 && c <= 4, 'domyslna koncurencja sharda 1..4: ' + c);
  assert.equal(c, Math.max(1, Math.min(4, Math.floor(cores / 4) || 1)));
  assert.equal(shardConcurrencyFor(4, {}, { STOLARZ_TEST_SHARD_CONCURRENCY: '2' }), 2);
  assert.equal(shardConcurrencyFor(2, { concurrency: 8 }, {}), 4, '--concurrency 8 / 2 shardy = 4');
  assert.equal(shardConcurrencyFor(4, { concurrency: 4 }, {}), 1, '--concurrency 4 / 4 shardy = 1');
});

test('S644: shardFiles — kazdy plik dokladnie raz, zrownowazone po rozmiarze, deterministyczne', () => {
  const files = discoverTests({ mode: 'batch' });
  assert.ok(files.length >= 20, 'jest wiele plikow testow: ' + files.length);
  const buckets = shardFiles(files, 4);
  assert.equal(buckets.length, 4);
  const flat = buckets.flat();
  assert.equal(flat.length, files.length, 'suma = liczba plikow');
  assert.equal(new Set(flat).size, files.length, 'bez duplikatow');
  assert.deepEqual(flat.slice().sort(), files.slice().sort(), 'ten sam zbior plikow');
  buckets.forEach((b, i) => assert.ok(b.length >= 1, 'shard ' + (i + 1) + ' niepusty'));
  // rownowazenie: roznica sum rozmiarow <= najwiekszy plik
  const bytes = (b) => b.reduce((s, f) => s + fs.statSync(f).size, 0);
  const sizes = buckets.map(bytes);
  const maxFile = Math.max(...files.map((f) => fs.statSync(f).size));
  assert.ok(Math.max(...sizes) - Math.min(...sizes) <= maxFile, 'obciazenie shardow zrownowazone (rozpietosc <= najwiekszy plik)');
  const again = shardFiles(files, 4);
  assert.deepEqual(again, buckets, 'deterministyczne');
  // 1 shard = wszystkie pliki
  assert.equal(shardFiles(files, 1)[0].length, files.length);
});

test('S644: parseTestSummary — sklada wyniki node --test (spec i TAP), brak summary = null', () => {
  const spec = 'some line\nℹ tests 12\nℹ suites 0\nℹ pass 11\nℹ fail 1\nℹ skipped 0\nℹ duration_ms 123.4\n';
  assert.deepEqual(parseTestSummary(spec), { tests: 12, pass: 11, fail: 1, skipped: 0, durationMs: 123.4 });
  const tap = '# tests 5\n# pass 5\n# fail 0\n# skipped 0\n# duration_ms 9\n';
  assert.deepEqual(parseTestSummary(tap), { tests: 5, pass: 5, fail: 0, skipped: 0, durationMs: 9 });
  assert.equal(parseTestSummary('brak podsumowania'), null);
  const ansi = '\u001b[34mℹ\u001b[39m tests 7\nℹ pass 7\nℹ fail 0\n';
  assert.equal(parseTestSummary(ansi).tests, 7, 'ANSI kolory nie przeszkadzaja');
});

test('S644: agregacja — runner drukuje sumaryczne ℹ tests/pass/fail/skipped/duration_ms na koncu (dla ci-branch.sh)', () => {
  assert.ok(RUNNER.includes('export function shardFiles'), 'eksport shardFiles');
  assert.ok(RUNNER.includes('export function parseTestSummary'), 'eksport parseTestSummary');
  assert.ok(RUNNER.includes("console.log('ℹ tests ' + totals.tests)"), 'summary: tests');
  assert.ok(RUNNER.includes("console.log('ℹ pass ' + totals.pass)"), 'summary: pass');
  assert.ok(RUNNER.includes("console.log('ℹ fail ' + aggFail)"), 'summary: fail');
  assert.ok(RUNNER.includes("console.log('ℹ skipped ' + totals.skipped)"), 'summary: skipped');
  assert.ok(RUNNER.includes("console.log('ℹ duration_ms ' + wallMs)"), 'summary: duration_ms');
  assert.ok(RUNNER.includes('return (failedShards || missing.length) ? 1 : 0;'), 'exit code z bledow shardow');
});

test('S644: CLI batch --shards 2 na dwoch lekkich testach — rownolegle shardy + agregat na koncu', () => {
  const env = Object.assign({}, process.env); delete env.NODE_TEST_CONTEXT; delete env.NODE_TEST_CONTEXT_CHILD; // S644: nested node --test nie moze dziedziczyc kontekstu test-runnera
  const res = spawnSync(process.execPath, ['scripts/run-tests.mjs', '--batch', '--only', 's524,s201', '--shards', '2', '--concurrency', '1'], { cwd: ROOT, encoding: 'utf8', timeout: 90000, env });
  assert.equal(res.status, 0, 'exit 0 (stderr: ' + String(res.stderr || '').slice(0, 300) + ')');
  const out = String(res.stdout || '');
  assert.match(out, /run-tests: sharding 2 plików → 2 shardów/, 'naglowek shardingu');
  assert.match(out, /--- shard 1\/2 \(1 plików\) ---/, 'shard 1');
  assert.match(out, /--- shard 2\/2 \(1 plików\) ---/, 'shard 2');
  const lastTests = out.lastIndexOf('ℹ tests ');
  const shard2 = out.indexOf('--- shard 2/2');
  assert.ok(lastTests > shard2, 'sumaryczne ℹ tests po wyjsciu shardow');
  const tail = out.slice(lastTests);
  assert.match(tail, /ℹ tests \d+\n/);
  assert.match(tail, /ℹ pass \d+\n/);
  assert.match(tail, /ℹ fail 0\n/);
  assert.match(tail, /ℹ duration_ms \d+/);
});
