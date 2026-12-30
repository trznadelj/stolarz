// S492: test logiki flag devtech — run-tests --update (goldeny), timeouty, SKIP_BATCH/--full, remote-run timeout/baseline.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  parseCliArgs, updateGoldensEnv, buildTestNodeArgs, overallTimeoutMs, caseTimeoutMs,
  discoverTests, SKIP_BATCH, SKIP_FAST
} from '../run-tests.mjs';
import { assertGolden, goldenFile, normalizeGolden, goldenText } from './goldens.mjs';
import {
  parseRemoteArgs, buildRemoteCommand, sshTimeoutMs, evaluateCiOutcome, parseCiSummary
} from '../remote-run.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const TESTS_DIR = path.join(ROOT, 'scripts', 'tests');

test('S492: parseCliArgs — tryby, --update/--update-goldens, --full/--include-skipped, --list', () => {
  assert.deepEqual(parseCliArgs(['--fast']), { mode: 'fast', changed: false, list: false, update: false, includeSkipped: false, only: [], concurrency: null, shards: null, help: false });
  assert.equal(parseCliArgs(['--batch']).mode, 'batch');
  assert.equal(parseCliArgs(['--browser']).mode, 'browser');
  assert.equal(parseCliArgs(['--changed']).mode, 'changed');
  assert.equal(parseCliArgs(['--fast', '--update']).update, true);
  assert.equal(parseCliArgs(['--fast', '--update-goldens']).update, true);
  assert.equal(parseCliArgs(['--fast']).update, false);
  assert.equal(parseCliArgs(['--batch', '--full']).includeSkipped, true);
  assert.equal(parseCliArgs(['--batch', '--include-skipped']).includeSkipped, true);
  assert.equal(parseCliArgs(['--batch']).includeSkipped, false);
  assert.equal(parseCliArgs(['--list']).list, true);
});

test('S492: updateGoldensEnv ustawia STOLARZ_UPDATE_GOLDENS tylko z --update', () => {
  const on = updateGoldensEnv(parseCliArgs(['--fast', '--update']), { FOO: '1' });
  assert.equal(on.STOLARZ_UPDATE_GOLDENS, '1');
  assert.equal(on.FOO, '1');
  const off = updateGoldensEnv(parseCliArgs(['--fast']), { FOO: '1' });
  assert.equal(off.STOLARZ_UPDATE_GOLDENS, undefined);
  assert.equal(off.FOO, '1');
});

test('S492: timeouty — argumenty node --test i limity (env/opts)', () => {
  const args = buildTestNodeArgs([path.join(TESTS_DIR, 'a.test.mjs')], { root: ROOT, caseTimeoutMs: 12345 });
  assert.ok(args.includes('--test-timeout=12345'), 'jest --test-timeout');
  assert.ok(args.includes('scripts/tests/a.test.mjs'), 'ścieżka względna do root');
  assert.equal(overallTimeoutMs({ timeoutMs: 9876 }), 9876);
  assert.equal(caseTimeoutMs({ caseTimeoutMs: 555 }), 555);
  const old = { total: process.env.STOLARZ_TEST_TIMEOUT_MS, kase: process.env.STOLARZ_TEST_CASE_TIMEOUT_MS };
  try {
    process.env.STOLARZ_TEST_TIMEOUT_MS = '4321';
    process.env.STOLARZ_TEST_CASE_TIMEOUT_MS = '777';
    assert.equal(overallTimeoutMs({}), 4321);
    assert.equal(caseTimeoutMs({}), 777);
    process.env.STOLARZ_TEST_TIMEOUT_MS = '0';
    process.env.STOLARZ_TEST_CASE_TIMEOUT_MS = '-5';
    assert.equal(overallTimeoutMs({}), 1800000, 'domyślny limit ogólny 30 min');
    assert.equal(caseTimeoutMs({}), 300000, 'domyślny limit testu 5 min');
  } finally {
    if (old.total == null) delete process.env.STOLARZ_TEST_TIMEOUT_MS; else process.env.STOLARZ_TEST_TIMEOUT_MS = old.total;
    if (old.kase == null) delete process.env.STOLARZ_TEST_CASE_TIMEOUT_MS; else process.env.STOLARZ_TEST_CASE_TIMEOUT_MS = old.kase;
  }
});

test('S492: SKIP_BATCH — kruche testy poza batchem (pliki zostają), --full je włącza', () => {
  assert.ok(Array.isArray(SKIP_BATCH) || Array.isArray([...SKIP_BATCH]));
  assert.ok(SKIP_BATCH.includes('vr-frame.test.mjs'), 'vr-frame (@browser/fake WebXR) na liście skip batch');
  assert.ok(SKIP_BATCH.includes('https.test.mjs') && SKIP_BATCH.includes('mime.test.mjs'), 'testy spawnujące serwer/porty na liście skip batch');
  assert.ok(SKIP_FAST.includes('https.test.mjs'), 'SKIP_FAST nadal zawiera https (batch skip to osobna lista)');
  for (const n of SKIP_BATCH) assert.ok(fs.existsSync(path.join(TESTS_DIR, n)), 'plik nie jest usunięty: ' + n);
  const batch = discoverTests({ mode: 'batch' });
  const rel = batch.map((f) => path.basename(f));
  for (const n of SKIP_BATCH) assert.ok(!rel.includes(n), 'batch pomija ' + n);
  const full = discoverTests({ mode: 'batch', includeSkipped: true });
  const relFull = full.map((f) => path.basename(f));
  for (const n of SKIP_BATCH) assert.ok(relFull.includes(n), '--full włącza ' + n);
  assert.ok(full.length > batch.length, 'full > batch');
});

