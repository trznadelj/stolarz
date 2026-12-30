// S411: UX sprint 3 wg krytyka-ux-v2 — linia pomocnicza w HUD/komunikatach, licznik 3/4 + akcja w HUD,
// inline „?” (Mimośród/Konfirmat/HDF/cokół) i Prosto/Więcej, mobile (podpisy, pełny tytuł, Zgłoś uwagę, Więcej),
// jeden status zapisu + Zapisz kopię + Historia szkiców w Więcej.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as guides from '../../public/js/guides.js';
import * as saveStatus from '../../public/js/save-status.js';
import { readInteractionSrc } from './interaction-src.mjs';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const HTML = read('public/index.html');
const APP = readAppSrc();
const CSS = read('public/style.css');
const INTERACTION = readInteractionSrc();
const PROPS = read('public/js/props.js');
const DRAFT = read('public/js/draft.js');
const SAVE_STATUS = read('public/js/save-status.js');
const API = read('public/js/api.js');
const S404 = CSS.slice(CSS.indexOf('/* === S404:'), CSS.indexOf('/* === S411:'));
const S411 = CSS.slice(CSS.indexOf('/* === S411:'));

const qc = HTML.slice(HTML.indexOf('id="overlay-quick-cabinet"'), HTML.indexOf('<!-- Plan 2D overlay -->'));
const aif = HTML.slice(HTML.indexOf('id="aif-form"'), HTML.indexOf('id="aif-questions"'));
const projectView = HTML.slice(HTML.indexOf('data-fm-view="project"'), HTML.indexOf('data-fm-view="export"'));
const topbar = HTML.slice(HTML.indexOf('<header id="topbar">'), HTML.indexOf('</header>'));
const moreSheet = HTML.slice(HTML.indexOf('id="mobile-more"'), HTML.indexOf('id="layout"'));

const rectGuides = () => [
  guides.createGuide({ type: 'axis', origin: { x: 0, y: 0, z: 0 }, axis: 'x' }),
  guides.createGuide({ type: 'axis', origin: { x: 0, y: 0, z: 300 }, axis: 'x' }),
  guides.createGuide({ type: 'axis', origin: { x: 0, y: 0, z: 0 }, axis: 'z' }),
  guides.createGuide({ type: 'axis', origin: { x: 600, y: 0, z: 0 }, axis: 'z' })
];

test('S411 (1): „Prowadnica” → „Linia pomocnicza” w HUD, błędach i przyciskach; szuflady zostają prowadnicami', () => {
  assert.equal(i18n.tIn('guide.hud.start', 'pl'), 'Linia pomocnicza: kliknij krawędź');
  assert.equal(i18n.tIn('guide.hud.start', 'en'), 'Guide line: click an edge');
  assert.equal(i18n.tIn('guide.panelBtn', 'pl'), 'Płyta z 4 linii');
  assert.equal(i18n.tIn('guide.panelBtn', 'en'), 'Panel from 4 lines');
  assert.equal(i18n.tIn('guide.panelName', 'pl'), 'Płyta z 4 linii');
  assert.equal(i18n.tIn('btn.guidesClear', 'pl'), 'Wyczyść linie');
  assert.equal(i18n.tIn('btn.guidesClear', 'en'), 'Clear lines');
  for (const k of ['guide.panelErr.noGuides', 'guide.panelErr.needFour', 'guide.panelErr.noIntersections', 'guide.panelErr.noRectangle', 'guide.cleared', 'guide.empty']) {
    const pl = i18n.tIn(k, 'pl'), en = i18n.tIn(k, 'en');
    assert.ok(pl && pl !== k && en && en !== k, 'i18n ' + k);
    assert.ok(!/prowadnic/i.test(pl), 'PL bez „prowadnic” (linia pomocnicza): ' + k + ' = ' + pl);
    assert.ok(!/guide/i.test(en) || /guide line|guide-line/i.test(en) || /lines?/i.test(en), 'EN spójne: ' + k);
  }
  assert.ok(i18n.tIn('guide.panelErr.noGuides', 'pl').includes('Brak linii'));
  assert.ok(i18n.tIn('guide.panelErr.needFour', 'pl').includes('4 linie'));
  assert.ok(i18n.tIn('snap.kind.guide', 'pl').includes('linia pomocnicza'));
  assert.ok(i18n.tIn('snap.kind.intersection', 'pl').includes('przecięcie linii'));
  // rozróżnienie: prowadnica szuflady zostaje „prowadnicą”
  assert.ok(i18n.tIn('wd.system', 'pl').includes('prowadnic'));
  assert.ok(i18n.tIn('shop.item.runner', 'pl').includes('Prowadnica'));
  assert.ok(i18n.tIn('aiF.row.slides', 'pl').includes('Prowadnice'));
  assert.ok(i18n.tIn('glossary.guide', 'pl').includes('NIE prowadnica szuflady'));
  assert.ok(!HTML.includes('Płyta z prowadnic') && !HTML.includes('Płyta z 4 linii'), 'S451: opcja Plyta z 4 linii usunieta z menu Widok');
  assert.ok(!i18n.tIn('tool.desc.guide', 'pl').includes('prowadnica)') && i18n.tIn('tool.desc.guide', 'pl').includes('NIE prowadnica szuflady'));
});

