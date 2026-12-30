// S439: elementy ciągu kuchennego (tworzenie, wymiary, podpowiedzi wysokości, AGD) (przeniesione z kitchen.js).
import * as store from '../store.js';
import * as templates from '../templates.js';
import { clampNum } from '../util.js';
import { fmt0 as fmt } from '../format.js';
import { T, PLINTH_H, WALL_BASE_Y, BASE_MAX_H, counterMetrics, TYPE_MAP, isSinkUnit } from './kitchen-core.js';
import { ensureKitchenRun } from './kitchen-runs.js';
import { isCornerKind, cornerArmBDefault } from './kitchen-corner.js';

export function tallShelfCount(h) {
  const H = Number(h) || 2100;
  return Math.max(4, Math.min(8, Math.round((H - 200) / 380)));
}

// Sugerowane (standardowe) wysokości w ciągu kuchennym — znormalizowane do sufitu pomieszczenia.
// Zwraca mm: blat (top) 853-859, szafki górne 600-900 (do sufitu = ceiling - 1450), wysokie 2100-2200 (do sufitu = ceiling).
export function suggestedHeights(runArg) {
  const run = runArg || ensureKitchenRun();
  const room = store.room || {};
  const ceiling = Math.max(1800, Math.round(Number(run && run.ceilingHeight) || Number(room.height) || 2500));
  const baseCarcass = 720;
  const topT = counterMetrics(run).thickness;
  const counterTop = PLINTH_H + baseCarcass + topT; // 100 + 720 + 38 = 858 (drewno 40 -> 860, kamień 20 -> 840)
  const wallToCeiling = Math.max(150, ceiling - WALL_BASE_Y);
  const tallToCeiling = Math.max(900, ceiling);
  return {
    ceiling, plinth: PLINTH_H, baseCarcass, counterThickness: topT, counterTop,
    counterMin: 850, counterMax: 900,
    wall: { min: 600, max: 900, baseY: WALL_BASE_Y, toCeiling: wallToCeiling, suggested: Math.max(600, Math.min(900, wallToCeiling)) },
    tall: { min: 2100, max: 2200, toCeiling: tallToCeiling, suggested: Math.max(2100, Math.min(2200, tallToCeiling)) }
  };
}

