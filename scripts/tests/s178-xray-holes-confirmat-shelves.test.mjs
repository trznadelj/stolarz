// S178: X-ray z krawędziami otworów (pierścienie na licu/krawędzi + dno kieszeni), lepszy model 3D konfirmatu,
// półki na bolcach podpółkowych (BOM/SKU/cena/3D/krok), zawiasy z regulacją 3D (inne modele) + inset wiercenia Ø35.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as drilling from '../../public/js/drilling.js';
import * as bom from '../../public/js/bom.js';
import * as pricing from '../../public/js/pricing.js';
import * as shopping from '../../public/js/shopping.js';
import * as skus from '../../public/js/fitting-skus.js';
import * as i18n from '../../public/js/i18n.js';
import {
  holeRingsForPanel, ringsGeometry, xrayEdgeGeometry, edgeGeometry
} from '../../public/js/scene-edges.js';
import { buildAssemblySteps } from '../../public/js/assembly-steps.js';
import { buildDiagramParts } from '../../public/js/assembly-diagram.js';
import {
  buildLetters, buildFittings, fittingsHTML, fittingIconSVG, zoomForStep, renderIkeaStepSVG
} from '../../public/js/assembly-ikea.js';
import { resetStore, resetStorage } from './helpers.mjs';

const ROOT = new URL('../../', import.meta.url);

function cabinet(over) {
  resetStore(store);
  resetStorage();
  pricing.resetPriceOverrides();
  i18n.setLang('pl');
  templates.applyTemplate('szafka', Object.assign({
    width: 800, height: 720, depth: 560, shelfCount: 1, doors: 1, drawers: 0,
    topOverlap: 'top', connectionTop: 'eccentric', connectionBottom: 'confirmat'
  }, over || {}));
  return store.state.elements;
}

function panelMesh(els, name) {
  const el = els.find((e) => e.type === 'panel' && e.name === name);
  assert.ok(el, 'płyta: ' + name);
  return el;
}

function segments(g) {
  const p = g.attributes.position;
  const out = [];
  for (let i = 0; i < p.count; i += 2) {
    out.push({
      a: [p.getX(i), p.getY(i), p.getZ(i)],
      b: [p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1)]
    });
  }
  return out;
}

