// S486: „Pierwszy projekt w 4 dotknięciach” — dymki-coach po pierwszym dodaniu elementu (krok 2/4 z licznikiem i „Pomiń”),
// 4 kroki: wybierz szablon → ustaw wymiary → otwórz Listę części → zobacz listę zakupów/rozkrój; raz na przeglądarkę (localStorage).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import * as coachMod from '../../public/js/coach.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const APP = read('public/app.js');
const HTML = read('public/index.html');
const PROPS = read('public/js/props.js');
const CSS = read('public/style.css');
const S486 = CSS.slice(CSS.indexOf('/* === S486:'));
const SRC = read('public/js/coach.js');

function makeEl(tag) {
  const el = {
    tagName: String(tag).toUpperCase(), _cls: new Set(), _attrs: {}, children: [], style: {}, id: '', _text: '', _rect: null, _handlers: {},
    setAttribute(k, v) { this._attrs[k] = String(v); },
    getAttribute(k) { return k in this._attrs ? this._attrs[k] : null; },
    appendChild(c) { this.children.push(c); return c; },
    addEventListener(type, fn) { (this._handlers[type] = this._handlers[type] || []).push(fn); },
    click() { (this._handlers.click || []).forEach((fn) => fn({ target: this })); },
    getBoundingClientRect() { return this._rect || { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }; }
  };
  el.classList = { add: (c) => el._cls.add(c), remove: (c) => el._cls.delete(c), contains: (c) => el._cls.has(c) };
  Object.defineProperty(el, 'className', { get() { return [...el._cls].join(' '); }, set(v) { el._cls = new Set(String(v).split(/\s+/).filter(Boolean)); } });
  Object.defineProperty(el, 'textContent', { get() { return el._text; }, set(v) { el._text = String(v); } });
  return el;
}
function makeEnv() {
  const body = makeEl('body');
  const anchors = {};
  const rectAt = (l, t, w, h) => ({ left: l, top: t, right: l + w, bottom: t + h, width: w, height: h });
  const addAnchor = (sel, l, t, w, h) => { const e = makeEl('button'); e._rect = rectAt(l, t, w, h); anchors[sel] = e; return e; };
  addAnchor('#btn-templates', 20, 100, 120, 44);
  addAnchor('#as-width', 900, 300, 90, 44);
  addAnchor('#bn-bom', 100, 700, 120, 44);
  addAnchor('#bn-shop', 300, 700, 120, 44);
  const bom = makeEl('div'); bom.id = 'overlay-bom'; bom.classList.add('hidden');
  const doc = {
    body, createElement: (tag) => makeEl(tag),
    querySelector: (sel) => anchors[sel] || null,
    getElementById: (id) => (id === 'overlay-bom' ? bom : null)
  };
  const store = {};
  const storage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
  const win = { innerWidth: 1280, innerHeight: 800, localStorage: storage, addEventListener() {} };
  return { doc, win, storage, body, anchors, bom, store };
}

test('S486 (1): 4 kroki coacha i kotwice w istniejących elementach', () => {
  assert.equal(coachMod.COACH_STEPS.length, 4, '4 kroki');
  assert.equal(coachMod.COACH_STORAGE_KEY, 'stolarz_coach_v1');
  const keys = coachMod.COACH_STEPS.map((s) => s.key);
  assert.deepEqual(keys, ['coach.step1', 'coach.step2', 'coach.step3', 'coach.step4']);
  assert.deepEqual(coachMod.COACH_STEPS.map((s) => s.n), [1, 2, 3, 4]);
  // kotwice to istniejące elementy (bez tworzenia nowych punktów wejścia)
  assert.ok(coachMod.COACH_STEPS[0].anchors.includes('#btn-templates') && coachMod.COACH_STEPS[0].anchors.includes('#fab-add'));
  assert.ok(coachMod.COACH_STEPS[1].anchors.includes('#as-width') && coachMod.COACH_STEPS[1].anchors.includes('#p-w') && coachMod.COACH_STEPS[1].anchors.includes('#btn-panel-right'));
  assert.ok(coachMod.COACH_STEPS[2].anchors.includes('#bn-bom') && coachMod.COACH_STEPS[2].anchors.includes('#btn-bom'));
  assert.ok(coachMod.COACH_STEPS[3].anchors.includes('#bn-shop') && coachMod.COACH_STEPS[3].anchors.includes('#bn-cut'));
  for (const id of ['btn-templates', 'fab-add', 'btn-panel-right', 'bn-bom', 'btn-bom', 'bn-shop', 'bn-cut', 'btn-shop', 'btn-cut', 'btn-more']) {
    assert.ok(HTML.includes('id="' + id + '"'), 'istniejący element w DOM: ' + id);
  }
  assert.ok(PROPS.includes('id="as-width"') && PROPS.includes('id="p-w"'), 'pola wymiarów w panelu właściwości');
});

