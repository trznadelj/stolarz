import { readAppSrc } from './app-src.mjs';
// S431: domknięcie audytu BOM/instrukcje:
// (1) grupowanie identycznych płyt ×N domyślnie w liście/HTML/tekście/CSV (nazwy scalane „Bok lewy / Bok prawy ×2”);
//     instrukcja świadomie per-sztuka (nr P1..Pn, litery, mapy wierceń) — bez grupowania w krokach;
// (2) okleina pleców 18 mm: 0/4 (plecy wpuszczone między boki — krawędzie niewidoczne), niższy koszt oklejania.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as bom from '../../public/js/bom.js';
import * as production from '../../public/js/production.js';
import * as i18n from '../../public/js/i18n.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const APP = readAppSrc();
const HTML = read('public/index.html');
const ASM = read('public/js/assembly-standalone.js');
const CORE = read('public/js/cabinet-core.js');
const TPL = read('public/js/templates.js');

function buildSzafka() {
  resetStore(store); i18n.setLang('pl');
  const gid = store.newId('g');
  const tpl = templates.getTemplate('szafka');
  const els = templates.generateFor('szafka', Object.assign({}, tpl.defaults, { materialId: 'm-white18' }));
  els.forEach((e) => { e.groupId = gid; store.state.elements.push(e); });
  store.state.groups = [{ id: gid, name: 'Szafka', memberIds: els.map((e) => e.id) }];
  return els;
}

