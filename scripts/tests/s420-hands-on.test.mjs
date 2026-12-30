// S420: hands-on poprawki — prowadnice (prostokat z roznych glebokosci, clip, etykieta, HUD),
// szablon (auto-select, auto-fit, przelaczanie zestawu), Olowek (auto-select), uchwyty, Warsztat/instrukcja,
// kosmetyka (srednik, luzna plyta, wymiary).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as guides from '../../public/js/guides.js';
import * as i18n from '../../public/js/i18n.js';
import * as templates from '../../public/js/templates.js';
import { resetGuidesScene, syncGuides, getGuidesGroup } from '../../public/js/guides-scene.js';
import { readInteractionSrc } from './interaction-src.mjs';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const INTERACTION = readInteractionSrc();
const APP = readAppSrc();
const APP_LIB = read('public/js/app-library.js');
const TEMPLATES = read('public/js/templates.js');
const SCENE = read('public/js/scene.js');
const DIMS = read('public/js/scene-dims.js');
const SCENE_GUIDES = read('public/js/guides-scene.js');
const STEPS = read('public/js/assembly-steps.js');
const HTML = read('public/index.html');
const UX = read('public/js/s404-ux.js');
const ASSEMBLY = read('public/assembly.html');

test('S420 (1): prostokat z 4 linii w roznych glebokosciach (offset z krawedzi) — CTA aktywne', () => {
  const wall = [
    guides.createGuide({ type: 'line', origin: { x: 0, y: 0, z: 0 }, dir: { x: 1, y: 0, z: 0 } }),
    guides.createGuide({ type: 'line', origin: { x: 0, y: 300, z: 50 }, dir: { x: 1, y: 0, z: 0 } }),
    guides.createGuide({ type: 'line', origin: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 1, z: 0 } }),
    guides.createGuide({ type: 'line', origin: { x: 600, y: 0, z: 100 }, dir: { x: 0, y: 1, z: 0 } })
  ];
  const r = guides.detectGuideRectangle(wall);
  assert.ok(r, 'prostokat wykryty mimo roznej glebokosci linii');
  assert.ok(Math.abs(r.width - 600) < 0.5 && Math.abs(r.height - 300) < 0.5);
  const prog = guides.guideProgress(wall);
  assert.equal(prog.ok, true, 'przycisk Utworz plyte z linii aktywny');
  assert.equal(prog.count, 4);
  // skos nadal nie jest prostokatem
  const skew = [
    guides.createGuide({ type: 'axis', origin: { x: 0, y: 0, z: 0 }, axis: 'x' }),
    guides.createGuide({ type: 'axis', origin: { x: 0, y: 0, z: 300 }, axis: 'x' }),
    guides.createGuide({ type: 'line', origin: { x: 0, y: 0, z: 0 }, dir: { x: 1, y: 0, z: 1 } }),
    guides.createGuide({ type: 'line', origin: { x: 0, y: 0, z: 300 }, dir: { x: 1, y: 0, z: 1 } })
  ];
  assert.equal(guides.detectGuideRectangle(skew), null);
  assert.equal(guides.guideProgress(skew).ok, false);
});

test('S420 (2): linie przyciete do plyty gospodarza + etykieta odstepu', () => {
  resetStore(store);
  store.setWorkMode('construction');
  const panel = store.newPanel({ name: 'Drzwi', width: 600, height: 300, thickness: 18 });
  panel.transform = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
  store.state.elements.push(panel);
  const g = guides.createGuide({ type: 'offset', origin: { x: 0, y: 150, z: 0 }, dir: { x: 1, y: 0, z: 0 }, offset: 100 });
  g.hostId = panel.id;
  store.state.guides = [g];
  resetGuidesScene();
  syncGuides(new THREE.Scene());
  const grp = getGuidesGroup();
  const child = grp.children[0];
  const line = child.children.find((c) => c.isLine);
  const pos = line.geometry.attributes.position;
  const len = Math.hypot(pos.getX(0) - pos.getX(pos.count - 1), pos.getY(0) - pos.getY(pos.count - 1), pos.getZ(0) - pos.getZ(pos.count - 1));
  assert.ok(len <= 600 + 2 * 120 + 5, 'linia nie lata przez caly pokoj (dlugosc ' + Math.round(len) + ' mm)');
  assert.ok(child.children.some((c) => c.isSprite), 'etykieta odstepu (100 mm) na linii');
  resetGuidesScene();
  assert.ok(SCENE_GUIDES.includes('guideClipBox') && SCENE_GUIDES.includes('makeGuideLabelSprite'));
  assert.ok(INTERACTION.includes('hostId: (el && el.id) || null'));
});

test('S420 (3): HUD linii — podpowiedz "kliknij krawedz" mimo licznika', () => {
  assert.equal(i18n.tIn('guide.hud.clickEdge', 'pl'), 'Kliknij krawędź, żeby dodać linię');
  assert.equal(i18n.tIn('guide.hud.clickEdge', 'en'), 'Click an edge to add a line');
  assert.ok(INTERACTION.includes("i18nText('guide.hud.clickEdge')"));
  assert.ok(INTERACTION.includes("enabled: prog.ok"));
});

