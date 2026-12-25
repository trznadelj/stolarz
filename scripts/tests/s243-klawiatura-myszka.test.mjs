// S243: realistyczne modele dekoracji klawiatura (440×22×140) i myszka (70×32×105).
import test from "node:test";
import assert from "node:assert/strict";
import "./helpers.mjs";
import * as THREE from "three";
import * as decorations from "../../public/js/decorations.js";
import { applianceGroup } from "../../public/js/appliances.js";

const meshList = (g) => { const out = []; g.traverse((o) => { if (o.isMesh) out.push(o); }); return out; };
const build = (appliance, dims) => { const g = new THREE.Group(); applianceGroup(Object.assign({ appliance }, dims), g); g.updateMatrixWorld(true); return { g, meshes: meshList(g), bb: new THREE.Box3().setFromObject(g) }; };

test("S243a: klawiatura — klinowaty korpus, 6 rzędów / 81 keycapów z fazą, spacja + Enter + Shift, LED, obrys 440×22×140", () => {
  const dec = decorations.decorationById("klawiatura");
  assert.ok(dec, "dekoracja klawiatura istnieje");
  assert.equal(dec.proc, "keyboard"); assert.equal(dec.width, 440); assert.equal(dec.height, 22); assert.equal(dec.depth, 140);
  const { meshes, bb } = build("keyboard", { width: 440, height: 22, depth: 140 });
  const caps = meshes.filter((m) => m.userData.keycap === true);
  assert.ok(caps.length > 20, "klawiatura ma >20 keycapów: " + caps.length);
  assert.ok(caps.length >= 75 && caps.length <= 90, "klawiatura ~80 klawiszy: " + caps.length);
  assert.equal(caps.length, 81, "81 keycapów (6 rzędów po 15 jednostek)");
  // 6 rzędów
  const rowsZ = new Set(caps.map((c) => Math.round(c.position.z / 4)));
  assert.equal(rowsZ.size, 6, "6 rzędów klawiszy");
  // szerokie klawisze
  const space = caps.filter((c) => c.userData.keyKind === "space");
  const enter = caps.filter((c) => c.userData.keyKind === "enter");
  const shift = caps.filter((c) => c.userData.keyKind === "shift");
  assert.equal(space.length, 1, "jedna spacja");
  assert.ok(enter.length >= 1, "klawisz Enter (3u)");
  assert.ok(shift.length >= 3, "klawisze Shift/modyfikatory 2u");
  const plainW = caps.find((c) => !c.userData.keyKind).geometry ? caps.find((c) => !c.userData.keyKind) : null;
  // szerokość spacji w świecie = skala * szerokość jednostkowa geometrii (~1)
  assert.ok(space[0].scale.x > 5 * 0.8 * 24 && space[0].scale.x < 140, "spacja ~5u: " + space[0].scale.x.toFixed(1));
  assert.ok(space[0].scale.x > 2.5 * caps.find((c) => c.userData.keyKind === "shift").scale.x, "spacja szersza od Shift");
  // keycapy mają fazę (Extrude z bevel) — geometria nie jest prostym pudełkiem 24 wierzchołków
  const capGeo = caps[0].geometry;
  assert.ok(capGeo.attributes.position.count > 24, "keycap z fazą (bevel): " + capGeo.attributes.position.count + " wierzchołków");
  // keycapy są na klinie: tylny rząd wyżej niż przedni
  const ys = caps.map((c) => ({ z: c.position.z, y: c.position.y }));
  const back = ys.filter((p) => p.z < -20).reduce((a, p) => a + p.y, 0) / ys.filter((p) => p.z < -20).length;
  const front = ys.filter((p) => p.z > 20).reduce((a, p) => a + p.y, 0) / ys.filter((p) => p.z > 20).length;
  assert.ok(back > front + 1, "klin: tył keycapów wyżej niż przód (" + back.toFixed(1) + " > " + front.toFixed(1) + ")");
  // korpus + keycapy + LED
  assert.ok(meshes.some((m) => m.material && m.material.emissiveIntensity > 0.2), "podświetlenie LED");
  // obrys w deklarowanych wymiarach
  const bw = bb.max.x - bb.min.x, bh = bb.max.y - bb.min.y, bd = bb.max.z - bb.min.z;
  assert.ok(bw <= 440.5 && bh <= 22.5 && bd <= 140.5, "klawiatura w obrysie 440×22×140: " + bw.toFixed(1) + "×" + bh.toFixed(1) + "×" + bd.toFixed(1));
  assert.ok(bw >= 400 && bh >= 15 && bd >= 120, "klawiatura wypełnia gabaryt: " + bw.toFixed(1) + "×" + bh.toFixed(1) + "×" + bd.toFixed(1));
  assert.ok(bb.min.y >= -0.5 && bb.min.y <= 0.5, "stoi na blacie (y=0): " + bb.min.y.toFixed(2));
});

