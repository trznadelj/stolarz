import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as bom from '../../public/js/bom.js';
import * as pricing from '../../public/js/pricing.js';
import * as shopping from '../../public/js/shopping.js';
import * as decorations from '../../public/js/decorations.js';
import * as i18n from '../../public/js/i18n.js';
import * as skus from '../../public/js/fitting-skus.js';
import * as templates from '../../public/js/templates.js';
import { applianceGroup } from '../../public/js/appliances.js';
import { GRILLE_TYPES, LOCK_TYPES, LATCH_SKU, BUMPER_SKU, BUMPER_PER_DOOR, buildCabinetGrille, buildLockGroup, addDoorHardware, normalizeGrille, normalizeDoorLock, grilleDims, hardwareSmallSku } from '../../public/js/hardware-small.js';
import { resetStore, resetStorage } from './helpers.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const NEW_DECORS = ['kratka-meblowa', 'gniazdo-blatowe', 'gniazdo-usb', 'zaluzja-meblowa'];
const NEW_HW_KEYS = ['grilleK1', 'grilleK2', 'grilleK3', 'lockSiso', 'lockGtv', 'lockMaster', 'latch', 'bumper'];

function buildDecor(dec, extra) {
  const el = Object.assign({ appliance: dec.proc, width: dec.width, height: dec.height, depth: dec.depth, grilleType: dec.grilleType }, extra || {});
  const g = new THREE.Group();
  applianceGroup(el, g);
  g.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(g);
  return { g, b, w: b.max.x - b.min.x, h: b.max.y - b.min.y, d: b.max.z - b.min.z };
}
function allMeshes(g) { const out = []; g.traverse((o) => { if (o.isMesh) out.push(o); }); return out; }
function parts(g, key) { const map = {}; allMeshes(g).forEach((m) => { const p = m.userData[key]; if (p) map[p] = (map[p] || 0) + 1; }); return map; }

