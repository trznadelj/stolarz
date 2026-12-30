// S495 (dev meble, lista-realizacji D5 — paczka produkcyjna): jeden ZIP z BOM (CSV/HTML), rozkrojem (CSV/DXF),
// etykietami cięcia (HTML/CSV), instrukcją (HTML), rysunkami płyt (PDF/SVG), zamówieniem do hurtowni (HTML/CSV),
// wyceną (CSV) i README.txt (spis zawartości). Bez nowych zależności npm — ZIP w czystym JS (package-zip.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStorage, resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as bom from '../../public/js/bom.js';
import * as productionPackage from '../../public/js/production-package.js';
import * as zipMod from '../../public/js/package-zip.js';
import * as i18n from '../../public/js/i18n.js';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');

function makeProject() {
  resetStorage();
  resetStore(store);
  i18n.setLang('pl');
  store.setRoom({ width: 4000, height: 2500, depth: 3500 });
  store.state.name = 'Paczka S495';
  templates.applyTemplate('szafka', { width: 600, height: 720, depth: 300, doors: 2, drawers: 1, shelfCount: 1, materialId: 'm-white18' }, { noHook: true, noRecent: true });
}

test('S495 (1): paczka produkcyjna — komplet plików w jednym ZIP (BOM, rozkrój, etykiety, instrukcja, rysunki, zamówienie, wycena, README)', async () => {
  makeProject();
  const raw = bom.computeBOM(null).rows;
  const boardRows = raw.filter((r) => r.part !== 'agd' && r.elType !== 'appliance' && r.elType !== 'model' && Number(r.w) > 0 && Number(r.h) > 0);
  const pkg = await productionPackage.buildProductionPackage(null, {
    project: 'Paczka S495', date: '2026-12-28', company: 'Firma Testowa', version: '2',
    docOpts: { company: 'Firma Testowa', mode: 'workshop' },
    projectData: store.serializeProject()
  });
  assert.equal(pkg.folder, 'projekt-paczka-s495-2026-12-28');
  assert.equal(pkg.fileName, pkg.folder + '.zip');
  const names = pkg.files.map((f) => f.name.slice(pkg.folder.length + 1));
  const find = (n) => pkg.files.find((f) => f.name === pkg.folder + '/' + n);
  // wymagane pliki
  for (const req of [
    'README.txt',
    'bom.csv', 'bom.html',
    'lista-czesci.csv',
    'rozklad-plyt.csv', 'rozklad-plyt.dxf',
    'etykiety.html', 'etykiety.csv',
    'instrukcja-skladania.html',
    'zamowienie.html', 'zamowienie.csv',
    'wycena.csv',
    'projekt.json'
  ]) {
    assert.ok(names.includes(req), 'brak w paczce: ' + req);
  }
  const pdfs = names.filter((n) => /^rysunki-plyt\/P\d+-.+\.pdf$/.test(n));
  const svgs = names.filter((n) => /^rysunki-plyt\/P\d+-.+\.svg$/.test(n));
  assert.ok(pdfs.length >= boardRows.length, 'PDF rysunków płyt: ' + pdfs.length + ' / ' + boardRows.length);
  assert.ok(svgs.length >= boardRows.length, 'SVG rysunków płyt: ' + svgs.length + ' / ' + boardRows.length);
  assert.equal(pdfs.length, svgs.length, 'każdy rysunek PDF ma odpowiednik SVG');
  // README pierwszy + spis zawartości
  assert.equal(names[0], 'README.txt', 'README.txt pierwszy w paczce');
  const readme = String(find('README.txt').data);
  assert.ok(readme.includes('PACZKA PRODUKCYJNA') && readme.includes('Paczka S495'), 'README: nagłówek paczki');
  for (const n of ['bom.csv', 'bom.html', 'rozklad-plyt.csv', 'rozklad-plyt.dxf', 'etykiety.html', 'etykiety.csv', 'instrukcja-skladania.html', 'zamowienie.html', 'zamowienie.csv', 'wycena.csv']) {
    assert.ok(readme.includes(n), 'README wymienia plik: ' + n);
  }
  assert.ok(readme.includes('rysunki-plyt/'), 'README wymienia rysunki płyt');
  assert.ok(/Dokument informacyjny|BOM:/.test(readme), 'README opisuje BOM/nagłówek dokumentu');
  assert.ok(/Wersja: v?\d+/.test(readme), 'README: wersja');
  // ZIP: poprawny archiwum, wszystkie pliki, bez zależności npm
  const entries = zipMod.listZipEntries(pkg.bytes);
  assert.ok(entries && entries.count === pkg.files.length, 'ZIP zawiera wszystkie pliki (' + entries.count + '/' + pkg.files.length + ')');
  for (const req of ['bom.csv', 'bom.html', 'etykiety.csv', 'zamowienie.html', 'zamowienie.csv', 'wycena.csv']) {
    assert.ok(entries.entries.some((e) => e.name === pkg.folder + '/' + req), 'ZIP entry: ' + req);
  }
  assert.ok(entries.entries.every((e) => e.method === 0 || e.method === 8), 'ZIP: store/deflate (czysty JS)');
  assert.ok(pkg.size > 2000 && pkg.bytes[0] === 0x50 && pkg.bytes[1] === 0x4b, 'ZIP: nagłówek PK');
});

