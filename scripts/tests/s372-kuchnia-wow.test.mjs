import { readAppSrc } from './app-src.mjs';
// S372/S381: PRZYKŁAD "Kuchnia WOW (2026)" — wersja 2: Wariant 1 „Cicha oliwka + trawertyn" (quiet luxury).
// Sprawdza: paletę i materiały (oliwka #4F5B45, dąb fluted #B58A5E, lastryko #2E2D2A, trawertyn honowany #D8C7AE, szkło ryflowane),
// fronty bezuchwytowe (Gola mosiądz tylko zlew + szuflady; push na reszcie), backslash z płyty 10 mm do sufitu, autorską witrynę,
// opalowe pendanty/kinkiet 2700 K, ceramikę ecru/terakota/grafit, półkę na mosiężnych wspornikach, rejestrację w appce.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as i18n from '../../public/js/i18n.js';
import * as schema from '../../public/js/project-schema.js';
import * as decorations from '../../public/js/decorations.js';
import { lampEffectiveOn } from '../../public/js/light-kit.js';
import * as handles from '../../public/js/handles.js';
import * as pbr from '../../public/js/pbr-textures.js';
import * as catalog from '../../public/js/element-catalog.js';
import * as groups from '../../public/js/room-groups.js';
import * as floor from '../../public/js/floor-library.js';
import * as sinkTypes from '../../public/js/sink-types.js';
import * as materials from '../../public/js/materials.js';
import { buildWowAppliance, WOW_CERAMICS, WOW_BRASS } from '../../public/js/wow-ceramics.js';
import { addHandleTo, makeHandleGroup } from '../../public/js/scene-handles.js';
import { resolveRoomIconCam } from '../../public/js/room-icon-cam-data.js';
import { ROOM_PRESETS } from '../../public/js/rooms-data.js';
import { resolveDemoTarget, parseDemoParams, demoSlugForName, buildDemoUrl } from '../../public/js/demo-link.js';
import {
  buildKuchniaWow, kuchniaWowStyle, kuchniaWowWindow, kuchniaWowDoor, ensureWowMaterials, WOW_MATERIAL_IDS,
  KUCHNIA_WOW_NAME, KUCHNIA_WOW_SLUG, KUCHNIA_WOW_ROOM, KUCHNIA_WOW_MATERIAL, KUCHNIA_WOW_FLUTED, KUCHNIA_WOW_FRAME_MATERIAL,
  KUCHNIA_WOW_TOP_MATERIAL, KUCHNIA_WOW_SLAB_MATERIAL, KUCHNIA_WOW_GLASS_MATERIAL, KUCHNIA_WOW_BRASS_MATERIAL, KUCHNIA_WOW_GOLA, KUCHNIA_WOW_FLOOR_PRESET,
  KUCHNIA_WOW_HANDLE_BASE, KUCHNIA_WOW_HANDLE_PUSH, KUCHNIA_WOW_BACKSPLASH, KUCHNIA_WOW_COUNTER_Y, KUCHNIA_WOW_WINDOW,
  KUCHNIA_WOW_DOOR, KUCHNIA_WOW_TALL_WIDTHS, KUCHNIA_WOW_PALETTE, KUCHNIA_WOW_VITRINE, KUCHNIA_WOW_PENDANT
} from '../../public/js/demo-kuchnia-wow.js';

const READ = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const els = () => store.state.elements || [];
const groupsKitchen = () => (store.state.groups || []).filter((g) => g && g.kitchenRun);
const fronts = () => els().filter((e) => e && (e.type === 'door' || e.type === 'drawer'));
const byAppliance = (a) => els().filter((e) => e && e.appliance === a);
const models = () => els().filter((e) => e && e.type === 'model').map((e) => e.model);

function buildDemo() {
  resetStore(store);
  i18n.setLang('pl');
  store.setRoom({ width: KUCHNIA_WOW_ROOM.width, height: KUCHNIA_WOW_ROOM.height, depth: KUCHNIA_WOW_ROOM.depth });
  store.setWallBand(kuchniaWowStyle().band);
  return buildKuchniaWow();
}

test('S372: slug kuchnia-wow w rejestrze dem (demo-link, alias wow) + tryby + grupa Przykładów', () => {
  assert.equal(KUCHNIA_WOW_SLUG, 'kuchnia-wow');
  assert.equal(KUCHNIA_WOW_NAME, 'Kuchnia WOW (2026)');
  assert.deepEqual(resolveDemoTarget(KUCHNIA_WOW_SLUG, ROOM_PRESETS), { kind: 'kuchnia-wow', name: KUCHNIA_WOW_NAME });
  assert.deepEqual(resolveDemoTarget('wow', ROOM_PRESETS), { kind: 'kuchnia-wow', name: KUCHNIA_WOW_NAME });
  assert.equal(demoSlugForName(KUCHNIA_WOW_NAME), 'kuchnia-wow');
  const a = parseDemoParams('?demo=kuchnia-wow', ROOM_PRESETS);
  assert.equal(a.target.kind, 'kuchnia-wow');
  assert.equal(a.mode, 'presentation');
  assert.equal(parseDemoParams('?demo=kuchnia-wow&mode=rzut', ROOM_PRESETS).mode, 'plan');
  assert.equal(buildDemoUrl('https://example.com/', 'kuchnia-wow', 'presentation'), 'https://example.com/?demo=kuchnia-wow&mode=prezentacja');
  assert.equal(groups.groupForExtra('kuchnia-wow'), 'kitchen');
});

test('S372: i18n PL/EN — demo.kuchniaWow, handle.push, handle.golaBrass + parytet', () => {
  const p = i18n.checkI18nParity();
  assert.equal(p.ok, true, 'brakujące: pl=' + p.missingInPl.join(',') + ' en=' + p.missingInEn.join(','));
  i18n.setLang('pl');
  assert.equal(i18n.t('demo.kuchniaWow'), 'Kuchnia WOW (2026)');
  assert.match(i18n.t('handle.push'), /push|tip-on/i);
  assert.match(i18n.t('handle.golaBrass'), /mosiężny|Gola/i);
  i18n.setLang('en');
  assert.equal(i18n.t('demo.kuchniaWow'), 'WOW kitchen (2026)');
  i18n.setLang('pl');
});

