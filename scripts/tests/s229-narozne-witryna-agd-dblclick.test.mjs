// S229: poprawki z filmu 13 — drzwi narozne 45° (material + podswietlenie), witryna (szyby 5 mm, zawiasy szklane), pamiec konfiguracji AGD, dwuklik w Pokoju bez zaznaczania.
import test from "node:test";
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
import * as pricing from "../../public/js/pricing.js";
import * as i18n from "../../public/js/i18n.js";
import { readInteractionSrc } from './interaction-src.mjs';

const read = (p) => fs.readFileSync(new URL("../../" + p, import.meta.url), "utf8");
const memStorage = () => { const m = new Map(); return { getItem(k) { return m.has(k) ? m.get(k) : null; }, setItem(k, v) { m.set(k, String(v)); }, removeItem(k) { m.delete(k); } }; };
function baseRun(items) {
  return { wall: "back", wallLength: 3460, offset: 0, upperOffset: 1670, ceilingHeight: 2500, material: "m-sonoma18", bodyMaterial: "m-sonoma18", topMaterial: "m-sonoma18", slope: { enabled: false, low: 1600, high: 2500, side: "left", start: 0, len: 0 }, items: items || [] };
}

test("S229a: drzwi narozne 45° maja material kuchni (Dab Sonoma), a podswietlenie pod kursorem jest neutralne (bez niebieskiego)", () => {
  resetStore(store); resetStorage(); i18n.setLang("pl");
  store.setRoom({ width: 3500, height: 2500, depth: 3500 });
  kitchen.setKitchenRun(baseRun([{ id: "c1", type: "corner", width: 900, height: 720, depth: 560 }]));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const door = store.state.elements.find((e) => e.type === "door" && /naro/i.test(e.name || ""));
  assert.ok(door, "drzwi narozne 45° w projekcie");
  assert.equal(door.materialId, "m-sonoma18", "material drzwi naroznych = material kuchni");
  const mats = new Set(store.state.elements.filter((e) => e.type === "panel" || e.type === "door").map((e) => e.materialId));
  assert.deepEqual([...mats], ["m-sonoma18"], "wszystkie fronty i plyty kuchni w tym samym materiale (brak szkla/innego materialu)");
  const md = store.materialDef(door.materialId);
  assert.equal(md.kind, "wood");
  // S229: przyczyna jasnego, niebieskawego odcienia w filmie to bylo podswietlenie pod kursorem (emissive 0x1f4f86).
  const sceneSrc = read("public/js/scene.js");
  assert.match(sceneSrc, /export const HOVER_EMISSIVE = 0x262626;/, "neutralny kolor podswietlenia pod kursorem");
  assert.ok(!/emissive\.setHex\(0x1f4f86\)/.test(sceneSrc), "brak niebieskiego emissive przy hover");
  assert.ok(sceneSrc.includes("emissive.setHex(strong ? 0x3b82f6 : 0x2563eb)"), "zaznaczenie nadal niebieskie");
  assert.ok(readInteractionSrc().includes("DBLCLICK_SELECT_DELAY_MS"), "odroczone zaznaczanie w Pokoju");
});

