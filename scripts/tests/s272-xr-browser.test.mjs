// @browser
// S272: VR/AR to tryby w pasku trybow (segmenty .mode-xr-btn), bez pozycji w menu Pomoc.
// Zrzuty 375x812: docs/renders/s272-pasek-xr-375x812.png (AR widoczne na telefonie) i docs/renders/s272-pomoc-375x812.png (Pomoc bez VR/AR).
import test from 'node:test';
import assert from 'node:assert/strict';
import { launch } from 'puppeteer-core';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PUBLIC = path.join(ROOT, 'public');
const OUT = path.join(ROOT, 'docs', 'renders');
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
const UA_PHONE = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36';

async function closeBrowser(browser) {
  const proc = (() => { try { return browser.process(); } catch (e) { return null; } })();
  try { await Promise.race([browser.close().catch(() => {}), sleep(4000)]); } catch (e) {}
  if (proc && !proc.killed) {
    try {
      if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' });
      else proc.kill('SIGKILL');
    } catch (e) {}
  }
}

test('S272: pasek trybow z AR na telefonie (375x812), Pomoc bez VR/AR - zrzuty', { timeout: 420000 }, async () => {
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
  const browser = await launch({
    executablePath: BROWSER, headless: 'new', protocolTimeout: 240000,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--enable-unsafe-swiftshader', '--hide-scrollbars', '--force-color-profile=srgb']
  });
  try {
    const page = await browser.newPage();
    await page.setUserAgent(UA_PHONE);
    await page.setViewport({ width: 375, height: 812, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    await page.evaluateOnNewDocument(() => {
      try { localStorage.setItem('stolarz_quality', 'low'); localStorage.setItem('stolarz-intro-done', '1'); } catch (e) {}
      // Telefon z AR (immersive-ar), bez gogli VR (immersive-vr = false).
      try {
        const xr = { isSessionSupported: async (t) => t === 'immersive-ar' };
        Object.defineProperty(navigator, 'xr', { configurable: true, get() { return xr; } });
      } catch (e) {}
    });
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    page.on('dialog', async (d) => { try { await d.dismiss(); } catch (e) {} });
    page.setDefaultNavigationTimeout(180000);
    await page.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 180000 });
    await page.waitForFunction(() => {
      const bar = document.querySelector('#mode-seg-mobile .mode-xr-btn[data-xr="ar"].xr-supported');
      return !!bar && !!document.body.dataset.mode && !!document.getElementById('btn-file');
    }, { timeout: 120000 });
    await sleep(500);
    await page.evaluate(() => {
      document.querySelectorAll('.overlay,.coach,.learn-panel,#splash').forEach((el) => { try { el.classList.add('hidden'); } catch (e) {} });
    });

    const bar = await page.evaluate(() => {
      const info = (el) => {
        if (!el) return null;
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return { w: Math.round(r.width), h: Math.round(r.height), display: cs.display, left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), title: el.title, aria: el.getAttribute('aria-label'), supported: el.classList.contains('xr-supported') };
      };
      const btns = [...document.querySelectorAll('#mode-seg-mobile .mode-xr-btn')];
      return {
        ar: info(btns.find((b) => b.dataset.xr === 'ar')),
        vr: info(btns.find((b) => b.dataset.xr === 'vr')),
        vw: window.innerWidth,
        scrollW: document.documentElement.scrollWidth
      };
    });
    assert.ok(bar.ar && bar.ar.supported && bar.ar.w > 0 && bar.ar.h > 0, 'AR widoczne w pasku trybow na telefonie: ' + JSON.stringify(bar.ar));
    assert.equal(bar.ar.display, 'flex', 'AR na telefonie widoczne (flex)');
    assert.ok(bar.ar.right <= bar.vw + 0.5 && bar.ar.left >= 0, 'segment AR miesci sie w ekranie (' + JSON.stringify(bar.ar) + ')');
    assert.ok(bar.ar.h >= 44, 'tap target AR >= 44 px');
    assert.match(bar.ar.aria || '', /AR/i, 'aria-label AR');
    assert.ok(bar.vr && !bar.vr.supported && bar.vr.display === 'none', 'VR ukryte na telefonie: ' + JSON.stringify(bar.vr));
    assert.ok(bar.scrollW <= bar.vw + 1, 'brak poziomego przewijania (' + bar.scrollW + ' <= ' + bar.vw + ')');

    await page.screenshot({ path: path.join(OUT, 's272-pasek-xr-375x812.png') });

    // Menu Pomoc: bez VR / AR / Montuj w AR
    await page.click('#btn-file');
    await page.waitForFunction(() => { const m = document.getElementById('file-menu'); return m && !m.classList.contains('hidden'); }, { timeout: 20000 });
    await page.click('#file-menu [data-fm-group="help"]');
    await page.waitForFunction(() => { const m = document.getElementById('file-menu'); const v = m && m.querySelector('[data-fm-view="help"]'); return v && !v.classList.contains('hidden'); }, { timeout: 20000 });
    await sleep(300);
    const help = await page.evaluate(() => {
      const v = document.querySelector('#file-menu [data-fm-view="help"]');
      const ids = [...v.querySelectorAll('button')].map((b) => b.id).filter(Boolean);
      return { ids, hasXR: !!v.querySelector('#btn-vr, #btn-ar, #btn-ar-assembly'), hidden: v.classList.contains('hidden') };
    });
    assert.equal(help.hasXR, false, 'Pomoc bez przyciskow VR/AR');
    for (const id of ['btn-vr', 'btn-ar', 'btn-ar-assembly']) assert.ok(!help.ids.includes(id), 'brak ' + id + ' w Pomocy');
    for (const id of ['btn-lang-menu', 'btn-profile-menu', 'btn-learn-menu', 'btn-help']) assert.ok(help.ids.includes(id), 'Pomoc nadal ma ' + id);
    await page.screenshot({ path: path.join(OUT, 's272-pomoc-375x812.png') });

    assert.equal(pageErrors.length, 0, 'brak bledow strony: ' + pageErrors.slice(0, 3).join(' | '));
  } finally {
    await closeBrowser(browser);
    await new Promise((r) => srv.close(r));
  }
});
