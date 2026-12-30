// @browser
// S451: przeglądarkowy test zmiany typu łącznika w Meblu (headless Chrome) — klik w łącznik, panel, 1 klik.
import test from 'node:test';
import assert from 'node:assert/strict';
import { launch } from 'puppeteer-core';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PUBLIC = path.join(ROOT, 'public');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json', '.hdr': 'application/octet-stream', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.ico': 'image/x-icon' };
const CANDIDATES = [process.env.BROWSER_PATH, process.env.CHROME_PATH, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'].filter(Boolean);
const BROWSER = CANDIDATES.find((p) => existsSync(p));

test('S451: klik w łącznik w trybie Mebel, panel i zmiana typu 1 klikiem + zapis', { timeout: 180000 }, async () => {
  assert.ok(BROWSER, 'brak Chrome/Edge');
  const srv = createServer(async (req, res) => {
    let p = decodeURIComponent((req.url || '/').split('?')[0]);
    if (p === '/api/health') { res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"ok":false}'); return; }
    if (p === '/') p = '/index.html';
    const fp = path.normalize(path.join(PUBLIC, p));
    if (!fp.startsWith(PUBLIC) || !existsSync(fp)) { res.writeHead(404); res.end('404'); return; }
    res.writeHead(200, { 'content-type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream', 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' });
    res.end(await readFile(fp));
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  const browser = await launch({ executablePath: BROWSER, headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--enable-unsafe-swiftshader', '--window-size=1500,900'] });
  const errors = [];
  try {
    const page = await browser.newPage();
    page.setDefaultNavigationTimeout(120000);
    await page.setViewport({ width: 1500, height: 900 });
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    await page.goto('http://127.0.0.1:' + port + '/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__stolarzBooted === true, { timeout: 120000 });
    const info = await page.evaluate(async () => {
      const store = await import('./js/store.js');
      const templates = await import('./js/templates.js');
      const scene = await import('./js/scene.js');
      const bom = await import('./js/bom.js');
      try { localStorage.removeItem('stolarz_draft'); localStorage.setItem('stolarz-intro-done', '1'); } catch (e) {}
      document.querySelectorAll('.overlay').forEach((o) => o.classList.add('hidden'));
      store.setRoom({ width: 3000, height: 2500, depth: 3000 });
      store.setOpenings([]);
      const res = templates.applyTemplate('szafka', { width: 600, height: 720, depth: 300 }, { atX: 0, atZ: 0, noHook: true });
      store.setLayerProp('joints', 'visible', true);
      scene.buildScene();
      await new Promise((r) => setTimeout(r, 300));
      const conns = store.state.elements.filter((e) => ['confirmat', 'eccentric', 'through'].includes(e.type));
      return { gid: res.gid, conns: conns.map((c) => ({ id: c.id, type: c.type })), groups: scene.elementGroups.size };
    });
    assert.ok(info.conns.length >= 1, 'są łączniki w szafce');
    assert.ok(info.groups > 0, 'scena zbudowana');

    // Szukamy piksela, w który kliknięcie (pickWithMeta) trafia w łącznik; próbujemy kilku kierunków kamery.
    const hitPoint = await page.evaluate(async () => {
      const store = await import('./js/store.js');
      const scene = await import('./js/scene.js');
      const ic = await import('./js/interaction-core.js');
      const THREE = await import('/vendor/three/three.module.js');
      const canvas = store.$('canvas');
      const rect = canvas.getBoundingClientRect();
      const conns = store.state.elements.filter((e) => ['confirmat', 'eccentric', 'through'].includes(e.type));
      const offsets = [[420, 260, 700], [-420, 260, 700], [420, 260, -700], [-420, 260, -700], [0, 900, 80], [0, -600, 80], [700, 100, 0], [-700, 100, 0]];
      for (const off of offsets) {
        for (const c of conns) {
          const g = scene.elementGroups.get(c.id);
          if (!g) continue;
          const box = new THREE.Box3().setFromObject(g);
          if (box.isEmpty()) continue;
          const ctr = box.getCenter(new THREE.Vector3());
          scene.camera.position.set(ctr.x + off[0], ctr.y + off[1], ctr.z + off[2]);
          scene.camera.lookAt(ctr);
          scene.camera.updateMatrixWorld(true);
          scene.camera.updateProjectionMatrix();
          if (scene.controls) { scene.controls.target.copy(ctr); scene.controls.update(); }
          scene.renderFrame && scene.renderFrame();
          const v = ctr.clone().project(scene.camera);
          if (v.z < -1 || v.z > 1) continue;
          const sx = rect.left + (v.x * 0.5 + 0.5) * rect.width;
          const sy = rect.top + (-v.y * 0.5 + 0.5) * rect.height;
          if (sx < rect.left + 5 || sx > rect.right - 5 || sy < rect.top + 5 || sy > rect.bottom - 5) continue;
          for (let dy = -10; dy <= 10; dy += 2) {
            for (let dx = -10; dx <= 10; dx += 2) {
              const ev = { clientX: sx + dx, clientY: sy + dy, altKey: false };
              const hit = ic.pickWithMeta(ev).hit;
              if (hit && hit.elId === c.id) return { x: sx + dx, y: sy + dy, id: c.id, type: c.type, alt: false };
            }
          }
        }
      }
      return null;
    });
    assert.ok(hitPoint, 'znaleziono punkt kliknięcia w łącznik (zwykły klik)');
    await page.mouse.click(hitPoint.x, hitPoint.y);
    await new Promise((r) => setTimeout(r, 250));
    const sel = await page.evaluate(() => {
      const s = document.getElementById('sel-toolbar');
      const btn = document.getElementById('btn-conn-toggle');
      return {
        selectedId: window.__store ? null : null,
        toolbarVisible: s && !s.classList.contains('hidden'),
        connBtnVisible: btn && !btn.classList.contains('hidden'),
        connTarget: btn ? btn.dataset.connTarget : null,
        hasPanel: !!document.querySelector('#c-type') || !!document.querySelector('#props-empty') === false
      };
    });
    // wybór przez import store (window nie eksponuje store)
    const selId = await page.evaluate(async () => (await import('./js/store.js')).selectedId);
    assert.equal(selId, hitPoint.id, 'klik w łącznik zaznacza go (tryb Mebel)');
    assert.equal(sel.toolbarVisible, true, 'pasek zaznaczenia widoczny');
    assert.equal(sel.connBtnVisible, true, 'przycisk szybkiej zmiany widoczny');
    assert.ok(sel.connTarget === 'eccentric' || sel.connTarget === 'confirmat', 'cel przełącznika ustawiony');

    // panel łącznika: przycisk „Zamień na …” i select typu
    const panel = await page.evaluate(() => !!document.querySelector('#c-type') && !!document.querySelector('#btn-conn-to-eccentric, #btn-conn-to-confirmat'));
    // props może być w trybie uproszczonym — sprawdzamy, że renderConnectionProps dał kontrolki
    if (!panel) {
      // wymuś panel właściwości (klik w elemencie już zaznaczonym)
      await page.evaluate(async () => { const s = await import('./js/store.js'); const p = await import('./js/props.js'); s.hooks.refreshProps && s.hooks.refreshProps(); p.refreshProps && p.refreshProps(); });
      await new Promise((r) => setTimeout(r, 150));
    }
    const ctrl = await page.evaluate(() => ({
      typeSel: !!document.querySelector('#c-type'),
      quick: !!document.querySelector('[data-conn-to]'),
      quickId: (document.querySelector('[data-conn-to]') || {}).id || ''
    }));
    assert.ok(ctrl.typeSel, 'panel łącznika: select #c-type');

    // 1 klik w pasku zaznaczenia: zmiana typu
    const before = await page.evaluate(async (id) => {
      const store = await import('./js/store.js');
      const el = store.getEl(id);
      const bom = await import('./js/bom.js');
      const b = bom.computeBOM();
      return { type: el.type, hw: { confirmat: b.hardware.confirmat, eccentric: b.hardware.eccentric, through: b.hardware.through } };
    }, hitPoint.id);
    await page.click('#btn-conn-toggle');
    await new Promise((r) => setTimeout(r, 200));
    const after = await page.evaluate(async (id) => {
      const store = await import('./js/store.js');
      const el = store.getEl(id);
      const bom = await import('./js/bom.js');
      const b = bom.computeBOM();
      return { type: el.type, variant: el.variant || null, hw: { confirmat: b.hardware.confirmat, eccentric: b.hardware.eccentric, through: b.hardware.through }, connBtn: document.getElementById('btn-conn-toggle') ? document.getElementById('btn-conn-toggle').dataset.connTarget : null };
    }, hitPoint.id);
    assert.notEqual(after.type, before.type, 'pasek: 1 klik zmienia typ łącznika');
    assert.notEqual(after.hw.confirmat + after.hw.eccentric + after.hw.through, undefined);
    const delta = (before.type === 'confirmat') ? (after.hw.eccentric - before.hw.eccentric) : (after.hw.confirmat - before.hw.confirmat);
    assert.ok(delta === 1, 'BOM przeliczony po zmianie (delta=1): ' + JSON.stringify({ before, after }));
    await new Promise((r) => setTimeout(r, 750));
    const draftType = await page.evaluate(async (id) => {
      try { const d = JSON.parse(localStorage.getItem('stolarz_draft') || 'null'); const el = (d && d.elements || []).find((e) => e.id === id); return el ? el.type : null; } catch (e) { return null; }
    }, hitPoint.id);
    assert.equal(draftType, after.type, 'zmiana zapisana w szkicu');

    // props: przycisk szybkiej zmiany (1 klik) wraca do poprzedniego typu
    const btnSel = after.type === 'confirmat' ? '#btn-conn-to-eccentric' : '#btn-conn-to-confirmat';
    const hasPropBtn = await page.evaluate((s) => !!document.querySelector(s), btnSel);
    if (hasPropBtn) {
      await page.click(btnSel);
      await new Promise((r) => setTimeout(r, 200));
      const backType = await page.evaluate(async (id) => (await import('./js/store.js')).getEl(id).type, hitPoint.id);
      assert.equal(backType, before.type, 'przycisk w propsach zmienia typ z powrotem');
    }

    const realErrors = errors.filter((e) => !/Failed to load resource.*404|favicon|api\/health/.test(e));
    assert.deepEqual(realErrors, [], 'brak błędów JS: ' + realErrors.join(' | '));
  } finally {
    await browser.close();
    srv.close();
  }
});
