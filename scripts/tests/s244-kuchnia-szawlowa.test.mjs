import { readAppSrc } from './app-src.mjs';
// S244: PRZYKLAD — kuchnia szawlowa w U (3 sciany) ze zdjecia jako demo ?demo=kuchnia-szawlowa.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as i18n from '../../public/js/i18n.js';
import * as schema from '../../public/js/project-schema.js';
import * as scene from '../../public/js/scene.js';
import * as floor from '../../public/js/floor-library.js';
import * as decorations from '../../public/js/decorations.js';
import { doorSwingLimit } from '../../public/js/door-swing.js';
import { ROOM_PRESETS, ROOM_KITCHEN_RUN, ROOM_FURNISH, SAMPLE_STYLE } from '../../public/js/rooms-data.js';
import { resolveDemoTarget, parseDemoParams, demoSlugForName, buildDemoUrl } from '../../public/js/demo-link.js';
import {
  buildKuchniaSzawlowa, kuchniaSzawlowaStyle, kuchniaSzawlowaWindow, KUCHNIA_SZAWLOWA_ROOM,
  KUCHNIA_SZAWLOWA_NAME, KUCHNIA_SZAWLOWA_SLUG, KUCHNIA_SZAWLOWA_MATERIAL, KUCHNIA_SZAWLOWA_TOP_MATERIAL,
  KUCHNIA_SZAWLOWA_FLOOR_PRESET, KUCHNIA_SZAWLOWA_WINDOW, KUCHNIA_SZAWLOWA_COUNTER_Y, kuchniaSzawlowaDoor
} from '../../public/js/demo-kuchnia-szawlowa.js';

const kJGroups = () => (store.state.groups || []).filter((g) => g && g.kitchenRun);
const corner128Groups = () => kJGroups().filter((g) => /^szafka-narozna-128/.test(g.kitchenKind || ''));
const fronts = () => (store.state.elements || []).filter((e) => e && (e.type === 'door' || e.type === 'drawer'));
const decoModels = () => (store.state.elements || []).filter((e) => e && e.type === 'model').map((e) => e.model);

function buildDemo() {
  resetStore(store);
  i18n.setLang('pl');
  store.setRoom({ width: KUCHNIA_SZAWLOWA_ROOM.width, height: KUCHNIA_SZAWLOWA_ROOM.height, depth: KUCHNIA_SZAWLOWA_ROOM.depth });
  return buildKuchniaSzawlowa();
}

test('S244: slug kuchnia-szawlowa w rejestrze dem (demo-link) + tryby', () => {
  assert.deepEqual(resolveDemoTarget(KUCHNIA_SZAWLOWA_SLUG, ROOM_PRESETS), { kind: 'kuchnia-szawlowa', name: KUCHNIA_SZAWLOWA_NAME });
  assert.equal(KUCHNIA_SZAWLOWA_SLUG, 'kuchnia-szawlowa');
  assert.equal(demoSlugForName(KUCHNIA_SZAWLOWA_NAME), 'kuchnia-szawlowa');
  const a = parseDemoParams('?demo=kuchnia-szawlowa', ROOM_PRESETS);
  assert.equal(a.slug, 'kuchnia-szawlowa');
  assert.equal(a.target.kind, 'kuchnia-szawlowa');
  assert.equal(a.mode, 'presentation');
  assert.equal(parseDemoParams('?demo=kuchnia-szawlowa&mode=rzut', ROOM_PRESETS).mode, 'plan');
  assert.equal(parseDemoParams('?demo=kuchnia-szawlowa&mode=ustawianie', ROOM_PRESETS).mode, 'furniture');
  assert.equal(buildDemoUrl('https://example.com/', 'kuchnia-szawlowa', 'presentation'), 'https://example.com/?demo=kuchnia-szawlowa&mode=prezentacja');
  assert.equal(resolveDemoTarget('kuchnia-u', ROOM_PRESETS).kind, 'kuchnia-szawlowa'); // S549: stare demo kuchnia-u → alias do szałwiowej
  assert.equal(resolveDemoTarget('kuchnia', ROOM_PRESETS).kind, 'preset');
});

test('S244: nazwy PL/EN (i18n demo.kuchniaSzawlowa, dec.zegarScienny)', () => {
  i18n.setLang('pl');
  assert.equal(i18n.t('demo.kuchniaSzawlowa'), 'Kuchnia szałwiowa (U)');
  assert.equal(i18n.t('dec.zegarScienny'), 'Zegar ścienny');
  i18n.setLang('en');
  assert.equal(i18n.t('demo.kuchniaSzawlowa'), 'Sage U-kitchen');
  assert.equal(i18n.t('dec.zegarScienny'), 'Wall clock');
  i18n.setLang('pl');
});

test('S244: materiał szałwia + preset podłogi marmur + deko zegar', () => {
  const sage = (store.DEFAULT_MATERIALS || []).find((m) => m.id === 'm-sage18');
  assert.ok(sage, 'materiał m-sage18 w DEFAULT_MATERIALS');
  assert.equal(sage.color.toLowerCase(), '#a9b9a5');
  assert.equal(sage.kind, 'plain');
  assert.equal(sage.thickness, 18);
  assert.equal(KUCHNIA_SZAWLOWA_MATERIAL, 'm-sage18');
  const marble = floor.getPreset(KUCHNIA_SZAWLOWA_FLOOR_PRESET);
  assert.ok(marble, 'preset podłogi tile-marble');
  assert.equal(marble.kind, 'tiles');
  assert.equal(marble.tileW, 600);
  assert.equal(marble.tileH, 1200);
  assert.ok(marble.veins > 0.3 && marble.veinColor, 'żyłki marmuru (veinColor)');
  assert.equal(floor.presetToFloorType(marble), 'tiles');
  assert.ok(decorations.decorationById('zegar-scienny'), 'deko zegar-scienny');
});

