// S233/S233b: narożniki kuchenne jak IKEA METOD — narożna 128×60 z karuzelą 3/4, ślepy narożnik 68×56,
// mechanizmy LeMans / Magic corner w narożnej 900×900 (BOM, okucia, 3D, wiercenia, animacja drzwi).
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
import * as drilling from "../../public/js/drilling.js";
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
function meshInfo(el) {
  const g = new THREE.Group();
  applianceGroup(el, g);
  const out = { meshes: 0, post: 0, trays: [], baskets: [] };
  g.traverse((o) => {
    if (!o.isMesh) return;
    out.meshes++;
    if (o.userData.carouselPost || o.userData.lemansPost || o.userData.magicPost) out.post++;
    if (o.userData.carouselTray) out.trays.push(o.userData.carouselTray);
    if (o.userData.carouselBasket || o.userData.lemansBasket || o.userData.magicBasket) out.baskets.push(o.userData.carouselBasket || o.userData.lemansBasket || o.userData.magicBasket);
  });
  out.trays.sort((a, b) => a - b);
  return out;
}
const fitOf = (key) => (bom.pricingTotals().fitItems || []).find((x) => x.key === key) || null;

test("S233a: KITCHEN_TYPES — narożna 128×60 z karuzelą 3/4 i ślepy narożnik 68×56 (paleta, ikony, i18n PL/EN)", () => {
  const c128 = kitchen.KITCHEN_TYPES.find((t) => t.key === "corner-128");
  assert.ok(c128, "corner-128 w palecie kreatora");
  assert.equal(c128.kind, "szafka-narozna-128");
  assert.equal(c128.zone, "base");
  assert.equal(c128.w, 1280);
  assert.equal(c128.h, 720);
  assert.equal(c128.d, 600);
  assert.equal(c128.params.mech, "karuzela");
  assert.equal(c128.params.doors, 1, 'S233d: narożna 128×60 ma JEDNO skrzydło (drugi bok = front stały)');
  assert.equal(c128.params.armB, 600);
  assert.ok(c128.icon && c128.icon.length >= 1, "ikona kafelka");
  assert.match(i18n.tIn("kt.type.corner128", "pl"), /Narożna 128×60.*karuzela 3\/4/);
  assert.match(i18n.tIn("kt.type.corner128", "en"), /Corner 128×60.*carousel 3\/4/);
  assert.ok(i18n.tIn("kt.short.corner128", "pl") !== "kt.short.corner128" && i18n.tIn("kt.short.corner128", "en") !== "kt.short.corner128");

  const blind = kitchen.KITCHEN_TYPES.find((t) => t.key === "blind-68");
  assert.ok(blind, "blind-68 w palecie kreatora");
  assert.equal(blind.kind, "szafka-slepy");
  assert.equal(blind.w, 680);
  assert.equal(blind.h, 720);
  assert.equal(blind.d, 560);
  assert.equal(blind.params.armB, 560);
  assert.equal(blind.params.doors, 1);
  assert.match(i18n.tIn("kt.type.blind68", "pl"), /Ślepy narożnik 68×56/);
  assert.match(i18n.tIn("kt.type.blind68", "en"), /Blind corner 68×56/);
  assert.ok(blind.icon && blind.icon.length >= 1, "ikona kafelka");

  // wyszukiwarka palety: po polsku bez diakrytyków i po angielsku
  assert.ok(kitchen.filterKitchenTypes("karuzela").some((t) => t.key === "corner-128"), "szukajka: karuzela");
  assert.ok(kitchen.filterKitchenTypes("slepy").some((t) => t.key === "blind-68"), "szukajka: slepy");
  assert.ok(kitchen.filterKitchenTypes("carousel").some((t) => t.key === "corner-128"), "szukajka: carousel");

  // S233c: 128×60 to domyślna narożna w palecie; 900×900 przeniesiona niżej jako opcja zaawansowana
  const idx128 = kitchen.KITCHEN_TYPES.findIndex((t) => t.key === "corner-128");
  const idx900 = kitchen.KITCHEN_TYPES.findIndex((t) => t.key === "corner");
  assert.ok(idx128 >= 0 && idx900 > idx128, "128×60 przed 900×900 w palecie (900 niżej)");
  assert.equal(kitchen.KITCHEN_TYPES[idx900].advanced, true, "900×900 oznaczona jako opcja zaawansowana");
  assert.match(i18n.tIn("kt.type.corner", "pl"), /900×900.*zaawansowan/i);
  assert.match(i18n.tIn("kt.type.corner", "en"), /900×900.*advanced/i);
  assert.ok(i18n.tIn("kt.corner900Note", "pl") !== "kt.corner900Note" && i18n.tIn("kt.corner900Note", "en") !== "kt.corner900Note", "opis: 900×900 zajmuje róg 900×900");
  assert.equal(kitchen.AUTO_CORNER_KEY, "corner-128");
  // szablony (picker mebli) i etykiety
  assert.ok(templates.getTemplate("szafka-narozna-128"), "szablon szafka-narozna-128");
  assert.ok(templates.getTemplate("szafka-slepy"), "szablon szafka-slepy");
  assert.ok(templates.TEMPLATE_CATEGORIES.find((c) => c.key === "kitchen").kinds.indexOf("szafka-narozna-128") >= 0);
  assert.ok(templates.TEMPLATE_CATEGORIES.find((c) => c.key === "kitchen").kinds.indexOf("szafka-slepy") >= 0);
  assert.equal(i18n.tIn("tpl.corner128", "pl") !== "tpl.corner128", true);

  // i18n: mechanizmy i okucia
  for (const k of ["kt.mech", "kt.mech.none", "kt.mech.karuzela", "kt.mech.lemans", "kt.mech.magic", "kt.mechHintKaruzela", "kt.blindMask", "hw.karuzela34", "hw.lemans", "hw.magicCorner", "prices.hw.karuzela34", "prices.hw.lemans", "prices.hw.magicCorner", "shop.item.karuzela34", "shop.item.lemans", "shop.item.magicCorner", "n.karuzela34", "n.lemans", "n.magicCorner", "n.blindPanel"]) {
    assert.ok(i18n.tIn(k, "pl") !== k && i18n.tIn(k, "en") !== k, "brak tłumaczenia " + k);
  }
  const parity = i18n.checkI18nParity();
  assert.equal(parity.ok, true, "parytet i18n PL/EN: pl=" + parity.missingInPl.join(",") + " en=" + parity.missingInEn.join(","));
});

