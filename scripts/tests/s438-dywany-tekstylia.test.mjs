// S438: jakość wizualizacji — tkane dywany (cień, splot, lamówka, frędzle), warianty oliwka/kilim,
// wzorzysty kilim w Salon/Sypialni, zagięcia pościeli i koca (tkaniny poza BOM).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as dec from '../../public/js/decorations.js';
import * as i18n from '../../public/js/i18n.js';
import { buildWowAppliance } from '../../public/js/wow-ceramics.js';
import { ROOM_PRESETS, ROOM_FURNISH, MIESZKANIE_FURNISH } from '../../public/js/rooms-data.js';

const exists = (p) => fs.existsSync(new URL('../../' + p, import.meta.url));
const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const allDecor = () => {
  const out = [];
  for (const p of ROOM_PRESETS) (ROOM_FURNISH[p.name] || []).forEach((f) => { if (f && f.dec) out.push(Object.assign({ room: p.name }, f)); });
  MIESZKANIE_FURNISH.forEach((f) => { if (f && f.dec) out.push(Object.assign({ room: 'Mieszkanie w bloku' }, f)); });
  return out;
};

test('S438: dywany — tkany splot, cień, lamówka, frędzle, 10–15 mm; warianty ecru/oliwka + wzorzysty kilim', () => {
  const rugs = [['dywan', 'wow-rug', '#d9cebc'], ['dywan-oliwka', 'wow-rug', '#6f7c4d'], ['dywan-kilim', 'wow-kilim', '#b5643c']];
  for (const [id, proc, color] of rugs) {
    const d = dec.decorationById(id);
    assert.ok(d, id + ': w katalogu dekoracji');
    assert.equal(d.proc, proc, id + ': proc ' + proc);
    assert.equal(String(d.color).toLowerCase(), color, id + ': kolor ' + color);
    assert.ok(d.flat === true, id + ': leży płasko');
    assert.ok(d.height >= 10 && d.height <= 15, id + ': podniesienie 10–15 mm (jest ' + d.height + ')');
    assert.ok(exists('public/icons/' + id + '.png'), id + ': ikona PNG');
    const pl = i18n.tIn(d.labelKey, 'pl'), en = i18n.tIn(d.labelKey, 'en');
    assert.ok(pl && pl !== d.labelKey && en && en !== d.labelKey, id + ': i18n PL/EN');
    // geometria: cień + ciało + wzór + frędzle; wysokość w 10–15 mm, w obrysie 1600×2200
    const g = buildWowAppliance(THREE, { appliance: proc, width: 1600, height: d.height, depth: 2200, color });
    const bb = new THREE.Box3().setFromObject(g);
    const sz = bb.getSize(new THREE.Vector3());
    assert.ok(bb.min.y >= -0.01 && bb.min.y <= 0.5, id + ': dół na podłodze');
    assert.ok(sz.y >= 10 && sz.y <= 15.5, id + ': grubość ' + sz.y.toFixed(1) + ' mm (10–15)');
    assert.ok(sz.x <= 1601 && sz.z <= 2201, id + ': w obrysie 1600×2200 (' + Math.round(sz.x) + '×' + Math.round(sz.z) + ')');
    assert.ok(g.children.length >= 50, id + ': bogata geometria (splot + lamówka + frędzle): ' + g.children.length);
    const thin = g.children.filter((m) => m.geometry && m.geometry.parameters && (m.geometry.parameters.width <= 20 || m.geometry.parameters.depth <= 20));
    assert.ok(thin.length >= 20, id + ': frędzle na krótszych bokach (' + thin.length + ')');
  }
  const WOWCER = read('public/js/wow-ceramics.js');
  assert.match(WOWCER, /function kilim/, 'wow-ceramics: kilim (wzór geometryczny)');
  assert.match(WOWCER, /diamond\(/, 'kilim: romby w polu');
});

test('S438: wzorzysty kilim w Salonie, oliwkowy dywan w Sypialni i poddaszu — bez bordowych', () => {
  const has = (room, id) => (ROOM_FURNISH[room] || []).some((f) => f && f.dec === id);
  assert.ok(has('Salon', 'dywan-kilim'), 'Salon: wzorzysty kilim (terakota/oliwka/ecru)');
  assert.ok(has('Sypialnia', 'dywan-oliwka'), 'Sypialnia: tkany dywan oliwkowy');
  assert.ok(has('Poddasze — szafa pod skos', 'dywan-oliwka'), 'Poddasze-szafa: oliwkowy dywan');
  assert.ok(allDecor().filter((f) => f.dec === 'dywan').length >= 5, 'pozostałe dywany ecru zostają');
  assert.ok(!allDecor().some((f) => f.dec === 'dywan' && f.color && !['#d9cebc', '#6f7c4d', '#b5643c'].includes(String(f.color).toLowerCase())), 'bez bordowych kolorów w pokojach');
  // dywany nie wystają z pokoi (tylko podłoga, wysokość ≤ 15 mm → poza kolizjami mebli)
  for (const f of allDecor().filter((x) => ['dywan', 'dywan-oliwka', 'dywan-kilim'].includes(x.dec))) {
    const d = dec.decorationById(f.dec);
    assert.ok(d && d.height <= 15, f.room + ': ' + f.dec + ' cienki (≤15 mm) — nie koliduje');
  }
});

test('S438: pościel i koce — zagięty brzeg kołdry i mankiet koca (tkaniny poza BOM), szablony pod limitem', () => {
  assert.ok(read('public/js/templates.js').split(/\r?\n/).length < 2400, 'templates.js < 2400 linii');
  const duvetName = i18n.tIn('n.duvet', 'pl'), throwName = i18n.tIn('n.throw', 'pl');
  for (const kind of ['lozko', 'lozko-pojemnik']) {
    resetStore(store);
    const tpl = templates.getTemplate(kind);
    const els = templates.generateFor(kind, Object.assign({}, tpl.defaults, { materialId: 'm-white18' }));
    const duv = els.filter((e) => e.name === duvetName);
    const thr = els.filter((e) => e.name === throwName);
    assert.ok(duv.length >= 2, kind + ': kołdra + zagięty brzeg');
    assert.ok(thr.length >= 2, kind + ': koc + mankiet');
    assert.ok(duv.every((e) => e.softPanel === true) && thr.every((e) => e.softPanel === true), kind + ': tkaniny poza BOM (softPanel)');
    assert.ok(els.some((e) => e.soft === 'pillow'), kind + ': miękka poduszka (profil pillow)');
  }
  const TPL = read('public/js/templates.js');
  assert.match(TPL, /dHem/, 'templates: zagięty brzeg kołdry');
  assert.match(TPL, /kCuff/, 'templates: mankiet koca');
});
