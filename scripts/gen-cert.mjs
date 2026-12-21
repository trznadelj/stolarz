#!/usr/bin/env node
// Generuje lokalny certyfikat TLS dla Stolarza: localhost, 127.0.0.1 i wykryte LAN IPv4.
// Preferuje mkcert (zaufany lokalny CA): najpierw MKCERT_PATH, potem mkcert z PATH.
// Gdy brak mkcert — pobiera mkcert.exe (Windows amd64) do katalogu narzędzi repo `.tools/`
// (lub STOLARZ_TOOLS_DIR) i uruchamia "mkcert -install"; jeśli to się nie uda, wypisuje
// instrukcję ręczną. Fallback: openssl (self-signed, z ostrzeżeniem).
// Użycie: npm run cert

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CERT_DIR = path.join(ROOT, '.certs');
const CERT_FILE = path.join(CERT_DIR, 'cert.pem');
const KEY_FILE = path.join(CERT_DIR, 'key.pem');
const IS_WIN = process.platform === 'win32';
const MKCERT_VERSION = 'v1.4.4';
const TOOLS_DIR = process.env.STOLARZ_TOOLS_DIR || path.join(ROOT, '.tools');
const LOCAL_MKCERT_PATH = path.join(TOOLS_DIR, IS_WIN ? 'mkcert.exe' : 'mkcert');
const ENV_MKCERT_PATH = process.env.MKCERT_PATH || '';

function run(cmd, args, opts) {
  return spawnSync(cmd, args, Object.assign({ encoding: 'utf8' }, opts || {}));
}

function lanIps() {
  const out = [];
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const n of nets[name]) {
      if (n && n.family === 'IPv4' && !n.internal) out.push(n.address);
    }
  }
  return Array.from(new Set(out));
}

function findOnPath() {
  const r = run('mkcert', ['-version'], { stdio: 'ignore' });
  if (!r.error && r.status === 0) return 'mkcert';
  return null;
}

function mkcertAsset() {
  if (process.platform === 'win32') return 'mkcert-' + MKCERT_VERSION + '-windows-amd64.exe';
  if (process.platform === 'darwin') return 'mkcert-' + MKCERT_VERSION + '-darwin-amd64';
  return 'mkcert-' + MKCERT_VERSION + '-linux-amd64';
}

async function downloadMkcert() {
  fs.mkdirSync(path.dirname(LOCAL_MKCERT_PATH), { recursive: true });
  const url = 'https://github.com/FiloSottile/mkcert/releases/download/' + MKCERT_VERSION + '/' + mkcertAsset();
  console.log('Pobieram mkcert: ' + url);
  const res = await fetch(url, { redirect: 'follow', headers: { 'User-Agent': 'stolarz-gen-cert' }, signal: AbortSignal.timeout(60000) });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 100000) throw new Error('pobrany plik jest za mały (' + buf.length + ' B)');
  fs.writeFileSync(LOCAL_MKCERT_PATH, buf);
  if (!IS_WIN) fs.chmodSync(LOCAL_MKCERT_PATH, 0o755);
  console.log('Zapisano mkcert: ' + LOCAL_MKCERT_PATH + ' (' + (Math.round((buf.length / 1048576) * 10) / 10) + ' MB)');
  return LOCAL_MKCERT_PATH;
}

function installCa(mk) {
  const r = run(mk, ['-install'], { stdio: 'inherit', timeout: 30000 });
  if (!r.error && r.status === 0) return true;
  if (r.error && r.error.code === 'ETIMEDOUT') console.warn('\n[!] "mkcert -install" nie zakończył się w 30 s (prawdopodobnie czeka na uprawnienia administratora / UAC).');
  console.warn('\n[!] Nie udało się wykonać "mkcert -install" (często brak uprawnień administratora).');
  console.warn('    Uruchom ręcznie w terminalu jako administrator:');
  console.warn('      "' + mk + '" -install');
  console.warn('    Potem ponownie: npm run cert');
  console.warn('    Możesz też zaufać certyfikatowi ręcznie: rootCA.pem z "mkcert -CAROOT" (system/przeglądarka/telefon).\n');
  return false;
}

function generateWithMkcert(mk, hosts) {
  fs.mkdirSync(CERT_DIR, { recursive: true });
  const args = ['-cert-file', CERT_FILE, '-key-file', KEY_FILE].concat(hosts);
  console.log('mkcert: ' + mk + ' ' + args.join(' '));
  const r = run(mk, args, { cwd: ROOT, stdio: 'inherit' });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error('mkcert zakończył się kodem ' + r.status);
  if (!fs.existsSync(CERT_FILE) || !fs.existsSync(KEY_FILE)) throw new Error('brak plików cert/key po mkcert');
}