test("S233b: narożna 128×60 — korpus 1280×600, 1 skrzydło ~640 + front stały, karuzela 3/4 (słupek + 2 półki z koszami) w 3D", () => {
  setup(mkRun("r-left", "left", 3960, [{ id: "c128", type: "corner-128", width: 1280, height: 720, depth: 600 }, { id: "s1", type: "sink", width: 800, height: 720, depth: 560 }]));
  const it = kitchen.getKitchenRun().items[0];
  assert.equal(it.armB, 600, "domyślne drugie ramię narożnej 128 = 600 (głębokość)");
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const g = groupOf("szafka-narozna-128");
  assert.ok(g, "grupa narożnej 128×60 w projekcie");
  assert.equal(g.assembly.params.armA, 1280);
  assert.equal(g.assembly.params.armB, 600);
  assert.equal(g.assembly.params.depth, 600);
  const els = elsIn(g);
  const panels = els.filter((e) => e.type === "panel");
  const sides = panels.filter((e) => /^Bok /.test(e.name));
  assert.equal(sides.length, 2);
  assert.ok(sides.every((p) => p.width === 582 && p.height === 720), "boki korpusu 582 (600 - skrzydło 18: płyta wpuszczona, front licuje z 600)");
  const back = panels.find((e) => /^Tył/.test(e.name));
  assert.equal(back.thickness, 3, "S592 K-18: plecy MDF 3 mm (była płyta 18 mm)");
  assert.equal(back.materialId, 'm-mdf3');
  assert.equal(back.width, 1280, "plecy MDF pełne 1280 (pakowane z tyłu korpusu)");
  assert.equal(back.height, 720);
  const doors = els.filter((e) => e.type === "door");
  assert.equal(doors.length, 1, "S233d: JEDNO skrzydło ~640 (drugie skrzydło usunięte)");
  assert.ok(Math.abs(doors[0].width - 640) <= 6 && doors[0].height === 714, "skrzydło ~640×714");
  assert.equal(doors[0].hingeSide, "left", "zawias na zewnętrznym końcu skrzydła (narożna na początku lewego ciągu → skrzydło od strony pokoju = lewe)");
  assert.ok(doors[0].hingeCount >= 2, "zawiasy standard (2+ na skrzydło)");
  assert.ok(doors[0].doorType !== "pullout" && doors[0].doorType !== "sliding", "skrzydło na zawiasach (otwierane)");
  // druga połowa frontu = stały front (panel maskujący) — bez drzwi, zawiasów i uchwytu
  const fixed = els.find((e) => e.type === "panel" && /Front stały/.test(e.name || ""));
  assert.ok(fixed, "S233d: front stały na drugiej połowie (drugi bok bez drzwi)");
  assert.ok(Math.abs(fixed.width - 640) <= 6 && fixed.height === 714, "front stały ~640×714");
  assert.ok(fixed.hingeCount == null && fixed.handle == null, "front stały: bez zawiasów i bez uchwytu");
  assert.equal(els.filter((e) => e.type === "door").length + els.filter((e) => e.type === "panel" && /Front stały/.test(e.name || "")).length, 2, "front narożnej: 1 skrzydło + 1 front stały");
  assert.equal(els.filter((e) => e.type === "leg").length, 6, "6 nóżek regulowanych (1280 szerokości)");
  // karuzela: słupek + 2 półki obrotowe 3/4 + kosze
  const car = els.find((e) => e.type === "appliance" && e.appliance === "carousel");
  assert.ok(car, "element karuzeli 3/4 w 3D");
  assert.equal(car.mechAngle, 70);
  const mi = meshInfo(car);
  assert.equal(mi.post, 1, "karuzela ma słupek centralny");
  assert.deepEqual(mi.trays, [1, 2], "karuzela ma 2 półki obrotowe");
  assert.ok(mi.baskets.length >= 6, "kosze na obu półkach (3 na poziom)");
  assert.ok(mi.meshes >= 10, "pełna geometria karuzeli (" + mi.meshes + " meshy)");
  // karuzela mieści się w korpusie 1280×600 (środek = słupek w narożniku)
  assert.ok(car.width <= 560 && car.depth <= 560, "średnica karuzeli mieści się w głębokości 600");
  // blat narożny w rozmiarze szafki (1280×600)
  const cor = (store.state.groups || []).find((x) => x && x.kitchenPart === "countertop" && x.kitchenCorner);
  assert.ok(cor, "blat narożny przy narożnej 128×60");
  const ct = store.state.elements.find((e) => e.groupId === cor.id && e.isCountertop);
  assert.equal(ct.width, 1280);
  assert.equal(ct.height, 600);
  // BOM: płyty + okucia (karuzela 3/4 900) + wycena
  const b = bom.computeBOM();
  assert.equal(b.hardware.karuzela34_128, 1, "BOM: Karuzela 3/4 128×60 (1 kpl.; S582 K-12)");
  assert.equal(b.hardware.karuzela34 || 0, 0, "BOM: brak karuzeli 900");
  assert.equal(b.hardware.lemans || 0, 0);
  assert.ok(b.rows.some((r) => r.w === 1280 && r.h === 720 && r.t === 3 && /MDF 3 mm/.test(r.mat)), "BOM: plecy MDF 1280×720×3 (było 1244×684×18)");
  assert.equal(b.rows.filter((r) => r.kind === "Drzwi (Płyta)" && /^Drzwi$/.test(r.name || "")).length >= 1, true, "BOM: 1 skrzydło narożnej");
  assert.ok(b.rows.some((r) => /Front stały/.test(r.name || "") && r.kind === "Płyta"), "BOM: front stały narożnej w płytach");
  assert.ok(pricing.PRICES.hardware.karuzela34_128 > 0, "cena karuzeli 128 w cenniku");
  assert.equal(hardwareSku("karuzela34_128"), "karuzela-3-4-128");
  const fit = fitOf("karuzela34_128");
  assert.ok(fit, "pozycja wyceny: Karuzela 3/4");
  assert.match(fit.name, /Karuzela 3\/4/);
  assert.equal(fit.qty, 1);
  assert.equal(fit.unitPrice, pricing.PRICES.hardware.karuzela34_128);
  const html = bom.bomHTML(false);
  assert.match(html, /Karuzela 3\/4 128×60/, "BOM HTML: Karuzela 3/4 128×60");
  const shopTxt = shopping.computeShopping().groups.map((gr) => gr.items.map((x) => x.name + ' ' + x.sku).join(' | ')).join(' | ');
  assert.match(shopTxt, /Karuzela 3\/4/, "lista zakupów zawiera karuzelę");
  assert.match(shopTxt, /karuzela-3-4-128/, "lista zakupów: SKU karuzeli 128");
});