test('S178: X-ray — pierścienie krawędzi otworów (lico/krawędź + dno kieszeni), bez śmieci triangulacji', async () => {
  const els = cabinet();
  const sc = await import('../../public/js/scene.js');
  const top = panelMesh(els, 'Wierzch');
  const g = sc.elementGroup(top);
  let mesh = null;
  g.traverse((o) => { if (o.isMesh && o.userData.isPanelPlate) mesh = o; });
  assert.ok(mesh, 'mesh płyty w scenie');
  const rings = mesh.userData.holeRings;
  assert.ok(Array.isArray(rings) && rings.length > 0, 'userData.holeRings na płycie z otworami');
  const holes = drilling.connectorHolesForPanel(top, els);
  assert.equal(rings.length, holeRingsForPanel(holes, top.width, top.height, top.thickness).length, 'pierścienie z otworów connectorHolesForPanel');

  // otwory w licu: Ø5 (gwint) i Ø8 (kołki) — pierścień na licu + dno kieszeni (ślepe)
  const faceHoles = holes.filter((h) => Math.abs(h.dir[2]) > 0.75);
  assert.ok(faceHoles.some((h) => h.r === 2.5) && faceHoles.some((h) => h.r === 4), 'otwory Ø5 i Ø8 w licu wierzchu');
  assert.ok(rings.some((r) => Math.abs(r.c[2]) === top.thickness / 2 && r.r === 2.5), 'pierścień Ø5 na licu');
  assert.ok(rings.some((r) => Math.abs(r.c[2]) === top.thickness / 2 && r.r === 4), 'pierścień Ø8 na licu');
  assert.ok(rings.some((r) => Math.abs(r.c[2]) < top.thickness / 2 && r.r === 2.5), 'pierścień dna kieszeni Ø5 (wewnątrz płyty)');

  const eg = xrayEdgeGeometry(mesh);
  const segs = segments(eg);
  assert.equal(segs.length, 12 + rings.length * 20, 'obrys płyty (12) + 20 segmentów na każdy pierścień');
  // każdy dodatkowy segment leży na okręgu jednego z pierścieni (promień r, płaszczyzna normalnej)
  const ringSegs = segs.slice(12);
  let onRing = 0;
  for (const s of ringSegs) {
    const mid = [(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2, (s.a[2] + s.b[2]) / 2];
    const ok = rings.some((rg) => {
      const dx = mid[0] - rg.c[0], dy = mid[1] - rg.c[1], dz = mid[2] - rg.c[2];
      const dist = Math.hypot(dx, dy, dz);
      const along = Math.abs(dx * rg.n[0] + dy * rg.n[1] + dz * rg.n[2]);
      const rMid = rg.r * Math.cos(Math.PI / 20);
      return along < 1e-3 && Math.abs(dist - rMid) < 0.02;
    });
    if (ok) onRing++;
  }
  assert.ok(onRing > ringSegs.length * 0.9, 'segmenty pierścieni to czyste okręgi (bez przekątnych triangulacji): ' + onRing + '/' + ringSegs.length);

  // krawędź: tunel Ø8 i kieszeń Ø15 w boku (pierścień na krawędzi + wewnątrz)
  const side = panelMesh(els, 'Bok lewy');
  const sg = sc.elementGroup(side);
  let smesh = null;
  sg.traverse((o) => { if (o.isMesh && o.userData.isPanelPlate) smesh = o; });
  const srings = smesh.userData.holeRings;
  assert.ok(srings.length > 0, 'boki mają pierścienie otworów (Ø8 tunel, Ø15 kieszeń, Ø8 kołki)');
  assert.ok(srings.some((r) => r.r === 4 && Math.abs(r.n[1]) === 1), 'pierścień tunelu Ø8 w krawędzi boku (normalna Y)');
  assert.ok(srings.some((r) => r.r === 7.5 && Math.abs(r.n[2]) === 1), 'pierścień kieszeni Ø15 w licu boku');
  const seg = xrayEdgeGeometry(smesh);
  assert.ok(seg.attributes.position.count / 2 > 12 + srings.length * 20 - 1, 'X-ray boku: obrys + pierścienie otworów');

  // helper: płyta bez otworów nie dodaje pierścieni
  const base = new THREE.BoxGeometry(200, 100, 18);
  const plain = { isMesh: true, geometry: base, userData: { isPanelPlate: true, edgeSourceGeometry: base } };
  assert.equal(edgeGeometry(base).attributes.position.count, xrayEdgeGeometry(plain).attributes.position.count, 'bez otworów = sam obrys');
});

test('S178: model 3D konfirmatu — łeb stożkowy Ø9,5, gniazdo Hex 4, gruby gwint, szyjka i czubek', async () => {
  const els = cabinet();
  const conf = els.find((e) => e.type === 'confirmat');
  assert.ok(conf, 'konfirmat w szafce');
  const sc = await import('../../public/js/scene.js');
  const g = sc.elementGroup(conf);
  g.updateMatrixWorld(true);
  const meshes = [];
  g.traverse((o) => { if (o.isMesh) meshes.push(o); });

  const head = meshes.find((m) => m.userData.isConfirmatHead);
  assert.ok(head, 'łeb konfirmatu');
  const hp = head.geometry.parameters;
  assert.ok(Math.abs(hp.radiusTop - 4.75) < 0.01, 'łeb Ø9,5');
  assert.ok(hp.radiusTop > hp.radiusBottom, 'łeb stożkowy (szerszy przy licu)');
  assert.ok(head.position.z + hp.height / 2 <= 19.5 && head.position.z + hp.height / 2 > 18.5, 'łeb wpuszczony równo z licem (S176)');

  const socket = meshes.find((m) => m.userData.isConfirmatSocket);
  assert.ok(socket, 'gniazdo imbusowe w łbie');
  assert.equal(socket.geometry.parameters.radialSegments, 6, 'gniazdo sześciokątne (imbus)');
  assert.ok(socket.position.z > 15 && socket.position.z < 19.5, 'gniazdo wgłębione w łbie');
  const af = socket.geometry.parameters.radiusTop * 2 * Math.cos(Math.PI / 6);
  assert.ok(Math.abs(af - 4) < 0.01, 'gniazdo Hex 4 (w świetle 4 mm): ' + af);
  assert.ok(meshes.some((m) => m.userData.isConfirmatHeadTop), 'czoło łba z otworem Hex 4');

  const rings = meshes.filter((m) => m.userData.isConfirmatThreadRing);
  const core = meshes.find((m) => m.userData.isConfirmatCore);
  assert.ok(core && rings.length >= 8 && rings.length <= 10, 'rdzeń + zwoje grubego gwintu: ' + rings.length + ' pierścieni');
  assert.ok(rings.every((m) => m.geometry.type === 'CylinderGeometry'), 'zwoje gwintu to pierścienie walcowe');
  assert.ok(rings[0].geometry.parameters.radiusTop > core.geometry.parameters.radiusTop, 'zwoje wystają ponad rdzeń');
  assert.ok(meshes.some((m) => m.userData.isConfirmatNeck), 'szyjka pod łbem');
  assert.ok(meshes.some((m) => m.userData.isConfirmatTip), 'czubek śruby');
  assert.ok(g.userData.isConfirmat, 'grupa rozpoznana jako konfirmat');
  // stalowa/ciemna śruba, nie złoty walec
  assert.ok(head.material && head.material.color && head.material.color.getHex() !== 0xe0a33b, 'kolor stalowy/czarny');
});

test('S178: półki na bolcach podpółkowych — BOM/SKU/cena/wycena/lista zakupów, brak kołków w półce, bolce 3D', async () => {
  const els = cabinet({ shelfCount: 1 });
  const shelf = els.find((e) => drilling.isShelfPanel(e));
  assert.ok(shelf, 'półka w szafce');
  assert.equal(shelf.name, 'Półka');
  // półka nie ma otworów (nie wierci się jej; bez kołków/konfirmatów)
  const b = bom.computeBOM();
  const row = b.rows.find((r) => r.elId === shelf.id);
  assert.equal(row.holes.length, 0, 'półka bez otworów/kołków');

  assert.equal(b.hardware.shelfPin, 4, '4 bolce podpółkowe na 1 półkę');
  assert.equal(b.hardware.dowel, 8, 'kołki tylko do mimośrodów (nie do półki)');
  assert.equal(skus.hardwareSku('shelfPin'), 'belmeb-bolec-polkowy');
  assert.equal(skus.fittingSku('shelfPin'), 'belmeb-bolec-polkowy');
  assert.equal(pricing.PRICES.hardware.shelfPin, 0.25, 'cena bolca 0,25 zł/szt.');
  assert.equal(pricing.defaultPriceFor('hardware', 'shelfPin'), 0.25);

  const html = bom.bomHTML(false);
  assert.ok(html.includes('Bolec podpółkowy (podpórka)'), 'BOM HTML: nazwa bolca');
  assert.ok(html.includes('belmeb-bolec-polkowy'), 'BOM HTML: SKU bolca');
  assert.ok(bom.bomText(false).includes('belmeb-bolec-polkowy'), 'BOM tekst: SKU bolca');
  assert.ok(bom.bomCSV(false).includes('belmeb-bolec-polkowy'), 'BOM CSV: SKU bolca');

  const p = bom.pricingTotals();
  const fit = p.fitItems.find((x) => x.key === 'shelfPin');
  assert.ok(fit, 'wycena: pozycja bolców');
  assert.equal(fit.qty, 4);
  assert.equal(fit.unitPrice, 0.25);
  assert.equal(fit.amount, 1);
  const sh = shopping.computeShopping();
  const items = sh.groups.reduce((acc, g) => acc.concat(g.items), []);
  const si = items.filter((it) => it.sku === 'belmeb-bolec-polkowy');
  assert.equal(si.length, 1, 'lista zakupów: pozycja bolców');
  assert.equal(si[0].qty, 4);
  assert.equal(si[0].total, 1);

  // wiercenia: bok ma otwory Ø5 (system 32) na wysokości spodu półki
  const side = panelMesh(els, 'Bok lewy');
  const dm = drilling.computeDrilling(els, null, { groups: store.state.groups });
  const s32 = dm[side.id].whole.filter((h) => h.type === 'system32');
  const shelfUnderLocal = (shelf.transform.y - shelf.thickness / 2) - side.transform.y + side.height / 2;
  assert.ok(s32.some((h) => Math.abs(h.y - shelfUnderLocal) <= 1.01), 'otwór Ø5 systemu 32 na wysokości spodu półki: ' + shelfUnderLocal);

  // 3D: 4 bolce (2 na bok), metalowe, w otworach boków na wysokości spodu półki
  const sc = await import('../../public/js/scene.js');
  const g = sc.elementGroup(shelf);
  g.updateMatrixWorld(true);
  // S481: bolce mogą być InstancedMesh (2 instancje po 4 szt. zamiast 8 osobnych meshy) — liczymy sztuki, nie meshe.
  const pins = [], heads = [];
  g.traverse((o) => {
    if (!o.isMesh) return;
    if (o.userData.isShelfPinHead) heads.push(o);
    else if (o.userData.isShelfPin) pins.push(o);
    assert.ok(!o.userData.isDowel, 'brak kołków w półce');
  });
  const countParts = (list) => list.reduce((a, m) => a + (m.isInstancedMesh ? m.count : 1), 0);
  assert.equal(countParts(pins), 4, '4 bolce podpółkowe w 3D');
  assert.equal(countParts(heads), 4, '4 kołnierzy bolców');
  assert.ok(g.userData.hasShelfPins, 'grupa półki oznacza bolce');
  const xs = [];
  pins.forEach((m) => {
    if (m.isInstancedMesh) {
      const mm = new THREE.Matrix4(); const v = new THREE.Vector3();
      for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, mm); v.setFromMatrixPosition(mm); xs.push(Math.abs(v.x)); }
    } else xs.push(Math.abs(m.position.x));
  });
  assert.equal(xs.length, 4, '4 pozycje bolców (instancje)');
  assert.ok(xs.every((x) => x > shelf.width / 2), 'bolce w bokach (poza krawędzią półki)');
  assert.ok(pins.every((m) => m.material && m.material.metalness > 0.5), 'bolce metalowe');

  // krok montażu: najpierw korpus, potem bolce w boki i półka na bolce, potem plecy/drzwi
  const steps = buildAssemblySteps(b.rows, { hardware: b.hardware });
  const order = steps.map((s) => s.key);
  const iCarcass = order.indexOf('carcass'), iShelves = order.indexOf('shelves'), iBack = order.indexOf('back'), iFronts = order.indexOf('fronts');
  assert.ok(iCarcass >= 0 && iShelves > iCarcass && iBack > iShelves && iFronts > iShelves, 'kolejność: korpus → półki → plecy → drzwi: ' + order.join(','));
  const shelfStep = steps.find((s) => s.key === 'shelves');
  assert.ok(/bolce podpółkowe/.test(shelfStep.text), 'krok półek: bolce podpółkowe');
  assert.ok(/system 32/.test(shelfStep.text) && /Ø5/.test(shelfStep.text), 'krok półek: otwory Ø5 w bokach (system 32)');
  assert.ok(/na bolce/.test(shelfStep.text), 'krok półek: półka opuszczana na bolce');
  assert.ok(!/kołki|dowel|konfirmat/i.test(shelfStep.text), 'krok półek bez kołków/konfirmatów: ' + shelfStep.text);
  assert.ok(!steps.some((s) => s.key === 'shelves' && /Wsuń i przymocuj/.test(s.text)), 'brak starego tekstu o wsuwaniu i mocowaniu półek');

  // EN: ten sam krok po angielsku
  i18n.setLang('en');
  const stepsEn = buildAssemblySteps(b.rows, { hardware: b.hardware });
  const enShelf = stepsEn.find((s) => s.key === 'shelves');
  assert.ok(/shelf support pins/i.test(enShelf.text) && /system 32/.test(enShelf.text) && /onto the pins/i.test(enShelf.text), 'EN: krok półek na bolcach');
  assert.ok(!/dowels|kołki/i.test(enShelf.text), 'EN: bez kołków');
  i18n.setLang('pl');

  // rysunek kroku: inset z bolcami w bokach i półką opuszczaną na bolce (bez śrubokręta/kołków)
  const parts = buildDiagramParts(b.rows);
  const letters = buildLetters(b.rows);
  const svg = renderIkeaStepSVG(shelfStep, { parts, letters });
  assert.ok(svg.includes('class="ikea-shelf-inset"'), 'rysunek kroku: inset półki na bolcach');
  assert.ok(svg.includes('ikea-shelf-inset') && !svg.includes('ikea-rot'), 'krok półek bez symbolu wkręcania');
  assert.deepEqual(zoomForStep(shelfStep), { icon: 'shelfPin', count: 4 }, 'zoom kroku: 4 bolce podpółkowe');
  const fitList = buildFittings({ rows: b.rows, hardware: b.hardware });
  const sp = fitList.find((x) => x.key === 'shelfPin');
  assert.ok(sp && sp.qty === 4 && sp.sku === 'belmeb-bolec-polkowy', 'części (strona okuć): bolec podpółkowy 4×');
  assert.ok(fittingsHTML({ rows: b.rows, hardware: b.hardware }).includes('Bolec podpółkowy (podpórka)'), 'strona części: nazwa bolca');
  const ico = fittingIconSVG('shelfPin');
  assert.ok(ico.includes('fit-icon') && ico.includes('<rect'), 'ikona bolca podpółkowego');
  assert.ok(i18n.checkI18nParity().ok, 'parytet i18n PL/EN');
});

