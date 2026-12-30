// S665: regresje po S647 (bramka renderu na żądanie) — kot/dynamiczne w Prezentacji, tryb chodzenia (walk),
// TV (ticker), drzwi/szuflady/rolety/lift. Ruch → klatki; bez ruchu → 0 klatek.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { createSceneDynamics, isActiveDynamic, isDynamicElement } from '../../public/js/scene-dynamic.js';
import { createCatState, stepCatWalk } from '../../public/js/cat-walk.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const SCENE = read('public/js/scene.js');
const APP = read('public/app.js');
const TV = read('public/js/tv-news.js');
const DYN = read('public/js/scene-dynamic.js');

const cam = { updateMatrixWorld() {}, matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] } };
const ren = { domElement: { width: 1280, height: 800 }, getPixelRatio() { return 1; } };

test('S665: kot ruch → render każdej klatki; kot bez ruchu (pauza) → 0 klatek', () => {
  const cat = { id: 'cat1', type: 'appliance', appliance: 'wow-cat', catWalk: true };
  assert.equal(isDynamicElement(cat), true);
  assert.equal(isActiveDynamic(cat, true), true, 'kot w Prezentacji aktywny');
  assert.equal(isActiveDynamic(cat, false), false, 'poza Prezentacją nieaktywny');
  const dyn = createSceneDynamics();
  const active = ['cat1'];
  assert.equal(dyn.shouldRender(cam, ren, { active }), true, 'pierwsza klatka');
  assert.equal(dyn.shouldRender(cam, ren, { active }), false, 'kot nieruchomy: 0 klatek bez ruchu kamery');
  assert.equal(dyn.shouldRender(cam, ren, { active, moving: false }), false, 'brak ruchu = brak klatek');
  assert.equal(dyn.shouldRender(cam, ren, { active, moving: true }), true, 'kot w ruchu → render');
  assert.equal(dyn.shouldRender(cam, ren, { active, moving: true }), true, 'kolejna klatka ruchu kota → render');
  assert.equal(dyn.shouldRender(cam, ren, { active, moving: false }), false, 'kot zatrzymany → znowu 0 klatek');
  // źródła: updateAnimations ustawia moving dla chodzącego kota / reakcji / bąbelka
  assert.ok(SCENE.includes('if (st.moving || st.react || st.msgTime > 0) moving = true; // S665: chodzący kot unieważnia klatkę'), 'kot ustawia moving w updateAnimations');
  // stan kota: na trasie moving=true; bez trasy (idle/pauza) moving=false
  const st = createCatState({ x: 0, z: 0 });
  const path = { pts: [{ x: 0, z: 0 }, { x: 800, z: 0 }, { x: 800, z: 600 }], loop: true };
  stepCatWalk(st, 0.05, path, { bobAmp: 0, rand: () => 0.5 });
  assert.equal(st.moving, true, 'kot na trasie: moving');
  const st2 = createCatState({ x: 0, z: 0 });
  stepCatWalk(st2, 0.05, null, { bobAmp: 0, rand: () => 0.5 });
  assert.equal(st2.moving, false, 'kot bez trasy: bez ruchu');
});

test('S665: chodzenie (walk) renderuje każdą klatkę gdy walker aktywny', () => {
  assert.ok(SCENE.includes('if (walker) { dynTracker.shouldRender(camera, renderer, { active: act, moving: true, force: true }); return true; }'), 'shouldRenderFrame: walker wymusza klatki');
  assert.ok(SCENE.includes('// S665: chodzenie renderuje każdą klatkę'), 'oznaczenie S665');
  assert.ok(SCENE.includes('dynTracker.shouldRender(camera, renderer, { active: act, moving: !!moving, force: raytrace.isActive() })'), 'bramka S647 nadal dla trybu orbity (kot w S647)');
  assert.ok(SCENE.includes('if (walker) updateWalk(); // S250: najpierw krok chodzenia'), 'renderFrame nadal krokuje walkera');
  assert.ok(APP.includes('if (!(scene.isWalking && scene.isWalking())) scene.controls.update();'), 'app loop nie rusza orbitą w chodzeniu');
  assert.ok(APP.includes('if (!scene.shouldRenderFrame || scene.shouldRenderFrame(movingAnim)) scene.renderFrame();'), 'app loop przez bramkę (bez zmian)');
  // symulacja bramki: tryb chodzenia = always true (nawet bez ruchu kota)
  const dyn = createSceneDynamics();
  dyn.shouldRender(cam, ren, { active: [] });
  assert.equal(dyn.shouldRender(cam, ren, { active: [] }), false, 'orbit bez zmian: 0 klatek');
  for (let i = 0; i < 3; i++) assert.equal(dyn.shouldRender(cam, ren, { active: [], moving: true, force: true }), true, 'chodzenie: klatka ' + (i + 1));
});

