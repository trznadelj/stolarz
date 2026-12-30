// S496: WOW pack — okap downdraft, zlew farmhouse (belfast), kratka wentylacyjna scienna jako elementy katalogu
// Dodaj (proceduralne, bez plikow GLB), z ikona/opisem/wymiarami; BOM/DRC bez zmian (dekor/AGD).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as decorations from '../../public/js/decorations.js';
import * as appliances from '../../public/js/appliances.js';
import * as bom from '../../public/js/bom.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');

function makeEl(dec) {
  return {
    id: 'x-' + dec.id, type: 'appliance', appliance: dec.proc, name: i18n.t(dec.labelKey),
    materialId: (store.state.materials[0] && store.state.materials[0].id) || 'm-white18', grain: 0,
    width: dec.width, height: dec.height, depth: dec.depth,
    transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }
  };
}
function groupFor(dec) {
  const g = new THREE.Group();
  appliances.applianceGroup(makeEl(dec), g);
  g.updateMatrixWorld(true);
  return g;
}

test('S496: katalog Dodaj — 3 nowe pozycje z kategoria, ikona, opisem (PL/EN) i wymiarami', () => {
  resetStore(store);
  i18n.setLang('pl');
  const specs = [
    ['okap-downdraft', 'appliances', 'hood-downdraft'],
    ['zlew-farmhouse', 'appliances', 'sink-farmhouse'],
    ['kratka-wentylacyjna-scienna', 'install', 'vent-grille-wall']
  ];
  for (const [id, cat, proc] of specs) {
    const d = decorations.decorationById(id);
    assert.ok(d, 'katalog: ' + id);
    assert.equal(d.cat, cat, id + ': kategoria ' + cat);
    assert.equal(d.proc, proc, id + ': proceduralny (bez GLB)');
    assert.ok(!d.model, id + ': bez zewnetrznego pliku modelu');
    assert.ok(d.icon && String(d.icon).length > 0, id + ': ikona fallback');
    assert.ok(d.labelKey && d.labelKey !== id, id + ': klucz opisu');
    assert.ok(d.width > 0 && d.height > 0 && d.depth > 0, id + ': wymiary');
    assert.ok(d.keywords && d.keywords.length > 5, id + ': slowa kluczowe (szukajka)');
    assert.ok(decorations.categoryDecorationList(cat).some((x) => x.id === id), id + ': widoczny w kategorii ' + cat);
    const pl = i18n.tIn(d.labelKey, 'pl'), en = i18n.tIn(d.labelKey, 'en');
    assert.ok(pl && pl !== d.labelKey, id + ': opis PL');
    assert.ok(en && en !== d.labelKey, id + ': opis EN');
  }
  assert.match(i18n.tIn('dec.okapDowndraft', 'pl'), /downdraft/i);
  assert.match(i18n.tIn('dec.okapDowndraft', 'en'), /Downdraft/i);
  assert.match(i18n.tIn('dec.zlewFarmhouse', 'pl'), /farmhouse|belfast/i);
  assert.match(i18n.tIn('dec.zlewFarmhouse', 'en'), /Farmhouse|Belfast/);
  assert.match(i18n.tIn('dec.kratkaWentylacyjnaScienna', 'pl'), /kratka.*ścienna/i);
  assert.match(i18n.tIn('dec.kratkaWentylacyjnaScienna', 'en'), /Wall ventilation/i);
  assert.ok(i18n.checkI18nParity().ok, 'parytet i18n PL/EN');
  // wymiary w rozsadnych granicach katalogowych
  assert.equal(decorations.decorationById('okap-downdraft').width, 900);
  assert.equal(decorations.decorationById('zlew-farmhouse').width, 600);
  assert.equal(decorations.decorationById('kratka-wentylacyjna-scienna').width, 200);
  assert.equal(decorations.decorationById('kratka-wentylacyjna-scienna').wallMount, true, 'kratka montowana na scianie');
});