test('S411 (2): HUD linii — licznik n/4 i aktywny przycisk „Utwórz płytę z linii” po prostokącie', () => {
  assert.equal(typeof guides.guideProgress, 'function', 'guideProgress w guides.js');
  const p0 = guides.guideProgress([]);
  assert.equal(p0.count, 0); assert.equal(p0.total, 4); assert.equal(p0.ok, false);
  const three = guides.guideProgress(rectGuides().slice(0, 3));
  assert.equal(three.count, 3); assert.equal(three.ok, false); assert.equal(three.reason, 'needFour');
  const four = guides.guideProgress(rectGuides());
  assert.equal(four.count, 4); assert.equal(four.ok, true); assert.equal(four.reason, null);
  const skew = [
    guides.createGuide({ type: 'axis', origin: { x: 0, y: 0, z: 0 }, axis: 'x' }),
    guides.createGuide({ type: 'axis', origin: { x: 0, y: 0, z: 300 }, axis: 'x' }),
    guides.createGuide({ type: 'line', origin: { x: 0, y: 0, z: 0 }, dir: { x: 1, y: 0, z: 1 } }),
    guides.createGuide({ type: 'line', origin: { x: 0, y: 0, z: 300 }, dir: { x: 1, y: 0, z: 1 } })
  ];
  const bad = guides.guideProgress(skew);
  assert.equal(bad.count, 4); assert.equal(bad.ok, false); assert.ok(bad.reason, '4 linie, ale brak prostokąta — podpowiedź błędu');
  // HUD w interaction.js: przycisk + licznik + aktywny dopiero gdy ok
  assert.ok(INTERACTION.includes("guideHudBtn.id = 'guide-hud-panel-btn'"), 'przycisk w HUD');
  assert.ok(INTERACTION.includes("i18nText('guide.hud.createPanel')"), 'etykieta Utwórz płytę z linii');
  assert.ok(INTERACTION.includes("createPanelFromGuides(); refreshGuideHud();"), 'ten sam handler co guide.panelBtn');
  assert.ok(INTERACTION.includes("guideHudBtn.disabled = !o.enabled") && INTERACTION.includes('showGuideHud(main, hint, { button: true, enabled: prog.ok })'), 'aktywny dopiero po 4. linii');
  assert.ok(INTERACTION.includes("i18nText('guide.hud.progress').replace('{n}'") && INTERACTION.includes("i18nText('guide.hud.needMore').replace('{k}'"), 'licznik n/4 + podpowiedź ile brakuje');
  assert.ok(INTERACTION.includes('export function refreshGuideHud()'), 'refreshGuideHud eksportowane');
  assert.ok(APP.includes('interaction.refreshGuideHud'), 'app.js odświeża HUD po zmianie stanu i po wyborze narzędzia');
  assert.equal(i18n.tIn('guide.hud.progress', 'pl'), 'Linia pomocnicza: {n}/{total} linie');
  assert.ok(i18n.tIn('guide.hud.progress', 'pl').includes('{n}/{total}'));
  assert.equal(i18n.tIn('guide.hud.createPanel', 'pl'), 'Utwórz płytę z linii');
  assert.ok(i18n.tIn('guide.hud.ready', 'pl').includes('Prostokąt gotowy'));
});

