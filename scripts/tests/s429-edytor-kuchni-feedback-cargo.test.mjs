import { readAppSrc } from './app-src.mjs';
// S429: edytor 2D kuchni (po S425) — „Zgłoś uwagę” naprawdę otwiera okno uwag z edytora (fullscreen overlay),
// jeden wpis „Szafka Cargo” w palecie i selekcie „Typ szafki” (bez Cargo Maxima / Cargo wysokie 300), stare TYPE_MAP działają.
import test from 'node:test';
import { kitchenSource } from './kitchen-src.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as kitchen from '../../public/js/kitchen.js';
import * as i18n from '../../public/js/i18n.js';
import * as feedback from '../../public/js/feedback.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const K = kitchenSource();
const WARD = read('public/js/wardrobe.js');
const CAB = read('public/js/cabinet.js');
const FB = read('public/js/feedback.js');
const SHELL = read('public/js/editor-shell.js');
const CSS = read('public/style.css');

function baseRun(over) {
  return Object.assign({
    wall: 'back', wallLength: 3960, offset: 0, upperOffset: 0, ceilingHeight: 2500,
    material: 'm-white18', bodyMaterial: 'm-white18', topMaterial: 'm-sonoma18',
    slope: { enabled: false, low: 1600, high: 2500, side: 'left', start: 0, len: 0 },
    items: []
  }, over || {});
}
function setup(run) {
  store.setState(store.emptyState('S429'));
  store.setRoom({ width: 4000, height: 2500, depth: 3500 });
  store.setOpenings([]);
  kitchen.setKitchenRun(run);
}

