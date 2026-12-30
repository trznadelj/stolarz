// S413: import CSV/TSV listy cięcia (CutList Optimizer / OptiCut / OpenCutList / cutlist-mcp „csv_generico”).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as ic from '../../public/js/import-cutlist.js';
import * as importMenu from '../../public/js/import-menu.js';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const HTML = read('public/index.html');
const APP = readAppSrc();

// Fixture wg cutlist-mcp tests/fixtures/csv_generico/piezas_basico.csv (nagłówki ES, canto_c1/c2 + canto_l1/l2).
const CSV_ES = [
  'nombre;largo;ancho;cantidad;espesor;material;veta;grupo;etiqueta;notas;canto_c1;canto_c2;canto_l1;canto_l2',
  'Pata costado exterior acento der;732;600;1;18;Roble Americano 2 C 18 mm 719L ARAUCO (2500x1830);si;D01;A;doble 36;PVC 719L Roble Americano 0.4 x 22 mm REHAU ®;;PVC 719L Roble Americano 0.4 x 22 mm REHAU ®;',
  'Costado interior der;732;564;1;18;Moscato 2 C 18 mm 771L ARAUCO (2500x1830);no;D02;B;;PVC 771L Moscato 0.4 x 22 mm REHAU ®;;;;',
  'Frente cajón;460;110;2;18;Moscato 2 C 18 mm 771L ARAUCO (2500x1830);si;D10;C;frentes;PVC 771L Moscato 0.4 x 22 mm REHAU ®;PVC 771L Moscato 0.4 x 22 mm REHAU ®;PVC 771L Moscato 0.4 x 22 mm REHAU ®;PVC 771L Moscato 0.4 x 22 mm REHAU ®',
  'Cubierta relleno trasero contacto;153;98,5;1;;Moscato 2 C 18 mm 771L ARAUCO (2500x1830);;D06;D;medida a 153;;;;',
  'Lateral cajón;450;75;4;18;Moscato 2 C 18 mm 771L ARAUCO (2500x1830);no;D11;E;;;PVC 771L Moscato 0.4 x 22 mm REHAU ®;;'
].join('\n');

test('S413: CSV fixture ES (cutlist-mcp) — separator ;, 5 pozycji, decimal comma, veta si/no, okleina canto_*', () => {
  resetStore(store);
  i18n.setLang('pl');
  const p = ic.parseCutlist(CSV_ES);
  assert.equal(p.delimiter, ';', 'wykryty separator ;');
  assert.equal(p.errors.length, 0, 'bez błędów: ' + JSON.stringify(p.errors));
  assert.equal(p.items.length, 5, '5 pozycji');
  const [a, b, c, d, e] = p.items;
  assert.equal(a.name, 'Pata costado exterior acento der');
  assert.equal(a.length, 732); assert.equal(a.width, 600); assert.equal(a.thickness, 18); assert.equal(a.qty, 1);
  assert.equal(a.grain, true, 'veta=si → słój');
  assert.deepEqual(a.edges, { top: true, bottom: false, left: true, right: false }, 'canto_l1 → góra (długa), canto_c1 → lewo (krótka)');
  assert.equal(a.group, 'D01'); assert.equal(a.label, 'A'); assert.equal(a.notes, 'doble 36');
  assert.match(a.material, /Roble Americano/);
  assert.equal(b.grain, false, 'veta=no → bez słoju');
  assert.deepEqual(b.edges, { top: false, bottom: false, left: true, right: false }, 'tylko canto_c1');
  assert.equal(c.qty, 2); assert.equal(c.name, 'Frente cajón');
  assert.deepEqual(c.edges, { top: true, bottom: true, left: true, right: true }, 'wszystkie 4 krawędzie oklejone');
  assert.equal(d.width, 98.5, 'przecinek dziesiętny (98,5)');
  assert.equal(d.thickness, 18, 'brak grubości → domyślnie 18 mm');
  assert.equal(d.grain, null, 'puste veta → brak informacji');
  assert.deepEqual(d.edges, { top: false, bottom: false, left: false, right: false }, 'brak okleiny');
  assert.equal(e.qty, 4);
  assert.deepEqual(e.edges, { top: false, bottom: false, left: false, right: true }, 'canto_c2 → prawo');
});

