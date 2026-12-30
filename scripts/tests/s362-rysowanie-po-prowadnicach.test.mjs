// S362: Rysowanie po prowadnicach — snap przecięć i punktów na prowadnicy na płaszczyźnie rysowania,
// czytelny marker/etykieta (narożnik / prowadnica / przecięcie prowadnic) oraz „Płyta z prowadnic".
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as guides from '../../public/js/guides.js';
import { resetStore, resetStorage } from './helpers.mjs';
import { readInteractionSrc } from './interaction-src.mjs';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const INTERACTION = readInteractionSrc();
const GUIDES = read('public/js/guides.js');
const APP = readAppSrc();
const HTML = read('public/index.html');
const SW = read('public/sw.js');

const X = { x: 1, y: 0, z: 0 }, Y = { x: 0, y: 1, z: 0 }, Z = { x: 0, y: 0, z: 1 };

function rectGuidesXZ() {
  return [
    guides.createGuide({ type: 'axis', origin: { x: 0, y: 0, z: 0 }, axis: 'x' }),
    guides.createGuide({ type: 'axis', origin: { x: 0, y: 0, z: 300 }, axis: 'x' }),
    guides.createGuide({ type: 'axis', origin: { x: 0, y: 0, z: 0 }, axis: 'z' }),
    guides.createGuide({ type: 'axis', origin: { x: 600, y: 0, z: 0 }, axis: 'z' })
  ];
}

test('S362: snap do prowadnic na płaszczyźnie rysowania — przecięcia, punkty na prowadnicy, inna głębokość', () => {
  const gx = guides.createGuide({ type: 'axis', origin: { x: 0, y: 0, z: 0 }, axis: 'x' });
  const gz = guides.createGuide({ type: 'axis', origin: { x: 200, y: 0, z: 0 }, axis: 'z' });
  const plane = { normal: Z, constant: 0 };
  const ix = guides.snapGuidesOnPlane({ x: 198, y: 0, z: 0 }, [gx, gz], 10, plane);
  assert.ok(ix, 'przecięcie prowadnic w zasięgu snapu');
  assert.equal(ix.kind, 'intersection');
  assert.deepEqual(ix.point, { x: 200, y: 0, z: 0 });
  assert.deepEqual(ix.guideIds, [gx.id, gz.id]);

  const gp = guides.snapGuidesOnPlane({ x: 150, y: 0, z: 3 }, [gx, gz], 10, plane);
  assert.ok(gp, 'punkt na prowadnicy w zasięgu snapu');
  assert.equal(gp.kind, 'guide');
  assert.deepEqual(gp.point, { x: 150, y: 0, z: 0 });
  assert.equal(gp.guideId, gx.id);
  assert.equal(guides.snapGuidesOnPlane({ x: 150, y: 0, z: 50 }, [gx], 10, plane), null, 'poza progiem');

  // prowadnica na innej głębokości jest rzutowana na płaszczyznę rysowania w rozsądnej tolerancji
  const planeZ100 = { normal: Z, constant: -100 };
  const off = guides.snapGuidesOnPlane({ x: 150, y: 0, z: 100 }, [gx], 10, planeZ100);
  assert.ok(off, 'prowadnica 100 mm za płaszczyzną nadal snapuje po rzutowaniu');
  assert.equal(off.kind, 'guide');
  assert.deepEqual(off.point, { x: 150, y: 0, z: 100 });
  assert.equal(guides.snapGuidesOnPlane({ x: 150, y: 0, z: 100 }, [gx], 10, planeZ100, { planeTol: 50 }), null, 'poza tolerancją głębokości');
  assert.equal(guides.snapGuidesOnPlane({ x: 150, y: 0, z: 500 }, [gx, gz], 10, { normal: Z, constant: -500 }), null, 'prowadnica 500 mm od płaszczyzny');
  const deepIx = guides.snapGuidesOnPlane({ x: 198, y: 0, z: 100 }, [gx, gz], 10, planeZ100);
  assert.ok(deepIx && deepIx.kind === 'intersection' && deepIx.point.z === 100, 'przecięcie rzutowane na płaszczyznę rysowania');

  // płaszczyzna pozioma (y = 0)
  const hx = guides.createGuide({ type: 'axis', origin: { x: 0, y: 0, z: 0 }, axis: 'x' });
  const hz = guides.createGuide({ type: 'axis', origin: { x: 0, y: 0, z: 0 }, axis: 'z' });
  const hix = guides.snapGuidesOnPlane({ x: 4, y: 0, z: 3 }, [hx, hz], 10, { normal: Y, constant: 0 });
  assert.ok(hix && hix.kind === 'intersection');
  assert.deepEqual(hix.point, { x: 0, y: 0, z: 0 });

  // równoległe prowadnice nie mają przecięcia — zostaje punkt na prowadnicy
  const gx2 = guides.createGuide({ type: 'axis', origin: { x: 0, y: 0, z: 40 }, axis: 'x' });
  const par = guides.snapGuidesOnPlane({ x: 100, y: 0, z: 0 }, [gx, gx2], 10, plane);
  assert.ok(par && par.kind === 'guide');
  assert.deepEqual(par.point, { x: 100, y: 0, z: 0 });
});

