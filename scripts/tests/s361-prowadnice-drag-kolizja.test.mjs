// S361: magnes do prowadnic przy przeciaganiu plyt/mebli + kotwiczenie offsetu na podlodze (fałszywy colliding).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as THREE from 'three';
import * as i18n from '../../public/js/i18n.js';
import * as guides from '../../public/js/guides.js';
import * as po from '../../public/js/panel-offset.js';
import * as store from '../../public/js/store.js';
import * as geom from '../../public/js/scene-geometry.js';
import { readInteractionSrc } from './interaction-src.mjs';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= (eps == null ? 0.01 : eps), (msg || '') + ': ' + a + ' != ' + b);
const INTERACTION = readInteractionSrc();
const GUIDES = read('public/js/guides.js');
const PANEL_OFFSET = read('public/js/panel-offset.js');
const SCENE = read('public/js/scene.js');
const APP = readAppSrc();

function boxAt(x0, y0, z0, x1, y1, z1) {
  return { min: { x: x0, y: y0, z: z0 }, max: { x: x1, y: y1, z: z1 } };
}

test('S361: snapBoxToGuides — naroznik/krawedz bryly przyciaga sie do prowadnicy osiowej', () => {
  const gz = guides.createGuide({ id: 'gz', type: 'axis', origin: { x: 0, y: 0, z: 0 }, axis: 'z' });
  // plyta 100x100x18, lewy narożnik 4 mm od prowadnicy x=0 (prowadnica wzdluz Z)
  const box = boxAt(4, 0, -9, 104, 100, 9);
  const s = guides.snapBoxToGuides(box, [gz], { axes: ['x', 'z'], threshold: 10 });
  assert.ok(s && s.snapped, 'snap znaleziony');
  assert.equal(s.guideId, 'gz');
  assert.ok(Math.abs(s.distance - 4) < 0.01, 'odleglosc 4 mm: ' + s.distance);
  assert.ok(Math.abs(s.dx + 4) < 0.01, 'poprawka dx = -4: ' + s.dx);
  assert.ok(Math.abs(s.dz) < 0.01, 'bez zmiany Z (prowadnica rownolegla do ruchu)');
  assert.ok(Math.abs(s.dy) < 0.01, 'bez zmiany Y');
  // po dodaniu poprawki naroznik lezy na prowadnicy
  const cp = guides.closestPointOnGuide(gz, { x: s.from.x + s.dx, y: s.from.y + s.dy, z: s.from.z + s.dz });
  near(cp.x, s.from.x + s.dx, 0.01);
  near(cp.z, s.from.z + s.dz, 0.01);

  assert.equal(guides.snapBoxToGuides(box, [gz], { axes: ['x', 'z'], threshold: 3 }), null, 'poza progiem 3 mm — brak snapu');
});

test('S361: snapBoxToGuides — tylko dozwolone osie ruchu, prowadnica offset i wybor najblizszej', () => {
  const gy = guides.createGuide({ id: 'gy', type: 'axis', origin: { x: 0, y: 0, z: 0 }, axis: 'y' });
  // narożnik (4, 0, -6) wzgledem prowadnicy wzdluz Y wymaga dx=-4 i dz=+6 (dist ~7.2)
  const box = boxAt(4, 0, -15, 104, 10, -6);
  const both = guides.snapBoxToGuides(box, [gy], { axes: ['x', 'z'], threshold: 10 });
  assert.ok(both && both.snapped, 'w plaszczyznie XZ da sie dojsc do prowadnicy');
  assert.ok(Math.abs(both.dx + 4) < 0.01 && Math.abs(both.dz - 6) < 0.01, 'dx/dz poprawki: ' + both.dx + ',' + both.dz);
  assert.equal(guides.snapBoxToGuides(box, [gy], { axes: ['x'], threshold: 10 }), null, 'oś Z zablokowana — nie da sie dopasowac');

  // prowadnica z offsetu (rownolegla do krawedzi Y, 120 mm od niej): plyta 8 mm obok
  const off = guides.createGuide({ id: 'go', type: 'offset', origin: { x: 120, y: 0, z: 0 }, dir: { x: 0, y: 1, z: 0 }, offset: 120 });
  assert.equal(off.type, 'offset');
  const nearBox = boxAt(112, 0, 0, 212, 100, 18);
  const so = guides.snapBoxToGuides(nearBox, [off], { axes: ['x', 'z'], threshold: 12 });
  assert.ok(so && so.snapped && so.guideId === 'go', 'offset prowadnica lapie krawedz');
  assert.ok(Math.abs(so.dx - 8) < 0.01, 'dociaga o +8 mm do x=120: ' + so.dx);

  // dwie prowadnice: wygrywa najblizsza
  const g1 = guides.createGuide({ id: 'g1', type: 'axis', origin: { x: 0, y: 0, z: 0 }, axis: 'z' });
  const g2 = guides.createGuide({ id: 'g2', type: 'axis', origin: { x: 1, y: 0, z: 0 }, axis: 'z' });
  const s2 = guides.snapBoxToGuides(boxAt(4, 0, -9, 104, 100, 9), [g1, g2], { axes: ['x', 'z'], threshold: 10 });
  assert.equal(s2.guideId, 'g2', 'blizsza prowadnica wygrywa');

  // bryla "THREE.Box3-podobna" (min/max z wektorami) tez dziala
  const tb = new THREE.Box3(new THREE.Vector3(4, 0, -9), new THREE.Vector3(104, 100, 9));
  const st = guides.snapBoxToGuides(tb, [g1], { axes: ['x', 'z'], threshold: 10 });
  assert.ok(st && st.snapped);
  // brak prowadnic / zerowy prog
  assert.equal(guides.snapBoxToGuides(box, [], { axes: ['x', 'z'], threshold: 10 }), null);
  assert.equal(guides.snapBoxToGuides(box, [g1], { axes: ['x', 'z'], threshold: 0 }), null);
});