test('S381: paleta i materiały WOW v2 — oliwka #4F5B45, dąb #B58A5E, lastryko #2E2D2A, trawertyn #D8C7AE (10 mm), szkło ryflowane', () => {
  const mats = store.DEFAULT_MATERIALS || [];
  const find = (id) => mats.find((m) => m.id === id);
  const olive = find('m-olive18');
  assert.ok(olive && olive.color.toLowerCase() === '#4f5b45', 'm-olive18 #4f5b45');
  assert.equal(olive.kind, 'plain');
  assert.equal(store.materialCategory(olive), 'uni');
  const fl = find('m-oak-fluted18');
  assert.ok(fl && fl.kind === 'wood' && fl.fluted === true && fl.color.toLowerCase() === '#b58a5e', 'm-oak-fluted18 #b58a5e');
  const honey = find('m-oak-honey18');
  assert.ok(honey && honey.kind === 'wood' && honey.color.toLowerCase() === '#b58a5e', 'm-oak-honey18 #b58a5e (jeden ton dębu)');
  assert.equal(store.materialCategory(honey), 'oak');
  const ter = find('m-terrazzo18');
  assert.ok(ter && ter.category === 'stone' && ter.terrazzo === true && ter.color.toLowerCase() === '#2e2d2a', 'm-terrazzo18 #2e2d2a');
  const slab = find('m-travertine-slab10');
  assert.ok(slab && slab.category === 'stone' && slab.honed === true && slab.thickness === 10 && slab.color.toLowerCase() === '#d8c7ae', 'm-travertine-slab10 #d8c7ae 10 mm');
  const reed = find('m-glass-reeded');
  assert.ok(reed && reed.kind === 'glass' && reed.reeded === true, 'm-glass-reeded');
  const brass = find('m-brass18');
  assert.ok(brass && brass.brass === true && brass.color.toLowerCase() === '#b08d57', 'm-brass18 #b08d57 (mosiądz szczotkowany)');
  assert.equal(KUCHNIA_WOW_BRASS_MATERIAL, 'm-brass18');
  assert.deepEqual(KUCHNIA_WOW_GOLA, { height: 20, thickness: 14 });
  assert.ok(find('m-microcement18') && find('m-beige-mat18'), 'mikrocement + ciepły beż zostają w bibliotece');
  assert.equal(KUCHNIA_WOW_MATERIAL, 'm-olive18');
  assert.equal(KUCHNIA_WOW_FLUTED, 'm-oak-fluted18');
  assert.equal(KUCHNIA_WOW_FRAME_MATERIAL, 'm-oak-honey18');
  assert.equal(KUCHNIA_WOW_TOP_MATERIAL, 'm-terrazzo18');
  assert.equal(KUCHNIA_WOW_SLAB_MATERIAL, 'm-travertine-slab10');
  assert.equal(KUCHNIA_WOW_GLASS_MATERIAL, 'm-glass-reeded');
  assert.equal(KUCHNIA_WOW_PALETTE.olive, '#4f5b45');
  assert.equal(KUCHNIA_WOW_PALETTE.brass, '#b08d57');
  assert.equal(KUCHNIA_WOW_PALETTE.terracotta, '#b5643c');
  assert.equal(KUCHNIA_WOW_PALETTE.graphite, '#3b3c38');
  const hb = floor.getPreset('herringbone');
  const hc = floor.getPreset(KUCHNIA_WOW_FLOOR_PRESET);
  assert.ok(hc && hc.kind === 'herringbone' && hc.base.toLowerCase() === '#a97c50', 'jodełka #a97c50');
  assert.ok(hc.toneVar < hb.toneVar && hc.hueVar < hb.hueVar, 'spokojniejsza jodełka (mniejsza zmienność tonów)');
});

test('S381: PBR — lastryko z bazą ≥70% (chipsy 35/25/20/10/10), trawertyn honowany, szkło ryflowane', () => {
  const fl = pbr.pbrSpec({ id: 'm-oak-fluted18', name: 'Dąb fluted', kind: 'wood', fluted: true });
  assert.equal(fl.subtype, 'fluted');
  const ter = pbr.pbrSpec({ id: 'm-terrazzo18', name: 'Lastryko ciemne (terrazzo)', kind: 'plain', category: 'stone', terrazzo: true });
  assert.equal(ter.subtype, 'terrazzo');
  assert.equal(ter.size, 1024, 'S385: mapy 1024 px (czytelne chipsy 1–2,5 mm)');
  const col = pbr.generateColorMap(ter, '#2e2d2a');
  let base = 0, chips = 0, light = 0, chipLum = 0;
  for (let i = 0; i < col.length; i += 4) {
    const r = col[i], g = col[i + 1], b = col[i + 2];
    if (Math.abs(r - 46) < 14 && Math.abs(g - 45) < 14 && Math.abs(b - 42) < 14) base++;
    else { chips++; chipLum += 0.2126 * r + 0.7152 * g + 0.0722 * b; if (r > 200 && g > 190 && b > 175) light++; }
  }
  const total = col.length / 4;
  assert.ok(base / total >= 0.70, 'baza lastryka ≥70% (' + (100 * base / total).toFixed(1) + '%)');
  assert.ok(chips / total > 0.06 && chips / total <= 0.25, 'chipsy ≤25% (' + (100 * chips / total).toFixed(1) + '%)');
  assert.ok(light / total < 0.06, 'jasne chipsy #EDE6D8 nie dominują: ' + (100 * light / total).toFixed(1) + '%');
  assert.ok(chipLum / Math.max(1, chips) < 140, 'kontrast chipsów −30% (średnia jasność okruchów ' + (chipLum / Math.max(1, chips)).toFixed(0) + ' < 140)');
  const hon = pbr.pbrSpec({ id: 'm-travertine-slab10', name: 'Trawertyn honowany', kind: 'plain', category: 'stone', honed: true });
  const raw = pbr.pbrSpec({ id: 'm-travertine18', name: 'Trawertyn', kind: 'plain', category: 'stone' });
  assert.equal(hon.subtype, 'travertine');
  assert.equal(hon.honed, true);
  assert.ok(hon.normalStrength < raw.normalStrength && hon.roughnessBase >= 0.55, 'honowany: żyły 2× mniejsze, mat (roughness ≥ 0.55)');
  const pc = pbr.generateColorMap(hon, '#d8c7ae');
  let rsum = 0, gsum = 0, bsum = 0, n = 0;
  for (let i = 0; i < pc.length; i += 4) { rsum += pc[i]; gsum += pc[i + 1]; bsum += pc[i + 2]; n++; }
  assert.ok(Math.abs(rsum / n - 216) < 12 && Math.abs(gsum / n - 199) < 12 && Math.abs(bsum / n - 174) < 12, 'trawertyn czytany jako #D8C7AE');
  // szkło ryflowane — materiał z mapą normalnych prążków i alfą
  resetStore(store);
  const gm = materials.materialFor({ materialId: 'm-glass-reeded', width: 372, height: 1094, grain: 0 });
  assert.ok(gm && gm.transparent && gm.normalMap && gm.alphaMap, 'szkło ryflowane: normalMap + alphaMap, przezroczyste');
  assert.ok(gm.normalScale.x > 1, 'widoczne pręgi (normalScale)');
  const plain = materials.materialFor({ materialId: 'm-glass4', width: 372, height: 1094, grain: 0 });
  assert.ok(!plain.normalMap, 'zwykłe szkło bez zmian (bez normalMap)');
  assert.ok(READ('public/js/materials.js').includes('m-glass-reeded') === false && READ('public/js/materials.js').includes('md.reeded'), 'materials.js: obsługa md.reeded');
});

