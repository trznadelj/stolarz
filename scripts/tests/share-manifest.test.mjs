import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import './helpers.mjs';
import {
  parseShareId, isValidShareId, isSafeShareFile, shareBasePath, shareManifestUrl, shareAssetUrl, parseShareManifest
} from '../../public/js/share-manifest.js';

const GOOD = {
  id: 'kuchnia', title: 'Kuchnia', demo: 'kuchnia', generatedAt: '2026-12-21T10:00:00.000Z',
  hdri: 'hdri.hdr', photos: ['photo-1.jpg', 'photo-2.jpg', 'photo-3.jpg'], night: false, notes: 'test'
};

test('share-manifest: parseShareId czyta ?share= tylko dla bezpiecznych slugow', () => {
  assert.equal(parseShareId('?share=kuchnia'), 'kuchnia');
  assert.equal(parseShareId('?share=Kuchnia'), 'kuchnia');
  assert.equal(parseShareId('?mode=prezentacja&share=kuchnia-z-wyspa'), 'kuchnia-z-wyspa');
  assert.equal(parseShareId('?share='), null);
  assert.equal(parseShareId('?share=%20%20'), null);
  assert.equal(parseShareId('?demo=kuchnia'), null);
  assert.equal(parseShareId(''), null);
  assert.equal(parseShareId('?share=../etc/passwd'), null);
  assert.equal(parseShareId('?share=kuchnia/sub'), null);
  assert.equal(parseShareId('?share=zly%20slug'), null);
  assert.equal(parseShareId('?share=kuchnia..'), null);
});

test('share-manifest: walidacja id i nazw plikow', () => {
  assert.equal(isValidShareId('kuchnia'), true);
  assert.equal(isValidShareId('kuchnia-z-wyspa'), true);
  assert.equal(isValidShareId('-kuchnia'), false);
  assert.equal(isValidShareId('Kuchnia'), false);
  assert.equal(isValidShareId('kuchnia/..'), false);
  assert.equal(isValidShareId(''), false);
  assert.equal(isSafeShareFile('hdri.hdr'), true);
  assert.equal(isSafeShareFile('photo-1.jpg'), true);
  assert.equal(isSafeShareFile('../hdri.hdr'), false);
  assert.equal(isSafeShareFile('a/b.jpg'), false);
  assert.equal(isSafeShareFile('a\\b.jpg'), false);
  assert.equal(isSafeShareFile(''), false);
  assert.equal(isSafeShareFile(null), false);
});

test('share-manifest: budowa URL-i wzglednych i z baza (GitHub Pages)', () => {
  assert.equal(shareBasePath('kuchnia'), 'share/kuchnia/');
  assert.equal(shareBasePath('kuchnia', './'), './share/kuchnia/');
  assert.equal(shareBasePath('../zle'), null);
  assert.equal(shareManifestUrl('kuchnia'), 'share/kuchnia/manifest.json');
  assert.equal(shareAssetUrl('kuchnia', 'hdri.hdr'), 'share/kuchnia/hdri.hdr');
  assert.equal(shareAssetUrl('kuchnia', 'photo-2.jpg'), 'share/kuchnia/photo-2.jpg');
  assert.equal(shareManifestUrl('kuchnia', 'https://user.github.io/stolarz/'), 'https://user.github.io/stolarz/share/kuchnia/manifest.json');
  assert.equal(shareAssetUrl('kuchnia', 'hdri.hdr', 'https://user.github.io/stolarz'), 'https://user.github.io/stolarz/share/kuchnia/hdri.hdr');
  assert.equal(shareManifestUrl('kuchnia', 'https://user.github.io/stolarz'), 'https://user.github.io/stolarz/share/kuchnia/manifest.json');
  assert.equal(shareManifestUrl('../zle'), null);
  assert.equal(shareAssetUrl('kuchnia', '../../tajne.txt'), null);
  assert.equal(shareAssetUrl('kuchnia', 'http://evil/x.jpg'), null);
});

