// S557: szafka pod płytę bez piekarnika (typ 'hob') — zwykła szafka kuchenna z drzwiami,
// płyta indukcyjna na blacie + wycięcie 'hob' w blacie; bez piekarnika i listwy; BOM/rozkrój/wiercenia spójne z oven.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as bom from '../../public/js/bom.js';
import * as cut from '../../public/js/cut.js';
import * as drilling from '../../public/js/drilling.js';
import * as i18n from '../../public/js/i18n.js';
import { resetStore } from './helpers.mjs';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');

function setupRun(items) {
  resetStore(store);
  store.setRoom({ width: 3640, height: 2500, depth: 3640 });
  store.setOpenings([]);
  const run = {
    wall: 'back', wallLength: 3640, offset: 0, upperOffset: 0, ceilingHeight: 2500,
    material: 'm-sonoma18', bodyMaterial: 'm-sonoma18', topMaterial: 'm-sonoma18',
    slope: { enabled: false, low: 1600, high: 2500, side: 'left', start: 0, len: 0 },
    items
  };
  kitchen.setKitchenRun(JSON.parse(JSON.stringify(run)));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  return store.state.elements || [];
}
const it = (type, w, extra) => Object.assign({ id: 'k-' + type, type, width: w, height: 720, depth: 560 }, extra || {});

function cutoutWorldCenter(top, c) {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(top.transform.rx || 0, top.transform.ry || 0, top.transform.rz || 0, 'XYZ'));
  const lx = c.x - top.width / 2;
  const ly = -top.height / 2 + c.front + c.d / 2;
  return new THREE.Vector3(lx, ly, 0).applyQuaternion(q).add(new THREE.Vector3(top.transform.x, top.transform.y, top.transform.z));
}

test('S557: typ hob w palecie kuchni — szafka pod płytę (szafka-kuchenna, drzwi), i18n PL/EN i ikona', () => {
  const tp = kitchen.KITCHEN_TYPES.find((t) => t.key === 'hob');
  assert.ok(tp, 'typ hob w KITCHEN_TYPES');
  assert.equal(tp.zone, 'base');
  assert.equal(tp.kind, 'szafka-kuchenna', 'zwykła szafka kuchenna (bez szafka-pod-piekarnik)');
  assert.equal(tp.front, 'doors', 'front rysowany jak zwykłe drzwi (bez piekarnika)');
  assert.equal(tp.w, 600); assert.equal(tp.h, 720); assert.equal(tp.d, 560);
  assert.equal(tp.labelKey, 'kt.type.hob'); assert.equal(tp.shortKey, 'kt.short.hob');
  assert.ok(tp.icon, 'ikona w palecie');
  assert.equal(i18n.tIn('kt.type.hob', 'pl'), 'Szafka pod płytę');
  assert.equal(i18n.tIn('kt.type.hob', 'en'), 'Hob base cabinet');
  assert.equal(i18n.tIn('kt.short.hob', 'pl'), 'Pod płytę');
  assert.equal(i18n.tIn('kt.short.hob', 'en'), 'Hob');
  assert.equal(i18n.tIn('kt.agdHob', 'pl'), 'Płyta indukcyjna na blacie');
  assert.equal(i18n.tIn('kt.agdHob', 'en'), 'Induction hob on the worktop');
  const par = i18n.checkI18nParity();
  assert.equal(par.ok, true, 'parytet i18n: ' + JSON.stringify({ pl: par.missingInPl, en: par.missingInEn }));
  // S293: kazdy typ ma render ikony (plik PNG istnieje)
  assert.equal(kitchen.KT_ICON.hob, 'kuchenka-indukcyjna', 'ikona hob = płyta indukcyjna');
  assert.ok(fs.existsSync(new URL('../../public/icons/' + kitchen.KT_ICON.hob + '.png', import.meta.url)), 'plik ikony istnieje');
  // wyszukiwarka palety: "płyta"/"indukcja" znajduje hob
  assert.ok(kitchen.filterKitchenTypes('płyta').some((t) => t.key === 'hob'), 'szukajka „płyta” → hob');
  assert.ok(kitchen.filterKitchenTypes('indukcja').some((t) => t.key === 'hob'), 'szukajka „indukcja” → hob');
});

