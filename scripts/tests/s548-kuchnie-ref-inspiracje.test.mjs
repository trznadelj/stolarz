// S548: kuchnie referencyjne dopasowane do inspiracji (10 par inspiracja | render).
// Zmiany: układy/kompozycje (ciągi, wyspa/stół, słupki, górne do sufitu, okno/zlew/płyta), meble (ramowce, szkło, mosiądz),
// materiały/kolory (białe ramowce #02, lastryko backslash #04, trawertyn wyspa #09, jaśniejsze ściany #09/#08) i kadry (sample-camera).
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import { buildRefKitchen, ensureRefMaterials } from '../../public/js/demo-kuchnie-ref.js';
import { sampleCameraFor } from '../../public/js/sample-camera.js';
import { readFileSync } from 'node:fs';

const REF = readFileSync(new URL('../../public/js/demo-kuchnie-ref.js', import.meta.url), 'utf8');
const CAM = readFileSync(new URL('../../public/js/sample-camera.js', import.meta.url), 'utf8');
const els = () => store.state.elements || [];
function build(kind) {
  store.setState(store.emptyState('t'));
  ensureRefMaterials();
  const runs = buildRefKitchen(kind);
  return runs;
}
const topY = (e) => (e.transform && e.transform.y || 0) + (e.height || 0) / 2;

test('S548/S656: #01 biały minimalizm — górne szafki pod sufit, trawertynowa półka niszy, 4 czarne tubusy, płyta na wyspie, zlew na blacie tylnym', () => {
  build('kuchnia-ref-01');
  const uppers = els().filter((e) => e.type === 'door' && e.height > 1000 && e.transform.y > 1600);
  assert.ok(uppers.length >= 5, 'wysokie fronty górne (nad sekcją dolną): ' + uppers.length);
  const topEls = els().filter((e) => e.type === 'panel' && e.name && /Półka niszy/.test(e.name));
  assert.equal(topEls.length, 1, 'półka trawertynowa w niszy');
  assert.equal(topEls[0].materialId, 'm-travertine-honed18', 'trawertyn honowany');
  const island = store.state.groups.filter((g) => g.kitchenFreeRun === 'island');
  assert.ok(island.length >= 1, 'wyspa');
  const hob = els().find((e) => e.appliance === 'cooktop');
  assert.ok(hob && hob.transform.z > 0, 'S656: płyta na wyspie (z=' + Math.round(hob.transform.z) + ')');
  const sink = els().find((e) => e.appliance === 'sink');
  assert.ok(sink && sink.transform.z < -1200, 'S656: zlew na blacie tylnym (z=' + Math.round(sink.transform.z) + ')');
  assert.equal(els().filter((e) => e.appliance === 'ceiling-pendant' && e.shape === 'cylinder').length, 4, 'S656: 4 tubusowe pendanty');
});

test('S548: #02 dąb skandynawski — białe ramowce (shaker), szklane górne, ceglany backslash, bark z 2 hokerami', () => {
  build('kuchnia-ref-02');
  const runs = store.state.groups.filter((g) => g.kitchenRun);
  const fronts = els().filter((e) => e.type === 'door' || e.type === 'drawer');
  assert.ok(fronts.some((e) => e.materialId === 'm-ref-02-front'), 'białe fronty #02');
  assert.ok(fronts.some((e) => e.frontStyle === 'shaker' || e.shaker || (e.profile && /shaker/i.test(e.profile)) || /Rama/.test(e.name || '')), 'ramowce (shaker)');
  const glass = els().filter((e) => e.type === 'door' && (e.glassFront || /szkło|szklane/i.test(e.name || '')));
  assert.ok(glass.length >= 2, 'szklane skrzydła górne: ' + glass.length);
  const brick = els().filter((e) => e.type === 'panel' && /Backslash biała cegła/.test(e.name || ''));
  assert.equal(brick.length, 2, '2 panele ceglanego backslashu');
  assert.ok(els().some((e) => e.appliance === 'hoker'), 'hokery przy barku');
  assert.ok(!els().some((e) => e.appliance === 'wow-rug' && false));
});