test('share-manifest: parseShareManifest normalizuje poprawny manifest (obiekt i JSON)', () => {
  const a = parseShareManifest(GOOD);
  assert.deepEqual(a, GOOD);
  const b = parseShareManifest(JSON.stringify({ ...GOOD, id: 'Kuchnia', title: '  Kuchnia  ' }));
  assert.equal(b.id, 'kuchnia');
  assert.equal(b.title, 'Kuchnia');
  assert.deepEqual(b.photos, GOOD.photos);
  const c = parseShareManifest({ id: 'kuchnia', title: 'Kuchnia', hdri: 'hdri.hdr', photos: [] });
  assert.equal(c.demo, null);
  assert.equal(c.generatedAt, null);
  assert.equal(c.night, false);
  assert.equal(c.notes, '');
  assert.deepEqual(c.photos, []);
});

test('share-manifest: parseShareManifest czyta night (tryb nocny) i odrzuca zla wartosc', () => {
  const n = parseShareManifest({ ...GOOD, id: 'kuchnia-z-wyspa', title: 'Kuchnia z wyspa', night: true });
  assert.ok(n);
  assert.equal(n.id, 'kuchnia-z-wyspa');
  assert.equal(n.night, true);
  assert.equal(parseShareManifest({ ...GOOD, night: undefined }).night, false);
  assert.equal(parseShareManifest({ ...GOOD, night: 'yes' }), null);
  assert.equal(parseShareManifest({ ...GOOD, night: 1 }), null);
  assert.equal(parseShareManifest({ ...GOOD, night: {} }), null);
});

test('share-manifest: parseShareManifest odrzuca niepoprawne manifesty', () => {
  assert.equal(parseShareManifest(null), null);
  assert.equal(parseShareManifest('nie-json'), null);
  assert.equal(parseShareManifest([]), null);
  assert.equal(parseShareManifest({}), null);
  assert.equal(parseShareManifest({ ...GOOD, id: '../kuchnia' }), null);
  assert.equal(parseShareManifest({ ...GOOD, title: '   ' }), null);
  assert.equal(parseShareManifest({ ...GOOD, hdri: '../hdri.hdr' }), null);
  assert.equal(parseShareManifest({ ...GOOD, hdri: null }), null);
  assert.equal(parseShareManifest({ ...GOOD, photos: 'photo-1.jpg' }), null);
  assert.equal(parseShareManifest({ ...GOOD, photos: ['photo-1.jpg', 'a/b.jpg'] }), null);
  assert.equal(parseShareManifest({ ...GOOD, demo: '../zly' }), null);
  assert.equal(parseShareManifest({ ...GOOD, demo: 123 }), null);
});

test('share-manifest: opublikowane manifesty (kuchnia, biuro, kuchnia-z-wyspa dzien, warianty LED noc) sa poprawne', () => {
  const cases = [
    { id: 'kuchnia', demo: 'kuchnia', night: false },
    { id: 'biuro', demo: 'biuro', night: false },
    { id: 'kuchnia-z-wyspa', demo: 'kuchnia-z-wyspa', night: false },
    { id: 'kuchnia-z-wyspa-led', demo: 'kuchnia-z-wyspa', night: true },
    { id: 'kuchnia-z-wyspa-led-perimeter', demo: 'kuchnia-z-wyspa', night: true }
  ];
  for (const c of cases) {
    const raw = readFileSync(new URL('../../public/share/' + c.id + '/manifest.json', import.meta.url), 'utf8');
    const m = parseShareManifest(raw);
    assert.ok(m, c.id + ': manifest powinien byc poprawny');
    assert.equal(m.id, c.id);
    assert.equal(m.demo, c.demo);
    assert.equal(m.hdri, 'hdri.hdr');
    assert.equal(m.photos.length, 3);
    assert.equal(m.night, c.night, c.id + ': night');
    m.photos.forEach((p) => assert.ok(isSafeShareFile(p)));
  }
});
