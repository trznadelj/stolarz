// S276: uwagi uzytkownika 25.12 (feedback 13:10-14:28) - meble i dekoracje:
// 1) 20261225-131230-1ea2 - brak widocznych otworow konfirmatowych na zewnatrz (plecy HDF/MDF 3 mm),
// 2) 20261225-131251-790c - szuflady wpuszczone (inset) w szafce nocnej + opcja obok nakladanych,
// 3) 20261225-131106-c3a4 + 132337-ea80 - kinkiety na scianie zamiast lampek stojacych, inny zyrandol,
// 4) 20261225-131510-515a - lepszy fotel i monstera w mieszkaniu,
// 5) 20261225-132456-a67a - slupek zamiast pojedynczej szafki wiszacej w lazience z wanna,
// 6) 20261225-132642-b174 + 132616-79bc - kontakty w garazu i lepszy model wkretarki,
// 7) 20261225-132815-5832 - drzwi wejsciowe na srodku, waskie wysokie okno obok i lepszy model drzwi.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import "./helpers.mjs";
import { resetStore, resetStorage } from "./helpers.mjs";
import * as THREE from "three";
import * as store from "../../public/js/store.js";
import * as templates from "../../public/js/templates.js";
import * as cm from "../../public/js/cabinet-model.js";
import { computeDrilling } from "../../public/js/drilling.js";
import { ROOM_FURNISH, ROOM_OPENINGS, MIESZKANIE_FURNISH } from "../../public/js/rooms-data.js";
import * as decorations from "../../public/js/decorations.js";
import { applianceGroup } from "../../public/js/appliances.js";
import * as i18n from "../../public/js/i18n.js";

const read = (p) => fs.readFileSync(new URL("../../" + p, import.meta.url), "utf8");
const gen = (kind, over) => {
  resetStore(store); resetStorage();
  i18n.setLang("pl");
  const tpl = templates.getTemplate(kind);
  assert.ok(tpl, "szablon " + kind);
  return templates.generateFor(kind, Object.assign({}, tpl.defaults, over || {}));
};
const backsMdf = (els) => els.filter((e) => e.type === "panel" && e.materialId === "m-mdf3" && (e.thickness || 0) === 3);

test("S276 (1ea2): szafka nocna ma plecy HDF/MDF 3 mm - bez widocznych konfirmatow na bokach", () => {
  const els = gen("nocna", { materialId: "m-oak-natural18" });
  assert.equal(backsMdf(els).length, 1, "jedne plecy MDF 3 mm");
  assert.equal(els.filter((e) => e.backFix).length, 0, "brak konfirmatow plecow na zewnetrznej stronie boku");
  const back = backsMdf(els)[0];
  assert.equal(back.width, 450, "plecy na cala szerokosc korpusu");
  assert.equal(back.height, 500, "plecy na cala wysokosc korpusu");
  assert.ok(back.transform.z < -200, "plecy na zewnatrz tylu (z=-201.5): " + back.transform.z);
});

test("S276 (1ea2): szafki kuchenne/wiszace domyslnie z tylem MDF 3 mm, jawne board nadal dziala", () => {
  for (const kind of ["szafka-kuchenna", "szafka-wiszaca", "szuflady-kuchnia", "szafka-pod-zlew"]) {
    const els = gen(kind, { materialId: "m-white18" });
    assert.equal(backsMdf(els).length, 1, kind + ": plecy MDF 3 mm");
    assert.equal(els.filter((e) => e.backFix).length, 0, kind + ": bez konfirmatow plecow");
  }
  const board = gen("szafka-wiszaca", { materialId: "m-white18", backType: "board" });
  assert.equal(backsMdf(board).length, 0, "jawne backType=board: brak MDF");
  assert.ok(board.filter((e) => e.backFix).length >= 2, "jawne board: konfirmaty plecow zostaja");
});

