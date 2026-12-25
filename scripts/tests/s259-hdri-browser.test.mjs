// @browser
// S259: tryb HDRI (osobny w menu) faktycznie zmienia obraz: PBR + mapa HDRI (public/hdri/daylight.hdr) -> ACES + ekspozycja 0.62,
// bez SSAO; Normalny = NoToneMapping/ekspozycja 1. Pixel diff Normalny vs HDRI > prog (zrzuty .openclaw/tmp/s259-*.png).
import test from 'node:test';
import assert from 'node:assert/strict';
import { launch } from 'puppeteer-core';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import zlib from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PUBLIC = path.join(ROOT, 'public');
const OUT = path.join(ROOT, '.openclaw', 'tmp');
mkdirSync(OUT, { recursive: true });
const CANDIDATES = [
  process.env.BROWSER_PATH, process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium'
].filter(Boolean);
const BROWSER = CANDIDATES.find((p) => existsSync(p));
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.hdr': 'application/octet-stream', '.svg': 'image/svg+xml',
  '.json': 'application/json', '.glb': 'model/gltf-binary', '.ico': 'image/x-icon', '.wasm': 'application/wasm'
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tag = 's259-profile-' + process.pid;
const PROFILE_DIR = path.join(OUT, tag);

// Minimalny dekoder PNG (8-bit RGB/RGBA) + statystyki roznicy jasnosci.
function decodePng(buf) {
  let pos = 8, w = 0, h = 0, ct = 0, bd = 0; const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos); const type = buf.toString('latin1', pos + 4, pos + 8); const d = buf.slice(pos + 8, pos + 8 + len);
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); bd = d[8]; ct = d[9]; }
    else if (type === 'IDAT') idat.push(d);
    else if (type === 'IEND') break;
    pos += 12 + len;
  }
  if (bd !== 8 || (ct !== 2 && ct !== 6)) throw new Error('png fmt ' + bd + '/' + ct);
  const ch = ct === 6 ? 4 : 3; const raw = zlib.inflateSync(Buffer.concat(idat)); const stride = w * ch;
  const out = Buffer.alloc(w * h * 3); const prev = Buffer.alloc(stride); let rp = 0;
  for (let y = 0; y < h; y++) {
    const f = raw[rp++]; const line = raw.slice(rp, rp + stride); rp += stride; const cur = Buffer.alloc(stride);
    for (let x = 0; x < stride; x++) {
      const a = x >= ch ? cur[x - ch] : 0, b = prev[x], c = x >= ch ? prev[x - ch] : 0; let v = line[x];
      if (f === 1) v = (v + a) & 255; else if (f === 2) v = (v + b) & 255; else if (f === 3) v = (v + ((a + b) >> 1)) & 255;
      else if (f === 4) { const p = a + b - c; const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v = (v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255; }
      cur[x] = v;
    }
    for (let x = 0; x < w; x++) { out[(y * w + x) * 3] = cur[x * ch]; out[(y * w + x) * 3 + 1] = cur[x * ch + 1]; out[(y * w + x) * 3 + 2] = cur[x * ch + 2]; }
    cur.copy(prev);
  }
  return { w, h, data: out };
}
function diffStats(a, b) {
  const d1 = decodePng(a), d2 = decodePng(b); const n = d1.w * d1.h;
  let sa = 0, sb = 0, diff = 0, big = 0;
  for (let i = 0; i < n; i++) {
    const la = (d1.data[i * 3] + d1.data[i * 3 + 1] + d1.data[i * 3 + 2]) / 3;
    const lb = (d2.data[i * 3] + d2.data[i * 3 + 1] + d2.data[i * 3 + 2]) / 3;
    sa += la; sb += lb; const d = Math.abs(la - lb); diff += d; if (d > 16) big++;
  }
  return { meanA: +(sa / n).toFixed(1), meanB: +(sb / n).toFixed(1), meanAbsDiff: +(diff / n).toFixed(2), pctChanged: +(100 * big / n).toFixed(1) };
}