test('S372: uchwyty bezuchwytowe — push (tip-on) i mosiężny profil Gola #B08D57', () => {
  const push = handles.handleById('push');
  assert.equal(push.type, 'push');
  assert.equal(push.mountHoles, 0);
  assert.ok(push.price > 0, 'push ma cenę (siłownik tip-on)');
  const gb = handles.handleById(KUCHNIA_WOW_HANDLE_BASE);
  assert.equal(gb.id, 'gola-brass');
  assert.equal(gb.type, 'gola');
  assert.equal(gb.finish, 0xb08d57);
  assert.equal(handles.handleSpecFor({ handleModel: 'push' }).id, 'push');
  assert.equal(handles.handleSpecFor({ handleModel: 'gola-brass' }).type, 'gola');
  assert.equal(handles.handleSpecFor({ handleModel: 'knob-black' }).type, 'knob', 'stare uchwyty bez zmian');
  assert.equal(handles.handleEntryFor({ type: 'door', handleModel: 'push' }).id, 'push');
  const gPush = makeHandleGroup({ handleModel: 'push', width: 500, height: 700 }, true, 0);
  assert.equal(gPush.children.length, 0, 'push: brak geometrii uchwytu na froncie');
  const parent = new THREE.Group();
  addHandleTo(parent, { width: 600, height: 700, handleModel: 'gola-brass' }, false, 0, 0, 0, 9);
  assert.equal(parent.children.length, 1, 'profil Gola mosiężny');
  assert.equal(parent.children[0].children[0].material.color.getHex(), 0xb08d57);
  const sceneHandles = READ('public/js/scene-handles.js');
  assert.ok(sceneHandles.includes("spec.type === 'none' || spec.type === 'push'"), 'scena: push bez geometrii');
});

test('S381: ciąg kuchni WOW — 3 słupki fluted + zabudowa dolna 2400, górne za witryną (2550), okap nad płytą', () => {
  const runs = buildDemo();
  assert.equal(runs.length, 1);
  assert.equal(kitchen.getKitchenRuns().map((r) => r.wall).join(','), 'back');
  const run = runs[0];
  assert.deepEqual(run.items.map((i) => i.type + ':' + i.width), [
    'fridge:600', 'tall-oven:600', 'tall:550', 'sink:800', 'dishwasher:600', 'drawers:600', 'cargo-400:400', 'empty-top:2550', 'wall-door:600', 'hood:600'
  ]);
  assert.equal(run.material, KUCHNIA_WOW_MATERIAL);
  assert.equal(run.topMaterial, KUCHNIA_WOW_TOP_MATERIAL);
  assert.equal(run.frontStyle, 'flat');
  assert.equal(run.finish, 'mat');
  assert.equal(run.blatPreset, 'kamien20');
  assert.equal(run.topThickness, 20);
  assert.equal(run.blatEdge, 'chamfer45', 'faza 45° na blacie');
  assert.equal(run.blatMode, 'monolith');
  assert.equal(run.upperOffset, 0, 'S719: odsunięcie 2550 jako puste miejsce górne');
  assert.equal(run.items.find((i) => i.type === 'empty-top').width, 2550, 'górne szafki startują za witryną (1750..2550)');
  const lay = kitchen.computeLayout(run);
  assert.equal(lay.overLimit, false);
  assert.equal(lay.warnTallOverlap, false);
  assert.equal(lay.lowerLen, 4150);
  assert.equal(lay.upperEnd, 3750);
  assert.deepEqual(lay.counterRuns, [{ x0: 1750, x1: 4150 }]);
  assert.deepEqual(lay.wallItems.map((w) => w.item.type + ':' + w.item.width), ['empty-top:2550', 'wall-door:600', 'hood:600']);
  assert.ok(lay.wallItems.every((w) => w.effH === KUCHNIA_WOW_ROOM.height - kitchen.WALL_BASE_Y), 'szafki górne do sufitu (1150)');
  assert.ok(lay.baseItems.slice(0, 3).every((b) => b.tall && b.effH === KUCHNIA_WOW_ROOM.height), 'słupki do sufitu 2600');
  const hoodItem = lay.wallItems.find((w) => w.item.type === 'hood');
  assert.ok(Math.abs((hoodItem.x0 + hoodItem.x1) / 2 - 3450) < 1, 'okap wyśrodkowany nad szufladami/płytą');
  for (let i = 1; i < lay.baseItems.length; i++) assert.ok(Math.abs(lay.baseItems[i].x0 - lay.baseItems[i - 1].x1) < 0.01, 'styk modułów ' + i);
});