test('S429 (1): klik w „💬 Zgłoś uwagę” w edytorze kuchni otwiera okno feedbacku (delegacja + lazy init + sync)', async () => {
  // przycisk w nagłówku edytora (overlay), renderowany z klasą kd-feedback
  assert.ok(K.includes("id: 'kt-feedback', key: 'feedback.button', cls: 'kd-feedback', hidden: true"), 'przycisk w nagłówku edytora kuchni');
  assert.ok(SHELL.includes("(b.cls ? ' class=\"' + b.cls + '\"' : '')") && SHELL.includes("(b.hidden ? ' hidden' : '')"), 'editor-shell renderuje klasę/ukrycie');
  // feedback.js: delegacja kliknięć .kd-feedback (działa w overlay i po każdym re-renderze edytora)
  assert.ok(FB.includes('export function bindFeedbackTriggers') && FB.includes("closest('.kd-feedback')"), 'delegacja kliknięć .kd-feedback');
  assert.ok(FB.includes('export async function openFeedbackDialog') && FB.includes('st = await initFeedback('), 'lazy init: otwarcie okna nawet gdy backend nie był jeszcze sprawdzony');
  assert.ok(FB.includes('export function syncFeedbackButtons') && FB.includes("querySelectorAll('.kd-feedback')"), 'synchronizacja widoczności przycisków');
  assert.ok(FB.includes('MutationObserver') && FB.includes('syncFeedbackButtons(d, w)'), 'odsłanianie przycisku po dynamicznym renderze edytora 2D');
  assert.ok(FB.includes("const boot = () => { try { bindFeedbackTriggers(document, window); } catch (e) {} initFeedback().then(() => syncFeedbackButtons(document, window))"), 'auto-start wiąże delegację i sync po starcie');
  // okno feedbacku jest NAD overlaye edytora (z-index) i poza jego drzewem (append do body)
  const zFb = Number((CSS.match(/\.fb-overlay\s*\{[^}]*z-index:\s*(\d+)/) || [])[1]);
  const zKt = Number((CSS.match(/#overlay-kitchen\s*\{[^}]*z-index:\s*(\d+)/) || [])[1]);
  assert.ok(zFb > zKt && zFb >= 4000, 'fb-overlay (z=' + zFb + ') nad overlay-kitchen (z=' + zKt + ')');
  assert.ok(FB.includes('doc.body && doc.body.appendChild') && FB.includes("doc.body.appendChild(overlay)"), 'okno feedbacku poza overlaye edytora');
  // brak starych onclicków w edytorach (jeden mechanizm — delegacja)
  assert.ok(!K.includes("fbBtn.onclick"), 'kuchnia bez starego onclick');
  assert.ok(!/wd-feedback'\)\.onclick/.test(WARD) && !/cb-feedback'\)/.test(CAB), 'szafa/kreator mebla bez starych onclicków');
  assert.ok(WARD.includes('wd-feedback') && CAB.includes('cb-feedback'), 'przyciski nadal w edytorach szafy i kreatora mebla');
  // runtime: delegacja otwiera okno, gdy stan feedbacku istnieje
  let opened = 0;
  const listeners = {};
  const btn = { hidden: true, __fbBusy: false };
  const fakeDoc = {
    addEventListener(type, fn) { listeners[type] = fn; },
    querySelectorAll(sel) { return sel === '.kd-feedback' ? [btn] : []; }
  };
  const fakeWin = { __s256Feedback: { visible: true, open: async () => { opened++; } } };
  assert.equal(feedback.bindFeedbackTriggers(fakeDoc, fakeWin), true, 'delegacja podpięta');
  assert.equal(btn.hidden, false, 'przycisk odsłonięty, gdy backend feedbacku działa');
  assert.equal(feedback.bindFeedbackTriggers(fakeDoc, fakeWin), false, 'drugie wiązanie idempotentne');
  const ev = { target: { closest: (sel) => (sel === '.kd-feedback' ? btn : null) }, preventDefault() {} };
  listeners.click(ev);
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(opened, 1, 'klik w „Zgłoś uwagę” otwiera okno feedbacku');
  assert.equal(btn.__fbBusy, false, 'blokada podwójnego kliknięcia zwolniona');
  // ponowny klik (po zamknięciu okna) znowu otwiera
  listeners.click(ev);
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(opened, 2, 'kolejny klik otwiera ponownie');
  // ukrywanie przy braku backendu (jak w głównym edytorze)
  btn.hidden = false;
  feedback.syncFeedbackButtons(fakeDoc, { __s256Feedback: null });
  assert.equal(btn.hidden, true, 'brak backendu → przycisk ukryty');
  feedback.syncFeedbackButtons(fakeDoc, fakeWin);
  assert.equal(btn.hidden, false, 'backend działa → przycisk widoczny');
  // openFeedbackDialog ze stanem → otwiera i zwraca true; bez okna/stanu → false
  let opened2 = 0;
  const okWin = { __s256Feedback: { visible: true, open: async () => { opened2++; } } };
  assert.equal(await feedback.openFeedbackDialog({ win: okWin, doc: fakeDoc }), true);
  assert.equal(opened2, 1, 'openFeedbackDialog otwiera okno');
  assert.equal(await feedback.openFeedbackDialog({ win: null, doc: fakeDoc }), false, 'brak window → false');
});

test('S429 (2): jeden wpis „Szafka Cargo” w palecie (Cargo Maxima i Cargo wysokie 300 ukryte), słupek AGD+cargo zostaje', () => {
  const visBase = kitchen.visibleKitchenTypes('base');
  const visKeys = visBase.map((t) => t.key);
  const cargoKeys = visKeys.filter((k) => /^cargo(-|$)/.test(k));
  assert.deepEqual(cargoKeys, ['cargo'], 'jeden wpis Cargo w palecie: ' + JSON.stringify(cargoKeys));
  for (const k of ['cargo-maxima', 'tall-cargo', 'cargo-150', 'cargo-200', 'cargo-250', 'cargo-400', 'cargo-500']) {
    assert.ok(!visKeys.includes(k), 'ukryty wariant cargo: ' + k);
    assert.ok(kitchen.filterKitchenTypes(k).some((t) => t.key === k), 'stary zapis nadal w TYPE_MAP: ' + k);
  }
  assert.ok(visKeys.includes('tall-oven-cargo'), '„Słupek AGD + cargo” zostaje (inny mebel)');
  // nazwa: „Szafka Cargo” (PL) / „Cargo cabinet” (EN) — bez myślnika/wysuwany
  i18n.setLang('pl');
  assert.equal(i18n.t('kt.type.cargo'), 'Szafka Cargo');
  assert.match(i18n.t('kt.type.tallOvenCargo'), /Słupek AGD/);
  i18n.setLang('en');
  assert.equal(i18n.t('kt.type.cargo'), 'Cargo cabinet');
  i18n.setLang('pl');
  // wybór szerokości w panelu (pole + szybkie szerokości 300/450/600/800/900) — jeden typ, szerokość w parametrach
  assert.ok(K.includes("fieldRow(T('kt.width'), 'kt-sel-w'") && K.includes("data-act=\"qwidth\""), 'szerokość cargo w panelu');
  const cargoType = kitchen.filterKitchenTypes('cargo').find((t) => t.key === 'cargo');
  assert.equal(cargoType.w, 300, 'domyślna szerokość Cargo 300 (zmienialna w panelu)');
});

test('S429 (2b): select „Typ szafki” bez duplikatów Cargo; stare projekty z Cargo Maxima / wysokim cargo działają', () => {
  setup(baseRun({ items: [
    { id: 'k-c', type: 'cargo', width: 300, height: 720, depth: 560 },
    { id: 'k-m', type: 'cargo-maxima', width: 300, height: 720, depth: 560 },
    { id: 'k-tc', type: 'tall-cargo', width: 300, height: 2100, depth: 560 },
    { id: 'k-c4', type: 'cargo-400', width: 400, height: 720, depth: 560 }
  ] }));
  const run = kitchen.getKitchenRun();
  // select dla zwykłej szafki Cargo: tylko jeden wpis Cargo, bez ukrytych wariantów, bez duplikatów nazw
  const compat = kitchen.changeableTypes(run.items[0], run);
  const compatKeys = compat.map((t) => t.key);
  assert.equal(compatKeys.filter((k) => /^cargo(-|$)/.test(k)).length, 1, 'tylko jedno Cargo w selekcie: ' + JSON.stringify(compatKeys.filter((k) => /cargo/.test(k))));
  assert.ok(compatKeys.includes('cargo'), 'Cargo w selekcie');
  for (const k of ['cargo-maxima', 'tall-cargo', 'cargo-150', 'cargo-400']) assert.ok(!compatKeys.includes(k), 'ukryty wariant poza selektem: ' + k);
  const labels = compat.map((t) => i18n.t(t.labelKey));
  assert.equal(new Set(labels).size, labels.length, 'brak duplikatów etykiet w selekcie Typ szafki: ' + JSON.stringify(labels));
  assert.equal(labels.filter((l) => /^Cargo|^Szafka Cargo/.test(l)).length, 1, 'jedna pozycja Cargo w etykietach');
  // stare projekty: układ i elewacja liczą się dla ukrytych wariantów (TYPE_MAP)
  const lay = kitchen.computeLayout(run);
  assert.equal(lay.baseItems.length, 4, 'wszystkie 4 pozycje w układzie (w tym stare warianty)');
  assert.deepEqual(lay.baseItems.map((b) => b.type.key).sort(), ['cargo', 'cargo-400', 'cargo-maxima', 'tall-cargo'], 'uklad: wszystkie warianty (kolejnosc wg wysokosci)');
  assert.ok(lay.baseItems.every((b) => b.width > 0 && b.height > 0), 'wymiary policzone');
  const svg = kitchen.buildElevationSVG(lay);
  assert.ok(svg.includes('data-kt-id="k-m"') && svg.includes('data-kt-id="k-tc"'), 'elewacja rysuje stare warianty cargo');
  // zmiana typu starego wariantu (Cargo Maxima → zwykła szafka z półkami) działa
  const r = kitchen.changeItemType('k-m', 'base-door');
  assert.equal(r.ok, true, 'zmiana typu ze starego wariantu cargo');
  assert.equal(kitchen.getKitchenRun().items.find((x) => x.id === 'k-m').type, 'base-door');
});

test('S429: i18n PL/EN i limity plików', () => {
  i18n.setLang('pl');
  assert.equal(i18n.checkI18nParity().ok, true, 'parytet i18n PL/EN');
  i18n.setLang('en');
  assert.equal(i18n.checkI18nParity().ok, true);
  i18n.setLang('pl');
  assert.ok(readAppSrc().split('\n').length < 5400, 'app.js < 5400');
  assert.ok(read('public/js/scene.js').split('\n').length < 5100, 'scene.js < 5100');
  assert.ok(read('public/js/kitchen.js').split('\n').length < 400, 'kitchen.js to cienka fasada (' + read('public/js/kitchen.js').split('\n').length + ')');
});
