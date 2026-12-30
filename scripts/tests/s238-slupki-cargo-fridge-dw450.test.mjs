// S238: słupki AGD 2200/450/kombi cargo+AGD, cargo wysokie / spiżarka w palecie kuchni,
// lodówka podblatowa (600×820×560, drzwi 600×714, wentylacja) i zmywarka 450.
import test from "node:test";
import assert from "node:assert/strict";
import "./helpers.mjs";
import { resetStorage } from "./helpers.mjs";
import * as THREE from "three";
import * as store from "../../public/js/store.js";
import * as templates from "../../public/js/templates.js";
import * as kitchen from "../../public/js/kitchen.js";
import * as bom from "../../public/js/bom.js";
import * as shopping from "../../public/js/shopping.js";
import * as pricing from "../../public/js/pricing.js";
import * as decorations from "../../public/js/decorations.js";
import * as i18n from "../../public/js/i18n.js";
import { applianceGroup } from "../../public/js/appliances.js";

function baseRun(items, extra) {
  return Object.assign({
    wall: "back", wallLength: 5000, offset: 0, upperOffset: 0, ceilingHeight: 2500,
    material: "m-white18", bodyMaterial: "m-white18", topMaterial: "m-sonoma18",
    slope: { enabled: false, low: 1600, high: 2500, side: "left", start: 0, len: 0 },
    items: items || []
  }, extra || {});
}
function setup(run) {
  store.setState(store.emptyState("S238"));
  resetStorage();
  store.setRoom({ width: 5200, height: 2500, depth: 3500 });
  store.setOpenings([]);
  kitchen.setKitchenRun(run);
}
const groupOf = (itemId, part) => (store.state.groups || []).find((g) => g && g.kitchenRun && g.kitchenItemId === itemId && (part == null ? !g.kitchenPart : g.kitchenPart === part)) || null;
const elsOf = (g) => (store.state.elements || []).filter((e) => g && e.groupId === g.id);
const itemSlice = (svg, type) => { const i = svg.indexOf('data-type="' + type + '"'); if (i < 0) return ""; const j = svg.indexOf('<g class="kt-item', i + 10); return svg.slice(i, j < 0 ? svg.length : j); };
const meshList = (el) => { const g = new THREE.Group(); applianceGroup(el, g); const out = []; g.traverse((o) => { if (o.isMesh) out.push(o); }); return { g, out }; };

