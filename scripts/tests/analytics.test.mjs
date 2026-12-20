import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { shouldCount, parseNoStats, isOptout, setOptout, OPTOUT_KEY } from '../../public/js/analytics.js';

test('analytics: shouldCount — podstawowe przypadki', () => {
  // normalna wizyta na demo (GitHub Pages) -> liczymy
  assert.equal(shouldCount({ optout: false, hostname: 'trznadelj.github.io', online: true, id: 'abc-123' }), true);
  // localhost / 127.0.0.1 / file: -> nie liczymy (dev)
  assert.equal(shouldCount({ optout: false, hostname: 'localhost', online: true, id: 'abc-123' }), false);
  assert.equal(shouldCount({ optout: false, hostname: '127.0.0.1', online: true, id: 'abc-123' }), false);
  assert.equal(shouldCount({ optout: false, hostname: '', online: true, id: 'abc-123' }), false);
  assert.equal(shouldCount({ optout: false, hostname: 'example.com', online: true, id: 'abc-123', protocol: 'file:' }), false);
  // wykluczenie właściciela -> nie liczymy
  assert.equal(shouldCount({ optout: true, hostname: 'trznadelj.github.io', online: true, id: 'abc-123' }), false);
  // brak ID (domyślny placeholder) -> nie liczymy
  assert.equal(shouldCount({ optout: false, hostname: 'trznadelj.github.io', online: true, id: '' }), false);
  assert.equal(shouldCount({ optout: false, hostname: 'trznadelj.github.io', online: true, id: '   ' }), false);
  assert.equal(shouldCount({ optout: false, hostname: 'trznadelj.github.io', online: true }), false);
  // offline -> nie liczymy
  assert.equal(shouldCount({ optout: false, hostname: 'trznadelj.github.io', online: false, id: 'abc-123' }), false);
});

test('analytics: parseNoStats — parametr ?no_stats', () => {
  assert.equal(parseNoStats('?no_stats=1'), true);
  assert.equal(parseNoStats('?no_stats=0'), false);
  assert.equal(parseNoStats('?foo=1&no_stats=1&bar=2'), true);
  assert.equal(parseNoStats('?foo=1'), null);
  assert.equal(parseNoStats(''), null);
  assert.equal(parseNoStats(null), null);
});

test('analytics: opt-out zapisuje sie w localStorage', () => {
  setOptout(false);
  assert.equal(isOptout(), false);
  setOptout(true);
  assert.equal(isOptout(), true);
  assert.equal(localStorage.getItem(OPTOUT_KEY), '1');
  setOptout(false);
  assert.equal(isOptout(), false);
  assert.equal(localStorage.getItem(OPTOUT_KEY), null);
});