test('S161: katalog — dekoracje (kratka meblowa, gniazda blatowe/USB, żaluzja Rauvolet) i katalog okuć', () => {
  assert.deepEqual(GRILLE_TYPES.map((g) => g.id), ['k1', 'k2', 'k3']);
  assert.deepEqual(GRILLE_TYPES.map((g) => g.shape), ['round', 'round', 'rect']);
  assert.deepEqual(LOCK_TYPES.map((l) => l.brand), ['Siso', 'GTV', 'Master']);
  assert.equal(normalizeGrille('K-1'), '');
  assert.equal(normalizeGrille('k2'), 'k2');
  assert.equal(normalizeDoorLock('SISO'), 'siso');
  assert.equal(normalizeDoorLock('master'), 'master');
  assert.equal(normalizeDoorLock('x'), '');
  assert.deepEqual(grilleDims('k2'), { width: 100, height: 100, depth: 12 });
  assert.equal(hardwareSmallSku('grilleK1'), 'belmeb-grille-k1');
  assert.equal(hardwareSmallSku('lockMaster'), 'belmeb-lock-master');
  assert.equal(hardwareSmallSku('latch'), LATCH_SKU);
  assert.equal(hardwareSmallSku('bumper'), BUMPER_SKU);

  for (const id of NEW_DECORS) {
    const dec = decorations.decorationById(id);
    assert.ok(dec, 'brak dekoracji: ' + id);
    assert.ok(dec.proc && dec.width > 0 && dec.height > 0 && dec.depth > 0, 'proc i wymiary: ' + id);
    assert.ok(fs.existsSync(path.join(ROOT, 'public', 'icons', id + '.png')), 'ikona: ' + id);
    const pl = i18n.tIn(dec.labelKey, 'pl'), en = i18n.tIn(dec.labelKey, 'en');
    assert.ok(pl !== dec.labelKey && en !== dec.labelKey, 'brak i18n: ' + id);
    assert.notEqual(pl, en, 'PL/EN różne: ' + id);
  }
  assert.equal(decorations.decorationById('kratka-meblowa').proc, 'cabinet-grille');
  assert.equal(decorations.decorationById('kratka-meblowa').grilleType, 'k1');
  assert.equal(decorations.decorationById('gniazdo-blatowe').cat, 'install');
  assert.equal(decorations.decorationById('gniazdo-usb').cat, 'install');
  assert.ok(decorations.filterDecorations('kratka meblowa').some((d) => d.id === 'kratka-meblowa'));
  assert.ok(decorations.filterDecorations('gniazdo blatowe').some((d) => d.id === 'gniazdo-blatowe'));
  assert.ok(decorations.filterDecorations('usb').some((d) => d.id === 'gniazdo-usb'));
  assert.ok(decorations.filterDecorations('rauvolet').some((d) => d.id === 'zaluzja-meblowa'));
  assert.ok(decorations.filterDecorations('cabinet grille').some((d) => d.id === 'kratka-meblowa'));
  const install = decorations.categoryDecorationList('install');
  assert.ok(install.some((d) => d.id === 'gniazdo-blatowe') && install.some((d) => d.id === 'gniazdo-usb'));
  for (const k of NEW_HW_KEYS) assert.ok(pricing.PRICES.hardware[k] > 0, 'PRICES.hardware.' + k);
  assert.equal(new Set(GRILLE_TYPES.map((g) => g.sku).concat(LOCK_TYPES.map((l) => l.sku), [LATCH_SKU, BUMPER_SKU])).size, 8, 'unikalne SKU');
  const cat = skus.fittingCatalog();
  for (const g of GRILLE_TYPES) assert.ok(cat.some((c) => c.type === 'grille' && c.sku === g.sku), 'katalog grille ' + g.id);
  for (const l of LOCK_TYPES) assert.ok(cat.some((c) => c.type === 'lock' && c.sku === l.sku), 'katalog lock ' + l.id);
  assert.ok(cat.some((c) => c.type === 'latch' && c.sku === LATCH_SKU));
  assert.ok(cat.some((c) => c.type === 'bumper' && c.sku === BUMPER_SKU));
  // i18n parzystość + polskie/angielskie nazwy okuć
  assert.equal(i18n.checkI18nParity().ok, true, 'parytet i18n');
  for (const k of NEW_HW_KEYS) {
    const key = 'hw.' + k;
    assert.ok(i18n.tIn(key, 'pl') !== key && i18n.tIn(key, 'en') !== key, 'i18n ' + key);
    assert.notEqual(i18n.tIn(key, 'pl'), i18n.tIn(key, 'en'), 'PL/EN ' + key);
    const shopKey = 'shop.item.' + k;
    assert.ok(i18n.tIn(shopKey, 'pl') !== shopKey && i18n.tIn(shopKey, 'en') !== shopKey, 'i18n ' + shopKey);
  }
  for (const key of ['p.ventGrille', 'p.ventGrille.none', 'p.doorLock', 'p.doorLock.none', 'p.bumpers', 'p.latch', 'p.grilleType']) {
    assert.ok(i18n.tIn(key, 'pl') !== key && i18n.tIn(key, 'en') !== key, 'i18n ' + key);
    assert.notEqual(i18n.tIn(key, 'pl'), i18n.tIn(key, 'en'), 'PL/EN ' + key);
  }
});