test("S233c: narożna 900×900 z mechanizmem LeMans — 2 kosze łyżkowe na ramionach, obrót z drzwiami ~100°", () => {
  setup(mkRun("r-left", "left", 3960, [{ id: "c1", type: "corner", width: 900, height: 720, depth: 560, armB: 900, mech: "lemans" }]));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const g = groupOf("szafka-narozna");
  assert.ok(g, "grupa narożnej 900");
  const els = elsIn(g);
  const lem = els.find((e) => e.type === "appliance" && e.appliance === "lemans");
  assert.ok(lem, "mechanizm LeMans w 3D");
  assert.equal(lem.mechAngle, 100, "kosze obracają się o ~100°");
  assert.equal(lem.mechHingeSide, "left");
  const door = els.find((e) => e.type === "door");
  assert.equal(door.hingeSide, "left");
  assert.ok(Math.abs(lem.transform.ry - door.transform.ry) < 1e-6, "oś mechanizmu = oś skrzydła (45°)");
  // oś obrotu = zawias skrzydła
  // oś zawiasu jak w scenie: pivot w odległości width/2 od środka skrzydła, na wewnętrznej ściance (-thickness/2)
  const qd = new THREE.Quaternion().setFromEuler(new THREE.Euler(door.transform.rx || 0, door.transform.ry || 0, door.transform.rz || 0, "XYZ"));
  const hoff = new THREE.Vector3(-door.width / 2, 0, -door.thickness / 2).applyQuaternion(qd);
  assert.ok(Math.abs(lem.transform.x - (door.transform.x + hoff.x)) < 0.5 && Math.abs(lem.transform.z - (door.transform.z + hoff.z)) < 0.5, "pivot LeMans w osi zawiasu drzwi (" + (door.transform.x + hoff.x).toFixed(1) + "," + (door.transform.z + hoff.z).toFixed(1) + ") vs (" + lem.transform.x.toFixed(1) + "," + lem.transform.z.toFixed(1) + ")");
  const mi = meshInfo(lem);
  assert.equal(mi.post, 1, "słupek/ramię obrotowe");
  assert.deepEqual(mi.baskets.sort((a, b) => a - b), [1, 2], "LeMans: 2 kosze łyżkowe");
  assert.ok(mi.meshes >= 16, "kosze druciane (dna, obwody, pręty) — " + mi.meshes + " meshy");
  // BOM + cennik + lista zakupów
  const b = bom.computeBOM();
  assert.equal(b.hardware.lemans, 1, "BOM: LeMans 900 (1 kpl.)");
  assert.equal(b.hardware.karuzela34 || 0, 0);
  assert.ok(pricing.PRICES.hardware.lemans > 0);
  assert.equal(hardwareSku("lemans"), "blum-lemans");
  const fit = fitOf("lemans");
  assert.ok(fit && /LeMans/.test(fit.name), "pozycja wyceny: LeMans 900");
  assert.equal(fit.unitPrice, pricing.PRICES.hardware.lemans);
  assert.match(bom.bomHTML(false), /LeMans 900/);
  const shopTxt = shopping.computeShopping().groups.map((gr) => gr.items.map((x) => x.name).join(' | ')).join(' | ');
  assert.match(shopTxt, /LeMans/, "lista zakupów: LeMans");
  // animacja: otwarcie drzwi 1 → obrót mechanizmu o 100° (-, bo zawias lewy), zamknięcie → 0
  const pose = scene.cornerMechanismPose(lem, 1);
  assert.ok(Math.abs(pose.rotateY + Math.PI * 100 / 180) < 1e-6, "obrót -100° przy otwarciu (zawias lewy)");
  assert.ok(Math.abs(scene.cornerMechanismPose(lem, 0.5).rotateY + Math.PI * 50 / 180) < 1e-6, "połowa otwarcia = 50°");
  assert.ok(Math.abs(scene.cornerMechanismPose(lem, 0).rotateY) < 1e-9, "zamknięte drzwi = mechanizm w spoczynku");
  // wiercenia: bez Ø35 w boku (miseczki tylko w skrzydłach)
  const dm = drilling.computeDrilling(store.state.elements, null, { groups: store.state.groups });
  const byId = new Map(store.state.elements.map((e) => [e.id, e]));
  const cups = [];
  Object.keys(dm).forEach((id) => { (dm[id].whole || []).forEach((h) => { if (h.type === "hinge-cup") cups.push(byId.get(id)); }); });
  assert.ok(cups.length >= 2, "miseczki Ø35 na zawiasach skrzydeł");
  assert.ok(cups.every((e) => e && e.type === "door"), "Ø35 tylko w drzwiach — żadna miseczka w boku/półce");
  assert.ok(els.filter((e) => e.type === "panel").every((p) => !(dm[p.id] && (dm[p.id].whole || []).some((h) => h.type === "hinge-cup"))), "boki i półki bez Ø35");
});

test("S233d: Magic corner — 2 kosze (przedni wysuwany + tylny obracający się), BOM i animacja", () => {
  setup(mkRun("r-left", "left", 3960, [{ id: "c1", type: "corner", width: 900, height: 720, depth: 560, armB: 900, mech: "magic" }]));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const g = groupOf("szafka-narozna");
  const els = elsIn(g);
  const back = els.find((e) => e.type === "appliance" && e.appliance === "magic-corner");
  const front = els.find((e) => e.type === "appliance" && e.appliance === "magic-front");
  assert.ok(back, "Magic corner: tylny kosz (obrotowy)");
  assert.ok(front, "Magic corner: przedni kosz (wysuwany)");
  assert.equal(back.mechAngle, 90);
  assert.equal(front.cargoTravel, 420, "wysuw przedniego kosza 420 mm");
  const mib = meshInfo(back), mif = meshInfo(front);
  assert.equal(mib.post, 1);
  assert.deepEqual(mib.baskets, [1], "tylny kosz");
  assert.deepEqual(mif.baskets, [2], "przedni kosz");
  assert.ok(mib.meshes >= 8 && mif.meshes >= 8, "pełne kosze druciane");
  const b = bom.computeBOM();
  assert.equal(b.hardware.magicCorner, 1, "BOM: Magic corner 900 (1 kpl., mimo 2 elementów koszy)");
  assert.equal(b.hardware.lemans || 0, 0);
  assert.equal(hardwareSku("magicCorner"), "blum-magic-corner");
  const fit = fitOf("magicCorner");
  assert.ok(fit && /Magic corner/.test(fit.name), "pozycja wyceny: Magic corner 900");
  assert.equal(fit.qty, 1);
  assert.match(bom.bomHTML(false), /Magic corner 900/);
  // animacja: tylny obraca się z drzwiami (90°), przedni wysuwa się (+420 mm)
  const pb = scene.cornerMechanismPose(back, 1);
  assert.ok(Math.abs(pb.rotateY + Math.PI / 2) < 1e-6, "tylny kosz obraca się o 90°");
  const pf = scene.cornerMechanismPose(front, 1);
  assert.equal(pf.rotateY, 0);
  assert.equal(pf.translateZ, 420);
  assert.equal(scene.cornerMechanismPose(front, 0.5).translateZ, 210);
});

