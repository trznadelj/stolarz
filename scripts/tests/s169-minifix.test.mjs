// S169/S173: mimośród (Minifix 15) — śruba w LICU płyty A, tunel Ø8×34 w KRAWĘDZI płyty B,
// kieszeń Ø15×14 w LICU płyty B 34 mm od krawędzi (na osi tunelu), tarcza od wnętrza.
//  płyta A (bez tunelu): Ø5×12 (gwint śruby) + 2× Ø8×12,5 (kołki Ø8×30, ±30 mm wzdłuż złącza) w LICU;
//  płyta B (z krawędzią): tunel Ø8×34 + 2× Ø8×12,5 w KRAWĘDZI, kieszeń Ø15×14 w LICU od wnętrza (oś prostopadła do śruby).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as drilling from '../../public/js/drilling.js';
import * as connectors from '../../public/js/connectors.js';
import * as bom from '../../public/js/bom.js';
import * as pricing from '../../public/js/pricing.js';
import * as shopping from '../../public/js/shopping.js';
import * as skus from '../../public/js/fitting-skus.js';
import * as i18n from '../../public/js/i18n.js';
import { jointCompareHTML } from '../../public/js/assembly-joints.js';
import { resetStore, resetStorage } from './helpers.mjs';

const ROOT = new URL('../../', import.meta.url);

function cabinet(over) {
  resetStore(store);
  pricing.resetPriceOverrides();
  i18n.setLang('pl');
  templates.applyTemplate('szafka', Object.assign({ width: 600, height: 720, depth: 560, shelfCount: 0, doors: 0, drawers: 0, topOverlap: 'top' }, over || {}));
  return store.state.elements;
}

