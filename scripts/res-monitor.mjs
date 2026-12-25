#!/usr/bin/env node
// S274: Monitor zasobow - lokalny laptop + serwer domowy (SSH). Krotka tabela + wpis do .openclaw/tmp/res-monitor.log.
// Uzycie: node scripts/res-monitor.mjs [--json] [--no-ssh]
//   --json    wypisz wynik jako JSON (log i tak dostaje wpis tekstowy)
//   --no-ssh  pomij sekcje serwera
// Env: STOLARZ_SERVER, STOLARZ_SERVER_KEY
import { execFileSync } from 'node:child_process';
import { mkdirSync, appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LOG = path.join(ROOT, '.openclaw', 'tmp', 'res-monitor.log');
const KEY = process.env.STOLARZ_SERVER_KEY || 'C:/openclaw/stolarz/.openclaw/keys/server_key';
const HOST = process.env.STOLARZ_SERVER || 'stolarz@192.168.0.1';
const SSH_OPTS = ['-i', KEY, '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=5'];
const JSON_OUT = process.argv.includes('--json');
const NO_SSH = process.argv.includes('--no-ssh');

const mb = (b) => Math.round(b / 1048576);

function cpuSample(ms) {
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

function topLocal() {
  try {
    if (process.platform === 'win32') {
      const ps = "Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -match '^(node|chrome|msedge|headless)' } | Sort-Object WS -Descending | Select-Object -First 5 ProcessName,Id,@{n='mb';e={[math]::Round($_.WS/1MB)}},@{n='cpu';e={[math]::Round($_.CPU,1)}} | ConvertTo-Json -Compress";
      const raw = execFileSync('powershell', ['-NoProfile', '-Command', ps], { encoding: 'utf8', timeout: 15000 }).trim();
      if (!raw) return [];
      const arr = JSON.parse(raw);
      return (Array.isArray(arr) ? arr : [arr]).map((p) => ({ name: p.ProcessName, pid: p.Id, mb: p.mb, cpuSec: p.cpu }));
    }
    const ps = "ps -eo comm,pid,rss,pcpu --sort=-rss | grep -Ei 'node|chrom' | head -5";
    const raw = execFileSync('sh', ['-c', ps], { encoding: 'utf8', timeout: 10000 }).trim();
    return raw.split(/\r?\n/).filter(Boolean).map((l) => {
      const [name, pid, rss, pcpu] = l.trim().split(/\s+/);
      return { name, pid: Number(pid), mb: Math.round(Number(rss) / 1024), cpuPct: Number(pcpu) };
    });
  } catch (e) { return []; }
}

function serverStats() {
  const cmd = "nproc; uptime; free -m; head -1 /proc/stat; sleep 0.5; head -1 /proc/stat";
  const out = execFileSync('ssh', [...SSH_OPTS, HOST, cmd], { encoding: 'utf8', timeout: 20000, maxBuffer: 1024 * 1024 });
  const lines = out.split(/\r?\n/);
  const cores = Number(lines[0]) || 0;
  const up = lines.find((l) => /load average/.test(l)) || '';
  const lm = up.match(/load average:\s*([\d.,]+),\s*([\d.,]+),\s*([\d.,]+)/);
  const load = lm ? [lm[1], lm[2], lm[3]].map((x) => Number(x.replace(',', '.'))) : [];
  const mem = lines.find((l) => /^(Mem|Pami)/.test(l)) || '';
  const swp = lines.find((l) => /^(Swap|Wymiana)/.test(l)) || '';
  // free -m: total used free shared buff/cache available
  const mv = (mem.match(/\d+/g) || []).map(Number);
  const memTotal = mv[0] || 0, memUsed = mv[1] || 0, memAvail = mv[mv.length - 1] || 0;
  const sv = (swp.match(/\d+/g) || []).map(Number);
  const swTotal = sv[0] || 0, swUsed = sv[1] || 0;
  const stat = lines.filter((l) => /^cpu /.test(l)).map((l) => l.trim().split(/\s+/).slice(1).map(Number));
  let cpu = null;
  if (stat.length >= 2) {
    const a = stat[0], b = stat[1];
    const tot = (x) => x.reduce((s, v) => s + v, 0);
    const idle = (x) => (x[3] || 0) + (x[4] || 0);
    const dt = tot(b) - tot(a), di = idle(b) - idle(a);
    if (dt > 0) cpu = Math.round((1 - di / dt) * 100);
  }
  return {
    host: HOST.replace(/^.*@/, ''), cores, load, cpuPct: cpu,
    memTotalMb: memTotal, memUsedMb: memUsed, memAvailMb: memAvail,
    swapTotalMb: swTotal, swapUsedMb: swUsed
  };
}

const pct = (u, t) => t > 0 ? Math.round((u / t) * 100) : 0;
const [cpuPct, top] = await Promise.all([cpuSample(800), Promise.resolve(topLocal())]); // 0.8 s probka CPU
const totalMb = mb(os.totalmem()), freeMb = mb(os.freemem()), usedMb = totalMb - freeMb;
const local = { host: os.hostname(), totalMb, freeMb, usedMb, usedPct: pct(usedMb, totalMb), cpuPct, cores: os.cpus().length, top };

let server = null;
if (!NO_SSH) {
  try { server = serverStats(); }
  catch (e) { server = { host: HOST.replace(/^.*@/, ''), error: String(e.message || e).split(/\r?\n/)[0] }; }
}

const at = new Date().toISOString();
const L = [];
L.push('res-monitor ' + at);
L.push('LOKALNIE ' + local.host + '  RAM ' + (usedMb / 1024).toFixed(1) + '/' + (totalMb / 1024).toFixed(1) + ' GB (' + local.usedPct + '%)  CPU ' + local.cpuPct + '%  rdzenie ' + local.cores);
for (const p of top) L.push('  ' + String(p.name).padEnd(16) + ' pid ' + String(p.pid).padEnd(7) + ' ' + String(p.mb).padStart(5) + ' MB  ' + (p.cpuSec != null ? p.cpuSec + ' s CPU' : (p.cpuPct != null ? p.cpuPct + '% CPU' : '')));
if (!top.length) L.push('  (brak procesow node/chrome)');
if (server && !server.error) {
  L.push('SERWER ' + server.host + '  RAM ' + (server.memUsedMb / 1024).toFixed(1) + '/' + (server.memTotalMb / 1024).toFixed(1) + ' GB (' + pct(server.memUsedMb, server.memTotalMb) + '%, dostepne ' + server.memAvailMb + ' MB)  swap ' + server.swapUsedMb + '/' + server.swapTotalMb + ' MB  CPU ' + (server.cpuPct == null ? '?' : server.cpuPct + '%') + '  load ' + (server.load.length ? server.load.map((x) => x.toFixed(2)).join(' ') : '?') + '  rdzenie ' + server.cores);
} else if (server) {
  L.push('SERWER ' + server.host + '  niedostepny (' + server.error + ')');
}
const textOut = L.join('\n');

try {
  mkdirSync(path.dirname(LOG), { recursive: true });
  appendFileSync(LOG, textOut + '\n');
  // ogranicz log do ~2000 linii
  const raw = readFileSync(LOG, 'utf8').split(/\r?\n/);
  if (raw.length > 2000) writeFileSync(LOG, raw.slice(-1500).join('\n') + '\n');
} catch (e) { console.error('res-monitor: nie zapisano logu:', e.message); }

if (JSON_OUT) {
  console.log(JSON.stringify({ at, local, server }, null, 2));
} else {
  console.log(textOut);
}