test("S233e: ślepy narożnik 68×56 — korpus 680×560 z drzwiami 680 albo panelem maskującym, wpina się w róg (560)", () => {
  setup(mkRun("r-left", "left", 3960, [{ id: "b1", type: "blind-68", width: 680, height: 720, depth: 560 }, { id: "s1", type: "sink", width: 800, height: 720, depth: 560 }]));
  const it = kitchen.getKitchenRun().items[0];
  assert.equal(it.armB, 560, "domyślne ramię ślepego narożnika 560");
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const g = groupOf("szafka-slepy");
  assert.ok(g, "grupa ślepego narożnika");
  assert.equal(g.assembly.params.armA, 680);
  assert.equal(g.assembly.params.armB, 560);
  const els = elsIn(g);
  const side = els.find((e) => e.type === "panel" && /^Bok /.test(e.name));
  assert.equal(side.width, 560, "bok 560 (głębokość)");
  const door = els.find((e) => e.type === "door");
  assert.ok(door, "drzwi 680");
  assert.equal(door.width, 674, "front 680 - 6 mm szczeliny");
  assert.equal(door.height, 714);
  assert.equal(door.hingeSide, "right", "zawias od strony pokoju (prawy)");
  assert.ok(door.hingeCount >= 2);
  const shelf = els.find((e) => e.type === "panel" && /^Półka/.test(e.name));
  assert.ok(shelf, "półka w korpusie");
  assert.equal(els.filter((e) => e.type === "leg").length, 4, "4 nóżki");
  // blat narożny 680×560
  const cor = (store.state.groups || []).find((x) => x && x.kitchenPart === "countertop" && x.kitchenCorner);
  assert.ok(cor, "blat narożny ślepego narożnika");
  const ct = store.state.elements.find((e) => e.groupId === cor.id && e.isCountertop);
  assert.equal(ct.width, 680);
  assert.equal(ct.height, 560);

  // wariant z panelem maskującym: brak drzwi/uchwytów, jest płyta „Panel maskujący”
  resetStore(store); resetStorage(); i18n.setLang("pl");
  store.setRoom({ width: 3000, height: 2500, depth: 4000 });
  kitchen.setKitchenRun(mkRun("r-left", "left", 3960, [{ id: "b1", type: "blind-68", width: 680, height: 720, depth: 560, mask: true }]));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const g2 = groupOf("szafka-slepy");
  const els2 = elsIn(g2);
  assert.equal(els2.filter((e) => e.type === "door").length, 0, "panel maskujący zamiast drzwi");
  const mask = els2.find((e) => e.type === "panel" && /Panel maskujący/.test(e.name));
  assert.ok(mask, "panel maskujący w 3D");
  assert.equal(mask.width, 674);
  const b = bom.computeBOM();
  assert.ok(b.rows.some((r) => /Panel maskujący/.test(r.name || "")), "BOM: pozycja panel maskujący");
  assert.equal(b.hardware.hinge || 0, 0, "brak zawiasów przy panelu maskującym");
  assert.equal(b.hardware.legs, 4);

  // wpina się w róg: dodanie sąsiedniego ciągu odsuwa go o 560 (bez wstawiania 900×900)
  kitchen.addKitchenRun({ wall: "back" });
  const runs = kitchen.getKitchenRuns();
  assert.equal(runs.length, 2);
  assert.equal(runs[1].offset, 560, "nowy ciąg odsunięty o armB ślepego narożnika (560)");
  assert.equal(runs[0].items.filter((x) => x.type === "corner").length, 0, "auto-narożna 900 nie jest wstawiana, gdy jest ślepy narożnik");
});

test("S233f: kreator — narożna 128×60 wpina się w róg; auto-narożna w rogu = 128×60 (S233c), 900×900 tylko ręcznie", () => {
  // ręcznie wstawiona narożna 128×60 na początku lewego ciągu → drugi ciąg odsunięty o 600
  setup(mkRun("r-left", "left", 3960, [{ id: "c128", type: "corner-128", width: 1280, height: 720, depth: 600 }, { id: "s1", type: "sink", width: 800, height: 720, depth: 560 }]));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const back = kitchen.addKitchenRun({ wall: "back" });
  assert.ok(back, "dodano drugi ciąg");
  assert.equal(back.offset, 600, "odsunięcie nowego ciągu = armB narożnej 128 (600)");
  assert.equal(kitchen.getKitchenRuns()[0].items.filter((x) => x.type === "corner").length, 0, "nie dubluje narożnej 900");
  assert.equal(kitchen.getKitchenRuns()[0].items[0].type, "corner-128");
  // plan calej kuchni (L) ma narożną 128 przy styku
  const lay = kitchen.computeLayout(kitchen.getKitchenRuns()[0]);
  const first = lay.baseItems[0];
  assert.equal(first.x0, 0);
  assert.equal(first.x1, 1280);
  assert.equal(first.type.kind, "szafka-narozna-128");
  // S233c: auto-narożna przy „Dodaj kolejny ciąg” to narożna 128×60 z karuzelą (armB 600) — 900×900 nigdy nie jest wstawiana sama
  resetStore(store); resetStorage(); i18n.setLang("pl");
  store.setRoom({ width: 3000, height: 2500, depth: 4000 });
  kitchen.setKitchenRun(mkRun("r-left", "left", 3960, [{ id: "s1", type: "sink", width: 800, height: 720, depth: 560 }]));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const nb = kitchen.addKitchenRun({ wall: "back" });
  assert.equal(nb.offset, 600, "auto-narożna 128×60 → odsunięcie nowego ciągu 600");
  const auto = kitchen.getKitchenRuns()[0].items[0];
  assert.equal(auto.type, "corner-128", "w rogu staje narożna 128×60 (nie klocek 900)");
  assert.equal(auto.width, 1280);
  assert.equal(auto.depth, 600);
  assert.equal(auto.armB, 600);
  assert.equal(kitchen.getKitchenRuns()[0].items.filter((x) => x.type === "corner").length, 0, "900×900 nie jest wstawiana automatycznie");

  // rzut kreatora (elewacja 2D + plan L): narożna 128 z drzwiami 2×640 i zarysem karuzeli
  resetStore(store); resetStorage(); i18n.setLang("pl");
  store.setRoom({ width: 3000, height: 2500, depth: 4000 });
  kitchen.setKitchenRun(mkRun("r-left", "left", 3960, [{ id: "c128", type: "corner-128", width: 1280, height: 720, depth: 600 }, { id: "s1", type: "sink", width: 800, height: 720, depth: 560 }]));
  const svg = kitchen.buildElevationSVG(kitchen.computeLayout(kitchen.getKitchenRun()));
  assert.ok(svg.includes('data-type="corner-128"'), "elewacja 2D: kafelek narożnej 128");
  assert.ok(svg.includes('data-width="1280"'), "elewacja: szerokość 1280");
  assert.match(svg, /<circle[^>]*stroke-dasharray[^>]*>/, "elewacja: zarys karuzeli 3/4 (łuk)");
  const ov = kitchen.buildRunsOverviewSVG(kitchen.getKitchenRuns(), kitchen.getKitchenRun().id);
  assert.ok(ov.length > 500 && ov.includes("<svg"), "plan całej kuchni (L) w kreatorze");
  // panel boczny: pole mechanizmu + drugie ramię
  const m = kitchenSource();
  assert.ok(m.includes("'kt-sel-mech'"), "kreator: wybór mechanizmu narożnej");
  assert.ok(m.includes("'kt-sel-mask'"), "kreator: panel maskujący ślepego narożnika");
  assert.ok(kitchen.normalizePaletteText("Narożna 128").length > 0);
});

