import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const exists = (p) => fs.existsSync(path.join(ROOT, p));

test('S537: app-share.js — poprawny dynamiczny import share-view.js (Prezentacje HDRI)', () => {
  const s = read('public/js/app-share.js');
  assert.ok(s.includes("import('./share-view.js')"), 'import ./share-view.js');
  assert.ok(!s.includes("import('./js/share-view.js')"), 'brak zlego importu ./js/share-view.js');
  assert.ok(exists('public/js/share-view.js'), 'share-view.js istnieje');
  assert.match(read('public/js/share-view.js'), /export async function initShare\(/);
  // manifesty i HDRI dla ?share= istnia (funkcja nie jest martwa)
  for (const id of ['kuchnia', 'biuro', 'kuchnia-z-wyspa']) {
    assert.ok(exists('public/share/' + id + '/manifest.json'), 'share/' + id + '/manifest.json');
  }
});

test('S537: zawiasy — bez modeli flap, duplikaty cup-half/cup-push door przez alias, pliki PODSTAWOWE zostaja', () => {
  const h = read('public/js/hinge.js');
  assert.ok(!h.includes("'flap', 'butt'") && !/HINGE_MODEL_TYPES = \[[^\]]*'flap'/.test(h), 'HINGE_MODEL_TYPES bez flap');
  assert.match(h, /HINGE_TYPES = \[[\s\S]*id: 'flap'/, 'HINGE_TYPES nadal ma flap (fallback proceduralny)');
  assert.match(h, /HINGE_MODEL_ALIAS = \{ 'cup-half-door': 'cup-door', 'cup-push-door': 'cup-door' \}/);
  assert.match(h, /const loadUrl = alias \? 'models\/hinge-' \+ alias \+ '\.glb' : url;/);
  for (const f of ['hinge-flap-door.glb', 'hinge-flap-fixed.glb', 'hinge-cup-half-door.glb', 'hinge-cup-push-door.glb']) {
    assert.ok(!exists('public/models/' + f), 'usuniety ' + f);
  }
  const types = (h.match(/HINGE_MODEL_TYPES = \[([^\]]*)\]/) || [])[1].match(/'([^']+)'/g).map((x) => x.slice(1, -1));
  const alias = { 'cup-half-door': 'cup-door', 'cup-push-door': 'cup-door' };
  for (const t of types) for (const part of ['door', 'fixed']) {
    const key = t + '-' + part;
    const name = alias[key] || key;
    assert.ok(exists('public/models/hinge-' + name + '.glb'), 'brak modelu ' + name + ' (dla ' + key + ')');
  }
  // nie ruszamy uzywanych modeli/ikon/vendor
  for (const f of ['hinge-cup-door.glb', 'hinge-glass-door.glb', 'hinge-butt-door.glb', 'hinge-cup-half-fixed.glb', 'hinge-cup-push-fixed.glb', 'hinge-cup-inset-door.glb']) {
    assert.ok(exists('public/models/' + f), 'zostaje ' + f);
  }
  for (const m of ['m-sonoma18', 'm-oak-natural18', 'm-oak-rustic18', 'm-oak-sherwood18', 'm-buk18', 'm-ash18', 'm-walnut18', 'm-wenge18']) {
    assert.ok(exists('public/icons/mat-' + m + '.png'), 'zostaje ikona mat-' + m);
  }
  assert.ok(exists('public/vendor/transformers/ort-wasm-simd-threaded.jsep.wasm'), 'vendor/transformers nietkniete');
});

test('S537: usuniete martwe assety i 11 starych skryptow bez referencji', () => {
  assert.ok(!exists('public/og-kuchnia-wow.jpg'));
  const gone = ['test-s9-cabinet.mjs', 'test-s11-mobile.mjs', 'test-s6w-wardrobe.mjs', 'test-s100-plan-openings.mjs', 'test-s10-templates.mjs', 'verify-assembly.mjs', 'verify-connectors.mjs', 'wiki-publish.mjs', 'render-og.mjs', 'gen-hinge-models.mjs', 'gen-mat-icons.ps1'];
  for (const f of gone) assert.ok(!exists('scripts/' + f), 'usuniety scripts/' + f);
  const sw = read('public/sw.js');
  for (const f of ['hinge-flap', 'hinge-cup-half-door', 'og-kuchnia-wow']) assert.ok(!sw.includes(f), 'sw.js bez ' + f);
  // docs nie odsylaja juz do usunietych skryptow
  for (const d of ['docs/ROADMAP.md', 'docs/wiki/Instalacja.md']) {
    const t = read(d);
    for (const f of ['verify-connectors.mjs', 'verify-assembly.mjs', 'wiki-publish.mjs']) assert.ok(!t.includes('node scripts/' + f), d + ' bez ' + f);
  }
});
