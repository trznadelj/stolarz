// S514: paleta narzędziowa domyślnie kompaktowa (przycisk „Narzędzia”) — #tool-quick nie rozsuwa się w poziomy pasek w topbarze.
// Odpinanie menu (📌 float-detach → paleta à la GIMP) zostaje jako opcja w menu (S192/S208). Telefon: arkusz „Więcej” bez zmian (S435).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const HTML = read('public/index.html');
const APP = read('public/app.js');
const FM = read('public/js/float-menu.js');
const CSS = read('public/style.css');
const S514 = CSS.slice(CSS.indexOf('/* === S514:'));

test('S514 (1): topbar nie rozwija automatycznie paska #tool-quick (CSS S514, tylko w #topbar)', () => {
  assert.ok(S514.length > 100, 'blok S514 w style.css');
  assert.match(S514, /#topbar #tool-quick \{ display:\s*none; \}/, 'pasek quick schowany w topbarze');
  assert.match(S514, /#topbar #tool-group \{ display:\s*flex/, 'grupa narzędzi zostaje (kompaktowy przycisk)');
  assert.match(S514, /#topbar #tool-group #tool-btn \{ display:\s*inline-flex; \}/, 'przycisk „Narzędzia” widoczny');
  // reguła NIE chowa #tool-quick w arkuszu „Więcej” na telefonie (S435 nadal działa: .mobile-more-body #tool-quick)
  assert.ok(!/mobile-more-body[^}]*#tool-quick[^}]*display:\s*none/.test(S514), 'arkusz Więcej nietknięty');
  assert.ok(CSS.includes('.mobile-more-body #tool-group #tool-quick { order: 9; grid-column: 1 / -1; display: grid !important;'), 'S435: siatka quick w Więcej nadal jest');
  const noBraces = S514.replace(/\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g, '{}');
  const top = noBraces.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('/*') && !l.startsWith('@media') && l !== '{}');
  assert.deepEqual(top, [], 'tylko @media na najwyższym poziomie S514');
});

test('S514 (2): narzędzia dostępne w menu „Narzędzia” (kompaktowy przycisk #tool-btn) — nic nie znika', () => {
  const tg = HTML.slice(HTML.indexOf('id="tool-group"'), HTML.indexOf('id="axis-lock"'));
  assert.ok(tg.includes('id="tool-btn"'), 'przycisk Narzędzia');
  assert.ok(tg.includes('id="tool-menu"'), 'menu Narzędzia');
  for (const id of ['tool-move', 'tool-resize', 'tool-rotate', 'tool-pencil', 'tool-measure', 'tool-guide', 'tool-offset', 'tool-line', 'tool-pushpull']) {
    assert.ok(tg.includes('id="' + id + '"'), 'narzędzie w menu: ' + id);
  }
  assert.ok(tg.includes('id="tool-quick"'), 'kontener #tool-quick zostaje w DOM (telefon/Więcej, S398/S435)');
  assert.ok(APP.includes("const open = toolMenuEl.classList.toggle('hidden') === false;"), 'klik #tool-btn otwiera menu (dropdown)');
});

test('S514 (3): odpinanie menu (undock) zostaje jako opcja — float-menu bez zmian (📌 detach → paleta)', () => {
  assert.ok(FM.includes("detachBtn.className = 'float-btn float-detach'") && FM.includes("detachBtn.dataset.floatAct = 'detach'"), 'przycisk 📌 w nagłówku menu');
  assert.ok(FM.includes("else if (act === 'detach') {") && FM.includes('if (isDetached()) attach(); else detach();'), 'odpinanie/dokowanie z menu');
  assert.ok(FM.includes("menu.classList.add('detached', 'palette')"), 'odpięte = paleta 2 kolumn (S208)');
  assert.ok(APP.includes('floatMenu.enhanceFloatMenu(m, { title: title || \'\', trigger: trigger })'), 'menu narzędzi nadal wspiera odpinanie');
  // brak automatycznego odpinania (detach) przy zmianie trybu / starcie
  assert.ok(!/\.detach\(\)/.test(APP), 'app.js nie woła automatycznie detach()');
  assert.ok(!APP.includes("classList.add('detached')"), 'app.js nie ustawia detached sam');
});

test('S514 (4): dokumentacja w komentarzu — domyślnie kompaktowo, pasek tylko po świadomym odpięciu', () => {
  assert.ok(HTML.includes('id="tool-quick"'), '#tool-quick istnieje (używany w Więcej na telefonie)');
  assert.ok(CSS.includes('.mobile-more-body #tool-quick .tb-quick-btn { display: flex; flex-direction: column;'), 'S435: kafle quick w Więcej działają');
  assert.ok(S514.includes('/* === S514:') && S514.includes('#tool-quick') && S514.includes('topbar'), 'komentarz/blok S514');
});
