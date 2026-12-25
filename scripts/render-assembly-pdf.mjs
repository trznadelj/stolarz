#!/usr/bin/env node
// S136: generuje czarno-biały PDF instrukcji składania (A4) dla jednej konkretnej szafki.
// Mebel: szafka dolna 600 × 720 × 560 z kreatora mebla (uniwersalny generator "mebel-generyczny",
// konfiguracja wg presetu "komoda-mix"): 1 szuflada z frontem (prowadnica 500 mm), 1 drzwi
// z zawiasami puszkowymi Ø35, 2 półki, plecy MDF 3 mm, 4 nóżki płytowe 40×80 mm.
// (640 mm korpusu + 80 mm nóżek = 720 mm wysokości; szer. 600, gł. 560 mm)
//
// Użycie: node scripts/render-assembly-pdf.mjs [--rev A] [--out docs/assembly/xxx.pdf]
import { launch } from 'puppeteer-core';
import { createServer } from 'node:http';
import { readFile, mkdir, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.glb': 'model/gltf-binary', '.ico': 'image/x-icon', '.wasm': 'application/wasm' };
const BROWSER = process.env.SMOKE_BROWSER || process.env.PUPPETEER_EXECUTABLE_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

const argv = process.argv.slice(2);
const arg = (name, def) => { const i = argv.indexOf('--' + name); return i >= 0 && argv[i + 1] ? argv[i + 1] : def; };
const REV = arg('rev', 'A');
const OUT = path.resolve(ROOT, arg('out', 'docs/assembly/szafka-600x720x560-instrukcja-BW.pdf'));

export const CABINET = {
  preset: 'komoda-mix', // konfiguracja z kreatora mebla (classicConfig): szuflady + drzwi
  params: { width: 600, height: 640, depth: 560, thickness: 18, drawers: 1, doors: 1, shelfCount: 1, legs: 80, drawersBottom: true, backType: 'mdf' },
  name: 'Szafka 600 × 720 × 560',
  subtitle: 'Szafka dolna: 1 szuflada, 1 drzwi, 2 półki, plecy MDF 3 mm, 4 nóżki (80 mm)',
  dims: '600 × 720 × 560 mm (szer. × wys. × gł.)'
};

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
const base = 'http://127.0.0.1:' + port;

const errors = [];
const browser = await launch({ executablePath: BROWSER, headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--enable-unsafe-swiftshader'] });
let code = 0;
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewport({ width: 1280, height: 900 });
  // 1) aplikacja: budujemy BOM szafki z konfiguracji kreatora mebla
  await page.goto(base + '/', { waitUntil: 'networkidle2', timeout: 60000 });
  await new Promise((r) => setTimeout(r, 800));
  const summary = await page.evaluate(async (cab) => {
    const presets = await import('/js/cabinet-presets.js');
    const templates = await import('/js/templates.js');
    const store = await import('/js/store.js');
    const bom = await import('/js/bom.js');
    const i18n = await import('/js/i18n.js');
    i18n.setLang('pl');
    const preset = presets.getCabinetPreset(cab.preset);
    if (!preset) throw new Error('brak presetu ' + cab.preset);
    const cfg = preset.build(cab.params);
    const els = templates.generateFor('mebel-generyczny', cfg);
    const gid = store.newId('g');
    els.forEach((e) => { e.groupId = gid; });
    store.state.elements = (store.state.elements || []).concat(els);
    store.state.groups = (store.state.groups || []).concat([{ id: gid, name: cab.name, memberIds: els.map((e) => e.id), assembly: { kind: 'mebel-generyczny', params: cfg } }]);
    store.state.cabinetConfig = cfg;
    const b = bom.computeBOM();
    localStorage.setItem('stolarz_assembly_data', JSON.stringify({ name: cab.name, subtitle: cab.subtitle, dims: cab.dims, rows: b.rows, hardware: b.hardware, eccentricVariants: b.eccentricVariants, throughVariants: b.throughVariants, hinges: b.hinges, runners: b.runners, handles: b.handles, sliding: b.sliding, materials: b.materials || [] }));
    localStorage.removeItem('stolarz_assembly_view');
    return {
      elements: els.length,
      rows: b.rows.length,
      holeCount: b.rows.reduce((a, r) => a + ((r.holes || []).length), 0),
      panelsWithHoles: b.rows.filter((r) => (r.holes || []).length).length,
      hardware: b.hardware,
      names: b.rows.map((r) => r.nr + ' ' + r.name)
    };
  }, CABINET);
  // 2) dokument trybu druku: assembly.html?print=1 (czarno-biały, A4)
  await page.goto(base + '/assembly.html?print=1&rev=' + encodeURIComponent(REV), { waitUntil: 'networkidle0', timeout: 60000 });
  await page.waitForSelector('body.print-doc .pr-cover', { timeout: 30000 });
  await page.waitForSelector('.step-diagram', { timeout: 30000 });
  await page.evaluate(() => (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()));
  await new Promise((r) => setTimeout(r, 250));
  const doc = await page.evaluate(() => ({
    title: (document.querySelector('.pr-cover-title') || {}).textContent || '',
    steps: document.querySelectorAll('.pr-steps .step-card').length,
    stepDiagrams: document.querySelectorAll('.pr-steps .step-diagram').length,
    jointCompare: document.querySelectorAll('.pr-steps .joint-compare svg.jc-svg').length,
    jointShapes: document.querySelectorAll('.pr-steps .joint-compare .jc-board').length,
    drillPlates: document.querySelectorAll('.pr-drill .drill-plate').length,
    drillMaps: document.querySelectorAll('.pr-drill .drill-map').length,
    bomRows: document.querySelectorAll('.pr-bom table.pr-parts tbody tr, .pr-bom .card table tbody tr').length,
    bomTables: document.querySelectorAll('.pr-bom table').length,
    checklistItems: document.querySelectorAll('.pr-checklist .pr-check-item').length,
    doneFig: document.querySelectorAll('.pr-checklist .pr-done-fig svg').length,
    safety: document.querySelectorAll('.pr-checklist .pr-safety').length,
    tools: document.querySelectorAll('.pr-tools .tool-item').length,
    rules: document.querySelectorAll('.pr-tools .rule-item').length,
    fittings: document.querySelectorAll('.pr-fittings .fit-card').length,
    fitQtys: [...document.querySelectorAll('.pr-fittings .fit-qty')].map((e) => e.textContent).join(' '),
    boardLetters: document.querySelectorAll('.pr-bom .pr-board-list .pr-letter').length,
    drillLetters: document.querySelectorAll('.pr-drill .pr-drill-head .pr-letter').length,
    cncNote: document.querySelectorAll('.pr-drill .pr-cnc-note').length,
    ikeaSteps: document.querySelectorAll('.pr-steps .ikea-step').length,
    stepTextParas: document.querySelectorAll('.pr-steps .step-card > p').length,
    stepArrows: document.querySelectorAll('.pr-steps .ikea-arrow').length,
    stepZooms: document.querySelectorAll('.pr-steps .ikea-zoom').length,
    stepRots: document.querySelectorAll('.pr-steps .ikea-rot').length,
    stepAligns: document.querySelectorAll('.pr-steps .ikea-align').length,
    coloredRgb: (() => {
      const bad = [];
      document.querySelectorAll('body.print-doc *').forEach((el) => {
        if (!el.getClientRects().length) return; // ukryte elementy (przyciski podglądu itp.) nie są drukowane
        const cs = getComputedStyle(el);
        const vals = [cs.color, cs.backgroundColor, cs.borderTopColor, cs.borderRightColor, cs.borderBottomColor, cs.borderLeftColor, cs.fill, cs.stroke];
        const nonGray = vals.some((v) => {
          const re = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/g;
          let m; let hit = false;
          while ((m = re.exec(v))) { if (m[4] !== '0' && !(m[1] === m[2] && m[2] === m[3])) hit = true; }
          return hit;
        });
        if (nonGray) bad.push(el.tagName + '.' + (el.className && el.className.baseVal !== undefined ? el.className.baseVal : (el.className || '')) + ' ' + vals.filter((v) => /rgb/.test(v)).join(' | '));
      });
      return bad;
    })()
  }));
  await page.emulateMediaType('print');
  await mkdir(path.dirname(OUT), { recursive: true });
  const safeTitle = CABINET.name.replace(/[<>&]/g, '');
  const footer = '<footer style="width:100%;font-size:7pt;color:#000;font-family:Arial,sans-serif;padding:0 11mm;display:flex;justify-content:space-between;">'
    + '<span>' + safeTitle + ' · Instrukcja składania · rew. ' + REV + ' (do weryfikacji)</span>'
    + '<span>Strona <span class="pageNumber"></span> / <span class="totalPages"></span></span></footer>';
  await page.pdf({ path: OUT, format: 'A4', printBackground: false, preferCSSPageSize: true, displayHeaderFooter: true, headerTemplate: '<span></span>', footerTemplate: footer, timeout: 60000 });
  const st = await stat(OUT);
  let pages = 0;
  try {
    const buf = await readFile(OUT);
    const s = buf.toString('latin1');
    pages = (s.match(/\/Type\s*\/Page[^s]/g) || []).length;
  } catch (e) {}
  console.log('Mebel:', CABINET.name, '|', CABINET.subtitle);
  console.log('BOM:', summary.rows, 'pozycji,', summary.elements, 'elementów,', summary.holeCount, 'otworów na', summary.panelsWithHoles, 'płytach');
  console.log('Okucia:', JSON.stringify(summary.hardware));
  console.log('Pozycje:', summary.names.join(' | '));
  console.log('Dokument:', doc.title, '| kroki:', doc.steps, '(diagramy:', doc.stepDiagrams + ', IKEA:', doc.ikeaSteps + ')', '| przekrój mimośród/konfirmat:', doc.jointCompare, '(płyty:', doc.jointShapes + ')', '| mapy wierceń:', doc.drillMaps, '(' + doc.drillPlates + ' płyt, litery:', doc.drillLetters + ')', '| tabele BOM:', doc.bomTables, '| checklista:', doc.checklistItems);
  console.log('S170 IKEA: narzędzia:', doc.tools, '(zasady:', doc.rules + ')', '| części/okucia:', doc.fittings, '[' + doc.fitQtys + ']', '| litery płyt:', doc.boardLetters, '| nota CNC:', doc.cncNote, '| kroki IKEA:', doc.ikeaSteps, '(akapity:', doc.stepTextParas + ', strzałki:', doc.stepArrows + ', zoom:', doc.stepZooms + ', obrót:', doc.stepRots + ', wyrównanie:', doc.stepAligns + ')', '| gotowe:', doc.doneFig, '| bezpieczeństwo:', doc.safety);
  if (doc.stepTextParas > 0) console.log('  UWAGA: w krokach są akapity tekstu:', doc.stepTextParas);
  console.log('Elementy z kolorem (non-gray):', doc.coloredRgb.length);
  if (doc.coloredRgb.length) console.log('  np.', doc.coloredRgb.slice(0, 6).join(' || '));
  console.log('PDF:', path.relative(ROOT, OUT), '| strony:', pages, '| rozmiar:', Math.round(st.size / 1024) + ' KB');
  if (errors.length) { console.log('Błędy strony:', errors.join(' | ')); code = 1; }
  const ikeaOk = doc.tools >= 7 && doc.rules >= 3 && doc.fittings >= 1 && /×/.test(doc.fitQtys) && doc.boardLetters === summary.rows && doc.drillLetters === doc.drillPlates && doc.cncNote >= 1 && doc.ikeaSteps >= 1 && doc.stepTextParas === 0 && doc.stepArrows >= 1 && doc.stepZooms >= 1 && doc.stepRots >= 1 && doc.stepAligns >= 1 && doc.doneFig >= 1 && doc.safety >= 1;
  if (!doc.stepDiagrams || !doc.drillMaps || !doc.jointCompare || !doc.jointShapes || doc.coloredRgb.length > 0 || !ikeaOk) { console.log('RENDER: FAIL' + (ikeaOk ? '' : ' (S170 IKEA: brak sekcji/rysunków)')); code = 1; } else console.log('RENDER: OK');
} catch (e) {
  console.error('Błąd renderowania PDF:', e && e.stack ? e.stack : e);
  code = 1;
} finally {
  await browser.close();
  srv.close();
}
process.exit(code);
