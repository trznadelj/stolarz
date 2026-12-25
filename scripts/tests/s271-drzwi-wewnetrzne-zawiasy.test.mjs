// S271: drzwi wpuszczone (doorMount === 'internal') - geometria zawiasow INSET:
// plytka montazowa na wewnetrznej sciance boku (w granicach grubosci), przegub/oś obrotu na licu frontu
// (z = +t/2), łącznik miseczki dochodzi do przegubu, pivot drzwi na krawedzi frontu. Brak regresji nakladanych.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import "./helpers.mjs";
import { resetStore, resetStorage } from "./helpers.mjs";
import * as THREE from "three";
import * as store from "../../public/js/store.js";
import * as templates from "../../public/js/templates.js";
import { hingeLayout, buildHingeShape } from "../../public/js/hinge-shapes.js";
import { computeDrilling } from "../../public/js/drilling.js";

const read = (p) => fs.readFileSync(new URL("../../" + p, import.meta.url), "utf8");

function genCabinet(kind, overrides) {
  resetStore(store); resetStorage();
  const tpl = templates.getTemplate(kind);
  assert.ok(tpl, "szablon " + kind);
  const params = Object.assign({}, tpl.defaults, { materialId: "m-oak-natural18" }, overrides || {});
  return templates.generateFor(kind, params);
}
const doorsOf = (els) => els.filter((e) => e && e.type === "door" && e.doorType !== "sliding" && e.doorType !== "pullout");

function meshes(root) {
  const out = [];
  root.traverse((o) => { if (o.isMesh) out.push(o); });
  return out;
}
function byPart(root, part) {
  return meshes(root).filter((m) => m.userData && m.userData.part === part);
}
function worldBox(mesh) {
  mesh.updateWorldMatrix(true, false);
  const bb = mesh.geometry.boundingBox || (mesh.geometry.computeBoundingBox(), mesh.geometry.boundingBox);
  return new THREE.Box3().copy(bb).applyMatrix4(mesh.matrixWorld);
}
function partBox(root, part) {
  const b = new THREE.Box3();
  for (const m of byPart(root, part)) b.union(worldBox(m));
  return b;
}
function centerOf(mesh) { return worldBox(mesh).getCenter(new THREE.Vector3()); }

test("S271: szafka prosta z drzwiami wewnetrznymi - szablon oznacza montaz i szczeline", () => {
  const W = 600, H = 720, D = 300, t = 18;
  const elsIn = genCabinet("szafka", { width: W, height: H, depth: D, thickness: t, doors: 1, doorMount: "internal", doorOpenDir: "left" });
  const dIn = doorsOf(elsIn);
  assert.equal(dIn.length, 1, "jedno skrzydlo");
  assert.equal(dIn[0].doorMount, "internal", "drzwi wewnetrzne oznaczone doorMount=internal");
  assert.equal(dIn[0].hingeType, "cup-inset", "domyslny zawias dla wpuszczonych to inset");
  assert.ok(Math.abs(dIn[0].transform.z - (D / 2 - t / 2)) < 0.01, "front wpuszczony: srodek w polowie plyty za licem");
  assert.ok(Math.abs(dIn[0].width - ((W - 2 * t) - 6)) < 0.01, "szerokosc skrzydla w swietle - 6 mm");
  assert.ok(Math.abs(dIn[0].mountGap - 3) < 0.01, "szczelina skrzydlo-bok 3 mm: " + dIn[0].mountGap);

  const elsEx = genCabinet("szafka", { width: W, height: H, depth: D, thickness: t, doors: 1, doorMount: "external" });
  const dEx = doorsOf(elsEx);
  assert.equal(dEx.length, 1);
  assert.notEqual(dEx[0].doorMount, "internal", "nakladane bez flagi internal");
  assert.notEqual(dEx[0].hingeType, "cup-inset", "nakladane: stare zawiasy");
  assert.ok(Math.abs(dEx[0].transform.z - (D / 2 + t / 2)) < 0.01, "front nakladany przed licem korpusu");
});

