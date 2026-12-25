// S320: dekoracje — więcej kategorii do filtrowania w oknie „Dekoracje”.
// Kazda dekoracja ma istniejaca kategorie, kategorii jest >= 10, select #decorations-cat zawiera wszystkie,
// a nazwy kategorii maja tlumaczenia PL/EN.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import './helpers.mjs';
import * as decorations from '../../public/js/decorations.js';
import * as i18n from '../../public/js/i18n.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');

const CAT_KEY = {
  lighting: 'dec.catLighting',
  appliances: 'dec.catAppliances',
  kitchenware: 'dec.catKitchenware',
  furniture: 'dec.catFurniture',
  textiles: 'dec.catTextiles',
  plants: 'dec.catPlants',
  electronics: 'dec.catElectronics',
  walldecor: 'dec.catWalldecor',
  bathroom: 'dec.catBathroom',
  office: 'dec.catOffice',
  kids: 'dec.catKids',
  garage: 'dec.catGarage',
  decor: 'dec.catDecor',
  install: 'dec.catInstall'
};

test('S320: kategorie dekoracji — >= 10, unikalne, kazda dekoracja ma istniejaca kategorie', () => {
  const cats = decorations.DECORATION_CATS;
  assert.ok(cats.length >= 10, 'liczba kategorii >= 10 (' + cats.length + ')');
  assert.ok(cats.length <= 16, 'sensowna liczba kategorii (' + cats.length + ')');
  assert.equal(new Set(cats).size, cats.length, 'kategorie unikalne');
  for (const id of ['install', 'lighting', 'plants', 'textiles', 'appliances', 'kitchenware', 'electronics', 'walldecor', 'bathroom', 'furniture', 'office', 'kids', 'garage', 'decor']) {
    assert.ok(cats.includes(id), 'brak kategorii ' + id);
  }
  for (const dec of decorations.DECORATIONS) {
    const decCats = decorations.decorationCategoriesOf(dec);
    assert.ok(decCats.length >= 1, dec.id + ': brak kategorii');
    for (const c of decCats) assert.ok(cats.includes(c), dec.id + ': nieznana kategoria ' + c);
  }
});

test('S320: kazda kategoria ma sensowna liste, a wszystkie dekoracje sa pokryte', () => {
  const counts = decorations.decorationCategoryCounts();
  assert.equal(counts[''], decorations.DECORATIONS.length, 'Wszystkie = cala lista');
  let sum = 0;
  for (const cat of decorations.DECORATION_CATS) {
    const list = decorations.categoryDecorationList(cat);
    assert.ok(list.length >= 1, cat + ': pusta kategoria');
    assert.equal(counts[cat], list.length, cat + ': licznik == lista');
    sum += list.length;
    assert.ok(list.every((d) => decorations.decorationCategoriesOf(d).includes(cat)), cat + ': tylko dekoracje z kategoria');
  }
  assert.ok(sum >= decorations.DECORATIONS.length, 'kazda dekoracja w co najmniej jednej kategorii');
  // przyklady przypisania
  assert.equal(decorations.decorationById('monstera-duza').cat, 'plants');
  assert.equal(decorations.decorationById('sofa-3').cat, 'furniture');
  assert.equal(decorations.decorationById('telewizor-65').cat, 'electronics');
  assert.equal(decorations.decorationById('obraz').cat, 'walldecor');
  assert.equal(decorations.decorationById('wc').cat, 'bathroom');
  assert.equal(decorations.decorationById('poduszki').cat, 'textiles');
  assert.equal(decorations.decorationById('robot-kuchenny').cat, 'appliances');
  assert.equal(decorations.decorationById('kubek').cat, 'kitchenware');
  assert.equal(decorations.decorationById('zabawki').cat, 'kids');
  assert.equal(decorations.decorationById('fotel-biurowy').cat, 'office');
  assert.equal(decorations.decorationById('stojak-na-opony').cat, 'garage');
  assert.equal(decorations.decorationById('gniazdko').cat, 'install');
  assert.equal(decorations.decorationById('zyrandol').cat, 'lighting');
});