test('S665: TV/drzwi/szuflady/rolety/lift — ruch unieważnia klatkę (bez ruchu kamery)', () => {
  // TV: ticker/clock odmalowuje kanwę i unieważnia klatkę; updateAnimations trzyma moving gdy TV aktywny
  assert.ok(TV.includes('return true; // S665: odmalowano kanwę TV'), 'animateTvNewsScreens zwraca true po odmalowaniu');
  assert.ok(TV.includes('if (now - tvNewsLastPaint < 120) return false;'), 'throttle 120 ms zwraca false');
  assert.ok(SCENE.includes('const tvPainted = animateTvNewsScreens(); // S317') && SCENE.includes('if (tvPainted) dynTracker.markDirty(); // S665'), 'scene: odmalowanie TV → dirty');
  assert.ok(SCENE.includes('if (!moving && store.state.elements && store.state.elements.some((el) => el && el.tvNews)) moving = true; // S665'), 'TV aktywne = klatki w updateAnimations');
  assert.equal(isActiveDynamic({ type: 'appliance', tvNews: true }, false), true, 'TV dynamiczne');
  // drzwi/szuflady: animacja otwierania ustawia moving (postęp _open)
  assert.ok(SCENE.includes('if (Math.abs(target - el._open) > 0.01) moving = true;'), 'drzwi/szuflady: moving w animacji');
  assert.ok(SCENE.includes('if (op > 0.01 && op < 0.99) moving = true;'), 'mechanizmy narożne: moving');
  // rolety/żaluzje/zasłony: moving przy zmianie pozycji
  assert.ok(SCENE.includes("if (Math.abs(target - el._open) > 0.002) { el._open += (target - el._open) * 0.18; moving = true; }"), 'rolety/żaluzje: moving');
  assert.ok(SCENE.includes("if (Math.abs(target - el._curtain) > 0.002) { el._curtain += (target - el._curtain) * 0.16; moving = true; }"), 'zasłony: moving');
  // lift (stelaż podnoszony) + siłowniki
  assert.ok(SCENE.includes('if (Math.abs(target - el._liftOpen) > 0.004) { el._liftOpen += (target - el._liftOpen) * 0.12; moving = true; }'), 'lift: moving');
  assert.ok(SCENE.includes('if (el._liftOpen == null || Math.abs(el._liftOpen - open) > 0.002) { el._liftOpen = open; moving = true; }'), 'siłowniki lift: moving');
  // bramy (sekcje/uchylne) — _open
  assert.ok(SCENE.includes('if (Math.abs(openTarget - o._open) > 0.01) moving = true; else o._open = openTarget;'), 'bramy/okna: moving');
  assert.ok(SCENE.split('\n').length <= 5085, 'scene.js <= 5085 linii (jest ' + SCENE.split('\n').length + ')');
});

test('S665: ruch myszką (drag mebla, gizmo, obrót, scale, ołówek, prowadnica) unieważnia klatkę w trakcie przeciągania', () => {
  const PTR = read('public/js/interaction-pointer.js');
  const CORE = read('public/js/interaction-core.js');
  assert.ok(PTR.includes('markShadowsDirty, elementWorldBox, positionElementGroup, invalidate, scene as threeScene }'), 'import invalidate ze scene.js');
  assert.ok(PTR.includes('invalidateFrame(); // S665: klik/start przeciągania unieważnia klatkę bramki renderu'), 'pointerdown unieważnia klatkę');
  assert.ok(PTR.includes('if ((e && (e.buttons || e.pressure > 0)) || S.moveDrag || S.rotate || S.stretch || S.pencil || S.guideSession || S.measure ||'), 'pointermove: aktywne przeciąganie/narzędzie');
  assert.ok(PTR.includes("store.tool === 'pencil' || store.tool === 'guide' || store.tool === 'offset' || store.tool === 'line' || store.tool === 'pushpull' || store.tool === 'measure') invalidateFrame();"), 'pointermove: narzędzia z podglądem na żywo (ołówek/prowadnica/offset/linia/push-pull/metr)');
  assert.ok(PTR.includes('invalidateFrame(); // S665: koniec przeciągania/przeliczenie po puszczeniu myszy'), 'pointerup unieważnia klatkę (stan końcowy)');
  // kolejność: unieważnienie PRZED gałęziami drag/rotate/guide/pencil w onPointerMove
  const iMove = PTR.indexOf('export function onPointerMove(e) {');
  const iInv = PTR.indexOf('invalidateFrame();', PTR.indexOf('S665: ruch myszką', iMove));
  const iDrag = PTR.indexOf('if (S.moveDrag) { handleMoveDrag(e); return; }', iMove);
  assert.ok(iMove > 0 && iInv > iMove && iInv < iDrag, 'invalidate przed obsługą drag (handleMoveDrag)');
  // w trakcie dragu scene graph jest przesuwany bez buildScene — to invalidate otwiera bramkę
  assert.ok(CORE.includes('positionElementGroup(m, g);') && CORE.includes('positionElementGroup(el, g);'), 'drag/rotate/typed move aktualizują scene graph przez positionElementGroup');
  assert.ok(CORE.includes('function applyMoveDistance') && CORE.includes('try { buildScene(); } catch (e) {}'), 'wpisana odległość (num-sheet) przebudowuje scenę → dirty');
  // bramka: po invalidate (markDirty) następna klatka jest renderowana, potem znowu 0 klatek
  const dyn = createSceneDynamics();
  assert.equal(dyn.shouldRender(cam, ren, { active: [] }), true, 'start');
  assert.equal(dyn.shouldRender(cam, ren, { active: [] }), false, 'bez zmian: 0 klatek');
  dyn.markDirty();
  assert.equal(dyn.shouldRender(cam, ren, { active: [] }), true, 'invalidate podczas dragu → render');
  dyn.markDirty();
  assert.equal(dyn.shouldRender(cam, ren, { active: [] }), true, 'kolejny ruch myszy → render');
  assert.equal(dyn.shouldRender(cam, ren, { active: [] }), false, 'po puszczeniu myszy bez zmian → 0 klatek');
});

