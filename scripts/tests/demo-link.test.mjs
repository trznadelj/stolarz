import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { ROOM_PRESETS } from '../../public/js/rooms-data.js';
import {
  slugifyDemo, demoSlugForName, resolveDemoTarget, parseDemoParams, buildDemoUrl, normalizeDemoMode
} from '../../public/js/demo-link.js';

test('demo-link: slugi bez polskich znakow', () => {
  assert.equal(slugifyDemo('Kuchnia'), 'kuchnia');
  assert.equal(slugifyDemo('Łazienka'), 'lazienka');
  assert.equal(slugifyDemo('Pokój nastolatka'), 'pokoj-nastolatka');
  assert.equal(slugifyDemo(ROOM_PRESETS.find((p) => p.name.includes('szafa pod skos')).name), 'poddasze-szafa-pod-skos');
  assert.equal(slugifyDemo(ROOM_PRESETS.find((p) => p.name.includes('wariant 2')).name), 'salon-wariant-2');
  assert.equal(slugifyDemo('  Przedpokój  '), 'przedpokoj');
});

test('demo-link: kazdy preset ma slug i rozwiazuje sie z powrotem', () => {
  for (const p of ROOM_PRESETS) {
    const slug = demoSlugForName(p.name);
    assert.ok(slug.length > 0, p.name);
    const t = resolveDemoTarget(slug, ROOM_PRESETS);
    assert.ok(t && t.kind === 'preset' && t.name === p.name, p.name + ' -> ' + slug);
  }
});

test('demo-link: aliasy i przyklady specjalne', () => {
  assert.deepEqual(resolveDemoTarget('lazienka', ROOM_PRESETS), { kind: 'preset', name: 'Łazienka' });
  assert.deepEqual(resolveDemoTarget('nastolatek', ROOM_PRESETS), { kind: 'preset', name: 'Pokój nastolatka' });
  assert.deepEqual(resolveDemoTarget('poddasze-szafa', ROOM_PRESETS), { kind: 'preset', name: ROOM_PRESETS.find((p) => p.name.includes('szafa pod skos')).name });
  assert.deepEqual(resolveDemoTarget('salon2', ROOM_PRESETS), { kind: 'preset', name: ROOM_PRESETS.find((p) => p.name.includes('wariant 2')).name });
  assert.deepEqual(resolveDemoTarget('parter', ROOM_PRESETS), { kind: 'parter', name: 'Parter' });
  assert.equal(resolveDemoTarget('mieszkanie', ROOM_PRESETS).kind, 'mieszkanie');
  assert.equal(resolveDemoTarget('mieszkanie-blok', ROOM_PRESETS).kind, 'mieszkanie');
  assert.equal(resolveDemoTarget('nie-ma-takiego', ROOM_PRESETS), null);
  assert.equal(resolveDemoTarget('', ROOM_PRESETS), null);
});

test('demo-link: parseDemoParams mapuje tryby PL/EN i domyslny tryb prezentacji', () => {
  const a = parseDemoParams('?demo=kuchnia&mode=prezentacja', ROOM_PRESETS);
  assert.equal(a.slug, 'kuchnia');
  assert.equal(a.mode, 'presentation');
  assert.equal(a.target.name, 'Kuchnia');
  assert.equal(a.view, null);
  assert.equal(parseDemoParams('?demo=salon&mode=konstrukcja', ROOM_PRESETS).mode, 'construction');
  assert.equal(parseDemoParams('?demo=salon&mode=ustawianie', ROOM_PRESETS).mode, 'furniture');
  assert.equal(parseDemoParams('?demo=salon&mode=rzut', ROOM_PRESETS).mode, 'plan');
  assert.equal(parseDemoParams('?demo=salon&mode=presentation', ROOM_PRESETS).mode, 'presentation');
  assert.equal(parseDemoParams('?demo=salon&mode=coś-innego', ROOM_PRESETS).mode, 'presentation');
  assert.equal(parseDemoParams('?demo=salon', ROOM_PRESETS).mode, 'presentation');
  assert.equal(parseDemoParams('?demo=salon&view=top', ROOM_PRESETS).view, 'top');
  assert.equal(parseDemoParams('?demo=salon&view=left', ROOM_PRESETS).view, 'side');
  assert.equal(parseDemoParams('?demo=salon&view=zly', ROOM_PRESETS).view, null);
  assert.equal(parseDemoParams('', ROOM_PRESETS), null);
  assert.equal(parseDemoParams('?mode=prezentacja', ROOM_PRESETS), null);
  assert.equal(parseDemoParams('?demo=brak', ROOM_PRESETS).target, null);
});