test("S238a: KITCHEN_TYPES — tall-oven-450 / tall-oven-2200 / tall-oven-cargo / tall-cargo / spizarka / fridge-under / dishwasher-450", () => {
  i18n.setLang("pl");
  const byKey = (k) => kitchen.KITCHEN_TYPES.find((t) => t.key === k);
  const t450 = byKey("tall-oven-450");
  assert.ok(t450, "tall-oven-450 w palecie");
  assert.equal(t450.kind, "slupek-piekarnik"); assert.equal(t450.w, 450); assert.equal(t450.h, 2100); assert.equal(t450.d, 560);
  assert.equal(t450.front, "tall-oven"); assert.equal(t450.tall, true); assert.equal(t450.ovenWidth, 450);
  const t2200 = byKey("tall-oven-2200");
  assert.ok(t2200, "tall-oven-2200 w palecie");
  assert.equal(t2200.kind, "slupek-piekarnik"); assert.equal(t2200.w, 600); assert.equal(t2200.h, 2200); assert.equal(t2200.tall, true);
  const combi = byKey("tall-oven-cargo");
  assert.ok(combi, "tall-oven-cargo w palecie");
  assert.equal(combi.kind, "slupek-cargo-agd"); assert.equal(combi.w, 600); assert.equal(combi.h, 2100); assert.equal(combi.tall, true);
  assert.equal(combi.front, "tall-oven-cargo"); assert.equal(combi.cargoCombi, true);
  const tc = byKey("tall-cargo");
  assert.ok(tc, "tall-cargo w palecie");
  assert.equal(tc.kind, "szafka-cargo-wysoka"); assert.equal(tc.w, 300); assert.equal(tc.h, 2100); assert.equal(tc.d, 560); assert.equal(tc.tall, true);
  const sp = byKey("spizarka");
  assert.ok(sp, "spizarka w palecie");
  assert.equal(sp.kind, "szafka"); assert.equal(sp.w, 600); assert.equal(sp.h, 2100); assert.equal(sp.d, 560); assert.equal(sp.tall, true);
  assert.equal(sp.params.shelfCount, 6); assert.equal(sp.front, "larder");
  const fu = byKey("fridge-under");
  assert.ok(fu, "fridge-under w palecie");
  assert.equal(fu.kind, "lodowka-podblatowa"); assert.equal(fu.w, 600); assert.equal(fu.h, 820); assert.equal(fu.d, 560);
  assert.ok(!fu.tall, "fridge-under nie jest wysoka (pod blatem)"); assert.equal(fu.undercounter, true); assert.equal(fu.front, "fridge-under");
  const dw450 = byKey("dishwasher-450");
  assert.ok(dw450, "dishwasher-450 w palecie");
  assert.equal(dw450.w, 450); assert.equal(dw450.h, 820); assert.equal(dw450.front, "dishwasher"); assert.equal(dw450.undercounter, true);
  // ikony, etykiety PL/EN i wyszukiwarka
  for (const tp of [t450, t2200, combi, tc, sp, fu, dw450]) {
    assert.ok(tp.labelKey && tp.shortKey, tp.key + ": klucze etykiet");
    assert.ok(i18n.tIn(tp.labelKey, "pl") !== tp.labelKey && i18n.tIn(tp.labelKey, "en") !== tp.labelKey, tp.key + ": nazwa PL/EN");
    assert.ok(i18n.tIn(tp.shortKey, "pl") !== tp.shortKey && i18n.tIn(tp.shortKey, "en") !== tp.shortKey, tp.key + ": skrót PL/EN");
  }
  assert.match(i18n.tIn("kt.type.tallOven450", "pl"), /450/);
  assert.match(i18n.tIn("kt.type.tallOven2200", "pl"), /2200/);
  assert.match(i18n.tIn("kt.type.tallOvenCargo", "pl"), /cargo/i);
  assert.match(i18n.tIn("kt.type.tallCargo", "pl"), /Cargo wysokie/);
  assert.match(i18n.tIn("kt.type.spizarka", "pl"), /Spiżarka 600/);
  assert.match(i18n.tIn("kt.type.fridgeUnder", "pl"), /Lodówka podblatowa/);
  assert.match(i18n.tIn("kt.type.fridgeUnder", "en"), /Under-counter fridge/i);
  assert.match(i18n.tIn("kt.type.dishwasher450", "en"), /Dishwasher 450/);
  const keys = (q) => kitchen.filterKitchenTypes(q).map((t) => t.key);
  assert.ok(keys("450 piekarnik").includes("tall-oven-450"), "szukajka: 450 piekarnik");
  assert.ok(keys("2200").includes("tall-oven-2200"), "szukajka: 2200");
  assert.ok(keys("kombi cargo").includes("tall-oven-cargo"), "szukajka: kombi cargo");
  assert.ok(keys("spizarka").includes("spizarka"), "szukajka: spizarka (bez diakrytyku)");
  assert.ok(keys("spiżarka").includes("spizarka"), "szukajka: spiżarka");
  assert.ok(keys("cargo wys").includes("tall-cargo"), "szukajka: cargo wysokie");
  assert.ok(keys("podblatowa").includes("fridge-under"), "szukajka: lodówka podblatowa");
  assert.ok(keys("zmywarka 450").includes("dishwasher-450"), "szukajka: zmywarka 450");
  assert.ok(i18n.checkI18nParity().ok, "parytet i18n PL/EN");
  // dekoracje: piekarnik 450 i lodówka podblatowa
  const ov = decorations.decorationById("piekarnik-450");
  assert.ok(ov && ov.proc === "oven" && ov.width <= 450 && ov.height === 595, "dekor piekarnik-450");
  const fr = decorations.decorationById("lodowka-podblatowa");
  assert.ok(fr && fr.proc === "fridge-under" && fr.width === 600 && fr.height === 820 && fr.depth === 560, "dekor lodowka-podblatowa");
});

