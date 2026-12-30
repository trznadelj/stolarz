import { readAppSrc } from './app-src.mjs';
// S442: kuchnie referencyjne — partia 1 (#01 Biały minimalizm z wyspą, #03 Oliwka z mosiądzem,
// #07 Mała kuchnia L, #09 Japandi z trawertynem): rejestracja, i18n PL/EN, budowa, kolory, AGD, dekoracje.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as i18n from '../../public/js/i18n.js';
import * as groups from '../../public/js/room-groups.js';
import * as cameras from '../../public/js/sample-camera.js';
import { ROOM_PRESETS } from '../../public/js/rooms-data.js';
import { bandRangeFor } from '../../public/js/element-catalog.js';
import { resolveDemoTarget, parseDemoParams, demoSlugForName, buildDemoUrl } from '../../public/js/demo-link.js';
import {
  REF_KITCHENS, REF_MATERIALS, buildRefKitchen, refKitchenStyle, refKitchenDef, isRefKitchenKind, isRefKitchenSlug,
  prepareRefKitchenIcon, loadRefKitchen
} from '../../public/js/demo-kuchnie-ref.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const APP = readAppSrc();
const els = () => store.state.elements || [];
const appCount = (fn) => { const m = {}; els().forEach((e) => { const k = e.appliance; if (k) m[k] = (m[k] || 0) + 1; }); return m[fn] || 0; };
const fronts = () => els().filter((e) => e && (e.type === 'door' || e.type === 'drawer'));
const matColor = (id) => { const m = (store.state.materials || []).find((x) => x && x.id === id); return m && m.color ? String(m.color).toLowerCase() : ''; };