test('S411 (3): inline „?” przy Mimośród/Konfirmat/HDF/cokole + Prosto domyślnie zwinięte (Więcej rozwija)', () => {
  assert.equal((qc.match(/class="help-q"/g) || []).length, 4, 'Szybka szafka: 4× ? (cokół, plecy/HDF, łączniki góra/dół)');
  assert.equal((aif.match(/class="help-q"/g) || []).length, 2, 'AI form: 2× ? (cokół, HDF)');
  for (const sec of [qc, aif]) {
    assert.ok(sec.includes('data-i18n-title="help.q.plinth"') && sec.includes('data-i18n-title="help.q.hdf"'), 'tooltipy cokół/HDF');
  }
  assert.ok(qc.includes('data-i18n-title="help.q.connectors"'), 'tooltip łączników (Mimośród/Konfirmat)');
  for (const k of ['help.q.eccentric', 'help.q.confirmat', 'help.q.connectors', 'help.q.hdf', 'help.q.plinth']) {
    const pl = i18n.tIn(k, 'pl'), en = i18n.tIn(k, 'en');
    assert.ok(pl && pl !== k && en && en !== k, 'i18n ' + k);
  }
  assert.ok(i18n.tIn('help.q.connectors', 'pl').includes('Mimośród') && i18n.tIn('help.q.connectors', 'pl').includes('Konfirmat'));
  assert.ok(i18n.tIn('help.q.hdf', 'pl').includes('HDF') && i18n.tIn('help.q.plinth', 'pl').includes('Cokół'));
  assert.ok(S411.includes('.help-q'), 'CSS inline ?');
  // Prosto/More: „Więcej” rozwija sekcję zaawansowaną, Prosto ją zwija
  assert.ok(PROPS.includes('let advParamsOpen = false;'), 'Więcej domyślnie zwinięte');
  assert.ok(PROPS.includes("setPropsMode(true); advParamsOpen = true; refreshProps();"), 'klik Więcej rozwija zaawansowane');
  assert.ok(PROPS.includes("setPropsMode(false); advParamsOpen = false; refreshProps();"), 'klik Prosto zwija zaawansowane');
  assert.ok(CSS.includes('.props-simple .props-adv { display: none !important; }'), 'Prosto ukrywa props-adv');
});

test('S411 (4): mobile — podpisy ikon (👁/⚙), pełny tytuł w arkuszu, „Zgłoś uwagę”, spójne „Więcej”', () => {
  assert.ok(topbar.includes('id="view-btn"') && topbar.includes('class="m-lbl" data-i18n="mo.view"'), 'podpis 👁 Widok');
  assert.ok(topbar.includes('id="render-btn"') && topbar.includes('class="m-lbl" data-i18n="mo.render"'), 'podpis Render');
  assert.ok(topbar.includes('id="btn-more"') && topbar.includes('data-i18n-title="mo.more"'), 'Więcej (⋯) z etykietą');
  assert.ok(topbar.includes('id="btn-panel-right"') && topbar.includes('class="m-lbl" data-i18n="mo.properties"'), 'podpis ⚙ Właściwości');
  assert.ok(S411.includes('#topbar #project-name { max-width: 90px !important; }'), 'S411: tytuł nie 72 px na ≤380');
  assert.ok(S411.includes('max-width: 90px !important;') && !S411.includes('max-width: 72px'), 'nadpisanie 72 px w bloku S411');
  const last72 = CSS.lastIndexOf('max-width: 72px');
  const s411Pos = CSS.indexOf('/* === S411:');
  assert.ok(s411Pos > last72, 'S411 po regule 72 px (nadpisuje ją)');
  assert.ok(moreSheet.includes('id="mm-project-name"'), 'pełny tytuł w arkuszu Więcej');
  assert.ok(APP.includes('mm-project-name') && APP.includes("$('project-name').value"), 'app.js synchronizuje tytuł do arkusza');
  assert.ok(S411.includes('.mm-project-name'), 'CSS pełnego tytułu w arkuszu');
  assert.equal(i18n.tIn('feedback.button', 'pl'), '💬 Zgłoś uwagę');
  assert.equal(i18n.tIn('feedback.button', 'en'), '💬 Report an issue');
  assert.ok(!/💬 Uwaga/.test(read('public/js/i18n.js')), 'bez starego „Uwaga” w i18n');
  assert.ok(topbar.includes('data-i18n="mo.more"') && moreSheet.includes('data-i18n="more.title"') && i18n.tIn('more.title', 'pl') === 'Więcej', 'arkusz też „Więcej”');
  assert.equal(i18n.tIn('bom.more', 'pl'), '⋯ Więcej');
  assert.equal(i18n.tIn('bom.more', 'en'), '⋯ More');
  assert.ok(S411.includes('.m-lbl') || S404.includes('#topbar .m-lbl'), 'podpisy pod ikonami widoczne w mobile');
});

