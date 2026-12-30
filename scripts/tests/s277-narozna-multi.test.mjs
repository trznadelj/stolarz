// S277: narożna 128×60 z mechanizmami wieloosiowymi — LeMans II i Magic Corner II.
// Obie osie: obrót ~90° wokół słupka + wysuw teleskopowy 480 mm przez skrzydło 640;
// pełny kosz poza korpusem, brak kolizji z drzwiami i sąsiednimi szafkami w narożniku.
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
import * as shopping from "../../public/js/shopping.js";
import * as pricing from "../../public/js/pricing.js";
import * as i18n from "../../public/js/i18n.js";
import * as scene from "../../public/js/scene.js";
import { applianceGroup } from "../../public/js/appliances.js";
import { hardwareSku } from "../../public/js/fitting-skus.js";

const read = (p) => fs.readFileSync(new URL("../../" + p, import.meta.url), "utf8");
const mkRun = (id, wall, wallLength, items, offset) => ({ id, wall, wallLength, offset: offset || 0, upperOffset: 0, alignEnd: false, ceilingHeight: 2500, items: items || [] });
function setup(run) {
  resetStore(store); resetStorage(); i18n.setLang("pl");
  store.setRoom({ width: 3000, height: 2500, depth: 4000 });
  kitchen.setKitchenRun(run);
}
const groupOf = (kind) => (store.state.groups || []).find((g) => g && g.kitchenRun && g.kitchenKind === kind) || null;
const elsIn = (g) => (store.state.elements || []).filter((e) => e.groupId === g.id);
const fitOf = (key) => (bom.pricingTotals().fitItems || []).find((x) => x.key === key) || null;

function meshInfo(el) {
  const g = new THREE.Group();
  applianceGroup(el, g);
  const out = { meshes: 0, post: 0, baskets: [] };
  g.traverse((o) => {
    if (!o.isMesh) return;
    out.meshes++;
    if (o.userData.lemansPost || o.userData.magicPost || o.userData.carouselPost) out.post++;
    const b = o.userData.lemansBasket || o.userData.magicBasket || o.userData.carouselBasket;
    if (b) out.baskets.push(b);
  });
  out.baskets.sort((a, b) => a - b);
  return out;
}

const quatOf = (t) => new THREE.Quaternion().setFromEuler(new THREE.Euler(t.rx || 0, t.ry || 0, t.rz || 0, "XYZ"));
const zeroBox = () => ({ minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, minZ: Infinity, maxZ: -Infinity });
const growBox = (b, v) => { b.minX = Math.min(b.minX, v.x); b.maxX = Math.max(b.maxX, v.x); b.minY = Math.min(b.minY, v.y); b.maxY = Math.max(b.maxY, v.y); b.minZ = Math.min(b.minZ, v.z); b.maxZ = Math.max(b.maxZ, v.z); };
const boxesOverlap = (a, b) => !(a.maxX <= b.minX + 2 || b.maxX <= a.minX + 2 || a.maxY <= b.minY + 2 || b.maxY <= a.minY + 2 || a.maxZ <= b.minZ + 2 || b.maxZ <= a.minZ + 2);

// Światowy AABB płyty / skrzydła (geometria w układzie elementu, obrót eulera + pozycja).
function panelWorldBox(e) {
  const t = e.transform || {};
  const q = quatOf(t);
  const pos = new THREE.Vector3(t.x || 0, t.y || 0, t.z || 0);
  const b = zeroBox();
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    const v = new THREE.Vector3(sx * (Number(e.width) || 0) / 2, sy * (Number(e.height) || 0) / 2, sz * (Number(e.thickness) || 18) / 2).applyQuaternion(q).add(pos);
    growBox(b, v);
  }
  return b;
}

// Światowy AABB kosza mechanizmu w stanie otwarcia op (0..1): el.transform + pivot (translateZ, rotateY) + lokalny kosz.
function basketWorldBox(el, op, b) {
  const t = el.transform || {};
  const q = quatOf(t);
  const pos = new THREE.Vector3(t.x || 0, t.y || 0, t.z || 0);
  const pose = scene.cornerMechanismPose(el, op) || { translateX: 0, translateZ: 0, rotateY: 0 };
  const piv = new THREE.Vector3(pose.translateX || 0, 0, pose.translateZ || 0);
  const box = zeroBox();
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    const local = new THREE.Vector3(b.cx + sx * b.bw / 2, b.yy + sy * b.bh / 2, b.cz + sz * b.bd / 2);
    local.applyAxisAngle(new THREE.Vector3(0, 1, 0), pose.rotateY || 0);
    local.add(piv).applyQuaternion(q).add(pos);
    growBox(box, local);
  }
  return box;
}

