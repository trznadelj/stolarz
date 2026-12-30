// S559: powrot do edycji kuchni na telefonie — hub „+ Dodaj” dostaje kafel „Kuchnia (kreator 2D)” → #btn-kitchen
// oraz dynamiczny „Edytuj kuchnię (2D)” → #btn-kitchen-resume (gdy istnieje zapisany ciag kuchni).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import * as hub from '../../public/js/add-hub.js';
import { readAppSrc } from './app-src.mjs';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const HTML = read('public/index.html');
const CSS = read('public/style.css');
const APP = readAppSrc();
const HUB = HTML.slice(HTML.indexOf('id="add-hub"'), HTML.indexOf('<div id="layout">'));
const KE = read('public/js/kitchen/kitchen-editor.js');
const tagOf = (id) => (HUB.match(new RegExp('<button[^>]*id="' + id + '"[^>]*>')) || [''])[0];

test('S559: hub „+ Dodaj” ma kafel Kuchnia (kreator 2D) → #btn-kitchen i kafel Edytuj kuchnię → #btn-kitchen-resume', () => {
  const kitchen = tagOf('ah-kitchen');
  const resume = tagOf('ah-kitchen-resume');
  assert.ok(kitchen, 'kafel #ah-kitchen w hubie');
  assert.match(kitchen, /data-ah-target="btn-kitchen"/, 'kafel Kuchnia klika #btn-kitchen');
  assert.ok(!/\bhidden\b/.test(kitchen), 'kafel Kuchnia widoczny od razu');
  assert.ok(resume, 'kafel #ah-kitchen-resume w hubie');
  assert.match(resume, /data-ah-target="btn-kitchen-resume"/, 'kafel Edytuj kuchnię klika #btn-kitchen-resume');
  assert.match(resume, /\bhidden\b/, 'kafel Edytuj kuchnię ukryty, dopoki nie ma ciagu kuchni');
  assert.ok(HUB.includes('data-i18n="ah.kitchen"') && HUB.includes('data-i18n="ah.kitchenSub"'), 'i18n kafla Kuchnia');
  assert.ok(HUB.includes('data-i18n="ah.kitchenResume"') && HUB.includes('data-i18n="ah.kitchenResumeSub"'), 'i18n kafla Edytuj kuchnię');
  assert.deepEqual(hub.ADD_HUB_TARGETS.slice(-2).map((x) => x.id + ':' + x.target), ['ah-kitchen:btn-kitchen', 'ah-kitchen-resume:btn-kitchen-resume'], 'ADD_HUB_TARGETS zawiera oba kafle');
  // istniejące idki docelowe zostaja w DOM (na telefonie S538 przenosi #sec-templates do #legacy-triggers, ale przyciski dzialaja)
  assert.ok(HTML.includes('id="btn-kitchen"') && HTML.includes('id="btn-kitchen-resume"'), 'przyciski docelowe w DOM');
});

test('S559: i18n PL/EN nowych kafli + parytet; etykiety kreatora bez zmian', () => {
  const par = i18n.checkI18nParity();
  assert.equal(par.ok, true, 'parytet: ' + JSON.stringify({ pl: par.missingInPl, en: par.missingInEn }));
  assert.equal(i18n.tIn('ah.kitchen', 'pl'), 'Kuchnia');
  assert.equal(i18n.tIn('ah.kitchen', 'en'), 'Kitchen');
  assert.equal(i18n.tIn('ah.kitchenResume', 'pl'), 'Edytuj kuchnię');
  assert.equal(i18n.tIn('ah.kitchenResume', 'en'), 'Edit kitchen');
  assert.equal(i18n.tIn('ah.kitchenSub', 'pl'), 'Ciąg mebli i AGD');
  assert.equal(i18n.tIn('ah.kitchenResumeSub', 'pl'), 'Zapisany ciąg');
  assert.equal(i18n.tIn('tpl.creatorKitchen', 'pl'), 'Kuchnia — kreator 2D');
  assert.equal(i18n.tIn('tpl.creatorKitchenResume', 'pl'), 'Edytuj kuchnię (2D)');
});