test('S244: 3 ciągi U + 2× narożna 128×60 (LeMans II + Magic Corner II, bez karuzeli 3/4) + zero 900×900', () => {
  const runs = buildDemo();
  assert.equal(runs.length, 3);
  assert.deepEqual(kitchen.getKitchenRuns().map((r) => r.wall), ['left', 'back', 'right']);
  assert.equal(runs[0].offset, 0);
  assert.equal(runs[1].offset, 600, 'tył odsunięty o 600 (drugie ramię narożnej 128×60)');
  assert.equal(runs[2].alignEnd, true);
  assert.equal(runs[2].offset, 0);
  assert.deepEqual(runs[0].items.map((i) => i.type + ':' + i.width), ['corner-128-lemans:1280', 'sink:800', 'drawers:600', 'drawers:600', 'base-door:480', 'empty-top:600', 'wall-door:700']);
  assert.equal(runs[0].upperOffset, 0, 'S719: odsunięcie 600 jako puste miejsce górne');
  assert.equal(runs[0].items.find((i) => i.type === 'empty-top').width, 600, 'S248: górna szafka lewa przesunięta 600 od rogu (przed oknem)');
  // S410+S413: + bezdrzwiowa szafka w prawym górnym rogu (przedłużenie rzędu do ściany), zamknięta stałym frontem (ślepy róg)
  assert.deepEqual(runs[1].items.map((i) => i.type + ':' + i.width), ['drawers:600', 'base-door:600', 'wall-door:500', 'wall-door:490', 'wall-door:472', 'wall-door:336']);
  assert.equal(runs[1].items[5].doors, 0, 'szafka w rogu bez drzwi');
  assert.equal(runs[1].items[5].shelfCount, 0, 'S413: bez otwartych półek (ślepy róg)');
  assert.equal(runs[1].upperOffset, 0);
  assert.deepEqual(runs[2].items.map((i) => i.type + ':' + i.width), ['fridge:600', 'tall:680', 'drawers:600', 'oven:600', 'corner-128-magic:1280', 'empty-top:1280', 'wall-door:530', 'hood:530', 'wall-door:530', 'wall-door:530']);
  assert.equal(runs[2].upperOffset, 0, 'S719: odsunięcie 1280 jako puste miejsce górne');
  assert.equal(runs[2].items.find((i) => i.type === 'empty-top').width, 1280);
  assert.equal(runs[2].items[1].doors, 2, 'wysoka szafka 2-skrzydłowa');
  assert.equal(corner128Groups().length, 2, '2× narożna 128×60');
  assert.equal(kJGroups().filter((g) => g.kitchenKind === 'szafka-narozna-128-lemans').length, 1, 'lewy narożnik: LeMans II');
  assert.equal(kJGroups().filter((g) => g.kitchenKind === 'szafka-narozna-128-magic').length, 1, 'prawy narożnik: Magic Corner II');
  assert.equal(kJGroups().filter((g) => g.kitchenKind === 'szafka-narozna-128').length, 0, 'zero narożnej z karuzelą 3/4');
  assert.equal((store.state.elements || []).filter((e) => e.appliance === 'carousel').length, 0, 'zero elementów karuzeli 3/4');
  assert.equal(kJGroups().filter((g) => g.kitchenKind === 'szafka-narozna').length, 0, 'zero narożnej 900×900');
  for (const r of runs) {
    const lay = kitchen.computeLayout(r);
    const end = (r.alignEnd ? 0 : r.offset) + lay.totalRun;
    assert.ok(end <= lay.wallLength + 0.5, r.wall + ': ' + end + ' <= ' + lay.wallLength);
    assert.equal(lay.overLimit, false, r.wall + ': bez przekroczenia ściany');
    assert.equal(lay.warnTallOverlap, false, r.wall + ': szafki górne nie wchodzą na słupki');
  }
});

test('S244: fronty szałwia shaker mat + czarne gałki; blat dąb 40 mm monolit U R10', () => {
  const runs = buildDemo();
  for (const r of runs) {
    assert.equal(r.material, 'm-sage18');
    assert.equal(r.bodyMaterial, 'm-sage18');
    assert.equal(r.topMaterial, KUCHNIA_SZAWLOWA_TOP_MATERIAL);
    assert.equal(r.frontStyle, 'shaker');
    assert.equal(r.finish, 'mat');
    assert.equal(r.blatPreset, 'drewno40');
    assert.equal(r.topThickness, 40);
    assert.equal(r.blatEdge, 'round10');
    assert.equal(r.blatMode, 'monolith');
  }
  const fr = fronts();
  const doors = fr.filter((e) => e.type === 'door');
  assert.ok(doors.length >= 18, 'drzwi: ' + doors.length);
  assert.ok(doors.every((e) => e.frontStyle === 'shaker'), 'wszystkie skrzydła shaker (także narożne i lodówka)');
  assert.ok(fr.every((e) => e.handleModel === 'knob-black'), 'czarne gałki na wszystkich frontach');
  assert.ok(fr.every((e) => e.finish === 'mat'), 'lakier mat na wszystkich frontach');
  assert.ok(fr.every((e) => e.materialId === 'm-sage18'), 'fronty w materiale szałwii');
  const fb = (store.state.elements || []).find((e) => e.appliance === 'fridgebuilt');
  assert.ok(fb, 'dekoracja lodówki do zabudowy');
  assert.equal(fb.frontStyle, 'shaker');
  assert.equal(fb.handleModel, 'knob-black');
  assert.equal(fb.materialId, 'm-sage18');
  const tops = kJGroups().filter((g) => g.kitchenPart === 'countertop');
  assert.equal(tops.length, 1);
  assert.equal(tops[0].kitchenMonolith, true);
  assert.equal(tops[0].kitchenBlatShape, 'U');
  assert.deepEqual((tops[0].kitchenJoints || []).slice().sort(), ['A-B', 'B-C']);
  const topEls = (store.state.elements || []).filter((e) => e.groupId === tops[0].id && e.isCountertop);
  assert.ok(topEls.length >= 1);
  assert.ok(topEls.every((e) => e.materialId === KUCHNIA_SZAWLOWA_TOP_MATERIAL));
  const plan = kitchen.buildCountertopPlan(kitchen.getKitchenRuns(), kitchen.getKitchenRun(), kitchen.computeLayout(kitchen.getKitchenRun()));
  assert.equal(plan.shape, 'U');
  assert.equal(plan.jointKind, 'butt');
  assert.ok(plan.joints.every((j) => j.kind === 'butt' && !j.is45), 'złącza proste 90°');
});

test('S244: AGD — piekarnik pod blatem + płyta indukcyjna, ciemny zlew, lodówka w zabudowie', () => {
  buildDemo();
  const parts = kJGroups().map((g) => g.kitchenPart);
  assert.ok(parts.includes('agd-oven'), 'piekarnik');
  assert.ok(parts.includes('agd-hob'), 'płyta indukcyjna nad piekarnikiem');
  assert.ok(parts.includes('agd-sink'), 'zlew');
  assert.ok(parts.includes('agd-fridge'), 'lodówka do zabudowy');
  const oven = (store.state.elements || []).filter((e) => e.appliance === 'oven');
  assert.equal(oven.length, 1);
  const hob = (store.state.elements || []).filter((e) => e.appliance === 'cooktop');
  assert.equal(hob.length, 1);
  const sink = (store.state.elements || []).find((e) => e.appliance === 'sink');
  assert.equal(sink.sinkType, 'ceramic');
  assert.equal(sink.sinkColor, 'graphite');
  const faucet = (store.state.elements || []).find((e) => e.appliance === 'faucet');
  assert.ok(faucet, 'bateria czarna');
  assert.equal(faucet.faucetColor, 'black');
  const ovenGrp = kJGroups().find((g) => g.kitchenPart === 'agd-oven');
  assert.ok(ovenGrp);
  const ovEl = (store.state.elements || []).filter((e) => e.groupId === ovenGrp.id)[0];
  assert.ok(ovEl && ovEl.transform.y < KUCHNIA_SZAWLOWA_COUNTER_Y, 'piekarnik pod blatem');
});

test('S244: szafki górne do sufitu (1450..2500) + ciepły LED COB pod szafkami', () => {
  const runs = buildDemo();
  let uppers = 0;
  for (const r of runs) {
    const lay = kitchen.computeLayout(r);
    lay.wallItems.forEach((w) => {
      if (w.type.empty) return; // S719: puste miejsce górne nie jest szafką
      uppers++;
      assert.equal(w.effH, 1050, r.wall + ': szafka górna 1050 mm');
      assert.equal(kitchen.WALL_BASE_Y + w.effH, KUCHNIA_SZAWLOWA_ROOM.height, 'góra szafki = sufit 2500');
      assert.equal(w.item.underLightType, 'cob', 'ciepła taśma COB');
    });
  }
  assert.equal(uppers, 9, '9 szafek górnych (1 lewa + 4 tył z bezdrzwiową w rogu + 4 prawa)');
  const leds = (store.state.elements || []).filter((e) => e && e.light);
  assert.equal(leds.length, 8, 'taśma LED COB pod szafkami górnymi (bez szafki z okapem — S206/S421)');
  assert.ok(leds.every((e) => e.lightKind === 'cob'), 'LED COB (ciepły)');
});

