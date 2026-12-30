// S205: ?share=<id> z HDRI — pliki HDRI, pieczenie intensywnosci w r160, kolejnosc trybu foto/noc.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import './helpers.mjs';
import { parseShareManifest, shareAssetUrl, shareManifestUrl } from '../../public/js/share-manifest.js';

const SCENE_SRC = readFileSync(new URL('../../public/js/scene.js', import.meta.url), 'utf8');
const VIEW_SRC = readFileSync(new URL('../../public/js/share-view.js', import.meta.url), 'utf8');

function hdrStats(buf) {
  assert.equal(buf.slice(0, 10).toString('ascii'), '#?RADIANCE');
  const text = buf.slice(0, 256).toString('ascii');
  assert.match(text, /FORMAT=32-bit_rle_rgbe/);
  const m = /-Y (\d+) \+X (\d+)/.exec(text.slice(0, text.indexOf('FORMAT') + 200));
  assert.ok(m, 'brak naglowka wymiarow');
  const H = Number(m[1]), W = Number(m[2]);
  const lineEnd = buf.indexOf(10, buf.indexOf('-Y'));
  let p = lineEnd + 1, sum = 0, n = 0, max = 0;
  for (let yy = 0; yy < H; yy++) {
    const a = buf[p++], c = buf[p++], hi = buf[p++], lo = buf[p++];
    assert.equal(a, 2, 'zly naglowek skanlinii');
    assert.equal(c, 2, 'zly naglowek skanlinii');
    assert.equal((hi << 8) | lo, W, 'szerokosc skanlinii');
    const rows = { r: Buffer.alloc(W), g: Buffer.alloc(W), b: Buffer.alloc(W), e: Buffer.alloc(W) };
    for (const k of ['r', 'g', 'b', 'e']) {
      let xx = 0;
      while (xx < W) {
        let cnt = buf[p++];
        if (cnt > 128) { cnt -= 128; const val = buf[p++]; while (cnt--) rows[k][xx++] = val; }
        else { while (cnt--) rows[k][xx++] = buf[p++]; }
      }
    }
    for (let x = 0; x < W; x++) {
      const e = rows.e[x];
      if (!e) continue;
      const f = Math.pow(2, e - 128) / 256;
      const lum = 0.2126 * rows.r[x] * f + 0.7152 * rows.g[x] * f + 0.0722 * rows.b[x] * f;
      sum += lum; n++; if (lum > max) max = lum;
    }
  }
  return { W, H, mean: sum / Math.max(1, n), max };
}

test('s205-share-hdri: HDRI dla kuchnia/biuro/kuchnia-z-wyspa sa poprawne (RGBE, 2:1, >=1024x512, jasne)', () => {
  for (const id of ['kuchnia', 'biuro', 'kuchnia-z-wyspa']) {
    const manifestRaw = readFileSync(new URL('../../public/share/' + id + '/manifest.json', import.meta.url), 'utf8');
    const m = parseShareManifest(manifestRaw);
    assert.ok(m, id + ': manifest');
    assert.equal(shareManifestUrl(id), 'share/' + id + '/manifest.json');
    assert.equal(shareAssetUrl(id, m.hdri), 'share/' + id + '/hdri.hdr');
    const url = new URL('../../public/share/' + id + '/' + m.hdri, import.meta.url);
    assert.ok(existsSync(url), id + ': brak pliku HDRI');
    const buf = readFileSync(url);
    assert.ok(buf.length > 100000, id + ': HDRI podejrzanie maly');
    const st = hdrStats(buf);
    // S230: nowe rendery offline maja HDRI 1536x768 (starsze 1024x512) - wymagamy 2:1 i co najmniej 1024x512.
    assert.ok(st.W >= 1024, id + ': HDRI za waskie (' + st.W + 'x' + st.H + ')');
    assert.ok(st.H >= 512, id + ': HDRI za niskie (' + st.W + 'x' + st.H + ')');
    assert.equal(st.W, st.H * 2, id + ': HDRI musi miec proporcje 2:1 (' + st.W + 'x' + st.H + ')');
    assert.ok(st.mean > 0.2 && st.mean < 4, id + ': srednia jasnosc HDRI poza zakresem (' + st.mean + ')');
    assert.ok(st.max > 1, id + ': HDRI bez zadnych wartosci HDR');
  }
});

test('s205-share-hdri: share-view podaje skalibrowana intensywnosc (dzien < noc) i wlacza tryb foto po nocy', () => {
  assert.match(VIEW_SRC, /const DAY_ENV_INTENSITY = 0\.5;/);
  assert.match(VIEW_SRC, /const NIGHT_ENV_INTENSITY = 1\.0;/);
  assert.match(VIEW_SRC, /intensity: manifest\.night \? NIGHT_ENV_INTENSITY : DAY_ENV_INTENSITY/);
  const init = VIEW_SRC.slice(VIEW_SRC.indexOf('export async function initShare'));
  const iNight = init.indexOf("typeof opts.onNight === 'function'");
  const iPhoto = init.indexOf("typeof opts.onPhotoMode === 'function'");
  const iNightBlock = init.indexOf('if (manifest.night)');
  assert.ok(iNightBlock > 0 && iPhoto > 0 && iNight > 0);
  assert.ok(iNightBlock < iPhoto, 'onNight musi byc przed onPhotoMode (withLightBusy anuluje wczesniejsze zadanie)');
});

test('s205-share-hdri: scene.js piecze intensywnosc HDRI przed PMREM (three r160 ignoruje scene.environmentIntensity)', () => {
  assert.match(SCENE_SRC, /HAS_SCENE_ENV_INTENSITY = \('environmentIntensity' in THREE\.Scene\.prototype\)/);
  assert.match(SCENE_SRC, /function scaleEquirectTexture/);
  assert.match(SCENE_SRC, /DataUtils\.toHalfFloat\(THREE\.DataUtils\.fromHalfFloat\(v\) \* scale\)/);
  const setIdx = SCENE_SRC.indexOf('export function setEnvironmentTexture');
  assert.ok(setIdx > 0);
  const block = SCENE_SRC.slice(setIdx, setIdx + 1400);
  const scaled = block.indexOf('scaleEquirectTexture(tex, intensity)');
  const pmremCall = block.indexOf('pmrem.fromEquirectangular(tex)');
  assert.ok(scaled > 0 && pmremCall > 0, 'brak skalowania lub PMREM');
  assert.ok(scaled < pmremCall, 'skalowanie HDRI musi byc PRZED PMREM');
  assert.match(block, /shareEnvIntensity = HAS_SCENE_ENV_INTENSITY \? intensity : 1\.0/);
  assert.match(block, /scene\.environment = shareEnvTexture/);
  assert.match(SCENE_SRC, /scene\.environment = shareEnvTexture;\n\s*scene\.environmentIntensity = shareEnvIntensity;/);
});

test('s205-share-hdri: tryb dzienny share uzywa HDRI jako scene.environment (nie studia)', () => {
  const sunIdx = SCENE_SRC.indexOf('function* updateSunSteps()');
  assert.ok(sunIdx > 0);
  const sun = SCENE_SRC.slice(sunIdx);
  assert.match(sun, /if \(shareEnvTexture\) \{[\s\S]{0,400}scene\.environment = shareEnvTexture;/);
  assert.match(sun, /renderer\.toneMappingExposure = SHARE_DAY\.exposure;/);
});