test("S233g: jedyne drzwi narożnej 128×60 się otwierają (zawiasy, animacja w scenie), karuzela się obraca", () => {
  setup(mkRun("r-left", "left", 3960, [{ id: "c128", type: "corner-128", width: 1280, height: 720, depth: 600 }]));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const g = groupOf("szafka-narozna-128");
  const els = elsIn(g);
  const doors = els.filter((e) => e.type === "door");
  assert.equal(doors.length, 1, "S233d: narożna 128 ma jedno skrzydło");
  for (const d of doors) {
    assert.ok(d.hingeCount > 0 && d.hingeCount >= 2, "drzwi narożnej 128 mają zawiasy (tylko 1 skrzydło)");
    assert.ok(d.hingeSide === "left" || d.hingeSide === "right");
    assert.ok(d.doorType !== "pullout" && d.doorType !== "sliding" && d.doorType !== "flap", "zwykłe skrzydło na zawiasach");
    d.open = 1;
    assert.equal(d.open, 1, "stan otwarcia drzwi (podwójny klik / pokaż wnętrze)");
  }
  const car = els.find((e) => e.appliance === "carousel");
  const src = read("public/js/scene.js");
  assert.ok(/doorPivots\.set\(el\.id, pivot\)/.test(src));
  assert.ok(src.includes("el.appliance === 'carousel' || el.appliance === 'lemans' || el.appliance === 'magic-corner' || el.appliance === 'magic-front'"), "scena: pivoty mechanizmów narożnej");
  assert.ok(src.includes("cornerMechanismPose(el, op)"), "scena: animacja mechanizmu wraz z drzwiami");
  assert.ok(src.includes("export function cornerMechanismPose"), "scena: czysta funkcja pozy mechanizmu");
  assert.ok(car && car.mechAngle === 70, "karuzela obraca się o 70° przy otwarciu");
  const pose = scene.cornerMechanismPose(car, 1);
  assert.ok(Math.abs(pose.rotateY + Math.PI * 70 / 180) < 1e-6, "karuzela obraca się wraz z otwieraniem drzwi");
  assert.ok(Math.abs(scene.cornerMechanismPose(car, 0).rotateY) < 1e-9, "zamknięte drzwi = karuzela w spoczynku");
  // drzwi narożnej 900 (45°) też się otwierają i mają mechanizm na tej samej osi (już sprawdzone w S233c/d)
  const door900 = templates.generateFor("szafka-narozna", { materialId: "m-sonoma18", armA: 900, armB: 900, height: 720, depth: 560, thickness: 18, shelfCount: 1, legsOn: false, mech: "lemans" }).find((e) => e.type === "door");
  assert.equal(door900.hingeSide, "left");
  assert.ok(door900.hingeCount >= 2);
  // drzwi skośne 45° otwierają się w pokój (limit kolizji AABB nie modeluje frontu 45°)
  assert.equal(door900.cornerSwing, true, "skrzydło skośne narożnej 900 oznaczone do otwierania");
  assert.equal(scene.maxOpenAngleFor(door900), scene.DOOR_SWING_MAX_DEG, "drzwi skośne otwierają się do 110°");
  assert.equal(door900.noCollide, true);
});

// S233b: bbox w planie — narożna nie może wystawać przed linię frontów / poza blat.
function planBox(els) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  (els || []).forEach((e) => {
    if (e.type !== "panel" && e.type !== "door") return;
    const t = e.transform || {};
    const w = Number(e.width) || 0, h = Number(e.height) || 0, th = Number(e.thickness) || 0;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(t.rx || 0, t.ry || 0, t.rz || 0, "XYZ"));
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      const v = new THREE.Vector3(sx * w / 2, sy * h / 2, sz * th / 2).applyQuaternion(q);
      minX = Math.min(minX, (t.x || 0) + v.x); maxX = Math.max(maxX, (t.x || 0) + v.x);
      minZ = Math.min(minZ, (t.z || 0) + v.z); maxZ = Math.max(maxZ, (t.z || 0) + v.z);
    }
  });
  return { minX, maxX, minZ, maxZ, w: maxZ - minZ, d: maxX - minX };
}

