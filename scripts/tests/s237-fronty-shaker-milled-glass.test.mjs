// S237: fronty — ramiak shaker (rama 57 mm + płyta wpuszczona 6 mm), MDF frezowany (rect/diamond/arch),
// wykończenie lakier mat / połysk (roughness + clearcoat), szklany front szafki wiszącej (wall-glass) + LED w środku.
import test from "node:test";
import { kitchenSource } from './kitchen-src.mjs';
import assert from "node:assert/strict";
import fs from "node:fs";
import "./helpers.mjs";
import { resetStore, resetStorage } from "./helpers.mjs";
import * as THREE from "three";
import * as store from "../../public/js/store.js";
import * as templates from "../../public/js/templates.js";
import * as kitchen from "../../public/js/kitchen.js";
import * as bom from "../../public/js/bom.js";
import * as drilling from "../../public/js/drilling.js";
import * as i18n from "../../public/js/i18n.js";
import * as materials from "../../public/js/materials.js";
import * as frontStyle from "../../public/js/front-style.js";
import { styledFrontGroup } from "../../public/js/front-geometry.js";

const read = (p) => fs.readFileSync(new URL("../../" + p, import.meta.url), "utf8");
const baseRun = (items, extra) => Object.assign({ wall: "back", wallLength: 3460, offset: 0, upperOffset: 1670, ceilingHeight: 2500, material: "m-sonoma18", bodyMaterial: "m-sonoma18", topMaterial: "m-sonoma18", items: items || [] }, extra || {});
const meshCount = (obj) => { let n = 0; obj.traverse((o) => { if (o.isMesh) n++; }); return n; };
const bboxOf = (obj) => new THREE.Box3().setFromObject(obj);

test("S237a: model frontu — style/profil/wykończenie, rama shaker 55-60 mm, płyta wpuszczona 6 mm, PBR mat/połysk", () => {
  resetStore(store); resetStorage(); i18n.setLang("pl");
  assert.deepEqual(frontStyle.FRONT_STYLES, ["flat", "shaker", "milled", "ramiak"]); // S620: + ramiak
  assert.deepEqual(frontStyle.FRONT_PROFILES, ["rect", "diamond", "arch"]);
  assert.equal(frontStyle.normalizeFrontStyle("shaker"), "shaker");
  assert.equal(frontStyle.normalizeFrontStyle("bzdura"), "flat");
  assert.equal(frontStyle.normalizeFrontProfile("karo"), "rect");
  assert.equal(frontStyle.normalizeFrontProfile("diamond"), "diamond");
  assert.equal(frontStyle.normalizeFinish("mat"), "mat");
  assert.equal(frontStyle.normalizeFinish("gloss"), "gloss");
  assert.equal(frontStyle.normalizeFinish(""), "", "brak wykończenia = wygląd wg materiału (stare projekty)");
  // rama 55–60 mm, płyta wpuszczona 6 mm
  assert.ok(frontStyle.SHAKER_FRAME >= 55 && frontStyle.SHAKER_FRAME <= 60, "rama shaker 55–60 mm");
  const sp = frontStyle.shakerParts(597, 697, 18);
  assert.equal(sp.bars.length, 4, "4 listwy ramy");
  assert.equal(sp.recess, 6, "płyta wpuszczona 6 mm");
  const left = sp.bars.find((b) => b.id === "left");
  const top = sp.bars.find((b) => b.id === "top");
  assert.equal(left.w, sp.frame);
  assert.equal(left.h, 697);
  assert.equal(top.w, 597 - 2 * sp.frame);
  assert.equal(sp.panel.w, 597 - 2 * sp.frame);
  assert.equal(sp.panel.h, 697 - 2 * sp.frame);
  assert.equal(sp.panel.t, 18 - 6, "płyta cieńsza o wpuszczenie");
  assert.equal(sp.panel.z, -3, "płyta cofnięta o 6 mm (środek −3)");
  // 3 profile frezu
  for (const pr of ["rect", "diamond", "arch"]) {
    const pts = frontStyle.milledProfilePath(597, 697, pr);
    assert.ok(pts.length >= 4, "profil " + pr);
    for (const p of pts) { assert.ok(Math.abs(p[0]) <= 597 / 2 && Math.abs(p[1]) <= 697 / 2, "profil w obrysie frontu"); }
  }
  assert.equal(frontStyle.milledProfilePath(597, 697, "diamond").length, 4, "karo = 4 wierzchołki");
  // PBR: mat ~0.55–0.65, połysk ~0.12–0.18 + clearcoat
  const pm = frontStyle.finishPbr("mat"), pg = frontStyle.finishPbr("gloss");
  assert.ok(pm.roughness >= 0.55 && pm.roughness <= 0.65, "mat roughness " + pm.roughness);
  assert.ok(pg.roughness >= 0.12 && pg.roughness <= 0.18, "połysk roughness " + pg.roughness);
  assert.ok(pg.clearcoat > pm.clearcoat, "połysk ma mocniejszy clearcoat");
  assert.ok(pg.clearcoatRoughness < pm.clearcoatRoughness);
});

