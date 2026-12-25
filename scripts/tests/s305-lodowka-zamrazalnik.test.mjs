// S305: uwaga 20261225-190212-9c52 (Kuchnia) — „Lodówka ma dwa drzwi, na dole powinien być zamrażalnik we wnętrzu”.
// Lodówka do zabudowy: zamrażalnik na dole (mniejsze skrzydło ~36% z 3 szufladami w środku),
// chłodziarka u góry (~64%) z półkami i szufladami warzywnymi.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as i18n from '../../public/js/i18n.js';
import { applianceGroup } from '../../public/js/appliances.js';
import { ROOM_PRESETS, ROOM_KITCHEN_RUN } from '../../public/js/rooms-data.js';

const NAME = 'Kuchnia';
const ROOM = ROOM_PRESETS.find((p) => p.name === NAME);

function setupKuchnia() {
  resetStore(store);
  i18n.setLang('pl');
  store.setRoom({ width: ROOM.w, height: ROOM.h, depth: ROOM.d });
  store.setOpenings([]);
  kitchen.setKitchenRun(JSON.parse(JSON.stringify(ROOM_KITCHEN_RUN[NAME])));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  return {
    els: store.state.elements || [],
    gs: (store.state.groups || []).filter((g) => g && g.kitchenRun)
  };
}

test('S305: lodówka do zabudowy — zamrażalnik na dole (mniejsze skrzydło), chłodziarka u góry', () => {
  const { els, gs } = setupKuchnia();
  const frGrp = gs.find((g) => g.kitchenPart === 'agd-fridge');
  assert.ok(frGrp, 'grupa deko lodówki');
  const frDoors = els.filter((e) => e.groupId === frGrp.id && e.type === 'door');
  assert.equal(frDoors.length, 2, 'dwa skrzydła lodówki');
  const lower = frDoors.find((d) => /zamrażarka/.test(d.name || ''));
  const upper = frDoors.find((d) => /chłodziarka/.test(d.name || ''));
  assert.ok(lower && upper, 'dolne skrzydło = zamrażarka, górne = chłodziarka: ' + frDoors.map((d) => d.name).join(' / '));
  assert.ok(Math.abs(lower.height - 632) <= 2, 'dolne skrzydło (zamrażalnik) ~632 mm: ' + lower.height);
  assert.ok(Math.abs(upper.height - 1126) <= 2, 'górne skrzydło (chłodziarka) ~1126 mm: ' + upper.height);
  assert.ok(upper.height > lower.height * 1.5, 'chłodziarka wyraźnie wyższa od zamrażalnika');
  assert.ok(Math.abs((lower.transform.y + lower.height / 2) - 736) <= 2, 'góra zamrażalnika ~736: ' + (lower.transform.y + lower.height / 2));
  assert.ok(Math.abs((upper.transform.y - upper.height / 2) - 740) <= 2, 'dół chłodziarki ~740: ' + (upper.transform.y - upper.height / 2));
  assert.ok(Math.abs((upper.transform.y + upper.height / 2) - (100 + 1770 - 4)) <= 2, 'chłodziarka dochodzi do góry niszy');
  // uchwyty: dolny tuż pod szczeliną, górny tuż nad szczeliną
  const hnLen = (d) => Math.min(400, d.height * 0.55);
  const gapLower = (lower.height / 2) - (lower.handleY + hnLen(lower) / 2);
  const gapUpper = (upper.handleY - hnLen(upper) / 2) + upper.height / 2;
  assert.ok(gapLower >= 40 && gapLower <= 110, 'uchwyt zamrażalnika pod szczeliną: ' + gapLower.toFixed(0));
  assert.ok(gapUpper >= 40 && gapUpper <= 110, 'uchwyt chłodziarki nad szczeliną: ' + gapUpper.toFixed(0));
});

