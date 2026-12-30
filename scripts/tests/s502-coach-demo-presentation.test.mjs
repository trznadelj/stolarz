// S502: poprawka po Krytyku S498 — coach „2/4 Ustaw wymiary” nie może wyskakiwać przy otwarciu przykładu (?demo= / Przykłady)
// ani w trybie Prezentacji. Coach tylko wtedy, gdy użytkownik sam doda element w edytorze (Pokój/Mebel/Plan).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as i18n from '../../public/js/i18n.js';
import * as coachMod from '../../public/js/coach.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const APP = read('public/app.js');
const SRC = read('public/js/coach.js');

function makeEl(tag) {
  const el = {
    tagName: String(tag).toUpperCase(), _cls: new Set(), _attrs: {}, children: [], style: {}, id: '', _text: '',
    setAttribute(k, v) { this._attrs[k] = String(v); }, getAttribute(k) { return k in this._attrs ? this._attrs[k] : null; },
    appendChild(c) { this.children.push(c); return c; }, addEventListener() {},
    getBoundingClientRect() { return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }; }
  };
  el.classList = { add: (c) => el._cls.add(c), remove: (c) => el._cls.delete(c), contains: (c) => el._cls.has(c) };
  Object.defineProperty(el, 'className', { get() { return [...el._cls].join(' '); }, set(v) { el._cls = new Set(String(v).split(/\s+/).filter(Boolean)); } });
  Object.defineProperty(el, 'textContent', { get() { return el._text; }, set(v) { el._text = String(v); } });
  return el;
}
function makeEnv(search) {
  const body = makeEl('body');
  const doc = { body, createElement: (t) => makeEl(t), querySelector: () => null, getElementById: () => null };
  const store = {};
  const storage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
  const win = { innerWidth: 1280, innerHeight: 800, localStorage: storage, location: { search: search || '' }, addEventListener() {} };
  return { doc, win, storage, body };
}
const PL = (k) => i18n.tIn(k, 'pl');

test('S502 (1): coachBlockReason — ?demo=, Prezentacja, TV, readonly', () => {
  const env = makeEnv('?demo=kuchnia');
  assert.equal(coachMod.coachBlockReason(env.doc, env.win), 'demo-url', '?demo= w URL');
  assert.equal(coachMod.coachBlockReason(env.doc, makeEnv('?mode=presentation&demo=parter').win), 'demo-url', 'demo + mode');
  assert.equal(coachMod.coachBlockReason(env.doc, makeEnv('?foo=1&demo=wow').win), 'demo-url', 'demo w środku query');
  assert.equal(coachMod.coachBlockReason(env.doc, makeEnv('').win), '', 'zwykły URL: bez blokady');
  const e2 = makeEnv('');
  e2.body.classList.add('mode-presentation');
  assert.equal(coachMod.coachBlockReason(e2.doc, e2.win), 'presentation', 'body.mode-presentation');
  const e3 = makeEnv('');
  e3.body.classList.add('tv-mode');
  assert.equal(coachMod.coachBlockReason(e3.doc, e3.win), 'tv');
  const e4 = makeEnv('');
  e4.body.classList.add('readonly-mode');
  assert.equal(coachMod.coachBlockReason(e4.doc, e4.win), 'readonly');
});

test('S502 (2): ?demo= w URL — coach nigdy się nie otwiera (nawet gdy przyjdzie element)', () => {
  const env = makeEnv('?demo=kuchnia');
  const coach = coachMod.initCoach({ doc: env.doc, win: env.win, storage: env.storage, t: PL });
  assert.equal(coach.projectChanged(20), false, 'ładowanie przykładu z ?demo= → bez coacha');
  assert.equal(coach.visible(), false);
  assert.equal(coach.open(2), false, 'open() też zablokowane w demo');
  assert.equal(coach.visible(), false);
  assert.equal(coach.blocked(), true, 'zablokowany w tej sesji');
  // nawet po wyczyszczeniu URL (history.replaceState) w tej sesji nie wraca
  env.win.location.search = '';
  assert.equal(coach.projectChanged(21), false, 'po demo w tej sesji coach milczy');
});

