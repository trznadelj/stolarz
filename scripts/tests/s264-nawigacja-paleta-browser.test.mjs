// @browser
// S264: paleta "Nawigacja" - test przegladarkowy 375x812 i 1280x720.
// Sprawdza: brak widocznych #view-rot-left/right na belce, paleta z pozycjami (obrot L/P, Orbita, Chodzenie),
// klik obrotu obraca widok, tryb chodzenia z palety dziala jak pill #pres-nav, pasek sie nie przelewa,
// menu miesci sie w ekranie. Zrzuty: docs/renders/s264-nawigacja-375x812.png, s264-nawigacja-1280x720.png.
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

const rectOf = (id) => {
  const el = document.getElementById(id);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height, display: getComputedStyle(el).display, visibility: getComputedStyle(el).visibility };
};
const overlaps = (a, b) => a && b && a.width > 0 && b.width > 0 && a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;

test('S264: paleta Nawigacja na belce - 375x812 i 1280x720, obrot i tryb chodzenia, zrzuty', { timeout: 420000 }, async () => {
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
    await page.setViewport({ width: 375, height: 812, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    await page.evaluateOnNewDocument(() => { try { localStorage.setItem('stolarz_quality', 'low'); localStorage.setItem('stolarz-intro-done', '1'); } catch (e) {} });
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    page.setDefaultNavigationTimeout(180000);
    await page.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 180000 });
    await page.waitForFunction(() => !!(window.__presNavSet && window.__walkState && document.getElementById('btn-room-kuchnia-szawlowa')), { timeout: 90000 });
    await sleep(600);
    await page.evaluate(async () => {
      const sc = await import('/js/scene.js');
      if (sc.setFastRender) sc.setFastRender(true);
      document.querySelectorAll('.overlay,.coach,.learn-panel,#intro').forEach((el) => el.classList.add('hidden'));
    });
    await page.evaluate(() => { const b = document.getElementById('btn-room-kuchnia-szawlowa'); if (b) b.click(); });
    await page.waitForFunction(() => document.body.dataset.mode === 'presentation', { timeout: 60000 }).catch(() => {});
    await sleep(1200);
    const mode0 = await page.evaluate(() => document.body.dataset.mode);
    if (mode0 !== 'presentation') {
      await page.evaluate(() => { const b = document.querySelector('.mode-seg-btn[data-mode="presentation"], .mode-btn[data-mode="presentation"]'); if (b) b.click(); });
      await page.waitForFunction(() => document.body.dataset.mode === 'presentation', { timeout: 15000 });
    }
    await sleep(800);
    await page.evaluate(() => { window.requestAnimationFrame = () => 0; });
    await sleep(300);

    // --- 1. 375x812: stare przyciski obrotu niewidoczne, paleta widoczna, pasek sie nie przelewa ---
    const m0 = await page.evaluate((fn) => {
      const rect = new Function('return ' + fn)();
      const ids = ['btn-file', 'project-name', 'view-wrap', 'render-wrap', 'nav-wrap', 'undo-group', 'btn-more'];
      const boxes = {};
      ids.forEach((id) => { const r = document.getElementById(id); if (r) { const b = r.getBoundingClientRect(); boxes[id] = { left: b.left, right: b.right, top: b.top, bottom: b.bottom, width: b.width, height: b.height }; } });
      const tb = document.getElementById('topbar');
      const tbr = tb.getBoundingClientRect();
      return {
        rotL: rect('view-rot-left'), rotR: rect('view-rot-right'),
        navBtn: rect('nav-btn'), navWrap: rect('nav-wrap'),
        navLabel: getComputedStyle(document.getElementById('nav-label')).display,
        boxes, topbar: { left: tbr.left, right: tbr.right, top: tbr.top, bottom: tbr.bottom, scrollW: tb.scrollWidth, clientW: tb.clientWidth, h: tbr.height },
        vw: window.innerWidth, docScrollW: document.documentElement.scrollWidth,
        pill: rect('pres-nav'), mode: window.__presNavMode()
      };
    }, rectOf.toString());
    assert.equal(m0.rotL.display, 'none', '375: #view-rot-left ukryty');
    assert.equal(m0.rotR.display, 'none', '375: #view-rot-right ukryty');
    assert.ok(m0.navBtn && m0.navBtn.width >= 44 && m0.navBtn.height >= 44, '375: przycisk palety tap >= 44 px (' + JSON.stringify(m0.navBtn) + ')');
    assert.ok(m0.navBtn.left >= 0 && m0.navBtn.right <= 375 && m0.navBtn.top >= 0 && m0.navBtn.bottom <= 112, '375: paleta w pasku i w ekranie');
    assert.equal(m0.navLabel, 'none', '375: sama ikona palety');
    assert.ok(m0.docScrollW <= 376, '375: brak poziomego overflow (' + m0.docScrollW + ')');
    assert.ok(m0.topbar.scrollW <= m0.topbar.clientW + 1, '375: pasek nie przelewa sie (' + m0.topbar.scrollW + ' <= ' + m0.topbar.clientW + ')');
    for (const [id, b] of Object.entries(m0.boxes)) {
      assert.ok(b.left >= -1 && b.right <= 376, '375: ' + id + ' w ekranie (' + JSON.stringify(b) + ')');
      assert.ok(b.bottom <= m0.topbar.bottom + 1, '375: ' + id + ' w pasku');
    }
    const vis = Object.entries(m0.boxes).filter(([, b]) => b.width > 0);
    for (let i = 0; i < vis.length; i++) for (let j = i + 1; j < vis.length; j++) {
      assert.ok(!overlaps(vis[i][1], vis[j][1]), '375: brak nachodzenia ' + vis[i][0] + ' / ' + vis[j][0]);
    }
    assert.equal(m0.mode, 'orbit', '375: start w Orbicie');
    assert.ok(m0.pill && m0.pill.display === 'flex', '375: pill #pres-nav nadal widoczny w Prezentacji (S250)');

    // --- 2. Otwarcie palety: pozycje sa, menu w ekranie ---
    await page.click('#nav-btn');
    await sleep(250);
    const menuM = await page.evaluate((fn) => {
      const rect = new Function('return ' + fn)();
      const m = document.getElementById('nav-menu');
      const mr = m.getBoundingClientRect();
      return {
        hidden: m.classList.contains('hidden'), expanded: document.getElementById('nav-btn').getAttribute('aria-expanded'),
        menu: { left: mr.left, right: mr.right, top: mr.top, bottom: mr.bottom, width: mr.width, height: mr.height },
        rotL: rect('nav-rot-left'), rotR: rect('nav-rot-right'), orbit: rect('nav-orbit'), walk: rect('nav-walk'),
        labels: {
          label: (document.getElementById('nav-label') || {}).textContent.trim(),
          rotL: document.getElementById('nav-rot-left').textContent.replace(/\s+/g, ' ').trim(),
          rotR: document.getElementById('nav-rot-right').textContent.replace(/\s+/g, ' ').trim(),
          orbit: document.getElementById('nav-orbit').textContent.replace(/\s+/g, ' ').trim(),
          walk: document.getElementById('nav-walk').textContent.replace(/\s+/g, ' ').trim()
        },
        orbitChecked: document.getElementById('nav-orbit').getAttribute('aria-checked'),
        walkChecked: document.getElementById('nav-walk').getAttribute('aria-checked')
      };
    }, rectOf.toString());
    assert.equal(menuM.hidden, false, '375: menu otwarte');
    assert.equal(menuM.expanded, 'true', '375: aria-expanded=true');
    for (const k of ['rotL', 'rotR', 'orbit', 'walk']) assert.ok(menuM[k] && menuM[k].display !== 'none' && menuM[k].height >= 44, '375: pozycja ' + k + ' widoczna i tap >= 44 (' + JSON.stringify(menuM[k]) + ')');
    assert.ok(menuM.menu.left >= 0 && menuM.menu.right <= 375 && menuM.menu.top >= 0 && menuM.menu.bottom <= 812, '375: menu w ekranie (' + JSON.stringify(menuM.menu) + ')');
    assert.match(menuM.labels.rotL, /Obróć w lewo/); assert.match(menuM.labels.rotR, /Obróć w prawo/);
    assert.match(menuM.labels.orbit, /Orbita/); assert.match(menuM.labels.walk, /Chodzenie/);
    assert.equal(menuM.orbitChecked, 'true'); assert.equal(menuM.walkChecked, 'false');
    await page.screenshot({ path: path.join(OUT, 's264-nawigacja-375x812.png') });

    // --- 3. Klik obrotu w palecie obraca widok o 15° (jak wczesniej) ---
    const az = () => page.evaluate(async () => {
      const sc = await import('/js/scene.js');
      const st = sc.getCamState();
      const dx = st.pos[0] - st.target[0], dz = st.pos[2] - st.target[2];
      return Math.atan2(dx, dz) * 180 / Math.PI;
    });
    const a0 = await az();
    await page.click('#nav-rot-left');
    await sleep(250);
    const a1 = await az();
    let d = a1 - a0; while (d > 180) d -= 360; while (d < -180) d += 360;
    assert.ok(Math.abs(d) > 8 && Math.abs(d) < 22, '375: klik obrotu w lewo obraca widok o ~15° (delta ' + d.toFixed(1) + ')');
    assert.ok(d < 0, '375: w lewo = ujemny kat (' + d.toFixed(1) + ')');
    const stillOpen = await page.evaluate(() => !document.getElementById('nav-menu').classList.contains('hidden'));
    assert.ok(stillOpen, '375: po kliknieciu obrotu menu zostaje otwarte (mozna krecic dalej)');
    await page.click('#nav-rot-right');
    await sleep(250);
    const a2 = await az();
    let d2 = a2 - a1; while (d2 > 180) d2 -= 360; while (d2 < -180) d2 += 360;
    assert.ok(Math.abs(d2) > 8 && Math.abs(d2) < 22 && d2 > 0, '375: obrot w prawo = dodatni ~15° (' + d2.toFixed(1) + ')');

    // --- 4. Tryb chodzenia z palety (to samo co #pres-nav / __presNavSet) ---
    await page.click('#nav-walk');
    await page.waitForFunction(() => window.__presNavMode() === 'walk', { timeout: 10000 });
    const walk = await page.evaluate(() => ({
      mode: window.__presNavMode(), walkMode: document.body.classList.contains('walk-mode'),
      w: document.getElementById('walk-ui').className,
      orbitP: document.getElementById('pres-nav-orbit').getAttribute('aria-pressed'),
      walkP: document.getElementById('pres-nav-walk').getAttribute('aria-pressed'),
      menuHidden: document.getElementById('nav-menu').classList.contains('hidden')
    }));
    assert.equal(walk.mode, 'walk'); assert.ok(walk.walkMode, '375: body.walk-mode'); assert.ok(!walk.w.includes('hidden'), '375: joystick widoczny');
    assert.equal(walk.walkP, 'true'); assert.equal(walk.orbitP, 'false'); assert.ok(walk.menuHidden, '375: menu zamyka sie po wyborze trybu');
    await page.click('#nav-btn'); await sleep(200);
    const walkChecked = await page.evaluate(() => ({ orbit: document.getElementById('nav-orbit').getAttribute('aria-checked'), walk: document.getElementById('nav-walk').getAttribute('aria-checked'), active: document.getElementById('nav-walk').classList.contains('active'), hidden: document.getElementById('nav-menu').classList.contains('hidden') }));
    assert.equal(walkChecked.hidden, false); assert.equal(walkChecked.walk, 'true'); assert.equal(walkChecked.orbit, 'false'); assert.ok(walkChecked.active, '375: aktywna pozycja w palecie');
    await page.click('#nav-orbit');
    await page.waitForFunction(() => window.__presNavMode() === 'orbit', { timeout: 10000 });
    assert.equal(await page.evaluate(() => document.body.classList.contains('walk-mode')), false, '375: powrot do Orbity');
    // toggle zamykania palety przez przycisk
    await page.click('#nav-btn'); await sleep(150);
    const openNow = await page.evaluate(() => !document.getElementById('nav-menu').classList.contains('hidden'));
    assert.ok(openNow, '375: klik palety otwiera menu');
    await page.click('#nav-btn'); await sleep(150);
    assert.equal(await page.evaluate(() => document.getElementById('nav-menu').classList.contains('hidden')), true, '375: ponowny klik zamyka menu');

    // --- 5. Desktop 1280x720 ---
    await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1, isMobile: false, hasTouch: false });
    await sleep(700);
    // Na 1280 sprawdzamy palete w Prezentacji (Orbita/Chodzenie) - wymuszamy tryb, jesli demo samo wrocilo do Pokoju.
    await page.evaluate(() => { if (document.body.dataset.mode !== 'presentation') { const b = document.querySelector('.mode-btn[data-mode="presentation"], .mode-seg-btn[data-mode="presentation"]'); if (b) b.click(); } });
    await page.waitForFunction(() => document.body.dataset.mode === 'presentation', { timeout: 15000 });
    await sleep(500);
    const d0 = await page.evaluate((fn) => {
      const rect = new Function('return ' + fn)();
      const tb = document.getElementById('topbar'); const tbr = tb.getBoundingClientRect();
      return {
        rotL: rect('view-rot-left'), rotR: rect('view-rot-right'),
        navBtn: rect('nav-btn'), navLabel: (document.getElementById('nav-label') || {}).textContent.trim(),
        navLabelDisplay: getComputedStyle(document.getElementById('nav-label')).display,
        topbar: { left: tbr.left, right: tbr.right, bottom: tbr.bottom, scrollW: tb.scrollWidth, clientW: tb.clientWidth },
        vw: window.innerWidth, docScrollW: document.documentElement.scrollWidth,
        more: rect('btn-more'), pill: rect('pres-nav')
      };
    }, rectOf.toString());
    assert.equal(d0.rotL.display, 'none', '1280: #view-rot-left ukryty'); assert.equal(d0.rotR.display, 'none', '1280: #view-rot-right ukryty');
    assert.ok(d0.navBtn && d0.navBtn.width > 0 && d0.navBtn.height > 0, '1280: przycisk palety widoczny');
    assert.equal(d0.navLabel, 'Nawigacja'); assert.notEqual(d0.navLabelDisplay, 'none', '1280: etykieta widoczna');
    assert.equal(d0.pill.display, 'none', '1280: pill #pres-nav ukryty (tryb jest w palecie, brak nakladania na menu)');
    assert.ok(d0.docScrollW <= 1281, '1280: brak poziomego overflow');
    assert.ok(d0.topbar.scrollW <= d0.topbar.clientW + 1, '1280: pasek nie przelewa sie (' + d0.topbar.scrollW + ' <= ' + d0.topbar.clientW + ')');
    await page.click('#nav-btn'); await sleep(250);
    const dm = await page.evaluate((fn) => {
      const rect = new Function('return ' + fn)();
      const m = document.getElementById('nav-menu'); const mr = m.getBoundingClientRect();
      return { hidden: m.classList.contains('hidden'), menu: { left: mr.left, right: mr.right, top: mr.top, bottom: mr.bottom }, rotL: rect('nav-rot-left'), rotR: rect('nav-rot-right'), orbit: rect('nav-orbit'), walk: rect('nav-walk') };
    }, rectOf.toString());
    await page.screenshot({ path: path.join(OUT, 's264-nawigacja-1280x720.png') });
    const dbg = await page.evaluate(() => ({ mode: document.body.dataset.mode, cls: document.body.className, navCls: document.getElementById('nav-orbit').className, orbitDisp: getComputedStyle(document.getElementById('nav-orbit')).display, menuOpen: !document.getElementById('nav-menu').classList.contains('hidden'), presMode: window.__presNavMode() }));
    assert.equal(dm.hidden, false, '1280: menu otwarte');
    assert.ok(dm.menu.left >= 0 && dm.menu.right <= 1280 && dm.menu.top >= 0 && dm.menu.bottom <= 720, '1280: menu w ekranie (' + JSON.stringify(dm.menu) + ')');
    for (const k of ['rotL', 'orbit', 'walk']) assert.ok(dm[k] && dm[k].display !== 'none' && dm[k].width > 0, '1280: pozycja ' + k + ' widoczna ' + JSON.stringify(dbg) + ' ' + JSON.stringify(dm));
    // klik obrotu w palecie na desktopie
    const d0a = await az();
    await page.click('#nav-rot-right'); await sleep(250);
    const d1a = await az();
    let dd = d1a - d0a; while (dd > 180) dd -= 360; while (dd < -180) dd += 360;
    assert.ok(Math.abs(dd) > 8 && Math.abs(dd) < 22 && dd > 0, '1280: obrot w prawo obraca widok o ~15° (' + dd.toFixed(1) + ')');
    // poza menu zamyka palete
    await page.mouse.click(640, 500); await sleep(200);
    assert.equal(await page.evaluate(() => document.getElementById('nav-menu').classList.contains('hidden')), true, '1280: klik poza menu zamyka palete');
    // zmiana trybu pracy chowa Orbita/Chodzenie w palecie (tylko Prezentacja), obrot zostaje
    await page.evaluate(() => { const b = document.querySelector('.mode-btn[data-mode="furniture"]'); if (b) b.click(); });
    await sleep(500);
    const inFurn = await page.evaluate(() => ({ mode: document.body.dataset.mode, orbit: getComputedStyle(document.getElementById('nav-orbit')).display, rot: getComputedStyle(document.getElementById('nav-rot-left')).display, nav: getComputedStyle(document.getElementById('nav-wrap')).display }));
    assert.notEqual(inFurn.mode, 'presentation', '1280: przeszelismy do Pokoju');
    assert.equal(inFurn.orbit, 'none', '1280: Orbita/Chodzenie ukryte poza Prezentacja');
    assert.notEqual(inFurn.rot, 'none', '1280: obrot widoku zostaje w palecie');
    assert.notEqual(inFurn.nav, 'none', '1280: paleta widoczna w Pokoju');
    assert.deepEqual(pageErrors, [], 'brak bledow strony: ' + pageErrors.join(' | '));
  } finally {
    await closeBrowser(browser);
    srv.close();
  }
});