test('S161: 3D dekoracji — kratka meblowa K-1/K-2/K-3, gniazda blatowe/USB, żaluzja Rauvolet', () => {
  const dec = decorations.decorationById('kratka-meblowa');
  for (const g of GRILLE_TYPES) {
    const d = dec;
    const r = buildDecor(d, { grilleType: g.id, width: g.w, height: g.h, depth: g.depth });
    assert.ok(Math.abs(r.w - g.w) < 1.5, g.id + ' szerokość: ' + r.w.toFixed(1));
    assert.ok(Math.abs(r.h - g.h) < 1.5, g.id + ' wysokość: ' + r.h.toFixed(1));
    const p = parts(r.g, 'grillePart');
    assert.ok((p.slat || 0) >= 4, g.id + ' listewki: ' + p.slat);
    assert.ok((p.frame || 0) >= (g.shape === 'round' ? 1 : 4), g.id + ' ramka: ' + p.frame);
    assert.ok((p.back || 0) >= 1, g.id + ' tło kanału');
    const gg = buildCabinetGrille(g.id);
    assert.equal(gg.userData.grilleType, g.id);
    assert.equal(allMeshes(gg).length, (p.slat || 0) + (p.frame || 0) + (p.back || 0));
  }
  // gniazdo blatowe (okrągłe, klapkowe)
  const ds = decorations.decorationById('gniazdo-blatowe');
  const rs = buildDecor(ds);
  assert.ok(Math.abs(rs.w - ds.width) < 2 && Math.abs(rs.d - ds.depth) < 2, 'gniazdo blatowe obrys');
  assert.ok(rs.h <= ds.height + 2.5 && rs.h >= ds.height - 4, 'gniazdo blatowe wysokość: ' + rs.h.toFixed(1));
  const ps = parts(rs.g, 'decorPart');
  assert.ok((ps.bezel || 0) >= 1 && (ps.lid || 0) >= 1 && (ps.hinge || 0) >= 1, 'klapka: ' + JSON.stringify(ps));
  // gniazdo USB
  const du = decorations.decorationById('gniazdo-usb');
  const ru = buildDecor(du);
  assert.ok(Math.abs(ru.w - du.width) < 2 && Math.abs(ru.d - du.depth) < 2, 'gniazdo USB obrys');
  const pu = parts(ru.g, 'decorPart');
  assert.ok((pu.plate || 0) >= 1 && (pu['usb-a'] || 0) >= 2 && (pu['usb-c'] || 0) >= 1, 'porty USB: ' + JSON.stringify(pu));
  // żaluzja meblowa Rauvolet
  const dz = decorations.decorationById('zaluzja-meblowa');
  const rz = buildDecor(dz);
  assert.ok(Math.abs(rz.w - dz.width) < 8, 'rauvolet szerokość: ' + rz.w.toFixed(1));
  assert.ok(Math.abs(rz.h - dz.height) < 4, 'rauvolet wysokość: ' + rz.h.toFixed(1));
  assert.ok(Math.abs(rz.d - dz.depth) < 8, 'rauvolet głębokość: ' + rz.d.toFixed(1));
  const pz = parts(rz.g, 'decorPart');
  assert.ok((pz.slat || 0) >= 10, 'rauvolet listki: ' + pz.slat);
  assert.ok((pz.frame || 0) === 2 && (pz.cassette || 0) >= 1 && (pz.bottom || 0) >= 1 && (pz.grip || 0) >= 1, 'rauvolet rama: ' + JSON.stringify(pz));
});

test('S161: 3D okuć drzwi — kratka, zamek z kluczykiem, odbojniki i zatrzask', () => {
  const el = store.newDoor({ name: 'Drzwi', width: 500, height: 700, thickness: 18, hingeSide: 'left', ventGrille: 'k1', doorLock: 'siso', bumpers: true, latch: true });
  const panel = new THREE.Group();
  const root = addDoorHardware(panel, el);
  assert.ok(root && root.userData.hardwareSmall, 'grupa okuć');
  assert.equal(panel.children[0], root);
  const hp = root.userData.hardwareParts;
  assert.equal(hp.grille, 'k1', 'kratka na drzwiach');
  assert.equal(hp.lock, 'siso', 'zamek');
  assert.equal(hp.bumpers, 2, '2 odbojniki');
  assert.equal(hp.latch, 1, 'zatrzask');
  const p = parts(root, 'hardwarePart');
  assert.ok((p.lock || 0) >= 1, 'zamek 3D');
  assert.ok((p.key || 0) >= 1 && (p.keyhole || 0) >= 1, 'kluczyk + dziurka');
  assert.equal(p.bumper, 2, '2 odbojniki 3D');
  assert.ok((p.latch || 0) >= 2, 'zatrzask (korpus + rolka)');
  const gp = parts(root, 'grillePart');
  assert.ok((gp.slat || 0) >= 4, 'żaluzja kratki na drzwiach');
  new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3());
  for (const m of allMeshes(root)) assert.equal(m.userData.isHardware, true);
  // wariant prostokątny K-3 i zamek GTV
  const el2 = store.newDoor({ width: 600, height: 800, hingeSide: 'right', ventGrille: 'k3', doorLock: 'gtv' });
  const panel2 = new THREE.Group();
  const root2 = addDoorHardware(panel2, el2);
  const gp2 = parts(root2, 'grillePart');
  assert.equal(gp2.frame, 4, 'K-3 ramka prostokątna');
  assert.equal(root2.userData.hardwareParts.lock, 'gtv');
  assert.equal(root2.userData.hardwareParts.grille, 'k3');
  assert.equal(root2.userData.hardwareParts.bumpers, 0, 'brak odbojników bez opcji');
  // bez opcji = brak okuć
  const el3 = store.newDoor({ width: 500, height: 700 });
  const panel3 = new THREE.Group();
  assert.equal(addDoorHardware(panel3, el3), null);
  assert.equal(panel3.children.length, 0);
  // pojedyncze buildery
  assert.equal(allMeshes(buildLockGroup('master')).length >= 4, true);
});