test('S557: projekt 3D z hob — płyta indukcyjna na blacie i wycięcie hob, BEZ piekarnika i listwy', () => {
  const els = setupRun([it('base-door', 600), it('hob', 600), it('base-door', 600)]); // szerszy ciąg: wycięcie nie jest dociągane do marginesu 40 mm
  const cooktops = els.filter((e) => e.appliance === 'cooktop');
  assert.equal(cooktops.length, 1, 'jedna płyta indukcyjna na blacie');
  const ovens = els.filter((e) => e.appliance === 'oven' || e.kind === 'piekarnik' || /piekarnik/i.test(e.name || ''));
  assert.equal(ovens.length, 0, 'brak piekarnika w projekcie (hob bez piekarnika)');
  const rails = els.filter((e) => e.kind === 'listwa' || e.part === 'c-oven-rail' || /listwa nad piekarnikiem/i.test(e.name || ''));
  assert.equal(rails.length, 0, 'brak listwy nad piekarnikiem');
  const top = els.find((e) => e.isCountertop);
  assert.ok(top && Array.isArray(top.cutouts), 'blat z wycięciami');
  const hobs = top.cutouts.filter((c) => c.type === 'hob');
  assert.equal(hobs.length, 1, 'jedno wycięcie pod płytę');
  const h = hobs[0];
  assert.equal(h.w, 560); assert.equal(h.d, 490);
  assert.ok(Math.abs(h.r - 10) < 0.01, 'promień narożnika 10 mm jak w szablonie blat.js');
  const wc = cutoutWorldCenter(top, h);
  assert.ok(Math.abs(wc.x - cooktops[0].transform.x) < 1, 'wycięcie X pod płytą (' + wc.x.toFixed(0) + ' vs ' + cooktops[0].transform.x.toFixed(0) + ')');
  assert.ok(Math.abs(wc.z - cooktops[0].transform.z) < 1, 'wycięcie Z pod płytą (' + wc.z.toFixed(0) + ' vs ' + cooktops[0].transform.z.toFixed(0) + ')');
  const hobEl = cooktops[0];
  assert.ok(hobEl, 'element płyty (kuchenka-indukcyjna) w projekcie');
  assert.ok(hobEl.transform.y > 800, 'płyta na blacie (y > 800 mm), nie w szafce');
});

test('S557: hob z agd:false — brak płyty i brak wycięcia (spójne z oven)', () => {
  const els = setupRun([it('hob', 600, { agd: false })]);
  assert.equal(els.filter((e) => e.appliance === 'cooktop' || e.kind === 'kuchenka-indukcyjna').length, 0, 'bez płyty przy agd:false');
  const top = els.find((e) => e.isCountertop);
  assert.ok(top && !(top.cutouts || []).some((c) => c.type === 'hob'), 'bez wycięcia hob przy agd:false');
  assert.equal(els.filter((e) => e.appliance === 'oven' || e.kind === 'piekarnik').length, 0, 'nadal bez piekarnika');
});

test('S557: BOM, rozkrój i wiercenia widzą wycięcie hob (jak przy oven)', () => {
  const els = setupRun([it('hob', 600)]);
  const top = els.find((e) => e.isCountertop);
  const b = bom.computeBOM();
  const row = b.rows.find((r) => r.elId === top.id);
  assert.ok(row, 'wiersz BOM blatu');
  const cutTxt = i18n.tIn('bom.cutHob', 'pl');
  assert.ok(row.name.includes(cutTxt), 'BOM: dopisek wycięcia pod płytę (' + row.name + ' / ' + cutTxt + ')');
  const panels = cut.collectPanels();
  const cp = panels.find((p) => p.w === Math.round(top.width) && p.h === Math.round(top.height) && p.name.includes(cutTxt));
  assert.ok(cp, 'rozkrój: blat z dopiskiem wycięcia pod płytę');
  const dm = drilling.computeDrilling(store.state.elements, null, { groups: store.state.groups });
  const holes = ((dm[top.id] && dm[top.id].whole) || []).filter((hh) => hh.type === 'cutout');
  assert.equal(holes.length, 1, 'wiercenia/rysunek: wycięcie blatu');
  assert.equal(Math.round(holes[0].w), 560); assert.equal(Math.round(holes[0].h), 490);
});

test('S557: oven bez zmian — nadal piekarnik + płyta + wycięcie hob', () => {
  const els = setupRun([it('oven', 600, { agd: true })]);
  assert.equal(els.filter((e) => e.appliance === 'oven').length, 1, 'piekarnik w szafce');
  assert.equal(els.filter((e) => e.appliance === 'cooktop').length, 1, 'płyta na blacie');
  const top = els.find((e) => e.isCountertop);
  assert.ok((top.cutouts || []).some((c) => c.type === 'hob'), 'wycięcie hob nad piekarnikiem');
});

test('S557: UI kreatora — checkbox płyty dla hob + źródła (front doors, AGD w projekcie/elevacji)', () => {
  const UI = read('public/js/kitchen/kitchen-ui.js');
  const CORE = read('public/js/kitchen/kitchen-core.js');
  const PROJ = read('public/js/kitchen/kitchen-project.js');
  const ELEV = read('public/js/kitchen/kitchen-elevation.js');
  assert.match(UI, /tp\.key === 'oven' \|\| tp\.key === 'hob'[\s\S]{0,220}kt\.agdHob/, 'checkbox AGD/płyta w panelu właściwości hob');
  assert.match(CORE, /key: 'hob'[^\n]*kind: 'szafka-kuchenna'/, 'definicja hob');
  assert.match(ELEV, /\(b\.type\.key === 'oven' \|\| b\.type\.key === 'hob'\) && b\.item\.agd !== false\) add\('hob'/, 'wycięcie hob w counterCutoutsFor dla hob');
  assert.match(PROJ, /\(tp\.key === 'oven' \|\| tp\.key === 'hob'\) && it\.item\.agd !== false/, 'płyta indukcyjna generowana dla hob bez piekarnika');
});