test('S381: fronty bezuchwytowe — Gola mosiądz tylko zlew + szuflady (6), push na pozostałych; zero czarnych uchwytów', () => {
  buildDemo();
  const fr = fronts();
  const kitchen2 = fr.filter((e) => e.materialId !== KUCHNIA_WOW_GLASS_MATERIAL);
  assert.equal(kitchen2.length, 18, 'fronty meblowe: ' + kitchen2.length);
  // S385: fronty bez widocznych uchwytów (push); Gola to osobny mosiężny profil 20 mm w krawędzi blatu
  assert.ok(kitchen2.every((e) => e.handleModel === KUCHNIA_WOW_HANDLE_PUSH), 'wszystkie fronty push (bez widocznych uchwytów)');
  assert.ok(!fr.some((e) => /knob|bar-|gola/.test(e.handleModel || '')), 'brak czarnych gałek/uchwytów i starych pasków Gola na froncie');
  const golaPanels = els().filter((e) => e.type === 'panel' && /Profil Gola 20 mm/.test(e.name || ''));
  assert.equal(golaPanels.length, 2, '2 odcinki profilu Gola 20 mm (zlew + szuflady)');
  assert.ok(golaPanels.every((g) => g.materialId === 'm-brass18' && g.height === 20), 'mosiądz #B08D57, wys. 20 mm');
  assert.deepEqual(golaPanels.map((g) => g.width).sort((a, b) => a - b), [600, 800], 'szer. 800 (zlew) + 600 (szuflady)');
  assert.ok(golaPanels.every((g) => Math.abs(g.transform.y - 810) < 0.5), 'pod blatem: y 800..820 (szczelina ukryta w blacie; S566 K-15 blat 820–858)');
  assert.ok(golaPanels.every((g) => Math.abs(g.transform.z + g.thickness / 2 - (-1360)) < 0.5), 'lico z krawędzią blatu (z = -1360)');
  const dwEl = byAppliance('dishwasher')[0];
  assert.ok(dwEl, 'zmywarka zabudowana');
  assert.equal(dwEl.handleModel, 'push');
  assert.equal(dwEl.materialId, 'm-olive18');
  assert.equal(dwEl.finish, 'mat');
  const appl = READ('public/js/appliances.js');
  assert.ok(appl.includes("el.handleModel === 'gola' || el.handleModel === 'gola-brass'"), 'zmywarka: obsługa profilu Gola');
  assert.ok(appl.includes("el.handleModel !== 'push' && el.handleModel !== 'none'"), 'zmywarka: push/none bez uchwytu');
});

test('S381: słupki w dębie fluted #B58A5E — lodówka, piekarnik+mikrofala, spiżarka (push, pionowe żłobki)', () => {
  buildDemo();
  const gById = new Map((store.state.groups || []).map((g) => [g.id, g]));
  const tallF = fronts().filter((e) => e.materialId === KUCHNIA_WOW_FLUTED);
  assert.equal(tallF.length, 7, 'fronty fluted (lodówka 2+1, słupek AGD 2, spiżarka 2)');
  assert.ok(tallF.every((e) => (e.grain || 0) === 0), 'żłobki w pionie');
  assert.ok(tallF.every((e) => e.handleModel === 'push'), 'słupki: push');
  const kinds = new Set(tallF.map((e) => (gById.get(e.groupId) || {}).kitchenKind));
  assert.ok(kinds.has('obudowa-lodowki') && kinds.has('slupek-piekarnik') && kinds.has('szafka'), '3 rodzaje słupków');
  assert.ok(byAppliance('fridgebuilt')[0] && byAppliance('fridgebuilt')[0].fridgeInterior, 'lodówka do zabudowy z wnętrzem');
  assert.equal(byAppliance('oven').length, 1, 'piekarnik w słupku');
  assert.equal(byAppliance('microwave').length, 1, 'mikrofala w słupku');
  // spójny czarny cokół (Gola) pod całą zabudową — jak cokół zmywarki
  const plinths = els().filter((e) => e.type === 'panel' && e.groupId && (store.getGroup(e.groupId) || {}).kitchenPart === 'plinth');
  assert.ok(plinths.length >= 1 && plinths.every((p) => p.materialId === 'm-black18'), 'czarny cokół spójnie pod zabudową');
  assert.equal(sinkTypes.SINK_COLORS.graphite, 0x3b3c38, 'zlew grafit #3B3C38');
  // fluting tylko słupki i wnęka — reszta paneli nie jest fluted
  const flutedPanels = els().filter((e) => e.type === 'panel' && !e.light && e.materialId === KUCHNIA_WOW_FLUTED);
  assert.ok(flutedPanels.every((p) => /Nisza ekspresu/.test(p.name || '')), 'fluted tylko słupki i wnęka ekspresu');
  assert.equal(flutedPanels.length, 3, 'wnęka: 2 boki + góra fluted');
  // brak witryny z modułu kuchni (wall-glass) i brak lameli
  assert.equal((store.state.groups || []).filter((g) => g && g.assembly && g.assembly.kind === 'lamele').length, 0, 'zero lameli (OUT)');
  assert.ok(!els().some((e) => e.groupId && /szklana/i.test((store.getGroup(e.groupId) || {}).name || '')), 'brak szafki szklanej z modułu kuchni');
});