test('S248: szafki górne — wolne skrzydła w narożnikach (min. 30 mm luzu, brak zastawionych drzwi)', () => {
  const runs = buildDemo();
  const W = KUCHNIA_SZAWLOWA_ROOM.width, D = KUCHNIA_SZAWLOWA_ROOM.depth, T = kitchen.WALL_T;
  const layOf = (wall) => kitchen.computeLayout(runs.find((r) => r.wall === wall));
  const L = layOf('left'), B = layOf('back'), R = layOf('right');
  // Ściana lewa: szafka 700 przesunięta na s=600 → z -1280..-580, 30 mm przed oknem (okno z -550..+550).
  const Lreal = L.wallItems.filter((w) => !w.type.empty);
  const lu = Lreal[0];
  assert.equal(L.wallItems.length, 2, 'puste miejsce 600 + szafka 700');
  assert.equal(L.wallItems[0].type.key, 'empty-top');
  assert.equal(L.wallItems[0].width, 600);
  assert.equal(lu.width, 700);
  const leftZ0 = -D / 2 + T + runs[0].offset + lu.x0;
  const leftZ1 = -D / 2 + T + runs[0].offset + lu.x1;
  assert.ok(Math.abs(leftZ0 + 1280) < 1 && Math.abs(leftZ1 + 580) < 1, 'lewa górna z -1280..-580 (było w rogu 0..1270)');
  assert.ok(leftZ1 <= -550 - 20, 'kończy się min. 20 mm przed otworem okna');
  // Ściana tył: front szafek górnych (głębokość 320) na z = -1560.
  const backFrontZ = -D / 2 + T + 320;
  assert.ok(leftZ0 >= backFrontZ + 100, 'skrzydło lewej górnej (zawias od tyłu) otwiera się przed szafkami ciągu tył (luz ' + Math.round(leftZ0 - backFrontZ) + ' mm)');
  // Prawa: 4×530 kończy się na s=3400 → z=-1520 (40 mm przed frontem szafek tył).
  const Rreal = R.wallItems.filter((w) => !w.type.empty);
  const ru = Rreal[Rreal.length - 1];
  assert.equal(R.wallItems.length, 5, 'puste miejsce 1280 + 4 szafki');
  assert.equal(R.wallItems[0].type.key, 'empty-top');
  assert.equal(R.wallItems[0].width, 1280);
  assert.equal(Rreal.length, 4);
  assert.ok(Rreal.every((w) => w.width === 530), '4 szafki po 530');
  const rightZ1 = D / 2 - T - (runs[2].offset + ru.x1);
  assert.ok(Math.abs(rightZ1 + 1520) < 1, 'ostatnia prawa górna kończy się na z=-1520');
  assert.ok(rightZ1 >= backFrontZ + 30, 'zawias ostatniego skrzydła 30+ mm przed frontem szafek tył (było 1 mm → blokada)');
  // Ciąg tył: 3 szafki 500/490/472 + S410/S413: bezdrzwiowa szafka w rogu (do ściany prawej, bez skrzydeł - nie koliduje z prawą ścianą).
  assert.deepEqual(B.wallItems.map((w) => w.width), [500, 490, 472, 336]);
  assert.equal(B.wallItems[3].item.doors, 0, 'szafka w rogu bez drzwi');
  assert.equal(B.wallItems[3].item.shelfCount, 0, 'S413: bez otwartych półek (ślepy róg)');
  const backEndX = -W / 2 + T + runs[1].offset + B.wallItems[B.wallItems.length - 1].x1;
  assert.ok(backEndX <= W / 2 - T + 1 && backEndX >= W / 2 - T - 5, 'tył dochodzi do ściany prawej (x=' + Math.round(backEndX) + ')');
  const front = (store.state.elements || []).find((e) => e && e.name === 'Front rogu (ślepy)');
  assert.ok(front, 'S413: stały front zamyka ślepy róg');
  assert.ok(Math.abs(front.transform.x - 1030) < 1 && Math.abs(front.transform.z + 1551) < 1, 'front w płaszczyźnie drzwi (z=-1551), na środku rogu');
  assert.ok(front.width >= 320 && front.width <= 336, 'szerokość frontu: ' + front.width);
});

test('S244: podłoga marmur, ściany biel, lamele za blatem, okno nad zlewem', () => {
  const stl = kuchniaSzawlowaStyle();
  assert.equal(stl.preset, KUCHNIA_SZAWLOWA_FLOOR_PRESET);
  assert.equal(stl.floor, '#f1f0ec');
  assert.equal(stl.type, 'tiles');
  assert.equal(stl.band.enabled, true);
  assert.equal(stl.band.bandType, 'lamel');
  assert.deepEqual(stl.band.walls, ['left', 'back', 'right']);
  assert.equal(stl.band.height, 1450, 'lamel do wysokości szafek górnych');
  assert.ok(stl.band.bottom < 900 && stl.band.bottom > 800, 'lamel od blatu');
  assert.ok(stl.band.spans.left[1] < -500, 'lamel na lewej ścianie do okna');
  buildDemo();
  assert.equal(store.openings.length, 2, 'okno + drzwi wejściowe');
  const o = store.openings.find((x) => x.type === 'window');
  assert.ok(o, 'okno na ścianie lewej');
  assert.equal(o.type, 'window');
  assert.equal(o.wall, 'left');
  assert.equal(o.winType, 'double');
  assert.equal(o.sill, 1010);
  assert.equal(o.w, 1100);
  assert.equal(o.h, 1320);
  const w = kuchniaSzawlowaWindow();
  assert.equal(o.pos, w.pos);
  const sinkGrp = kJGroups().find((g) => g.kitchenPart === 'agd-sink');
  const sinkEl = (store.state.elements || []).find((e) => e.groupId === sinkGrp.id);
  const depth = KUCHNIA_SZAWLOWA_ROOM.depth;
  const winZ = (o.pos - 0.5) * depth;
  const sinkZ = sinkEl.transform.z;
  assert.ok(Math.abs(sinkZ - winZ) < 350, 'zlew pod oknem (Δz ' + Math.round(sinkZ - winZ) + ' mm)');
  assert.ok(sinkEl.transform.x < -600, 'zlew na lewym blacie');
});

