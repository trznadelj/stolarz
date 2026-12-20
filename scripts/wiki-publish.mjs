#!/usr/bin/env node
// Publikacja stron wiki z docs/wiki/*.md do repozytorium GitHub Wiki.
// Skrypt tylko klonuje repo wiki do katalogu tymczasowego i kopiuje strony — NIE robi pusha.
// Uzycie: node scripts/wiki-publish.mjs [--out <katalog>]
// Zmienne: GIT_BIN (sciezka do git), WIKI_URL (domyslnie https://github.com/trznadelj/stolarz.wiki.git)
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const srcDir = path.join(repoRoot, 'docs', 'wiki');
const wikiUrl = process.env.WIKI_URL || 'https://github.com/trznadelj/stolarz.wiki.git';

function argValue(flag) {
  const i = process.argv.indexOf(flag);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : null;
}
const outDir = path.resolve(argValue('--out') || path.join(os.tmpdir(), 'stolarz-wiki'));

function gitExecutable() {
  if (process.env.GIT_BIN) return process.env.GIT_BIN;
  if (process.platform === 'win32') {
    const bundled = 'C:/openclaw/tools/git/cmd/git.exe';
    if (fs.existsSync(bundled)) return bundled;
  }
  return 'git';
}
const GIT = gitExecutable();

function runGit(args, { timeout = 60000 } = {}) {
  const res = spawnSync(GIT, args, {
    cwd: repoRoot,
    stdio: 'pipe',
    encoding: 'utf8',
    timeout,
    env: { ...process.env, GIT_TERMINAL_PROMPT: process.env.GIT_TERMINAL_PROMPT ?? '0' },
  });
  return { ...res, stdout: res.stdout || '', stderr: res.stderr || '' };
}

function die(msg, details) {
  console.error('\n[x] ' + msg);
  if (details) console.error(String(details).trim());
  process.exit(1);
}

if (!fs.existsSync(srcDir)) die('Brak katalogu docs/wiki.');
const pages = fs.readdirSync(srcDir).filter((f) => f.toLowerCase().endsWith('.md')).sort();
if (!pages.length) die('docs/wiki nie zawiera stron .md.');

console.log('Zrodlo:           ' + srcDir + ' (' + pages.length + ' stron)');
console.log('Repo wiki:        ' + wikiUrl);
console.log('Katalog docelowy: ' + outDir);

const isRepo = fs.existsSync(path.join(outDir, '.git'));
if (isRepo) {
  console.log('\nKatalog juz istnieje — aktualizuje (git pull --ff-only)...');
  const pull = runGit(['-C', outDir, 'pull', '--ff-only'], { timeout: 30000 });
  if (pull.status !== 0) {
    die('git pull w ' + outDir + ' nie powiodl sie.', pull.error ? pull.error.message : (pull.stderr || pull.stdout));
  }
} else {
  if (fs.existsSync(outDir) && fs.readdirSync(outDir).length > 0) {
    die('Katalog docelowy istnieje i nie jest pusty ani nie jest repo git: ' + outDir + '\nUzyj --out <inny-katalog> albo usun go recznie.');
  }
  console.log('\nKlonuje repo wiki do katalogu tymczasowego...');
  const clone = runGit(['clone', '--depth', '1', wikiUrl, outDir], { timeout: 30000 });
  if (clone.status !== 0) {
    const detail = clone.error ? clone.error.message : (clone.stderr || clone.stdout);
    die(
      'Nie udalo sie sklonowac repo wiki: ' + wikiUrl + '\n' + detail + '\n\n' +
      'Sprawdz, czy Wiki jest wlaczone w ustawieniach repozytorium (Settings -> Features -> Wikis) ' +
      'i czy istnieje pierwsza strona (Home). GitHub tworzy repo stolarz.wiki.git po utworzeniu pierwszej strony wiki. ' +
      'Przy problemach z auth ustaw GIT_TERMINAL_PROMPT=1 lub skonfiguruj poświadczenia git.'
    );
  }
}

let changed = 0;
for (const f of pages) {
  const src = path.join(srcDir, f);
  const dst = path.join(outDir, f);
  const same = fs.existsSync(dst) && fs.readFileSync(dst, 'utf8') === fs.readFileSync(src, 'utf8');
  if (!same) {
    fs.copyFileSync(src, dst);
    changed++;
  }
  console.log((same ? '  = ' : '  + ') + f);
}
console.log('\nSkopiowano/zmieniono: ' + changed + ' z ' + pages.length + ' stron.');

const status = runGit(['-C', outDir, 'status', '--short'], { timeout: 15000 });
if (status.status === 0) console.log('\nStan repo wiki:\n' + (status.stdout.trim() || '(brak zmian)'));

console.log('\nNie wykonano pusha. Aby opublikowac strony:');
console.log('  "' + GIT + '" -C "' + outDir + '" add -A');
console.log('  "' + GIT + '" -C "' + outDir + '" commit -m "wiki: aktualizacja stron (AI-assisted)"');
console.log('  "' + GIT + '" -C "' + outDir + '" push');
