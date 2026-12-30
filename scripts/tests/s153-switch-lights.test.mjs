// S153: przełącznik światła przy drzwiach gasi/zapala światło na górze (taśmy LED sufitu + lampy sufitowe).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import './helpers.mjs';
import { normalizeCeilingLight, CEILING_LIGHT_DEFAULT } from '../../public/js/ceiling-light.js';
import { isCeilingLampElement, isSwitchElement, isLampElement } from '../../public/js/decorations.js';
import { tIn } from '../../public/js/i18n.js';
import { readInteractionSrc } from './interaction-src.mjs';
import { readAppSrc } from './app-src.mjs';

const SCENE_SRC = await readFile(new URL('../../public/js/scene.js', import.meta.url), 'utf8');
const INTERACTION_SRC = readInteractionSrc();
const PROPS_SRC = await readFile(new URL('../../public/js/props.js', import.meta.url), 'utf8');
const APP_SRC = readAppSrc();

function makeToggleHarness(ceilingLight, elements) {
  const calls = { build: 0, room: 0, night: 0, refresh: 0, draft: 0, sync: 0 };
  const store = {
    ceilingLight: Object.assign({}, ceilingLight),
    state: { elements },
    hooks: {
      refreshProps() { calls.refresh++; },
      draftSoon() { calls.draft++; },
      syncCeilingLight() { calls.sync++; }
    },
    setCeilingLight(v) { this.ceilingLight = normalizeCeilingLight(v); }
  };
  const a = SCENE_SRC.indexOf('export function toggleCeilingLights()');
  const b = SCENE_SRC.indexOf('export function toggleCurtain(', a);
  assert.ok(a > 0 && b > a, 'scene.js: brak toggleCeilingLights');
  const src = SCENE_SRC.slice(a, b).replace(/^export /gm, '');
  const buildSceneSteps = function* () { calls.build++; yield; };
  const updateNightLightsSteps = function* () { calls.night++; yield; };
  const toggle = new Function(
    'store', 'normalizeCeilingLight', 'CEILING_LIGHT_DEFAULT', 'isCeilingLampElement',
    'buildSceneSteps', 'updateRoom', 'updateNightLightsSteps', 'withLightBusy',
    src + '\nreturn toggleCeilingLights;'
  )(
    store, normalizeCeilingLight, CEILING_LIGHT_DEFAULT, isCeilingLampElement,
    buildSceneSteps, () => { calls.room++; }, updateNightLightsSteps,
    (fn) => { const r = fn(); if (r && typeof r.next === 'function') { for (const _ of r) { /* drain */ } } } // S154/S212: withLightBusy stub (synchronicznie)
  );
  return { store, calls, toggle };
}

function roomElements() {
  return [
    { id: 'plafon', type: 'appliance', appliance: 'ceiling-plafond', lightOn: true },
    { id: 'zyrandol', type: 'appliance', appliance: 'ceiling-chandelier' },
    { id: 'wiszaca', type: 'appliance', appliance: 'ceiling-pendant', lightOn: true },
    { id: 'sufitowa', type: 'model', model: 'lampa-sufitowa.glb', lightOn: true },
    { id: 'lampka', type: 'model', model: 'lampka.glb', lightOn: true },
    { id: 'przelacznik', type: 'appliance', appliance: 'switch' },
    { id: 'podwojny', type: 'appliance', appliance: 'switch2' }
  ];
}

test('S153: rozpoznawanie lamp sufitowych i przełączników', () => {
  assert.equal(isCeilingLampElement({ type: 'appliance', appliance: 'ceiling-plafond' }), true);
  assert.equal(isCeilingLampElement({ type: 'appliance', appliance: 'ceiling-chandelier' }), true);
  assert.equal(isCeilingLampElement({ type: 'appliance', appliance: 'ceiling-pendant' }), true);
  assert.equal(isCeilingLampElement({ type: 'model', model: 'lampa-sufitowa.glb' }), true);
  assert.equal(isCeilingLampElement({ type: 'model', model: 'lampka.glb' }), false);
  assert.equal(isCeilingLampElement(null), false);
  assert.equal(isSwitchElement({ type: 'appliance', appliance: 'switch' }), true);
  assert.equal(isSwitchElement({ type: 'appliance', appliance: 'switch2' }), true);
  assert.equal(isSwitchElement({ type: 'appliance', appliance: 'socket' }), false);
  assert.equal(isSwitchElement({ type: 'model', model: 'switch' }), false);
  assert.equal(isLampElement({ type: 'model', model: 'lampka.glb' }), true);
});