test('S178: zawiasy — modele innych producentów z regulacją 3D w cenniku, SKU i panelu właściwości (Blum zostaje)', () => {
  i18n.setLang('pl');
  const hinges = pricing.PRICES.hinges;
  assert.ok(hinges.some((h) => h.id === 'blum-clip' && h.price === 11), 'Blum zostaje');
  const reg = hinges.filter((h) => /regulacj/i.test(h.name) && h.regulation === '3D');
  assert.ok(reg.length >= 3, 'min. 3 modele z regulacją 3D: ' + reg.map((h) => h.id).join(','));
  for (const h of reg) {
    assert.ok(h.id !== 'blum-clip', 'nowy model (nie tylko Blum): ' + h.id);
    assert.ok(h.price >= 8 && h.price <= 15, 'sensowna cena 8–15 zł/szt.: ' + h.name + ' = ' + h.price);
    assert.ok(h.sku && skus.hingeSku(h.id) === h.sku, 'SKU modelu: ' + h.id);
    assert.ok(pricing.defaultPriceFor('hinges', h.id) === h.price, 'defaultPriceFor: ' + h.id);
    assert.ok(h.name.includes('regulacją 3D'), 'opis regulacji 3D w nazwie: ' + h.name);
  }
  assert.ok(reg.some((h) => /Leroy/i.test(h.brand || '') || /Leroy/i.test(h.name)), 'model Leroy Merlin');
  assert.ok(reg.some((h) => /cichym domykiem/i.test(h.name)), 'model z cichym domykiem');
  assert.ok(reg.some((h) => /165°/.test(h.name)), 'model kątowy 165°');
  const props = fs.readFileSync(new URL('public/js/props.js', ROOT), 'utf8');
  assert.ok(props.includes('id="p-hmodel"') && props.includes('pricing.PRICES.hinges.map'), 'panel właściwości: select modelu zawiasu z cennika');
  assert.ok(props.includes("t('p.hingeRegHint')"), 'panel właściwości: podpowiedź o regulacji 3D');
  assert.ok(/regulacj/i.test(i18n.tIn('p.hingeRegHint', 'pl')) && i18n.tIn('p.hingeRegHint', 'pl').includes('góra/dół'), 'PL: opis regulacji góra/dół, przód/tył, lewo/prawo');
  assert.ok(/adjustment/i.test(i18n.tIn('p.hingeRegHint', 'en')) && i18n.tIn('p.hingeRegHint', 'en').includes('up/down'), 'EN: opis regulacji 3D');

  // BOM/wycena wybranego modelu z regulacją (zamiast Blum)
  resetStore(store); resetStorage(); pricing.resetPriceOverrides();
  i18n.setLang('pl');
  templates.applyTemplate('szafka', { width: 600, height: 720, depth: 560, shelfCount: 0, doors: 1, drawers: 0 });
  const door = store.state.elements.find((e) => e.type === 'door');
  door.hingeModel = 'gtv-3d-110';
  const b = bom.computeBOM();
  assert.ok(b.hinges.some(([id]) => id === 'gtv-3d-110'), 'BOM: zawias z regulacją 3D');
  const p = bom.pricingTotals();
  const fit = p.fitItems.find((x) => /GTV 110° z regulacją/.test(x.name));
  assert.ok(fit && fit.unitPrice === 9.9, 'wycena: cena modelu z regulacją 9,9 zł/szt.');
  assert.ok(i18n.checkI18nParity().ok, 'parytet i18n PL/EN');
});

