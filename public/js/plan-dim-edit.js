// S685: edycja wymiarów pomieszczenia z poziomu rysunku rzutu 2D (klik w cyfrę wymiaru).
// Walidacja jak w polach Pomieszczenie (app.js ROOM_DIM_RULES): 1500-12000 mm.
export const ROOM_DIM_RULES = {
  width: { min: 1500, max: 12000, label: 'plan.dimWidth' },
  depth: { min: 1500, max: 12000, label: 'plan.dimDepth' }
};
export function parseRoomDimInput(raw, axis) {
  const rule = ROOM_DIM_RULES[axis === 'depth' ? 'depth' : 'width'];
  const s = String(raw == null ? '' : raw).trim().replace(/\s+/g, '').replace(',', '.');
  if (!s) return { ok: false, key: 'plan.dimEditErr', value: null };
  const n = Number(s);
  if (!isFinite(n) || n <= 0) return { ok: false, key: 'plan.dimEditErr', value: null };
  if (n < rule.min || n > rule.max) return { ok: false, key: 'plan.dimEditErr', value: null };
  return { ok: true, value: Math.round(n), key: '' };
}
export function roomDimHint(axis) {
  const rule = ROOM_DIM_RULES[axis === 'depth' ? 'depth' : 'width'];
  return rule.min + '–' + rule.max + ' mm';
}

export function applyRoomDimChange(api, axis, mm) {
  const v = Number(mm); if (!isFinite(v) || !api || !api.store) return false;
  const r = api.store.room || {};
  const next = { width: Number(r.width) || 3000, depth: Number(r.depth) || 3500, height: Number(r.height) || 2500 };
  next[axis === 'depth' ? 'depth' : 'width'] = Math.round(v);
  const $ = api.$ || (() => null);
  if (api.store.pushUndo) api.store.pushUndo(api.i18n.t('plan.dimUndo'));
  api.store.setRoom(next);
  if ($('room-w')) $('room-w').value = next.width;
  if ($('room-d')) $('room-d').value = next.depth;
  const sc = api.scene;
  if (sc) { if (sc.updateGrid) sc.updateGrid(); if (sc.updateRoom) sc.updateRoom(); if (sc.buildScene) sc.buildScene(); if (sc.applyHighlight) sc.applyHighlight(); }
  if (api.renderOpenings) api.renderOpenings();
  if (api.saveDraftSoon) api.saveDraftSoon();
  return true;
}
