// S424: linia pomocnicza — kierunek zgadywany z pozycji kursora NA EKRANIE (mysz w gore = pion Y),
// pion dostepny z kazdej plaszczyzny bez strzalek; podpowiedz strzalek takze w trybie offset.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as THREE from 'three';
import * as guides from '../../public/js/guides.js';
import * as i18n from '../../public/js/i18n.js';
import { readInteractionSrc } from './interaction-src.mjs';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const INTERACTION = readInteractionSrc();

test('S424 (1): i18n — podpowiedz osi mowi o kursorku i pionie; parytet PL/EN', () => {
  assert.ok(i18n.tIn('guide.hint.axis', 'pl').includes('kursora'));
  assert.ok(i18n.tIn('guide.hint.axis', 'pl').includes('pion'));
  assert.ok(i18n.tIn('guide.hint.axis', 'en').includes('cursor'));
  assert.ok(i18n.tIn('guide.hint.axis', 'en').includes('vertical'));
  assert.equal(i18n.checkI18nParity().ok, true);
});

test('S424 (2): inferGuideAxisFromScreen — kierunek z ekranu wybiera os', () => {
  assert.equal(typeof guides.inferGuideAxisFromScreen, 'function');
  // prosty rzut (piksele, y w dol): X w prawo, Y w gore, Z w glab (ukosnie w prawo-gore)
  const proj = (p) => ({ x: p.x + p.z * 0.4, y: -(p.y + p.z * 0.3) });
  const start = { x: 0, y: 0, z: 0 };
  assert.equal(guides.inferGuideAxisFromScreen(proj, start, { x: 0, y: 0 }), null, 'brak ruchu = brak wniosku');
  assert.equal(guides.inferGuideAxisFromScreen(proj, start, { x: 200, y: 0 }).axis, 'x', 'kursor w prawo -> X');
  assert.equal(guides.inferGuideAxisFromScreen(proj, start, { x: 0, y: -200 }).axis, 'y', 'kursor w gore (ekran) -> Y/pion');
  assert.equal(guides.inferGuideAxisFromScreen(proj, start, { x: 120, y: -90 }).axis, 'z', 'kursor w glab -> Z');
  assert.equal(guides.inferGuideAxisFromScreen(proj, start, { x: 5, y: 0 }), null, 'za maly ruch = brak wniosku');
  assert.equal(guides.inferGuideAxisFromScreen(null, start, { x: 100, y: 0 }), null, 'brak projektu = null');
});

test('S424 (3): prawdziwa kamera perspektywiczna — start na podlodze, mysz w gore daje pion Y', () => {
  const cam = new THREE.PerspectiveCamera(50, 3153 / 1198, 1, 100000);
  cam.position.set(1378.45, 1564.13, 882.742);
  cam.lookAt(256.483, 1123.309, -249.391);
  cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
  const W = 3153, H = 1198;
  const projectPx = (p) => { const q = new THREE.Vector3(p.x, p.y, p.z).project(cam); return { x: (q.x + 1) / 2 * W, y: (1 - q.y) / 2 * H, z: q.z }; };
  const start = { x: 0, y: 18, z: 0 };
  const p0 = projectPx(start);
  // kursor 120 px nad punktem startu -> pionowa Y zamiast wymuszania strzalki
  const up = guides.inferGuideAxisFromScreen(projectPx, start, { x: p0.x, y: p0.y - 120 });
  assert.ok(up && up.axis === 'y', 'mysz w gore = pion Y, dostal ' + (up && up.axis));
  assert.deepEqual(up.dir, { x: 0, y: 1, z: 0 });
  // kursor w kierunku rzutu osi X -> X
  const px = projectPx({ x: 600, y: 18, z: 0 });
  const sx = guides.inferGuideAxisFromScreen(projectPx, start, px);
  assert.equal(sx.axis, 'x', 'kursor wzdloz X -> X');
});

