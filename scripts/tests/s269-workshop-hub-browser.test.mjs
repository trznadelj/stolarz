// @browser
// S269: Warsztat — jedno okno z 4 zakładkami; telefon 375x812 i desktop 1280x720.
// Sprawdza menu Warsztat (jedna pozycja), zakładki >=44 px, kafle, zapamiętanie zakładki, Esc/backdrop, kafel -> overlay BOM.
// Zrzuty: .openclaw/tmp/s269-workshop-1280x720.png, s269-workshop-375x812.png, s269-workshop-check-375x812.png.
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
const PROFILE_TAG = 's269-workshop-profile-' + process.pid;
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

async function openHub(page) {
  const menuHidden = await page.evaluate(() => document.getElementById('file-menu').classList.contains('hidden'));
  if (menuHidden) {
    await page.click('#btn-file');
    await page.waitForFunction(() => !document.getElementById('file-menu').classList.contains('hidden'), { timeout: 5000 });
  }
  await page.evaluate(() => { const g = document.getElementById('btn-workshop-root'); if (g) g.click(); });
  await page.waitForFunction(() => { const o = document.getElementById('overlay-workshop'); return o && !o.classList.contains('hidden'); }, { timeout: 5000 });
  await sleep(300);
}

const probe = () => {
  const ov = document.getElementById('overlay-workshop');
  const dlg = ov.querySelector('.ws-dialog');
  const r = dlg.getBoundingClientRect();
  const tabsEl = ov.querySelector('.ws-tabs');
  const tabs = [...ov.querySelectorAll('.ws-tab')].map((b) => {
    const br = b.getBoundingClientRect();
    const lbl = b.querySelector('[data-i18n]');
    return { tab: b.dataset.wsTab, sel: b.getAttribute('aria-selected'), h: Math.round(br.height), w: Math.round(br.width),
      ico: !!b.querySelector('.ws-ico'), label: lbl ? lbl.textContent.trim() : '', right: Math.round(br.right) };
  });
  const activePanel = ov.querySelector('.ws-panel:not(.hidden)');
  const tiles = activePanel ? [...activePanel.querySelectorAll('.ws-tile')].map((b) => {
    const br = b.getBoundingClientRect();
    return { open: b.dataset.wsOpen, h: Math.round(br.height), w: Math.round(br.width), left: Math.round(br.left), visible: br.width > 0 && br.height > 0 };
  }) : [];
  return {
    hidden: ov.classList.contains('hidden'),
    rect: { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) },
    vw: window.innerWidth, vh: window.innerHeight,
    tabs, tabsScroll: { sw: tabsEl.scrollWidth, cw: tabsEl.clientWidth, ox: getComputedStyle(tabsEl).overflowX, oy: getComputedStyle(tabsEl).overflowY },
    active: activePanel ? activePanel.dataset.wsPanel : null,
    tiles,
    badge: document.getElementById('ws-drc-badge').textContent,
    badgeCls: document.getElementById('ws-drc-badge').className,
    badgeTitle: document.getElementById('ws-drc-badge').title,
    docScrollW: document.documentElement.scrollWidth
  };
};

