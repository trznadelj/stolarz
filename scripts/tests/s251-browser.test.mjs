// @browser
// S251: test przegladarkowy 375x812 — menu (...) z "Pelny ekran", toast o Wstecz, Back zamyka overlay.
// Zrzuty: .openclaw/tmp/s251-menu-fullscreen.png, s251-back-toast.png.
import test from 'node:test';
import assert from 'node:assert/strict';
import { launch } from 'puppeteer-core';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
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
const PROFILE_DIR = path.join(OUT, 's251-profile-' + process.pid);

async function closeBrowser(browser) {
  try { await Promise.race([browser.close().catch(() => {}), sleep(4000)]); } catch (e) {}
  if (process.platform === 'win32') {
    const tag = path.basename(PROFILE_DIR);
    const ps = "Get-CimInstance Win32_Process -Filter \"Name='chrome.exe'\" | Where-Object { $_.CommandLine -like '*" + tag + "*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }";
    try { spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', ps], { stdio: 'ignore', windowsHide: true }); } catch (e) {}
  } else {
    try { const p = browser.process(); if (p && !p.killed) p.kill('SIGKILL'); } catch (e) {}
  }
  for (let i = 0; i < 6; i++) { await sleep(350); try { rmSync(PROFILE_DIR, { recursive: true, force: true }); break; } catch (e) {} }
}

const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

test('S251: telefon 375x812 — menu z pelnym ekranem, Back zamyka overlay, toast o Wstecz', { timeout: 180000 }, async () => {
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
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--enable-unsafe-swiftshader', '--window-size=375,812', '--hide-scrollbars', '--force-color-profile=srgb']
  });
  try {
    const page = await browser.newPage();
    await page.setUserAgent(ANDROID_UA);
    await page.setViewport({ width: 375, height: 812, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    page.setDefaultNavigationTimeout(90000);
    await page.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForFunction(() => document.documentElement.classList.contains('is-mobile') && !!document.getElementById('btn-more'), { timeout: 90000 });
    await sleep(1500);

    // Zamknij intro, jesli jest widoczne.
    await page.evaluate(() => { const i = document.getElementById('overlay-intro'); if (i && !i.classList.contains('hidden')) { const b = document.getElementById('btn-intro-blank'); if (b) b.click(); } });
    await sleep(300);

    // --- Menu (...) z "Pelny ekran" ---
    await page.evaluate(() => document.getElementById('btn-more').click());
    await sleep(400);
    const more = await page.evaluate(() => {
      const sheet = document.getElementById('mobile-more');
      const btn = document.getElementById('btn-fullscreen');
      const r = btn ? btn.getBoundingClientRect() : null;
      return {
        open: sheet && !sheet.classList.contains('hidden'),
        visible: !!btn && r.width > 0 && r.height > 0,
        text: btn ? btn.textContent.trim() : '',
        height: r ? Math.round(r.height) : 0
      };
    });
    assert.equal(more.open, true, 'arkusz Wiecej narzedzi otwarty');
    assert.equal(more.visible, true, 'przycisk Pelny ekran widoczny w menu');
    assert.match(more.text, /Pełny ekran/);
    assert.ok(more.height >= 40, 'przycisk dotykowy >= 40 px');
    await page.screenshot({ path: path.join(OUT, 's251-menu-fullscreen.png') });

    // Klik "Pelny ekran": wywoluje requestFullscreen (w headless moze sie udac lub odmowic — nie moze rzucic bledu).
    await page.evaluate(() => document.getElementById('btn-fullscreen').click());
    await sleep(500);
    assert.equal(pageErrors.length, 0, 'brak bledow strony po kliknieciu pelnego ekranu: ' + pageErrors.join(' | '));
    const fsState = await page.evaluate(() => ({
      active: document.body.classList.contains('fullscreen-active'),
      el: !!document.fullscreenElement,
      pref: localStorage.getItem('stolarz_fullscreen')
    }));
    if (fsState.el || fsState.active) assert.equal(fsState.pref, '1');
    // wyjdz z pelnego ekranu jesli wszedl
    await page.evaluate(() => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); });
    await sleep(300);

    // --- Back zamyka overlay ---
    await page.evaluate(() => { const i = document.getElementById('overlay-intro'); if (i) i.classList.remove('hidden'); });
    await page.evaluate(() => window.dispatchEvent(new PopStateEvent('popstate', { state: { stolarz: 'root' } })));
    await sleep(200);
    const closed = await page.evaluate(() => document.getElementById('overlay-intro').classList.contains('hidden'));
    assert.equal(closed, true, 'popstate zamknal overlay (intro)');

    // --- Back w widoku glownym: toast ---
    await page.evaluate(() => {
      // upewnij sie, ze nie ma innych warstw
      document.querySelectorAll('.overlay').forEach((o) => o.classList.add('hidden'));
      const mm = document.getElementById('mobile-more'); if (mm) mm.classList.add('hidden');
      const fm = document.getElementById('file-menu'); if (fm) fm.classList.add('hidden');
    });
    // jesli tryb Prezentacji jest aktywny (demo) — wyjdz do Pokoju, zeby testowac widok glowny
    await page.evaluate(() => { if (document.body.classList.contains('mode-presentation')) { const b = document.querySelector('.mode-btn[data-mode="furniture"], .mode-seg-btn[data-mode="furniture"]'); if (b) b.click(); } });
    await sleep(250);
    await page.evaluate(() => window.dispatchEvent(new PopStateEvent('popstate', { state: { stolarz: 'root' } })));
    await sleep(200);
    const toast = await page.evaluate(() => {
      const t = document.getElementById('toast');
      const cs = getComputedStyle(t);
      return { text: t.textContent, hidden: t.classList.contains('hidden'), display: cs.display };
    });
    assert.equal(toast.hidden, false, 'toast widoczny');
    assert.match(toast.text, /Wstecz jeszcze raz/, 'tresc tosta');
    await page.screenshot({ path: path.join(OUT, 's251-back-toast.png') });
    assert.equal(pageErrors.length, 0, 'brak bledow strony: ' + pageErrors.join(' | '));
  } finally {
    await closeBrowser(browser);
    srv.close();
  }
});