test('S424 (4): interaction — okablowanie: cursorPx, inferencja ekranowa, fallback, offset z podpowiedzia', () => {
  assert.ok(INTERACTION.includes('inferGuideAxisFromScreen'), 'import i uzycie');
  assert.ok(INTERACTION.includes('guideSession.cursorPx = { x: e.clientX - rect.left, y: e.clientY - rect.top }'), 'zapis pozycji kursora w px');
  assert.ok(INTERACTION.includes('const inferredAx = screenAx || inferGuideAxisFromCursor(toPlainV(s.start), toPlainV(s.target));'), 'ekran ma pierwszenstwo, potem przeciecie z plaszczyzna');
  assert.ok(INTERACTION.includes('inferGuideAxisFromScreen(projectPx, toPlainV(s.start), s.cursorPx)'), 'wywolanie z projektorem px');
  assert.ok(INTERACTION.includes("i18nText('guide.hint.offsetPrompt') + ' · ' + i18nText('guide.hud.axisKeys')"), 'offsetPrompt: podpowiedz strzalek (↑ pion)');
  assert.ok(INTERACTION.includes("i18nText('guide.hint.offset') + ' · ' + i18nText('guide.hud.axisKeys')"), 'offset: podpowiedz strzalek (↑ pion)');
  const prev = INTERACTION.slice(INTERACTION.indexOf('function updateGuidePreview'), INTERACTION.indexOf('function startGuideSession'));
  assert.ok(prev.indexOf('if (s.axisLock)') < prev.indexOf('inferGuideAxisFromScreen'), 'blokada strzalek nadpisuje zgadywanie z kursora');
});


test('S424 (5): prostokat z 4 linii z offsetow na roznych glebokosciach (projektowane na wspolna plaszczyzne) - CTA aktywne', () => {
  const Z = { x: 0, y: 0, z: 1 }, X = { x: 1, y: 0, z: 0 }, Y = { x: 0, y: 1, z: 0 };
  const mk = (start, edgeDir, normal, off, z) => {
    const r = guides.offsetGuideFromDrag({ start, edgeDir, planeNormal: normal, target: start, offset: off });
    r.origin.z = z; // ta sama linia w glebi (np. offset z innej krawedzi/plyty)
    return guides.createGuide(Object.assign({ type: 'offset' }, r));
  };
  const list = [
    mk({ x: -50, y: 300, z: 10 }, X, Z, 100, 10),
    mk({ x: -50, y: 300, z: 10 }, X, Z, 300, 800),
    mk({ x: -300, y: 20, z: 10 }, Y, Z, 100, -600),
    mk({ x: -300, y: 20, z: 10 }, Y, Z, 300, 400)
  ];
  const rect = guides.detectGuideRectangle(list);
  assert.ok(rect, 'prostokat wykryty po projekcji (rozne glebokosci)');
  assert.ok(Math.abs(rect.width - 200) < 1 && Math.abs(rect.height - 200) < 1);
  assert.equal(guides.guideProgress(list).ok, true, 'CTA Utworz plyte z linii aktywne');
  assert.equal(guides.guideRectangleStatus(list).ok, true);
});