test("S271: geometria zawiasu INSET - plytka w plycie bocznej, przegub na licu frontu, pucha w drzwiach", () => {
  const W = 600, D = 300, t = 18;
  const els = genCabinet("szafka", { width: W, height: 720, depth: D, thickness: t, doors: 1, doorMount: "internal", doorOpenDir: "left" });
  const dr = doorsOf(els)[0];
  const opts = { width: dr.width, thickness: dr.thickness, mount: dr.doorMount, mountGap: dr.mountGap };
  const L = hingeLayout("cup", opts);
  assert.equal(L.insetMount, true, "zawias traktowany jako inset");
  const face = L.half + L.mountGap; // wewnetrzne lico boku w ukladzie drzwi
  assert.ok(Math.abs(face - (W / 2 - t)) < 0.01, "lico boku = W/2 - t: " + face);
  assert.ok(Math.abs(L.knuckleX - L.half) < 1e-6, "przegub na krawedzi drzwi");
  assert.ok(Math.abs(L.knuckleZ - t / 2) < 1e-6, "przegub na LICU frontu (z=+t/2): " + L.knuckleZ);
  assert.ok(Math.abs(L.plateZ - (t / 2 - 38)) < 1e-6, "plytka ~38 mm od czoła korpusu: " + L.plateZ);
  assert.ok(L.plateX >= face && L.plateX <= face + t, "plytka w granicach grubosci boku: " + L.plateX);

  const { door, fixed } = buildHingeShape(THREE, "cup", opts);
  door.updateMatrixWorld(true); fixed.updateMatrixWorld(true);
  // plytka montazowa: w granicach plyty bocznej [face, face+t] i przy czole (~38 mm)
  const pb = partBox(fixed, "plate");
  assert.ok(pb.min.x >= face - 0.01, "plytka nie wystaje do wnetrza szafki: min.x=" + pb.min.x.toFixed(2));
  assert.ok(pb.max.x <= face + t + 0.01, "plytka nie wychodzi poza bok: max.x=" + pb.max.x.toFixed(2));
  assert.ok(pb.min.z < L.plateZ && pb.max.z > L.plateZ, "plytka przy swoim miejscu w Z");
  // przegub (ucha) na osi obrotu: x=polowa szerokosci drzwi, z=+t/2 (lico frontu wpuszczonego)
  const ears = byPart(fixed, "knuckle-ear");
  assert.ok(ears.length >= 2, "ucha przegubu po stronie korpusu");
  for (const e of ears) {
    const c = centerOf(e);
    assert.ok(Math.abs(c.x - L.half) < 0.5, "przegub x na krawedzi drzwi: " + c.x.toFixed(2));
    assert.ok(Math.abs(c.z - t / 2) < 0.5, "przegub z na licu frontu: " + c.z.toFixed(2));
  }
  // zawias łączy sciankę z frontem: czesc stała zaczyna sie na plycie i siega przegubu
  const fb = new THREE.Box3();
  for (const m of meshes(fixed)) fb.union(worldBox(m));
  assert.ok(fb.max.x >= face - 0.01, "czesc stała na sciance boku");
  assert.ok(fb.min.x <= face, "czesc stała siega w glab szafki");
  // pucha 35 mm w drzwiach (wewnetrzna scianka, 21,5 mm od krawedzi) - w granicach skrzydla
  const cup = byPart(door, "cup-shell")[0];
  assert.ok(cup, "płaszcz puchy w X-ray");
  const cc = centerOf(cup);
  assert.ok(Math.abs(cc.x - (L.half - 21.5)) < 0.6, "pucha 21,5 mm od krawedzi: " + cc.x.toFixed(2));
  assert.ok(cc.z >= -t / 2 && cc.z <= t / 2, "pucha w grubosci frontu: " + cc.z.toFixed(2));
  // łącznik miseczki dochodzi do przegubu (skret do lica frontu)
  const link = byPart(door, "cup-link")[0];
  assert.ok(link, "łącznik miseczki");
  const lb = worldBox(link);
  assert.ok(lb.max.z >= t / 2 - 1.5, "łącznik dochodzi do przegubu na licu: max.z=" + lb.max.z.toFixed(2));
});

test("S271: brak regresji - drzwi nakladane maja stara geometrie (przegub na wewnetrznej sciance)", () => {
  const L = hingeLayout("cup", { width: 600, thickness: 18 });
  assert.equal(L.insetMount, false);
  assert.ok(Math.abs(L.knuckleZ - (-9)) < 1e-6, "nakladane: zFace=-t/2");
  assert.ok(Math.abs(L.plateX - (300 - 15)) < 1e-6, "nakladane: plytka 15 mm od krawedzi");
  assert.ok(Math.abs(L.plateZ - (-9 - 34 - 4)) < 1e-6, "nakladane: plateZ = zFace - 38");
  const { fixed } = buildHingeShape(THREE, "cup", { width: 600, thickness: 18 });
  fixed.updateMatrixWorld(true);
  const ear = centerOf(byPart(fixed, "knuckle-ear")[0]);
  assert.ok(Math.abs(ear.z - (-9)) < 0.5, "nakladane: przegub na wewnetrznej sciance drzwi");
});