test('S492: remote-run — flagi timeout/baseline, komenda zdalna i ocena wyniku (baseline FAIL)', () => {
  const o = parseRemoteArgs(['test:batch', '--timeout', '600', '--update-baseline', '--tail', '5'], {});
  assert.deepEqual({ task: o.task, ref: o.ref, tail: o.tail, timeout: o.timeout, updateBaseline: o.updateBaseline }, { task: 'test:batch', ref: 'ci-work', tail: 5, timeout: 600, updateBaseline: true });
  assert.equal(parseRemoteArgs([], { STOLARZ_CI_TIMEOUT: '900' }).timeout, 900);
  assert.equal(parseRemoteArgs([], {}).timeout, 1800);
  assert.throws(() => parseRemoteArgs(['--timeout', '0'], {}), /timeout/);
  assert.throws(() => parseRemoteArgs(['--timeout', 'abc'], {}), /timeout/);
  assert.throws(() => parseRemoteArgs(['--branch', '../x'], {}), /ref/);
  const cmd = buildRemoteCommand(o, { STOLARZ_CI_WAIT: '77' });
  assert.ok(cmd.includes('CI_TASK=test:batch'));
  assert.ok(cmd.includes('CI_TIMEOUT=600'));
  assert.ok(cmd.includes('CI_BASELINE_UPDATE=1'));
  assert.ok(cmd.includes('flock -w 77 '));
  assert.ok(cmd.includes('ci-branch.sh ci-work'));
  assert.ok(cmd.includes('tail -n 5 '));
  assert.equal(sshTimeoutMs(o, { STOLARZ_CI_WAIT: '77' }), (600 + 77 + 180) * 1000);

  const okOut = [
    '=== CI EXIT=0 2026-12-28T18:00:00+01:00',
    '=== CI SUMMARY {"task":"test:batch","commit":"abc1234","tests":300,"pass":300,"fail":0,"skipped":0,"durationMs":12345}',
    '=== CI BASELINE ok'
  ].join('\n');
  const okRes = evaluateCiOutcome(okOut);
  assert.equal(okRes.ok, true);
  assert.equal(okRes.exitCode, 0);
  assert.equal(okRes.baselineFail, false);
  assert.equal(okRes.summary.tests, 300);
  assert.equal(okRes.summary.durationMs, 12345);
  assert.deepEqual(parseCiSummary(okOut), okRes.summary);

  const failBase = okOut.replace('=== CI BASELINE ok', '=== CI BASELINE FAIL tests 250<300');
  const fb = evaluateCiOutcome(failBase);
  assert.equal(fb.exitCode, 0);
  assert.equal(fb.baselineFail, true);
  assert.equal(fb.ok, false, 'baseline FAIL przy EXIT=0 => wynik nieok');

  const failCi = okOut.replace('=== CI EXIT=0', '=== CI EXIT=1').replace('=== CI BASELINE ok', '=== CI BASELINE updated (baseline-test_batch.json)');
  assert.equal(evaluateCiOutcome(failCi).ok, false);
  assert.equal(evaluateCiOutcome('').ok, false);
  assert.equal(evaluateCiOutcome('').exitCode, null);
  assert.equal(parseCiSummary('brak'), null);
});

test('S492: goldeny — --update zapisuje, bez --update porównuje, różnica failuje, normalizacja CRLF', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 's492-gold-'));
  const env = { STOLARZ_GOLDENS_DIR: dir };
  try {
    assert.throws(() => assertGolden('a.json', { x: 1 }, { env }), /brak pliku/);
    const w = assertGolden('a.json', { x: 1 }, { env, update: true });
    assert.equal(w.updated, true);
    assert.equal(fs.readFileSync(path.join(dir, 'a.json'), 'utf8'), JSON.stringify({ x: 1 }, null, 2) + '\n');
    const c = assertGolden('a.json', { x: 1 }, { env });
    assert.equal(c.updated, false);
    assert.throws(() => assertGolden('a.json', { x: 2 }, { env }), /niezgodny/);
    assertGolden('a.json', { x: 2 }, { env, update: true });
    assert.doesNotThrow(() => assertGolden('a.json', { x: 2 }, { env }));
    // env STOLARZ_UPDATE_GOLDENS=1 (jak z run-tests --update)
    assertGolden('b.txt', 'hello\r\nworld', { env: Object.assign({}, env, { STOLARZ_UPDATE_GOLDENS: '1' }) });
    assert.equal(fs.readFileSync(path.join(dir, 'b.txt'), 'utf8'), 'hello\nworld\n');
    assert.doesNotThrow(() => assertGolden('b.txt', 'hello\nworld', { env }));
    assert.equal(normalizeGolden('x\r\n'), 'x\n');
    assert.equal(goldenText({ a: 1 }), '{\n  "a": 1\n}\n');
    assert.throws(() => goldenFile('../evil', env), /nieprawidłowa/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
