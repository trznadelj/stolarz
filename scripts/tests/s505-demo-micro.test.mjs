// S505: optymalizacja startu demo — microSize PBR 512 px w czasie ladowania WOW/U/szawlowej/mieszkania (jak ref w S503),
// z mozliwoscia pelnego 1024 px przez ?pbr=1024; po zbudowaniu sceny wraca 1024 px.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as materials from '../../public/js/materials.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const DEMOS = read('public/js/app-demos.js');

test('S505: demo loadery — microSize 512 px w czasie budowy sceny + powrot do 1024; ?pbr=1024 wymusza pelne', () => {
  assert.ok(DEMOS.includes("import * as materials from './materials.js'"), 'app-demos importuje materials.js');
  assert.ok(DEMOS.includes('const beginDemoMicro = (mobileLite) =>') && DEMOS.includes('const endDemoMicro = (prev) =>'), 'helpery begin/endDemoMicro (S540: opcjonalny mobileLite 256 px)');
  assert.ok(DEMOS.includes('materials.setMicroSize(full ? 0 : (mobileLite ? 256 : 512))'), 'domyslnie 512 px w demo (256 na telefonie), 0 (=1024) na ?pbr=1024'); // S540
  assert.ok(DEMOS.includes('[?&]pbr=1024'), 'parametr ?pbr=1024 obslugiwany');
  // wszystkie 4 ciezkie loadery (WOW, U, szawlowa, mieszkanie) ustawiaja i przywracaja rozmiar
  assert.equal((DEMOS.match(/const prevMicro = beginDemoMicro\([^)]*\);/g) || []).length, 3, '3 loadery: WOW/szawlowa/mieszkanie (S549: bez kuchnia-u)'); // S540: mieszkanie z flaga mobile
  assert.equal((DEMOS.match(/endDemoMicro\(prevMicro\)/g) || []).length, 3, '3 przywrocenia po zbudowaniu (S549: bez kuchnia-u)');
  const iW = DEMOS.indexOf('const loadKuchniaWowSample = () => {');
  const segW = DEMOS.slice(iW, iW + 4000);
  assert.ok(segW.indexOf('beginDemoMicro') < segW.indexOf('buildKuchniaWow()') && segW.indexOf('buildKuchniaWow()') < segW.indexOf('endDemoMicro'), 'WOW: 512 przed build, 1024 po buildScene');
  // materials nadal wspiera override (S503) i domyslnie 1024
  resetStore(store); i18n.setLang('pl');
  assert.equal(materials.getMicroSize(), 0, 'domyslnie pelne 1024 px');
  materials.setMicroSize(512);
  const mat = materials.materialFor({ materialId: 'm-terrazzo18', width: 1200, height: 600 });
  assert.ok(mat.aoMap && mat.normalMap.image.width === 512 && mat.map.image.width === 512, 'WOW lastryko w lazzie: 512 px');
  materials.setMicroSize(0);
  const mat2 = materials.materialFor({ materialId: 'm-oak-natural18', width: 1200, height: 600 });
  assert.ok(mat2.aoMap && mat2.normalMap.image.width === 1024, 'po starcie: 1024 px');
});