test("S271: pivot drzwi wpuszczonych na krawedzi frontu (scene.js)", () => {
  const scene = read("public/js/scene.js");
  assert.match(scene, /const isInsetDoor = el\.doorMount === 'internal'/, "scene rozpoznaje drzwi wpuszczone");
  assert.match(scene, /if \(isInsetDoor\) panel\.position\.z = -\(el\.thickness \|\| 18\) \/ 2/, "panel w el.transform.z");
  assert.match(scene, /if \(isInsetDoor\) pivot\.position\.set\(hingeSign \* \(el\.width \/ 2\), 0, \(el\.thickness \|\| 18\) \/ 2\)/, "pivot na licu frontu");
  // swiat: transform.z frontu wpuszczonego = D/2 - t/2; pivot = z + t/2 = D/2 (lico korpusu)
  const D = 300, t = 18;
  const zDoor = D / 2 - t / 2;
  assert.ok(Math.abs((zDoor + t / 2) - D / 2) < 1e-9, "pivot wypada na licu korpusu");
  const hinge = read("public/js/hinge.js");
  assert.match(hinge, /const insetMount = el\.doorMount === 'internal' && cupFamily/, "buildHinge przekazuje montaz");
  assert.match(hinge, /mount: el\.doorMount, mountGap/, "buildHingeShape dostaje montaz i szczeline");
});

test("S271: wiercenia - pucha w drzwiach, plytka na sciance boku (instrukcja/X-ray)", () => {
  const els = genCabinet("szafka", { width: 600, height: 720, depth: 300, thickness: 18, doors: 1, doorMount: "internal", doorOpenDir: "left" });
  const dr = doorsOf(els)[0];
  const res = computeDrilling(els, null);
  const dh = (res[dr.id] && res[dr.id].whole) || [];
  const cups = dh.filter((h) => h.type === "hinge-cup");
  assert.equal(cups.length, dr.hingeCount, "pucha przy kazdym zawiasie");
  const cupX = dr.hingeSide === "right" ? dr.width - 21.5 : 21.5;
  for (const c of cups) assert.ok(Math.abs(c.x - cupX) < 0.05, "pucha 21,5 od krawedzi zawiasu: " + c.x);
  // płytka na lewym boku (drzwi lewe) - otwory wiercone w sciance boku, nie w powietrzu
  const leftSide = els.find((e) => e.type === "panel" && e.transform.x < 0 && Math.abs(e.transform.ry) > 1);
  assert.ok(leftSide, "lewy bok korpusu");
  const sh = (res[leftSide.id] && res[leftSide.id].whole) || [];
  const plates = sh.filter((h) => h.type === "hinge-plate");
  assert.ok(plates.length >= dr.hingeCount, "otwory plytek zawiasow na boku: " + plates.length);
  // wszystkie otwory plytki mieszcza sie w plycie (w granicach szerokosci/wysokosci)
  for (const p of plates) {
    assert.ok(p.x >= 0 && p.x <= leftSide.width, "x w plycie: " + p.x);
    assert.ok(p.y >= 0 && p.y <= leftSide.height, "y w plycie: " + p.y);
  }
  // przy czole korpusu (37-40 mm od przedniej krawedzi boku w lokalnym ukladzie plyty)
  const xs = plates.map((p) => p.x).sort((a, b) => a - b);
  assert.ok(xs[0] > 15 && xs[0] < 80, "plytka blisko przedniej krawedzi boku: " + xs[0]);
});

test("S271: szafa wysoka i szafka narozna - drzwi wpuszczone nie psuja szablonow", () => {
  const tall = genCabinet("szafa", { width: 1200, height: 2000, depth: 600, thickness: 18, doors: 2, doorMount: "internal" });
  const td = doorsOf(tall);
  assert.equal(td.length, 2, "2 skrzydla szafy");
  for (const d of td) {
    assert.equal(d.doorMount, "internal");
    assert.ok(d.mountGap > 0 && d.mountGap < 18, "szczelina skrzydlo-bok: " + d.mountGap);
    const L = hingeLayout("cup", { width: d.width, thickness: d.thickness, mount: d.doorMount, mountGap: d.mountGap });
    const face = L.half + L.mountGap;
    assert.ok(L.plateX >= face && L.plateX <= face + 18, "plytka w granicach boku (szafa)");
    assert.ok(Math.abs(L.knuckleZ - d.thickness / 2) < 1e-6, "przegub na licu (szafa)");
  }
  const corner = genCabinet("szafka-narozna", {});
  const cd = doorsOf(corner);
  assert.ok(cd.length >= 1, "drzwi szafki naroznej");
  for (const d of cd) {
    assert.notEqual(d.doorMount, "internal", "narozna skosna bez trybu inset");
    const L = hingeLayout(d.hingeType || "cup", { width: d.width, thickness: d.thickness || 18 });
    assert.ok(Math.abs(L.knuckleZ - (-(d.thickness || 18) / 2)) < 1e-6, "narozna: stare nakladane zawiasy bez regresji");
  }
});