test("S233b: narożna 128×60 nie wystaje przed linię frontów ciągu (bbox) — głębokość jak zwykłe szafki, pod blatem", () => {
  // ściana lewa: x = -W/2 + WALL_T = -1480; głębokość liczona od niej w +x
  const WALL_X = -1500 + kitchen.WALL_T;
  setup(mkRun("r-left", "left", 3960, [{ id: "c128", type: "corner-128", width: 1280, height: 720, depth: 600 }, { id: "s1", type: "sink", width: 800, height: 720, depth: 560 }, { id: "d1", type: "drawers", width: 600, height: 720, depth: 560 }]));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const gC = groupOf("szafka-narozna-128"), gS = groupOf("szafka-pod-zlew");
  assert.ok(gC && gS);
  const bC = planBox(elsIn(gC)), bS = planBox(elsIn(gS));
  const depthC = bC.maxX - WALL_X, depthS = bS.maxX - WALL_X;
  // korpus 600 (płyta wpuszczona), skrzydło 18 mm — całość mieści się pod blatem (TOP_DEPTH 620), jak sąsiednie szafki
  assert.equal(gC.assembly.params.depth, 600, "korpus narożnej 128×60 ma głębokość 600");
  assert.ok(Math.abs(depthC - 600) < 1.5, "bbox narożnej 128: front licuje z 600 od ściany (jest " + depthC.toFixed(1) + ")");
  assert.ok(depthC <= kitchen.TOP_DEPTH + 0.5, "narożna nie wystaje poza blat (620): " + depthC.toFixed(1));
  assert.ok(depthC <= depthS + 30, "narożna nie wystaje przed fronty sąsiednich szafek (różnica " + (depthC - depthS).toFixed(1) + " mm, nie 120/300)");
  assert.ok(Math.abs(bC.w - 1283) < 3, "narożna 128 ma ~1280 szerokości wzdłuż ściany (jest " + bC.w.toFixed(1) + ")");
  // blat narożny w rozmiarze szafki 1280×600 (nie większy)
  const cor = (store.state.groups || []).find((x) => x && x.kitchenPart === "countertop" && x.kitchenCorner);
  const ct = store.state.elements.find((e) => e.groupId === cor.id && e.isCountertop);
  assert.equal(ct.width, 1280);
  assert.equal(ct.height, 600, "blat narożny 1280×600");

  // ślepy narożnik 68×56: korpus 560 + skrzydło 18 = 578 — identycznie jak zwykła szafka 560 (flush)
  resetStore(store); resetStorage(); i18n.setLang("pl");
  store.setRoom({ width: 3000, height: 2500, depth: 4000 });
  kitchen.setKitchenRun(mkRun("r-left", "left", 3960, [{ id: "b1", type: "blind-68", width: 680, height: 720, depth: 560 }, { id: "s1", type: "sink", width: 800, height: 720, depth: 560 }]));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const gB = groupOf("szafka-slepy"), gS2 = groupOf("szafka-pod-zlew");
  const bB = planBox(elsIn(gB)), bS2 = planBox(elsIn(gS2));
  const depthB = bB.maxX - WALL_X, depthS2 = bS2.maxX - WALL_X;
  assert.ok(Math.abs(depthB - (560 + 18)) < 1.5, "ślepy narożnik 68×56: 560 + 18 = 578 (jest " + depthB.toFixed(1) + ")");
  assert.ok(Math.abs(depthB - depthS2) < 1.5, "ślepy narożnik flush z sąsiednią szafką (te same fronty)");

  // narożna 900×900: boki korpusu 560 jak sąsiednie szafki, skos 45° zakończony na liniach frontów 560 (bez klocka 900 na froncie)
  const els900 = templates.generateFor("szafka-narozna", { materialId: "m-sonoma18", armA: 900, armB: 900, height: 720, depth: 560, thickness: 18, shelfCount: 1, legsOn: false, mech: "none" });
  const p900 = els900.filter((e) => e.type === "panel");
  const sideR = p900.find((e) => /^Bok prawy/.test(e.name));
  const frontRet = p900.find((e) => /^Bok przedni/.test(e.name));
  assert.ok(sideR && sideR.width === 560, "bok narożnej 900 = 560 (głębokość jak sąsiednie szafki)");
  assert.ok(frontRet && frontRet.width === 560 - 18, "bok przedni (powrót frontowy) 542 (560 - płyta)");
  const dr = els900.find((e) => e.type === "door");
  const th = Math.atan2(900 - 560, 900 - 560); // 45°
  const ex = dr.transform.x + (dr.width / 2) * Math.cos(dr.transform.ry);
  const ez = dr.transform.z - (dr.width / 2) * Math.sin(dr.transform.ry);
  const e1 = { x: ex + 450, z: ez + 450 };
  const c1 = { x: dr.transform.x + 450, z: dr.transform.z + 450 };
  const e2 = { x: 2 * c1.x - e1.x, z: 2 * c1.z - e1.z };
  assert.ok(Math.abs(th - dr.transform.ry) < 1e-6, "skos 45°");
  assert.ok((Math.abs(e1.z - 560) < 12 || Math.abs(e1.x - 560) < 12) && (Math.abs(e2.z - 560) < 12 || Math.abs(e2.x - 560) < 12), "końce skrzydła 45° na liniach frontów 560: (" + e1.x.toFixed(0) + "," + e1.z.toFixed(0) + ")-(" + e2.x.toFixed(0) + "," + e2.z.toFixed(0) + ")");
  // czubek skosu (środek skrzydła) nie sięga 900 od ściany — korpus nie jest klockiem 900 głębokim
  const nose = (e1.x + e1.z) / 2;
  assert.ok(nose < 900, "skos cofnięty: czubek " + nose.toFixed(0) + " mm od narożnika (< 900)");
});

