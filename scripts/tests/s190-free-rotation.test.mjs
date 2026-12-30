// S190: swobodny obrót o zadany kąt (dekoracje i meble) — pole w stopniach, przyciski lewo/prawo, zapis ry, undo, i18n.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import * as store from '../../public/js/store.js';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const PROPS = read('public/js/props.js');
const HTML = read('public/index.html');
const APP = readAppSrc();

function freshState() {
  store.setState(store.emptyState('test'));
  store.clearHistory();
  store.setSelectedId(null);
  store.setMultiSelect([]);
  store.setPickedGroup(false);
}

test('S190: i18n PL/EN — p.rotation, podpowiedź, reset, przyciski lewo/prawo', () => {
  i18n.setLang('pl');
  assert.equal(i18n.t('p.rotation'), 'Obrót');
  assert.match(i18n.t('p.rotationHint'), /0–359/);
  assert.ok(i18n.t('p.rotationLeft').includes('lewo'));
  assert.ok(i18n.t('p.rotationRight').includes('prawo'));
  assert.ok(i18n.t('p.rotationReset'));
  assert.ok(i18n.t('p.rotUndo'));
  assert.ok(i18n.t('sel.rotLeft').includes('lewo'));
  assert.ok(i18n.t('sel.rotRight').includes('prawo'));
  i18n.setLang('en');
  assert.equal(i18n.t('p.rotation'), 'Rotation');
  assert.match(i18n.t('p.rotationHint'), /0–359/);
  assert.ok(i18n.t('p.rotationLeft').includes('left'));
  assert.ok(i18n.t('p.rotationRight').includes('right'));
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
  i18n.setLang('pl');
});

test('S190: konwersja stopnie/radiany i normalizacja 0–359', () => {
  assert.ok(Math.abs(store.degToRad(90) - Math.PI / 2) < 1e-12);
  assert.ok(Math.abs(store.degToRad(180) - Math.PI) < 1e-12);
  assert.equal(store.radToDeg(Math.PI / 2), 90);
  assert.equal(store.radToDeg(-Math.PI / 2), 270);
  assert.equal(store.normDeg(-90), 270);
  assert.equal(store.normDeg(360), 0);
  assert.equal(store.normDeg(720), 0);
  assert.equal(store.normDeg(450), 90);
  assert.equal(store.normDeg(NaN), 0);
  assert.equal(store.roundDeg(359.6), 0);
  assert.equal(store.roundDeg(45.4), 45);
});

test('S190: panel właściwości — pole "Obrót" w stopniach 0–359, krok 1, inputmode numeric, 44 px', () => {
  assert.ok(PROPS.includes("t('p.rotation') + ' (°)</label>'"), 'etykieta Obrót (°)');
  assert.match(PROPS, /id="p-rot-y"[^>]*min="0"[^>]*max="359"[^>]*step="1"[^>]*inputmode="decimal"/, 'pole numeryczne 0–359 step 1');
  assert.match(PROPS, /id="p-rot-y"[^>]*min-height:44px/, 'czytelne 44 px');
  for (const id of ['p-rot-y-wrap', 'rot-y-left', 'rot-y-right', 'rot-y-reset']) {
    assert.ok(PROPS.includes('id="' + id + '"'), id);
  }
  assert.ok(PROPS.includes('store.applyYawDeg'), 'zapis przez applyYawDeg (transform.ry + undo)');
  assert.ok(PROPS.includes("rotInp.onkeydown") && PROPS.includes("e.key === 'Enter'"), 'zatwierdzanie Enterem');
  // Lewo i prawo mają być obok siebie (ten sam wiersz, bez pola licznikowego między nimi).
  const iL = PROPS.indexOf('id="rot-y-left"');
  const iR = PROPS.indexOf('id="rot-y-right"');
  assert.ok(iL > 0 && iR > iL, 'kolejność lewo/prawo');
  const between = PROPS.slice(PROPS.indexOf('⟲ −90°</button>', iL) + 1, iR);
  assert.ok(!between.includes('<input') && !between.includes('id="') && !between.includes('p-rot-y'), 'przyciski obrotu sąsiadują bezpośrednio');
  // Pole w głównej części panelu (poza zwijanymi "Zaawansowanymi"); S398: w trybie Prosto ukryte klasą props-adv (widoczne w „Więcej”).
  assert.ok(PROPS.indexOf("'<div class=\"props-adv\">' + freeRotHtml + '</div>' +") > 0, 'pole obrotu w głównej części panelu (props-adv)');
});

test('S190: pasek narzędzi — obrót w lewo i w prawo obok siebie, obsługa w app.js', () => {
  const bar = HTML.slice(HTML.indexOf('<div id="sel-toolbar"'), HTML.indexOf('<button id="btn-cinema-exit"'));
  const iL = bar.indexOf('data-selact="rotleft"');
  const iR = bar.indexOf('data-selact="rotright"');
  assert.ok(iL > 0 && iR > iL, 'przyciski lewo/prawo w pasku');
  assert.match(bar.slice(iL, iR + 60), /data-selact="rotleft"[\s\S]*?<\/button>\s*<button data-selact="rotright"/, 'lewo i prawo sąsiadują');
  assert.match(APP, /act === 'rotleft' \? -90 : 90/, 'lewo = −90°, prawo = +90°');
  assert.ok(APP.includes('store.rotateYawByDeg'), 'pasek używa tego samego obrotu co panel');
});

