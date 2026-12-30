// S423: dodatek do S422 — skróty P = Wyciągnij / O = Ołówek, szybki przycisk + HUD Wyciągnij,
// empty-state ukrywany przy narzędziach rysujących, HUD Linii (płaszczyzna/snap/domykanie), powrót na Przesuń,
// kolizje płyt poly wg rzeczywistego obrysu (bez fałszywego czerwonego).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import { EMPTY_HINT_BLOCKING_TOOLS, emptyHintAllowed } from '../../public/js/empty-hint-gate.js';
import { flatPolyXZ, polysOverlap2D } from '../../public/js/scene-mesh-helpers.js';
import { readInteractionSrc } from './interaction-src.mjs';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const APP = readAppSrc();
const HTML = read('public/index.html');
const INTER = readInteractionSrc();
const SCENE = read('public/js/scene.js');

test('S423 P0: P = Wyciągnij (bez warunku twarzy), O = Ołówek; toolByKey bez zmian', () => {
  assert.ok(APP.includes("e.code === 'KeyP' && !e.shiftKey") && APP.includes("setToolUI('pushpull')"), 'P włącza Wyciągnij');
  assert.ok(!APP.includes("e.code === 'KeyP' && store.selectedFaceId"), 'P nie jest już ograniczone do zaznaczonej twarzy');
  assert.ok(APP.includes("e.code === 'KeyO' && !e.shiftKey") && APP.includes("setToolUI('pencil')"), 'O włącza Ołówek');
  assert.ok(APP.includes("const toolByKey = { KeyV: 'move', KeyX: 'resize', KeyR: 'rotate', KeyP: 'pencil', KeyM: 'measure' }"), 'toolByKey (stare mapowanie) nietknięte — testy s192/s352/s356 nadal przechodzą');
  // P = Wyciągnij ma pierwszeństwo: blok KeyP jest przed obsługą toolByKey
  assert.ok(APP.indexOf("e.code === 'KeyP' && !e.shiftKey") < APP.indexOf('toolByKey[e.code]'), 'obsługa P przed toolByKey');
  assert.ok(HTML.includes('id="tool-pencil"') && HTML.includes('title="Ołówek (O)"'), 'tooltip menu Ołówek (O)');
  assert.ok(HTML.includes('id="toolq-pencil"') && HTML.includes('title="Ołówek (O)"'), 'tooltip quick Ołówek (O)');
});

test('S423 P0: „Wyciągnij (P)” na pasku quick + HUD po włączeniu narzędzia', () => {
  assert.ok(/<button[^>]*id="toolq-pushpull"[^>]*data-tool="pushpull"[^>]*title="Wyciągnij \(P\)"[^>]*data-i18n-title="tool.pushpullTitle"/.test(HTML), 'przycisk quick Wyciągnij (P)');
  const tg = HTML.slice(HTML.indexOf('id="tool-quick"'), HTML.indexOf('id="toolq-guide"'));
  assert.ok(tg.includes('id="toolq-pushpull"'), 'przycisk w #tool-quick (przed Linia pomocnicza)');
  assert.ok(INTER.includes('export function showPushPullStartHint()') && INTER.includes("i18nText('tool.pushpullStart')"), 'HUD startu Wyciągnij w interaction.js');
  assert.ok(APP.includes("if (t === 'pushpull' && interaction.showPushPullStartHint) interaction.showPushPullStartHint();"), 'setToolUI wywołuje HUD startu');
  i18n.setLang('pl');
  assert.match(i18n.t('tool.pushpullStart'), /Wyciągnij.*twarz.*grubość/);
  i18n.setLang('en');
  assert.match(i18n.t('tool.pushpullStart'), /Push\/Pull.*face.*thickness/);
  i18n.setLang('pl');
});