const CASES = [
  { kind: 'kuchnia-ref-01', slug: 'kuchnia-ref-01', pl: 'Biały minimalizm z wyspą', en: 'White minimalism with island',
    room: { width: 5000, height: 2700, depth: 4000 }, runs: ['back', 'island'],
    front: '#f2efe9', top: '#d8c7ae', island: '#d8c7ae', wall: '#ece9e3', floor: '#d8cbb8',
    handle: 'push', apps: ['sink', 'cooktop', 'oven', 'fridgebuilt', 'ceiling-pendant', 'wow-rug', 'curtains'],
    decor: ['model:mlynek-do-pieprzu.glb', 'model:suchiatki.glb', 'model:kubek.glb'] },
  { kind: 'kuchnia-ref-02', slug: 'kuchnia-ref-02', pl: 'Dąb skandynawski', en: 'Scandinavian oak',
    room: { width: 4200, height: 2600, depth: 3600 }, runs: ['back', 'right', 'island'],
    front: '#f2efe8', top: '#c9a273', island: '#c8a574', wall: '#f4f1ea', floor: '#d9c4a7',
    handle: 'bar-128-black', apps: ['sink', 'cooktop', 'oven', 'hoodbuilt', 'dishwasher', 'fridgebuilt', 'hoker', 'ceiling-pendant', 'wow-rug', 'curtains'],
    decor: ['model:deska-do-krojenia.glb', 'model:chleb.glb'] },
  { kind: 'kuchnia-ref-03', slug: 'kuchnia-ref-03', pl: 'Oliwka z mosiądzem', en: 'Olive with brass',
    room: { width: 4500, height: 2700, depth: 3800 }, runs: ['back', 'left'],
    front: '#5c6b4a', top: '#f1efe8', wall: '#e8e3d8', floor: '#c9b79c',
    handle: 'bar-128-brass', apps: ['sink', 'cooktop', 'oven', 'dishwasher', 'hoodbuilt', 'fridge-under', 'ceiling-globe', 'curtains'],
    decor: ['model:patelnia.glb', 'model:donica.glb'] },
  { kind: 'kuchnia-ref-04', slug: 'kuchnia-ref-04', pl: 'Lastryko + fluted dąb', en: 'Terrazzo + fluted oak',
    room: { width: 3400, height: 2600, depth: 2800 }, runs: ['back', 'right'],
    front: '#f2f0ec', top: '#d9cebc', wall: '#f2f0ec', floor: '#d8c9b4',
    handle: 'push', apps: ['sink', 'cooktop', 'oven', 'hoodbuilt', 'dishwasher', 'fridgebuilt', 'ceiling-pendant', 'wow-rug'],
    decor: ['model:donica.glb', 'model:dzbanek.glb'] },
  { kind: 'kuchnia-ref-05', slug: 'kuchnia-ref-05', pl: 'Shaker ecru', en: 'Ecru shaker',
    room: { width: 5200, height: 2800, depth: 4000 }, runs: ['back', 'right', 'island'],
    front: '#ede8dc', top: '#c89b63', wall: '#e4e4df', floor: '#c7a97a',
    handle: 'bar-128-black', apps: ['sink', 'cooktop', 'oven', 'hoodbuilt', 'dishwasher', 'fridgebuilt', 'ceiling-pendant', 'table', 'chair', 'wow-rug', 'curtains'],
    decor: ['model:kwiaty-w-wazonie.glb', 'model:sloik.glb'] },
  { kind: 'kuchnia-ref-06', slug: 'kuchnia-ref-06', pl: 'U z okapem', en: 'U-shape with hood',
    room: { width: 4000, height: 2700, depth: 3200 }, runs: ['back', 'left', 'right'],
    front: '#f1e9d6', top: '#b9814f', wall: '#f2efe8', floor: '#d8cbb8',
    handle: 'bar-128-brass', apps: ['sink', 'cooktop', 'oven', 'hoodbuilt', 'dishwasher', 'fridge-under', 'ceiling-pendant', 'wow-rug'],
    decor: ['model:dzbanek.glb', 'model:garnek.glb'] },
  { kind: 'kuchnia-ref-07', slug: 'kuchnia-ref-07', pl: 'Mała kuchnia L', en: 'Small L kitchen',
    room: { width: 2800, height: 2600, depth: 2400 }, runs: ['back', 'right'],
    front: '#f4f3ef', top: '#d9cebc', wall: '#e6e6e6', floor: '#c9a878',
    handle: 'knob-black', apps: ['sink', 'cooktop', 'oven', 'hoodbuilt', 'dishwasher', 'fridgebuilt', 'ceiling-pendant', 'wow-rug', 'curtains'],
    decor: ['model:kosz-wiklinowy.glb', 'model:donica.glb'] },
  { kind: 'kuchnia-ref-08', slug: 'kuchnia-ref-08', pl: 'Industrialny grafit', en: 'Graphite industrial',
    room: { width: 6000, height: 3000, depth: 4500 }, runs: ['back', 'island'],
    front: '#232323', top: '#2a2a2a', wall: '#8d877e', floor: '#b9a58f',
    handle: 'push', apps: ['sink', 'cooktop', 'oven', 'fridgebuilt', 'ceiling-pendant', 'wow-rug', 'wow-books'],
    decor: ['model:dzbanek.glb', 'model:suchiatki.glb'] },
  { kind: 'kuchnia-ref-09', slug: 'kuchnia-ref-09', pl: 'Japandi z trawertynem', en: 'Japandi with travertine',
    room: { width: 4000, height: 2600, depth: 3200 }, runs: ['back', 'island'],
    front: '#efe9dd', top: '#d8c7ae', island: '#d8c7ae', wall: '#93897a', floor: '#d6c3a5',
    handle: 'push', apps: ['sink', 'cooktop', 'oven', 'fridgebuilt', 'ceiling-pendant', 'wow-rug', 'curtains'],
    decor: ['model:suchiatki.glb', 'wow-olive-branch', 'model:dzbanek.glb'] },
  { kind: 'kuchnia-ref-10', slug: 'kuchnia-ref-10', pl: 'Wyspa z jadalnią', en: 'Island with dining area',
    room: { width: 5500, height: 2700, depth: 4200 }, runs: ['back', 'right', 'island'],
    front: '#f3f1ec', top: '#c79a62', island: '#c79a62', wall: '#f3f1ec', floor: '#e4d6bf',
    handle: 'bar-128-black', apps: ['sink', 'cooktop', 'oven', 'hoodbuilt', 'dishwasher', 'fridgebuilt', 'hoker', 'ceiling-pendant', 'ceiling-globe', 'table', 'chair', 'wow-rug', 'curtains'],
    decor: ['model:kwiaty-w-wazonie.glb', 'monstera'] }
];