test('S559: kafel Edytuj kuchnię pokazuje sie tylko gdy istnieje kitchenRun (jak #btn-kitchen-resume)', () => {
  assert.match(APP, /const hasKitchenRun = !!\(store\.state && store\.state\.kitchenRun && Array\.isArray\(store\.state\.kitchenRun\.items\) && store\.state\.kitchenRun\.items\.length\);/, 'wspolny warunek kitchenRun');
  assert.match(APP, /const kbr = \$\('btn-kitchen-resume'\);\s*\n\s*if \(kbr\) kbr\.classList\.toggle\('hidden', !hasKitchenRun\);/, 'stary przycisk Edytuj kuchnie');
  assert.match(APP, /const kbrHub = \$\('ah-kitchen-resume'\);[\s\S]{0,160}if \(kbrHub\) kbrHub\.classList\.toggle\('hidden', !hasKitchenRun\);/, 'kafel huba synchronizowany z kitchenRun');
});

test('S559: klik kafli w hubie odpala #btn-kitchen / #btn-kitchen-resume (te same handlery co w Szablonach)', () => {
  const mk = (id) => {
    const cls = new Set(id === 'add-hub' ? ['add-hub', 'hidden'] : []);
    const handlers = [];
    return {
      id, handlers, clicks: 0,
      classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c), toggle: (c, on) => { if (on) cls.add(c); else cls.delete(c); } },
      setAttribute: () => {}, getAttribute: () => null,
      addEventListener: (type, fn) => { handlers.push({ type, fn }); },
      click() { this.clicks++; }
    };
  };
  const els = { 'add-hub': mk('add-hub'), 'btn-kitchen': mk('btn-kitchen'), 'btn-kitchen-resume': mk('btn-kitchen-resume') };
  const fakeDoc = { body: mk('body'), getElementById: (id) => els[id] || null, addEventListener: () => {} };
  const ctrl = hub.initAddHub({ $: (id) => els[id] || null, doc: fakeDoc });
  const click = els['add-hub'].handlers.find((h) => h.type === 'click').fn;
  ctrl.open();
  click({ target: { closest: (sel) => (sel === '[data-ah-target]' ? { getAttribute: () => 'btn-kitchen' } : null) } });
  assert.equal(els['btn-kitchen'].clicks, 1, 'kafel Kuchnia odpala #btn-kitchen');
  assert.equal(ctrl.visible(), true, 'S741: hub zostaje otwarty po wyborze kafla');
  click({ target: { closest: (sel) => (sel === '[data-ah-target]' ? { getAttribute: () => 'btn-kitchen-resume' } : null) } });
  assert.equal(els['btn-kitchen-resume'].clicks, 1, 'kafel Edytuj kuchnie odpala #btn-kitchen-resume');
  assert.equal(ctrl.visible(), true, 'S741: hub nadal otwarty po kolejnym kaflu');
  assert.match(KE, /const b1 = \$\('btn-kitchen'\); if \(b1\) b1\.addEventListener\('click', openFromTemplates\);/, 'handler #btn-kitchen bez zmian');
  assert.match(KE, /const b1r = \$\('btn-kitchen-resume'\); if \(b1r\) b1r\.addEventListener\('click', openFromTemplates\);/, 'handler #btn-kitchen-resume bez zmian');
  // stare kafle i FAB bez zmian (S478/S554: hub dalej otwiera FAB, nic nie koliduje)
  assert.ok(APP.includes("$('fab-add').onclick = () => { addHub.toggle(); }"), 'FAB → hub (S478/S554 bez zmian)');
  assert.match(CSS, /#add-hub \{[^}]*z-index:\s*85/, 'hub nad FAB (z-index 85) — kafle widoczne w Rzucie z FAB S554');
});
