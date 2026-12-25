// @browser
// S254: test przegladarkowy telefonu (Puppeteer, 375x812): przycisk trybu renderowania w pasku obok Widoku,
// menu z 4 pozycjami (>=44 px, etykiety widoczne, bez ucinania), brak render-wrap w arkuszu Wiecej, zrzuty .openclaw/tmp/s254-*.png.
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
const PROFILE_TAG = 's254-render-profile-' + process.pid;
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

const barProbe = () => {
  const q = (id) => document.getElementById(id);
  const rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) }; };
  const view = q('view-btn'), render = q('render-btn'), undo = q('undo-group'), more = q('btn-more'), wrap = q('render-wrap');
  const cs = (el) => el ? getComputedStyle(el) : null;
  return {
    vw: window.innerWidth, vh: window.innerHeight,
    scrollW: document.documentElement.scrollWidth,
    parent: wrap && wrap.parentElement ? wrap.parentElement.id : null,
    inTopbar: !!(wrap && wrap.closest('#topbar')),
    inMore: !!(wrap && wrap.closest('#mobile-more-body')),
    wrapDisplay: wrap ? cs(wrap).display : null,
    wrapOrder: wrap ? cs(wrap).order : null,
    view: rect(view), render: rect(render), undo: rect(undo), more: rect(more),
    viewH: view ? Math.round(view.getBoundingClientRect().height) : 0,
    renderH: render ? Math.round(render.getBoundingClientRect().height) : 0,
    renderW: render ? Math.round(render.getBoundingClientRect().width) : 0,
    labelDisplay: q('render-label') ? cs(q('render-label')).display : null,
    labelW: q('render-label') ? Math.round(q('render-label').getBoundingClientRect().width) : 0,
    topbar: rect(q('topbar')),
    topbarOverflowX: q('topbar') ? cs(q('topbar')).overflowX : null
  };
};

const menuProbe = () => {
  const m = document.getElementById('render-menu');
  const r = m.getBoundingClientRect();
  const items = [...m.querySelectorAll(':scope > button')].map((b) => {
    const br = b.getBoundingClientRect();
    const cs = getComputedStyle(b);
    const main = b.querySelector('.menu-main');
    return { text: (b.textContent || '').trim().replace(/\s+/g, ' '), h: Math.round(br.height), w: Math.round(br.width), display: cs.display, visible: cs.display !== 'none' && br.width > 0 && br.height > 0, mainH: main ? Math.round(main.getBoundingClientRect().height) : 0, isMode: b.hasAttribute('data-render') || b.id === 'render-ray-item' };
  });
  return {
    hidden: m.classList.contains('hidden'),
    rect: { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) },
    vw: window.innerWidth, vh: window.innerHeight,
    position: getComputedStyle(m).position,
    overflowY: getComputedStyle(m).overflowY,
    scrollH: m.scrollHeight, clientH: m.clientHeight,
    items
  };
};

