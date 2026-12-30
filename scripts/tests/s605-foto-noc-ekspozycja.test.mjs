// S605: Foto+Noc — ekspozycja nocna liczona pod realna scene kuchnia-ref-01 (< dzien, YAVG ~30-60) + brak wstrzykiwania dziennego HDRI noca.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';

const ROOT = new URL('../../', import.meta.url);
const SCENE = fs.readFileSync(new URL('public/js/scene.js', ROOT), 'utf8');
const lines = SCENE.split(/\r?\n/);

test('S605: ekspozycja Foto+Noc < Foto+Dzien (0.05 vs 0.74) i w zakresie nocy (~30-60 YAVG na kuchnia-ref)', () => {
  const mDay = SCENE.match(/const PHOTO_EXPOSURE = ([0-9.]+);/);
  const mNight = SCENE.match(/const PHOTO_NIGHT_EXPOSURE = ([0-9.]+);/);
  assert.ok(mDay && mNight, 'stale PHOTO_EXPOSURE i PHOTO_NIGHT_EXPOSURE istnieja');
  const day = Number(mDay[1]), night = Number(mNight[1]);
  assert.equal(day, 0.74, 'dzien Foto bez zmian = 0.74');
  assert.ok(night < day, 'Ekspozycja Foto+Noc (' + night + ') < Foto+Dzien (' + day + ')');
  // S605 pomiar headless (kuchnia-ref-01, 390x844, canvas YAVG): 0.01=6.9, 0.03=30.1, 0.05=47.4, 0.08=68.7, 0.4=165, 3.6=237
  assert.ok(night >= 0.02 && night <= 0.08, 'ekspozycja Foto+Noc w zakresie 0.02-0.08 (YAVG ~20-69; jest ' + night + ')');
  assert.ok(night < 0.4, 'nie moze byc >= 0.4 (S602: 3.6/0.4 dawaly przepalony bialy 207/165 YAVG)');
  // komentarz z pomiarem
  assert.ok(SCENE.includes('pomiar kuchnia-ref'), 'komentarz przy stalej zawiera pomiar kuchnia-ref');
  // oba tory uzywaja tej samej stalej (setPhotoreal + updateSunSteps)
  assert.ok(SCENE.includes('else renderer.toneMappingExposure = night ? PHOTO_NIGHT_EXPOSURE : PHOTO_EXPOSURE;'), 'setPhotoreal uzywa PHOTO_NIGHT_EXPOSURE');
  const ph = SCENE.slice(SCENE.indexOf('} else if (photoreal && !iconMode) {'));
  assert.ok(ph.includes('renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = PHOTO_NIGHT_EXPOSURE;'), 'updateSunSteps uzywa PHOTO_NIGHT_EXPOSURE');
  assert.ok(ph.includes('scene.environment = ensureDarkEnvTexture(); scene.environmentIntensity = 0.02;'), 'Foto+Noc: dark env (brak dziennego IBL)');
  assert.ok(ph.includes('if (sunLight) sunLight.intensity = 0;'), 'Foto+Noc: slonce off');
});

test('S605: zaden tor nie wstrzykuje dziennego hdrTexture w nocy (guard loadera HDRI)', () => {
  // w loadStudioHDR jedyna linia ustawiajaca scene.environment = hdrTexture musi miec guard nocy i fastRender
  const loadStart = SCENE.indexOf('function loadStudioHDR');
  const loadEnd = SCENE.indexOf('export function setPhotoreal', loadStart);
  const loader = SCENE.slice(loadStart, loadEnd);
  assert.ok(loadStart > 0 && loadEnd > loadStart, 'wyciety loadStudioHDR');
  const hdrLines = loader.split('\n').filter((l) => /scene\.environment\s*=\s*hdrTexture\b/.test(l));
  assert.equal(hdrLines.length, 1, 'jedna linia loadera HDRI ustawia hdrTexture');
  assert.ok(hdrLines[0].includes('!isNightNow()'), 'guard !isNightNow() w loaderze HDRI');
  assert.ok(hdrLines[0].includes('!fastRender'), 'guard !fastRender w loaderze HDRI');
  // w galezi Foto-noc (updateSunSteps) nie ma hdrTexture
  const photoNight = SCENE.slice(SCENE.indexOf('} else if (photoreal && !iconMode) {'), SCENE.indexOf('} else {\n      const dayF', SCENE.indexOf('} else if (photoreal && !iconMode) {')));
  assert.ok(photoNight.length > 100, 'wycieta galaz Foto nocy');
  assert.ok(!/hdrTexture/.test(photoNight), 'Foto+Noc nie ustawia hdrTexture');
  // brak tymczasowego hooka testowego
  assert.ok(!SCENE.includes('__s605Exp'), 'brak tymczasowego window.__s605Exp');
  // noc nie uzywa dziennej ekspozycji wprost
  assert.ok(!SCENE.includes('night ? PHOTO_EXPOSURE'), 'noc nie uzywa wprost PHOTO_EXPOSURE');
  assert.ok(lines.length <= 5085, 'scene.js <= 5085 linii (jest ' + lines.length + ')');
});
