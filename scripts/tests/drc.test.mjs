import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as drc from '../../public/js/drc.js';
import * as i18n from '../../public/js/i18n.js';

const bx = (x0, x1, y0, y1, z0, z1) => ({ min: { x: x0, y: y0, z: z0 }, max: { x: x1, y: y1, z: z1 } });

test('DRC dekoracje: klasyfikacja elementów (dekoracje vs elektryka/wnętrza mebli)', () => {
  assert.equal(drc.isDecorationElement({ type: 'model', model: 'sofa.glb' }), true);
  assert.equal(drc.isDecorationElement({ type: 'appliance', appliance: 'sofa3' }), true);
  assert.equal(drc.isDecorationElement({ type: 'appliance', appliance: 'socket' }), false);
  assert.equal(drc.isDecorationElement({ type: 'appliance', appliance: 'switch2' }), false);
  assert.equal(drc.isDecorationElement({ type: 'appliance', appliance: 'hanger-rail' }), false);
  assert.equal(drc.isDecorationElement({ type: 'panel' }), false);
});

test('DRC dekoracje: kanapa nachodząca na szafkę — wykryta kolizja 3D', () => {
  const sofa = { id: 'd1', type: 'appliance', appliance: 'sofa3', name: 'Sofa' };
  const cabinet = { id: 'f1', type: 'panel', name: 'Bok szafki', groupId: 'g1' };
  const hits = drc.decorFurnitureClashes(
    [{ el: sofa, b: bx(0, 2000, 0, 850, 0, 900) }],
    [{ el: cabinet, b: bx(1500, 2000, 0, 2000, 400, 1000) }]
  );
  assert.equal(hits.length, 1);
  assert.equal(hits[0].decor, sofa);
  assert.equal(hits[0].furniture, cabinet);
});

test('DRC dekoracje: dotyk / przenikanie poniżej progu / ta sama grupa — bez alarmu', () => {
  const lamp = { id: 'd1', type: 'model', model: 'lampka.glb', name: 'Lampka' };
  const vase = { id: 'd2', type: 'model', model: 'wazon.glb', name: 'Wazon' };
  const shelf = { id: 'f1', type: 'panel', name: 'Półka', groupId: 'g1' };
  const decorInGroup = { id: 'd3', type: 'model', model: 'kwiatek.glb', name: 'Kwiatek', groupId: 'g1' };
  // lampa stoi dokładnie na półce (styk) — brak kolizji
  assert.equal(drc.decorFurnitureClashes(
    [{ el: lamp, b: bx(0, 100, 500, 800, 0, 100) }],
    [{ el: shelf, b: bx(-500, 500, 482, 500, -250, 250) }]
  ).length, 0);
  // wazon wchodzi w półkę tylko na 18 mm (grubość płyty) — poniżej progu 20 mm
  assert.equal(drc.decorFurnitureClashes(
    [{ el: vase, b: bx(0, 100, 482, 800, 0, 100) }],
    [{ el: shelf, b: bx(-500, 500, 482, 500, -250, 250) }]
  ).length, 0);
  // dekoracja należąca do tej samej grupy meblowej — pomijana
  assert.equal(drc.decorFurnitureClashes(
    [{ el: decorInGroup, b: bx(0, 300, 0, 300, 0, 300) }],
    [{ el: shelf, b: bx(0, 400, 0, 400, 0, 400) }]
  ).length, 0);
});

test('DRC dekoracje: normalne przypadki bez fałszywych alarmów (dywan, gniazdko, obraz, lampa sufitowa)', () => {
  const rug = { id: 'd1', type: 'model', model: 'dywan.glb', name: 'Dywan', flat: true };
  const socket = { id: 'd2', type: 'appliance', appliance: 'socket', name: 'Gniazdko' };
  const picture = { id: 'd3', type: 'model', model: 'obraz.glb', name: 'Obraz' };
  const ceilingLamp = { id: 'd4', type: 'appliance', appliance: 'ceiling-plafond', name: 'Plafon' };
  const leg = { id: 'f1', type: 'panel', name: 'Noga', groupId: 'g1' };
  const wallPanel = { id: 'f2', type: 'panel', name: 'Tył', groupId: 'g2' };
  const cabinet = { id: 'f3', type: 'panel', name: 'Szafka', groupId: 'g3' };
  // dywan na podłodze pod nogami mebla
  assert.equal(drc.decorFurnitureClashes(
    [{ el: rug, b: bx(0, 2000, 0, 26, 0, 1500) }],
    [{ el: leg, b: bx(500, 560, 0, 420, 500, 560) }]
  ).length, 0);
  // gniazdko na ścianie w strefie tyłu mebla
  assert.equal(drc.decorFurnitureClashes(
    [{ el: socket, b: bx(500, 580, 300, 380, -990, -978) }],
    [{ el: wallPanel, b: bx(400, 1200, 0, 2000, -980, -962) }]
  ).length, 0);
  // obraz wysoko na ścianie, mebel niżej
  assert.equal(drc.decorFurnitureClashes(
    [{ el: picture, b: bx(200, 800, 1500, 2100, -990, -960) }],
    [{ el: cabinet, b: bx(100, 900, 0, 900, -900, -500) }]
  ).length, 0);
  // lampa sufitowa nad pokojem (nie sięga mebli)
  assert.equal(drc.decorFurnitureClashes(
    [{ el: ceilingLamp, b: bx(-210, 210, 2370, 2500, -210, 210) }],
    [{ el: cabinet, b: bx(-400, 400, 0, 2000, -400, 200) }]
  ).length, 0);
});

test('DRC dekoracje: skrzydło drzwi pomieszczenia nie jest meblem', () => {
  const decor = { id: 'd1', type: 'appliance', appliance: 'armchair', name: 'Fotel' };
  const roomDoor = { id: 'f1', type: 'door', name: 'Drzwi' }; // brak groupId = drzwi pomieszczenia
  assert.equal(drc.decorFurnitureClashes(
    [{ el: decor, b: bx(0, 900, 0, 850, 0, 900) }],
    [{ el: roomDoor, b: bx(100, 800, 0, 2000, 100, 140) }]
  ).length, 0);
});

test('i18n: komunikat kolizji dekoracji PL/EN', () => {
  i18n.setLang('pl');
  const pl = i18n.t('drc.decorHits');
  i18n.setLang('en');
  const en = i18n.t('drc.decorHits');
  assert.ok(pl && pl !== 'drc.decorHits');
  assert.ok(en && en !== 'drc.decorHits');
  assert.notEqual(pl, en);
  i18n.setLang('pl');
});