test("S237b: geometria 3D — płaski 1 mesh, shaker rama+płyta, MDF frezowany pole z profilem; bbox jak front", () => {
  const mat = new THREE.MeshStandardMaterial();
  const el = { width: 597, height: 697, thickness: 18 };
  assert.equal(styledFrontGroup({ frontStyle: "flat", ...el }, mat), null, "płaski front = dotychczasowa płyta (bez grupy)");
  const flatGeom = new THREE.BoxGeometry(597, 697, 18);
  const flatBb = flatGeom.boundingBox || (flatGeom.computeBoundingBox(), flatGeom.boundingBox);
  assert.equal(flatGeom.attributes.position.count, 24);

  const sh = styledFrontGroup({ frontStyle: "shaker", ...el }, mat);
  assert.ok(sh, "grupa shaker");
  assert.equal(meshCount(sh), 2, "shaker: rama + płyta (2 meshe)");
  const bbS = bboxOf(sh);
  assert.ok(Math.abs(bbS.max.x - bbS.min.x - 597) < 0.6 && Math.abs(bbS.max.y - bbS.min.y - 697) < 0.6, "szerokość/wysokość shaker");
  assert.ok(Math.abs(bbS.max.z - bbS.min.z - 18) < 0.6, "grubość shaker");
  const frame = sh.children.find((c) => c.userData.frontPart === "frame");
  const panel = sh.children.find((c) => c.userData.frontPart === "panel");
  assert.ok(frame && panel, "części ramy i płyty");
  assert.ok(frame.geometry.attributes.position.count > 24, "rama z bevel/fazą (Extrude), nie płaski box");
  const bbP = new THREE.Box3().setFromObject(panel);
  assert.ok(Math.abs(bbP.max.z - (18 / 2 - 6)) < 0.01, "płyta cofnięta 6 mm od lica: " + bbP.max.z);
  assert.ok(bbP.max.x - bbP.min.x <= 597 - 2 * 55 + 2, "płyta w świetle ramy");
  const hole = frame.geometry.boundingBox;
  assert.ok(Math.abs(hole.max.x - hole.min.x - 597) < 0.6, "rama pełna szerokość");

  for (const pr of ["rect", "diamond", "arch"]) {
    const ml = styledFrontGroup({ frontStyle: "milled", frontProfile: pr, ...el }, mat);
    assert.ok(ml, "grupa milled " + pr);
    assert.equal(meshCount(ml), 2, "milled: płyta bazowa + czoło z polem");
    const bb = bboxOf(ml);
    assert.ok(Math.abs(bb.max.x - bb.min.x - 597) < 0.6 && Math.abs(bb.max.y - bb.min.y - 697) < 0.6, "bbox milled " + pr);
    assert.ok(Math.abs(bb.max.z - bb.min.z - 18) < 0.6, "grubość milled " + pr);
    assert.equal(ml.children.find((c) => c.userData.frontPart === "field").userData.frontProfile, pr, "profil w geometrii");
    assert.ok(ml.children.find((c) => c.userData.frontPart === "field").geometry.attributes.position.count > 24, "czoło z fazą (Extrude)");
  }
  // inne profile = inna geometria (suma kontrolna pozycji wierzchołków czoła)
  const sig = (pr) => {
    const g = styledFrontGroup({ frontStyle: "milled", frontProfile: pr, ...el }, mat).children[1].geometry;
    const pos = g.attributes.position; let s = 0;
    for (let i = 0; i < pos.count; i++) s += pos.getX(i) * 13.7 + pos.getY(i) * 7.3 + pos.getZ(i) * 3.1;
    return Math.round(s) + ":" + pos.count + ":" + (g.index ? g.index.count : 0);
  };
  assert.notEqual(sig("rect"), sig("diamond"), "karo ≠ prostokąt (geometria)");
  assert.notEqual(sig("rect"), sig("arch"), "łuk ≠ prostokąt (geometria)");
  assert.notEqual(sig("diamond"), sig("arch"), "karo ≠ łuk (geometria)");
  // scena: fronty stylizowane budowane grupą; zawiasy/uchwyty i okleina bez zmian
  const sceneSrc = read("public/js/scene.js");
  assert.match(sceneSrc, /styledFrontGroup\(el, mat\)/, "scena używa grup frontów");
  assert.match(sceneSrc, /const panel = styled \|\| new THREE\.Mesh\(new THREE\.BoxGeometry\(el\.width, el\.height, el\.thickness\), mat\)/, "płaski front = jak dotąd");
});

