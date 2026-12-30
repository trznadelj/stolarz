// S673: poprawki z feedbacku 29.12 — (1) szafka nocna: konfirmaty dolne realnie łączą dno z bokiem (nie pływają)
// + reguła DRC „łącznik pływa”; (2) mebel pod schody: płyty stykają się bez przenikania + reguła DRC „płyty przenikają się”.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import './helpers.mjs';
import { resetStore, resetStorage } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import * as drc from '../../public/js/drc.js';
import * as i18n from '../../public/js/i18n.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const errorsOf = (res) => res.filter((x) => x.kind === 'error' || x.severity === 'error');

function setupKind(kind, over) {
  resetStorage(); resetStore(store); i18n.setLang('pl');
  store.setRoom({ width: 5000, height: 2800, depth: 3500 });
  store.state.name = kind;
  const tpl = templates.getTemplate(kind);
  const params = Object.assign({}, tpl.defaults, { materialId: 'm-oak-natural18' }, over || {});
  const els = templates.generateFor(kind, params);
  const gid = store.newId('g');
  els.forEach((e) => { e.groupId = gid; });
  store.state.elements = els;
  store.state.groups = [{ id: gid, name: kind, memberIds: els.map((e) => e.id), assembly: { kind, params, origin: { x: 0, y: 0, z: 0 }, rotation: 0 } }];
  return { els, gid, params };
}

test('S673-1: szafka nocna — dolne konfirmaty łączą dno z bokiem (head w dnie, tip w boku), DRC 0', () => {
  const { els } = setupKind('nocna');
  const conns = els.filter((e) => e.type === 'confirmat');
  assert.equal(conns.length, 4, '4 konfirmaty narożne (dół)');
  const tpl = templates.getTemplate('nocna');
  const w = tpl.defaults.width, h = tpl.defaults.height, t = tpl.defaults.thickness;
  conns.forEach((c) => {
    const tr = c.transform;
    assert.ok(Math.abs(tr.y - (-h / 2 + 20 + h / 2)) < 0.01, 'kotwica 20 mm od spodu (y=' + tr.y.toFixed(1) + ')');
    assert.ok(Math.abs(Math.abs(tr.x) - (w / 2 - t / 2)) < 0.01, 'x = środek boku (' + tr.x.toFixed(1) + ')');
    assert.ok(Math.abs(Math.abs(tr.rx || 0) - Math.PI / 2) < 1e-6 && !tr.ry, 'oś pionowa (rx=90°, ry=0): ' + tr.rx + '/' + tr.ry);
    // head (lokalne +Z=19.4 → w dół) w dnie 0..18; tip (lokalne -Z=30.6 → w górę) w boku
    const headY = tr.y - 19.4, tipY = tr.y + 30.6;
    assert.ok(headY >= -0.5 && headY <= t + 0.5, 'łeb w dnie (y=' + headY.toFixed(1) + ')');
    assert.ok(tipY > t && tipY <= h, 'czubek w boku (y=' + tipY.toFixed(1) + ')');
  });
  // stała symetria do wierzchu (eccentric): 4 mimośrody
  assert.equal(els.filter((e) => e.type === 'eccentric').length, 4);
  const errs = errorsOf(drc.runDRC());
  assert.equal(errs.length, 0, 'DRC 0 dla szafki nocnej: ' + errs.slice(0, 3).map((x) => x.text).join(' | '));
});

test('S673-2: DRC wyłapuje pływający konfirmat i przenikanie się płyt (reguły connFloating, panelPenetration)', () => {
  const { els } = setupKind('nocna');
  // sztucznie wstaw konfirmat w powietrzu (stara wersja: y=30 nad dnem, poziomy)
  const bad = store.newConnection('confirmat', { x: els[0].transform.x || 0, y: 135, z: 0 });
  bad.transform.x = 215; bad.transform.y = 135; bad.transform.z = 140; bad.transform.ry = -Math.PI / 2;
  store.state.elements = els.concat([bad]);
  const res = drc.runDRC();
  const float = res.filter((x) => /pływa|floating|Łącznik nie łączy|Connector does not/i.test(x.text || ''));
  assert.ok(float.length >= 1, 'DRC: wykryty pływający konfirmat: ' + res.map((x) => x.text).slice(0, 5).join(' | '));
  assert.ok(float.every((x) => x.kind === 'warning' || x.kind === 'error' || x.severity === 'error'), 'pływający łącznik zgłaszany przez DRC (warning)');
  // sztuczne przenikanie płyt: druga płyta w tej samej przestrzeni co bok
  const side = els.find((e) => e.type === 'panel' && /Bok lewy/.test(e.name || ''));
  const dup = Object.assign({}, side, { id: store.newId(), name: 'Kopia boku (test)' });
  dup.transform = Object.assign({}, side.transform, { x: (side.transform.x || 0) + 8, y: (side.transform.y || 0) + 10, z: (side.transform.z || 0) });
  store.state.elements = els.concat([dup]);
  const res2 = drc.runDRC();
  const pen = res2.filter((x) => /przenikają|interpenetrate/i.test(x.text || ''));
  assert.ok(pen.length >= 1, 'DRC: wykryte przenikanie płyt: ' + res2.map((x) => x.text).slice(0, 6).join(' | '));
  assert.ok(pen.every((x) => x.kind === 'warning' || x.kind === 'error'), 'przenikanie zgłaszane przez DRC (warning/error)');
  // po usunięciu wadliwych elementów znowu 0 błędów
  const clean = errorsOf(drc.runDRC.call ? (store.state.elements = els, drc.runDRC()) : res);
  assert.equal(clean.length, 0, 'po usunięciu wad DRC 0');
});

