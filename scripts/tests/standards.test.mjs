import test from 'node:test';
import assert from 'node:assert/strict';
import * as standards from '../../public/js/standards.js';

test('standards: PN-EN 1116 — szerokości szafek kuchennych', () => {
  const ok = standards.checkKitchenDimensions([
    { assembly: { kind: 'szafka-kuchenna', params: { width: 600 } } },
    { assembly: { kind: 'szafka-kuchenna', params: { width: 575 } } }
  ]);
  assert.equal(ok.length, 1); // tylko 575 poza modułem
  assert.equal(ok[0].code, 'en1116.width');
  assert.equal(ok[0].level, 'warn');
  // modułowe szerokości przechodzą bez uwag
  assert.equal(standards.checkKitchenDimensions([{ assembly: { kind: 'szafka', params: { width: 600 } } }]).length, 0);
});

test('standards: PN-EN 14749 — test tip-over (stateczność)', () => {
  // niska/szeroka — stabilna
  assert.equal(standards.tipOverStable({ depth: 600, height: 720, openFront: 0 }).ok, true);
  // wysunięta szuflada w głębokiej szafce — stabilna
  assert.equal(standards.tipOverStable({ depth: 600, height: 720, openFront: 480 }).ok, true);
  // płytka a wysoka z wysuniętym frontem — niestabilna
  const unstable = standards.tipOverStable({ depth: 300, height: 2000, openFront: 240 });
  assert.equal(unstable.ok, false);
  assert.ok(unstable.ratio > 1);
});

test('standards: PN-EN 527 — meble biurowe', () => {
  assert.equal(standards.checkOfficeDimensions({ name: 'Biurko', width: 1200, height: 720, depth: 600 }).length, 0);
  const issues = standards.checkOfficeDimensions({ name: 'Biurko', width: 1200, height: 650, depth: 500 });
  assert.ok(issues.some((i) => i.code === 'en527.height'));
  assert.ok(issues.some((i) => i.code === 'en527.depth'));
  // nie-biurka ignorowane
  assert.equal(standards.checkOfficeDimensions({ name: 'Szafka', width: 500, height: 400, depth: 300 }).length, 0);
});

test('standards: runStandardsCheck zbiera uwagi i tip-over z grupy', () => {
  const state = {
    elements: [],
    groups: [
      { id: 'g1', name: 'Szafka kuchenna', assembly: { kind: 'szafka-kuchenna', params: { width: 575, height: 720, depth: 560 } } },
      { id: 'g2', name: 'Słupek', assembly: { kind: 'slupek', params: { width: 400, height: 2200, depth: 300 } } }
    ]
  };
  const r = standards.runStandardsCheck(state);
  assert.ok(r.issues.some((i) => i.code === 'en1116.width'));
  assert.ok(r.tipOver.some((t) => t.groupId === 'g2'), 'słupek wysoki/wąski → tip-over');
});
