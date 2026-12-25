import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as kitchen from '../../public/js/kitchen.js';

const ROOT = new URL('../../', import.meta.url);

test('S293: każdy typ z palety kuchni ma render 3D (KT_ICON + plik PNG)', () => {
  assert.ok(kitchen.KT_ICON && typeof kitchen.KT_ICON === 'object', 'KT_ICON istnieje');
  const missing = kitchen.KITCHEN_TYPES.filter((t) => !kitchen.KT_ICON[t.key]).map((t) => t.key);
  assert.deepEqual(missing, [], 'typy bez mapowania ikony: ' + missing.join(', '));
  const noFile = [];
  const seen = new Set();
  for (const t of kitchen.KITCHEN_TYPES) {
    const f = kitchen.KT_ICON[t.key];
    if (seen.has(f)) continue;
    seen.add(f);
    if (!fs.existsSync(new URL('../../public/icons/' + f + '.png', import.meta.url))) noFile.push(f + '.png');
  }
  assert.deepEqual(noFile, [], 'brak plików ikon: ' + noFile.join(', '));
});

test('S293: ktIconHTML zwraca <img> z renderem, a dla nieznanego typu emoji (fallback)', () => {
  const t = kitchen.KITCHEN_TYPES.find((x) => x.key === 'base-door');
  const html = kitchen.ktIconHTML(t);
  assert.match(html, /^<img class="kt-ico-img" src="icons\/szafka-kuchenna\.png"/, 'img z renderem szafki');
  assert.match(html, /loading="lazy"/);
  assert.match(kitchen.ktIconHTML({ key: 'nieznany-xyz', icon: '🧪' }), /🧪/, 'fallback do emoji');
  assert.equal(kitchen.ktIconHTML(null), '');
  for (const key of ['sink', 'corner-128', 'tall-oven', 'dishwasher-450', 'wall-glass', 'fridge-under']) {
    const tp = kitchen.KITCHEN_TYPES.find((x) => x.key === key);
    assert.ok(tp, 'typ ' + key);
    assert.match(kitchen.ktIconHTML(tp), /<img class="kt-ico-img" src="icons\/[a-z0-9-]+\.png"/, key + ': img');
  }
});

test('S293: paleta desktop i kafelki mobilne używają ktIconHTML (rendery zamiast emoji)', () => {
  const src = fs.readFileSync(new URL('../../public/js/kitchen.js', import.meta.url), 'utf8');
  assert.ok(src.includes('export function ktIconHTML'), 'eksport ktIconHTML');
  assert.ok(/class="kt-pal-ico">' \+ ktIconHTML\(t\)/.test(src), 'paleta desktop: ktIconHTML');
  assert.ok(/KT_ICON\[t\.key\] \? ktIconHTML\(t\)/.test(src), 'kafelki mobilne: ktIconHTML');
});

test('S293: ikony kuchenne renderują się z krawędziami (?icon=kind w bootIcon)', () => {
  const app = fs.readFileSync(new URL('../../public/app.js', import.meta.url), 'utf8');
  assert.ok(app.includes('kitchen.KITCHEN_TYPES.some((t) => t.kind === iconKind)'), 'bootIcon dopuszcza kind ekranu kuchni');
  assert.ok(/function bootIcon[\s\S]*store\.setEdgeHighlight\(true\)/.test(app), 'ikony z krawędziami');
});
