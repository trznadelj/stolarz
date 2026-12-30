// S443: domknięcie luk wizualnych kuchni referencyjnych — proceduralne tekstury (trawertyn, lastryko, biała cegła,
// fluted inne niż dąb), uchwyty (mosiężny łuk 128, Gola 128, czarny Gola), blaty kamienne 30/40 mm, LED cokołu.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import { pbrSpec, generatePBR } from '../../public/js/pbr-textures.js';
import { HANDLES, handleById, handleSpecFor, handleEntryFor } from '../../public/js/handles.js';
import { COUNTERTOP_PRESETS, normalizeBlatThickness, applyBlatPresetToRun, countertopPreset } from '../../public/js/countertop-presets.js';
import { buildRefKitchen } from '../../public/js/demo-kuchnie-ref.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const matOf = (id) => { resetStore(store); return (store.state.materials || []).find((m) => m && m.id === id) || null; };

test('S443: proceduralne tekstury powierzchni — trawertyn, lastryko, biała cegła, fluted (orzech/oliwka) + i18n', () => {
  const ids = ['m-travertine-honed18', 'm-terrazzo-light18', 'm-brick-white18', 'm-walnut-fluted18', 'm-olive-fluted18'];
  resetStore(store);
  for (const id of ids) {
    const md = (store.state.materials || []).find((m) => m && m.id === id);
    assert.ok(md, id + ': materiał w store');
    assert.ok(md.name && md.name.length > 3, id + ': sensowna nazwa (' + md.name + ')');
    for (const lang of ['pl', 'en']) {
      const lab = i18n.tIn('mat.' + id, lang);
      assert.ok(lab && lab !== 'mat.' + id, 'mat.' + id + ' i18n ' + lang + ': ' + lab);
    }
  }
  const tr = pbrSpec(matOf('m-travertine-honed18'));
  assert.equal(tr.family, 'stone'); assert.equal(tr.subtype, 'travertine'); assert.equal(tr.honed, true, 'trawertyn honowany');
  const te = pbrSpec(matOf('m-terrazzo-light18'));
  assert.equal(te.family, 'stone'); assert.equal(te.subtype, 'terrazzo', 'lastryko (terrazzo)');
  const br = pbrSpec(matOf('m-brick-white18'));
  assert.equal(br.family, 'stone'); assert.equal(br.subtype, 'brick', 'biała cegła');
  // tekstura cegły: fuga ciemniejsza od cegły, mapa koloru zróżnicowana (nie jednolita biel)
  const pbr = generatePBR(matOf('m-brick-white18'));
  const col = pbr.color;
  let mn = 255, mx = 0;
  for (let i = 0; i < col.length; i += 4) { const l = (col[i] + col[i + 1] + col[i + 2]) / 3; if (l < mn) mn = l; if (l > mx) mx = l; }
  assert.ok(mx - mn > 20, 'cegła: kontrast cegła/fuga ' + Math.round(mx - mn));
  assert.ok(mn < 200 && mx > 215, 'cegła: fuga ciemna, cegła jasna (' + Math.round(mn) + '..' + Math.round(mx) + ')');
  for (const id of ['m-walnut-fluted18', 'm-olive-fluted18', 'm-oak-fluted18']) {
    const sp = pbrSpec(matOf(id));
    assert.equal(sp.subtype, 'fluted', id + ': fluted');
    assert.ok(sp.flutes >= 12, id + ': reedy');
  }
  // źródło PBR ma obsługę brick i fluted niezależnie od kind
  const PBR = read('public/js/pbr-textures.js');
  assert.match(PBR, /subtype === 'brick'/, 'pbr-textures: geometria cegły');
  assert.match(PBR, /if \(md && md\.fluted\)/, 'pbr-textures: fluted przed gałęzią kind');
});

