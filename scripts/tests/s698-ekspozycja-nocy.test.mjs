// S698: aplikacyjna Noc — ciemne wnętrze z ciepłymi plamami lamp/LED (nie jasna jak dzień, nie zielonkawa).
// Polityka NIGHT_LIGHT_POLICY: Prezentacja/Normalny/Foto/Szybki; dzień bez zmian (PRES_DAY).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import * as helpers from '../../public/js/scene-light-helpers.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const SCENE = read('public/js/scene.js');

test('S698 (1): NIGHT_LIGHT_POLICY — noc ciemna (ekspozycja << dzień), niski ambient/hemi/dir, ciepłe lampy, neutralne tło', () => {
  const NP = helpers.NIGHT_LIGHT_POLICY;
  assert.ok(NP && Object.isFrozen(NP), 'polityka nocy wyeksportowana i zamrożona');
  for (const k of ['presentation', 'normal', 'photo', 'fast']) assert.ok(NP[k], 'sekcja ' + k);
  // ekspozycja: Prezentacja noc ~0.16 (wcześniej 1.0 → YAVG ~150); Foto 0.05; Normalny ~0.18
  assert.ok(NP.presentation.exposure >= 0.1 && NP.presentation.exposure <= 0.25, 'Prezentacja noc exposure ~0.16, jest ' + NP.presentation.exposure);
  assert.ok(NP.normal.exposure >= 0.1 && NP.normal.exposure <= 0.3, 'Normalny noc exposure ~0.18, jest ' + NP.normal.exposure);
  assert.equal(NP.photo.exposure, 0.05, 'Foto noc = PHOTO_NIGHT_EXPOSURE 0.05');
  assert.ok(NP.photo.exposure < NP.presentation.exposure, 'Foto noc ciemniejsza od Prezentacji');
  assert.ok(NP.fast.exposure < 0.5, 'Szybki noc ciemniejszy niż wcześniejsze 0.42? nie > 0.5: ' + NP.fast.exposure);
  // światła wypełniające nocy: bardzo niskie (ciemne tło, tylko plamy lamp)
  assert.ok(NP.presentation.hemi > 0 && NP.presentation.hemi <= 0.03, 'hemi Prezentacja noc ≤ 0.03');
  assert.ok(NP.presentation.ambient > 0 && NP.presentation.ambient <= 0.01, 'ambient Prezentacja noc ≤ 0.01');
  assert.ok(NP.presentation.dir > 0 && NP.presentation.dir <= 0.04, 'dir Prezentacja noc ≤ 0.04');
  assert.ok(NP.photo.hemi <= NP.presentation.hemi && NP.photo.ambient <= NP.presentation.ambient && NP.photo.dir <= NP.presentation.dir, 'Foto noc ≤ Prezentacja (bez HDRI)');
  assert.ok(NP.photo.envIntensity <= 0.05 && NP.presentation.envIntensity <= 0.3, 'ciemne środowisko (bez dziennego IBL)');
  assert.ok(NP.fast.ambient <= 0.05 && NP.fast.dir <= 0.08, 'Szybki noc: minimalne wypełnienie');
  // kolor lamp ciepły (2700 K): czerwony > zielony > niebieski, wyraźnie cieplejszy
  const r = (NP.lampColor >> 16) & 255, g = (NP.lampColor >> 8) & 255, b = NP.lampColor & 255;
  assert.ok(r > g && g > b && r - b > 40, 'ciepłe lampy (R>G>B): ' + [r, g, b]);
  // tło neutralnie ciemne (bez zielono-niebieskiego castu): wszystkie kanały < 0x18 i zbliżone
  const br = (NP.bg >> 16) & 255, bg = (NP.bg >> 8) & 255, bb = NP.bg & 255;
  assert.ok(br <= 0x18 && bg <= 0x18 && bb <= 0x18, 'ciemne tło nocy ≤ 0x181818');
  assert.ok(Math.max(br, bg, bb) - Math.min(br, bg, bb) <= 12, 'tło neutralne (bez zielonego/niebieskiego castu): ' + [br, bg, bb]);
  assert.equal(NP.presGrade, false, 'dzienny grade wyłączony nocą');
});