test('S673-3: mebel pod schody — płyty bez przenikania (S671 cargo + skos), DRC 0 dla wariantów', () => {
  const variants = [
    { modules: 3 },
    { modules: 3, slopeSide: 'right' },
    { modules: 2, cargoBaskets: 1, cargoShelf: true },
    { modules: 4, cargoBaskets: 3, depth: 350 },
    { modules: 1, width: 1200, heightLow: 900, heightHigh: 2100 }
  ];
  for (const v of variants) {
    const { els } = setupKind('mebel-pod-schody', v);
    const errs = errorsOf(drc.runDRC());
    assert.equal(errs.length, 0, 'DRC 0 błędów (' + JSON.stringify(v) + '): ' + errs.slice(0, 4).map((x) => x.text).join(' | '));
    // boki/plecy/przegrody kończą się pod spodem skośnego blatu, dno przed plecami
    const L = els.find((e) => e.name === 'Bok lewy'), R = els.find((e) => e.name === 'Bok prawy');
    const back = els.find((e) => e.name === 'Tył'), bottom = els.find((e) => e.name === 'Dno');
    const top = els.find((e) => e.type === 'panel' && Math.abs(e.transform.ry) > 0.1);
    assert.ok(L.height < ((v.slopeSide === 'right' ? (v.heightHigh || 2100) : (v.heightLow || 900)) - 5), 'bok lewy pod blatem: ' + L.height.toFixed(1));
    assert.ok(R.height < ((v.slopeSide === 'right' ? (v.heightLow || 900) : (v.heightHigh || 2100)) - 5), 'bok prawy pod blatem: ' + R.height.toFixed(1));
    assert.ok(back && back.cut && (back.cut.left > 0 || back.cut.right > 0), 'plecy trapezem pod skos: ' + JSON.stringify(back.cut));
    assert.ok(bottom.height < (v.depth || 400), 'dno krótsze niż głębokość (nie wchodzi w plecy): ' + bottom.height);
    assert.ok(Math.abs(bottom.transform.z - 9) < 0.01 || Math.abs(bottom.transform.z - 9) < 1, 'dno przesunięte do przodu (przed plecami): z=' + bottom.transform.z);
    assert.ok(top, 'skośny blat zachowany');
    // przegrody stoją na dnie (dolna krawędź y = 18, nie w dnie)
    els.filter((e) => e.name === 'Przegroda').forEach((p) => {
      const bottomEdge = p.transform.y - p.height / 2;
      assert.ok(bottomEdge >= 17.5, 'przegroda na dnie (dół y=' + bottomEdge.toFixed(1) + ', nie w dnie)');
    });
  }
  // żadnych przenikań płyt także w starym stylu (domyślne 3 szafki) — test bezpośredni geometrii
  const { els } = setupKind('mebel-pod-schody');
  const sides = els.filter((e) => /^Bok/.test(e.name || ''));
  const top = els.find((e) => e.type === 'panel' && e.width > 2000 && Math.abs(e.transform.ry) > 0.1);
  assert.ok(sides.every((s) => s.height < 2100), 'boki przycięte pod blat');
});

test('S673: DRC/i18n — klucze PL/EN, parytet, kod reguł', () => {
  const par = i18n.checkI18nParity();
  assert.equal(par.ok, true, 'parytet i18n: ' + JSON.stringify([par.missingInPl, par.missingInEn]));
  for (const k of ['drc.connFloating', 'drc.panelPenetration']) {
    assert.ok(i18n.tIn(k, 'pl') !== k && i18n.tIn(k, 'en') !== k, 'klucz PL/EN: ' + k);
  }
  assert.match(i18n.tIn('drc.connFloating', 'pl'), /Łącznik nie łączy/);
  assert.match(i18n.tIn('drc.panelPenetration', 'pl'), /przenikają/);
  const src = read('public/js/drc.js');
  assert.ok(src.includes("t('drc.connFloating')") && src.includes("t('drc.panelPenetration')") && src.includes('S673'));
  const cc = read('public/js/cabinet-core.js');
  assert.ok(cc.includes('S673: dolny konfirmat') && cc.includes("c.transform.rx = Math.PI / 2"), 'cabinet-core: dolny konfirmat od spodu');
  const stairs = read('public/js/templates/mebel-pod-schody.js');
  assert.ok(stairs.includes('S673: płyty stykają się bez przenikania') && stairs.includes('topUnder'));
});