test('S361: integracja drag — guideBox0, snapBoxToGuides, priorytet najblizszego jak w Olowku, HUD', () => {
  assert.match(INTERACTION, /import \{[^}]*snapBoxToGuides[^}]*\} from '\.\/guides\.js'/, 'import snapBoxToGuides');
  assert.match(INTERACTION, /drag\.guideBox0 = box0;/, 'bryla startowa zapisana dla magnesu prowadnic');
  assert.match(INTERACTION, /guideBox0\.clone\(\)\.translate\(new THREE\.Vector3\(sdx, sdy, sdz\)\)/, 'bryla przesuwana o aktualna delte');
  assert.match(INTERACTION, /snapBoxToGuides\(boxNow, gList, \{ axes: gAxes, threshold \}\)/, 'uzywa czystej logiki z guides.js');
  assert.match(INTERACTION, /store\.snapEnabled && !e\.altKey && store\.showGuides !== false && drag\.guideBox0/, 'respektuje przelacznik przyciagania i widocznosc prowadnic');
  // S472: wspolny priorytet snapow — prowadnica > magnes (płyty/ściana) > siatka, jeden score px
  assert.match(INTERACTION, /const chosenSnap = \(typeof resolveSnap === 'function'\) \? resolveSnap\(snapCands, \{ tolPx: 1000 \}\) : null/, 'S472: drag wybiera snap przez snap-core');
  assert.match(INTERACTION, /type: 'guide', kind: 'guide', delta:/, 'S472: kandydat prowadnicy w drag');
  assert.match(INTERACTION, /magnetGuideCtl\.update\(\{ lines, points \}, \{ snapped: true, contact: false, labelKey: 'snap\.guide' \}/, 'HUD magnesu pokazuje prowadnice z etykieta snap.guide');
  assert.ok(GUIDES.includes('export function snapBoxToGuides') && GUIDES.includes('closestPointOnGuide(g, pt)'), 'guides.js wykorzystuje istniejace closestPointOnGuide');
  assert.ok(GUIDES.includes('export function boxGuidePoints'), 'punkty wnioskowania bryly (narozniki, krawedzie, lica)');
});

test('S361: offset na płycie stojącej na podłodze — płyta nie wchodzi w podłogę (fałszywe colliding/outOfRoom)', () => {
  // płyta próbna 600x400x18 stoi na podłodze (środek y=200) — jak z dialogu „Nowa płyta”
  const el = store.newPanel({ width: 600, height: 400, thickness: 18, transform: { x: 100, y: 200, z: 300, rx: 0, ry: 0, rz: 0 } });
  const before = po.panelWorldYRange(el);
  near(before.minY, 0, 0.01, 'przed offsetem doł na podłodze');
  // stary applyPanelOffset: środek bez zmian -> doł -12 mm (detectCollisions: min.y < -eps => outOfRoom => czerwona)
  const probe = JSON.parse(JSON.stringify(el));
  po.applyPanelOffset(probe, 12);
  assert.ok(po.panelWorldYRange(probe).minY < -1, 'surowy offset +12 wchodzi 12 mm w podłogę (przyczyna fałszywej kolizji)');

  // narzędzie F (S361): applyPanelOffsetGrounded zachowuje podparcie
  const res = po.applyPanelOffsetGrounded(el, 12);
  assert.equal(res.ok, true);
  assert.equal(el.width, 624);
  assert.equal(el.height, 424);
  near(el.transform.y, 212, 0.01, 'środek podniesiony o 12 mm');
  near(po.panelWorldYRange(el).minY, 0, 0.01, 'doł nadal na podłodze — brak outOfRoom/czerwonego');
  near(el.transform.x, 100, 0.01);
  near(el.transform.z, 300, 0.01);
  assert.ok(res.floorLift > 11.9, 'raportowany lift');

  // z małym ujemnym offsetem płyta też zostaje na podłodze (nie unosi sie nad nią)
  const el2 = store.newPanel({ width: 600, height: 400, thickness: 18, transform: { x: 0, y: 200, z: 0, rx: 0, ry: 0, rz: 0 } });
  po.applyPanelOffsetGrounded(el2, -10);
  assert.equal(el2.width, 580);
  assert.equal(el2.height, 380);
  near(po.panelWorldYRange(el2).minY, 0, 0.01);
  near(el2.transform.y, 190, 0.01);

  // płyta wisząca (nie na podłodze) — środek bez zmian
  const hang = store.newPanel({ width: 600, height: 400, thickness: 18, transform: { x: 0, y: 1200, z: 0, rx: 0, ry: 0, rz: 0 } });
  po.applyPanelOffsetGrounded(hang, 12);
  near(hang.transform.y, 1200, 0.01, 'wisząca płyta nie jest podnoszona');
  near(po.panelWorldYRange(hang).minY, 988, 0.01);

  // obrócona płyta stojąca na podłodze — kotwiczenie liczy realny zakres Y
  const rot = store.newPanel({ width: 600, height: 400, thickness: 18, transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0.3 } });
  const rr = po.panelWorldYRange(rot);
  rot.transform.y = -rr.minY;
  near(po.panelWorldYRange(rot).minY, 0, 0.05);
  po.applyPanelOffsetGrounded(rot, 12);
  near(po.panelWorldYRange(rot).minY, 0, 0.05, 'po offsecie obrócona płyta dalej stoi na podłodze');
});