test("S229b: witryna — szyby 5 mm (4-6), zawiasy szklane bez miseczki, brak otworow Ø35/13 i wiercenia inset", () => {
  resetStore(store); resetStorage(); i18n.setLang("pl");
  store.setRoom({ width: 3000, height: 2500, depth: 3000 });
  templates.applyTemplate("witryna", { materialId: "m-sonoma18" }, { atX: 0, atZ: 0, noHook: true });
  const doors = store.state.elements.filter((e) => e.type === "door");
  assert.equal(doors.length, 2);
  assert.ok(templates.GLASS_DOOR_T >= 4 && templates.GLASS_DOOR_T <= 6, "szyba 4-6 mm");
  for (const d of doors) {
    assert.equal(d.materialId, "m-glass4");
    assert.equal(d.thickness, templates.GLASS_DOOR_T, "skrzydlo szklane to szyba 5 mm, nie plyta 18 mm");
    assert.equal(d.hingeType, "glass", "zawias szklany (zacisk)");
    assert.equal(d.hingeModel, "glass", "model zawiasu w BOM = szklany");
    assert.ok(!d.edgeBanding.top && !d.edgeBanding.bottom && !d.edgeBanding.left && !d.edgeBanding.right, "szklo bez okleiny");
  }
  // wiercenia: szklo nie ma zadnych otworow na licu (Ø35/13, wkrety, uchwyt); plytki zawiasow zostaja na boku korpusu
  const dm = drilling.computeDrilling(store.state.elements, null, { groups: store.state.groups });
  const all = [];
  Object.keys(dm).forEach((id) => { (dm[id].whole || []).forEach((h) => all.push({ id, h })); });
  const doorIds = new Set(doors.map((d) => d.id));
  const onGlass = all.filter((x) => doorIds.has(x.id));
  assert.deepEqual([...new Set(onGlass.map((x) => x.h.type))], [], "zero otworow w szybie (brak miseczki Ø35, Ø13, wkreconow i uchwytu)");
  for (const ban of ["hinge-cup", "hinge-screw", "hinge-clamp"]) assert.ok(!all.some((x) => x.h.type === ban), "brak otworow " + ban);
  assert.ok(all.some((x) => x.h.type === "hinge-plate"), "plytki zawiasow szklanych na Sciankach korpusu");
  // BOM: zawiasy szklane + szyby w pozycjach plyt
  const b = bom.computeBOM();
  const hinges = b.hardware.hinges || b.hinges || [];
  assert.deepEqual(hinges.map((x) => x[0]), ["glass"], "BOM liczy zawiasy szklane");
  assert.ok(/szkl/i.test(pricing.hingeModel("glass").name), "model zawiasu szklanego w cenniku");
  const rows = b.rows.filter((r) => doorIds.has(r.elId));
  assert.equal(rows.length, 2);
  for (const r of rows) { assert.equal(r.t, templates.GLASS_DOOR_T); assert.match(r.mat, /Szk/); }
  assert.ok(i18n.checkI18nParity().ok, "parytet i18n PL/EN");
});

test("S229c: konfiguracja AGD slupka — pamiec w localStorage, nowa opcja z podgrzewaczem, czytelne wysokosci", () => {
  resetStore(store); resetStorage(); i18n.setLang("pl");
  const ls = memStorage();
  assert.equal(kitchen.loadLastAgdConfig(ls), "oven", "domyslnie piekarnik");
  kitchen.rememberAgdConfig("oven+microwave+warmer", ls);
  assert.equal(kitchen.loadLastAgdConfig(ls), "oven+microwave+warmer", "zapamietana konfiguracja w localStorage");
  assert.equal(ls.getItem(kitchen.AGD_CONFIG_STORAGE_KEY), "oven+microwave+warmer");
  kitchen.rememberAgdConfig("bzdura", ls);
  assert.equal(kitchen.loadLastAgdConfig(ls), "oven", "nieznana wartosc normalizowana");
  // wysokosci bez zmian dla obecnych opcji; podgrzewacz nad mikrofala
  const sO = templates.tallOvenSlots(2100, "oven");
  assert.equal(sO.ovenBottom, 880); assert.equal(sO.ovenTop, 1475);
  const sM = templates.tallOvenSlots(2100, "oven+microwave");
  assert.equal(sM.ovenBottom, 880); assert.equal(sM.ovenTop, 1475);
  assert.equal(sM.mwBottom, 1503); assert.equal(sM.mwTop, 1891); // S566 K-04: półka 18 mm nad piekarnikiem
  const sW = templates.tallOvenSlots(2100, "oven+microwave+warmer");
  assert.equal(sW.ovenBottom, 832); assert.equal(sW.mwBottom, 1455); assert.equal(sW.warmerBottom, 1871); assert.equal(sW.warmerTop, 2012); // S566 K-04: rezerwa na grubość półek
  assert.equal(sW.topZoneStart, 2040);
  const opts = kitchen.agdConfigOptions(2100);
  assert.deepEqual(opts.map((o) => o.value), ["oven", "oven+microwave", "oven+microwave+warmer", "microwave"]);
  assert.match(opts[0].label, /880–1475/);
  assert.match(opts[1].label, /880–1475.*1503–1891/);
  assert.match(opts[2].label, /1871–2012/);
  assert.match(opts[2].label, /podgrzewacz/i);
  assert.ok(i18n.tIn("kt.agdConfig.ovenMicrowaveWarmer", "pl") && i18n.tIn("kt.agdConfig.ovenMicrowaveWarmer", "en"));
  // kolejny slupek podpowiada ostatnia konfiguracje + wstawia podgrzewacz do niszy
  store.setRoom({ width: 4000, height: 2500, depth: 3500 });
  kitchen.setKitchenRun(baseRun([]));
  kitchen.rememberAgdConfig("oven+microwave+warmer", globalThis.localStorage);
  const r1 = kitchen.addItem("tall-oven");
  assert.equal(r1.ok, true);
  const it = kitchen.getKitchenRun().items.find((x) => x.type === "tall-oven");
  assert.equal(it.agdConfig, "oven+microwave+warmer", "nowy slupek dostaje ostatnio wybrana konfiguracje");
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const apps = store.state.elements.filter((e) => e.type === "appliance").map((e) => e.appliance);
  assert.ok(apps.includes("oven") && apps.includes("microwave") && apps.includes("warmer"), "w slupku piekarnik + mikrofala + podgrzewacz");
  const wm = store.state.elements.find((e) => e.appliance === "warmer");
  assert.ok(Math.abs(wm.transform.y - 1871) < 0.5, "podgrzewacz na 1871 mm (S566 K-04: rezerwa na półki)");
  assert.ok(bom.computeBOM().rows.some((row) => /podgrzewacz/i.test(row.name || "")), "podgrzewacz w BOM");
});