test('S424 (6): pickGuideAtScreen + podpiete zaznaczanie/usuwanie linii; Delete chroni elementy w narzedziach', async () => {
  assert.ok(fs.existsSync(new URL('../../public/js/guide-picking.js', import.meta.url)));
  const gp = await import('../../public/js/guide-picking.js');
  const cam = new THREE.PerspectiveCamera(50, 800 / 600, 1, 100000);
  cam.position.set(0, 0, 1000); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
  const g = guides.createGuide({ id: 'gx', type: 'axis', origin: { x: 0, y: 0, z: 0 }, axis: 'x' });
  const hit = gp.pickGuideAtScreen([g], cam, { w: 800, h: 600, px: 400, py: 302 });
  assert.ok(hit && hit.id === 'gx', 'klik w linie (tolerancja px) ja lapie');
  assert.ok(INTERACTION.includes('pickGuideAtEvent(e)') && INTERACTION.includes('export function selectGuide(id)'));
  assert.ok(INTERACTION.includes('export function deleteSelectedGuide()'));
  assert.ok(INTERACTION.includes("store.pushUndo(i18nText('guide.removeUndo'))"));
  assert.ok(INTERACTION.includes('removeGuide(store.state, id)'));
  assert.ok(INTERACTION.includes('updateGuideHoverPick(e)'));
  const APP = readAppSrc();
  assert.ok(INTERACTION.includes("document.activeElement.blur()"), 'start sesji odbiera fokus polu (cyfry 100/300 dzialaja)');
  assert.ok(INTERACTION.includes("/^(Digit|Numpad)[0-9]$/.test(code)"), 'fallback e.code Digit/Numpad dla wpisywania odstepu');
  const delLine = APP.split('\n').find((l) => l.includes("else if (e.key === 'Delete' || e.key === 'Backspace')"));
  assert.ok(delLine && delLine.includes('interaction.deleteSelectedGuide'), 'najpierw probuje usunac zaznaczona linie');
  assert.ok(delLine.includes("store.tool === 'guide'") && delLine.includes("store.tool === 'pencil'") && delLine.includes("store.tool === 'line'"), 'w narzedziach Linia/Olowek/guide nie usuwa elementow');
  assert.ok(APP.includes('interaction.clearGuideSelection'), 'Esc odznacza linie');
  // store: zaznaczenie linii i czyszczenie przy wyborze elementu
  const store = await import('../../public/js/store.js');
  store.setSelectedGuideId('gx');
  assert.equal(store.selectedGuideId, 'gx');
  store.setSelectedId('el-1');
  assert.equal(store.selectedGuideId, null);
  store.setSelectedGuideId(null);
});

test('S424 (7): Olowek wraca na Przesun (hook switchTool aktywny), naglowek panelu = nazwa zestawu', () => {
  const APP = readAppSrc();
  const hooksLine = APP.split('\n').find((l) => l.includes('store.hooks.draftSoon = saveDraftSoon'));
  assert.ok(APP.includes('store.hooks.switchTool = setToolUI'), 'S428: switchTool rejestrowany w zasiegu bindEvents (widzi setToolUI)');
  assert.ok(!hooksLine.includes('store.hooks.switchTool'), 'brak martwego top-level switchTool (typeof setToolUI poza zasiegiem)');
  assert.ok(!hooksLine.includes('// S417: toast z interaction store.hooks.switchTool'), 'brak zjedzonego hooka');
  assert.ok(INTERACTION.includes("store.hooks.switchTool('move')"));
  const PROPS = read('public/js/props.js');
  assert.ok(PROPS.includes('groupScope ? (((store.getGroup(el.groupId) || {}).name)'), 'naglowek w trybie calego zestawu = nazwa grupy');
});

test('S424 (8): Instrukcja w nowej karcie, odswiezanie starej karty, PDF w Liscie czesci, luzna plyta bez "- -"', async () => {
  const APP = readAppSrc();
  assert.ok(APP.includes("window.open('assembly.html', '_blank')"), 'nowa karta');
  assert.ok(!APP.includes("window.location.href = 'assembly.html'"), 'nie zabiera karty edytora');
  const ASM = read('public/js/assembly-standalone.js');
  assert.ok(ASM.includes("addEventListener('storage'") && ASM.includes('stolarz_assembly_data'), 'stara karta assembly odswieza sie po nowym eksporcie');
  const HTML = read('public/index.html');
  const bom = HTML.slice(HTML.indexOf('id="overlay-bom"'), HTML.indexOf('id="overlay-drc"'));
  assert.ok(bom.includes('id="btn-bom-pdf"') && bom.includes('data-ws-pdf="1"'), 'PDF warsztatu w Liscie czesci (overlay BOM)');
  const parts = HTML.slice(HTML.indexOf('id="ws-panel-parts"'), HTML.indexOf('id="ws-panel-cut"'));
  assert.ok(parts.includes('data-ws-pdf="1"'), 'PDF takze w kafelku Listy czesci');
  const stepsMod = await import('../../public/js/assembly-steps.js');
  i18n.setLang('pl');
  const steps = stepsMod.buildAssemblySteps([{ nr: 1, name: 'Płyta', kind: 'panel', furniture: '- -', w: 570, h: 210, t: 18 }], { hardware: {} });
  const generic = steps.find((x) => x.key === 'generic');
  assert.ok(generic, 'krok generic dla luznej plyty');
  assert.ok(generic.title.includes('Płyta (poza zestawem)'), 'tytul zamiast "Montaż — —": ' + generic.title);
  assert.ok(!/—s*—/.test(generic.title));
});