test('S362: wykrywanie prostokąta z 4 prowadnic — poziomy, ścienny, obrócony; brak prostokąta → null', () => {
  const r1 = guides.detectGuideRectangle(rectGuidesXZ());
  assert.ok(r1, 'prostokąt z 2 równoległych + 2 prostopadłych prowadnic');
  assert.equal(r1.corners.length, 4);
  assert.deepEqual(r1.center, { x: 300, y: 0, z: 150 });
  assert.equal(r1.area, 180000);
  assert.ok(Math.abs(r1.width - 600) < 0.2 && Math.abs(r1.height - 300) < 0.2, 'wymiary 600 × 300');
  assert.deepEqual(r1.normal, { x: 0, y: 1, z: 0 }, 'normalna poziomej płaszczyzny do góry');
  assert.equal(r1.plane.constant, 0);
  assert.equal(r1.guideIds.length, 4, 'cztery różne prowadnice');
  const cornerKeys = r1.corners.map((c) => [c.x, c.y, c.z].join(',')).sort();
  assert.deepEqual(cornerKeys, ['0,0,0', '0,0,300', '600,0,0', '600,0,300']);

  const wall = [
    guides.createGuide({ type: 'axis', origin: { x: 0, y: 0, z: 0 }, axis: 'x' }),
    guides.createGuide({ type: 'axis', origin: { x: 0, y: 400, z: 0 }, axis: 'x' }),
    guides.createGuide({ type: 'axis', origin: { x: 0, y: 0, z: 0 }, axis: 'y' }),
    guides.createGuide({ type: 'axis', origin: { x: 600, y: 0, z: 0 }, axis: 'y' })
  ];
  const r2 = guides.detectGuideRectangle(wall);
  assert.ok(r2, 'prostokąt na ścianie (płaszczyzna Z)');
  assert.equal(r2.area, 240000);
  assert.deepEqual(r2.normal, { x: 0, y: 0, z: 1 });
  assert.deepEqual(r2.center, { x: 300, y: 200, z: 0 });

  // obrócony prostokąt 400 × 200 w płaszczyźnie XZ (kierunki pod 45°)
  const d1 = guides.normalizeDir({ x: 1, y: 0, z: 1 }), d2 = guides.normalizeDir({ x: 1, y: 0, z: -1 });
  const p0 = { x: 0, y: 0, z: 0 };
  const p1 = guides.add(p0, guides.scale(d1, 400));
  const p3 = guides.add(p0, guides.scale(d2, 200));
  const p2 = guides.add(p1, guides.scale(d2, 200));
  const rot = [
    guides.createGuide({ a: p0, b: p1 }),
    guides.createGuide({ a: p3, b: p2 }),
    guides.createGuide({ a: p0, b: p3 }),
    guides.createGuide({ a: p1, b: p2 })
  ];
  const r3 = guides.detectGuideRectangle(rot);
  assert.ok(r3, 'obrócony prostokąt też jest wykrywany');
  assert.ok(Math.abs(r3.area - 80000) < 80, 'pole ~400 × 200');
  assert.ok(Math.abs(r3.width - 400) < 0.5 || Math.abs(r3.height - 400) < 0.5);

  // brak prostokąta: 2 równoległe + 2 ukośne równoległe (równoległobok, nie prostokąt)
  const skew = [
    guides.createGuide({ type: 'axis', origin: { x: 0, y: 0, z: 0 }, axis: 'x' }),
    guides.createGuide({ type: 'axis', origin: { x: 0, y: 0, z: 300 }, axis: 'x' }),
    guides.createGuide({ type: 'line', origin: { x: 0, y: 0, z: 0 }, dir: { x: 1, y: 0, z: 1 } }),
    guides.createGuide({ type: 'line', origin: { x: 0, y: 0, z: 300 }, dir: { x: 1, y: 0, z: 1 } })
  ];
  assert.equal(guides.detectGuideRectangle(skew), null, 'równoległobok to nie prostokąt');
  assert.equal(guides.detectGuideRectangle(rectGuidesXZ().slice(0, 3)), null, 'tylko 3 prowadnice');
  assert.equal(guides.detectGuideRectangle([]), null, 'brak prowadnic');
  assert.equal(guides.detectGuideRectangle([
    guides.createGuide({ type: 'axis', origin: { x: 0, y: 0, z: 0 }, axis: 'x' }),
    guides.createGuide({ type: 'axis', origin: { x: 0, y: 100, z: 0 }, axis: 'x' }),
    guides.createGuide({ type: 'axis', origin: { x: 0, y: 200, z: 0 }, axis: 'x' }),
    guides.createGuide({ type: 'axis', origin: { x: 0, y: 300, z: 0 }, axis: 'x' })
  ]), null, 'same równoległe — brak przecięć');

  // prowadnice w różnych płaszczyznach (krawędzie czworościanu) — brak prostokąta
  const A = { x: 0, y: 0, z: 0 }, B = { x: 600, y: 0, z: 0 }, C = { x: 0, y: 400, z: 0 }, D = { x: 0, y: 0, z: 300 };
  const tetra = [[A, B], [A, C], [A, D], [B, C], [B, D], [C, D]].map(([a, b]) => guides.createGuide({ a, b }));
  assert.equal(guides.detectGuideRectangle(tetra), null, 'prowadnice w różnych płaszczyznach → null');
});

