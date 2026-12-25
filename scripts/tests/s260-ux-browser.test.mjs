// @browser
// S260: test przegladarkowy telefonu (Puppeteer, 375x812): (A) overlay-rooms z grupami i naglowkami,
// (B) pasek z Cofnij po lewej (order 1, przed Widokiem/renderem), wyrazny styl i >=44 px.
// Zrzuty: .openclaw/tmp/s260-rooms-groups-375.png, .openclaw/tmp/s260-bar-375.png.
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
const PROFILE_TAG = 's260-ux-profile-' + process.pid;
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

test('S260: telefon 375x812 — przykłady w grupach, Cofnij po lewej i wyrazny, zrzuty', { timeout: 240000 }, async () => {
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
    page.setDefaultNavigationTimeout(120000);
    await page.evaluateOnNewDocument(() => { try { localStorage.setItem('stolarz-intro-done', '1'); } catch (e) {} });
    await page.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForFunction(() => document.body.classList.contains('app-mode'), { timeout: 120000 });
    await sleep(1200);

    // --- B) Pasek: Cofnij po lewej (zaraz za hamburgerem), przed Widokiem/renderem/Wiecej ---
    const probeBar = () => {
      const q = (id) => document.getElementById(id);
      const rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) }; };
      const cs = (el) => el ? getComputedStyle(el) : null;
      const undo = q('undo-group'), bu = q('btn-undo'), br = q('btn-redo');
      const ico = bu ? bu.querySelector('.tb-ico') : null;
      return {
        vw: window.innerWidth, scrollW: document.documentElement.scrollWidth,
        ham: rect(q('btn-file')), name: rect(q('project-name')), undo: rect(undo), view: rect(q('view-wrap')), render: rect(q('render-wrap')), more: rect(q('btn-more')),
        undoOrder: undo ? cs(undo).order : null,
        undoBtn: rect(bu), redoBtn: rect(br),
        undoBg: bu ? cs(bu).backgroundColor : null, undoColor: bu ? cs(bu).color : null, undoOpacity: bu ? cs(bu).opacity : null,
        redoOpacity: br ? cs(br).opacity : null,
        icoSize: ico ? parseFloat(cs(ico).fontSize) : 0,
        disabled: { undo: bu ? bu.disabled : null, redo: br ? br.disabled : null }
      };
    };
    let b = await page.evaluate(probeBar);
    assert.equal(b.undoOrder, '1', 'Cofnij ma order 1 (poczatek rzedu)');
    assert.ok(b.ham && b.undo && b.ham.right <= b.undo.left, 'Cofnij zaraz za hamburgerem (' + JSON.stringify([b.ham, b.undo]) + ')');
    assert.ok(b.undo.right <= b.view.left, 'Cofnij przed Widokiem (' + b.undo.right + ' <= ' + b.view.left + ')');
    assert.ok(b.view.right <= b.render.left, 'Widok przed renderem');
    assert.ok(b.render.right <= b.more.left, 'render przed Wiecej');
    assert.ok(b.more.right <= b.vw && b.scrollW <= b.vw + 1, 'brak poziomego overflow (' + b.scrollW + ' <= ' + b.vw + ')');
    assert.ok(b.undoBtn.width >= 44 && b.undoBtn.height >= 44, 'Cofnij tap >= 44 px (' + b.undoBtn.width + 'x' + b.undoBtn.height + ')');
    assert.ok(b.redoBtn.width >= 44 && b.redoBtn.height >= 44, 'Ponow tap >= 44 px');
    assert.ok(b.icoSize >= 20, 'wieksza ikona Cofnij (' + b.icoSize + 'px)');
    assert.ok(Number(b.undoOpacity) <= 0.5, 'puste Cofnij czytelnie wyszarzone (opacity ' + b.undoOpacity + ')');
    // prawdziwa akcja -> Cofnij aktywny (kolor akcentu, pelna widocznosc)
    await page.evaluate(() => { const d = document.getElementById('btn-room-door'); if (d) d.click(); });
    await sleep(700);
    b = await page.evaluate(probeBar);
    assert.equal(b.disabled.undo, false, 'po dodaniu drzwi Cofnij aktywne');
    assert.equal(Number(b.undoOpacity), 1, 'aktywne Cofnij w pelni widoczne');
    assert.match(String(b.undoBg), /224, 163, 59/, 'aktywne Cofnij w kolorze akcentu (' + b.undoBg + ')');
    assert.ok(Number(b.redoOpacity) <= 0.5, 'Ponow (puste) wyszarzone');
    await page.screenshot({ path: path.join(OUT, 's260-bar-375.png') });

    // --- A) Overlay "Wszystkie przykłady…": grupy z naglowkami ---
    await page.evaluate(() => { document.getElementById('btn-room-presets').click(); });
    await page.waitForFunction(() => !document.getElementById('overlay-rooms').classList.contains('hidden'), { timeout: 5000 });
    await sleep(500);
    const rooms = await page.evaluate(() => {
      const ov = document.getElementById('overlay-rooms');
      const secs = [...ov.querySelectorAll('.rooms-group')].map((s) => ({
        id: s.dataset.roomGroup,
        title: ((s.querySelector('.rooms-group-title') || {}).textContent || '').trim(),
        cards: s.querySelectorAll('.room-card').length,
        gridCols: getComputedStyle(s.querySelector('.rooms-group-grid')).gridTemplateColumns.split(' ').length
      }));
      const grid = document.getElementById('rooms-grid');
      return {
        secs, newCards: ov.querySelectorAll('.rooms-new-row .room-card').length,
        total: ov.querySelectorAll('.room-card').length,
        display: getComputedStyle(grid).display, gridOverflow: grid.scrollWidth > grid.clientWidth + 1,
        overlayOverflow: ov.querySelector('.dialog-body').scrollWidth > ov.querySelector('.dialog-body').clientWidth + 1,
        scrollW: document.documentElement.scrollWidth, vw: innerWidth
      };
    });
    assert.deepEqual(rooms.secs.map((s) => s.id), ['kitchen', 'living', 'bedroom', 'kids', 'bath', 'utility', 'whole'], 'kolejnosc grup');
    assert.deepEqual(rooms.secs.map((s) => s.title), ['Kuchnie', 'Salony', 'Sypialnie', 'Pokoje dziecięce', 'Łazienki', 'Gospodarcze i biuro', 'Całe wnętrza'], 'naglowki grup');
    for (const s of rooms.secs) {
      assert.ok(s.cards >= 1, 'grupa ' + s.id + ' ma kafle');
      assert.equal(s.gridCols, 2, 'grupa ' + s.id + ' w 2 kolumnach na telefonie');
    }
    assert.equal(rooms.newCards, 1, 'karta Nowe pomieszczenie');
    assert.equal(rooms.total, 23, 'wszystkie 23 kafle (18 presetow + 4 specjalne + nowe)');
    assert.equal(rooms.display, 'block', 'sekcje zamiast plaskiej siatki');
    assert.equal(rooms.gridOverflow, false, 'brak overflow w liscie przykladow');
    assert.equal(rooms.overlayOverflow, false, 'brak poziomego overflow w oknie');
    assert.ok(rooms.scrollW <= rooms.vw + 1, 'brak overflow strony');
    await page.screenshot({ path: path.join(OUT, 's260-rooms-groups-375.png') });

    assert.deepEqual(pageErrors, [], 'brak bledow JS na stronie: ' + pageErrors.join(' | '));
  } finally {
    await closeBrowser(browser);
    try { srv.close(); } catch (e) {}
  }
});