test('S169/S173: otwory płyty A (Ø5×12 + 2× Ø8 w licu) i płyty B (tunel Ø8×34 + 2× Ø8 w krawędzi, kieszeń Ø15 w licu 34 mm od krawędzi)', () => {
  const els = cabinet({ topOverlap: 'top' });
  const top = els.find((e) => e.type === 'panel' && e.name === 'Wierzch');
  const side = els.find((e) => e.type === 'panel' && e.name === 'Bok lewy');
  assert.ok(top && side);
  const dm = drilling.computeDrilling(els, null, { groups: store.state.groups });
  const topH = dm[top.id].whole, sideH = dm[side.id].whole;
  // płyta A (wierzch): 4 × Ø5×12 w licu (kołnierz/gwint śruby) + 8 × Ø8 w licu (2 kołki × 4 mimośrody)
  const faces = topH.filter((h) => h.type === 'eccentric-face');
  assert.equal(faces.length, 4);
  assert.equal(topH.filter((h) => h.type === 'eccentric-cam').length, 0, 'wierzch bez kieszeni');
  assert.equal(topH.filter((h) => h.type === 'eccentric-tunnel').length, 0, 'wierzch bez tunelu w krawędzi');
  assert.equal(topH.filter((h) => h.side === 'edge' && /eccentric/.test(h.type)).length, 0, 'brak otworów mimośrodu w krawędzi wierzchu');
  for (const h of faces) {
    assert.equal(h.dia, 5);
    assert.equal(h.depth, 12);
    assert.equal(h.side, 'face');
    assert.equal(h.faceSign, 1, 'lico wierzchu (spód) = od wnętrza');
  }
  assert.equal(topH.filter((h) => h.type === 'dowel' && h.side === 'face').length, 8);
  // płyta B (bok): 2 × tunel Ø8×34 w górnej krawędzi + 2 × kieszeń Ø15 (34 mm od górnej krawędzi) + 4 × Ø8×15 w krawędzi
  const sideTunnels = sideH.filter((h) => h.type === 'eccentric-tunnel');
  const sideCams = sideH.filter((h) => h.type === 'eccentric-cam');
  assert.equal(sideTunnels.length, 2);
  assert.equal(sideCams.length, 2);
  assert.equal(sideH.filter((h) => h.type === 'eccentric-clear').length, 0);
  assert.equal(sideH.filter((h) => h.type === 'eccentric-face').length, 0, 'bok (B): brak Ø5 w licu');
  for (const h of sideTunnels) {
    assert.equal(h.side, 'edge'); assert.equal(h.edge, 'top'); assert.equal(h.dia, 8); assert.equal(h.depth, 34);
  }
  for (const c of sideCams) {
    assert.equal(c.dia, 15);
    assert.equal(c.depth, 14);
    assert.equal(c.side, 'face');
    assert.equal(c.faceSign, 1, 'kieszeń na wewnętrznej stronie boku');
    assert.ok(Math.abs(side.height - c.y - 34) < 0.11, 'kieszeń 34 mm od górnej krawędzi boku: ' + JSON.stringify(c));
    assert.ok(sideTunnels.some((t) => Math.abs(t.x - c.x) < 0.01 && Math.abs(t.y - side.height) < 0.01), 'tunel na osi kieszeni');
  }
  assert.equal(sideH.filter((h) => h.type === 'dowel' && h.side === 'edge').length, 4);
  // topOverlap=sides: płyta A = bok (Ø5×12 + 4× Ø8 w licu), płyta B = wierzch (4× tunel + 4× kieszeń + 8× Ø8 w krawędzi)
  const els2 = cabinet({ topOverlap: 'sides' });
  const top2 = els2.find((e) => e.type === 'panel' && e.name === 'Wierzch');
  const side2 = els2.find((e) => e.type === 'panel' && e.name === 'Bok lewy');
  const dm2 = drilling.computeDrilling(els2, null, { groups: store.state.groups });
  const s2Faces = dm2[side2.id].whole.filter((h) => h.type === 'eccentric-face');
  assert.equal(s2Faces.length, 2);
  for (const h of s2Faces) { assert.equal(h.dia, 5); assert.equal(h.depth, 12); }
  assert.equal(dm2[side2.id].whole.filter((h) => h.type === 'eccentric-cam').length, 0);
  assert.equal(dm2[side2.id].whole.filter((h) => h.type === 'eccentric-tunnel').length, 0);
  const t2 = dm2[top2.id].whole.filter((h) => h.type === 'eccentric-tunnel');
  const c2 = dm2[top2.id].whole.filter((h) => h.type === 'eccentric-cam');
  assert.equal(t2.length, 4);
  assert.equal(c2.length, 4);
  for (const h of t2) { assert.equal(h.dia, 8); assert.equal(h.depth, 34); assert.ok(h.edge === 'left' || h.edge === 'right'); }
  for (const c of c2) {
    assert.equal(c.dia, 15);
    assert.equal(c.depth, 14);
    assert.ok(Math.abs(Math.min(c.x, top2.width - c.x) - 34) < 0.11, 'kieszeń 34 mm od bocznej krawędzi wierzchu: ' + JSON.stringify(c));
    assert.ok(t2.some((t) => Math.abs(t.y - c.y) < 0.01 && Math.abs(t.x - (c.x < top2.width / 2 ? 0 : top2.width)) < 0.01), 'tunel na osi kieszeni');
  }
});