// Światowy AABB otwartego skrzydła (110°) — obrót wokół przegubu zawiasu jak w scenie.
function doorOpenWorldBox(door, deg) {
  const t = door.transform || {};
  const q = quatOf(t);
  const pos = new THREE.Vector3(t.x || 0, t.y || 0, t.z || 0);
  const hingeSign = door.hingeSide === "right" ? 1 : -1;
  const w = Number(door.width) || 0, h = Number(door.height) || 0, th = Number(door.thickness) || 18;
  const ang = hingeSign * (Number(deg) || 110) * Math.PI / 180;
  const b = zeroBox();
  const ax = new THREE.Vector3(0, 1, 0);
  // jak w scenie: pivot w przegubie (hingeSign*w/2, 0, -th/2), panel w (-hingeSign*w/2, 0, +th/2)
  const pivotPos = new THREE.Vector3(hingeSign * w / 2, 0, -th / 2);
  const panelOff = new THREE.Vector3(-hingeSign * w / 2, 0, th / 2);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    const local = new THREE.Vector3(sx * w / 2, sy * h / 2, sz * th / 2).add(panelOff).applyAxisAngle(ax, ang).add(pivotPos);
    local.applyQuaternion(q).add(pos);
    growBox(b, local);
  }
  return b;
}

// Lokalne (w układzie szafki) prostokąty koszy po otwarciu: rzut na X/Z (dla szafki na ścianie tylnej ry=0).
const basketDefs = (el) => {
  const sideSign = el.mechHingeSide === "right" ? -1 : 1;
  const mh = Number(el.height) || 624;
  const out = [];
  if (el.appliance === "lemans2") {
    for (const yy of [-mh * 0.24, mh * 0.24]) out.push({ cx: sideSign * 420, cz: 70, bw: 480, bd: 380, bh: 96, yy });
  } else if (el.appliance === "magic2-rear") {
    for (const yy of [-mh * 0.24, mh * 0.24]) out.push({ cx: sideSign * 400, cz: 60, bw: 460, bd: 380, bh: 96, yy });
  } else if (el.appliance === "magic2-front") {
    for (const yy of [-mh * 0.24, mh * 0.24]) out.push({ cx: 0, cz: 0, bw: 560, bd: 380, bh: 96, yy });
  }
  return out;
};

