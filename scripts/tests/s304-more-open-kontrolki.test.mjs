import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';

const ROOT = new URL('../../', import.meta.url);
const CSS = fs.readFileSync(new URL('../../public/style.css', import.meta.url), 'utf8');
const APP = fs.readFileSync(new URL('../../public/app.js', import.meta.url), 'utf8');

test('S304: otwarty arkusz „Więcej narzędzi” chowa kontrolki prezentacji (pill Orbita/Chodzenie, joystick)', () => {
  assert.match(CSS, /body\.more-open #pres-nav[\s\S]*?display:\s*none\s*!important/, 'pill Orbita/Chodzenie ukryty');
  assert.match(CSS, /body\.more-open #pres-nav,\s*body\.more-open \.walk-ui/, 'joystick/UI chodu ukryte');
  assert.ok(APP.includes("document.body.classList.add('more-open')"), 'openMobileMore ustawia more-open');
  assert.ok(APP.includes("document.body.classList.remove('more-open')"), 'closeMobileMore zdejmuje more-open');
});

test('S304: app.js po wydzieleniu long-press mieści się w limicie 6000 linii', () => {
  assert.ok(APP.split('\n').length < 6000, 'app.js < 6000 linii');
  assert.ok(APP.includes("import { bindLongPressCtxMenu } from './js/mobile-long-press.js'"), 'import modułu long-press');
  const LP = fs.readFileSync(new URL('../../public/js/mobile-long-press.js', import.meta.url), 'utf8');
  assert.ok(LP.includes('export function bindLongPressCtxMenu'), 'eksport modułu');
});
