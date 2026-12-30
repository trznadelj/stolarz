// S439: szafki narożne (128, 900, ślepy narożnik) — helpery ciągów kuchennych (przeniesione z kitchen.js).
import * as store from '../store.js';
import { clampNum } from '../util.js';
import { TYPE_MAP, CORNER_ARM_DEFAULT, CORNER_ARM_MIN, CORNER_ARM_MAX, CORNER_ARM128_DEFAULT, BLIND_ARM_DEFAULT, BLIND_ARM_MIN, layoutOff } from './kitchen-core.js';
import { computeLayout } from './kitchen-layout.js';

// S233: rodzaje szafek narożnych (900×900, narożna 128×60 z karuzelą, ślepy narożnik 68) — łączą się w róg tak samo.
export const CORNER128_KINDS = ['szafka-narozna-128', 'szafka-narozna-128-lemans', 'szafka-narozna-128-magic'];
export function isCorner128Kind(kind) { return CORNER128_KINDS.indexOf(kind) >= 0; }
export function isCornerKind(kind) { return kind === 'szafka-narozna' || CORNER128_KINDS.indexOf(kind) >= 0 || kind === 'szafka-slepy'; }
export function cornerArmBDefault(tp) {
  if (tp && isCorner128Kind(tp.kind)) return CORNER_ARM128_DEFAULT;
  if (tp && tp.kind === 'szafka-slepy') return BLIND_ARM_DEFAULT;
  return CORNER_ARM_DEFAULT;
}
export function cornerArmBMin(kind) { return kind === 'szafka-slepy' ? BLIND_ARM_MIN : CORNER_ARM_MIN; }
export function cornerArmBOf(item, tp) { return clampNum(item && item.armB, cornerArmBDefault(tp), cornerArmBMin(tp && tp.kind), CORNER_ARM_MAX); }

export function cornerArmsOfRun(run) {
  const lay = computeLayout(run);
  const off = Number(run.offset) || 0;
  const wl = Number(run.wallLength) || 0;
  const bases = lay.baseItems;
  const first = bases[0], last = bases[bases.length - 1];
  const isCorner = (b) => b && b.type && isCornerKind(b.type.kind);
  const startArm = (isCorner(first) && off + first.x0 <= 1) ? cornerArmBOf(first.item, first.type) : 0;
  const endArm = (isCorner(last) && wl > 0 && off + last.x1 >= wl - 1) ? cornerArmBOf(last.item, last.type) : 0;
  return { startArm, endArm };
}

// S233c: domyślna szafka w rogu = narożna 128×60 z karuzelą 3/4 (flush z frontami); 900×900 (LeMans/Magic) tylko ręcznie z palety.
export const AUTO_CORNER_KEY = 'corner-128';
export function makeCornerItem(armB) {
  const tp = TYPE_MAP[AUTO_CORNER_KEY];
  const b = clampNum(armB, cornerArmBDefault(tp), CORNER_ARM_MIN, CORNER_ARM_MAX);
  return { id: store.newId('k'), type: AUTO_CORNER_KEY, width: tp.w, height: tp.h, depth: tp.d, armB: b };
}
// S233d: która połowa frontu narożnej 128×60 ma skrzydło (druga to stały front). Skrzydło jest po stronie
// ODDALONEJ od narożnika — strona przy narożniku jest zasłonięta przez sąsiedni ciąg.
export function corner128DoorSide(run, lay, b) {
  if (!run || !b) return 'right';
  if (b.item && (b.item.doorSide === 'left' || b.item.doorSide === 'right')) return b.item.doorSide;
  const bases = (lay && lay.baseItems) || [];
  const off = layoutOff(run), wl = Number(run.wallLength) || 0;
  const atStart = bases[0] === b && off + b.x0 <= 1;
  const atEnd = bases[bases.length - 1] === b && wl > 0 && off + b.x1 >= wl - 1;
  const alongPlus = (run.wall === 'back' || run.wall === 'front'); // lokalne +x → rosnące s wzdłuż ściany
  if (atStart) return alongPlus ? 'right' : 'left';
  if (atEnd) return alongPlus ? 'left' : 'right';
  return 'right';
}
// S228b: szafka narozna przy wskazanym koncu ciagu (null gdy brak).
export function cornerArmAt(run, end) {
  if (!run) return null;
  const lay = computeLayout(run);
  const bases = lay.baseItems;
  if (!bases.length) return null;
  const b = end === 'start' ? bases[0] : bases[bases.length - 1];
  if (!b || !b.type || !isCornerKind(b.type.kind)) return null;
  const off = layoutOff(run);
  const wl = Number(run.wallLength) || 0;
  const atCorner = end === 'start' ? (off + b.x0 <= 1) : (wl > 0 && off + b.x1 >= wl - 1);
  if (!atCorner) return null;
  return { armA: b.width, armB: cornerArmBOf(b.item, b.type) };
}

