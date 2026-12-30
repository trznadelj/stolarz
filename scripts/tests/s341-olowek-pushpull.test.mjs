// S341: Ołówek + push/pull (jak w SketchUpie).
// Prostokąt na powierzchni płyty/ściany -> podgląd bryły nowej płyty z grubością (ostatnio użyta / 18 mm),
// przeciągnięcie w głąb (normalna) lub wpisanie liczby + Enter ustawia grubość, Esc anuluje;
// w trakcie rysowania prostokąta HUD pokazuje W×H na żywo i pozwala wpisać 600×400 + Enter.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import * as pp from '../../public/js/pencil-pushpull.js';
import { readInteractionSrc } from './interaction-src.mjs';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');

function memStorage(initial) {
  const m = new Map(Object.entries(initial || {}));
  return {
    getItem(k) { return m.has(String(k)) ? m.get(String(k)) : null; },
    setItem(k, v) { m.set(String(k), String(v)); },
    removeItem(k) { m.delete(String(k)); }
  };
}

test('S341: geometria nowej płyty (extrudePlacement) - środek prostokąta i bryła wzdłuż normalnej', () => {
  // prostokąt na ścianie (płaszczyzna XY, normalna +Z), rysowany w prawo i w górę
  const a = pp.extrudePlacement({
    start: { x: 0, y: 0, z: 0 }, u: { x: 1, y: 0, z: 0 }, v: { x: 0, y: 1, z: 0 }, normal: { x: 0, y: 0, z: 1 },
    du: 600, dv: 400, thickness: 18
  });
  assert.equal(a.width, 600);
  assert.equal(a.height, 400);
  assert.equal(a.thickness, 18);
  assert.deepEqual(a.center, { x: 300, y: 200, z: 0 });
  assert.deepEqual(a.position, { x: 300, y: 200, z: 9 }, 'płyta rośnie od powierzchni wzdłuż normalnej o połowę grubości');
  // rysowany w lewo i w dół (ujemne du/dv) - te same wymiary, środek po ujemnej stronie
  const b = pp.extrudePlacement({
    start: { x: 1000, y: 500, z: 0 }, u: { x: 1, y: 0, z: 0 }, v: { x: 0, y: 1, z: 0 }, normal: { x: 0, y: 0, z: 1 },
    du: -600, dv: -400, thickness: 25
  });
  assert.equal(b.width, 600);
  assert.equal(b.height, 400);
  assert.deepEqual(b.center, { x: 700, y: 300, z: 0 });
  assert.equal(b.position.z, 12.5);
  // podłoga (normalna +Y) z bazą u=(-1,0,0), v=(0,0,1) jak z planeBasisFor
  const c = pp.extrudePlacement({
    start: { x: 0, y: 0, z: 0 }, u: { x: -1, y: 0, z: 0 }, v: { x: 0, y: 0, z: 1 }, normal: { x: 0, y: 1, z: 0 },
    du: 800, dv: 300, thickness: 18
  });
  assert.deepEqual(c.center, { x: -400, y: 0, z: 150 });
  assert.deepEqual(c.position, { x: -400, y: 9, z: 150 });
  // grubość przycinana do [1, 100]; wymiary zaokrąglone do 0,1 mm
  const d = pp.extrudePlacement({
    start: { x: 0, y: 0, z: 0 }, u: { x: 1, y: 0, z: 0 }, v: { x: 0, y: 1, z: 0 }, normal: { x: 0, y: 0, z: 1 },
    du: 600.06, dv: 400.04, thickness: 999
  });
  assert.equal(d.thickness, 100);
  assert.equal(d.width, 600.1);
  assert.equal(d.height, 400);
  assert.equal(d.position.z, 50);
  const e = pp.extrudePlacement({
    start: { x: 0, y: 0, z: 0 }, u: { x: 1, y: 0, z: 0 }, v: { x: 0, y: 1, z: 0 }, normal: { x: 0, y: 0, z: 1 },
    du: 100, dv: 100, thickness: 0
  });
  assert.equal(e.thickness, 1, 'grubość minimalna 1 mm');
});

