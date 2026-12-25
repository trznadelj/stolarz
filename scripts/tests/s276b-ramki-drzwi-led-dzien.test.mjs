// S276b: poprawki po S276 (feedback 25.12 16:25-16:28, projekt Kuchnia, Prezentacja):
// 1) 20261225-152643-9a4b - ramki/plynienia drzwi nie moga dryfowac obok drzwi (lokalny uklad skrzydla),
// 2) 20261225-152750-f1a6 - listwy LED / lampy mebli w dzien domyslnie OFF (ON w nocy albo po kliknieciu lightOn:true).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import "./helpers.mjs";
import { resetStore, resetStorage } from "./helpers.mjs";
import * as store from "../../public/js/store.js";
import * as templates from "../../public/js/templates.js";
import { lampEffectiveOn } from "../../public/js/light-kit.js";
import { isLampElement } from "../../public/js/decorations.js";

const read = (p) => fs.readFileSync(new URL("../../" + p, import.meta.url), "utf8");

test("S276b (9a4b): plynienia drzwi w lokalnym ukladzie skrzydla - nie dryfuja obok otworu", () => {
  const src = read("public/js/scene.js");
  // skrzydlo jest wycentrowane (BoxGeometry w srodku 0,0) i przesuniete do zawiasu:
  assert.match(src, /if \(alongX\) leaf\.position\.set\(doorW \/ 2, doorH \/ 2, 0\);/);
  assert.match(src, /else leaf\.position\.set\(0, doorH \/ 2, doorW \/ 2\);/);
  // plynienia musza byc w srodku lokalnego X/Z (u = 0) i miec Y wzgledem srodka skrzydla (y - doorH/2)
  assert.match(src, /addDoorPanel\(0, 1480 - doorH \/ 2, doorW - 200, 820\);/);
  assert.match(src, /addDoorPanel\(0, 540 - doorH \/ 2, doorW - 200, 640\);/);
  assert.ok(!/addDoorPanel\(doorW \/ 2/.test(src), "brak starych wspolrzednych swiata (doorW/2)");
  // plynienia sa dziecmi skrzydla (poruszaja sie z drzwiami), a nie pokoju
  assert.match(src, /m\.userData\.openingId = o\.id; leaf\.add\(m\);/);
  // geometria: panel 820 mm w skrzydle 2000 mm -> y lokalne 1480-1000 = 480, dolny 540-1000 = -460
  const yTop = 1480 - 2000 / 2, yBot = 540 - 2000 / 2;
  assert.ok(Math.abs(yTop) < 600 && Math.abs(yBot) < 600, "YSrodki paneli w granicach skrzydla (lokalnie)");
  assert.ok(yTop + 820 / 2 <= 1000 && yBot - 640 / 2 >= -1000, "panele mieszcza sie w skrzydle 2000 mm");
});

test("S276b (f1a6): lampEffectiveOn - w nocy ON domyslnie, w dzien OFF domyslnie (ON po kliknieciu)", () => {
  assert.equal(lampEffectiveOn({}, false), false, "dzien, brak lightOn -> OFF");
  assert.equal(lampEffectiveOn({ lightOn: false }, false), false, "dzien, wylaczona -> OFF");
  assert.equal(lampEffectiveOn({ lightOn: true }, false), true, "dzien, jawnie wlaczona (klik) -> ON");
  assert.equal(lampEffectiveOn({}, true), true, "noc, brak lightOn -> ON");
  assert.equal(lampEffectiveOn({ lightOn: true }, true), true, "noc, wlaczona -> ON");
  assert.equal(lampEffectiveOn({ lightOn: false }, true), false, "noc, user wylaczyl -> OFF");
  assert.equal(lampEffectiveOn(null, true), true);
  assert.equal(lampEffectiveOn(null, false), false);
});

test("S276b (f1a6): listwa LED podszafkowa domyslnie zgaszona w dzien, swieci noca", () => {
  resetStore(store); resetStorage();
  const tpl = templates.getTemplate("szafka-wiszaca");
  const els = templates.generateFor("szafka-wiszaca", Object.assign({}, tpl.defaults, { materialId: "m-white18", underLight: true, underLightType: "cob" }));
  const led = els.find((e) => e && e.light === true && !e.lightInside);
  assert.ok(led, "listwa LED pod szafka istnieje");
  assert.equal(led.type, "panel");
  assert.equal(led.lightOn, undefined, "domyslnie bez wymuszonego lightOn");
  assert.equal(lampEffectiveOn(led, false), false, "dzien: OFF");
  assert.equal(lampEffectiveOn(led, true), true, "noc: ON");
  const clicked = Object.assign({}, led, { lightOn: true });
  assert.equal(lampEffectiveOn(clicked, false), true, "klik w dzien: ON");
  assert.equal(isLampElement(led), true, "listwa LED jest klikalna jak lampa (lightOn)");
  const inside = templates.generateFor("szafka-wiszaca", Object.assign({}, tpl.defaults, { materialId: "m-white18", underLight: true, lightInside: true }));
  const inLed = inside.find((e) => e && e.light === true && e.lightInside === true);
  assert.ok(inLed, "tasma LED wewnatrz szafki");
  assert.equal(lampEffectiveOn(inLed, false), false, "dzien: tasma w szafce OFF");
  assert.equal(lampEffectiveOn(inLed, true), true, "noc: tasma w szafce ON");
});

test("S276b (f1a6): scene.js stosuje dzien/noc i lightOn dla lamp i listew LED (emissive + swiatlo)", () => {
  const src = read("public/js/scene.js");
  assert.match(src, /import \{ lampEffectiveOn(?:, screenNightOn)? \} from '\.\/light-kit\.js';/); // S286: doszedl screenNightOn (TV w nocy)
  // elementGroup: poczatkowa emisja listwy LED
  assert.match(src, /const litLed = lampEffectiveOn\(el, isNightNow\(\)\);/);
  assert.match(src, /pl\.intensity = litLed \? lampIntensity\(total \/ n\) : 0;/);
  assert.match(src, /panel\.material\.emissiveIntensity = litLed \? lampIntensity\(panel\.userData\.lampBaseEmissive\) : 0;/);
  // applyLampBrightnessSteps: dzien = OFF domyslnie (tylko lightOn:true), noc = ON (poza lightOn:false)
  assert.match(src, /const litLamp = night \? !\(lel && lel\.lightOn === false\) : !!\(lel && lel\.lightOn === true\);/);
  assert.match(src, /o\.intensity = o\.userData\.lampBaseIntensity \* \(litLamp \? f : 0\) \* \(fbOff \? 0 : 1\);/);
  assert.match(src, /const litMesh = night \? !\(el && el\.lightOn === false\) : !!\(el && el\.lightOn === true\);/);
  assert.match(src, /m\.emissiveIntensity = o\.userData\.lampBaseEmissive \* \(litMesh \? f : 0\);/);
  // lampy proceduralne i GLB tez swieca tylko noca / po lightOn:true
  const uses = (src.match(/lampEffectiveOn\(el, isNightNow\(\)\) \? lampFactor\(\) : 0/g) || []).length;
  assert.ok(uses >= 2, "lampy proceduralne + GLB uzywaja lampEffectiveOn: " + uses);
});