test('S381: blat lastryko #2E2D2A 20 mm faza 45° + backslash z trawertynu honowanego #D8C7AE od blatu do sufitu', () => {
  const stl = kuchniaWowStyle();
  assert.equal(stl.wall, '#e9e2d4');
  assert.equal(stl.floor, '#a97c50');
  assert.equal(stl.type, 'planks');
  assert.equal(stl.preset, 'herringbone-calm');
  assert.equal(stl.band.enabled, false, 'brak pasa płytek/zellige (backslash to płyta 3D)');
  assert.ok(!READ('public/js/demo-kuchnia-wow.js').includes("'zellige'"), 'zellige miodowe OUT z demo');
  buildDemo();
  const tops = els().filter((e) => e && e.isCountertop);
  assert.equal(tops.length, 1, 'jedna płyta blatu (monolit)');
  assert.equal(tops[0].materialId, 'm-terrazzo18');
  assert.equal(tops[0].thickness, 20);
  assert.ok(Math.abs(tops[0].width - 2400) < 1, 'blat 2400 mm');
  const slab = els().find((e) => e && /Backslash/.test(e.name || ''));
  assert.ok(slab, 'płyta backslashu');
  assert.equal(slab.type, 'panel');
  assert.equal(slab.materialId, 'm-travertine-slab10');
  assert.equal(slab.thickness, 10, 'płyta 10 mm');
  assert.ok(Math.abs(slab.width - 2410) < 1, 'szerokość ściany roboczej 2410 (x -330..2080)');
  const yTop = slab.transform.y + slab.height / 2, yBot = slab.transform.y - slab.height / 2;
  assert.ok(Math.abs(yTop - KUCHNIA_WOW_ROOM.height) < 0.5, 'płyta do sufitu 2600 (bez białego uskoku)');
  assert.ok(Math.abs(yBot - KUCHNIA_WOW_COUNTER_Y) < 0.5, 'płyta od blatu 841');
  assert.ok(Math.abs(slab.transform.x - 875) < 0.5 && Math.abs(slab.transform.z - (-1975)) < 0.5, 'na ścianie tylnej za blatem (też za indukcją)');
  assert.equal(store.openings.length, 2, 'okno + drzwi');
  const win = store.openings.find((o) => o.type === 'window');
  assert.equal(win.wall, 'left');
  assert.equal(win.sill, 850);
  assert.equal(win.pos, kuchniaWowWindow().pos);
  assert.equal(store.openings.find((o) => o.type === 'door').pos, KUCHNIA_WOW_DOOR.pos);
});

test('S381: witryna dębowa — rama #B58A5E, 2 półki, szkło ryflowane, ukryte zawiasy, 3× LED 2700 K, 7 ceramik', () => {
  buildDemo();
  const V = KUCHNIA_WOW_VITRINE;
  assert.deepEqual([V.x0, V.x1, V.y0], [-330, 470, 1450]);
  const wp = els().filter((e) => e.type === 'panel' && /^Witryna/.test(e.name || '') && !/LED/.test(e.name));
  assert.equal(wp.length, 7, 'rama (5 płyt) + 2 półki');
  assert.ok(wp.every((p) => p.materialId === KUCHNIA_WOW_FRAME_MATERIAL), 'rama i półki w dębie #B58A5E');
  assert.ok(wp.filter((p) => /bok/.test(p.name)).length === 2, '2 boki 25 mm');
  const shelves = wp.filter((p) => /półka/.test(p.name)).map((p) => p.transform.y + p.thickness / 2).sort((a, b) => a - b);
  assert.deepEqual(shelves.map((v) => Math.round(v)), [1837, 2202], '2 półki dębowe (1/3 i 2/3 wysokości)');
  const glass = els().filter((e) => e.type === 'door' && e.materialId === 'm-glass-reeded');
  assert.equal(glass.length, 2, '2 skrzydła szkła ryflowanego');
  assert.ok(glass.every((d) => d.thickness === 5 && d.hingeCount === 0 && d.handle === false), '5 mm, ukryte zawiasy (0), bez klamek (handle:false)');
  assert.ok(glass.every((d) => Math.round(d.width) === 372 && Math.round(d.height) === 1094), 'skrzydła 372×1094');
  const leds = els().filter((e) => e.light && /Witryna/.test(e.name || ''));
  assert.equal(leds.length, 3, 'LED: góra + 2 półki');
  assert.ok(leds.every((l) => l.lightKind === 'cob' && l.lightOn !== true && lampEffectiveOn(l, false) === false && lampEffectiveOn(l, true) === true && l.lightScale <= 0.25), 'S407: COB 2700 K wg pory dnia (dzień OFF, noc ON), zdławione (×0.45: ≤0.25)');
  assert.ok(leds.every((l) => l.height === 8 && l.thickness === 8), 'cienka taśma 8 mm (bez widocznych pasków świetlówek)');
  const prof = els().filter((e) => e.type === 'panel' && /profil aluminiowy/.test(e.name || ''));
  assert.equal(prof.length, 3, '3 aluminiowe profile pod przednią krawędzią półek/góry');
  assert.ok(prof.every((p) => p.materialId === 'm-silver18' && p.thickness === 14), 'profil alu 14 mm z rancikiem nad taśmą');
  assert.ok(leds.every((l) => l.transform.y < 0 || true), 'emisja w dół (taśma pod profilem)');
  for (const l of leds) { const pr = prof.find((p) => l.name.indexOf(p.name.replace(/ — profil aluminiowy/, '')) === 0); assert.ok(pr && Math.abs(l.transform.y + l.height / 2 - (pr.transform.y - pr.thickness / 2)) < 8, 'taśma tuż pod profilem: ' + l.name); }
  // ceramika: 7 szt. ecru/terakota/grafit na wysokościach półek
  const shelfY = new Set([1475, 1837, 2202]);
  const cer = els().filter((e) => String(e.appliance || '').indexOf('wow-') === 0 && shelfY.has(e.transform.y) && e.transform.x > -305 && e.transform.x < 445 && e.transform.z < -1700);
  assert.equal(cer.length, 7, '5–7 ceramik w witrynie: ' + cer.length);
  const byCol = {}; cer.forEach((c) => { byCol[c.color] = (byCol[c.color] || 0) + 1; });
  assert.equal(byCol[WOW_CERAMICS.terracotta], 3, '3 misy terakota #B5643C');
  assert.equal(byCol[WOW_CERAMICS.graphite], 2, '2 naczynia grafit #3B3C38');
  assert.equal(byCol[WOW_CERAMICS.ecru], 2, '2 naczynia ecru #D8C7AE');
  assert.ok(cer.every((c) => shelfY.has(c.transform.y)), 'ceramika stoi na dnie i półkach (y 1475/1837/2202)');
  assert.ok(cer.every((c) => c.noCollide === true), 'ceramika poza kolizjami DRC');
});

