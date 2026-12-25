#!/usr/bin/env node
// Generuje ikony szablonów (public/icons/*.png) renderując modele 3D w headless Edge.
// Wymaga:  npm i -D puppeteer-core
// Użycie:  node scripts/render-icons.mjs
// (ścieżkę do Edge można nadpisać przez zmienną EDGE_PATH)

import { launch } from 'puppeteer-core';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');
const ICONS = path.join(PUBLIC, 'icons');
const EDGE = process.env.EDGE_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const KINDS = ['mebel-generyczny', 'szafka', 'szafa', 'regal', 'komoda', 'komoda-d', 'komoda-mix', 'rtv', 'nocna', 'szafka-wiszaca', 'witryna', 'slupek', 'szafa-przesuwna', 'biurko', 'biurko-sz', 'lozko', 'lozeczko', 'stol', 'krzeslo', 'polka-wiszaca', 'kwiatek', 'donica', 'telewizor', 'telewizor-32', 'telewizor-65', 'telewizor-75', 'mikrofalowka', 'obraz', 'wazon', 'wazon-kwiaty', 'storczyk', 'skrzydlokwiat', 'palma', 'fikus', 'suchiatki', 'poduszki', 'dywan', 'laptop', 'ksiazka', 'ksiazki', 'lampka', 'krzeslo-model', 'fotel-biurowy', 'lampa-sufitowa', 'kuchenka-indukcyjna', 'zlew', 'lodowka', 'okap', 'lamele', 'blat', 'cokol', 'lozko-pojemnik', 'panel-tv', 'garderoba', 'szafka-pod-skos', 'szafka-cargo', 'szafka-cargo-wysoka', 'szafka-kuchenna', 'szuflady-kuchnia', 'szafka-przedpokoj', 'gniazdko', 'gniazdko-podwojne', 'przelacznik', 'przelacznik-podwojny', 'sofa-3', 'sofa-2', 'kot', 'fotel', 'drukarka', 'piekarnik', 'szafka-pod-piekarnik', 'wc', 'pralka', 'lustro', 'prysznic', 'wiertarka', 'skrzynka', 'dywanik', 'monitor', 'kontener', 'tablica-narzedzi', 'szafka-lustro', 'roleta', 'zaluzje', 'talerze', 'stojak-noze', 'klawiatura', 'myszka', 'monstera-duza', 'monstera-srednia', 'monstera-mala', 'szczotka-wc', 'okap-podszafkowy', 'blenda', 'szafka-narozna', 'blat-narozny', 'szafka-pod-okap', 'szafka-kosz', 'obudowa-lodowki', 'zmywarka', 'mikrofala', 'lodowka-do-zabudowy', 'krzeslo-jadalniane', 'stol-jadalniany', 'kosz-na-pranie', 'suszarka', 'suszarka-bebnowa', 'plafon', 'zyrandol', 'zyrandol-papierowy', 'lampa-wiszaca', 'bieznik', 'wieszak-reczniki', 'kosz-na-smieci', 'bateria', 'bateria-scienna', 'czajnik', 'toster', 'fartuch', 'uchwyt-scienny', 'deska-do-prasowania', 'stojak-na-opony', 'obraz-botanika', 'obraz-geometryczny', 'obraz-pejzaz', 'zaslony', 'fotel-gamingowy', 'zabawki', 'tablica-dziecieca', 'przewijak', 'wanna', 'mozaika', 'kosmetyki', 'deska-do-krojenia', 'chleb', 'ekspres-do-kawy', 'ekspres-przelewowy', 'kwiaty-w-wazonie', 'miska-z-owocami', 'butelka-wina', 'czajnik-tradycyjny', 'stos-talerzy', 'mlynek-do-pieprzu', 'sloik', 'grzejnik-600x1000', 'grzejnik-500x800', 'grzejnik-300x600', 'grzejnik-600x1200', 'grzejnik-drabinkowy', 'rury-grzejnik', 'rury-pion', 'rury-poziom', 'kratka-wentylacyjna', 'kratka-sufitowa', 'miska-dla-kota', 'mikrofala-do-zabudowy', 'ociekacz', 'reling', 'kinkiet', 'lampa-podlogowa', 'lampka-salonowa', 'plafon-ring', 'wlacznik-swiatla', 'szafka-narozna-128', 'szafka-narozna-128-lemans', 'szafka-narozna-128-magic', 'szafka-slepy', 'slupek-piekarnik', 'slupek-cargo-agd', 'lodowka-podblatowa', 'robot-kuchenny', 'mikser', 'airfryer', 'blender', 'suszarka-do-wlosow', 'patelnia', 'garnek', 'ramka-gniazdo-wlacznik', 'krzeslo-tapicerowane', 'krzeslo-rattan', 'krzeslo-drewniane', 'krzeslo-biurowe-ergonomiczne', 'stolek-barkowy', 'fotel-nowoczesny', 'swiece', 'dyfuzor-zapachowy', 'kosz-wiklinowy', 'kubek', 'dzbanek', 'tacka'];

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.wasm': 'application/wasm' };

const srv = createServer(async (req, res) => {
  let p = decodeURIComponent((req.url || '/').split('?')[0]);
  if (p === '/') p = '/index.html';
  const fp = path.normalize(path.join(PUBLIC, p));
  if (!fp.startsWith(PUBLIC) || !existsSync(fp)) { res.writeHead(404); res.end('404'); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream' });
  res.end(await readFile(fp));
});

await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const port = srv.address().port;

const browser = await launch({ executablePath: EDGE, headless: true, args: ['--no-sandbox', '--enable-unsafe-swiftshader'] });
  let failed = false;
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 512, height: 512 });
  await mkdir(ICONS, { recursive: true });
  // opcjonalny filtr: ICON_KINDS=prysznic,monitor node scripts/render-icons.mjs
  const filter = (process.env.ICON_KINDS || '').split(',').map((s) => s.trim()).filter(Boolean);
  const list = filter.length ? KINDS.filter((k) => filter.indexOf(k) >= 0) : KINDS;
  for (const kind of list) {
    await page.goto(`http://127.0.0.1:${port}/?icon=${kind}`, { waitUntil: 'load', timeout: 60000 });
    await new Promise((r) => setTimeout(r, 900));
    const canvas = await page.$('#canvas');
    if (!canvas) { console.error('brak #canvas dla ' + kind); failed = true; continue; }
    await canvas.screenshot({ path: path.join(ICONS, kind + '.png') });
    console.log('ok', kind);
  }
} finally {
  // S298: twardy limit na zamykanie przeglądarki (headless Chromium potrafi wisieć)
  const bp = (typeof browser.process === 'function') ? browser.process() : null;
  await Promise.race([browser.close().catch(() => {}), new Promise((r) => setTimeout(r, 5000))]);
  try { if (bp && !bp.killed) bp.kill('SIGKILL'); } catch (e) {}
  try { srv.close(); if (typeof srv.closeAllConnections === 'function') srv.closeAllConnections(); } catch (e) {}
  process.exit(failed ? 1 : 0);
}