test('S665: Mieszkanie w bloku — drzwi do salonu (łuk w prawą stronę otworu) i okna jak w bloku; zmiany sceny renderują klatkę', async () => {
  // 1) plan-render: przy zawiasie prawym zamknięte skrzydło biegnie od zawiasu w stronę -dir (nie przez ścianę)
  const store = await import('../../public/js/store.js');
  const render = await import('../../public/js/plan-render.js');
  const rooms = await import('../../public/js/rooms-data.js');
  const { resetStore } = await import('./helpers.mjs');
  resetStore(store);
  store.setRoom({ width: rooms.MIESZKANIE.w, height: rooms.MIESZKANIE.h, depth: rooms.MIESZKANIE.d });
  store.state.elements = rooms.MIESZKANIE_DOORS.map((d, i) => ({ id: 'd' + i, type: 'door', name: 'Drzwi', width: d.w, height: 2050, thickness: 40, hingeSide: d.hingeSide || 'left', transform: { x: d.x, y: 1025, z: d.z, rx: 0, ry: d.ry || 0, rz: 0 } }));
  const prims = render.buildPlanPrimitives({ model: render.computePlanModel(), dims: false, grid: false });
  const doorPrims = prims.filter((p) => p.g === 'plan-door');
  const salonLine = doorPrims.find((p) => p.t === 'line' && Math.abs(p.x1 - 10) < 1 && Math.abs(p.y1 - 500) < 1);
  assert.ok(salonLine, 'drzwi do salonu: zawias w x=10 (lewy jamb otworu 10..790)');
  assert.ok(Math.abs(salonLine.x2 - 10) < 1 && salonLine.y2 < 0, 'skrzydło otwiera się do salonu (-z), nie w przedpokój');
  const salonArc = doorPrims.find((p) => p.t === 'poly' && Math.abs(p.pts[0][0] - 790) < 1 && Math.abs(p.pts[0][1] - 500) < 1);
  assert.ok(salonArc, 'łuk drzwi do salonu startuje od zamkniętego skrzydła w otworze (x=790), a nie poza otworem');
  assert.ok(Math.abs(salonArc.pts[salonArc.pts.length - 1][0] - 10) < 1 && salonArc.pts[salonArc.pts.length - 1][1] < 0, 'łuk kończy się na otwartym skrzydle (10,-280)');
  assert.ok(!doorPrims.some((p) => p.t === 'poly' && Math.abs(p.pts[0][0] + 770) < 2), 'brak łuku po złej stronie zawiasu (x=-770)');
  assert.ok(read('public/js/plan-render.js').includes('const cdx = hs > 0 ? -dxv : dxv, cdz = hs > 0 ? -dzv : dzv;'), 'plan-render: kierunek zamkniętego skrzydła wg hingeSide');
  // 2) okna Mieszkania — typowe dla bloku (mniejsze niż wcześniejsze 700/1200/1400/1600)
  const wins = rooms.MIESZKANIE_OPENINGS.filter((o) => o.type === 'window').map((o) => o.w);
  assert.deepEqual(wins, [600, 1100, 1300, 1400], 'okna 600/1100/1300/1400 zamiast 700/1200/1400/1600');
  assert.ok(Math.max(...wins) <= 1400, 'żadne okno nie jest większe niż 1400 mm (realia bloku)');
  // 3) render po zmianie sceny/światła: markShadowsDirty unieważnia bramkę (S647/S665)
  assert.ok(SCENE.includes('try { dynTracker.markDirty(); } catch (e) {} // S665: każda zmiana sceny/światła unieważnia klatkę bramki (S647)'), 'markShadowsDirty → dirty bramki');
  assert.ok(read('public/js/lightmaps-loader.js').includes('scene.invalidate()'), 'loader lightmap unieważnia klatkę po podłączeniu tekstur');
  // 4) Mieszkanie: tryb Prezentacji ustawiany PRZED budową sceny (spójne materiały/plansze, bez pustych szafek)
  const DEMOS = read('public/js/app-demos.js');
  const iPres = DEMOS.indexOf("ctx.applyWorkMode('presentation'); // S241b/S665");
  const iBuild = DEMOS.indexOf('ctx.scene.buildScene();', iPres);
  assert.ok(iPres > 0 && iBuild > iPres, 'applyWorkMode(presentation) przed buildScene w loadMieszkanieSample');
  assert.ok(iPres < DEMOS.indexOf('const mieszkanieBtn = document.createElement'));
});