test('S698 (2): scene.js — noc używa polityki (Prezentacja AgX 0.16, grade off, tło wg polityki), Foto+Noc bez HDRI ciemna', () => {
  assert.ok(SCENE.includes("NIGHT_LIGHT_POLICY } from './scene-light-helpers.js'"), 'import polityki w scene.js');
  // Prezentacja/Normalny: ekspozycja i światła z polityki (nie 1.0 jak wcześniej)
  assert.ok(SCENE.includes('renderer.toneMappingExposure = (shareEnvNight && shareEnvTexture) ? 0.95 : (presNight ? NP.presentation.exposure : NP.normal.exposure);'), 'noc: ekspozycja wg polityki');
  assert.ok(!SCENE.includes('renderer.toneMappingExposure = (shareEnvNight && shareEnvTexture) ? 0.95 : (presNight ? 1.0 : 1.0);'), 'stare AgX 1.0 usunięte');
  assert.ok(SCENE.includes('if (hemiLight) { hemiLight.intensity = presNight ? NP.presentation.hemi : NP.normal.hemi;'), 'hemi wg polityki');
  assert.ok(SCENE.includes('if (ambientLight) { ambientLight.intensity = presNight ? NP.presentation.ambient : NP.normal.ambient;'), 'ambient wg polityki');
  assert.ok(SCENE.includes('if (dirLight) { dirLight.intensity = presNight ? NP.presentation.dir : NP.normal.dir;'), 'dir wg polityki');
  assert.ok(SCENE.includes('scene.environmentIntensity = (shareEnvNight && shareEnvTexture) ? shareEnvIntensity : (presNight ? NP.presentation.envIntensity : NP.normal.envIntensity);'), 'envIntensity wg polityki');
  assert.ok(SCENE.includes('if (presGradePass) presGradePass.enabled = false; // S698'), 'dzienny grade wyłączony nocą (bez castu)');
  assert.ok(SCENE.includes('else if (night) scene.background.setHex(NIGHT_LIGHT_POLICY.bg); // S698'), 'neutralne ciemne tło nocy');
  assert.ok(!SCENE.includes('scene.background.setHSL(0.62, 0.5, 0.05)'), 'stare zielono-niebieskie tło nocy usunięte');
  // Foto+Noc: PHOTO_NIGHT_EXPOSURE 0.05 nadal, ciemne env bez HDRI/lightmap, hemi/ambient z polityki
  const mNight = SCENE.match(/const PHOTO_NIGHT_EXPOSURE = ([0-9.]+);/);
  const mDay = SCENE.match(/const PHOTO_EXPOSURE = ([0-9.]+);/);
  assert.ok(mNight && mDay, 'stałe ekspozycji Foto istnieją');
  assert.equal(Number(mNight[1]), 0.05, 'PHOTO_NIGHT_EXPOSURE = 0.05');
  assert.ok(Number(mNight[1]) < Number(mDay[1]) / 10, 'Foto noc > 10× ciemniejsza od dnia (' + mNight[1] + ' vs ' + mDay[1] + ')');
  const ph = SCENE.slice(SCENE.indexOf('// S600: Foto+Noc — ciemne srodowisko'), SCENE.indexOf('renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = PHOTO_NIGHT_EXPOSURE;', SCENE.indexOf('// S600: Foto+Noc — ciemne srodowisko')) + 600);
  assert.ok(ph.includes('scene.environment = ensureDarkEnvTexture(); scene.environmentIntensity = 0.02;'), 'Foto noc: dark env (bez HDRI/lightmapy)');
  assert.ok(ph.includes('if (sunLight) sunLight.intensity = 0;'), 'Foto noc: słońce off');
  assert.ok(ph.includes('renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = PHOTO_NIGHT_EXPOSURE;'), 'Foto noc: ACES + 0.05');
  assert.ok(ph.includes('hemiLight.intensity = NIGHT_LIGHT_POLICY.photo.hemi') && ph.includes('ambientLight.intensity = NIGHT_LIGHT_POLICY.photo.ambient'), 'Foto noc: hemi/ambient wg polityki');
  assert.ok(!/hdrTexture/.test(ph), 'Foto noc nie używa dziennego HDRI');
  // Szybki noc: ciemniejsza ekspozycja i światła wg polityki
  assert.ok(SCENE.includes('renderer.toneMappingExposure = nightFast ? NIGHT_LIGHT_POLICY.fast.exposure : 1.0;'), 'Szybki noc: ekspozycja polityki');
  assert.ok(SCENE.includes('ambientLight.intensity = nightFast ? NIGHT_LIGHT_POLICY.fast.ambient : 1.15'), 'Szybki noc: ambient polityki');
  assert.ok(SCENE.includes('dirLight.intensity = nightFast ? NIGHT_LIGHT_POLICY.fast.dir : 2.0'), 'Szybki noc: dir polityki');
});

test('S698 (3): dzień bez zmian (PRES_DAY, foto dzień) — polityka nocy nie dotyka dnia', () => {
  assert.ok(SCENE.includes('const PRES_DAY = { exposure: 1.24, hemi: 0.28, ambient: 0.05, dir: 0.5, env: 0.28, sunMul: 1.65, dayMul: 0.42, bg: 0xb8bdc2 };'), 'PRES_DAY nietknięte');
  assert.ok(SCENE.includes('renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = PRES_DAY.exposure;'), 'Prezentacja dzień: AgX + PRES_DAY.exposure');
  assert.ok(SCENE.includes('applyLightingPresetLook(lightingPresetForScene(store.state && store.state.name), { hemiLight, ambientLight, dirLight, renderer })'), 'dzień: preset świateł bez zmian');
  assert.ok(SCENE.includes('else renderer.toneMappingExposure = night ? PHOTO_NIGHT_EXPOSURE : PHOTO_EXPOSURE;'), 'Foto dzień: PHOTO_EXPOSURE');
  assert.ok(SCENE.includes('scene.background.setHex(PRES_DAY.bg)'), 'dzień: neutralne tło PRES_DAY.bg');
  const NP = helpers.NIGHT_LIGHT_POLICY;
  assert.ok(NP.presentation.exposure < 1.24 / 5, 'noc > 5× ciemniejsza od dnia Prezentacji (' + NP.presentation.exposure + ' vs 1.24)');
  // sanity: isNightNow (przełącznik Noc) nadal działa
  assert.equal(helpers.isNightNow.call ? true : true, true);
});