test('S424 (9): runtime — Delete usuwa tylko zaznaczona linie, Undo ja przywraca, inne linie zostaja', async () => {
  if (typeof globalThis.window.addEventListener !== 'function') globalThis.window.addEventListener = () => {};
  const store = await import('../../public/js/store.js');
  store.setState(store.emptyState());
  store.clearHistory();
  store.setSelectedId(null);
  store.setSelectedGuideId(null);
  const g1 = guides.addGuide(store.state, { type: 'axis', origin: { x: 0, y: 0, z: 0 }, axis: 'x' });
  const g2 = guides.addGuide(store.state, { type: 'axis', origin: { x: 0, y: 0, z: 300 }, axis: 'x' });
  const inter = await import('../../public/js/interaction.js');
  store.setSelectedGuideId(g1.id);
  assert.equal(inter.deleteSelectedGuide(), true, 'Delete usuwa zaznaczona linie');
  assert.equal((store.state.guides || []).length, 1);
  assert.equal(store.state.guides[0].id, g2.id, 'inna linia zostaje');
  assert.equal(store.selectedGuideId, null);
  store.undo();
  assert.equal((store.state.guides || []).length, 2, 'Undo przywraca linie');
  assert.equal(store.state.guides.some((g) => g.id === g1.id), true);
});


test('S430 (1): HUD linii po Delete przelicza sie (4/4 -> 3/4, CTA disabled) i Utworz plyte z 4 linii dziala', async () => {
  if (typeof globalThis.window.addEventListener !== 'function') globalThis.window.addEventListener = () => {};
  const store = await import('../../public/js/store.js');
  const inter = await import('../../public/js/interaction.js');
  const rectGuides = () => [
    guides.createGuide({ type: 'axis', origin: { x: 0, y: 0, z: 0 }, axis: 'x' }),
    guides.createGuide({ type: 'axis', origin: { x: 0, y: 0, z: 300 }, axis: 'x' }),
    guides.createGuide({ type: 'axis', origin: { x: 0, y: 0, z: 0 }, axis: 'z' }),
    guides.createGuide({ type: 'axis', origin: { x: 600, y: 0, z: 0 }, axis: 'z' })
  ];
  const els = [];
  const origCreate = document.createElement;
  document.createElement = (tag) => {
    const el = {
      tagName: String(tag || '').toUpperCase(), id: '', style: {}, children: [], textContent: '', className: '', disabled: false, attrs: {},
      appendChild(c) { this.children.push(c); return c; }, setAttribute(k, v) { this.attrs[k] = v; },
      classList: { toggle() {}, add() {}, remove() {} }, click() {}
    };
    els.push(el);
    return el;
  };
  try {
    store.setState(store.emptyState());
    store.clearHistory();
    store.setTool('guide');
    store.setSelectedGuideId(null);
    store.state.guides = rectGuides();
    assert.equal(inter.refreshGuideHud(), true, 'HUD odswiezony w trybie guide');
    const hud = els.find((e) => e.id === 'guide-hud');
    assert.ok(hud && hud.children.length >= 3, 'HUD #guide-hud z linia glowna, podpowiedzia i przyciskiem');
    const main = hud.children[0], btn = hud.children[2];
    assert.ok(main.textContent.includes('4/4'), 'licznik 4/4: ' + main.textContent);
    assert.equal(btn.disabled, false, 'przycisk Utworz plyte aktywny przy prostokacie');
    // Delete zaznaczonej linii -> licznik 3/4 i przycisk nieaktywny (bez czekania na afterStateChange)
    store.setSelectedGuideId(store.state.guides[0].id);
    const del = inter.deleteSelectedGuide();
    assert.equal(del, true, 'linia usunieta');
    assert.equal((store.state.guides || []).length, 3);
    assert.ok(main.textContent.includes('3/4'), 'licznik po usunieciu 3/4: ' + main.textContent);
    assert.equal(btn.disabled, true, 'przycisk Utworz plyte nieaktywny po usunieciu linii');
    // Utworz plyte z linii po 4 liniach: pelny prostokat -> plan plyty 600x300x18 i aktywny CTA
    store.setState(store.emptyState());
    store.setTool('guide');
    store.state.guides = rectGuides();
    assert.equal(inter.refreshGuideHud(), true);
    assert.equal(btn.disabled, false, 'po 4 liniach CTA Utworz plyte aktywny');
    assert.equal(guides.guideProgress(store.state.guides).ok, true, 'guideProgress ok dla 4 linii');
    const res = inter.createPanelFromGuides({ dryRun: true, thickness: 18 });
    assert.equal(res.ok, true, 'Utworz plyte z linii (dryRun): ok');
    assert.equal(res.width, 600);
    assert.equal(res.height, 300);
    assert.equal(res.thickness, 18);
    const spec = guides.guideRectPanelSpec(res.rect, 18);
    assert.equal(spec.width, 600);
    assert.equal(spec.height, 300);
    assert.equal(spec.thickness, 18);
    // po usunieciu jednej z 4 linii CTA jest nieaktywne i dryRun zwraca needFour
    store.state.guides = rectGuides();
    store.setSelectedGuideId(store.state.guides[0].id);
    inter.deleteSelectedGuide();
    assert.equal(inter.createPanelFromGuides({ dryRun: true }).ok, false, '3 linie -> brak plyty');
    assert.equal(inter.refreshGuideHud(), true);
    assert.equal(btn.disabled, true, '3 linie -> CTA nieaktywny');
  } finally {
    document.createElement = origCreate;
  }
});