test("S276 (790c): szuflady w szafce nocnej wpuszczone (inset) - lico z czolem, szczelina 3 mm", () => {
  const W = 450, H = 500, D = 400, t = 18;
  const tpl = templates.getTemplate("nocna");
  assert.equal(tpl.defaults.drawerMount, "inset", "domyslnie wpuszczone");
  const els = gen("nocna", { materialId: "m-oak-natural18" });
  const drs = els.filter((e) => e.type === "drawer");
  assert.equal(drs.length, 2, "2 szuflady");
  const innerW = W - 2 * t;
  for (const d of drs) {
    assert.equal(d.drawerMount, "inset");
    assert.equal(d.mountGap, 3);
    assert.ok(Math.abs(d.transform.z - (D / 2 - t)) < 0.01, "srodek frontu cofniety o plyte (lico na D/2): " + d.transform.z);
    assert.ok(Math.abs((d.transform.z + d.frontThickness) - D / 2) < 0.01, "lico frontu = czolo korpusu");
    assert.ok(Math.abs(d.width - (innerW - 6)) < 0.01, "szerokosc w swietle - 6 mm: " + d.width);
    assert.ok(d.transform.y - d.height / 2 >= t + 3 - 0.01, "dolny front 3 mm nad dnem");
    assert.ok(d.transform.y + d.height / 2 <= H - t - 3 + 0.01, "gorny front 3 mm pod wierzchem");
  }
  const sorted = drs.slice().sort((a, b) => b.transform.y - a.transform.y);
  const gap = (sorted[0].transform.y - sorted[0].height / 2) - (sorted[1].transform.y + sorted[1].height / 2);
  assert.ok(Math.abs(gap - 3) < 0.05, "szczelina miedzy frontami 3 mm: " + gap);
  // stara opcja nakladana nadal dostepna
  const ex = gen("nocna", { materialId: "m-oak-natural18", drawerMount: "external" });
  const de = ex.filter((e) => e.type === "drawer");
  assert.equal(de.length, 2);
  for (const d of de) {
    assert.notEqual(d.drawerMount, "inset");
    assert.ok(Math.abs(d.transform.z - D / 2) < 0.01, "nakladana: srodek na czole korpusu");
    assert.ok(Math.abs(d.width - (W - 6)) < 0.01, "nakladana: pelna szerokosc - 6 mm");
  }
});

test("S276 (790c): opcja drawerMount dziala tez w kreatorze mebla (mebel-generyczny), takze per modul", () => {
  const base = {
    kind: "mebel-generyczny", type: "skrzydlowa", width: 600, height: 700, depth: 400, thickness: 18,
    materialId: "m-oak-natural18", plinth: { enabled: false, height: 0, type: "board" },
    sections: [{ width: 564, modules: [{ type: "drawer", count: 2, height: 300 }] }],
    doors: { perSection: [{ count: 0, rows: 1, splitH: 0 }], overlay: true, gap: 4, drawerGap: 3 },
    drawerMount: "inset"
  };
  resetStore(store);
  const els = templates.generateFor("mebel-generyczny", cm.normalizeCabinetConfig(base));
  const drs = els.filter((e) => e.type === "drawer");
  assert.equal(drs.length, 2);
  for (const d of drs) {
    assert.equal(d.drawerMount, "inset");
    assert.ok(Math.abs(d.transform.z - (400 / 2 - 18)) < 0.01, "generic inset: z = D/2 - t");
    assert.ok(Math.abs(d.width - (564 - 6)) < 0.01, "generic inset: szerokosc w swietle - 6");
  }
  // per-modul: mount=inset dziala nawet gdy cfg.drawerMount=external
  const cfg2 = JSON.parse(JSON.stringify(base));
  cfg2.drawerMount = "external";
  cfg2.sections[0].modules[0].mount = "inset";
  resetStore(store);
  const els2 = templates.generateFor("mebel-generyczny", cm.normalizeCabinetConfig(cfg2));
  assert.equal(els2.filter((e) => e.type === "drawer")[0].drawerMount, "inset", "mount per modul");
});

