import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as bom from '../../public/js/bom.js';
import * as i18n from '../../public/js/i18n.js';
import { resetStore } from './helpers.mjs';

function makeSzafka() {
  resetStore(store);
  const tpl = templates.getTemplate('szafka');
  const els = templates.generateFor('szafka', Object.assign({}, tpl.defaults));
  const gid = store.newId('g');
  els.forEach((e) => { e.groupId = gid; });
  store.state.elements = store.state.elements.concat(els);
  store.state.groups.push({ id: gid, name: 'Szafka', memberIds: els.map((e) => e.id), assembly: { kind: 'szafka', params: tpl.defaults, origin: { x: 0, y: 0, z: 0 }, rotation: 0 } });
  return { els, gid };
}

test('S189: panel Elementy i Okucia — nowa struktura, bez zbędnych opisów', () => {
  const html = readFileSync(new URL('../../public/index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('id="badge-elements"'));
  assert.ok(html.includes('id="badge-hardware"'));
  assert.ok(html.includes('side-group-label'));
  assert.ok(html.includes('id="add-ecc-variant"'));
  assert.ok(html.includes('data-hw="dowel"'));
  assert.ok(html.includes('side-actions'));
  assert.ok(!html.includes('id="bom-scroll-hint"'), 'brak podpowiedzi przewijania');
  assert.ok(!html.includes('el.hint'));
  assert.ok(!html.includes('hw.listHint'));
  for (const t of ['plyty', 'okucia', 'laczenia', 'wycena']) assert.ok(html.includes('data-bom-tab="' + t + '"'), 'zakładka ' + t);
  assert.ok(html.includes('id="bom-kpis"'));
  assert.ok(html.includes('id="bom-fittings-content"'));
  assert.ok(html.includes('id="bom-joints-content"'));
  assert.ok(html.includes('id="bom-price-content"'));
  assert.ok(html.includes('id="bom-more-menu"'));
  i18n.setLang('pl');
  for (const key of ['el.hint', 'hw.listHint', 'bom.skuNote', 'bom.scrollHint']) {
    assert.equal(i18n.t(key), key, 'klucz "' + key + '" powinien zostać usunięty (PL)');
  }
  i18n.setLang('en');
  for (const key of ['el.hint', 'hw.listHint', 'bom.skuNote', 'bom.scrollHint']) {
    assert.equal(i18n.t(key), key, 'klucz "' + key + '" powinien zostać usunięty (EN)');
  }
  i18n.setLang('pl');
});

test('S189: KPI i tabela płyt (6 kolumn, chipy okleiny, edycja inline)', () => {
  makeSzafka();
  i18n.setLang('pl');
  const s = bom.bomSummary();
  assert.ok(s.parts >= 7, 'części=' + s.parts);
  assert.ok(s.area > 0);
  assert.ok(s.fitQty > 0);
  assert.ok(s.gross > 0);
  const kpi = bom.bomKpisHTML();
  assert.ok(kpi.includes('bom-kpi-total'));
  assert.ok(kpi.includes('Brutto'));
  assert.ok(kpi.includes('m²'));
  const html = bom.bomPartsTableHTML(false);
  assert.ok(html.includes('<thead>'));
  assert.equal((html.match(/<th>/g) || []).length, 6, '6 kolumn nagłówka');
  assert.ok(html.includes('data-el-id='), 'wiersz musi znać id elementu (edycja inline)');
  assert.ok(html.includes('bom-edge'), 'chipy okleiny');
  assert.ok(html.includes('bom-sw'), 'próbka materiału');
  assert.ok(!html.includes('hint'));
});

test('S189: okucia — grupy Łączniki/Reszta, SKU, ilość, cena jedn. i suma', () => {
  makeSzafka();
  i18n.setLang('pl');
  const items = bom.fittingsList();
  assert.ok(items.length > 0);
  assert.ok(items.some((it) => it.sku === 'confirmat-7x50'));
  assert.ok(items.some((it) => it.sku === 'belmeb-kolek-8x30'));
  assert.ok(items.every((it) => it.qty > 0 && it.unitPrice >= 0));
  const html = bom.bomFittingsHTML();
  assert.ok(html.includes('bom-fit-group'));
  assert.ok(html.includes('confirmat-7x50'));
  assert.ok(html.includes('bom-fit-total'));
  assert.ok(html.includes('Okucia razem'));
});

test('S189: łączenia — pary A ↔ B, typ łącznika, szt., cena, filtr, 3D', () => {
  makeSzafka();
  i18n.setLang('pl');
  const c = bom.connectionPairs();
  assert.ok(c.pairs.length > 0, 'powinny być pary łączników');
  assert.ok(c.qty > 0);
  for (const p of c.pairs) {
    assert.ok(p.a && p.b, 'para ma dwa elementy');
    assert.ok(p.qty > 0);
    assert.ok(p.total >= 0);
  }
  const html = bom.bomConnectionsHTML(null, 'all');
  assert.ok(html.includes('↔'));
  assert.ok(html.includes('bom-chip'));
  assert.ok(html.includes('data-joint-el='));
  assert.ok(html.includes('Pokaż w 3D'));
  const filters = bom.bomConnectionFilters();
  assert.ok(filters.keys.length > 0);
  const one = filters.keys[0];
  const filtered = bom.bomConnectionsHTML(null, one);
  assert.ok(filtered.includes('bom-joint'));
  assert.ok(bom.bomJointCountHTML(null, 'all').includes('par'));
});

test('S189: wycena — koszty, rozbicie robocizny, brutto na końcu', () => {
  makeSzafka();
  i18n.setLang('pl');
  const html = bom.bomPricingCardHTML();
  assert.ok(html.includes('bom-price-card') === false);
  assert.ok(html.includes('bom-price-grand'));
  assert.ok(html.includes('Koszt bezpośredni'));
  assert.ok(html.includes('Robocizna'));
  assert.ok(html.indexOf('Brutto') > html.indexOf('Koszt bezpośredni'));
});
