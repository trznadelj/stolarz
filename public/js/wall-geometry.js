// Wspolna geometria scian pokoju i odstepu mebli od sciany (S125).
// W scene.js sciana ma grubosc 20 mm i jest wysrodkowana na krawedzi pokoju (half = room/2):
// lico sciany od strony pomieszczenia lezy na half - 10 mm.
// Meble przyciagane/stawiane przy scianie dockujemy 10 mm od lica, czyli na half - 20 mm
// (ta sama wartosc, ktorej uzywa DRC jako plaszczyzna sciany i kreator szafy 2D).
export const WALL_THICKNESS = 20;
export const WALL_HALF_THICKNESS = WALL_THICKNESS / 2;
export const WALL_BACK_CLEARANCE = 10;
export const WALL_DOCK_INSET = WALL_HALF_THICKNESS + WALL_BACK_CLEARANCE;

// Wspolrzedna lica sciany (od srodka pokoju) dla polowy wymiaru pokoju.
export function wallFaceCoord(half) {
  return Math.max(0, (Number(half) || 0) - WALL_HALF_THICKNESS);
}

// Wspolrzedna krawedzi bryly mebla przy scianie (polowa wymiaru pokoju minus odstep).
export function wallDockLimit(half) {
  return Math.max(0, (Number(half) || 0) - WALL_DOCK_INSET);
}

// Odstep krawedzi mebla od lica sciany (mm; dodatni = szczelina, 0 = styk, ujemny = w scianie).
export function wallDockGap(half, edge) {
  return wallFaceCoord(half) - Math.abs(Number(edge) || 0);
}

// Material scian: odsuwa sciany minimalnie w glab bufora glebi (polygonOffset),
// zeby tyly plyt rowne z licem sciany nie migaly (z-fighting) nawet w starych danych.
export function wallSurfaceMaterialOptions() {
  return { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 };
}
