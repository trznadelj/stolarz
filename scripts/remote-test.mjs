#!/usr/bin/env node
// Uruchamia weryfikacje na serwerze domowym (serek) w kontenerze stolarz-ci.
// Uzycie: node scripts/remote-test.mjs [test|test:batch|smoke|...]  (domyslnie test)
// Wymaga: remote `server` w git (bare ~/stolarz.git) i klucza SSH (STOLARZ_SERVER_KEY).
// Pushuje HEAD -> refs/heads/ci, odpala ci-branch.sh na serwerze i pokazuje koniec logu.
// Kod wyjscia: 0 gdy CI EXIT=0, 1 w przeciwnym razie.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const GIT = process.env.STOLARZ_GIT || (existsSync('C:/openclaw/tools/git/cmd/git.exe') ? 'C:/openclaw/tools/git/cmd/git.exe' : 'git');

const task = process.argv[2] || 'test';
const KEY = process.env.STOLARZ_SERVER_KEY || 'C:/openclaw/stolarz/.openclaw/keys/server_key';
const HOST = process.env.STOLARZ_SERVER || 'stolarz@192.168.0.1';
const SSH_OPTS = ['-i', KEY, '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=8'];

function ssh(cmd) {
  return execFileSync('ssh', [...SSH_OPTS, HOST, cmd], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
}

try {
  execFileSync(GIT, ['push', 'server', 'HEAD:refs/heads/ci'], { stdio: 'pipe' });
} catch (e) {
  // up-to-date albo blad pusha - ci-branch.sh i tak sklonuje aktualny refs/heads/ci
}

const remote = [
  'cd ~/stolarz.git',
  `GIT_DIR=. CI_TASK=${task} flock -w 900 /tmp/stolarz-ci.lock bash ~/stolarz-ci/ci-branch.sh ci >/dev/null 2>&1`,
  'tail -n 28 ~/stolarz-ci/last-ci.log',
  'true'
].join('; ');
const out = ssh(remote);
process.stdout.write(out.endsWith('\n') ? out : out + '\n');
const ok = /=== CI EXIT=0/.test(out);
process.exit(ok ? 0 : 1);
