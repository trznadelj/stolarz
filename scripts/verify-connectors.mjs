#!/usr/bin/env node
// Mierzy wystawanie łączników (konfirmat/mimośród) poza płyty, do których przylegają.
// Użycie: node scripts/verify-connectors.mjs
import { launch } from 'puppeteer-core';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.glb': 'model/gltf-binary', '.ico': 'image/x-icon', '.wasm': 'application/wasm' };
const CANDIDATES = [process.env.BROWSER_PATH, 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'].filter(Boolean);
const BROWSER = CANDIDATES.find((p) => existsSync(p));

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

const browser = await launch({ executablePath: BROWSER, headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--enable-unsafe-swiftshader', '--window-size=1500,900'] });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1500, height: 900 });
  await page.goto('http://127.0.0.1:' + port + '/', { waitUntil: 'networkidle2', timeout: 60000 });
  await new Promise((r) => setTimeout(r, 800));
  await page.click('#btn-intro-sample');
  await new Promise((r) => setTimeout(r, 1800));
  await page.evaluate(async () => {
    const storeMod = await import('/js/store.js');
    const sceneMod = await import('/js/scene.js');
    storeMod.setXray(true);
    sceneMod.buildScene();
  });
  await new Promise((r) => setTimeout(r, 400));

  const report = await page.evaluate(async () => {
    const sceneMod = await import('/js/scene.js');
    const storeMod = await import('/js/store.js');
    const THREE = await import('three');
    const groups = sceneMod.elementGroups;
    const panels = [], conns = [];
    for (const el of storeMod.state.elements) {
      const g = groups.get(el.id);
      if (!g) continue;
      g.updateMatrixWorld(true);
      const box = new THREE.Box3();
      let has = false;
      g.traverse((o) => {
        if (o.isMesh) { o.geometry.computeBoundingBox(); if (o.geometry.boundingBox) { box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)); has = true; } }
      });
      if (!has) continue;
      const b = { min: box.min.toArray(), max: box.max.toArray(), center: box.getCenter(new THREE.Vector3()).toArray() };
      const grp = el.groupId ? storeMod.getGroup(el.groupId) : null;
      const label = (grp && grp.name) || el.type;
      if (el.type === 'confirmat' || el.type === 'eccentric') conns.push({ id: el.id, type: el.type, label, ...b });
      else if (el.type === 'panel' || el.type === 'door') panels.push({ id: el.id, type: el.type, ...b });
    }
    const res = [];
    for (const c of conns) {
      const near = panels.filter((p) => {
        return Math.abs(p.center[0] - c.center[0]) <= (p.max[0] - p.min[0]) / 2 + 60 &&
               Math.abs(p.center[1] - c.center[1]) <= (p.max[1] - p.min[1]) / 2 + 60 &&
               Math.abs(p.center[2] - c.center[2]) <= (p.max[2] - p.min[2]) / 2 + 60;
      });
      if (!near.length) { res.push({ type: c.type, id: c.id, worst: 0, pr: {} }); continue; }
      const u = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
      near.forEach((p) => { for (let i = 0; i < 3; i++) { u.min[i] = Math.min(u.min[i], p.min[i]); u.max[i] = Math.max(u.max[i], p.max[i]); } });
      const pr = {};
      let worst = 0;
      for (let i = 0; i < 3; i++) {
        const lo = u.min[i] - c.min[i];
        const hi = c.max[i] - u.max[i];
        pr[['x', 'y', 'z'][i]] = { lo: Math.max(0, Math.round(lo * 10) / 10), hi: Math.max(0, Math.round(hi * 10) / 10) };
        worst = Math.max(worst, pr[['x', 'y', 'z'][i]].lo, pr[['x', 'y', 'z'][i]].hi);
      }
      res.push({ type: c.type, id: c.id, label: c.label, center: c.center.map((v) => Math.round(v)), worst: Math.round(worst * 10) / 10, pr });
    }
    return res;
  });

  let maxWorst = 0, countOver1 = 0;
  for (const c of report) { maxWorst = Math.max(maxWorst, c.worst); if (c.worst > 1) countOver1++; }
  console.log('Liczba łączników:', report.length);
  console.log('Maks. wystawanie poza przylegające płyty [mm]:', maxWorst);
  console.log('Łączniki wystające >1 mm:', countOver1);
  const over = report.filter((c) => c.worst > 1);
  over.slice(0, 40).forEach((c) => console.log('  WYSTAJE', c.type, c.label, 'pos', c.center.join(','), c.worst, 'mm', JSON.stringify(c.pr)));
} finally {
  await browser.close();
  srv.close();
}