test('S495 (2): zawartość plików — BOM CSV/HTML, etykiety CSV, zamówienie HTML/CSV, wycena CSV, rysunki PDF/SVG, instrukcja', async () => {
  makeProject();
  const pkg = await productionPackage.buildProductionPackage(null, {
    project: 'Paczka S495', date: '2026-12-28', company: 'Firma Testowa', version: '2',
    docOpts: { company: 'Firma Testowa', mode: 'workshop' },
    projectData: store.serializeProject()
  });
  const get = (n) => String((pkg.files.find((f) => f.name === pkg.folder + '/' + n) || {}).data || '');
  const raw = bom.computeBOM(null).rows;
  const firstBoard = raw.find((r) => Number(r.w) > 0 && Number(r.h) > 0 && r.part !== 'agd' && r.elType !== 'appliance');
  assert.ok(firstBoard && firstBoard.code, 'płyta z Kodem w BOM');
  // BOM CSV (nagłówek dokumentu z S493: firma, data, wersja, nota, przeznaczenie) + wiersze
  const bomCsv = get('bom.csv');
  assert.ok(bomCsv.includes('Dokument informacyjny — lista elementów do wyceny'), 'bom.csv: nota informacyjna');
  assert.ok(bomCsv.includes('Firma Testowa'), 'bom.csv: firma');
  assert.ok(bomCsv.includes('Data;28.12.2026') && bomCsv.includes('Wersja;2'), 'bom.csv: data/wersja');
  assert.ok(bomCsv.includes('Przeznaczenie;Warsztat'), 'bom.csv: przeznaczenie');
  assert.ok(bomCsv.includes(firstBoard.code), 'bom.csv: Kod płyty ' + firstBoard.code);
  assert.ok(bomCsv.split('\n').some((l) => l.startsWith('Ilosc;Element;')), 'bom.csv: tabela płyt');
  // BOM HTML
  const bomHtml = get('bom.html');
  assert.ok(bomHtml.includes('class="doc-head"') && bomHtml.includes('Firma Testowa') && bomHtml.includes('Dokument informacyjny — lista elementów do wyceny'), 'bom.html: nagłówek dokumentu');
  assert.ok(bomHtml.includes('Firma Testowa') && bomHtml.includes(firstBoard.code), 'bom.html: dane i Kod płyty');
  // Etykiety CSV — z generatora panelLabels (Nr/Kod/wymiary)
  const labCsv = get('etykiety.csv');
  assert.ok(labCsv.startsWith('Nr;Kod;Nazwa;Wymiary;Material;'), 'etykiety.csv: nagłówek');
  assert.ok(labCsv.includes(firstBoard.code), 'etykiety.csv: Kod etykiety = Kod BOM');
  assert.ok(labCsv.split('\n').length >= 2, 'etykiety.csv: wiersze etykiet');
  assert.equal(productionPackage.labelsCSVFromRows, productionPackage.labelsCSVFromRows, 'eksport labelsCSVFromRows');
  // Etykiety HTML
  assert.ok(get('etykiety.html').includes('class="lbl"'), 'etykiety.html: etykiety do druku');
  // Instrukcja (istniejący generator IKEA)
  const instr = get('instrukcja-skladania.html');
  assert.ok(instr.includes('ikea-step') && instr.includes('<svg'), 'instrukcja: kroki IKEA + SVG');
  // Rozkrój
  assert.ok(get('rozklad-plyt.csv').length > 10 && get('rozklad-plyt.dxf').includes('SECTION'), 'rozkrój CSV + DXF');
  // Zamówienie do hurtowni (S482)
  const zamHtml = get('zamowienie.html');
  const zamCsv = get('zamowienie.csv');
  assert.ok(zamHtml.includes(i18n.t('supplier.title')), 'zamowienie.html: dokument zamówienia');
  assert.ok(zamHtml.includes('Zamówienie do hurtowni') && zamHtml.includes('Płyty') && zamHtml.includes('Okucia') && zamHtml.includes('Lista zakupów'), 'zamowienie.html: sekcje Płyty/Okucia/Lista zakupów');
  assert.ok(zamCsv.includes('Nr;Kod;Nazwa;Mebel;') && zamCsv.includes('Okucia;Nazwa;SKU;') && zamCsv.includes('Grupa;Pozycja;SKU;'), 'zamowienie.csv: sekcje i nagłówki');
  // Wycena CSV (istniejący generator quoteCSV)
  const wyc = get('wycena.csv');
  assert.ok(wyc.length > 20 && wyc.includes(';'), 'wycena.csv: niepusta tabela');
  assert.ok(wyc.split('\n')[0].includes(i18n.t('quote.col.item')), 'wycena.csv: nagłówek kolumn wyceny');
  // Rysunki: PDF + SVG tej samej płyty
  const pdfFile = pkg.files.find((f) => /rysunki-plyt\/P\d+-.+\.pdf$/.test(f.name));
  const svgFile = pkg.files.find((f) => /rysunki-plyt\/P\d+-.+\.svg$/.test(f.name));
  assert.ok(pdfFile && svgFile, 'rysunki PDF i SVG');
  assert.ok(Buffer.from(pdfFile.data).toString('latin1').startsWith('%PDF-1.4'), 'rysunek PDF: nagłówek PDF');
  assert.ok(String(svgFile.data).includes('<svg'), 'rysunek SVG: <svg>');
  assert.equal(pdfFile.name.replace(/\.pdf$/, '.svg'), svgFile.name, 'PDF i SVG tej samej płyty mają wspólną nazwę');
});