test('S244: dekoracje — owoce, słoiki, deski, czajnik, zioła na parapecie, lampy wiszące, zegar', () => {
  buildDemo();
  const els = store.state.elements || [];
  const models = decoModels();
  ['deska-do-krojenia.glb', 'chleb.glb', 'ekspres-przelewowy.glb', 'donica.glb'].forEach((m) => {
    assert.ok(models.includes(m), 'deko ' + m);
  });
  // S421: oliwki w misie (wow-bowl) i gałąź oliwna (wow-olive-branch) zamiast owoców RGB i białych kwiatów
  const procs = els.filter((e) => e.type === 'appliance').map((e) => e.appliance);
  assert.ok(procs.includes('wow-bowl'), 'miska z oliwkami (bez owoców RGB)');
  assert.ok(procs.includes('wow-olive-branch'), 'gałąź oliwna zamiast kwiatków');
  // S299 f2: czajnik to teraz własny model GLB (czajnik.glb) zamiast proceduralnego sprzętu
  assert.ok(els.some((e) => e.appliance === 'kettle' || e.model === 'czajnik.glb'), 'czajnik elektryczny');
  assert.ok(els.some((e) => e.appliance === 'knifeblock'), 'stojak na noże');
  assert.ok(models.filter((m) => m === 'sloik.glb').length >= 9, 'słoiki (3 pojemniki + półki z przyprawami)');
  const jars = els.filter((e) => e.model === 'sloik.glb');
  assert.ok(jars.some((e) => e.transform.y > 1300), 'słoiczki na półkach pod szafkami');
  const sillPots = els.filter((e) => ['donica.glb', 'monstera-mala.glb'].indexOf(e.model) >= 0 || e.appliance === 'wow-olive-branch');
  assert.equal(sillPots.length, 3);
  sillPots.forEach((e) => {
    assert.equal(e.transform.y, KUCHNIA_SZAWLOWA_WINDOW.sill - 2);
    assert.ok(e.transform.z > -560 && e.transform.z < 560, 'doniczka w świetle okna');
    assert.ok(e.transform.x > -1100 && e.transform.x < -1000, 'doniczka na parapecie');
  });
  const pend = els.filter((e) => e.appliance === 'ceiling-pendant');
  assert.equal(pend.length, 2);
  pend.forEach((p) => {
    assert.equal(p.transform.y, KUCHNIA_SZAWLOWA_ROOM.height);
    assert.ok(p.transform.x < -600, 'nad lewym blatem');
  });
  const clock = els.find((e) => e.appliance === 'wall-clock');
  assert.ok(clock, 'zegar ścienny');
  assert.equal(clock.color, '#2b2d31');
  assert.ok(clock.transform.z > 600, 'zegar bliżej wejścia');
  assert.ok(clock.transform.y >= 1400 && clock.transform.y + clock.height <= 2100);
  assert.ok(Math.abs(clock.transform.x - (-KUCHNIA_SZAWLOWA_ROOM.width / 2 + kitchen.WALL_T)) < 60, 'przy ścianie lewej');
});

test('S244: DRC — blat monolitu nie koliduje z korpusami (collisionPairExempt)', () => {
  buildDemo();
  const topEls = (store.state.elements || []).filter((e) => e && e.isCountertop);
  const gById = new Map((store.state.groups || []).map((g) => [g.id, g]));
  const cabEls = (store.state.elements || []).filter((e) => {
    if (!e || !e.groupId || e.isCountertop) return false;
    const g = gById.get(e.groupId);
    return !!(g && g.kitchenRun && g.kitchenItemId && ['panel', 'door', 'drawer', 'frame'].indexOf(e.type) >= 0);
  });
  assert.equal(topEls.length, 1, 'jeden blat U (monolit)');
  assert.ok(cabEls.length > 50, 'korpusy kuchni');
  topEls.forEach((t) => cabEls.forEach((c) => assert.equal(scene.collisionPairExempt(t, c), true, t.name + ' vs ' + c.name)));
  const SRC = fs.readFileSync(new URL('../../public/js/drc.js', import.meta.url), 'utf8');
  assert.ok(SRC.includes('overlapExempt(a.el, b.el)'), 'runDRC używa wyjątku blat–korpus');
});

test('S244: project-schema — zapis/wczytanie projektu z kuchnią szałwiową', () => {
  buildDemo();
  const saved = schema.serializeProject(store.state);
  const norm = schema.normalizeProject(JSON.parse(JSON.stringify(saved)));
  assert.ok(norm, 'normalizeProject');
  assert.equal(norm.kitchenRuns.length, 3);
  assert.equal(norm.kitchenRuns.map((r) => r.wall).join(','), 'left,back,right');
  assert.ok(norm.kitchenRuns.every((r) => r.material === 'm-sage18' && r.frontStyle === 'shaker'));
  assert.equal(norm.elements.length, store.state.elements.length);
  const gsrc = kJGroups();
  const gdst = norm.groups.filter((g) => g && g.kitchenRun);
  assert.equal(gdst.length, gsrc.length);
  assert.equal(gdst.filter((g) => /^szafka-narozna-128/.test(g.kitchenKind || '')).length, 2);
  assert.equal(gdst.filter((g) => g.kitchenKind === 'szafka-narozna-128-lemans').length, 1);
  assert.equal(gdst.filter((g) => g.kitchenKind === 'szafka-narozna-128-magic').length, 1);
});

test('S244: app.js — karta przykładu, loader i deep link dla kuchnia-szawlowa', () => {
  const app = readAppSrc();
  assert.ok(app.includes("from './js/demo-kuchnia-szawlowa.js'"), 'import modułu demo');
  assert.ok(app.includes('btn-room-kuchnia-szawlowa'), 'karta w Przykładowych pomieszczeniach');
  assert.ok(app.includes('loadKuchniaSzawlowaSample'), 'loader przykładu');
  assert.ok(app.includes("target.kind === 'kuchnia-szawlowa'"), 'deep link ?demo=kuchnia-szawlowa');
  assert.ok(app.includes('kuchniaSzawlowaStyle()'), 'styl pomieszczenia (band lamel, marmur)');
  // S241b: osobna ikona karty, tryb ?room-icon=kuchnia-szawlowa i Prezentacja po otwarciu przykładu
  assert.ok(app.includes("src=\"icons/rooms/kuchnia-szawlowa.png\""), 'karta #btn-room-kuchnia-szawlowa ma własną miniaturę');
  assert.ok(app.includes("slug === 'kuchnia-szawlowa'"), 'bootRoomIcon obsługuje ?room-icon=kuchnia-szawlowa');
  assert.ok(app.includes("roomIconSlug === 'kuchnia-szawlowa'"), 'boot() wpuszcza slug kuchnia-szawlowa do room-icon');
  const renderer = fs.readFileSync(new URL('../../scripts/render-room-icons.mjs', import.meta.url), 'utf8');
  assert.ok(renderer.includes("'kuchnia-szawlowa'"), 'render-room-icons zna slug kuchnia-szawlowa');
  const icon = new URL('../../public/icons/rooms/kuchnia-szawlowa.png', import.meta.url);
  assert.ok(fs.existsSync(icon), 'ikona public/icons/rooms/kuchnia-szawlowa.png istnieje');
  assert.ok(fs.statSync(icon).size > 20000, 'ikona ma realną treść');
  assert.match(app, /applyWorkMode\('presentation'\); \/\/ S241b: przykład -> Prezentacja/);
  assert.ok(app.includes("setDemoProjectName(i18n.t('demo.kuchniaSzawlowa'))"), 'S241b: nazwa projektu = nazwa przykładu');
});