test('S431 (1): identyczne płyty grupowane ×N domyślnie w liście (widok), HTML, tekście i CSV', () => {
  buildSzafka();
  const b = bom.computeBOM();
  const raw = b.rows;
  const grouped = bom.groupRows(raw);
  assert.ok(grouped.length < raw.length, 'grupowanie redukuje wiersze: ' + raw.length + ' → ' + grouped.length);
  assert.equal(grouped.reduce((s, r) => s + r.qty, 0), raw.length, 'suma ilości się zgadza');
  const rawBefore = raw.map((r) => r.name);
  const g2 = grouped.find((r) => r.qty === 2 && /Bok lewy/.test(r.name));
  assert.ok(g2, '×2 dla płyt o identycznych wymiarach/materiale/okleinie');
  assert.equal(g2.name, 'Bok lewy / Bok prawy', 'scalone różne nazwy pokazują oba człony');
  assert.deepEqual(raw.map((r) => r.name), rawBefore, 'groupRows nie mutuje oryginalnych wierszy');
  // widok (tabela części w panelu BOM) — domyślnie grupowany
  const parts = bom.bomPartsTableHTML();
  assert.equal((parts.match(/class=\"bom-row\"/g) || []).length, grouped.length, 'widok: wiersze jak groupRows');
  assert.equal((parts.match(/class=\"bom-qty\">×2/g) || []).length, 2, 'widok: plakietki ×2');
  assert.ok(parts.includes('Bok lewy / Bok prawy') && parts.includes('Dno / Wierzch'), 'widok: scalone nazwy');
  const partsRaw = bom.bomPartsTableHTML(false);
  assert.equal((partsRaw.match(/class=\"bom-row\"/g) || []).length, raw.length, 'widok per-sztuka po odznaczeniu (false)');
  assert.ok(!partsRaw.includes('bom-qty'), 'per-sztuka bez ×N');
  // HTML (stary widok/eksport)
  const html = bom.bomHTML();
  assert.ok(html.includes('<th>' + i18n.t('bom.qty') + '</th>'), 'HTML domyślnie z kolumną ilości');
  assert.ok(html.includes('Bok lewy / Bok prawy') && html.includes('Dno / Wierzch'), 'HTML domyślnie scalone wiersze');
  const htmlRaw = bom.bomHTML(false);
  assert.ok(!htmlRaw.includes('<th>' + i18n.t('bom.qty') + '</th>'), 'HTML(false): bez grupowania');
  // tekst
  const txt = bom.bomText();
  assert.ok(txt.includes('Bok lewy / Bok prawy ×2'), 'tekst: „nazwa ×2”');
  assert.ok(txt.includes('Dno / Wierzch ×2'), 'tekst: „Dno / Wierzch ×2”');
  assert.equal(txt.split('\n').filter((l) => /^Płyta: Bok lewy/.test(l)).length, 1, 'tekst bez duplikatów wierszy');
  const txtRaw = bom.bomText(false);
  assert.ok(!/×2/.test(txtRaw), 'tekst(false): per-sztuka');
  assert.equal(txtRaw.split('\n').filter((l) => /^Płyta: (Bok lewy|Bok prawy)/.test(l)).length, 2, 'per-sztuka: osobne wiersze');
  // CSV
  const csv = bom.bomCSV();
  assert.equal(csv.split('\n').filter((l) => l.startsWith('2;Płyta;')).length, 2, 'CSV domyślnie: ilość=2 w jednym wierszu');
  assert.ok(!/^1;Płyta;Bok lewy;/m.test(csv), 'CSV: brak osobnego wiersza Boku lewego');
  const csvRaw = bom.bomCSV(false);
  assert.ok(/^1;Płyta;Bok lewy;/m.test(csvRaw) && /^1;Płyta;Bok prawy;/m.test(csvRaw), 'CSV(false): per-sztuka');
  // UI: checkbox „Grupuj identyczne (ilość)” zaznaczony domyślnie; app przekazuje stan do widoku/tekstu/CSV
  assert.ok(HTML.includes('<input type="checkbox" id="bom-group" checked>'), 'checkbox grupowania domyślnie ON');
  assert.ok(APP.includes("bom.bomPartsTableHTML($('bom-group') && $('bom-group').checked, scope)"), 'widok używa checkboxa');
  assert.ok(APP.includes("bom.bomText($('bom-group').checked, scope, readOfferForm())") && APP.includes("bom.bomCSV($('bom-group').checked, scope, readOfferForm())"), 'kopiowanie/CSV wg checkboxa');
});

test('S431 (1b): groupRows scala tylko naprawdę identyczne płyty (różny obrys poly / łączenia nie są scalane)', () => {
  resetStore(store); i18n.setLang('pl');
  const mat = store.state.materials[0].id;
  const mk = (poly, extra) => {
    const e = store.newPanel(Object.assign({ name: 'Trapez', width: 1000, height: 600, thickness: 18, materialId: mat, poly, edgeBanding: { top: true, bottom: true, left: true, right: true } }, extra || {}));
    e.transform = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
    store.state.elements.push(e); return e;
  };
  const TRI = [[-500, -300], [500, -300], [300, 300], [-300, 300]];
  mk(TRI); mk(TRI);
  assert.equal(bom.groupRows(bom.computeBOM().rows).length, 1, 'identyczne trapezy ×2 → jeden wiersz');
  resetStore(store); i18n.setLang('pl');
  const mat2 = store.state.materials[0].id;
  const mk2 = (poly) => { const e = store.newPanel({ name: 'Trapez', width: 1000, height: 600, thickness: 18, materialId: mat2, poly, edgeBanding: { top: true, bottom: true, left: true, right: true } }); e.transform = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }; store.state.elements.push(e); };
  mk2(TRI); mk2([[-500, -300], [500, -300], [100, 300], [-300, 300]]);
  assert.equal(bom.groupRows(bom.computeBOM().rows).length, 2, 'różne obrysy poly (to samo bbox) nie są scalane — polyKey');
  // różne łączenia blatu (monolith) też nie
  const rows = [
    { kind: 'Blat', name: 'Blat L', w: 2000, h: 600, t: 38, mat: 'Kamień', grain: '—', edges: '—', furniture: 'Kuchnia', shape: 'L', joints: ['A-B'] },
    { kind: 'Blat', name: 'Blat L', w: 2000, h: 600, t: 38, mat: 'Kamień', grain: '—', edges: '—', furniture: 'Kuchnia', shape: 'L', joints: ['A-B', 'B-C'] },
    { kind: 'Blat', name: 'Blat L', w: 2000, h: 600, t: 38, mat: 'Kamień', grain: '—', edges: '—', furniture: 'Kuchnia', shape: 'L', joints: ['A-B', 'B-C'] }
  ];
  const gr = bom.groupRows(rows);
  assert.equal(gr.length, 2, 'inne łączenia = inna pozycja');
  assert.equal(gr.find((r) => r.qty === 2).name, 'Blat L');
});

test('S431 (1c): instrukcja zostaje per-sztuka (świadomie: nr P1..Pn, litery, mapy wierceń) — bez grupowania w krokach', () => {
  assert.ok(APP.includes("localStorage.setItem('stolarz_assembly_data', JSON.stringify({ name: store.state.name || '', rows: b.rows,"), 'instrukcja dostaje surowe wiersze (per-sztuka)');
  assert.ok(!/groupRows/.test(APP.slice(APP.indexOf("localStorage.setItem('stolarz_assembly_data'") - 200, APP.indexOf("localStorage.setItem('stolarz_assembly_data'") + 300)), 'bez groupRows przy eksporcie do instrukcji');
  assert.ok(!ASM.includes('groupRows'), 'assembly-standalone nie grupuje wierszy w krokach');
  assert.ok(ASM.includes('rows.forEach(function (r, i) { if (!r.nr) r.nr =') && ASM.includes("'<tr><td>' + esc(r.nr) + '</td><td>' + esc(r.name)"), 'tabela płyt w instrukcji per-sztuka (P1..Pn, litery)');
  const b = bom.computeBOM();
  assert.equal(b.rows.length, bom.computeBOM().rows.length);
});

test('S431 (2): okleina pleców 18 mm — 0/4 (krawędzie niewidoczne między bokami), niższy koszt oklejania', () => {
  // źródła: plecy (backBoard) bez EB_ALL
  assert.ok(CORE.includes("const backEl = tplPanel(tr('n.back'), innerW, innerH, t, matId, 0, 0, -d / 2 + t / 2, 0, 0, 0, ebNone);"), 'boxCabinet: plecy 0/4 (ebNone)');
  assert.ok(!/tr\('n\.back'\)[^\n]*EB_ALL/.test(TPL), 'templates.js: żadne plecy z EB_ALL');
  assert.ok(!/tr\('n\.back'\)[^\n]*ebAll/.test(CORE), 'cabinet-core: żadne plecy z ebAll');
  // wszystkie szablony z plecami z płyty (backBoard): 0/4
  const kinds = [...new Set(templates.TEMPLATES.map((t) => t.kind))];
  let withBack = 0;
  for (const kind of kinds) {
    resetStore(store);
    const tpl = templates.getTemplate(kind);
    if (!tpl) continue;
    let els = [];
    try { els = templates.generateFor(kind, Object.assign({}, tpl.defaults, { materialId: 'm-white18' })); } catch (e) { continue; }
    const backs = els.filter((e) => e && e.backBoard);
    if (!backs.length) continue;
    withBack++;
    backs.forEach((bk) => {
      assert.equal(bk.edgeBanding.top || bk.edgeBanding.bottom || bk.edgeBanding.left || bk.edgeBanding.right, false, kind + ': plecy bez okleiny (0/4) — ' + JSON.stringify(bk.edgeBanding));
    });
  }
  // S592 (K-18): kuchenne typy (slupki, narozne, slepy, lodowka podblatowa) przeszly na MDF 3 mm — zostalo 16 szablonow z plecami z płyty 18 mm
  assert.ok(withBack >= 15, 'co najmniej ~15 szablonów z plecami z płyty (po K-18): ' + withBack);
  // BOM szafki: wiersz pleców bez okleiny, koszt oklejania bez krawędzi pleców
  buildSzafka();
  const b = bom.computeBOM();
  const backRow = b.rows.find((r) => /^Tył$/.test(r.name) && r.elType === 'panel');
  assert.ok(backRow, 'wiersz pleców w BOM');
  assert.equal(backRow.edges, '—', 'BOM: okleina pleców „—”');
  assert.deepEqual(backRow.edgeBanding, { top: false, bottom: false, left: false, right: false });
  let mm = 0;
  b.rows.forEach((r) => { const eb = r.edgeBanding || {}; if (eb.top) mm += r.w; if (eb.bottom) mm += r.w; if (eb.left) mm += r.h; if (eb.right) mm += r.h; });
  const labor = bom.pricingTotals().laborItems || [];
  const edge = labor.find((it) => it.key === 'edge');
  assert.ok(edge, 'robocizna oklejania w wycenie');
  assert.ok(Math.abs(edge.qty - mm / 1000) < 0.02, 'mb oklejania = suma krawędzi wierszy (bez pleców): ' + edge.qty + ' vs ' + mm / 1000);
  const backM = (backRow.w + backRow.h) * 2 / 1000; // 4 krawędzie pleców, gdyby były oklejane 4/4
  assert.ok(backM > 2, 'plecy szafki mają >2 mb krawędzi: ' + backM);
  assert.ok(edge.qty < mm / 1000 + 0.5 && edge.qty <= 8.72, 'koszt oklejania bez 4/4 pleców: ' + edge.qty + ' mb');
  const ebHtml = production.edgeBandHTMLFromRows(b.rows);
  assert.ok(!/Plecy|Tył/.test(ebHtml), 'zestawienie oklejania nie wymienia pleców');
  // inne płyty nadal okleinowane (nie wyłączono okleiny globalnie)
  assert.ok(b.rows.some((r) => r.elType === 'panel' && r.edgeBanding && (r.edgeBanding.top || r.edgeBanding.left)), 'boki/dna nadal mają okleinę');
});

test('S431: i18n i limity plików', () => {
  i18n.setLang('pl');
  assert.equal(i18n.checkI18nParity().ok, true, 'parytet i18n PL/EN');
  assert.ok(TPL.split('\n').length < 2400, 'templates.js < 2400 (' + TPL.split('\n').length + ')');
  assert.ok(readAppSrc().split('\n').length < 5400, 'app.js < 5400');
  assert.ok(read('public/js/scene.js').split('\n').length < 5100, 'scene.js < 5100');
});
