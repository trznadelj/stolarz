// S352: Prowadnice (linie pomocnicze w stylu SketchUp) - czysta logika, zapis, widocznosc, UI i i18n.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as guides from '../../public/js/guides.js';
import { guidesSceneVisible } from '../../public/js/guides-scene.js';
import { normalizeProject, serializeProject, KNOWN_FIELDS } from '../../public/js/project-schema.js';
import { resetStore, resetStorage } from './helpers.mjs';
import { readInteractionSrc } from './interaction-src.mjs';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const APP = readAppSrc();
const HTML = read('public/index.html');
const CSS = read('public/style.css');
const SCENE = read('public/js/scene.js');
const INTERACTION = readInteractionSrc();
const SW = read('public/sw.js');
const GUIDES_SCENE = read('public/js/guides-scene.js');

test('S352: prowadnica z punktu+osi, z offsetu i przez dwa punkty - typy i normalizacja', () => {
  const ax = guides.createGuide({ type: 'axis', origin: { x: 10, y: 20, z: 30 }, axis: 'y' });
  assert.ok(ax);
  assert.equal(ax.type, 'axis');
  assert.equal(ax.axis, 'y');
  assert.deepEqual(ax.dir, { x: 0, y: 1, z: 0 });
  assert.deepEqual(ax.origin, { x: 10, y: 20, z: 30 });

  const off = guides.offsetGuideFromDrag({
    start: { x: 0, y: 0, z: 0 }, edgeDir: { x: 0, y: 1, z: 0 },
    planeNormal: { x: 0, y: 0, z: 1 }, target: { x: 120, y: 0, z: 0 }
  });
  assert.equal(off.type, 'offset');
  assert.equal(off.offset, 120);
  assert.deepEqual(off.origin, { x: 120, y: 0, z: 0 }, 'punkt startowy przesuniety prostopadle do krawedzi');
  assert.deepEqual(off.dir, { x: 0, y: 1, z: 0 }, 'prowadnica rownolegla do krawedzi');
  const og = guides.createGuide(off);
  assert.equal(og.type, 'offset');
  assert.equal(og.offset, 120);

  const explicit = guides.offsetGuideFromDrag({
    start: { x: 0, y: 0, z: 0 }, edgeDir: { x: 1, y: 0, z: 0 },
    planeNormal: { x: 0, y: 0, z: 1 }, target: { x: 0, y: 45, z: 0 }, offset: 200
  });
  assert.equal(explicit.offset, 200, 'type-to-set wymusza dokladny offset');
  assert.equal(explicit.origin.x, 0);
  assert.equal(explicit.origin.y, 200, 'zachowana strona ruchu');

  const line = guides.createGuide({ a: { x: 100, y: 0, z: 0 }, b: { x: 100, y: 0, z: 500 } });
  assert.equal(line.type, 'line');
  assert.deepEqual(line.dir, { x: 0, y: 0, z: 1 });
  assert.equal(guides.createGuide({ type: 'axis', origin: { x: 0, y: 0, z: 0 }, axis: 'q' }), null, 'zly typ osi odrzucony');
  assert.equal(guides.createGuide({ type: 'offset', origin: { x: 0, y: 0, z: 0 }, dir: { x: 1, y: 0, z: 0 }, offset: 0 }), null, 'zerowy offset odrzucony');
});

test('S352: osie, krawedzie w scianie, wybor kierunku rownoleglego i clamp/parse/type-to-set', () => {
  const X = { x: 1, y: 0, z: 0 }, Y = { x: 0, y: 1, z: 0 }, Z = { x: 0, y: 0, z: 1 };
  assert.equal(guides.dominantAxis({ x: 3, y: -8, z: 2 }), 'y');
  assert.deepEqual(guides.axisDir('z'), Z);
  const inPlane = guides.edgeDirsForAxes([X, Y, Z], Y);
  assert.equal(inPlane.length, 2, 'dwie krawedzie lezace w plaszczyznie sciany (normalna Y)');
  assert.ok(inPlane.every((d) => Math.abs(d.y) < 1e-6));
  const parallel = guides.chooseParallelDir([X, Z], { x: 0, y: 0, z: 100 }, Y);
  assert.deepEqual(parallel, X, 'ruch w Z -> prowadnica rownolegla do X');
  const ax = guides.axisGuideFromDrag({ x: 5, y: 5, z: 5 }, { x: 5, y: 95, z: 5 });
  assert.equal(ax.type, 'axis');
  assert.equal(ax.axis, 'y');
  assert.deepEqual(ax.origin, { x: 5, y: 5, z: 5 });

  assert.equal(guides.clampGuideOffset(0), 0);
  assert.equal(guides.clampGuideOffset(-5), 0);
  assert.equal(guides.clampGuideOffset(0.4), 0);
  assert.equal(guides.clampGuideOffset(1), 1);
  assert.equal(guides.clampGuideOffset(120.46), 120.5);
  assert.equal(guides.clampGuideOffset(999999), guides.GUIDE_MAX_OFFSET);
  assert.equal(guides.clampGuideOffset('abc'), 0);
  assert.equal(guides.parseGuideLength('120'), 120);
  assert.equal(guides.parseGuideLength(' 22,5 '), 22.5);
  assert.equal(guides.parseGuideLength('120 mm'), 120);
  assert.equal(guides.parseGuideLength('0'), null);
  assert.equal(guides.parseGuideLength('-4'), null);
  assert.equal(guides.parseGuideLength(''), null);
  assert.equal(guides.parseGuideLength('abc'), null);
  assert.equal(guides.parseGuideLength('200000'), guides.GUIDE_MAX_OFFSET);
  let t = '';
  for (const k of ['1', '2', '0', '.', '5', '.']) t = guides.typedAppend(t, k);
  assert.equal(t, '120.5', 'cyfry i tylko jeden separator dziesietny');
  assert.equal(guides.typedBackspace('120.'), '120');
});