test('S413: auto-detekcja separatora (; , tab |), BOM UTF-8, cudzysłowy z separatorem', () => {
  const plTsv = '\uFEFFNazwa\tDługość\tSzerokość\tIlość\tGrubość\tMateriał\tOkleina\tGrupa\tNotatki\tVeta\n' +
    '"Bok lewy; z otworem"\t720\t560\t2\t18\tDąb Sonoma\t1\tKorpus\t"uwaga, z przecinkiem"\ttak\n' +
    'Półka\t564,5\t560\t1\t\tDąb Sonoma\t0\tKorpus\t\tnie\n';
  const p = ic.parseCutlist(plTsv);
  assert.equal(p.delimiter, '\t', 'wykryty tabulator');
  assert.equal(p.items.length, 2);
  assert.equal(p.items[0].name, 'Bok lewy; z otworem', 'cudzysłów chroni średnik w nazwie');
  assert.equal(p.items[0].length, 720); assert.equal(p.items[0].qty, 2); assert.equal(p.items[0].grain, true);
  assert.equal(p.items[0].notes, 'uwaga, z przecinkiem');
  assert.deepEqual(p.items[0].edges, { top: true, bottom: true, left: true, right: true }, 'okleina=1 → wszystkie krawędzie');
  assert.equal(p.items[1].length, 564.5, 'przecinek dziesiętny w PL');
  assert.equal(p.items[1].thickness, 18);
  assert.equal(p.items[1].grain, false);
  assert.deepEqual(p.items[1].edges, { top: false, bottom: false, left: false, right: false });
  // przecinek jako separator (EN), BOM
  const enCsv = '\uFEFFname,length,width,qty,thickness,material,edge,grain\nShelf,600,300,3,18,Biała,yes,1\n';
  const e = ic.parseCutlist(enCsv);
  assert.equal(e.delimiter, ',');
  assert.equal(e.items.length, 1);
  assert.equal(e.items[0].name, 'Shelf'); assert.equal(e.items[0].qty, 3);
  assert.deepEqual(e.items[0].edges, { top: true, bottom: true, left: true, right: true }, 'kolumna edge=yes → wszystkie krawędzie');
  assert.equal(e.items[0].grain, true);
  // pionowy separator |
  const pv = 'nazwa|dlugosc|szerokosc|ilosc|material\nPlecy|800|400|1|Biała\n';
  const pvP = ic.parseCutlist(pv);
  assert.equal(pvP.delimiter, '|');
  assert.equal(pvP.items[0].length, 800); assert.equal(pvP.items[0].width, 400);
  // aliasy: part/designation/qty/szt/grubosc/grupa/notes
  const ali = 'designation;length;width;szt;grubosc;material;grupa;notes\nFront;500;400;2;16;Biała;G1;uwaga\n';
  const a = ic.parseCutlist(ali);
  assert.equal(a.items[0].name, 'Front'); assert.equal(a.items[0].qty, 2); assert.equal(a.items[0].thickness, 16);
});

test('S413: dopasowanie materiału po nazwie/id + fallback pierwszy', () => {
  resetStore(store);
  const mats = store.state.materials;
  assert.equal(ic.matchMaterialName('Dąb Sonoma', mats), 'm-sonoma18', 'nazwa dokładna');
  assert.equal(ic.matchMaterialName('Dab Sonoma 18 mm', mats), 'm-sonoma18', 'bez akcentu + grubość');
  assert.equal(ic.matchMaterialName('m-white18', mats), 'm-white18', 'po id');
  assert.equal(ic.matchMaterialName('Płyta biała laminowana', mats), mats[0].id, 'brak trafienia → pierwszy materiał');
  assert.equal(ic.matchMaterialName('', mats), mats[0].id, 'puste → pierwszy');
  assert.equal(ic.matchMaterialName('Biała', mats), 'm-white18', 'nazwa Biała');
});