test("S233c: U (3 ciągi) — na obu narożnikach narożna 128×60 (flush 600), zero 900×900 w auto-flow; 900 tylko ręcznie", () => {
  const WALL_X = -1500 + kitchen.WALL_T; // ściana lewa: x = -1480
  const WALL_Z = -2000 + kitchen.WALL_T; // ściana tylna: z = -1980
  const mk = (id, wall, wl, items, offset) => Object.assign(mkRun(id, wall, wl, items, offset), { blatMode: "pieces" });
  resetStore(store); resetStorage(); i18n.setLang("pl");
  store.setRoom({ width: 3000, height: 2500, depth: 4000 });
  const C128 = (id) => ({ id, type: "corner-128", width: 1280, height: 720, depth: 600 });
  // lewy ciąg: narożna 128×60 (lewy narożnik) + zlew + szuflady
  kitchen.setKitchenRun(mk("r-left", "left", 3960, [C128("c1"), { id: "s1", type: "sink", width: 800, height: 720, depth: 560 }, { id: "d1", type: "drawers", width: 600, height: 720, depth: 560 }], 0));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  // tylny ciąg: auto (po Dodaj kolejny ciąg) odsunięty o 600; kończy się 600 od prawego narożnika
  const back = kitchen.addKitchenRun({ wall: "back" }); back.id = "r-back"; back.blatMode = "pieces";
  assert.equal(back.offset, 600, "tylny ciąg odsunięty o 600 (armB narożnej 128)");
  back.items.push({ id: "bd1", type: "drawers", width: 600, height: 720, depth: 560 }, { id: "bb1", type: "base-door", width: 600, height: 720, depth: 560 }, { id: "bb2", type: "base-door", width: 560, height: 720, depth: 560 });
  // prawy ciąg: narożna 128×60 na końcu (prawy narożnik), reszta przy niej
  const right = kitchen.addKitchenRun({ wall: "right" }); right.id = "r-right"; right.blatMode = "pieces";
  right.items.push({ id: "rb1", type: "base-door", width: 600, height: 720, depth: 560 }, { id: "rb2", type: "base-door", width: 600, height: 720, depth: 560 }, { id: "rb3", type: "drawers", width: 600, height: 720, depth: 560 }, C128("rc1"));
  right.offset = 3960 - 3080; // 880 → koniec prawego ciągu na ścianie (narożna w prawym narożniku)
  right.alignEnd = false;
  for (const rid of ["r-left", "r-back", "r-right"]) { kitchen.setActiveKitchenRun(rid); kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false }); }
  const runs = kitchen.getKitchenRuns();
  assert.equal(runs.length, 3, "U = 3 ciągi (lewy, tylny, prawy)");
  assert.ok(runs.every((r) => r.items.every((it) => it.type !== "corner")), "nigdzie nie ma automatycznej narożnej 900×900");
  assert.equal(runs.find((r) => r.wall === "left").items[0].type, "corner-128", "lewy narożnik: 128×60");
  assert.equal(runs.find((r) => r.wall === "right").items[runs.find((r) => r.wall === "right").items.length - 1].type, "corner-128", "prawy narożnik: 128×60");

  const groups = (store.state.groups || []).filter((g) => g && g.kitchenRun);
  const cornerGrps = groups.filter((g) => g.kitchenKind === "szafka-narozna-128");
  assert.equal(cornerGrps.length, 2, "U ma 2 narożne 128×60 (lewy i prawy narożnik)");
  assert.equal(groups.filter((g) => g.kitchenKind === "szafka-narozna").length, 0, "zero narożnej 900×900 w U");
  const cornerWalls = cornerGrps.map((g) => g.kitchenWall).sort();
  assert.deepEqual(cornerWalls, ["left", "right"], "narożne po obu stronach U");

  // blaty narożne w rozmiarze szafki: 1280×600 (nie 900×900)
  const tops = groups.filter((g) => g.kitchenPart === "countertop");
  const cTops = tops.filter((g) => g.kitchenCorner);
  assert.equal(cTops.length, 2, "2 blaty narożne 1280×600");
  for (const tg of cTops) {
    const e = store.state.elements.find((x) => x.groupId === tg.id && x.isCountertop);
    assert.equal(e.width, 1280);
    assert.equal(e.height, 600);
  }
  assert.ok(tops.every((tg) => { const e = store.state.elements.find((x) => x.groupId === tg.id && x.isCountertop); return !(Math.round(e.width) === 900 && Math.round(e.height) === 900); }), "żaden blat narożny 900×900");

  // flush z frontami: bbox każdej narożnej = 600 od jej ściany (jak zwykłe szafki 560+skrzydło = 578)
  for (const grp of cornerGrps) {
    const box = planBox(elsIn(grp));
    const RIGHT_X = 1500 - kitchen.WALL_T; // ściana prawa: x = +1480
    const depth = grp.kitchenWall === "left" ? box.maxX - WALL_X : (grp.kitchenWall === "right" ? RIGHT_X - box.minX : box.maxZ - WALL_Z);
    assert.ok(Math.abs(depth - 600) < 1.5, "narożna 128 (" + grp.kitchenWall + ") w linii 600 od ściany (jest " + depth.toFixed(1) + ")");
    assert.ok(depth <= kitchen.TOP_DEPTH + 0.5, "nie wystaje poza blat 620");
  }
  // tylny ciąg kończy się przy ramieniu prawej narożnej (2960 - 600 = 2360)
  const backLay = kitchen.computeLayout(runs.find((r) => r.wall === "back"));
  const backEnd = 600 + backLay.lowerLen;
  assert.equal(backEnd, 2960 - 600, "tylny ciąg kończy się przy ramieniu narożnej (600 od prawej ściany)");

  // BOM: 2× karuzela 3/4, zero LeMans/Magic, blaty 1280×600
  const b = bom.computeBOM();
  assert.equal(b.hardware.karuzela34_128, 2, "BOM: 2× Karuzela 3/4 128×60");
  assert.equal(b.hardware.lemans || 0, 0, "BOM: zero LeMans");
  assert.equal(b.hardware.magicCorner || 0, 0, "BOM: zero Magic corner");
  assert.equal(b.rows.filter((r) => /^Blat/i.test(r.name || "") && Math.round(r.w) === 1280 && Math.round(r.h) === 600).length, 2, "BOM: 2 blaty narożne 1280×600");
  assert.equal(b.rows.filter((r) => Math.round(r.w) === 900 && Math.round(r.h) === 900).length, 0, "BOM: zero blatów 900×900");

  // 900×900 nadal dostępna ręcznie (świadoma opcja z opisem) — boki 560, skos w linii frontów (bez klocka)
  const t900 = kitchen.KITCHEN_TYPES.find((t) => t.key === "corner");
  assert.ok(t900 && t900.advanced === true, "900×900: opcja zaawansowana, dostępna ręcznie");
  assert.ok(kitchen.KITCHEN_TYPES.findIndex((t) => t.key === "corner") > kitchen.KITCHEN_TYPES.findIndex((t) => t.key === "corner-128"), "900×900 niżej w palecie");
  const e900 = templates.generateFor("szafka-narozna", { materialId: "m-sonoma18", armA: 900, armB: 900, height: 720, depth: 560, thickness: 18, shelfCount: 1, legsOn: false });
  const p900 = e900.filter((e) => e.type === "panel");
  assert.ok(p900.find((e) => /^Bok prawy/.test(e.name)).width === 560, "900: bok korpusu 560 (nie 900)");
  assert.ok(p900.find((e) => /^Bok przedni/.test(e.name)).width === 542, "900: bok przedni 542 (560 - płyta)");
  // jedyny bok o długości 900 to bok przy ścianie (ramię wzdłuż ściany); boki od frontu mają 560 / 542
  assert.equal(p900.filter((e) => Math.round(e.width) === 900).length, 1, "tylko bok przy ścianie ma 900 (wzdłuż ściany)");
  assert.ok(p900.filter((e) => /^Bok /.test(e.name)).every((e) => e.width <= 900 && e.width >= 542), "boki korpusu 900×900: 560/542 (przy ścianie 900 wzdłuż ściany)");
  const d900 = e900.find((e) => e.type === "door");
  assert.ok(Math.abs(d900.transform.ry - Math.PI / 4) < 1e-6, "900: skos 45°");
});