test('S442/S444 (1): rejestracja 10 kuchni referencyjnych — demo-link, grupy, i18n PL/EN, sample-camera, app.js', () => {
  const par = i18n.checkI18nParity();
  assert.equal(par.ok, true, 'parytet i18n: ' + JSON.stringify({ pl: par.missingInPl, en: par.missingInEn }));
  for (const cs of CASES) {
    assert.ok(refKitchenDef(cs.kind), cs.kind);
    assert.equal(isRefKitchenKind(cs.kind), true);
    assert.equal(isRefKitchenSlug(cs.slug), true);
    i18n.setLang('pl');
    assert.equal(i18n.t('demo.kuchniaRef' + cs.kind.slice(-2)), cs.pl);
    i18n.setLang('en');
    assert.equal(i18n.t('demo.kuchniaRef' + cs.kind.slice(-2)), cs.en);
    i18n.setLang('pl');
    assert.deepEqual(resolveDemoTarget(cs.slug, ROOM_PRESETS), { kind: cs.kind, name: cs.pl });
    assert.equal(parseDemoParams('?demo=' + cs.slug, ROOM_PRESETS).target.kind, cs.kind);
    assert.equal(demoSlugForName(cs.pl), cs.slug);
    assert.equal(demoSlugForName(cs.en), cs.slug);
    assert.equal(buildDemoUrl('https://example.com/', cs.slug, 'presentation'), 'https://example.com/?demo=' + cs.slug + '&mode=prezentacja');
    assert.equal(groups.groupForExtra(cs.slug), 'kitchen');
    assert.ok(cameras.sampleCameraFor(cs.pl) && cameras.sampleCameraFor(cs.en), 'kamera startowa ' + cs.kind);
  }
  assert.equal(REF_KITCHENS.length, 10);
  assert.ok(REF_MATERIALS.length >= 26);
  assert.ok(APP.includes("from './js/demo-kuchnie-ref.js'"), 'import modułu w app.js');
  assert.ok(APP.includes('refKitchens.REF_KITCHENS.forEach'), 'karty przykładów w app.js');
  assert.ok(APP.includes("refKitchens.loadRefKitchen(kind"), 'loader w app.js');
  assert.ok(APP.includes('refKitchens.isRefKitchenKind(target.kind)'), 'deep link w app.js');
  assert.ok(APP.includes('refKitchens.prepareRefKitchenIcon(slug)'), 'ikony ?room-icon w app.js');
  assert.ok(APP.split(/\r?\n/).length < 5400, 'app.js < 5400 linii');
  const renderer = read('scripts/render-room-icons.mjs');
  for (const cs of CASES) assert.ok(renderer.includes("'" + cs.slug + "'"), 'render-room-icons: ' + cs.slug);
});

test('S442/S444 (2): budowa każdej z 10 kuchni — pokój, ciągi, kolory frontów/blatu, uchwyty, AGD, dekoracje i tekstylia', () => {
  for (const cs of CASES) {
    resetStore(store);
    i18n.setLang('pl');
    const runs = buildRefKitchen(cs.kind);
    assert.ok(runs && runs.length >= 2, cs.kind + ': ciągi kuchenne');
    assert.deepEqual(runs.map((r) => r.wall), cs.runs, cs.kind + ': układ ' + cs.runs.join('+'));
    assert.deepEqual({ width: store.room.width, height: store.room.height, depth: store.room.depth }, cs.room, cs.kind + ': wymiary pokoju');
    assert.equal(matColor(REF_KITCHENS.find((k) => k.kind === cs.kind).frontMat), cs.front, cs.kind + ': kolor frontów');
    assert.equal(matColor(REF_KITCHENS.find((k) => k.kind === cs.kind).topMat), cs.top, cs.kind + ': kolor blatu');
    if (cs.island) assert.equal(matColor(REF_KITCHENS.find((k) => k.kind === cs.kind).islandMat), cs.island, 'kolor wyspy');
    const st = refKitchenStyle(cs.kind);
    assert.equal(st.wall.toLowerCase(), cs.wall, cs.kind + ': kolor ściany');
    assert.equal(st.floor.toLowerCase(), cs.floor, cs.kind + ': kolor podłogi');
    const fr = fronts();
    assert.ok(fr.length >= 12, cs.kind + ': fronty (' + fr.length + ')');
    assert.ok(fr.some((e) => e.handleModel === cs.handle), cs.kind + ': uchwyt ' + cs.handle);
    for (const app of cs.apps) assert.ok(appCount(app) > 0, cs.kind + ': AGD/dekor ' + app);
    for (const d of cs.decor) {
      if (d.indexOf('model:') === 0) assert.ok(els().some((e) => e.model === d.slice(6)), cs.kind + ': model ' + d.slice(6));
      else assert.ok(els().some((e) => e.appliance === d), cs.kind + ': dekor ' + d);
    }
    assert.ok((store.openings || []).length >= 2, cs.kind + ': okno + drzwi');
    // dywan w kolorze z tabeli, w podanym rozmiarze
    const rugs = els().filter((e) => e && (e.appliance === 'wow-rug' || e.appliance === 'wow-kilim'));
    assert.ok(rugs.length >= 1, cs.kind + ': dywan');
    const expectedRug = { 'kuchnia-ref-01': '#D8CFC2', 'kuchnia-ref-02': '#E8E1D4', 'kuchnia-ref-03': '#B5643C', 'kuchnia-ref-04': '#B9A58C', 'kuchnia-ref-05': '#D8C7A8', 'kuchnia-ref-06': '#B8A78C', 'kuchnia-ref-07': '#CFC6B8', 'kuchnia-ref-08': '#2B2B2B', 'kuchnia-ref-09': '#6F7C4D', 'kuchnia-ref-10': '#D9C6AE' }[cs.kind];
    assert.equal(String(rugs[0].color).toUpperCase(), expectedRug, cs.kind + ': kolor dywanu');
    if (cs.kind === 'kuchnia-ref-03') assert.equal(rugs[0].appliance, 'wow-kilim', '#03: dywan vintage kilim (S438)');
    if (cs.kind === 'kuchnia-ref-09') assert.equal(rugs[0].appliance, 'wow-rug', '#09: tkany dywan oliwkowy (S438)');
    if (['kuchnia-ref-01', 'kuchnia-ref-02', 'kuchnia-ref-03', 'kuchnia-ref-05', 'kuchnia-ref-07', 'kuchnia-ref-09', 'kuchnia-ref-10'].includes(cs.kind)) assert.ok(els().some((e) => e && e.appliance === 'curtains'), cs.kind + ': zasłony');
    // oświetlenie 2700-3000K: pendanty/LED
    assert.ok(els().some((e) => e.light === true || /ceiling-pendant|ceiling-globe|ceiling-plafond/.test(e.appliance || '')), cs.kind + ': oświetlenie');
  }
});