test('S190: dekoracja — absolutne ustawienie transform.ry, undo/redo, zaznaczenie bez zmian', () => {
  freshState();
  const dec = { id: 'dec1', type: 'appliance', appliance: 'painting', name: 'Obraz', transform: { x: 100, y: 1500, z: -2000, rx: 0, ry: Math.PI, rz: 0 } };
  store.state.elements.push(dec);
  store.setSelectedId('dec1');
  let calls = 0;
  const prev = store.hooks.afterStateChange;
  store.hooks.afterStateChange = () => { calls++; };
  try {
    const ok = store.applyYawDeg(dec, 30, { label: i18n.t('p.rotUndo') });
    assert.equal(ok, true);
    assert.ok(Math.abs(store.getEl('dec1').transform.ry - Math.PI / 6) < 1e-9, 'ry = 30° (absolutnie)');
    assert.equal(calls, 1, 'afterStateChange (scena/DRC)');
    assert.equal(store.selectedId, 'dec1', 'zaznaczenie bez zmian');
    assert.equal(store.applyYawDeg(store.getEl('dec1'), 30), false, 'brak zmiany = brak wpisu undo');
    store.undo();
    assert.ok(Math.abs(store.getEl('dec1').transform.ry - Math.PI) < 1e-9, 'undo przywraca 180°');
    store.redo();
    assert.ok(Math.abs(store.getEl('dec1').transform.ry - Math.PI / 6) < 1e-9, 'redo przywraca 30°');
  } finally {
    store.hooks.afterStateChange = prev;
  }
});

test('S190: mebel — obrót całej grupy wokół środka/osi, zapis ry, undo', () => {
  freshState();
  const gid = 'g1';
  store.state.groups.push({ id: gid, name: 'Szafka', memberIds: ['m1', 'm2'], assembly: { kind: 'szafka', params: {}, origin: { x: 50, y: 0, z: 0 }, rotation: 0 } });
  const m1 = { id: 'm1', type: 'panel', name: 'Bok L', groupId: gid, transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } };
  const m2 = { id: 'm2', type: 'panel', name: 'Bok P', groupId: gid, transform: { x: 100, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } };
  store.state.elements.push(m1, m2);
  store.setSelectedId('m1');
  const prev = store.hooks.afterStateChange;
  store.hooks.afterStateChange = () => {};
  try {
    const ok = store.applyYawDeg(m1, 90, { group: true });
    assert.equal(ok, true);
    const a = store.getEl('m1'), b = store.getEl('m2');
    assert.ok(Math.abs(a.transform.ry - Math.PI / 2) < 1e-9 && Math.abs(b.transform.ry - Math.PI / 2) < 1e-9, 'oba elementy obrócone o 90°');
    assert.ok(Math.abs(a.transform.x - 50) < 1e-9 && Math.abs(a.transform.z + 50) < 1e-9, 'm1 wokół środka (50,0)');
    assert.ok(Math.abs(b.transform.x - 50) < 1e-9 && Math.abs(b.transform.z - 50) < 1e-9, 'm2 wokół środka (50,0)');
    assert.equal(store.getGroup(gid).assembly.rotation, 270, 'assembly.rotation zsynchronizowane (odwrotny znak)');
    assert.equal(store.selectedId, 'm1', 'zaznaczenie grupy bez zmian');
    store.undo();
    assert.ok(Math.abs(store.getEl('m1').transform.x) < 1e-9 && Math.abs(store.getEl('m1').transform.z) < 1e-9, 'undo przywraca pozycję');
    assert.ok(Math.abs(store.getEl('m1').transform.ry) < 1e-9, 'undo przywraca kąt');
  } finally {
    store.hooks.afterStateChange = prev;
  }
});

test('S190: przyciski względne ±90 i reset 0°', () => {
  freshState();
  const el = { id: 'e1', type: 'panel', name: 'P', transform: { x: 0, y: 0, z: 0, rx: 0, ry: Math.PI / 2, rz: 0 } };
  store.state.elements.push(el);
  const prev = store.hooks.afterStateChange;
  store.hooks.afterStateChange = () => {};
  try {
    store.rotateYawByDeg(store.getEl('e1'), 90);
    assert.equal(store.roundDeg(store.radToDeg(store.getEl('e1').transform.ry)), 180);
    store.rotateYawByDeg(store.getEl('e1'), -90);
    assert.equal(store.roundDeg(store.radToDeg(store.getEl('e1').transform.ry)), 90);
    store.applyYawDeg(store.getEl('e1'), 0);
    assert.equal(store.getEl('e1').transform.ry, 0, 'reset 0°');
  } finally {
    store.hooks.afterStateChange = prev;
  }
});

test('S190: DRC czyta transform.ry (kolizje po obrocie)', () => {
  const DRC = read('public/js/drc.js');
  assert.match(DRC, /transform\.ry/);
  assert.ok(PROPS.includes('store.hooks.afterStateChange'));
});
