// @browser
// S265: telefon 375x812 — menu trybu renderowania z ikonkami (Szybki pierwszy), menu Widok z ikonkami;
// zrzuty .openclaw/tmp/s265-*-375.png.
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
const PROFILE_TAG = 's265-menu-profile-' + process.pid;
const PROFILE_DIR = path.join(OUT, PROFILE_TAG);

async function closeBrowser(browser) {
  try { await Promise.race([browser.close().catch(() => {}), sleep(4000)]); } catch (e) {}
  if (process.platform === 'win32') {
    const ps = "Get-CimInstance Win32_Process -Filter \"Name='chrome.exe'\" | Where-Object { $_.CommandLine -like '*" + PROFILE_TAG + "*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }";
    try { spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', ps], { stdio: 'ignore', windowsHide: true }); } catch (e) {}
  } else {
    try { const p = browser.process(); if (p && !p.killed) p.kill('SIGKILL'); } catch (e) {}
  }
  for (let i = 0; i < 6; i++) {
    await sleep(350);
    try { rmSync(PROFILE_DIR, { recursive: true, force: true }); break; } catch (e) {}
  }
}

const menuIconsProbe = (menuId) => {
  const m = document.getElementById(menuId);
  const btns = [...m.querySelectorAll(':scope > button')];
  return {
    hidden: m.classList.contains('hidden'),
    rect: (() => { const r = m.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; })(),
    vw: window.innerWidth, vh: window.innerHeight,
    items: btns.map((b) => {
      const ico = b.querySelector('.menu-main .menu-ico');
      const lbl = b.querySelector('.menu-main [data-i18n]');
      const ir = ico ? ico.getBoundingClientRect() : null;
      const lr = lbl ? lbl.getBoundingClientRect() : null;
      const br = b.getBoundingClientRect();
      return {
        text: (lbl ? lbl.textContent : b.textContent || '').trim(),
        visible: getComputedStyle(b).display !== 'none' && br.width > 0 && br.height > 0,
        h: Math.round(br.height),
        ico: ico ? ico.textContent.trim() : '',
        icoVisible: !!ico && getComputedStyle(ico).display !== 'none' && ir.width > 0 && ir.height > 0,
        icoLeft: ir ? Math.round(ir.left) : -1, icoTop: ir ? Math.round(ir.top) : -1,
        lblLeft: lr ? Math.round(lr.left) : -1,
        inMain: !!ico && !!b.querySelector('.menu-main') && b.querySelector('.menu-main').contains(ico)
      };
    })
  };
};

test('S265: telefon 375x812 — ikonki w menu trybu renderowania i menu Widok, zrzuty', { timeout: 240000 }, async () => {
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
    executablePath: BROWSER, headless: 'new', userDataDir: PROFILE_DIR,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--enable-unsafe-swiftshader', '--window-size=375,812', '--hide-scrollbars', '--force-color-profile=srgb']
  });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 375, height: 812, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    page.setDefaultNavigationTimeout(90000);
    await page.evaluateOnNewDocument(() => { try { localStorage.setItem('stolarz-intro-done', '1'); } catch (e) {} });

    await page.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForFunction(() => !!document.querySelector('#render-menu.float-dialog') && document.body.classList.contains('app-mode'), { timeout: 90000 });
    await sleep(900);

    // --- 1) Menu trybu renderowania: Szybki pierwszy, ikonki przy kazdej pozycji ---
    await page.click('#render-btn');
    await page.waitForFunction(() => !document.getElementById('render-menu').classList.contains('hidden'), { timeout: 5000 });
    await sleep(350);
    const rm = await page.evaluate(menuIconsProbe, 'render-menu');
    assert.equal(rm.hidden, false, 'menu renderu otwarte');
    const modeLabels = rm.items.map((i) => i.text).filter((t) => /Szybki|Normalny|HDRI|Foto|Raytracing/.test(t));
    assert.ok(modeLabels.length >= 5, '5 trybow w menu (S259: HDRI): ' + JSON.stringify(rm.items.map((i) => i.text)));
    const modes = rm.items.slice(0, 5).map((i) => i.text);
    assert.match(modes[0], /Szybki/, 'pierwsza pozycja: Szybki (bez swiatel)');
    assert.match(modes[1], /Normalny/, 'druga pozycja: Normalny');
    assert.match(modes[2], /HDRI/, 'S259 trzecia pozycja: HDRI');
    assert.match(modes[3], /Foto/, 'czwarta: Foto');
    assert.match(modes[4], /Raytracing/, 'piata: Raytracing');
    for (const it of rm.items) {
      assert.ok(it.visible, 'pozycja widoczna: ' + it.text);
      assert.ok(it.h >= 44, 'pozycja >= 44 px: ' + it.text + ' (' + it.h + ')');
      assert.ok(it.ico && it.icoVisible, 'ikonka widoczna: ' + it.text + ' [' + it.ico + ']');
      assert.ok(it.inMain, 'ikonka w .menu-main: ' + it.text);
      assert.ok(it.icoLeft < it.lblLeft, 'ikonka w kolumnie po lewej od etykiety: ' + it.text + ' (' + it.icoLeft + ' < ' + it.lblLeft + ')');
    }
    assert.ok(rm.rect.left >= 0 && rm.rect.right <= rm.vw && rm.rect.top >= 0 && rm.rect.bottom <= rm.vh, 'menu renderu w ekranie');
    await page.screenshot({ path: path.join(OUT, 's265-render-menu-375.png') });

    // podmenu Raytracing z ikonkami
    await page.click('#render-ray-item');
    await sleep(300);
    const rr = await page.evaluate(() => {
      const sub = document.getElementById('render-ray-sub');
      return [...sub.querySelectorAll(':scope > button')].map((b) => {
        const ico = b.querySelector('.menu-main .menu-ico');
        const lbl = b.querySelector('.menu-main [data-i18n]');
        return { text: lbl ? lbl.textContent.trim() : '', ico: ico ? ico.textContent.trim() : '', vis: !!ico && ico.getBoundingClientRect().width > 0 };
      });
    });
    assert.ok(rr.length >= 5, 'podmenu Raytracing');
    for (const b of rr) assert.ok(b.ico && b.vis, 'ikonka w podmenu Raytracing: ' + JSON.stringify(b));
    await page.screenshot({ path: path.join(OUT, 's265-render-ray-375.png') });
    await page.keyboard.press('Escape');
    await sleep(250);

    // --- 2) Menu Widok: ikonki przy kazdej pozycji ---
    await page.click('#view-btn');
    await page.waitForFunction(() => !document.getElementById('view-select-menu').classList.contains('hidden'), { timeout: 5000 });
    await sleep(350);
    const vm = await page.evaluate(menuIconsProbe, 'view-select-menu');
    assert.equal(vm.hidden, false, 'menu Widok otwarte');
    const viewItems = vm.items;
    assert.ok(viewItems.length >= 8, 'pozycje menu Widok (' + viewItems.length + ')');
    const views = viewItems.slice(0, 6).map((i) => i.text);
    for (const name of ['Persp', 'Izo', '4 widoki', 'Góra', 'Przód', 'Bok']) {
      const it = viewItems.find((x) => x.text === name);
      assert.ok(it, 'pozycja widoku: ' + name);
      assert.ok(it.visible && it.h >= 44, 'pozycja widoku widoczna i >= 44 px: ' + name);
    }
    for (const it of viewItems) {
      assert.ok(it.ico && it.icoVisible, 'ikonka widoczna: ' + it.text + ' [' + it.ico + ']');
      assert.ok(it.inMain, 'ikonka w .menu-main: ' + it.text);
      assert.ok(it.icoLeft < it.lblLeft, 'ikonka po lewej od etykiety: ' + it.text + ' (' + it.icoLeft + ' < ' + it.lblLeft + ')');
    }
    assert.ok(vm.rect.left >= 0 && vm.rect.right <= vm.vw && vm.rect.top >= 0 && vm.rect.bottom <= vm.vh, 'menu Widok w ekranie');
    await page.screenshot({ path: path.join(OUT, 's265-view-menu-375.png') });

    assert.deepEqual(pageErrors, [], 'brak bledow JS na stronie: ' + pageErrors.join(' | '));
  } finally {
    await closeBrowser(browser);
    try { srv.close(); } catch (e) {}
  }
});
