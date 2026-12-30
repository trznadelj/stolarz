// S485: MIKROSTRUKTURA PBR — 3 warstwy (albedo + normal + ORM/AO) 1024–2048 px dla kluczowych materiałów
// (lastryko, trawertyn, biała cegła, fronty fluted, len, drewno, kamień 30/40 mm). Priorytet: kuchnia WOW + 10 kuchni ref.
// Podpięcie w materials.js z fallbackiem (materiały spoza recept = stary pipeline PBR bez zmian).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as pbr from '../../public/js/pbr-textures.js';
import {
  MICRO_VERSION, MICRO_RECIPES, MICRO_RECIPE_IDS, MICRO_SIZE_DEFAULT, MICRO_SIZE_RANGE,
  microRecipeFor, microSpecFor, microLayersFor
} from '../../public/js/materials-pbr.js';
import { REF_MATERIALS, REF_KITCHENS, ensureRefMaterials } from '../../public/js/demo-kuchnie-ref.js';
import { materialFor } from '../../public/js/materials.js';
import { KUCHNIA_WOW_MATERIAL, KUCHNIA_WOW_FLUTED, KUCHNIA_WOW_FRAME_MATERIAL, KUCHNIA_WOW_TOP_MATERIAL, KUCHNIA_WOW_SLAB_MATERIAL } from '../../public/js/demo-kuchnia-wow.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const MAT_JS = read('public/js/materials.js');
const PBR_SRC = read('public/js/pbr-textures.js');
const SCENE = read('public/js/scene.js');

function materialMap() {
  const m = new Map();
  for (const md of store.state.materials) m.set(md.id, md);
  for (const md of REF_MATERIALS) m.set(md.id, md);
  return m;
}

test('S485 (1): recepty mikrostrktury — 6 grup materiałów, 1024–2048 px, 3 warstwy', () => {
  assert.ok(MICRO_VERSION >= 1);
  for (const id of ['terrazzo', 'travertine', 'brick', 'fluted', 'linen', 'wood', 'stoneTop']) {
    assert.ok(MICRO_RECIPES[id], 'recepta ' + id);
  }
  assert.ok(MICRO_RECIPE_IDS.length >= 6, 'co najmniej 6 recept');
  assert.equal(MICRO_SIZE_RANGE.min, 1024);
  assert.equal(MICRO_SIZE_RANGE.max, 2048);
  assert.ok(MICRO_SIZE_DEFAULT >= 1024 && MICRO_SIZE_DEFAULT <= 2048);
  for (const id of MICRO_RECIPE_IDS) {
    const r = MICRO_RECIPES[id];
    assert.equal(r.id, id);
    assert.ok(r.size >= 1024 && r.size <= 2048, id + ': rozdzielczość 1024–2048 px (' + r.size + ')');
    assert.ok(r.microHeight > 0 && r.microAlbedo > 0 && r.microRough > 0, id + ': parametry mikro-ziarna');
    assert.ok(r.aoStrength > 0 && r.aoStrength <= 1, id + ': siła AO');
    assert.ok(r.normalBoost >= 1, id + ': wzmocnienie normalnych');
    assert.ok(r.label && r.defOverrides, id + ': etykieta i korekta definicji');
  }
});