test('S411 (5): jeden status zapisu + Zapisz kopię, Historia szkiców schowana w Więcej', () => {
  resetStore(store);
  i18n.setLang('pl');
  const ts = new Date(2026, 11, 27, 12, 41, 0).getTime();
  const txt = saveStatus.formatSaveStatus(ts, false, 'pl');
  assert.match(txt, /^Zapisano lokalnie \d{2}:\d{2} · w chmurze: nie$/);
  assert.equal(txt, 'Zapisano lokalnie 12:41 · w chmurze: nie');
  assert.match(saveStatus.formatSaveStatus(ts, true, 'pl'), /w chmurze: tak$/);
  assert.match(saveStatus.formatSaveStatus(ts, false, 'en'), /^Saved locally \d{2}:\d{2} · in cloud: no$/);
  assert.equal(saveStatus.formatSaveStatus(0, false, 'pl'), 'Jeszcze nie zapisano lokalnie');
  const fake = { v: '123', getItem(k) { return k === saveStatus.DRAFT_AT_KEY ? this.v : null; } };
  assert.equal(saveStatus.savedAt(fake), 123);
  assert.equal(saveStatus.savedAt({ getItem() { return 'x'; } }), 0);
  // HTML: status + Zapisz kopię; Historia szkiców w <details> Więcej
  assert.ok(projectView.includes('id="save-status"') && projectView.includes('data-i18n="save.none"'), 'status zapisu w Plik→Projekt');
  assert.ok(projectView.includes('id="btn-save-copy"') && projectView.includes('data-i18n="btn.saveCopy"'), 'przycisk Zapisz kopię');
  const moreStart = projectView.indexOf('<details class="fm-more" id="project-more">');
  const histPos = projectView.indexOf('id="btn-draft-history"');
  assert.ok(moreStart > 0 && histPos > moreStart && histPos < projectView.indexOf('</details>', moreStart), 'Historia szkiców w Więcej');
  assert.ok(projectView.slice(0, moreStart).includes('data-i18n="menu.more"') === false, 'summary w details');
  assert.ok(projectView.slice(moreStart, histPos).includes('data-i18n="menu.more"'), 'summary Więcej');
  // draft.js: zapis lokalny ustawia czas + odświeża status; Zapisz kopię = draft + Pobierz
  assert.ok(DRAFT.includes('saveDraftNow') && DRAFT.includes('DRAFT_AT_KEY') && DRAFT.includes('refreshSaveStatus'), 'draft.js: saveDraftNow + czas + status');
  assert.ok(DRAFT.includes("localStorage.setItem(DRAFT_AT_KEY, String(Date.now()))"), 'zapis znacznika czasu');
  assert.ok(DRAFT.includes("$('btn-save-copy')") && DRAFT.includes("$('btn-download')"), 'Zapisz kopię pobiera kopię i domyka szkic');
  assert.ok(API.includes("from './save-status.js'") && API.includes('refreshSaveStatus()'), 'api.js odświeża status po zapisie w chmurze');
  for (const k of ['save.status', 'save.none', 'save.cloudYes', 'save.cloudNo', 'btn.saveCopy', 'menu.more']) {
    const pl = i18n.tIn(k, 'pl'), en = i18n.tIn(k, 'en');
    assert.ok(pl && pl !== k && en && en !== k, 'i18n ' + k);
  }
  assert.ok(S411.includes('#save-status') && S411.includes('.fm-more > summary'), 'CSS statusu i Więcej');
  assert.equal(i18n.checkI18nParity().ok, true, 'parytet PL/EN');
});

test('S411 P2: AI bez klucza — CTA „Zbuduj z formularza”, ukryty surowy „Błąd API”', () => {
  const AI = read('public/js/app-ai-furniture.js');
  assert.equal(i18n.tIn('aiF.describeNoKey', 'pl'), 'Zbuduj z formularza');
  assert.equal(i18n.tIn('aiF.describeNoKey', 'en'), 'Build from form');
  assert.ok(/[A-Za-ząćęłńóśźż]/.test(i18n.tIn('aiF.errGeneric', 'pl')) && i18n.tIn('aiF.errGeneric', 'pl').includes('formularza'));
  assert.ok(AI.includes("uiHasKey() ? 'aiF.describe' : 'aiF.describeNoKey'"), 'etykieta CTA zależna od klucza');
  assert.ok(AI.includes('if (!uiHasKey() && !(await hasLocalAi(c.fetchImpl))) { onFormBuild(); return; }'), 'bez klucza (i bez lokalnego AI) CTA buduje z formularza');
  assert.ok(!AI.includes("setStatus(tf('aiF.errApi'"), 'surowe „Błąd API” nie trafia do użytkownika');
  assert.ok(AI.includes("t('aiF.errGeneric')"), 'przyjazny komunikat błędu');
});

test('S411: limity plików i parzystość i18n po zmianach', () => {
  assert.ok(APP.split(/\r?\n/).length < 5400, 'app.js < 5400 linii');
  assert.ok(read('public/js/scene.js').split(/\r?\n/).length < 5100, 'scene.js < 5100 linii');
  assert.equal(i18n.checkI18nParity().ok, true, 'parytet i18n PL/EN');
});