test('S305: wnętrze lodówki — szuflady zamrażalnika na dole, półki chłodziarki u góry', () => {
  const { els, gs } = setupKuchnia();
  const frGrp = gs.find((g) => g.kitchenPart === 'agd-fridge');
  const frEl = els.find((e) => e.groupId === frGrp.id && e.appliance === 'fridgebuilt');
  assert.ok(frEl && frEl.fridgeInterior, 'deko lodówki z wnętrzem');
  const g = new THREE.Group();
  applianceGroup(frEl, g);
  assert.ok(g.userData.fridge, 'metadane wnętrza lodówki');
  const meta = g.userData.fridge;
  assert.equal(meta.freezerDrawers, 3, '3 szuflady zamrażalnika');
  assert.equal(meta.fridgeShelves, 3, '3 półki chłodziarki');
  assert.ok(Math.abs(meta.freezerTop - 640) <= 2, 'przegroda na wysokości szczeliny skrzydeł (~640): ' + meta.freezerTop);
  const meshes = [];
  g.traverse((o) => { if (o.isMesh) meshes.push(o); });
  const col = (m) => m.material && m.material.color && m.material.color.getHex();
  const boxes = meshes.map((m) => {
    m.geometry.computeBoundingBox();
    const bb = m.geometry.boundingBox;
    return { m, b: { min: { y: bb.min.y + m.position.y }, max: { y: bb.max.y + m.position.y } } };
  });
  const drawers = boxes.filter((x) => col(x.m) === 0xe4e9ed);
  assert.equal(drawers.length, 3, '3 bryły szuflad zamrażalnika');
  drawers.forEach((d) => {
    assert.ok(d.b.max.y <= meta.freezerTop, 'szuflada zamrażalnika pod przegrodą: maxY=' + d.b.max.y.toFixed(0));
    assert.ok(d.b.min.y >= 0, 'szuflada w komorze');
  });
  const handles = boxes.filter((x) => col(x.m) === 0x9aa3ab);
  assert.equal(handles.length, 3, '3 listwy uchwytów szuflad');
  handles.forEach((h) => assert.ok(h.b.max.y <= meta.freezerTop, 'uchwyt szuflady pod przegrodą'));
  const shelves = boxes.filter((x) => col(x.m) === 0xdfe9ee);
  assert.ok(shelves.length >= 3, 'półki szklane chłodziarki (co najmniej 3): ' + shelves.length);
  shelves.forEach((s) => assert.ok(s.b.min.y >= meta.freezerTop, 'półka chłodziarki nad przegrodą: minY=' + s.b.min.y.toFixed(0)));
  // przegroda: płyta 26 mm na wysokości meta.freezerTop
  const part = boxes.filter((x) => col(x.m) === 0xdbe1e4 && Math.abs(x.b.max.y - x.b.min.y - 26) <= 1 && Math.abs((x.b.max.y + x.b.min.y) / 2 - meta.freezerTop) <= 2);
  assert.ok(part.length >= 1, 'przegroda między zamrażalnikiem a chłodziarką');
  // szuflady warzywne chłodziarki (nad przegrodą, jasny plastik)
  const bins = boxes.filter((x) => col(x.m) === 0xe7edef);
  assert.ok(bins.length >= 2, '2 szuflady warzywne w chłodziarce: ' + bins.length);
  bins.forEach((b2) => assert.ok(b2.b.min.y >= meta.freezerTop, 'szuflada warzywna nad przegrodą'));
});

test('S305: etykiety PL/EN — zamrażarka na dole, chłodziarka u góry + parytet', () => {
  assert.ok(i18n.checkI18nParity().ok, 'parytet i18n PL/EN');
  i18n.setLang('pl');
  const plLo = i18n.t('n.fridgeDoorLower'), plUp = i18n.t('n.fridgeDoorUpper');
  assert.ok(/zamrażarka/.test(plLo), 'PL dolne skrzydło = zamrażarka: ' + plLo);
  assert.ok(/chłodziarka/.test(plUp), 'PL górne skrzydło = chłodziarka: ' + plUp);
  i18n.setLang('en');
  const enLo = i18n.t('n.fridgeDoorLower'), enUp = i18n.t('n.fridgeDoorUpper');
  assert.ok(/freezer/.test(enLo), 'EN lower = freezer: ' + enLo);
  assert.ok(/fridge/.test(enUp), 'EN upper = fridge: ' + enUp);
  i18n.setLang('pl');
});
