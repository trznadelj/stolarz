// S697: usuwanie twarzy (płaszczyzny z zamkniętych linii) — Delete/Backspace/Ctrl+X oraz „Usuń twarz” w panelu;
// twarz znika, linie zostają, undo przywraca twarz; usunięta twarz nie odtwarza się przy rebuildFaces (hiddenFaces).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as linesMod from '../../public/js/lines.js';
import * as schema from '../../public/js/project-schema.js';
import { readInteractionSrc } from './interaction-src.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const INTER = readInteractionSrc();
const PROPS = read('public/js/props.js');
const LINES = read('public/js/lines.js');
const ILINES = read('public/js/interaction-lines.js');

function fresh() {
  resetStore(store);
  i18n.setLang('pl');
  store.setSelectedSegment(null);
  store.setSelectedLineIds([]);
  store.setSelectedFaceId(null);
  store.state.lines = [];
  store.state.faces = [];
  store.state.hiddenFaces = [];
}

const RECT = [[0, 0, 0], [1000, 0, 0], [1000, 0, 600], [0, 0, 600]];
const RECT2 = [[2000, 0, 0], [2800, 0, 0], [2800, 0, 400], [2000, 0, 400]];
function addLoop(pts) {
  const list = pts || RECT;
  const ids = [];
  for (let i = 0; i < list.length; i++) {
    const A = list[i], B = list[(i + 1) % list.length];
    const ln = linesMod.addLine({ x: A[0], y: A[1], z: A[2] }, { x: B[0], y: B[1], z: B[2] });
    if (ln) ids.push(ln.id);
  }
  linesMod.rebuildFaces();
  return ids;
}

test('S697 (1): deleteFace — twarz znika, linie zostają, rebuildFaces nie odtwarza, undo przywraca', () => {
  fresh();
  addLoop();
  const faces = linesMod.rebuildFaces();
  assert.equal(faces.length, 1, 'zamknięta pętla z 4 linii → twarz');
  const fid = faces[0].id;
  const lineIds = store.state.lines.map((l) => l.id);
  assert.equal(lineIds.length, 4, '4 linie pętli');
  store.setSelectedFaceId(fid);
  // usuwanie jak Delete/„Usuń twarz”: pushUndo + linesMod.deleteFace + odznaczenie
  store.pushUndo(i18n.t('lines.undoDeleteFace'));
  const n = linesMod.deleteFace(fid);
  store.setSelectedFaceId(null);
  assert.equal(n, 1, 'usunięto 1 twarz');
  assert.equal(store.state.faces.length, 0, 'twarzy nie ma');
  assert.equal(store.selectedFaceId, null, 'zaznaczenie twarzy wyczyszczone');
  assert.deepEqual(store.state.lines.map((l) => l.id), lineIds, 'linie (krawędzie) ZOSTAJĄ nietknięte');
  assert.equal(store.state.lines.length, 4);
  assert.equal(linesMod.rebuildFaces().length, 0, 'rebuildFaces nie odtwarza usuniętej twarzy (pętla w hiddenFaces)');
  assert.equal(store.state.hiddenFaces.length, 1, 'klucz pętli zapamiętany');
  assert.equal(store.state.hiddenFaces[0], linesMod.faceLoopKey(lineIds), 'klucz = posortowane id linii');
  // undo przywraca twarz i czyści ukrycie
  store.undo();
  assert.equal(store.state.lines.length, 4, 'po undo linie nadal 4');
  assert.equal(store.state.faces.length, 1, 'po undo twarz wraca');
  assert.equal(store.state.faces[0].id, fid, 'ta sama twarz (id pętli)');
  assert.deepEqual(store.state.hiddenFaces, [], 'po undo pętla nie jest już ukryta');
  assert.equal(linesMod.rebuildFaces().length, 1, 'po undo rebuildFaces znów widzi twarz');
});

test('S697 (2): usunięcie jednej twarzy nie wywala innych ani linii (2 pętle)', () => {
  fresh();
  addLoop(RECT);
  addLoop(RECT2);
  let faces = linesMod.rebuildFaces();
  assert.equal(faces.length, 2, 'dwie niezależne pętle → 2 twarze');
  const first = faces[0].id, second = faces[1].id;
  assert.equal(linesMod.deleteFace(first), 1);
  faces = linesMod.rebuildFaces();
  assert.equal(faces.length, 1, 'druga twarz zostaje');
  assert.equal(faces[0].id, second, 'to druga twarz');
  assert.equal(store.state.lines.length, 8, 'wszystkie 8 linii zostaje');
  assert.equal(store.state.faces.some((f) => f.id === first), false);
  assert.equal(linesMod.deleteFace('nie-ma-takiej'), 0, 'nieistniejąca twarz → 0');
});

