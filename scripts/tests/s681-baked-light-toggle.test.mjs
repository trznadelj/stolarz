// S681: przełącznik „Oświetlenie wypieczone (lightmap)" — włącz/wyłącz baked light.
// Pokrycie: UI (sekcja Słońce / Jasność i ujęcia), i18n PL/EN, pamięć per pokój (localStorage),
// wyłączenie = reset lightmap podłogi/ścian/mebli + normalne światła/środowisko + schowany badge,
// włączenie = ponowne wczytanie lightmap (demo/share) + badge; integracja z loaderem i ?share.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as bl from '../../public/js/baked-light.js';
import * as i18n from '../../public/js/i18n.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const INDEX = read('public/index.html');
const APP = read('public/app.js');
const LOADER = read('public/js/lightmaps-loader.js');
const SHARE = read('public/js/share-view.js');
const I18N = read('public/js/i18n.js');

function mkStorage(init) {
  const m = Object.assign({}, init || {});
  return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; }, _map: m };
}
function mkCls() {
  const set = new Set();
  return { add: (c) => set.add(c), remove: (c) => set.delete(c), contains: (c) => set.has(c), toggle: (c, on) => { const v = on === undefined ? !set.has(c) : !!on; if (v) set.add(c); else set.delete(c); return v; } };
}
function mkDoc() {
  const badge = { id: 'lightmap-badge', classList: mkCls(), textContent: 'Oświetlenie: wypieczone (lightmap)' };
  const shareBadge = { id: 'share-badge', textContent: 'Oświetlenie: wypieczone (lightmap)' };
  const toggle = { id: 'baked-light-toggle', disabled: false, checked: false, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(t, fn) { this['on' + t] = fn; } };
  const hint = { id: 'baked-light-hint', textContent: '', attrs: {}, dataset: {}, setAttribute(k, v) { this.attrs[k] = v; } };
  const field = { id: 'baked-light-field', classList: mkCls() };
  const els = { 'lightmap-badge': badge, 'share-badge': shareBadge, 'baked-light-toggle': toggle, 'baked-light-hint': hint, 'baked-light-field': field };
  return { els, getElementById: (id) => els[id] || null };
}
function mkScene() {
  const calls = [];
  const s = {
    calls,
    photoreal: true,
    resetShareLightmap() { calls.push('resetFloor'); return true; },
    resetShareWallLightmap() { calls.push('resetWall'); return true; },
    resetShareFurnitureLightmap() { calls.push('resetFurn'); return true; },
    isPhotoreal() { return this.photoreal; },
    setPhotoreal(v) { calls.push('setPhotoreal:' + v); this.photoreal = !!v; },
    updateSun() { calls.push('updateSun'); },
    invalidate() { calls.push('invalidate'); }
  };
  return s;
}

test('S681 (1): UI — przełącznik „Oświetlenie wypieczone (lightmap)" w sekcji Słońce (Jasność i ujęcia) + i18n PL/EN', () => {
  const secStart = INDEX.indexOf('id="sec-sun"');
  const secEnd = INDEX.indexOf('<details', secStart + 10);
  const sec = INDEX.slice(secStart, secEnd > 0 ? secEnd : secStart + 3000);
  assert.ok(sec.includes('id="baked-light-field"'), 'pole w sekcji Słońce');
  assert.match(sec, /<input type="checkbox" id="baked-light-toggle">/, 'checkbox #baked-light-toggle');
  assert.ok(sec.includes('data-i18n="baked.toggle"'), 'etykieta i18n baked.toggle');
  assert.ok(sec.includes('id="baked-light-hint"') && sec.includes('data-i18n="baked.none"'), 'podpowiedź z i18n baked.none (brak lightmapy)');
  i18n.setLang('pl');
  assert.equal(i18n.t('baked.toggle'), 'Oświetlenie wypieczone (lightmap)');
  assert.equal(i18n.t('baked.none'), 'brak lightmapy dla tego pokoju');
  assert.match(i18n.t('baked.hint'), /wypieczone/i);
  i18n.setLang('en');
  assert.equal(i18n.t('baked.toggle'), 'Baked lighting (lightmap)');
  assert.equal(i18n.t('baked.none'), 'no lightmap for this room');
  i18n.setLang('pl');
  assert.ok(i18n.checkI18nParity().ok, 'parytet PL/EN');
  assert.ok(I18N.includes("'baked.badgeStandard': 'Oświetlenie: standardowe'") && I18N.includes("'baked.badgeStandard': 'Lighting: standard'"), 'badge standard PL/EN');
  assert.ok(APP.includes("import * as bakedLight from './js/baked-light.js'") && APP.includes('bakedLight.initBakedLightUi(document, i18n.t)'), 'app.js inicjalizuje przełącznik');
});