test('S486 (2): localStorage — raz na przeglądarkę', () => {
  const { storage, store } = makeEnv();
  assert.equal(coachMod.coachSeen(storage), false, 'świeża przeglądarka: nie widziany');
  coachMod.markCoachSeen(storage);
  assert.equal(store[coachMod.COACH_STORAGE_KEY], '1');
  assert.equal(coachMod.coachSeen(storage), true, 'po oznaczeniu: widziany');
  assert.equal(coachMod.coachSeen(null), false, 'brak storage → bezpiecznie false');
  coachMod.markCoachSeen(null);
});

test('S486 (3): pozycja dymku — pod kotwicą, nad nią przy dole, zawsze w oknie', () => {
  const vp = { width: 1280, height: 800 };
  const size = { width: 300, height: 140 };
  const below = coachMod.coachPosition({ left: 600, top: 100, right: 700, bottom: 144, width: 100, height: 44 }, size, vp);
  assert.equal(below.top, 144 + 12, 'pod elementem');
  assert.ok(below.left >= 8 && below.left + 300 <= 1280 - 8, 'poziomo w oknie');
  const nearBottom = coachMod.coachPosition({ left: 600, top: 740, right: 700, bottom: 784, width: 100, height: 44 }, size, vp);
  assert.equal(nearBottom.top, 740 - 12 - 140, 'przy dole: nad elementem');
  const nearLeft = coachMod.coachPosition({ left: 0, top: 100, right: 60, bottom: 144, width: 60, height: 44 }, size, vp);
  assert.equal(nearLeft.left, 8, 'przy lewej krawędzi: margines 8');
  const nearRight = coachMod.coachPosition({ left: 1220, top: 100, right: 1280, bottom: 144, width: 60, height: 44 }, size, vp);
  assert.equal(nearRight.left, 1280 - 300 - 8, 'przy prawej: margines 8');
  const tiny = coachMod.coachPosition({ left: 0, top: 0, right: 40, bottom: 20, width: 40, height: 20 }, { width: 300, height: 300 }, { width: 320, height: 260 });
  assert.ok(tiny.top >= 8 && tiny.left >= 8, 'małe okno: w granicach');
});