// S229: ostatnia wybrana konfiguracja AGD słupka — w localStorage, podpowiadana przy kolejnym słupku.
export const AGD_CONFIG_STORAGE_KEY = 'stolarz-agd-config';
export const AGD_CONFIG_VALUES = ['oven', 'oven+microwave', 'oven+microwave+warmer', 'microwave'];
export function loadLastAgdConfig(storage) {
  try {
    const st = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    const raw = st && st.getItem ? st.getItem(AGD_CONFIG_STORAGE_KEY) : null;
    return templates.normalizeTallOvenConfig(raw || 'oven');
  } catch (e) { return 'oven'; }
}
export function rememberAgdConfig(v, storage) {
  try {
    const cfg = templates.normalizeTallOvenConfig(v);
    const st = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (st && st.setItem) st.setItem(AGD_CONFIG_STORAGE_KEY, cfg);
    return cfg;
  } catch (e) { return templates.normalizeTallOvenConfig(v); }
}
// Etykiety opcji Konfiguracja AGD z czytelnymi wysokosciami stref (mm od podlogi) dla danego slupka.
export function agdConfigOptions(height, cur) {
  const top = height || 2100;
  const mkOpt = (val, labelKey) => {
    const sl = templates.tallOvenSlots(top, val);
    const rng = (a, b) => fmt(sl[a]) + '–' + fmt(sl[b]);
    const parts = [];
    if (sl.ovenBottom != null) parts.push(rng('ovenBottom', 'ovenTop'));
    if (sl.mwBottom != null) parts.push(rng('mwBottom', 'mwTop'));
    if (sl.warmerBottom != null) parts.push(rng('warmerBottom', 'warmerTop'));
    return { value: val, label: T(labelKey) + ' (' + parts.join(' + ') + ' mm)' };
  };
  return [
    mkOpt('oven', 'kt.agdConfig.oven'),
    mkOpt('oven+microwave', 'kt.agdConfig.ovenMicrowave'),
    mkOpt('oven+microwave+warmer', 'kt.agdConfig.ovenMicrowaveWarmer'),
    mkOpt('microwave', 'kt.agdConfig.microwave')
  ];
}
export function makeItem(typeKey) {
  const tp = TYPE_MAP[typeKey];
  const it = { id: store.newId('k'), type: typeKey, width: tp.w, height: tp.h, depth: tp.d };
  if (tp.params && tp.params.doors != null) it.doors = tp.params.doors;
  if (tp.kind === 'szafka-pod-okap') it.hood = true;
  if (tp.key === 'oven' || tp.key === 'hob') it.agd = true; // S557: hob = płyta na blacie (bez piekarnika)
  if (tp.ovenTower) it.agdConfig = loadLastAgdConfig();
  if (isSinkUnit(tp)) it.sinkDecor = true;
  if (isCornerKind(tp.kind)) it.armB = cornerArmBDefault(tp);
  return it;
}
export function itemDims(item, roomH) {
  const tp = TYPE_MAP[item.type];
  const w = clampNum(item.width, tp.w, 100, 3000);
  const rh = Number(roomH) || Number(store.room && store.room.height) || 2500;
  const maxWallH = Math.max(150, rh - WALL_BASE_Y);
  const maxH = tp.tall ? 4500 : (tp.counterOnly ? 38 : (isUndercounter(tp) ? 820 : (tp.zone === 'wall' ? maxWallH : BASE_MAX_H)));
  const minH = tp.tall ? 900 : (tp.counterOnly ? 38 : (isUndercounter(tp) ? 600 : (tp.zone === 'wall' ? 150 : 300)));
  const h = clampNum(item.height, tp.h, minH, maxH);
  const d = clampNum(item.depth, tp.d, 150, 1200);
  return { w, h, d, tp };
}
export function isCounterSupport(tp) { return tp && tp.zone === 'base' && !tp.tall; }
export function isUndercounter(tp) { return !!(tp && (tp.undercounter || tp.key === 'dishwasher' || tp.key === 'dishwasher-450' || tp.key === 'fridge-under')); }
// S295: słupek/wysoka (type tall) stoi na takich samych nóżkach i cokole jak szafki dolne
// (wcześniej stał na podłodze bez nóżek i bez cokołu).
// S582 (K-08): wszystkie wysokie szafki kuchenne (slupki AGD, spizarka, cargo wysokie, lodowka) stoja na cokole jak szafki dolne.
export function isPlinthSupport(tp) { return tp && tp.zone === 'base' && !tp.counterOnly && !tp.empty && !isUndercounter(tp) && tp.key !== 'fridge'; } // S582: lodowka do zabudowy ma wlasna kratke wentylacyjna u dolu; S717: puste miejsce bez cokolu

// S295: strona zawiasów skrzydeł lodówki do zabudowy w ciągu — otwierają się w stronę wolną od sąsiadów
// (lodówka na końcu ciągu po prawej: zawiasy po prawej, uchwyt od strony ciągu); item.doorOpenDir nadpisuje.
export function fridgeHingeSide(baseItem, lay, item) {
  if (item && (item.doorOpenDir === 'left' || item.doorOpenDir === 'right')) return item.doorOpenDir;
  const me = baseItem && baseItem.item ? baseItem.item.id : null;
  const others = ((lay && lay.baseItems) || []).filter((b) => b && b.item && b.item.id !== me && !b.counterOnly);
  const leftN = others.some((b) => Math.abs(b.x1 - baseItem.x0) < 2);
  const rightN = others.some((b) => Math.abs(b.x0 - baseItem.x1) < 2);
  if (rightN && !leftN) return 'left';
  return 'right';
}

// Układ ciągu: pozycje poziome, wysokości efektywne (ze skosem), przebiegi blatu i cokołu.
