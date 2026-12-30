// S741: lewitujące menu „+ Dodaj" (#add-hub, otwierane FAB-em #fab-add / cmd-bar-fab.js) nie znika po użyciu kafla akcji — można dodać kilka rzeczy pod rząd; zamyka się tylko jawnie (X / Esc / klik poza / toggle FAB).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as hub from '../../public/js/add-hub.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const HUB_JS = read('public/js/add-hub.js');
const APP = read('public/app.js');

function mk(id, init) {
  const cls = new Set(init || []);
  const attrs = {};
  const handlers = [];
  return {
    id, handlers, clicks: 0,
    classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c), toggle: (c, on) => { if (on) cls.add(c); else cls.delete(c); } },
    setAttribute: (k, v) => { attrs[k] = String(v); }, getAttribute: (k) => (attrs[k] != null ? String(attrs[k]) : null),
    addEventListener: (type, fn) => { handlers.push({ type, fn }); },
    click() { this.clicks++; }
  };
}
function setup(ids) {
  const els = { 'add-hub': mk('add-hub', ['add-hub', 'hidden']), body: mk('body') };
  ids.forEach((id) => { els[id] = mk(id); });
  const fakeDoc = { body: els.body, getElementById: (id) => els[id] || null, addEventListener: () => {} };
  const ctrl = hub.initAddHub({ $: (id) => els[id] || null, doc: fakeDoc });
  const clickTarget = (targetId) => {
    const fn = els['add-hub'].handlers.find((h) => h.type === 'click').fn;
    fn({ target: { closest: (sel) => (sel === '[data-ah-target]' ? { getAttribute: () => targetId } : null) } });
  };
  const clickSel = (sel) => {
    const fn = els['add-hub'].handlers.find((h) => h.type === 'click').fn;
    fn({ target: { closest: (q) => (q === sel ? {} : null) } });
  };
  return { els, ctrl, clickTarget, clickSel };
}

test('S741 (1): klik kafla akcji wykonuje akcję i zostawia hub otwarty (można użyć kilku kafli pod rząd)', () => {
  const { els, ctrl, clickTarget } = setup(['btn-a', 'btn-b', 'btn-c']);
  ctrl.open();
  assert.equal(ctrl.visible(), true);
  clickTarget('btn-a');
  assert.equal(els['btn-a'].clicks, 1, 'akcja kafla wykonana');
  assert.equal(ctrl.visible(), true, 'hub zostaje otwarty po pierwszym użyciu');
  assert.equal(els.body.classList.contains('add-hub-open'), true, 'klasa add-hub-open zostaje');
  clickTarget('btn-b');
  clickTarget('btn-c');
  clickTarget('btn-b');
  assert.equal(els['btn-b'].clicks, 2, 'drugi klik tego samego kafla też działa');
  assert.equal(els['btn-c'].clicks, 1);
  assert.equal(ctrl.visible(), true, 'hub nadal otwarty po serii użyć');
  assert.equal(els['add-hub'].getAttribute('aria-hidden'), 'false');
});

test('S741 (2): hub zamyka się tylko jawnie — X, Esc, ponowne kliknięcie FAB (toggle); klik poza NIE zamyka', () => {
  const { els, ctrl, clickTarget, clickSel } = setup(['btn-a']);
  ctrl.open(); clickTarget('btn-a');
  assert.equal(ctrl.visible(), true);
  clickSel('#add-hub-close');
  assert.equal(ctrl.visible(), false, 'X zamyka');
  assert.equal(els.body.classList.contains('add-hub-open'), false);
  ctrl.open(); clickTarget('btn-a');
  clickSel('#add-hub-backdrop');
  assert.equal(ctrl.visible(), true, 'S741: klik poza (backdrop) NIE zamyka huba');
  assert.equal(els.body.classList.contains('add-hub-open'), true, 'klasa add-hub-open zostaje po kliku poza');
  clickTarget('btn-a');
  assert.equal(els['btn-a'].clicks, 3, 'po kliku poza można dalej używać kafli');
  assert.equal(ctrl.visible(), true);
  els['add-hub'].handlers.find((h) => h.type === 'keydown').fn({ key: 'Escape' });
  assert.equal(ctrl.visible(), false, 'Esc zamyka');
  ctrl.open(); clickTarget('btn-a');
  ctrl.toggle();
  assert.equal(ctrl.visible(), false, 'ponowne kliknięcie FAB (toggle) zamyka');
  ctrl.toggle();
  assert.equal(ctrl.visible(), true, 'kolejne kliknięcie FAB otwiera');
  assert.ok(APP.includes("$('fab-add').onclick = () => { addHub.toggle(); }"), 'FAB nadal woła addHub.toggle()');
});