test('S442/S444 (3): cechy szczególne — wyspa #01/#09, słupek z piekarnikiem, półka dębowa #09, ESC/ikona bez błędów', () => {
  resetStore(store);
  buildRefKitchen('kuchnia-ref-01');
  const island01 = store.state.groups.find((g) => g.kitchenFreeRun === 'island');
  assert.ok(island01, '#01 wyspa');
  assert.equal(appCount('ceiling-pendant'), 4, '#01 4 pendanty nad wyspą');
  assert.ok(els().some((e) => e && e.islandTop && e.materialId === 'm-travertine-honed18'), '#01 blat wyspy trawertyn honowany (S443)');
  resetStore(store);
  buildRefKitchen('kuchnia-ref-09');
  assert.ok(els().some((e) => e.type === 'panel' && /Półka dębowa 150/.test(e.name || '')), '#09 otwarta półka dębowa 150 cm');
  assert.ok(els().some((e) => e.light === true && /LED półka/.test(e.name || '')), '#09 LED w półce');
  assert.equal(appCount('ceiling-pendant'), 2, '#09 2 opalowe pendanty');
  // S444: #02 bar z 2 hokerami, #04 fluted słupek, #08 podwójny piekarnik i otwarte półki, #10 bar z 3 hokerami + 6 krzeseł
  resetStore(store); buildRefKitchen('kuchnia-ref-02'); assert.ok(els().some((e) => e.appliance === 'hoker'));
  resetStore(store); buildRefKitchen('kuchnia-ref-04'); assert.ok(els().some((e) => (e.type === 'door' || e.type === 'drawer') && e.materialId === 'm-walnut-fluted18'));
  resetStore(store); buildRefKitchen('kuchnia-ref-08'); assert.equal(appCount('oven'), 2); assert.ok(els().some((e) => /Półka otwarta dąb 180/.test(e.name || '')));
  resetStore(store); buildRefKitchen('kuchnia-ref-10'); assert.equal(appCount('hoker'), 3); assert.equal(appCount('chair'), 6);
  // prepareRefKitchenIcon nie rzuca i buduje scenę (tryb ikony)
  resetStore(store);
  assert.equal(prepareRefKitchenIcon('kuchnia-ref-07'), true);
  assert.ok(els().length > 40, 'ikona #07 zbudowana');
  // loadRefKitchen bez DOM (ctx atrapy) nie rzuca
  resetStore(store);
  let after = 0, mode = null, view = null, saved = 0;
  const ok = loadRefKitchen('kuchnia-ref-03', { setDemoProjectName: (n) => { store.state.name = n; }, afterStateChange: () => { after++; }, applyWorkMode: (m) => { mode = m; }, applyViewUI: (v) => { view = v; }, saveDraftSoon: () => { saved++; } });
  assert.equal(ok, true);
  assert.equal(after, 1); assert.equal(mode, 'presentation'); assert.equal(view, 'persp'); assert.equal(saved, 1);
  assert.equal(store.state.name, 'Oliwka z mosiądzem');
});