test("S277a: paleta i szablony — nowe warianty narożnej 128×60 (LeMans II, Magic Corner II) obok karuzeli 3/4", () => {
  const ty = kitchen.KITCHEN_TYPES;
  const kc = ty.find((t) => t.key === "corner-128");
  const kl = ty.find((t) => t.key === "corner-128-lemans");
  const km = ty.find((t) => t.key === "corner-128-magic");
  assert.ok(kc && kl && km, "3 warianty narożnej 128×60 w palecie");
  assert.equal(kc.kind, "szafka-narozna-128");
  assert.equal(kc.params.mech, "karuzela", "S233: karuzela 3/4 nadal domyślna");
  assert.equal(kl.kind, "szafka-narozna-128-lemans");
  assert.equal(km.kind, "szafka-narozna-128-magic");
  for (const t of [kl, km]) {
    assert.equal(t.zone, "base");
    assert.equal(t.w, 1280); assert.equal(t.h, 720); assert.equal(t.d, 600);
    assert.equal(t.params.armB, 600);
    assert.equal(t.params.doors, 1, "1 skrzydło + front stały (jak S233d)");
    assert.equal(t.front, "corner128");
  }
  // kolejność: warianty tuż za karuzelą, 900×900 nadal niżej (S233)
  assert.ok(ty.findIndex((t) => t.key === "corner-128-lemans") > ty.findIndex((t) => t.key === "corner-128"));
  assert.ok(ty.findIndex((t) => t.key === "corner-128-magic") < ty.findIndex((t) => t.key === "corner"));
  assert.equal(kitchen.AUTO_CORNER_KEY, "corner-128", "auto-narożna bez zmian: karuzela 3/4");
  assert.equal(templates.getTemplate("szafka-narozna-128-lemans").defaults.mech, "lemans");
  assert.equal(templates.getTemplate("szafka-narozna-128-magic").defaults.mech, "magic");
  for (const kind of ["szafka-narozna-128-lemans", "szafka-narozna-128-magic"]) {
    const tpl = templates.getTemplate(kind);
    assert.ok(tpl, "szablon " + kind);
    assert.ok(templates.TEMPLATE_CATEGORIES.find((c) => c.key === "kitchen").kinds.indexOf(kind) >= 0, "kategoria kitchen: " + kind);
    assert.equal(templates.templateCategory(kind), "kitchen");
    assert.ok(templates.KITCHEN_LEG_KINDS.indexOf(kind) >= 0, "nóżki kuchenne: " + kind);
  }
  // generateFor: LeMans II → lemans2; Magic Corner II → magic2-rear + magic2-front (bez karuzeli)
  const defL = Object.assign({}, templates.getTemplate("szafka-narozna-128-lemans").defaults, { materialId: "m-sonoma18" });
  const eL = templates.generateFor("szafka-narozna-128-lemans", defL);
  assert.ok(eL.some((e) => e.appliance === "lemans2"), "LeMans II: element lemans2");
  assert.ok(!eL.some((e) => e.appliance === "carousel"), "LeMans II: bez karuzeli");
  const defM = Object.assign({}, templates.getTemplate("szafka-narozna-128-magic").defaults, { materialId: "m-sonoma18" });
  const eM = templates.generateFor("szafka-narozna-128-magic", defM);
  assert.ok(eM.some((e) => e.appliance === "magic2-rear") && eM.some((e) => e.appliance === "magic2-front"), "Magic Corner II: kosz tylny + przedni");
  assert.ok(!eM.some((e) => e.appliance === "carousel"));
  // i18n PL/EN + parytet
  for (const k of ["tpl.corner128Lemans", "tpl.corner128Magic", "kt.type.corner128Lemans", "kt.short.corner128Lemans", "kt.type.corner128Magic", "kt.short.corner128Magic", "kt.mech.lemans2", "kt.mech.magic2", "kt.mechHintLemans2", "kt.mechHintMagic2", "n.lemans2", "n.magic2Rear", "n.magic2Front"]) {
    assert.ok(i18n.tIn(k, "pl") !== k && i18n.tIn(k, "en") !== k, "brak tłumaczenia " + k);
  }
  assert.match(i18n.tIn("tpl.corner128Lemans", "pl"), /LeMans II/);
  assert.match(i18n.tIn("tpl.corner128Magic", "en"), /Magic Corner II/);
  const parity = i18n.checkI18nParity();
  assert.equal(parity.ok, true, "parytet i18n: pl=" + parity.missingInPl.join(",") + " en=" + parity.missingInEn.join(","));
  // szukajka palety
  assert.ok(kitchen.filterKitchenTypes("lemans").some((t) => t.key === "corner-128-lemans"));
  assert.ok(kitchen.filterKitchenTypes("magic").some((t) => t.key === "corner-128-magic"));
  assert.ok(kitchen.filterKitchenTypes("2 osie").some((t) => t.key === "corner-128-lemans"));
  assert.ok(kitchen.filterKitchenTypes("karuzela").some((t) => t.key === "corner-128"));
  // kreator: wybór mechanizmu dla narożnej 128×60 (panel boczny)
  const src = kitchenSource();
  assert.ok(src.includes("isCorner128Kind(tp.kind)"), "kreator: mechanizm dla rodziny 128");
  assert.ok(src.includes("isCorner128Kind"), "kreator: helper rodziny 128");
});