test('S153: toggleCeilingLights gasi i zapala światło na górze, przywraca jasność, lampki stojące bez zmian', () => {
  const els = roomElements();
  const h = makeToggleHarness({ enabled: true, variant: 'line', color: 'white', brightness: 60 }, els);

  h.toggle(); // ON -> OFF
  assert.equal(h.store.ceilingLight.enabled, false);
  assert.equal(h.store.ceilingLight.brightness, 60, 'jasność LED zachowana przy gaszeniu');
  assert.equal(h.store.ceilingLight.variant, 'perimeter', 'S223: stary line normalizuje się do cove');
  assert.equal(h.store.ceilingLight.color, 'white');
  for (const id of ['plafon', 'zyrandol', 'wiszaca', 'sufitowa']) {
    assert.equal(els.find((e) => e.id === id).lightOn, false, id + ' zgaszona');
  }
  assert.equal(els.find((e) => e.id === 'lampka').lightOn, true, 'lampka stojąca bez zmian');
  assert.ok(h.calls.build >= 1 && h.calls.room >= 1 && h.calls.night >= 1, 'przebudowa sceny, pokoju i świateł nocnych');
  assert.ok(h.calls.refresh >= 1 && h.calls.draft >= 1 && h.calls.sync >= 1, 'odświeżenie paneli i zapisu');

  h.toggle(); // OFF -> ON
  assert.equal(h.store.ceilingLight.enabled, true);
  assert.equal(h.store.ceilingLight.brightness, 60, 'jasność LED przywrócona');
  for (const id of ['plafon', 'zyrandol', 'wiszaca', 'sufitowa']) {
    assert.equal(els.find((e) => e.id === id).lightOn, true, id + ' zapalona');
  }
  assert.equal(els.find((e) => e.id === 'lampka').lightOn, true, 'lampka stojąca nadal bez zmian');

  // Jasność 0 przy włączeniu -> domyślna, żeby światło faktycznie świeciło.
  const els2 = roomElements();
  const h2 = makeToggleHarness({ enabled: false, brightness: 0 }, els2);
  els2.forEach((e) => { if (isCeilingLampElement(e)) e.lightOn = false; });
  h2.toggle();
  assert.equal(h2.store.ceilingLight.enabled, true);
  assert.equal(h2.store.ceilingLight.brightness, CEILING_LIGHT_DEFAULT.brightness);
  assert.equal(els2.find((e) => e.id === 'plafon').lightOn, true);
});

test('S153: toggleCeilingLights bierze pod uwagę lampy sufitowe, gdy LED jest wyłączony', () => {
  const els = roomElements();
  els.forEach((e) => { if (isCeilingLampElement(e)) e.lightOn = e.id === 'zyrandol'; });
  const h = makeToggleHarness({ enabled: false, brightness: 75 }, els);
  h.toggle(); // żyrandol świeci -> gasimy wszystko
  assert.equal(h.store.ceilingLight.enabled, false);
  assert.equal(els.find((e) => e.id === 'zyrandol').lightOn, false);
  assert.equal(els.find((e) => e.id === 'plafon').lightOn, false);
  h.toggle(); // wszystko zgaszone -> zapalamy LED + lampy
  assert.equal(h.store.ceilingLight.enabled, true);
  assert.equal(els.find((e) => e.id === 'zyrandol').lightOn, true);
  assert.equal(els.find((e) => e.id === 'plafon').lightOn, true);
});

test('S153/S407: Prezentacja i edycja - klik/Alt+klik w przełącznik woła toggleLightsNearSwitch (z fallbackiem toggleCeilingLights)', () => {
  const presStart = INTERACTION_SRC.indexOf("if (store.workMode === 'presentation') {");
  assert.ok(presStart > 0, 'brak gałęzi Prezentacji w onPointerDown');
  const pres = INTERACTION_SRC.slice(presStart, INTERACTION_SRC.indexOf('return;', presStart));
  assert.match(pres, /isSwitchElement\(lel\)[^\n]*pauseOrbit\(\);[^\n]*toggleLightsNearSwitch\(lel\.id/, 'S407: Prezentacja: klik w przełącznik gasi lampy w pobliżu (fallback: toggleCeilingLights)');
  assert.match(pres, /isLampElement\(lel\)[^\n]*toggleLamp/, 'Prezentacja: lampa nadal działa');

  const editStart = INTERACTION_SRC.indexOf('if (lampEl && isSwitchElement(lampEl)');
  assert.ok(editStart > 0, 'brak obsługi przełącznika w edycji');
  const edit = INTERACTION_SRC.slice(editStart, editStart + 420);
  assert.match(edit, /altKey\)\s*\|\|\s*wasSelectedOnly/, 'edycja: Alt+klik lub klik w zaznaczony przełącznik');
  assert.match(edit, /toggleLightsNearSwitch\(lampEl\.id/);
  // Pierwszy zwykły klik w edycji nie może gasić światła (warunek altKey/wasSelectedOnly).
  assert.ok(INTERACTION_SRC.indexOf('if (lampEl && isSwitchElement(lampEl)') > INTERACTION_SRC.indexOf('const wasSelectedOnly'));
});

test('S153: panel właściwości, hook i i18n PL/EN', () => {
  assert.match(PROPS_SRC, /isSwitchElement\(el\)/, 'props: blok przełącznika');
  assert.match(PROPS_SRC, /btn-switch-lights/);
  assert.match(PROPS_SRC, /toggleCeilingLights\(\);/, 'props: przycisk woła toggleCeilingLights');
  assert.match(APP_SRC, /store\.hooks\.syncCeilingLight = syncCeilingLightUI/);
  assert.ok(tIn('p.switchLights', 'pl') !== 'p.switchLights' && tIn('p.switchLights', 'pl') !== tIn('p.switchLights', 'en'));
  assert.ok(tIn('p.switchHint', 'pl') !== 'p.switchHint' && tIn('p.switchHint', 'en') !== 'p.switchHint');
  assert.match(tIn('p.switchHint', 'pl'), /światło na górze/);
  assert.match(tIn('p.switchHint', 'en'), /ceiling light/i);
});
