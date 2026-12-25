// S241: TYMCZASOWY PRZYKŁAD — kuchnia w U (3 ściany) z filmu 13 v4 jako demo ?demo=kuchnia-u.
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
import { ROOM_PRESETS } from '../../public/js/rooms-data.js';
import { resolveDemoTarget, parseDemoParams, demoSlugForName, buildDemoUrl } from '../../public/js/demo-link.js';
import { buildKuchniaU, KUCHNIA_U_ROOM } from '../../public/js/demo-kuchnia-u.js';

const NAME = 'Kuchnia w U (3 ściany)';
const kJGroups = () => (store.state.groups || []).filter((g) => g && g.kitchenRun);
const corner128Groups = () => kJGroups().filter((g) => /^szafka-narozna-128/.test(g.kitchenKind || ''));

function buildDemo() {
  resetStore(store);
  i18n.setLang('pl');
  store.setRoom({ width: KUCHNIA_U_ROOM.width, height: KUCHNIA_U_ROOM.height, depth: KUCHNIA_U_ROOM.depth });
  return buildKuchniaU();
}

test('S241: slug kuchnia-u w rejestrze dem (demo-link) + tryby', () => {
  assert.deepEqual(resolveDemoTarget('kuchnia-u', ROOM_PRESETS), { kind: 'kuchnia-u', name: NAME });
  assert.equal(demoSlugForName(NAME), 'kuchnia-u');
  const a = parseDemoParams('?demo=kuchnia-u', ROOM_PRESETS);
  assert.equal(a.slug, 'kuchnia-u');
  assert.equal(a.target.kind, 'kuchnia-u');
  assert.equal(a.mode, 'presentation', 'domyślny tryb prezentacji');
  assert.equal(parseDemoParams('?demo=kuchnia-u&mode=konstrukcja', ROOM_PRESETS).mode, 'construction');
  assert.equal(parseDemoParams('?demo=kuchnia-u&mode=ustawianie', ROOM_PRESETS).mode, 'furniture');
  assert.equal(parseDemoParams('?demo=kuchnia-u&mode=rzut', ROOM_PRESETS).mode, 'plan');
  assert.equal(parseDemoParams('?demo=kuchnia-u&view=top', ROOM_PRESETS).view, 'top');
  assert.equal(buildDemoUrl('https://example.com/', 'kuchnia-u', 'furniture'), 'https://example.com/?demo=kuchnia-u&mode=ustawianie');
  // Kuchnia ("kuchnia") zostaje presetem pokoju — nowy slug jej nie zasłania.
  assert.equal(resolveDemoTarget('kuchnia', ROOM_PRESETS).kind, 'preset');
});

test('S241: nazwa demo po PL i EN (i18n demo.kuchniaU)', () => {
  i18n.setLang('pl');
  assert.equal(i18n.t('demo.kuchniaU'), NAME);
  i18n.setLang('en');
  assert.match(i18n.t('demo.kuchniaU'), /kitchen/i);
  assert.notEqual(i18n.t('demo.kuchniaU'), 'demo.kuchniaU');
  i18n.setLang('pl');
});

