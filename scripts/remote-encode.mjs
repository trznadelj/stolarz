#!/usr/bin/env node
// Encode wideo: lokalnie albo na serwerze domowym (stolarz-ci:ffmpeg), zaleznie od lokalnego CPU.
// Regula: CPU lokalny > STOLARZ_ENCODE_LOCAL_MAX (domyslnie 60%) => encode na serwerze.
// Uzycie: node scripts/remote-encode.mjs <in> <out> [crf=18] [preset=medium]
// Env: STOLARZ_ENCODE_MODE=auto|server|local, STOLARZ_ENCODE_LOCAL_MAX=60, STOLARZ_ENCODE_AUDIO_BITRATE=160k
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const [inp, out, crf = '18', preset = 'medium'] = process.argv.slice(2);
if (!inp || !out) { console.error('uzycie: node scripts/remote-encode.mjs <in.mp4> <out.mp4> [crf] [preset]'); process.exit(2); }
const KEY = process.env.STOLARZ_SERVER_KEY || 'C:/openclaw/stolarz/.openclaw/keys/server_key';
const HOST = process.env.STOLARZ_SERVER || 'stolarz@192.168.0.1';
const SSH = ['-i', KEY, '-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=no'];
const MODE = process.env.STOLARZ_ENCODE_MODE || 'auto';
const THRESHOLD = Number(process.env.STOLARZ_ENCODE_LOCAL_MAX || 60);
const ABR = process.env.STOLARZ_ENCODE_AUDIO_BITRATE || '160k';

function cpuUsage(ms = 1500) {
  return new Promise((resolve) => {
    const snap = () => {
      let idle = 0, total = 0;
      for (const c of os.cpus()) { const t = c.times; idle += t.idle; total += t.user + t.nice + t.sys + t.irq + t.idle; }
      return { idle, total };
    };
    const a = snap();
    setTimeout(() => {
      const b = snap();
      const dt = b.total - a.total, di = b.idle - a.idle;
      resolve(dt > 0 ? Math.round((1 - di / dt) * 100) : 0);
    }, ms);
  });
}

const localFfmpeg = existsSync('.video_tools/node_modules/ffmpeg-static/ffmpeg.exe')
  ? '.video_tools/node_modules/ffmpeg-static/ffmpeg.exe' : 'ffmpeg';
const audioArgs = ['-c:a', 'aac', '-b:a', ABR];

function encodeLocal() {
  execFileSync(localFfmpeg, ['-y', '-i', inp, '-c:v', 'libx264', '-preset', preset, '-crf', String(crf), ...audioArgs, '-movflags', '+faststart', out], { stdio: 'inherit' });
}

function encodeRemote() {
  const base = 'v' + Date.now() + '-' + path.basename(inp).replace(/[^A-Za-z0-9._-]/g, '_');
  const rdir = '/home/stolarz/enc';
  const rIn = rdir + '/' + base;
  const rOut = rdir + '/out-' + base;
  execFileSync('ssh', [...SSH, HOST, 'mkdir -p ' + rdir], { stdio: 'inherit' });
  console.log('[remote-encode] scp -> serwer:', inp);
  execFileSync('scp', [...SSH, inp, HOST + ':' + rIn], { stdio: 'inherit' });
  console.log('[remote-encode] ffmpeg na serwerze (stolarz-ci:ffmpeg)…');
  const cmd = 'docker run --rm --entrypoint ffmpeg -v ' + rdir + ':/work -w /work stolarz-ci:ffmpeg -y -i ' + base + ' -c:v libx264 -preset ' + preset + ' -crf ' + crf + ' -c:a aac -b:a ' + ABR + ' -movflags +faststart out-' + base;
  execFileSync('ssh', [...SSH, HOST, cmd], { stdio: 'inherit' });
  console.log('[remote-encode] scp <- serwer:', out);
  execFileSync('scp', [...SSH, HOST + ':' + rOut, out], { stdio: 'inherit' });
  execFileSync('ssh', [...SSH, HOST, 'rm -f ' + rIn + ' ' + rOut], { stdio: 'inherit' });
}

const cpu = MODE === 'auto' ? await cpuUsage() : null;
const useRemote = MODE === 'server' || (MODE === 'auto' && cpu > THRESHOLD);
console.log('[remote-encode] CPU lokalny: ' + (cpu == null ? '(pominieto)' : cpu + '%') + ' | tryb: ' + MODE + ' | encode: ' + (useRemote ? 'SERWER' : 'lokalnie'));
if (useRemote) encodeRemote(); else encodeLocal();
console.log('[remote-encode] gotowe:', out);
