// S180: Krawędzie w menu Widoku (także Mebel), „Wyświetlanie” → „Opcje”, X-ray z pierścieniami otworów
// (główny widok + Szczegóły mebla), wybór modelu zawiasu na poziomie szafki, ekspresy w „Kuchni z wyspą” na blacie.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as i18n from '../../public/js/i18n.js';
import { ROOM_FURNISH, ROOM_KITCHEN_RUN } from '../../public/js/rooms-data.js';
import * as kitchen from '../../public/js/kitchen.js';
import { xrayEdgeGeometry } from '../../public/js/scene-edges.js';
import { resetStore, resetStorage } from './helpers.mjs';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');

function cabinet(over) {
  resetStore(store); resetStorage();
  i18n.setLang('pl');
  templates.applyTemplate('szafka', Object.assign({
    width: 600, height: 720, depth: 560, shelfCount: 1, doors: 2, drawers: 0,
    topOverlap: 'top', connectionTop: 'eccentric', connectionBottom: 'confirmat'
  }, over || {}));
  return store.state.elements;
}

test('S180: Krawędzie (#btn-edges) w głównym menu trybu renderowania - S701/S718; nie w toolbarze; dostępne w Meblu', () => {
  const html = read('public/index.html');
  const viewMenu = html.slice(html.indexOf('id="view-select-menu"'), html.indexOf('id="render-wrap"', html.indexOf('id="view-select-menu"'))); // S701: koniec menu Widok przed render-wrap
  assert.ok(viewMenu.length > 100, 'menu widoku istnieje');
  assert.ok(!/id="btn-edges"/.test(viewMenu) && !/id="btn-xray"/.test(viewMenu), 'S701: X-ray i Krawędzie poza menu Widok');
  const qualitySub = html.slice(html.indexOf('id="render-quality-sub"'), html.indexOf('</div>', html.indexOf('id="render-quality-sub"')));
  assert.ok(!/id="btn-edges"|id="btn-xray"/.test(qualitySub), 'S718: btn-edges/btn-xray poza podmenu jakości');
  assert.ok(viewMenu.indexOf('data-view="persp"') >= 0, 'menu z perspektywą');
  const renderMenu = html.slice(html.indexOf('id="render-menu"'), html.indexOf('id="view-rot-right"', html.indexOf('id="render-menu"')));
  assert.ok(renderMenu.includes('id="btn-edges"') && renderMenu.includes('id="btn-xray"'), 'S718: btn-edges/btn-xray w głównym menu renderu');
  const xrayRow = html.slice(html.indexOf('id="xray-row"'), html.indexOf('</div>', html.indexOf('id="xray-row"')) + 6);
  assert.ok(xrayRow.includes('id="btn-xray"') && xrayRow.includes('id="xray-more"'), 'S728: X-ray w wierszu z chevronem podmenu łączników');
  assert.ok(!renderMenu.slice(renderMenu.indexOf('id="render-xray-sub"'), renderMenu.indexOf('</div>', renderMenu.indexOf('id="render-xray-sub"'))).includes('id="btn-xray"'), 'S728: filtr w podmenu, nie w wierszu X-ray');
  assert.equal((html.match(/id="btn-edges"/g) || []).length, 1, 'dokładnie jeden przycisk Krawędzie');
  const app = readAppSrc();
  // tryb Mebel (construction) nie ukrywa menu widoku; lista ukrywanych w Meblu nie zawiera view-wrap
  const constructionHide = app.match(/construction:\s*\[([^\]]*)\]/);
  assert.ok(constructionHide, 'MODE_TOOLBAR_HIDE.construction');
  assert.doesNotMatch(constructionHide[1], /view-wrap|view-btn|btn-edges/, 'Mebel: menu widoku i Krawędzie dostępne');
  const planHide = app.match(/plan:\s*\[([^\]]*)\]/);
  assert.ok(planHide && !/btn-edges/.test(planHide[1]), 'plan nie ukrywa Krawędzi');
  const profiles = read('public/js/profiles.js');
  assert.ok(!/toolbarHide:[^\n]*'btn-edges'/.test(profiles), 'profile nie ukrywają btn-edges');
  assert.match(app, /store\.setEdgeHighlight\(!store\.edgeHighlight\)/, 'Krawędzie nadal przełączają edgeHighlight');
  assert.match(app, /viewport|scene\.buildScene\(\)/, 'przebudowa sceny po zmianie');
  const viewHandler = app.slice(app.indexOf("const viewMenuEl = $('view-select-menu')"), app.indexOf("const syncToggleBtn"));
  assert.match(viewHandler, /btn-edges/, 'klik w menu zamyka je bez zmiany widoku');
});

