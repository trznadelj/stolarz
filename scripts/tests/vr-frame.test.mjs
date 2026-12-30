// S106: VR — zrzut klatki XR w mocku WebXR (headless Chrome) sprawdza, że w goglach widać pełne
// tekstury i kolory pokoju (drewno, płytki, kolor ścian), a nie przepaloną biel / czerwone okleiny i kolizje.
// @browser — test wymaga headless Chrome/Edge + puppeteer-core (S462: marker jak inne testy *-browser; poza test:batch, w test:browser)
// Test pomijany, gdy w systemie brak Chrome/Edge (ustaw BROWSER_PATH, żeby wskazać przeglądarkę).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from 'puppeteer-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PUBLIC = path.join(ROOT, 'public');
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.hdr': 'application/octet-stream', '.svg': 'image/svg+xml',
  '.json': 'application/json', '.glb': 'model/gltf-binary', '.ico': 'image/x-icon', '.wasm': 'application/wasm'
};
const BROWSER = [
  process.env.BROWSER_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
].filter(Boolean).find((p) => existsSync(p));

// Minimalny mock WebXR (2 oczy, poprawne macierze projekcji) — renderer.render(scene, vrCam) w three r160
// trafia do XR-owego render targetu; framebuffer podmieniamy na offscreen RGBA8 i czytamy piksele.
function installFakeXR() {
  const W = 640, H = 320;
  const X = window.__xr = { session: null, frame: 0, capReq: false, capDone: false, cap: null, layer: null, gl: null, err: null, mono: false, hit: false };
  const origGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, attrs) {
    const gl = origGetContext.call(this, type, attrs);
    if (gl && (type === 'webgl2' || type === 'webgl') && !gl.__xrPatched) {
      gl.__xrPatched = true;
      try { gl.makeXRCompatible = async () => true; } catch (e) {}
      X.gl = gl;
    }
    return gl;
  };
  class FakeLayer {
    constructor(session, gl) {
      this.framebufferWidth = W; this.framebufferHeight = H;
      const fb = gl.createFramebuffer();
      const color = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, color);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, W, H);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, color);
      const depth = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, W, H);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      this.framebuffer = fb;
      X.layer = this;
    }
    getViewport(view) { return view.__viewport; }
  }
  window.XRWebGLLayer = FakeLayer;
  class FakeSession extends EventTarget {
    constructor() { super(); this.renderState = {}; this.inputSources = []; this._raf = 0; this._ended = false; }
    async requestReferenceSpace() { return { fake: true }; }
    async requestHitTestSource() { return { cancel() {} }; }
    updateRenderState(s) { Object.assign(this.renderState, s); }
    cancelAnimationFrame(id) { clearTimeout(id); }
    // Jak w przeglądarce: jedno wywołanie = jedno zaplanowane callback (three's WebGLAnimation sam planuje kolejne).
    // (Auto-rescheduling tutaj dublował pętlę i po kilku klatkach zalewał stronę tysiącami timerów.)
    requestAnimationFrame(cb) {
      if (this._ended) return 0;
      const self = this;
      const id = setTimeout(() => {
        if (self._ended) return;
        try { cb(performance.now(), makeFrame()); } catch (e) { X.err = String(e && e.stack || e); }
        X.frame++;
        if (X.capReq && !X.capDone) capture();
      }, 20);
      this._raf = id;
      return id;
    }
    async end() { this._ended = true; clearTimeout(this._raf); this.dispatchEvent(new Event('end')); }
  }
  const makeFrame = () => {
    const eye = 0.032, y = 1.6;
    const mk = (x) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, 0, 1];
    // fov 60°, aspect 1, near 0.05, far 200 (macierz kolumnowa)
    const proj = [1.7320508, 0, 0, 0, 0, 1.7320508, 0, 0, 0, 0, -1.0005001251, -1, 0, 0, -0.10002500625, 0];
    // AR na telefonie: WebXR immersive-ar daje JEDEN widok (mono). VR: dwa oczy.
    const views = X.mono
      ? [{ transform: { matrix: mk(0) }, projectionMatrix: proj, __viewport: { x: 0, y: 0, width: W, height: H } }]
      : [
        { transform: { matrix: mk(-eye) }, projectionMatrix: proj, __viewport: { x: 0, y: 0, width: W / 2, height: H } },
        { transform: { matrix: mk(eye) }, projectionMatrix: proj, __viewport: { x: W / 2, y: 0, width: W / 2, height: H } }
      ];
    return {
      getViewerPose: () => ({ transform: { position: { x: 0, y, z: 0 }, matrix: mk(0) }, views }),
      getHitTestResults: () => (X.hit ? [{ getPose: () => ({ transform: { position: { x: 0, y: 0, z: -1.5 } } }) }] : [])
    };
  };
  const capture = () => {
    X.capDone = true;
    const gl = X.gl, w = X.layer.framebufferWidth, h = X.layer.framebufferHeight;
    gl.bindFramebuffer(gl.FRAMEBUFFER, X.layer.framebuffer);
    const px = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const stats = (x0, x1) => {
      const hist = new Map(); let n = 0, white = 0, wood = 0, red = 0, rSum = 0, gSum = 0, bSum = 0;
      for (let yy = 0; yy < h; yy++) for (let xx = x0; xx < x1; xx++) {
        const i = (yy * w + xx) * 4; const r = px[i], g = px[i + 1], b = px[i + 2]; n++;
        rSum += r; gSum += g; bSum += b;
        if (r >= 250 && g >= 250 && b >= 250) white++;
        if (r > g && g > b && (r - b) >= 22 && r >= 70 && r <= 235) wood++;
        if (r >= 180 && g <= 110 && b <= 110 && (r - g) >= 90) red++;
        const k = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
        hist.set(k, (hist.get(k) || 0) + 1);
      }
      return {
        avg: [Math.round(rSum / n), Math.round(gSum / n), Math.round(bSum / n)],
        whitePct: +(100 * white / n).toFixed(2), woodPct: +(100 * wood / n).toFixed(2),
        redPct: +(100 * red / n).toFixed(2), colors: hist.size
      };
    };
    X.cap = X.mono ? { left: stats(0, w), right: stats(0, w) } : { left: stats(0, w / 2), right: stats(w / 2, w) };
  };
  try {
    Object.defineProperty(window.navigator, 'xr', {
      configurable: true,
      value: {
        isSessionSupported: async () => true,
        requestSession: async (mode) => { X.mono = mode === 'immersive-ar'; const s = new FakeSession(); X.session = s; return s; }
      }
    });
  } catch (e) { X.err = 'navigator.xr: ' + e; }
}