test('S169/S173: geometria CSG — płyta A wszystkie otwory w licu (Ø5 + kołki), płyta B tunel w krawędzi i kieszeń w licu na osi tunelu', () => {
  const els = cabinet({ topOverlap: 'top' });
  const top = els.find((e) => e.type === 'panel' && e.name === 'Wierzch');
  const side = els.find((e) => e.type === 'panel' && e.name === 'Bok lewy');
  const holesA = drilling.connectorHolesForPanel(top, els).filter((h) => h.connId);
  assert.equal(holesA.length, 12, '4×(Ø5 + 2 kołki) w licu wierzchu');
  assert.ok(holesA.every((h) => h.kind === 'face'), 'płyta A: tylko lico');
  const f5 = holesA.filter((h) => h.type === 'eccentric');
  assert.equal(f5.length, 4);
  for (const h of f5) { assert.equal(h.dia, 5); assert.equal(h.depth, 12); assert.deepEqual(h.dir, [0, 0, 1]); }
  assert.equal(holesA.filter((h) => h.type === 'dowel').length, 8);
  const holesB = drilling.connectorHolesForPanel(side, els).filter((h) => h.connId);
  const tunnels = holesB.filter((h) => h.kind === 'tunnel');
  const cams = holesB.filter((h) => h.kind === 'cam');
  assert.equal(tunnels.length, 2);
  assert.equal(cams.length, 2);
  assert.equal(holesB.filter((h) => h.kind === 'clear').length, 0);
  assert.equal(holesB.filter((h) => h.kind === 'face' && h.type === 'eccentric').length, 0);
  assert.equal(holesB.filter((h) => h.type === 'dowel' && h.kind === 'edge').length, 4);
  for (const c of cams) {
    assert.equal(c.dia, 15);
    assert.equal(c.depth, 14);
    assert.deepEqual(c.dir, [0, 0, 1], 'oś kieszeni = normalna lica B (prostopadła do śruby)');
    const t = tunnels.find((x) => x.connId === c.connId && x.type === 'eccentric');
    assert.ok(t, 'tunel tego samego łącznika');
    assert.equal(t.dia, 8);
    assert.equal(t.depth, 34);
    assert.equal(t.dir[2], 0, 'tunel w płaszczyźnie płyty B (oś = oś śruby/kołków)');
    const endX = t.center[0] + t.dir[0] * t.depth / 2;
    const endY = t.center[1] + t.dir[1] * t.depth / 2;
    assert.ok(Math.hypot(endX - c.center[0], endY - c.center[1]) < 1e-6, 'koniec tunelu (34 mm) = środek kieszeni');
    assert.ok(Math.abs(c.center[2]) < 9, 'kieszeń od wewnętrznej strony boku');
  }
});