test("S243b: myszka — zaokrąglony korpus (elipsoidy), przyciski L/P, kółko scrolla z piastą, DPI, połysk 0.35, obrys 70×32×105", () => {
  const dec = decorations.decorationById("myszka");
  assert.ok(dec, "dekoracja myszka istnieje");
  assert.equal(dec.proc, "mouse"); assert.equal(dec.width, 70); assert.equal(dec.height, 32); assert.equal(dec.depth, 105);
  const { g, meshes, bb } = build("mouse", { width: 70, height: 32, depth: 105 });
  assert.ok(meshes.length >= 10, "myszka: korpus + garb + 2 przyciski + kółko + piasta + rowki + DPI + podstawa (" + meshes.length + ")");
  // zaokrąglony korpus: SphereGeometry (elipsoidy) — nie prosty BoxGeometry
  const spheres = meshes.filter((m) => m.geometry && m.geometry.type === "SphereGeometry");
  assert.ok(spheres.length >= 4, "elipsoidalny korpus/garb/przyciski L/P: " + spheres.length + " sfer");
  assert.ok(meshes.some((m) => m.userData.mouseBody === true), "korpus myszki");
  // przyciski L/P
  const left = meshes.find((m) => m.userData.mouseButton === "left");
  const right = meshes.find((m) => m.userData.mouseButton === "right");
  assert.ok(left && right, "przyciski L i P");
  assert.ok(left.position.x < 0 && right.position.x > 0, "L po lewej, P po prawej");
  assert.ok(Math.abs(left.position.x + right.position.x) < 0.01, "symetryczne przyciski");
  // kółko scrolla: walec (oś X) nad korpusem, między przyciskami, z piastą i rowkami
  const wheel = meshes.find((m) => m.userData.mouseWheel === true);
  assert.ok(wheel, "kółko scrolla");
  assert.ok(/CylinderGeometry/.test(wheel.geometry.type), "kółko to walec");
  assert.ok(Math.abs(wheel.rotation.z - Math.PI / 2) < 0.01, "oś kółka wzdłuż X");
  assert.ok(Math.abs(wheel.position.x) < 1, "kółko na środku (między przyciskami)");
  assert.ok(wheel.position.y > 20, "kółko wystaje nad korpus");
  assert.ok(hubCount(meshes) >= 1, "piasta kółka (stal)");
  const ridges = meshes.filter((m) => m.geometry && m.geometry.type === "BoxGeometry" && m.position.z > 10 && m.position.y > 20);
  assert.ok(ridges.length >= 5, "rowki na kółku: " + ridges.length);
  // w dotyku: ciemny plastik, połysk roughness 0.35
  const bodyMesh = meshes.find((m) => m.userData.mouseBody === true);
  assert.ok(Math.abs(bodyMesh.material.roughness - 0.35) < 0.001, "korpus roughness 0.35");
  assert.ok(Math.abs(left.material.roughness - 0.35) < 0.001, "przyciski roughness 0.35");
  assert.ok(bodyMesh.material.color.getHex() < 0x505050, "ciemny plastik");
  // przycisk DPI za kółkiem
  const dpi = meshes.filter((m) => m.position.z < 0 && m.position.y > 24 && m.geometry && m.geometry.type !== "SphereGeometry");
  assert.ok(dpi.length >= 1, "przycisk DPI za kółkiem");
  // obrys
  const bw = bb.max.x - bb.min.x, bh = bb.max.y - bb.min.y, bd = bb.max.z - bb.min.z;
  assert.ok(bw <= 70.5 && bh <= 32.5 && bd <= 105.5, "myszka w obrysie 70×32×105: " + bw.toFixed(1) + "×" + bh.toFixed(1) + "×" + bd.toFixed(1));
  assert.ok(bw >= 55 && bh >= 22 && bd >= 85, "myszka wypełnia gabaryt: " + bw.toFixed(1) + "×" + bh.toFixed(1) + "×" + bd.toFixed(1));
  assert.ok(bb.min.y >= -0.5 && bb.min.y <= 0.5, "stoi na blacie (y=0): " + bb.min.y.toFixed(2));
});

function hubCount(meshes) {
  return meshes.filter((m) => m.geometry && /CylinderGeometry/.test(m.geometry.type) && m.material && m.material.metalness > 0.7).length;
}
