// S700: przy otwartej linii komend (#cmd-bar) FAB "+ Dodaj" (#fab-add) przesuwa się w górę (klasa cmd-open na body + CSS).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { initCmdBarFab } from '../../public/js/cmd-bar-fab.js';

const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const HTML = read('public/index.html');
const CSS = read('public/style.css');
const S700 = CSS.slice(CSS.indexOf('/* === S700:'));

function mkCls(init) {
  const set = new Set(init || []);
  return { add: (c) => set.add(c), remove: (c) => set.delete(c), contains: (c) => set.has(c), toggle: (c, on) => { const v = on === undefined ? !set.has(c) : !!on; if (v) set.add(c); else set.delete(c); return v; } };
}
function mkEnv(hidden) {
  const bar = { classList: mkCls(hidden ? ['hidden'] : []), style: { display: '' } };
  const body = { classList: mkCls([]) };
  let cb = null; const observed = [];
  function FakeMO(fn) { cb = fn; this.observe = (t, o) => observed.push({ t, o }); this.disconnect = () => {}; }
  const doc = { body, getElementById: (id) => (id === 'cmd-bar' ? bar : null) };
  const ctrl = initCmdBarFab(doc, { MutationObserver: FakeMO });
  return { bar, body, ctrl, observed, fire: () => cb && cb() };
}

test('S700 (1): klasa cmd-open na body — ustawiana gdy #cmd-bar widoczny, zdejmowana gdy ukryty (class/style)', () => {
  const e = mkEnv(true);
  assert.ok(e.ctrl, 'kontroler podpięty');
  assert.equal(e.body.classList.contains('cmd-open'), false, 'start: linia komend ukryta -> brak cmd-open');
  e.bar.classList.remove('hidden');
  e.fire();
  assert.equal(e.body.classList.contains('cmd-open'), true, 'linia komend otwarta -> body.cmd-open');
  e.bar.classList.add('hidden');
  e.fire();
  assert.equal(e.body.classList.contains('cmd-open'), false, 'zamknięcie (#cmd-bar.hidden) -> zdejmuje cmd-open');
  e.bar.classList.remove('hidden');
  e.bar.style.display = 'none';
  e.fire();
  assert.equal(e.body.classList.contains('cmd-open'), false, 'style.display=none (tryb prezentacji/profil) -> brak cmd-open');
  e.bar.style.display = '';
  e.fire();
  assert.equal(e.body.classList.contains('cmd-open'), true, 'powrót widocznej linii komend');
});

test('S700 (2): obserwator zmian #cmd-bar (class + style) — reaguje na otwieranie/zamykanie z app.js', () => {
  const e = mkEnv(true);
  assert.equal(e.observed.length, 1, 'MutationObserver podpięty');
  assert.equal(e.observed[0].t, e.bar, 'obserwuje #cmd-bar');
  assert.equal(e.observed[0].o.attributes, true);
  assert.deepEqual(e.observed[0].o.attributeFilter, ['class', 'style']);
  assert.ok(HTML.includes('<script type="module" src="js/cmd-bar-fab.js"></script>'), 'moduł w index.html');
  assert.ok(HTML.includes('id="cmd-bar" class="hidden"'), '#cmd-bar domyślnie ukryty');
});

test('S700 (3): CSS — FAB przesuwa się nad linię komend (desktop i mobile), z płynnym przejściem, bez chowania', () => {
  assert.match(S700, /body\.cmd-open #fab-add \{ bottom: calc\(16px \+ env\(safe-area-inset-bottom\) \+ 64px\) !important; \}/, 'desktop: bottom + 64px ponad pasek');
  const mobile = S700.slice(S700.indexOf('@media (max-width: 820px)'));
  assert.match(mobile, /body\.cmd-open #fab-add \{ bottom: calc\(10px \+ env\(safe-area-inset-bottom\) \+ 72px\) !important; \}/, 'mobile: bottom + 72px ponad pasek');
  assert.match(S700, /#fab-add \{ transition: bottom \.18s ease; \}/, 'płynne przejście');
  assert.ok(!/body\.cmd-open #fab-add[^}]*display:\s*none/.test(S700), 'S700 nie chowa FAB');
  assert.match(CSS, /#fab-add \{[^}]*position: fixed;[^}]*bottom: calc\(16px \+ env\(safe-area-inset-bottom\)\)/, 'bazowy FAB nadal na dole');
  // S700 na końcu pliku: tylko @media na najwyższym poziomie (S490/S514)
  const noBraces = S700.replace(/\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g, '{}');
  const top = noBraces.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('/*') && !l.startsWith('@media') && l !== '{}');
  assert.deepEqual(top, [], 'tylko @media na najwyższym poziomie');
});
