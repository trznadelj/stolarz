// @browser
// S250: tryb chodzenia (pierwsza osoba) w Prezentacji — test przegladarkowy 375x812 (Puppeteer).
// Przelacznik Orbita|Chodzenie, joystick dotykowy, swipe (yaw/pitch), W/S+Q/E+A/D, kółko, kucanie C, pinch zoom, kolizja,
// wysokosc oczu 1,6 m, powrot do orbity (przywrocony widok), zapamietany wybor w localStorage.
// Zrzuty: .openclaw/tmp/s250-prezentacja-orbita.png, s250-prezentacja-joystick.png, s250-kuchnia-po-chodzie.png.
import test from 'node:test';
import assert from 'node:assert/strict';
import { launch } from 'puppeteer-core';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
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
const DEG = Math.PI / 180;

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

test('S250: chodzenie w Prezentacji na telefonie — joystick, swipe, W/S+Q/E/A/D, kółko, kucanie, pinch zoom, kolizje, powrot do orbity, zrzuty', { timeout: 420000 }, async () => {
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
    const cdp = await page.createCDPSession(); // multi-touch (pinch dwoma palcami)
    await page.setViewport({ width: 375, height: 812, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    await page.evaluateOnNewDocument(() => { try { localStorage.setItem('stolarz_quality', 'low'); } catch (e) {} });
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    page.setDefaultNavigationTimeout(180000);

    await page.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 180000 });
    await page.waitForFunction(() => !!(window.__walkState && window.__presNavSet && document.getElementById('btn-room-kuchnia-szawlowa')), { timeout: 90000 });
    await sleep(800);
    // Szybki rendering (SwiftShader w CI jest wolny): tryb Szybki + ukrycie overlayow.
    await page.evaluate(async () => {
      const sc = await import('/js/scene.js');
      sc.setFastRender(true);
      document.querySelectorAll('.overlay,.coach,.learn-panel,#intro').forEach((el) => el.classList.add('hidden'));
    });
    // Kuchnia w U (demo) — klik karty przykladu (ladowanie przez UI, jak uzytkownik).
    await page.evaluate(() => { const b = document.getElementById('btn-room-kuchnia-szawlowa'); if (b) b.click(); });
    await page.waitForFunction(() => document.body.dataset.mode === 'presentation', { timeout: 30000 });
    await sleep(600);
    // S250b: w Prezentacji (Szybki) petla renderu musi zyc i rysowac kolejne klatki.
    const fr0 = await page.evaluate(async () => { const sc = await import('/js/scene.js'); return sc.renderer.info.render.frame; });
    await sleep(600);
    const fr1 = await page.evaluate(async () => { const sc = await import('/js/scene.js'); return sc.renderer.info.render.frame; });
    assert.ok(fr1 > fr0, 'petla renderu rysuje klatki w Prezentacji: ' + fr0 + ' -> ' + fr1);

    // Zatrzymujemy ciagla petle rAF i sami pompujemy klatki (deterministycznie, bez glodzenia zrzutow).
    await page.evaluate(() => { window.requestAnimationFrame = () => 0; });
    await sleep(500);
    await page.evaluate(() => {
      window.__pump = async (frames, step = 30) => {
        const sc = await import('/js/scene.js');
        for (let i = 0; i < frames; i++) {
          sc.updateRoomVisibility();
          sc.renderFrame();
          await new Promise((r) => setTimeout(r, step));
        }
      };
      window.__cam = async () => { const sc = await import('/js/scene.js'); return { cam: sc.getCamState(), fov: sc.camera.fov }; };
    });
    const pump = (frames, step = 30) => page.evaluate((f, s) => window.__pump(f, s), frames, step);
    const walk = () => page.evaluate(() => window.__walkState());
    const cam = () => page.evaluate(() => window.__cam());
    await pump(2, 20);

    // --- 1. Prezentacja: pill Orbita | Chodzenie widoczny, domyslnie Orbita ---
    const pill = await page.evaluate(() => {
      const el = document.getElementById('pres-nav');
      const r = el.getBoundingClientRect();
      const a = document.getElementById('pres-nav-orbit'), b = document.getElementById('pres-nav-walk');
      const tb = document.getElementById('topbar').getBoundingClientRect();
      return {
        display: getComputedStyle(el).display, cls: el.className, top: r.top, bottom: r.bottom, left: r.left, right: r.right,
        topbarBottom: tb.bottom, mode: window.__presNavMode(), pref: localStorage.getItem('stolarz_pres_nav'),
        orbitPressed: a.getAttribute('aria-pressed'), walkPressed: b.getAttribute('aria-pressed'),
        orbitText: a.textContent.trim(), walkText: b.textContent.trim(),
        walkUiHidden: document.getElementById('walk-ui').classList.contains('hidden')
      };
    });
    assert.equal(pill.display, 'flex', 'pill widoczny w Prezentacji');
    assert.ok(!pill.cls.includes('hidden'));
    assert.equal(pill.mode, 'orbit', 'domyslnie Orbita (brak zapamietanego wyboru)');
    assert.equal(pill.walkUiHidden, true, 'joystick ukryty w orbicie');
    assert.equal(pill.orbitPressed, 'true'); assert.equal(pill.walkPressed, 'false');
    assert.match(pill.orbitText, /Orbita/); assert.match(pill.walkText, /Chodzenie/);
    assert.ok(pill.top >= pill.topbarBottom - 1, 'pill pod gornym paskiem: ' + pill.top + ' vs ' + pill.topbarBottom);
    assert.ok(pill.left >= 0 && pill.right <= 375 && pill.bottom <= 812, 'pill w ekranie 375x812');
    const orbitCam = await cam();
    assert.equal(Math.round(orbitCam.fov), 50, 'orbita: FOV 50');
    await page.screenshot({ path: path.join(OUT, 's250-prezentacja-orbita.png') });

    // --- 2. Klik "Chodzenie": pierwsza osoba, oczy 1,6 m, FOV 66, joystick widoczny ---
    await page.click('#pres-nav-walk');
    await pump(2, 20);
    const w0 = await walk();
    assert.ok(w0, 'tryb chodzenia aktywny');
    assert.equal(Math.round(w0.y), 1600, 'wysokosc oczu 1600 mm');
    assert.equal(w0.eyeHeight, 1600);
    assert.ok(w0.fov >= 65 && w0.fov <= 70, 'FOV 65-70: ' + w0.fov);
    assert.equal(w0.fov, 66);
    assert.equal(w0.pitch, 0, 'start: patrzy poziomo');
    assert.ok(w0.obstacles >= 5, 'kolizje z meblami kuchni (AABB): ' + w0.obstacles);
    assert.ok(w0.bounds && w0.bounds.minX === -1200 && w0.bounds.maxX === 1200 && w0.bounds.minZ === -1700 && w0.bounds.maxZ === 1700, 'granice pokoju 0.3 m od scian: ' + JSON.stringify(w0.bounds));
    assert.ok(w0.x >= w0.bounds.minX && w0.x <= w0.bounds.maxX && w0.z >= w0.bounds.minZ && w0.z <= w0.bounds.maxZ, 'start w pokoju');
    const ui0 = await page.evaluate(() => ({
      body: document.body.className, walkUi: document.getElementById('walk-ui').className,
      pref: localStorage.getItem('stolarz_pres_nav'),
      orbitPressed: document.getElementById('pres-nav-orbit').getAttribute('aria-pressed'),
      walkPressed: document.getElementById('pres-nav-walk').getAttribute('aria-pressed'),
      joy: (() => { const r = document.getElementById('walk-joy').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })(),
      joyVisible: getComputedStyle(document.getElementById('walk-joy')).display,
      crouch: (() => { const b = document.getElementById('walk-crouch'); const r = b.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, label: document.getElementById('walk-crouch-lbl').textContent, pressed: b.getAttribute('aria-pressed') }; })(),
      hintDesktop: document.querySelector('#walk-hint .wh-desktop').textContent,
      hintTouch: document.querySelector('#walk-hint .wh-touch').textContent
    }));
    assert.ok(ui0.body.includes('walk-mode'), 'klasa body.walk-mode');
    assert.ok(!ui0.walkUi.includes('hidden'), 'joystick widoczny');
    assert.equal(ui0.pref, 'walk', 'wybor zapamietany w localStorage');
    assert.equal(ui0.orbitPressed, 'false'); assert.equal(ui0.walkPressed, 'true');
    assert.ok(ui0.joy.x < 80 && ui0.joy.y > 500, 'joystick w lewym dolnym rogu: ' + JSON.stringify(ui0.joy));
    // S250: przycisk kucania widoczny (prawy dol), podpis Kucnij; hinty opisuja nowe sterowanie
    assert.ok(ui0.crouch.x > 150 && ui0.crouch.y > 650 && ui0.crouch.x + ui0.crouch.w <= 376 && ui0.crouch.y + ui0.crouch.h <= 813, 'przycisk kucania w prawym dolnym rogu: ' + JSON.stringify(ui0.crouch));
    assert.equal(ui0.crouch.label, 'Kucnij'); assert.equal(ui0.crouch.pressed, 'false');
    for (const s of ['W/S', 'Q/E', 'A/D', 'kółko', 'Shift+kółko', 'C — kucnij']) assert.ok(ui0.hintDesktop.includes(s), 'hint PL: ' + s);
    assert.ok(ui0.hintTouch.includes('2 palce'), 'hint dotykowy: pinch zoom');
    await page.screenshot({ path: path.join(OUT, 's250-prezentacja-joystick.png') });

    // --- 4. Joystick (dotyk): pochylenie w gore = chod do przodu, puszczenie = hamowanie ---
    const beforeJoy = await walk();
    const jb = await page.evaluate(() => { const r = document.getElementById('walk-joy').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await page.touchscreen.touchStart(jb.x, jb.y);
    await page.touchscreen.touchMove(jb.x, jb.y - 42);
    await sleep(40);
    const knob = await page.evaluate(() => document.getElementById('walk-joy-knob').style.transform);
    assert.match(knob, /translate\(/, 'galka joysticka przesuwa sie');
    await pump(25, 50);
    const midJoy = await walk();
    assert.equal(Math.round(midJoy.y), 1600, 'wysokosc oczu stale 1.6 m podczas chodu');
    const dist = Math.hypot(midJoy.x - beforeJoy.x, midJoy.z - beforeJoy.z);
    assert.ok(dist > 700, 'joystick przesuwa kamere (>0.7 m): ' + dist.toFixed(0));
    assert.ok(midJoy.z < beforeJoy.z - 300 && midJoy.x < beforeJoy.x - 200, 'chod w glab pokoju (kierunek patrzenia): ' + JSON.stringify({ bx: beforeJoy.x, bz: beforeJoy.z, mx: midJoy.x, mz: midJoy.z }));
    assert.ok(midJoy.vx < -300 || midJoy.vz < -300 || Math.hypot(midJoy.vx, midJoy.vz) > 300, 'jedzie z predkoscia chodu: ' + Math.hypot(midJoy.vx, midJoy.vz).toFixed(0));
    await page.touchscreen.touchEnd();
    await sleep(40);
    await pump(3, 50);
    const afterJoy = await walk();
    const spdMid = Math.hypot(midJoy.vx, midJoy.vz), spdAfter = Math.hypot(afterJoy.vx, afterJoy.vz);
    assert.ok(spdAfter < spdMid, 'po puszczeniu hamuje: ' + spdMid.toFixed(0) + ' -> ' + spdAfter.toFixed(0));
    assert.equal(afterJoy.z >= -1700 && afterJoy.x >= -1200 && afterJoy.x <= 1200 && afterJoy.z <= 1700, true, 'w granicach pokoju');
    await pump(4, 30);
    // Obejrzyj sie w prawo (w strone ciagu kuchni) — zrzut "z wewnatrz kuchni po chwili chodu".
    await page.touchscreen.touchStart(300, 420);
    await page.touchscreen.touchMove(360, 420);
    await sleep(25);
    await page.touchscreen.touchMove(420, 420);
    await sleep(25);
    await page.touchscreen.touchEnd();
    await pump(1, 20);
    await page.screenshot({ path: path.join(OUT, 's250-kuchnia-po-chodzie.png') });

    // --- 5. Swipe po prawej stronie: yaw w prawo, pitch w dol, pitch ograniczony do +-75 st ---
    const s0 = await walk();
    await page.touchscreen.touchStart(300, 420);
    await page.touchscreen.touchMove(340, 420);
    await sleep(30);
    await page.touchscreen.touchMove(385, 420);
    await sleep(30);
    await page.touchscreen.touchEnd();
    await pump(1, 20);
    const s1 = await walk();
    assert.ok(s1.yaw < s0.yaw - 0.15, 'swipe w prawo obraca w prawo (yaw maleje): ' + s0.yaw.toFixed(3) + ' -> ' + s1.yaw.toFixed(3));
    assert.ok(Math.abs(s1.pitch - s0.pitch) < 1e-6, 'poziomy swipe nie zmienia pitch');
    // swipe w dol (patrzymy w dol) — kilka razy, pitch do -60 st
    for (let i = 0; i < 4; i++) {
      await page.touchscreen.touchStart(300, 300);
      await page.touchscreen.touchMove(300, 360);
      await sleep(25);
      await page.touchscreen.touchMove(300, 440);
      await sleep(25);
      await page.touchscreen.touchEnd();
      await pump(1, 20);
    }
    const s2 = await walk();
    assert.equal(s2.pitchLimitDeg, 75, 'limit pitcha podniesiony do +-75 st (gorna polka)');
    const pitchLim = s2.pitchLimitDeg * DEG;
    assert.ok(s2.pitch < -0.8, 'swipe w dol = patrzy w dol: ' + s2.pitch.toFixed(3));
    assert.ok(s2.pitch >= -pitchLim - 1e-6, 'pitch >= -75 st: ' + (s2.pitch / DEG).toFixed(1));
    assert.ok(Math.abs(s2.pitch + pitchLim) < 0.02, 'pitch dobija do -75 st: ' + (s2.pitch / DEG).toFixed(2));
    // swipe w gore — pitch do +75 st (5 swipow, zeby na pewno dobic do limitu)
    for (let i = 0; i < 5; i++) {
      await page.touchscreen.touchStart(300, 600);
      await page.touchscreen.touchMove(300, 540);
      await sleep(25);
      await page.touchscreen.touchMove(300, 460);
      await sleep(25);
      await page.touchscreen.touchEnd();
      await pump(1, 20);
    }
    const s3 = await walk();
    assert.ok(Math.abs(s3.pitch - pitchLim) < 0.02, 'pitch dobija do +75 st: ' + (s3.pitch / DEG).toFixed(2));
    // wyzeruj pitch na srodek (rownowaznie: w dol polowe)
    for (let i = 0; i < 2; i++) {
      await page.touchscreen.touchStart(300, 300);
      await page.touchscreen.touchMove(300, 380);
      await sleep(25);
      await page.touchscreen.touchEnd();
      await pump(1, 20);
    }

    // --- 6a. A/D = obrot yaw (jak w edytorze), bez przesuwania; Q/E = krok w bok (strafe) ---
    const tA0 = await walk();
    await page.keyboard.down('KeyA'); await pump(10, 40); const tA = await walk(); await page.keyboard.up('KeyA'); await pump(2, 40);
    assert.ok(tA.yaw > tA0.yaw + 0.2, 'A obraca w lewo (yaw rosnie): ' + tA0.yaw.toFixed(3) + ' -> ' + tA.yaw.toFixed(3));
    assert.ok(Math.hypot(tA.x - tA0.x, tA.z - tA0.z) < 10, 'A nie przesuwa w bok');
    await page.keyboard.down('KeyD'); await pump(20, 40); const tD = await walk(); await page.keyboard.up('KeyD'); await pump(2, 40);
    assert.ok(tD.yaw < tA.yaw - 0.4, 'D obraca w prawo (yaw maleje): ' + tA.yaw.toFixed(3) + ' -> ' + tD.yaw.toFixed(3));
    assert.ok(Math.hypot(tD.x - tA.x, tD.z - tA.z) < 10, 'D nie przesuwa w bok');
    // Q/E = krok w bok wzgledem yaw (E w prawo, Q w lewo), bez obrotu
    const q0 = await walk();
    const rgtX = Math.cos(q0.yaw), rgtZ = -Math.sin(q0.yaw);
    await page.keyboard.down('KeyE'); await pump(9, 50); const qE = await walk(); await page.keyboard.up('KeyE'); await pump(4, 50);
    const eDx = qE.x - q0.x, eDz = qE.z - q0.z, eLen = Math.hypot(eDx, eDz);
    assert.ok(eLen > 150, 'E przesuwa w bok: ' + eLen.toFixed(0));
    assert.ok((eDx * rgtX + eDz * rgtZ) / eLen > 0.9, 'E = krok w prawo: ' + ((eDx * rgtX + eDz * rgtZ) / eLen).toFixed(2));
    assert.ok(Math.abs(qE.yaw - q0.yaw) < 1e-6, 'E nie obraca kamery');
    const q1 = await walk();
    await page.keyboard.down('KeyQ'); await pump(9, 50); const qQ = await walk(); await page.keyboard.up('KeyQ'); await pump(4, 50);
    const qDx = qQ.x - q1.x, qDz = qQ.z - q1.z, qLen = Math.hypot(qDx, qDz);
    assert.ok(qLen > 150, 'Q przesuwa w bok: ' + qLen.toFixed(0));
    assert.ok((qDx * -rgtX + qDz * -rgtZ) / qLen > 0.9, 'Q = krok w lewo: ' + ((qDx * -rgtX + qDz * -rgtZ) / qLen).toFixed(2));
    assert.ok(Math.abs(qQ.yaw - q1.yaw) < 1e-6, 'Q nie obraca kamery');

    // --- 6. W/S: W do przodu wzgledem yaw; Shift szybszy ---
    const wA = await walk();
    await page.keyboard.down('KeyW');
    await pump(16, 50);
    const wB = await walk();
    await page.keyboard.up('KeyW');
    await pump(4, 50);
    const dxW = wB.x - wA.x, dzW = wB.z - wA.z;
    const moveLen = Math.hypot(dxW, dzW);
    assert.ok(moveLen > 300, 'W przesuwa kamere: ' + moveLen.toFixed(0));
    const fwdX = -Math.sin(wA.yaw), fwdZ = -Math.cos(wA.yaw);
    assert.ok((dxW * fwdX + dzW * fwdZ) / moveLen > 0.9, 'W idzie w strone patrzenia: ' + ((dxW * fwdX + dzW * fwdZ) / moveLen).toFixed(2));
    // --- 6ab. Fokus na suwaku (np. po przeliczeniu swiatla) nie blokuje klawiszy chodzenia ---
    // (S250b: wczesniej keydown z input[type=range] trafial w "inField" i A/D/WASD milczalo az do blur)
    const focYaw0 = await walk();
    await page.evaluate(() => {
      const inp = document.createElement('input');
      inp.type = 'range'; inp.id = 's250-focus-probe'; inp.min = '0'; inp.max = '10'; inp.value = '5';
      inp.style.cssText = 'position:fixed;left:-999px;top:0;width:40px;height:20px';
      document.body.appendChild(inp);
      inp.focus();
    });
    assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.id), 's250-focus-probe', 'fokus na suwaku (input range)');
    await page.keyboard.down('KeyA'); await pump(4, 50); const focYaw1 = await walk(); await page.keyboard.up('KeyA'); await pump(2, 50);
    assert.ok(focYaw1.yaw > focYaw0.yaw + 0.15, 'A/D obraca przy fokusie na suwaku: ' + focYaw0.yaw.toFixed(3) + ' -> ' + focYaw1.yaw.toFixed(3));
    await page.evaluate(() => { const inp = document.getElementById('s250-focus-probe'); if (inp) { try { inp.blur(); } catch (e) {} inp.remove(); } });
    // Shift = szybszy chod (predkosc chwilowa > 1.4 m/s)
    await page.keyboard.down('KeyS');
    await page.keyboard.down('ShiftLeft');
    await pump(14, 50);
    const wRun = await walk();
    assert.ok(Math.hypot(wRun.vx, wRun.vz) > 1700, 'Shift przyspiesza (>1.7 m/s): ' + Math.hypot(wRun.vx, wRun.vz).toFixed(0));
    await page.keyboard.up('KeyS');
    await page.keyboard.up('ShiftLeft');
    await pump(4, 50);
    const wStop = await walk();
    assert.ok(wStop.x >= -1200 - 1e-6 && wStop.x <= 1200 + 1e-6 && wStop.z >= -1700 - 1e-6 && wStop.z <= 1700 + 1e-6, 'caly czas w granicach pokoju: ' + JSON.stringify({ x: wStop.x, z: wStop.z }));
    assert.equal(Math.round(wStop.y), 1600, 'brak przenikania przez podloge/sufit — oczy stale 1.6 m');

    // --- 6c. Kółko myszy: w gore krok do przodu (~0.25 m/klik), w dol do tylu; bez zoomu (FOV 66) ---
    await page.mouse.move(300, 420);
    const wh0 = await walk();
    await page.mouse.wheel({ deltaY: -100 });
    await sleep(30);
    await pump(18, 40);
    const wh1 = await walk();
    const wDx = wh1.x - wh0.x, wDz = wh1.z - wh0.z, wLen = Math.hypot(wDx, wDz);
    assert.ok(wLen > 150 && wLen < 420, 'kółko w górę = krok do przodu (~0.25 m): ' + wLen.toFixed(0));
    assert.ok((wDx * -Math.sin(wh0.yaw) + wDz * -Math.cos(wh0.yaw)) / wLen > 0.9, 'kółko w górę w strone patrzenia');
    assert.ok(Math.abs(wh1.yaw - wh0.yaw) < 1e-6 && Math.abs(wh1.pitch - wh0.pitch) < 1e-6, 'kółko nie obraca kamery');
    assert.equal(Math.round(wh1.fov), 66, 'kółko bez Shift nie zmienia FOV (brak zoomu): ' + wh1.fov);
    await page.mouse.wheel({ deltaY: 100 });
    await sleep(30);
    await pump(18, 40);
    const wh2 = await walk();
    assert.ok(Math.hypot(wh2.x - wh0.x, wh2.z - wh0.z) < 80, 'kółko w dol cofa o ~0.25 m: ' + Math.hypot(wh2.x - wh0.x, wh2.z - wh0.z).toFixed(0));

    // --- 6d. Kucanie: C (klawiatura) i przycisk #walk-crouch (telefon) — oczy 1,6 m <-> 0,9 m ---
    await page.keyboard.press('KeyC');
    await pump(10, 50);
    const cr1 = await walk();
    assert.equal(cr1.crouching, true, 'C wlacza kucanie');
    assert.ok(cr1.y >= 880 && cr1.y <= 930, 'oczy w kucki ~0.9 m: ' + cr1.y.toFixed(0));
    const crBtn1 = await page.evaluate(() => ({ label: document.getElementById('walk-crouch-lbl').textContent, pressed: document.getElementById('walk-crouch').getAttribute('aria-pressed'), ico: document.getElementById('walk-crouch-ico').textContent }));
    assert.equal(crBtn1.label, 'Wstań'); assert.equal(crBtn1.pressed, 'true'); assert.equal(crBtn1.ico, '⌃');
    await page.click('#walk-crouch');
    await pump(10, 50);
    const cr2 = await walk();
    assert.equal(cr2.crouching, false, 'przycisk wstaje');
    assert.ok(Math.abs(cr2.y - 1600) < 1, 'oczy wracaja do 1.6 m: ' + cr2.y.toFixed(0));
    assert.equal(await page.evaluate(() => document.getElementById('walk-crouch-lbl').textContent), 'Kucnij');
    await page.click('#walk-crouch');
    await pump(10, 50);
    const cr3 = await walk();
    assert.ok(cr3.y <= 930 && cr3.crouching, 'przycisk #walk-crouch kuca: ' + cr3.y.toFixed(0));
    await page.keyboard.press('KeyC');
    await pump(10, 50);
    assert.ok(Math.abs((await walk()).y - 1600) < 1, 'C wstaje z powrotem');

    // --- 6e. Lornetka: pinch dwoma palcami na prawej stronie (FOV 66 -> 35 i z powrotem); Shift+kółko też zoomuje ---
    const p0 = await walk();
    const tp = (id, x, y) => ({ x, y, id, radiusX: 4, radiusY: 4, force: 1 });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [tp(1, 230, 420), tp(2, 300, 420)] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [tp(1, 190, 420), tp(2, 350, 420)] });
    await sleep(50);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await pump(14, 50);
    const p1 = await walk();
    assert.ok(p1.fov < 40, 'pinch na zewnatrz zbliza (FOV 66 -> 35): ' + p1.fov.toFixed(1));
    assert.ok(p1.fov >= 35 - 1e-3, 'FOV nie mniej niz 35: ' + p1.fov.toFixed(1));
    assert.ok(Math.abs(p1.yaw - p0.yaw) < 1e-6 && Math.hypot(p1.x - p0.x, p1.z - p0.z) < 1, 'pinch nie obraca i nie przesuwa');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [tp(1, 190, 420), tp(2, 350, 420)] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [tp(1, 230, 420), tp(2, 300, 420)] });
    await sleep(50);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await pump(14, 50);
    const p2 = await walk();
    assert.ok(p2.fov > 62, 'pinch do siebie wraca do FOV ~66: ' + p2.fov.toFixed(1));
    // Shift+kółko w górę zbliza (bez ruchu)
    const pz0 = await walk();
    await page.mouse.move(300, 420);
    await page.keyboard.down('ShiftLeft');
    await page.mouse.wheel({ deltaY: -100 });
    await sleep(30);
    await page.mouse.wheel({ deltaY: -100 });
    await sleep(30);
    await page.keyboard.up('ShiftLeft');
    await pump(16, 50);
    const pz1 = await walk();
    assert.ok(pz1.fov < 60, 'Shift+kółko w górę zbliza: ' + pz1.fov.toFixed(1));
    assert.ok(Math.hypot(pz1.x - pz0.x, pz1.z - pz0.z) < 5, 'Shift+kółko nie przesuwa');
    await page.keyboard.down('ShiftLeft');
    for (let i = 0; i < 4; i++) { await page.mouse.wheel({ deltaY: 100 }); await sleep(20); }
    await page.keyboard.up('ShiftLeft');
    await pump(16, 50);
    const pz2 = await walk();
    assert.ok(pz2.fov > 64, 'Shift+kółko w dol oddala do 66: ' + pz2.fov.toFixed(1));

    // --- 6b. Kolizja (w przegladarce): dlugi chod w tyl — sciana lub ciag kuchni zatrzymuje, bez wyjscia za sciany ---
    await page.keyboard.down('KeyS');
    await pump(90, 30);
    const wColl = await walk();
    await page.keyboard.up('KeyS');
    await pump(4, 30);
    assert.ok(wColl.x >= -1200 - 1e-6 && wColl.x <= 1200 + 1e-6 && wColl.z >= -1700 - 1e-6 && wColl.z <= 1700 + 1e-6, 'nie przechodzi przez sciany: ' + JSON.stringify({ x: wColl.x, z: wColl.z }));
    const atWall = Math.abs(wColl.x - 1200) < 2 || Math.abs(wColl.x + 1200) < 2 || Math.abs(wColl.z - 1700) < 2 || Math.abs(wColl.z + 1700) < 2;
    const stopped = Math.hypot(wColl.vx, wColl.vz) < 80;
    assert.ok(atWall || stopped, 'zatrzymany przez sciane lub mebel: ' + JSON.stringify({ x: wColl.x, z: wColl.z, v: Math.hypot(wColl.vx, wColl.vz) }));
    assert.equal(Math.round(wColl.y), 1600, 'oczy nadal 1.6 m po zderzeniu');

    // --- 7. Powrot do orbity: przywraca poprzedni widok (kamera, cel, FOV 50) ---
    await page.click('#pres-nav-orbit');
    await pump(1, 20);
    const back = await cam();
    const backInfo = await page.evaluate(() => ({ mode: window.__presNavMode(), st: window.__walkState(), pref: localStorage.getItem('stolarz_pres_nav'), body: document.body.className, walkUi: document.getElementById('walk-ui').className, orbitPressed: document.getElementById('pres-nav-orbit').getAttribute('aria-pressed') }));
    assert.equal(backInfo.mode, 'orbit');
    assert.equal(backInfo.st, null, 'tryb chodzenia wylaczony');
    assert.equal(Math.round(back.fov), 50, 'FOV wrocil do 50');
    assert.deepEqual(back.cam.pos.map((v) => Math.round(v)), orbitCam.cam.pos.map((v) => Math.round(v)), 'pozycja orbity przywrocona');
    assert.deepEqual(back.cam.target.map((v) => Math.round(v)), orbitCam.cam.target.map((v) => Math.round(v)), 'cel orbity przywrocony');
    assert.equal(backInfo.pref, 'orbit');
    assert.ok(!backInfo.body.includes('walk-mode'));
    assert.ok(backInfo.walkUi.includes('hidden'));
    assert.equal(backInfo.orbitPressed, 'true');
    await page.screenshot({ path: path.join(OUT, 's250-prezentacja-orbita-po-powrocie.png') });

    // --- 8. Pamiec wyboru: walk zapamietany, wyjscie z Prezentacji wylacza chodzenie, powrot wlacza ---
    await page.click('#pres-nav-walk');
    await pump(1, 20);
    assert.notEqual(await walk(), null, 'chodzenie wlaczone');
    await page.evaluate(() => document.querySelector('#mode-seg-mobile [data-mode="furniture"]').click());
    await pump(1, 20);
    assert.equal(await walk(), null, 'poza Prezentacja tryb chodzenia wylaczony');
    assert.equal(await page.evaluate(() => window.__presNavMode()), 'orbit');
    await page.evaluate(() => document.querySelector('#mode-seg-mobile [data-mode="presentation"]').click());
    await pump(2, 20);
    const backPres = await page.evaluate(() => ({ mode: window.__presNavMode(), st: window.__walkState(), pref: localStorage.getItem('stolarz_pres_nav') }));
    assert.equal(backPres.mode, 'walk', 'zapamietany wybor Chodzenie wraca w Prezentacji');
    assert.equal(backPres.pref, 'walk');
    assert.equal(Math.round(backPres.st.y), 1600);
    // sprzatanie: na koniec orbita
    await page.click('#pres-nav-orbit');
    await pump(1, 20);
    assert.equal(await page.evaluate(() => localStorage.getItem('stolarz_pres_nav')), 'orbit');

    assert.deepEqual(pageErrors, [], 'brak bledow JS na stronie: ' + JSON.stringify(pageErrors.slice(0, 5)));

    // Zrzuty istnieja i maja rozmiar 375x812 (PNG naglowek IHDR).
    for (const name of ['s250-prezentacja-orbita.png', 's250-prezentacja-joystick.png', 's250-kuchnia-po-chodzie.png']) {
      const fp = path.join(OUT, name);
      assert.ok(existsSync(fp), 'zrzut istnieje: ' + name);
      const buf = readFileSync(fp);
      assert.equal(buf.readUInt32BE(16), 375, name + ': szerokosc 375');
      assert.equal(buf.readUInt32BE(20), 812, name + ': wysokosc 812');
    }
  } finally {
    await closeBrowser(browser);
    srv.close();
  }
});