test('S244b: wejście — drzwi 900 w środku ściany przedniej (otwór 3D + rzut)', () => {
  buildDemo();
  const door = store.openings.find((o) => o.type === 'door');
  assert.ok(door, 'drzwi wejściowe w otworach pokoju');
  assert.equal(door.wall, 'front');
  assert.equal(door.pos, 0.5);
  assert.equal(door.w, 900, 'szerokość drzwi 900');
  const cx = (door.pos - 0.5) * KUCHNIA_SZAWLOWA_ROOM.width;
  assert.equal(cx, 0, 'środek ściany przedniej');
  const aisle = KUCHNIA_SZAWLOWA_ROOM.width - 2 * kitchen.TOP_DEPTH;
  assert.ok(door.w <= aisle, 'drzwi mieszczą się w przejściu między blatami (' + aisle + ' mm)');
  const d = kuchniaSzawlowaDoor();
  assert.equal(d.type, 'door');
  assert.equal(d.w, 900);
  assert.equal(d.wall, 'front');
  assert.equal(store.openings.length, 2, 'okno lewe + drzwi wejściowe');
});

test('S244b: otwieranie drzwi — sąsiad na styk nie blokuje skrzydła (oś limitu na zewnętrznej krawędzi), realna przeszkoda tak', () => {
  buildDemo();
  const gs = kJGroups();
  const sinkGrp = gs.find((g) => g.kitchenKind === 'szafka-pod-zlew');
  assert.ok(sinkGrp, 'szafka pod zlewem');
  const sinkDoors = (store.state.elements || []).filter((e) => e.groupId === sinkGrp.id && e.type === 'door');
  assert.equal(sinkDoors.length, 2, '2 skrzydła szafki pod zlewem');
  sinkDoors.forEach((dr) => { assert.ok(dr.hingeCount >= 2, 'zawiasy na skrzydle'); });
  // Drzwi lewe szafki pod zlewem: front +X (ry 90°), zawias od strony szuflad (na styk, 3 mm szczeliny).
  const th = 18, w = 391;
  const door = { x: -631, z: -1, width: w, thickness: th, rx: 0, ry: Math.PI / 2, rz: 0, hingeSide: 'left' };
  const neighbour = [{ minX: -1200, maxX: -622, minZ: 200, maxZ: 800, label: 'Szuflady' }];
  const limNew = doorSwingLimit(Object.assign({}, door, { pivotZ: -th / 2 }), neighbour, { maxAngle: 110, step: 1, hingeOut: th });
  assert.equal(limNew.blocked, false, 'sąsiad na styk nie blokuje (nowy model)');
  assert.equal(limNew.angle, 110, 'skrzydło otwiera się na pełne 110°');
  const limOld = doorSwingLimit(Object.assign({}, door, { pivotZ: -th / 2 }), neighbour, { maxAngle: 110, step: 1 });
  assert.ok(limOld.blocked && limOld.angle < 45, 'stary model blokował przy ' + limOld.angle + '° (błąd zgłoszony przez użytkownika)');
  // Prawdziwa przeszkoda w strefie ruchu (ściana 120 mm przed skrzydłem) nadal zatrzymuje skrzydło.
  const frontWall = [{ minX: -520, maxX: -500, minZ: -300, maxZ: 300, label: 'Ściana' }];
  const limWall = doorSwingLimit(Object.assign({}, door, { pivotZ: -th / 2 }), frontWall, { maxAngle: 110, step: 1, hingeOut: th });
  assert.equal(limWall.blocked, true, 'realna ściana blokuje');
  assert.ok(limWall.angle > 0 && limWall.angle < 45, 'limit przy ścianie 120 mm: ' + limWall.angle);
  // Sąsiad po stronie przeciwnej do zawiasu (dalsza krawędź skrzydła) też nie blokuje.
  const farN = [{ minX: -1200, maxX: -620, minZ: -1880, maxZ: -600, label: 'Narożna' }];
  const limFar = doorSwingLimit(Object.assign({}, door, { pivotZ: -th / 2 }), farN, { maxAngle: 110, step: 1, hingeOut: th });
  assert.equal(limFar.blocked, false, 'sąsiad po stronie krawędzi swobodnej nie blokuje');
  // Kod sceny: limit liczy się od zewnętrznej krawędzi skrzydła, a blat kuchni nie jest przeszkodą dla skrzydeł ciągu.
  const SCENE = fs.readFileSync(new URL('../../public/js/scene.js', import.meta.url), 'utf8');
  assert.ok(SCENE.includes('hingeOut: (el.thickness || 18)'), 'scene: skrzydło odjeżdża od sąsiada (hingeOut)');
  assert.ok(/if \(x\.isCountertop\)/.test(SCENE), 'scene: blat nie blokuje skrzydeł tego samego ciągu');
  const DRC = fs.readFileSync(new URL('../../public/js/drc.js', import.meta.url), 'utf8');
  assert.ok(DRC.includes('swingBoxes') && DRC.includes('hingeOut: (el.thickness || 18)'), 'DRC: ta sama geometria limitu (bez fałszywych ostrzeżeń o blacie)');
});

test('S244c: szafka pod zlewem w przykładowych kuchniach — misa zlewu (inna grupa) nie blokuje skrzydeł', () => {
  const SCENE = fs.readFileSync(new URL('../../public/js/scene.js', import.meta.url), 'utf8');
  assert.ok(/if \(x\.appliance === 'sink'\) return;/.test(SCENE), 'scene: misa zlewu pomijana w przeszkodach dla skrzydeł');
  for (const presetName of ['Kuchnia', 'Kuchnia z wyspą']) {
    const p = ROOM_PRESETS.find((x) => x.name === presetName);
    assert.ok(p, 'preset ' + presetName);
    resetStore(store);
    i18n.setLang('pl');
    store.setRoom({ width: p.w, height: p.h, depth: p.d });
    kitchen.setKitchenRun(JSON.parse(JSON.stringify(ROOM_KITCHEN_RUN[presetName])));
    kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
    const els = store.state.elements || [];
    const gById = new Map((store.state.groups || []).map((g) => [g.id, g]));
    const sinkG = (store.state.groups || []).find((g) => g.kitchenRun && g.kitchenKind === 'szafka-pod-zlew');
    assert.ok(sinkG, presetName + ': szafka pod zlewem');
    const doors = els.filter((e) => e.groupId === sinkG.id && e.type === 'door');
    assert.equal(doors.length, 2, presetName + ': 2 skrzydła szafki pod zlewem');
    const sinkEl = els.find((e) => e && e.appliance === 'sink');
    assert.ok(sinkEl, presetName + ': dekoracja zlewu');
    // Misa jest w INNEJ grupie niż szafka (dlatego byla liczona jako przeszkoda) i wystaje pod blat w zakres skrzydeł.
    assert.notEqual(sinkEl.groupId, sinkG.id, presetName + ': zlew w osobnej grupie');
    const d = doors[0];
    const doorLo = d.transform.y - d.height / 2, doorHi = d.transform.y + d.height / 2;
    const basinBottom = sinkEl.transform.y - 190; // misa schodzi ~190 mm pod blat (w korpus szafki)
    const overlapY = Math.min(doorHi, sinkEl.transform.y + 30) - Math.max(doorLo, basinBottom);
    assert.ok(overlapY > 100, presetName + ': misa zlewu w zakresie wysokości skrzydeł (' + Math.round(overlapY) + ' mm)');
    // Bez pominięcia zlewu skrzydło stało by na 1° — z pominięciem otwiera się na 110° (kolizja to tylko misa w korpusie).
    const obsWithSink = [{ minX: sinkEl.transform.x - sinkEl.width / 2, maxX: sinkEl.transform.x + sinkEl.width / 2, minZ: sinkEl.transform.z - sinkEl.depth / 2, maxZ: sinkEl.transform.z + sinkEl.depth / 2, label: 'Zlew' }];
    const limWith = doorSwingLimit({ x: d.transform.x, z: d.transform.z, width: d.width, thickness: d.thickness || 18, rx: d.transform.rx, ry: d.transform.ry, rz: d.transform.rz, hingeSide: d.hingeSide, pivotZ: -(d.thickness || 18) / 2 }, obsWithSink, { maxAngle: 110, step: 1, hingeOut: d.thickness || 18 });
    assert.ok(limWith.blocked && limWith.angle <= 5, presetName + ': zlew jako przeszkoda blokował skrzydło przy ' + limWith.angle + '°');
    const limFree = doorSwingLimit({ x: d.transform.x, z: d.transform.z, width: d.width, thickness: d.thickness || 18, rx: d.transform.rx, ry: d.transform.ry, rz: d.transform.rz, hingeSide: d.hingeSide, pivotZ: -(d.thickness || 18) / 2 }, [], { maxAngle: 110, step: 1, hingeOut: d.thickness || 18 });
    assert.equal(limFree.blocked, false, presetName + ': bez zlewu skrzydło otwiera się na 110°');
  }
});