test("S233d: narożna 128×60 ma JEDNO skrzydło (drugi bok = front stały) — 1× uchwyt/zawiasy, strona skrzydła wg narożnika, elewacja 1 skrzydło", () => {
  // 1) lewy ciąg, narożnik na początku (back-left) → skrzydło od strony pokoju = lewa połowa, front stały przy narożniku
  setup(mkRun("r-left", "left", 3960, [{ id: "c128", type: "corner-128", width: 1280, height: 720, depth: 600 }, { id: "s1", type: "sink", width: 800, height: 720, depth: 560 }]));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const gL = groupOf("szafka-narozna-128");
  assert.equal(gL.assembly.params.doors, 1, "parametr: 1 skrzydło");
  assert.equal(gL.assembly.params.doorSide, "left", "lewy narożnik: skrzydło na lewej połowie (od strony pokoju)");
  const eL = elsIn(gL);
  const dL = eL.filter((e) => e.type === "door");
  const fL = eL.find((e) => e.type === "panel" && /Front stały/.test(e.name || ""));
  assert.equal(dL.length, 1, "dokładnie 1 skrzydło");
  assert.equal(dL[0].hingeSide, "left");
  assert.ok(fL, "front stały zamiast drugiego skrzydła");
  assert.ok(dL[0].transform.z > fL.transform.z, "skrzydło dalej od narożnika (po stronie pokoju), front stały przy narożniku");
  assert.ok(fL.hingeCount == null && fL.handle == null, "front stały bez zawiasów i uchwytu");
  // okucia: zawiasy tylko 1 skrzydła narożnej (2) + zlew (2 skrzydła × 2 = 4) = 6; uchwyty: 1 + 2 = 3
  const b = bom.computeBOM();
  assert.equal(b.hardware.hinge, 6, "BOM: zawiasy wg 1 skrzydła narożnej + zlewu (2 + 4)");
  assert.equal((b.handles || []).reduce((s, x) => s + x[1], 0), 3, "BOM: 3 uchwyty (1 skrzydło narożnej + 2 zlewu)");
  // wiercenia: Ø35 tylko w skrzydle (nie w froncie stałym ani bokach)
  const dm = drilling.computeDrilling(store.state.elements, null, { groups: store.state.groups });
  const cupsFixed = ((dm[fL.id] && dm[fL.id].whole) || []).filter((h) => h.type === "hinge-cup");
  assert.equal(cupsFixed.length, 0, "front stały bez miseczek Ø35");
  assert.ok((((dm[dL[0].id] && dm[dL[0].id].whole) || []).filter((h) => h.type === "hinge-cup").length) >= 2, "miseczki Ø35 w jedynym skrzydle");

  // 2) prawy ciąg, narożnik na końcu (back-right) → skrzydło na prawej połowie
  resetStore(store); resetStorage(); i18n.setLang("pl");
  store.setRoom({ width: 3000, height: 2500, depth: 4000 });
  kitchen.setKitchenRun(mkRun("r-right", "right", 3960, [{ id: "rb1", type: "base-door", width: 600, height: 720, depth: 560 }, { id: "rb2", type: "drawers", width: 600, height: 720, depth: 560 }, { id: "c128", type: "corner-128", width: 1280, height: 720, depth: 600 }], 3960 - 2480));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const gR = groupOf("szafka-narozna-128");
  assert.equal(gR.assembly.params.doorSide, "right", "prawy narożnik: skrzydło na prawej połowie (od strony pokoju)");
  const eR = elsIn(gR);
  const dR = eR.find((e) => e.type === "door");
  const fR = eR.find((e) => e.type === "panel" && /Front stały/.test(e.name || ""));
  assert.equal(eR.filter((e) => e.type === "door").length, 1);
  assert.equal(dR.hingeSide, "right", "zawias po zewnętrznej stronie (prawej)");
  assert.ok(dR.transform.z > fR.transform.z, "skrzydło dalej od narożnika (po stronie pokoju), front stały przy narożniku");

  // 3) automatyczna narożna (Dodaj kolejny ciąg) — 128 z jednym skrzydłem, skrzydło od strony pokoju
  resetStore(store); resetStorage(); i18n.setLang("pl");
  store.setRoom({ width: 3000, height: 2500, depth: 4000 });
  kitchen.setKitchenRun(mkRun("r-left", "left", 3960, [{ id: "s1", type: "sink", width: 800, height: 720, depth: 560 }]));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  kitchen.addKitchenRun({ wall: "back" });
  const auto = kitchen.getKitchenRuns()[0].items[0];
  assert.equal(auto.type, "corner-128");
  assert.equal(auto.doorSide, undefined, "strona skrzydła wyliczana automatycznie z położenia w narożniku");
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });
  const gA = groupOf("szafka-narozna-128");
  assert.equal(gA.assembly.params.doorSide, "left");
  assert.equal(elsIn(gA).filter((e) => e.type === "door").length, 1, "auto-narożna też ma 1 skrzydło");

  // 4) elewacja 2D: jedno skrzydło (1 uchwyt) + front stały (szare tło, przekreślenie); karuzela 3/4 nadal widoczna
  kitchen.setActiveKitchenRun(kitchen.getKitchenRuns().find((r) => r.wall === "left").id);
  const svg = kitchen.buildElevationSVG(kitchen.computeLayout(kitchen.getKitchenRun()));
  const i0 = svg.indexOf('data-type="corner-128"');
  assert.ok(i0 > 0, "kafelek narożnej 128 w elewacji");
  const chunk = svg.slice(i0, svg.indexOf("</g>", i0));
  assert.equal((chunk.match(/fill="#1f2937"/g) || []).length, 1, "elewacja 2D: dokładnie 1 uchwyt (1 skrzydło)");
  assert.ok(chunk.includes('fill="#f1f3f5"'), "elewacja 2D: druga połowa jako front stały");
  assert.match(chunk, /stroke-dasharray/, "elewacja 2D: zarys karuzeli 3/4");

  // 5) 900×900 skośna — nadal jedno skrzydło 45° (nie dodajemy drugiego)
  const e900 = templates.generateFor("szafka-narozna", { materialId: "m-sonoma18", armA: 900, armB: 900, height: 720, depth: 560, thickness: 18, shelfCount: 1, legsOn: false, mech: "lemans" });
  assert.equal(e900.filter((e) => e.type === "door").length, 1, "900×900: jedno skrzydło skośne 45°");
});