test("S238b: układ i elewacja 2D — zmywarka 450 i lodówka podblatowa pod blatem, spiżarka/cargo/słupki jak wysokie", () => {
  i18n.setLang("pl");
  const items = [
    { id: "k-dw", type: "dishwasher-450", width: 450, height: 820, depth: 560 },
    { id: "k-fu", type: "fridge-under", width: 600, height: 820, depth: 560 },
    { id: "k-sp", type: "spizarka", width: 600, height: 2100, depth: 560 },
    { id: "k-to450", type: "tall-oven-450", width: 450, height: 2100, depth: 560, agdConfig: "oven" },
    { id: "k-to2200", type: "tall-oven-2200", width: 600, height: 2200, depth: 560, agdConfig: "oven" },
    { id: "k-combi", type: "tall-oven-cargo", width: 600, height: 2100, depth: 560, agdConfig: "oven" },
    { id: "k-tc", type: "tall-cargo", width: 300, height: 2100, depth: 560 }
  ];
  setup(baseRun(items));
  const lay = kitchen.computeLayout(kitchen.getKitchenRun());
  const b = (id) => lay.baseItems.find((x) => x.item.id === id);
  assert.equal(b("k-dw").width, 450); assert.equal(b("k-dw").bodyBottom, 0); assert.equal(b("k-dw").bodyTop, 820);
  assert.equal(b("k-fu").width, 600); assert.equal(b("k-fu").bodyBottom, 0); assert.equal(b("k-fu").bodyTop, 820);
  assert.equal(b("k-fu").tall, false);
  assert.equal(b("k-fu").x0, 450); assert.equal(b("k-fu").x1, 1050);
  // blat przechodzi nad zmywarką 450 i lodówką podblatową (jak nad szafką base)
  assert.equal(lay.counterRuns.length, 1);
  assert.equal(lay.counterRuns[0].x0, 0); assert.equal(lay.counterRuns[0].x1, 1050);
  // S582 (K-08): cokół pod wysokimi szafkami (spiżarka/słupki/cargo), ale nie pod zmywarką ani lodówką podblatową
  assert.equal(lay.plinthRuns.length, 1, 'cokół od końca strefy undercounter do końca ciągu');
  assert.equal(lay.plinthRuns[0].x0, 1050);
  assert.equal(lay.plinthRuns[0].x1, 3600);
  // wysokie (spiżarka, słupek 450/2200/kombi, cargo wysokie) — tall
  for (const id of ["k-sp", "k-to450", "k-to2200", "k-combi", "k-tc"]) assert.equal(b(id).tall, true, id + " tall");
  assert.equal(b("k-to2200").height, 2200); assert.equal(b("k-to2200").bodyTop, 2200);
  // edycja wysokości 2200 -> 2500 (do sufitu) działa
  const run2 = baseRun([{ id: "k-to2200", type: "tall-oven-2200", width: 600, height: 2500, depth: 560, agdConfig: "oven" }]);
  setup(run2);
  const lay2 = kitchen.computeLayout(kitchen.getKitchenRun());
  assert.equal(lay2.baseItems[0].height, 2500);
  assert.equal(lay2.baseItems[0].bodyTop, 2500);
  const sl = templates.tallOvenSlots(2500, "oven");
  assert.equal(sl.ovenBottom, 880); assert.equal(sl.ovenTop, 1475);
  assert.ok(sl.topFront.y1 > 2400, "górny front słupka 2500 sięga sufitu: " + sl.topFront.y1);

  // elewacja 2D
  setup(baseRun(items));
  const svg = kitchen.buildElevationSVG(kitchen.computeLayout(kitchen.getKitchenRun()));
  for (const t of ["dishwasher-450", "fridge-under", "spizarka", "tall-oven-450", "tall-oven-2200", "tall-oven-cargo", "tall-cargo"]) {
    assert.match(svg, new RegExp('data-type="' + t + '"'), "elewacja: " + t);
  }
  assert.match(svg, /data-height="2200"/);
  const dwSvg = itemSlice(svg, "dishwasher-450");
  assert.match(dwSvg, /data-width="450"/);
  const fuSvg = itemSlice(svg, "fridge-under");
  assert.match(fuSvg, /fill="#e5e7eb"/, "kratka wentylacyjna lodówki podblatowej");
  assert.match(fuSvg, /data-height="820"/);
  const spSvg = itemSlice(svg, "spizarka");
  assert.equal((spSvg.match(/stroke-dasharray="10 8"/g) || []).length, 6, "spiżarka: 6 półek na elewacji");
  const tcSvg = itemSlice(svg, "tall-cargo");
  assert.equal((tcSvg.match(/stroke-dasharray="10 8"/g) || []).length, 10, "cargo wysokie: 5 koszy (linie góra/dół)");
  const to450Svg = itemSlice(svg, "tall-oven-450");
  assert.match(to450Svg, /data-width="450"/);
  assert.ok(to450Svg.includes('width="442"'), "okno piekarnika 450 (442 w świetle skrzynki)");
  const combiSvg = itemSlice(svg, "tall-oven-cargo");
  assert.ok((combiSvg.match(/stroke-dasharray="10 8"/g) || []).length >= 4, "kombi: kosze cargo na elewacji");
  assert.match(combiSvg, /data-height="2100"/);
});