test('S244d: szafka górna przy lodówce — zawias w lewo; lodówka w zabudowie ma otwierane skrzydła; gniazdko poza lodówką', () => {
  resetStore(store);
  i18n.setLang('pl');
  const p = ROOM_PRESETS.find((x) => x.name === 'Kuchnia');
  store.setRoom({ width: p.w, height: p.h, depth: p.d });
  kitchen.setKitchenRun(JSON.parse(JSON.stringify(ROOM_KITCHEN_RUN['Kuchnia'])));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const els = store.state.elements || [];
  const gs = (store.state.groups || []).filter((g) => g && g.kitchenRun);
  // 1) wąska szafka górna 300 przy lodówce — skrzydło z zawiasem po LEWEJ (uchwyt przy lodówce)
  const narrow = gs.find((g) => g.kitchenKind === 'szafka-wiszaca' && /Szafka wisząca wąska/.test(g.name || ''));
  assert.ok(narrow, 'wąska szafka górna 300');
  const nd = els.filter((e) => e.groupId === narrow.id && e.type === 'door');
  assert.equal(nd.length, 1);
  assert.equal(nd[0].hingeSide, 'left', 'zawias w lewo — otwarte skrzydło nie idzie w stronę lodówki');
  // 2) lodówka do zabudowy: dwa otwierane skrzydła (chłodziarka + zamrażarka) w grupie agd-fridge
  const frGrp = gs.find((g) => g.kitchenPart === 'agd-fridge');
  assert.ok(frGrp, 'grupa deko lodówki');
  const frDoors = els.filter((e) => e.groupId === frGrp.id && e.type === 'door');
  assert.equal(frDoors.length, 2, '2 skrzydła lodówki (chłodziarka + zamrażarka)');
  frDoors.forEach((d) => {
    assert.equal(d.doorType, 'swing');
    assert.ok(d.hingeCount >= 2, 'zawiasy na skrzydle lodówki');
    // S295: lodówka na końcu ciągu po prawej — zawias po prawej (skrzydło otwiera się w wolną stronę, nie w ciąg)
    assert.equal(d.hingeSide, 'right');
    assert.ok(!d.frontStyle || d.frontStyle === 'flat', 'S288: biała Kuchnia — skrzydła lodówki flat');
    assert.equal(d.materialId, 'm-white18');
    assert.equal(d.finish, 'mat');
  });
  // S305: na dole zamrażalnik (mniejsze skrzydło), u góry chłodziarka
  const lower = frDoors.find((d) => /zamrażarka/.test(d.name || ''));
  const upper = frDoors.find((d) => /chłodziarka/.test(d.name || ''));
  assert.ok(lower && upper, 'nazwy skrzydeł lodówki');
  assert.ok(upper.height > lower.height, 'chłodziarka wyższa niż zamrażalnik');
  assert.ok(Math.abs((lower.transform.y - lower.height / 2) - 104) <= 2, 'dół skrzydła ~ na dole niszy (100 + 4 mm)');
  const frEl = els.find((e) => e.groupId === frGrp.id && e.appliance === 'fridgebuilt');
  // S244e: zamiast płaskich frontów deko rysuje wnętrze (komora, półki, szuflady, lampka) widoczne za skrzydłami
  assert.ok(frEl && frEl.fridgeInterior, 'deko lodówki ma wnętrze (S244e)');
  assert.equal(frEl.noFronts, undefined, 'noFronts nadal undefined');
  // 3) gniazdka na ścianie tylnej nie mogą być za obudową lodówki (x 1170..1770)
  const run = ROOM_KITCHEN_RUN['Kuchnia'];
  let acc = -run.wallLength / 2; let fr = null;
  run.items.forEach((it) => { if (it.type === 'fridge') fr = [acc, acc + it.width]; acc += it.width; });
  assert.ok(fr, 'obudowa lodówki w ciągu');
  // S244d: sąsiad od strony krawędzi swobodnej (obudowa lodówki 23 mm od skrzydła) nie może blokować otwarcia przy marginesie 60 mm
  const narrowDoor = nd[0];
  const fridgeBox = [{ minX: 1170, maxX: 1188, minZ: -1730, maxZ: -1170, label: 'Obudowa lodówki' }];
  const limWithGap = doorSwingLimit({ x: narrowDoor.transform.x, z: narrowDoor.transform.z, width: narrowDoor.width, thickness: narrowDoor.thickness || 18, rx: narrowDoor.transform.rx, ry: narrowDoor.transform.ry, rz: narrowDoor.transform.rz, hingeSide: narrowDoor.hingeSide, pivotZ: -(narrowDoor.thickness || 18) / 2 }, fridgeBox, { maxAngle: 110, step: 1, hingeOut: narrowDoor.thickness || 18, clearance: 60 });
  assert.equal(limWithGap.blocked, false, 'obudowa lodówki 23 mm od krawędzi swobodnej nie blokuje (margines bez zapasu blokował od 1°)');
  assert.equal(limWithGap.angle, 110);
  // S244e: 2 gniazdka nad blatem na ścianie tylnej (1 pojedyncze + 1 podwójne), trzecie na lewej ścianie
  const backSockets = (ROOM_FURNISH['Kuchnia'] || []).filter((f) => f && f.dec && /^gniazdko/.test(f.dec) && f.z != null && f.z < -1500);
  assert.equal(backSockets.length, 2, 'gniazdka na ścianie tylnej (' + backSockets.length + ')');
  assert.ok((ROOM_FURNISH['Kuchnia'] || []).some((f) => f && f.dec === 'gniazdko' && f.x === -1984 && f.ry === 90), 'gniazdko na lewej ścianie');
  backSockets.forEach((s) => {
    const halfW = 80;
    assert.ok(s.x + halfW <= fr[0] - 30 || s.x - halfW >= fr[1] + 30, 'gniazdko x=' + s.x + ' poza obudową lodówki (' + fr.join('..') + ')');
  });
});

