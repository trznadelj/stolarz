// S624: wzornik STL do zawiasów Ø35 (link w instrukcji i dokumentacji) + szablon „Łóżko podnoszone" (płyta podnoszona, siłowniki gazowe).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as templates from '../../public/js/templates.js';
import * as bom from '../../public/js/bom.js';
import * as drc from '../../public/js/drc.js';
import * as asm from '../../public/js/assembly-steps.js';
import { buildInstructionHTML } from '../../public/js/production-package.js';
import { HINGE_JIG_FILE, HINGE_JIG_SPEC, hingeJigHTML } from '../../public/js/hinge-jig.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function parseBinarySTL(buf) {
  assert.equal(buf.toString('ascii', 0, 5), 'Stola', 'nagłówek STL');
  const n = buf.readUInt32LE(80);
  assert.equal(buf.length, 84 + n * 50, 'rozmiar STL = 84 + n×50');
  const pts = [];
  for (let i = 0; i < n; i++) {
    const o = 84 + i * 50 + 12;
    for (let v = 0; v < 3; v++) pts.push({ x: buf.readFloatLE(o + v * 12), y: buf.readFloatLE(o + v * 12 + 4), z: buf.readFloatLE(o + v * 12 + 8) });
  }
  return { n, pts };
}

test('S624-A: wzornik STL Ø35 istnieje, jest poprawnym binarnym STL z otworami 35/8/5 mm', () => {
  const file = path.join(ROOT, 'public', HINGE_JIG_FILE);
  assert.ok(fs.existsSync(file), 'plik public/' + HINGE_JIG_FILE);
  const buf = fs.readFileSync(file);
  const stl = parseBinarySTL(buf);
  assert.ok(stl.n >= 500, 'sensowna liczba trójkątów: ' + stl.n);
  assert.ok(buf.length > 20000, 'rozmiar STL: ' + buf.length);
  const xs = stl.pts.map((p) => p.x), ys = stl.pts.map((p) => p.y), zs = stl.pts.map((p) => p.z);
  const dx = Math.max(...xs) - Math.min(...xs), dy = Math.max(...ys) - Math.min(...ys), dz = Math.max(...zs) - Math.min(...zs);
  assert.ok(Math.abs(dx - HINGE_JIG_SPEC.plate.width) < 0.5, 'szerokość płyty 120: ' + dx);
  assert.ok(Math.abs(dy - HINGE_JIG_SPEC.plate.height) < 0.5, 'wysokość płyty 80: ' + dy);
  assert.ok(Math.abs(dz - HINGE_JIG_SPEC.plate.thickness) < 0.5, 'grubość płyty 8: ' + dz);
  const hasRadius = (cx, cy, r) => stl.pts.some((p) => Math.abs(Math.hypot(p.x - cx, p.y - cy) - r) < 0.35);
  assert.ok(hasRadius(0, 0, 17.5), 'otwór Ø35 (r=17.5) w płycie');
  for (const sx of [-1, 1]) assert.ok(hasRadius(sx * 24, 0, 4), 'otwór Ø8 przy ' + (sx * 24) + ' mm');
  for (const sy of [-1, 1]) assert.ok(hasRadius(0, sy * 22, 2.5), 'otwór Ø5 przy ' + (sy * 22) + ' mm');
  // otwór Ø35 faktycznie pusty w środku (brak wierzchołków głęboko wewnątrz promienia)
  const inside = stl.pts.filter((p) => Math.hypot(p.x, p.y) < 17.0);
  assert.equal(inside.length, 0, 'brak wypełnienia wewnątrz otworu Ø35');
  // skrypt generatora
  const gen = read('scripts/gen-hinge-jig-stl.mjs');
  assert.ok(gen.includes('JIG_SPEC') && gen.includes('writeBinarySTL') && gen.includes('public/stl/wzornik-zawias-35.stl'), 'skrypt generujący STL');
  assert.ok(gen.includes('dia: 35') && gen.includes('dia: 8') && gen.includes('dia: 5'), 'specyfikacja otworów w generatorze');
});

test('S624-A: link do wzornika w instrukcji (krok z zawiasami), HTML instrukcji i dokumentacji + i18n', () => {
  resetStore(store); i18n.setLang('pl');
  store.setRoom({ width: 4000, height: 2600, depth: 4000 });
  const tpl = templates.getTemplate('szafka');
  const els = templates.generateFor('szafka', Object.assign({}, tpl.defaults, { materialId: 'm-white18' }));
  els.forEach((e) => { e.groupId = 'g1'; });
  store.state.elements = els;
  store.state.groups = [{ id: 'g1', name: 'Szafka', memberIds: els.map((e) => e.id) }];
  const b = bom.computeBOM();
  const steps = asm.buildAssemblySteps(b.rows, { hardware: b.hardware });
  const fronts = steps.find((s) => s.key === 'fronts');
  assert.ok(fronts, 'krok „Drzwi / fronty”');
  assert.equal(fronts.jig, HINGE_JIG_FILE, 'krok z zawiasami ma link do wzornika (STL)');
  const html = buildInstructionHTML(b.rows, { hardware: b.hardware, project: 'S624', date: '2026-12-29' });
  assert.ok(html.includes('href="' + HINGE_JIG_FILE + '"'), 'instrukcja HTML: link do STL');
  assert.ok(html.includes('download') && html.includes('hinge-jig-dl'), 'link z atrybutem download');
  const stub = read('public/js/assembly-standalone.js');
  assert.ok(stub.includes('hinge-jig-dl') && stub.includes('s.jig'), 'instrukcja standalone renderuje link w kroku');
  const jig = hingeJigHTML();
  assert.ok(jig.includes(HINGE_JIG_FILE) && jig.includes('download'), 'hingeJigHTML');
  // dokumentacja
  const doc = read('docs/wzornik-zawias-35.md');
  assert.ok(doc.includes('../public/stl/wzornik-zawias-35.stl'), 'docs: link do pliku STL');
  assert.ok(doc.includes('Ø35') && doc.includes('Ø8') && doc.includes('Ø5'));
  assert.ok(doc.includes('gen-hinge-jig-stl.mjs'), 'docs: opis regeneracji');
  assert.ok(read('README.md').includes('docs/wzornik-zawias-35.md'), 'README: link do dokumentacji wzornika');
  const par = i18n.checkI18nParity();
  assert.equal(par.ok, true, 'parytet i18n: ' + JSON.stringify([par.missingInPl, par.missingInEn]));
  for (const k of ['asm.hingeJig.title', 'asm.hingeJig.link', 'asm.hingeJig.text']) {
    assert.ok(i18n.tIn(k, 'pl') !== k && i18n.tIn(k, 'en') !== k, 'klucz PL/EN: ' + k);
  }
});

