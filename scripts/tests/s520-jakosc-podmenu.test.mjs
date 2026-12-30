// S520: „Jakość obrazu” to teraz podmenu w menu trybu renderowania (nie luźne pozycje na dole).
// Idki/atrybuty przycisków jakości (data-quality auto/high/low) bez zmian — testy S265/S254/S192 nadal działają.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const HTML = read('public/index.html');
const APP = read('public/app.js');
const CSS = read('public/style.css');
const S520 = CSS.slice(CSS.indexOf('/* === S520:'));

test('S520 (1): podmenu „Jakość obrazu” w #render-menu — pozycja + zwinięty panel z 3 opcjami', () => {
  const menu = HTML.slice(HTML.indexOf('id="render-menu"'), HTML.indexOf('id="view-rot-right"'));
  assert.ok(menu.includes('id="render-quality-item"'), 'pozycja podmenu „Jakość obrazu”');
  const item = menu.slice(menu.indexOf('<button id="render-quality-item"'), menu.indexOf('</button>', menu.indexOf('id="render-quality-item"')) + 9);
  assert.ok(item.includes('class="file-submenu-btn"'), 'styl pozycji podmenu (jak Raytracing)');
  assert.ok(item.includes('aria-haspopup="true"') && item.includes('aria-expanded="false"'), 'aria jak przy podmenu');
  assert.ok(item.includes('data-i18n="quality.title"'), 'etykieta z i18n');
  assert.ok(item.includes('id="quality-current-label"'), 'podgląd aktualnej jakości w opisie');
  assert.ok(menu.includes('id="render-quality-sub" class="render-submenu hidden"'), 'panel podmenu domyślnie zwinięty');
  const sub = menu.slice(menu.indexOf('id="render-quality-sub"'), menu.indexOf('</div>', menu.indexOf('id="render-quality-sub"')));
  const qs = [...sub.matchAll(/data-quality="([a-z]+)"/g)].map((m) => m[1]);
  assert.deepEqual(qs, ['auto', 'high', 'low'], '3 opcje jakości w podmenu (kolejność auto/high/low)');
  for (const q of ['auto', 'high', 'low']) {
    const i = sub.indexOf('data-quality="' + q + '"');
    const btn = sub.slice(sub.indexOf('<button', i >= 0 ? sub.lastIndexOf('<button', i) : 0), sub.indexOf('</button>', i));
    assert.ok(btn.includes('class="menu-ico"'), 'ikona przy opcji ' + q);
    assert.ok(btn.includes('class="view-toggle"'), 'klasa view-toggle zachowana (' + q + ')');
  }
  // podmenu jest pod pozycją Raytracing (kolejność menu bez zmian)
  assert.ok(menu.indexOf('id="render-quality-item"') > menu.indexOf('id="render-ray-sub"'), 'jakość na końcu menu, po Raytracing');
});

test('S520 (2): nie ma już luźnej etykiety „Jakość obrazu” i luźnych przycisków poza podmenu', () => {
  const menu = HTML.slice(HTML.indexOf('id="render-menu"'), HTML.indexOf('id="view-rot-right"'));
  assert.ok(!/class="file-menu-label"[^>]*data-i18n="quality\.title"/.test(menu), 'brak starej luźnej etykiety');
  const subStart = menu.indexOf('id="render-quality-sub"');
  const subEnd = menu.indexOf('</div>', subStart);
  const outside = menu.slice(0, subStart) + menu.slice(subEnd);
  for (const q of ['data-quality="auto"', 'data-quality="high"', 'data-quality="low"']) {
    assert.ok(!outside.includes(q), 'opcja tylko w podmenu: ' + q);
  }
  assert.equal((menu.match(/data-i18n="quality\.title"/g) || []).length, 1, 'tytuł „Jakość obrazu” tylko raz (pozycja podmenu)');
  // 5 głównych trybów renderu nadal na górze (S265/S254)
  const mainBtns = [...menu.matchAll(/<button[^>]*(data-render="(normal|fast|photo)"|id="render-ray-item")/g)];
  assert.equal(mainBtns.length, 4, '4 główne pozycje renderu (S578: bez HDRI)');
  const pFast = menu.indexOf('data-render="fast"'), pNormal = menu.indexOf('data-render="normal"'), pPhoto = menu.indexOf('data-render="photo"'), pRay = menu.indexOf('id="render-ray-item"');
  assert.ok(pFast < pNormal && pNormal < pPhoto && pPhoto < pRay, 'kolejność trybów renderu zachowana');
});