test("S238c: szablony 3D — korpus lodówki podblatowej, kombi cargo+AGD (pullout + kosze 600), cargo wysokie, spiżarka", () => {
  const mat = { materialId: "m-white18", thickness: 18 };
  // lodówka podblatowa: korpus szafki (bez drzwi — front w dekoracji)
  const fu = templates.generateFor("lodowka-podblatowa", Object.assign({ width: 600, height: 820, depth: 560 }, mat));
  const fuPanels = fu.filter((e) => e.type === "panel");
  assert.ok(fuPanels.length >= 5, "korpus lodówki podblatowej: " + fuPanels.length + " płyt");
  assert.ok(!fu.some((e) => e.type === "door"), "drzwi 600×714 są w dekoracji fridge-under");
  assert.ok(!fu.some((e) => e.type === "leg"), "bez nóżek (pod blatem)");
  for (const e of fuPanels) assert.ok(e.width <= 600.1 && e.height <= 820.1, "płyta w obrysie 600×820");
  // kombi cargo+AGD 600×2100
  const combi = templates.generateFor("slupek-cargo-agd", Object.assign({ width: 600, height: 2100, depth: 560, agdConfig: "oven", cargoBaskets: 3 }, mat));
  const pull = combi.filter((e) => e.type === "door" && e.doorType === "pullout");
  assert.equal(pull.length, 1, "kombi: front wysuwany cargo");
  assert.equal(pull[0].width, 594);
  assert.ok(pull[0].height >= 800 && pull[0].height <= 880, "wysokość frontu cargo pod piekarnikiem: " + pull[0].height);
  const baskets = combi.filter((e) => e.appliance === "cargo-basket");
  assert.equal(baskets.length, 3, "kombi: 3 kosze cargo");
  assert.ok(baskets.every((e) => e.cargoWidth === 600), "cargoWidth 600");
  assert.ok(baskets.every((e) => e.transform.y < 880), "kosze pod piekarnikiem (y<880)");
  assert.ok(combi.some((e) => e.type === "door" && /gór/i.test(e.name || "") || e.type === "door" && e.doorType !== "pullout"), "front górny nad AGD");
  // cargo wysokie 300 (szablon szafka-cargo-wysoka)
  const tcs = templates.generateFor("szafka-cargo-wysoka", Object.assign({ width: 300, height: 2100, depth: 560, shelfCount: 5 }, mat));
  const tcPull = tcs.filter((e) => e.type === "door" && e.doorType === "pullout");
  assert.equal(tcPull.length, 1); assert.equal(tcPull[0].width, 294);
  const tcBaskets = tcs.filter((e) => e.appliance === "cargo-basket");
  assert.equal(tcBaskets.length, 5, "cargo wysokie: 5 koszy");
  assert.ok(tcBaskets.every((e) => e.cargoWidth === 300));
  // spiżarka 600: drzwi 1 + 6 półek
  const sp = templates.generateFor("szafka", Object.assign({ width: 600, height: 2100, depth: 560, doors: 1, shelfCount: 6, legs: 0, connectionTop: "confirmat", connectionBottom: "confirmat", topOverlap: "sides" }, mat));
  assert.equal(sp.filter((e) => e.type === "door").length, 1, "spiżarka: 1 skrzydło 600");
  assert.equal(sp.filter((e) => e.type === "panel" && /półk/i.test(e.name || "")).length, 6, "spiżarka: 6 półek");
  // piekarnik 450 w słupku 450: korpus
  const to = templates.generateFor("slupek-piekarnik", Object.assign({ width: 450, height: 2100, depth: 560, agdConfig: "oven" }, mat));
  assert.ok(to.some((e) => e.type === "door" && /gór/i.test(e.name || "")), "słupek 450: front górny");
  for (const e of to.filter((x) => x.type === "panel")) { assert.ok(e.width <= 560.1 && e.height <= 2100.1, "płyta słupka 450 w obrysie: " + e.width + "×" + e.height); }
});