test('S161: BOM, wycena i lista zakupów — kratki, zamki, zatrzask i odbojniki', () => {
  resetStorage();
  pricing.resetPriceOverrides();
  resetStore(store);
  i18n.setLang('pl');
  const d1 = store.newDoor({ name: 'Drzwi K-1 Siso', ventGrille: 'k1', doorLock: 'siso', bumpers: true, latch: true });
  const d2 = store.newDoor({ name: 'Drzwi K-3 GTV', ventGrille: 'k3', doorLock: 'gtv' });
  const d3 = store.newDoor({ name: 'Drzwi K-2 Master', ventGrille: 'k2', doorLock: 'master', bumpers: true });
  store.state.elements = [d1, d2, d3];
  const b = bom.computeBOM();
  assert.equal(b.hardware.grilleK1, 1);
  assert.equal(b.hardware.grilleK2, 1);
  assert.equal(b.hardware.grilleK3, 1);
  assert.equal(b.hardware.lockSiso, 1);
  assert.equal(b.hardware.lockGtv, 1);
  assert.equal(b.hardware.lockMaster, 1);
  assert.equal(b.hardware.latch, 1);
  assert.equal(b.hardware.bumper, 2 * BUMPER_PER_DOOR, 'odbojniki: 2 szt. na skrzydło');
  const txt = bom.bomText(false);
  for (const sku of ['belmeb-grille-k1', 'belmeb-grille-k2', 'belmeb-grille-k3', 'belmeb-lock-siso', 'belmeb-lock-gtv', 'belmeb-lock-master', LATCH_SKU, BUMPER_SKU]) {
    assert.ok(txt.includes('[SKU: ' + sku + ']'), 'BOM tekst SKU: ' + sku);
  }
  assert.ok(txt.includes('Kratka meblowa K-1'));
  assert.ok(txt.includes('Zamek meblowy Siso (z kluczykiem)'));
  assert.ok(txt.includes('Odbojnik silikonowy: 4 szt.'));
  assert.ok(txt.includes('Zatrzask magnetyczny/rolkowy: 1 szt.'));
  const html = bom.bomHTML(false);
  for (const sku of ['belmeb-grille-k1', 'belmeb-lock-siso', LATCH_SKU, BUMPER_SKU]) assert.ok(html.includes('[SKU: ' + sku + ']'), 'BOM HTML SKU: ' + sku);
  const csv = bom.bomCSV(false);
  for (const sku of ['belmeb-grille-k3', 'belmeb-lock-gtv', 'belmeb-lock-master']) assert.ok(csv.includes(';' + sku), 'BOM CSV SKU: ' + sku);
  // wycena: pozycje z PRICES i ilościami
  const tot = bom.pricingTotals();
  const fit = new Map(tot.fitItems.map((x) => [x.key, x]));
  assert.equal(fit.get('grilleK1').qty, 1);
  assert.equal(fit.get('grilleK1').unitPrice, pricing.PRICES.hardware.grilleK1);
  assert.equal(fit.get('grilleK3').unitPrice, pricing.PRICES.hardware.grilleK3);
  assert.equal(fit.get('lockSiso').unitPrice, pricing.PRICES.hardware.lockSiso);
  assert.equal(fit.get('lockGtv').unitPrice, pricing.PRICES.hardware.lockGtv);
  assert.equal(fit.get('lockMaster').unitPrice, pricing.PRICES.hardware.lockMaster);
  assert.equal(fit.get('latch').qty, 1);
  assert.equal(fit.get('bumper').qty, 4);
  assert.equal(fit.get('bumper').unitPrice, pricing.PRICES.hardware.bumper);
  const newKeys = ['grilleK1', 'grilleK2', 'grilleK3', 'lockSiso', 'lockGtv', 'lockMaster', 'latch', 'bumper'];
  const sum = newKeys.reduce((s, k) => s + (fit.get(k) ? fit.get(k).amount : 0), 0);
  assert.ok(sum > 0);
  assert.ok(tot.fittingCost >= sum - 0.05, 'fittingCost zawiera nowe okucia');
  // lista zakupów: SKU i ilości
  const data = shopping.computeShopping();
  const sf = data.groups.find((g) => g.id === 'fittings');
  const skuMap = new Map(sf.items.filter((it) => it.sku).map((it) => [it.sku, it]));
  assert.equal(skuMap.get('belmeb-grille-k1').qty, 1);
  assert.equal(skuMap.get('belmeb-lock-siso').qty, 1);
  assert.equal(skuMap.get('belmeb-bumper').qty, 4);
  // nadpisanie ceny w cenniku warsztatu
  pricing.savePriceOverrides({ hardware: { grilleK1: 42 } });
  assert.equal(pricing.PRICES.hardware.grilleK1, 42);
  assert.equal(bom.pricingTotals().fitItems.find((x) => x.key === 'grilleK1').unitPrice, 42);
  pricing.resetPriceOverrides();
  assert.equal(pricing.PRICES.hardware.grilleK1, 9.9);
  i18n.setLang('pl');
});

