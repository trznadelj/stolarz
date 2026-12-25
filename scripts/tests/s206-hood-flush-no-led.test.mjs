// S206: okap podszafkowy przylega do dna szafki (gap <= 2 mm) i pod szafka z okapem nie ma tasmy LED.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as templates from '../../public/js/templates.js';
import * as bom from '../../public/js/bom.js';
import { applianceGroup } from '../../public/js/appliances.js';
import { underLightAllowed, lightKitFromParams } from '../../public/js/light-kit.js';
import { ROOM_KITCHEN_RUN } from '../../public/js/rooms-data.js';

const WALL_BASE_Y = kitchen.WALL_BASE_Y;
const HOOD_H = 62;

function baseRun(items) {
  return {
    wall: 'back', wallLength: 3000, offset: 0, upperOffset: 0, ceilingHeight: 2500,
    material: 'm-white18', bodyMaterial: 'm-white18', topMaterial: 'm-sonoma18',
    slope: { enabled: false, low: 1600, high: 2500, side: 'left', start: 0, len: 0 },
    items: items || []
  };
}
function setup(run, room) {
  resetStore(store);
  store.setRoom(room || { width: 4000, height: 2500, depth: 3500 });
  store.setOpenings([]);
  kitchen.setKitchenRun(run);
}
function hoodBBox(el) {
  const g = new THREE.Group();
  applianceGroup(el, g);
  return new THREE.Box3().setFromObject(g);
}
function groupOf(itemId) {
  const grp = (store.state.groups || []).find((g) => g && g.kitchenRun && g.kitchenItemId === itemId);
  assert.ok(grp, 'grupa ' + itemId);
  return grp;
}
function elsOf(grp) { return (store.state.elements || []).filter((e) => e.groupId === grp.id); }

test('S206: szablon szafka-pod-okap - okap przylega do dna szafki (0 mm) i nie ma LED', () => {
  resetStore(store);
  store.setState(store.emptyState('S206'));
  const els = templates.generateFor('szafka-pod-okap', {
    materialId: 'm-white18', width: 600, height: 700, depth: 300, thickness: 18, doors: 2, shelfCount: 1, hood: true, underLight: true
  });
  const hood = els.find((e) => e.appliance === 'hoodbuilt');
  assert.ok(hood, 'okap w szablonie');
  assert.equal(hood.height, HOOD_H);
  const bb = hoodBBox(hood);
  const top = hood.transform.y + bb.max.y;
  const gap = 0 - top; // dno szafki w ukladzie szablonu to y = 0
  assert.ok(gap >= -0.01 && gap <= 2, 'szczelina okap - szafka <= 2 mm: ' + gap.toFixed(2));
  assert.equal(els.filter((e) => e.light).length, 0, 'brak tasmy LED pod szafka okapowa (nawet z underLight: true)');
  assert.equal(underLightAllowed('szafka-pod-okap', { underLight: true }), false);
  assert.equal(underLightAllowed('szafka-wiszaca', {}), true, 'zwykla szafka wiszaca nadal moze miec LED');
  assert.equal(lightKitFromParams({ hood: true }).type, 'none');
});