test("S238d: wstawienie do projektu — AGD w BOM (lodówka podblatowa, piekarnik 450, zmywarka 450), cargo600, spiżarka", () => {
  i18n.setLang("pl");
  const items = [
    { id: "k-dw", type: "dishwasher-450", width: 450, height: 820, depth: 560 },
    { id: "k-fu", type: "fridge-under", width: 600, height: 820, depth: 560 },
    { id: "k-sp", type: "spizarka", width: 600, height: 2100, depth: 560 },
    { id: "k-to450", type: "tall-oven-450", width: 450, height: 2100, depth: 560, agdConfig: "oven" },
    { id: "k-to2200", type: "tall-oven-2200", width: 600, height: 2300, depth: 560, agdConfig: "oven" },
    { id: "k-combi", type: "tall-oven-cargo", width: 600, height: 2100, depth: 560, agdConfig: "oven" },
    { id: "k-tc", type: "tall-cargo", width: 300, height: 2100, depth: 560 }
  ];
  setup(baseRun(items));
  kitchen.insertKitchenIntoProject({ silent: true, pushUndo: false });

  // zmywarka 450
  const gDw = groupOf("k-dw");
  assert.ok(gDw && gDw.kitchenKind === "dishwasher", "grupa zmywarki 450");
  const dwEl = elsOf(gDw).find((e) => e.appliance === "dishwasher");
  assert.equal(dwEl.width, 450); assert.equal(dwEl.height, 820);

  // lodówka podblatowa: korpus + dekoracja AGD
  const gFu = groupOf("k-fu");
  assert.ok(gFu && gFu.kitchenKind === "lodowka-podblatowa", "grupa lodówki podblatowej");
  const gFuAgd = groupOf("k-fu", "agd-fridge-under");
  assert.ok(gFuAgd, "grupa AGD lodówki podblatowej");
  const fuEl = elsOf(gFuAgd).find((e) => e.appliance === "fridge-under");
  assert.ok(fuEl, "element fridge-under");
  assert.equal(fuEl.width, 600); assert.equal(fuEl.height, 820); assert.equal(fuEl.materialId, "m-white18");
  // zmiana materiału kuchni aktualizuje front lodówki podblatowej
  const changed = kitchen.applyRunMaterial("m-sonoma18");
  assert.ok(changed > 0);
  assert.equal(fuEl.materialId, "m-sonoma18", "front lodówki podblatowej w materiale kuchni");

  // słupek 450: piekarnik 450 (dekoracja) w niszy
  const gTo450 = groupOf("k-to450");
  assert.ok(gTo450 && gTo450.kitchenKind === "slupek-piekarnik");
  const gOv450 = groupOf("k-to450", "agd-oven");
  assert.ok(gOv450, "AGD słupka 450");
  const ov450 = elsOf(gOv450)[0];
  assert.equal(ov450.appliance, "oven");
  assert.match(ov450.name, /Piekarnik 450/i);
  assert.equal(ov450.width, 446);
  assert.equal(ov450.transform.y, 880, "piekarnik 880 mm od podłogi");

  // słupek 2200 (ustawiony na 2300): piekarnik nadal 880-1475, górny front do 2297
  const gTo2200 = groupOf("k-to2200");
  assert.ok(gTo2200);
  const topEdges = elsOf(gTo2200).filter((e) => e.transform && (e.type === "door" || e.type === "panel")).map((e) => e.transform.y + (e.height || 0) / 2);
  assert.ok(Math.max.apply(null, topEdges) > 2280, "górny front słupka 2300 sięga ~2297: " + Math.max.apply(null, topEdges));
  const gOv2200 = groupOf("k-to2200", "agd-oven");
  assert.equal(elsOf(gOv2200)[0].transform.y, 880, "wysokość piekarnika bez zmian (880)");

  // kombi cargo+AGD: pullout + kosze 600 + BOM cargo600
  const gCombi = groupOf("k-combi");
  assert.ok(gCombi && gCombi.kitchenKind === "slupek-cargo-agd");
  const combiEls = elsOf(gCombi);
  assert.equal(combiEls.filter((e) => e.type === "door" && e.doorType === "pullout").length, 1, "kombi: front cargo");
  const combiB = combiEls.filter((e) => e.appliance === "cargo-basket");
  assert.equal(combiB.length, 3, "kombi: 3 kosze");
  assert.ok(combiB.every((e) => e.cargoWidth === 600));
  assert.ok(groupOf("k-combi", "agd-oven"), "kombi: piekarnik w niszy");

  // cargo wysokie 300
  const gTc = groupOf("k-tc");
  assert.ok(gTc && gTc.kitchenKind === "szafka-cargo-wysoka");
  assert.equal(elsOf(gTc).filter((e) => e.appliance === "cargo-basket").length, 5);
  // spiżarka: 6 półek, 0 cargo
  const gSp = groupOf("k-sp");
  assert.ok(gSp && gSp.kitchenKind === "szafka");
  assert.equal(elsOf(gSp).filter((e) => e.type === "panel" && /półk/i.test(e.name || "")).length, 6, "spiżarka: 6 półek w 3D");
  assert.equal(elsOf(gSp).filter((e) => e.appliance === "cargo-basket").length, 0);

  const b = bom.computeBOM();
  const agdRows = b.rows.filter((r) => r.kind === (i18n.tIn("bom.agd", "pl") || "AGD"));
  const agdNames = agdRows.map((r) => r.name + " " + Math.round(r.w) + "x" + Math.round(r.h));
  assert.ok(agdNames.some((n) => /Lodówka podblatowa/i.test(n) && /600x820/.test(n)), "BOM AGD: lodówka podblatowa 600×820 (" + agdNames.join(" | ") + ")");
  assert.ok(agdNames.some((n) => /Zmywarka do zabudowy/i.test(n) && /450x820/.test(n)), "BOM AGD: zmywarka 450×820");
  assert.ok(agdNames.some((n) => /Piekarnik 450/i.test(n)), "BOM AGD: piekarnik 450");
  assert.equal(b.hardware.cargo600, 1, "BOM: cargo600 z kombi");
  assert.equal(b.hardware.cargo300, 1, "BOM: cargo300 z cargo wysokiego");
  assert.ok(pricing.PRICES.hardware.cargo600 > 0, "cena cargo600");

  const fits = bom.pricingTotals().fitItems || [];
  const fit600 = fits.find((x) => x.key === "cargo600");
  assert.ok(fit600, "wycena: pozycja cargo600");
  assert.equal(fit600.qty, 1);
  assert.equal(fit600.amount, pricing.PRICES.hardware.cargo600);

  const sh = shopping.computeShopping();
  const shopItems = (sh.groups || []).reduce((acc, g) => acc.concat(g.items || []), []);
  const byName = (re) => shopItems.find((x) => re.test(x.name || ""));
  const sFu = byName(/Lodówka podblatowa/);
  assert.ok(sFu, "lista zakupów: lodówka podblatowa");
  assert.equal(sFu.unitPrice, pricing.PRICES.shop.fridgeUnder);
  assert.equal(sFu.unitPrice, 2200);
  const sDw = byName(/Zmywarka.*450/);
  assert.ok(sDw, "lista zakupów: zmywarka 450");
  assert.equal(sDw.unitPrice, pricing.PRICES.shop.dishwasher);
  const sC600 = byName(/Cargo 600/);
  assert.ok(sC600, "lista zakupów: Cargo 600 (wysuwany)");
  assert.equal(sC600.unitPrice, pricing.PRICES.hardware.cargo600);
  assert.ok(sh.totals.gross > 0, "wycena: suma brutto > 0");
});

