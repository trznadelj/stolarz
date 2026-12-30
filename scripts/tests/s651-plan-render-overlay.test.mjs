// S651: tryb Rzut — przełącznik Schemat / Renderowany (podkład top z tej samej sceny 3D),
// bramka dirty (render tylko przy zmianie sceny/rozmiaru; zero renderów w bezczynności i przy zoomie 2D),
// schemat 2D z plan-render bez zmian (na wierzchu z przezroczystością).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import * as top from '../../public/js/plan-top-render.js';
import * as render from '../../public/js/plan-render.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const HTML = read('public/index.html');
const PLAN = read('public/js/plan.js');
const PLAN_UI = read('public/js/plan-ui.js');
const PLAN_RENDER = read('public/js/plan-render.js');
const TOP3D = read('public/js/plan-top-3d.js');
const SCENE = read('public/js/scene.js');
const DYN = read('public/js/scene-dynamic.js');

test('S651: i18n PL/EN — etykiety przełącznika i suwaka', () => {
  for (const k of ['plan.viewSchema', 'plan.viewRender', 'plan.viewMix', 'plan.viewAria', 'plan.viewRenderHint']) {
    const pl = i18n.tIn(k, 'pl'), en = i18n.tIn(k, 'en');
    assert.ok(pl && pl !== k, 'PL: ' + k);
    assert.ok(en && en !== k, 'EN: ' + k);
  }
  assert.equal(i18n.tIn('plan.viewSchema', 'pl'), 'Schemat');
  assert.equal(i18n.tIn('plan.viewRender', 'pl'), 'Renderowany');
  assert.equal(i18n.tIn('plan.viewSchema', 'en'), 'Schema');
  assert.equal(i18n.tIn('plan.viewRender', 'en'), 'Rendered');
});

test('S651: HTML/UI — przełącznik w menu „Widok rzutu" + podpięcie w plan-ui', () => {
  assert.ok(HTML.includes('id="plan-render-schema"') && HTML.includes('data-plan-view="schema"'), 'przycisk Schemat');
  assert.ok(HTML.includes('id="plan-render-top"') && HTML.includes('data-plan-view="render"'), 'przycisk Renderowany');
  assert.ok(HTML.includes('id="plan-render-mix"') && HTML.includes('type="range"'), 'suwak zmieszania ze schematem');
  assert.ok(HTML.includes('data-i18n="plan.viewSchema"') && HTML.includes('data-i18n="plan.viewRender"'), 'etykiety i18n');
  const menu = HTML.slice(HTML.indexOf('id="plan-opts-menu"'));
  assert.ok(menu.indexOf('plan-render-schema') > 0 && menu.indexOf('plan-render-top') > 0 && menu.indexOf('plan-render-top') < menu.indexOf('id="btn-plan-elev"'), 'przełącznik w menu Widok rzutu');
  assert.ok(PLAN_UI.includes("import * as planTop from './plan-top-render.js'"), 'plan-ui importuje moduł podkładu');
  assert.ok(PLAN_UI.includes("import './plan-top-3d.js'"), 'plan-ui rejestruje renderer 3D');
  assert.ok(PLAN_UI.includes('planTop.setPlanRenderMode(m)'), 'przełączanie trybu');
  assert.ok(PLAN_UI.includes("applyPlanViewMode('schema')") && PLAN_UI.includes("applyPlanViewMode('render')"), 'kliknięcia obu trybów');
  assert.ok(PLAN_UI.includes('planTop.setPlanRenderMix('), 'suwak krycia schematu');
  assert.ok(PLAN_UI.includes('planTop.invalidatePlanTopOverlay()'), 'zmiany pokoju unieważniają podkład');
  assert.ok(PLAN_UI.includes('syncPlanRenderUI'), 'synchronizacja UI przełącznika');
});

