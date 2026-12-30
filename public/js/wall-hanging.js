// S471: zawieszanie szafek wiszących — wspólne zasady dla szablonów, kreatora mebla i kuchni 2D.
// Zawieszki wg szerokości: <=600 → 2, 601-900 → 3, >900 → 4; do tego szyna montażowa, kołki rozporowe i wkręty.
export const WALL_HANGING_KINDS = Object.freeze(['szafka-wiszaca', 'szafka-lustro', 'szafka-pod-umywalke', 'szafka-pod-okap']);

export function isWallHangingKind(kind) {
  return WALL_HANGING_KINDS.indexOf(kind) >= 0;
}

export function suspensionCountForWidth(width) {
  const w = Number(width) || 0;
  if (w > 900) return 4;
  if (w > 600) return 3;
  return 2;
}

// Pozycje okucia zawieszenia dla jednej szafki wiszącej.
export function wallHangingPlan(width) {
  const brackets = suspensionCountForWidth(width);
  return [
    { type: 'suspension', count: brackets },
    { type: 'suspensionRail', count: 1 },
    { type: 'wallPlug', count: brackets * 2 },
    { type: 'wallScrew', count: brackets * 2 }
  ];
}

// Dodaje okucia zawieszenia do listy store.state.hardware.
// opts.newId — generator id (store.newId('h')); opts.tag/meta — np. 'cabinet' + {cabinetSusp:true} (wymieniane przy edycji),
// 'kitchen' + {kitchenSusp:true, kitchenRunId} (przeliczane przy wstawianiu kuchni). Bez tagu scala globalnie po typie.
export function addWallHangingHardware(hardware, width, opts) {
  const o = opts || {};
  const list = Array.isArray(hardware) ? hardware : [];
  const plan = wallHangingPlan(width);
  const mkId = () => (typeof o.newId === 'function' ? o.newId() : ('h-' + Math.random().toString(36).slice(2, 10)));
  const meta = o.meta || {};
  if (!o.tag) {
    plan.forEach((p) => {
      const ex = list.find((h) => h && h.type === p.type && !h.cabinetSusp && !h.kitchenSusp);
      if (ex) ex.count = (Number(ex.count) || 0) + p.count;
      else list.push(Object.assign({ id: mkId(), type: p.type, count: p.count }, meta));
    });
  } else {
    plan.forEach((p) => list.push(Object.assign({ id: mkId(), type: p.type, count: p.count }, meta)));
  }
  return list;
}