async function closeBrowser(browser) {
  try { await Promise.race([browser.close().catch(() => {}), sleep(4000)]); } catch (e) {}
  if (process.platform === 'win32') {
    const ps = "Get-CimInstance Win32_Process -Filter \"Name='chrome.exe'\" | Where-Object { $_.CommandLine -like '*" + tag + "*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }";
    try { spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', ps], { stdio: 'ignore', windowsHide: true }); } catch (e) {}
  }
  for (let i = 0; i < 6; i++) { await sleep(350); try { rmSync(PROFILE_DIR, { recursive: true, force: true }); break; } catch (e) {} }
}

test('S259: tryb HDRI zmienia obraz (ACES, ekspozycja, env map) i wyraznie rozni sie od Normalnego', { timeout: 300000 }, async () => {
  assert.ok(BROWSER, 'brak Chrome/Edge (ustaw BROWSER_PATH)');
  const srv = createServer(async (req, res) => {
    let p = decodeURIComponent((req.url || '/').split('?')[0]);
    if (p === '/api/health') { res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"ok":false}'); return; }
    if (p === '/') p = '/index.html';
    const fp = path.normalize(path.join(PUBLIC, p));
    if (!fp.startsWith(PUBLIC) || !existsSync(fp)) { res.writeHead(404); res.end('404'); return; }
    try {
      const data = await readFile(fp);
      res.writeHead(200, { 'content-type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream' });
      res.end(data);
    } catch (e) { res.writeHead(500); res.end('500'); }
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  try { rmSync(PROFILE_DIR, { recursive: true, force: true }); } catch (e) {}
  const browser = await launch({
    executablePath: BROWSER, headless: 'new', userDataDir: PROFILE_DIR,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--enable-unsafe-swiftshader', '--window-size=640,400', '--hide-scrollbars', '--force-color-profile=srgb']
  });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 640, height: 400, deviceScaleFactor: 1 });
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    const hdrLoads = [];
    page.on('response', (r) => { if (/hdri|[.]hdr/i.test(r.url())) hdrLoads.push({ url: r.url(), status: r.status() }); });
    await page.evaluateOnNewDocument(() => {
      try { localStorage.setItem('stolarz-intro-done', '1'); localStorage.setItem('stolarz_render_mode', 'normal'); } catch (e) {}
    });
    await page.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => {});
    await page.waitForFunction(() => document.body.classList.contains('app-mode') && !!document.getElementById('canvas'), { timeout: 150000, polling: 500 });
    await sleep(2500);
    const state = () => page.evaluate(() => ({ stats: window.__renderStats, label: document.getElementById('render-label') && document.getElementById('render-label').textContent, icon: document.getElementById('render-icon') && document.getElementById('render-icon').textContent }));
    const shot = async (name) => { const b = await page.screenshot({ type: 'png' }); writeFileSync(path.join(OUT, 's259-' + name + '.png'), b); return b; };
    const pick = async (mode) => {
      await page.evaluate((m) => { const b = document.querySelector('#render-menu button[data-render="' + m + '"]'); if (b) b.click(); }, mode);
      await sleep(1200);
      for (let i = 0; i < 40; i++) {
        const busy = await page.evaluate(() => { const b = document.getElementById('busy'); return !!(b && !b.classList.contains('hidden')); });
        if (!busy) break;
        await sleep(500);
      }
      await sleep(2500);
    };

    const sNormal = await state();
    const pngNormal = await shot('normal');
    assert.equal(sNormal.stats.hdri, false, 'Normalny: hdri=false');
    assert.equal(sNormal.stats.toneMapping, 0, 'Normalny: NoToneMapping');
    assert.equal(sNormal.stats.exposure, 1, 'Normalny: ekspozycja 1.0');

    await pick('hdri');
    const sHdri = await state();
    const pngHdri = await shot('hdri');
    assert.equal(sHdri.label, 'HDRI', 'etykieta przycisku: HDRI');
    assert.equal(sHdri.icon, '🌅', 'ikona trybu HDRI');
    assert.equal(sHdri.stats.hdri, true, 'HDRI: flaga trybu');
    assert.equal(sHdri.stats.toneMapping, 4, 'HDRI: ACESFilmicToneMapping');
    assert.ok(Math.abs(sHdri.stats.exposure - 0.62) < 0.02, 'HDRI: ekspozycja ~0.62 (' + sHdri.stats.exposure + ')');
    assert.equal(sHdri.stats.ssao, false, 'HDRI: bez SSAO');
    assert.equal(sHdri.stats.shadowMap, false, 'HDRI: czyste IBL bez cieni (shadowMap off)');
    assert.ok(hdrLoads.some((r) => r.url.indexOf('/hdri/daylight.hdr') >= 0 && r.status === 200), 'lokalny HDRI wczytany: ' + JSON.stringify(hdrLoads));

    const dNormHdri = diffStats(pngNormal, pngHdri);
    assert.ok(dNormHdri.meanAbsDiff > 8, 'pixel diff Normalny vs HDRI > 8: ' + JSON.stringify(dNormHdri));
    assert.ok(dNormHdri.pctChanged > 10, 'HDRI zmienia > 10% pikseli: ' + JSON.stringify(dNormHdri));

    await pick('photo');
    const sPhoto = await state();
    const pngPhoto = await shot('photo');
    assert.equal(sPhoto.stats.hdri, false, 'Foto: hdri=false');
    assert.equal(sPhoto.stats.ssao, true, 'Foto: SSAO wlaczone');
    assert.ok(Math.abs(sPhoto.stats.exposure - 0.74) < 0.02, 'Foto: ekspozycja 0.74');
    const dHdriPhoto = diffStats(pngHdri, pngPhoto);
    assert.ok(dHdriPhoto.meanAbsDiff > 12, 'pixel diff HDRI vs Foto > 12 (IBL vs pelne swiatlo/cienie/SSAO): ' + JSON.stringify(dHdriPhoto));
    assert.ok(dHdriPhoto.pctChanged > 12, 'HDRI vs Foto zmienia > 12% pikseli: ' + JSON.stringify(dHdriPhoto));

    await pick('fast');
    const sFast = await state();
    const pngFast = await shot('fast');
    assert.equal(sFast.stats.fast, true, 'Szybki: fast=true');
    assert.equal(sFast.stats.toneMapping, 0, 'Szybki: NoToneMapping');
    const dNormFast = diffStats(pngNormal, pngFast);
    assert.ok(dNormFast.meanAbsDiff > 2, 'pixel diff Normalny vs Szybki > 2 (inne oswietlenie): ' + JSON.stringify(dNormFast));
    const dHdriFast = diffStats(pngHdri, pngFast);
    assert.ok(dHdriFast.meanAbsDiff > 8, 'pixel diff HDRI vs Szybki > 8 (bez panoramy HDRI w Szybkim): ' + JSON.stringify(dHdriFast));

    assert.deepEqual(pageErrors, [], 'brak bledow JS: ' + pageErrors.join(' | '));
  } finally {
    await closeBrowser(browser);
    try { srv.close(); } catch (e) {}
  }
});