test('S241: demo buduje 3 ciągi i 2× narożna 128×60 (zero 900×900) — jak w filmie 13 v4', () => {
  const runs = buildDemo();
  assert.equal(runs.length, 3, '3 ciągi w state.kitchenRuns');
  assert.deepEqual(kitchen.getKitchenRuns().map((r) => r.wall), ['left', 'back', 'right']);
  assert.equal(runs[0].offset, 0);
  assert.equal(runs[1].offset, 600, 'ciąg tył odsunięty o 600 (drugie ramię narożnej 128×60)');
  assert.equal(runs[2].alignEnd, true, 'ciąg prawa wyrównany do końca ściany');
  assert.equal(runs[2].offset, 0);
  // S288: Ciąg lewa: narożna 128×60 LeMans II, szafka-kosz pod zlew 600 (wysuwany front), szuflady 600
  assert.deepEqual(runs[0].items.map((i) => i.type + ':' + i.width), ['corner-128-lemans:1280', 'waste-sink:600', 'drawers:600']);
  // Ciąg tył: szuflady 600, szafka 600, szafka 560
  assert.deepEqual(runs[1].items.map((i) => i.type + ':' + i.width), ['drawers:600', 'base-door:600', 'base-door:560']);
  // S288: Ciąg prawa: zmywarka 600, 2× szafka 600, słupek AGD 600 (piekarnik + mikrofala + 2 szuflady u dołu), narożna 128×60 Magic Corner II
  assert.deepEqual(runs[2].items.map((i) => i.type + ':' + i.width), ['dishwasher:600', 'base-door:600', 'base-door:600', 'tall-oven:600', 'corner-128-magic:1280']);
  const tower = runs[2].items.find((i) => i.type === 'tall-oven');
  assert.equal(tower.agdConfig, 'oven+microwave', 'słupek AGD 600: piekarnik + mikrofala');
  assert.equal(tower.drawers, 2, 'S288: 2 szuflady u dołu słupka AGD');
  // Materiał Dąb Sonoma, styl flat, wykończenie mat (defaulty S236/S237)
  for (const r of runs) {
    assert.equal(r.material, 'm-sonoma18');
    assert.equal(r.bodyMaterial, 'm-sonoma18');
    assert.equal(r.topMaterial, 'm-sonoma18');
    assert.equal(r.frontStyle, 'flat');
    assert.equal(r.finish, 'mat');
  }
  // W projekcie: 2× narożna 128×60, zero 900×900
  assert.equal(corner128Groups().length, 2, '2× narożna 128×60 w projekcie');
  assert.equal(kJGroups().filter((g) => g.kitchenKind === 'szafka-narozna-128').length, 0, 'S288: zero karuzeli 3/4 w demo U');
  assert.equal(kJGroups().filter((g) => g.kitchenKind === 'szafka-narozna').length, 0, 'zero narożnej 900×900');
  // Słupek AGD z mikrofalą w 3D (dekoracje w niszach)
  const parts = kJGroups().map((g) => g.kitchenPart);
  assert.ok(parts.includes('agd-oven'), 'piekarnik w słupku');
  assert.ok(parts.includes('agd-microwave'), 'mikrofala w słupku');
  assert.ok(parts.includes('agd-sink'), 'zlew');
  // S241b: płyta indukcyjna na blacie ciągu Tył (nad szufladami 600; nie nad zlewem)
  const hobs = (store.state.elements || []).filter((e) => e && e.appliance === 'cooktop');
  assert.equal(hobs.length, 1, 'płyta indukcyjna w projekcie');
  assert.equal(hobs[0].width, 580);
  assert.equal(hobs[0].transform.y, 859, 'na górze blatu 38 mm');
  assert.ok(hobs[0].transform.x > -900 && hobs[0].transform.x < -300, 'nad szufladami ciągu Tył (x≈-580)');
  assert.ok(hobs[0].transform.z < -1500, 'przy ścianie tył');
  assert.equal(kJGroups().filter((g) => g.kitchenWall).length > 0, true);
});

test('S241: blat U monolit (łączenia proste 90°, bez skosu 45°) + odcinek za słupkiem', () => {
  buildDemo();
  const tops = kJGroups().filter((g) => g.kitchenPart === 'countertop');
  assert.equal(tops.length, 1, 'jeden element blatu U (monolit)');
  const top = tops[0];
  assert.equal(top.kitchenMonolith, true);
  assert.equal(top.kitchenBlatShape, 'U');
  const joints = top.kitchenJoints || [];
  assert.deepEqual(joints.slice().sort(), ['A-B', 'B-C'], 'łączenia A-B, B-C');
  assert.match(top.name || '', /90°/, 'nazwa blatu: łączenia 90° (bez 45°)');
  const plan = kitchen.buildCountertopPlan(kitchen.getKitchenRuns(), kitchen.getKitchenRun(), kitchen.computeLayout(kitchen.getKitchenRun()));
  assert.equal(plan.shape, 'U');
  assert.equal(plan.jointKind, 'butt');
  assert.ok(plan.joints.every((j) => j.kind === 'butt' && !j.is45), 'łączenia proste 90° (bez ukosu 45°)');
  assert.equal(plan.loops.length, 2, 'główny blat U + odcinek nad szafkami za słupkiem');
  // Blat monolit obejmuje 3 ściany, materiał Dąb Sonoma
  assert.equal(plan.walls.length, 3);
  const topEls = (store.state.elements || []).filter((e) => e.groupId === top.id && e.isCountertop);
  assert.ok(topEls.length >= 1, 'płyta blatu w elementach');
  assert.ok(topEls.every((e) => e.materialId === 'm-sonoma18'));
});