test("S237c: szablon — shaker/MDF frezowany w elementach, zawiasy jak dotąd, BOM z ramą i wykończeniem lakierem", () => {
  resetStore(store); resetStorage(); i18n.setLang("pl");
  store.setRoom({ width: 3000, height: 2500, depth: 3000 });
  templates.applyTemplate("szafka-wiszaca", { materialId: "m-sonoma18", frontStyle: "shaker", finish: "gloss", underLight: false }, { atX: 0, atZ: 0, noHook: true });
  let doors = store.state.elements.filter((e) => e.type === "door");
  assert.equal(doors.length, 2, "2 drzwi");
  for (const d of doors) {
    assert.equal(d.frontStyle, "shaker");
    assert.equal(d.finish, "gloss");
    assert.equal(d.materialId, "m-sonoma18");
    assert.ok(d.hingeCount > 0, "zawiasy 35 mm liczone jak dotąd");
    assert.equal(d.hingeType || "cup", "cup");
  }
  const hingeCountShaker = doors.reduce((a, d) => a + d.hingeCount, 0);
  let b = bom.computeBOM();
  const doorRows = b.rows.filter((r) => doors.some((d) => d.id === r.elId));
  assert.equal(doorRows.length, 2);
  for (const r of doorRows) {
    assert.match(r.name, /rama 57 mm \+ płyta wpuszczona 6 mm/, "BOM: rama + płyta w nazwie");
    assert.match(r.name, /lakier połysk/, "BOM: wykończenie w nazwie");
  }
  // wiercenia pod zawiasy (Ø35) bez zmian
  const dm = drilling.computeDrilling(store.state.elements, null, { groups: store.state.groups });
  const doorIds = new Set(doors.map((d) => d.id));
  const hasCup = Object.keys(dm).some((id) => doorIds.has(id) && (dm[id].whole || []).some((h) => h.type === "hinge-cup"));
  assert.ok(hasCup, "shaker: miseczki Ø35 nadal wiercone");
  assert.ok(b.hinges.length && b.hinges[0][0] === "blum-clip", "zawiasy clip jak dotąd");

  // płaski front bez zmian w BOM (nazwa bez dopisków, gdy brak stylu i wykończenia)
  resetStore(store); resetStorage();
  store.setRoom({ width: 3000, height: 2500, depth: 3000 });
  templates.applyTemplate("szafka-wiszaca", { materialId: "m-sonoma18", underLight: false }, { atX: 0, atZ: 0, noHook: true });
  const doorsFlat = store.state.elements.filter((e) => e.type === "door");
  for (const d of doorsFlat) { assert.equal(d.frontStyle, undefined); assert.equal(d.finish, undefined); }
  const bFlat = bom.computeBOM();
  for (const d of doorsFlat) {
    const r = bFlat.rows.find((x) => x.elId === d.id);
    assert.ok(r && !/rama|lakier/.test(r.name), "płaski front bez dopisków w nazwie");
  }
  assert.equal(doorsFlat.reduce((a, d) => a + d.hingeCount, 0), hingeCountShaker, "ta sama liczba zawiasów");

  // MDF frezowany (karo) + lakier mat
  resetStore(store); resetStorage();
  store.setRoom({ width: 3000, height: 2500, depth: 3000 });
  templates.applyTemplate("szafka-wiszaca", { materialId: "m-sonoma18", frontStyle: "milled", frontProfile: "diamond", finish: "mat", underLight: false }, { atX: 0, atZ: 0, noHook: true });
  doors = store.state.elements.filter((e) => e.type === "door");
  for (const d of doors) { assert.equal(d.frontStyle, "milled"); assert.equal(d.frontProfile, "diamond"); assert.equal(d.finish, "mat"); }
  b = bom.computeBOM();
  const rM = b.rows.find((r2) => doors.some((d) => d.id === r2.elId));
  assert.match(rM.name, /MDF frezowany/, "BOM: MDF frezowany");
  assert.match(rM.name, /karo/, "BOM: profil karo");
  assert.match(rM.name, /lakier mat/, "BOM: lakier mat");
  // cennik / lista części nie wywalają się
  const tot = bom.pricingTotals();
  assert.ok(tot && typeof tot === "object" && tot.direct > 0 && tot.gross > 0, "wycena liczona");
});

