// S408: zaznaczanie blatu monolitu L/U (kuchnia).
// Klik w blat = tylko kliknięty odcinek (deska) — bez zakresu grupy; cały blat = dwuklik / przycisk / zakres.
import * as store from './store.js';
import { countertopSegments, segmentIndexAt, plateLocalPoint } from './countertop-segments.js';

// Zwraca indeks odcinka dla kliknięcia: najpierw z userData.blatSeg bryły, w braku — z punktu trafienia (świat).
export function resolveCountertopSegment(elId, hitSeg, hitPoint) {
  const el = store.getEl(elId);
  const segs = el ? countertopSegments(el) : [];
  if (segs.length < 2) return -1;
  if (hitSeg != null && Number(hitSeg) >= 0 && Number(hitSeg) < segs.length) return Number(hitSeg);
  if (hitPoint) {
    const lp = plateLocalPoint(el, hitPoint.x, hitPoint.y, hitPoint.z);
    return segmentIndexAt(el, lp.x, lp.y);
  }
  return -1;
}

// Zaznaczenie pojedynczego odcinka blatu (klik w deskę). Ustawia tylko ten element (multiSelect = [elId]),
// pickedGroup = false — grupa blatowa nie wymusza zaznaczenia wszystkich odcinków. Zwraca indeks odcinka.
export function selectCountertopSegment(elId, segIndex) {
  const el = store.getEl(elId);
  if (!el) return -1;
  const segs = countertopSegments(el);
  let idx = (segIndex == null) ? -1 : Number(segIndex);
  if (!(idx >= 0 && idx < segs.length)) idx = -1;
  store.setPickedGroup(false);
  store.setMultiSelect([elId]);
  store.setSelectedSegment(idx >= 0 ? { elId, index: idx } : null);
  store.setSelectedId(elId);
  return idx;
}

// Zaznaczenie całego blatu L/U (dwuklik / przycisk „Cały blat” / zakres): cała grupa blatowa.
export function selectCountertopWhole(elId) {
  const el = store.getEl(elId);
  if (!el || !el.groupId) return false;
  const grp = store.getGroup(el.groupId);
  if (!grp || !grp.kitchenMonolith) return false;
  store.setPickedGroup(true);
  store.setMultiSelect([elId]);
  store.setSelectedSegment(null);
  store.setSelectedId(elId);
  return true;
}
