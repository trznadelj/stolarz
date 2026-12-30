// S570: poprawki danych prowadnic szuflad wg audytu T4 (Belmeb 28.12.2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as pricing from '../../public/js/pricing.js';
import { DRAWER_SYSTEMS, drawerSystemById, runnerLengthRange, validateRunnerLength } from '../../public/js/drawer-systems.js';
import { runnerSku } from '../../public/js/fitting-skus.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');

test('S570: MOVENTO 650/700/750; TANDEMBOX 600 (650 zostaje); LEGRABOX 600 bez 270/650', () => {
  const mov = drawerSystemById('blum-movento');
  assert.deepEqual(mov.lengths, [250, 300, 350, 400, 450, 500, 550, 600, 650, 700, 750], 'MOVENTO 250–750');
  assert.equal(runnerLengthRange(mov).max, 750);
  assert.equal(validateRunnerLength(mov, 700).ok, true, 'MOVENTO 700 standardowe');
  assert.equal(validateRunnerLength(mov, 750).ok, true, 'MOVENTO 750 standardowe');
  const tb = drawerSystemById('blum-tandembox');
  assert.ok(tb.lengths.includes(600), 'TANDEMBOX ma 600');
  assert.ok(tb.lengths.includes(650), 'TANDEMBOX 650 zostaje');
  assert.deepEqual(tb.lengths, [270, 300, 350, 400, 450, 500, 550, 600, 650]);
  const lg = drawerSystemById('blum-legrabox');
  assert.deepEqual(lg.lengths, [300, 350, 400, 450, 500, 550, 600], 'LEGRABOX 300–600');
  assert.equal(lg.lengths.includes(270), false, 'LEGRABOX bez 270');
  assert.equal(lg.lengths.includes(650), false, 'LEGRABOX bez 650');
  assert.equal(runnerSku(lg, 600), 'blum-legrabox-600');
});

test('S570: MERIVOBOX / TIP-ON bez 270 (300–600); AvanTech YOU 270/350/450/500', () => {
  for (const id of ['merivobox', 'merivobox-tipon']) {
    const s = drawerSystemById(id);
    assert.deepEqual(s.lengths, [300, 350, 400, 450, 500, 550, 600], id + ': 300–600');
    assert.equal(s.lengths.includes(270), false, id + ': bez 270');
    assert.equal(validateRunnerLength(s, 270).reason, 'below', id + ': 270 poniżej katalogu');
    assert.equal(validateRunnerLength(s, 270).length, 300, id + ': 270 → 300');
  }
  const av = drawerSystemById('hettich-avantech');
  assert.deepEqual(av.lengths, [270, 350, 450, 500], 'AvanTech YOU wg Belmeb');
  for (const bad of [300, 400, 550, 650]) assert.equal(av.lengths.includes(bad), false, 'AvanTech bez ' + bad);
});

test('S570: nowe serie z Belmeb — AXISPRO, SEVROLLBOX SLIM, MetalBox (dane + ceny + SKU)', () => {
  const exp = {
    axispro: { name: /AXISPRO/i, lengths: [250, 300, 350, 400, 450, 500, 550, 600], sku: 'belmeb-axispro' },
    'sevrollbox-slim': { name: /SEVROLLBOX SLIM/i, lengths: [400, 450, 500, 550], sku: 'belmeb-sevrollbox-slim' },
    metalbox: { name: /MetalBox/i, lengths: [350, 400, 450, 500, 550], sku: 'belmeb-metalbox' }
  };
  for (const [id, e] of Object.entries(exp)) {
    const s = drawerSystemById(id);
    assert.equal(s.id, id, 'system w katalogu: ' + id);
    assert.match(s.name, e.name);
    assert.equal(s.kind, 'box', id + ': metalowy box');
    assert.equal(s.sku, e.sku);
    assert.deepEqual(s.lengths, e.lengths, id + ': długości');
    assert.equal(runnerSku(s, e.lengths[0]), e.sku + '-' + e.lengths[0], id + ': SKU z długością');
    assert.ok(String(s.source || '').includes('belmeb.pl'), id + ': źródło Belmeb');
    assert.ok(s.note && s.note.pl && s.note.en, id + ': opis PL/EN');
    assert.ok(Number(pricing.PRICES.runners[id]) > 0, id + ': cena w PRICES.runners');
    assert.equal(pricing.defaultPriceFor('runners', id), pricing.PRICES.runners[id], id + ': cena domyślna');
    assert.ok(pricing.runnerPrice(s, 450) > 0, id + ': cena 450 mm');
  }
  // Wszystkie systemy nadal mają cenę i posortowane długości
  for (const s of DRAWER_SYSTEMS) {
    assert.ok(Number(pricing.PRICES.runners[s.id]) > 0, 'brak ceny: ' + s.id);
    assert.deepEqual(s.lengths, s.lengths.slice().sort((a, b) => a - b), s.id + ': długości rosnąco');
  }
});

test('S570: pozycje poza Belmeb oznaczone flagą verify (do weryfikacji)', () => {
  const verifyIds = ['lm-rolkowa', 'lm-kulkowa', 'hafele-kulkowa', 'servo-drive', 'hettich-innotatira', 'grass-novapro', 'hafele-matrixbox-p', 'hafele-drawer-6000', 'lm-rolkowa-full'];
  for (const id of verifyIds) {
    const s = drawerSystemById(id);
    assert.equal(s.verify, 'poza Belmeb', id + ': flaga verify');
  }
  // serie potwierdzone w Belmeb nie mają flagi
  for (const id of ['blum-movento', 'blum-tandembox', 'blum-legrabox', 'hettich-avantech', 'merivobox', 'merivobox-tipon', 'actro-you', 'smove', 'axispro', 'sevrollbox-slim', 'metalbox']) {
    assert.equal(drawerSystemById(id).verify, undefined, id + ': potwierdzone w Belmeb — bez flagi');
  }
  const src = read('public/js/drawer-systems.js');
  assert.ok(src.includes('DO WERYFIKACJI'), 'komentarz DO WERYFIKACJI w danych');
});
