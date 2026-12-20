#!/usr/bin/env node
// Test headless S5 — czytelny rzut 2D z wymiarami (A) + elewacje ścian "na płasko" (B).
// Uruchom: node scripts/test-s5-plan.mjs   (wymaga serwera http://localhost:3000)
import { launch } from 'puppeteer-core';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
const CAND = [process.env.CHROME_PATH, process.env.BROWSER_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'].filter(Boolean);
const BROWSER = CAND.find((p) => existsSync(p));
if (!BROWSER) { console.error('Brak przegladarki'); process.exit(2); }
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, '_dist');
try { mkdirSync(DIST, { recursive: true }); } catch (e) {}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = false;
const check = (cond, msg) => { console.log((cond ? 'ok   ' : 'FAIL ') + msg); if (!cond) failed = true; };

const errors = [];
const missing = [];
const browser = await launch({
  executablePath: BROWSER, headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--enable-unsafe-swiftshader', '--window-size=1500,900']
});
const page = await browser.newPage();
await page.setViewport({ width: 1500, height: 900 });
page.on('pageerror', (e) => errors.push('PAGEERR: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });
page.on('response', (r) => { if (r.status() >= 400) missing.push(r.status() + ' ' + r.url()); });
await page.evaluateOnNewDocument(() => { try { localStorage.setItem('stolarz-intro-done', '1'); localStorage.setItem('stolarz_profile', 'stolarz'); } catch (e) {} });
try {
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  for (let i = 0; i < 80; i++) {
    const ok = await page.evaluate(async () => { try { const st = await import('/js/store.js'); return !!(st.state && document.getElementById('btn-plan')); } catch (e) { return false; } });
    if (ok) break; await sleep(250);
  }
  await sleep(500);

  const pickSample = async (name) => {
    await page.evaluate(() => document.getElementById('btn-room-presets').click());
    await sleep(280);
    const picked = await page.evaluate((nm) => {
      const c = [...document.querySelectorAll('#rooms-grid .room-card')].find((x) => { const b = x.querySelector('b'); return b && b.textContent.trim() === nm; });
      if (c) c.click();
      return !!c;
    }, name);
    await sleep(1100);
    return picked;
  };
  const openPlan = async () => {
    await page.evaluate(() => { const b = document.querySelector('.mode-btn[data-mode="plan"]'); if (b) b.click(); });
    await sleep(700);
  };
  const canvasInk = () => page.evaluate(() => {
    const cv = document.getElementById('plan-full-canvas');
    const ctx = cv.getContext('2d');
    const img = ctx.getImageData(0, 0, cv.width, cv.height).data;
    let nonPaper = 0;
    for (let i = 0; i < img.length; i += 4 * 37) {
      if (Math.abs(img[i] - 251) > 12 || Math.abs(img[i + 1] - 250) > 12 || Math.abs(img[i + 2] - 246) > 12) nonPaper++;
    }
    return { w: cv.width, h: cv.height, nonPaper };
  });

  // ── A. RZUT 2D Z WYMIARAMI: Kuchnia ──
  check(await pickSample('Kuchnia'), 'wczytano próbkę Kuchnia');
  await openPlan();
  const vis = await page.evaluate(() => ({ hidden: document.getElementById('plan-full').classList.contains('hidden'), btns: ['plan-dims-toggle', 'plan-grid-toggle', 'btn-plan-png', 'btn-plan-svg', 'btn-plan-dxf'].every((id) => !!document.getElementById(id)) }));
  check(!vis.hidden && vis.btns, 'tryb Rzut otwarty + przyciski wymiarów/siatki/eksportu');
  const ink = await canvasInk();
  check(ink.w > 400 && ink.h > 300 && ink.nonPaper > 200, 'rzut Kuchni rysuje się na canvasie (' + ink.w + '×' + ink.h + ', ' + ink.nonPaper + ' pkt)');

  const kInfo = await page.evaluate(async () => {
    const plan = await import('/js/plan.js');
    const rend = await import('/js/plan-render.js');
    const st = await import('/js/store.js');
    const m = rend.computePlanModel();
    const svg = plan.exportSVGString();
    const png = await plan.exportPNGDataURL(2200);
    const sum = (segs) => segs.reduce((s, x) => s + (x.b - x.a), 0);
    const texts = [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((x) => x[1]);
    return {
      w: st.room.width, d: st.room.depth,
      sums: { top: sum(m.dims.top), bottom: sum(m.dims.bottom), left: sum(m.dims.left), right: sum(m.dims.right) },
      topSegs: m.dims.top.map((s) => Math.round(s.b - s.a)), bottomSegs: m.dims.bottom.map((s) => Math.round(s.b - s.a)),
      openings: m.openings.map((o) => ({ type: o.type, wall: o.wall, len: o.len })),
      svgLen: svg.length, lines: (svg.match(/<line /g) || []).length,
      hasDims: svg.includes('class="plan-dims"'), hasGrid: svg.includes('class="plan-grid"'),
      hasWin: /class="plan-opening" data-type="window"/.test(svg), hasDoor: /class="plan-opening" data-type="door"/.test(svg),
      texts: texts.includes('4000') && texts.includes('3500') && texts.includes('1200') && texts.includes('660') && texts.includes('2140') && texts.includes('550') && texts.includes('900') && texts.includes('2550'),
      pngLen: png.length, pngOk: png.startsWith('data:image/png;base64,'),
      png
    };
  });
  check(kInfo.w === 4000 && kInfo.d === 3500 && kInfo.sums.top === 4000 && kInfo.sums.bottom === 4000 && kInfo.sums.left === 3500 && kInfo.sums.right === 3500, 'łańcuchy wymiarów na 4 stronach sumują się do 4000 / 3500');
  check(JSON.stringify(kInfo.topSegs) === JSON.stringify([660, 1200, 2140]) && JSON.stringify(kInfo.bottomSegs) === JSON.stringify([550, 900, 2550]), 'podział łańcuchów wg otworów: okno 660/1200/2140, drzwi 550/900/2550');
  check(kInfo.svgLen > 4000 && kInfo.lines > 30 && kInfo.hasDims && kInfo.hasWin && kInfo.hasDoor && kInfo.texts, 'eksport SVG: linie wymiarów, liczby (4000/3500/1200/660/2140), otwory okno+drzwi');
  check(kInfo.hasGrid, 'siatka 1 m obecna w eksporcie (domyślnie włączona)');
  check(kInfo.pngOk && kInfo.pngLen > 30000, 'eksport PNG z tego samego renderera (niepusty, ' + kInfo.pngLen + ' zn.)');
  writeFileSync(path.join(DIST, 'plan_2d.png'), Buffer.from(kInfo.png.split(',')[1], 'base64'));

  // przełączniki: siatka i wymiary
  await page.evaluate(() => document.getElementById('plan-grid-toggle').click());
  await sleep(120);
  const noGrid = await page.evaluate(async () => (await import('/js/plan.js')).exportSVGString());
  check(!noGrid.includes('class="plan-grid"'), 'wyłączenie siatki usuwa ją z rysunku');
  await page.evaluate(() => document.getElementById('plan-grid-toggle').click());
  await sleep(100);
  await page.evaluate(() => document.getElementById('plan-dims-toggle').click());
  await sleep(120);
  const noDims = await page.evaluate(async () => (await import('/js/plan.js')).exportSVGString());
  check(!noDims.includes('class="plan-dims"'), 'wyłączenie wymiarów usuwa je z rysunku');
  await page.evaluate(() => document.getElementById('plan-dims-toggle').click());
  await sleep(150);

  // przeciąganie otworu (okno na ścianie back) w planie
  const before = await page.evaluate(async () => { const st = await import('/js/store.js'); const o = st.openings.find((x) => x.type === 'window'); return o ? o.pos : null; });
  const drag = await page.evaluate(async () => {
    const st = await import('/js/store.js');
    const rend = await import('/js/plan-render.js');
    const cv = document.getElementById('plan-full-canvas');
    const rect = cv.getBoundingClientRect();
    const m = rend.computePlanModel();
    const ext = rend.planWorldExtents(m);
    const margin = rend.PLAN_MARGIN;
    const minX = ext.minX - margin, maxX = ext.maxX + margin, minZ = ext.minZ - margin, maxZ = ext.maxZ + margin;
    const pad = 24;
    const s = Math.min((cv.width - 2 * pad) / (maxX - minX), (cv.height - 2 * pad) / (maxZ - minZ));
    const cxW = (minX + maxX) / 2, czW = (minZ + maxZ) / 2;
    const o = m.openings.find((x) => x.type === 'window');
    const sx = cv.width / 2 + (o.cx - cxW) * s;
    const sy = cv.height / 2 + (o.cz - czW) * s;
    return { x: rect.left + sx, y: rect.top + sy, dx: 110 };
  });
  await page.mouse.move(drag.x, drag.y);
  await page.mouse.down();
  await page.mouse.move(drag.x + drag.dx, drag.y, { steps: 6 });
  await page.mouse.up();
  await sleep(250);
  const after = await page.evaluate(async () => { const st = await import('/js/store.js'); const o = st.openings.find((x) => x.type === 'window'); return o ? o.pos : null; });
  check(before != null && after != null && Math.abs(after - before) > 0.005, 'przeciąganie okna w rzucie zmienia położenie (pos ' + (before != null ? before.toFixed(3) : '?') + ' → ' + (after != null ? after.toFixed(3) : '?') + ')');

  // ── Poddasze: skos na rzucie ──
  check(await pickSample('Poddasze'), 'wczytano próbkę Poddasze');
  await openPlan();
  const pInfo = await page.evaluate(async () => {
    const plan = await import('/js/plan.js');
    const rend = await import('/js/plan-render.js');
    const st = await import('/js/store.js');
    const m = rend.computePlanModel();
    const svg = plan.exportSVGString();
    const png = await plan.exportPNGDataURL(1600);
    const cv = document.getElementById('plan-full-canvas');
    const ctx = cv.getContext('2d');
    const img = ctx.getImageData(0, 0, cv.width, cv.height).data;
    let nonPaper = 0;
    for (let i = 0; i < img.length; i += 4 * 41) { if (Math.abs(img[i] - 251) > 12 || Math.abs(img[i + 1] - 250) > 12 || Math.abs(img[i + 2] - 246) > 12) nonPaper++; }
    return { w: st.room.width, d: st.room.depth, drop: m.slope.drop, run: Math.round(m.slope.run), wedge: m.wedge, svgSlope: svg.includes('class="plan-slope"'), svgHasSkos: /SKOS/.test(svg), has4000: />4000</.test(svg), has3500: />3500</.test(svg), nonPaper, png };
  });
  check(pInfo.w === 4000 && pInfo.d === 3500 && pInfo.drop === 900 && pInfo.svgSlope && pInfo.svgHasSkos, 'Poddasze 4000×3500 ze skosem 900 mm (linia skosu + opis w rzucie)');
  check(pInfo.nonPaper > 200 && pInfo.has4000 && pInfo.has3500, 'rzut Poddasza rysuje się z wymiarami (canvas + SVG)');
  await page.screenshot({ path: path.join(DIST, 'plan_2d_poddasze_screen.png') });

  // ── B. ELEWACJE ŚCIAN „NA PŁASKO”: Poddasze (przycisk w pasku Rzutu) ──
  await page.evaluate(() => document.getElementById('btn-plan-elev').click());
  await sleep(700);
  const podEl = await page.evaluate(async () => {
    const el = await import('/js/plan-elevations.js');
    const dom = document.getElementById('elev-canvas');
    const svg = el.exportSVGString();
    const png = await el.elevationsPNGDataURL(1800);
    const walls = [...dom.querySelectorAll('.elv-wall')];
    const items = [...dom.querySelectorAll('.elv-item')];
    const right = dom.querySelector('.elv-wall[data-wall="right"]');
    return {
      open: !document.getElementById('overlay-elevations').classList.contains('hidden'),
      walls: walls.length, wallKeys: walls.map((g) => g.getAttribute('data-wall')),
      rightSlope: right ? right.getAttribute('data-slope') : null,
      rightLen: right ? right.getAttribute('data-len') : null,
      itemNames: items.map((g) => g.getAttribute('data-name')),
      svgLen: svg.length, pngLen: png.length, pngOk: png.startsWith('data:image/png'),
      hasSkos: /Skos 900/.test(dom.textContent), hasSlopeAttr: /data-slope="900"/.test(svg),
      svgWalls: (svg.match(/class="elv-wall"/g) || []).length,
      png
    };
  });
  check(podEl.open && podEl.walls === 4 && podEl.wallKeys.join(',') === 'back,front,left,right', 'elewacje Poddasza: overlay otwarty, 4 ściany (tył/przód/lewo/prawo)');
  check(podEl.rightSlope === '900' && podEl.rightLen === '3500' && podEl.hasSkos && podEl.hasSlopeAttr, 'elewacje Poddasza: skos 900 mm (ściana prawa 3500 mm, wys. 1700)');
  check(podEl.itemNames.some((n) => /Szafa/i.test(n || '')), 'elewacje Poddasza: meble przy ścianach (szafa)');
  check(podEl.svgLen > 5000 && podEl.svgWalls === 4 && podEl.pngOk && podEl.pngLen > 30000, 'elewacje Poddasza: eksport SVG (4 ściany) + PNG niepuste');
  await page.screenshot({ path: path.join(DIST, 'elewacje_scian_poddasze.png') });
  await page.evaluate(() => document.getElementById('elev-close').click());
  await sleep(200);

  // ── B. ELEWACJE ŚCIAN: Kuchnia (menu) + kontrola zawartości i eksportu ──
  check(await pickSample('Kuchnia'), 'ponownie wczytano próbkę Kuchnia');
  const btnVis = await page.evaluate(() => { const b = document.getElementById('btn-elevations'); return !!b && !b.classList.contains('profile-hidden'); });
  check(btnVis, 'przycisk „Elewacje ścian” widoczny w menu (profil stolarz)');
  await page.evaluate(() => document.getElementById('btn-elevations').click());
  await sleep(700);
  const kEl = await page.evaluate(async () => {
    const el = await import('/js/plan-elevations.js');
    const dom = document.getElementById('elev-canvas');
    const svg = el.exportSVGString();
    const png = await el.elevationsPNGDataURL(2400);
    const txt = dom.textContent;
    const win = dom.querySelector('.elv-opening[data-type="window"]');
    const door = dom.querySelector('.elv-opening[data-type="door"]');
    const back = dom.querySelector('.elv-wall[data-wall="back"]');
    const front = dom.querySelector('.elv-wall[data-wall="front"]');
    const txts = [...dom.querySelectorAll('text')].map((t) => t.textContent);
    return {
      open: !document.getElementById('overlay-elevations').classList.contains('hidden'),
      walls: dom.querySelectorAll('.elv-wall').length,
      win: win ? { wall: win.getAttribute('data-wall'), w: win.parentElement ? win.closest('.elv-wall').getAttribute('data-wall') : null } : null,
      winW: win ? win.getAttribute('data-w') : null, winH: win ? win.getAttribute('data-h') : null, winSill: win ? win.getAttribute('data-sill') : null,
      doorW: door ? door.getAttribute('data-w') : null, doorH: door ? door.getAttribute('data-h') : null,
      backLen: back ? back.getAttribute('data-len') : null, frontLen: front ? front.getAttribute('data-len') : null,
      items: dom.querySelectorAll('.elv-item').length,
      svgLen: svg.length, pngLen: png.length, pngOk: png.startsWith('data:image/png'),
      has4000: txts.includes('4000'), has2500: txts.includes('2500'), has1200: txts.includes('1200'),
      winLabel: txt.includes('Okno 1200 × 1200'), doorLabel: txt.includes('Drzwi 900 × 2000'),
      hasSlopeNone: !/class="elv-slope"/.test(svg),
      png
    };
  });
  check(kEl.open && kEl.walls === 4 && kEl.backLen === '4000' && kEl.frontLen === '4000', 'elewacje Kuchni: 4 ściany, długość 4000 mm');
  check(kEl.win && kEl.winW === '1200' && kEl.winH === '1200' && kEl.winSill === '1000' && kEl.winLabel, 'elewacje Kuchni: okno 1200×1200 (parapet 1000) na ścianie tylnej');
  check(kEl.doorW === '900' && kEl.doorH === '2000' && kEl.doorLabel, 'elewacje Kuchni: drzwi 900×2000 na ścianie przedniej');
  check(kEl.items > 5 && kEl.has4000 && kEl.has2500 && kEl.has1200, 'elewacje Kuchni: meble przy ścianach + wymiary (4000/2500/1200)');
  check(kEl.svgLen > 5000 && kEl.pngOk && kEl.pngLen > 30000, 'elewacje Kuchni: eksport SVG i PNG niepuste (' + kEl.svgLen + ' / ' + kEl.pngLen + ')');
  writeFileSync(path.join(DIST, 'elewacje_scian.png'), Buffer.from(kEl.png.split(',')[1], 'base64'));
  await page.screenshot({ path: path.join(DIST, 'elewacje_scian_screen.png') });

  // druk: CSS @media print pokazuje tylko arkusz elewacji
  await page.emulateMediaType('print');
  await sleep(150);
  const pr = await page.evaluate(() => ({ head: getComputedStyle(document.querySelector('.elev-head')).display, wrapVis: getComputedStyle(document.querySelector('.elev-canvas')).visibility, svg: !!document.querySelector('#elev-canvas svg') }));
  await page.emulateMediaType('screen');
  check(pr.head === 'none' && pr.wrapVis === 'visible' && pr.svg, 'druk: @media print ukrywa pasek, pokazuje arkusz elewacji');
  await page.evaluate(() => document.getElementById('elev-close').click());
  await sleep(200);
  const closed = await page.evaluate(() => document.getElementById('overlay-elevations').classList.contains('hidden'));
  check(closed, 'zamykanie overlaya elewacji działa');

  check(errors.length === 0, 'brak błędów konsoli/strony' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  check(missing.length === 0, 'brak błędów 404' + (missing.length ? ': ' + missing.slice(0, 3).join(' | ') : ''));
} catch (e) {
  console.log('FAIL wyjątek testu: ' + (e && e.stack || e));
  failed = true;
} finally {
  await browser.close();
}
console.log(failed ? 'S5 FAIL' : 'S5 OK');
process.exit(failed ? 1 : 0);