test("S276 (790c): wiercenia i DRC uwzgledniaja szuflady wpuszczone", () => {
  const els = gen("nocna", { materialId: "m-oak-natural18" });
  const drs = els.filter((e) => e.type === "drawer");
  const res = computeDrilling(drs, null);
  for (const d of drs) {
    const front = (((res[d.id] || {}).drawer || {}).front) || [];
    assert.ok(front.some((h) => h.type === "confirmat-face"), "otwory konfirmatow w froncie szuflady");
    assert.ok(front.some((h) => /handle/.test(h.type)), "otwory uchwytu w froncie szuflady");
    for (const h of front) {
      assert.ok(h.x >= 0 && h.x <= d.width + 0.01, "otwor w szerokosci frontu (inset): " + h.x + " / " + d.width);
      assert.ok(h.y >= 0 && h.y <= d.height + 0.01, "otwor w wysokosci frontu (inset): " + h.y + " / " + d.height);
    }
  }
  const drcSrc = read("public/js/drc.js");
  assert.match(drcSrc, /el\.drawerMount === 'inset' \? 0 : ft/, "DRC: zakres wysuwu inset liczony od wewnetrznej strony frontu");
});

test("S276 (c3a4): Poddasze - kinkiety na scianie zamiast lampek stojacych", () => {
  const list = ROOM_FURNISH["Poddasze"];
  assert.equal(list.filter((f) => f.dec === "lampka").length, 0, "brak lampek stojacych");
  const kin = list.filter((f) => f.dec === "kinkiet");
  assert.equal(kin.length, 2, "2 kinkiety na scianie za lozkiem");
  for (const k of kin) {
    assert.equal(k.z, -1665, "kinkiet przy scianie tylnej (z=-1750)");
    assert.equal(k.y, 1250, "wysokosc kinkietu 1250");
    assert.ok(k.x === -900 || k.x === 1150, "nad szafkami nocnymi");
  }
  assert.ok(list.filter((f) => f.kind === "nocna").length === 2, "2 szafki nocne");
});

test("S276 (ea80): Poddasze - szafa pod skos - kinkiety na scianie i inny zyrandol", () => {
  const list = ROOM_FURNISH["Poddasze — szafa pod skos"];
  assert.equal(list.filter((f) => f.dec === "lampka").length, 0, "brak lampek stojacych");
  const kin = list.filter((f) => f.dec === "kinkiet");
  assert.equal(kin.length, 2, "2 kinkiety na lewej scianie (x=-2000)");
  for (const k of kin) {
    assert.equal(k.x, -1915);
    assert.equal(k.y, 1250);
    assert.equal(k.ry, 90);
    // S291: lozko z szafkami przesuniete o 250 mm w glab (drzwi otwieraja sie swobodnie)
    assert.ok(k.z === -800 || k.z === 1300);
  }
  assert.equal(list.filter((f) => f.dec === "lampa-sufitowa").length, 0, "stary zyrandol usuniety");
  const zy = list.filter((f) => f.dec === "zyrandol");
  assert.equal(zy.length, 1, "nowy zyrandol");
  assert.equal(zy[0].x, -1200);
});

test("S276 (a67a): Lazienka z wanna - caly slupek zamiast pojedynczej szafki wiszacej", () => {
  const list = ROOM_FURNISH["Łazienka z wanną"];
  assert.equal(list.filter((f) => f.kind === "szafka-wiszaca").length, 0, "brak szafki wiszacej");
  const col = list.filter((f) => f.kind === "slupek");
  assert.equal(col.length, 1, "slupek");
  assert.equal(col[0].overrides.width, 600);
  assert.equal(col[0].overrides.height, 2100);
  assert.equal(col[0].overrides.depth, 320);
  assert.equal(col[0].overrides.doors, 2);
  assert.equal(col[0].y || 0, 0, "slupek stoi na podlodze");
  const els = gen("slupek", Object.assign({ materialId: "m-whitegloss18" }, col[0].overrides));
  assert.equal(els.filter((e) => e.type === "door").length, 2, "2 skrzydla slupka");
  const maxY = Math.max(...els.map((e) => (e.transform.y || 0) + (e.height || 0) / 2));
  assert.ok(maxY <= 2500, "slupek miesci sie pod sufitem 2500: " + maxY);
  const inside = Math.abs(col[0].x) + col[0].overrides.depth / 2 <= 1800 + 1;
  assert.ok(inside, "slupek przy lewej scianie (x=-1800)");
});

