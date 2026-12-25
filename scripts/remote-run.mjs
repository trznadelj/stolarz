#!/usr/bin/env node
// S274: Generyczny runner zdalny - uruchamia dowolny skrypt npm z package.json na serwerze domowym.
// Uzycie: node scripts/remote-run.mjs <task> [--branch ci] [--tail N] [--all]
//   <task>        nazwa skryptu npm, np. test, test:batch, test:browser, icons:rooms (domyslnie test)
//   --branch <r>  ref docelowy w bare repo na serwerze (domyslnie "ci-work"; "ci" = jak remote-test,
//                 ale push na ci/main odpala hook post-receive i drugie uruchomienie testow)
//   --tail N      ile ostatnich linii logu pokazac (domyslnie 80; 0 = caly log)
//   --all         to samo co --tail 0
// Pushuje HEAD (nie working tree) do refs/heads/<ref>, wywoluje ~/stolarz-ci/ci-branch.sh z CI_TASK=<task>,
// po zakonczeniu pokazuje log. Kod wyjscia: 0 gdy CI EXIT=0, 1 w przeciwnym razie.
// Env: STOLARZ_SERVER, STOLARZ_SERVER_KEY, STOLARZ_GIT, STOLARZ_CI_WAIT (sekundy flock, domyslnie 1800)
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const GIT = process.env.STOLARZ_GIT || (existsSync('C:/openclaw/tools/git/cmd/git.exe') ? 'C:/openclaw/tools/git/cmd/git.exe' : 'git');
const KEY = process.env.STOLARZ_SERVER_KEY || 'C:/openclaw/stolarz/.openclaw/keys/server_key';
const HOST = process.env.STOLARZ_SERVER || 'stolarz@192.168.0.1';
const SSH_OPTS = ['-i', KEY, '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=8'];
const WAIT = String(Number(process.env.STOLARZ_CI_WAIT || 1800) || 1800);

const argv = process.argv.slice(2);
let task = 'test';
let taskSet = false;
let ref = process.env.STOLARZ_CI_REF || 'ci-work';
let tail = 80;
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--branch') { ref = argv[++i]; }
  else if (a === '--tail') { tail = Number(argv[++i]); }
  else if (a === '--all') { tail = 0; }
  else if (a === '-h' || a === '--help') {
    console.log('uzycie: node scripts/remote-run.mjs <task> [--branch ci] [--tail N] [--all]');
    process.exit(0);
  } else if (!a.startsWith('-')) {
    if (taskSet) { console.error('remote-run: nadmiarowy argument:', a); process.exit(2); }
    task = a; taskSet = true;
  } else {
    console.error('remote-run: nieznany argument:', a);
    process.exit(2);
  }
}
if (!/^[A-Za-z0-9:_.@-]+$/.test(task)) { console.error('remote-run: niedozwolona nazwa taska:', task); process.exit(2); }
if (!/^[A-Za-z0-9._/-]+$/.test(ref)) { console.error('remote-run: niedozwolony ref:', ref); process.exit(2); }
if (!Number.isFinite(tail) || tail < 0) { console.error('remote-run: zly --tail'); process.exit(2); }

function ssh(cmd) {
  return execFileSync('ssh', [...SSH_OPTS, HOST, cmd], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
}

let head = '';
try { head = execFileSync(GIT, ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim(); } catch (e) {}
console.log('[remote-run] task=' + task + ' ref=' + ref + ' HEAD=' + head + ' host=' + HOST);
try {
  const pushArgs = ['push'];
  if (ref !== 'ci' && ref !== 'main') pushArgs.push('--force');
  pushArgs.push('server', 'HEAD:refs/heads/' + ref);
  execFileSync(GIT, pushArgs, { stdio: 'pipe' });
  console.log('[remote-run] push HEAD -> ' + ref + ' OK');
} catch (e) {
  const msg = String((e.stderr || e.stdout || e.message || '')).trim();
  console.log('[remote-run] push: ' + (msg.split(/\r?\n/).pop() || 'brak zmian / blad'));
}

const remote = [
  'cd ~/stolarz.git',
  'GIT_DIR=. CI_TASK=' + task + ' flock -w ' + WAIT + ' /tmp/stolarz-ci.lock bash ~/stolarz-ci/ci-branch.sh ' + ref + ' >/dev/null 2>&1',
  'tail -n ' + (tail > 0 ? tail : 100000) + ' ~/stolarz-ci/last-ci.log',
  'true'
].join('; ');
const t0 = Date.now();
let out = '';
try { out = ssh(remote); }
catch (e) { console.error('[remote-run] ssh/blad:', e.message); process.exit(1); }
process.stdout.write(out.endsWith('\n') ? out : out + '\n');
const ok = /=== CI EXIT=0/.test(out);
console.log('[remote-run] ' + (ok ? 'OK' : 'BLAD') + ' (' + ((Date.now() - t0) / 1000).toFixed(1) + 's)');
process.exit(ok ? 0 : 1);