// S244e: poprawki wg feedbacku 25.12
test('S244e: lodowka w zabudowie ma widoczne wnetrze za skrzydlami (komora, polki, szuflady, lampka)', async () => {
  const THREE = await import('three');
  const { applianceGroup } = await import('../../public/js/appliances.js');
  resetStore(store);
  i18n.setLang('pl');
  const p = ROOM_PRESETS.find((x) => x.name === 'Kuchnia');
  store.setRoom({ width: p.w, height: p.h, depth: p.d });
  kitchen.setKitchenRun(JSON.parse(JSON.stringify(ROOM_KITCHEN_RUN['Kuchnia'])));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const els = store.state.elements || [];
  const gs = (store.state.groups || []).filter((g) => g && g.kitchenRun);
  const frGrp = gs.find((g) => g.kitchenPart === 'agd-fridge');
  const frEl = els.find((e) => e.groupId === frGrp.id && e.appliance === 'fridgebuilt');
  assert.ok(frEl, 'deko lodowki w grupie agd-fridge');
  assert.equal(frEl.fridgeInterior, true, 'deko rysuje wnetrze lodowki');
  assert.equal(frEl.noFronts, undefined, 'noFronts nadal undefined - skrzydla sa osobnymi drzwiami');
  const g = new THREE.Group();
  applianceGroup(frEl, g);
  const meshes = [];
  g.traverse((o) => { if (o.isMesh) meshes.push(o); });
  const byColor = (hex) => meshes.filter((m) => m.material && m.material.color && m.material.color.getHex() === hex);
  const liner = byColor(0xeef1f2);
  assert.ok(liner.length >= 1, 'jasna komora (liner) widoczna za drzwiami');
  const shelves = meshes.filter((m) => m.material && m.material.transparent && Math.abs((m.material.opacity || 0) - 0.6) < 0.01);
  assert.ok(shelves.length >= 3, 'polki wnetrza (' + shelves.length + ')');
  const glow = meshes.filter((m) => m.material && m.material.emissive && m.material.emissiveIntensity > 0.5);
  assert.ok(glow.length >= 1, 'lampka wnetrza');
  // pusta komora (bez plaszcz. frontow): fronty to osobne elementy 'door' w tej samej grupie
  const grpDoors = els.filter((e) => e.groupId === frGrp.id && e.type === 'door');
  assert.equal(grpDoors.length, 2, 'dwa skrzydla lodowki');
  // komora nie wystaje przed obudowe
  const box = new THREE.Box3().setFromObject(g);
  assert.ok(box.max.z <= frEl.depth / 2 + 1, 'wnetrze w obrysie deko lodowki (lokalnie): maxZ=' + box.max.z.toFixed(1));
});

test('S566 (K-02): szafka pod piekarnik — bez listwy, piekarnik 595 nad półką nośną, 3 mm pod blatem', () => {
  resetStore(store);
  i18n.setLang('pl');
  const p = ROOM_PRESETS.find((x) => x.name === 'Kuchnia');
  store.setRoom({ width: p.w, height: p.h, depth: p.d });
  kitchen.setKitchenRun(JSON.parse(JSON.stringify(ROOM_KITCHEN_RUN['Kuchnia'])));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const els = store.state.elements || [];
  const gs = (store.state.groups || []).filter((g) => g && g.kitchenRun);
  assert.equal(gs.some((g) => g.kitchenPart === 'c-oven-rail'), false, 'brak listwy nad piekarnikiem (S566: piekarnik 595 wypełnia strefę)');
  const ovGrp = gs.find((g) => g.kitchenPart === 'agd-oven');
  assert.ok(ovGrp, 'grupa piekarnika');
  const ovEl = els.find((e) => e.groupId === ovGrp.id && e.appliance === 'oven');
  assert.ok(ovEl, 'deko piekarnika');
  assert.equal(ovEl.height, 595, 'piekarnik 595 mm');
  const ovenBottom = ovEl.transform.y;
  const ovTop = ovEl.transform.y + ovEl.height;
  assert.equal(ovenBottom, 222, 'dół piekarnika na 222 mm (nad szufladą i półką)');
  const shelf = els.find((e) => e.ovenShelf);
  assert.ok(shelf, 'półka nośna pod piekarnikiem');
  assert.ok(/Półka/.test(shelf.name || ''), 'nazwa półki: ' + shelf.name);
  const shTop = shelf.transform.y + shelf.thickness / 2;
  const shBottom = shelf.transform.y - shelf.thickness / 2;
  assert.equal(shTop, ovenBottom, 'góra półki = dół piekarnika (222)');
  assert.equal(shBottom, 204, 'spód półki 204 (nad szufladą 201: 3 mm)');
  const dr = els.find((e) => e.type === 'drawer' && e.groupId === shelf.groupId);
  assert.ok(dr, 'szuflada pod piekarnikiem');
  assert.ok(dr.transform.y + dr.height / 2 <= shBottom + 0.01, 'szuflada nie wchodzi w półkę/piekarnik');
  // blat: dolna krawedz 820, piekarnik konczy sie 3 mm pod blatem
  const topEls = els.filter((e) => e.isCountertop && e.groupId && gs.some((g) => g.id === e.groupId));
  assert.ok(topEls.length >= 1, 'blat w projekcie');
  const topBottom = Math.min.apply(null, topEls.map((t) => t.transform.y - (t.thickness || t.height || 0) / 2));
  assert.equal(topBottom, 820, 'dół blatu 820 (S566 K-15)');
  assert.ok(Math.abs(ovTop - (topBottom - 3)) <= 0.5, 'piekarnik 3 mm pod blatem: ovTop=' + ovTop + ' topBottom=' + topBottom);
});
test('S244e: slupek K1 ma 2 szuflady na dole i skrzydlo z polkami nad nimi', () => {
  resetStore(store);
  i18n.setLang('pl');
  const p = ROOM_PRESETS.find((x) => x.name === 'Kuchnia');
  store.setRoom({ width: p.w, height: p.h, depth: p.d });
  kitchen.setKitchenRun(JSON.parse(JSON.stringify(ROOM_KITCHEN_RUN['Kuchnia'])));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const els = store.state.elements || [];
  const gs = (store.state.groups || []).filter((g) => g && g.kitchenRun);
  const tallGrp = gs.find((g) => g.kitchenItemId === 'k-ex-tall');
  assert.ok(tallGrp, 'grupa slupka K1 (k-ex-tall)');
  const drawers = els.filter((e) => e.groupId === tallGrp.id && e.type === 'drawer');
  const doors = els.filter((e) => e.groupId === tallGrp.id && e.type === 'door');
  assert.equal(drawers.length, 2, '2 szuflady na dole slupka');
  assert.equal(doors.length, 1, '1 skrzydlo nad szufladami');
  drawers.forEach((d) => {
    assert.ok(/Szuflada/.test(d.name || ''), 'nazwa szuflady: ' + d.name);
    assert.ok(Math.abs(d.width - 444) <= 1, 'szerokosc frontu szuflady 444: ' + d.width);
    assert.ok(d.transform.y < 560, 'szuflada u dolu:' + d.transform.y);
  });
  const highDrawerTop = Math.max.apply(null, drawers.map((d) => d.transform.y + d.height / 2));
  const door = doors[0];
  const doorBottom = door.transform.y - door.height / 2;
  assert.ok(highDrawerTop < doorBottom + 1, 'szuflady ponizej skrzydla: ' + highDrawerTop.toFixed(1) + ' < ' + doorBottom.toFixed(1));
  assert.ok(Math.abs(doorBottom - highDrawerTop) <= 16, 'skrzydlo zaczyna sie tuz nad szufladami: ' + doorBottom.toFixed(1) + ' vs ' + highDrawerTop.toFixed(1));
  assert.ok(door.height > 1800, 'skrzydlo wysokie: ' + Math.round(door.height));
  assert.equal(door.hingeSide, 'left');
  assert.ok(!door.frontStyle || door.frontStyle === 'flat', 'S288: biała Kuchnia — skrzydło słupka flat');
  // szuflady jak w szablonie kuchni: fronty w materiale kuchni, bez uchwytow-listew
  drawers.forEach((d) => assert.equal(d.materialId, 'm-white18', 'szuflada w materiale kuchni'));
});