test('S169: 2 kołki meblowe Ø8×30 na każde połączenie mimośrodowe (otwory + BOM + SKU + cena + wycena + lista zakupów)', () => {
  resetStorage();
  const els = cabinet({ topOverlap: 'top' });
  const eccs = els.filter((e) => e.type === 'eccentric');
  assert.equal(eccs.length, 4, '4 mimośrody w narożnikach szafki');
  const dm = drilling.computeDrilling(els, null, { groups: store.state.groups });
  const top = els.find((e) => e.type === 'panel' && e.name === 'Wierzch');
  const side = els.find((e) => e.type === 'panel' && e.name === 'Bok lewy');
  const topDowels = dm[top.id].whole.filter((h) => h.type === 'dowel' && h.side === 'face');
  const sideDowels = dm[side.id].whole.filter((h) => h.type === 'dowel' && h.side === 'edge');
  assert.equal(topDowels.length, 8, '2 kołki × 4 mimośrody w licu wierzchu (płyta A)');
  assert.equal(sideDowels.length, 4, '2 kołki × 2 mimośrody w krawędzi boku (płyta B)');
  // S176: otwory kołków Ø8×12,5 (nie 15) w płycie 18 mm — kołek cofnięty, nie przebija płyty na wylot
  for (const h of topDowels.concat(sideDowels)) { assert.equal(h.dia, 8); assert.equal(h.depth, 12.5); assert.ok(h.depth < 18 - 4, 'zapas materiału w płycie 18 mm'); }
  const csgSide = drilling.connectorHolesForPanel(side, els).filter((h) => h.type === 'dowel');
  assert.equal(csgSide.length, 4);
  assert.equal(csgSide.filter((h) => h.kind === 'edge').length, 4);
  assert.equal(connectors.DOWEL_SPEC.count, 2);
  assert.equal(connectors.DOWEL_SPEC.dia, 8);
  assert.equal(connectors.DOWEL_SPEC.len, 30);

  const b = bom.computeBOM();
  assert.equal(b.hardware.eccentric, 4);
  assert.equal(b.hardware.dowel, 8, '2 kołki na mimośród');
  assert.equal(skus.hardwareSku('dowel'), 'belmeb-kolek-8x30');
  assert.equal(skus.fittingSku('dowel'), 'belmeb-kolek-8x30');
  assert.equal(pricing.PRICES.hardware.dowel, 0.15, 'cena tylko w PRICES.hardware');
  assert.equal(pricing.defaultPriceFor('hardware', 'dowel'), 0.15);
  const html = bom.bomHTML(false);
  assert.ok(html.includes('Kołek meblowy Ø8×30'), 'BOM HTML: nazwa kołka');
  assert.ok(html.includes('belmeb-kolek-8x30'), 'BOM HTML: SKU kołka');
  const txt = bom.bomText(false);
  assert.ok(txt.includes('Kołek meblowy Ø8×30') && txt.includes('belmeb-kolek-8x30'), 'BOM tekst: kołek + SKU');
  assert.ok(bom.bomCSV(false).includes('belmeb-kolek-8x30'), 'BOM CSV: SKU kołka');

  const p = bom.pricingTotals();
  const fit = p.fitItems.find((x) => x.key === 'dowel');
  assert.ok(fit, 'wycena: pozycja kołków');
  assert.equal(fit.qty, 8);
  assert.equal(fit.unitPrice, 0.15);
  assert.equal(fit.amount, 1.2);
  const sumFit = p.fitItems.reduce((s, x) => s + x.amount, 0);
  assert.ok(Math.abs(sumFit - p.fittingCost) < 0.02, 'fittingCost = suma pozycji wyceny');

  const sh = shopping.computeShopping();
  const items = sh.groups.reduce((acc, g) => acc.concat(g.items), []);
  const sc = items.filter((it) => it.sku === 'belmeb-kolek-8x30');
  assert.equal(sc.length, 1, 'lista zakupów: jedna pozycja kołków w okuciu');
  assert.equal(sc[0].qty, 8);
  assert.equal(sc[0].unitPrice, 0.15);
  assert.equal(sc[0].total, 1.2);
  assert.ok(!items.some((it) => it.group === 'accessories' && /kołek/i.test(it.name) && !it.sku), 'brak starego dubla w akcesoriach');
  const shopHtml = shopping.shopHTML();
  assert.ok(shopHtml.includes('belmeb-kolek-8x30'), 'lista HTML: SKU kołka');

  // szuflada z mimośrodami: 12 mimośrodów → 24 kołki w BOM (2 na mimośród)
  resetStore(store);
  const d = store.newDrawer({ name: 'D', width: 500, height: 150, depth: 400, openingWidth: 450, runnerLength: 400, dimsV: 2, connector: 'eccentric', connectorVariant: 'ecc-15-34', handle: true });
  store.state.elements = [d];
  const bd = bom.computeBOM();
  assert.equal(bd.hardware.eccentric, 12);
  assert.equal(bd.hardware.dowel, 24);

  // konfirmaty nie dostają kołków
  const elsC = cabinet({ topOverlap: 'top', connectionTop: 'confirmat' });
  assert.equal(bom.computeBOM().hardware.confirmat > 0, true);
  assert.equal(bom.computeBOM().hardware.dowel, 0, 'kołki tylko do mimośrodów');
  assert.ok(elsC.length > 0);
});