test("S229d: dwuklik w Pokoju otwiera od razu bez zaznaczania (brak nakladki); w Meblu zaznacza i otwiera", async () => {
  const SRC = readInteractionSrc();
  const RECT = { left: 0, top: 0, width: 800, height: 600, right: 800, bottom: 600 };
  const CANVAS = { getBoundingClientRect: () => RECT, style: {}, addEventListener() {} };
  globalThis.document.getElementById = (id) => (id === "canvas" ? CANVAS : null);
  if (globalThis.window) { globalThis.window.addEventListener = () => {}; globalThis.window.matchMedia = () => ({ matches: false }); }
  resetStore(store);
  store.setRoom({ width: 4000, height: 2500, depth: 3500 });
  store.setWorkMode("furniture");
  store.setTool("move");
  store.setPickedGroup(false); store.setMultiSelect([]); store.setSelectedId(null);
  const elementGroups = new Map();
  const raycasterMeshes = [];
  const scene3 = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 800 / 600, 1, 20000);
  camera.position.set(0, 3000, 0); camera.up.set(0, 0, -1); camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld(true); camera.updateProjectionMatrix();
  const setSelected = (id) => { store.setSelectedId(id); };
  const src = SRC.replace(/^import .*$/gm, "").replace(/^export /gm, "");
  const fn = new Function(
    "THREE", "store", "raycaster", "pointer", "elementGroups", "raycasterMeshes", "connectionMeshes", "panelMeshes",
    "camera", "controls", "buildScene", "applyHighlight", "setSelected", "updateDimensions", "handleMeshes", "updateHandles",
    "showDragArrow", "hideDragArrow", "isQuadView", "getQuadCamera", "showFaceHighlight", "hideFaceHighlight",
    "pickOpening", "toggleOpening", "setHoverElement", "toggleLamp", "toggleCurtain", "toggleCeilingLights", "toggleLightsNearSwitch", "pokeCat", "isLampElement", "isCurtainElement", "isSwitchElement", "isCatElement",
    "wallDockLimit", "markShadowsDirty", "elementWorldBox", "positionElementGroup", "threeScene", "rotateAssembly", "rotateGroup",
    "i18nText", "findSupportTop", "isSupportElement", "shouldAutoHeight", "SUPPORT_HYSTERESIS",
    "isCoverElement", "snapCoverToOpening", "applyCoverFit", "collectSnapTargets", "hideMagnetGuide",
    "kitchenRunIdOf", "membersForScope", "nextClickScope", "defaultScopeFor", "clickLevelFor", "kitchenRunMembersOf", // S693: zaznaczanie hierarchiczne
    src + "\nreturn { onPointerDown, onPointerUp, onDoubleClick, isDblclickTarget, DBLCLICK_SELECT_DELAY_MS };"
  )(
    THREE, store, new THREE.Raycaster(), new THREE.Vector2(), elementGroups, raycasterMeshes, [], [],
    camera, { enabled: true }, () => {}, () => {}, setSelected, () => {}, [], () => {},
    () => {}, () => {}, () => false, () => camera, () => {}, () => {},
    () => null, () => {}, () => {}, () => {}, () => {}, () => {}, () => {}, () => {}, () => false, () => false, () => false, () => false,
    () => 0, () => {}, () => null, () => {}, scene3, () => {}, () => {},
    (k) => k, () => null, () => false, () => false, 0,
    () => false, () => null, () => {},
    () => [], () => {},
    () => null, (el) => (el ? [el] : []), () => 'element', (el) => (el && el.groupId ? 'group' : 'element'), () => 'element', (el) => (el ? [el] : []) // S693
  );
  // drzwi w scenie + siatka do promienia
  const el = { id: "d1", type: "door", name: "Drzwi", width: 400, height: 400, thickness: 18, materialId: "m-white18", grain: 0, hingeCount: 2, hingeSide: "left", handle: false, open: 0, transform: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } };
  store.state.elements.push(el);
  const g = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(400, 400, 400), new THREE.MeshStandardMaterial());
  mesh.userData.elId = "d1"; g.add(mesh); g.position.set(0, 0, 0); g.userData.elId = "d1"; g.updateMatrixWorld(true);
  elementGroups.set("d1", g); raycasterMeshes.push(mesh);
  const v = new THREE.Vector3(0, 0, 0).project(camera);
  const x = (v.x + 1) / 2 * RECT.width, y = (1 - v.y) / 2 * RECT.height;
  const ev = (extra) => Object.assign({ target: CANVAS, button: 0, clientX: x, clientY: y, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, pointerType: "mouse" }, extra || {});
  const click = () => { fn.onPointerDown(ev()); fn.onPointerUp(ev()); };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  assert.equal(fn.isDblclickTarget(el), true);
  assert.ok(fn.DBLCLICK_SELECT_DELAY_MS >= 200 && fn.DBLCLICK_SELECT_DELAY_MS <= 500);
  // Pokoj: pojedynczy klik zaznacza po chwili
  click();
  assert.equal(store.selectedId, null, "pojedynczy klik nie zaznacza od razu (czeka na drugi klik)");
  await sleep(fn.DBLCLICK_SELECT_DELAY_MS + 60);
  assert.equal(store.selectedId, "d1", "pojedynczy klik zaznacza");
  store.setSelectedId(null); store.setMultiSelect([]); store.setPickedGroup(false);
  // Pokoj: dwuklik od razu otwiera, bez zaznaczania i bez nakladki
  click(); click(); fn.onDoubleClick(ev());
  assert.equal(el.open, 1, "dwuklik otwiera drzwi");
  assert.equal(store.selectedId, null, "dwuklik w Pokoju nie zaznacza (brak niebieskiej nakladki)");
  await sleep(fn.DBLCLICK_SELECT_DELAY_MS + 60);
  assert.equal(store.selectedId, null, "po dwukliku zaznaczenie nie wraca");
  click(); click(); fn.onDoubleClick(ev());
  assert.equal(el.open, 0, "drugi dwuklik zamyka");
  assert.equal(store.selectedId, null);
  // Mebel: dwuklik zaznacza i otwiera jak dotad
  store.setWorkMode("construction");
  click();
  assert.equal(store.selectedId, "d1", "w Meblu klik zaznacza od razu");
  fn.onDoubleClick(ev());
  assert.equal(el.open, 1, "w Meblu dwuklik otwiera");
  assert.equal(store.selectedId, "d1", "w Meblu zaznaczenie zostaje");
});