function findOpenSsl() {
  const r = run('openssl', ['version'], { stdio: 'ignore' });
  if (!r.error && r.status === 0) return 'openssl';
  return null;
}

function generateWithOpenssl(hosts) {
  const osl = findOpenSsl();
  if (!osl) return false;
  fs.mkdirSync(CERT_DIR, { recursive: true });
  const san = hosts.map((h) => (/^[0-9.]+$/.test(h) ? 'IP:' + h : 'DNS:' + h)).join(',');
  console.log('mkcert niedostępny — generuję certyfikat self-signed przez openssl (SAN: ' + san + ').');
  const r = run(osl, [
    'req', '-x509', '-newkey', 'rsa:2048', '-nodes',
    '-keyout', KEY_FILE, '-out', CERT_FILE, '-days', '825',
    '-subj', '/CN=Stolarz Local', '-addext', 'subjectAltName=' + san
  ], { cwd: ROOT, stdio: 'inherit' });
  if (r.error) { console.warn('openssl error: ' + r.error.message); return false; }
  if (r.status !== 0) { console.warn('openssl zakończył się kodem ' + r.status); return false; }
  return fs.existsSync(CERT_FILE) && fs.existsSync(KEY_FILE);
}

function printSummary(hosts, trusted, usedMkcert) {
  const lan = hosts.filter((h) => /^[0-9.]+$/.test(h) && h !== '127.0.0.1');
  console.log('\nCertyfikaty zapisane:');
  console.log('  cert: ' + CERT_FILE);
  console.log('  key:  ' + KEY_FILE);
  console.log('Hosty (SAN): ' + hosts.join(', '));
  console.log('\nUruchom serwer:');
  console.log('  node server.js   (albo: npm start)');
  console.log('HTTPS: https://localhost:3000' + (lan.length ? '  /  https://' + lan[0] + ':3000' : ''));
  console.log('HTTP:  http://localhost:3001  ->  301 https://localhost:3000');
  if (usedMkcert && trusted) {
    console.log('\nZaufanie: mkcert -install dodał lokalny CA w tym systemie — HTTPS bez ostrzeżeń.');
    console.log('Inne urządzenia (telefon): zainstaluj rootCA.pem z "mkcert -CAROOT" jako certyfikat zaufany.');
  } else if (usedMkcert) {
    console.log('\nZaufanie: pliki wygenerowane, ale CA nie został zainstalowany automatycznie.');
    console.log('Zainstaluj rootCA.pem z "mkcert -CAROOT" lub uruchom "mkcert -install" jako administrator.');
  } else {
    console.log('\nZaufanie: to certyfikat self-signed — przeglądarka/telefon pokaże ostrzeżenie.');
    console.log('Zaakceptuj ręcznie lub zainstaluj mkcert i uruchom ponownie: npm run cert');
  }
}

async function main() {
  const lan = lanIps();
  const hosts = ['localhost', '127.0.0.1'].concat(lan);
  let mk = null;
  if (ENV_MKCERT_PATH) {
    if (fs.existsSync(ENV_MKCERT_PATH)) mk = ENV_MKCERT_PATH;
    else console.warn('[!] MKCERT_PATH wskazuje na nieistniejący plik: ' + ENV_MKCERT_PATH);
  }
  if (!mk) mk = findOnPath();
  if (!mk && fs.existsSync(LOCAL_MKCERT_PATH)) mk = LOCAL_MKCERT_PATH;
  if (!mk) {
    try { mk = await downloadMkcert(); }
    catch (e) { console.warn('Nie udało się pobrać mkcert: ' + ((e && e.message) || e)); }
  }
  if (mk) {
    const trusted = installCa(mk);
    try {
      generateWithMkcert(mk, hosts);
      printSummary(hosts, trusted, true);
      return;
    } catch (e) {
      console.warn('mkcert nie wygenerował certyfikatów: ' + ((e && e.message) || e));
    }
  }
  if (generateWithOpenssl(hosts)) {
    printSummary(hosts, false, false);
    return;
  }
  console.error('Nie znaleziono mkcert ani openssl. Zainstaluj mkcert (https://github.com/FiloSottile/mkcert/releases)');
  console.error('lub openssl, ustaw MKCERT_PATH, albo wygeneruj ręcznie .certs/cert.pem i .certs/key.pem dla: ' + hosts.join(', '));
  process.exitCode = 1;
}

main().catch((e) => {
  console.error('Błąd generowania certyfikatów: ' + ((e && e.stack) || e));
  process.exitCode = 1;
});