test('S169/S173: model 3D mimośrodu — gwint Ø5×12 w licu A (Z), tarcza Ø15 w licu B (oś X, 34 mm od krawędzi), 2 kołki w osi Z', async () => {
  const src = fs.readFileSync(new URL('public/js/scene.js', ROOT), 'utf8');
  assert.ok(src.includes("import { eccentricCamLayout } from './drilling.js';"), 'scene.js używa wspólnego układu (drilling.js)');
  assert.ok(src.includes('eccentricCamLayout(p, el)'), 'pozycja tunelu/kieszeni z eccentricCamLayout');
  const els = cabinet({ topOverlap: 'top' });
  const ecc = els.find((e) => e.type === 'eccentric');
  const sc = await import('../../public/js/scene.js');
  const g = sc.elementGroup(ecc);
  g.updateMatrixWorld(true);
  const meshes = [];
  g.traverse((o) => { if (o.isMesh) meshes.push(o); });
  const axisOf = (m) => new THREE.Vector3(0, 1, 0).applyQuaternion(m.quaternion).normalize();
  const cyl = meshes.filter((m) => m.geometry.type === 'CylinderGeometry');
  // tarcza Ø15: promień ~7.35, oś X (prostopadła do śruby), środek 34 mm od krawędzi (z=-34), w licu B (x≈2.4)
  const cam = cyl.find((m) => Math.abs((m.geometry.parameters.radiusTop || 0) - 7.35) < 0.05);
  assert.ok(cam, 'tarcza Ø15 w modelu 3D');
  const camAxis = axisOf(cam);
  assert.ok(Math.abs(camAxis.x) > 0.99, 'oś tarczy = X (prostopadła do osi śruby): ' + camAxis.toArray());
  assert.ok(Math.abs(cam.position.z + 34) < 0.01, 'środek tarczy 34 mm od krawędzi B: z=' + cam.position.z);
  assert.ok(Math.abs(cam.position.y) < 1e-6, 'tarcza dokładnie pod śrubą (y=0, bez przesunięcia bocznego)');
  assert.ok(Math.abs(cam.position.x - (9 - (14 - 0.8) / 2)) < 0.05, 'tarcza w kieszeni w licu B (x=' + cam.position.x + ')');
  // śruba: gwint Ø5 (promień 2.5) — oś Z (wchodzi w lico A), z=+6 (w licu A), współliniowy z kołkami
  const thread = cyl.find((m) => Math.abs((m.geometry.parameters.radiusTop || 0) - 2.5) < 0.05);
  assert.ok(thread, 'gwint Ø5 śruby w modelu 3D');
  const screwAxis = axisOf(thread);
  assert.ok(Math.abs(screwAxis.z) > 0.99, 'oś śruby = Z (wchodzi w lico A): ' + screwAxis.toArray());
  assert.ok(Math.abs(thread.position.z - 6) < 0.01, 'gwint Ø5×12 w licu A (z=+6)');
  assert.ok(Math.abs(thread.position.x) < 1e-6 && Math.abs(thread.position.y) < 1e-6, 'śruba w osi łącznika');
  assert.ok(Math.abs(camAxis.dot(screwAxis)) < 1e-6, 'oś tarczy ⊥ oś śruby');
  // kołnierz Ø8 przy tarczy na końcu tunelu (z ≈ -30.5)
  const collar = cyl.find((m) => Math.abs((m.geometry.parameters.radiusTop || 0) - 3.85) < 0.05);
  assert.ok(collar && Math.abs(collar.position.z + 30.5) < 0.01 && Math.abs(collar.position.x) < 1e-6, 'kołnierz Ø8 na osi śruby przy tarczy');
  // 2 kołki Ø8×30 w kolorze drewna, po obu stronach mimośrodu (y = ±30), w tej samej osi Z co śruba
  const dowels = meshes.filter((m) => m.userData.isDowel);
  assert.equal(dowels.length, 2, '2 kołki na mimośród');
  for (const dmw of dowels) {
    assert.ok(Math.abs((dmw.geometry.parameters.radiusTop || 0) - 3.95) < 0.05, 'kołek Ø8');
    // S176: w 3D kołek cofnięty w otworach 12,5 mm (długość 24 mm, końce ±12 mm — 6 mm zapasu do lica płyty 18 mm)
    assert.ok(Math.abs((dmw.geometry.parameters.height || 0) - 24) < 0.01, 'kołek w 3D cofnięty (24 mm = 2×(12,5−0,5))');
    assert.ok((dmw.geometry.parameters.height || 0) / 2 < 12.5, 'kołek nie wystaje poza otwór 12,5 mm');
    assert.ok(Math.abs(Math.abs(dmw.position.y) - 30) < 0.01, 'kołki po obu stronach mimośrodu (±30 mm)');
    const ax = axisOf(dmw);
    assert.ok(Math.abs(ax.z) > 0.99, 'kołek równoległy do śruby (Z)');
    assert.ok(Math.abs(ax.dot(screwAxis)) > 0.99, 'oś kołka == oś śruby');
  }
  assert.ok(meshes.some((m) => m.material && m.material.color && m.material.color.getHex() === 0xd2ad78), 'kołki w kolorze drewna');
  // krzyżak na licu tarczy od strony wnętrza (x > 9, z = -34)
  const cross = meshes.filter((m) => m.geometry.type === 'BoxGeometry' && Math.abs(m.position.z + 34) < 0.01 && m.position.x > 9);
  assert.equal(cross.length, 2, 'krzyżak Phillips na licu tarczy od wnętrza szafki');
});

