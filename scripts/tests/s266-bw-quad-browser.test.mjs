// @browser
// S266: tryb czarno-bialy w widoku 4 kwadratow (1280x720).
// Sprawdza: (1) widok pojedynczy persp z B&W nadal dziala (brak regresji),
// (2) w quad z wlaczonym B&W wszystkie 4 kwadranty sa czarno-biale (srednia saturacja ~0),
// (3) po wylaczeniu B&W kolor wraca w kazdym kwadrancie,
// (4) zrzut 1280x720 4 widoki z B&W: .openclaw/tmp/s266-quad-bw-1280x720.png.
import test from 'node:test';
import assert from 'node:assert/strict';
import { launch } from 'puppeteer-core';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PUBLIC = process.env.S266_PUBLIC || path.join(ROOT, 'public');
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
const PROFILE_TAG = 's266-bw-quad-profile-' + process.pid;
const PROFILE_DIR = path.join(OUT, PROFILE_TAG);

// Minimalny dekoder PNG (screenshot z page.screenshot) — bez dodatkowych zaleznosci.
function decodePNG(buf) {
  let pos = 8, idat = [], width = 0, height = 0, colorType = 0;
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') { width = data.readUInt32BE(0); height = data.readUInt32BE(4); colorType = data[9]; }
    else if (type === 'IDAT') idat.push(data);
    pos += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const out = Buffer.alloc(width * height * bpp);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const cur = Buffer.alloc(stride);
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? cur[x - bpp] : 0, b = prev[x], c = x >= bpp ? prev[x - bpp] : 0;
      let v = line[x];
      if (f === 1) v = (v + a) & 255;
      else if (f === 2) v = (v + b) & 255;
      else if (f === 3) v = (v + ((a + b) >> 1)) & 255;
      else if (f === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        v = (v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255;
      }
      cur[x] = v;
    }
    cur.copy(out, y * stride);
    prev = cur;
  }
  return { width, height, bpp, data: out };
}

// Srednia saturacja HSV (max-min)/max w 4 obszarach (kwadrantach) wycinka viewportu.
function satStats(img, rect) {
  const { width, height, bpp, data } = img;
  const rx = rect ? rect.x : 0, ry = rect ? rect.y : 0, rw = rect ? rect.w : width, rh = rect ? rect.h : height;
  const res = [];
  for (let qy = 0; qy < 2; qy++) for (let qx = 0; qx < 2; qx++) {
    const x0 = Math.floor(rx + rw * (qx ? 0.55 : 0.05)), x1 = Math.floor(rx + rw * (qx ? 0.95 : 0.45));
    const y0 = Math.floor(ry + rh * (qy ? 0.55 : 0.05)), y1 = Math.floor(ry + rh * (qy ? 0.95 : 0.45));
    let sum = 0, n = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const i = (y * width + x) * bpp;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      sum += mx > 0 ? (mx - mn) / mx : 0;
      n++;
    }
    res.push({ quad: qy + ',' + qx, sat: sum / Math.max(1, n) });
  }
  return res;
}