test('S254: telefon 375x812 — render w pasku obok Widoku, menu 4 pozycje czytelne, zrzuty', { timeout: 240000 }, async () => {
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
    await sleep(800);

    // --- 1) Pasek: render obok Widoku; S260: cofniecie/ponowienie po lewej (przed Widokiem) -> view -> render -> ⋯, bez przepełnienia ---
    for (const [w, h] of [[360, 800], [375, 812], [390, 844]]) {
      await page.setViewport({ width: w, height: h, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      await sleep(300);
      const b = await page.evaluate(barProbe);
      assert.equal(b.inTopbar, true, w + ': render-wrap w topbarze (rodzic: ' + b.parent + ')');
      assert.equal(b.inMore, false, w + ': render-wrap nie w arkuszu Wiecej');
      assert.notEqual(b.wrapDisplay, 'none', w + ': render-wrap widoczny');
      assert.equal(b.wrapOrder, '21', w + ': render order 21');
      assert.ok(b.renderW >= 44 && b.renderH >= 44, w + ': render-btn tap >= 44 px (' + b.renderW + 'x' + b.renderH + ')');
      assert.equal(b.renderH, b.viewH, w + ': ten sam rozmiar co Widok');
      assert.equal(b.labelDisplay, 'none', w + ': render-label ukryte (sama ikona)');
      assert.ok(b.view && b.render && b.undo && b.more, w + ': przyciski paska istnieja');
      assert.ok(b.view.right <= b.render.left, w + ': Widok przed renderem');
      assert.ok(b.undo.right <= b.view.left, w + ': cofanie przed Widokiem (S260)');
      assert.ok(b.render.right <= b.more.left, w + ': render przed ⋯');
      assert.ok(b.more.right <= w, w + ': ⋯ w ekranie (' + b.more.right + ' <= ' + w + ')');
      assert.ok(b.view.left >= 0 && b.undo.left >= 0, w + ': wszystko w ekranie');
      assert.ok(b.scrollW <= w + 1, w + ': brak poziomego overflow (' + b.scrollW + ' <= ' + w + ')');
      assert.ok(b.undo.width >= 88, w + ': cofnij/ponow tapowalne');
      if (w === 375) {
        await page.screenshot({ path: path.join(OUT, 's254-bar-375.png') });
        globalThis.__s254bar = b;
      }
    }
    await page.setViewport({ width: 375, height: 812, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    await sleep(300);

    // --- 2) Klik #render-btn otwiera menu z 4 pozycjami ---
    await page.click('#render-btn');
    await page.waitForFunction(() => !document.getElementById('render-menu').classList.contains('hidden'), { timeout: 5000 });
    await sleep(300);
    const m = await page.evaluate(menuProbe);
    assert.equal(m.hidden, false, 'menu otwarte');
    const modes = m.items.filter((i) => i.isMode);
    assert.equal(modes.length, 4, '4 tryby renderowania (Normalny/Szybki/Foto/Raytracing): ' + JSON.stringify(m.items.map((i) => i.text)));
    for (const it of m.items) {
      assert.ok(it.visible, 'pozycja widoczna: ' + it.text);
      assert.ok(it.h >= 44, 'pozycja >= 44 px: ' + it.text + ' (' + it.h + ')');
      assert.ok(it.text.length > 0 && it.mainH > 0, 'etykieta widoczna: ' + it.text);
    }
    const texts = modes.map((i) => i.text).join(' | ');
    assert.ok(texts.indexOf('Szybki') >= 0 && texts.indexOf('Normalny') >= 0 && texts.indexOf('Szybki') < texts.indexOf('Normalny'), 'S265: Szybki (bez swiatel) pierwszy w menu, przed Normalnym');
    assert.match(texts, /Normalny/, 'Normalny');
    assert.match(texts, /Szybki/, 'Szybki');
    assert.match(texts, /Foto/, 'Foto');
    assert.match(texts, /Raytracing/, 'Raytracing');
    assert.ok(m.rect.left >= 0 && m.rect.right <= m.vw, 'menu nie ucieta w poziomie (' + JSON.stringify(m.rect) + ')');
    assert.ok(m.rect.top >= 0 && m.rect.bottom <= m.vh, 'menu w widoku pionowo (' + JSON.stringify(m.rect) + ')');
    assert.equal(m.position, 'fixed', 'menu jako panel fixed');
    assert.match(m.overflowY, /auto|scroll/, 'menu przewijane');
    await page.screenshot({ path: path.join(OUT, 's254-menu-375.png') });

    // --- 3) Podmenu Raytracing: pozycje tez >= 44 px i widoczne etykiety ---
    await page.click('#render-ray-item');
    await sleep(250);
    const ray = await page.evaluate(() => {
      const sub = document.getElementById('render-ray-sub');
      const actions = [...sub.querySelectorAll(':scope > button')];
      return {
        hidden: sub.classList.contains('hidden'),
        btns: actions.map((b) => ({ text: (b.textContent || '').trim().replace(/\s+/g, ' '), h: Math.round(b.getBoundingClientRect().height), visible: getComputedStyle(b).display !== 'none' && b.getBoundingClientRect().height > 0 }))
      };
    });
    assert.equal(ray.hidden, false, 'podmenu Raytracing otwarte');
    assert.ok(ray.btns.length >= 5, 'pozycje podmenu Raytracing');
    for (const b of ray.btns) {
      assert.ok(b.visible && b.h >= 44, 'pozycja Raytracing >= 44 px i widoczna: ' + JSON.stringify(b));
      assert.ok(b.text.length > 0, 'etykieta Raytracing widoczna');
    }
    await page.screenshot({ path: path.join(OUT, 's254-menu-ray-375.png') });
    await page.keyboard.press('Escape');
    await sleep(250);
    assert.equal(await page.evaluate(() => document.getElementById('render-menu').classList.contains('hidden')), true, 'Esc zamyka menu');

    // --- 4) Arkusz Wiecej nie zawiera render-wrap; render zostaje w pasku ---
    await page.click('#btn-more');
    await page.waitForFunction(() => !document.getElementById('mobile-more').classList.contains('hidden'), { timeout: 5000 });
    await sleep(300);
    const more = await page.evaluate(() => ({
      open: !document.getElementById('mobile-more').classList.contains('hidden'),
      inSheet: !!document.querySelector('#mobile-more-body #render-wrap'),
      parent: document.getElementById('render-wrap') ? document.getElementById('render-wrap').parentElement.id : null,
      inTopbar: !!(document.getElementById('render-wrap') && document.getElementById('render-wrap').closest('#topbar')),
      barVisible: !!document.getElementById('render-wrap') && getComputedStyle(document.getElementById('render-wrap')).display !== 'none'
    }));
    assert.equal(more.open, true, 'arkusz Wiecej otwarty');
    assert.equal(more.inSheet, false, 'render-wrap NIE jest przeniesiony do arkusza Wiecej');
    assert.equal(more.inTopbar, true, 'render-wrap nadal w topbarze (rodzic: ' + more.parent + ')');
    assert.equal(more.barVisible, true, 'render-wrap w pasku widoczny');
    await page.click('#mobile-more-close');
    await sleep(200);

    assert.deepEqual(pageErrors, [], 'brak bledow JS na stronie: ' + pageErrors.join(' | '));
  } finally {
    await closeBrowser(browser);
    try { srv.close(); } catch (e) {}
  }
});