test('S244e: gniazdka w Kuchni ulozone sensownie (2 nad blatem + 1 na lewej scianie, nic za mikrofala/na oknie)', () => {
  const list = ROOM_FURNISH['Kuchnia'] || [];
  const backs = list.filter((f) => f && f.dec && /^gniazdko/.test(f.dec) && f.z != null && f.z < -1500);
  assert.equal(backs.length, 2, 'dwa gniazdka na scianie tylnej: ' + backs.map((s) => s.dec + '@' + s.x).join(', '));
  backs.forEach((s) => { assert.ok(s.y >= 1000, 'gniazdko nad blatem: y=' + s.y); });
  const singles = backs.filter((s) => s.dec === 'gniazdko');
  const doubles = backs.filter((s) => s.dec === 'gniazdko-podwojne');
  assert.equal(singles.length, 1, '1 pojedyncze gniazdko nad blatem');
  assert.equal(doubles.length, 1, '1 podwojne gniazdko nad blatem');
  const xs = backs.map((s) => s.x).sort((a, b) => a - b);
  assert.ok(xs[0] >= -330, 'gniazdko po prawej stronie okna (okno -1530..-330): ' + xs[0]);
  // mikrofala w Kuchni (na blacie pod szafka)
  const mik = list.find((f) => f && /mikrofal/.test(f.dec || ''));
  if (mik) {
    const hw = (mik.w || 500) / 2;
    backs.forEach((s) => assert.ok(s.x + 80 < mik.x - hw || s.x - 80 > mik.x + hw, 'gniazdko x=' + s.x + ' nie za mikrofala (' + (mik.x - hw) + '..' + (mik.x + hw) + ')'));
  }
  // gniazdko na lewej scianie (przy oknie/wejsciu) - z dala od blatu
  const left = list.find((f) => f && f.dec === 'gniazdko' && f.x != null && f.x < -1900 && f.ry === 90 && f.y >= 1000);
  assert.ok(left, 'gniazdko na lewej scianie (x< -1900, ry 90, y>=1000)');
  // brak starych gniazdek ciasno obok mikrofali / za lodowka
  [1040, 320, 760].forEach((x) => {
    assert.ok(!list.some((f) => f && /^gniazdko/.test(f.dec || '') && f.x === x && f.z < -1500), 'brak gniazdka x=' + x);
  });
});

test('S244e: zawias cofniety 4 mm od krawedzi skrzydla - bebnen nie wystaje w szczeline', async () => {
  const THREE = await import('three');
  const { hingeLayout, buildHingeShape } = await import('../../public/js/hinge-shapes.js');
  const opts = { width: 600, thickness: 18 };
  const L = hingeLayout('cup', opts);
  const { door, fixed } = buildHingeShape(THREE, 'cup', opts);
  door.updateMatrixWorld(true); fixed.updateMatrixWorld(true);
  const partBox = (root, part) => {
    let b = null;
    root.traverse((o) => { if (o.isMesh && o.userData.part === part) { const bb = new THREE.Box3().setFromObject(o); b = b ? b.union(bb) : bb; } });
    return b;
  };
  const kn = partBox(door, 'knuckle');
  assert.ok(kn, 'beben przegubu');
  const knCx = (kn.min.x + kn.max.x) / 2;
  assert.ok(knCx <= L.half - 3.5 && knCx >= L.half - 4.5, 'beben cofniety ~4 mm od krawedzi: ' + knCx.toFixed(2) + ' vs half ' + L.half);
  assert.ok(kn.max.x <= L.half + 0.5, 'beben nie wystaje za krawedz plyty: maxX=' + kn.max.x.toFixed(2));
  const ears = partBox(fixed, 'knuckle-ear');
  assert.ok(ears, 'ucha przegubu');
  assert.ok(ears.max.x <= L.half + 0.6, 'ucha nie wystaja za krawedz plyty: maxX=' + ears.max.x.toFixed(2));
  const db = new THREE.Box3().setFromObject(door);
  assert.ok(db.max.x <= L.half + 0.5, 'skrzydlo z zawiasem w obrysie plyty: maxX=' + db.max.x.toFixed(2));
  // kinematyka: L.knuckleX bez zmian
  assert.equal(L.knuckleX, L.half);
});

// S244f: kafelki (band.spans) nad blatem Kuchni kończą się na końcu blatu, a nie za wysoką obudową lodówki
test('S244f: kafelki nad blatem w Kuchni/Z wyspa zgodne z ciagiem blatu (counterRuns), nie wchodza za slupek/lodowke', async () => {
  const { SAMPLE_STYLE } = await import('../../public/js/rooms-data.js');
  for (const name of ['Kuchnia', 'Kuchnia z wyspą']) {
    const p = ROOM_PRESETS.find((x) => x.name === name);
    const run = ROOM_KITCHEN_RUN[name];
    const stl = SAMPLE_STYLE[name];
    const lay = kitchen.computeLayout(run);
    const x0 = -p.w / 2 + 20 + (run.offset || 0);
    assert.ok(lay.counterRuns.length >= 1, name + ': ciag blatu');
    const span = stl.band.spans.back;
    assert.ok(Math.abs(span[0] - (x0 + lay.counterRuns[0].x0)) <= 1, name + ': kafelki od poczatku blatu: ' + span[0] + ' vs ' + (x0 + lay.counterRuns[0].x0));
    const counterEnd = lay.counterRuns.reduce((m, r) => Math.max(m, r.x1), 0);
    assert.ok(Math.abs(span[1] - (x0 + counterEnd)) <= 1, name + ': kafelki do konca blatu (counterRuns): ' + span[1] + ' vs ' + (x0 + counterEnd));
    // jesli na koncu ciagu stoi wysoka zabudowa (lodowka), kafelki nie moga wchodzic za nia (tam jest sciana za lodowka)
    const last = lay.baseItems[lay.baseItems.length - 1];
    if (last && last.tall) {
      assert.ok(span[1] <= x0 + last.x0 + 0.5, name + ': kafelki nie wchodza za koncowa wysoka zabudowe: ' + span[1] + ' <= ' + (x0 + last.x0));
      assert.ok(x0 + lay.lowerLen > x0 + last.x0, name + ': lowerLen obejmuje koncowa wysoka zabudowe (dlatego test nie moze liczyc konca kafelkow z lowerLen)');
    }
  }
});