async function closeBrowser(browser) {
  try { await Promise.race([browser.close().catch(() => {}), sleep(4000)]); } catch (e) {}
  if (process.platform === 'win32') {
    const ps = "Get-CimInstance Win32_Process -Filter \"Name='chrome.exe'\" | Where-Object { $_.CommandLine -like '*" + PROFILE_TAG + "*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }";
    try { spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', ps], { stdio: 'ignore', windowsHide: true }); } catch (e) {}
  } else {
    try { const p = browser.process(); if (p && !p.killed) p.kill('SIGKILL'); } catch (e) {}
  }
  for (let i = 0; i < 6; i++) { await sleep(350); try { rmSync(PROFILE_DIR, { recursive: true, force: true }); break; } catch (e) {} }
}

test('S266: czarno-bialy dziala w 4 widokach (kazdy kwadrant) i wraca kolor', { timeout: 300000 }, async () => {
  assert.ok(BROWSER, 'brak Chrome/Edge (ustaw BROWSER_PATH)');
  const srv = createServer(async (req, res) => {
    let p = decodeURIComponent((req.url || '/').split('?')[0]);
    if (p === '/api/health') { res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"ok":false}'); return; }
    if (p === '/') p = '/index.html';
    const fp = path.normalize(path.join(PUBLIC, p));
    if (!fp.startsWith(PUBLIC) || !existsSync(fp)) { res.writeHead(404); res.end('404'); return; }
    try {
      const data = await readFile(fp);
      res.writeHead(200, { 'content-type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream', 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' });
      res.end(data);
    } catch (e) { res.writeHead(500); res.end('500'); }
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  try { rmSync(PROFILE_DIR, { recursive: true, force: true }); } catch (e) {}
  const browser = await launch({
    executablePath: BROWSER, headless: 'new', userDataDir: PROFILE_DIR, protocolTimeout: 600000,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--enable-unsafe-swiftshader', '--window-size=1280,720', '--hide-scrollbars', '--force-color-profile=srgb']
  });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    page.setDefaultNavigationTimeout(120000);
    await page.evaluateOnNewDocument(() => {
      try { localStorage.setItem('stolarz-intro-done', '1'); localStorage.setItem('stolarz_quality', 'low'); } catch (e) {}
    });
    // Pusty projekt (lekkie pomieszczenie: kolorowa podloga + sciany) — bez ciezkich przykladow.
    try { await page.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 30000 }); } catch (e) {}
    // Gotowosc: app-mode + co najmniej kilka wyrenderowanych klatek (polling czasowy — rAF bywa wolny w software WebGL).
    await page.waitForFunction(async () => {
      try {
        const sc = await import('/js/scene.js');
        return document.body.classList.contains('app-mode') && !!sc.renderer && sc.renderer.info.render.frame > 3;
      } catch (e) { return false; }
    }, { timeout: 180000, polling: 500 });
    await sleep(800);

    const info1 = await page.evaluate(async () => {
      const sc = await import('/js/scene.js');
      const st = await import('/js/store.js');
      const wrap = document.getElementById('viewport-wrap');
      const r = wrap.getBoundingClientRect();
      return { view: sc.getView(), bw: st.bwMode, rect: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) } };
    });
    assert.equal(info1.view, 'persp', 'start w widoku pojedynczym');
    assert.equal(info1.bw, false, 'start bez B&W');
    const rect = info1.rect;
    assert.ok(rect.w > 200 && rect.h > 200, 'viewport widoczny: ' + JSON.stringify(rect));

    // --- 1) Widok pojedynczy (persp) — brak regresji: kolor -> B&W -> kolor ---
    let shot = await page.screenshot();
    const png1 = decodePNG(shot);
    assert.equal(png1.width, 1280, 'zrzut 1280 szerokosci');
    assert.equal(png1.height, 720, 'zrzut 720 wysokosci');
    const perspColor = satStats(png1, rect);
    assert.ok(perspColor.every((q) => q.sat > 0.02), 'persp: kolor widoczny (' + JSON.stringify(perspColor.map((q) => +q.sat.toFixed(4))) + ')');

    await page.evaluate(() => document.getElementById('btn-bw').click());
    await page.waitForFunction(async () => (await import('/js/store.js')).bwMode === true, { timeout: 10000, polling: 200 });
    await sleep(1000);
    shot = await page.screenshot({ path: path.join(OUT, 's266-persp-bw.png') });
    const perspBw = satStats(decodePNG(shot), rect);
    assert.ok(perspBw.every((q) => q.sat < 0.005), 'persp B&W: czarno-bialy (' + JSON.stringify(perspBw.map((q) => +q.sat.toFixed(4))) + ')');

    await page.evaluate(() => document.getElementById('btn-bw').click());
    await page.waitForFunction(async () => (await import('/js/store.js')).bwMode === false, { timeout: 10000, polling: 200 });
    await sleep(800);
    shot = await page.screenshot();
    const perspColor2 = satStats(decodePNG(shot), rect);
    assert.ok(perspColor2.every((q) => q.sat > 0.02), 'persp: kolor wraca po wylaczeniu B&W');

    // --- 2) Widok 4 kwadratow: kolor -> B&W (4/4 kwadranty) -> kolor ---
    await page.evaluate(async () => {
      const sc = await import('/js/scene.js');
      sc.setFastRender(true); // lekki render w software WebGL; tor kwadrantowy B&W dziala niezaleznie od trybu
      sc.setPhotoreal(false);
      sc.setView('quad');
    });
    await page.waitForFunction(async () => (await import('/js/scene.js')).getView() === 'quad', { timeout: 10000, polling: 200 });
    await sleep(1500);

    shot = await page.screenshot({ path: path.join(OUT, 's266-quad-color.png') });
    const quadColorPng = decodePNG(shot);
    const quadColor = satStats(quadColorPng, rect);
    assert.ok(quadColor.every((q) => q.sat > 0.005), 'quad: kolor w kazdym kwadrancie (' + JSON.stringify(quadColor.map((q) => +q.sat.toFixed(4))) + ')');

    await page.evaluate(() => document.getElementById('btn-bw').click());
    await page.waitForFunction(async () => (await import('/js/store.js')).bwMode === true, { timeout: 10000, polling: 200 });
    await sleep(1200);
    const bwPath = path.join(OUT, 's266-quad-bw-1280x720.png');
    shot = await page.screenshot({ path: bwPath });
    const quadBwPng = decodePNG(shot);
    assert.equal(quadBwPng.width, 1280, 'zrzut 4 widokow B&W: 1280 px');
    assert.equal(quadBwPng.height, 720, 'zrzut 4 widokow B&W: 720 px');
    const quadBw = satStats(quadBwPng, rect);
    for (const q of quadBw) {
      assert.ok(q.sat < 0.005, 'quad B&W: kwadrant ' + q.quad + ' czarno-bialy (saturacja ' + q.sat.toFixed(4) + ')');
    }

    await page.evaluate(() => document.getElementById('btn-bw').click());
    await page.waitForFunction(async () => (await import('/js/store.js')).bwMode === false, { timeout: 10000, polling: 200 });
    await sleep(1200);
    shot = await page.screenshot({ path: path.join(OUT, 's266-quad-color-back.png') });
    const quadColor2 = satStats(decodePNG(shot), rect);
    for (let i = 0; i < 4; i++) {
      const c1 = quadColor[i].sat, c2 = quadColor2[i].sat;
      assert.ok(c2 > 0.005, 'quad: kolor wraca w kwadrancie ' + quadColor2[i].quad + ' (saturacja ' + c2.toFixed(4) + ')');
      assert.ok(Math.abs(c2 - c1) < 0.05, 'quad: saturacja po powrocie zblizona do wyjsciowej w ' + quadColor2[i].quad + ' (' + c1.toFixed(4) + ' -> ' + c2.toFixed(4) + ')');
    }

    assert.deepEqual(pageErrors, [], 'brak bledow JS na stronie: ' + pageErrors.join(' | '));
  } finally {
    await closeBrowser(browser);
    try { srv.close(); } catch (e) {}
  }
});