test('S486 (4): po pierwszym dodaniu pokazuje 2/4 z licznikiem, tytułem, „Pomiń” i „Dalej”; Dalej → 3/4 → 4/4 → Gotowe', () => {
  const { doc, win, storage } = makeEnv();
  const coach = coachMod.initCoach({ doc, win, storage, t: (k) => i18n.tIn(k, 'pl') });
  assert.equal(coach.activeStep(), 0);
  assert.equal(coach.visible(), false);
  assert.equal(coach.projectChanged(0), false, 'pusty projekt: coach milczy');
  assert.equal(coach.activeStep(), 0);
  assert.equal(coach.projectChanged(3), true, 'pierwsze dodanie → coach');
  assert.equal(coach.activeStep(), 2, 'start od kroku 2 (krok 1 = wybór szablonu już zrobiony)');
  assert.equal(coach.visible(), true);
  const el = coach.el();
  const count = el.children[0].children[0];
  const title = el.children[1];
  const text = el.children[2];
  const actions = el.children[3];
  const prevBtn = actions.children[0], nextBtn = actions.children[1];
  const skipBtn = el.children[0].children[1];
  assert.equal(count.textContent, '2/4', 'licznik 2/4');
  assert.equal(title.textContent, i18n.tIn('coach.step2.title', 'pl'));
  assert.equal(text.textContent, i18n.tIn('coach.step2.text', 'pl'));
  assert.equal(skipBtn.textContent, 'Pomiń');
  assert.equal(nextBtn.textContent, 'Dalej');
  assert.ok(el.style.left !== undefined && /^\d+px$/.test(el.style.left), 'dymek ma pozycję przy kotwicy');
  nextBtn.click();
  assert.equal(coach.activeStep(), 3);
  assert.equal(count.textContent, '3/4');
  assert.equal(title.textContent, 'Otwórz Listę części');
  prevBtn.click();
  assert.equal(coach.activeStep(), 2, 'Wstecz wraca do 2/4');
  nextBtn.click(); nextBtn.click();
  assert.equal(coach.activeStep(), 4, 'krok 4');
  assert.equal(count.textContent, '4/4');
  assert.equal(nextBtn.textContent, 'Gotowe', 'ostatni krok: Gotowe');
  assert.equal(title.textContent, 'Zobacz zakupy i rozkrój');
  nextBtn.click();
  assert.equal(coach.visible(), false, 'Gotowe zamyka dymek');
  assert.equal(coachMod.coachSeen(storage), true, 'stan zapisany w localStorage');
  assert.equal(coach.projectChanged(5), false, 'drugi raz w tej przeglądarce nie wraca');
});

test('S486 (5): „Pomiń” zamyka i zapisuje stan; nowa przeglądarka (pusty storage) znów pokaże coach', () => {
  const env = makeEnv();
  const c1 = coachMod.initCoach({ doc: env.doc, win: env.win, storage: env.storage, t: (k) => i18n.tIn(k, 'pl') });
  c1.projectChanged(1);
  assert.equal(c1.activeStep(), 2);
  c1.skip();
  assert.equal(c1.visible(), false, 'Pomiń zamyka dymek');
  assert.equal(coachMod.coachSeen(env.storage), true, 'Pomiń zapisuje stan');
  // ta sama przeglądarka → od razu seen
  const c2 = coachMod.initCoach({ doc: env.doc, win: env.win, storage: env.storage, t: (k) => i18n.tIn(k, 'pl') });
  assert.equal(c2.seen, true);
  assert.equal(c2.projectChanged(1), false);
  // inna przeglądarka → pusty storage, coach działa
  const env2 = makeEnv();
  const c3 = coachMod.initCoach({ doc: env2.doc, win: env2.win, storage: env2.storage, t: (k) => i18n.tIn(k, 'pl') });
  assert.equal(c3.projectChanged(1), true);
  assert.equal(c3.activeStep(), 2);
});

test('S486 (6): dymek nie blokuje UI — brak backdropu, role=note, tylko przycisk Pomiń/Dalej; otwarcie Listy części przechodzi do 4/4', () => {
  assert.ok(SRC.includes("el.setAttribute('role', 'note')"), 'role=note (nie blokujący dialog)');
  assert.ok(!/coach-(backdrop|overlay|mask)/.test(SRC), 'brak tła/overlayu blokującego UI');
  assert.ok(!/coach-(skip|next|prev|title|text|step)/.test(SRC), 'brak kolizji id z istniejącym samouczkiem #coach (coach-skip/next/prev/title/text)');
  assert.ok(SRC.includes('MutationObserver') && SRC.includes("if (step === 3 && !bom.classList.contains('hidden')) open(4)"), 'otwarcie #overlay-bom → krok 4/4');
  assert.ok(SRC.includes('notifyBomOpen'), 'API notifyBomOpen');
  const { doc, win, storage } = makeEnv();
  const coach = coachMod.initCoach({ doc, win, storage, t: (k) => i18n.tIn(k, 'pl') });
  coach.projectChanged(1);
  coach.open(3);
  coach.notifyBomOpen();
  assert.equal(coach.activeStep(), 4, 'Lista części otwarta → 4/4');
});