function fakeDocEl(tag) {
  return {
    tagName: String(tag).toUpperCase(), children: [], style: {}, dataset: {}, className: '', textContent: '',
    set innerHTML(v) { if (v === '') this.children = []; },
    get innerHTML() { return ''; },
    appendChild(child) { this.children.push(child); return child; },
    remove() { this.removed = true; },
    setAttribute() {}
  };
}

test('S320: select kategorii w HTML zawiera wszystkie kategorie, "Wszystkie" i i18n', () => {
  const html = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  assert.ok(html.includes('id="decorations-cat"'), 'select kategorii w overlayu');
  assert.ok(html.includes('data-i18n="dec.catAll"'), 'opcja Wszystkie z i18n');
  const start = html.indexOf('id="decorations-cat"');
  const selEnd = html.indexOf('</select>', start);
  assert.ok(start > 0 && selEnd > start, 'wyciete opcje selecta');
  const sel = html.slice(start, selEnd);
  const values = [...sel.matchAll(/<option value="([^"]*)"/g)].map((m) => m[1]);
  assert.equal(values[0], '', 'pierwsza opcja = Wszystkie');
  assert.equal(values.length, decorations.DECORATION_CATS.length + 1, 'wszystkie kategorie + Wszystkie');
  for (const cat of decorations.DECORATION_CATS) {
    assert.ok(values.includes(cat), 'select zawiera kategorie ' + cat);
    const key = CAT_KEY[cat];
    assert.ok(key, 'mapowanie klucza i18n dla ' + cat);
    assert.ok(sel.includes('value="' + cat + '" data-i18n="' + key + '"'), cat + ': opcja z kluczem ' + key);
  }
});

test('S320: i18n PL/EN dla nazw wszystkich kategorii + parytet', () => {
  assert.equal(i18n.checkI18nParity().ok, true, 'parytet i18n');
  for (const cat of decorations.DECORATION_CATS) {
    const key = CAT_KEY[cat];
    const pl = i18n.tIn(key, 'pl');
    const en = i18n.tIn(key, 'en');
    assert.ok(pl && pl !== key, cat + ': brak PL (' + key + ')');
    assert.ok(en && en !== key, cat + ': brak EN (' + key + ')');
    assert.notEqual(pl, en, cat + ': PL i EN rozne');
  }
  assert.ok(i18n.tIn('dec.catAll', 'pl') && i18n.tIn('dec.catAll', 'en'), 'Wszystkie PL/EN');
});

test('S320: filtrowanie po kategorii dziala z wyszukiwarka (renderDecorationCards)', () => {
  const doc = { createElement: fakeDocEl };
  const grid = fakeDocEl('div');
  const byCat = decorations.renderDecorationCards(doc, grid, { cat: 'plants', query: '', t: (k) => k });
  assert.ok(byCat.length >= 10, 'kategoria rosliny ma wiele pozycji');
  assert.ok(byCat.every((d) => d.cat === 'plants'), 'tylko rosliny');
  assert.equal(grid.children.length, byCat.length, 'grid pokazuje przefiltrowana liste');

  const mon = decorations.renderDecorationCards(doc, grid, { cat: 'plants', query: 'monstera', t: (k) => k });
  assert.deepEqual(mon.map((d) => d.id), ['monstera-duza', 'monstera-srednia', 'monstera-mala'], 'kategoria + wyszukiwarka');

  const pie = decorations.renderDecorationCards(doc, grid, { cat: 'appliances', query: 'piekarnik', t: (k) => k });
  assert.deepEqual(pie.map((d) => d.id), ['piekarnik', 'piekarnik-450'], 'AGD + szukanie');

  const none = decorations.renderDecorationCards(doc, grid, { cat: 'plants', query: 'telewizor', t: (k) => k });
  assert.equal(none.length, 0, 'dekoracja z innej kategorii nie przechodzi filtra');

  const emptyCat = decorations.renderDecorationCards(doc, grid, { cat: 'nie-ma-takiej', query: '', t: (k) => k });
  assert.equal(emptyCat.length, 0, 'nieznana kategoria = pusty wynik');
  assert.equal(decorations.categoryDecorationList(''), null, 'pusta kategoria = brak filtra');
});