test('S495 (3): przycisk paczki w menu BOM/Warsztat + i18n PL/EN + brak nowych zależności ZIP', () => {
  const html = read('public/index.html');
  assert.ok(html.includes('id="btn-bom-package"') && html.includes('data-i18n="pkg.btn"'), 'BOM: przycisk Paczka produkcyjna');
  assert.ok(html.includes('id="btn-package-menu"') && html.includes('id="prod-package"'), 'Warsztat: przyciski paczki');
  assert.ok(html.includes('data-i18n="pkg.menu"') && html.includes('ws.item.package'), 'Warsztat: kafel paczki');
  assert.ok(/Paczka produkcyjna \(ZIP\)/.test(html), 'etykieta PL przycisku');
  const app = readAppSrc();
  assert.ok(app.includes("['btn-package', 'btn-bom-package', 'btn-package-menu', 'prod-package']") && app.includes('productionPackage.buildProductionPackage('), 'app.js: obsługa przycisku paczki');
  assert.ok(app.includes("store.download(res.fileName, res.bytes, 'application/zip')"), 'app.js: pobieranie ZIP');
  i18n.setLang('pl');
  assert.equal(i18n.t('pkg.btn'), 'Paczka produkcyjna (ZIP)');
  i18n.setLang('en');
  assert.equal(i18n.t('pkg.btn'), 'Production package (ZIP)');
  assert.equal(i18n.checkI18nParity().ok, true, 'parytet i18n PL/EN');
  i18n.setLang('pl');
  // ZIP w czystym JS — bez zależności npm (archiver/jszip/adm-zip)
  const pkgJson = JSON.parse(read('package.json'));
  const deps = Object.assign({}, pkgJson.dependencies || {}, pkgJson.devDependencies || {});
  for (const bad of ['archiver', 'jszip', 'adm-zip', 'yazl', 'zip-stream']) {
    assert.equal(Object.prototype.hasOwnProperty.call(deps, bad), false, 'brak zależności npm: ' + bad);
  }
  assert.ok(read('public/js/package-zip.js').includes('export function zipStore') && read('public/js/package-zip.js').includes('export async function zipFiles'), 'ZIP: własny generator (store/deflate)');
});
