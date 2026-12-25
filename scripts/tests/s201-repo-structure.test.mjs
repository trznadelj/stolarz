// S201: struktura repo, schemat projektu (normalizacja/migracje), auto-discovery testów.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as schema from '../../public/js/project-schema.js';
import * as constants from '../../public/js/constants.js';
import * as store from '../../public/js/store.js';
import { discoverTests, SKIP_FAST } from '../run-tests.mjs';
import './helpers.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');

function read(rel) { return fs.readFileSync(path.join(ROOT, rel), 'utf8'); }

test('S201: schemat projektu ma stałą wersję i allowlistę pól', () => {
  assert.equal(schema.PROJECT_SCHEMA_VERSION, 2);
  assert.equal(schema.PROJECT_SCHEMA_ID, 'stolarz-project');
  assert.ok(schema.KNOWN_FIELDS.includes('elements'));
  assert.ok(schema.KNOWN_FIELDS.includes('versioning'));
  assert.ok(schema.KNOWN_FIELDS.includes('measurement'));
  assert.ok(Object.isFrozen(schema.KNOWN_FIELDS));
});

test('S201: normalizeProject migruje stary projekt v1 (transform, decoration -> decor, defaulty)', () => {
  const legacy = {
    version: 1,
    name: 'Stary projekt',
    units: 'mm',
    elements: [
      { id: 'p1', type: 'panel', name: 'Płyta', width: '600', height: 400, thickness: 18 },
      { id: 'd1', type: 'decoration', name: 'Dekor', x: 10, y: 20, z: 30, ry: 0 },
      { id: 'n1', type: 'panel', name: 'Za wąska', width: -5, height: 100 }
    ],
    groups: [],
    hardware: [],
    tajnePole: 'drop me'
  };
  const out = schema.normalizeProject(legacy);
  assert.equal(out.version, 2);
  assert.equal(out.schema, 'stolarz-project');
  assert.equal('tajnePole' in out, false, 'nieznane pole najwyższego poziomu odrzucone');
  assert.deepEqual(out.elements[0].transform, { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 });
  assert.equal(out.elements[0].width, 600);
  assert.equal(out.elements[1].type, 'decor');
  assert.deepEqual(out.elements[1].transform, { x: 10, y: 20, z: 30, rx: 0, ry: 0, rz: 0 });
  assert.equal('x' in out.elements[1], false);
  assert.ok(out.elements[2].width >= 0.1, 'ujemna szerokość poprawiona');
  assert.deepEqual(out.room, { width: 3000, height: 2500, depth: 4000 });
  assert.equal(out.units, 'mm');
  assert.equal(out.floorType, 'planks');
  assert.equal(out.ceilingLight.enabled, false);
  assert.equal(out.layers.joints.visible, false);
  assert.equal(out.layers.panels.visible, true);
});

