// S310: przegenerowane rendery offline w public/share (nowe rosliny/kwiaty S299) — manifest.id = katalog, fotki 1600x900, tryby dzien/noc.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import './helpers.mjs';
import { parseShareManifest } from '../../public/js/share-manifest.js';

const SHARE = new URL('../../public/share/', import.meta.url);
const dirs = readdirSync(SHARE, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();

function jpegDims(buf) {
  assert.equal(buf[0], 0xFF); assert.equal(buf[1], 0xD8);
  let i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xFF) { i++; continue; }
    const m = buf[i + 1];
    if (m === 0xD8 || m === 0x01 || (m >= 0xD0 && m <= 0xD7)) { i += 2; continue; }
    const len = buf.readUInt16BE(i + 2);
    if ((m >= 0xC0 && m <= 0xC3) || (m >= 0xC5 && m <= 0xC7) || (m >= 0xC9 && m <= 0xCB) || (m >= 0xCD && m <= 0xCF)) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    }
    i += 2 + len;
  }
  return null;
}

const EXPECT = {
  biuro: { night: false, demo: 'biuro' },
  kuchnia: { night: false, demo: 'kuchnia' },
  'kuchnia-z-wyspa': { night: false, demo: 'kuchnia-z-wyspa' },
  'kuchnia-z-wyspa-led': { night: true, demo: 'kuchnia-z-wyspa' },
  'kuchnia-z-wyspa-led-perimeter': { night: true, demo: 'kuchnia-z-wyspa' }
};

test('s310-share-renders: kazdy katalog share ma manifest z id = nazwa katalogu i komplet plikow', () => {
  for (const id of dirs) {
    const m = parseShareManifest(readFileSync(new URL(id + '/manifest.json', SHARE), 'utf8'));
    assert.ok(m, id + ': manifest');
    assert.equal(m.id, id, id + ': manifest.id = nazwa katalogu');
    for (const f of [m.hdri, ...m.photos]) {
      const u = new URL(id + '/' + f, SHARE);
      assert.ok(existsSync(u), id + ': brak ' + f);
      assert.ok(readFileSync(u).length > 50000, id + ': plik podejrzanie maly ' + f);
    }
  }
});

test('s310-share-renders: fotki 1600x900 i tryby (dzien/noc) dla przykladow S310', () => {
  for (const [id, e] of Object.entries(EXPECT)) {
    assert.ok(dirs.includes(id), 'brak katalogu ' + id);
    const m = parseShareManifest(readFileSync(new URL(id + '/manifest.json', SHARE), 'utf8'));
    assert.ok(m, id + ': manifest');
    assert.equal(m.demo, e.demo, id + ': demo');
    assert.equal(m.night, e.night, id + ': night');
    assert.equal(m.photos.length, 3, id + ': 3 fotki');
    assert.ok(m.generatedAt >= '2026-12-25', id + ': generatedAt po S310 (' + m.generatedAt + ')');
    for (const p of m.photos) {
      const dims = jpegDims(readFileSync(new URL(id + '/' + p, SHARE)));
      assert.deepEqual(dims, { width: 1600, height: 900 }, id + '/' + p + ': wymiary');
    }
  }
});