test("S277b: LeMans II w narożnej 128×60 — 2 osie (obrót 90° + wysuw 480 mm), pełny kosz poza korpusem, BOM/lista zakupów", () => {
  setup(mkRun("r-back", "back", 2960, [
    { id: "c1", type: "corner-128-lemans", width: 1280, height: 720, depth: 600 },
    { id: "s1", type: "sink", width: 800, height: 720, depth: 560 }
  ]));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const g = groupOf("szafka-narozna-128-lemans");
  assert.ok(g, "grupa narożnej 128 LeMans");
  assert.equal(g.assembly.params.mech, "lemans");
  assert.equal(g.assembly.params.armA, 1280);
  assert.equal(g.assembly.params.armB, 600);
  const els = elsIn(g);
  const door = els.find((e) => e.type === "door");
  const lem = els.find((e) => e.type === "appliance" && e.appliance === "lemans2");
  assert.ok(door && lem, "skrzydło + mechanizm lemans2");
  assert.ok(els.every((e) => e.appliance !== "carousel"), "bez karuzeli 3/4");
  assert.equal(lem.mechAngle, 90, "obrót ~90°");
  assert.equal(lem.mechHingeSide, door.hingeSide, "strona mechanizmu = strona skrzydła");
  assert.equal(lem.mechTravel, 480, "wysuw 480 mm");
  assert.equal(lem.noCollide, true, "mechanizm nie wpada w kolizje DRC");
  const mi = meshInfo(lem);
  assert.equal(mi.post, 1, "słupek obrotu");
  assert.deepEqual(mi.baskets, [1, 2], "2 poziomy koszy");
  assert.ok(mi.meshes >= 20, "pełna geometria koszy (" + mi.meshes + " meshy)");
  // dwie osie w animacji: obrót wg otwarcia (0.5 → 60°), wysuw dopiero po otwarciu skrzydła (0.5 → 0, 1 → 480)
  const p0 = scene.cornerMechanismPose(lem, 0);
  const p5 = scene.cornerMechanismPose(lem, 0.5);
  const p1 = scene.cornerMechanismPose(lem, 1);
  assert.ok(Math.abs(p0.rotateY) < 1e-9 && Math.abs(p0.translateZ) < 1e-9, "zamknięte: 0");
  assert.ok(Math.abs(Math.abs(p5.rotateY) - Math.PI * 60 / 180) < 1e-6, "0.5 otwarcia = 60° obrotu");
  assert.equal(p5.translateZ, 0, "wysuw startuje po obróceniu (0.5 → 0)");
  assert.ok(Math.abs(Math.abs(p1.rotateY) - Math.PI / 2) < 1e-6, "pełne otwarcie = 90°");
  assert.equal(p1.translateZ, 480, "pełny wysuw 480 mm");
  // pozycja koszy w stanie otwartym: cały kosz poza korpusem (>0.4 m), w strefie otwartego skrzydła
  const frontZ = door.transform.z + door.thickness / 2;
  const doorX0 = door.transform.x - door.width / 2, doorX1 = door.transform.x + door.width / 2;
  for (const b of basketDefs(lem)) {
    const box = basketWorldBox(lem, 1, b);
    assert.ok(box.minZ > frontZ, "kosz cały przed korpusem (minZ " + box.minZ.toFixed(0) + " > front " + frontZ.toFixed(0) + ")");
    assert.ok(box.maxZ - frontZ > 400, "wysunięcie kosza > 0.4 m poza korpus (" + ((box.maxZ - frontZ).toFixed(0)) + " mm)");
    assert.ok((box.minZ + box.maxZ) / 2 > frontZ, "środek kosza przed korpusem");
    assert.ok(box.minX >= doorX0 && box.maxX <= doorX1, "kosz w świetle skrzydła (" + box.minX.toFixed(0) + ".." + box.maxX.toFixed(0) + ")");
    // brak kolizji z otwartym skrzydłem (110°) i z sąsiednią szafką (zlew)
    const db = doorOpenWorldBox(door, 110);
    assert.ok(!boxesOverlap(box, db), "brak kolizji kosza z otwartym skrzydłem");
    for (const x of store.state.elements) {
      if (!x.groupId || x.groupId === g.id) continue;
      if (x.type !== "panel" && x.type !== "door") continue;
      assert.ok(!boxesOverlap(box, panelWorldBox(x)), "brak kolizji kosza z sąsiednią szafką (" + (x.name || x.type) + ")");
    }
  }
  // BOM / wycena / lista zakupów: komplet LeMans (nie karuzela)
  const b = bom.computeBOM();
  assert.equal(b.hardware.lemans_128, 1, "BOM: LeMans 128×60 (1 kpl.)");
  assert.equal(b.hardware.lemans || 0, 0, "BOM: brak LeMans 900");
  assert.equal(b.hardware.karuzela34_128 || 0, 0, "BOM: zero karuzeli");
  const fit = fitOf("lemans_128");
  assert.ok(fit && /LeMans/.test(fit.name) && fit.qty === 1, "wycena: LeMans 128");
  assert.match(bom.bomHTML(false), /LeMans 128×60/, "BOM HTML: LeMans 128×60");
  const shopTxt = shopping.computeShopping().groups.map((gr) => gr.items.map((x) => x.name + " " + x.sku).join(" | ")).join(" | ");
  assert.match(shopTxt, /LeMans/, "lista zakupów: LeMans");
  assert.equal(hardwareSku("lemans_128"), "blum-lemans-128");
  assert.ok(pricing.PRICES.hardware.lemans_128 > 0);
  // zapis projektu (JSON) i odczyt: wariant zgodny wstecz
  assert.ok(templates.generateFor("szafka-narozna-128", { materialId: "m-sonoma18", armA: 1280, armB: 600, height: 720, depth: 600, thickness: 18, legsOn: false }).some((e) => e.appliance === "carousel"), "stara 128×60 bez mech = karuzela 3/4 (S233)");
});