test('S681/S682 (2): pamięć per pokój/lightmapa w localStorage (S682: DOMYŚLNIE WYŁĄCZONE; on tylko po świadomym przełączeniu)', () => {
  const st = mkStorage();
  assert.equal(bl.bakedLightKey('demo', 'kuchnia'), 'demo:kuchnia');
  assert.equal(bl.bakedLightKey('share', 'salon'), 'share:salon');
  assert.equal(bl.bakedLightKey('demo', ''), '');
  assert.equal(bl.readBakedPref('demo:kuchnia', st), false, 'S682: domyślnie wyłączone');
  bl.writeBakedPref('demo:kuchnia', true, st);
  assert.equal(bl.readBakedPref('demo:kuchnia', st), true, 'on zapamiętane dla kuchni');
  assert.equal(bl.readBakedPref('demo:salon', st), false, 'inny pokój nadal wyłączony (per pokój)');
  assert.equal(bl.readBakedPref('share:kuchnia', st), false, 'inna lightmapa (share) niezależna');
  bl.writeBakedPref('demo:kuchnia', false, st);
  assert.equal(bl.readBakedPref('demo:kuchnia', st), false, 'off zapamiętane');
  assert.ok(st._map[bl.BAKED_STORAGE_KEY].includes('demo:kuchnia'), 'klucz stolarz_baked_light w localStorage');
  assert.ok(!APP.includes('bakedLight') || !INDEX.includes('name="baked'), 'nie zapisuje w projekcie');
});

test('S681 (3): wyłączenie — reset lightmap podłogi/ścian/mebli, normalne światła/środowisko (setPhotoreal), badge znika', () => {
  const doc = mkDoc();
  const sc = mkScene();
  bl.configureBakedLight({ scene: sc, doc });
  const off = bl.applyBakedLightOff(sc, doc);
  assert.equal(off, true);
  assert.deepEqual(sc.calls.filter((c) => c.startsWith('reset')), ['resetFloor', 'resetWall', 'resetFurn'], 'wszystkie lightmapy zdjęte');
  assert.ok(sc.calls.includes('setPhotoreal:true'), 'polityka świateł odświeżona (normalne światła/środowisko)');
  assert.ok(sc.calls.includes('updateSun') && sc.calls.includes('invalidate'), 'scena i klatka odświeżone (bramka S665)');
  assert.equal(doc.els['lightmap-badge'].classList.contains('hidden'), true, 'badge ?demo schowany');
  assert.equal(doc.els['share-badge'].textContent, 'Oświetlenie: standardowe', 'badge ?share przywrócony do normalnego (standardowe)');
  assert.equal(bl.BAKED_BADGE_STANDARD, 'Oświetlenie: standardowe');
});

