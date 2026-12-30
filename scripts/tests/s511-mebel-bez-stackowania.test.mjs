// S511: w trybie Mebel (construction) wylaczone auto-podnoszenie na gorna powierzchnie innych obiektow;
// w Pokoju (furniture) auto-wysokosc zostaje bez zmian.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const POINTER = read('public/js/interaction-pointer.js');
const HEIGHT = read('public/js/drag-height.js');

test('S511: Mebel bez auto-wysokosci (brak stackowania), Pokoj bez zmian', () => {
  const i = POINTER.indexOf('shouldAutoHeight({ axisLock: S.axisLock, axes: S.drag.axes })');
  assert.ok(i > 0, 'wywolanie shouldAutoHeight istnieje');
  const before = POINTER.slice(Math.max(0, i - 260), i + 40);
  assert.ok(before.includes("store.workMode === 'furniture' &&"), 'auto-wysokosc tylko w trybie Pokoj (furniture)');
  assert.ok(POINTER.includes('// S511: auto-wysokosc (stawianie na gornej powierzchni innego obiektu) tylko w Pokoju (meble).'), 'komentarz S511');
  // logika drag-height nadal dostepna (Pokoj korzysta)
  assert.ok(HEIGHT.includes('export function shouldAutoHeight') && HEIGHT.includes('export function findSupportTop'));
  // w Meblu funkcja shouldAutoHeight nie jest juz wywolywana bez warunku trybu
  const callSite = POINTER.slice(i - 120, i + 20);
  assert.ok(callSite.includes("store.workMode === 'furniture'"), 'warunek trybu przy wywolaniu');
});