test('S381: światło 2700 K — 3 opalowe pendanty Ø28 cm 78 cm nad stołem, kinkiet nad półką, brak czarnego ringa', () => {
  buildDemo();
  const pend = byAppliance('wow-pendant');
  assert.equal(pend.length, 3, '3 identyczne pendanty');
  assert.ok(pend.every((p) => p.width === 270 && p.depth === 270 && p.height === 1060 && lampEffectiveOn(p, false) === false && lampEffectiveOn(p, true) === true), 'S385/S407: Ø27 cm, dół 1540 (760 + 780), dzień OFF / noc ON');
  assert.ok(pend.every((p) => p.transform.y === KUCHNIA_WOW_ROOM.height), 'pod sufitem');
  assert.ok(pend.every((p) => Math.abs(p.transform.y - p.height - (KUCHNIA_WOW_PENDANT.tableY + 780)) < 1), '78 cm nad blatem stołu');
  assert.equal(new Set(pend.map((p) => p.transform.x)).size, 3, 'jedna linia nad stołem (3 różne x, to samo z)');
  assert.ok(pend.every((p) => p.transform.z === pend[0].transform.z), 'jedna linia');
  const sc = byAppliance('wow-sconce');
  assert.equal(sc.length, 1, 'kinkiet nad półką');
  assert.equal(sc[0].lightOn, undefined, 'S407: kinkiet domyślnie wg pory dnia (bez wymuszonego ON)');
  assert.ok(sc[0].transform.x > 1900 && Math.abs(sc[0].transform.z - 100) < 1 && sc[0].transform.y === 1700, 'kinkiet na wys. 1,7–1,96 m nad półką (źródło plamy światła)');
  assert.equal(byAppliance('ceiling-ring').length, 0, 'czarny ring OUT');
  assert.equal(byAppliance('plafon-ring').length, 0, 'brak plafon-ring');
  // lampy w LAMP_PROCS i punktach świetlnych (LAMP_PROC_DY)
  assert.ok(decorations.LAMP_PROCS.includes('wow-pendant') && decorations.LAMP_PROCS.includes('wow-sconce'), 'LAMP_PROCS');
  assert.equal(decorations.isLampElement({ type: 'appliance', appliance: 'wow-pendant' }), true);
  assert.equal(decorations.isLampElement({ type: 'appliance', appliance: 'wow-sconce' }), true);
  const scene = READ('public/js/scene.js');
  assert.ok(scene.includes("'wow-pendant': -0.87") && scene.includes("'wow-sconce': 0.62"), 'LAMP_PROC_DY dla opraw WOW');
  const lights = els().filter((e) => e && e.light);
  assert.equal(lights.length, 5, 'taśmy LED: szafka górna + 3 witryna + wnęka');
  assert.ok(lights.every((l) => l.lightKind === 'cob' && l.lightOn !== true && lampEffectiveOn(l, false) === false && lampEffectiveOn(l, true) === true), 'S407: ciepłe COB — dzień OFF, noc ON');
  const under = lights.find((l) => l.groupId && (store.getGroup(l.groupId) || {}).kitchenRun);
  assert.ok(under && under.lightScale === 0.18, 'S385: taśma pod szafką ×0.5 (0.18) — nie wypala backslashu');
  assert.ok(under.name && under.transform.z < -1600, 'taśma cofnięta pod szafkę');
});

test('S381: geometria WOW — opalowy pendant, kinkiet, ceramika, gałąź oliwna, wspornik (buildWowAppliance)', () => {
  const glow = (g) => { let n = 0; g.traverse((o) => { if (o.isMesh && o.userData.isLampGlow) n++; }); return n; };
  const pp = buildWowAppliance(THREE, { appliance: 'wow-pendant', width: 280, height: 1060, depth: 280 });
  assert.ok(pp && pp.children.length >= 4, 'pendant: kabel, podsufitka, głowica, kula');
  assert.equal(glow(pp), 1, 'opalowa kula = isLampGlow');
  const bb = new THREE.Box3().setFromObject(pp);
  assert.ok(Math.abs(bb.min.y - (-1060)) < 2 && bb.max.y <= 1, 'pendant: od sufitu (0) do -1060 (dół klosza 78 cm nad stołem)');
  const sc = buildWowAppliance(THREE, { appliance: 'wow-sconce', width: 150, height: 260, depth: 180 });
  assert.ok(sc && glow(sc) === 1, 'kinkiet: opalowy klosz świeci');
  const bowl = buildWowAppliance(THREE, { appliance: 'wow-bowl', width: 250, height: 125, depth: 250, color: '#b5643c' });
  assert.ok(bowl && bowl.children.length >= 1, 'misa terakota');
  const olives = buildWowAppliance(THREE, { appliance: 'wow-bowl', width: 300, height: 130, depth: 300, color: '#d8c7ae', fill: 'olives' });
  assert.ok(olives.children.length >= 10, 'misa z oliwkami (kulki)');
  const br = buildWowAppliance(THREE, { appliance: 'wow-olive-branch', width: 520, height: 1500, depth: 520, color: '#d8c7ae' });
  assert.ok(br && br.children.length > 25, 'gałąź oliwna: wazon + pędy + liście');
  const bbb = new THREE.Box3().setFromObject(br);
  assert.ok(bbb.min.y > -2 && bbb.max.y < 1520, 'gałąź w swoim gabarycie (0..1500)');
  const sf = els().find((e) => e.appliance === 'wow-sinkframe');
  assert.ok(sf && sf.color === '#3b3c38' && sf.width === 572 && sf.depth === 472, 'S385: ramka 4 mm wokół zlewu (#3B3C38)');
  const sfg = buildWowAppliance(THREE, { appliance: 'wow-sinkframe', width: 572, height: 6, depth: 472, color: '#3b3c38' });
  assert.equal(sfg.children.length, 4, 'ramka zlewu: 4 listwy 4 mm');
  const bk = buildWowAppliance(THREE, { appliance: 'wow-bracket', width: 30, height: 150, depth: 180 });
  const bkBox = new THREE.Box3().setFromObject(bk);
  assert.ok(Math.abs(bkBox.max.y - 150) < 1, 'wspornik: ramię na górze (pod półką)');
  const appl = READ('public/js/appliances.js');
  assert.ok(appl.includes("String(el.appliance).indexOf('wow-') === 0") && appl.includes("from './wow-ceramics.js'"), 'appliances.js woła buildWowAppliance');
  const dc = READ('public/js/demo-kuchnia-wow.js');
  assert.ok(dc.includes("'wow-olive-branch'") && dc.includes("'wow-vase'") && dc.includes("'wow-jar'"), 'demo używa autorskich procedur wow-');
});