test('S651: bramka dirty — render tylko przy zmianie sceny, zero w bezczynności i przy zoomie 2D', () => {
  top.setPlanRenderMode('schema');
  top.setTopOverlayRenderer(null);
  top.resetPlanOverlayCache();
  const img = { width: 1024, height: 1024, fake: true };
  let calls = 0, rev = 7;
  const drawn = [];
  const ctx = {
    globalAlpha: 1, imageSmoothingEnabled: false,
    save() {}, restore() {}, setTransform() {},
    drawImage(i, x, y, w, h) { drawn.push([i, x, y, w, h]); }
  };
  const canvas = { width: 800, height: 600 };
  const view = { px: (x) => 100 + x * 0.1, pz: (z) => 50 + z * 0.1 };
  assert.equal(top.drawPlanTopOverlay(ctx, canvas, view), 1, 'tryb Schemat: bez podkładu, schemat pełny');
  assert.equal(calls, 0, 'schemat nie woła renderera 3D');
  assert.equal(drawn.length, 0);
  top.setPlanRenderMode('render');
  top.setPlanRenderMix(0.5);
  top.setTopOverlayRenderer((o) => { calls++; assert.ok(o.rtWidth <= 1024 && o.rtHeight <= 1024, 'mniejszy RT'); assert.ok(o.bounds && o.bounds.w > 0 && o.bounds.d > 0); return img; }, () => rev);
  assert.equal(top.drawPlanTopOverlay(ctx, canvas, view), 0.5, 'krycie schematu z suwaka');
  assert.equal(calls, 1, 'pierwszy render na dirty');
  assert.equal(top.drawPlanTopOverlay(ctx, canvas, view), 0.5);
  assert.equal(top.drawPlanTopOverlay(ctx, canvas, view), 0.5);
  assert.equal(calls, 1, 'bez zmian sceny — zero renderów (cache)');
  assert.equal(drawn.length, 3, 'podkład rysowany z cache za każdym rysowaniem rzutu');
  top.invalidatePlanTopOverlay();
  assert.equal(top.drawPlanTopOverlay(ctx, canvas, view), 0.5);
  assert.equal(calls, 2, 'jawne invalidate wymusza render');
  rev++;
  assert.equal(top.drawPlanTopOverlay(ctx, canvas, view), 0.5);
  assert.equal(calls, 3, 'rewizja sceny (zmiana w 3D) odświeża podkład');
  const zoomView = { px: (x) => 200 + x * 0.2, pz: (z) => 40 + z * 0.2 };
  assert.equal(top.drawPlanTopOverlay(ctx, canvas, zoomView), 0.5);
  assert.equal(calls, 3, 'zoom/pan 2D nie renderuje 3D ponownie (bitmapa skalowana)');
  const last = drawn[drawn.length - 1];
  assert.equal(last[0], img);
  assert.ok(last[3] > 0 && last[4] > 0, 'podkład rysowany w granicach rzutu');
  const st = top.planOverlayStats();
  assert.equal(st.renders, 3);
  assert.ok(st.cacheHits >= 3, 'trafienia cache');
  top.setPlanRenderMode('schema');
  assert.equal(top.drawPlanTopOverlay(ctx, canvas, view), 1, 'powrót do schematu bez podkładu');
});

test('S651: granice podkładu i rozmiar RT (<= 1024, proporcje jak rzut)', () => {
  top.resetPlanOverlayCache();
  const b = top.planOverlayBounds();
  assert.equal(b.w, 3000 + 2 * top.PLAN_TOP_MARGIN, 'szerokość pokoju + margines');
  assert.equal(b.d, 4000 + 2 * top.PLAN_TOP_MARGIN, 'głębokość pokoju + margines');
  assert.equal(b.cx, 0); assert.equal(b.cz, 0);
  const sz = top.planOverlayTargetSize(b.w, b.d);
  assert.equal(Math.max(sz.width, sz.height), 1024, 'dłuższy bok RT = 1024');
  assert.ok(Math.abs(sz.width / sz.height - b.w / b.d) < 0.01, 'proporcje RT zgodne z rzutem');
  const wide = top.planOverlayTargetSize(6000, 5000);
  assert.equal(wide.width, 1024); assert.ok(wide.height < 1024);
  assert.ok(top.setPlanRenderMix(2) === 1 && top.setPlanRenderMix(-1) === 0, 'krycie ograniczone do 0..1');
  top.setPlanRenderMix(0.55);
});