test('S624-B: szablon „Łóżko podnoszone" — płyta podnoszona, stelaż, 2 siłowniki gazowe w BOM, 0 kolizji DRC', () => {
  resetStore(store); i18n.setLang('pl');
  store.setRoom({ width: 4000, height: 2600, depth: 4000 });
  const tpl = templates.getTemplate('lozko-podnoszone');
  assert.ok(tpl, 'szablon lozko-podnoszone istnieje');
  assert.equal(tpl.kind, 'lozko-podnoszone');
  assert.equal(templates.templateCategory('lozko-podnoszone'), 'bedroom');
  assert.equal(i18n.tIn('tpl.liftBed', 'pl'), 'Łóżko podnoszone (stelaż + siłownik)');
  assert.ok(i18n.tIn('tpl.liftBed', 'en') && i18n.tIn('tpl.liftBed', 'en') !== 'tpl.liftBed');
  assert.equal(tpl.defaults.platform, true);
  assert.equal(tpl.defaults.liftUp, true);
  assert.equal(tpl.defaults.drawers, 0);

  const els = templates.generateFor('lozko-podnoszone', Object.assign({}, tpl.defaults, { materialId: 'm-white18' }));
  assert.ok(els.length > 10, 'elementy łóżka: ' + els.length);
  els.forEach((e) => { e.groupId = 'g1'; e.transform.x = 0; e.transform.z = 0; });
  store.state.elements = els;
  store.state.groups = [{ id: 'g1', name: 'Łóżko podnoszone', memberIds: els.map((e) => e.id) }];
  const plat = els.find((e) => e.type === 'panel' && /Płyta podnoszona/.test(e.name || ''));
  assert.ok(plat, 'płyta podnoszona (szczebel) w 3D');
  assert.equal(plat.liftPart, true, 'płyta podnoszona jest częścią stelaża podnoszonego');
  assert.equal(plat.thickness, 18);
  assert.ok(plat.width > 1300 && plat.height > 1500, 'płyta podnoszona pokrywa stelaż: ' + plat.width + '×' + plat.height);
  assert.equal(els.filter((e) => e.type === 'panel' && /^Listwa|szczebel.*lamel/i.test(e.name || '') && e !== plat).length, 0, 'brak podwójnych lamel przy płycie podnoszonej');
  assert.equal(els.filter((e) => e.appliance === 'lift-frame').length, 1, 'rama stelaża podnoszonego');
  const gas = els.filter((e) => e.appliance === 'gas-lift');
  assert.equal(gas.length, 2, '2 siłowniki gazowe w 3D');
  assert.ok(gas.every((g) => g.liftHinge && g.noCollide !== false), 'siłowniki przypięte do stelaża podnoszonego (liftHinge)');
  assert.equal(els.filter((e) => e.type === 'drawer').length, 0, 'łóżko podnoszone bez szuflad (pełny front)');
  assert.ok(els.some((e) => e.type === 'panel' && /zagłówek|headboard/i.test(e.name || '')), 'zagłówek');
  assert.ok(els.some((e) => /Podnóżek|footboard/i.test(e.name || '')), 'podnóżek / pełny front');

  const b = bom.computeBOM();
  assert.equal(b.hardware.gasLift, 2, 'BOM: 2 siłowniki gazowe (gasLift)');
  assert.ok(b.rows.some((r) => /Płyta podnoszona/.test(r.name || '')), 'BOM: płyta podnoszona w liście części');
  assert.ok((b.hardware.liftStrut || 0) >= 0 && b.hardware.gasLift === 2, 'BOM okuć: siłowniki gazowe (gasLift)');
  const errs = drc.runDRC().filter((x) => x.kind === 'error');
  assert.equal(errs.length, 0, '0 błędów DRC: ' + errs.slice(0, 3).map((e) => e.text || e.code).join(' | '));
  // stary szablon z pojemnikiem i lamelami bez zmian
  resetStore(store); i18n.setLang('pl'); store.setRoom({ width: 4000, height: 2600, depth: 4000 });
  const old = templates.generateFor('lozko-pojemnik', Object.assign({}, templates.getTemplate('lozko-pojemnik').defaults, { materialId: 'm-white18' }));
  assert.ok(old.filter((e) => e.type === 'drawer').length === 2, 'lozko-pojemnik nadal z 2 szufladami');
  assert.equal(old.filter((e) => e.type === 'panel' && /Płyta podnoszona/.test(e.name || '')).length, 0, 'stary szablon bez płyty podnoszonej');
  assert.ok(old.filter((e) => e.liftPart && e.type === 'panel' && /^Listwa|Lamela/i.test(e.name || '')).length === 11, 'stary szablon z 11 lamelami');
});