test('S449: poprawki wg krytyka v2 — kolory lamp/baterii, backslash S443, zasłony na oknach, dywany S438, bez poduszek, #05 bez kolizji', () => {
  // wspólne: zero pudełkowych poduszek, zero profilu gola-brass, ciepłe światło sufitowe, poprawny zakres pasa płytek
  for (const cs of CASES) {
    resetStore(store); i18n.setLang('pl'); buildRefKitchen(cs.kind);
    assert.equal(els().filter((e) => /poduszki/.test((e.appliance || '') + ' ' + (e.model || ''))).length, 0, cs.kind + ': bez pudełkowych poduszek na dywanie');
    assert.ok(!fronts().some((e) => e.handleModel === 'gola-brass'), cs.kind + ': bez profilu gola-brass');
    const st = refKitchenStyle(cs.kind);
    assert.ok(st.ceilingLight && st.ceilingLight.enabled, cs.kind + ': ciepłe światło sufitowe');
    if (st.band && st.band.enabled) {
      const br = bandRangeFor(st.band, cs.room.height);
      assert.ok(br && br.top > br.bottom + 100, cs.kind + ': pas płytek ma poprawny zakres ' + JSON.stringify(br));
    }
  }
  // #01: 4 czarne klosze, stalowa bateria (nie czarna), trawertyn honowany S443 (blat wyspy + backslash)
  resetStore(store); buildRefKitchen('kuchnia-ref-01');
  assert.equal(appCount('ceiling-pendant'), 4);
  assert.ok(els().filter((e) => e.appliance === 'ceiling-pendant').every((e) => String(e.color).toLowerCase() === '#1c1c1c'), '#01: 4 czarne klosze');
  const tap01 = els().find((e) => e.appliance === 'faucet');
  assert.equal(tap01 && tap01.faucetColor, 'brushedSteel', '#01: bateria stal szczotkowana');
  assert.ok(els().some((e) => e.islandTop && e.materialId === 'm-travertine-honed18'), '#01: wyspa trawertyn honowany');
  assert.ok(els().some((e) => e.type === 'panel' && /Backslash/.test(e.name || '') && e.materialId === 'm-travertine-honed18'), '#01: backslash trawertyn honowany');
  // #02: 2 czarne pendanty, biała cegła S443 po obu stronach okna, zasłona na oknie (x=-1092), jaśniejsza podłoga
  resetStore(store); buildRefKitchen('kuchnia-ref-02');
  assert.equal(appCount('ceiling-pendant'), 2);
  assert.ok(els().filter((e) => e.appliance === 'ceiling-pendant').every((e) => String(e.color).toLowerCase() === '#1e1e1e'), '#02: 2 czarne pendanty');
  const bs02 = els().filter((e) => /Backslash biała cegła/.test(e.name || ''));
  assert.equal(bs02.length, 2, '#02: backslash po obu stronach okna');
  assert.ok(bs02.every((e) => e.materialId === 'm-brick-white18'), '#02: biała cegła S443');
  const cur02 = els().find((e) => e.appliance === 'curtains');
  assert.ok(cur02 && Math.abs(cur02.transform.x - (-1260)) < 5 && cur02.height <= 1701, '#02: zasłona na oknie nad zlewem (S633: okno 0.20)');
  assert.equal(refKitchenStyle('kuchnia-ref-02').preset, 'oak-bleached', '#02: jaśniejsza podłoga (nie pomarańcz)');
  // #03: mosiężny uchwyt łukowy S443 (nie gola-brass), brązowy klosz lampy (rattan), rząd 3 patelni, jaśniej
  resetStore(store); buildRefKitchen('kuchnia-ref-03');
  assert.ok(fronts().some((e) => e.handleModel === 'bar-128-brass'), '#03: mosiężny uchwyt łukowy 128');
  const globe = els().find((e) => e.appliance === 'ceiling-globe');
  assert.ok(globe && String(globe.color).toLowerCase() === '#b8875a', '#03: brązowy klosz lampy (rattan)');
  assert.ok((refKitchenStyle('kuchnia-ref-03').ceilingLight || {}).brightness >= 85, '#03: jaśniejsze światło');
  assert.equal(els().filter((e) => e.model === 'patelnia.glb').length, 3, '#03: rząd 3 patelni');
  // #04: blat lastryko S443, słupek fluted orzech S443, backslash biała cegła S443
  resetStore(store); buildRefKitchen('kuchnia-ref-04');
  assert.ok(els().some((e) => e.type === 'panel' && e.materialId === 'm-terrazzo-light18'), '#04: blat lastryko jasne (S443)');
  assert.ok(fronts().some((e) => e.materialId === 'm-walnut-fluted18'), '#04: słupek fluted orzech (S443)');
  assert.ok(els().some((e) => /Backslash lastryko/.test(e.name || '') && e.materialId === 'm-terrazzo-light18'), '#04: backslash lastryko (S548 — jak w inspiracji)');
  // #05: 3 czarne pendanty, backslash biała cegła, stół i krzesła bez kolizji z wyspą i prawym ciągiem, zasłona na lewym oknie
  resetStore(store); buildRefKitchen('kuchnia-ref-05');
  assert.equal(appCount('ceiling-pendant'), 3);
  assert.ok(els().filter((e) => e.appliance === 'ceiling-pendant').every((e) => String(e.color).toLowerCase() === '#222222'), '#05: 3 czarne pendanty');
  assert.ok(els().some((e) => e.type === 'panel' && /Backslash biała cegła/.test(e.name || '') && e.materialId === 'm-brick-white18'), '#05: backslash biała cegła');
  const table = els().find((e) => e.appliance === 'table');
  assert.ok(table, '#05: stół');
  const tL = table.transform.x - table.width / 2, tR = table.transform.x + table.width / 2;
  const tB = table.transform.z - table.depth / 2, tF = table.transform.z + table.depth / 2;
  assert.ok(tL >= -400 + 200, '#05: stół nie wchodzi w wyspę (lewa krawędź ' + Math.round(tL) + ')');
  assert.ok(tR <= 1984 - 100, '#05: stół nie wchodzi w prawy ciąg (prawa krawędź ' + Math.round(tR) + ')');
  assert.ok(tB >= 700 && tF <= 1984, '#05: stół w strefie jadalni (z ' + Math.round(tB) + '..' + Math.round(tF) + ')');
  const chairs = els().filter((e) => e.appliance === 'chair');
  assert.equal(chairs.length, 4, '#05: 4 krzesła');
  chairs.forEach((ch) => {
    assert.ok(ch.transform.x - ch.width / 2 >= -400, '#05: krzesło nie wchodzi w wyspę (x ' + Math.round(ch.transform.x) + ')');
    assert.ok(ch.transform.x + ch.width / 2 <= 1984, '#05: krzesło nie wchodzi w prawy ciąg (x ' + Math.round(ch.transform.x) + ')');
    assert.ok(ch.transform.z - ch.depth / 2 > 0 && ch.transform.z + ch.depth / 2 < 1984, '#05: krzesło w pokoju (z ' + Math.round(ch.transform.z) + ')');
  });
  const cur05 = els().find((e) => e.appliance === 'curtains');
  assert.ok(cur05 && Math.abs(cur05.transform.z - 200) < 5 && cur05.width >= 1900, '#05: zasłona na oknie lewej ściany (z=200)');
  // #06: bar-128-brass zamiast gola-brass; #09: oliwkowa wyspa fluted S443 + trawertyn honowany + dywan oliwka; #10: zasłona na oknie tylnym
  resetStore(store); buildRefKitchen('kuchnia-ref-06');
  assert.ok(fronts().some((e) => e.handleModel === 'bar-128-brass'), '#06: bar-128-brass');
  resetStore(store); buildRefKitchen('kuchnia-ref-09');
  assert.ok(els().some((e) => e.islandTop && e.materialId === 'm-travertine-honed18'), '#09: trawertynowa wyspa (S548 — jak w inspiracji)');
  assert.ok(els().some((e) => e.islandTop && e.materialId === 'm-travertine-honed18'), '#09: blat wyspy trawertyn honowany (S443)');
  resetStore(store); buildRefKitchen('kuchnia-ref-10');
  const cur10 = els().find((e) => e.appliance === 'curtains');
  assert.ok(cur10 && Math.abs(cur10.transform.x - ((0.455 - 0.5) * 5500)) < 5, '#10: zasłona na oknie nad zlewem (S548: okno po prawej)');
});