test('S520 (3): JS — podmenu rozwija/zwija pozycja, render-btn zwija, opis pokazuje aktualną jakość', () => {
  assert.ok(APP.includes("const renderQualityItem = $('render-quality-item'), renderQualitySub = $('render-quality-sub');"), 'uchwyty podmenu');
  assert.ok(APP.includes("const open = renderQualitySub.classList.toggle('hidden') === false;"), 'rozwijanie/zwijanie po kliknięciu pozycji');
  assert.ok(APP.includes("renderQualityItem.setAttribute('aria-expanded', open ? 'true' : 'false');"), 'aria-expanded synchronizowane');
  assert.ok(APP.includes("renderQualitySub.classList.add('hidden');") && APP.includes("renderQualityItem.setAttribute('aria-expanded', 'false');"), 'zwijanie przy otwieraniu menu renderu');
  assert.ok(APP.includes("const ql = $('quality-current-label'); if (ql) ql.textContent = i18n.t(cur === 'high' ? 'quality.high' : (cur === 'low' ? 'quality.low' : 'quality.auto'));"), 'aktualna jakość w opisie pozycji');
  // dotychczasowy wybór jakości nadal działa (ten sam handler)
  assert.ok(APP.includes("document.querySelectorAll('#render-menu button[data-quality]').forEach((b) => {"), 'wybór jakości po data-quality bez zmian');
  assert.ok(APP.includes("withLightBusy(() => { scene.setQualityProfile(b.dataset.quality); syncQualityUI(); }"), 'setQualityProfile jak dotąd');
  // pokazanie menu renderu zwija też podmenu jakości (spójne z Raytracing)
  assert.ok(APP.indexOf("renderQualitySub.classList.add('hidden');") > APP.indexOf("const renderQualityItem"), 'kod w sekcji menu renderu');
});

test('S520 (4): i18n PL/EN etykiet jakości + parytet; CSS podmenu', () => {
  const par = i18n.checkI18nParity();
  assert.equal(par.ok, true, 'parytet: ' + JSON.stringify([par.missingInPl, par.missingInEn]));
  i18n.setLang('pl');
  assert.equal(i18n.t('quality.title'), 'Jakość obrazu');
  assert.match(i18n.t('quality.auto'), /Auto/);
  assert.equal(i18n.t('quality.high'), 'Wysoka');
  assert.equal(i18n.t('quality.low'), 'Niska');
  i18n.setLang('en');
  assert.equal(i18n.t('quality.title'), 'Image quality');
  assert.match(i18n.t('quality.auto'), /Auto/);
  assert.equal(i18n.t('quality.high'), 'High');
  assert.equal(i18n.t('quality.low'), 'Low');
  i18n.setLang('pl');
  assert.ok(S520.length > 120, 'blok S520 w style.css');
  assert.match(S520, /#render-quality-item \.menu-sub \{[^}]*margin-left:\s*auto/, 'aktualna jakość po prawej stronie pozycji');
  const mob = S520.slice(S520.indexOf('@media (max-width: 820px)'));
  assert.match(mob, /#render-quality-sub button \{[^}]*min-height:\s*var\(--tap\)/, 'na telefonie opcje podmenu >= 44 px');
  assert.ok(CSS.includes('.render-submenu { display: flex; flex-direction: column;'), 'styl podmenu współdzielony z Raytracing');
  const noBraces = S520.replace(/\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g, '{}');
  const top = noBraces.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('/*') && !l.startsWith('@media') && l !== '{}');
  assert.deepEqual(top, [], 'tylko @media na najwyższym poziomie S520');
});