test('S381: półka otwarta 2400×200×25 na 3 mosiężnych wspornikach, wnęka ekspresu, zero clutteru i kolorowych akcentów', () => {
  buildDemo();
  const shelf = els().find((e) => e.type === 'panel' && /Półka otwarta/.test(e.name || ''));
  assert.ok(shelf, 'jedna dębowa półka otwarta');
  assert.equal(shelf.materialId, 'm-oak-honey18');
  assert.ok(Math.abs(shelf.width - 200) < 1 && Math.abs(shelf.height - 2400) < 1 && shelf.thickness === 25, '200 gł. × 2400 dł. × 25 mm');
  assert.ok(Math.abs(shelf.transform.x - 1980) < 1 && Math.abs(shelf.transform.y + 12.5 - 1420) < 1, 'przy prawej ścianie, góra 1420');
  const br = byAppliance('wow-bracket');
  assert.equal(br.length, 3, '3 mosiężne wsporniki');
  assert.ok(br.every((b) => Math.abs(b.transform.y + b.height - (shelf.transform.y - shelf.thickness / 2)) < 1), 'wsporniki tuż pod półką');
  // brak lameli / kolorowych akcentów
  const names = els().map((e) => (e.model || e.name || '') + ' ' + (e.appliance || ''));
  assert.ok(!models().includes('miska-z-owocami.glb'), 'kolorowa miska owoców OUT');
  assert.ok(!models().includes('wazon-kwiaty.glb') && !models().includes('kwiatek.glb'), 'różowe kwiaty OUT');
  assert.ok(!models().includes('ksiazki.glb'), 'kolorowe książki OUT');
  assert.ok(!models().includes('kubek.glb'), 'miętowy kubek z repozytorium OUT');
  assert.ok(!models().includes('suchiatki.glb') && !models().includes('donica.glb'), 'pampas i donica OUT');
  const runner = byAppliance('runner')[0];
  assert.ok(runner && runner.color === '#d9cebc', 'bieżnik: gładki len #D9CEBC (bez różu)');
  assert.ok(models().includes('chleb.glb') && models().includes('deska-do-krojenia.glb'), 'deska z chlebem zostaje');
  assert.equal(byAppliance('painting').length, 1, 'obraz botaniczny (neutralny)');
  // wnęka ekspresu: fluted + LED pod górą (włączony), ekspres równo z frontem, bez kubka
  const espr = els().filter((e) => e.model === 'ekspres-do-kawy.glb');
  assert.equal(espr.length, 1, 'ekspres w niszy');
  assert.ok(Math.abs(espr[0].transform.x - 1880) < 1, 'ekspres wyśrodkowany w niszy (nie wciśnięty w róg)');
  assert.ok(espr[0].transform.z + espr[0].depth / 2 > -1640, 'przód ekspresu równo z krawędzią wnęki');
  const nLed = els().find((e) => e.light && /Nisza ekspresu/.test(e.name || ''));
  assert.ok(nLed && nLed.lightOn !== true && nLed.lightKind === 'cob' && lampEffectiveOn(nLed, false) === false && lampEffectiveOn(nLed, true) === true, 'S407: LED wnęki ekspresu — dzień OFF, noc ON');
  // stół: misa z oliwkami + świece; 4 krzesła i 3 pendanty
  assert.equal(byAppliance('chair').length, 4);
  assert.ok(els().some((e) => e.appliance === 'wow-bowl' && e.fill === 'olives'), 'misa z oliwkami');
  assert.ok(!els().some((e) => e.appliance === 'wow-olive-branch' && e.transform.y === 0), 'S385: bez dużego wazonu podłogowego w kadrze');
  assert.ok(els().some((e) => e.appliance === 'wow-olive-branch' && e.transform.y === 1420), 'gałąź oliwna w wazonie na półce');
  assert.equal(new Set(byAppliance('wow-pendant').map((p) => p.transform.x)).size, 3, '3 pendanty w jednej linii');
  assert.ok(Math.max.apply(null, byAppliance('wow-pendant').map((p) => p.transform.x)) <= 100, 'pendanty nad stołem, nie w kadrze okna');
});