test("S238e: 3D meshe — lodówka podblatowa (drzwi 600×714, kratka 100 mm, front w materiale kuchni) i piekarnik 450", () => {
  const fu = { appliance: "fridge-under", width: 600, height: 820, depth: 560, materialId: "m-white18" };
  const { g, out } = meshList(fu);
  g.updateMatrixWorld(true);
  assert.ok(out.length >= 7, "lodówka podblatowa: korpus + drzwi + kratka + szczeliny + uchwyt (" + out.length + ")");
  const fronts = out.filter((m) => m.material && m.material.name && m.material.name.startsWith("m-white18"));
  assert.equal(fronts.length, 1, "front drzwi w materiale kuchni");
  const door = fronts[0];
  const dw = door.geometry.parameters.width, dh = door.geometry.parameters.height, dd = door.geometry.parameters.depth;
  assert.ok(dw >= 585 && dw <= 600, "drzwi ~600 szerokości: " + dw);
  assert.ok(dh >= 700 && dh <= 716, "drzwi 600×714: " + dh);
  assert.ok(Math.abs(dd - 18) < 0.01, "drzwi 18 mm");
  assert.ok(door.position.y - dh / 2 >= 95 && door.position.y - dh / 2 <= 110, "drzwi nad kratką 100 mm: dół " + (door.position.y - dh / 2));
  assert.ok(door.position.y + dh / 2 <= 818 && door.position.y + dh / 2 >= 805, "drzwi pod blatem: góra " + (door.position.y + dh / 2));
  const handle = out.find((m) => m.geometry.parameters.height === 14 && m.geometry.parameters.depth === 22);
  assert.ok(handle, "uchwyt poziomy");
  assert.ok(handle.position.y > 700, "uchwyt u góry drzwi: " + handle.position.y);
  assert.ok(out.some((m) => m.geometry.parameters.height <= 110 && m.position.y < 120 && m.position.y > 0), "kratka wentylacyjna u dołu");
  const bb = new THREE.Box3().setFromObject(g);
  assert.ok(bb.max.x - bb.min.x <= 600.5 && bb.max.y - bb.min.y <= 820.5, "obrys 600×820");
  assert.ok(bb.max.z - bb.min.z <= 600, "głębokość w obrysie 560 (+uchwyt)");
  // piekarnik 450 (dekoracja)
  const ov = decorations.decorationById("piekarnik-450");
  const om = meshList({ appliance: "oven", width: ov.width, height: ov.height, depth: ov.depth });
  assert.ok(om.out.length > 0, "piekarnik 450: meshe");
  om.g.updateMatrixWorld(true);
  const ob = new THREE.Box3().setFromObject(om.g);
  assert.ok(ob.max.x - ob.min.x <= ov.width + 2 && ob.max.y - ob.min.y <= ov.height + 2, "piekarnik 450 w obrysie 446×595");
});