test('S413: import — płyty w jednej grupie „Import listy cięcia”, qty → kopie, wymiary/okleina/notatki', () => {
  resetStore(store);
  store.setSelectedSegment(null);
  i18n.setLang('pl');
  const res = ic.importCutlistText(CSV_ES);
  assert.equal(res.ok, true);
  assert.equal(res.items, 5, '5 pozycji');
  assert.equal(res.elements, 9, '9 płyt (1+1+2+1+4)');
  assert.equal(res.delimiter, ';');
  const els = store.state.elements || [];
  assert.equal(els.length, 9, '9 płyt w projekcie');
  const groups = store.state.groups || [];
  assert.equal(groups.length, 1, 'jedna grupa importu');
  const grp = groups[0];
  assert.equal(grp.name, 'Import listy cięcia');
  assert.equal(grp.importCutlist, true);
  assert.equal(grp.memberIds.length, 9, 'wszystkie płyty w grupie');
  assert.ok(els.every((e) => e.groupId === grp.id), 'każda płyta w grupie');
  assert.ok(els.every((e) => e.type === 'panel' && e.importSrc === 'cutlist'), 'type panel + znacznik importu');
  // pierwsza płyta: 732×600×18, okleina góra+lewo, słój, notatki/etykieta/grupa z CSV
  const a = els.find((e) => e.name === 'Pata costado exterior acento der');
  assert.ok(a, 'płyta z nazwą z kolumny nombre');
  assert.equal(a.width, 732); assert.equal(a.height, 600); assert.equal(a.thickness, 18);
  assert.deepEqual(a.edgeBanding, { top: true, bottom: false, left: true, right: false });
  assert.equal(a.grain, 90, 'veta=si → słój 90°');
  assert.equal(a.notes, 'doble 36'); assert.equal(a.label, 'A'); assert.equal(a.cutlistGroup, 'D01');
  assert.equal(a.materialId, store.state.materials[0].id, 'brak dopasowania → pierwszy materiał');
  // ilości: 2× Frente cajón, 4× Lateral cajón
  assert.equal(els.filter((e) => e.name === 'Frente cajón').length, 2, 'qty=2 → 2 kopie');
  assert.equal(els.filter((e) => e.name === 'Lateral cajón').length, 4, 'qty=4 → 4 kopie');
  // płyty leżą płasko (rx=-90°) i nie nachodzą na siebie (różne x/z)
  const pos = new Set(els.map((e) => Math.round(e.transform.x) + ',' + Math.round(e.transform.z)));
  assert.equal(pos.size, 9, 'różne pozycje');
  assert.ok(els.every((e) => Math.abs(e.transform.rx + Math.PI / 2) < 1e-6), 'płyty poziomo (rx=-90°)');
  assert.ok(els.every((e) => Math.abs(e.transform.y - e.thickness / 2) < 0.6), 'leżą na podłodze (y = grubość/2)');
  // mała płyta 98,5 mm i domyślna grubość
  const d = els.find((e) => Math.abs(e.height - 98.5) < 0.01);
  assert.ok(d, 'płyta 153×98,5');
  assert.equal(d.width, 153); assert.equal(d.thickness, 18);
});

test('S413: błędy walidacji wierszy — pomijane z listą, poprawne nadal importowane', () => {
  resetStore(store);
  i18n.setLang('pl');
  const txt = [
    'nazwa;dlugosc;szerokosc;ilosc;grubosc;material',
    'Dobra;500;300;1;18;Biała',
    'Bez dlugosci;;300;1;18;Biała',
    'Zla ilosc;500;300;0;18;Biała',
    'Zla grubosc;500;300;1;abc;Biała',
    'Dobra 2;600;400;2;18;Biała'
  ].join('\n');
  const p = ic.parseCutlist(txt);
  assert.equal(p.items.length, 2, 'tylko poprawne wiersze');
  assert.equal(p.errors.length, 3, '3 błędne wiersze');
  assert.deepEqual(p.errors.map((e) => e.row), [3, 4, 5], 'numery wierszy (z nagłówkiem)');
  assert.ok(p.errors.every((e) => typeof e.message === 'string' && e.message.length > 3 && e.message !== 'cutlistImport.err.length'));
  const res = ic.importCutlistText(txt);
  assert.equal(res.ok, true);
  assert.equal(res.elements, 3, '1 + 2 kopie poprawnych');
  assert.equal(res.errors.length, 3);
  assert.equal((store.state.elements || []).length, 3, 'błędne wiersze nie trafiły do projektu');
  // brak kolumn długość/szerokość
  const bad = ic.parseCutlist('foo;bar;baz\n1;2;3\n');
  assert.equal(bad.items.length, 0);
  assert.equal(bad.errors.length, 1);
  assert.match(bad.errors[0].message, /długość|szerokość|length|width/i);
  // pusty plik
  const empty = ic.parseCutlist('  \n\n');
  assert.equal(empty.items.length, 0);
  assert.equal(empty.errors.length, 1);
  const beforeEls = (store.state.elements || []).length, beforeGrps = (store.state.groups || []).length;
  const noImp = ic.importCutlistText('foo;bar\n');
  assert.equal(noImp.ok, false);
  assert.equal((store.state.elements || []).length, beforeEls, 'bez importu nie dodajemy płyt');
  assert.equal((store.state.groups || []).length, beforeGrps, 'bez importu nie tworzymy grupy');
});

