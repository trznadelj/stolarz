import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  parseCliArgs, compileOnlyPatterns, matchesOnly, discoverTests, buildTestNodeArgs, changedTestPlan
} from '../run-tests.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');

test('S546: --only — parsowanie i dopasowanie (substring, lista po przecinku, /regex/)', () => {
  const a = parseCliArgs(['--only', 's524, s540', '--list']);
  assert.deepEqual(a.only, ['s524, s540']);
  assert.equal(parseCliArgs(['--only=/kitchen/']).only[0], '/kitchen/');
  assert.deepEqual(compileOnlyPatterns(['s524,s540']), ['s524', 's540']);
  assert.ok(compileOnlyPatterns(['/kitchen/i'])[0] instanceof RegExp);
  assert.equal(matchesOnly('scripts/tests/s524-szkic.test.mjs', compileOnlyPatterns(['s524'])), true);
  assert.equal(matchesOnly('scripts/tests/s524-szkic.test.mjs', compileOnlyPatterns(['S524'])), true, 'bez wzgledu na wielkosc liter');
  assert.equal(matchesOnly('scripts/tests/s524-szkic.test.mjs', compileOnlyPatterns(['s540'])), false);
  assert.equal(matchesOnly('scripts/tests/kitchen-undo.test.mjs', compileOnlyPatterns(['/kitchen/'])), true);
  assert.equal(matchesOnly('scripts/tests/bom.test.mjs', compileOnlyPatterns(['/^bom\\./'])), true);
});

test('S546: --only szuka we WSZYSTKICH testach (tez SKIP_FAST/SKIP_BATCH/@browser) i zawęża listę', () => {
  const one = discoverTests({ mode: 'fast', only: ['s524'] });
  assert.equal(one.length, 1);
  assert.match(path.basename(one[0]), /^s524-/);
  const skipped = discoverTests({ mode: 'fast', only: ['s133'] }).map((f) => path.basename(f));
  assert.ok(skipped.includes('s133-catalog.test.mjs'), 's133 jest w SKIP_FAST, a --only go znajduje');
  const browser = discoverTests({ mode: 'fast', only: ['vr-frame'] }).map((f) => path.basename(f));
  assert.ok(browser.includes('vr-frame.test.mjs'), '@browser test dostepny przez --only');
  assert.equal(discoverTests({ mode: 'fast', only: ['nie-ma-takiego-trzydziestu'] }).length, 0);
  // bez --only: bez zmian (fast nie zawiera SKIP_FAST)
  assert.ok(!discoverTests({ mode: 'fast' }).map((f) => path.basename(f)).includes('s133-catalog.test.mjs'));
});

test('S546: --concurrency — domyslnie 4, env STOLARZ_TEST_CONCURRENCY i --concurrency N', () => {
  assert.equal(parseCliArgs(['--batch', '--concurrency', '8']).concurrency, 8);
  assert.equal(parseCliArgs(['--concurrency=12']).concurrency, 12);
  assert.equal(parseCliArgs(['--fast']).concurrency, null);
  const files = [path.join(ROOT, 'scripts/tests/s524-szkic-po-f5-nie-przyklad.test.mjs')];
  const old = process.env.STOLARZ_TEST_CONCURRENCY;
  try {
    delete process.env.STOLARZ_TEST_CONCURRENCY;
    assert.ok(buildTestNodeArgs(files, {}).includes('--test-concurrency=4'));
    process.env.STOLARZ_TEST_CONCURRENCY = '8';
    assert.ok(buildTestNodeArgs(files, {}).includes('--test-concurrency=8'));
    assert.ok(buildTestNodeArgs(files, { concurrency: 2 }).includes('--test-concurrency=2'), 'opts wygrywa z env');
    assert.ok(buildTestNodeArgs(files, { concurrency: 999 }).includes('--test-concurrency=32'), 'clamp max 32');
    assert.ok(buildTestNodeArgs(files, { concurrency: 0 }).includes('--test-concurrency=4'), '0 -> domyslne 4');
  } finally { if (old === undefined) delete process.env.STOLARZ_TEST_CONCURRENCY; else process.env.STOLARZ_TEST_CONCURRENCY = old; }
});

test('S546: --changed — zmiany tylko w docs/README nie wymuszaja pelnego batcha; kod mapuje sie jak dotad', () => {
  const docs = changedTestPlan({ root: ROOT, changedFiles: ['docs/ROADMAP.md', 'README.md'] });
  assert.equal(docs.fallback, false, 'docs-only nie jest fallbackiem: ' + docs.reason);
  assert.equal(docs.tests.length, 0);
  assert.match(docs.reason, /ignored/);
  const code = changedTestPlan({ root: ROOT, changedFiles: ['public/js/props.js'] });
  assert.equal(code.fallback, false, code.reason);
  assert.ok(code.relTests.length > 0, 'props.js mapuje testy');
  const unknown = changedTestPlan({ root: ROOT, changedFiles: ['public/js/nie-ma-takiego-pliku-zzz.js'] });
  assert.equal(unknown.fallback, true);
  assert.match(unknown.reason, /unmapped/);
});

test('S546: CLI — --only z --list (pojedynczy plik, wzorzec, brak trafien)', () => {
  const run = (args) => spawnSync(process.execPath, ['scripts/run-tests.mjs'].concat(args), { cwd: ROOT, encoding: 'utf8' });
  const one = run(['--only', 's524', '--list']);
  assert.equal(one.status, 0);
  assert.match(one.stdout, /s524-szkic-po-f5-nie-przyklad\.test\.mjs/);
  assert.match(one.stdout, /#1 \(fast\)/);
  const many = run(['--only', '/kitchen/', '--list']);
  assert.equal(many.status, 0);
  const n = Number((many.stdout.match(/#(\d+) \(fast\)/) || [])[1]);
  assert.ok(n >= 5, 'wzorzec /kitchen/ pasuje do wielu testow, jest ' + n);
  const none = run(['--only', 'nie-ma-takiego-trzydziestu', '--list']);
  assert.equal(none.status, 0);
  assert.match(none.stdout, /#0/);
  const bad = run(['--only', 'nie-ma-takiego-trzydziestu']);
  assert.equal(bad.status, 1, 'brak trafien w biegu = blad 1');
  assert.match(bad.stderr, /nie pasuje/);
});
