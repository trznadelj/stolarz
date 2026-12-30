// S466: testy dla run-tests --changed (git diff main...HEAD -> powiązane testy) i statyczne sprawdzenie hooków.
// Nie uruchamia hooka (bez git commit w repo); testuje mapowanie/parsowanie git na repo i w temp repo.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { changedTestPlan, gitChangedFiles, discoverTests, gitExecutable } from '../run-tests.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const batch = discoverTests({ mode: 'batch' });

test('S466: zmieniony moduł kuchni mapuje testy kuchni (import/graf/nazwa)', () => {
  const plan = changedTestPlan({ root: ROOT, changedFiles: ['public/js/kitchen/kitchen-ui.js'] });
  assert.equal(plan.fallback, false, 'nie powinien być fallback: ' + plan.reason);
  assert.ok(plan.relTests.includes('scripts/tests/kitchen-undo.test.mjs'), 'kitchen-undo (import kitchen.js -> kitchen-ui.js)');
  assert.ok(plan.relTests.includes('scripts/tests/s118-kitchen.test.mjs'), 's118 (import kitchen.js)');
  assert.ok(plan.tests.every((f) => fs.existsSync(f)), 'wszystkie zwrócone testy istnieją');
});

test('S466: zmieniony test jest uruchamiany sam (bez pełnego batcha)', () => {
  const plan = changedTestPlan({ root: ROOT, changedFiles: ['scripts/tests/s118-kitchen.test.mjs'] });
  assert.equal(plan.fallback, false);
  assert.deepEqual(plan.relTests, ['scripts/tests/s118-kitchen.test.mjs']);
});

test('S466: plik spoza mapy -> fallback pełny batch', () => {
  const plan = changedTestPlan({ root: ROOT, changedFiles: ['public/js/nie-ma-takiego-pliku-zzz.js'] });
  assert.equal(plan.fallback, true, 'fallback gdy zmienionego pliku nie da się zmapować');
  assert.equal(plan.tests.length, batch.length, 'fallback = wszystkie testy batch');
  assert.match(plan.reason, /unmapped/);
});

test('S466: gitChangedFiles czyta git diff main...HEAD (temp repo) i plan mapuje nowy test', () => {
  const git = gitExecutable();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 's466-git-'));
  const g = (args) => spawnSync(git, args, { cwd: dir, encoding: 'utf8' });
  try {
    assert.equal(g(['init', '-q', '-b', 'main']).status, 0, 'git init');
    g(['config', 'user.email', 'test@example.com']);
    g(['config', 'user.name', 'test']);
    fs.writeFileSync(path.join(dir, 'README.md'), 'base\n');
    assert.equal(g(['add', '.']).status, 0);
    assert.equal(g(['commit', '-q', '-m', 'base']).status, 0, 'commit base');
    assert.equal(g(['checkout', '-q', '-b', 'feature']).status, 0);
    fs.mkdirSync(path.join(dir, 'public', 'js'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'scripts', 'tests'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'public', 'js', 'a.js'), 'export const a = 1;\n');
    fs.writeFileSync(path.join(dir, 'scripts', 'tests', 'a.test.mjs'), "import assert from 'node:assert/strict';\nimport { a } from '../../public/js/a.js';\nassert.equal(a, 1);\n");
    assert.equal(g(['add', '.']).status, 0);
    assert.equal(g(['commit', '-q', '-m', 'feature']).status, 0, 'commit feature');
    const changed = gitChangedFiles(dir, 'main');
    assert.deepEqual(changed, ['public/js/a.js', 'scripts/tests/a.test.mjs'], 'git diff main...HEAD');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('S466: git diff main...HEAD -> plan dla czystego zmienionego źródła (temp repo)', () => {
  const git = gitExecutable();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 's466-git2-'));
  const g = (args) => spawnSync(git, args, { cwd: dir, encoding: 'utf8' });
  try {
    assert.equal(g(['init', '-q', '-b', 'main']).status, 0);
    g(['config', 'user.email', 'test@example.com']);
    g(['config', 'user.name', 'test']);
    fs.writeFileSync(path.join(dir, 'README.md'), 'base\n');
    g(['add', '.']); g(['commit', '-q', '-m', 'base']);
    g(['checkout', '-q', '-b', 'feature']);
    fs.mkdirSync(path.join(dir, 'public', 'js'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'scripts', 'tests'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'public', 'js', 'a.js'), 'export const a = 1;\n');
    fs.writeFileSync(path.join(dir, 'scripts', 'tests', 'a.test.mjs'), "import assert from 'node:assert/strict';\nimport { a } from '../../public/js/a.js';\nassert.equal(a, 1);\n");
    g(['add', '.']); g(['commit', '-q', '-m', 'feature']);
    const plan = changedTestPlan({ root: dir, testsDir: path.join(dir, 'scripts', 'tests'), base: 'main' });
    assert.equal(plan.fallback, false, plan.reason);
    assert.deepEqual(plan.relTests, ['scripts/tests/a.test.mjs']);
    assert.deepEqual(plan.changedFiles, ['public/js/a.js', 'scripts/tests/a.test.mjs']);
    // brak zmian (main == HEAD) -> fallback pełny batch
    const empty = changedTestPlan({ root: dir, testsDir: path.join(dir, 'scripts', 'tests'), base: 'feature' });
    assert.equal(empty.fallback, true);
    assert.match(empty.reason, /no-changed-files/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('S466: hooki .githooks/pre-commit + commit-msg mają wymagane reguły (statycznie)', () => {
  const root = path.resolve(HERE, '../..');
  const pre = fs.readFileSync(path.join(root, '.githooks', 'pre-commit'), 'utf8');
  const msg = fs.readFileSync(path.join(root, '.githooks', 'commit-msg'), 'utf8');
  assert.match(pre, /SKIP_HOOKS/);
  for (const s of ['public/app.js', 'public/js/scene.js', 'public/js/templates.js', 'public/js/appliances.js', '5400', '5100', '2400', '3150', '--check', 'public/sw.js']) assert.ok(pre.includes(s), 'pre-commit: ' + s);
  assert.match(pre, /SKIP_HOOKS=1/);
  assert.match(msg, /public\/sw\.js/);
  assert.match(msg, /bump/);
  assert.match(msg, /SKIP_HOOKS/);
  for (const f of ['README.md', 'CONTRIBUTING.md']) {
    const doc = fs.readFileSync(path.join(root, f), 'utf8');
    assert.ok(doc.includes('git config core.hooksPath .githooks'), f + ': instrukcja core.hooksPath');
  }
});