test('S485 (2): mapowanie materiałów na recepty — WOW + 10 kuchni ref + fallback dla reszty', () => {
  resetStore(store);
  ensureRefMaterials();
  const byId = materialMap();
  const recipeOf = (id) => { const md = byId.get(id); assert.ok(md, 'brak materiału ' + id); const r = microRecipeFor(md); return r ? r.id : null; };
  // Kuchnia WOW: lastryko, trawertyn (płyta), dąb fluted, dąb olejowany (witrina/półki)
  assert.equal(recipeOf(KUCHNIA_WOW_TOP_MATERIAL), 'terrazzo', 'WOW blat — lastryko');
  assert.equal(recipeOf(KUCHNIA_WOW_SLAB_MATERIAL), 'travertine', 'WOW backslash — trawertyn honowany');
  assert.equal(recipeOf(KUCHNIA_WOW_FLUTED), 'fluted', 'WOW słupki — dąb fluted');
  assert.equal(recipeOf(KUCHNIA_WOW_FRAME_MATERIAL), 'wood', 'WOW witryna — dąb olejowany');
  // fronty matowe (laminat), mosiądz, szkło → brak recepty (stary pipeline = fallback)
  assert.equal(recipeOf(KUCHNIA_WOW_MATERIAL), null, 'oliwka matowa — laminat (bez zmian)');
  assert.equal(recipeOf('m-brass18'), null, 'mosiądz — bez mikrostrktury');
  assert.equal(recipeOf('m-glass4'), null, 'szkło — bez mikrostrktury');
  assert.equal(recipeOf('m-glass-reeded'), null, 'szkło ryflowane — bez mikrostrktury');
  assert.equal(recipeOf('m-mirror'), null, 'lustro — bez mikrostrktury');
  assert.equal(recipeOf('m-mdf3'), null, 'płyta MDF — bez mikrostrktury');
  // 10 kuchni referencyjnych: każda ma blat (kamień 30/40, trawertyn, lastryko lub drewno) z receptą
  assert.equal(REF_KITCHENS.length, 10, '10 kuchni referencyjnych');
  for (const def of REF_KITCHENS) {
    const r = microRecipeFor(byId.get(def.topMat));
    assert.ok(r, def.kind + ': blat ' + def.topMat + ' ma receptę mikrostrktury');
    assert.ok(['terrazzo', 'travertine', 'stoneTop', 'wood'].includes(r.id), def.kind + ': typ blatu ' + r.id);
  }
  assert.equal(recipeOf('m-ref-01-top'), 'travertine', '#01 trawertyn ciepły');
  assert.equal(recipeOf('m-ref-03-top'), 'stoneTop', '#03 kompozyt biały (kamień)');
  assert.equal(recipeOf('m-ref-04-top'), 'terrazzo', '#04 lastryko jasne');
  assert.equal(recipeOf('m-ref-08-top'), 'stoneTop', '#08 czarny kamień');
  assert.equal(recipeOf('m-ref-10-top'), 'wood', '#10 dąb olejowany blat');
  assert.equal(recipeOf('m-ref-04-fluted'), 'fluted', '#04 dąb fluted');
  assert.equal(recipeOf('m-ref-03-front'), null, '#03 oliwka matowa (laminat)');
  // pozostałe kluczowe: biała cegła, len, fluted orzech/oliwka, trawertyn honowany/18, lastryko jasne
  assert.equal(recipeOf('m-brick-white18'), 'brick', 'biała cegła');
  assert.equal(recipeOf('m-linen18'), 'linen', 'len');
  assert.equal(recipeOf('m-walnut-fluted18'), 'fluted', 'orzech fluted');
  assert.equal(recipeOf('m-olive-fluted18'), 'fluted', 'oliwka fluted');
  assert.equal(recipeOf('m-travertine-honed18'), 'travertine', 'trawertyn honowany 18');
  assert.equal(recipeOf('m-terrazzo-light18'), 'terrazzo', 'lastryko jasne');
  assert.equal(recipeOf('m-oak-fluted18'), 'fluted', 'dąb fluted');
});