test('S496: geometria proceduralna — downdraft (wysuwany panel), zlew farmhouse (fartuch z przodu), kratka scienna (zaluzja)', () => {
  resetStore(store);
  i18n.setLang('pl');
  // 1) okap downdraft
  const dd = decorations.decorationById('okap-downdraft');
  const gD = groupFor(dd);
  assert.ok(gD.userData.downdraft && gD.userData.downdraft.extended === true, 'downdraft: panel wysuniety');
  const boxD = new THREE.Box3().setFromObject(gD);
  assert.ok(boxD.max.y <= dd.height + 1 && boxD.max.y >= dd.height * 0.85, 'downdraft: wysokosc ~' + dd.height + ' (max.y=' + boxD.max.y.toFixed(1) + ')');
  assert.ok(Math.abs((boxD.max.x - boxD.min.x) - dd.width) < dd.width * 0.08, 'downdraft: szerokosc ~' + dd.width);
  let panelH = 0; gD.traverse((o) => { if (o.isMesh && o.material && o.material.transmission !== undefined) panelH++; });
  assert.ok(gD.children.filter((o) => o.isMesh).length >= 8, 'downdraft: korpus + panel + listwa + szczeliny (' + gD.children.length + ')');
  // 2) zlew farmhouse — fartuch ceramiczny widoczny z przodu, ponizej blatu
  const sf = decorations.decorationById('zlew-farmhouse');
  const gS = groupFor(sf);
  const apron = []; gS.traverse((o) => { if (o.userData && o.userData.sinkPart === 'apron') apron.push(o); });
  assert.equal(apron.length, 1, 'farmhouse: fartuch z przodu');
  const boxS = new THREE.Box3().setFromObject(gS);
  assert.ok(Math.abs(boxS.max.z - sf.depth / 2) < 2, 'farmhouse: fartuch na lica frontu (z=' + boxS.max.z.toFixed(1) + ')');
  const ab = new THREE.Box3().setFromObject(apron[0]);
  assert.ok(ab.min.y <= -160, 'farmhouse: fartuch widoczny ponizej blatu (min.y=' + ab.min.y.toFixed(1) + ')');
  assert.ok(Math.abs((ab.max.x - ab.min.x) - sf.width) < 1, 'farmhouse: fartuch na cala szerokosc');
  assert.ok(apron[0].material && apron[0].material.roughness < 0.4, 'farmhouse: ceramiczny polysk');
  assert.ok(gS.userData.sink && gS.userData.sink.type === 'farmhouse' && gS.userData.sink.apron === true, 'farmhouse: metadane');
  const parts = {}; gS.traverse((o) => { if (o.userData && o.userData.sinkPart) parts[o.userData.sinkPart] = (parts[o.userData.sinkPart] || 0) + 1; });
  assert.ok((parts.basin || 0) + (parts['basin-bottom'] || 0) >= 4, 'farmhouse: misa (dno + sciany)');
  assert.ok((parts.drain || 0) >= 2, 'farmhouse: odplyw');
  // 3) kratka wentylacyjna scienna
  const kg = decorations.decorationById('kratka-wentylacyjna-scienna');
  const gK = groupFor(kg);
  assert.equal(gK.userData.ventType, 'wall', 'kratka: typ scienny');
  const vp = {}; gK.traverse((o) => { if (o.userData && o.userData.ventPart) vp[o.userData.ventPart] = (vp[o.userData.ventPart] || 0) + 1; });
  assert.equal(vp.frame, 4, 'kratka: ramka 4 boki');
  assert.ok((vp.slat || 0) >= 4, 'kratka: zaluzja pozioma (' + (vp.slat || 0) + ' listew)');
  assert.equal(vp.screw, 4, 'kratka: 4 sruby');
  assert.ok(vp.divider === 1, 'kratka: pionowy dzielnik');
  const boxK = new THREE.Box3().setFromObject(gK);
  assert.ok(Math.abs((boxK.max.x - boxK.min.x) - kg.width) < 1, 'kratka: szerokosc ' + kg.width);
  assert.ok(Math.abs((boxK.max.y - boxK.min.y) - kg.height) < 1, 'kratka: wysokosc ' + kg.height);
});

test('S496: BOM/DRC bez zmian — nowe pozycje sa dekor/AGD (type appliance), nie wchodza do plyt/okuc', () => {
  resetStore(store);
  i18n.setLang('pl');
  store.state.elements = [];
  store.state.groups = [];
  const mat = store.state.materials[0].id;
  const panel = store.newPanel({ name: 'Blat', width: 800, height: 600, thickness: 18, materialId: mat, grain: 0 });
  panel.transform = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
  store.state.elements.push(panel);
  const idsBefore = new Set(store.state.elements.map((e) => e.id));
  const b0 = JSON.stringify(bom.computeBOM(idsBefore));
  for (const id of ['okap-downdraft', 'zlew-farmhouse', 'kratka-wentylacyjna-scienna']) {
    const dec = decorations.decorationById(id);
    const el = makeEl(dec);
    assert.equal(el.type, 'appliance', id + ': AGD/dekor (nie płyta)');
    store.state.elements.push(el);
  }
  const idsAfter = new Set(store.state.elements.map((e) => e.id));
  const b1 = JSON.stringify(bom.computeBOM(idsAfter));
  assert.equal(b1, b0, 'BOM plyt/okuc identyczny po dodaniu 3 nowych AGD');
  const WOW_SRC = read('public/js/appliances-wow.js');
  assert.ok(WOW_SRC.includes("app === 'sink-farmhouse'") && WOW_SRC.includes("app === 'hood-downdraft'") && WOW_SRC.includes("app !== 'vent-grille-wall'"), 'appliances-wow.js: 3 buildery proceduralne');
  assert.ok(read('public/js/appliances.js').includes("buildWowPackAppliance(el, g)") && read('public/js/appliances.js').includes("from './appliances-wow.js'"), 'appliances.js: podpiete buildWowPackAppliance');
  assert.ok(read('public/js/appliances.js').split(/\r?\n/).length < 3150, 'appliances.js < 3150 linii');
  assert.ok(read('public/js/decorations.js').includes("id: 'okap-downdraft'") && read('public/js/decorations.js').includes("id: 'zlew-farmhouse'") && read('public/js/decorations.js').includes("id: 'kratka-wentylacyjna-scienna'"), 'decorations.js: 3 wpisy katalogu');
});