test('S341: grubość - clampThickness/parseThickness (wpisanie liczby + Enter)', () => {
  assert.equal(pp.DEFAULT_THICKNESS, 18);
  assert.equal(pp.clampThickness(18), 18);
  assert.equal(pp.clampThickness(0), 1);
  assert.equal(pp.clampThickness(-5), 1);
  assert.equal(pp.clampThickness(500), 100);
  assert.equal(pp.clampThickness(18.34), 18.3);
  assert.equal(pp.clampThickness('abc'), 18);
  assert.equal(pp.clampThickness(NaN), 18);
  assert.equal(pp.parseThickness('18'), 18);
  assert.equal(pp.parseThickness(' 22,5 '), 22.5);
  assert.equal(pp.parseThickness('250'), 100);
  assert.equal(pp.parseThickness('0'), null);
  assert.equal(pp.parseThickness('-4'), null);
  assert.equal(pp.parseThickness(''), null);
  assert.equal(pp.parseThickness('.'), null);
  assert.equal(pp.parseThickness('2.5.1'), null);
  assert.equal(pp.parseThickness('abc'), null);
  assert.equal(pp.parseThickness(null), null);
});

test('S341: type-to-set W×H - parseDims rozpoznaje x/×/*/spację, przecinek dziesiętny i kwadrat', () => {
  assert.deepEqual(pp.parseDims('600x400'), { w: 600, h: 400 });
  assert.deepEqual(pp.parseDims('600X400'), { w: 600, h: 400 });
  assert.deepEqual(pp.parseDims('600×400'), { w: 600, h: 400 });
  assert.deepEqual(pp.parseDims('600 * 400'), { w: 600, h: 400 });
  assert.deepEqual(pp.parseDims(' 600 x 400 '), { w: 600, h: 400 });
  assert.deepEqual(pp.parseDims('600 400'), { w: 600, h: 400 });
  assert.deepEqual(pp.parseDims('600,5x400.5'), { w: 600.5, h: 400.5 });
  assert.deepEqual(pp.parseDims('600'), { w: 600, h: 600 }, 'pojedyncza liczba = kwadrat');
  assert.equal(pp.parseDims(''), null);
  assert.equal(pp.parseDims('600x'), null);
  assert.equal(pp.parseDims('x400'), null);
  assert.equal(pp.parseDims('600x400x5'), null);
  assert.equal(pp.parseDims('0x400'), null);
  assert.equal(pp.parseDims('abc'), null);
  assert.equal(pp.parseDims(null), null);
});

test('S341: type-to-set W×H zachowuje kierunek rysowania (applyTypedDims) i waliduje minimalny bok', () => {
  assert.deepEqual(pp.applyTypedDims(120, 80, { w: 600, h: 400 }), { du: 600, dv: 400 });
  assert.deepEqual(pp.applyTypedDims(-120, 80, { w: 600, h: 400 }), { du: -600, dv: 400 });
  assert.deepEqual(pp.applyTypedDims(-120, -80, { w: 600, h: 400 }), { du: -600, dv: -400 });
  assert.deepEqual(pp.applyTypedDims(0, 0, { w: 600, h: 400 }), { du: 600, dv: 400 }, 'brak ruchu myszy -> w prawo i w górę');
  assert.equal(pp.validRect(600, 400), true);
  assert.equal(pp.validRect(10, 10), true);
  assert.equal(pp.validRect(9.9, 400), false);
  assert.equal(pp.validRect(400, 9), false);
  assert.equal(pp.validRect(NaN, 400), false);
  assert.equal(pp.validRect(-600, 400), false);
  // wpisane "600x4" jest jeszcze w trakcie pisania - 4 mm < MIN_RECT, więc nie zatwierdzamy
  const partial = pp.parseDims('600x4');
  assert.ok(partial && partial.h === 4);
  assert.equal(pp.validRect(partial.w, partial.h), false);
});

