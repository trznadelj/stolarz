// S433: wydajny syncLines (bez JSON.stringify, bez przebudowy geometrii przy hover/zaznaczeniu)
// oraz zachowany znak grubości w extrudeFace (ujemna = w dół / przeciwnie do normalnej).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import './helpers.mjs';
import { resetStore } from './helpers.mjs';
import * as store from '../../public/js/store.js';
import * as i18n from '../../public/js/i18n.js';
import * as linesMod from '../../public/js/lines.js';
import * as linesScene from '../../public/js/lines-scene.js';

const SRC = fs.readFileSync(new URL('../../public/js/lines-scene.js', import.meta.url), 'utf8');

function fresh() {
  resetStore(store);
  i18n.setLang('pl');
  store.setSelectedSegment(null);
  store.setSelectedLineIds([]);
  store.setSelectedFaceId(null);
  store.setSelectedGuideIds([]);
  store.state.lines = [];
  store.state.faces = [];
  store.state.guides = [];
  linesScene.resetLinesScene();
}

function addRect(pts) {
  const ids = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const ln = linesMod.addLine({ x: a[0], y: a[1], z: a[2] }, { x: b[0], y: b[1], z: b[2] });
    if (ln) ids.push(ln.id);
  }
  linesMod.rebuildFaces();
  return ids;
}

test('S433: syncLines nie przebudowuje geometrii przy hover/zaznaczeniu (aktualizuje materiały w miejscu)', () => {
  fresh();
  const ids = addRect([[0, 0, 0], [1000, 0, 0], [1000, 0, 600], [0, 0, 600]]);
  const sc = new THREE.Scene();
  linesScene.syncLines(sc);
  const line0 = linesScene.linePickObjects()[0];
  const face0 = linesScene.facePickObjects()[0];
  assert.ok(line0 && face0, 'geometria zbudowana');
  assert.ok(!SRC.includes('JSON.stringify('), 'syncLines bez JSON.stringify całego stanu');
  assert.ok(SRC.includes('geometrySignature') && SRC.includes('guidesSignature'), 'tanie sygnatury geometrii i etykiet');

  // zaznaczenie krawędzi — te same obiekty (bez przebudowy), tylko kolor
  store.setSelectedLineIds([ids[0]]);
  linesScene.refreshLinesScene();
  assert.equal(linesScene.linePickObjects()[0], line0, 'zaznaczenie linii: ten sam walec');
  assert.equal(linesScene.facePickObjects()[0], face0, 'zaznaczenie linii: ta sama siatka twarzy');
  assert.equal(line0.material.color.getHex(), 0xff8a1f, 'kolor zaznaczonej linii');
  assert.equal(linesScene.lineLabelSprites().length, 1, 'etykieta długości zaznaczonej linii');

  // hover twarzy — ta sama siatka, inna przezroczystość
  const op0 = face0.material.opacity;
  linesScene.setHoverFace(store.state.faces[0].id);
  assert.equal(linesScene.facePickObjects()[0], face0, 'hover twarzy: ta sama siatka');
  assert.ok(face0.material.opacity > op0, 'hover podnosi przezroczystość');

  // zaznaczenie twarzy — nadal ta sama siatka
  store.setSelectedLineIds([]);
  store.setSelectedFaceId(store.state.faces[0].id);
  linesScene.refreshLinesScene();
  assert.equal(linesScene.facePickObjects()[0], face0, 'zaznaczenie twarzy: ta sama siatka');
  assert.equal(face0.material.opacity, 0.55, 'zaznaczona twarz: pełniejsza przezroczystość');
  assert.equal(linesScene.lineLabelSprites().length, 0, 'brak etykiet po odznaczeniu linii');

  // zmiana geometrii (nowa linia) — przebudowa
  linesMod.addLine({ x: 0, y: 0, z: 0 }, { x: 0, y: 500, z: 0 });
  linesScene.refreshLinesScene();
  assert.equal(linesScene.linePickObjects().length, 5, 'nowa linia w scenie');
  assert.notEqual(linesScene.linePickObjects()[0], line0, 'zmiana geometrii przebudowuje walce');
});

test('S433: extrudeFace zachowuje znak grubości (dodatnia w górę, ujemna w dół) niezależnie od kolejności punktów', () => {
  fresh();
  const up = [{ x: 0, y: 0, z: 0 }, { x: 1000, y: 0, z: 0 }, { x: 1000, y: 0, z: 600 }, { x: 0, y: 0, z: 600 }];
  const down = up.slice().reverse(); // normalna w dół
  for (const [name, pts] of [['normalna w górę', up], ['normalna w dół', down]]) {
    const f = { id: 'fc-' + name, pts };
    const a = linesMod.extrudeFace(f, 18);
    const b = linesMod.extrudeFace(f, -18);
    assert.ok(a && b, name + ': płyty utworzone');
    assert.equal(a.thickness, 18, name + ': grubość fizyczna dodatnia');
    assert.equal(b.thickness, 18, name + ': grubość fizyczna dodatnia (ujemna)');
    assert.equal(a.extrudeSign, 1, name + ': znak +');
    assert.equal(b.extrudeSign, -1, name + ': znak −');
    assert.ok(Math.abs(a.transform.y - 9) < 0.05, name + ': +18 idzie w górę (środek y=9): ' + a.transform.y);
    assert.ok(Math.abs(b.transform.y + 9) < 0.05, name + ': −18 idzie w dół (środek y=−9): ' + b.transform.y);
  }
  // twarz pionowa: znak decyduje o stronie względem normalnej
  const wall = [{ x: 0, y: 0, z: 0 }, { x: 0, y: 1000, z: 0 }, { x: 0, y: 1000, z: 600 }, { x: 0, y: 0, z: 600 }];
  const wPos = linesMod.extrudeFace({ id: 'fc-wall', pts: wall }, 18);
  const wNeg = linesMod.extrudeFace({ id: 'fc-wall', pts: wall }, -18);
  assert.ok(wPos && wNeg, 'ściana: płyty utworzone');
  assert.ok(Math.abs(Math.abs(wPos.transform.x) - 9) < 0.05 && Math.abs(Math.abs(wNeg.transform.x) - 9) < 0.05, 'ściana: środek ±9 od płaszczyzny');
  assert.ok(wPos.transform.x * wNeg.transform.x < 0, 'ściana: dodatnia i ujemna po przeciwnych stronach');
  assert.equal(wNeg.extrudeSign, -1, 'ściana: znak −');
});