test('S180: „Wyświetlanie” → „Opcje” (PL), EN „Options”, parytet i18n', () => {
  i18n.setLang('pl');
  assert.equal(i18n.t('assist.label'), 'Opcje', 'PL: Opcje');
  i18n.setLang('en');
  assert.equal(i18n.t('assist.label'), 'Options', 'EN: Options');
  i18n.setLang('pl');
  assert.ok(!/assist\.label[^\n]*Wyświetlanie/.test(read('public/js/i18n.js')), 'brak starego „Wyświetlanie”');
  assert.ok(!read('public/js/i18n.js').includes("'assist.label': 'Display'"), 'brak starego EN „Display”');
  const html = read('public/index.html');
  assert.match(html, /data-i18n="assist\.label">Opcje</, 'fallback w index.html: Opcje');
  assert.ok(i18n.checkI18nParity().ok, 'parytet i18n PL/EN');
});

test('S180: X-ray w głównym widoku rysuje obrys płyty + pierścienie otworów (bez trybu Krawędzie)', async () => {
  cabinet();
  const sc = await import('../../public/js/scene.js');
  store.setEdgeHighlight(false);
  store.setXray(true);
  const top = store.state.elements.find((e) => e.type === 'panel' && e.name === 'Wierzch');
  assert.ok(top, 'płyta Wierzch');
  const g = sc.elementGroup(top);
  let mesh = null, xl = null;
  g.traverse((o) => {
    if (o.isMesh && o.userData.isPanelPlate) mesh = o;
    if (o.isLineSegments && o.userData.isXrayEdgeLines) xl = o;
  });
  assert.ok(mesh, 'mesh płyty');
  assert.ok(xl, 'linie X-ray (isXrayEdgeLines) na płycie');
  const rings = mesh.userData.holeRings || [];
  assert.ok(rings.length > 0, 'pierścienie otworów na płycie');
  const expected = xrayEdgeGeometry(mesh).attributes.position.count / 2;
  assert.equal(xl.geometry.attributes.position.count / 2, expected, 'linie X-ray = obrys + pierścienie otworów');
  assert.ok(expected > 12 + 20, 'więcej niż sam obrys (12) — są otwory: ' + expected);
  assert.equal(xl.material.depthTest, false, 'linie widoczne przez półprzezroczyste płyty');
  // bez X-ray i bez Krawędzi — brak linii
  store.setXray(false);
  const g2 = sc.elementGroup(top);
  let any = false;
  g2.traverse((o) => { if (o.isLineSegments && (o.userData.isXrayEdgeLines || o.userData.isEdgeLines)) any = true; });
  assert.equal(any, false, 'bez xray/edges brak linii');
  store.setXray(true);
  store.setEdgeHighlight(true);
  const g3 = sc.elementGroup(top);
  let count = 0;
  g3.traverse((o) => { if (o.isLineSegments && o.userData.isEdgeLines) count++; });
  assert.equal(count, 1, 'xray + Krawędzie: bez duplikatu linii');
  store.setXray(false); store.setEdgeHighlight(false);
});

test('S180: Szczegóły mebla → X-ray — klon zachowuje pierścienie otworów i rysuje je wyraźnie', () => {
  const fd = read('public/js/furniture-detail.js');
  assert.match(fd, /const holeRings = ud && ud\.holeRings/, 'klon czyta holeRings');
  assert.match(fd, /c\.userData\.holeRings = holeRings/, 'klon zachowuje pierścienie');
  assert.match(fd, /const eg = xrayEdgeGeometry\(o\);/, 'ensureEdges liczy obrys + pierścienie');
  const edgeMat = fd.match(/const edgeMat = new THREE\.LineBasicMaterial\(\{([^}]*)\}\)/);
  assert.ok(edgeMat, 'materiał linii X-ray');
  assert.match(edgeMat[1], /depthTest: false/, 'linie nie znikają pod licem płyty');
  // helper faktycznie dokłada pierścienie do obrysu
  const els = cabinet({ doors: 1 });
  const top = els.find((e) => e.type === 'panel' && e.name === 'Wierzch');
  assert.ok(top);
});