test('S178: wiercenie pod zawias w instrukcji — inset Ø35 z wymiarem 21,5 mm i 2 wkręty koszyka w kroku Drzwi', () => {
  const els = cabinet({ doors: 1, shelfCount: 0, topOverlap: 'top' });
  const door = els.find((e) => e.type === 'door');
  assert.ok(door, 'drzwi w szafce');
  const dm = drilling.computeDrilling(els, null, { groups: store.state.groups });
  const dh = dm[door.id].whole;
  const cups = dh.filter((h) => h.type === 'hinge-cup');
  const screws = dh.filter((h) => h.type === 'hinge-screw');
  assert.ok(cups.length >= 2 && screws.length >= 4, 'miska Ø35 + 2 wkręty koszyka na zawias');
  for (const c of cups) {
    assert.equal(c.dia, 35);
    assert.equal(c.depth, 13);
    const off = Math.min(c.x, door.width - c.x);
    assert.ok(Math.abs(off - 21.5) < 0.11, 'miska Ø35 21,5 mm od krawędzi drzwi: ' + off);
  }
  // 2 wkręty koszyka ±21,5 mm od osi miski
  for (const c of cups) {
    const pair = screws.filter((s) => Math.abs(s.x - c.x) < 0.01 && Math.abs(Math.abs(s.y - c.y) - 21.5) < 0.11);
    assert.equal(pair.length, 2, '2 wkręty koszyka ±21,5 mm od środka miski Ø35');
  }
  const b = bom.computeBOM();
  const steps = buildAssemblySteps(b.rows, { hardware: b.hardware });
  const fronts = steps.find((s) => s.key === 'fronts');
  assert.ok(fronts, 'krok Drzwi');
  assert.deepEqual(zoomForStep(fronts), { icon: 'hinge', count: cups.length }, 'zoom kroku Drzwi: miski Ø35');
  const parts = buildDiagramParts(b.rows);
  const letters = buildLetters(b.rows);
  const svg = renderIkeaStepSVG(fronts, { parts, letters });
  assert.ok(svg.includes('class="ikea-hinge-inset"'), 'krok Drzwi: inset wiercenia pod zawias');
  assert.ok(svg.includes('Ø35') && svg.includes('21,5'), 'inset: Ø35 i wymiar 21,5 mm');
  assert.ok(!svg.includes('NaN'), 'brak NaN w SVG');
  // inset mono: tylko szarości
  for (const m of svg.matchAll(/#([0-9a-fA-F]{6})/g)) {
    const h = m[1].toLowerCase();
    assert.ok(h.slice(0, 2) === h.slice(2, 4) && h.slice(2, 4) === h.slice(4, 6), 'kolor #' + h + ' nie jest szary');
  }
});
