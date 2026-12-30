// S739: krwisto-czerwone dekoracje (blood red / crimson #8B0000–#A31515) — wazon, misa, świece, kwiaty w wazonie.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as decorations from '../../public/js/decorations.js';
import * as appliances from '../../public/js/appliances.js';

const BLOOD = [
  ['wazon-krwisty', 'decor', 'wow-vase', 'dec.wazonKrwisty'],
  ['misa-krwista', 'kitchenware', 'wow-bowl', 'dec.misaKrwista'],
  ['swiece-krwiste', 'decor', 'wow-candle', 'dec.swieceKrwiste'],
  ['kwiaty-krwiste', 'plants', 'wow-red-flowers', 'dec.kwiatyKrwiste']
];
function hexRGB(h) { return { r: parseInt(h.slice(1, 3), 16), g: parseInt(h.slice(3, 5), 16), b: parseInt(h.slice(5, 7), 16) }; }
function isBloodRed(h) {
  if (!/^#[0-9a-fA-F]{6}$/.test(h)) return false;
  const { r, g, b } = hexRGB(h);
  return r >= 0x80 && r <= 0xB8 && g <= 0x40 && b <= 0x40 && r > g * 3 && r > b * 3;
}
function groupFor(dec) {
  const g = new THREE.Group();
  appliances.applianceGroup({
    id: 'x-' + dec.id, type: 'appliance', appliance: dec.proc, name: i18n.t(dec.labelKey),
    materialId: (store.state.materials[0] && store.state.materials[0].id) || 'm-white18', grain: 0,
    width: dec.width, height: dec.height, depth: dec.depth, color: dec.color,
    transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }
  }, g);
  g.updateMatrixWorld(true);
  return g;
}

test('S739: katalog — 4 krwisto-czerwone dekoracje (id, kategoria, kolor, wymiary, ikona, keywords, i18n PL/EN)', () => {
  resetStore(store); i18n.setLang('pl');
  for (const [id, cat, proc, labelKey] of BLOOD) {
    const d = decorations.decorationById(id);
    assert.ok(d, 'katalog: ' + id);
    assert.equal(d.cat, cat, id + ': kategoria');
    assert.equal(d.proc, proc, id + ': proc');
    assert.equal(d.labelKey, labelKey, id + ': labelKey');
    assert.ok(isBloodRed(d.color), id + ': kolor krwisto-czerwony ' + d.color + ' (nie różowy)');
    assert.ok(d.icon && d.keywords, id + ': ikona i słowa kluczowe');
    assert.ok(d.width > 0 && d.height > 0 && d.depth > 0, id + ': wymiary');
    assert.ok(!d.model, id + ': proceduralna (bez GLB)');
    assert.ok(decorations.categoryDecorationList(cat).some((x) => x.id === id), id + ': widoczna w kategorii ' + cat);
    const pl = i18n.tIn(labelKey, 'pl'), en = i18n.tIn(labelKey, 'en');
    assert.ok(pl && pl !== labelKey && /krwisto|czerwon/i.test(pl), id + ': PL ' + pl);
    assert.ok(en && en !== labelKey && /blood-red/i.test(en), id + ': EN ' + en);
    assert.ok(d.keywords.toLowerCase().includes('krwisto') || d.keywords.toLowerCase().includes('czerwon'), id + ': szukajka');
  }
  assert.equal(i18n.checkI18nParity().ok, true, 'parytet i18n');
  const found = decorations.filterDecorations('krwisto').map((d) => d.id);
  for (const [id] of BLOOD) assert.ok(found.includes(id), 'szukanie „krwisto” znajduje ' + id);
  // brak duplikatów id
  const ids = decorations.DECORATIONS.map((d) => d.id);
  assert.equal(new Set(ids).size, ids.length, 'unikalne id');
});

test('S739: geometria proceduralna — wazon/misa/świece/kwiaty renderują się z materiałem krwisto-czerwonym', () => {
  resetStore(store); i18n.setLang('pl');
  for (const [id] of BLOOD) {
    const d = decorations.decorationById(id);
    const g = groupFor(d);
    let meshes = 0, redMeshes = 0;
    const box = new THREE.Box3();
    g.traverse((o) => {
      if (!o.isMesh) return;
      meshes++;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (!m || !m.color) continue;
        const hex = '#' + m.color.getHexString();
        const rgb = hexRGB(hex);
        if (rgb.r > 0x60 && rgb.g < 0x30 && rgb.b < 0x30) redMeshes++;
      }
      if (o.geometry) { o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)); }
    });
    assert.ok(meshes >= 1, id + ': ma geometrię (' + meshes + ' meshy)');
    assert.ok(redMeshes >= 1, id + ': ma krwisto-czerwony materiał (' + redMeshes + ' meshy)');
    assert.ok(!box.isEmpty(), id + ': bounding box');
    const s = box.getSize(new THREE.Vector3());
    assert.ok(s.x > 20 && s.y > 20 && s.z > 20, id + ': sensowna bryła ' + [s.x, s.y, s.z].map((v) => Math.round(v)).join('×'));
  }
  // świece: >=3 korpusy + knoty; kwiaty: >20 meshy (płatki + łodygi + liście)
  let ccount = 0; groupFor(decorations.decorationById('swiece-krwiste')).traverse((o) => { if (o.isMesh) ccount++; });
  assert.ok(ccount >= 10, 'świece: taca + 3 świece (korpus+top+knot) (' + ccount + ' meshy)');
  let fcount = 0; groupFor(decorations.decorationById('kwiaty-krwiste')).traverse((o) => { if (o.isMesh) fcount++; });
  assert.ok(fcount >= 20, 'kwiaty: płatki/łodygi/liście (' + fcount + ' meshy)');
});
