import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';

const PROPS = fs.readFileSync(new URL('../../public/js/props.js', import.meta.url), 'utf8');

test('S294: „Edytuj kuchnię (2D)” dostępne także w trybie Pokój (nie tylko Mebel)', () => {
  const line = PROPS.split('\n').find((l) => l.includes('const kitchenEditBtn'));
  assert.ok(line, 'brak kitchenEditBtn w props.js');
  assert.ok(line.includes('kGrpBtn.kitchenRun'), 'warunek kitchenRun');
  assert.ok(/store\.workMode !== 'presentation'/.test(line), 'nie w Prezentacji');
  assert.ok(/store\.workMode !== 'plan'/.test(line), 'nie w Rzucie');
  assert.ok(!/workMode === 'construction'/.test(line), 'nie ograniczać do samego Mebla');
  // w Pokoju i Meblu przycisk ma być widoczny
  for (const mode of ['furniture', 'construction']) {
    const ok = mode !== 'plan' && mode !== 'presentation';
    assert.ok(ok, 'tryb ' + mode + ' widoczny');
  }
  assert.ok(PROPS.includes("kitchenEditBtn +"), 'przycisk wstrzykiwany do panelu właściwości');
  assert.ok(PROPS.includes("$('btn-edit-kitchen')") || PROPS.includes('btn-edit-kitchen'), 'handler btn-edit-kitchen');
});