test('S362: diagnoza braku prostokąta + geometria płyty z prostokąta prowadnic', () => {
  assert.deepEqual(guides.guideRectangleStatus([]), { ok: false, reason: 'noGuides', count: 0 });
  const one = [guides.createGuide({ type: 'axis', origin: { x: 0, y: 0, z: 0 }, axis: 'x' })];
  assert.equal(guides.guideRectangleStatus(one).reason, 'needFour');
  const three = rectGuidesXZ().slice(0, 3);
  assert.equal(guides.guideRectangleStatus(three).reason, 'needFour');
  assert.equal(guides.guideRectangleStatus(three).count, 3);
  const fourPar = [
    guides.createGuide({ type: 'axis', origin: { x: 0, y: 0, z: 0 }, axis: 'x' }),
    guides.createGuide({ type: 'axis', origin: { x: 0, y: 0, z: 100 }, axis: 'x' }),
    guides.createGuide({ type: 'axis', origin: { x: 0, y: 0, z: 200 }, axis: 'x' }),
    guides.createGuide({ type: 'axis', origin: { x: 0, y: 0, z: 300 }, axis: 'x' })
  ];
  assert.equal(guides.guideRectangleStatus(fourPar).reason, 'noIntersections');
  const rect = guides.detectGuideRectangle(rectGuidesXZ());
  const ok = guides.guideRectangleStatus(rectGuidesXZ());
  assert.equal(ok.ok, true);
  assert.ok(ok.rect && ok.rect.area === rect.area);

  const spec = guides.guideRectPanelSpec(rect, 18);
  assert.equal(spec.width, 600);
  assert.equal(spec.height, 300);
  assert.equal(spec.thickness, 18);
  assert.deepEqual(spec.position, { x: 300, y: 9, z: 150 }, 'środek bryły = prostokąt + normalna * grubość/2');
  assert.deepEqual(spec.normal, { x: 0, y: 1, z: 0 });
  assert.equal(guides.guideRectPanelSpec(rect, 0).thickness, 18, 'domyślna grubość 18 mm');
  assert.equal(guides.guideRectPanelSpec(null, 18), null);
});

