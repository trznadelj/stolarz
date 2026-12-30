// S208: odczepione menu jako paleta a la GIMP (kwadratowe kafle, ukryte podpisy) + powrot po kliknieciu przycisku.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { enhanceFloatMenu } from '../../public/js/float-menu.js';
import { readAppSrc } from './app-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const HTML = read('public/index.html');
const APP = readAppSrc();
const CSS = read('public/style.css');
const FLOAT = read('public/js/float-menu.js');

test('S208: paleta po odczepieniu - tryb palette w JS i CSS jak toolbox GIMP', () => {
  assert.match(FLOAT, /classList\.add\('detached', 'palette'\)/, 'klasa palette po odczepieniu');
  assert.match(CSS, /\.file-menu-items\.float-dialog\.palette\s*\{/, 'styl palety');
  assert.match(CSS, /\.float-dialog\.palette\s*\{[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/, 'siatka 2 kolumn');
  const block = CSS.match(/\.file-menu-items\.float-dialog\.palette\s*\{([^}]*)\}/);
  const rad = block && block[1].match(/border-radius:\s*(\d+(?:\.\d+)?)px/);
  assert.ok(rad && Number(rad[1]) <= 4, 'ostre rogi palety (<=4px)');
  assert.match(CSS, /\.float-dialog\.palette > button[^{]*\{[^}]*border-radius:\s*2px/, 'kwadratowe kafle');
  assert.match(CSS, /\.float-dialog\.palette > button[^{]*\{[^}]*border:\s*1px solid/, 'obramowanie 1px');
  assert.match(CSS, /\.float-dialog\.palette > button\.active[^{]*\{[^}]*background:\s*var\(--accent\)/, 'akcent na aktywnym kaflu');
  assert.match(CSS, /:root\s*\{[^}]*--accent:\s*#e0a33b/i, 'akcent #e0a33b');
});

test('S208: typografia palety - naglowek uppercase/letter-spacing, podpisy ukryte w palecie', () => {
  assert.match(CSS, /\.float-dialog\.palette \.float-title\s*\{[^}]*text-transform:\s*uppercase/s);
  assert.match(CSS, /\.float-dialog\.palette \.float-title\s*\{[^}]*letter-spacing:/s);
  assert.match(CSS, /\.float-dialog\.palette \.menu-sub\s*\{[^}]*display:\s*none/s, 'podpisy/hinty ukryte w palecie');
  assert.match(CSS, /\.float-dialog\.palette #denoise-strength-label[\s\S]*?display:\s*block/s, 'stan przelacznika zostaje widoczny');
  assert.match(CSS, /\.float-dialog\.palette \.pal-icon\s*\{[^}]*font-size:\s*21px/s, 'ikona nad etykieta');
  assert.match(CSS, /\.float-dialog\.palette \.menu-main\s*\{[^}]*flex-direction:\s*column/s);
});

test('S208: narzedzia - 4 kwadraty ze skrotami V/X/P/M', () => {
  assert.match(FLOAT, /'tool-move':\s*'V',\s*'tool-resize':\s*'X',\s*'tool-rotate':\s*'R',\s*'tool-pencil':\s*'P',\s*'tool-measure':\s*'M'/);
  assert.match(FLOAT, /className = 'pal-key'/);
  assert.match(CSS, /\.float-dialog\.palette \.pal-key\s*\{/);
  for (const id of ['tool-move', 'tool-resize', 'tool-pencil', 'tool-measure']) {
    assert.ok(HTML.includes('id="' + id + '"'), id + ' w menu Narzedzie');
  }
});

test('S208: przejsciowki on/off i kompaktowe kafle raytracing', () => {
  assert.match(CSS, /\.float-dialog\.palette \.tb-toggle\.on\s*\{[^}]*background:\s*var\(--accent\)/s);
  assert.match(CSS, /\.float-dialog\.palette \.tb-toggle \.tb-ico\s*\{[^}]*font-size:\s*21px/s);
  assert.match(CSS, /\.float-dialog\.palette \.render-submenu\s*\{[^}]*grid-template-columns:\s*repeat\(2/s);
  assert.match(CSS, /\.float-dialog\.palette > button,[\s\S]*?min-height:\s*64px/s);
});

test('S208: powrot - ponowne klikniecie przycisku menu dokuje palete w dropdown', () => {
  assert.match(APP, /\['tool-menu', i18n\.t\('tool\.menu'\), 'tool-btn'\]/);
  assert.match(APP, /\['assist-menu', i18n\.t\('assist\.label'\), 'assist-btn'\]/);
  assert.match(APP, /\['view-select-menu', i18n\.t\('view'\), 'view-btn'\]/);
  assert.match(APP, /\['plan-opts-menu', i18n\.t\('plan\.view'\), 'plan-opts-btn'\]/);
  assert.match(APP, /\['plan-file-menu', i18n\.t\('plan\.file'\), 'plan-file-btn'\]/);
  assert.match(APP, /\['render-menu', i18n\.t\('render\.title'\), 'render-btn'\]/);
  assert.match(APP, /\['render-ray-sub', i18n\.t\('render\.raytracing'\), 'render-ray-item'\]/);
  assert.match(FLOAT, /triggerEl\.addEventListener\('click',[\s\S]*?stopImmediatePropagation[\s\S]*?close\(\);[\s\S]*?attach\(\);/s);
  assert.match(FLOAT, /function attach\(\)[\s\S]*?classList\.remove\('detached', 'palette'\)/);
});

test('S208: zapamietanie pozycji palety, przeciaganie, Esc/X, responsywnosc 44px', () => {
  assert.match(FLOAT, /stolarz_float_pos_/);
  assert.match(FLOAT, /writePos\(menu/);
  assert.match(FLOAT, /readPos\(menu\)/);
  assert.match(FLOAT, /pointermove/);
  assert.match(FLOAT, /Escape/);
  assert.match(FLOAT, /addEventListener\('pointerdown',[\s\S]*?menu\.contains[\s\S]*?close\(\);[\s\S]*?attach\(\);/s, 'klik poza paleta zamyka i dokuje');
  assert.match(CSS, /@media \(pointer: coarse\), \(max-width: 720px\) \{[\s\S]*?\.float-dialog\.palette \.float-head \.float-btn \{[^}]*width:\s*44px; height:\s*44px/);
});

// --- lekki mock DOM do sprawdzenia zachowania detach/attach/ponowne klikniecie ---
function mkClassList() {
  const s = new Set();
  return {
    add: (...c) => c.forEach((x) => s.add(x)),
    remove: (...c) => c.forEach((x) => s.delete(x)),
    contains: (c) => s.has(c),
    toggle: (c, force) => { const on = force === undefined ? !s.has(c) : !!force; if (on) s.add(c); else s.delete(c); return on; }
  };
}
function mkEl(tag) {
  const listeners = [];
  const el = {
    tagName: String(tag || 'div').toUpperCase(),
    nodeType: 1,
    className: '',
    textContent: '',
    title: '',
    dataset: {},
    style: {},
    attrs: {},
    children: [],
    parentNode: null,
    classList: mkClassList(),
    listeners,
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return this.attrs[k] ?? null; },
    append(...nodes) { nodes.forEach((n) => this.appendChild(n)); },
    appendChild(n) { n.parentNode = this; this.children.push(n); return n; },
    insertBefore(n, ref) {
      n.parentNode = this;
      const i = this.children.indexOf(ref);
      if (i >= 0) this.children.splice(i, 0, n); else this.children.push(n);
      return n;
    },
    removeChild(n) { const i = this.children.indexOf(n); if (i >= 0) this.children.splice(i, 1); n.parentNode = null; },
    remove() { if (this.parentNode) this.parentNode.removeChild(this); },
    querySelectorAll() { return []; },
    querySelector() { return null; },
    addEventListener(type, fn, capture) { listeners.push({ type, fn, capture: !!capture }); },
    getBoundingClientRect() { return { left: 120, top: 90, width: 200, height: 260 }; },
    closest(sel) { return sel === '[data-float-act]' ? null : null; },
    contains(n) { return n === this || this.children.indexOf(n) >= 0; }
  };
  return el;
}

test('S208 (DOM): detach -> klasa palette, trigger click -> attach + hidden', async () => {
  const origCreate = document.createElement;
  const origComment = document.createComment;
  const origAdd = document.addEventListener;
  const origWinAdd = window.addEventListener;
  const num = (v) => v;
  document.createElement = (tag) => mkEl(tag);
  document.createComment = (txt) => ({ nodeType: 8, textContent: txt, parentNode: null, remove() { if (this.parentNode) this.parentNode.removeChild(this); } });
  const docListeners = [];
  document.addEventListener = (type, fn, capture) => { docListeners.push({ type, fn, capture: !!capture }); };
  window.addEventListener = () => {};
  window.innerWidth = 1200;
  window.innerHeight = 800;
  try {
    const menu = mkEl('div');
    menu.id = 'tool-menu';
    menu.classList.add('file-menu-items', 'hidden');
    const parent = mkEl('div');
    parent.appendChild(menu);
    const bodyChildren = [];
    document.body.appendChild = (n) => { n.parentNode = document.body; bodyChildren.push(n); };
    const trigger = mkEl('button');
    trigger.id = 'tool-btn';

    const api = enhanceFloatMenu(menu, { title: 'Narzędzie', trigger });
    assert.ok(api, 'komponent zwraca API');
    api.detach();
    assert.ok(menu.classList.contains('detached'), 'detached');
    assert.ok(menu.classList.contains('palette'), 'palette');
    assert.equal(menu.dataset.palette, '1');
    assert.equal(menu.style.position, 'fixed');
    assert.ok(!menu.classList.contains('hidden'), 'paleta otwarta');

    // klik w kafelek palety nie zamyka (mimo ze inny handler dodal hidden)
    const clickL = menu.listeners.find((l) => l.type === 'click');
    menu.classList.add('hidden');
    clickL.fn({ target: { closest: () => null } });
    await new Promise((r) => setTimeout(r, 90));
    assert.ok(!menu.classList.contains('hidden'), 'klik w palete nie zamyka');

    // klik poza paleta -> zamyka i dokuje
    const downL = docListeners.find((l) => l.type === 'pointerdown' && l.capture);
    assert.ok(downL, 'nasluch pointerdown na dokumencie');
    downL.fn({ target: mkEl('div') });
    assert.ok(!menu.classList.contains('detached'), 'klik poza odczepia');
    assert.ok(menu.classList.contains('hidden'), 'klik poza zamyka');
    assert.equal(menu.parentNode, parent, 'po kliknieciu poza wraca do dropdownu');

    // ponownie odczepiamy i sprawdzamy powrot kliknieciem przycisku
    api.detach();
    assert.ok(menu.classList.contains('palette'));

    // ponowne klikniecie glownego przycisku -> powrot do dropdown
    const trClick = trigger.listeners.find((l) => l.type === 'click' && l.capture);
    assert.ok(trClick, 'nasluch capture na triggerze');
    let stopped = false;
    trClick.fn({ preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() { stopped = true; } });
    assert.ok(stopped, 'blokuje domyslny toggle');
    assert.ok(!menu.classList.contains('detached'), 'zdjeta klasa detached');
    assert.ok(!menu.classList.contains('palette'), 'zdjeta klasa palette');
    assert.ok(menu.classList.contains('hidden'), 'dropdown zamkniety');
    assert.equal(menu.style.position, '', 'styl wyczyszczony');
    assert.equal(menu.parentNode, parent, 'wrocilo na miejsce w dropdownie');
  } finally {
    document.createElement = origCreate;
    document.createComment = origComment;
    document.addEventListener = origAdd;
    window.addEventListener = origWinAdd;
  }
});