test('S443: uchwyty — mosiężny łukowy 128 mm, Gola 128 mm, czarny profil Gola (katalog + BOM/spec + i18n)', () => {
  const brass = handleById('bar-128-brass');
  assert.equal(brass.type, 'bar', 'mosiężny: typ bar (łukowy)');
  assert.equal(brass.len, 128, 'rozstaw 128 mm');
  assert.equal(brass.finish, 0xb08d57, 'mosiądz #B08D57');
  assert.equal(brass.mountHoles, 2);
  const g128 = handleById('gola-128');
  assert.equal(g128.type, 'gola', 'Gola 128: profil bezuchwytowy');
  assert.equal(g128.finish, 0x23262b, 'Gola 128: czarny');
  assert.equal(g128.len, 128);
  const gb = handleById('gola-black');
  assert.equal(gb.type, 'gola'); assert.equal(gb.finish, 0x23262b, 'czarny profil Gola');
  for (const id of ['bar-128-brass', 'gola-128', 'gola-black']) {
    assert.ok(HANDLES.some((h) => h.id === id), id + ': w HANDLES');
    assert.equal(handleEntryFor({ handleModel: id }).id, id, id + ': wpis BOM');
    for (const lang of ['pl', 'en']) {
      const k = handleById(id).labelKey;
      assert.ok(k && i18n.tIn(k, lang) && i18n.tIn(k, lang) !== k, id + ': i18n ' + lang);
    }
  }
  const sb = handleSpecFor({ handleModel: 'bar-128-brass' });
  assert.equal(sb.type, 'bar'); assert.equal(sb.finish, 0xb08d57);
  const sg = handleSpecFor({ handleModel: 'gola-128' });
  assert.equal(sg.type, 'gola');
  // czajnik/dishwasher w kitchen nie rysuje już tylko 'gola'/'gola-brass' — obsługuje każdy profil Gola
  const APPL = read('public/js/appliances.js');
  assert.match(APPL, /gola/i, 'appliances: profile Gola');
});

test('S443: presety blatu kamiennego 30 i 40 mm (obok kamien20) — grubość, krawędź, i18n', () => {
  const ids = COUNTERTOP_PRESETS.map((p) => p.id);
  for (const [id, th] of [['kamien20', 20], ['kamien30', 30], ['kamien40', 40]]) {
    assert.ok(ids.includes(id), id + ': preset w COUNTERTOP_PRESETS');
    const p = countertopPreset(id);
    assert.equal(p.thickness, th, id + ': grubość ' + th);
    assert.equal(p.materialKind, 'stone');
    assert.equal(p.edge, 'chamfer45', id + ': fazowana krawędź');
    for (const lang of ['pl', 'en']) {
      const lab = i18n.tIn(p.labelKey, lang);
      assert.ok(lab && lab !== p.labelKey && lab.includes(String(th)), p.labelKey + ' i18n ' + lang + ': ' + lab);
    }
  }
  assert.equal(normalizeBlatThickness(35, 'kamien30'), 30, 'kamien30: twardo 30 mm');
  assert.equal(normalizeBlatThickness(99, 'kamien40'), 40, 'kamien40: twardo 40 mm');
  const run = applyBlatPresetToRun({}, 'kamien40');
  assert.equal(run.topThickness, 40); assert.equal(run.blatEdge, 'chamfer45'); assert.equal(run.blatPreset, 'kamien40');
});

test('S443: podświetlenie cokołu jako element LED (kuchnie referencyjne #03/#09) + i18n', () => {
  const name = i18n.tIn('n.plinthLed', 'pl');
  assert.equal(name, 'Taśma LED cokołu');
  assert.equal(i18n.tIn('n.plinthLed', 'en'), 'Plinth LED strip');
  const leds = (els) => (els || []).filter((e) => e && e.light === true && e.name === name);
  resetStore(store); i18n.setLang('pl');
  buildRefKitchen('kuchnia-ref-03');
  const e03 = store.state.elements || [];
  const l03 = leds(e03);
  assert.ok(l03.length >= 1, '#03: taśma LED cokołu (' + l03.length + ')');
  l03.forEach((l) => {
    assert.equal(l.type, 'panel');
    assert.equal(l.lightKind, 'cob');
    assert.ok(l.width >= 120 && l.height === 10, 'wymiary taśmy: ' + l.width + '×' + l.height);
    assert.equal(l.noCollide, true, 'LED poza kolizjami');
  });
  const g = (store.state.groups || []).find((x) => x && x.kitchenPart === 'plinth-led');
  assert.ok(g, '#03: grupa plinth-led');
  // kuchnia bez flagi nie dostaje taśmy cokołu
  resetStore(store); i18n.setLang('pl');
  buildRefKitchen('kuchnia-ref-01');
  assert.equal(leds(store.state.elements || []).length, 0, '#01: bez LED cokołu (domyślnie wyłączone)');
  // run default ma flagę plinthLed=false
  const KR = read('public/js/kitchen/kitchen-runs.js');
  assert.match(KR, /plinthLed: false/);
});