test('S361: źródła — czysta logika panel-offset i odświeżane bbox kolizji po offsetcie', () => {
  assert.ok(PANEL_OFFSET.includes('export function panelWorldYRange') && PANEL_OFFSET.includes('export function anchorPanelOnFloor') && PANEL_OFFSET.includes('export function applyPanelOffsetGrounded'));
  assert.match(INTERACTION, /const floorBefore = panelWorldYRange\(el\);/);
  assert.match(INTERACTION, /applyPanelOffset\(el, d\);[\s\S]{0,160}anchorPanelOnFloor\(el, floorBefore\.minY\)/, 'commitOffset kotwiczy płyte na podłodze');
  // detectCollisions liczy bryły na świeżo z elementGroups po każdym buildScene (brak cache bbox)
  assert.match(SCENE, /const boxes = solids\.map\(\(e\) => \(\{ id: e\.id, box: bodyBox\(elementGroups\.get\(e\.id\)\)/, 'bbox kolizji liczony z aktualnych grup');
  assert.ok(SCENE.includes('if (detectCollisions()) {') && SCENE.includes('yield* addElements();'), 'buildScene przelicza kolizje po przebudowie elementów');
});

test('S361: i18n PL/EN — snap.guide i parytet', () => {
  const pl = i18n.tIn('snap.guide', 'pl'), en = i18n.tIn('snap.guide', 'en');
  assert.equal(pl, 'Przyciągnięto: linia pomocnicza');
  assert.equal(en, 'Snapped: guide line');
  assert.equal(i18n.checkI18nParity().ok, true, 'parytet PL/EN');
  i18n.setLang('pl');
  assert.equal(i18n.t('snap.guide'), 'Przyciągnięto: linia pomocnicza');
  i18n.setLang('en');
  assert.equal(i18n.t('snap.guide'), 'Snapped: guide line');
  i18n.setLang('pl');
});

test('S361: Wytnij — klik w dziurę trafia w płytę pod spodem, lity fragment nadal zaznaczalny (potwierdzenie)', () => {
  const el = { id: 'p-cut', type: 'panel', width: 600, height: 400, thickness: 18, cuts: [[[-50, -50], [50, -50], [50, 50], [-50, 50]]] };
  const g = geom.cutoutPanelGeometry(el);
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  mesh.updateMatrixWorld(true);
  const hit = (x, y) => new THREE.Raycaster(new THREE.Vector3(x, y, 200), new THREE.Vector3(0, 0, -1)).intersectObject(mesh, false).length > 0;
  assert.equal(hit(0, 0), false, 'środek wycięcia to dziura — promień przelatuje');
  assert.equal(hit(200, 0), true, 'lity fragment płyty nadal łapie promień');
  // płyta jako całość (jeden mesh z elId) — każdy trafiony fragment należy do tej samej płyty
  assert.ok(SCENE.includes('g.traverse((o) => { if (o.isMesh) o.userData.elId = el.id; });'), 'mesh płyty z wycięciem ma to samo elId — zaznaczenie działa');
});

test('S361: limity plików', () => {
  assert.ok(APP.split(/\r?\n/).length < 5400, 'app.js < 5400 linii');
  assert.ok(SCENE.split(/\r?\n/).length < 5450, 'scene.js < 5450 linii');
});