test('S486 (7): i18n PL/EN wszystkich tekstów coacha + parytet', () => {
  const par = i18n.checkI18nParity();
  assert.equal(par.ok, true, 'parytet: ' + JSON.stringify([par.missingInPl, par.missingInEn]));
  i18n.setLang('pl');
  assert.equal(i18n.t('coach.counter').replace('{n}', '2').replace('{total}', '4'), '2/4');
  assert.equal(i18n.t('coach.next'), 'Dalej');
  assert.equal(i18n.t('coach.done'), 'Gotowe');
  assert.equal(i18n.t('coach.skip'), 'Pomiń');
  assert.equal(i18n.t('coach.step1.title'), 'Wybierz szablon');
  assert.equal(i18n.t('coach.step2.title'), 'Ustaw wymiary');
  assert.equal(i18n.t('coach.step3.title'), 'Otwórz Listę części');
  assert.equal(i18n.t('coach.step4.title'), 'Zobacz zakupy i rozkrój');
  i18n.setLang('en');
  assert.equal(i18n.t('coach.next'), 'Next');
  assert.equal(i18n.t('coach.done'), 'Done');
  assert.equal(i18n.t('coach.skip'), 'Skip');
  assert.equal(i18n.t('coach.step1.title'), 'Pick a template');
  assert.equal(i18n.t('coach.step2.title'), 'Set dimensions');
  assert.equal(i18n.t('coach.step3.title'), 'Open the Parts list');
  assert.equal(i18n.t('coach.step4.title'), 'Check shopping & cutting');
  i18n.setLang('pl');
  for (const s of coachMod.COACH_STEPS) {
    for (const suf of ['.title', '.text']) {
      const k = s.key + suf;
      assert.ok(i18n.tIn(k, 'pl') !== k && i18n.tIn(k, 'en') !== k, 'PL/EN ' + k);
    }
  }
});

test('S486 (8): integracja w app.js (initCoach + hook w afterStateChange) i CSS', () => {
  assert.ok(APP.includes("import { initCoach } from './js/coach.js'"), 'import');
  assert.ok(APP.includes('const coach = initCoach({ $, doc: document, win: window })'), 'inicjalizacja');
  const iAsc = APP.indexOf('function afterStateChange()');
  const iHook = APP.indexOf('coach.projectChanged(store.state && store.state.elements ? store.state.elements.length : 0)');
  assert.ok(iAsc > 0 && iHook > iAsc && iHook < iAsc + 1400, 'hook w afterStateChange (po każdym dodaniu elementu)');
  assert.ok(S486.length > 300, 'blok S486 w style.css');
  assert.match(S486, /#coach-bubble \{[^}]*position:\s*fixed/);
  assert.match(S486, /#coach-bubble\.hidden \{ display:\s*none; \}/);
  assert.match(S486, /#coach-bubble \{[^}]*width:\s*300px/, 'szerokość 300 px');
  assert.match(S486, /#coach-bubble \{[^}]*max-width:\s*calc\(100vw - 16px\)/, 'nie szerszy niż ekran');
  assert.match(S486, /\.cb-next \{[^}]*min-height:\s*44px/, 'Dalej 44 px');
  assert.match(S486, /\.cb-skip \{[^}]*min-height:\s*44px/, 'Pomiń 44 px');
  const noBraces = S486.replace(/\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g, '{}');
  const top = noBraces.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('/*') && !l.startsWith('@media') && l !== '{}');
  assert.deepEqual(top, [], 'tylko @media na najwyższym poziomie S486');
});