test('S697 (3): zapis/odczyt projektu zachowuje hiddenFaces (usunięta twarz nie wraca po wczytaniu)', () => {
  fresh();
  addLoop();
  const faces = linesMod.rebuildFaces();
  const fid = faces[0].id;
  linesMod.deleteFace(fid);
  assert.ok(schema.KNOWN_FIELDS.includes('hiddenFaces'), 'hiddenFaces na allowliście schematu');
  const saved = store.serializeProject();
  assert.deepEqual(saved.faces, [], 'zapis: brak twarzy');
  assert.equal(saved.hiddenFaces.length, 1, 'zapis: hiddenFaces');
  assert.equal(saved.lines.length, 4, 'zapis: linie zostają');
  const json = JSON.parse(JSON.stringify(saved));
  fresh();
  store.applyProjectData(json);
  assert.equal(store.state.lines.length, 4);
  assert.equal(store.state.faces.length, 0);
  assert.equal(store.state.hiddenFaces.length, 1, 'wczytane hiddenFaces');
  assert.equal(linesMod.rebuildFaces().length, 0, 'po wczytaniu rebuildFaces nie odtwarza usuniętej twarzy');
  // stary projekt bez hiddenFaces → pusta lista (migracja)
  const old = schema.normalizeProject({ version: 2, name: 'Stary', materials: [], elements: [], hardware: [], groups: [] });
  assert.deepEqual(old.hiddenFaces, [], 'stary projekt: hiddenFaces = []');
});

test('S697 (4): klawisze i UI — Delete/Backspace/Ctrl+X usuwa twarz (nie tylko odznacza), przycisk w panelu, i18n', () => {
  // źródła: interakcja woła deleteSelectedFace (wcześniej tylko setSelectedFaceId(null))
  assert.ok(ILINES.includes('export function deleteSelectedFace()'), 'funkcja deleteSelectedFace');
  assert.ok(ILINES.includes('store.pushUndo(i18nText(\'lines.undoDeleteFace\'))') || ILINES.includes("store.pushUndo(i18nText('lines.undoDeleteFace'))"), 'undo przed usunięciem');
  assert.ok(ILINES.includes('linesMod.deleteFace(id)'), 'woła linesMod.deleteFace');
  assert.ok(LINES.includes('export function deleteFace(id)'), 'lines.deleteFace');
  assert.ok(!ILINES.includes("if (store.selectedFaceId && e.key === 'Delete') { e.preventDefault(); store.setSelectedFaceId(null);"), 'stare „tylko odznacz” usunięte');
  assert.ok(ILINES.includes("(e.key === 'Delete' || e.key === 'Backspace')") && ILINES.includes('deleteSelectedFace();'), 'Delete/Backspace usuwa twarz');
  assert.ok(ILINES.includes("String(e.key || '').toLowerCase() === 'x'") && ILINES.includes('if (fid) deleteSelectedFace();'), 'Ctrl+X usuwa twarz');
  assert.ok(ILINES.includes('if (nL) deleteSelectedLines();'), 'usuwanie linii nadal działa (Delete/Ctrl+X)');
  assert.ok(PROPS.includes("deleteSelectedFace } from './interaction.js'") || INTER.includes('deleteSelectedFace'), 'props eksportuje z interaction');
  assert.ok(PROPS.includes('id="btn-face-delete"') && PROPS.includes("t('lines.deleteFaceBtn')"), 'przycisk „Usuń twarz” w panelu właściwości twarzy');
  assert.ok(PROPS.includes("dbtn.onclick = () => { deleteSelectedFace(); }"), 'klik przycisku usuwa twarz');
  assert.ok(PROPS.includes("if (selFace) {") && PROPS.includes('btn-face-extrude'), 'karta twarzy nadal ma Wyciągnij');
  // i18n PL/EN
  const par = i18n.checkI18nParity();
  assert.equal(par.ok, true, 'parytet i18n: ' + JSON.stringify([par.missingInPl, par.missingInEn]));
  i18n.setLang('pl');
  assert.equal(i18n.t('lines.deleteFaceBtn'), 'Usuń twarz (linie zostają)');
  assert.equal(i18n.t('lines.undoDeleteFace'), 'Usuń twarz');
  i18n.setLang('en');
  assert.equal(i18n.t('lines.deleteFaceBtn'), 'Delete face (edges stay)');
  assert.equal(i18n.t('lines.undoDeleteFace'), 'Delete face');
  i18n.setLang('pl');
});