test('S341: push/pull - przeciąganie w głąb (dragThickness) wzdłuż ekranowego kierunku normalnej', () => {
  // normalna na ekranie: +100 mm = 50 px w prawo
  assert.equal(pp.dragThickness(18, 0, 0, 50, 0), 18, 'bez ruchu - bez zmian');
  assert.equal(pp.dragThickness(18, 10, 0, 50, 0), 38, '10 px w prawo = +20 mm');
  assert.equal(pp.dragThickness(18, 10, 40, 50, 0), 38, 'ruch prostopadły do normalnej ignorowany');
  assert.equal(pp.dragThickness(18, -10, 0, 100, 0), 8, 'ciągnięcie w drugą stronę zmniejsza grubość');
  assert.equal(pp.dragThickness(18, -40, 0, 100, 0), 1, 'grubość nie spada poniżej 1 mm');
  assert.equal(pp.dragThickness(18, 100, 0, 50, 0), 100, 'grubość nie przekracza 100 mm');
  // normalna w górę ekranu (y rośnie w dół): wektor (0, -50)
  assert.equal(pp.dragThickness(18, 0, -10, 0, -50), 38, 'ciągnięcie w górę = w głąb');
  assert.equal(pp.dragThickness(18, 0, 5, 0, -50), 8, 'ciągnięcie w dół = płyta cieńsza');
  assert.equal(pp.dragThickness(18, 0, 10, 0, -50), 1, 'w dół poniżej 1 mm - przycięte');
  // normalna patrzy w kamerę (krótki rzut < MIN_AXIS_PX): fallback - pionowy ruch myszy
  assert.equal(pp.dragThickness(18, 0, -20, 1, 1), 28);
  assert.equal(pp.dragThickness(18, 0, 20, 1, 1), 8);
  assert.equal(pp.dragThickness(18, 0, 1000, 0, 0), 1, 'fallback też przycina do 1 mm');
  // śmieciowe argumenty nie psują grubości
  assert.equal(pp.dragThickness(18, 'x', 'y', 'a', 'b'), 18, 'śmieciowe argumenty -> bez zmian');
  assert.equal(pp.dragThickness(18, NaN, NaN, 50, 0), 18);
});

test('S341: type-to-set na klawiaturze (typedAppend/typedBackspace) - cyfry, kropka/przecinek, separator ×', () => {
  const seq = ['6', '0', '0', 'x', '4', '0', '0'];
  let t = '';
  for (const k of seq) t = pp.typedAppend(t, k, 'rect');
  assert.equal(t, '600×400');
  assert.deepEqual(pp.parseDims(t), { w: 600, h: 400 });
  // pojedynczy separator, bez wiodącego/zakończonego separatorem
  assert.equal(pp.typedAppend('', 'x', 'rect'), '', 'x bez cyfr nie zaczyna wymiarów');
  assert.equal(pp.typedAppend('600', 'x', 'rect'), '600×');
  assert.equal(pp.typedAppend('600×', 'x', 'rect'), '600×');
  // przecinek i kropka = separator dziesiętny (jeden na liczbę)
  assert.equal(pp.typedAppend('22', ',', 'extrude'), '22.');
  assert.equal(pp.typedAppend('22.', '.', 'extrude'), '22.');
  assert.equal(pp.typedAppend('22.5', ',', 'extrude'), '22.5');
  assert.equal(pp.typedAppend('600.5×', '.', 'rect'), '600.5×.');
  assert.equal(pp.typedAppend('600×400', '.', 'rect'), '600×400.');
  // w fazie grubości 'x' nie jest sepARATem wymiarów
  assert.equal(pp.typedAppend('22', 'x', 'extrude'), '22');
  assert.equal(pp.typedAppend('', 'x', 'rect'), '');
  // Backspace
  assert.equal(pp.typedBackspace('600×40'), '600×4');
  assert.equal(pp.typedBackspace(''), '');
  assert.equal(pp.typedBackspace(null), '');
});

test('S341: ostatnio użyta grubość Ołówka (domyślnie 18 mm, zapis w localStorage)', () => {
  const empty = memStorage();
  assert.equal(pp.loadLastThickness(empty), 18);
  assert.equal(pp.saveLastThickness(22, empty), 22);
  assert.equal(empty.getItem(pp.STORAGE_KEY), '22');
  assert.equal(pp.loadLastThickness(empty), 22, 'kolejna płyta startuje z ostatnio użytą grubością');
  assert.equal(pp.saveLastThickness(999, empty), 100);
  assert.equal(pp.loadLastThickness(empty), 100);
  assert.equal(pp.loadLastThickness(memStorage({ [pp.STORAGE_KEY]: '0' })), 18, 'zero/śmieci -> 18');
  assert.equal(pp.loadLastThickness(memStorage({ [pp.STORAGE_KEY]: '18.5' })), 18.5);
  assert.equal(pp.loadLastThickness(memStorage({ [pp.STORAGE_KEY]: 'abc' })), 18);
  const broken = { getItem() { throw new Error('no'); }, setItem() { throw new Error('quota'); } };
  assert.equal(pp.loadLastThickness(broken), 18);
  assert.equal(pp.saveLastThickness(20, broken), 20, 'zablokowany storage nie wywala zapisu');
});