test('S423 P0: empty-state ukrywany przy Linii/Ołówku/Wyciągnij, widoczny przy innych narzędziach', () => {
  assert.deepEqual([...EMPTY_HINT_BLOCKING_TOOLS], ['line', 'pencil', 'pushpull']);
  const st = (n) => ({ elements: new Array(n) });
  for (const t of ['line', 'pencil', 'pushpull']) assert.equal(emptyHintAllowed(st(0), { tool: t }), false, 'narzędzie ' + t + ' ukrywa nakładkę');
  for (const t of ['move', 'resize', 'rotate', 'measure', undefined]) assert.equal(emptyHintAllowed(st(0), { tool: t }), true, 'narzędzie ' + t + ' pokazuje nakładkę');
  assert.equal(emptyHintAllowed(st(0), { tool: 'move', dismissed: true }), false, 'zamknięta nakładka');
  assert.equal(emptyHintAllowed(st(0), { tool: 'move', iconMode: true }), false, 'tryb ikon');
  assert.equal(emptyHintAllowed(st(0), { tool: 'move', roomIconMode: true }), false, 'miniatury pomieszczeń');
  assert.equal(emptyHintAllowed(st(2), { tool: 'move' }), false, 'z elementami ukryta');
  assert.ok(SCENE.includes("import { emptyHintAllowed } from './empty-hint-gate.js'"), 'scene.js korzysta z gate');
  assert.ok(SCENE.includes('export function emptyHintVisible()') && SCENE.includes('export function updateEmptyHintVisibility()'), 'scene.js eksportuje emptyHintVisible/updateEmptyHintVisibility');
  assert.ok(SCENE.includes("eh.style.display = emptyHintVisible() ? 'flex' : 'none'"), 'updateEmptyHintVisibility ustawia display');
  assert.ok(SCENE.includes('  updateEmptyHintVisibility(); // S311/S415/S423'), 'buildScene woła updateEmptyHintVisibility');
  assert.ok(APP.includes("if (scene.updateEmptyHintVisibility) scene.updateEmptyHintVisibility();"), 'setToolUI odświeża nakładkę po zmianie narzędzia');
  assert.ok(!SCENE.includes("store.$('empty-hint').style.display ="), 'stara linia display usunięta');
});

test('S423 P1: po wyciągnięciu płyty auto-select + powrót na Przesuń (move)', () => {
  const i = INTER.indexOf("store.setTool('move');");
  assert.ok(i > 0, 'commitPushPull ustawia move');
  const blk = INTER.slice(Math.max(0, i - 900), i + 500);
  assert.ok(/function commitPushPull|commitPushPull/.test(blk) || INTER.lastIndexOf('function commitPushPull', i) > 0, 'zmiana w commitPushPull');
  assert.ok(INTER.includes("if (store.hooks && typeof store.hooks.setTool === 'function') store.hooks.setTool('move')"), 'hook setTool → UI paska');
  assert.ok(APP.includes('store.hooks.setTool = setToolUI;'), 'app.js rejestruje hook setTool');
  // hook podpięty przed afterStateChange (kolejność: najpierw narzędzie, potem przebudowa)
  const ci = INTER.indexOf('function commitPushPull');
  const seg = INTER.slice(ci, ci + 2400);
  assert.ok(seg.includes("store.setTool('move')"), 'w commitPushPull');
  assert.ok(seg.includes('setSelected('), 'płyta zaznaczona po utworzeniu');
});

test('S423 P1: HUD Linii — płaszczyzna, rodzaj snapu, podświetlenie domykania pętli', () => {
  assert.ok(INTER.includes('function lineSnapPoint(e)') && INTER.includes('return { point: p, snapped, plane };'), 'lineSnapPoint zwraca płaszczyznę');
  assert.ok(INTER.includes("plane = 'surface'") && INTER.includes("plane = 'line'") && INTER.includes("plane = 'ground'"), 'płaszczyzny: powierzchnia / krawędź / podłoga');
  assert.ok(INTER.includes("'tool.linePlaneSurface'") && INTER.includes("'tool.linePlaneGround'") && INTER.includes("'tool.linePlanePoint'"), 'HUD używa kluczy płaszczyzny');
  assert.ok(INTER.includes("'tool.lineSnapEnd'") && INTER.includes("'tool.lineSnapMid'") && INTER.includes("'tool.lineSnapOn'") && INTER.includes("'tool.lineSnapNode'"), 'HUD pokazuje rodzaj snapu');
  assert.ok(INTER.includes("i18nText('tool.lineClose')") && INTER.includes('0x2ecc71'), 'domykanie pętli: zielony podgląd + podpowiedź');
  assert.ok(INTER.includes('chainStart') && INTER.includes('lineChain.count'), 'łańcuch pamięta początek i liczbę krawędzi');
  assert.ok(!INTER.includes('centerPushPullPreview'), 'usunięte nieistniejące centerPushPullPreview (ReferenceError przy zmianie narzędzia)');
  assert.ok(INTER.includes('export function cancelLine()') && INTER.includes('disposePushPreview()'), 'cancelLine czyści podgląd Wyciągnij');
  i18n.setLang('pl');
  for (const k of ['tool.linePlaneSurface', 'tool.linePlaneLine', 'tool.linePlaneGround', 'tool.linePlanePoint', 'tool.lineSnapEnd', 'tool.lineSnapMid', 'tool.lineSnapOn', 'tool.lineSnapNode', 'tool.lineClose']) {
    const v = i18n.t(k);
    assert.ok(v && v !== k, 'PL klucz ' + k + ' = ' + v);
  }
  assert.match(i18n.t('tool.lineClose'), /domknij pętlę/);
  i18n.setLang('en');
  for (const k of ['tool.linePlaneSurface', 'tool.linePlaneLine', 'tool.linePlaneGround', 'tool.linePlanePoint', 'tool.lineSnapEnd', 'tool.lineSnapMid', 'tool.lineSnapOn', 'tool.lineSnapNode', 'tool.lineClose', 'tool.pushpullStart']) {
    const v = i18n.t(k);
    assert.ok(v && v !== k, 'EN klucz ' + k + ' = ' + v);
  }
  i18n.setLang('pl');
});