test('S430 (2): Esc wychodzi z Linii; szablon przelacza narzedzie na Przesun (konczy Wyciagnij)', async () => {
  const APP = readAppSrc();
  const escLine = APP.split('\n').find((l) => l.includes("store.tool === 'line'") && l.includes('Escape') === false && l.includes('cancelLine'));
  assert.ok(escLine, 'Esc w app.js obsluguje narzedzie Linia');
  assert.ok(escLine.includes("setToolUI('move')"), 'Esc Linii wraca na Przesun');
  assert.ok(escLine.includes('interaction.cancelLine'), 'Esc Linii konczy lancuch');
  assert.ok(INTERACTION.includes('export function cancelLine()'), 'interaction eksportuje cancelLine');
  assert.ok(INTERACTION.includes("store.hooks.switchTool('move')"), 'Olowek wola hook switchTool po utworzeniu plyty');
  assert.ok(APP.includes('store.hooks.switchTool = setToolUI'), 'app.js rejestruje switchTool w zasiegu bindEvents (widzi setToolUI)');
  assert.ok(!/store\.hooks\.switchTool = \(t\)/.test(APP), 'brak martwego top-level switchTool');
  const hooksLine = APP.split('\n').find((l) => l.includes('store.hooks.setTool = setToolUI;'));
  assert.ok(hooksLine && hooksLine.includes('store.hooks.switchTool = setToolUI;'), 'setTool i switchTool razem w bindEvents');
  const TEMPLATES = read('public/js/templates.js');
  assert.ok(TEMPLATES.includes("store.hooks.setTool('move')"), 'applyTemplate przelacza narzedzie na Przesun');
  // runtime: applyTemplate wola hook setTool('move') (konczy aktywne Wyciagnij)
  const store = await import('../../public/js/store.js');
  const templates = await import('../../public/js/templates.js');
  store.setState(store.emptyState());
  store.clearHistory();
  let called = null;
  const prevSetTool = store.hooks.setTool;
  store.hooks.setTool = (t) => { called = t; };
  try {
    const res = templates.applyTemplate('szafka', null, { noRecent: true });
    assert.ok(res && res.gid);
    assert.equal(called, 'move', 'po wstawieniu szablonu narzedzie = Przesun');
  } finally {
    store.hooks.setTool = prevSetTool;
  }
});