test('S206: kuchnia 3D - okap przylega do dna szafki, BOM i elewacja spojne, sasiednia szafka ma LED', () => {
  setup(baseRun([
    { id: 'k-hood', type: 'hood', width: 560, height: 700, depth: 320, doors: 2, shelfCount: 2 },
    { id: 'k-wall', type: 'wall-door', width: 600, height: 700, depth: 320, doors: 2, shelfCount: 2 }
  ]));
  const lay = kitchen.computeLayout(kitchen.getKitchenRun());
  const svg = kitchen.buildElevationSVG(lay);
  assert.match(svg, /data-type="hood"[^>]*data-height="700"/);
  const hoodPart = svg.slice(svg.indexOf('data-type="hood"'));
  assert.match(hoodPart, /<rect[^>]*height="62"/, 'elewacja: okap 62 mm');
  assert.ok(!/<rect[^>]*height="88"/.test(hoodPart), 'elewacja: bez starej wysokosci 88 mm');

  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const gHood = groupOf('k-hood');
  const hEls = elsOf(gHood);
  const hood = hEls.find((e) => e.appliance === 'hoodbuilt');
  assert.ok(hood, 'okap 3D w grupie szafki');
  const bb = hoodBBox(hood);
  const top = hood.transform.y + bb.max.y;
  const gap = WALL_BASE_Y - top;
  assert.ok(gap >= -0.01 && gap <= 2, '3D: gorna krawedz okapu przy dnie szafki (1450), gap=' + gap.toFixed(2) + ' mm');
  assert.equal(hEls.filter((e) => e.light).length, 0, 'brak LED w szafce okapowej');

  const gWall = groupOf('k-wall');
  const wLights = elsOf(gWall).filter((e) => e.light);
  assert.equal(wLights.length, 1, 'sasiednia szafka wiszaca ma 1 liste LED');
  assert.ok(Math.abs(wLights[0].transform.y + wLights[0].height - WALL_BASE_Y) < 25, 'LED pod sasiednia szafka na jej dnie');

  const rows = bom.computeBOM().rows;
  const hRow = rows.find((r) => r.elType === 'appliance' && /Okap|Hood/i.test(r.name || ''));
  assert.ok(hRow, 'BOM: okap jest liczony jako AGD');
  assert.equal(Math.round(hRow.h), HOOD_H);
  assert.equal(Math.round(hRow.w), 520);
  const bomGap = WALL_BASE_Y - ((hRow.transform && hRow.transform.y || 0) + (Number(hRow.h) || 0));
  assert.ok(Math.abs(bomGap) <= 2, 'BOM: transform okapu spojny z 3D, gap=' + bomGap.toFixed(2));
});

test('S206: Kuchnia z wyspa - 4 listwy LED (nie 5), zadnej pod okapem, okap nad plyta przylega do szafki', () => {
  const run = JSON.parse(JSON.stringify(ROOM_KITCHEN_RUN['Kuchnia z wyspa'.replace('wyspa', 'wyspa')] || ROOM_KITCHEN_RUN['Kuchnia z wysp\u0105']));
  assert.ok(run, 'przyklad Kuchnia z wyspa');
  setup(run, { width: 5400, height: 2600, depth: 4400 });
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const lights = (store.state.elements || []).filter((e) => e.light);
  assert.equal(lights.length, 4, '4 listwy podszafkowe w Kuchni z wyspa: ' + lights.length);
  const gHood = groupOf('kw-wall-560');
  assert.equal(gHood.kitchenKind, 'szafka-pod-okap');
  assert.equal(elsOf(gHood).filter((e) => e.light).length, 0, 'zadnej listwy LED pod szafka okapowa');
  assert.ok(lights.every((e) => e.groupId !== gHood.id), 'zadna listwa nie nalezy do szafki okapowej');
  const hood = elsOf(gHood).find((e) => e.appliance === 'hoodbuilt');
  assert.ok(hood, 'szafka nad plyta ma wbudowany okap');
  const bb = hoodBBox(hood);
  const gap = WALL_BASE_Y - (hood.transform.y + bb.max.y);
  assert.ok(gap >= -0.01 && gap <= 2, 'okap przy dnie szafki: gap=' + gap.toFixed(2));
  const wallGroups = (store.state.groups || []).filter((g) => g.kitchenRun && ['szafka-wiszaca'].includes(g.kitchenKind));
  assert.equal(wallGroups.length, 4, '4 zwykle szafki wiszace');
  assert.ok(wallGroups.every((g) => elsOf(g).filter((e) => e.light).length === 1), 'kazda zwykla szafka ma liste LED');
  const rows = bom.computeBOM().rows;
  const hRows = rows.filter((r) => r.elType === 'appliance' && /Okap|Hood/i.test(r.name || ''));
  assert.equal(hRows.length, 1, 'BOM: 1 okap w Kuchni z wyspa');
  assert.equal(Math.round(hRows[0].h), HOOD_H);
});
