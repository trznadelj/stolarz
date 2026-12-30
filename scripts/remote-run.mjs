#!/usr/bin/env node
// S274/S492: Generyczny runner zdalny — uruchamia skrypt npm z package.json na serwerze domowym.
// Uzycie: node scripts/remote-run.mjs <task> [--branch ci] [--tail N] [--all] [--timeout SEK] [--update-baseline]
//   <task>        nazwa skryptu npm, np. test, test:batch, test:browser, icons:rooms (domyslnie test)
//   --branch <r>  ref docelowy w bare repo na serwerze (domyslnie "ci-work"; "ci" = jak remote-test)
//   --tail N      ile ostatnich linii logu pokazac (domyslnie 80; 0 = caly log)
//   --all         to samo co --tail 0
//   --timeout S   limit czasu testow w kontenerze (sekundy; domyslnie STOLARZ_CI_TIMEOUT/1800)
//   --update-baseline  zapisz wynik jako nowy baseline dla taska (CI_BASELINE_UPDATE=1)
// Pushuje HEAD (nie working tree) do refs/heads/<ref>, wywoluje ~/stolarz-ci/ci-branch.sh z CI_TASK/CI_TIMEOUT,
// po zakonczeniu pokazuje koniec logu + summary/baseline. Kod wyjscia: 0 gdy CI EXIT=0 i baseline ok.
// Env: STOLARZ_SERVER, STOLARZ_SERVER_KEY, STOLARZ_GIT, STOLARZ_CI_WAIT (flock, domyslnie 1800), STOLARZ_CI_TIMEOUT.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEFAULT_TIMEOUT_SEC = 1800;
export const SSH_TIMEOUT_MARGIN_SEC = 180;

function gitExe(env) {
  return (env || process.env).STOLARZ_GIT || (existsSync('C:/openclaw/tools/git/cmd/git.exe') ? 'C:/openclaw/tools/git/cmd/git.exe' : 'git');
}
function keyPath(env) { return (env || process.env).STOLARZ_SERVER_KEY || 'C:/openclaw/stolarz/.openclaw/keys/server_key'; }
function hostName(env) { return (env || process.env).STOLARZ_SERVER || 'stolarz@192.168.0.1'; }
function sshOpts(env) { return ['-i', keyPath(env), '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=8']; }

export function parseRemoteArgs(argv, env) {
  const e = env || process.env;
  const a = (argv || []).slice();
  let task = 'test', taskSet = false;
  let ref = e.STOLARZ_CI_REF || 'ci-work';
  let tail = 80;
  let timeout = Number(e.STOLARZ_CI_TIMEOUT || DEFAULT_TIMEOUT_SEC) || DEFAULT_TIMEOUT_SEC;
  let updateBaseline = false;
  let help = false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    if (x === '--branch') ref = a[++i];
    else if (x === '--tail') tail = Number(a[++i]);
    else if (x === '--all') tail = 0;
    else if (x === '--timeout') timeout = Number(a[++i]);
    else if (x === '--update-baseline') updateBaseline = true;
    else if (x === '-h' || x === '--help') help = true;
    else if (!x.startsWith('-')) {
      if (taskSet) throw new Error('remote-run: nadmiarowy argument: ' + x);
      task = x; taskSet = true;
    } else throw new Error('remote-run: nieznany argument: ' + x);
  }
  if (!/^[A-Za-z0-9:_.@-]+$/.test(task || '')) throw new Error('remote-run: niedozwolona nazwa taska: ' + task);
  if (!/^[A-Za-z0-9._/-]+$/.test(ref || '') || String(ref).includes('..') || String(ref).startsWith('-') || String(ref).startsWith('/')) throw new Error('remote-run: niedozwolony ref: ' + ref);
  if (!Number.isFinite(tail) || tail < 0) throw new Error('remote-run: zly --tail');
  if (!Number.isFinite(timeout) || timeout <= 0) throw new Error('remote-run: zly --timeout (sekundy > 0)');
  return { task, ref, tail, timeout: Math.round(timeout), updateBaseline, help };
}

export function buildRemoteCommand(o, env) {
  const e = env || process.env;
  const wait = String(Number(e.STOLARZ_CI_WAIT || 1800) || 1800);
  const tailLines = o.tail > 0 ? o.tail : 100000;
  const envs = ['CI_TASK=' + o.task, 'CI_TIMEOUT=' + o.timeout]
    .concat(o.updateBaseline ? ['CI_BASELINE_UPDATE=1'] : [])
    .join(' ');
  return [
    'cd ~/stolarz.git',
    'GIT_DIR=. ' + envs + ' flock -w ' + wait + ' /tmp/stolarz-ci.lock bash ~/stolarz-ci/ci-branch.sh ' + o.ref + ' >/dev/null 2>&1',
    'tail -n ' + tailLines + ' ~/stolarz-ci/last-ci.log',
    'true'
  ].join('; ');
}