test('S341: i18n HUD Ołówka - klucze PL/EN i parytet', () => {
  const keys = ['pencil.hud.size', 'pencil.hud.sizeTyped', 'pencil.hud.thick', 'pencil.hud.thickTyped', 'pencil.hint.rect', 'pencil.hint.extrude'];
  for (const k of keys) {
    const pl = i18n.tIn(k, 'pl'), en = i18n.tIn(k, 'en');
    assert.ok(pl && pl !== k, k + ' PL');
    assert.ok(en && en !== k, k + ' EN');
    assert.notEqual(pl, en, k + ' PL != EN');
  }
  assert.match(i18n.tIn('pencil.hud.size', 'pl'), /\{w\}.*\{h\}/);
  assert.match(i18n.tIn('pencil.hud.thick', 'en'), /\{t\}/);
  assert.match(i18n.tIn('pencil.hint.extrude', 'pl'), /Esc/);
  assert.match(i18n.tIn('pencil.hint.rect', 'en'), /600×400/);
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
});

test('S341: interaction.js - podgląd bryły zamiast płaskiego prostokąta, fazy rect -> extrude', () => {
  const src = readInteractionSrc();
  assert.match(src, /import \{[^}]*extrudePlacement[^}]*\} from '\.\/pencil-pushpull\.js'/, 'import czystej logiki push/pull');
  for (const fn of ['loadLastThickness', 'saveLastThickness', 'dragThickness', 'parseDims', 'parseThickness', 'applyTypedDims', 'validRect', 'typedAppend', 'typedBackspace']) {
    assert.ok(new RegExp('import \\{[^}]*\\b' + fn + '\\b').test(src), 'import ' + fn);
  }
  assert.match(src, /new THREE\.BoxGeometry\(1, 1, 1\)/, 'bryła podglądu (box)');
  assert.match(src, /pencilSolid\.scale\.set\(Math\.max\(pl\.width, 1\), Math\.max\(pl\.height, 1\), pl\.thickness\)/, 'skalowanie bryły do W×H×grubość');
  assert.match(src, /pencilSolid\.position\.set\(pl\.position\.x, pl\.position\.y, pl\.position\.z\)/, 'bryła rośnie wzdłuż normalnej');
  // start sesji: domyślna grubość = ostatnio użyta, faza prostokąta
  assert.match(src, /pencil = \{ cam, plane, normal, u: basis\.u, v: basis\.v, q, start, end: start\.clone\(\), cands, snapped: !!snapped, thickness: loadLastThickness\(\), phase: 'rect', typed: '', drag: null \}/);
  // po puszczeniu prostokąta NIE tworzymy od razu płyty - wchodzimy w fazę push/pull
  assert.match(src, /if \(pencil\.phase === 'rect'\) \{ startExtrudePhase\(\); return; \}/);
  const up = src.slice(src.indexOf('export function onPointerUp(e)'), src.indexOf('export function onPointerUp(e)') + 900);
  assert.match(up, /pencil\.drag = null;\s*finishPencil\(\);/, 'puszczenie w fazie bryły zatwierdza płytę');
  assert.match(src, /function startExtrudePhase\(\)/, 'funkcja przejścia w fazę bryły');
  assert.match(src, /pencil\.phase = 'extrude';/);
  assert.match(src, /pencil\.thickness = clampThickness\(pencil\.thickness \|\| loadLastThickness\(\)\)/);
  // commit: grubość z sesji, zapis ostatnio użytej
  const fp = src.slice(src.indexOf('function finishPencil()'), src.indexOf('export function onPointerDown'));
  assert.match(fp, /extrudePlacement\(\{ start: p\.start, u: p\.u, v: p\.v, normal: p\.normal, du, dv, thickness: p\.thickness \}\)/);
  assert.match(fp, /saveLastThickness\(t\)/);
assert.ok(fp.includes('store.setMultiSelect([el.id])') && fp.includes("switchTool('move')"), 'S420: nowa plyta auto-select + powrot na Przesun');
});