test("S277c: Magic Corner II w narożnej 128×60 — kosz przedni wysuwany + tylny obracany ~90° i wysuwany; 2 kosze poza korpusem", () => {
  setup(mkRun("r-back", "back", 2960, [
    { id: "c1", type: "corner-128-magic", width: 1280, height: 720, depth: 600 },
    { id: "d1", type: "drawers", width: 600, height: 720, depth: 560 }
  ]));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const g = groupOf("szafka-narozna-128-magic");
  assert.ok(g, "grupa narożnej 128 Magic");
  assert.equal(g.assembly.params.mech, "magic");
  const els = elsIn(g);
  const door = els.find((e) => e.type === "door");
  const rear = els.find((e) => e.type === "appliance" && e.appliance === "magic2-rear");
  const front = els.find((e) => e.type === "appliance" && e.appliance === "magic2-front");
  assert.ok(door && rear && front, "skrzydło + kosz tylny + kosz przedni");
  assert.equal(rear.mechAngle, 90);
  assert.equal(rear.mechTravel, 480);
  assert.equal(front.cargoTravel, 480);
  assert.equal(rear.mechHingeSide, door.hingeSide);
  const mib = meshInfo(rear), mif = meshInfo(front);
  assert.equal(mib.post, 1, "słupek kosza tylnego");
  assert.deepEqual(mib.baskets, [1, 2], "2 poziomy kosza tylnego");
  assert.deepEqual(mif.baskets, [1, 2], "2 poziomy kosza przedniego");
  assert.ok(mib.meshes >= 18 && mif.meshes >= 18, "pełna geometria koszy drucianych");
  // animacja: tylny obraca ~90° i wysuwa 480; przedni tylko wysuwa 480
  const rb = scene.cornerMechanismPose(rear, 1), rf = scene.cornerMechanismPose(front, 1);
  assert.ok(Math.abs(Math.abs(rb.rotateY) - Math.PI / 2) < 1e-6, "tylny obraca się o 90°");
  assert.equal(rb.translateZ, 480, "tylny wjeżdża na prowadnicę (480 mm)");
  assert.equal(rf.rotateY, 0, "przedni bez obrotu");
  assert.equal(rf.translateZ, 480, "przedni wysuw 480 mm");
  assert.equal(scene.cornerMechanismPose(front, 0.5).translateZ, 240, "przedni: połowa otwarcia = 240 mm");
  const frontZ = door.transform.z + door.thickness / 2;
  const doorX0 = door.transform.x - door.width / 2, doorX1 = door.transform.x + door.width / 2;
  const db = doorOpenWorldBox(door, 110);
  for (const [el, label] of [[rear, "tylny"], [front, "przedni"]]) {
    for (const b of basketDefs(el)) {
      const box = basketWorldBox(el, 1, b);
      assert.ok(box.minZ > frontZ, label + ": kosz cały przed korpusem");
      assert.ok(box.maxZ - frontZ > 400, label + ": wysunięcie > 0.4 m poza korpus (" + ((box.maxZ - frontZ).toFixed(0)) + " mm)");
      assert.ok((box.minZ + box.maxZ) / 2 > frontZ, label + ": środek kosza przed korpusem");
      assert.ok(box.minX >= doorX0 && box.maxX <= doorX1, label + ": kosz w świetle skrzydła");
      assert.ok(!boxesOverlap(box, db), label + ": brak kolizji z otwartym skrzydłem");
      for (const x of store.state.elements) {
        if (!x.groupId || x.groupId === g.id) continue;
        if (x.type !== "panel" && x.type !== "door") continue;
        assert.ok(!boxesOverlap(box, panelWorldBox(x)), label + ": brak kolizji z sąsiednią szafką (" + (x.name || x.type) + ")");
      }
    }
  }
  // BOM: 1 kpl. Magic corner (mimo 2 elementów koszy), zero LeMans
  const b = bom.computeBOM();
  assert.equal(b.hardware.magicCorner_128, 1, "BOM: Magic corner 128×60 (1 kpl.)");
  assert.equal(b.hardware.magicCorner || 0, 0, "BOM: brak Magic corner 900");
  assert.equal(b.hardware.lemans_128 || 0, 0);
  assert.equal(b.hardware.karuzela34_128 || 0, 0);
  const fit = fitOf("magicCorner_128");
  assert.ok(fit && /Magic corner/.test(fit.name) && fit.qty === 1);
  assert.match(bom.bomHTML(false), /Magic corner 128×60/);
});