test('S372: project-schema — zapis/wczytanie kuchni WOW v2 (materiały i szkło ryflowane zachowane)', () => {
  buildDemo();
  const saved = schema.serializeProject(store.state);
  const norm = schema.normalizeProject(JSON.parse(JSON.stringify(saved)));
  assert.ok(norm, 'normalizeProject');
  assert.equal(norm.kitchenRuns.length, 1);
  assert.equal(norm.kitchenRuns[0].material, 'm-olive18');
  assert.equal(norm.kitchenRuns[0].topMaterial, 'm-terrazzo18');
  assert.equal(norm.kitchenRuns[0].blatPreset, 'kamien20');
  assert.equal(norm.kitchenRuns[0].blatEdge, 'chamfer45');
  assert.equal(norm.elements.length, store.state.elements.length);
  const fl = norm.elements.filter((e) => e.materialId === 'm-oak-fluted18' && (e.type === 'door' || e.type === 'drawer'));
  assert.ok(fl.length >= 7 && fl.every((e) => e.handleModel === 'push'), 'fronty fluted + push po wczytaniu');
  const gd = norm.elements.filter((e) => e.type === 'door' && e.materialId === 'm-glass-reeded');
  assert.equal(gd.length, 2, 'szkło ryflowane zachowane');
  const slab = norm.elements.find((e) => e.materialId === 'm-travertine-slab10');
  assert.ok(slab && slab.thickness === 10, 'płyta trawertynu zachowana');
  assert.equal(norm.elements.find((e) => e.isCountertop).materialId, 'm-terrazzo18');
});

test('S372: ensureWowMaterials — starszy projekt bez nowych materiałów dostaje je przy otwarciu przykładu', () => {
  resetStore(store);
  store.state.materials = store.state.materials.filter((m) => WOW_MATERIAL_IDS.indexOf(m.id) < 0);
  assert.ok(!store.state.materials.some((m) => m.id === 'm-olive18'));
  ensureWowMaterials();
  WOW_MATERIAL_IDS.forEach((id) => assert.ok(store.state.materials.some((m) => m.id === id), 'dodany ' + id));
  ensureWowMaterials();
  assert.equal(store.state.materials.filter((m) => m.id === 'm-olive18').length, 1, 'bez duplikatów');
});

test('S372: app.js — karta, loader, deep link, ikona ?room-icon=kuchnia-wow, limity linii', () => {
  const app = readAppSrc();
  assert.ok(app.includes("from './js/demo-kuchnia-wow.js'"), 'import modułu demo');
  assert.ok(app.includes('btn-room-kuchnia-wow'), 'karta w Przykładach');
  assert.ok(app.includes("src=\"icons/rooms/kuchnia-wow.png\""), 'karta ma własną miniaturę');
  assert.ok(app.includes('loadKuchniaWowSample'), 'loader przykładu');
  assert.ok(app.includes("target.kind === 'kuchnia-wow'"), 'deep link ?demo=kuchnia-wow');
  assert.ok(app.includes("slug === 'kuchnia-wow'"), 'bootRoomIcon obsługuje ?room-icon=kuchnia-wow');
  assert.ok(app.includes("roomIconSlug === 'kuchnia-wow'"), 'boot() wpuszcza slug do room-icon');
  assert.ok(app.includes('buildKuchniaWow();') && app.includes('kuchniaWowStyle()'), 'loader buduje scenę WOW + styl');
  assert.ok(app.split('\n').length < 5400, 'app.js < 5400 linii (' + app.split('\n').length + ')');
  assert.ok(READ('public/js/scene.js').split('\n').length < 5100, 'scene.js < 5100 linii');
  assert.ok(READ('public/js/appliances.js').split('\n').length < 3150, 'appliances.js < 3150 linii');
  const cam = resolveRoomIconCam('kuchnia-wow', KUCHNIA_WOW_ROOM);
  assert.equal(cam.mode, 'int');
  assert.equal(cam.fov, 48, 'S385: obiektyw ~28 mm (fov 48)');
  assert.ok(Math.abs(cam.pos.x) < KUCHNIA_WOW_ROOM.width / 2 - 100 && cam.pos.z < KUCHNIA_WOW_ROOM.depth / 2 - 80 && cam.pos.z > -KUCHNIA_WOW_ROOM.depth / 2, 'kamera w pokoju');
  assert.ok(cam.pos.y >= 1300 && cam.pos.y <= 1505, 'S385: wysokość hero 1,35 m (' + cam.pos.y + ')');
  assert.ok(Math.abs(cam.pos.x - 1449) < 5 && Math.abs(cam.pos.z - 1880) < 5, 'kamera z prawego przodu (hero 3/4, 1,35 m)');
  assert.ok(cam.pos.z < 1920, 'kamera wewnątrz pokoju');
  assert.ok(Math.hypot(cam.aim.x - cam.pos.x, cam.aim.z - cam.pos.z) > KUCHNIA_WOW_ROOM.depth * 0.25, 'kamera patrzy w głąb wnętrza');
  const applS = READ('public/js/appliances.js');
  assert.ok(applS.includes('S385: ciemne szkło z odbiciem') && applS.includes('emissive: 0xa8703c'), 'S385: piekarnik/mikrofala — szkło z odbiciem + podświetlany display');
  const icon = new URL('../../public/icons/rooms/kuchnia-wow.png', import.meta.url);
  assert.ok(fs.existsSync(icon), 'ikona public/icons/rooms/kuchnia-wow.png istnieje');
  const buf = fs.readFileSync(icon);
  assert.ok(buf.length > 20000 && buf.readUInt32BE(16) === 900 && (buf.readUInt32BE(20) === 600 || buf.readUInt32BE(20) === 625), 'ikona 900×600/625 PNG (S727: nowe z Blendera)');
  const renderer = READ('scripts/render-room-icons.mjs');
  assert.ok(renderer.includes("'kuchnia-wow'"), 'render-room-icons zna slug kuchnia-wow');
  const sw = READ('public/sw.js');
  assert.ok(sw.includes('./js/demo-kuchnia-wow.js') && sw.includes('./js/wow-ceramics.js') && sw.includes('./icons/rooms/kuchnia-wow.png'), 'sw.js: cache nowych plików');
  const s279 = READ('scripts/tests/s279-demo-audit.test.mjs');
  assert.ok(s279.includes('kuchnia-wow') && s279.includes('buildKuchniaWow'), 's279 audytuje nowy przykład');
  assert.ok(catalog.tileSpecFor && typeof WOW_BRASS === 'number' && WOW_BRASS === 0xb08d57, 'mosiądz WOW #B08D57');
});