test('S502 (3): tryb Prezentacji — otwarcie przykładu (afterStateChange → applyWorkMode) ukrywa coach i blokuje sesję', () => {
  const env = makeEnv('');
  const coach = coachMod.initCoach({ doc: env.doc, win: env.win, storage: env.storage, t: PL });
  // przebieg otwarcia przykładu: najpierw afterStateChange (hook), chwilę później applyWorkMode('presentation')
  const during = coach.projectChanged(20);
  assert.equal(during, true, 'sam hook widzi jeszcze tryb edycji');
  assert.equal(coach.visible(), true);
  assert.equal(coach.onModeChange('presentation', 20), true, 'applyWorkMode(presentation) → onModeChange');
  assert.equal(coach.visible(), false, 'coach ukryty w Prezentacji (zanim cokolwiek się namaluje)');
  assert.equal(coach.blocked(), true, 'projekt ma elementy przykładu → sesja zablokowana');
  assert.equal(coach.onModeChange('construction', 20), false, 'powrót do Pokoju nie odblokowuje przykładu');
  assert.equal(coach.projectChanged(21), false, 'dalsze zmiany w przykładzie bez coacha');
  assert.equal(coach.open(2), false);
  // localStorage NIE jest oznaczony — własny projekt po odświeżeniu nadal może dostać coacha
  assert.equal(coachMod.coachSeen(env.storage), false, 'blokada tylko sesyjna (bez zapisu do localStorage)');
});

test('S502 (4): własny projekt — użytkownik sam dodaje element w edytorze → coach 2/4 działa jak w S486', () => {
  const env = makeEnv('');
  const coach = coachMod.initCoach({ doc: env.doc, win: env.win, storage: env.storage, t: PL });
  assert.equal(coach.projectChanged(0), false, 'pusty projekt: cisza');
  assert.equal(coach.projectChanged(1), true, 'pierwszy własny element → coach');
  assert.equal(coach.activeStep(), 2);
  assert.equal(coach.visible(), true);
  assert.equal(coach.onModeChange('construction', 1), false, 'tryb edycji: bez zmian');
  // wejście w Prezentację ze swoim projektem → coach znika
  assert.equal(coach.onModeChange('presentation', 1), true);
  assert.equal(coach.visible(), false, 'coach nie pokazuje się w Prezentacji');
});

test('S502 (5): pusta Prezentacja nie zabija coacha na stałe', () => {
  const env = makeEnv('');
  const coach = coachMod.initCoach({ doc: env.doc, win: env.win, storage: env.storage, t: PL });
  coach.onModeChange('presentation', 0);
  assert.equal(coach.blocked(), false, 'pusty projekt: tylko chwilowo w Prezentacji');
  assert.equal(coach.projectChanged(2), true, 'po powrocie do edycji i dodaniu elementu coach działa');
  assert.equal(coach.visible(), true);
});

test('S502 (6): integracja — applyWorkMode woła coach.onModeChange, hook S486 zachowany', () => {
  const iMode = APP.indexOf('document.body.dataset.mode = mode;');
  const iCall = APP.indexOf('coach.onModeChange(mode, store.state && store.state.elements ? store.state.elements.length : 0)');
  assert.ok(iMode > 0 && iCall > iMode && iCall < iMode + 400, 'onModeChange w applyWorkMode (po ustawieniu klasy trybu)');
  assert.ok(APP.includes('coach.projectChanged(store.state && store.state.elements ? store.state.elements.length : 0)'), 'hook z S486 nadal w afterStateChange');
  assert.ok(SRC.includes('export function coachBlockReason'), 'eksport coachBlockReason');
  assert.ok(SRC.includes('sessionBlocked || coachBlockReason(doc, win)'), 'guard w projectChanged/open');
  assert.ok(SRC.includes("return 'demo-url'") && SRC.includes('mode-presentation'), 'guardy: ?demo= i body.mode-presentation');
});