test('S423 P1: płyty poly — obrys XZ i kolizje bez fałszywego czerwonego na styku po przekątnej', () => {
  const mk = (poly) => ({ poly, thickness: 18, transform: { x: 0, y: 0, z: 0, rx: -Math.PI / 2, ry: 0, rz: 0 } });
  const A = flatPolyXZ(mk([[0, 0], [100, 0], [100, 100]]));
  assert.ok(A, 'flatPolyXZ zwraca obrys');
  assert.equal(A.pts.length, 3, '3 wierzchołki obrysu');
  assert.deepEqual(A.pts[0], [0, 0], 'rzut (x,z) z lokalnego (x,y)');
  assert.equal(A.yMin, -9, 'yMin = -grubość/2');
  assert.ok(Math.abs(A.yMax - 9) < 1e-6, 'yMax = +grubość/2 (' + A.yMax + ')');
  // dwa trójkąty dzielące przekątną kwadratu — styk krawędzią NIE jest kolizją
  const tri1 = flatPolyXZ(mk([[0, 0], [100, 0], [100, 100]]));
  const tri2 = flatPolyXZ(mk([[0, 0], [100, 100], [0, 100]]));
  assert.equal(polysOverlap2D(tri1.pts, tri2.pts), false, 'styk po przekątnej = brak kolizji');
  // nakładające się trójkąty — kolizja
  const tri3 = flatPolyXZ(mk([[10, 10], [100, 10], [100, 100]]));
  assert.equal(polysOverlap2D(tri1.pts, tri3.pts), true, 'nakładanie = kolizja');
  // jeden wewnątrz drugiego (bez przecięcia krawędzi) — kolizja
  const outer = flatPolyXZ(mk([[0, 0], [100, 0], [100, 100], [0, 100]]));
  const inner = flatPolyXZ(mk([[20, 20], [40, 20], [40, 40]]));
  assert.equal(polysOverlap2D(outer.pts, inner.pts), true, 'wierzchołek wewnątrz = kolizja');
  assert.equal(flatPolyXZ({ poly: [[0, 0], [1, 0], [0, 1]], transform: { rx: 0, ry: 0, rz: 0 } }), null, 'pionowe poly → null (zostaje AABB)');
  assert.equal(flatPolyXZ({ poly: null, transform: {} }), null, 'brak poly → null');
  assert.ok(SCENE.includes("import { tintCollidingGroup, bodyBox, addDrawerOrganizer, flatPolyXZ, polysOverlap2D } from './scene-mesh-helpers.js'"), 'scene.js importuje helpery poly');
  assert.ok(SCENE.includes('if (solids[i].poly || solids[j].poly)') && SCENE.includes('if (!polysOverlap2D(fa.pts, fb.pts)) continue;'), 'detectCollisions używa rzeczywistego obrysu dla poly');
});

test('S423: limity plików i parytet i18n', () => {
  assert.ok(APP.split('\n').length < 5400, 'app.js < 5400 (' + APP.split('\n').length + ')');
  assert.ok(SCENE.split('\n').length < 5100, 'scene.js < 5100 (' + SCENE.split('\n').length + ')');
  assert.ok(i18n.checkI18nParity().ok, 'parytet i18n PL/EN: ' + JSON.stringify(i18n.checkI18nParity()).slice(0, 300));
  assert.ok(fs.existsSync(new URL('public/js/empty-hint-gate.js', ROOT)), 'nowy moduł empty-hint-gate.js');
});

test('S427: płyta poly — BOM liczy pole obrysu (nie obwiedni)', async () => {
  const store = await import('../../public/js/store.js');
  const bom = await import('../../public/js/bom.js');
  const helpers = await import('./helpers.mjs');
  helpers.resetStore(store);
  const poly = [[-500, -300], [500, -300], [300, 300], [-300, 300]]; // bbox 1000×600 = 0.6 m², obrys = 0.48 m²
  const el = store.newPanel({ name: 'Trapez', width: 1000, height: 600, thickness: 18, materialId: store.state.materials[0].id, poly });
  el.transform = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
  store.state.elements.push(el);
  const b = bom.computeBOM();
  assert.ok(Math.abs(b.rows[0].area - 0.48) < 1e-6, 'pole obrysu 0.48 m² (nie obwiednia 0.6): ' + b.rows[0].area);
  assert.equal(b.rows[0].polyVerts, 4, 'liczba wierzchołków');
  assert.ok(Math.abs(b.materials[0].area - 0.48) < 1e-6, 'materiał: pole obrysu');
});
