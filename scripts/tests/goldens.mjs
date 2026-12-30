// S492: goldeny (snapshoty) dla testów Node — z aktualizacją przez `run-tests.mjs --update`.
// Użycie w teście:
//   import { assertGolden } from './goldens.mjs';
//   test('...', () => assertGolden('moj-golden.json', { a: 1 }));
// Aktualizacja: node scripts/run-tests.mjs --fast --update  (albo STOLARZ_UPDATE_GOLDENS=1)
// Pliki trafiają do scripts/tests/goldens/ (lub STOLARZ_GOLDENS_DIR).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const GOLDENS_DIR = path.join(HERE, 'goldens');

export function isUpdateGoldens(env) {
  return String((env || process.env).STOLARZ_UPDATE_GOLDENS || '') === '1';
}

export function normalizeGolden(value) {
  return String(value).replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\n*$/, '') + '\n';
}

export function goldenText(actual) {
  if (typeof actual === 'string') return normalizeGolden(actual);
  return normalizeGolden(JSON.stringify(actual, null, 2));
}

export function goldensDir(env) {
  return (env || process.env).STOLARZ_GOLDENS_DIR || GOLDENS_DIR;
}

export function goldenFile(name, env) {
  const clean = String(name || '').replace(/\\/g, '/');
  if (!clean || clean.startsWith('/') || clean.split('/').includes('..')) throw new Error('goldens: nieprawidłowa nazwa ' + name);
  const dir = goldensDir(env);
  const file = path.resolve(dir, clean);
  if (!file.startsWith(path.resolve(dir) + path.sep)) throw new Error('goldens: nazwa poza katalogiem ' + name);
  return file;
}

// Porównuje actual z goldenem; w trybie --update nadpisuje plik. Zwraca { updated, file }.
export function assertGolden(name, actual, opts) {
  const o = opts || {};
  const env = o.env || process.env;
  const update = o.update != null ? !!o.update : isUpdateGoldens(env);
  const file = o.file || goldenFile(name, env);
  const text = goldenText(actual);
  if (update) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text, 'utf8');
    return { updated: true, file };
  }
  let expected = null;
  try { expected = fs.readFileSync(file, 'utf8'); } catch (e) {}
  if (expected == null) {
    throw new Error('golden: brak pliku ' + name + ' (' + file + ') — uruchom: node scripts/run-tests.mjs --update');
  }
  const exp = normalizeGolden(expected);
  if (exp !== text) {
    const el = exp.split('\n'), al = text.split('\n');
    let i = 0;
    while (i < el.length && i < al.length && el[i] === al[i]) i++;
    throw new Error('golden: niezgodny ' + name + ' (linia ' + (i + 1) + ')\n  oczekiwano: ' + JSON.stringify((el[i] || '').slice(0, 200)) + '\n  jest:       ' + JSON.stringify((al[i] || '').slice(0, 200)) + '\n  Odśwież: node scripts/run-tests.mjs --update');
  }
  return { updated: false, file };
}

export function readGolden(name, env) {
  const file = goldenFile(name, env);
  return fs.readFileSync(file, 'utf8');
}