test("S276 (515a): mieszkanie - poprawiony fotel (geometria/material) i monstera (proceduralna)", () => {
  const g = new THREE.Group();
  applianceGroup({ appliance: "armchair", width: 900, height: 700, depth: 900, materialId: "m-oak-natural18" }, g);
  let meshCount = 0;
  g.traverse((o) => { if (o.isMesh) meshCount++; });
  assert.ok(meshCount >= 16, "fotel: bogatsza geometria (siatki: " + meshCount + ")");
  g.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(g);
  const sz = bb.getSize(new THREE.Vector3());
  assert.ok(sz.y >= 600 && sz.y <= 760, "fotel: wysokosc zgodna z h=700: " + sz.y.toFixed(1));
  assert.ok(sz.x <= 920 && sz.z <= 920, "fotel: miesci sie w gabarycie 900x900");
  const appSrc = read("public/js/appliances.js");
  assert.match(appSrc, /S276: fotel - nowa, lzejsza bryla/, "fotel: nowa bryla z walkiem i poduszka");
  // monstera-srednia: proceduralna zamiast GLB
  const dec = decorations.decorationById("monstera-srednia");
  assert.ok(dec && dec.proc === "monstera", "monstera-srednia: model proceduralny");
  assert.ok(!dec.model, "monstera-srednia: bez starego GLB");
  const mg = new THREE.Group();
  applianceGroup({ appliance: "monstera", width: 900, height: 1000, depth: 900, materialId: "m-oak-natural18" }, mg);
  let leaves = 0; const colors = new Set(); let total = 0;
  mg.traverse((o) => {
    if (o.isMesh) { total++; if (o.material && o.material.side === THREE.DoubleSide) leaves++; if (o.material && o.material.color) colors.add(o.material.color.getHex()); }
  });
  assert.ok(total >= 25, "monstera: pnie i liscie (siatki: " + total + ")");
  assert.ok(leaves >= 9, "monstera: min. 9 lisci (DoubleSide): " + leaves);
  assert.ok(colors.size >= 3, "monstera: zroznicowana zielen/paleta");
  assert.match(appSrc, /S276: monstera doniczkowa \(proceduralna/, "monstera: nowy model proceduralny");
  const mi = MIESZKANIE_FURNISH;
  assert.ok(mi.filter((f) => f.dec === "fotel").length >= 1, "mieszkanie: fotel");
  assert.ok(mi.some((f) => f.dec === "monstera-srednia"), "mieszkanie: kwiatek (monstera-srednia)");
});

test("S276 (b174/79bc): Garaz - dodatkowe kontakty i lepsza wkretarka", () => {
  const list = ROOM_FURNISH["Garaż"];
  const sock = list.filter((f) => f.dec === "gniazdko" || f.dec === "gniazdko-podwojne");
  assert.ok(sock.length >= 7, "wiecej kontaktow w garazu (jest " + sock.length + ")");
  const newOnes = list.filter((f) => f.dec === "gniazdko-podwojne" && f.y === 1050);
  assert.ok(newOnes.length >= 4, "4 nowe podwojne kontakty na scianach: " + newOnes.length);
  for (const s of newOnes) {
    assert.ok(Math.abs(s.x) <= 2500 && Math.abs(s.z) <= 3000, "kontakt w obrebie garazu 5000x6000");
  }
  const nearBench = newOnes.filter((s) => s.z === -2984);
  assert.ok(nearBench.length >= 2, "kontakty na scianie za stolem warsztatowym");
  const g = new THREE.Group();
  applianceGroup({ appliance: "drill", width: 260, height: 240, depth: 90, materialId: "m-oak-natural18" }, g);
  let n = 0; g.traverse((o) => { if (o.isMesh) n++; });
  assert.ok(n >= 25, "wkretarka: lepszy model (siatki: " + n + ")");
  g.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(g);
  assert.ok(bb.max.y > 180 && bb.max.y < 280, "wkretarka: wysokosc ~240: " + bb.max.y.toFixed(1));
  const appSrc = read("public/js/appliances.js");
  assert.match(appSrc, /S276: lepszy model wiertarko-wkretarki/, "wkretarka: nowy model");
  assert.match(appSrc, /pierscien momentu/, "wkretarka: pierscien momentu");
});

test("S276 (5832): Przedpokoj - drzwi wejsciowe na srodku i waskie wysokie okno obok", () => {
  const ops = ROOM_OPENINGS["Przedpokój"];
  const front = ops.filter((o) => o.wall === "front");
  const door = front.find((o) => o.type === "door");
  assert.ok(door, "drzwi wejsciowe na scianie frontowej");
  assert.equal(door.pos, 0.5, "drzwi na srodku sciany (2000 mm)");
  const win = front.find((o) => o.type === "window");
  assert.ok(win, "waske wysokie okno obok drzwi");
  // S286 (uwaga 154159-b253): okno 300x1800 przerobione na pelna wysokosc drzwi (2000), od podlogi (sill 0), stale (fixed)
  assert.equal(win.w, 300, "szerokosc okna 300 mm");
  assert.equal(win.h, 2000, "wysokosc okna = wysokosc drzwi 2000 mm");
  assert.equal(win.sill, 0, "okno od podlogi (parapet 0)");
  assert.equal(win.winType, "fixed", "okno stale (fixed)");
  assert.equal(win.winFrame, "steel", "stalowa rama");
  assert.ok(win.sill + win.h <= 2500, "okno pod sufitem 2500");
  // brak nakladania z drzwiami (drzwi 900 na srodku)
  const cxDoor = (door.pos - 0.5) * 2000, cxWin = (win.pos - 0.5) * 2000;
  assert.ok(Math.abs(cxWin) - 150 > Math.abs(cxDoor) + 450, "okno poza skrzydlem drzwi (luz " + Math.round(Math.abs(cxWin) - 150 - 450) + " mm)");
});

test("S276 (5832): lepszy model drzwi - oscieznica i plynienia w scene.js", () => {
  const src = read("public/js/scene.js");
  assert.match(src, /S276: lepszy model drzwi wejsciowych/);
  assert.match(src, /const frameMat = new THREE\.MeshStandardMaterial/);
  assert.match(src, /mkFrame\(fw, doorH \+ fw, fd/, "futryny oscieznicy");
  assert.match(src, /mkFrame\(doorW \+ 2 \* fw, fw, fd/, "nadproze oscieznicy");
  assert.match(src, /addDoorPanel\(0, 1480 - doorH \/ 2/, "gorny panel skrzydla (lokalnie)");
  assert.match(src, /addDoorPanel\(0, 540 - doorH \/ 2/, "dolny panel skrzydla (lokalnie)");
  assert.match(src, /addKlamka\(pivot, true, iz, doorW - 70, hy, 10\)/, "klamka zostaje");
});

test("S276: i18n - etykiety frontow szuflad PL/EN i parytet", () => {
  const par = i18n.checkI18nParity();
  assert.ok(par.ok, "parytet i18n: " + JSON.stringify(par.missingInPl.concat(par.missingInEn)));
  assert.equal(i18n.tIn("a.drawerMount", "pl"), "Fronty szuflad");
  assert.equal(i18n.tIn("a.drawer.inset", "pl"), "Wpuszczone (w korpusie)");
  assert.equal(i18n.tIn("a.drawer.inset", "en"), "Inset (flush)");
});