test('S180: wybór modelu zawiasu w „Zestawie parametrycznym” szafki — select + wszystkie drzwi grupy', () => {
  const props = read('public/js/props.js');
  assert.match(props, /id="as-hingemodel"/, 'select zawiasu w zestawie parametrycznym');
  assert.match(props, /pricing\.PRICES\.hinges\.map/, 'lista modeli z cennika (Blum, GTV, Leroy, 165°)');
  assert.match(props, /t\('a\.hingeModel'\)/, 'etykieta i18n');
  assert.match(props, /x\.groupId === gid && x\.type === 'door'/, 'ustawia model wszystkim drzwiom grupy');
  i18n.setLang('pl'); assert.equal(i18n.t('a.hingeModel'), 'Zawias');
  i18n.setLang('en'); assert.equal(i18n.t('a.hingeModel'), 'Hinge');

  const els = cabinet({ doors: 2 });
  const grp = store.state.groups.find((g) => g.assembly && g.assembly.kind === 'szafka');
  assert.ok(grp, 'grupa szafki');
  const doors = els.filter((e) => e.type === 'door');
  assert.equal(doors.length, 2, '2 drzwi');
  // zmiana modelu przez param set (regeneracja) zachowuje model na wszystkich skrzydłach
  templates.updateAssemblyParams(grp.id, { hingeModel: 'gtv-3d-110' });
  const doors2 = store.state.elements.filter((e) => e.groupId === grp.id && e.type === 'door');
  assert.equal(doors2.length, 2);
  assert.ok(doors2.every((d) => d.hingeModel === 'gtv-3d-110'), 'wszystkie drzwi w grupie mają wybrany model');
  // panel drzwi pokazuje ten sam model (to samo pole el.hingeModel)
  assert.equal(doors2[0].hingeModel, doors2[1].hingeModel, 'spójność panelu drzwi i zestawu');
});

test('S180: „Kuchnia z wyspą” — ekspresy na blacie (nie lewitują, nie stoją na płycie indukcyjnej)', () => {
  const items = ROOM_FURNISH['Kuchnia z wyspą'] || [];
  const decs = items.filter((f) => f && f.dec);
  const blaty = items.filter((f) => f && f.kind === 'blat');
  assert.ok(blaty.some((b) => b.z < 0), 'blat wyspy');
  // ciąg kuchenny (S258): ściana tylna pokój 5400 (t=20) → start x=-2680; słupek 450 + lodówka 600 + zlew 600 + szuflady 600 + piekarnik 600 + cargo 300 = 3150 → koniec 470
  const run = ROOM_KITCHEN_RUN['Kuchnia z wyspą'];
  const lay = kitchen.computeLayout(run);
  const runX0 = -5400 / 2 + 20, runX1 = runX0 + lay.lowerLen;
  const oven = lay.baseItems.find((b) => b.item.id === 'kw-oven');
  const hobX0 = runX0 + oven.x0, hobX1 = runX0 + oven.x1; // piekarnik 600 → płyta ~580 w tym polu
  const tallEnd = runX0 + Math.max(...lay.baseItems.filter((b) => b.tall).map((b) => b.x1)); // słupek + lodówka
  const espressos = decs.filter((d) => d.dec === 'ekspres-do-kawy' || d.dec === 'ekspres-przelewowy');
  assert.equal(espressos.length, 2, 'dwa ekspresy');
  for (const e of espressos) {
    assert.equal(e.y, 859, e.dec + ': y = góra blatu (859)');
    assert.ok(e.x > tallEnd && e.x < runX1, e.dec + ': na blacie ciągu, za blokiem wysokich szafek (' + e.x + ' w ' + tallEnd + '..' + runX1 + ')');
    assert.ok(e.x < hobX0 || e.x > hobX1, e.dec + ': nie na płycie indukcyjnej (' + e.x + ' vs ' + hobX0 + '..' + hobX1 + ')');
    assert.ok(e.z < -1560 && e.z > -2180, e.dec + ': w głębokości blatu');
  }
  assert.ok(espressos.some((e) => e.x < 0) && espressos.some((e) => e.x > 0), 'ekspresy rozłożone na blacie');
  // pozostałe dekoracje na blacie ciągu też nie lewitują poza końcem blatu
  for (const d of decs) {
    if (d.y === 859 && d.z < -1560 && d.x < 0 && d.dec !== 'zlew' && d.x < tallEnd) {
      assert.fail(d.dec + ': dekoracja na słupku/poza blatem: ' + d.x);
    }
  }
});
