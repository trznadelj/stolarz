// S553: reset prezentacji HDRI (?share=) przy Nowym/Otworz/Import projekcie — nie zostaje srodowisko HDRI ani tryb photo/noc.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const APP = read('public/app.js');
const API = read('public/js/api.js');
const SCENE = read('public/js/scene.js');
const SHARE = read('public/js/share-view.js');

function fnBody(src, marker) { const i = src.indexOf(marker); assert.ok(i >= 0, 'brak ' + marker); return src.slice(i, i + 1800); }

test('S553: api.newProject / openProjects(open) / importProject resetuja prezentacje HDRI', () => {
  assert.match(API, /function resetSharePresentation\(\) \{ try \{ if \(store\.hooks && typeof store\.hooks\.resetSharePresentation === 'function'\) store\.hooks\.resetSharePresentation\(\); \} catch/);
  const occurrences = (API.match(/resetSharePresentation\(\);/g) || []).length;
  assert.equal(occurrences, 4, 'hook w helperze + 3 wywolania: Nowy projekt, otwarcie z listy, import pliku');
  const newProj = fnBody(API, 'export function newProject()');
  assert.match(newProj, /applyProjectData\(store\.emptyState\(\)\);[\s\S]{0,200}resetSharePresentation\(\);/, 'newProject resetuje przed afterStateChange');
  const imp = fnBody(API, 'export function importProject(');
  assert.match(imp, /store\.applyProjectData\(data\); store\.setSelectedId\(null\);[\s\S]{0,200}resetSharePresentation\(\);/, 'importProject resetuje');
  const open = fnBody(API, 'export async function openProjects()');
  assert.match(open, /store\.applyProjectData\(r\.data\);[\s\S]{0,300}resetSharePresentation\(\);/, 'openProjects (Otworz z listy) resetuje');
});

test('S553: app.js resetSharePresentation — czysci HDRI, tryb foto/noc, body.share-mode, HUD, flagi i ?share=; tryb renderu wraca do Auto (S261)', () => {
  const body = fnBody(APP, 'function resetSharePresentation()');
  assert.match(body, /scene\.hasShareEnvironment && scene\.hasShareEnvironment\(\)/, 'wykrywa aktywne srodowisko HDRI');
  assert.match(body, /scene\.resetShareEnvironment\(\)/);
  assert.match(body, /classList\.remove\('share-mode'\)/);
  assert.match(body, /getElementById\('share-hud'\)/);
  assert.match(body, /getElementById\('overlay-share-photos'\)/);
  assert.match(body, /delete w\.__shareEnv; delete w\.__shareNight; delete w\.__share/);
  assert.match(body, /u\.searchParams\.delete\('share'\)/, 'zdejmuje ?share= z URL');
  assert.match(body, /chooseRenderMode\('auto'\)/, 'domyslny tryb renderu = Auto (S261)');
  assert.match(APP, /store\.hooks\.resetSharePresentation = resetSharePresentation;/);
  assert.ok(APP.split('\n').length < 5400, 'app.js < 5400');
});

test('S553: scene.js resetShareEnvironment — zwalnia teksture HDRI, noc i bounce; ?share= na starcie nadal dziala', () => {
  const body = fnBody(SCENE, 'export function resetShareEnvironment()');
  assert.match(body, /shareEnvTexture\.dispose\(\)/);
  assert.match(body, /shareEnvTexture = null;\s*shareEnvNight = false;/);
  assert.match(body, /disposeShareBounce\(\)/);
  assert.match(body, /scene\.environment = (hdrTexture \|\| envTexture \|\| null|envTexture \|\| null)/);
  assert.match(SCENE, /export function hasShareEnvironment\(\) \{ return !!shareEnvTexture; \}/);
  assert.ok(SCENE.split('\n').length < 5100, 'scene.js < 5100');
  // ?share= na starcie: share-view ustawia HDRI (setEnvironmentTexture) i NIE wola resetu; reset wisi tylko na akcjach uzytkownika w api.js
  assert.ok(SHARE.includes('scene.setEnvironmentTexture(tex'), 'share-view ustawia HDRI');
  assert.ok(!SHARE.includes('resetShareEnvironment') && !SHARE.includes('resetSharePresentation'), 'share-view nie resetuje przy starcie');
  const appCalls = (APP.match(/resetSharePresentation\(/g) || []).length;
  assert.equal(appCalls, 1, 'app.js: tylko definicja funkcji (wywolania sa w api.js; brak automatycznego resetu na starcie)');
  assert.equal((APP.match(/resetSharePresentation/g) || []).length, 3, 'app.js: definicja + klucz i wartosc w przypieciu hooka (brak innych wywolan)');
});