test('S352: snap do prowadnic - najblizszy punkt, przecięcie osi i filtr plaszczyzny', () => {
  const x = guides.createGuide({ type: 'axis', origin: { x: 0, y: 0, z: 0 }, axis: 'x' });
  const z = guides.createGuide({ type: 'axis', origin: { x: 200, y: 0, z: 50 }, axis: 'z' });
  const cp = guides.closestPointOnGuide(x, { x: 50, y: 12, z: -3 });
  assert.deepEqual(cp, { x: 50, y: 0, z: 0 });
  assert.deepEqual(guides.guideIntersection(x, z), { x: 200, y: 0, z: 0 });
  const inter = guides.guideIntersections([x, z]);
  assert.equal(inter.length, 1);
  assert.deepEqual(inter[0], { x: 200, y: 0, z: 0 });
  const snap = guides.snapPointOnGuides({ x: 50, y: 4, z: 0 }, [x], 10);
  assert.ok(snap);
  assert.deepEqual(snap.point, { x: 50, y: 0, z: 0 });
  assert.ok(snap.distance <= 4.01);
  assert.equal(guides.snapPointOnGuides({ x: 50, y: 4, z: 0 }, [x], 2), null, 'poza progiem snapu');
  assert.ok(guides.snapPointOnGuides({ x: 50, y: 0, z: 0 }, [x], 10, { normal: { x: 0, y: 1, z: 0 }, constant: 0 }));
  assert.equal(guides.snapPointOnGuides({ x: 50, y: 0, z: 0 }, [x], 10, { normal: { x: 0, y: 1, z: 0 }, constant: -100 }), null, 'prowadnica poza plaszczyzna sciany');
});

test('S352: zapis w store, undo/redo, serializacja projektu i stare projekty bez guides', () => {
  resetStore(store); resetStorage(); i18n.setLang('pl');
  assert.deepEqual(store.state.guides, [], 'nowy projekt ma pusta liste prowadnic');
  const g = guides.createGuide({ type: 'axis', origin: { x: 0, y: 100, z: 0 }, axis: 'x' });
  store.pushUndo(i18n.t('guide.undo'));
  store.state.guides.push(g);
  assert.equal(store.state.guides.length, 1);
  store.undo();
  assert.deepEqual(guides.guidesOf(store.state), [], 'undo usuwa prowadnice');
  store.redo();
  assert.equal(store.state.guides.length, 1, 'redo przywraca prowadnice');
  assert.equal(store.state.guides[0].id, g.id);

  const saved = store.serializeProject();
  assert.equal(saved.guides.length, 1, 'projekt JSON zawiera prowadnice');
  assert.equal(saved.guides[0].type, 'axis');
  assert.equal(saved.guides[0].axis, 'x');
  const norm = normalizeProject(saved);
  assert.equal(norm.guides.length, 1);
  assert.deepEqual(norm.guides[0].origin, { x: 0, y: 100, z: 0 });
  assert.ok(KNOWN_FIELDS.includes('guides'), 'guides na allowliscie schematu');

  const old = normalizeProject({ name: 'Stary projekt', elements: [] });
  assert.deepEqual(old.guides, [], 'stary projekt bez guides dostaje []');
  const dirty = serializeProject({ name: 'X', elements: [], guides: [
    { id: 'ok', type: 'offset', origin: { x: 1, y: 2, z: 3 }, dir: { x: 0, y: 0, z: 99 }, offset: 999999 },
    { type: 'axis', origin: { x: 'zle', y: 0, z: 0 }, dir: { x: 1, y: 0, z: 0 } },
    null
  ] });
  assert.equal(dirty.guides.length, 1, 'uszkodzone prowadnice odrzucone');
  assert.equal(dirty.guides[0].type, 'offset');
  assert.equal(dirty.guides[0].offset, guides.GUIDE_MAX_OFFSET);
  assert.deepEqual(dirty.guides[0].dir, { x: 0, y: 0, z: 1 }, 'kierunek znormalizowany');
});