test('S201: normalizeProject usuwa niebezpieczne klucze i funkcje w całym drzewie', () => {
  const raw = JSON.parse('{"name":"X","elements":[{"id":"e1","type":"panel","width":600,"height":400,"__proto__":{"polluted":true},"constructor":"bad"}]}');
  raw.elements.push({ id: 'e2', type: 'model', model: 'kot.glb', fn: () => 1 });
  const out = schema.normalizeProject(raw);
  assert.equal(({}).polluted, undefined);
  assert.equal(Object.getPrototypeOf(out.elements[0]), Object.prototype);
  assert.equal(Object.prototype.hasOwnProperty.call(out.elements[0], 'constructor'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(out.elements[0], '__proto__'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(out.elements[1], 'fn'), false);
  assert.equal(out.elements[1].model, 'kot.glb');
});

test('S201: normalizeProject przyjmuje string JSON i odrzuca śmieci', () => {
  const out = schema.normalizeProject('{"name":"Z tekstu","elements":[]}');
  assert.equal(out.name, 'Z tekstu');
  assert.equal(out.version, 2);
  assert.equal(schema.normalizeProject('{zly json'), null);
  assert.equal(schema.normalizeProject(null), null);
  assert.equal(schema.normalizeProject([1, 2]), null);
  assert.equal(schema.normalizeProject(42), null);
});

test('S201: normalizeProject uzupełnia materiały domyślne i waliduje materiały/otwory', () => {
  const mats = [{ id: 'm-x', name: 'X', thickness: 18, kind: 'plain', color: '#ffffff', price: 10, category: 'uni' }];
  const out = schema.normalizeProject({ version: 1, materials: [], openings: [{ type: 'door', wall: 'sufit', pos: 5 }] }, { defaultMaterials: mats });
  assert.equal(out.materials.length, 1);
  assert.equal(out.materials[0].id, 'm-x');
  assert.equal(out.openings[0].type, 'door');
  assert.equal(out.openings[0].wall, 'back');
  assert.equal(out.openings[0].pos, 1);
  assert.equal(out.openings[0].open, 0);
  const badMat = schema.normalizeProject({ materials: [{ name: 'bez id' }, { id: 'ok', category: 'nieznana', color: 'red' }] });
  assert.equal(badMat.materials.length, 1);
  assert.equal(badMat.materials[0].id, 'ok');
  assert.equal('category' in badMat.materials[0], false);
  assert.equal(badMat.materials[0].color, '#cccccc');
});

test('S201: serializeProject stempluje wersję i usuwa _serverId; normalizacja jest idempotentna', () => {
  const data = {
    name: 'Kuchnia', version: 1, _serverId: 'srv-1',
    elements: [{ id: 'e1', type: 'panel', name: 'Płyta', width: 600, height: 400, thickness: 18, transform: { x: 1, y: 2, z: 3, rx: 0, ry: 0.5, rz: 0 } }]
  };
  const ser = schema.serializeProject(data);
  assert.equal(ser.version, schema.PROJECT_SCHEMA_VERSION);
  assert.equal(ser.schema, 'stolarz-project');
  assert.equal('_serverId' in ser, false);
  const again = schema.normalizeProject(ser);
  assert.deepEqual(again, ser, 'serializacja -> normalizacja daje ten sam obiekt');
});

test('S201: store.serializeProject / applyProjectData używają schematu', () => {
  store.setState(store.emptyState('Test'));
  store.state.elements.push(store.newPanel({ width: 800, height: 500 }));
  const saved = store.serializeProject();
  assert.equal(saved.version, schema.PROJECT_SCHEMA_VERSION);
  assert.equal(saved.elements[0].width, 800);
  assert.ok(saved.room && saved.room.width > 0);
  assert.ok(Array.isArray(saved.openings));

  // odczyt starego projektu z nieznanym polem i brakiem transform
  store.applyProjectData({ version: 1, name: 'Load', elements: [{ id: 'x1', type: 'panel', width: 500, height: 500 }], unknownJunk: 1 });
  assert.equal(store.state.version, schema.PROJECT_SCHEMA_VERSION);
  assert.deepEqual(store.state.elements[0].transform, { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 });
  assert.equal('unknownJunk' in store.state, false);
  assert.ok(Array.isArray(store.state.materials) && store.state.materials.length > 10, 'materiały domyślne po odczycie bez materiałów');
});

test('S201: constants.js — zamrożone stałe domenowe', () => {
  assert.ok(Object.isFrozen(constants.ELEMENT_TYPES));
  assert.equal(constants.ELEMENT_TYPES.PANEL, 'panel');
  assert.equal(constants.ELEMENT_TYPES.DECOR, 'decor');
  assert.ok(Object.isFrozen(constants.CONNECTOR_TYPES));
  assert.deepEqual([...constants.WALL_SIDES], ['back', 'front', 'left', 'right']);
  assert.equal(constants.WORK_MODES.FURNITURE, 'furniture');
});

test('S201: dokumentacja istnieje i linkuje się nawzajem', () => {
  const arch = read('docs/ARCHITECTURE.md');
  const model = read('docs/DATA-MODEL.md');
  const contrib = read('CONTRIBUTING.md');
  const readme = read('README.md');
  assert.ok(arch.includes('store.js') && arch.includes('DATA-MODEL.md'));
  assert.ok(arch.includes('Auto-discovery'));
  assert.ok(arch.includes('transform.ry') && arch.includes('radian'));
  assert.ok(model.includes('PROJECT_SCHEMA_VERSION') && model.includes('elements') && model.includes('transform'));
  assert.ok(model.includes('edgeBanding') && model.includes('ceilingLight') && model.includes('openings'));
  assert.ok(contrib.includes('i18n') && contrib.includes('pricing.js') && contrib.includes('templates/'));
  assert.ok(readme.includes('docs/ARCHITECTURE.md') && readme.includes('docs/DATA-MODEL.md') && readme.includes('CONTRIBUTING.md'));
  assert.ok(readme.includes('Dev quickstart'));
  assert.ok(read('public/vendor/README.md').includes('r160'));
  assert.ok(read('public/js/README.md').includes('type') && read('public/js/README.md').includes('module'));
  assert.equal(JSON.parse(read('public/js/package.json')).type, 'module');
});

test('S201: auto-discovery testów — fast/batch, @browser, SKIP_FAST, nowy plik', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.match(pkg.scripts.test, /scripts\/run-tests\.mjs --fast/);
  assert.match(pkg.scripts['test:batch'], /scripts\/run-tests\.mjs --batch/);

  const fast = discoverTests({ mode: 'fast' }).map((f) => path.basename(f));
  const batch = discoverTests({ mode: 'batch' }).map((f) => path.basename(f));
  assert.ok(fast.includes('s201-repo-structure.test.mjs'), 'bieżący test jest w fast (auto-discovery)');
  assert.ok(fast.includes('s197-floor-library.test.mjs'), 'nowe testy spoza listy też są w fast');
  assert.ok(batch.includes('rooms.test.mjs'), 'batch zawiera cięższe testy');
  assert.ok(!fast.includes('rooms.test.mjs'), 'fast pomija SKIP_FAST');
  for (const name of SKIP_FAST) assert.ok(!fast.includes(name), 'SKIP_FAST w fast: ' + name);
  assert.ok(batch.length >= fast.length);

  // tymczasowy katalog: zwykły test + test oznaczony @browser
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 's201-tests-'));
  try {
    fs.writeFileSync(path.join(tmp, 'a.test.mjs'), "import test from 'node:test';\n");
    fs.writeFileSync(path.join(tmp, 'b.test.mjs'), "// @browser\nimport test from 'node:test';\n");
    const found = discoverTests({ mode: 'fast', dir: tmp }).map((f) => path.basename(f));
    assert.deepEqual(found, ['a.test.mjs']);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