test('S681 (4): przełącznik — off nie ładuje lightmap, on ponownie aktywuje źródło; stan per klucz', async () => {
  const doc = mkDoc();
  const sc = mkScene();
  bl.configureBakedLight({ scene: sc, doc });
  let applies = 0;
  const src = { key: 'demo:kuchnia', apply: () => { applies++; return true; } };
  assert.equal(bl.registerBakedLightSource(src), false, 'S682: domyślnie wyłączone');
  assert.equal(bl.isBakedLightAvailable(), true);
  await bl.setBakedLightEnabled(false);
  assert.equal(bl.isBakedLightEnabled(), false);
  assert.equal(applies, 0, 'off nie woła apply');
  assert.equal(sc.calls.includes('resetFloor'), true);
  assert.equal(doc.els['baked-light-toggle'].checked, false, 'checkbox odznaczony');
  assert.equal(doc.els['baked-light-hint'].attrs['data-i18n'], 'baked.hint', 'podpowiedź gdy lightmapa jest');
  await bl.setBakedLightEnabled(true);
  assert.equal(bl.isBakedLightEnabled(), true);
  assert.equal(applies, 1, 'on ponownie ładuje/aktywuje lightmapy');
  assert.equal(doc.els['baked-light-toggle'].checked, true, 'checkbox zaznaczony');
  // brak lightmapy w pokoju -> przełącznik wyszarzony z podpowiedzią
  bl.clearBakedLightSource();
  assert.equal(bl.isBakedLightAvailable(), false);
  assert.equal(doc.els['baked-light-toggle'].disabled, true, 'niedostępny bez lightmapy');
  assert.equal(doc.els['baked-light-hint'].attrs['data-i18n'], 'baked.none', 'podpowiedź: brak lightmapy dla tego pokoju');
});

test('S681 (5): integracja — loader ?demo rejestruje źródło per pokój i respektuje zapamiętany off; ?share ponownie ładuje lightmapy', () => {
  assert.ok(LOADER.includes("import { bakedLightKey, registerBakedLightSource, clearBakedLightSource, setBakedLightEnabled } from './baked-light.js'"), 'loader importuje moduł');
  assert.ok(LOADER.includes("registerBakedLightSource({ key: bakedLightKey('demo', key), apply: () => applyDemoLightmaps(slug, target), badge: 'demo' })"), 'loader rejestruje źródło demo');
  assert.ok(LOADER.includes('if (!wasEnabled) await setBakedLightEnabled(false, { persist: false });'), 'zapamiętany off wyłącza od razu po wczytaniu');
  assert.ok(LOADER.includes('clearBakedLightSource();'), 'reset (pokój bez lightmapy) = przełącznik niedostępny');
  assert.ok(SHARE.includes("import { bakedLightKey, registerBakedLightSource, setBakedLightEnabled } from './baked-light.js'"), 'share-view importuje moduł');
  assert.ok(SHARE.includes('async function applyShareLightmapSet(manifest, id)'), 'helper ponownego wczytania lightmap ?share');
  for (const fn of ['scene.setShareLightmap(tex', 'scene.setShareLightmapNight(tex', 'scene.setShareWallLightmap(wt', 'scene.setShareWallLightmapNight(wt', 'scene.setShareFurnitureLightmap(ft']) {
    assert.ok(SHARE.includes(fn), 'share helper: ' + fn);
  }
  assert.ok(SHARE.includes("registerBakedLightSource({ key: bakedLightKey('share', manifest.id)"), 'źródło ?share per manifest');
  assert.ok(SHARE.includes("const sb = document.getElementById('share-badge'); if (sb) sb.textContent = manifest.night ? PHOTO_BADGE_NIGHT : PHOTO_BADGE;"), 'on przywraca badge wypieczone w ?share');
  assert.ok(SHARE.includes('if (!wasEnabled) await setBakedLightEnabled(false, { persist: false });'), 'zapamiętany off respektowany w ?share');
  // S665/S647: wyłączenie odświeża klatkę przez invalidate (bramka renderu nie stoi w miejscu)
  assert.ok(read('public/js/baked-light.js').includes("if (typeof s.invalidate === 'function') s.invalidate()"), 'invalidate po zmianie (S665)');
});