test('S352: widocznosc tylko w trybach edycji, przelacznik localStorage, brak w Prezentacji', () => {
  resetStorage();
  store.setShowGuides(true);
  store.setWorkMode('construction');
  assert.equal(store.guidesVisible(), true);
  assert.equal(guidesSceneVisible(), true);
  store.setWorkMode('furniture');
  assert.equal(store.guidesVisible(), true, 'Pokoj - tryb edycji');
  store.setWorkMode('presentation');
  assert.equal(store.guidesVisible(), false, 'Prezentacja ukrywa prowadnice');
  assert.equal(guidesSceneVisible(), false);
  store.setWorkMode('plan');
  assert.equal(store.guidesVisible(), false, 'Rzut ukrywa prowadnice 3D');
  store.setWorkMode('construction');
  store.setShowGuides(false);
  assert.equal(store.showGuides, false);
  assert.equal(localStorage.getItem(guides.GUIDE_STORAGE_KEY), '0');
  assert.equal(store.guidesVisible(), false, 'wylaczony przelacznik ukrywa prowadnice');
  store.setShowGuides(true);
  assert.equal(localStorage.getItem(guides.GUIDE_STORAGE_KEY), '1');
  assert.equal(store.guidesVisible(), true);
});

test('S352: UI - narzedzie Prowadnica, skrot G, checkbox w Widoku, czyszczenie i i18n PL/EN', () => {
  assert.ok(HTML.includes('id="tool-guide"'), 'przycisk narzedzia w HTML');
  assert.ok(HTML.includes('data-i18n="tool.guide"') && HTML.includes('title="Linia pomocnicza (G)"'), 'etykieta i tooltip PL');
  assert.match(HTML, /<input type="checkbox" id="chk-guides" checked>/, 'checkbox Linie pomocnicze (domyslnie ON)');
  assert.equal(HTML.includes('id="btn-guides-clear"'), false, 'S451: usuniete z menu Widok — wyczysc linie nie nalezy tam');
  assert.ok(CSS.includes('.view-check'), 'styl checkboxa w menu Widok');
  assert.ok(APP.includes("const toolByKey = { KeyV: 'move', KeyX: 'resize', KeyR: 'rotate', KeyP: 'pencil', KeyM: 'measure' }"), 'skroty V/X/P/M bez zmian; S356 dodaje R = Obróć');
  assert.match(APP, /e\.code === 'KeyG' && !e\.shiftKey[^\n]*setToolUI\('guide'\)/, 'G wybiera Prowadnice w Meblu');
  assert.ok(APP.includes("store.setShowGuides(chkGuides.checked)"), 'checkbox zapisuje widocznosc');
  assert.equal(/btn-guides-clear/.test(APP), false, 'S451: obsluga usuniete z menu Widok');
  assert.ok(INTERACTION.includes("store.tool === 'guide'"), 'interakcja obsluguje narzedzie guide');
  assert.ok(INTERACTION.includes('offsetGuideFromDrag') && INTERACTION.includes('commitGuide()'), 'offset i zatwierdzanie w interakcji');
  assert.ok(INTERACTION.includes('guideSnapPoint') && INTERACTION.includes('snapPointOnGuides'), 'Olowek/tool lapie snap do prowadnic');
  assert.ok(SCENE.includes("from './guides-scene.js'") && SCENE.includes('syncGuides(scene)'), 'scena synchronizuje prowadnice');
  assert.ok(GUIDES_SCENE.includes('LineDashedMaterial') && GUIDES_SCENE.includes('depthTest'), 'kreskowane linie i glebia');
  assert.ok(SW.includes('./js/guides.js') && SW.includes('./js/guides-scene.js'), 'service worker cache zawiera moduly');

  const keys = ['tool.guide', 'tool.desc.guide', 'tool.guideHint', 'btn.guides', 'btn.guidesClear', 'btn.guidesClear.desc', 'guide.undo', 'guide.clearUndo', 'guide.hud.start', 'guide.hint.start', 'guide.hud.offset', 'guide.hud.offsetTyped', 'guide.hint.offset', 'guide.hud.axis', 'guide.hint.axis', 'guide.cleared', 'guide.empty'];
  for (const k of keys) {
    const pl = i18n.tIn(k, 'pl'), en = i18n.tIn(k, 'en');
    assert.ok(pl && en && pl !== k && en !== k, 'i18n PL/EN: ' + k);
  }
  i18n.setLang('pl');
  assert.equal(i18n.t('tool.guide'), 'Linia pomocnicza');
  i18n.setLang('en');
  assert.equal(i18n.t('tool.guide'), 'Guide line');
  i18n.setLang('pl');
  assert.equal(i18n.checkI18nParity().ok, true, 'parytet PL/EN zachowany');
});

test('S352: interaction.js importuje guideEndpoints z guides.js (regresja ReferenceError)', () => {
  const imp = INTERACTION.split('\n').find((l) => l.includes("from './guides.js'")) || '';
  assert.ok(imp.includes('guideEndpoints'), 'interaction.js musi importowac guideEndpoints');
  assert.ok(/export function guideEndpoints/.test(read('public/js/guides.js')), 'guides.js eksportuje guideEndpoints');
});
