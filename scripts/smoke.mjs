#!/usr/bin/env node
// Smoke test regresyjny Stolarza: serwer statyczny + headless Chrome/Edge.
// Użycie: node scripts/smoke.mjs [--shot plik.png]
// Wymaga: npm i -D puppeteer-core. Przeglądarka: BROWSER_PATH albo Edge/Chrome w domyślnej lokalizacji.

import { launch } from 'puppeteer-core';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.hdr': 'application/octet-stream', '.svg': 'image/svg+xml', '.json': 'application/json', '.glb': 'model/gltf-binary',
  '.ico': 'image/x-icon', '.wasm': 'application/wasm'
};
const CANDIDATES = [
  process.env.BROWSER_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
].filter(Boolean);
const BROWSER = CANDIDATES.find((p) => existsSync(p));
if (!BROWSER) { console.error('Brak przeglądarki (ustaw BROWSER_PATH).'); process.exit(2); }
// Dłuższy timeout dla wolnych środowisk (np. headless bez GPU w kontenerze): SMOKE_TIMEOUT w ms (domyślnie 60000).
const NAV_TIMEOUT = Math.max(10000, Number(process.env.SMOKE_TIMEOUT || 0) || 60000);
const EXTRA_ARGS = (process.env.SMOKE_ARGS || '').split(' ').map((s) => s.trim()).filter(Boolean);

const shotArg = process.argv.indexOf('--shot');
const shotPath = shotArg > 0 ? process.argv[shotArg + 1] : null;