test('S169/S173: przekrój S164 zgodny z nową geometrią (PL/EN)', () => {
  i18n.setLang('pl');
  const pl = jointCompareHTML({ mono: false });
  assert.ok(pl.includes('kieszeń Ø15 + tunel Ø8×34 w krawędzi'));
  assert.ok(pl.includes('Ø5×12 w licu + 2× kołek Ø8×30'));
  assert.ok(pl.includes('płyta A — wierzch (Ø5×12 w licu)'));
  assert.ok(pl.includes('płyta B — bok (tarcza + tunel)'));
  assert.ok(pl.includes('class="jc-dowel"'));
  assert.ok(pl.includes('class="jc-tunnel"'));
  assert.ok(!pl.includes('Ø8×12 w licu'), 'brak starego Ø8×12 w licu');
  assert.ok(!pl.includes('Ø5×12 w krawędzi'), 'brak starego Ø5×12 w krawędzi');
  i18n.setLang('en');
  const en = jointCompareHTML({ mono: false });
  assert.ok(en.includes('Ø15 pocket + Ø8×34 tunnel in edge'));
  assert.ok(en.includes('Ø5×12 in face + 2× dowel Ø8×30'));
  assert.ok(en.includes('board A — top (Ø5×12 in face)'));
  assert.ok(en.includes('board B — side (cam + tunnel)'));
  i18n.setLang('pl');
  assert.ok(i18n.checkI18nParity().ok, 'parytet i18n PL/EN');
  assert.ok(i18n.t('hw.dowel').includes('Kołek meblowy Ø8×30'));
  assert.ok(i18n.tIn('hw.dowel', 'en').includes('Ø8×30'));
  assert.ok(i18n.t('prices.hw.dowel').includes('zł/szt.'));
  assert.ok(i18n.tIn('prices.hw.dowel', 'en').includes('PLN/pc'));
  // etykiety otworów w mapach wierceń
  assert.ok(drilling.holeTypeLabel('eccentric-face', 'pl').includes('Ø5×12') && /licu/.test(drilling.holeTypeLabel('eccentric-face', 'pl')));
  assert.ok(drilling.holeTypeLabel('eccentric-tunnel', 'pl').includes('Ø8×34') && /krawędzi/.test(drilling.holeTypeLabel('eccentric-tunnel', 'pl')));
  assert.ok(drilling.holeTypeLabel('eccentric-cam', 'pl').includes('Ø15'));
  assert.ok(drilling.holeTypeLabel('eccentric-tunnel', 'en').includes('Ø8×34'));
  assert.equal(drilling.holeTypeLabel('eccentric-clear', 'pl'), 'eccentric-clear', 'typ eccentric-clear usunięty');
  assert.equal(drilling.holeTypeLabel('eccentric-bolt', 'pl'), 'eccentric-bolt', 'typ eccentric-bolt usunięty');
});