function startServer() {
  const srv = createServer(async (req, res) => {
    let p = decodeURIComponent((req.url || '/').split('?')[0]);
    if (p === '/') p = '/index.html';
    const fp = path.normalize(path.join(PUBLIC, p));
    if (!fp.startsWith(PUBLIC) || !existsSync(fp)) { res.writeHead(404); res.end('404'); return; }
    res.writeHead(200, { 'content-type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream' });
    res.end(await readFile(fp));
  });
  return new Promise((resolve) => srv.listen(0, '127.0.0.1', () => resolve(srv)));
}

test('VR XR: klatka z gogli ma tekstury i kolory pokoju (bez przepalonej bieli i czerwieni)', { timeout: 420000 }, async (t) => {
  if (!BROWSER) { t.skip('brak Chrome/Edge (ustaw BROWSER_PATH)'); return; }
  const srv = await startServer();
  const port = srv.address().port;
  const browser = await launch({ executablePath: BROWSER, headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--enable-unsafe-swiftshader', '--window-size=700,400'] });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 700, height: 400 });
    await page.evaluateOnNewDocument(installFakeXR);
    await page.goto('http://127.0.0.1:' + port + '/?demo=kuchnia&mode=prezentacja&krono=0', { waitUntil: 'domcontentloaded', timeout: 180000 });
    await page.waitForFunction(async () => {
      try { const st = await import('/js/store.js'); return !!(st.state && st.state.elements && st.state.elements.length > 20 && st.workMode === 'presentation'); } catch (e) { return false; }
    }, { timeout: 180000 });
    await page.waitForFunction(() => { const el = document.getElementById('splash'); return !el || el.classList.contains('splash-hide'); }, { timeout: 30000 });
    await new Promise((r) => setTimeout(r, 400));

    // Tryby diagnostyczne włączone przed wejściem w VR: X-ray + krawędzie + kolizja (czerwony materiał).
    // VR ma je zneutralizować, a po wyjściu przywrócić (store bez zmian).
    const pre = await page.evaluate(async () => {
      const st = await import('/js/store.js'); const sc = await import('/js/scene.js');
      // S462: S275 wyłącza X-ray w Prezentacji (a demo ładuje się w Prezentacji) — żeby sprawdzić neutralizowanie
      // X-ray/kolizji w VR i przywracanie po wyjściu, przechodzimy w tryb ustawiania (VR i tak wymusza AgX/studio env)
      st.setWorkMode('ustawianie');
      st.setXray(true); st.setEdgeHighlight(true);
      // Wymuś kolizję (jak w projekcie użytkownika): przenieś najmniejszy panel na drugi → w edytorze elementy są czerwone.
      const els = st.state.elements.filter((e) => e.type === 'panel' && e.transform && !e.poly && !e.light);
      els.sort((a, b) => (a.width * a.height) - (b.width * b.height));
      if (els.length > 1) {
        const dst = els[0], src = els[1];
        dst.transform.x = src.transform.x; dst.transform.y = src.transform.y; dst.transform.z = src.transform.z;
        dst.transform.rx = src.transform.rx; dst.transform.ry = src.transform.ry; dst.transform.rz = src.transform.rz;
      }
      if (sc.buildScene) sc.buildScene();
      let red = 0, edgeLines = 0;
      sc.scene.traverse((o) => {
        if (o.isLineSegments && o.material && o.material.color && (o.material.color.getHex() === 0x111111 || o.material.color.getHex() === 0x0b2239)) edgeLines++;
        if (!o.isMesh) return;
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        if (ms.some((m) => m && m.color && m.color.getHex() === 0xff3333)) red++;
      });
      return { red, edgeLines };
    });
    assert.ok(pre.red > 0, 'przed VR edytor pokazuje czerwoną kolizję (stan wyjściowy): ' + JSON.stringify(pre));
    assert.ok(pre.edgeLines > 0, 'przed VR włączone obrysy krawędzi: ' + JSON.stringify(pre));

    const enter = await page.evaluate(async () => {
      const vr = await import('/js/vr.js'); const sc = await import('/js/scene.js');
      const ok = await vr.enterVR();
      return { ok, active: vr.isActive(), vrMode: sc.isVrMode(), photoreal: sc.isPhotoreal() };
    });
    assert.ok(enter.ok && enter.active && enter.vrMode, 'enterVR: sesja VR aktywna, tryb VR włączony: ' + JSON.stringify(enter));

    await page.waitForFunction(() => window.__xr && window.__xr.frame >= 3, { timeout: 60000 });
    // zrzut klatki XR (panel VR schowany, żeby ocenić pokój/meble)
    await page.evaluate(async () => {
      const sc = await import('/js/scene.js');
      const p = sc.scene.getObjectByName('vr-panel'); if (p) p.visible = false;
      window.__xr.capReq = true; window.__xr.capDone = false; window.__xr.cap = null;
    });
    await page.waitForFunction(() => window.__xr.capDone, { timeout: 60000 });
    const cap = await page.evaluate(() => window.__xr.cap);
    assert.equal(await page.evaluate(() => window.__xr.err), null, 'render XR bez błędów');
    assert.ok(cap && cap.left, 'brak zrzutu klatki XR');

    const diag = await page.evaluate(async () => {
      const sc = await import('/js/scene.js'); const st = await import('/js/store.js'); const R = sc.renderer;
      const rig = sc.scene.getObjectByName('vr-rig');
      let red = 0, mapped = 0, xrayMats = 0, edgeLines = 0;
      const seen = new Set();
      sc.scene.traverse((o) => {
        if (o.isLineSegments && o.material && o.material.color && (o.material.color.getHex() === 0x111111 || o.material.color.getHex() === 0x0b2239)) edgeLines++;
        if (!o.isMesh) return;
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        if (ms.some((m) => m && m.map)) mapped++;
        ms.forEach((m) => {
          if (!m || seen.has(m.uuid)) return; seen.add(m.uuid);
          if (m.color && m.color.getHex() === 0xff3333) red++;
          if (typeof m.name === 'string' && m.name.indexOf('m-') === 0 && m.transparent && Math.abs(m.opacity - 0.35) < 1e-6) xrayMats++;
        });
      });
      return {
        toneMapping: R.toneMapping, exposure: R.toneMappingExposure,
        bg: sc.scene.background && sc.scene.background.isColor ? '#' + sc.scene.background.getHexString() : null,
        env: !!sc.scene.environment, mapped, red, xrayMats, edgeLines,
        storeXray: st.xray, storeEdges: st.edgeHighlight,
        rigPos: rig ? rig.position.toArray() : null
      };
    });
    // wygląd jak prezentacja: AgX (6), ekspozycja prezentacji, studio env, tło VR (bez panoramy HDRI)
    assert.equal(diag.toneMapping, 6, 'VR ma AgX tone mapping (jak prezentacja): ' + diag.toneMapping);
    assert.ok(Math.abs(diag.exposure - 1.24) < 0.01, 'VR ma ekspozycję prezentacji 1.24: ' + diag.exposure);
    assert.ok(diag.env, 'VR ma środowisko PBR (studio env)');
    assert.equal(diag.bg, '#171a20', 'VR tło to kolor VR_BG (bez panoramy HDRI): ' + diag.bg);
    assert.ok(diag.mapped > 80, 'w VR zostają tekstury PBR (mapy): ' + diag.mapped);
    // tryby diagnostyczne zneutralizowane w VR (mimo włączonego X-ray i krawędzi w edytorze)
    assert.equal(diag.red, 0, 'VR bez czerwonych materiałów (okleiny/kolizje): ' + diag.red);
    assert.equal(diag.xrayMats, 0, 'VR bez przezroczystych materiałów X-ray: ' + diag.xrayMats);
    assert.equal(diag.edgeLines, 0, 'VR bez czarnych obrysów krawędzi: ' + diag.edgeLines);
    assert.equal(diag.storeXray, true, 'stan X-ray w store zostaje (przywracany po wyjściu)');
    assert.equal(diag.storeEdges, true, 'stan krawędzi w store zostaje (przywracany po wyjściu)');

    // klatka XR: pełne kolory/tekstury zamiast kilku płaskich barw (wcześniej 93% pikseli = białe 255)
    const L = cap.left;
    assert.ok(L.colors > 60, 'klatka XR ma bogatą paletę (tekstury drewna/płytek): ' + L.colors + ' kolorów, ' + JSON.stringify(L));
    assert.ok(L.whitePct < 15, 'klatka XR nie jest przepalona na biało: ' + L.whitePct + '% białych pikseli, ' + JSON.stringify(L));
    assert.ok(L.woodPct > 1.0, 'w klatce XR widać drewniane tekstury mebli/podłogi: ' + L.woodPct + '% pikseli, ' + JSON.stringify(L));
    assert.ok(L.redPct < 0.5, 'w klatce XR brak czerwonych płaszczyzn (okleiny/kolizje): ' + L.redPct + '% pikseli, ' + JSON.stringify(L));

    // Teleport marker (czerwony ekran przy patrzeniu w dół): blisko gracza ukryty, dla poprawnego celu mały i półprzezroczysty.
    const mk = await page.evaluate(async () => {
      const sc = await import('/js/scene.js'); const R = sc.renderer;
      const marker = sc.scene.getObjectByName('vr-teleport-marker');
      const c = R.xr.getController(0);
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const waitFrames = async (n) => { const f0 = window.__xr.frame; let guard = 0; while (window.__xr.frame < f0 + n && guard < 600) { await wait(50); guard++; } };
      const setCtrl = (rx, x, y, z) => { c.matrix.makeRotationX(rx); c.matrix.setPosition(x, y, z); c.matrixWorldNeedsUpdate = true; };
      c.visible = true;
      setCtrl(-1.45, 0.0, 1.0, -0.05); // cel ~0,17 m przed graczem (patrzymy w dół)
      await waitFrames(2);
      const near = marker.visible;
      setCtrl(-0.63, 0.0, 1.1, -0.05); // cel daleko, przy ścianie/ciągu kuchennym → nieprawidłowy
      await waitFrames(2);
      const invalidFar = { visible: marker.visible, color: marker.material.color.getHexString(), opacity: marker.material.opacity };
      setCtrl(-1.04, 0.0, 1.1, -0.05); // cel ~0,7 m przed graczem (poprawny)
      await waitFrames(2);
      const far = { visible: marker.visible, opacity: marker.material.opacity, color: marker.material.color.getHexString(), outer: marker.geometry.parameters.outerRadius, inner: marker.geometry.parameters.innerRadius };
      c.dispatchEvent({ type: 'select' });
      const afterTp = marker.visible;
      c.visible = false;
      return { near, invalidFar, far, afterTp };
    });
    assert.equal(mk.near, false, 'marker teleportu ukryty, gdy cel jest bliżej niż 0,6 m od gracza (koniec czerwonego ekranu przy patrzeniu w dół): ' + JSON.stringify(mk));
    assert.equal(mk.invalidFar.visible, true, 'marker teleportu widoczny też dla nieprawidłowego celu (informacja dla gracza): ' + JSON.stringify(mk.invalidFar));
    assert.ok(mk.invalidFar.opacity <= 0.45 && mk.invalidFar.color === 'ff5566', 'nieprawidłowy cel = przygaszony czerwony pierścień (opacity ≤ 0,45): ' + JSON.stringify(mk.invalidFar));
    assert.equal(mk.far.visible, true, 'marker teleportu widoczny dla celu w bezpiecznej odległości: ' + JSON.stringify(mk.far));
    assert.ok(mk.far.outer <= 140 && mk.far.inner <= 100, 'mniejszy pierścień teleportu (≤ 140 mm): ' + JSON.stringify(mk.far));
    assert.ok(mk.far.opacity <= 0.6, 'półprzezroczysty pierścień (≤ 0,6): ' + JSON.stringify(mk.far));
    assert.equal(mk.afterTp, false, 'po teleporcie (select) pierścień znika: ' + JSON.stringify(mk));

    // wyjście z VR przywraca diagnostykę edytora
    const after = await page.evaluate(async () => {
      const vr = await import('/js/vr.js'); const sc = await import('/js/scene.js'); const st = await import('/js/store.js');
      await vr.exitVR();
      await new Promise((r) => setTimeout(r, 200));
      let xrayMats = 0, edgeLines = 0, red = 0;
      sc.scene.traverse((o) => {
        if (o.isLineSegments && o.material && o.material.color && (o.material.color.getHex() === 0x111111 || o.material.color.getHex() === 0x0b2239)) edgeLines++;
        if (!o.isMesh) return;
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        if (ms.some((m) => m && typeof m.name === 'string' && m.name.indexOf('m-') === 0 && m.transparent && Math.abs(m.opacity - 0.35) < 1e-6)) xrayMats++;
        if (ms.some((m) => m && m.color && m.color.getHex() === 0xff3333)) red++;
      });
      return { active: vr.isActive(), vrMode: sc.isVrMode(), xrayMats, edgeLines, red, storeXray: st.xray, storeEdges: st.edgeHighlight };
    });
    assert.equal(after.active, false, 'po exitVR sesja nieaktywna');
    assert.equal(after.vrMode, false, 'po exitVR tryb VR wyłączony');
    assert.ok(after.xrayMats > 0, 'po wyjściu z VR X-ray wraca: ' + after.xrayMats);
    assert.ok(after.edgeLines > 0, 'po wyjściu z VR obrysy krawędzi wracają: ' + after.edgeLines);
    assert.ok(after.red > 0, 'po wyjściu z VR czerwone oznaczenia kolizji wracają: ' + after.red);
  } finally {
    // Najpierw zabij całe drzewo Chrome (na Windows po browser.close() zostają procesy gpu/crashpad
    // z otwartymi pipami, które trzymają proces node --test przy życiu).
    const proc = browser.process ? browser.process() : null;
    if (proc && proc.pid) {
      try { execFileSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' }); } catch (e) {}
    }
    let tid = null;
    try {
      await Promise.race([browser.close().catch(() => {}), new Promise((r) => { tid = setTimeout(r, 1500); })]);
    } catch (e) {}
    if (tid) clearTimeout(tid);
    if (srv.closeAllConnections) srv.closeAllConnections();
    srv.close();
  }
});

// S112: AR XR (telefon) — WebXR immersive-ar ma JEDEN widok (mono). Przed poprawką xr-camera.js wracał
// wcześnie dla cams.length !== 2, więc view-space był w metrach, a światła w mm dawały ~10^6x światła
// (przepalona biel). Test sprawdza realny scenariusz: mono XR, hit-test, postawienie pokoju, AgX, klatkę.
test('AR XR: telefon (1 widok XR) — kamera w mm, AgX i pokój bez przepalonej bieli', { timeout: 420000 }, async (t) => {
  if (!BROWSER) { t.skip('brak Chrome/Edge (ustaw BROWSER_PATH)'); return; }
  const srv = await startServer();
  const port = srv.address().port;
  const browser = await launch({ executablePath: BROWSER, headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--enable-unsafe-swiftshader', '--window-size=700,400'] });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 700, height: 400 });
    await page.evaluateOnNewDocument(installFakeXR);
    await page.goto('http://127.0.0.1:' + port + '/?demo=kuchnia&mode=prezentacja&krono=0', { waitUntil: 'domcontentloaded', timeout: 180000 });
    await page.waitForFunction(async () => {
      try { const st = await import('/js/store.js'); return !!(st.state && st.state.elements && st.state.elements.length > 20 && st.workMode === 'presentation'); } catch (e) { return false; }
    }, { timeout: 180000 });
    await page.waitForFunction(() => { const el = document.getElementById('splash'); return !el || el.classList.contains('splash-hide'); }, { timeout: 30000 });
    await new Promise((r) => setTimeout(r, 400));

    const enter = await page.evaluate(async () => {
      const ar = await import('/js/ar.js'); const sc = await import('/js/scene.js');
      window.__xr.hit = true;
      const ok = await ar.enterAR();
      return { ok, active: ar.isActive(), vrMode: sc.isVrMode(), photoreal: sc.isPhotoreal(), mono: window.__xr.mono };
    });
    assert.ok(enter.ok && enter.active && enter.vrMode, 'enterAR: sesja AR aktywna, tryb VR (czyste PBR) włączony: ' + JSON.stringify(enter));
    assert.equal(enter.mono, true, 'fake XR w trybie mono (immersive-ar)');

    await page.waitForFunction(() => window.__xr && window.__xr.frame >= 3, { timeout: 60000 });
    // trafienie w podłogę + select = postawienie pokoju 1:1
    const placed = await page.evaluate(async () => {
      const ar = await import('/js/ar.js');
      window.__xr.session.dispatchEvent(new Event('select'));
      return ar.isPlaced();
    });
    assert.equal(placed, true, 'pokój postawiony na trafieniu (select)');
    const f0 = await page.evaluate(() => window.__xr.frame);
    await page.waitForFunction((n) => window.__xr.frame >= n + 4, { timeout: 60000 }, f0 + 4);

    const diag = await page.evaluate(async () => {
      const sc = await import('/js/scene.js'); const R = sc.renderer;
      const camXR = R.xr.getCamera();
      const eye = camXR.cameras[0];
      const em = eye.matrixWorld.elements, mx = eye.matrixWorldInverse.elements, pe = camXR.projectionMatrix.elements;
      const scale = (m) => Math.hypot(m[0], m[1], m[2]);
      let daylights = 0, dInt = 0, sunI = 0;
      sc.scene.traverse((o) => {
        if (!o.isLight) return;
        if (o.userData && o.userData.isDaylight) { daylights++; dInt += o.intensity; }
        else if (o.isDirectionalLight) sunI += o.intensity;
      });
      return {
        toneMapping: R.toneMapping, exposure: R.toneMappingExposure,
        env: !!sc.scene.environment, bg: sc.scene.background,
        views: camXR.cameras.length,
        eyeScale: scale(em), viewScale: scale(mx),
        farMm: pe[14] / (pe[10] - pe[11]),
        daylights, dInt, sunI
      };
    });
    assert.equal(diag.views, 1, 'telefon AR ma 1 kamerę XR (mono): ' + diag.views);
    assert.equal(diag.toneMapping, 6, 'AR ma AgX tone mapping: ' + diag.toneMapping);
    assert.ok(Math.abs(diag.exposure - 1.24) < 0.01, 'AR ma ekspozycję prezentacji 1.24: ' + diag.exposure);
    assert.ok(diag.env, 'AR ma studio env');
    assert.equal(diag.bg, null, 'passthrough: brak tła sceny');
    assert.ok(Math.abs(diag.eyeScale - 1) < 1e-4, 'kamera XR w mm (skala 1, nie 1000): ' + diag.eyeScale);
    assert.ok(Math.abs(diag.viewScale - 1) < 1e-4, 'view-space w mm (skala 1, nie 0.001): ' + diag.viewScale);
    assert.ok(diag.farMm > 100000, 'far ~200 m w mm (nie 232 mm): ' + diag.farMm);
    assert.ok(diag.daylights > 0 && diag.dInt > 100000, 'światła z okien w mm (SpotLight): ' + JSON.stringify({ n: diag.daylights, sum: diag.dInt }));
    assert.ok(diag.sunI > 0.1, 'słońce kierunkowe włączone: ' + diag.sunI);

    // zrzut klatki AR (tylko viewport XR — bez DOM)
    await page.evaluate(() => { window.__xr.capReq = true; window.__xr.capDone = false; window.__xr.cap = null; });
    await page.waitForFunction(() => window.__xr.capDone, { timeout: 60000 });
    const cap = await page.evaluate(() => window.__xr.cap);
    assert.equal(await page.evaluate(() => window.__xr.err), null, 'render AR XR bez błędów');
    const S = cap && cap.left;
    assert.ok(S, 'brak zrzutu klatki AR');
    assert.ok(S.colors > 40, 'klatka AR ma bogatą paletę (bez 4 kolorów): ' + S.colors + ' kolorów, ' + JSON.stringify(S));
    assert.ok(S.whitePct < 20, 'klatka AR nie jest przepalona na biało: ' + S.whitePct + '% białych, ' + JSON.stringify(S));

    // wyjście: AR sprząta po sobie
    const after = await page.evaluate(async () => {
      const ar = await import('/js/ar.js'); const sc = await import('/js/scene.js');
      await ar.exitAR();
      await new Promise((r) => setTimeout(r, 150));
      return {
        active: ar.isActive(), vrMode: sc.isVrMode(),
        rig: !!sc.scene.getObjectByName('ar-rig'),
        bg: sc.scene.background && sc.scene.background.isColor ? '#' + sc.scene.background.getHexString() : null
      };
    });
    assert.equal(after.active, false, 'po exitAR sesja nieaktywna');
    assert.equal(after.vrMode, false, 'po exitAR tryb VR wyłączony');
    assert.equal(after.rig, false, 'po exitAR rig AR usunięty');
    assert.ok(after.bg, 'po exitAR tło sceny przywrócone: ' + after.bg);
  } finally {
    const proc = browser.process ? browser.process() : null;
    if (proc && proc.pid) {
      try { execFileSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' }); } catch (e) {}
    }
    let tid = null;
    try {
      await Promise.race([browser.close().catch(() => {}), new Promise((r) => { tid = setTimeout(r, 1500); })]);
    } catch (e) {}
    if (tid) clearTimeout(tid);
    if (srv.closeAllConnections) srv.closeAllConnections();
    srv.close();
  }
});