test('S269: Warsztat — jedno okno z zakładkami na 1280x720 i 375x812, zrzuty', { timeout: 240000 }, async () => {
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
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--enable-unsafe-swiftshader', '--window-size=1280,720', '--hide-scrollbars', '--force-color-profile=srgb']
  });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    page.setDefaultNavigationTimeout(90000);
    await page.evaluateOnNewDocument(() => { try { localStorage.setItem('stolarz-intro-done', '1'); localStorage.setItem('stolarz_lang', 'pl'); } catch (e) {} });

    await page.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForFunction(() => document.body.classList.contains('app-mode'), { timeout: 90000 });
    await sleep(1000);

    // --- 1) S688: root Warsztat otwiera okno Warsztatu bez podmenu; podmenu Produkcja w ukrytych wyzwalaczach ---
    await page.click('#btn-file');
    await page.waitForFunction(() => !document.getElementById('file-menu').classList.contains('hidden'), { timeout: 5000 });
    const rootOk = await page.evaluate(() => { const b = document.getElementById('btn-workshop-root'); return !!b && !b.hasAttribute('aria-haspopup') && !b.querySelector('.fm-chevron'); });
    assert.equal(rootOk, true, 'root Warsztat bez chevrona/aria-haspopup');
    await page.evaluate(() => { document.getElementById('btn-workshop-root').click(); });
    await page.waitForFunction(() => !document.getElementById('overlay-workshop').classList.contains('hidden'), { timeout: 5000 });
    assert.equal(await page.evaluate(() => document.getElementById('file-menu').classList.contains('hidden')), true, 'menu zamkNiete po kliknieciu Warsztat');
    const legacyOk = await page.evaluate(() => { const v = document.querySelector('[data-fm-view="production"]'); return !!v && !!v.closest('#legacy-triggers'); });
    assert.equal(legacyOk, true, 'podmenu Produkcja w #legacy-triggers');

    // --- 2) Otwarcie okna (desktop 1280x720) ---
    await page.click('#btn-workshop');
    await page.waitForFunction(() => !document.getElementById('overlay-workshop').classList.contains('hidden'), { timeout: 5000 });
    await sleep(350);
    const d = await page.evaluate(probe);
    assert.equal(d.hidden, false, 'okno otwarte');
    assert.ok(d.rect.l >= 0 && d.rect.t >= 0 && d.rect.r <= d.vw && d.rect.b <= d.vh, 'okno w ekranie: ' + JSON.stringify(d.rect));
    assert.equal(d.tabs.length, 4, '4 zakładki');
    assert.deepEqual(d.tabs.map((t) => t.tab), ['parts', 'cut', 'check', 'package'], 'kolejność zakładek');
    for (const t of d.tabs) {
      assert.ok(t.h >= 44, 'zakładka >= 44 px: ' + t.tab + ' (' + t.h + ')');
      assert.ok(t.ico, 'ikona na zakładce: ' + t.tab);
      assert.ok(t.label.length > 2, 'nazwa zakładki: ' + t.tab);
    }
    assert.equal(d.tabsScroll.ox, 'auto', 'zakładki przewijane w poziomie');
    assert.equal(d.active, 'parts', 'domyślna zakładka: Lista części');
    assert.deepEqual(d.tiles.map((t) => t.open), ['btn-bom', 'btn-shop', 'btn-quote-menu', 'btn-price-list-menu'], 'kafle zakładki 1');
    for (const t of d.tiles) { assert.ok(t.visible && t.h >= 44, 'kafel widoczny >= 44 px: ' + t.open); }
    assert.ok(d.badge && d.badge.trim().length > 0, 'licznik DRC na zakładce Kontrola: ' + JSON.stringify(d.badge));
    await page.screenshot({ path: path.join(OUT, 's269-workshop-1280x720.png') });

    // zakładka Rozkrój
    await page.click('.ws-tab[data-ws-tab="cut"]');
    await sleep(200);
    const cutTab = await page.evaluate(probe);
    assert.equal(cutTab.active, 'cut', 'przełączenie na Rozkrój');
    assert.deepEqual(cutTab.tiles.map((t) => t.open), ['btn-cut-menu', 'btn-assembly-menu', 'btn-measure-menu', 'btn-elevations'], 'kafle zakładki 2');

    // --- 3) Esc zamyka, ponowne otwarcie wraca na tę samą zakładkę ---
    await page.keyboard.press('Escape');
    await sleep(250);
    assert.equal(await page.evaluate(() => document.getElementById('overlay-workshop').classList.contains('hidden')), true, 'Esc zamyka okno');
    await openHub(page);
    const reopen = await page.evaluate(probe);
    assert.equal(reopen.active, 'cut', 'po ponownym otwarciu ta sama zakładka (Rozkrój)');
    // zakładka Paczka produkcyjna
    await page.click('.ws-tab[data-ws-tab="package"]');
    await sleep(200);
    const pkg = await page.evaluate(probe);
    assert.equal(pkg.active, 'package', 'przełączenie na Paczkę produkcyjną');
    assert.deepEqual(pkg.tiles.map((t) => t.open), ['btn-package-menu'], 'kafle zakładki Paczka');

    // --- 4) Backdrop zamyka (klik poza oknem na desktopie) ---
    await page.mouse.click(5, 5);
    await sleep(250);
    assert.equal(await page.evaluate(() => document.getElementById('overlay-workshop').classList.contains('hidden')), true, 'klik w tło zamyka okno');

    // --- 5) Zakładka Kontrola + licznik DRC + kafel otwiera dotychczasowy overlay ---
    await openHub(page);
    await page.click('.ws-tab[data-ws-tab="check"]');
    await sleep(200);
    const chk = await page.evaluate(probe);
    assert.equal(chk.active, 'check', 'przełączenie na Kontrolę');
    assert.deepEqual(chk.tiles.map((t) => t.open), ['btn-drc'], 'kafel Kontroli');
    assert.ok(chk.badge.trim().length > 0, 'plakietka DRC niepusta');
    assert.match(chk.badgeTitle, /Błędy|Brak błędów/, 'tytuł plakietki DRC: ' + chk.badgeTitle);

    await page.click('.ws-tab[data-ws-tab="parts"]');
    await sleep(200);
    await page.click('.ws-tile[data-ws-open="btn-bom"]');
    await page.waitForFunction(() => !document.getElementById('overlay-bom').classList.contains('hidden'), { timeout: 5000 });
    const afterTile = await page.evaluate(() => ({
      hubHidden: document.getElementById('overlay-workshop').classList.contains('hidden'),
      bomOpen: !document.getElementById('overlay-bom').classList.contains('hidden'),
      bomContent: (document.getElementById('bom-content') || {}).innerHTML.length || 0
    }));
    assert.equal(afterTile.hubHidden, true, 'kafel zamyka okno Warsztat');
    assert.equal(afterTile.bomOpen, true, 'kafel otwiera dotychczasowy overlay BOM (ten sam handler)');
    assert.ok(afterTile.bomContent > 0, 'BOM wyrenderowany');
    await page.evaluate(() => document.getElementById('overlay-bom').classList.add('hidden'));

    // --- 6) Telefon 375x812 ---
    await page.setViewport({ width: 375, height: 812, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    await sleep(600);
    await openHub(page);
    const m = await page.evaluate(probe);
    assert.ok(m.rect.w >= 374 && m.rect.h >= 811, 'pełny ekran na telefonie: ' + JSON.stringify(m.rect));
    assert.ok(m.rect.l === 0 && m.rect.t === 0, 'okno od krawędzi (0,0): ' + JSON.stringify(m.rect));
    assert.equal(m.tabs.length, 4, '4 zakładki na telefonie');
    for (const t of m.tabs) assert.ok(t.h >= 44, 'zakładka >= 44 px na telefonie: ' + t.tab + ' (' + t.h + ')');
    assert.equal(m.tabsScroll.ox, 'auto', 'zakładki przewijane na telefonie');
    assert.ok(m.tabsScroll.sw > m.tabsScroll.cw, 'zakładki szersze niż ekran (przewijane): ' + JSON.stringify(m.tabsScroll));
    assert.equal(m.active, 'parts', 'po zmianie rozmiaru nadal aktywna zakładka (parts)');
    assert.deepEqual(m.tiles.map((t) => t.open), ['btn-bom', 'btn-shop', 'btn-quote-menu', 'btn-price-list-menu'], 'kafle na telefonie');
    for (const t of m.tiles) assert.ok(t.visible && t.h >= 44 && t.w >= 300, 'kafel mobilny >= 44 px, pełna szerokość: ' + JSON.stringify(t));
    assert.ok(m.docScrollW <= m.vw + 1, 'brak poziomego przewijania strony: ' + m.docScrollW + ' > ' + m.vw);
    await page.screenshot({ path: path.join(OUT, 's269-workshop-375x812.png') });

    await page.evaluate(() => document.querySelector('.ws-tab[data-ws-tab="check"]').click());
    await sleep(250);
    await page.screenshot({ path: path.join(OUT, 's269-workshop-check-375x812.png') });

    assert.deepEqual(pageErrors, [], 'błędy JS strony: ' + JSON.stringify(pageErrors));
  } finally {
    await closeBrowser(browser);
    srv.close();
  }
});