test('S161: szablon szafki przekazuje okucia drzwi + UI właściwości', () => {
  resetStore(store);
  const els = templates.generateFor('szafka', { width: 800, height: 720, depth: 500, doors: 2, ventGrille: 'k2', doorLock: 'gtv', bumpers: true, latch: true });
  const doors = els.filter((e) => e.type === 'door');
  assert.ok(doors.length >= 2, 'drzwi szafki: ' + doors.length);
  for (const d of doors) {
    assert.equal(d.ventGrille, 'k2');
    assert.equal(d.doorLock, 'gtv');
    assert.equal(d.bumpers, true);
    assert.equal(d.latch, true);
  }
  const els2 = templates.generateFor('szafka', { width: 800, height: 720, depth: 500, doors: 2 });
  for (const d of els2.filter((e) => e.type === 'door')) {
    assert.equal(d.ventGrille, undefined);
    assert.equal(d.doorLock, undefined);
    assert.equal(d.bumpers, undefined);
    assert.equal(d.latch, undefined);
  }
  const propsSrc = fs.readFileSync(path.join(ROOT, 'public/js/props.js'), 'utf8');
  for (const id of ['p-ventgrille', 'p-doorlock', 'p-bumpers', 'p-latch', 'p-grille-type', 'as-ventgrille', 'as-doorlock', 'as-bumpers', 'as-latch']) {
    assert.ok(propsSrc.includes(id), 'props: brak ' + id);
  }
  const templatesSrc = fs.readFileSync(path.join(ROOT, 'public/js/templates.js'), 'utf8');
  assert.ok(/applyDoorExtras\(params, res\)/.test(templatesSrc), 'templates: applyDoorExtras');
  const sceneSrc = fs.readFileSync(path.join(ROOT, 'public/js/scene.js'), 'utf8');
  assert.ok(/addDoorHardware\(panel, el/.test(sceneSrc), 'scene: addDoorHardware');
  const appSrc = fs.readFileSync(path.join(ROOT, 'public/app.js'), 'utf8');
  assert.ok(/pel\.grilleType/.test(appSrc), 'app: grilleType dekoracji');
});
