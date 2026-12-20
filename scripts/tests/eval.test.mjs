import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

test('eval-ai: zbiór 150–250 zdań i 100% reguł', () => {
  const file = path.join(ROOT, 'scripts/eval/commands.jsonl');
  const raw = fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean);
  assert.ok(raw.length >= 150 && raw.length <= 250, 'rozmiar zbioru: ' + raw.length);
  const rows = raw.map((l) => JSON.parse(l));
  const ids = new Set(rows.map((r) => r.id));
  const texts = new Set(rows.map((r) => r.text + '|' + JSON.stringify(r.context || {})));
  assert.equal(ids.size, rows.length, 'unikalne id');
  assert.equal(texts.size, rows.length, 'unikalne teksty+kontekst');
  for (const r of rows) assert.ok(r.expect && r.expect.intent, 'expect.intent w ' + r.id);
  const out = execFileSync(process.execPath, ['--import', './scripts/tests/register-loader.mjs', 'scripts/eval-ai.mjs', '--json'], { cwd: ROOT, encoding: 'utf8' });
  const rep = JSON.parse(out);
  assert.equal(rep.mode, 'rules');
  assert.equal(rep.failures, 0);
  assert.equal(rep.intentAccuracy, 1);
  assert.equal(rep.exactAccuracy, 1);
});
