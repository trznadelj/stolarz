#!/usr/bin/env node
// S328: generuje ikony PNG dekoracji 2D (public/icons/<id>.png) oraz podglądy grafik (.openclaw/tmp/s328/*.png).
// Rysuje bezpośrednio canvas 2D z print-art.js w headless Edge (bez renderu 3D) — szybko i bez modeli.
// Użycie: node scripts/render-print-icons.mjs            (ikony)
//         node scripts/render-print-icons.mjs --previews (ikony + podglądy do .openclaw/tmp/s328)
import { launch } from 'puppeteer-core';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');
const SCRIPTS = path.join(ROOT, 'scripts');
const ICONS = path.join(PUBLIC, 'icons');
const OUT = path.join(ROOT, '.openclaw', 'tmp', 's328');
const EDGE = process.env.EDGE_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const DO_PREVIEWS = process.argv.indexOf('--previews') >= 0;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' };

// Lista dekoracji z proc:'print' czytana wprost z decorations.js (bez importu modułów DOM/three).
const decSrc = await readFile(path.join(PUBLIC, 'js', 'decorations.js'), 'utf8');
const PRINT_DECS = [];
decSrc.split(/\r?\n/).forEach((ln) => {
  if (ln.indexOf("proc: 'print'") < 0) return;
  const id = /id:\s*'([^']+)'/.exec(ln);
  const art = /art:\s*'([^']+)'/.exec(ln);
  if (id && art) PRINT_DECS.push({ id: id[1], art: art[1] });
});
if (!PRINT_DECS.length) { console.error('Brak dekoracji proc:print w decorations.js'); process.exit(1); }

const srv = createServer(async (req, res) => {
  let p = decodeURIComponent((req.url || '/').split('?')[0]);
  if (p === '/__print_icons.html') {
    const fp0 = path.join(SCRIPTS, 'print-preview.html');
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(await readFile(fp0));
    return;
  }
  if (p === '/') p = '/index.html';
  const fp = path.normalize(path.join(PUBLIC, p));
  if (!fp.startsWith(PUBLIC) || !existsSync(fp)) { res.writeHead(404); res.end('404'); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream' });
  res.end(await readFile(fp));
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const port = srv.address().port;

const browser = await launch({ executablePath: EDGE, headless: true, args: ['--no-sandbox', '--disable-gpu', '--hide-scrollbars'] });
let failed = false;
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => { console.error('PAGE ERROR:', e.message); failed = true; });
  page.on('console', (m) => { if (m.type() === 'error') console.error('console:', m.text()); });
  await page.goto('http://127.0.0.1:' + port + '/__print_icons.html', { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction('window.__ready === true', { timeout: 30000 });
  await page.evaluate(() => document.fonts && document.fonts.ready);
  await mkdir(ICONS, { recursive: true });
  if (DO_PREVIEWS) await mkdir(OUT, { recursive: true });
  const save = async (dataUrl, file) => {
    const b64 = String(dataUrl).split(',')[1] || '';
    await writeFile(file, Buffer.from(b64, 'base64'));
  };
  for (const d of PRINT_DECS) {
    const dataUrl = await page.evaluate((art) => window.__api.icon(art), d.art);
    await save(dataUrl, path.join(ICONS, d.id + '.png'));
    console.log('ikona', d.id, d.art);
    if (DO_PREVIEWS) {
      const url = await page.evaluate((art) => window.__api.art(art, 0.85, 'pl'), d.art);
      await save(url, path.join(OUT, d.id + '.png'));
    }
  }
  if (DO_PREVIEWS) {
    const sheets = [
      ['sheet-poster-film', ['poster-film#0', 'poster-film#1', 'poster-film#2']],
      ['sheet-poster-concert', ['poster-concert#0', 'poster-concert#1', 'poster-concert#2']],
      ['sheet-poster-exhibition', ['poster-exhibition#0', 'poster-exhibition#1', 'poster-exhibition#2']],
      ['sheet-poster-type', ['poster-type#0', 'poster-type#1', 'poster-type#2']],
      ['sheet-newspaper', ['newspaper#0', 'newspaper#1', 'newspaper#2']],
      ['sheet-magazine', ['magazine#0', 'magazine#1', 'magazine#2']],
      ['sheet-calendar', ['calendar#0', 'calendar#1', 'calendar#2']],
      ['sheet-menu', ['menu#0', 'menu#1']],
      ['sheet-noticeboard', ['noticeboard#0', 'noticeboard#1']]
    ];
    for (const item of sheets) {
      const url = await page.evaluate((a) => window.__api.sheet(a, 760), item[1]);
      await save(url, path.join(OUT, item[0] + '.png'));
      console.log('arkusz', item[0]);
    }
    const ens = [['en-newspaper', 'newspaper#1'], ['en-noticeboard', 'noticeboard#0'], ['en-menu', 'menu#0']];
    for (const item of ens) {
      const url = await page.evaluate((a) => window.__api.art(a, 0.85, 'en'), item[1]);
      await save(url, path.join(OUT, item[0] + '.png'));
      console.log('EN', item[0]);
    }
  }
} catch (e) {
  console.error('BŁĄD:', e && e.message ? e.message : e);
  failed = true;
} finally {
  const bp = (typeof browser.process === 'function') ? browser.process() : null;
  await Promise.race([browser.close().catch(() => {}), new Promise((r) => setTimeout(r, 5000))]);
  try { if (bp && !bp.killed) bp.kill('SIGKILL'); } catch (e) {}
  try { srv.close(); if (typeof srv.closeAllConnections === 'function') srv.closeAllConnections(); } catch (e) {}
  process.exit(failed ? 1 : 0);
}