test('S741 (3): kafel panelu (data-ah-panel) nadal zamyka hub (otwiera panel boczny, który hub by zasłonił)', () => {
  const { els, ctrl } = setup(['left']);
  const fakeLeft = els.left; fakeLeft.classList.add('open');
  ctrl.open();
  const fn = els['add-hub'].handlers.find((h) => h.type === 'click').fn;
  let scrolled = 0;
  const sec = { tagName: 'DETAILS', open: false, scrollIntoView: () => { scrolled++; } };
  // sekcja 'sec-elements' jest w fake DOM
  const els2 = els; els2['sec-elements'] = sec;
  fn({ target: { closest: (sel) => (sel === '[data-ah-panel]' ? { getAttribute: () => 'sec-elements' } : null) } });
  assert.equal(ctrl.visible(), false, 'panel tile zamyka hub');
  assert.equal(scrolled, 1, 'sekcja przewinięta');
  assert.equal(sec.open, true, 'sekcja rozwinięta');
});

test('S741 (4): źródło — add-hub nie woła close() przed target.click(); S208 (odczepione palety) bez zmian', () => {
  const tStart = HUB_JS.indexOf("const tile = tgt.closest('[data-ah-target]')");
  const targetBlock = HUB_JS.slice(tStart, HUB_JS.indexOf('const onKey', tStart));
  assert.ok(targetBlock.includes('target.click()'), 'kafel nadal klika target');
  assert.ok(!/\bclose\(\);/.test(targetBlock), 'brak close() przed target.click() w gałęzi data-ah-target');
  assert.ok(HUB_JS.includes('S741: hub zostaje otwarty po użyciu kafla akcji'), 'komentarz S741');
  assert.ok(HUB_JS.includes("if (tgt.closest('#add-hub-close')) { close(); return; }"), 'X zamyka');
  assert.ok(HUB_JS.includes("if (tgt.closest('#add-hub-backdrop')) return;"), 'S741: klik poza (backdrop) nie zamyka');
  assert.ok(!/closest\('#add-hub-backdrop'\)[^\n]*close\(\)/.test(HUB_JS), 'brak close() dla backdropu');
  assert.ok(HUB_JS.includes("if (ev && ev.key === 'Escape' && isOpen()) close();"), 'Esc zamyka');
  // inne menu: odczepione palety float-menu mają keepOpenSoon (S208) — nie ruszamy
  const FLOAT = read('public/js/float-menu.js');
  assert.ok(FLOAT.includes('const keepOpenSoon = () => {') && FLOAT.includes('if (isDetached()) keepOpenSoon();'), 'S208: odczepiona paleta nie znika po kliknięciu');
  const CSS = read('public/style.css');
  assert.match(CSS, /body\.add-hub-open #fab-add \{[^}]*display:\s*inline-flex !important;[^}]*z-index:\s*86;/, 'S741: FAB widoczny nad hubem (desktop) — ponowne kliknięcie zamyka');
  assert.ok(CSS.includes('body.add-hub-open #fab-add { display: none !important; }'), 'telefon: FAB schowany pod arkuszem (X/backdrop/Esc zamykają)');
});