test("S237d: materiał — lakier mat/połysk wpływa na roughness i clearcoat (PBR)", () => {
  resetStore(store); resetStorage();
  const mk = (extra) => materials.materialFor(Object.assign({ materialId: "m-sonoma18", width: 600, height: 700, thickness: 18, grain: 0 }, extra));
  const mat = mk({ finish: "mat" });
  const gloss = mk({ finish: "gloss" });
  const base = mk({});
  assert.ok(Math.abs(mat.roughness - 0.62) < 0.01, "mat roughness ~0.62");
  assert.ok(Math.abs(gloss.roughness - 0.14) < 0.01, "połysk roughness ~0.14");
  assert.ok(gloss.roughness < mat.roughness, "połysk gładszy od matu");
  assert.equal(gloss.clearcoat, 1.0);
  assert.ok(mat.clearcoat < gloss.clearcoat);
  assert.equal(base.roughness, 1.0, "bez finish — wygląd jak dotąd (mapa roughness)");
  assert.match(mat.name, /:mat$/);
  assert.match(gloss.name, /:gloss$/);
});

test("S237e: kreator kuchni — styl/profil/wykończenie w parametrach szafki, 2D elewacja rysuje ramę i frez", () => {
  resetStore(store); resetStorage(); i18n.setLang("pl");
  store.setRoom({ width: 3000, height: 2500, depth: 3500 });
  kitchen.setKitchenRun(baseRun([
    { id: "b1", type: "base-door", width: 600, height: 720, depth: 560 },
    { id: "b2", type: "base-door", width: 600, height: 720, depth: 560, frontStyle: "milled", frontProfile: "diamond" }
  ], { frontStyle: "shaker", finish: "gloss" }));
  const run = kitchen.getKitchenRun();
  assert.equal(run.frontStyle, "shaker");
  assert.equal(run.finish, "gloss");
  const lay = kitchen.computeLayout(run);
  const svg = kitchen.buildElevationSVG(lay);
  assert.match(svg, /class="kt-front-deco" data-style="shaker"/, "2D: rama shaker na elewacji");
  assert.match(svg, /data-frame="57"/, "2D: szerokość ramy 57 mm");
  assert.match(svg, /data-recess="6"/, "2D: płyta wpuszczona 6 mm");
  assert.match(svg, /data-style="milled" data-profile="diamond"/, "2D: profil karo na elewacji (nadpisanie szafki)");
  // płaski ciąg nie rysuje ramy
  kitchen.setKitchenRun(baseRun([{ id: "b1", type: "base-door", width: 600, height: 720, depth: 560 }]));
  const svgFlat = kitchen.buildElevationSVG(kitchen.computeLayout(kitchen.getKitchenRun()));
  assert.ok(!/kt-front-deco/.test(svgFlat), "płaski front: bez linii ramy/frezu");

  // wstawienie do projektu: parametry na drzwiach, BOM z wykończeniem, cennik OK
  kitchen.setKitchenRun(baseRun([
    { id: "b1", type: "base-door", width: 600, height: 720, depth: 560 },
    { id: "b2", type: "base-door", width: 600, height: 720, depth: 560, frontStyle: "milled", frontProfile: "arch", finish: "mat" }
  ], { frontStyle: "shaker", finish: "gloss" }));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const doors = store.state.elements.filter((e) => e.type === "door");
  assert.ok(doors.length >= 3);
  assert.ok(doors.some((d) => d.frontStyle === "shaker" && d.finish === "gloss"), "drzwi ciągu: shaker + lakier połysk");
  assert.ok(doors.some((d) => d.frontStyle === "milled" && d.frontProfile === "arch" && d.finish === "mat"), "nadpisanie szafki: frezowany łuk + mat");
  const b = bom.computeBOM();
  assert.ok(b.rows.some((r) => /rama 57/.test(r.name) && /lakier połysk/.test(r.name)), "BOM: shaker + połysk");
  assert.ok(b.rows.some((r) => /MDF frezowany/.test(r.name) && /łuk/.test(r.name) && /lakier mat/.test(r.name)), "BOM: frez łuk + mat");
  assert.ok(bom.pricingTotals().direct > 0, "wycena liczona");
  // UI: pola wyboru stylu/profilu/wykończenia + i18n
  const kSrc = kitchenSource();
  assert.ok(kSrc.includes("id=\"kt-front-style\""), "UI ciągu: styl frontów");
  assert.ok(kSrc.includes("id=\"kt-sel-frontstyle\""), "UI szafki: styl frontu");
  assert.ok(kSrc.includes("id=\"kt-finish\""), "UI ciągu: wykończenie lakierem");
  for (const k of ["kt.frontStyle", "kt.frontStyle.flat", "kt.frontStyle.shaker", "kt.frontStyle.milled", "kt.frontProfile.rect", "kt.frontProfile.diamond", "kt.frontProfile.arch", "kt.finish.mat", "kt.finish.gloss"]) {
    assert.ok(i18n.tIn(k, "pl") && i18n.tIn(k, "en"), "i18n " + k);
  }
  assert.ok(i18n.checkI18nParity().ok, "parytet i18n PL/EN");
});

