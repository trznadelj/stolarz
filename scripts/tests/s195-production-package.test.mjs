import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as bom from '../../public/js/bom.js';
import * as production from '../../public/js/production.js';
import * as productionPackage from '../../public/js/production-package.js';
import * as zipMod from '../../public/js/package-zip.js';
import * as measurement from '../../public/js/measurement.js';
import * as versioning from '../../public/js/versioning.js';
import * as i18n from '../../public/js/i18n.js';
import { resetStore } from './helpers.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');

function buildKitchen() {
  resetStore(store);
  templates.applyTemplate('szafka-kuchenna', { width: 600, height: 720, depth: 560, doors: 2, drawers: 0, shelfCount: 1 });
  return bom.computeBOM();
}

test('S195: etykiety płyt — ilość, kod, arkusz zbiorczy', () => {
  i18n.setLang('pl');
  const b = buildKitchen();
  const labels = production.panelLabelsFromRows(b.rows, { project: 'Kuchnia Testowa', date: '2026-12-23' });
  assert.ok(labels.length >= 4);
  for (const l of labels) {
    assert.ok(l.nr.startsWith('P'), 'numer P#: ' + l.nr);
    assert.equal(l.qty, 1);
    assert.ok(l.dimsText.endsWith('mm'));
    assert.ok(l.material.length > 0);
    assert.ok(l.edges.length > 0);
    assert.ok(l.code.length > 0);
    assert.ok(l.barcodeSVG.startsWith('<svg'));
  }
  const doc = production.panelLabelsHTMLFromRows(b.rows, { project: 'Kuchnia Testowa', date: '2026-12-23' });
  assert.ok(doc.includes('class="lbl"'));
  assert.ok(doc.includes('class="lbl-sum"'), 'brak wykazu zbiorczego');
  assert.ok(doc.includes(i18n.t('prod.labelsSummary')));
  assert.ok(doc.includes(i18n.t('prod.label.qty')));
  assert.ok(doc.includes('P1') && doc.includes('P2'));
  assert.ok(doc.includes('@page'));
  assert.ok(doc.includes('window.print()'));
  // każda etykieta ma komplet danych i kod ASCII
  assert.ok((doc.match(/class="lbl"/g) || []).length === labels.length);
});

test('S195: PDF rysunku płyty — nagłówek, strony, xref i brak NaN', () => {
  const b = buildKitchen();
  const row = b.rows.find((r) => r.elType === 'panel' && r.holes && r.holes.length);
  assert.ok(row, 'brak płyty z otworami');
  const pdf = productionPackage.panelDrawingPdf(row);
  assert.ok(pdf instanceof Uint8Array);
  const s = Buffer.from(pdf).toString('latin1');
  assert.ok(s.startsWith('%PDF-1.4'));
  assert.ok(s.trimEnd().endsWith('%%EOF'));
  assert.ok(s.includes('/Type /Page'));
  assert.ok(!s.includes('NaN') && !s.includes('Infinity'));
  assert.ok(/[^\x00-\x7F]/.test(s) === false, 'PDF tekst powinien być ASCII (WinAnsi/Helvetica)');
  // xref: każdy offset wskazuje na "N 0 obj"
  const m = /startxref\n(\d+)\n%%EOF/.exec(s);
  assert.ok(m, 'brak startxref');
  const xrefOff = Number(m[1]);
  assert.equal(s.slice(xrefOff, xrefOff + 4), 'xref');
  const xrefBlock = s.slice(xrefOff, s.indexOf('trailer', xrefOff));
  const lines = xrefBlock.split('\n');
  const count = Number(lines[1].trim().split(/\s+/)[1]);
  for (let i = 1; i < count; i++) {
    const line = lines[2 + i];
    const off = Number(line.slice(0, 10));
    assert.ok(off > 0, 'offset ' + i);
    assert.ok(s.slice(off).startsWith(i + ' 0 obj'), 'xref ' + i + ' -> ' + s.slice(off, off + 20));
  }
  assert.ok(/trailer\n<< \/Size \d+ \/Root 1 0 R >>/.test(s));
});