test("S277d: U (3 ciągi) — narożna 128 LeMans + Magic Corner II na obu narożnikach; kosze po otwarciu nie wchodzą w sąsiednie szafki ani skrzydła", () => {
  resetStore(store); resetStorage(); i18n.setLang("pl");
  store.setRoom({ width: 3000, height: 2500, depth: 4000 });
  const mk = (id, wall, wl, items, offset) => Object.assign(mkRun(id, wall, wl, items, offset), { blatMode: "pieces" });
  kitchen.setKitchenRun(mk("r-left", "left", 3960, [
    { id: "cL", type: "corner-128-magic", width: 1280, height: 720, depth: 600 },
    { id: "s1", type: "sink", width: 800, height: 720, depth: 560 }
  ], 0));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const back = kitchen.addKitchenRun({ wall: "back" }); back.id = "r-back";
  assert.equal(back.offset, 600, "tylny ciąg odsunięty o 600 (armB narożnej 128)");
  back.items.push({ id: "bd1", type: "drawers", width: 600, height: 720, depth: 560 }, { id: "bb1", type: "base-door", width: 600, height: 720, depth: 560 });
  const right = kitchen.addKitchenRun({ wall: "right" }); right.id = "r-right";
  right.items.push({ id: "rb1", type: "base-door", width: 600, height: 720, depth: 560 }, { id: "rb2", type: "drawers", width: 600, height: 720, depth: 560 }, { id: "cR", type: "corner-128-lemans", width: 1280, height: 720, depth: 600 });
  right.offset = 3960 - 2480;
  for (const rid of ["r-left", "r-back", "r-right"]) { kitchen.setActiveKitchenRun(rid); kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false }); }
  const gL = groupOf("szafka-narozna-128-magic"), gR = groupOf("szafka-narozna-128-lemans");
  assert.ok(gL && gR, "oba narożniki w 3D (Magic na lewym, LeMans na prawym)");
  const b = bom.computeBOM();
  assert.equal(b.hardware.magicCorner_128, 1, "BOM: 1× Magic corner 128×60");
  assert.equal(b.hardware.lemans_128, 1, "BOM: 1× LeMans 128×60");
  assert.equal(b.hardware.karuzela34_128 || 0, 0, "BOM: zero karuzeli (nie auto-karuzela)");
  // dla każdego narożnika: otwarte kosze nie kolidują z żadną płytą/skrzydłem innej grupy ani z własnym skrzydłem
  for (const g of [gL, gR]) {
    const els = elsIn(g);
    const door = els.find((e) => e.type === "door");
    const mechs = els.filter((e) => e.type === "appliance" && (e.appliance === "lemans2" || e.appliance === "magic2-rear" || e.appliance === "magic2-front"));
    assert.ok(mechs.length >= 1, "mechanizm w grupie " + g.kitchenKind);
    const db = doorOpenWorldBox(door, 110);
    const others = store.state.elements.filter((x) => x.groupId && x.groupId !== g.id && (x.type === "panel" || x.type === "door"));
    for (const m of mechs) {
      for (const bd of basketDefs(m)) {
        const box = basketWorldBox(m, 1, bd);
        assert.ok(box.minY > 0, "kosz nad podłogą");
        assert.ok(!boxesOverlap(box, db), g.kitchenKind + ": brak kolizji z otwartym skrzydłem");
        for (const x of others) assert.ok(!boxesOverlap(box, panelWorldBox(x)), g.kitchenKind + ": brak kolizji z sąsiednią szafką (" + (x.name || x.type) + ")");
      }
    }
  }
});