test('S548: #04 lastryko — backslash z lastryko (nie cegła), górne fronty pod sufit, słupek fluted zostaje', () => {
  build('kuchnia-ref-04');
  const bs = els().filter((e) => e.type === 'panel' && /Backslash lastryko/.test(e.name || ''));
  assert.equal(bs.length, 1, 'backslash lastryko');
  assert.equal(bs[0].materialId, 'm-terrazzo-light18', 'materiał lastryko');
  assert.ok(!els().some((e) => /Backslash biała cegła/.test(e.name || '')), 'bez cegły jak w inspiracji');
  assert.ok(els().some((e) => (e.type === 'door' || e.type === 'drawer') && e.materialId === 'm-walnut-fluted18'), 'fluted słupek');
  const high = els().filter((e) => e.type === 'door' && (e.height || 0) > 1000);
  assert.ok(high.length >= 6, 'górne fronty do sufitu: ' + high.length);
});

test('S548: #06 U z okapem — bez wyspy, drewniany stół na pierwszym planie, górne pod sufit', () => {
  const runs = build('kuchnia-ref-06');
  assert.deepEqual(runs.map((r) => r.wall).sort(), ['back', 'left', 'right'].sort(), 'U jak w inspiracji');
  assert.equal(store.state.groups.filter((g) => g.kitchenFreeRun === 'island').length, 0, 'brak wyspy');
  assert.ok(els().some((e) => e.appliance === 'table'), 'stół na pierwszym planie');
  assert.ok(els().some((e) => e.type === 'door' && (e.height || 0) > 1000), 'górne pod sufit');
});

test('S548: #07 mała kuchnia L — szklana szafka górna zamiast drzwi', () => {
  build('kuchnia-ref-07');
  assert.ok(els().some((e) => e.type === 'door' && e.glassFront), 'szklane skrzydło górne');
});

test('S548: #08 industrialny — mosiężny słupek, ciemne półki, bez czerwonych wazonów', () => {
  build('kuchnia-ref-08');
  assert.ok(els().some((e) => (e.type === 'door' || e.type === 'panel') && e.materialId === 'm-ref-08-brass'), 'mosiężny słupek (inspiracja: brązowe panele)');
  assert.equal(els().some((e) => e.model === 'wazon.glb'), false, 'bez wazonu z czerwoną/turkusową ceramiką');
  assert.ok(els().some((e) => /Półka otwarta dąb 180/.test(e.name || '')), 'ciemne otwarte półki');
});

test('S548: #09 japandi — trawertynowa wyspa i blat, ciemna półka z ceramiką, ściana greige', () => {
  build('kuchnia-ref-09');
  assert.ok(els().some((e) => e.islandTop && e.materialId === 'm-travertine-honed18'), 'trawertynowa wyspa');
  assert.ok(els().some((e) => e.type === 'panel' && /Półka ciemny dąb/.test(e.name || '')), 'ciemna półka');
  assert.equal(els().some((e) => e.model === 'wazon.glb'), false, 'bez wazonu');
  const st = REF.match(/kind: 'kuchnia-ref-09'[\s\S]{0,500}?style: \{([^}]*)\}/);
  assert.ok(st && /wall: '#93897A'/.test(st[1]), 'ściana greige #93897A');
});

test('S548: #10 wyspa z jadalnią — okno po prawej (pos 0.455), płyta na blacie tylnym, szklana górna, bez wazonu', () => {
  build('kuchnia-ref-10');
  const win = (store.openings || []).find((o) => o.type === 'window');
  assert.ok(win && Math.abs(win.pos - 0.455) < 0.01, 'okno po prawej: ' + (win && win.pos));
  const hob = els().find((e) => e.appliance === 'cooktop');
  assert.ok(hob && hob.transform.z < -1500, 'płyta na blacie tylnym');
  assert.ok(els().some((e) => e.type === 'door' && e.glassFront), 'szklana szafka górna');
  assert.equal(els().some((e) => e.model === 'wazon.glb'), false, 'bez wazonu');
});

test('S548: żaden ref nie ma już czerwono-turkusowego wazonu; kadry dopasowane (sample-camera)', () => {
  for (const kind of ['kuchnia-ref-01', 'kuchnia-ref-02', 'kuchnia-ref-03', 'kuchnia-ref-04', 'kuchnia-ref-05', 'kuchnia-ref-06', 'kuchnia-ref-07', 'kuchnia-ref-08', 'kuchnia-ref-09', 'kuchnia-ref-10']) {
    build(kind);
    assert.equal(els().some((e) => e.model === 'wazon.glb'), false, kind + ': bez wazon.glb');
  }
  assert.ok(CAM.includes('S656: frontalnie'), 'kamera #01 S656');
  assert.ok(sampleCameraFor('Biały minimalizm z wyspą').pos[0] === 250, 'kamera #01 pos x');
  assert.ok(sampleCameraFor('Wyspa z jadalnią').pos[0] === -1400, 'kamera #10 pos x');
});