test('demo-link: buildDemoUrl i normalizacja trybow', () => {
  assert.equal(buildDemoUrl('https://example.com/stolarz/', 'kuchnia', 'presentation'), 'https://example.com/stolarz/?demo=kuchnia&mode=prezentacja');
  assert.equal(buildDemoUrl('https://example.com/stolarz/?foo=1#x', 'salon', 'construction'), 'https://example.com/stolarz/?demo=salon&mode=konstrukcja');
  assert.equal(buildDemoUrl('https://example.com/', 'parter', 'plan', 'top'), 'https://example.com/?demo=parter&mode=rzut&view=top');
  assert.equal(normalizeDemoMode('ustawianie'), 'furniture');
  assert.equal(normalizeDemoMode('xyz', 'plan'), 'plan');
});

test('demo-link: nowe przyklady (Salon boho, Sypialnia hotelowa, Kuchnia z wyspa)', () => {
  assert.equal(slugifyDemo('Salon boho'), 'salon-boho');
  assert.equal(slugifyDemo('Sypialnia hotelowa'), 'sypialnia-hotelowa');
  assert.equal(slugifyDemo('Kuchnia z wyspą'), 'kuchnia-z-wyspa');
  for (const n of ['Salon boho', 'Sypialnia hotelowa', 'Kuchnia z wyspą']) {
    assert.deepEqual(resolveDemoTarget(demoSlugForName(n), ROOM_PRESETS), { kind: 'preset', name: n });
  }
  const a = parseDemoParams('?demo=kuchnia-z-wyspa&mode=prezentacja&view=iso', ROOM_PRESETS);
  assert.equal(a.target.name, 'Kuchnia z wyspą');
  assert.equal(a.mode, 'presentation');
  assert.equal(a.view, 'iso');
  assert.equal(parseDemoParams('?demo=sypialnia-hotelowa', ROOM_PRESETS).target.name, 'Sypialnia hotelowa');
  assert.equal(parseDemoParams('?demo=salon-boho&mode=rzut', ROOM_PRESETS).target.name, 'Salon boho');
});

test('demo-link: Łazienka z wanną — slug, alias i link demo', () => {
  assert.equal(slugifyDemo('Łazienka z wanną'), 'lazienka-z-wanna');
  assert.deepEqual(resolveDemoTarget('lazienka-z-wanna', ROOM_PRESETS), { kind: 'preset', name: 'Łazienka z wanną' });
  const a = parseDemoParams('?demo=lazienka-z-wanna&mode=prezentacja', ROOM_PRESETS);
  assert.equal(a.target.name, 'Łazienka z wanną');
  assert.equal(a.mode, 'presentation');
  assert.equal(resolveDemoTarget(demoSlugForName('Łazienka z wanną'), ROOM_PRESETS).name, 'Łazienka z wanną');
});

test('demo-link: nowe pokoje dziecięce (Pokój niemowlaka, Pokój 5-latka)', () => {
  assert.equal(slugifyDemo('Pokój niemowlaka'), 'pokoj-niemowlaka');
  assert.equal(slugifyDemo('Pokój 5-latka'), 'pokoj-5-latka');
  for (const n of ['Pokój niemowlaka', 'Pokój 5-latka']) {
    assert.deepEqual(resolveDemoTarget(demoSlugForName(n), ROOM_PRESETS), { kind: 'preset', name: n });
  }
  const a = parseDemoParams('?demo=pokoj-niemowlaka&mode=prezentacja', ROOM_PRESETS);
  assert.equal(a.target.name, 'Pokój niemowlaka');
  assert.equal(parseDemoParams('?demo=pokoj-5-latka&mode=ustawianie', ROOM_PRESETS).target.name, 'Pokój 5-latka');
});
