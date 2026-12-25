// @browser
// S249: test przegladarkowy trybu TV (Puppeteer, 1920x1080): ekran startowy, galeria, podglad 3D,
// Prezentacja (orbita/zoom), Back Tizen 10009/461/Escape, autodetekcja UA, zrzuty .openclaw/tmp/s249-*.png.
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
const TIZEN_UA = 'Mozilla/5.0 (SMART-TV; LINUX; Tizen 6.0) AppleWebKit/537.36 (KHTML, like Gecko) Version/6.0 TV Safari/537.36';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const PROFILE_TAG = 's249-tv-profile-' + process.pid;
const PROFILE_DIR = path.join(OUT, PROFILE_TAG);

async function closeBrowser(browser) {
  // browser.close() bywa wolny przy ciezkiej scenie 3D — po 4 s sprzatamy procesy Chrome nalezace do tego profilu.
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

async function dispatchKey(page, key, keyCode, opts) {
  const repeat = !!(opts && opts.repeat);
  return page.evaluate(({ key, keyCode, repeat }) => {
    const ev = new KeyboardEvent('keydown', { key, code: key, repeat, bubbles: true, cancelable: true });
    Object.defineProperty(ev, 'keyCode', { get: () => keyCode });
    Object.defineProperty(ev, 'which', { get: () => keyCode });
    const target = document.activeElement || document.body;
    target.dispatchEvent(ev);
    return ev.defaultPrevented;
  }, { key, keyCode, repeat });
}
async function dispatchBack(page, code) { return dispatchKey(page, 'Unidentified', code); }

test('S249: telewizor — pilot, galeria, podglad 3D, Prezentacja, Back Tizen, zrzuty 1920x1080', { timeout: 240000 }, async () => {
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
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--enable-unsafe-swiftshader', '--window-size=1920,1080', '--hide-scrollbars', '--force-color-profile=srgb']
  });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    page.setDefaultNavigationTimeout(90000);

    await page.goto(base + '/?tv=1', { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForFunction(() => !!window.__tvMode && document.body.classList.contains('tv-mode'), { timeout: 90000 });
    await sleep(1000);

    // --- Ekran startowy TV ---
    const home = await page.evaluate(() => {
      const el = document.activeElement;
      const cs = getComputedStyle(el);
      const tiles = [...document.querySelectorAll('#tv-home .tv-tile')];
      return {
        screen: window.__tvMode.getScreen(),
        tv: document.body.classList.contains('tv-mode'),
        homeOpen: document.body.classList.contains('tv-home-open'),
        activeAction: el && el.getAttribute ? el.getAttribute('data-tv-action') : null,
        activeFocusClass: !!(el && el.classList && el.classList.contains('tv-nav-focus')),
        tileCount: tiles.length,
        tileWidths: tiles.map((t) => Math.round(t.getBoundingClientRect().width)),
        tileHeights: tiles.map((t) => Math.round(t.getBoundingClientRect().height)),
        tileFont: tiles[0] ? parseFloat(getComputedStyle(tiles[0].querySelector('b')).fontSize) : 0,
        descFont: tiles[0] ? parseFloat(getComputedStyle(tiles[0].querySelector('.tv-tile-desc')).fontSize) : 0,
        outlineWidth: cs.outlineWidth, outlineStyle: cs.outlineStyle, outlineColor: cs.outlineColor,
        topbar: getComputedStyle(document.getElementById('topbar')).display,
        overlays: [...document.querySelectorAll('.overlay:not(.hidden)')].map((o) => o.id)
      };
    });
    assert.equal(home.screen, 'home');
    assert.equal(home.tv, true);
    assert.equal(home.homeOpen, true);
    assert.equal(home.activeAction, 'examples', 'pierwszy kafelek ma fokus po starcie');
    assert.equal(home.activeFocusClass, true);
    assert.equal(home.tileCount, 3);
    assert.ok(home.tileHeights.every((h) => h >= 200 && h <= 320), 'kafle 240x270 (nie 719 px): ' + JSON.stringify(home.tileHeights));
    assert.ok(home.tileWidths.every((w) => w >= 200 && w <= 280), 'kafle ~240 px szerokosci: ' + JSON.stringify(home.tileWidths));
    assert.ok(home.tileFont >= 28 && home.tileFont <= 36, 'tytul kafla 28-36 px: ' + home.tileFont);
    assert.ok(home.descFont >= 16 && home.descFont <= 20, 'opis kafla 16-20 px: ' + home.descFont);
    assert.equal(home.outlineStyle, 'solid');
    assert.equal(home.outlineWidth, '4px');
    assert.match(home.outlineColor, /255, 213, 74/);
    assert.equal(home.topbar, 'none', 'czysty widok TV');
    assert.deepEqual(home.overlays, [], 'intro/overlay nie zaslania ekranu TV');
    await page.screenshot({ path: path.join(OUT, 's249-start.png') });

    // --- Nawigacja strzalkami po kafelkach + Enter ---
    await page.keyboard.press('ArrowRight'); await sleep(220);
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('data-tv-action')), 'new', 'prawo: Nowy projekt');
    await page.keyboard.press('ArrowRight'); await sleep(220);
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('data-tv-action')), 'load', 'prawo: Wczytaj');
    await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft'); await sleep(250);
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('data-tv-action')), 'examples', 'lewo: powrot na Przyklady');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__tvMode.getScreen() === 'gallery', { timeout: 10000 });
    await sleep(300);

    // --- Galeria: duzy podglad, opis, lewo/prawo ---
    const gal1 = await page.evaluate(() => {
      const img = document.getElementById('tv-gallery-img');
      const thumbs = [...document.querySelectorAll('#tv-gallery-strip .tv-thumb')];
      const info = document.querySelector('.tv-gallery-info');
      const active = document.activeElement;
      const cs = getComputedStyle(active);
      return {
        title: document.getElementById('tv-gallery-title').textContent,
        count: document.getElementById('tv-gallery-count').textContent,
        imgW: Math.round(img.getBoundingClientRect().width),
        imgLoaded: img.complete && img.naturalWidth > 0,
        descLen: document.getElementById('tv-gallery-desc').textContent.length,
        thumbCount: thumbs.length,
        thumbHeights: thumbs.map((t) => Math.round(t.getBoundingClientRect().height)),
        activeIndex: Number(active.getAttribute('data-tv-thumb')),
        activeClass: active.classList.contains('active'),
        outlineWidth: cs.outlineWidth, outlineStyle: cs.outlineStyle,
        infoTitleSize: parseFloat(getComputedStyle(document.getElementById('tv-gallery-title')).fontSize),
        descSize: parseFloat(getComputedStyle(document.getElementById('tv-gallery-desc')).fontSize),
        topbar: getComputedStyle(document.getElementById('topbar')).display
      };
    });
    assert.equal(gal1.title, 'Kuchnia');
    assert.equal(gal1.count, '1 / 8');
    assert.ok(gal1.imgW > 700, 'duzy podglad galerii: ' + gal1.imgW);
    assert.equal(gal1.imgLoaded, true);
    assert.ok(gal1.descLen >= 40);
    assert.equal(gal1.thumbCount, 8);
    assert.ok(gal1.thumbHeights.every((h) => h >= 80 && h <= 130), 'miniatury ~96 px: ' + JSON.stringify(gal1.thumbHeights));
    assert.equal(gal1.activeIndex, 0);
    assert.equal(gal1.activeClass, true);
    assert.equal(gal1.outlineWidth, '4px');
    assert.equal(gal1.outlineStyle, 'solid');
    assert.ok(gal1.infoTitleSize >= 28 && gal1.infoTitleSize <= 36, 'tytul opisu 28-36 px: ' + gal1.infoTitleSize);
    assert.ok(gal1.descSize >= 16 && gal1.descSize <= 20, 'opis 16-20 px: ' + gal1.descSize);
    assert.equal(gal1.topbar, 'none');
    await page.screenshot({ path: path.join(OUT, 's249-gallery.png') });
    await sleep(250);
    await page.bringToFront();
    await page.keyboard.press('ArrowRight'); await sleep(300);
    assert.equal(await page.evaluate(() => document.getElementById('tv-gallery-title').textContent), 'Kuchnia z wyspą', 'prawo zmienia pokoj');
    await page.waitForFunction(() => document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('tv-thumb') && document.activeElement.getAttribute('data-tv-thumb') === '1', { timeout: 5000 });
    await page.screenshot({ path: path.join(OUT, 's249-focus.png') }); // focus ring na wybranej miniaturze
    await sleep(250);
    await page.bringToFront();

    // --- Enter: podglad 3D + opis ---
    // Pilot TV potrafi wyslac Enter z repeat=true — OK musi otworzyc podglad za pierwszym razem.
    const enterPrevented = await dispatchKey(page, 'Enter', 13, { repeat: true });
    assert.equal(enterPrevented, true, 'Enter/OK (keyCode 13) przechwycony przez TV');
    await sleep(250);
    const afterEnter = await page.evaluate(() => ({
      screen: window.__tvMode.getScreen(), busy: window.__tvMode.state.busy,
      galleryIndex: window.__tvMode.state.galleryIndex, previewIndex: window.__tvMode.state.previewIndex,
      active: document.activeElement ? (document.activeElement.id || document.activeElement.className) : '',
      previewHidden: document.getElementById('tv-preview').classList.contains('hidden'),
      title: document.getElementById('tv-preview-title').textContent,
      overlays: [...document.querySelectorAll('.overlay:not(.hidden)')].map((o) => o.id)
    }));
    assert.equal(afterEnter.screen, 'preview', 'Enter w galerii otwiera podglad 3D: ' + JSON.stringify(afterEnter));
    await page.waitForFunction(() => window.__tvMode.getScreen() === 'preview', { timeout: 10000 });
    await page.waitForFunction(async () => {
      const st = await import('/js/store.js');
      return window.__tvMode.getScreen() === 'preview' && window.__tvMode.state.busy === false && document.getElementById('tv-preview-title').textContent === 'Kuchnia z wyspą' && st.state.elements.length > 20;
    }, { timeout: 120000 });
    await sleep(500);
    const prev = await page.evaluate(async () => {
      const sc = await import('/js/scene.js');
      const active = document.activeElement;
      const cs = getComputedStyle(active);
      const card = document.querySelector('.tv-preview-card').getBoundingClientRect();
      const dock = document.getElementById('tv-dock').getBoundingClientRect();
      const hints = document.getElementById('tv-dock-hints').getBoundingClientRect();
      const buttons = document.querySelector('.tv-dock-buttons').getBoundingClientRect();
      const acts = [...document.querySelectorAll('.tv-act')];
      const canvas = document.getElementById('canvas');
      const cr = canvas.getBoundingClientRect();
      const overlap = (a, b) => !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
      const bg = sc.scene && sc.scene.background;
      return {
        screen: window.__tvMode.getScreen(),
        title: document.getElementById('tv-preview-title').textContent,
        descLen: document.getElementById('tv-preview-desc').textContent.length,
        activeId: active.id,
        outlineWidth: cs.outlineWidth, outlineStyle: cs.outlineStyle,
        bodyClass: document.body.className,
        topbar: getComputedStyle(document.getElementById('topbar')).display,
        left: getComputedStyle(document.getElementById('left')).display,
        right: getComputedStyle(document.getElementById('right')).display,
        previewVisible: !document.getElementById('tv-preview').classList.contains('hidden'),
        fast: sc.isFastRender(),
        vw: innerWidth, vh: innerHeight,
        card: { left: Math.round(card.left), top: Math.round(card.top), right: Math.round(card.right), bottom: Math.round(card.bottom), width: Math.round(card.width), pct: Math.round(card.width / innerWidth * 1000) / 10 },
        dockHidden: document.getElementById('tv-dock').classList.contains('hidden'),
        dock: { left: Math.round(dock.left), top: Math.round(dock.top), right: Math.round(dock.right), bottom: Math.round(dock.bottom) },
        hints: { left: Math.round(hints.left), top: Math.round(hints.top), right: Math.round(hints.right), bottom: Math.round(hints.bottom) },
        overlapCardDock: overlap(card, dock), overlapCardHints: overlap(card, hints), overlapHintsDock: overlap(hints, buttons),
        acts: acts.map((b) => ({ id: b.id, act: b.getAttribute('data-tv-act'), h: Math.round(b.getBoundingClientRect().height), text: b.textContent.trim() })),
        canvas: { w: Math.round(cr.width), h: Math.round(cr.height) },
        bgTexture: !!(bg && bg.isTexture)
      };
    });
    assert.equal(prev.screen, 'preview');
    assert.equal(prev.title, 'Kuchnia z wyspą');
    assert.ok(prev.descLen >= 40);
    assert.equal(prev.activeId, 'tv-preview-enter', 'duzy przycisk Prezentacja ma fokus');
    assert.equal(prev.outlineWidth, '4px');
    assert.equal(prev.outlineStyle, 'solid');
    assert.match(prev.bodyClass, /tv-preview-open/);
    assert.equal(prev.topbar, 'none');
    assert.equal(prev.left, 'none');
    assert.equal(prev.right, 'none');
    assert.equal(prev.previewVisible, true);
    assert.equal(prev.fast, true, 'TV domyslnie tryb Szybki (S211)');
    // (2)(3)(4): karta <=28% (max 360 px), dock right-bottom, brak nachodzenia, przyciski >=64 px, canvas pelny.
    assert.ok(prev.card.width <= 380 && prev.card.pct <= 28.5, 'karta podgladu <=28% / 360 px: ' + JSON.stringify(prev.card));
    assert.equal(prev.dockHidden, false, 'dock akcji widoczny w podgladzie');
    assert.equal(prev.overlapCardDock, false, 'karta i dock nie nachodza: card=' + JSON.stringify(prev.card) + ' dock=' + JSON.stringify(prev.dock));
    assert.equal(prev.overlapCardHints, false, 'karta i podpowiedzi nie nachodza: hints=' + JSON.stringify(prev.hints));
    assert.equal(prev.overlapHintsDock, false, 'podpowiedzi i przyciski nie nachodza');
    assert.ok(prev.dock.right <= prev.vw && prev.dock.left >= 0 && prev.dock.bottom <= prev.vh, 'dock miesci sie w ekranie');
    assert.equal(prev.acts.length, 5, '5 przyciskow akcji TV');
    assert.ok(prev.acts.every((a) => a.h >= 64), 'przyciski akcji >=64 px: ' + JSON.stringify(prev.acts));
    assert.deepEqual(prev.acts.map((a) => a.act), ['daynight', 'shot', 'rotate', 'fullscreen', 'menu']);
    assert.match(prev.acts[0].text, /Dzień|Noc/);
    assert.match(prev.acts[1].text, /Ujęcia: Całość/);
    assert.equal(prev.canvas.w, prev.vw, 'canvas na cala szerokosc');
    assert.equal(prev.canvas.h, prev.vh, 'canvas na cala wysokosc');
    assert.equal(prev.bgTexture, true, 'spojne tlo sceny TV (gradient, nie czarne pasy)');
    await page.screenshot({ path: path.join(OUT, 's249-preview.png') });
    await sleep(250);
    await page.bringToFront();

    // --- D-pad: dol na przyciski akcji; prawo na nieaktywnym przycisku zmienia pokoj (Salon), nie obraca ---
    await dispatchKey(page, 'ArrowDown', 40); await sleep(120);
    assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.id), 'tv-preview-back', 'dol: Przyklady');
    await dispatchKey(page, 'ArrowDown', 40); await sleep(120);
    assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.id), 'tv-act-daynight', 'dol: przycisk Noc/Dzien');
    await dispatchKey(page, 'ArrowRight', 39);
    await page.waitForFunction(async () => {
      const st = await import('/js/store.js');
      return window.__tvMode.getScreen() === 'preview' && window.__tvMode.state.busy === false && document.getElementById('tv-preview-title').textContent === 'Salon' && st.state.elements.length > 20;
    }, { timeout: 120000 });
    await sleep(400);
    assert.equal(await page.evaluate(() => document.getElementById('tv-preview-title').textContent), 'Salon');
    assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.id), 'tv-preview-enter', 'po zmianie pokoju fokus wraca na Prezentacje');

    // --- Enter: pelna Prezentacja (czysty widok + dock akcji) ---
    assert.equal(await dispatchKey(page, 'Enter', 13, { repeat: true }), true, 'Enter/OK w podgladzie przechwycony (takze repeat)');
    await page.waitForFunction(() => window.__tvMode.getScreen() === 'presenting', { timeout: 10000 });
    await sleep(400);
    const pres = await page.evaluate(() => {
      const dock = document.getElementById('tv-dock').getBoundingClientRect();
      const hints = document.getElementById('tv-dock-hints');
      const acts = [...document.querySelectorAll('.tv-act')];
      const active = document.activeElement;
      return {
        screen: window.__tvMode.getScreen(),
        hudVisible: !document.getElementById('tv-hud').classList.contains('hidden'),
        previewHidden: document.getElementById('tv-preview').classList.contains('hidden'),
        hudTitle: document.getElementById('tv-hud-title').textContent,
        cinema: document.body.classList.contains('cinema'),
        bodyClass: document.body.className,
        topbar: getComputedStyle(document.getElementById('topbar')).display,
        exitBtn: getComputedStyle(document.getElementById('btn-cinema-exit')).display,
        activeId: active && active.id,
        dockHidden: document.getElementById('tv-dock').classList.contains('hidden'),
        dock: { left: Math.round(dock.left), top: Math.round(dock.top), right: Math.round(dock.right), bottom: Math.round(dock.bottom) },
        vw: innerWidth, vh: innerHeight,
        hintsText: hints.textContent,
        acts: acts.map((b) => ({ act: b.getAttribute('data-tv-act'), h: Math.round(b.getBoundingClientRect().height), text: b.textContent.trim() }))
      };
    });
    assert.equal(pres.screen, 'presenting');
    assert.equal(pres.hudVisible, true);
    assert.equal(pres.previewHidden, true);
    assert.equal(pres.hudTitle, 'Salon');
    assert.equal(pres.cinema, true, 'tryb kinowy = czysty widok');
    assert.match(pres.bodyClass, /tv-presenting/);
    assert.equal(pres.topbar, 'none');
    assert.equal(pres.exitBtn, 'none', 'bez starego przycisku wyjscia kina — jest dock TV');
    assert.equal(pres.activeId, 'tv-act-daynight', 'fokus startuje na pierwszym przycisku doku');
    assert.equal(pres.dockHidden, false, 'dock akcji widoczny w Prezentacji');
    assert.ok(pres.dock.right <= pres.vw && pres.dock.left >= 0 && pres.dock.bottom <= pres.vh, 'dock miesci sie w ekranie');
    assert.equal(pres.acts.length, 5);
    assert.ok(pres.acts.every((a) => a.h >= 64), 'przyciski akcji >=64 px: ' + JSON.stringify(pres.acts));
    assert.deepEqual(pres.acts.map((a) => a.act), ['daynight', 'shot', 'rotate', 'fullscreen', 'menu']);
    assert.match(pres.hintsText, /zmień pokój/);
    assert.match(pres.hintsText, /wybierz przycisk/);
    assert.match(pres.hintsText, /menu TV/);

    // --- Strzalki NIE obracaja kamery: gora/dol tylko wybiera przyciski doku ---
    const camOf = (st) => ({ dist: Math.hypot(st.pos[0] - st.target[0], st.pos[1] - st.target[1], st.pos[2] - st.target[2]), az: Math.atan2(st.pos[0] - st.target[0], st.pos[2] - st.target[2]) });
    const cam1 = camOf(await page.evaluate(async () => { const sc = await import('/js/scene.js'); return sc.getCamState(); }));
    await dispatchKey(page, 'ArrowDown', 40); await sleep(160);
    assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.id), 'tv-act-shot', 'dol: Ujecia');
    const cam2 = camOf(await page.evaluate(async () => { const sc = await import('/js/scene.js'); return sc.getCamState(); }));
    assert.ok(Math.abs(cam2.az - cam1.az) < 1e-6 && Math.abs(cam2.dist - cam1.dist) < 1e-3, 'dol nie obraca i nie zoomuje kamery');
    await dispatchKey(page, 'ArrowUp', 38); await sleep(160);
    assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.id), 'tv-act-daynight', 'gora: Noc/Dzien');
    const cam3 = camOf(await page.evaluate(async () => { const sc = await import('/js/scene.js'); return sc.getCamState(); }));
    assert.ok(Math.abs(cam3.az - cam1.az) < 1e-6 && Math.abs(cam3.dist - cam1.dist) < 1e-3, 'gora nie obraca i nie zoomuje kamery');

    // --- Prawo na nieaktywnym przycisku (Noc/Dzien) = zmiana pokoju w Prezentacji (Sypialnia) ---
    await dispatchKey(page, 'ArrowRight', 39);
    await page.waitForFunction(async () => {
      const st = await import('/js/store.js');
      return window.__tvMode.getScreen() === 'presenting' && window.__tvMode.state.busy === false && document.getElementById('tv-hud-title').textContent === 'Sypialnia' && st.state.elements.length > 20;
    }, { timeout: 120000 });
    await sleep(400);
    const afterRoom = await page.evaluate(() => ({ screen: window.__tvMode.getScreen(), title: document.getElementById('tv-hud-title').textContent, active: document.activeElement && document.activeElement.id, shot: document.getElementById('tv-act-shot').textContent }));
    assert.equal(afterRoom.screen, 'presenting', 'zmiana pokoju zostaje w Prezentacji');
    assert.equal(afterRoom.title, 'Sypialnia');
    assert.equal(afterRoom.active, 'tv-act-daynight', 'fokus zostaje na przycisku');
    assert.match(afterRoom.shot, /Ujęcia: Całość/);

    // --- Ujecia: prawo/lewo na przycisku Ujecia zmienia preset (bez zmiany pokoju); OK tez przelacza ---
    await dispatchKey(page, 'ArrowDown', 40); await sleep(140);
    assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.id), 'tv-act-shot');
    const titleBeforeShot = await page.evaluate(() => document.getElementById('tv-hud-title').textContent);
    await dispatchKey(page, 'ArrowRight', 39); await sleep(280);
    const shot1 = await page.evaluate(() => ({ text: document.getElementById('tv-act-shot').textContent, title: document.getElementById('tv-hud-title').textContent, active: document.activeElement && document.activeElement.id, hints: document.getElementById('tv-dock-hints').textContent }));
    assert.match(shot1.text, /Ujęcia: Przód/, 'prawo na Ujeciach = nastepny preset');
    assert.equal(shot1.title, titleBeforeShot, 'Ujecia nie zmieniaja pokoju');
    assert.equal(shot1.active, 'tv-act-shot');
    assert.match(shot1.hints, /zmień ujęcie/);
    await dispatchKey(page, 'Enter', 13, { repeat: true }); await sleep(280);
    assert.match(await page.evaluate(() => document.getElementById('tv-act-shot').textContent), /Ujęcia: Bok/, 'OK na Ujeciach = kolejny preset');
    await dispatchKey(page, 'ArrowLeft', 37); await sleep(220);
    assert.match(await page.evaluate(() => document.getElementById('tv-act-shot').textContent), /Ujęcia: Przód/, 'lewo na Ujeciach = poprzedni preset');

    // --- Obroc: tylko ekranowy przycisk (OK) obraca kamere; strzalki nie ---
    await dispatchKey(page, 'ArrowDown', 40); await sleep(140);
    assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.id), 'tv-act-rotate');
    const camRot0 = camOf(await page.evaluate(async () => { const sc = await import('/js/scene.js'); return sc.getCamState(); }));
    await dispatchKey(page, 'Enter', 13); await sleep(300);
    const camRot1 = camOf(await page.evaluate(async () => { const sc = await import('/js/scene.js'); return sc.getCamState(); }));
    assert.ok(Math.abs(camRot1.az - camRot0.az) > 0.05, 'przycisk Obroc obraca kamere po OK');
    assert.equal(await page.evaluate(() => document.getElementById('tv-hud-title').textContent), titleBeforeShot, 'Obroc nie zmienia pokoju');

    // --- Noc/Dzien: OK przelacza dzien <-> noc (i z powrotem) ---
    await dispatchKey(page, 'ArrowUp', 38); await sleep(90);
    await dispatchKey(page, 'ArrowUp', 38); await sleep(90);
    assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.id), 'tv-act-daynight');
    await dispatchKey(page, 'Enter', 13, { repeat: true }); await sleep(350);
    const nightInfo = await page.evaluate(() => ({ text: document.getElementById('tv-act-daynight').textContent, sun: document.getElementById('sun-enabled').checked }));
    assert.match(nightInfo.text, /Noc/);
    assert.equal(nightInfo.sun, false, 'Noc/Dzien przelacza sun');
    await dispatchKey(page, 'Enter', 13, { repeat: true }); await sleep(350);
    const dayInfo = await page.evaluate(() => ({ text: document.getElementById('tv-act-daynight').textContent, sun: document.getElementById('sun-enabled').checked }));
    assert.match(dayInfo.text, /Dzień/);
    assert.equal(dayInfo.sun, true);

    await page.screenshot({ path: path.join(OUT, 's249-presentation.png') });


    // --- Back Tizen keyCode 10009: Prezentacja -> menu TV ---
    const prevented10009 = await dispatchBack(page, 10009);
    assert.equal(prevented10009, true, 'Back 10009 przechwycony przez TV');
    await page.waitForFunction(() => window.__tvMode.getScreen() === 'home', { timeout: 10000 });
    await sleep(350);
    const backHome = await page.evaluate(() => ({
      homeVisible: !document.getElementById('tv-home').classList.contains('hidden'),
      hudHidden: document.getElementById('tv-hud').classList.contains('hidden'),
      cinema: document.body.classList.contains('cinema'),
      activeAction: document.activeElement && document.activeElement.getAttribute ? document.activeElement.getAttribute('data-tv-action') : null
    }));
    assert.equal(backHome.homeVisible, true);
    assert.equal(backHome.hudHidden, true);
    assert.equal(backHome.cinema, false);
    assert.equal(backHome.activeAction, 'examples', 'fokus wraca na pierwszy kafelek');

    // --- Back Tizen keyCode 461: galeria -> menu; Escape zamyka overlay Wczytaj ---
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__tvMode.getScreen() === 'gallery', { timeout: 10000 });
    await sleep(250);
    assert.equal(await dispatchBack(page, 461), true, 'Back 461 przechwycony');
    await page.waitForFunction(() => window.__tvMode.getScreen() === 'home', { timeout: 10000 });
    await sleep(300);
    await page.keyboard.press('ArrowRight'); await sleep(150);
    await page.keyboard.press('ArrowRight'); await sleep(150);
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('data-tv-action')), 'load');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => !document.getElementById('overlay-projects').classList.contains('hidden'), { timeout: 10000 });
    await sleep(350);
    const ovOpen = await page.evaluate(() => ({ screen: window.__tvMode.getScreen(), open: !document.getElementById('overlay-projects').classList.contains('hidden') }));
    assert.equal(ovOpen.open, true);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.getElementById('overlay-projects').classList.contains('hidden'), { timeout: 10000 });
    await sleep(350);
    const ovClosed = await page.evaluate(() => ({ screen: window.__tvMode.getScreen(), activeAction: document.activeElement && document.activeElement.getAttribute ? document.activeElement.getAttribute('data-tv-action') : null, homeVisible: !document.getElementById('tv-home').classList.contains('hidden') }));
    assert.equal(ovClosed.screen, 'home');
    assert.equal(ovClosed.homeVisible, true);
    assert.equal(ovClosed.activeAction, 'examples', 'po zamknieciu overlaya fokus wraca do menu');

    // --- Kafelek Nowy projekt: pusty projekt w edytorze (bez confirm) ---
    await page.keyboard.press('ArrowRight'); await sleep(180);
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('data-tv-action')), 'new', 'prawo: Nowy projekt');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__tvMode.getScreen() === 'editor', { timeout: 10000 });
    await sleep(700);
    const fresh = await page.evaluate(async () => {
      const st = await import('/js/store.js');
      return {
        screen: window.__tvMode.getScreen(),
        homeHidden: document.getElementById('tv-home').classList.contains('hidden'),
        topbar: getComputedStyle(document.getElementById('topbar')).display,
        elements: st.state.elements.length,
        mode: st.workMode,
        activeTag: document.activeElement ? document.activeElement.tagName : ''
      };
    });
    assert.equal(fresh.screen, 'editor');
    assert.equal(fresh.homeHidden, true);
    assert.notEqual(fresh.topbar, 'none', 'powrot do edytora z paskiem narzedzi');
    assert.equal(fresh.elements, 0, 'Nowy projekt = pusty projekt');
    assert.equal(fresh.mode, 'furniture');
    assert.notEqual(fresh.activeTag, 'BODY', 'w edytorze fokus nie zostaje na ukrytym menu TV');

    assert.deepEqual(pageErrors, [], 'brak bledow JS strony');
    await page.close();

    // --- Viewport 960x540 CSS px (Tizen z zoomem 200%): brak nachodzenia, przyciski >=44/64, zrzuty ---
    const small = await browser.newPage();
    await small.setViewport({ width: 960, height: 540, deviceScaleFactor: 1 });
    const smallErrors = [];
    small.on('pageerror', (e) => smallErrors.push(e.message));
    small.setDefaultNavigationTimeout(90000);
    await small.goto(base + '/?tv=1', { waitUntil: 'domcontentloaded', timeout: 90000 });
    await small.waitForFunction(() => !!window.__tvMode && document.body.classList.contains('tv-mode'), { timeout: 90000 });
    await sleep(900);
    const home960 = await small.evaluate(() => {
      const tiles = [...document.querySelectorAll('#tv-home .tv-tile')];
      const row = document.querySelector('.tv-home-tiles').getBoundingClientRect();
      const active = document.activeElement;
      return {
        screen: window.__tvMode.getScreen(),
        vw: innerWidth, vh: innerHeight,
        overflow: document.documentElement.scrollWidth > innerWidth + 1 || document.body.scrollWidth > innerWidth + 1,
        row: { left: Math.round(row.left), right: Math.round(row.right), top: Math.round(row.top), bottom: Math.round(row.bottom) },
        tileRects: tiles.map((t) => { const r = t.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), fits: t.scrollHeight <= t.clientHeight + 1 && t.scrollWidth <= t.clientWidth + 1 }; }),
        activeAction: active && active.getAttribute ? active.getAttribute('data-tv-action') : null,
        tileFont: tiles[0] ? parseFloat(getComputedStyle(tiles[0].querySelector('b')).fontSize) : 0,
        descFont: tiles[0] ? parseFloat(getComputedStyle(tiles[0].querySelector('.tv-tile-desc')).fontSize) : 0
      };
    });
    assert.equal(home960.screen, 'home');
    assert.equal(home960.overflow, false, '960: brak poziomego overflow');
    assert.ok(home960.row.left >= 0 && home960.row.right <= home960.vw, '960: kafle mieszcza sie w ekranie: ' + JSON.stringify(home960.row));
    assert.ok(home960.tileRects.every((t) => t.w >= 100 && t.h >= 160 && t.fits), '960: kafle czytelne i bez przyciec: ' + JSON.stringify(home960.tileRects));
    assert.equal(home960.activeAction, 'examples');
    assert.ok(home960.tileFont >= 14 && home960.tileFont <= 22, '960: tytul kafla skalowany: ' + home960.tileFont);
    assert.ok(home960.descFont >= 9 && home960.descFont <= 14, '960: opis kafla skalowany: ' + home960.descFont);
    await small.screenshot({ path: path.join(OUT, 's249-start-960.png') });

    await small.keyboard.press('Enter');
    await small.waitForFunction(() => window.__tvMode.getScreen() === 'gallery', { timeout: 10000 });
    await sleep(350);
    const gal960 = await small.evaluate(() => {
      const img = document.getElementById('tv-gallery-img');
      const thumbs = [...document.querySelectorAll('#tv-gallery-strip .tv-thumb')];
      const active = document.activeElement;
      return {
        title: document.getElementById('tv-gallery-title').textContent,
        overflow: document.documentElement.scrollWidth > innerWidth + 1 || document.body.scrollWidth > innerWidth + 1,
        imgW: Math.round(img.getBoundingClientRect().width),
        thumbHeights: thumbs.map((t) => Math.round(t.getBoundingClientRect().height)),
        activeIndex: Number(active.getAttribute('data-tv-thumb')),
        activeOutline: getComputedStyle(active).outlineWidth
      };
    });
    assert.equal(gal960.title, 'Kuchnia');
    assert.equal(gal960.overflow, false, '960 galeria: brak overflow');
    assert.ok(gal960.imgW > 400, '960 galeria: duzy podglad: ' + gal960.imgW);
    assert.ok(gal960.thumbHeights.every((h) => h >= 44 && h <= 90), '960 galeria: miniatury >=44 px: ' + JSON.stringify(gal960.thumbHeights));
    assert.equal(gal960.activeIndex, 0);
    await small.screenshot({ path: path.join(OUT, 's249-gallery-960.png') });

    await small.keyboard.press('ArrowRight'); await sleep(250);
    assert.equal(await small.evaluate(() => document.getElementById('tv-gallery-title').textContent), 'Kuchnia z wyspą');
    await dispatchKey(small, 'Enter', 13, { repeat: true });
    await small.waitForFunction(() => window.__tvMode.getScreen() === 'preview', { timeout: 10000 });
    await small.waitForFunction(async () => {
      const st = await import('/js/store.js');
      return window.__tvMode.getScreen() === 'preview' && window.__tvMode.state.busy === false && document.getElementById('tv-preview-title').textContent === 'Kuchnia z wyspą' && st.state.elements.length > 20;
    }, { timeout: 120000 });
    await sleep(500);
    const prev960 = await small.evaluate(async () => {
      const sc = await import('/js/scene.js');
      const card = document.querySelector('.tv-preview-card').getBoundingClientRect();
      const dock = document.getElementById('tv-dock').getBoundingClientRect();
      const hints = document.getElementById('tv-dock-hints').getBoundingClientRect();
      const buttons = document.querySelector('.tv-dock-buttons').getBoundingClientRect();
      const acts = [...document.querySelectorAll('.tv-act')];
      const canvas = document.getElementById('canvas').getBoundingClientRect();
      const overlap = (a, b) => !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
      const bg = sc.scene && sc.scene.background;
      return {
        screen: window.__tvMode.getScreen(), vw: innerWidth, vh: innerHeight,
        overflow: document.documentElement.scrollWidth > innerWidth + 1 || document.body.scrollWidth > innerWidth + 1,
        card: { left: Math.round(card.left), top: Math.round(card.top), right: Math.round(card.right), bottom: Math.round(card.bottom), width: Math.round(card.width), pct: Math.round(card.width / innerWidth * 1000) / 10 },
        dock: { left: Math.round(dock.left), top: Math.round(dock.top), right: Math.round(dock.right), bottom: Math.round(dock.bottom) },
        hints: { left: Math.round(hints.left), top: Math.round(hints.top), right: Math.round(hints.right), bottom: Math.round(hints.bottom) },
        overlapCardDock: overlap(card, dock), overlapCardHints: overlap(card, hints), overlapHintsDock: overlap(hints, buttons),
        acts: acts.map((b) => ({ id: b.id, h: Math.round(b.getBoundingClientRect().height), left: Math.round(b.getBoundingClientRect().left), right: Math.round(b.getBoundingClientRect().right) })),
        canvas: { w: Math.round(canvas.width), h: Math.round(canvas.height) },
        bgTexture: !!(bg && bg.isTexture),
        activeId: document.activeElement && document.activeElement.id
      };
    });
    assert.equal(prev960.screen, 'preview');
    assert.equal(prev960.overflow, false, '960 podglad: brak overflow');
    assert.ok(prev960.card.width <= 285 && prev960.card.pct <= 30, '960 podglad: karta <=28% (max ~270 px): ' + JSON.stringify(prev960.card));
    assert.equal(prev960.overlapCardDock, false, '960: karta i dock nie nachodza: card=' + JSON.stringify(prev960.card) + ' dock=' + JSON.stringify(prev960.dock));
    assert.equal(prev960.overlapCardHints, false, '960: karta i podpowiedzi nie nachodza: hints=' + JSON.stringify(prev960.hints));
    assert.equal(prev960.overlapHintsDock, false, '960: podpowiedzi i przyciski nie nachodza');
    assert.ok(prev960.dock.left >= 0 && prev960.dock.right <= prev960.vw && prev960.dock.bottom <= prev960.vh, '960: dock w ekranie');
    assert.ok(prev960.hints.left >= 0 && prev960.hints.right <= prev960.vw && prev960.hints.bottom <= prev960.vh, '960: podpowiedzi w ekranie');
    assert.equal(prev960.acts.length, 5);
    assert.ok(prev960.acts.every((a) => a.h >= 64 && a.left >= 0 && a.right <= prev960.vw), '960: przyciski akcji >=64 px i w ekranie: ' + JSON.stringify(prev960.acts));
    assert.equal(prev960.canvas.w, prev960.vw, '960: canvas pelna szerokosc');
    assert.equal(prev960.canvas.h, prev960.vh, '960: canvas pelna wysokosc');
    assert.equal(prev960.bgTexture, true, '960: spojne tlo sceny');
    await small.screenshot({ path: path.join(OUT, 's249-preview-960.png') });

    await dispatchKey(small, 'Enter', 13, { repeat: true });
    await small.waitForFunction(() => window.__tvMode.getScreen() === 'presenting', { timeout: 10000 });
    await sleep(500);
    const pres960 = await small.evaluate(() => {
      const dock = document.getElementById('tv-dock').getBoundingClientRect();
      const hints = document.getElementById('tv-dock-hints').getBoundingClientRect();
      const buttons = document.querySelector('.tv-dock-buttons').getBoundingClientRect();
      const hudTop = document.querySelector('.tv-hud-top').getBoundingClientRect();
      const acts = [...document.querySelectorAll('.tv-act')];
      const overlap = (a, b) => !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
      return {
        screen: window.__tvMode.getScreen(), vw: innerWidth, vh: innerHeight,
        overflow: document.documentElement.scrollWidth > innerWidth + 1 || document.body.scrollWidth > innerWidth + 1,
        dock: { left: Math.round(dock.left), top: Math.round(dock.top), right: Math.round(dock.right), bottom: Math.round(dock.bottom) },
        hints: { left: Math.round(hints.left), top: Math.round(hints.top), right: Math.round(hints.right), bottom: Math.round(hints.bottom) },
        overlapHudDock: overlap(hudTop, dock),
        acts: acts.map((b) => ({ h: Math.round(b.getBoundingClientRect().height), left: Math.round(b.getBoundingClientRect().left), right: Math.round(b.getBoundingClientRect().right) })),
        activeId: document.activeElement && document.activeElement.id
      };
    });
    assert.equal(pres960.screen, 'presenting');
    assert.equal(pres960.overflow, false, '960 Prezentacja: brak overflow');
    assert.equal(pres960.overlapHudDock, false, '960: HUD u gory nie nachodzi na dock');
    assert.ok(pres960.dock.left >= 0 && pres960.dock.right <= pres960.vw && pres960.dock.bottom <= pres960.vh, '960 Prezentacja: dock w ekranie');
    assert.ok(pres960.hints.left >= 0 && pres960.hints.right <= pres960.vw && pres960.hints.top >= 0, '960 Prezentacja: podpowiedzi w ekranie');
    assert.ok(pres960.acts.every((a) => a.h >= 64 && a.left >= 0 && a.right <= pres960.vw), '960 Prezentacja: przyciski >=64 px w ekranie');
    assert.equal(pres960.activeId, 'tv-act-daynight');
    await small.screenshot({ path: path.join(OUT, 's249-presentation-960.png') });
    assert.deepEqual(smallErrors, [], '960: brak bledow JS');
    await small.close();

    // --- Autodetekcja po UA Tizen (bez ?tv=1) ---
    const tvPage = await browser.newPage();
    await tvPage.setUserAgent(TIZEN_UA);
    await tvPage.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
    const tvErrors = [];
    tvPage.on('pageerror', (e) => tvErrors.push(e.message));
    await tvPage.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 90000 });
    await tvPage.waitForFunction(() => !!window.__tvMode && document.body.classList.contains('tv-mode'), { timeout: 90000 });
    await sleep(600);
    const auto = await tvPage.evaluate(() => ({
      tv: document.body.classList.contains('tv-mode'),
      screen: window.__tvMode.getScreen(),
      homeVisible: !document.getElementById('tv-home').classList.contains('hidden'),
      activeAction: document.activeElement && document.activeElement.getAttribute ? document.activeElement.getAttribute('data-tv-action') : null
    }));
    assert.equal(auto.tv, true, 'UA Tizen/SmartTV wlacza tv-mode automatycznie');
    assert.equal(auto.screen, 'home');
    assert.equal(auto.homeVisible, true);
    assert.equal(auto.activeAction, 'examples');
    assert.deepEqual(tvErrors, []);
    await tvPage.close();
  } finally {
    await closeBrowser(browser);
    if (typeof srv.closeAllConnections === 'function') srv.closeAllConnections();
    await new Promise((r) => srv.close(r));
  }
});