test("S237f: szafka wisząca szklana (wall-glass) — szyba 5 mm, zawiasy szklane bez Ø35, LED w środku pod górną płytą", () => {
  resetStore(store); resetStorage(); i18n.setLang("pl");
  store.setRoom({ width: 3000, height: 2500, depth: 3500 });
  kitchen.setKitchenRun(baseRun([{ id: "g1", type: "wall-glass", width: 600, height: 700, depth: 320, lightInside: true }]));
  const run = kitchen.getKitchenRun();
  const lay = kitchen.computeLayout(run);
  assert.equal(lay.wallItems.length, 1, "szklana szafka w górnym rzędzie");
  const svg = kitchen.buildElevationSVG(lay);
  assert.match(svg, /kt-glass-front/, "2D: tafla szkła na elewacji");
  assert.match(svg, /kt-inner-led/, "2D: taśma LED wewnątrz na elewacji");

  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const doors = store.state.elements.filter((e) => e.type === "door");
  assert.equal(doors.length, 2, "2 szklane skrzydła");
  for (const d of doors) {
    assert.equal(d.glassFront, true);
    assert.equal(d.materialId, "m-glass4");
    assert.equal(d.thickness, 5, "szkło 5 mm");
    assert.equal(d.hingeType, "glass", "zawias szklany (zacisk)");
    assert.equal(d.hingeModel, "glass");
    assert.equal(d.handle, false, "bez uchwytu wierconego w szkle");
    assert.ok(!d.edgeBanding.top && !d.edgeBanding.bottom && !d.edgeBanding.left && !d.edgeBanding.right, "szkło bez okleiny");
  }
  // zero otworów Ø35 / Ø13 w szkle (żadnych miseczek w całej szafce)
  const dm = drilling.computeDrilling(store.state.elements, null, { groups: store.state.groups });
  const all = [];
  Object.keys(dm).forEach((id) => { (dm[id].whole || []).forEach((h) => all.push({ id, h })); });
  assert.ok(!all.some((x) => x.h.type === "hinge-cup"), "brak miseczek Ø35 (szkło)");
  assert.ok(!all.some((x) => x.h.type === "hinge-screw"), "brak otworów Ø13 w szkle");
  assert.ok(all.some((x) => x.h.type === "hinge-plate"), "płytki zawiasów szklanych na ściankach korpusu");

  // LED wewnątrz: panel light:true + lightInside, pod górną płytą (y < H - t), w środku szafki (z < D/2 - t)
  const leds = store.state.elements.filter((e) => e.light === true && e.lightInside === true);
  assert.equal(leds.length, 1, "jeden pasek LED wewnątrz (plus listwa podszafkowa)");
  const led = leds[0];
  assert.equal(led.lightInside, true);
  assert.ok(store.state.elements.some((e) => e.light === true && !e.lightInside), "listwa podszafkowa zostaje");
  assert.equal(led.type, "panel");
  assert.ok(led.width > 300, "taśma na szerokość szafki");
  const ledY = led.transform.y - kitchen.WALL_BASE_Y; // szafka wisi na WALL_BASE_Y
  assert.ok(ledY > 700 - 18 - 40 && ledY < 700 - 18, "taśma pod górną płytą (y=" + ledY + ")");
  const ledDz = led.transform.z - doors[0].transform.z; // względem lica frontu (w układzie szafki)
  assert.ok(ledDz < -30 && ledDz > -90, "taśma w środku szafki, cofnięta od frontu (dz=" + Math.round(ledDz) + ")");
  assert.ok(ledY + 8 <= 700 - 18, "taśma nie przebija górnej płyty (spód płyty 682)");

  // BOM: szyby 5 mm, zawiasy szklane, taśma LED (mb)
  const b = bom.computeBOM();
  const dIds = new Set(doors.map((d) => d.id));
  const rows = b.rows.filter((r) => dIds.has(r.elId));
  assert.equal(rows.length, 2);
  for (const r of rows) { assert.equal(r.t, 5); assert.equal(r.matId, "m-glass4"); assert.ok(!/lakier/.test(r.name), "szkło bez wykończenia lakierem"); }
  const hinges = b.hardware.hinges || b.hinges || [];
  assert.deepEqual(hinges.map((x) => x[0]), ["glass"], "BOM: zawiasy szklane");
  assert.ok(b.hardware.lightLedMb > 0.2, "BOM: taśma LED wewnątrz (" + b.hardware.lightLedMb + " mb)");
  assert.ok(bom.pricingTotals().direct > 0, "wycena liczona z oświetleniem");
  // zmiana materiału ciągu nie zamienia szkła na płytę
  kitchen.applyRunMaterial("m-white18");
  const doorsAfter = store.state.elements.filter((e) => e.type === "door");
  for (const d of doorsAfter) { assert.equal(d.materialId, "m-glass4", "szklane skrzydła zostają szkłem"); assert.equal(d.glassFront, true); }
  // scena: oszczędne światło wewnątrz (1 PointLight, krótszy zasięg) + emissive jak dotąd
  const sceneSrc = read("public/js/scene.js");
  assert.match(sceneSrc, /const inside = !!el\.lightInside;/);
  assert.match(sceneSrc, /const n = inside \? 1 :/, "LED w środku: 1 punkt świetlny");
  assert.match(sceneSrc, /inside \? 650 : 2600/, "krótszy zasięg światła wewnątrz");
  assert.match(sceneSrc, /panel\.userData\.isLampMesh = true;/, "emissive taśmy");
  for (const k of ["kt.type.wallGlass", "kt.short.wallGlass", "n.lightInside"]) assert.ok(i18n.tIn(k, "pl") && i18n.tIn(k, "en"), "i18n " + k);
  assert.match(kitchen.KITCHEN_TYPES.find((t) => t.key === "wall-glass").labelKey, /wallGlass/);
  assert.ok(kitchen.filterKitchenTypes("szklana").some((t) => t.key === "wall-glass"), "paleta: szukajka znajduje szklaną szafkę");
});