const srv = createServer(async (req, res) => {
  let p = decodeURIComponent((req.url || '/').split('?')[0]);
  // /api/health w aplikacji: statyczny hosting (Cloudflare SPA) zwraca 200 bez JSON → przycisk ukryty.
  // W teście nie zwracamy 404, żeby konsola nie raportowała błędu zasobu.
  if (p === '/api/health') { res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"ok":false}'); return; }
  if (p === '/') p = '/index.html';
  const fp = path.normalize(path.join(PUBLIC, p));
  if (!fp.startsWith(PUBLIC) || !existsSync(fp)) { res.writeHead(404); res.end('404'); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream', 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' });
  res.end(await readFile(fp));
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const port = srv.address().port;

const errors = [];
const missing = [];
let failed = false;
const check = (cond, msg) => { console.log((cond ? 'ok   ' : 'FAIL ') + msg); if (!cond) failed = true; };

const browser = await launch({ executablePath: BROWSER, headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--enable-unsafe-swiftshader', '--window-size=1500,900', ...EXTRA_ARGS] });

  // Wspolny test linku ?share=<id>: srodowisko HDRI, badge, galeria 3 zdjec, tryb nocny/dzienny.
  const checkShareNew = async (id, expect) => {
    const dp = await browser.newPage();
    dp.setDefaultNavigationTimeout(150000);
    await dp.setViewport({ width: 1500, height: 900 });
    const derr = [];
    const dmiss = [];
    dp.on('console', (m) => { if (m.type() === 'error') derr.push('CONSOLE: ' + m.text()); });
    dp.on('pageerror', (e) => derr.push(e.message));
    dp.on('response', (r) => { if (r.status() >= 400) dmiss.push(r.status() + ' ' + r.url()); });
    await dp.goto('http://127.0.0.1:' + port + '/?share=' + id, { waitUntil: 'domcontentloaded', timeout: 150000 });
    await dp.waitForFunction(async () => {
      try {
        const st = await import('/js/store.js');
        return !!(st.state && st.state.elements && st.state.elements.length > 20 && st.workMode === 'presentation' && window.__shareEnv === true);
      } catch (e) { return false; }
    }, { timeout: 120000 });
    await new Promise((r) => setTimeout(r, 800));
    const ds = await dp.evaluate(async () => {
      const st = await import('/js/store.js');
      const sc = await import('/js/scene.js');
      const badge = document.getElementById('share-badge');
      const btn = document.getElementById('btn-share-photos');
      const envSet = !!(sc.scene && sc.scene.environment);
      const hasShareEnv = !!(sc.hasShareEnvironment && sc.hasShareEnvironment());
      const isShareNight = !!(sc.isShareNight && sc.isShareNight());
      const envIntensity = sc.scene ? sc.scene.environmentIntensity : null;
      const badgeVisible = !!badge && getComputedStyle(badge).display !== 'none' && getComputedStyle(badge).visibility !== 'hidden' && badge.getBoundingClientRect().width > 0;
      if (btn) btn.click();
      await new Promise((r) => setTimeout(r, 300));
      const ov = document.getElementById('overlay-share-photos');
      const imgs = ov ? [...ov.querySelectorAll('img')] : [];
      await Promise.all(imgs.map((im) => (im.complete ? null : new Promise((res) => { im.onload = res; im.onerror = res; }))));
      const gallery = {
        open: !!ov && !ov.classList.contains('hidden'),
        count: imgs.length,
        loaded: imgs.filter((im) => im.complete && im.naturalWidth > 0).length,
        button: btn ? btn.textContent : ''
      };
      const closeBtn = document.getElementById('share-gallery-close');
      if (closeBtn) closeBtn.click();
      const closed = !!ov && ov.classList.contains('hidden');
      return {
        mode: st.workMode,
        cinema: document.body.classList.contains('cinema'),
        els: st.state.elements.length,
        roomW: st.room.width,
        envSet, hasShareEnv, isShareNight, envIntensity,
        badge: badge ? badge.textContent : '',
        badgeVisible,
        gallery, closed,
        sunHour: st.sun ? st.sun.hour : null,
        shareTitle: window.__share && window.__share.manifest ? window.__share.manifest.title : '',
        shareNight: window.__shareNight === true,
        openOverlays: document.querySelectorAll('.overlay:not(.hidden)').length
      };
    });
    const label = 'share ' + id;
    check(ds.mode === 'presentation' && ds.cinema && ds.els > 20 && ds.roomW === expect.roomW, label + ': tryb prezentacja + przyklad (' + ds.els + ' elementow)');
    check(ds.envSet && ds.hasShareEnv, label + ': scene.environment z HDRI offline (intensity ' + ds.envIntensity + ')');
    if (expect.night) {
      check(ds.shareNight && ds.isShareNight && ds.sunHour === 22, label + ': tryb nocny (window.__shareNight, isShareNight, godzina ' + ds.sunHour + ')');
      check(/offline HDRI \(noc\)/i.test(ds.badge) && ds.badgeVisible, label + ': badge "Oswietlenie: offline HDRI (noc)"');
    } else {
      check(!ds.shareNight && !ds.isShareNight, label + ': tryb dzienny (bez night)');
      check(/offline HDRI/i.test(ds.badge) && ds.badgeVisible, label + ': badge "Oswietlenie: offline HDRI"');
    }
    check(ds.gallery.open && ds.gallery.count === 3 && ds.gallery.loaded === 3, label + ': galeria 3 zdjec otwarta i wczytana (' + ds.gallery.loaded + '/' + ds.gallery.count + ')');
    check(/\(3\)/.test(ds.gallery.button) && ds.closed && ds.openOverlays === 0, label + ': przycisk "Zobacz zdjecia (3)" i zamykanie galerii');
    check(ds.shareTitle === expect.title, label + ': manifest wczytany (tytul ' + ds.shareTitle + ')');
    check(derr.length === 0, label + ': brak bledow strony/konsoli' + (derr.length ? ': ' + derr[0] : ''));
    check(dmiss.length === 0, label + ': brak 404' + (dmiss.length ? ': ' + dmiss[0] : ''));
    await dp.close();
  };

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1500, height: 900 });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('PAGEERR: ' + e.message));
  page.on('response', (r) => { if (r.status() >= 400) missing.push(r.status() + ' ' + r.url()); });

  await page.setDefaultNavigationTimeout(NAV_TIMEOUT);
  await page.goto('http://127.0.0.1:' + port + '/', { waitUntil: 'domcontentloaded', timeout: NAV_TIMEOUT });
  await page.waitForSelector('#canvas', { timeout: NAV_TIMEOUT });
  await page.waitForFunction(() => !!window.__renderStats, { timeout: NAV_TIMEOUT }).catch(() => {});
  await new Promise((r) => setTimeout(r, 800));
  check(!!(await page.$('#canvas')), 'strona startowa i canvas');
  const isolated = await page.evaluate(() => !!window.crossOriginIsolated);
  check(isolated, 'COOP/COEP: crossOriginIsolated=true');
  const rs0 = await page.evaluate(() => window.__renderStats);
  check(!!rs0 && rs0.profile === 'auto' && rs0.msaa === 4 && rs0.ssao === false && rs0.shadowAutoUpdate === false && rs0.dpr <= 1.5 && rs0.shadowUpdates >= 1,
    'jakość: __renderStats po starcie (tryb edycji: dpr ' + (rs0 && rs0.dpr) + ', msaa ' + (rs0 && rs0.msaa) + ', ssao ' + (rs0 && rs0.ssao) + ', cienie ' + (rs0 && rs0.shadowSize) + ', autoUpdate ' + (rs0 && rs0.shadowAutoUpdate) + ')');

  // Dekoracje: monstery GLB (Isa Lousberg / Poly Pizza, CC0) — menu, ikony, modele
  {
    const decInfo = await page.evaluate(async () => {
      const dec = await import('/js/decorations.js');
      const sc = await import('/js/scene.js');
      const ids = ['monstera-duza', 'monstera-srednia', 'monstera-mala'];
      const found = ids.map((id) => dec.decorationById(id));
      document.getElementById('btn-decorations').click();
      await new Promise((r) => setTimeout(r, 400));
      const imgs = [...document.querySelectorAll('#decorations-grid img')];
      await Promise.all(imgs.map((im) => (im.complete ? null : new Promise((res) => { im.onload = res; im.onerror = res; }))));
      const cards = [...document.querySelectorAll('#decorations-grid button')];
      const newCards = cards.filter((b) => { const im = b.querySelector('img'); return im && ids.some((id) => im.getAttribute('src') === 'icons/' + id + '.png'); });
      const iconsOk = ids.map((id) => { const im = cards.map((b) => b.querySelector('img')).find((x) => x && x.getAttribute('src') === 'icons/' + id + '.png'); return !!im && im.complete && im.naturalWidth > 0; });
      document.querySelector('#overlay-decorations .close').click();
      const t0 = performance.now();
      while (sc.modelsLoading() && performance.now() - t0 < 8000) await new Promise((r) => setTimeout(r, 100));
      const ready = ids.map((id) => { const d = dec.decorationById(id); return !!d && sc.modelReady(d.model); });
      const magic = {};
      for (const id of ids) {
        const d = dec.decorationById(id);
        const r = await fetch('/models/' + d.model);
        const buf = new Uint8Array(await r.arrayBuffer());
        magic[id] = { status: r.status, bytes: buf.length, magic: String.fromCharCode(buf[0] || 0, buf[1] || 0, buf[2] || 0, buf[3] || 0) };
      }
      return { found: found.map(Boolean), newCards: newCards.length, iconsOk, ready, magic };
    });
    check(decInfo.found.every(Boolean), 'dekoracje: monstera duża/średnia/mała w DECORATIONS');
    check(decInfo.newCards === 3 && decInfo.iconsOk.every(Boolean), 'dekoracje: 3 karty monster w menu + ikony (' + decInfo.iconsOk.join(',') + ')');
    check(decInfo.ready.every(Boolean), 'dekoracje: modele GLB monster wczytane w scenie (' + decInfo.ready.join(',') + ')');
    check(Object.values(decInfo.magic).every((m) => m.status === 200 && m.magic === 'glTF' && m.bytes > 5000), 'dekoracje: pliki GLB monster (200 + glTF): ' + Object.entries(decInfo.magic).map(([k, v]) => k + '=' + v.bytes + 'B').join(', '));
  }

  // Dekoracje 5: wystrój kuchni/salonu (nowe modele GLB) + warianty live/render (kwiatek, wazon-kwiaty)
  {
    const info = await page.evaluate(async () => {
      const dec = await import('/js/decorations.js');
      const sc = await import('/js/scene.js');
      const ids = ['deska-do-krojenia', 'chleb', 'ekspres-do-kawy', 'ekspres-przelewowy', 'kwiaty-w-wazonie', 'miska-z-owocami', 'butelka-wina', 'czajnik-tradycyjny', 'stos-talerzy', 'mlynek-do-pieprzu', 'sloik'];
      const found = ids.map((id) => dec.decorationById(id));
      document.getElementById('btn-decorations').click();
      await new Promise((r) => setTimeout(r, 400));
      const imgs = [...document.querySelectorAll('#decorations-grid img')];
      await Promise.all(imgs.map((im) => (im.complete ? null : new Promise((res) => { im.onload = res; im.onerror = res; }))));
      const cards = [...document.querySelectorAll('#decorations-grid button')];
      const newCards = ids.filter((id) => cards.some((b) => { const im = b.querySelector('img'); return im && im.getAttribute('src') === 'icons/' + id + '.png'; }));
      const iconsOk = ids.map((id) => { const im = imgs.find((x) => x.getAttribute('src') === 'icons/' + id + '.png'); return !!im && im.complete && im.naturalWidth > 0; });
      document.querySelector('#overlay-decorations .close').click();
      const t0 = performance.now();
      while (sc.modelsLoading() && performance.now() - t0 < 8000) await new Promise((r) => setTimeout(r, 100));
      const ready = ids.map((id) => sc.modelReady(dec.decorationById(id).model));
      const liveDefault = !sc.isRenderModels();
      const cut = dec.resolveModel('kwiatek', false) === 'kwiatek.glb' && dec.resolveModel('kwiatek', true) === 'kwiatek-render.glb';
      sc.setRenderModels(true);
      await sc.ensureRenderModels();
      const renderReady = ['kwiatek-render.glb', 'wazon-kwiaty-render.glb'].map((f) => sc.modelReady(f));
      const renderOn = sc.isRenderModels();
      sc.setRenderModels(false);
      const backLive = !sc.isRenderModels();
      return { found: found.map(Boolean), newCards: newCards.length, ids: ids.length, iconsOk, ready, liveDefault, cut, renderReady, renderOn, backLive };
    });
    check(info.found.every(Boolean), 'dekoracje 5: nowe modele wystroju w katalogu (deska, chleb, ekspresy, kwiaty, owoce, butelka, czajnik, talerze, mlynek, sloik)');
    check(info.newCards === info.ids && info.iconsOk.every(Boolean), 'dekoracje 5: karty w menu + ikony (' + info.newCards + '/' + info.ids + ')');
    check(info.ready.every(Boolean), 'dekoracje 5: modele GLB wczytane w scenie');
    check(info.liveDefault && info.cut && info.renderOn && info.backLive && info.renderReady.every(Boolean), 'dekoracje 5: warianty live/render — domyślnie live, setRenderModels(true) wczytuje kwiatek-render i wazon-kwiaty-render');
  }

  // Dekoracje runda 3: obrazy w ramie (własne zdjęcie), zasłony, kot GLB, fotel gamingowy, włącznik światła w lampę
  {
    const info = await page.evaluate(async () => {
      const dec = await import('/js/decorations.js');
      const sc = await import('/js/scene.js');
      const ids = ['obraz', 'obraz-botanika', 'obraz-geometryczny', 'obraz-pejzaz', 'zaslony', 'kot', 'fotel-gamingowy', 'wanna', 'mozaika', 'kosmetyki'];
      document.getElementById('btn-decorations').click();
      await new Promise((r) => setTimeout(r, 500));
      const cards = [...document.querySelectorAll('#decorations-grid button')];
      const imgs = cards.map((b) => b.querySelector('img')).filter(Boolean);
      await Promise.all(imgs.map((im) => (im.complete ? null : new Promise((res) => { im.onload = res; im.onerror = res; }))));
      const foundCards = ids.filter((id) => cards.some((b) => { const im = b.querySelector('img'); return im && im.getAttribute('src') === 'icons/' + id + '.png'; }));
      const iconsOk = ids.every((id) => { const im = imgs.find((x) => x.getAttribute('src') === 'icons/' + id + '.png'); return !!im && im.complete && im.naturalWidth > 0; });
      const t0 = performance.now();
      while (sc.modelsLoading() && performance.now() - t0 < 8000) await new Promise((r) => setTimeout(r, 100));
      const ready = ['kot.glb', 'fotel-gamingowy.glb'].map((f) => sc.modelReady(f));
      const glb = {};
      for (const f of ['kot.glb', 'fotel-gamingowy.glb']) { const r = await fetch('/models/' + f); const buf = new Uint8Array(await r.arrayBuffer()); glb[f] = { status: r.status, magic: String.fromCharCode(buf[0] || 0, buf[1] || 0, buf[2] || 0, buf[3] || 0), bytes: buf.length }; }
      const cardZ = cards.find((b) => { const im = b.querySelector('img'); return im && im.getAttribute('src') === 'icons/zaslony.png'; });
      if (cardZ) cardZ.click();
      await new Promise((r) => setTimeout(r, 500));
      const st = await import('/js/store.js');
      const zel = st.selectedId ? st.getEl(st.selectedId) : null;
      const zg = zel ? sc.elementGroups.get(zel.id) : null;
      let zMeshes = 0; if (zg) zg.traverse((o) => { if (o.isMesh) zMeshes++; });
      const zProps = !!document.getElementById('p-curtain-color');
      return { foundCards, iconsOk, ready, glb, zel: zel ? { app: zel.appliance, w: zel.width, h: zel.height, color: zel.color } : null, zMeshes, zProps };
    });
    check(info.foundCards.length === 10, 'dekoracje 3/4: karty w menu (obrazy x4, zasłony, kot, fotel gamingowy, wanna, mozaika, kosmetyki): ' + info.foundCards.join(','));
    check(info.iconsOk, 'dekoracje 3: ikony nowych dekoracji wczytane');
    check(info.ready.every(Boolean), 'dekoracje 3: modele GLB kot.glb i fotel-gamingowy.glb wczytane');
    check(Object.values(info.glb).every((m) => m.status === 200 && m.magic === 'glTF' && m.bytes > 50000), 'dekoracje 3: pliki GLB (200 + glTF): ' + JSON.stringify(info.glb));
    check(info.zel && info.zel.app === 'curtains' && info.zMeshes >= 20 && info.zProps, 'dekoracje 3: zasłony w scenie (' + info.zMeshes + ' siatek) + wybór koloru w panelu');
    if (info.zProps) {
      await page.select('#p-curtain-color', 'navy');
      const zc = await page.evaluate(async () => { const st = await import('/js/store.js'); return st.getEl(st.selectedId) ? st.getEl(st.selectedId).color : null; });
      check(zc === 'navy', 'dekoracje 3: zmiana koloru zasłon w panelu (' + zc + ')');
    }
    const artSel = await page.evaluate(async () => {
      document.getElementById('btn-decorations').click();
      await new Promise((r) => setTimeout(r, 350));
      const cards = [...document.querySelectorAll('#decorations-grid button')];
      const card = cards.find((b) => { const im = b.querySelector('img'); return im && im.getAttribute('src') === 'icons/obraz-botanika.png'; });
      if (card) card.click();
      await new Promise((r) => setTimeout(r, 500));
      const st = await import('/js/store.js');
      const el = st.selectedId ? st.getEl(st.selectedId) : null;
      return { app: el && el.appliance, art: el && el.art, hasSelect: !!document.getElementById('p-art'), hasUpload: !!document.getElementById('btn-art-upload'), artVal: document.getElementById('p-art') ? document.getElementById('p-art').value : '' };
    });
    check(artSel.app === 'painting' && artSel.art === 'botanical' && artSel.hasSelect && artSel.hasUpload && artSel.artVal === 'botanical', 'obrazy: dekoracja w scenie + panel (wariant, ramka, passe-partout, „Zmień obraz…")');
    const photoPath = path.join(os.tmpdir(), 'stolarz-smoke-photo-' + process.pid + '.png');
    {
      const dataUrl = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 320; c.height = 200; const x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 320, 200); g.addColorStop(0, '#3366cc'); g.addColorStop(1, '#ee8844'); x.fillStyle = g; x.fillRect(0, 0, 320, 200); x.fillStyle = '#ffffff'; x.beginPath(); x.arc(160, 100, 50, 0, Math.PI * 2); x.fill(); return c.toDataURL('image/png'); });
      writeFileSync(photoPath, Buffer.from(dataUrl.split(',')[1], 'base64'));
    }
    const fileInput = await page.$('#p-art-file');
    if (fileInput) { await fileInput.uploadFile(photoPath); await new Promise((r) => setTimeout(r, 1000)); }
    const artUp = await page.evaluate(async () => {
      const st = await import('/js/store.js'); const sc = await import('/js/scene.js');
      const el = st.getEl(st.selectedId);
      const g = sc.elementGroups.get(el.id);
      let mapped = 0; if (g) g.traverse((o) => { if (o.isMesh && o.material && o.material.map) mapped++; });
      const ser = st.serializeProject(); const saved = ser.elements.find((e) => e.id === el.id);
      return { art: el.art, img: (el.image || '').slice(0, 23), len: (el.image || '').length, aspect: el.imageAspect, mapped, savedSame: !!saved && saved.image === el.image, clearBtn: !!document.getElementById('btn-art-clear') };
    });
    check(artUp.art === 'custom' && artUp.img === 'data:image/jpeg;base64,' && artUp.len > 500 && artUp.mapped >= 1 && artUp.savedSame && artUp.clearBtn, 'obrazy: własne zdjęcie → JPEG dataURL w projekcie (' + artUp.len + ' B, proporcje ' + artUp.aspect + ')');
    if (await page.$('#p-frame')) { await page.select('#p-frame', 'gold'); const fr = await page.evaluate(async () => { const st = await import('/js/store.js'); return st.getEl(st.selectedId).frame; }); check(fr === 'gold', 'obrazy: zmiana ramki (złota)'); }
    await page.evaluate(async () => {
      const st = await import('/js/store.js'); const sc = await import('/js/scene.js');
      st.resetProjectDefaults(); st.setState(st.emptyState('Nowy projekt')); st.setSelectedId(null); st.setMultiSelect([]); sc.setSelected(null); sc.buildScene(); sc.updateNightLights();
    });
    const lamp = await page.evaluate(async () => {
      const st = await import('/js/store.js'); const sc = await import('/js/scene.js'); const inter = await import('/js/interaction.js');
      st.resetProjectDefaults(); st.setState(st.emptyState('smoke')); st.setSelectedId(null); st.setMultiSelect([]);
      st.setWorkMode('presentation');
      st.state.elements.push({ id: 'lamp1', type: 'model', model: 'lampka.glb', name: 'Lampka', materialId: st.state.materials[0].id, width: 200, height: 450, depth: 200, transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } });
      sc.buildScene(); sc.updateNightLights();
      const cam = sc.camera;
      cam.position.set(0, 420, 1250); cam.lookAt(0, 240, 0); cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
      // OrbitControls w pętli renderu przejmuje kamerę — ustaw też cel, żeby nie odskakiwała od lampy.
      if (sc.controls && sc.controls.target) { sc.controls.target.set(0, 240, 0); sc.controls.update(); }
      const canvas = document.getElementById('canvas'); const rect = canvas.getBoundingClientRect();
      const findPoint = () => {
        for (let i = 0; i < 24; i++) for (let j = 0; j < 24; j++) {
          const sx = rect.left + rect.width * (0.3 + 0.4 * i / 23), sy = rect.top + rect.height * (0.2 + 0.55 * j / 23);
          const hit = inter.pick({ clientX: sx, clientY: sy, pointerType: 'mouse' });
          if (hit && hit.elId === 'lamp1') return { x: sx, y: sy };
        }
        return null;
      };
      let pt = findPoint();
      if (!pt) return { ok: false, reason: 'lamp not pickable' };
      const fire = (type, target, extra) => target.dispatchEvent(new PointerEvent(type, Object.assign({ bubbles: true, cancelable: true, clientX: pt.x, clientY: pt.y, button: 0, pointerId: 1, pointerType: 'mouse', isPrimary: true }, extra || {})));
      const state = () => {
        const g = sc.elementGroups.get('lamp1');
        const em = []; if (g) g.traverse((o) => { if (o.isMesh && o.userData.isLampMesh) em.push(o.material.emissiveIntensity); });
        let lights = 0; sc.scene.traverse((o) => { if (o.isLight && o.userData.lampElId === 'lamp1') lights++; });
        return { lightOn: st.getEl('lamp1').lightOn, em: em.length ? Math.max(...em) : -1, lights };
      };
      // Przełącznik lampy odkłada buildScene/updateNightLights przez withLightBusy (rAF + setTimeout),
      // więc po kliknięciu czekamy na wykonanie pracy.
      const click = async (want) => {
        const p = findPoint(); if (p) pt = p;
        fire('pointerdown', canvas); fire('pointerup', window);
        for (let i = 0; i < 120; i++) {
          await new Promise((r) => setTimeout(r, 50));
          const s = state();
          if (!want || want(s)) break;
        }
        // Po buildScene daj klatce wyrenderować nowe meshe (macierze do pickowania).
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      };
      await click((s) => s.lightOn === false && s.em === 0 && s.lights === 0);
      const a = state();
      st.setSun({ enabled: false, north: 0, hour: 12, day: 172 }); sc.updateNightLights();
      const aNight = state();
      await click((s) => s.lightOn === true && s.lights === 1);
      const b = state();
      st.setWorkMode('construction'); st.setSelectedId(null); st.setMultiSelect([]); sc.setSelected(null);
      await click((s) => st.selectedId === 'lamp1');
      const e1 = state(); const sel1 = st.selectedId === 'lamp1';
      await click((s) => s.lightOn === false);
      const e2 = state();
      st.setSun({ enabled: true, north: 0, hour: 12, day: 172 });
      st.setWorkMode('construction'); st.resetProjectDefaults(); st.setState(st.emptyState('Nowy projekt')); st.setSelectedId(null); st.setMultiSelect([]); sc.setSelected(null); sc.buildScene(); sc.updateNightLights();
      return { ok: true, a, aNight, b, e1, e2, sel1 };
    });
    check(lamp.ok && lamp.a.lightOn === false && lamp.a.em === 0 && lamp.a.lights === 0, 'lampy: klik w lampę (prezentacja) gasi światło i emissive klosza ' + JSON.stringify(lamp.a));
    check(lamp.ok && lamp.aNight.lights === 0, 'lampy: zgaszona lampa nie tworzy światła punktowego nocą');
    check(lamp.ok && lamp.b.lightOn === true && lamp.b.em > 0 && lamp.b.lights === 1, 'lampy: drugi klik zapala lampę (emissive + światło) ' + JSON.stringify(lamp.b));
    check(lamp.ok && lamp.sel1 && lamp.e1.lightOn === true && lamp.e1.em > 0, 'lampy: tryb edycji — pierwszy klik tylko zaznacza lampę ' + JSON.stringify(lamp.e1));
    check(lamp.ok && lamp.e2.lightOn === false, 'lampy: tryb edycji — klik w zaznaczoną lampę gasi światło ' + JSON.stringify(lamp.e2));
  }
  // Zasłony runda 4: klik w zasłonę rozsuwa ją na boki (płynna animacja), drugi klik zasuwa; stan w projekcie + przycisk w panelu
  {
    const cur = await page.evaluate(async () => {
      const st = await import('/js/store.js'); const sc = await import('/js/scene.js'); const inter = await import('/js/interaction.js');
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      st.resetProjectDefaults(); st.setState(st.emptyState('smoke-curtains')); st.setSelectedId(null); st.setMultiSelect([]);
      st.setRoom({ width: 3000, height: 2500, depth: 4000 });
      st.state.elements.push({ id: 'cur1', type: 'appliance', appliance: 'curtains', name: 'Zasłony', materialId: st.state.materials[0].id, width: 2000, height: 2400, depth: 160, color: 'linen', transform: { x: 0, y: 0, z: -300, rx: 0, ry: 0, rz: 0 } });
      st.setWorkMode('presentation');
      sc.buildScene();
      const cam = sc.camera;
      cam.position.set(0, 1200, 1500); cam.lookAt(0, 1200, -300); cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
      const canvas = document.getElementById('canvas'); const rect = canvas.getBoundingClientRect();
      const findPt = () => {
        for (let i = 0; i < 24; i++) for (let j = 0; j < 24; j++) {
          const sx = rect.left + rect.width * (0.3 + 0.4 * i / 23), sy = rect.top + rect.height * (0.2 + 0.55 * j / 23);
          const hit = inter.pick({ clientX: sx, clientY: sy, pointerType: 'mouse' });
          if (hit && hit.elId === 'cur1') return { x: sx, y: sy };
        }
        return null;
      };
      let pt = findPt();
      if (!pt) return { ok: false, reason: 'curtain not pickable' };
      const fire = (type, target, extra) => target.dispatchEvent(new PointerEvent(type, Object.assign({ bubbles: true, cancelable: true, clientX: pt.x, clientY: pt.y, button: 0, pointerId: 1, pointerType: 'mouse', isPrimary: true }, extra || {})));
      const snap = () => {
        const g = sc.elementGroups.get('cur1');
        const panels = []; let bands = 0;
        g.traverse((o) => {
          if (!o.isMesh || !o.geometry) return;
          if (o.geometry.type === 'TubeGeometry') { if (o.visible) bands++; return; }
          const pos = o.geometry.attributes.position;
          if (!pos || pos.count < 500) return;
          if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
          panels.push({ minX: o.geometry.boundingBox.min.x, maxX: o.geometry.boundingBox.max.x });
        });
        panels.sort((a, b) => a.minX - b.minX);
        return { open: !!st.getEl('cur1').curtainOpen, innerL: panels[0].maxX, innerR: panels[1].minX, width: panels[0].maxX - panels[0].minX, bands };
      };
      const a = snap();
      fire('pointerdown', canvas); fire('pointerup', window);
      const stateOpen = !!st.getEl('cur1').curtainOpen;
      await wait(4500);
      const b = snap();
      const saved = st.serializeProject().elements.find((e) => e.id === 'cur1');
      fire('pointerdown', canvas); fire('pointerup', window);
      const stateClosed = !!st.getEl('cur1').curtainOpen;
      await wait(4500);
      const c = snap();
      // edycja: pierwszy klik zaznacza, przycisk w panelu rozsuwa; Alt+klik na niezaznaczonej też przełącza
      st.setWorkMode('construction'); st.setSelectedId(null); st.setMultiSelect([]); sc.setSelected(null);
      pt = findPt() || pt;
      fire('pointerdown', canvas); fire('pointerup', window);
      const sel1 = st.selectedId === 'cur1'; const afterSel = snap();
      const btn = document.getElementById('btn-curtain-toggle');
      const btnLabel = btn ? btn.textContent : '';
      if (btn) btn.click();
      const btnOpen = !!st.getEl('cur1').curtainOpen;
      sc.setSelected(null); st.setSelectedId(null); st.setMultiSelect([]);
      pt = findPt() || pt;
      fire('pointerdown', canvas, { altKey: true }); fire('pointerup', window, { altKey: true });
      const altToggle = !!st.getEl('cur1').curtainOpen;
      st.setWorkMode('construction'); st.resetProjectDefaults(); st.setState(st.emptyState('Nowy projekt')); st.setSelectedId(null); st.setMultiSelect([]); sc.setSelected(null); sc.buildScene();
      return { ok: true, a, b, c, stateOpen, stateClosed, savedOpen: saved ? saved.curtainOpen : null, sel1, afterSel, btnLabel, btnOpen, altToggle };
    });
    check(cur.ok && cur.a.innerL > -5 && cur.a.innerR < 5 && cur.a.bands === 2, 'zasłony: stan wyjściowy — połówki spięte na środku, opaski widoczne ' + JSON.stringify(cur.a));
    check(cur.ok && cur.stateOpen === true && cur.savedOpen === true && cur.b.innerL < -500 && cur.b.innerR > 500, 'zasłony: klik w prezentacji rozsuwa na boki (środek wolny) ' + JSON.stringify(cur.b));
    check(cur.ok && cur.b.width < cur.a.width * 0.5 && cur.b.bands === 0, 'zasłony: rozsunięte — połówki zwężone/zbierane, opaski schowane ' + JSON.stringify({ w: [Math.round(cur.a.width), Math.round(cur.b.width)], bands: cur.b.bands }));
    check(cur.ok && cur.stateClosed === false && Math.abs(cur.c.innerL) < 6 && Math.abs(cur.c.innerR) < 6 && cur.c.bands === 2, 'zasłony: drugi klik zasuwa z powrotem ' + JSON.stringify(cur.c));
    check(cur.ok && cur.sel1 && cur.afterSel.open === false && cur.btnLabel.length > 0 && cur.btnOpen === true, 'zasłony: w edycji pierwszy klik zaznacza, przycisk „' + (cur.btnLabel || '') + '” rozsuwa');
    check(cur.ok && cur.altToggle === false, 'zasłony: Alt+klik na niezaznaczonej zasłonie rozsuwa/zasuwa');
  }
  // Zaprojektuj wnętrze (AI) — okno, menu, mock API bez sieci, wstawienie i undo (na pustym projekcie)
  {
    const errBeforeAi = errors.length;
    await page.evaluate(() => {
      try {
        localStorage.setItem('stolarz_pq_api_key', 'sk-smoke');
        localStorage.setItem('stolarz_pq_api_base', 'https://api.deepseek.com');
        localStorage.setItem('stolarz_pq_api_model', 'deepseek-flash');
      } catch (e) {}
      document.getElementById('btn-file').click();
      const g = document.querySelector('#file-menu .fm-group-btn[data-fm-group="ai"]');
      if (g) g.click();
    });
    await new Promise((r) => setTimeout(r, 150));
    const menuInfo = await page.evaluate(() => ({
      designer: !!(document.getElementById('btn-ai-designer') && document.getElementById('btn-ai-designer').getBoundingClientRect().height > 0),
      quote: !!(document.getElementById('btn-photo-quote') && document.getElementById('btn-photo-quote').getBoundingClientRect().height > 0)
    }));
    check(menuInfo.designer && menuInfo.quote, 'AI: menu AI ma „Zaprojektuj wnętrze” obok „Wyceny ze zdjęcia”');
    await page.evaluate(() => document.getElementById('btn-ai-designer').click());
    await page.waitForFunction(() => {
      const o = document.getElementById('overlay-ai-designer');
      return o && !o.classList.contains('hidden') && !!document.getElementById('ad-prompt');
    }, { timeout: 30000 });
    const openInfo = await page.evaluate(async () => {
      const st = await import('/js/store.js');
      return {
        overlay: !document.getElementById('overlay-ai-designer').classList.contains('hidden'),
        targets: document.querySelectorAll('#ad-target option').length,
        targetFirst: document.querySelector('#ad-target option') ? document.querySelector('#ad-target option').value : '',
        apiBase: document.getElementById('ad-api-base').value,
        apiModel: document.getElementById('ad-api-model').value,
        hasKey: document.getElementById('ad-api-key').value === 'sk-smoke',
        roomInfo: document.getElementById('ad-room-info').textContent,
        elements: st.state.elements.length
      };
    });
    check(openInfo.overlay && openInfo.targets > 2 && openInfo.targetFirst === 'current', 'AI: okno otwarte, wybór pokoju (' + openInfo.targets + ' opcji)');
    check(openInfo.apiBase === 'https://api.deepseek.com' && openInfo.apiModel === 'deepseek-flash' && openInfo.hasKey, 'AI: ustawienia BYOK wspólne z „Wycena ze zdjęcia”');
    check(/3000/.test(openInfo.roomInfo) && /4000/.test(openInfo.roomInfo), 'AI: informacja o pokoju (' + openInfo.roomInfo + ')');
    // Mock API (bez sieci): poprawny JSON z meblami, dekoracjami i jednym nieznanym typem
    await page.evaluate(() => {
      window.__aiOrigFetch = window.fetch;
      window.__aiFetchCalls = [];
      window.fetch = async (url, opts) => {
        window.__aiFetchCalls.push({ url: String(url), body: opts && opts.body ? JSON.parse(opts.body) : null });
        await new Promise((r) => setTimeout(r, 700));
        const bo = document.getElementById('busy-overlay');
        window.__aiBusy = { visible: !!bo && !bo.classList.contains('hidden') && bo.getBoundingClientRect().width > 0, text: bo ? bo.textContent : '' };
        const plan = {
          items: [
            { kind: 'rtv', x_mm: 1300, z_mm: -900, ry_deg: 90, width_mm: 1600, height_mm: 450, depth_mm: 400 },
            { dec: 'sofa-3', x_mm: -900, z_mm: -900, ry_deg: 0 },
            { dec: 'telewizor', x_mm: 1300, z_mm: -900, ry_deg: 90 },
            { dec: 'dywan', x_mm: 0, z_mm: -600, ry_deg: 0, width_mm: 2000 },
            { kind: 'jacuzzi', x_mm: 0, z_mm: 0 },
            { dec: 'fotel', x_mm: 200, z_mm: -300, ry_deg: 180 }
          ],
          notes: 'Smoke testowy salon.'
        };
        return { ok: true, status: 200, text: async () => JSON.stringify({ choices: [{ message: { content: JSON.stringify(plan) } }] }) };
      };
      const p = document.getElementById('ad-prompt');
      p.value = 'skandynawski salon z kanapą, fotelem i TV';
      p.dispatchEvent(new Event('input', { bubbles: true }));
      document.getElementById('ad-design').click();
    });
    await page.waitForFunction(() => {
      const s = document.getElementById('ad-status');
      return s && (s.classList.contains('pq-status-ok') || s.classList.contains('pq-status-error'));
    }, { timeout: 20000 });
    const result = await page.evaluate(async () => {
      const st = await import('/js/store.js');
      const status = document.getElementById('ad-status');
      const res = document.getElementById('ad-result');
      const groups = st.state.groups.map((g) => g.assembly && g.assembly.kind).filter(Boolean);
      const call = window.__aiFetchCalls[0] || null;
      return {
        statusOk: status.classList.contains('pq-status-ok'),
        statusText: status.textContent,
        resultText: res.textContent,
        calls: window.__aiFetchCalls.length,
        busySeen: window.__aiBusy || null,
        busyAfter: (() => { const bo = document.getElementById('busy-overlay'); return !bo || bo.classList.contains('hidden'); })(),
        apiUrl: call && call.url,
        promptInSystem: !!(call && call.body && call.body.messages && call.body.messages[0].content.includes('skandynawski salon')),
        model: call && call.body && call.body.model,
        elements: st.state.elements.length,
        groups,
        hasSofa: st.state.elements.some((e) => e.appliance === 'sofa3'),
        hasTv: st.state.elements.some((e) => e.model === 'telewizor.glb'),
        hasRtv: groups.indexOf('rtv') >= 0,
        hasFotel: st.state.elements.some((e) => e.appliance === 'armchair'),
        roomW: st.room.width
      };
    });
    check(result.statusOk && result.calls === 1, 'AI: design przez mock API bez sieci (' + result.statusText + ')');
    check(!!result.busySeen && result.busySeen.visible && /(Pisz|Writing|Projektuj|Design)/i.test(result.busySeen.text), 'busy: overlay postępu widoczny podczas zapytania AI (' + (result.busySeen ? result.busySeen.text.slice(0, 60) : 'brak') + ')');
    check(result.busyAfter === true, 'busy: overlay znika po zakończeniu operacji AI');
    check(result.apiUrl === 'https://api.deepseek.com/chat/completions' && result.model === 'deepseek-flash' && result.promptInSystem, 'AI: request do DeepSeek z promptem i kontekstem pokoju');
    check(result.hasRtv && result.hasSofa && result.hasTv && result.hasFotel && result.elements >= 6, 'AI: wstawione meble i dekoracje (rtv, kanapa, TV, fotel; ' + result.elements + ' elem.)');
    check(/Pominięto \(1\)/.test(result.resultText) || /Skipped \(1\)/.test(result.resultText) || /Pominięto: 1/.test(result.statusText) || /Skipped: 1/.test(result.statusText), 'AI: podsumowanie pokazuje pominięty nieznany typ');
    check(/Smoke testowy salon/.test(result.resultText), 'AI: podsumowanie pokazuje notatki projektanta');
    const undoInfo = await page.evaluate(async () => {
      const st = await import('/js/store.js');
      document.getElementById('btn-undo').click();
      return { elements: st.state.elements.length, groups: (st.state.groups || []).length };
    });
    await new Promise((r) => setTimeout(r, 300));
    check(undoInfo.elements === 0 && undoInfo.groups === 0, 'AI: jedno Cofnij usuwa całe umeblowanie (' + undoInfo.elements + ' elem.)');
    await page.evaluate(() => {
      window.fetch = window.__aiOrigFetch;
      const c = document.querySelector('#overlay-ai-designer .close');
      if (c) c.click();
    });
    const afterAi = await page.evaluate(() => !!document.getElementById('overlay-ai-designer') && document.getElementById('overlay-ai-designer').classList.contains('hidden'));
    check(afterAi, 'AI: okno zamknięte przed dalszymi testami');
    check(errors.length === errBeforeAi, 'AI: brak błędów strony' + (errors.length > errBeforeAi ? ': ' + errors.slice(errBeforeAi, errBeforeAi + 2).join(' | ') : ''));
  }


  // próbka Kuchnia
  await page.click('#btn-intro-sample');
  await new Promise((r) => setTimeout(r, 1800));

  const run = (cmd) => page.evaluate((c) => {
    const inp = document.getElementById('cmd-input');
    inp.value = c;
    inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    return document.getElementById('cmd-output').textContent;
  }, cmd);

  const ls0 = await run('ls');
  check(/elem/.test(ls0), 'komenda ls: ' + ls0);

  // ołówek: narysuj prostokąt na blacie w widoku z góry (próbka Kuchnia)
  await run('view top');
  await new Promise((r) => setTimeout(r, 300));
  const beforePencil = await run('ls');
  // punkt na największej poziomej płycie (blat w kuchni) — wyznaczony z kamery, nie sztywne piksele
  const pt = await page.evaluate(async () => {
    const st = await import('/js/store.js'); const sc = await import('/js/scene.js'); const THREE = await import('three');
    let best = null, area = 0;
    st.state.elements.forEach((e) => {
      if (e.type !== 'panel') return;
      const rx = Math.abs(e.transform.rx || 0);
      const flat = Math.abs(rx - Math.PI / 2) < 0.06;
      const a = (e.width || 0) * (e.height || 0);
      if (flat && a > area) { area = a; best = e; }
    });
    if (!best) return null;
    const v = new THREE.Vector3(best.transform.x, best.transform.y, best.transform.z).project(sc.camera);
    const cv = document.getElementById('canvas'); const r = cv.getBoundingClientRect();
    return { x: r.left + (v.x * 0.5 + 0.5) * r.width, y: r.top + (-v.y * 0.5 + 0.5) * r.height, name: best.name, w: best.width, h: best.height };
  });
  check(!!pt, 'ołówek: cel (blat) znaleziony' + (pt ? ' — ' + pt.name + ' ' + Math.round(pt.w) + '×' + Math.round(pt.h) : ''));
  await page.evaluate(() => document.getElementById('tool-pencil').click());
  if (pt) {
    await page.mouse.move(pt.x - 26, pt.y - 10);
    await page.mouse.down();
    await page.mouse.move(pt.x, pt.y, { steps: 4 });
    await page.mouse.move(pt.x + 26, pt.y + 10, { steps: 4 });
    await page.mouse.up();
  }
  await new Promise((r) => setTimeout(r, 500));
  const afterPencil = await run('ls');
  check(beforePencil !== afterPencil, 'ołówek: nowa płyta (' + beforePencil + ' -> ' + afterPencil + ')');

  // podstawowe komendy
  for (const cmd of ['view quad', 'view top', 'view persp', 'select panel 1', 'info', 'axis x', 'axis free', 'room 5000 2600 4000', 'sun 14 200', 'north 90']) {
    const out = await run(cmd);
    check(!!out && !/error/i.test(out), 'komenda: ' + cmd + ' -> ' + out.slice(0, 60));
  }

  // szablon + kreator
  await run('tpl szafka width=800');
  await run('select panel 1');
  const addShelf = await run('add shelf');
  check(/dodano/.test(addShelf), 'kreator: add shelf');
  const addDivider = await run('add divider');
  check(/dodano/.test(addDivider), 'kreator: add divider');

  // Asystent AI: pływające okienko czatu — otwarcie z menu, drag za nagłówek, minimalizacja, zamknięcie
  await page.evaluate(() => document.getElementById('btn-file').click());
  await new Promise((r) => setTimeout(r, 120));
  await page.evaluate(() => document.getElementById('btn-ai-toggle').click());
  await new Promise((r) => setTimeout(r, 250));
  const aiBefore = await page.evaluate(() => {
    const p = document.getElementById('overlay-ai');
    const r = p.getBoundingClientRect();
    const h = document.getElementById('ai-head');
    const hr = h.getBoundingClientRect();
    return {
      hidden: p.classList.contains('hidden'), overlay: p.classList.contains('overlay'),
      position: getComputedStyle(p).position, left: r.left, top: r.top,
      headX: hr.left + hr.width / 2, headY: hr.top + hr.height / 2,
      input: !!document.getElementById('ai-input'), send: !!document.getElementById('ai-send'), msgs: !!document.getElementById('ai-messages')
    };
  });
  check(!aiBefore.hidden && aiBefore.overlay === false && aiBefore.position === 'fixed' && aiBefore.input && aiBefore.send && aiBefore.msgs, 'AI: pływające okno czatu otwarte z menu');
  const aiModel = await page.evaluate(() => {
    const s = document.getElementById('ai-model');
    if (!s) return null;
    const o17 = Array.from(s.options).find((o) => o.value === 'qwen3-1.7b');
    const o06 = Array.from(s.options).find((o) => o.value === 'qwen3-0.6b');
    return { n: s.options.length, val: s.value, has17: !!o17, has06: !!o06, dis17: !!(o17 && o17.disabled), label17: o17 ? o17.textContent : '' };
  });
  check(!!aiModel && aiModel.n === 2 && aiModel.has06 && aiModel.has17 && (aiModel.val === 'qwen3-0.6b' || aiModel.val === 'qwen3-1.7b'), 'AI: wybór modelu (Qwen3 0.6B / 1.7B)');
  const aiDebugToggle = await page.evaluate(() => {
    const b = document.getElementById('ai-debug-toggle');
    const p = document.getElementById('overlay-ai');
    if (!b) return null;
    b.click();
    const on = p.classList.contains('show-debug');
    b.click();
    const off = p.classList.contains('show-debug');
    return { on, off, pressed: b.getAttribute('aria-pressed') };
  });
  check(!!aiDebugToggle && aiDebugToggle.on && !aiDebugToggle.off && aiDebugToggle.pressed === 'false', 'AI: podgląd debug włącz/wyłącz');
  await page.mouse.move(aiBefore.headX, aiBefore.headY);
  await page.mouse.down();
  await page.mouse.move(aiBefore.headX - 80, aiBefore.headY - 50, { steps: 5 });
  await page.mouse.up();
  await new Promise((r) => setTimeout(r, 100));
  const aiAfter = await page.evaluate(() => {
    const p = document.getElementById('overlay-ai');
    const r = p.getBoundingClientRect();
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem('stolarz_ai_pos') || 'null'); } catch (e) {}
    return { left: r.left, top: r.top, saved };
  });
  check(Math.abs((aiBefore.left - aiAfter.left) - 80) < 25 && Math.abs((aiBefore.top - aiAfter.top) - 50) < 25, 'AI: okno można przesunąć za nagłówek');
  check(!!aiAfter.saved && isFinite(aiAfter.saved.left) && isFinite(aiAfter.saved.top), 'AI: pozycja okna zapisana w localStorage');
  await page.evaluate(() => document.getElementById('ai-min').click());
  await new Promise((r) => setTimeout(r, 80));
  const minState = await page.evaluate(() => {
    const p = document.getElementById('overlay-ai');
    return { min: p.classList.contains('minimized'), body: getComputedStyle(p.querySelector('.ai-body')).display };
  });
  check(minState.min && minState.body === 'none', 'AI: minimalizacja chowa treść okna');
  await page.evaluate(() => document.getElementById('ai-min').click());
  await page.evaluate(() => document.getElementById('ai-close').click());
  await new Promise((r) => setTimeout(r, 80));
  const aiHidden = await page.evaluate(() => document.getElementById('overlay-ai').classList.contains('hidden'));
  check(aiHidden, 'AI: zamknięcie okna (X)');

  // Przykłady pomieszczeń: szafy z kreatora mebla (mebel-generyczny) — wczytanie, elementy, struktura, DRC
  async function loadRoomCard(namePart) {
    await page.evaluate(() => { const b = document.getElementById('btn-room-presets'); if (b) b.click(); });
    await new Promise((r) => setTimeout(r, 250));
    const found = await page.evaluate((nm) => {
      const cards = [...document.querySelectorAll('#rooms-grid .room-card')];
      const c = cards.find((x) => ((x.querySelector('b')?.textContent || x.textContent || '').includes(nm)));
      if (!c) return false;
      c.click();
      return true;
    }, namePart);
    await new Promise((r) => setTimeout(r, 1800));
    return found;
  }
  async function roomInfo() {
    return page.evaluate(async () => {
      const st = await import('/js/store.js');
      const drc = await import('/js/drc.js');
      const issues = drc.runDRC() || [];
      const cabs = st.state.groups.filter((g) => g.assembly && g.assembly.kind === 'mebel-generyczny');
      const cabsInfo = cabs.map((g) => {
        const els = st.state.elements.filter((e) => e.groupId === g.id);
        return {
          type: g.assembly.params.type,
          w: g.assembly.params.width,
          sections: (g.assembly.params.sections || []).length,
          shelves: els.filter((e) => e.type === 'panel' && /półk|shelf/i.test(e.name || '')).length,
          rails: els.filter((e) => (e.type === 'appliance' && e.appliance === 'hanger-rail') || (e.type === 'panel' && /drążek|hanging rail/i.test(e.name || ''))).length,
          drawers: els.filter((e) => e.type === 'drawer').length,
          baskets: els.filter((e) => e.type === 'appliance' && e.appliance === 'cargo-basket').length,
          doors: els.filter((e) => e.type === 'door').length,
          openDoors: els.filter((e) => e.type === 'door' && (e.open || 0) > 0.5).length
        };
      });
      return {
        elements: st.state.elements.length,
        cabs: cabsInfo,
        drcErrors: issues.filter((i) => i.kind === 'error').length,
        drcShelfWarn: issues.filter((i) => /Nad szufladami brak półki|No shelf above drawers/i.test(i.text || '')).length,
        shelfTops: st.state.elements.filter((e) => e.type === 'panel' && /Blat nad szufladami|Top over drawers/i.test(e.name || '')).length,
        drcErr: issues.filter((i) => i.kind === 'error').slice(0, 3).map((i) => i.text),
        drcSwing: issues.filter((i) => /Skrzydło drzwi|Drzwi otwierają/i.test(i.text || '')).length,
        drcNoAccess: issues.filter((i) => /Brak dojścia od drzwi|No access from the door/i.test(i.text || '')).length
      };
    });
  }
  const roomChecks = [
    ['Kuchnia', (r) => r.elements > 100, 'Kuchnia'],
    ['Łazienka', (r) => r.elements > 60, 'Łazienka'],
    ['Sypialnia', (r) => r.cabs.some((c) => c.type === 'przesuwna' && c.sections >= 2 && c.shelves >= 4 && c.rails >= 1 && c.drawers >= 2 && c.baskets >= 1 && c.openDoors >= 1), 'Sypialnia: szafa z sekcjami'],
    ['Pokój nastolatka', (r) => r.cabs.some((c) => c.type === 'przesuwna' && c.sections >= 2 && c.doors === 2 && c.shelves >= 5 && c.rails >= 2 && c.drawers >= 2 && c.baskets >= 2), 'Pokój nastolatka: szafa przesuwna z kreatora (2 piony / 2 skrzydła)'],
    ['Przedpokój', (r) => r.cabs.some((c) => c.type === 'przesuwna' && c.sections >= 3 && c.shelves >= 4 && c.rails >= 2 && c.drawers >= 2 && c.baskets >= 2) && r.cabs.some((c) => c.baskets >= 1 && c.shelves >= 1), 'Przedpokój: szafa + szafka z koszem'],
    ['Poddasze', (r) => r.cabs.some((c) => c.type === 'przesuwna' && c.sections >= 2 && c.rails >= 2 && c.drawers >= 3 && c.shelves >= 4), 'Poddasze: szafa z podwójnym drążkiem'],
    ['szafa pod skos', (r) => r.elements > 30, 'Poddasze — szafa pod skos'],
    ['Mieszkanie w bloku', (r) => r.cabs.some((c) => c.type === 'przesuwna' && c.sections >= 2 && c.shelves >= 4 && c.rails >= 1 && c.drawers >= 2 && c.baskets >= 1) && r.cabs.some((c) => c.type === 'skrzydlowa' && c.rails >= 1 && c.drawers >= 1), 'Mieszkanie w bloku: szafy z kreatora'],
    ['Salon boho', (r) => r.elements > 120, 'Salon boho'],
    ['Sypialnia hotelowa', (r) => r.cabs.some((c) => c.type === 'przesuwna' && c.sections === 3 && c.doors === 3 && c.shelves >= 6 && c.rails >= 2 && c.drawers >= 2 && c.baskets >= 2) && r.elements > 100, 'Sypialnia hotelowa: szafa 3 skrzydła z lustrem'],
    ['Kuchnia z wyspą', (r) => r.elements > 250, 'Kuchnia z wyspą'],
    ['Pokój niemowlaka', (r) => r.elements > 60, 'Pokój niemowlaka'],
    ['Pokój 5-latka', (r) => r.elements > 60, 'Pokój 5-latka'],
    ['Łazienka z wanną', (r) => r.elements > 60, 'Łazienka z wanną']
  ];
  const roomInfos = {};
  for (const [namePart, pred, label] of roomChecks) {
    const okCard = await loadRoomCard(namePart);
    const info = okCard ? await roomInfo() : null;
    if (info) roomInfos[namePart] = info;
    check(okCard && info && pred(info), label + ' (' + (info ? info.elements + ' elem., ' + info.cabs.length + ' z kreatora' : 'brak karty') + ')');
    if (info) check(info.drcErrors === 0, label + ': DRC 0 błędów' + (info.drcErrors ? ': ' + info.drcErr.join(' | ') : ''));
  }
  check(roomInfos['Łazienka'] && roomInfos['Łazienka'].drcSwing === 0, 'Łazienka: szafka wisząca — drzwi otwierają się do wnętrza (DRC doorSwing 0)');
  check(Object.values(roomInfos).every((r) => r.drcShelfWarn === 0), 'Przykłady: nad szufladami wszędzie blat/półka (DRC 0d — 0 ostrzeżeń)');
  check(roomInfos['szafa pod skos'] && roomInfos['szafa pod skos'].shelfTops >= 1, 'Poddasze — szafa pod skos: blat nad szufladami w szafie (' + (roomInfos['szafa pod skos'] ? roomInfos['szafa pod skos'].shelfTops : 0) + ' panel)');
  check(roomInfos['Kuchnia z wyspą'] && roomInfos['Kuchnia z wyspą'].drcSwing === 0, 'Kuchnia z wyspą: drzwi słupka i szafek górnych bez blokad (DRC doorSwing 0)');
  check(Object.values(roomInfos).every((r) => r.drcNoAccess === 0), 'Przykłady: każdy duży mebel dostępny od drzwi (DRC noAccess — 0 ostrzeżeń' + (Object.values(roomInfos).some((r) => r.drcNoAccess) ? ': ' + Object.entries(roomInfos).filter(([, r]) => r.drcNoAccess).map(([n, r]) => n + '=' + r.drcNoAccess).join(', ') : '') + ')');
  const newThumbs = await page.evaluate(async () => {
    const out = [];
    for (const s of ['salon-boho', 'sypialnia-hotelowa', 'kuchnia-z-wyspa', 'niemowlak', 'pieciolatek', 'lazienka-z-wanna']) {
      const im = document.querySelector('#rooms-grid img[src="icons/rooms/' + s + '.png"]');
      const r = await fetch('/icons/rooms/' + s + '.png', { method: 'HEAD' });
      out.push(!!im && r.ok);
    }
    return out;
  });
  check(newThumbs.every(Boolean), 'Przykłady: karty i ikony nowych pokoi — Salon boho, Sypialnia hotelowa, Kuchnia z wyspą, Pokój niemowlaka, Pokój 5-latka, Łazienka z wanną (' + newThumbs.join(',') + ')');

  // S100: okna w rzucie 2D — zaznaczenie, panel pól, pozycja w mm, rozmiar, drag z clamp, undo
  {
    check(await loadRoomCard('Kuchnia'), 'S100: wczytano probke Kuchnia do testu rzutu');
    await page.evaluate(() => { const b = document.querySelector('.mode-btn[data-mode="plan"]'); if (b) b.click(); });
    await new Promise((r) => setTimeout(r, 700));
    const s100geom = () => page.evaluate(async () => {
      const st = await import('/js/store.js');
      const rend = await import('/js/plan-render.js');
      const plan = await import('/js/plan.js');
      const sc = await import('/js/scene.js');
      const cv = document.getElementById('plan-full-canvas');
      const rect = cv.getBoundingClientRect();
      const m = rend.computePlanModel();
      const ext = rend.planWorldExtents(m);
      const margin = rend.PLAN_MARGIN;
      const minX = ext.minX - margin, maxX = ext.maxX + margin, minZ = ext.minZ - margin, maxZ = ext.maxZ + margin;
      const pad = 24;
      const s = Math.min((cv.width - 2 * pad) / (maxX - minX), (cv.height - 2 * pad) / (maxZ - minZ));
      const cxW = (minX + maxX) / 2, czW = (minZ + maxZ) / 2;
      const o = st.openings.find((x) => x.type === 'window');
      const mo = m.openings.find((x) => x.id === o.id) || m.openings.find((x) => x.type === 'window');
      const sx = cv.width / 2 + (mo.cx - cxW) * s, sy = cv.height / 2 + (mo.cz - czW) * s;
      const piv = sc.openingPivots.get(o.id);
      const wg = piv && piv.pivot ? piv.pivot.parent : null;
      const meshes = sc.openingMeshes.filter((mesh) => mesh.userData && mesh.userData.openingId === o.id);
      return {
        id: o.id, w: o.w, h: o.h, sill: o.sill, winType: o.winType,
        center: (o.pos || 0.5) * st.room.width, roomW: st.room.width, roomD: st.room.depth,
        modelLen: mo ? mo.len : null, modelH: mo ? mo.h : null, modelSill: mo ? mo.sill : null,
        glassW: Math.max(0, ...meshes.map((mesh) => (mesh.geometry && mesh.geometry.parameters && mesh.geometry.parameters.width) || 0)),
        pivotX: wg && wg.position ? wg.position.x : null,
        click: { x: rect.left + sx, y: rect.top + sy },
        cv: { w: cv.width, h: cv.height, left: rect.left, top: rect.top },
        view: { s, cxW, czW },
        panelVisible: !document.getElementById('plan-opening-panel').classList.contains('hidden'),
        fieldW: (document.getElementById('opening-w') || {}).value,
        fieldPos: (document.getElementById('opening-pos-mm') || {}).value,
        msg: (document.getElementById('opening-msg') || {}).textContent || '',
        svg: plan.exportSVGString()
      };
    });
    const s0 = await s100geom();
    await page.mouse.click(s0.click.x, s0.click.y);
    await new Promise((r) => setTimeout(r, 250));
    const s1 = await s100geom();
    check(s1.panelVisible && s1.fieldW === '1200' && s1.fieldPos === String(Math.round(s0.center)), 'S100: klik okna w rzucie -> zaznaczenie i panel (w ' + s1.fieldW + ', środek ' + s1.fieldPos + ' mm)');
    await page.evaluate(() => { const el = document.getElementById('opening-pos-mm'); el.value = '1560'; el.dispatchEvent(new Event('change', { bubbles: true })); });
    await new Promise((r) => setTimeout(r, 300));
    const s2 = await s100geom();
    check(Math.abs(s2.center - 1560) < 1.5 && Math.abs((s2.pivotX - s1.pivotX) - (1560 - s1.center)) < 1.5, 'S100: pozycja z mm przestawia okno w store i 3D (środek ' + Math.round(s2.center) + ' mm)');
    await page.evaluate(() => { const el = document.getElementById('opening-w'); el.value = '1400'; el.dispatchEvent(new Event('change', { bubbles: true })); });
    await new Promise((r) => setTimeout(r, 300));
    const s3 = await s100geom();
    check(s3.w === 1400 && s3.modelLen === 1400 && s3.glassW > s2.glassW + 50 && s3.svg.includes('1400×1200'), 'S100: szerokość 1400 — otwór, szyba 3D i etykieta SVG się zmieniają');
    await page.evaluate(() => { const el = document.getElementById('opening-h'); el.value = '1000'; el.dispatchEvent(new Event('change', { bubbles: true })); });
    await new Promise((r) => setTimeout(r, 250));
    await page.evaluate(() => { const el = document.getElementById('opening-sill'); el.value = '1100'; el.dispatchEvent(new Event('change', { bubbles: true })); });
    await new Promise((r) => setTimeout(r, 300));
    const s4 = await s100geom();
    check(s4.modelH === 1000 && s4.modelSill === 1100, 'S100: wysokość 1000 i parapet 1100 w modelu');
    await page.evaluate(() => { const el = document.getElementById('opening-w'); el.value = '5000'; el.dispatchEvent(new Event('change', { bubbles: true })); });
    await new Promise((r) => setTimeout(r, 250));
    const bad = await s100geom();
    check(bad.w === 1400 && bad.msg.length > 0, 'S100: walidacja szerokości > ściana odrzucona (' + bad.msg + ')');
    await page.evaluate(() => { const el = document.getElementById('opening-h'); el.value = '2000'; el.dispatchEvent(new Event('change', { bubbles: true })); });
    await new Promise((r) => setTimeout(r, 250));
    const bad2 = await s100geom();
    check((bad2.h || 1000) === 1000 && bad2.msg.length > 0, 'S100: walidacja wysokości > ściana − parapet odrzucona');
    const s5a = await s100geom();
    await page.mouse.move(s5a.click.x, s5a.click.y);
    await page.mouse.down();
    await page.mouse.move(s5a.click.x + 80, s5a.click.y, { steps: 6 });
    await page.mouse.up();
    await new Promise((r) => setTimeout(r, 350));
    const s5 = await s100geom();
    check(Math.abs(s5.center - s5a.center) > 40 && Math.abs(s5.center / 10 - Math.round(s5.center / 10)) < 0.02 && s5.panelVisible, 'S100: drag okna w rzucie ze snapem 10 mm (' + Math.round(s5a.center) + ' → ' + Math.round(s5.center) + ' mm)');
    const maxC = s5.roomW - s5.modelLen / 2;
    const pxX = s5.cv.left + s5.cv.w / 2 + ((s5.roomW / 2 + 500) - s5.view.cxW) * s5.view.s;
    const pxY = s5.cv.top + s5.cv.h / 2 + ((-s5.roomD / 2) - s5.view.czW) * s5.view.s;
    await page.mouse.move(s5.click.x, s5.click.y);
    await page.mouse.down();
    await page.mouse.move(pxX, pxY, { steps: 8 });
    await page.mouse.up();
    await new Promise((r) => setTimeout(r, 350));
    const s6 = await s100geom();
    check(Math.abs(s6.center - maxC) <= 1, 'S100: drag za koniec ściany przycięty do krawędzi (' + Math.round(s6.center) + ' ≤ ' + Math.round(maxC) + ' mm)');
    await page.keyboard.down('Control');
    await page.keyboard.press('z');
    await page.keyboard.up('Control');
    await new Promise((r) => setTimeout(r, 400));
    const s7 = await s100geom();
    check(Math.abs(s7.center - s5.center) <= 1.5 && s7.center < maxC - 50, 'S100: undo przywraca pozycję okna (' + Math.round(s6.center) + ' → ' + Math.round(s7.center) + ' mm)');
    const listHas = await page.evaluate(() => { const r = [...document.querySelectorAll('#room-openings .opening-row')].find((x) => x.querySelector('.opening-wintype')); return !!r && !!r.querySelector('.opening-posmm') && !!r.querySelector('.opening-w') && !!r.querySelector('.opening-h') && !!r.querySelector('.opening-sill'); });
    check(listHas, 'S100: lista otworów ma pola pozycji mm i rozmiaru (szer./wys./parapet)');
  }

  const mimeCheck = await page.evaluate(async () => {
    const mjs = await fetch('/vendor/transformers/ort-wasm-simd-threaded.jsep.mjs', { method: 'HEAD' });
    const wasm = await fetch('/vendor/transformers/ort-wasm-simd-threaded.jsep.wasm', { method: 'HEAD' });
    return { mjs: mjs.headers.get('content-type') || '', wasm: wasm.headers.get('content-type') || '' };
  });
  check(/javascript/.test(mimeCheck.mjs) && mimeCheck.wasm === 'application/wasm', 'MIME .mjs/.wasm: ' + mimeCheck.mjs + ' | ' + mimeCheck.wasm);

  // S272: VR/AR to tryby w pasku trybow (segmenty .mode-xr-btn), bez pozycji w menu Pomoc.
  const xrModes = await page.evaluate(async () => {
    const btns = [...document.querySelectorAll('.mode-xr-btn')];
    const vr = btns.find((b) => b.dataset.xr === 'vr');
    const ar = btns.find((b) => b.dataset.xr === 'ar');
    const help = document.querySelector('#file-menu [data-fm-view="help"]');
    const menuIds = ['btn-vr', 'btn-ar', 'btn-ar-assembly'].filter((id) => !!document.getElementById(id));
    const arMod = await import('/js/ar.js');
    return {
      hasVr: !!vr, hasAr: !!ar, count: btns.length, menuIds,
      helpHasXr: !!(help && /btn-(vr|ar|ar-assembly)/.test(help.innerHTML)),
      active: arMod.isActive()
    };
  });
  check(xrModes.hasVr && xrModes.hasAr && xrModes.count === 4 && xrModes.menuIds.length === 0 && !xrModes.helpHasXr && xrModes.active === false, 'S272: VR/AR tylko jako segmenty paska trybow (.mode-xr-btn), bez pozycji w menu Pomoc (' + JSON.stringify(xrModes) + ')');
  if (shotPath) await page.screenshot({ path: shotPath });

  try { await page.close(); } catch (e) {} // zwolnij pamięć/GPU głównej karty przed testami deep link

  // Deep link demo: ?demo=kuchnia&mode=prezentacja
  {
    const dp = await browser.newPage();
    dp.setDefaultNavigationTimeout(150000);
    await dp.setViewport({ width: 1500, height: 900 });
    const derr = [];
    dp.on('pageerror', (e) => derr.push(e.message));
    await dp.goto('http://127.0.0.1:' + port + '/?demo=kuchnia&mode=prezentacja', { waitUntil: 'domcontentloaded', timeout: 150000 });
    await dp.waitForFunction(async () => {
      try { const st = await import('/js/store.js'); return !!(st.state && st.state.elements && st.state.elements.length > 20 && st.workMode === 'presentation'); } catch (e) { return false; }
    }, { timeout: 120000 });
    await new Promise((r) => setTimeout(r, 900));
    const ds = await dp.evaluate(async () => {
      const st = await import('/js/store.js');
      return {
        mode: st.workMode,
        cinema: document.body.classList.contains('cinema'),
        els: st.state.elements.length,
        introHidden: document.getElementById('overlay-intro').classList.contains('hidden'),
        openOverlays: document.querySelectorAll('.overlay:not(.hidden)').length,
        roomW: st.room.width
      };
    });
    check(ds.mode === 'presentation' && ds.cinema, 'demo link: tryb prezentacja + widok kinowy');
    check(ds.els > 20 && ds.roomW === 4000, 'demo link: wczytany przykład Kuchnia (' + ds.els + ' elementow)');
    check(ds.introHidden && ds.openOverlays === 0, 'demo link: dialogi ukryte');
    check(derr.length === 0, 'demo link: brak bledow strony' + (derr.length ? ': ' + derr[0] : ''));
    const q = await dp.evaluate(async () => {
      const sc = await import('/js/scene.js');
      const pick = (s) => ({ profile: s.profile, tier: s.tier, dpr: s.dpr, msaa: s.msaa, ssao: s.ssao, shadowSize: s.shadowSize, fxaa: s.fxaa });
      const res = { init: pick(sc.getRenderStats()), menu: document.querySelectorAll('#render-menu button[data-quality]').length };
      sc.setQualityProfile('high');
      res.high = pick(sc.getRenderStats());
      sc.setQualityProfile('low');
      res.low = pick(sc.getRenderStats());
      sc.setQualityProfile('auto');
      res.auto0 = pick(sc.getRenderStats());
      for (let i = 0; i < 3; i++) sc.debugQualitySample(20);
      res.down1 = pick(sc.getRenderStats());
      for (let i = 0; i < 22; i++) sc.debugQualitySample(18);
      res.downMin = pick(sc.getRenderStats());
      for (let i = 0; i < 24; i++) sc.debugQualitySample(60);
      res.up0 = pick(sc.getRenderStats());
      // Scena ma być statyczna: zatrzymaj chodzącego kota (jego ruch co klatkę odświeża cienie).
      const stShadow = await import('/js/store.js');
      let stoppedCat = false;
      stShadow.state.elements.forEach((e) => { if (e.catWalk) { e.catWalk = false; stoppedCat = true; } });
      if (stoppedCat) {
        sc.buildScene();
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      }
      sc.updateSun();
      res.shadowDirty = sc.renderer.shadowMap.needsUpdate === true;
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      res.shadowClean = sc.renderer.shadowMap.needsUpdate === false;
      const c0 = sc.getRenderStats().shadowUpdates;
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      res.shadowIdle = sc.getRenderStats().shadowUpdates === c0;
      sc.setQualityProfile('high');
      res.saved = localStorage.getItem('stolarz_quality');
      return res;
    });
    check(q.menu === 3, 'jakość: menu ma Auto / Wysoka / Niska (3 opcje)');
    check(q.init.profile === 'auto' && q.init.dpr === 1.5 && q.init.msaa === 4 && q.init.ssao === true && q.init.shadowSize === 2048 && q.init.fxaa === false,
      'jakość (Auto/prezentacja): MSAA 4x, DPR 1.5, SSAO, cienie 2048, bez FXAA (' + JSON.stringify(q.init) + ')');
    check(q.high.dpr === 1.5 && q.high.msaa === 4 && q.high.ssao === true && q.high.shadowSize === 2048 && q.high.fxaa === false, 'jakość Wysoka: ' + JSON.stringify(q.high));
    check(q.low.dpr === 1 && q.low.msaa === 2 && q.low.ssao === false && q.low.shadowSize === 1024 && q.low.fxaa === true, 'jakość Niska: ' + JSON.stringify(q.low));
    check(q.down1.tier === 1 && q.down1.dpr === 1 && q.down1.ssao === true && q.down1.shadowSize === 2048, 'jakość Auto: niski FPS obniża DPR do 1.0 (' + JSON.stringify(q.down1) + ')');
    check(q.downMin.tier === 5 && q.downMin.dpr === 0.75 && q.downMin.ssao === false && q.downMin.shadowSize === 1024, 'jakość Auto: niski FPS wyłącza SSAO i zmniejsza cienie do 1024 (' + JSON.stringify(q.downMin) + ')');
    check(q.up0.tier === 0 && q.up0.dpr === 1.5 && q.up0.ssao === true && q.up0.shadowSize === 2048, 'jakość Auto: wysoki FPS przywraca jakość (' + JSON.stringify(q.up0) + ')');
    check(q.saved === 'high', 'jakość: profil zapisany w localStorage stolarz_quality (' + q.saved + ')');
    check(q.shadowDirty && q.shadowClean && q.shadowIdle, 'cienie: autoUpdate=false, updateSun ustawia needsUpdate i render je czyści; bez zmian brak przeliczeń (' + JSON.stringify({ d: q.shadowDirty, c: q.shadowClean, i: q.shadowIdle }) + ')');
    await dp.setViewport({ width: 1280, height: 720 });
    await new Promise((r) => setTimeout(r, 500));
    const rz = await dp.evaluate(async () => {
      const sc = await import('/js/scene.js');
      const st = sc.getRenderStats();
      const wrap = document.getElementById('viewport-wrap');
      return { st, wrapW: wrap.clientWidth, wrapH: wrap.clientHeight, canvasW: sc.renderer.domElement.width, canvasH: sc.renderer.domElement.height };
    });
    check(rz.st.msaa === 4 && rz.st.dpr === 1.5 && rz.canvasW === Math.floor(rz.wrapW * rz.st.dpr) && rz.canvasH === Math.floor(rz.wrapH * rz.st.dpr) && rz.st.targetWidth === rz.canvasW && rz.st.targetHeight === rz.canvasH,
      'jakość: po resize kanwa i target composera mają nowe wymiary i MSAA 4x (' + JSON.stringify({ w: rz.wrapW, cw: rz.canvasW, msaa: rz.st.msaa }) + ')');
    await dp.close();
  }

  // Deep link demo: nowe przyklady (?demo=salon-boho, ?demo=kuchnia-z-wyspa)
  {
    const dp = await browser.newPage();
    dp.setDefaultNavigationTimeout(150000);
    await dp.setViewport({ width: 1500, height: 900 });
    const derr = [];
    dp.on('pageerror', (e) => derr.push(e.message));
    await dp.goto('http://127.0.0.1:' + port + '/?demo=salon-boho&mode=prezentacja', { waitUntil: 'domcontentloaded', timeout: 150000 });
    await dp.waitForFunction(async () => {
      try { const st = await import('/js/store.js'); return !!(st.state && st.state.elements && st.state.elements.length > 120 && st.room.width === 4800); } catch (e) { return false; }
    }, { timeout: 120000 });
    await new Promise((r) => setTimeout(r, 700));
    const ds = await dp.evaluate(async () => {
      const st = await import('/js/store.js');
      return {
        mode: st.workMode,
        els: st.state.elements.length,
        roomW: st.room.width,
        roomD: st.room.depth,
        openOverlays: document.querySelectorAll('.overlay:not(.hidden)').length
      };
    });
    check(ds.mode === 'presentation' && ds.els > 120 && ds.roomW === 4800 && ds.roomD === 4200, 'demo link: nowy przyklad Salon boho (' + ds.els + ' elementow)');
    check(ds.openOverlays === 0 && derr.length === 0, 'demo link Salon boho: dialogi ukryte, brak bledow strony' + (derr.length ? ': ' + derr[0] : ''));
    await dp.close();
  }

  // Link ?share=kuchnia: offline HDRI + galeria zdjęć (pipeline offline)
  {
    const dp = await browser.newPage();
    dp.setDefaultNavigationTimeout(150000);
    await dp.setViewport({ width: 1500, height: 900 });
    const derr = [];
    const dmiss = [];
    dp.on('console', (m) => { if (m.type() === 'error') derr.push('CONSOLE: ' + m.text()); });
    dp.on('pageerror', (e) => derr.push(e.message));
    dp.on('response', (r) => { if (r.status() >= 400) dmiss.push(r.status() + ' ' + r.url()); });
    await dp.goto('http://127.0.0.1:' + port + '/?share=kuchnia', { waitUntil: 'domcontentloaded', timeout: 150000 });
    await dp.waitForFunction(async () => {
      try {
        const st = await import('/js/store.js');
        return !!(st.state && st.state.elements && st.state.elements.length > 20 && st.workMode === 'presentation' && window.__shareEnv === true);
      } catch (e) { return false; }
    }, { timeout: 120000 });
    await new Promise((r) => setTimeout(r, 800));
    const ds = await dp.evaluate(async () => {
      const st = await import('/js/store.js');
      const sc = await import('/js/scene.js');
      const badge = document.getElementById('share-badge');
      const btn = document.getElementById('btn-share-photos');
      const envSet = !!(sc.scene && sc.scene.environment);
      const hasShareEnv = !!(sc.hasShareEnvironment && sc.hasShareEnvironment());
      const envIntensity = sc.scene ? sc.scene.environmentIntensity : null;
      const badgeVisible = !!badge && getComputedStyle(badge).display !== 'none' && getComputedStyle(badge).visibility !== 'hidden' && badge.getBoundingClientRect().width > 0;
      if (btn) btn.click();
      await new Promise((r) => setTimeout(r, 300));
      const ov = document.getElementById('overlay-share-photos');
      const imgs = ov ? [...ov.querySelectorAll('img')] : [];
      await Promise.all(imgs.map((im) => (im.complete ? null : new Promise((res) => { im.onload = res; im.onerror = res; }))));
      const gallery = {
        open: !!ov && !ov.classList.contains('hidden'),
        count: imgs.length,
        loaded: imgs.filter((im) => im.complete && im.naturalWidth > 0).length,
        button: btn ? btn.textContent : ''
      };
      const closeBtn = document.getElementById('share-gallery-close');
      if (closeBtn) closeBtn.click();
      const closed = !!ov && ov.classList.contains('hidden');
      return {
        mode: st.workMode,
        cinema: document.body.classList.contains('cinema'),
        els: st.state.elements.length,
        roomW: st.room.width,
        envSet, hasShareEnv, envIntensity,
        badge: badge ? badge.textContent : '',
        badgeVisible,
        gallery, closed,
        shareTitle: window.__share && window.__share.manifest ? window.__share.manifest.title : '',
        openOverlays: document.querySelectorAll('.overlay:not(.hidden)').length
      };
    });
    check(ds.mode === 'presentation' && ds.cinema && ds.els > 20 && ds.roomW === 4000, 'share link: tryb prezentacja + przyklad Kuchnia (' + ds.els + ' elementow)');
    check(ds.envSet && ds.hasShareEnv, 'share link: scene.environment z HDRI offline (intensity ' + ds.envIntensity + ')');
    check(/offline HDRI/i.test(ds.badge) && ds.badgeVisible, 'share link: badge "Oswietlenie: offline HDRI"');
    check(ds.gallery.open && ds.gallery.count === 3 && ds.gallery.loaded === 3, 'share link: galeria 3 zdjec otwarta i wczytana (' + ds.gallery.loaded + '/' + ds.gallery.count + ')');
    check(/\(3\)/.test(ds.gallery.button) && ds.closed && ds.openOverlays === 0, 'share link: przycisk "Zobacz zdjecia (3)" i zamykanie galerii');
    check(ds.shareTitle === 'Kuchnia', 'share link: manifest wczytany (tytul ' + ds.shareTitle + ')');
    check(derr.length === 0, 'share link: brak bledow strony/konsoli' + (derr.length ? ': ' + derr[0] : ''));
    check(dmiss.length === 0, 'share link: brak 404' + (dmiss.length ? ': ' + dmiss[0] : ''));
    await dp.close();
  }

  // Linki ?share=biuro (dzien) i ?share=kuchnia-z-wyspa (noc): offline HDRI + galeria
  await checkShareNew('biuro', { title: 'Biuro', roomW: 3000, night: false });
  await checkShareNew('kuchnia-z-wyspa', { title: 'Kuchnia z wyspą', roomW: 5400, night: true });

  // Menu „Prezentacje (HDRI)” w burgerze: 3 pozycje, klik Biuro -> pokój + HDRI + jakość Wysoka
  {
    const dp = await browser.newPage();
    dp.setDefaultNavigationTimeout(150000);
    await dp.setViewport({ width: 1500, height: 900 });
    const derr = [];
    const dmiss = [];
    dp.on('console', (m) => { if (m.type() === 'error') derr.push('CONSOLE: ' + m.text()); });
    dp.on('pageerror', (e) => derr.push(e.message));
    dp.on('response', (r) => { if (r.status() >= 400) dmiss.push(r.status() + ' ' + r.url()); });
    await dp.evaluateOnNewDocument(() => {
      try { localStorage.setItem('stolarz_quality', 'auto'); localStorage.setItem('stolarz_lang', 'pl'); } catch (e) {}
    });
    await dp.goto('http://127.0.0.1:' + port + '/', { waitUntil: 'domcontentloaded', timeout: 150000 });
    await dp.waitForFunction(async () => {
      try {
        const st = await import('/js/store.js');
        return !!(st.state && window.__renderStats) && Array.from(document.querySelectorAll('#share-menu-group .fm-share-item')).length >= 3;
      } catch (e) { return false; }
    }, { timeout: 60000 });
    const before = await dp.evaluate(async () => {
      const sc = await import('/js/scene.js');
      document.getElementById('btn-file').click();
      const g = document.querySelector('#file-menu .fm-group-btn[data-fm-group=examples]');
      if (g) g.click();
      await new Promise((r) => setTimeout(r, 100));
      const items = Array.from(document.querySelectorAll('#share-menu-group .fm-share-item'));
      return {
        count: items.length,
        titles: items.map((b) => b.querySelector('b') ? b.querySelector('b').textContent : ''),
        ids: items.map((b) => b.dataset.shareId),
        visible: items.every((b) => b.getBoundingClientRect().height > 0),
        label: (document.querySelector('#share-menu-section .file-menu-label') || {}).textContent || '',
        profileBefore: sc.getQualityProfile()
      };
    });
    check(before.count === 3 && before.visible, 'menu Prezentacje: 3 pozycje HDRI w burgerze (' + before.titles.join(' | ') + ')');
    check(before.label.indexOf('Prezentacje') >= 0 && before.titles[0].indexOf('Kuchnia') === 0 && before.titles[1] === 'Biuro' && /Kuchnia z wyspą \(noc\)/.test(before.titles[2]), 'menu Prezentacje: nazwy z manifestów + dopisek (noc)');
    check(before.profileBefore === 'auto', 'menu Prezentacje: przed klikiem jakość Auto (' + before.profileBefore + ')');
    await dp.evaluate(() => { const b = document.getElementById('btn-share-biuro'); if (b) b.click(); });
    await dp.waitForFunction(async () => {
      try {
        const st = await import('/js/store.js');
        const sc = await import('/js/scene.js');
        return !!(st.state && st.state.elements && st.state.elements.length > 20 && st.workMode === 'presentation' && window.__shareEnv === true && st.room.width === 3000 && sc.getQualityProfile() === 'high');
      } catch (e) { return false; }
    }, { timeout: 120000 });
    await dp.waitForFunction(() => { const b = document.getElementById('busy-overlay'); return !b || b.classList.contains('hidden'); }, { timeout: 15000 });
    await new Promise((r) => setTimeout(r, 500));
    const after = await dp.evaluate(async () => {
      const st = await import('/js/store.js');
      const sc = await import('/js/scene.js');
      const badge = document.getElementById('share-badge');
      const qbtn = document.querySelector('#render-menu button[data-quality=high]');
      return {
        mode: st.workMode,
        cinema: document.body.classList.contains('cinema'),
        els: st.state.elements.length,
        roomW: st.room.width,
        envSet: !!(sc.scene && sc.scene.environment),
        hasShareEnv: !!(sc.hasShareEnvironment && sc.hasShareEnvironment()),
        qualityStored: localStorage.getItem('stolarz_quality'),
        profile: sc.getQualityProfile(),
        statsProfile: window.__renderStats ? window.__renderStats.profile : '',
        qBtnActive: !!(qbtn && qbtn.classList.contains('active')),
        badge: badge ? badge.textContent : '',
        search: location.search,
        shareTitle: window.__share && window.__share.manifest ? window.__share.manifest.title : ''
      };
    });
    check(after.mode === 'presentation' && after.cinema && after.els > 20 && after.roomW === 3000, 'menu Prezentacje: klik Biuro wczytuje pokój w prezentacji (' + after.els + ' elem.)');
    check(after.envSet && after.hasShareEnv && /offline HDRI/i.test(after.badge), 'menu Prezentacje: Biuro z HDRI offline + badge (' + after.badge + ')');
    check(after.profile === 'high' && after.statsProfile === 'high' && after.qualityStored === 'high' && after.qBtnActive, 'menu Prezentacje: jakość Wysoka (stolarz_quality=high, __renderStats=' + after.statsProfile + ', przycisk aktywny=' + after.qBtnActive + ')');
    check(after.search === '?share=biuro' && after.shareTitle === 'Biuro', 'menu Prezentacje: adres ?share=biuro + manifest (' + after.search + ')');
    check(derr.length === 0, 'menu Prezentacje: brak błędów strony/konsoli' + (derr.length ? ': ' + derr[0] : ''));
    check(dmiss.length === 0, 'menu Prezentacje: brak 404' + (dmiss.length ? ': ' + dmiss[0] : ''));
    const busyDirect = await dp.evaluate(async () => {
      const b = await import('/js/busy.js');
      b.showBusy('Test postępu', { percent: 42 });
      const immediate = b.isBusyVisible();
      await new Promise((r) => setTimeout(r, 360));
      const el = document.getElementById('busy-overlay');
      const shown = b.isBusyVisible() && !!el && !el.classList.contains('hidden') && el.getBoundingClientRect().width > 0;
      const txt = el ? el.textContent : '';
      b.hideBusy();
      const hiddenAfter = !b.isBusyVisible() && !!el && el.classList.contains('hidden');
      return { immediate, shown, txt, hiddenAfter };
    });
    check(busyDirect.immediate === false && busyDirect.shown && busyDirect.hiddenAfter, 'busy: opóźnione pokazanie (~280 ms), tekst/% i hideBusy() (' + busyDirect.txt + ')');
    await dp.close();
  }

  // Splash z logo: widoczny od razu przy starcie i znika po boot()
  {
    const sp = await browser.newPage();
    sp.setDefaultNavigationTimeout(150000);
    await sp.setViewport({ width: 1500, height: 900 });
    const serr = [];
    sp.on('pageerror', (e) => serr.push(e.message));
    await sp.setRequestInterception(true);
    sp.on('request', (req) => {
      if (/\/app\.js(\?|$)/.test(req.url())) setTimeout(() => { req.continue().catch(() => {}); }, 400);
      else req.continue().catch(() => {});
    });
    await sp.evaluateOnNewDocument(() => {
      window.__splashLog = [];
      let last = '';
      const snap = () => {
        const el = document.getElementById('splash');
        const present = !!el;
        let hidden = !present, opacity = 0, pe = null;
        if (el) { const cs = getComputedStyle(el); opacity = Number(cs.opacity); pe = cs.pointerEvents; hidden = el.classList.contains('splash-hide') || cs.display === 'none' || opacity < 0.05; }
        const key = present + '|' + hidden + '|' + pe;
        if (key !== last) { last = key; window.__splashLog.push({ present, hidden, opacity, pe }); }
      };
      const iv = setInterval(snap, 20);
      setTimeout(() => clearInterval(iv), 30000);
    });
    await sp.goto('http://127.0.0.1:' + port + '/', { waitUntil: 'domcontentloaded', timeout: 150000 });
    await sp.waitForFunction(async () => {
      try { const st = await import('/js/store.js'); return !!(st.state && window.__renderStats) && document.querySelectorAll('#share-menu-group .fm-share-item').length >= 3; } catch (e) { return false; }
    }, { timeout: 120000 });
    await sp.waitForFunction(() => { const el = document.getElementById('splash'); return !el || el.classList.contains('splash-hide'); }, { timeout: 15000 });
    await new Promise((r) => setTimeout(r, 900));
    const splashInfo = await sp.evaluate(() => {
      const el = document.getElementById('splash');
      const log = window.__splashLog || [];
      const inMenu = !document.getElementById('file-menu').classList.contains('hidden');
      return {
        log,
        seenVisible: log.some((x) => x.present && !x.hidden && x.opacity > 0.5),
        logoOk: true,
        gone: !el,
        hiddenOrGone: !el || el.classList.contains('splash-hide'),
        menuHidden: !inMenu
      };
    });
    check(splashInfo.seenVisible, 'splash: z logo widoczny od razu przy starcie (przed bootem)');
    check(splashInfo.gone && splashInfo.hiddenOrGone, 'splash: znika po boot() i jest usuwany z DOM (nie zasłania klikania)');
    check(serr.length === 0, 'splash: brak błędów strony' + (serr.length ? ': ' + serr[0] : ''));
    await sp.close();
  }
  // S94: okno szczegółów mebla — ikona przy zaznaczeniu, podgląd 3D, przełączniki, tabele, zamykanie, komenda detail
  {
    const fdPage = await browser.newPage();
    fdPage.setDefaultNavigationTimeout(150000);
    await fdPage.setViewport({ width: 1500, height: 900 });
    fdPage.on('console', (m) => { if (m.type() === 'error') errors.push('FD CONSOLE: ' + m.text()); });
    fdPage.on('pageerror', (e) => errors.push('FD PAGEERR: ' + e.message));
    fdPage.on('response', (r) => { if (r.status() >= 400) missing.push(r.status() + ' ' + r.url()); });
    await fdPage.goto('http://127.0.0.1:' + port + '/', { waitUntil: 'domcontentloaded', timeout: 150000 });
    await fdPage.waitForFunction(async () => {
      try { const st = await import('/js/store.js'); return !!(st.state && window.__renderStats); } catch (e) { return false; }
    }, { timeout: 120000 });
    await fdPage.waitForFunction(() => { const el = document.getElementById('splash'); return !el || el.classList.contains('splash-hide'); }, { timeout: 15000 });
    await new Promise((r) => setTimeout(r, 500));
    const fdRes = await fdPage.evaluate(async () => {
      const st = await import('/js/store.js');
      const sc = await import('/js/scene.js');
      const tpl = await import('/js/templates.js');
      const fdm = await import('/js/furniture-detail.js');
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      document.querySelectorAll('.overlay').forEach((o) => o.classList.add('hidden'));
      st.resetProjectDefaults();
      st.setState(st.emptyState('smoke-detail'));
      st.setSelectedId(null); st.setMultiSelect([]); st.setPickedGroup(false);
      st.setWorkMode('construction');
      const res = tpl.applyTemplate('szafka', { width: 800, height: 720, depth: 560, shelfCount: 2, doors: 2, drawers: 0, topOverlap: 'top' }, { noUndo: true, noHook: true });
      sc.buildScene();
      const gid = res.gid;
      const members = st.state.elements.filter((e) => e.groupId === gid);
      const panel = members.find((e) => e.type === 'panel');
      st.setMultiSelect([panel.id]); st.setPickedGroup(true); st.setSelectedId(panel.id);
      sc.setSelected(panel.id);
      const btn = document.getElementById('btn-furniture-detail');
      const bar = document.getElementById('sel-toolbar');
      let btnVisible = false;
      for (let i = 0; i < 25 && !btnVisible; i++) {
        await wait(100);
        btnVisible = !!btn && !btn.classList.contains('hidden') && !!bar && !bar.classList.contains('hidden') && btn.getBoundingClientRect().width > 0;
      }
      st.setSelectedId(null); st.setMultiSelect([]); sc.setSelected(null);
      let hiddenNoSel = false;
      for (let i = 0; i < 25 && !hiddenNoSel; i++) {
        await wait(100);
        hiddenNoSel = !!btn && (btn.classList.contains('hidden') || (bar && bar.classList.contains('hidden')));
      }
      st.setMultiSelect([panel.id]); st.setPickedGroup(true); st.setSelectedId(panel.id); sc.setSelected(panel.id);
      await wait(250);
      if (btn) btn.click();
      await wait(800);
      const ov = document.getElementById('overlay-furniture-detail');
      const open1 = !!ov && !ov.classList.contains('hidden');
      const canvas = document.getElementById('fd-canvas');
      const partsRows = document.querySelectorAll('#fd-parts tbody tr').length;
      const connRows = document.querySelectorAll('#fd-connectors-table tbody tr').length;
      const drillRows = document.querySelectorAll('#fd-drills-table tbody tr').length;
      const d0 = fdm.debugInfo();
      const fire = (id, ev) => { const el = document.getElementById(id); if (el) { el.dispatchEvent(new Event(ev, { bubbles: true })); } };
      const xray = document.getElementById('fd-xray'); if (xray) { xray.checked = true; fire('fd-xray', 'change'); }
      await wait(200);
      const xr = fdm.debugInfo();
      if (xray) { xray.checked = false; fire('fd-xray', 'change'); }
      const connCb = document.getElementById('fd-connectors'); if (connCb) { connCb.checked = true; fire('fd-connectors', 'change'); }
      await wait(150);
      const cn = fdm.debugInfo();
      if (connCb) { connCb.checked = false; fire('fd-connectors', 'change'); }
      const dimCb = document.getElementById('fd-dimensions'); if (dimCb) { dimCb.checked = true; fire('fd-dimensions', 'change'); }
      await wait(150);
      const dm = fdm.debugInfo();
      if (dimCb) { dimCb.checked = false; fire('fd-dimensions', 'change'); }
      const drCb = document.getElementById('fd-drills'); if (drCb) { drCb.checked = true; fire('fd-drills', 'change'); }
      await wait(150);
      const dr = fdm.debugInfo();
      if (drCb) { drCb.checked = false; fire('fd-drills', 'change'); }
      const sl = document.getElementById('fd-explode'); if (sl) { sl.value = '100'; sl.dispatchEvent(new Event('input', { bubbles: true })); }
      await wait(200);
      const ex = fdm.debugInfo();
      const exLabel = document.getElementById('fd-explode-val') ? document.getElementById('fd-explode-val').textContent : '';
      const closeBtn = ov ? ov.querySelector('.close') : null; if (closeBtn) closeBtn.click();
      await wait(250);
      const closed = !!ov && ov.classList.contains('hidden') && !fdm.debugInfo().open;
      const inp = document.getElementById('cmd-input');
      if (inp) { inp.value = 'detail'; inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); }
      await wait(700);
      const open2 = !!ov && !ov.classList.contains('hidden');
      const cmdOut = document.getElementById('cmd-output') ? document.getElementById('cmd-output').textContent : '';
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await wait(300);
      const closedEsc = !!ov && ov.classList.contains('hidden') && !fdm.debugInfo().open;
      // S94b: wielokrotne otwieranie podglądu (świeży canvas po forceContextLoss) — X / Esc / tło
      const reuse = [];
      for (let i = 0; i < 3; i++) {
        st.setMultiSelect([panel.id]); st.setPickedGroup(true); st.setSelectedId(panel.id); sc.setSelected(panel.id);
        await wait(200);
        if (btn) btn.click();
        await wait(700);
        const c = document.getElementById('fd-canvas');
        const hint = document.getElementById('fd-hint');
        let gl = false;
        try { gl = !!c && !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { gl = false; }
        const di = fdm.debugInfo();
        const openOk = !!ov && !ov.classList.contains('hidden') && !!di.renderer && !!c && c.width > 100 && c.height > 100 && gl;
        const errText = hint ? hint.textContent : '';
        const noErr = !/niedostępny|unavailable/i.test(errText);
        if (i === 0) { const cb = ov ? ov.querySelector('.close') : null; if (cb) cb.click(); }
        else if (i === 1) { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); }
        else if (ov) { ov.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); }
        await wait(350);
        const closedOk = !!ov && ov.classList.contains('hidden') && !fdm.debugInfo().open;
        reuse.push({ openOk, noErr, closedOk, renderer: !!di.renderer, w: c ? c.width : 0, h: c ? c.height : 0, hint: errText });
      }
      st.setSelectedId(null); st.setMultiSelect([]); st.setPickedGroup(false); sc.setSelected(null);
      st.resetProjectDefaults(); st.setState(st.emptyState('Nowy projekt')); st.setWorkMode('construction'); sc.buildScene();
      return { btnVisible, hiddenNoSel, open1, canvasW: canvas ? canvas.width : 0, canvasH: canvas ? canvas.height : 0, partsRows, connRows, drillRows, d0, xr, cn, dm, dr, ex, exLabel, closed, open2, cmdOut, closedEsc, reuse };
    });
    check(fdRes.btnVisible, 'szczegóły mebla: ikona 🔍 widoczna po zaznaczeniu mebla');
    check(fdRes.hiddenNoSel, 'szczegóły mebla: ikona ukryta bez zaznaczenia');
    check(fdRes.open1, 'szczegóły mebla: klik ikony otwiera okno');
    check(fdRes.canvasW > 100 && fdRes.canvasH > 100, 'szczegóły mebla: canvas podglądu 3D (' + fdRes.canvasW + '×' + fdRes.canvasH + ')');
    check(fdRes.d0.entries > 5 && fdRes.d0.renderer, 'szczegóły mebla: podgląd 3D zbudowany (' + fdRes.d0.entries + ' elementów)');
    check(fdRes.partsRows >= 6 && fdRes.connRows >= 2 && fdRes.drillRows >= 3, 'szczegóły mebla: tabele (części ' + fdRes.partsRows + ', łączniki ' + fdRes.connRows + ', wiercenia ' + fdRes.drillRows + ')');
    check(fdRes.xr.transparent > 0 && fdRes.xr.edgesVisible > 0, 'szczegóły mebla: x-ray (materiały przezroczyste ' + fdRes.xr.transparent + ', krawędzie ' + fdRes.xr.edgesVisible + ')');
    check(fdRes.cn.connectorEntries > 0 && fdRes.cn.connectorVisible === fdRes.cn.connectorEntries, 'szczegóły mebla: łączniki podświetlone (' + fdRes.cn.connectorVisible + '/' + fdRes.cn.connectorEntries + ')');
    check(fdRes.dm.dimensionsVisible, 'szczegóły mebla: linie wymiarowe widoczne');
    check(fdRes.dr.drillMarkers > 20 && fdRes.dr.drillVisible === fdRes.dr.drillMarkers, 'szczegóły mebla: markery wierceń (' + fdRes.dr.drillVisible + '/' + fdRes.dr.drillMarkers + ')');
    check(fdRes.ex.displaced > 5 && fdRes.exLabel === '100%', 'szczegóły mebla: rozkład 100% przesuwa elementy (' + fdRes.ex.displaced + ')');
    check(fdRes.closed, 'szczegóły mebla: zamykanie X');
    check(fdRes.open2 && /szczegóły/i.test(fdRes.cmdOut), 'szczegóły mebla: komenda detail otwiera okno (' + fdRes.cmdOut + ')');
    check(fdRes.closedEsc, 'szczegóły mebla: Esc zamyka okno');
    check(Array.isArray(fdRes.reuse) && fdRes.reuse.length === 3 && fdRes.reuse.every((r) => r.openOk && r.noErr && r.closedOk), 'szczegóły mebla: 3× otwórz/zamknij (X/Esc/tło) — podgląd 3D działa za każdym razem ' + JSON.stringify(fdRes.reuse));
    await fdPage.close();
  }
  // S97: wycena per mebel — sekcja w oknie Wyceny (mebel + kwota brutto, suma zgodna z brutto)
  {
    const qPage = await browser.newPage();
    qPage.setDefaultNavigationTimeout(150000);
    await qPage.setViewport({ width: 1500, height: 900 });
    qPage.on('console', (m) => { if (m.type() === 'error') errors.push('QUOTE CONSOLE: ' + m.text()); });
    qPage.on('pageerror', (e) => errors.push('QUOTE PAGEERR: ' + e.message));
    qPage.on('response', (r) => { if (r.status() >= 400) missing.push(r.status() + ' ' + r.url()); });
    await qPage.goto('http://127.0.0.1:' + port + '/', { waitUntil: 'domcontentloaded', timeout: 150000 });
    await qPage.waitForFunction(async () => {
      try { const st = await import('/js/store.js'); return !!(st.state && window.__renderStats); } catch (e) { return false; }
    }, { timeout: 120000 });
    await qPage.waitForFunction(() => { const el = document.getElementById('splash'); return !el || el.classList.contains('splash-hide'); }, { timeout: 15000 });
    await new Promise((r) => setTimeout(r, 500));
    const qRes = await qPage.evaluate(async () => {
      const st = await import('/js/store.js');
      const sc = await import('/js/scene.js');
      const tpl = await import('/js/templates.js');
      const quote = await import('/js/quote.js');
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      document.querySelectorAll('.overlay').forEach((o) => o.classList.add('hidden'));
      st.resetProjectDefaults();
      st.setState(st.emptyState('smoke-quote'));
      st.setSelectedId(null); st.setMultiSelect([]); st.setPickedGroup(false);
      st.setWorkMode('construction');
      tpl.applyTemplate('szafka', { width: 800, height: 720, depth: 560, shelfCount: 2, doors: 2, drawers: 0, topOverlap: 'top' }, { noUndo: true, noHook: true, label: 'Szafka A' });
      tpl.applyTemplate('komoda', { width: 1000, height: 800, depth: 420, shelfCount: 0, doors: 0, drawers: 4 }, { noUndo: true, noHook: true, label: 'Komoda B' });
      sc.buildScene();
      await wait(200);
      const btn = document.getElementById('btn-quote');
      if (btn) btn.click();
      await wait(400);
      const ov = document.getElementById('overlay-quote');
      const open = !!ov && !ov.classList.contains('hidden');
      const content = document.getElementById('quote-content');
      const sec = content ? content.querySelector('section[data-section="per-furniture"]') : null;
      const rows = sec ? [...sec.querySelectorAll('tbody tr')] : [];
      const footTotal = sec ? sec.querySelector('tfoot td.quote-num') : null;
      const mainGross = content ? content.querySelector('.quote-total .quote-card-value') : null;
      const headTotal = sec ? sec.querySelector('.quote-section-total') : null;
      const parseMoney = (txt) => Number(String(txt || '').replace(/[^\d,.-]/g, '').replace(',', '.'));
      const rowData = rows.map((tr) => {
        const cells = tr.querySelectorAll('td');
        return { name: cells[0] ? cells[0].textContent.trim() : '', amount: cells[1] ? parseMoney(cells[1].textContent) : 0, common: tr.getAttribute('data-common') === '1' };
      });
      const sumRows = rowData.reduce((s, r) => s + r.amount, 0);
      const q = quote.computeQuote();
      const csv = quote.quoteCSV();
      const closeBtn = ov ? ov.querySelector('.close') : null; if (closeBtn) closeBtn.click();
      await wait(200);
      const closed = !!ov && ov.classList.contains('hidden');
      st.resetProjectDefaults(); st.setState(st.emptyState('Nowy projekt')); st.setWorkMode('construction'); sc.buildScene();
      return {
        open, hasSection: !!sec,
        title: sec ? (sec.querySelector('.quote-section-title') || {}).textContent || '' : '',
        rows: rowData, sumRows,
        footTotal: footTotal ? parseMoney(footTotal.textContent) : null,
        headTotal: headTotal ? parseMoney(headTotal.textContent) : null,
        mainGross: mainGross ? parseMoney(mainGross.textContent) : null,
        hasCommon: rowData.some((r) => r.common),
        qPfRows: q.perFurniture.rows.length, qGross: q.totals.gross,
        csvHasTitle: csv.includes('Wycena per mebel'),
        csvHasRows: csv.includes('Szafka A;') && csv.includes('Komoda B;'),
        cols: sec ? sec.querySelectorAll('thead th').length : 0,
        sectionText: sec ? sec.textContent : '',
        closed
      };
    });
    check(qRes.open && qRes.hasSection, 'wycena per mebel: sekcja widoczna w oknie Wyceny');
    check(/Wycena per mebel/.test(qRes.title) && qRes.cols === 2, 'wycena per mebel: tytuł i dwie kolumny (mebel + kwota)');
    check(qRes.rows.length >= 2 && qRes.rows.some((r) => r.name === 'Szafka A') && qRes.rows.some((r) => r.name === 'Komoda B'), 'wycena per mebel: wiersze mebli z nazwami (' + qRes.rows.map((r) => r.name).join(', ') + ')');
    check(qRes.rows.some((r) => r.amount > 0), 'wycena per mebel: kwoty dodatnie');
    check(qRes.mainGross > 0 && Math.abs(qRes.sumRows - qRes.mainGross) < 0.011 && Math.abs(qRes.footTotal - qRes.mainGross) < 0.011, 'wycena per mebel: suma wierszy = suma brutto (' + qRes.sumRows + ' vs ' + qRes.mainGross + ')');
    check(Math.abs(qRes.sumRows - qRes.qGross) < 0.011 && Math.abs(qRes.headTotal - qRes.qGross) < 0.011 && qRes.qPfRows >= 2, 'wycena per mebel: zgodne z computeQuote (' + qRes.qPfRows + ' mebli)');
    check(!/Materiały|Okucia|Robocizna/.test(qRes.sectionText), 'wycena per mebel: tylko kwota (bez rozbicia materiałów/okuć/robocizny)');
    check(qRes.csvHasTitle && qRes.csvHasRows, 'wycena per mebel: eksport CSV zawiera tabelę per mebel');
    check(qRes.closed, 'wycena per mebel: okno zamyka się');
    await qPage.close();
  }
  // S102: oświetlenie sufitowe LED (cove) jako opcja pomieszczenia — panel, 3D, dzień/noc, zapis, komenda
  {
    const clPage = await browser.newPage();
    clPage.setDefaultNavigationTimeout(150000);
    await clPage.setViewport({ width: 1500, height: 900 });
    clPage.on('console', (m) => { if (m.type() === 'error') errors.push('CEILING CONSOLE: ' + m.text()); });
    clPage.on('pageerror', (e) => errors.push('CEILING PAGEERR: ' + e.message));
    clPage.on('response', (r) => { if (r.status() >= 400) missing.push(r.status() + ' ' + r.url()); });
    await clPage.goto('http://127.0.0.1:' + port + '/', { waitUntil: 'domcontentloaded', timeout: 150000 });
    await clPage.waitForFunction(async () => {
      try { const st = await import('/js/store.js'); return !!(st.state && window.__renderStats); } catch (e) { return false; }
    }, { timeout: 120000 });
    await clPage.waitForFunction(() => { const el = document.getElementById('splash'); return !el || el.classList.contains('splash-hide'); }, { timeout: 15000 });
    await new Promise((r) => setTimeout(r, 500));
    const clRes = await clPage.evaluate(async () => {
      const st = await import('/js/store.js');
      const sc = await import('/js/scene.js');
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const setVal = (id, v, ev) => { const el = document.getElementById(id); el.value = String(v); el.dispatchEvent(new Event(ev || 'input', { bubbles: true })); };
      const scan = () => {
        const meshes = [];
        sc.scene.traverse((o) => { if (o.isMesh && o.userData.isCeilingLightMesh) meshes.push(o); });
        const lights = [];
        sc.scene.traverse((o) => { if (o.isLight && o.userData.isCeilingLight) lights.push(o); });
        const matOf = (m) => (Array.isArray(m.material) ? m.material[0] : m.material);
        return {
          meshes: meshes.length,
          visible: meshes.filter((m) => m.visible).length,
          emissive: meshes.length ? matOf(meshes[0]).emissiveIntensity : 0,
          emissiveHex: meshes.length ? matOf(meshes[0]).emissive.getHex() : 0,
          lights: lights.length,
          lightIntensity: lights.reduce((s, l) => s + l.intensity, 0),
          names: meshes.map((m) => m.name),
          ys: meshes.map((m) => Math.round(m.position.y)),
          lens: meshes.map((m) => Math.round(m.geometry.parameters ? (m.geometry.parameters.width || 0) : 0)),
          group: !!sc.scene.getObjectByName('ceilingLight'),
          variants: meshes.map((m) => m.userData.ceilingLightVariant)
        };
      };
      document.querySelectorAll('.overlay').forEach((o) => o.classList.add('hidden'));
      st.resetProjectDefaults();
      st.setState(st.emptyState('smoke-ceiling'));
      st.setSelectedId(null); st.setMultiSelect([]); st.setPickedGroup(false);
      st.setWorkMode('presentation');
      // pokój 4000 × 2500 × 3500 przez panel (pola wymiarów)
      setVal('room-w', 4000); setVal('room-h', 2500); setVal('room-d', 3500);
      sc.buildScene();
      // dzień, 12:00
      setVal('sun-month', 6, 'change'); setVal('sun-day', 21, 'change');
      const sunCb = document.getElementById('sun-enabled'); sunCb.checked = true; sunCb.dispatchEvent(new Event('change', { bubbles: true }));
      setVal('sun-hour', 12);
      await wait(300);
      const before = scan();
      // włącznik w panelu „Pokój”
      const en = document.getElementById('ceiling-light-enabled'); en.checked = true; en.dispatchEvent(new Event('change', { bubbles: true }));
      await wait(350);
      const dayPerim = scan();
      // wariant: linia
      setVal('ceiling-light-variant', 'line', 'change');
      await wait(350);
      const dayLine = scan();
      // kolor: białe + jasność 40%
      setVal('ceiling-light-color', 'white', 'change');
      await wait(250);
      const dayWhite = scan();
      setVal('ceiling-light-brightness', 40, 'input');
      await wait(200);
      const dim = scan();
      // zapis w projekcie
      const saved = st.serializeProject().ceilingLight;
      const stateNow = { enabled: st.ceilingLight.enabled, variant: st.ceilingLight.variant, color: st.ceilingLight.color, brightness: st.ceilingLight.brightness };
      // noc: słońce wyłączone (Dzień/Noc) → taśmy mocniej świecą + punktowe światła wzdłuż taśmy
      const sunOff = document.getElementById('sun-enabled'); sunOff.checked = false; sunOff.dispatchEvent(new Event('change', { bubbles: true }));
      await wait(400);
      const nightLine = scan();
      // obwodowe nocą
      setVal('ceiling-light-variant', 'perimeter', 'change');
      await wait(400);
      const nightPerim = scan();
      // wyłącznik: znikają taśmy i światła
      const en2 = document.getElementById('ceiling-light-enabled'); en2.checked = false; en2.dispatchEvent(new Event('change', { bubbles: true }));
      await wait(350);
      const off = scan();
      // komenda ceiling
      const inp = document.getElementById('cmd-input');
      inp.value = 'ceiling on line warm 80';
      inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      await wait(400);
      const cmdOut = document.getElementById('cmd-output') ? document.getElementById('cmd-output').textContent : '';
      const afterCmd = scan();
      const cmdCfg = { enabled: st.ceilingLight.enabled, variant: st.ceilingLight.variant, color: st.ceilingLight.color, brightness: st.ceilingLight.brightness };
      const cmdUi = {
        en: document.getElementById('ceiling-light-enabled').checked,
        variant: document.getElementById('ceiling-light-variant').value,
        color: document.getElementById('ceiling-light-color').value,
        brightness: document.getElementById('ceiling-light-brightness').value
      };
      st.resetProjectDefaults(); st.setState(st.emptyState('Nowy projekt')); st.setWorkMode('construction'); sc.buildScene();
      return { before, dayPerim, dayLine, dayWhite, dim, saved, stateNow, nightLine, nightPerim, off, cmdOut, afterCmd, cmdCfg, cmdUi };
    });
    check(clRes.before.meshes === 0 && clRes.before.lights === 0, 'oświetlenie sufitowe: domyślnie wyłączone (brak taśm i świateł)');
    check(clRes.dayPerim.meshes === 4 && clRes.dayPerim.visible === 4 && clRes.dayPerim.group && clRes.dayPerim.variants.every((v) => v === 'perimeter') && clRes.dayPerim.ys.every((y) => y > 2400 && y < 2500), 'oświetlenie sufitowe: włącznik w panelu → 4 taśmy obwodowe pod sufitem (y ' + clRes.dayPerim.ys.join(',') + ')');
    check(clRes.dayPerim.emissive > 0.1 && clRes.dayPerim.emissiveHex === 0xffc98a && clRes.dayPerim.lights === 0, 'oświetlenie sufitowe: dzień — delikatny ciepły emissive, bez świateł punktowych (' + clRes.dayPerim.emissive.toFixed(2) + ')');
    check(clRes.dayLine.meshes === 1 && clRes.dayLine.variants[0] === 'line' && clRes.dayLine.lens[0] > 2500 && clRes.dayLine.lens[0] < 2900, 'oświetlenie sufitowe: wariant linia — 1 taśma przez środek (' + clRes.dayLine.lens[0] + ' mm)');
    check(clRes.dayWhite.emissiveHex === 0xeaf2ff, 'oświetlenie sufitowe: kolor biały (emissive 0xeaf2ff)');
    check(clRes.dim.emissive < clRes.dayLine.emissive && Math.abs(clRes.dim.emissive - 0.35 * 0.4) < 0.02, 'oświetlenie sufitowe: suwak jasności 40% osłabia emissive (' + clRes.dayLine.emissive.toFixed(2) + ' → ' + clRes.dim.emissive.toFixed(2) + ')');
    check(clRes.saved && clRes.saved.enabled === true && clRes.saved.variant === 'line' && clRes.saved.color === 'white' && clRes.saved.brightness === 40 && clRes.stateNow.variant === 'line', 'oświetlenie sufitowe: zapis w projekcie (serializeProject + store)');
    check(clRes.nightLine.lights > 0 && clRes.nightLine.lightIntensity > 0 && clRes.nightLine.emissive > clRes.dim.emissive * 2, 'oświetlenie sufitowe: nocą — światła punktowe wzdłuż taśmy + mocniejszy emissive (' + clRes.nightLine.lights + ' św., ' + clRes.nightLine.emissive.toFixed(2) + ')');
    check(clRes.nightPerim.meshes === 4 && clRes.nightPerim.lights >= 6 && clRes.nightPerim.lights <= 10 && clRes.nightPerim.lightIntensity > clRes.nightLine.lightIntensity, 'oświetlenie sufitowe: obwodowe nocą — poświata z wielu punktów (' + clRes.nightPerim.lights + ' św.)');
    check(clRes.off.meshes === 0 && clRes.off.lights === 0, 'oświetlenie sufitowe: wyłączenie w panelu usuwa taśmy i światła');
    check(clRes.afterCmd.meshes === 1 && clRes.cmdCfg.enabled && clRes.cmdCfg.variant === 'line' && clRes.cmdCfg.color === 'warm' && clRes.cmdCfg.brightness === 80 && clRes.cmdUi.en && clRes.cmdUi.variant === 'line' && clRes.cmdUi.color === 'warm' && String(clRes.cmdUi.brightness) === '80' && /80%/.test(clRes.cmdOut), 'oświetlenie sufitowe: komenda ceiling on line warm 80 + synchronizacja panelu (' + clRes.cmdOut + ')');
    await clPage.close();
  }
  check(errors.length === 0, 'brak błędów konsoli' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  check(missing.length === 0, 'brak błędów 404' + (missing.length ? ': ' + [...new Set(missing)].slice(0, 5).join(' | ') : ''));
} catch (e) {
  console.error('FAIL wyjątek: ' + (e && e.message));
  failed = true;
} finally {
  await browser.close();
  srv.close();
}
console.log(failed ? '\nSMOKE: FAIL' : '\nSMOKE: OK');
process.exit(failed ? 1 : 0);