test('S413: XLSX → komunikat „zapisz jako CSV”; import-menu: toast + afterStateChange + alert błędów', async () => {
  resetStore(store);
  i18n.setLang('pl');
  const toasts = [], alerts = [];
  let rebuilt = 0;
  const hooks = { toast: (m) => toasts.push(m), alert: (m) => alerts.push(m), afterStateChange: () => { rebuilt++; } };
  // XLSX → nie importuje, komunikat
  const xres = await importMenu.importCutlistFile({ name: 'lista.xlsx', text: async () => '' }, hooks);
  assert.equal(xres, null);
  assert.equal((store.state.elements || []).length, 0);
  assert.equal(toasts.length, 1);
  assert.match(toasts[0], /XLSX|CSV/i, 'komunikat o zapisie jako CSV: ' + toasts[0]);
  // CSV → import + toast z podsumowaniem
  toasts.length = 0; alerts.length = 0;
  const res = await importMenu.importCutlistFile({ name: 'lista.csv', text: async () => CSV_ES }, hooks);
  assert.ok(res && res.elements === 9, 'import przez handler: 9 płyt');
  assert.equal(rebuilt, 1, 'po imporcie odświeżono scenę (afterStateChange)');
  assert.equal(toasts.length, 1, 'jeden toast z podsumowaniem');
  assert.equal(toasts[0], 'Zaimportowano 9 płyt (5 pozycji)', 'toast: ' + toasts[0]);
  assert.equal(alerts.length, 0, 'brak alertu przy braku błędów');
  assert.equal(store.selectedId, null, 'po imporcie nic nie jest zaznaczone (brak izolacji S406)');
  // CSV z błędami → alert z listą wierszy
  const csvErr = 'nazwa;dlugosc;szerokosc\nDobra;500;300\nZla;abc;300\n';
  await importMenu.importCutlistFile({ name: 'err.csv', text: async () => csvErr }, hooks);
  assert.equal(alerts.length, 1, 'alert z listą błędów');
  assert.match(alerts[0], /Wiersz 3/, 'alert zawiera numer wiersza: ' + alerts[0]);
  assert.equal((store.state.elements || []).length, 10, 'dobra płyta z importu z błędami trafiła do projektu');
});

test('S413: UI — menu Plik → Eksport/import ma przycisk i input CSV; i18n PL/EN; limity linii', () => {
  assert.match(HTML, /<label[^>]*id="file-import-cutlist-label"[^>]*data-icon="[^"]+"[^>]*>/, 'pozycja menu z ikoną');
  assert.match(HTML, /id="file-import-cutlist"[^>]*accept="\.csv,\.tsv,\.txt[^"]*"/, 'input CSV/TSV/TXT');
  assert.ok(HTML.includes('data-i18n="btn.importCutlist"'), 'etykieta i18n');
  assert.ok(APP.includes("from './js/import-menu.js'"), 'app.js importuje import-menu');
  assert.ok(APP.includes('bindImportMenu('), 'app.js podpina import');
  assert.ok(APP.split('\n').length < 5400, 'app.js < 5400 linii (' + APP.split('\n').length + ')');
  const M = read('public/js/import-menu.js');
  assert.ok(M.includes('file-import-cutlist'), 'import-menu podpina input CSV');
  i18n.setLang('pl');
  const pl = ['btn.importCutlist', 'cutlistImport.group', 'cutlistImport.toast', 'cutlistImport.xlsx', 'cutlistImport.err.noColumns'].map((k) => i18n.t(k));
  i18n.setLang('en');
  const en = ['btn.importCutlist', 'cutlistImport.group', 'cutlistImport.toast', 'cutlistImport.xlsx', 'cutlistImport.err.noColumns'].map((k) => i18n.t(k));
  i18n.setLang('pl');
  pl.forEach((v, i) => { assert.ok(v && !v.startsWith('cutlistImport.') && v !== 'btn.importCutlist', 'klucz PL ' + i); assert.ok(en[i] && !en[i].startsWith('cutlistImport.') && en[i] !== 'btn.importCutlist', 'klucz EN ' + i); });
  assert.equal(i18n.t('cutlistImport.toast'), 'Zaimportowano {n} płyt ({m} pozycji)');
});