test('S651: renderer top — ortograficzna kamera z góry, mniejszy RT, przezroczyste tło, dirty w scene', () => {
  assert.ok(TOP3D.includes("import * as THREE from 'three'"), 'three w module 3D');
  assert.ok(TOP3D.includes("import { topOverlayRefs, getSceneRevision } from './scene.js'"), 'referencje sceny');
  assert.ok(TOP3D.includes('new THREE.OrthographicCamera(-b.halfW, b.halfW, b.halfD, -b.halfD'), 'kamera ortograficzna top');
  assert.ok(TOP3D.includes('cam.up.set(0, 0, -1)'), '+Z w dół jak w rzucie 2D');
  assert.ok(TOP3D.includes('new THREE.WebGLRenderTarget(w, h'), 'render target');
  assert.ok(TOP3D.includes('renderer.setRenderTarget(target)'), 'render do RT');
  assert.ok(TOP3D.includes('renderer.readRenderTargetPixels(target'), 'odczyt pikseli RT');
  assert.ok(TOP3D.includes('renderer.setClearColor(0x000000, 0)'), 'przezroczyste tło podkładu');
  assert.ok(TOP3D.includes('hide(refs.gridHelper)') && TOP3D.includes('hide(refs.dimensionGroup)'), 'pomocniki ukryte na czas podkładu');
  assert.ok(TOP3D.includes('refs.updateRoomVisibility'), 'sufit schowany w widoku z góry');
  assert.ok(TOP3D.includes('setTopOverlayRenderer(renderTopOverlay'), 'rejestracja renderera');
  assert.ok(SCENE.includes('export function topOverlayRefs()'), 'scene.js eksportuje referencje dla podkładu');
  assert.ok(SCENE.includes('export function getSceneRevision() { return dynTracker.revision; }'), 'scene.js eksportuje rewizję');
  assert.ok(DYN.includes('get revision() { return rev; }'), 'tracker S647 ma licznik rewizji');
  assert.ok(DYN.includes('markDirty() { dirty = true; rev++; }'), 'markDirty podbija rewizję');
  assert.ok(DYN.includes('dirty = true; rev++; return ids.size;'), 'rebuild podbija rewizję');
  assert.ok(SCENE.split('\n').length <= 5085, 'scene.js <= 5085 linii (jest ' + SCENE.split('\n').length + ')');
});

test('S651: schemat 2D bez zmian — drawPlan rysuje podkład pod schematem, plan-render ma paletę overlay', () => {
  assert.ok(PLAN.includes("import * as topRender from './plan-top-render.js'"));
  assert.ok(PLAN.includes('const topOverlay = topRender.isPlanRenderMode();'));
  assert.ok(PLAN.includes('const schemaAlpha = topOverlay ? topRender.drawPlanTopOverlay(ctx, canvas, v) : 1;'));
  assert.ok(PLAN.includes('title: !topOverlay, overlay: topOverlay'), 'opcje prymitywów');
  assert.ok(PLAN.includes('ctx.globalAlpha = Math.max(0, schemaAlpha);'), 'schemat na wierzchu z przezroczystością');
  assert.ok(PLAN.includes('render.drawPlanPrimitives(ctx, prims, v.s, v.px(0), v.pz(0));'), 'schemat 2D nadal rysowany');
  assert.ok(PLAN_RENDER.includes("export const PLAN_OVERLAY = Object.assign({}, PLAN, { floor: 'none' });"));
  assert.ok(PLAN_RENDER.includes("const pal = opts.overlay ? PLAN_OVERLAY : (opts.print ? PLAN_PRINT : PLAN);"));
  assert.ok(PLAN_RENDER.includes("const bg = opts.overlay ? null : opts.bg;"));
  assert.ok(PLAN_RENDER.includes("if (!opts.overlay) rect(-w / 2, -d / 2, w, d, { fill: pal.floor, stroke: 'none' });"));
  const m = render.computePlanModel();
  const def = render.buildPlanPrimitives({ model: m, dims: false, grid: false });
  const ov = render.buildPlanPrimitives({ model: m, dims: false, grid: false, overlay: true });
  assert.ok(def.some((p) => p.t === 'rect' && p.fill === render.PLAN.floor), 'schemat: podłoga wypełniona jak dotąd');
  assert.ok(!ov.some((p) => p.t === 'rect' && p.fill === render.PLAN.floor), 'podkład: bez wypełnienia podłogi (render widoczny)');
  assert.ok(ov.some((p) => p.t === 'rect' && p.fill === render.PLAN.wall), 'podkład: ściany nadal rysowane');
  assert.ok(ov.some((p) => p.t === 'rect' && p.stroke === render.PLAN.wallLine), 'podkład: obrys ścian nadal rysowany');
});