test('S485 (3): spec mikrostrktury — wzór z recepty, korekta definicji ref, rozmiar 1024–2048', () => {
  resetStore(store);
  ensureRefMaterials();
  const byId = materialMap();
  const spec = (id, opts) => microSpecFor(byId.get(id), opts);
  const ter = spec('m-terrazzo18');
  assert.equal(ter.recipe.id, 'terrazzo');
  assert.equal(ter.spec.family, 'stone'); assert.equal(ter.spec.subtype, 'terrazzo');
  assert.equal(ter.size, 1024);
  const fl = spec('m-oak-fluted18');
  assert.equal(fl.spec.family, 'wood'); assert.equal(fl.spec.subtype, 'fluted');
  assert.equal(fl.spec.size, 1024);
  // ref 'plain' z nazwą kamienia/drewna dostaje właściwy wzór (dotąd laminat 256 px)
  const refTra = spec('m-ref-01-top');
  assert.equal(refTra.spec.family, 'stone'); assert.equal(refTra.spec.subtype, 'travertine');
  const refTop = spec('m-ref-03-top');
  assert.equal(refTop.recipe.id, 'stoneTop'); assert.equal(refTop.spec.family, 'stone');
  assert.ok(refTop.spec.roughnessBase <= 0.45, 'kompozyt półmat (honowany), nie surowy beton: ' + refTop.spec.roughnessBase);
  assert.ok(refTop.spec.normalStrength <= 4, 'stonowany relief kompozytu');
  const refOak = spec('m-ref-09-oak');
  assert.equal(refOak.spec.family, 'wood'); assert.equal(refOak.spec.subtype, 'grain');
  const linen = spec('m-linen18');
  assert.equal(linen.recipe.id, 'linen'); assert.equal(linen.spec.family, 'fabric');
  assert.ok(linen.spec.roughnessBase >= 0.8, 'len matowy');
  // rozmiar: domyślnie 1024; 2048 dozwolone; powyżej 2048 clamp; opts.size < 1024 tylko podglądowo
  assert.equal(spec('m-terrazzo18', { size: 2048 }).size, 2048);
  assert.equal(spec('m-terrazzo18', { size: 4096 }).size, 2048, 'górny clamp 2048 px');
  assert.equal(spec('m-terrazzo18', { size: 128 }).size, 128, 'podgląd/testy mogą uzyć mniejszego rozmiaru');
  assert.equal(spec('m-white18'), null, 'laminat matowy → brak spec (fallback)');
  assert.equal(spec('m-brass18'), null);
});

test('S485 (4): 3 warstwy (albedo + normal + ORM/AO) — format, determinizm, AO wgłębień, fallback', () => {
  resetStore(store);
  ensureRefMaterials();
  const byId = materialMap();
  assert.equal(microLayersFor(byId.get('m-white18')), null, 'materiał spoza recept → null (fallback)');
  const reps = ['m-terrazzo18', 'm-travertine-slab10', 'm-brick-white18', 'm-oak-fluted18', 'm-oak-honey18', 'm-ref-03-top', 'm-linen18'];
  const S = 96; // podglądowy rozmiar — pełne 1024 px sprawdzane na materialFor (test 5)
  for (const id of reps) {
    const md = byId.get(id);
    const rec = microLayersFor(md, { size: S });
    assert.ok(rec, id + ': warstwy');
    assert.equal(rec.size, S);
    const n = S * S;
    assert.equal(rec.albedo.length, n * 4, id + ': albedo RGBA');
    assert.equal(rec.normal.length, n * 4, id + ': normal RGBA');
    assert.equal(rec.orm.length, n * 4, id + ': ORM RGBA');
    let aMin = 255, aMax = 0, nDev = 0, aoMin = 255, aoMax = 0, rMin = 255, rMax = 0, gDev = 0;
    for (let i = 0; i < n * 4; i += 4) {
      assert.equal(rec.albedo[i + 3], 255, id + ': albedo alpha');
      assert.equal(rec.normal[i + 3], 255, id + ': normal alpha');
      assert.equal(rec.orm[i + 2], 255, id + ': ORM B = metallic*1.0');
      assert.equal(rec.orm[i + 3], 255, id + ': ORM alpha');
      assert.ok(rec.normal[i + 2] >= 128, id + ': normalna na zewnątrz (nz >= 0)');
      nDev += Math.abs(rec.normal[i] - 128);
      const r = rec.albedo[i]; if (r < aMin) aMin = r; if (r > aMax) aMax = r;
      const ao = rec.orm[i]; if (ao < aoMin) aoMin = ao; if (ao > aoMax) aoMax = ao;
      const ro = rec.orm[i + 1]; if (ro < rMin) rMin = ro; if (ro > rMax) rMax = ro;
      gDev += Math.abs(rec.orm[i + 1] - 128);
    }
    assert.ok(nDev / n > 0.2, id + ': normalna niepłaska (' + (nDev / n).toFixed(2) + ')');
    assert.ok(aMax - aMin > 2, id + ': albedo z mikro-ziarnem (' + aMin + '–' + aMax + ')');
    assert.ok(aoMin < 248 && aoMax >= 240, id + ': AO ma wgłębienia (' + aoMin + '–' + aoMax + ')');
    assert.ok(rMin > 20 && rMax <= 255 && rMax - rMin > 2, id + ': roughness zróżnicowany (' + rMin + '–' + rMax + ')');
    // determinizm: ten sam dekor = te same piksele
    const rec2 = microLayersFor(md, { size: S });
    assert.deepEqual(rec.albedo, rec2.albedo, id + ': deterministyczne albedo');
    assert.deepEqual(rec.normal, rec2.normal, id + ': deterministyczny normal');
    assert.deepEqual(rec.orm, rec2.orm, id + ': deterministyczny ORM');
  }
  // różne kolory tego samego wzoru → inne albedo (seed/barwa z definicji materiału)
  const t1 = microLayersFor(byId.get('m-terrazzo18'), { size: 64 });
  const t2 = microLayersFor(Object.assign({}, byId.get('m-terrazzo-light18')), { size: 64 });
  assert.notDeepEqual(t1.albedo, t2.albedo, 'ciemne i jasne lastryko mają inne albedo');
});

