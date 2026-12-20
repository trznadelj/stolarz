#!/usr/bin/env node
// Sprawdza, że instrukcja składania renderuje diagramy SVG dla kroków.
import { launch } from 'puppeteer-core';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.glb': 'model/gltf-binary', '.ico': 'image/x-icon', '.wasm': 'application/wasm' };
const BROWSER = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

const srv = createServer(async (req, res) => {
  let p = decodeURIComponent((req.url || '/').split('?')[0]);
  if (p === '/') p = '/index.html';
  const fp = path.normalize(path.join(PUBLIC, p));
  if (!fp.startsWith(PUBLIC) || !existsSync(fp)) { res.writeHead(404); res.end('404'); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream', 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' });
  res.end(await readFile(fp));
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const port = srv.address().port;

const errors = [];
const browser = await launch({ executablePath: BROWSER, headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto('http://127.0.0.1:' + port + '/', { waitUntil: 'networkidle2', timeout: 60000 });
  await new Promise((r) => setTimeout(r, 800));
  await page.click('#btn-intro-sample');
  await new Promise((r) => setTimeout(r, 1800));
  await page.evaluate(async () => {
    const bom = await import('/js/bom.js');
    const store = await import('/js/store.js');
    const b = bom.computeBOM();
    localStorage.setItem('stolarz_assembly_data', JSON.stringify({ name: store.state.name || '', rows: b.rows, hardware: b.hardware, materials: b.materials || [] }));
  });
  await page.goto('http://127.0.0.1:' + port + '/assembly.html', { waitUntil: 'networkidle0', timeout: 60000 });
  await new Promise((r) => setTimeout(r, 300));
  const res = await page.evaluate(() => {
    const svg = document.querySelectorAll('.step-diagram');
    const polys = document.querySelectorAll('.step-diagram polygon');
    const texts = document.querySelectorAll('.step-diagram text');
    const steps = document.querySelectorAll('.step-no');
    const dimTexts = [...texts].filter((t) => / mm$/.test((t.textContent || '').trim())).length;
    const stepLabels = [...svg].filter((s) => /(Krok|Step) \d+/.test(s.textContent || '')).length;
    const toggles = document.querySelectorAll('.diag-view-btn').length;
    const legends = document.querySelectorAll('.diag-legend .dleg').length;
    const badges = document.querySelectorAll('.step-diagram rect[rx="4"]').length;
    return { svgCount: svg.length, polyCount: polys.length, labelCount: texts.length, stepCount: steps.length, dimTexts, stepLabels, toggles, legends, badges, cards: document.querySelectorAll('.step-card').length };
  });
  // przelacznik widoku: zlozony -> rozstrzelony -> zlozony (bez bledow strony)
  const expRes = await page.evaluate(() => {
    const b = document.querySelector('.diag-view-btn[data-view="exploded"]');
    if (!b) return null;
    b.click();
    const active = b.classList.contains('active');
    const svgs = document.querySelectorAll('.step-diagram').length;
    const guides = document.querySelectorAll('.step-diagram line[stroke-dasharray]').length;
    const back = document.querySelector('.diag-view-btn[data-view="assembled"]');
    if (back) back.click();
    return { active, svgs, guides, backActive: back ? back.classList.contains('active') : false };
  });
  console.log('Diagramy (SVG):', res.svgCount);
  console.log('Wielokąty (ścianki):', res.polyCount);
  console.log('Etykiety nr:', res.labelCount);
  console.log('Kroki:', res.stepCount);
  console.log('Wymiary (mm):', res.dimTexts, '| etykiety krokow:', res.stepLabels, '| plakietki pozycji:', res.badges);
  console.log('Przelacznik widoku:', res.toggles, '| legenda:', res.legends, '| widok rozstrzelony:', expRes ? (expRes.active && expRes.guides > 0 && expRes.svgs === res.svgCount ? 'OK' : 'FAIL') : 'brak');
  console.log('Błędy strony:', errors.length ? errors.join(' | ') : 'brak');
  const ok = res.svgCount > 0 && res.polyCount > 0 && res.labelCount > 0 && errors.length === 0 &&
    res.dimTexts >= res.svgCount * 3 && res.stepLabels === res.svgCount && res.toggles > 0 && res.legends > 0 &&
    !!expRes && expRes.active && expRes.guides > 0 && expRes.svgs === res.svgCount && expRes.backActive;
  console.log(ok ? 'ASSEMBLY: OK' : 'ASSEMBLY: FAIL');
} finally {
  await browser.close();
  srv.close();
}