test('S420 (4): szablon — auto-select calego zestawu, bez zbednego zawieszenia w szafce stojacej', () => {
  resetStore(store);
  store.setWorkMode('construction');
  const res = templates.applyTemplate('szafka', null, { noRecent: true });
  assert.ok(res && res.gid);
  const ids = store.state.elements.filter((e) => e.groupId === res.gid).map((e) => e.id);
  assert.ok(ids.length > 1);
  assert.equal(store.pickedGroup, true, 'caly zestaw zaznaczony');
  assert.ok(ids.includes(store.selectedId), 'wybrany element z zestawu');
  assert.equal(store.multiSelect.length, ids.length, 'multiSelect = wszystkie elementy zestawu');
  assert.ok(!store.state.hardware.some((h) => h.type === 'suspension'), 'szafka stojaca bez zawieszenia');
  // auto-fit po szablonie w app.js (frameElements na elementach grupy)
  assert.ok(APP.includes('scene.frameElements(ids)'));
  assert.ok(APP.includes('templates.applyTemplate(t.kind)'));
  resetStore(store);
  const res2 = templates.applyTemplate('szafka-wiszaca', null, { noRecent: true });
  assert.ok(res2 && store.state.hardware.some((h) => h.type === 'suspension'), 'szafka wiszaca ma zawieszenie');
  assert.ok(TEMPLATES.includes("store.hooks.setTool('move')" ), 'S430: szablon przelacza narzedzie na Przesun');
});

test('S420 (5): ponowny klik przelacza element <-> zestaw; Zaznacz wszystko z toastem; uchwyty tez dla zestawu', () => {
  // S693: ponowny klik przechodzi drabinkę kuchnia -> szafka -> element (nextClickScope/applyClickSelection) zamiast S420 nextGroup
  assert.ok(INTERACTION.includes('nextClickScope') && INTERACTION.includes('applyClickSelection(clickEl)'));
  assert.ok(INTERACTION.includes('store.setMultiSelect(scope ==='));
  assert.ok(APP_LIB.includes('store.hooks.toast('));
  assert.ok(APP_LIB.includes("sel.allToast"));
  assert.ok(i18n.tIn('sel.allToast', 'pl').includes('{n}'));
  assert.ok(!SCENE.includes('if (!el || store.pickedGroup) return;'), 'uchwyty takze przy zaznaczeniu zestawu');
  assert.ok(SCENE.includes('if (!el) return; // S420'));
});

test('S420 (6): Olowek — auto-select nowej plyty i powrot na Przesun (hook switchTool)', () => {
  assert.ok(INTERACTION.includes("store.hooks.switchTool('move')"));
  assert.ok(INTERACTION.includes('store.setMultiSelect([el.id])'));
  assert.ok(APP.includes('store.hooks.switchTool'));
  assert.ok(APP.includes('store.hooks.switchTool = setToolUI'), 'S430: hook switchTool widzi setToolUI (bindEvents)');
});

test('S420 (7): Warsztat — PDF i Instrukcja dostepne z Listy czesci, instrukcja w tej samej karcie z powrotem', () => {
  const parts = HTML.slice(HTML.indexOf('id="ws-panel-parts"'), HTML.indexOf('id="ws-panel-cut"'));
  assert.ok(parts.includes('data-ws-pdf="1"'), 'PDF w Liscie czesci');
  assert.ok(parts.includes('data-ws-open="btn-assembly-menu"'), 'Instrukcja w Liscie czesci');
  assert.ok(UX.includes("querySelectorAll('[data-ws-pdf]')"), 'handler PDF dla wszystkich przyciskow');
  assert.ok(APP.includes("window.open('assembly.html', '_blank')"), 'S424: instrukcja w nowej karcie (edytor zostaje)');
  assert.ok(ASSEMBLY.includes('Wróć do projektu') && ASSEMBLY.includes('href="index.html"'), 'wyrazny powrot do projektu');
});

test('S420 (8): kosmetyka — srednik, luzna plyta zamiast "Montaz - -", stonowane wymiary', () => {
  const pl = i18n.tIn('drill.bitsTitle', 'pl');
  assert.ok(pl.includes('średniki'), 'PL: średniki zamiast śedniki');
  assert.ok(!/śednik/i.test(pl));
  assert.ok(!read('public/js/assembly-standalone.js').includes('śednik'));
  assert.ok(STEPS.includes("tf('asm.step.looseGroup')"));
  assert.equal(i18n.tIn('asm.step.looseGroup', 'pl'), 'Płyta (poza zestawem)');
  assert.ok(DIMS.includes('0x3b82f6') && !DIMS.includes('0xff4444'), 'wymiary stonowane (nie czerwone)');
});