test('S485 (5): materials.js — podpięcie 3 warstw w scenie (aoMap/ORM), cache, fallback i Kronospan', () => {
  resetStore(store);
  ensureRefMaterials();
  // S485: scene.js buduje materiały elementów przez materialFor (materials.js) — podpięcie automatyczne
  assert.ok(SCENE.includes("from './materials.js'"), 'scene.js importuje materials.js');
  assert.ok(MAT_JS.includes("from './materials-pbr.js'"), 'materials.js importuje mikrostrkturę PBR');
  assert.ok(MAT_JS.includes('function microTextures(md)'), 'helper cache mikrostrktur');
  assert.ok(MAT_JS.includes('} catch (e) { out = null; } // fallback: stary pipeline PBR'), 'fallback przy błędzie generowania');
  assert.ok((MAT_JS.match(/if \(micro\) \{ mat\.aoMap = orientedTexture\(micro\.orm/g) || []).length >= 2, 'aoMap=ORM w gałęzi drewna i kamienia/laminatu/tkaniny');
  assert.ok(MAT_JS.includes('const micro = (local || localPending || ktex) ? null : microTextures(md);'), 'S730: lokalne PBR > zdjęcie Kronospan > mikrostruktura (w Node/bez lokalnych tekstur: Kronospan > mikrostruktura jak dotad)');
  // pełne 1024 px: lastryko WOW (albedo + normal + ORM/AO), ref kompozyt #03 (stoneTop), laminat i mosiądz (fallback)
  const terMat = materialFor({ materialId: 'm-terrazzo18', width: 1200, height: 600, grain: 0 });
  assert.ok(terMat.aoMap && terMat.aoMap.isDataTexture, 'lastryko: aoMap (ORM)');
  assert.equal(terMat.aoMapIntensity, 0.55, 'siła AO (0.55)');
  assert.equal(terMat.map.image.width, 1024, 'albedo 1024 px');
  assert.equal(terMat.normalMap.image.width, 1024, 'normal 1024 px');
  assert.equal(terMat.roughnessMap.image.width, 1024, 'ORM 1024 px');
  assert.equal(terMat.roughnessMap, terMat.metalnessMap, 'ORM wspólne dla roughness + metalness');
  assert.equal(terMat.aoMap.source, terMat.roughnessMap.source, 'ORM wspólne źródło dla AO i roughness');
  // cache: kolejny materiał lastryka (inny rozmiar) używa tych samych danych źródłowych
  const terMat2 = materialFor({ materialId: 'm-terrazzo18', width: 600, height: 600, grain: 0 });
  assert.equal(terMat2.map.source, terMat.map.source, 'cache albedo');
  assert.equal(terMat2.aoMap.source, terMat.aoMap.source, 'cache ORM');
  // fluted (drewno): orientacja ziarna obraca normalne i ORM; router Kronospan nie dotyczy fluted
  const flMat = materialFor({ materialId: 'm-oak-fluted18', width: 600, height: 2200, grain: 0 }, 90);
  assert.ok(flMat.aoMap && Math.abs(flMat.aoMap.rotation - Math.PI / 2) < 1e-6, 'ORM obrócone z ziarnem');
  assert.ok(Math.abs(flMat.normalMap.rotation - Math.PI / 2) < 1e-6, 'normalne obrócone z ziarnem');
  // ref kompozyt (stoneTop) — kamień 30/40 mm
  const topMat = materialFor({ materialId: 'm-ref-03-top', width: 1200, height: 600 });
  assert.ok(topMat.aoMap && topMat.map.image.width === 1024, 'ref #03 kompozyt: mikrostrktura 1024 px');
  // fallback: laminat matowy, mosiądz, szkło — bez aoMap, stary pipeline
  const white = materialFor({ materialId: 'm-white18', width: 600, height: 600 });
  assert.ok(!white.aoMap, 'laminat: bez aoMap (fallback)');
  assert.equal(white.map.image.width, 256, 'laminat: 256 px jak dotąd');
  const brass = materialFor({ materialId: 'm-brass18', width: 600, height: 600 });
  assert.ok(!brass.aoMap && brass.map === null, 'mosiądz: stary pipeline');
});

test('S485 (6): pbr-textures — colorForParts wyodrębnione bez zmiany wyniku (regresja generateColorMap)', () => {
  assert.ok(PBR_SRC.includes('export function colorForParts(spec, p, base, out)'), 'colorForParts eksportowane');
  assert.ok(PBR_SRC.includes('export function sampleParts(spec, x, y, seed)'), 'sampleParts eksportowane');
  assert.ok(PBR_SRC.includes('export function vnoise('), 'vnoise eksportowane');
  assert.ok(PBR_SRC.includes('export function fbm(') && PBR_SRC.includes('export function hash2('), 'fbm/hash2 eksportowane');
  const md = { id: 'm-brick-white18', name: 'Biała cegła', kind: 'plain', category: 'stone', brick: true, color: '#ece7dc' };
  const spec = Object.assign({}, pbr.pbrSpec(md), { size: 32 });
  const viaGenerate = pbr.generateColorMap(spec, md.color);
  // równoważność: generateColorMap = pętla sampleParts + colorForParts
  const base = pbr.hexToRgb(md.color);
  const out = [0, 0, 0];
  const manual = new Uint8ClampedArray(32 * 32 * 4);
  for (let py = 0; py < 32; py++) for (let px = 0; px < 32; px++) {
    const p = pbr.sampleParts(spec, (px + 0.5) / 32, (py + 0.5) / 32, spec.seed >>> 0);
    pbr.colorForParts(spec, p, base, out);
    const o = (py * 32 + px) * 4;
    manual[o] = out[0]; manual[o + 1] = out[1]; manual[o + 2] = out[2]; manual[o + 3] = 255;
  }
  assert.deepEqual(viaGenerate, manual, 'generateColorMap identyczne jak colorForParts (refaktor S485 bez zmiany wyglądu)');
});
