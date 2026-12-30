// S536: Krytyk runda 2 (28.12.2026):
// (1) Czerwone fronty/krawędzie w przykładach: rawMat (brak okleiny) i collisionMaterial (kolizje/outOfRoom).
//     Przykłady (activeDemoSlug) włączają cleanRender → bez czerwonych oznaczeń (użytkownik otwiera przykład i widzi czysty model).
// (2) Biała rama z szarą szybą w środku pokoju: okno/drzwi na ścianie ukrywanej od strony kamery zostawały widoczne,
//     bo ściana znikała (backface) tuż za jej płaszczyzną, a próg ukrywania miał +40 mm. Teraz grupy otworów (isOpeningGroup)
//     znikają od razu po przekroczeniu płaszczyzny ściany.
// (3) TV od tyłu w salon-4/hotelowa-1: to też widok zza ukrytej ściany (TV przy ścianie) — ten sam efekt cutaway.
// (4) Parter: włączone światło sufitowe w stylu (wieczorem czarno); ref-08: jaśniejsza ściana grafitowa (był czarny na czarnym).
// (5) Poddasze — szafa pod skos: szafa przesuwna generuje się poprawnie i mieści się w pokoju.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import * as THREE from 'three';
import * as store from '../../public/js/store.js';
import * as templates from '../../public/js/templates.js';
import { ROOM_FURNISH, ROOM_PRESETS, SAMPLE_STYLE } from '../../public/js/rooms-data.js';
import { readFileSync } from 'node:fs';

const APP = readFileSync(new URL('../../public/app.js', import.meta.url), 'utf8');
const SCENE = readFileSync(new URL('../../public/js/scene.js', import.meta.url), 'utf8');
const REF = readFileSync(new URL('../../public/js/demo-kuchnie-ref.js', import.meta.url), 'utf8');

test('S536 (1): przykłady (activeDemoSlug) włączają cleanRender — brak czerwonych szwów/frontów', () => {
  assert.ok(APP.includes('window.__stolarzCleanRender = !!v;'), 'setter activeDemoSlug ustawia cleanRender');
  assert.ok(APP.includes("!window.__stolarzRoomIconMode"), 'nie psuje trybu miniatury (?room-icon)');
  assert.ok(SCENE.includes('!window.__stolarzCleanRender'), 'scena nadal respektuje cleanRender (materiał/okleina)');
});

test('S536 (2): okna i drzwi (isOpeningGroup) chowają się z ukrywaną ścianą już od jej płaszczyzny', () => {
  assert.ok(SCENE.includes('wg.userData.isOpeningGroup = true'), 'grupa okna oznaczona');
  assert.ok(SCENE.includes('pivot.userData.isOpeningGroup = true'), 'skrzydło drzwi oznaczone');
  assert.ok(SCENE.includes('if (m.userData.isOpeningGroup)'), 'reguła w updateRoomVisibility');
  assert.ok(SCENE.includes('cam.x > hw) || (q.x === -1 && cam.x < -hw) || (q.z === 1 && cam.z > hd) || (q.z === -1 && cam.z < -hd)'), 'bez progu +40 (backface cutaway)');
});

test('S536 (4): parter ma oświetlenie sufitowe, ref-08 ma jaśniejsze ściany', () => {
  const st = SAMPLE_STYLE['Parter'];
  assert.ok(st && st.ceilingLight && st.ceilingLight.enabled, 'Parter: ceilingLight.enabled');
  assert.ok(st.ceilingLight.brightness >= 80, 'Parter: jasność ≥ 80');
  const m = REF.match(/kind: 'kuchnia-ref-08'[\s\S]{0,700}?style: \{([^}]*)\}/);
  assert.ok(m, 'ref-08 style');
  assert.ok(/wall: '#8D877E'/.test(m[1]) || /wall: '#8d877e'/.test(m[1]), 'ref-08: ściana jaśniejsza niż #232323');
  assert.ok(/brightness: 95/.test(m[1]), 'ref-08: mocniejsze światło');
});

test('S536 (5): Poddasze — szafa pod skos jest w danych, generuje się i mieści w pokoju', () => {
  const f = ROOM_FURNISH['Poddasze — szafa pod skos'].find((x) => x.kind === 'szafa-przesuwna');
  assert.ok(f, 'szafa-przesuwna w danych poddasza');
  const room = ROOM_PRESETS.find((r) => r.name === 'Poddasze — szafa pod skos');
  store.setState(store.emptyState());
  const tp = templates.getTemplate(f.kind);
  const els = templates.generateFor(f.kind, Object.assign({}, tp.defaults, f.overrides || {}, { materialId: f.material }));
  assert.ok(els.length >= 20, 'elementy szafy: ' + els.length);
  const doors = els.filter((e) => e.type === 'door');
  assert.ok(doors.length >= 4, '4 skrzydła przesuwne: ' + doors.length);
  // obrys szafy w pokoju (x ±w/2, z ±d/2)
  assert.ok(Math.abs(f.x) + (f.overrides.width / 2) <= room.w / 2 + 1, 'szerokość w pokoju');
  assert.ok(f.z - f.overrides.depth / 2 >= -room.d / 2, 'tył w pokoju: ' + (f.z - f.overrides.depth / 2));
  assert.ok(f.z + f.overrides.depth / 2 <= room.d / 2, 'przód w pokoju');
  assert.ok((f.overrides.height || 0) <= room.h, 'wysokość w pokoju');
  assert.ok(f.overrides.slopedTop && f.overrides.slopedTop.high <= room.h, 'skos do sufitu');
});