test('S362: interaction.createPanelFromGuides — dryRun, komunikaty braku, tworzenie płyty w źródłach', async () => {
  if (typeof globalThis.window.addEventListener !== 'function') globalThis.window.addEventListener = () => {};
  const inter = await import('../../public/js/interaction.js');
  resetStore(store); resetStorage(); i18n.setLang('pl');
  store.state.guides = rectGuidesXZ();
  const dry = inter.createPanelFromGuides({ dryRun: true, thickness: 25 });
  assert.equal(dry.ok, true);
  assert.equal(dry.width, 600);
  assert.equal(dry.height, 300);
  assert.equal(dry.thickness, 25);
  assert.equal(dry.rect.area, 180000);

  store.state.guides = [];
  const none = inter.createPanelFromGuides();
  assert.equal(none.ok, false);
  assert.equal(none.reason, 'noGuides');
  store.state.guides = rectGuidesXZ().slice(0, 3);
  const few = inter.createPanelFromGuides();
  assert.equal(few.ok, false);
  assert.equal(few.reason, 'needFour');
  assert.equal(few.count, 3);

  // realne tworzenie: pushUndo, newPanel, transform z orientacji prostokąta, poinformowanie sceny
  assert.match(INTERACTION, /export function createPanelFromGuides\(opts\)/);
  assert.match(INTERACTION, /const status = guideRectangleStatus\(list\);/);
  assert.match(INTERACTION, /store\.pushUndo\(i18nText\('guide\.panelUndo'\)\)/);
  assert.match(INTERACTION, /store\.newPanel\(panelOver\)/);
  assert.match(INTERACTION, /el\.transform = \{ x: store\.round\(pos\.x, 1\)[^\n]*rx: eul\.x/);
  assert.match(INTERACTION, /store\.state\.elements\.push\(el\);/);
  assert.match(INTERACTION, /saveLastThickness\(t\)/);
  assert.match(INTERACTION, /guideRectPanelSpec\(rect, t\)/);
});

test('S362: źródła — snap prowadnic w Ołówku (oba tryby), Metrze i Prowadnicy + czytelny marker/etykieta', () => {
  assert.ok(GUIDES.includes('export const GUIDE_PLANE_TOL'));
  assert.ok(GUIDES.includes('export function snapGuidesOnPlane'));
  assert.ok(GUIDES.includes('export function detectGuideRectangle'));
  assert.ok(GUIDES.includes('export function guideRectangleStatus'));
  assert.ok(GUIDES.includes('export function guideRectPanelSpec'));
  assert.ok(GUIDES.includes('projectGuideOnPlane') && GUIDES.includes('kind: \'intersection\''), 'rzutowanie na płaszczyznę i rodzaj przecięcia');

  const imp = INTERACTION.split('\n').find((l) => l.includes("from './guides.js'")) || '';
  assert.ok(imp.includes('snapGuidesOnPlane') && imp.includes('guideRectangleStatus') && imp.includes('guideRectPanelSpec'), 'interaction importuje nowe funkcje');
  assert.ok(INTERACTION.includes('function collectSnapPoints') && INTERACTION.includes('guideIntersections(guidesOf(store.state)).forEach'), 'kandydaci z przecięć prowadnic w collectSnapPoints (Ołówek i Metr)');
  assert.ok(INTERACTION.includes('function resolvePlaneSnap') && INTERACTION.includes('snapGuidesOnPlane(toPlainV(point), list, maxDist'), 'wspólny snap z rzutowaniem na płaszczyznę');
  const uses = (INTERACTION.match(/resolvePlaneSnap\(/g) || []).length;
  assert.ok(uses >= 6, 'resolvePlaneSnap użyty w starcie/ruchu prostokąta, wielokąta, kliknięciu punktu i Prowadnicy (jest ' + uses + ')');
  assert.match(INTERACTION, /const resP = resolvePlaneSnap\(hp, pencil\.plane, pencil\.normal, pencil\.cands, wppP \* 12\);/, 'Wielokąt — podgląd');
  assert.match(INTERACTION, /const res = resolvePlaneSnap\(p, pencil\.plane, pencil\.normal, pencil\.cands, wpp \* 12\);/, 'Prostokąt — podgląd');
  assert.match(INTERACTION, /const res = resolvePlaneSnap\(raw, p\.plane, p\.normal, p\.cands, wpp \* 12\);/, 'Wielokąt — kliknięcie wierzchołka');
  assert.match(INTERACTION, /const snapStart = resolvePlaneSnap\(h\.point, plane, normal, cands, wpp \* 12\);/, 'start rysunku (Prostokąt i Wielokąt)');
  assert.match(INTERACTION, /pencil\.snapKind = cutTarget \? null : snapStart\.kind/, 'rodzaj snapu zapisany w sesji Wielokąta');
  assert.match(INTERACTION, /pencil\.snapKind = snapStart\.kind/, 'rodzaj snapu zapisany w sesji Prostokąta');
  assert.ok(INTERACTION.includes('snapPointOnGuides(toPlainV(pt), list, maxDist)'), 'Metr łapie punkt na prowadnicy');
  assert.ok(INTERACTION.includes('guideIntersections(list)'), 'Metr łapie przecięcia prowadnic');
  assert.ok(INTERACTION.includes('snapKindSuffix(pencil.snapKind') && INTERACTION.includes("'snap.kind.intersection'"), 'etykieta rodzaju snapu w HUD Ołówka');
  assert.ok(INTERACTION.includes('pencilMarkRing') && INTERACTION.includes('pencilMarkCross'), 'marker: obwódka (prowadnica) i krzyżyk (przecięcie)');
  assert.ok(INTERACTION.includes('0xff3df0') && INTERACTION.includes('0x39c2ff') && INTERACTION.includes('0x00e5ff'), 'kolory rodzajów snapu');
  assert.ok(INTERACTION.includes('function updatePencilSnapMarker'), 'wspólny marker dla Prostokąta i Wielokąta');
  assert.ok(INTERACTION.includes('pencilHud.style.borderColor'), 'ramka HUD w kolorze rodzaju snapu');
  assert.match(INTERACTION, /function updateGuideHover[\s\S]{0,900}SNAP_KIND_COLORS\[res\.snapKind\]/, 'Prowadnica: kolor podświetlenia wg rodzaju snapu');
});

test('S362: UI — opcja „Płyta z 4 linii" USUNIETA z menu Widok (S451), logika createPanelFromGuides zostaje w module; i18n PL/EN i parytet', () => {
  assert.equal(HTML.includes('id="btn-guides-panel"'), false, 'S451: przycisku nie ma juz w menu Widok');
  assert.equal(HTML.includes('Płyta z 4 linii'), false, 'S451: etykiety nie ma w HTML');
  assert.equal(/btn-guides-panel/.test(APP), false, 'S451: brak obslugi przycisku w app');
  assert.ok(SW.includes('./js/guides.js'), 'service worker cache zawiera guides.js');

  const keys = ['snap.kind.corner', 'snap.kind.guide', 'snap.kind.intersection', 'guide.panelBtn', 'guide.panelBtn.desc',
    'guide.panelUndo', 'guide.panelName', 'guide.panelOk', 'guide.panelErr.noGuides', 'guide.panelErr.needFour',
    'guide.panelErr.noIntersections', 'guide.panelErr.noRectangle'];
  for (const k of keys) {
    const pl = i18n.tIn(k, 'pl'), en = i18n.tIn(k, 'en');
    assert.ok(pl && en && pl !== k && en !== k, 'i18n PL/EN: ' + k);
    assert.notEqual(pl, en, 'różne tłumaczenia PL/EN: ' + k);
  }
  i18n.setLang('pl');
  assert.equal(i18n.t('snap.kind.intersection'), 'przecięcie linii');
  assert.equal(i18n.t('snap.kind.guide'), 'linia pomocnicza');
  assert.equal(i18n.t('snap.kind.corner'), 'narożnik');
  assert.equal(i18n.t('guide.panelBtn'), 'Płyta z 4 linii');
  i18n.setLang('en');
  assert.equal(i18n.t('guide.panelBtn'), 'Panel from 4 lines');
  assert.equal(i18n.t('snap.kind.intersection'), 'guide-line intersection');
  i18n.setLang('pl');
  assert.equal(i18n.checkI18nParity().ok, true, 'parytet PL/EN zachowany');
});

test('S362: limity rozmiaru plików', () => {
  const appLines = APP.split('\n').length;
  const sceneLines = read('public/js/scene.js').split('\n').length;
  assert.ok(appLines < 5400, 'app.js < 5400 (jest ' + appLines + ')');
  assert.ok(sceneLines < 5450, 'scene.js < 5450 (jest ' + sceneLines + ')');
});