test('S195: ZIP — CRC32, nagłówki, wpisy i pakiet produkcyjny', async () => {
  assert.equal(zipMod.crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
  const small = zipMod.zipStore([
    { name: 'a.txt', data: 'hello' },
    { name: 'folder/b.txt', data: 'żółć' }
  ], { date: new Date(2026, 11, 23, 12, 0, 0) });
  assert.equal(small[0], 0x50); assert.equal(small[1], 0x4b); assert.equal(small[2], 0x03); assert.equal(small[3], 0x04);
  const list = zipMod.listZipEntries(small);
  assert.ok(list);
  assert.equal(list.count, 2);
  assert.deepEqual(list.entries.map((e) => e.name), ['a.txt', 'folder/b.txt']);
  assert.equal(list.entries[0].size, 5);
  const eocd = Buffer.from(small).lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  assert.ok(eocd > 0);

  const zipped = await zipMod.zipFiles(small.length ? [
    { name: 'one.txt', data: 'one one one one' },
    { name: 'two.txt', data: 'two two two two' }
  ] : [], { date: new Date(2026, 11, 23) });
  const zl = zipMod.listZipEntries(zipped);
  assert.equal(zl.count, 2);
  assert.ok(zipped.length < small.length + 200);
  assert.ok(zl.entries.every((e) => e.method === 0 || e.method === 8));

  const b = buildKitchen();
  const pkg = await productionPackage.buildProductionPackage(null, {
    project: 'Kuchnia Testowa', date: '2026-12-23', bom: b, projectData: store.serializeProject()
  });
  assert.equal(pkg.folder, 'projekt-kuchnia-testowa-2026-12-23');
  assert.equal(pkg.fileName, 'projekt-kuchnia-testowa-2026-12-23.zip');
  const names = pkg.files.map((f) => f.name.slice(pkg.folder.length + 1));
  for (const req of ['README.txt', 'etykiety.html', 'lista-czesci.csv', 'instrukcja-skladania.html', 'rozklad-plyt.dxf', 'rozklad-plyt.csv', 'projekt.json']) {
    assert.ok(names.includes(req), 'brak ' + req);
  }
  assert.ok(names.filter((n) => /^rysunki-plyt\/P\d+-.+\.pdf$/.test(n)).length >= 4);
  assert.ok(names.filter((n) => n.endsWith('.pdf')).every((n) => n.startsWith('rysunki-plyt/')));
  const entries = zipMod.listZipEntries(pkg.bytes);
  assert.ok(entries && entries.count === pkg.files.length);
  assert.ok(entries.entries.some((e) => e.name.endsWith('etykiety.html')));
  assert.ok(pkg.size > 1000);
  // instrukcja używa istniejącego generatora IKEA (SVG kroków)
  const instr = pkg.files.find((f) => f.name.endsWith('instrukcja-skladania.html')).data;
  assert.ok(instr.includes('ikea-step') && instr.includes('<svg'));
});

test('S195: karta pomiaru — formularz, zapis pól, wydruk i CSV', () => {
  i18n.setLang('pl');
  let d = measurement.emptyMeasurement();
  assert.equal(measurement.measurementHasData(d), false);
  d = measurement.setField(d, 'measuredBy', 'Jan Stolarz');
  d = measurement.setField(d, 'date', '2026-12-23');
  d = measurement.setField(d, 'width.0', '3200');
  d = measurement.setField(d, 'width.1', '3198');
  d = measurement.setField(d, 'depth.0', '4100');
  d = measurement.setField(d, 'height.0', '2600');
  d = measurement.setField(d, 'slopes', 'skos 40°');
  d = measurement.addOpening(d);
  d = measurement.setField(d, 'openings.0.type', 'window');
  d = measurement.setField(d, 'openings.0.width', '1200');
  d = measurement.setField(d, 'openings.0.height', '1400');
  d = measurement.setField(d, 'openings.0.sill', '900');
  d = measurement.setField(d, 'water', 'wod-kan w narożniku');
  d = measurement.setField(d, 'power', 'gniazdo 230V');
  d = measurement.setField(d, 'notes', 'surowy tynk');
  assert.equal(measurement.measurementHasData(d), true);
  const norm = measurement.normalizeMeasurement(JSON.parse(JSON.stringify(d)));
  assert.deepEqual(norm.width, ['3200', '3198', '']);
  assert.equal(norm.openings.length, 1);
  const form = measurement.measurementFormHTML(d, {});
  assert.ok(form.includes('data-mfield="width.0"'));
  assert.ok(form.includes('value="3200"'));
  assert.ok(form.includes('data-mfield="openings.0.width"'));
  assert.ok(form.includes('data-meas-add="opening"'));
  assert.ok(form.includes('data-meas-del="0"'));
  const roForm = measurement.measurementFormHTML(d, { readonly: true });
  assert.ok(roForm.includes('disabled'));
  assert.ok(!roForm.includes('data-meas-add'));
  const html = measurement.measurementPrintHTML(d, { project: 'Kuchnia Testowa' });
  assert.ok(html.startsWith('<!doctype html>'));
  assert.ok(html.includes(i18n.t('meas.title')));
  assert.ok(html.includes('3200') && html.includes('1200') && html.includes('1400'));
  assert.ok(html.includes(i18n.t('meas.by')) && html.includes(i18n.t('meas.sign')));
  assert.ok(html.includes('window.print()'));
  const csv = measurement.measurementCSV(d, { project: 'Kuchnia Testowa' });
  assert.ok(csv.includes('Kuchnia Testowa'));
  assert.ok(csv.includes('3200') && csv.includes('3198'));
  assert.ok(csv.includes('wod-kan w narożniku'));
  assert.ok(csv.includes('Okno') || csv.includes('window') || csv.includes('Okno'));
  const d2 = measurement.removeOpening(d, 0);
  assert.equal(d2.openings.length, 0);
  assert.equal(measurement.setField(d, 'openings.0.type', 'door').openings[0].type, 'door');
});

test('S195: wersjonowanie — zatwierdzenie, hash, edycja podbija wersję', () => {
  resetStore(store);
  templates.applyTemplate('szafka-kuchenna', { width: 600, height: 720, depth: 560, doors: 2, drawers: 0, shelfCount: 1 });
  const data = store.serializeProject();
  const meta0 = versioning.ensureMeta(data, { now: '2026-12-23T10:00:00.000Z' });
  assert.equal(meta0.version, 1);
  assert.equal(meta0.status, 'draft');
  assert.ok(meta0.createdAt);
  const ap = versioning.approveVersion(data, { author: 'Jan', now: '2026-12-23T10:05:00.000Z' });
  assert.equal(ap.changed, true);
  assert.equal(ap.version, 1);
  assert.equal(ap.meta.status, 'approved');
  assert.match(ap.meta.hash, /^[0-9a-f]{16}$/);
  assert.equal(ap.meta.approvedBy, 'Jan');
  assert.equal(ap.meta.history.length, 1);
  assert.equal(versioning.verifyVersion(data), true);
  // ponowne zatwierdzenie bez zmian nie dubluje historii
  const ap2 = versioning.approveVersion(data, { author: 'Jan' });
  assert.equal(ap2.changed, false);
  assert.equal(ap2.meta.history.length, 1);
  // edycja po zatwierdzeniu -> v2 + szkic
  const ed = versioning.noteEdit(data, { now: '2026-12-23T10:10:00.000Z' });
  assert.equal(ed.changed, true);
  assert.equal(ed.bumped, true);
  assert.equal(data.versioning.version, 2);
  assert.equal(data.versioning.status, 'draft');
  assert.equal(data.versioning.hash, '');
  assert.equal(data.versioning.approvedAt, null);
  assert.equal(versioning.verifyVersion(data), null);
  // kolejna edycja w szkicu nie podbija numeru
  const ed2 = versioning.noteEdit(data, { now: '2026-12-23T10:11:00.000Z' });
  assert.equal(ed2.changed, false);
  assert.equal(data.versioning.version, 2);
  // zatwierdzenie v2
  const ap3 = versioning.approveVersion(data, { author: 'Jan', now: '2026-12-23T10:12:00.000Z' });
  assert.equal(ap3.version, 2);
  assert.equal(ap3.meta.history.length, 2);
  assert.equal(versioning.verifyVersion(data), true);
  assert.ok(versioning.versionLabel(data.versioning).includes('v2'));
  assert.equal(versioning.normalizeMeta(null).status, 'draft');
  // zmiana treści bez noteEdit wykrywana przez verifyVersion
  data.elements[0].width += 1;
  assert.equal(versioning.verifyVersion(data), false);
});

test('S195: blokada edycji w trybie read-only (store)', () => {
  resetStore(store);
  templates.applyTemplate('szafka-kuchenna', { width: 600, height: 720, depth: 560, doors: 2, drawers: 0, shelfCount: 1 });
  assert.equal(store.isReadOnly(), false);
  const before = store.undoStack.length;
  store.pushUndo('test');
  assert.equal(store.undoStack.length, before + 1);
  store.setReadOnly(true);
  try {
    assert.equal(store.isReadOnly(), true);
    const n = store.undoStack.length;
    store.pushUndo('blokada');
    assert.equal(store.undoStack.length, n, 'pushUndo w read-only nie zapisuje historii');
    store.undo();
    assert.equal(store.undoStack.length, n, 'undo w read-only nic nie robi');
  } finally {
    store.setReadOnly(false);
  }
  assert.equal(store.isReadOnly(), false);
});

test('S195: link read-only — kompaktowy kod, parse i limit długości', async () => {
  resetStore(store);
  templates.applyTemplate('szafka-kuchenna', { width: 600, height: 720, depth: 560, doors: 2, drawers: 0, shelfCount: 1 });
  const data = store.serializeProject();
  data.name = 'Kuchnia Żółć';
  const payload = await versioning.encodeProjectPayload(data);
  assert.match(payload, /^[zr][A-Za-z0-9_-]+$/);
  const dec = await versioning.decodeProjectPayload(payload);
  assert.equal(dec.name, 'Kuchnia Żółć');
  assert.equal(dec.elements.length, data.elements.length);
  const res = await versioning.buildReadOnlyUrl('https://example.com/app/index.html?share=x#old', data, { slug: 'kuchnia' });
  assert.equal(res.ok, true);
  assert.ok(res.url.startsWith('https://example.com/app/index.html?project=kuchnia#p='));
  assert.ok(!res.url.includes('?share='));
  assert.equal(versioning.isReadOnlyLocation('?project=kuchnia', '#' + res.url.split('#')[1]), true);
  const parsed = versioning.parseReadOnlyLocation('?project=kuchnia', '#' + res.url.split('#')[1]);
  assert.equal(parsed.project, 'kuchnia');
  assert.ok(parsed.payload.length > 20);
  const decoded = await versioning.decodeReadOnlyLocation('?project=kuchnia', '#' + res.url.split('#')[1]);
  assert.equal(decoded.data.name, 'Kuchnia Żółć');
  assert.equal(versioning.parseReadOnlyLocation('', ''), null);
  assert.equal(versioning.parseReadOnlyLocation('?project=x', '').hasPayload, false);
  // limit długości -> fallback
  const long = await versioning.buildReadOnlyUrl('https://example.com/app/', data, { slug: 'kuchnia', maxLength: 60 });
  assert.equal(long.ok, false);
  assert.equal(long.reason, 'too-long');
  assert.ok(long.length > long.max);
  assert.ok(long.url.includes('?project=kuchnia#p='));
  // bardzo długi projekt: link przekracza domyślny limit, nie rzuca wyjątku
  const big = JSON.parse(JSON.stringify(data));
  big.bigNote = crypto.randomBytes(40000).toString('base64');
  const bigRes = await versioning.buildReadOnlyUrl('https://example.com/app/', big, { slug: 'kuchnia' });
  assert.equal(bigRes.ok, false);
  assert.equal(bigRes.reason, 'too-long');
});

test('S195: integracja UI — przyciski, baner read-only, brak edycji w BOM', () => {
  const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  const app = fs.readFileSync(path.join(ROOT, 'public/app.js'), 'utf8');
  assert.ok(html.includes('id="btn-bom-labels2"'), 'brak przycisku Etykiety w akcjach BOM');
  assert.ok(html.includes('id="btn-package-menu"') && html.includes('id="btn-bom-package"') && html.includes('id="prod-package"'));
  assert.ok(html.includes('id="btn-measure-menu"') && html.includes('id="overlay-measure"') && html.includes('id="meas-print"'));
  assert.ok(html.includes('id="btn-version"') && html.includes('id="overlay-version"') && html.includes('id="ver-approve"') && html.includes('id="ver-link"'));
  assert.ok(html.includes('id="readonly-banner"'));
  // S257: badge „v1 · szkic” usuniety z paska (wersja/status tylko w panelu „Wersja projektu”).
  assert.ok(!html.slice(html.indexOf('<header id="topbar">'), html.indexOf('</header>')).includes('id="version-badge"'), 'brak badge wersji w pasku');
  assert.ok(app.includes('readonly-mode') && app.includes('isReadOnly') && app.includes('parseReadOnlyLocation'));
  assert.ok(app.includes('productionPackage.buildProductionPackage'));
  assert.ok(app.includes('measurement.measurementFormHTML'));
  assert.ok(app.includes('versioning.approveVersion'));
  const css = fs.readFileSync(path.join(ROOT, 'public/style.css'), 'utf8');
  assert.ok(css.includes('.readonly-banner') && css.includes('body.readonly-mode #left'));
});