export function sshTimeoutMs(o, env) {
  const e = env || process.env;
  const wait = Number(e.STOLARZ_CI_WAIT || 1800) || 1800;
  return Math.round((Number(o.timeout || DEFAULT_TIMEOUT_SEC) + wait + SSH_TIMEOUT_MARGIN_SEC) * 1000);
}

export function parseCiSummary(out) {
  const m = String(out || '').match(/=== CI SUMMARY (\{[^\n]*\})/);
  if (!m) return null;
  try { return JSON.parse(m[1]); } catch (e) { return null; }
}

export function evaluateCiOutcome(out) {
  const text = String(out || '');
  const exitM = text.match(/=== CI EXIT=(\d+)/);
  const baseM = text.match(/=== CI BASELINE ([^\n]*)/);
  const baseline = baseM ? baseM[1].trim() : null;
  const baselineFail = !!(baseline && /^FAIL/i.test(baseline));
  const exitCode = exitM ? Number(exitM[1]) : null;
  return { ok: exitCode === 0 && !baselineFail, exitCode, baseline, baselineFail, summary: parseCiSummary(text) };
}

export function main(argv, env) {
  const e = env || process.env;
  let o;
  try { o = parseRemoteArgs(argv, e); }
  catch (err) { console.error(err.message); return 2; }
  if (o.help) {
    console.log('uzycie: node scripts/remote-run.mjs <task> [--branch ci] [--tail N] [--all] [--timeout SEK] [--update-baseline]');
    return 0;
  }
  const GIT = gitExe(e);
  let head = '';
  try { head = execFileSync(GIT, ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim(); } catch (err) {}
  console.log('[remote-run] task=' + o.task + ' ref=' + o.ref + ' HEAD=' + head + ' host=' + hostName(e) + ' timeout=' + o.timeout + 's');
  try {
    const pushArgs = ['push'];
    if (o.ref !== 'ci' && o.ref !== 'main') pushArgs.push('--force');
    pushArgs.push('server', 'HEAD:refs/heads/' + o.ref);
    execFileSync(GIT, pushArgs, { stdio: 'pipe' });
    console.log('[remote-run] push HEAD -> ' + o.ref + ' OK');
  } catch (err) {
    const msg = String((err.stderr || err.stdout || err.message || '')).trim();
    console.log('[remote-run] push: ' + (msg.split(/\r?\n/).pop() || 'brak zmian / blad'));
  }
  const remote = buildRemoteCommand(o, e);
  const t0 = Date.now();
  let out = '';
  try {
    out = execFileSync('ssh', [...sshOpts(e), hostName(e), remote], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, timeout: sshTimeoutMs(o, e), killSignal: 'SIGKILL' });
  } catch (err) {
    const timeoutHit = err && (err.code === 'ETIMEDOUT' || /ETIMEDOUT|timed out/i.test(String(err.message || '')));
    if (timeoutHit) {
      console.error('[remote-run] TIMEOUT po ' + Math.round(sshTimeoutMs(o, e) / 1000) + ' s (ssh) — przerwano');
      return 124;
    }
    console.error('[remote-run] ssh/blad:', err.message);
    return 1;
  }
  process.stdout.write(out.endsWith('\n') ? out : out + '\n');
  const outcome = evaluateCiOutcome(out);
  if (outcome.summary) {
    const s = outcome.summary;
    console.log('[remote-run] summary task=' + (s.task || o.task) + ' tests=' + s.tests + ' pass=' + s.pass + ' fail=' + s.fail + ' skipped=' + s.skipped + ' duration=' + Math.round(Number(s.durationMs || 0) / 1000) + 's');
  }
  if (outcome.baseline) console.log('[remote-run] baseline: ' + outcome.baseline);
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  if (outcome.baselineFail && outcome.exitCode === 0) console.log('[remote-run] BLAD: baseline FAIL (wynik gorszy od baseline)');
  console.log('[remote-run] ' + (outcome.ok ? 'OK' : 'BLAD') + ' (' + secs + 's)');
  return outcome.ok ? 0 : 1;
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) process.exit(main(process.argv.slice(2), process.env));