test('S241: DRC ignoruje fałszywe AABB blatu monolitu (collisionPairExempt jak w scene.js)', () => {
  buildDemo();
  const topEls = (store.state.elements || []).filter((e) => e && e.isCountertop);
  const gById = new Map((store.state.groups || []).map((g) => [g.id, g]));
  const cabEls = (store.state.elements || []).filter((e) => {
    if (!e || !e.groupId || e.isCountertop) return false;
    const g = gById.get(e.groupId);
    return !!(g && g.kitchenRun && g.kitchenItemId && ['panel', 'door', 'drawer', 'frame'].indexOf(e.type) >= 0);
  });
  assert.equal(topEls.length, 2, 'główny U + odcinek D');
  assert.ok(cabEls.length > 50, 'korpusy kuchni w projekcie');
  // Blat vs korpusy kuchni: wyłączone z kolizji (także dwie pętle tego samego monolitu).
  topEls.forEach((t) => cabEls.forEach((c) => assert.equal(scene.collisionPairExempt(t, c), true, t.name + ' × ' + c.name)));
  assert.equal(scene.collisionPairExempt(topEls[0], topEls[1]), true, 'pętle monolitu nie kolidują');
  const SRC = fs.readFileSync(new URL('../../public/js/drc.js', import.meta.url), 'utf8');
  assert.ok(SRC.includes('overlapExempt(a.el, b.el)'), 'runDRC używa wyjątku blat–korpus (jak scene.collisionPairExempt)');
});

test('S241b: demo kuchnia-u — karta z własną ikoną, tryb room-icon, Prezentacja po otwarciu', () => {
  const app = fs.readFileSync(new URL('../../public/app.js', import.meta.url), 'utf8');
  assert.ok(app.includes("src=\"icons/rooms/kuchnia-u.png\""), 'karta #btn-room-kuchnia-u ma własną miniaturę');
  assert.ok(app.includes("slug === 'kuchnia-u'"), 'bootRoomIcon obsługuje ?room-icon=kuchnia-u');
  assert.ok(app.includes("roomIconSlug === 'kuchnia-u'"), 'boot() wpuszcza slug kuchnia-u do room-icon');
  const renderer = fs.readFileSync(new URL('../../scripts/render-room-icons.mjs', import.meta.url), 'utf8');
  assert.ok(renderer.includes("'kuchnia-u'"), 'render-room-icons zna slug kuchnia-u');
  const icon = new URL('../../public/icons/rooms/kuchnia-u.png', import.meta.url);
  assert.ok(fs.existsSync(icon), 'ikona public/icons/rooms/kuchnia-u.png istnieje');
  assert.ok(fs.statSync(icon).size > 20000, 'ikona ma realną treść');
  // S241b: przykład po otwarciu wchodzi w Prezentację (jawny mode= w URL nadpisuje w applyDemoRequest)
  assert.match(app, /applyWorkMode\('presentation'\); \/\/ S241b: przykład -> Prezentacja \(zamiast Pokoju\)/);
  assert.ok(app.includes('applyWorkMode(req.mode)'), 'jawny tryb z URL jest respektowany');
  // S241b: nazwa projektu po otwarciu przykładu = nazwa przykładu (pasek nazwy)
  assert.ok(app.includes('const setDemoProjectName = (name)'), 'helper nazwy projektu');
  assert.ok(app.includes("setDemoProjectName(i18n.t('demo.kuchniaU'))"), 'kuchnia-u ustawia nazwę projektu');
  assert.ok(app.includes("setDemoProjectName(p.name)"), 'przykłady pokoju ustawiają nazwę projektu');
  assert.ok(app.includes("setDemoProjectName(i18n.t('demo.kuchniaSzawlowa'))"), 'kuchnia-szawlowa ustawia nazwę projektu');
});

test('S241: project-schema — zapis i wczytanie projektu z kuchnią w U zachowuje 3 ciągi i grupy', () => {
  buildDemo();
  const saved = schema.serializeProject(store.state);
  const parsed = JSON.parse(JSON.stringify(saved));
  const norm = schema.normalizeProject(parsed);
  assert.ok(norm, 'normalizeProject zwraca projekt');
  assert.equal((norm.elements || []).filter((e) => e && e.appliance === 'cooktop').length, 1, 'płyta indukcyjna zachowana po zapisie/wczytaniu');
  assert.equal(norm.kitchenRuns.length, 3, '3 ciągi po wczytaniu');
  assert.equal(norm.kitchenRuns.map((r) => r.wall).join(','), 'left,back,right');
  const gsrc = kJGroups();
  const gdst = norm.groups.filter((g) => g && g.kitchenRun);
  assert.equal(gdst.length, gsrc.length, 'grupy kuchni zachowane');
  assert.equal(gdst.filter((g) => /^szafka-narozna-128/.test(g.kitchenKind || '')).length, 2);
  assert.equal(norm.elements.length, store.state.elements.length, 'elementy zachowane');
});