test('S341: interaction.js - przeciąganie grubości, wpisywanie liczb i W×H, HUD, Esc anuluje', () => {
  const src = readInteractionSrc();
  // push/pull: LPM w fazie bryły startuje przeciąganie, ruch liczy grubość z ekranowego wektora normalnej
  assert.match(src, /if \(store\.tool === 'pencil' && pencil && pencil\.phase === 'extrude'\) \{\s*pencil\.drag = \{ startX: e\.clientX, startY: e\.clientY, startThickness: pencil\.thickness, moved: false, axis: pencilDragAxis\(pencil\) \};/);
  assert.match(src, /pencil\.thickness = dragThickness\(pencil\.drag\.startThickness, dx, dy, pencil\.drag\.axis\.x, pencil\.drag\.axis\.y\)/);
  assert.match(src, /function pencilDragAxis\(p\)/);
  assert.match(src, /addScaledVector\(p\.normal, THICKNESS_AXIS_MM\)/);
  // HUD na żywo: W×H w fazie prostokąta, grubość po puszczeniu
  assert.match(src, /function updatePencilHud\(w, h\)/);
  assert.match(src, /fillTpl\('pencil\.hud\.size', \{ w: store\.round\(w, 1\), h: store\.round\(h, 1\) \}\)/);
  assert.match(src, /fillTpl\('pencil\.hud\.thick', \{ t: store\.round\(pencil\.thickness, 1\) \}\)/);
  assert.match(src, /fillTpl\('pencil\.hud\.thickTyped', \{ v: typed \}\)/);
  assert.match(src, /i18nText\('pencil\.hint\.rect'\)/);
  assert.match(src, /i18nText\('pencil\.hint\.extrude'\)/);
  assert.match(src, /pencilHud\.id = 'pencil-hud'/);
  // Enter: w fazie prostokąta wpisane W×H (np. 600×400), w fazie bryły wpisana grubość
  assert.match(src, /function applyPencilEnter\(\)/);
  assert.match(src, /const dims = parseDims\(pencil\.typed\)/);
  assert.match(src, /const t = parseThickness\(pencil\.typed\)/);
  assert.match(src, /pencil\.end\.copy\(pencil\.start\)\.addScaledVector\(pencil\.u, signed\.du\)\.addScaledVector\(pencil\.v, signed\.dv\)/);
  // Esc / Backspace / cyfry / x przechwytywane zanim zadziała skrót globalny (np. X = Rozciągnij, Backspace = usuń)
  assert.match(src, /function handlePencilKey\(e\)/);
  assert.match(src, /if \(k === 'Escape'\) \{ cancelPencil\(\); return true; \}/);
  assert.match(src, /if \(k === 'Backspace'\) \{ pencil\.typed = typedBackspace\(pencil\.typed\); updatePencilPreview\(\); return true; \}/);
  assert.match(src, /if \(k === 'Enter'\) \{ applyPencilEnter\(\); return true; \}/);
  assert.match(src, /pencil\.phase === 'rect' && \/\^\[xX×\*\]\$\/\.test\(k\) && pencil\.typed/);
  assert.match(src, /e\.stopImmediatePropagation\(\)/, 'klawisze Ołówka nie wywołują skrótów narzędzi');
  assert.match(src, /function cancelPencil\(\)/);
  assert.match(src, /export function clearMeasure\(\) \{[^}]*cancelPencil\(\); \}/, 'zmiana narzędzia / Esc czyści sesję Ołówka');
  // faza prostokąta nadal śledzi mysz i snap (narożniki/środki krawędzi)
  // S362: snap na płaszczyźnie przez resolvePlaneSnap (narożnik / prowadnica / przecięcie prowadnic)
  assert.match(src, /const res = resolvePlaneSnap\(p, pencil\.plane, pencil\.normal, pencil\.cands, wpp \* 12\);/);
  assert.match(src, /pencil\.end\.copy\(res\.point\);/);
});

test('S341: manifest SW zawiera nowy moduł pencil-pushpull.js; limity app/scene bez zmian', () => {
  const sw = read('public/sw.js');
  assert.match(sw, /"\.\/js\/pencil-pushpull\.js"/, 'sw.js precache modułu');
  const appLines = readAppSrc().split('\n').length;
  const sceneLines = read('public/js/scene.js').split('\n').length;
  assert.ok(appLines < 5400, 'app.js ' + appLines + ' linii');
  assert.ok(sceneLines < 5450, 'scene.js ' + sceneLines + ' linii');
});
