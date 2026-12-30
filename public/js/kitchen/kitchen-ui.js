// S439: interfejs edytora 2D (paleta, panele, lista, dodawanie/edycja elementów) (przeniesione z kitchen.js).
import * as store from '../store.js';
import * as templates from '../templates.js';
import { corner900Spec } from '../corner-mechanisms-900.js';
import * as i18n from '../i18n.js';
import { showBusy, hideBusy } from '../busy.js';
import { materialLabel } from '../decor-catalog.js'; // S617: producent + kod w liście materiałów
import {
  SINK_TYPES, SINK_COLORS, KITCHEN_SINK, normalizeSinkType, normalizeSinkColor, normalizeSinkDrainSide,
  kitchenSinkSize, sinkCutoutFor
} from '../sink-types.js';
import { normalizeLift } from '../aventos.js';
import {
  FRONT_STYLES, FRONT_PROFILES, FRONT_FINISHES, normalizeFrontStyle, normalizeFrontProfile, normalizeFinish
} from '../front-style.js';
import {
  COUNTERTOP_PRESETS, BLAT_EDGE_PROFILES, normalizeBlatMode, normalizeBlatPreset, normalizeBlatEdge,
  normalizeBlatThickness, countertopPreset, applyBlatPresetToRun
} from '../countertop-presets.js';
import { clampNum } from '../util.js';
import { fmt0 as fmt } from '../format.js';
import {
  T, tt, esc, shell, fieldRow, optionsHTML, PLINTH_H, WALL_BASE_Y, BASE_MAX_H, CORNER_ARM_MAX, ELEV_PAD,
  ISLAND_DEFAULT_DEPTH, ISLAND_DEPTHS, ISLAND_OVERHANGS, ISLAND_ROTATIONS, ISLAND_CORNER_RADIUS_MAX,
  isIslandRun, isPeninsulaRun, isFreeRun, normalizeIslandDepth, normalizeIslandCornerRadius, counterMetrics,
  resolveBlatMode, resolveBlatJoint, KITCHEN_TYPES, TYPE_MAP, isSinkUnit, layoutOff, TOP_DEPTH
} from './kitchen-core.js';
import { kState } from './kitchen-state.js';
import { runHistory, pushHistory, resetKitchenHistory } from './kitchen-history.js';
import {
  wallInnerLen, KITCHEN_WALLS, ensureKitchenRuns, ensureKitchenRun, setActiveKitchenRun, buildCountertopPlan, buildRunsOverviewSVG
} from './kitchen-runs.js';
import { isCorner128Kind, isCornerKind, cornerArmBMin, cornerArmBOf, corner128DoorSide } from './kitchen-corner.js';
import { suggestedHeights, agdConfigOptions, makeItem, itemDims, isUndercounter } from './kitchen-items.js';
import { computeLayout, openingConflicts, visibleKitchenTypes } from './kitchen-layout.js';
import { itemDoors, itemLift, liftCapable, itemFrontStyle, itemFrontProfile, itemFinish, buildElevationSVG } from './kitchen-elevation.js';
import { insertKitchenIntoProject } from './kitchen-project.js';

// S491: pola z aktywnym nadpisaniem — readonly + aria-readonly + plakietka (możliwość resetu przyciskiem).
const OV_LOCK_ATTRS = ' readonly aria-readonly="true" data-override="1" class="kt-locked kt-badge-override"'; 
function ovBadge() { return ' <span class="kt-override-badge kt-badge-override" data-override-badge="1">' + esc(T('kt.overrideBadge')) + '</span>'; }
function ovResetBtn(id, act, front, show) {
  if (!show) return '';
  return ' <button type="button" id="' + id + '" class="kt-reset-btn" data-act="' + act + '"' + (front ? ' data-front="' + front + '"' : '') + ' title="' + esc(T('kt.resetOverride')) + '">↺ ' + esc(T('kt.resetOverride')) + '</button>';
}
import { renderAll, closeKitchen } from './kitchen-editor.js';

// ───────────────────────── Interfejs edytora ─────────────────────────

// S142: na telefonie po dodaniu modulu przeskakujemy do podgladu (zakladka Rysunek)
// z paskiem "Dodano: ..." i mignięciem nowej szafki w elewacji.
// S171: skladanie kuchni na telefonie prosto jak gra — kafelki, kroki i dolny panel (bottom sheet).

// Ten sam breakpoint co mobilny uklad kreatora w style.css.
export function isNarrowKitchenView() {
  try {
    const w = (typeof window !== 'undefined') ? window : globalThis;
    const mm = (w && typeof w.matchMedia === 'function') ? w.matchMedia('(max-width: 860px)') : null;
    if (mm && mm.matches) return true;
  } catch (e) {}
  return false;
}

export function revealAddedElement(host, id) {
  if (!host || !id) return;
  let target = null, canvas = null;
  try { target = host.querySelector('.kd-canvas [data-kt-id="' + String(id).replace(/"/g, '') + '"]'); } catch (e) {}
  try { canvas = host.querySelector('#kd-canvas'); } catch (e) {}
  const marked = target || canvas;
  if (marked && marked.classList) marked.classList.add('kt-new');
  const scroller = canvas || target;
  if (scroller && typeof scroller.scrollIntoView === 'function') {
    try { scroller.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {
      try { scroller.scrollIntoView(); } catch (e2) {}
    }
  }
  if (kState.revealTimer) { clearTimeout(kState.revealTimer); kState.revealTimer = null; }
  kState.revealTimer = setTimeout(() => {
    kState.revealTimer = null;
    try { if (marked && marked.classList) marked.classList.remove('kt-new'); } catch (e) {}
  }, 1200);
  if (kState.revealTimer && typeof kState.revealTimer.unref === 'function') kState.revealTimer.unref();
}

export function afterAddOnMobile(it, tp) {
  if (!isNarrowKitchenView()) return;
  kState.mobileTab = 'draw';
  kState.mobileAddInfo = { typeKey: tp.key, width: it.width != null ? it.width : tp.w };
  kState.revealId = it.id;
  // S171: po dodaniu klocka pokazujemy rysunek z mignieciem nowej szafki (bez panelu), tap = edycja.
  kState.sheetOpen = false;
  kState.sheetCollapsed = false;
  kState.sheetAnim = false;
}

// S171: duze kafelki-klocki do skladania kuchni na telefonie (tap = dodaje od razu na koniec ciagu).
const MOBILE_TILE_ICONS = {
  'base-shelves': '📚', 'base-door': '🚪', drawers: '🗃️', sink: '🚰', oven: '🔥', hob: '🍳', cargo: '🧺', waste: '🗑️', corner: '📐', 'corner-128': '🔄', 'blind-68': '◧',
  dishwasher: '🍽️', 'dishwasher-450': '🍽️', countertop: '🪵', tall: '🗄️', 'tall-oven': '🍳', 'tall-oven-450': '🍳', 'tall-oven-2200': '🍳', 'tall-oven-cargo': '🍳', 'tall-cargo': '🥫', spizarka: '🥫', 'fridge-under': '🧊', fridge: '🧊',
  'wall-door': '🪟', 'wall-drawers': '🗃️', hood: '💨', 'wall-narrow-150': '📦', 'wall-narrow-200': '📦',
  'wall-narrow-250': '📦', 'wall-narrow-300': '📦', 'hood-500-1': '💨', 'hood-600-1': '💨', 'hood-900-2': '💨'
};
// S293: rendery 3D (z krawędziami) kafelków planera kuchni — pliki public/icons/<plik>.png.
// Każdy typ z KITCHEN_TYPES ma ikonę; brak pliku = fallback na emoji z t.icon.
export const KT_ICON = {
  'base-door': 'szafka-kuchenna', 'base-shelves': 'szafka-kuchenna', drawers: 'szuflady-kuchnia', sink: 'szafka-pod-zlew', oven: 'szafka-pod-piekarnik', hob: 'kuchenka-indukcyjna',
  cargo: 'szafka-cargo', 'cargo-150': 'szafka-cargo', 'cargo-200': 'szafka-cargo', 'cargo-250': 'szafka-cargo',
  'cargo-400': 'szafka-cargo', 'cargo-500': 'szafka-cargo', 'cargo-maxima': 'szafka-cargo',
  dishwasher: 'zmywarka', 'dishwasher-450': 'zmywarka',
  'corner-128': 'szafka-narozna-128', 'corner-128-lemans': 'szafka-narozna-128-lemans', 'corner-128-magic': 'szafka-narozna-128-magic',
  'blind-68': 'szafka-slepy', waste: 'szafka-kosz', 'waste-2x15': 'szafka-kosz', 'waste-3x15': 'szafka-kosz', 'waste-sink': 'szafka-kosz',
  corner: 'szafka-narozna', countertop: 'blat', tall: 'szafka', fridge: 'obudowa-lodowki',
  'tall-oven': 'slupek-piekarnik', 'tall-oven-450': 'slupek-piekarnik', 'tall-oven-2200': 'slupek-piekarnik',
  'tall-oven-cargo': 'slupek-cargo-agd', 'tall-cargo': 'szafka-cargo-wysoka', spizarka: 'szafka',
  'fridge-under': 'lodowka-podblatowa',
  'wall-door': 'szafka-wiszaca', 'wall-drawers': 'szafka-wiszaca', hood: 'szafka-pod-okap',
  'wall-narrow-150': 'szafka-wiszaca', 'wall-narrow-200': 'szafka-wiszaca', 'wall-narrow-250': 'szafka-wiszaca', 'wall-narrow-300': 'szafka-wiszaca',
  'hood-500-1': 'szafka-pod-okap', 'hood-600-1': 'szafka-pod-okap', 'hood-900-2': 'szafka-pod-okap', 'wall-glass': 'witryna',
  // S717: puste miejsca — ikona z istniejącego renderu (kafelki palety)
  'empty-bottom': 'szafka-kuchenna', 'empty-top': 'szafka-wiszaca'
};
export function ktIconHTML(t) {
  const f = t && KT_ICON[t.key];
  if (!f) return String((t && t.icon) || '');
  return '<img class="kt-ico-img" src="icons/' + f + '.png" alt="" loading="lazy" draggable="false">';
}
export const MOBILE_COMMON = ['base-door', 'drawers', 'sink', 'tall', 'wall-door', 'hood'];
export const MOBILE_GROUPS = [
  { id: 'base', headKey: 'kd.groupBase', common: ['base-door', 'drawers', 'sink'] },
  { id: 'tall', headKey: 'kd.groupTall', common: ['tall'] },
  { id: 'wall', headKey: 'kd.groupWall', common: ['wall-door', 'hood'] }
];
export function mobileTypeGroup(t) {
  if (t.tall) return 'tall';
  return t.zone === 'wall' ? 'wall' : 'base';
}
export function mobileTileLabel(t) {
  if (/^wall-narrow-/.test(t.key)) return T('kt.short.wallNarrow') + ' ' + t.w;
  if (/^hood-/.test(t.key)) return T('kt.short.hood') + ' ' + t.w;
  if (t.key === 'cargo-maxima') return T('kt.short.cargoMaxima');
  if (/^cargo/.test(t.key)) return T('kt.short.cargo') + ' ' + t.w;
  return T(t.shortKey || t.labelKey);
}
export function mobileTileHTML(t) {
  const ico = KT_ICON[t.key] ? ktIconHTML(t) : (MOBILE_TILE_ICONS[t.key] || t.icon);
  return '<button type="button" class="kt-pal-btn kt-tile kt-tile-' + mobileTypeGroup(t) + '" data-type="' + esc(t.key) + '" title="' + esc(T(t.labelKey)) + '" aria-label="' + esc(T(t.labelKey)) + '">' +
    '<span class="kt-tile-ico" aria-hidden="true">' + ico + '</span><b class="kt-tile-name">' + esc(mobileTileLabel(t)) + '</b></button>';
}
export function mobilePaletteHTML() {
  let s = '<input id="kt-pal-search-m" class="kt-pal-search kt-pal-search-m" type="search" placeholder="' + esc(T('kt.palSearch')) + '" aria-label="' + esc(T('kt.palSearch')) + '" autocomplete="off">';
  MOBILE_GROUPS.forEach((g) => {
    const list = visibleKitchenTypes().filter((t) => mobileTypeGroup(t) === g.id && (g.common.indexOf(t.key) >= 0 || (kState.mobileMore && MOBILE_COMMON.indexOf(t.key) < 0)));
    if (!list.length) return;
    s += '<div class="kt-tile-group"><div class="kt-tile-head">' + esc(T(g.headKey)) + '</div><div class="kt-tiles">' + list.map(mobileTileHTML).join('') + '</div></div>';
  });
  s += '<div id="kt-pal-empty-m" class="kd-empty kd-pal-empty" hidden>' + esc(T('kt.palNoMatch')) + '</div>';
  s += '<button type="button" id="kt-more" class="kd-more-tiles" aria-expanded="' + (kState.mobileMore ? 'true' : 'false') + '">' + (kState.mobileMore ? '▴ ' + esc(T('kd.lessTypes')) : '＋ ' + esc(T('kd.moreTypes'))) + '</button>';
  return s;
}
export function paletteHTML() {
  const block = (zone, key) => {
    const list = visibleKitchenTypes(zone);
    return '<details class="kt-pal-cat" open><summary class="kt-pal-head" data-i18n="' + key + '">' + esc(T(key)) + '</summary><div class="kd-palette">' + list.map((t) =>
      '<button type="button" class="kt-pal-btn" data-type="' + t.key + '" title="' + esc(T(t.labelKey)) + '"><span class="kt-pal-ico">' + ktIconHTML(t) + '</span><b>' + esc(T(t.labelKey)) + '</b></button>'
    ).join('') + '</div></details>';
  };
  // S192: szukajka kafelków + zwijane kategorie (Dolne / Górne).
  return '<div class="kt-pal-desktop">' +
    '<input id="kt-pal-search" class="kt-pal-search" type="search" placeholder="' + esc(T('kt.palSearch')) + '" aria-label="' + esc(T('kt.palSearch')) + '" autocomplete="off">' +
    block('base', 'kt.palBase') + block('wall', 'kt.palWall') +
    '<div id="kt-pal-empty" class="kd-empty kd-pal-empty" hidden>' + esc(T('kt.palNoMatch')) + '</div></div>' +
    '<div class="kt-pal-mobile">' + mobilePaletteHTML() + '</div>';
}

export function rowHTML(r, isFirst, isLast) {
  const sel = r.item.id === kState.selectedId ? ' sel' : '';
  return '<div class="kt-row' + sel + '" data-id="' + esc(r.item.id) + '" data-zone="' + (r.type.zone === 'wall' ? 'wall' : 'base') + '" draggable="true">' +
    '<div class="kt-row-top"><span class="kt-drag" title="' + esc(T('kt.dragHint')) + '">⋮⋮</span><span class="kt-num">K' + r.num + '</span><span class="kt-name">' + esc(T(r.type.labelKey) + (liftCapable(r.type) && itemLift(r.item) ? ' · Aventos ' + itemLift(r.item).toUpperCase() : '')) + '</span></div>' +
    '<div class="kt-row-ctrl">' +
    '<input class="kt-w" type="number" data-id="' + esc(r.item.id) + '" value="' + fmt(r.width) + '" min="100" max="2400" step="10" title="' + esc(T('kt.width')) + '" inputmode="decimal" enterkeyhint="done"><span class="kt-unit">mm</span>' +
    '<button type="button" data-act="left" data-id="' + esc(r.item.id) + '" title="' + esc(T('kt.moveLeft')) + '"' + (isFirst ? ' disabled' : '') + '>◀</button>' +
    '<button type="button" data-act="right" data-id="' + esc(r.item.id) + '" title="' + esc(T('kt.moveRight')) + '"' + (isLast ? ' disabled' : '') + '>▶</button>' +
    '<button type="button" data-act="dup" data-id="' + esc(r.item.id) + '" title="' + esc(T('kt.duplicate')) + '">⧉</button>' +
    '<button type="button" data-act="del" data-id="' + esc(r.item.id) + '" title="' + esc(T('kt.delete')) + '" class="danger">✕</button>' +
    '</div></div>';
}

export function listHTML(lay) {
  if (!lay.baseItems.length && !lay.wallItems.length) return '<div class="kd-empty">' + esc(T('kt.empty')) + '</div>';
  let s = '<div class="kt-drag-hint">' + esc(T('kt.dragHint')) + '</div>';
  if (lay.baseItems.length) {
    s += '<div class="kt-list-head">' + esc(T('kt.lower')) + '</div>';
    s += lay.baseItems.map((r, i) => rowHTML(r, i === 0, i === lay.baseItems.length - 1)).join('');
  }
  if (lay.wallItems.length) {
    s += '<div class="kt-list-head">' + esc(T('kt.upper')) + '</div>';
    s += lay.wallItems.map((r, i) => rowHTML(r, i === 0, i === lay.wallItems.length - 1)).join('');
  }
  return s;
}

export function sideHTML(run, lay) {
  const mats = (store.state.materials || []).map((m) => ({ value: m.id, label: materialLabel(m) }));
  const sel = kState.selectedId ? lay.baseItems.concat(lay.wallItems).find((r) => r.item.id === kState.selectedId) : null;
  let s = '<div class="kd-sel-sec">';
  s += '<div class="kd-sec-title">' + esc(T('kt.selected')) + '</div>';
  if (!sel) {
    s += '<div class="kd-empty">' + esc(T('kt.noSel')) + '</div>';
  } else {
    const tp = sel.type;
    s += '<div class="kd-prop-head"><span class="kt-num">K' + sel.num + '</span> <b>' + esc(T(tp.labelKey)) + '</b></div>';
    // S425: zmiana typu szafki (np. szuflady → drzwi/półki, cargo → szafka z półkami).
    const compat = changeableTypes(sel.item, run);
    if (compat.length > 1) {
      s += '<label class="kd-field kd-type-field"><span>' + esc(T('kt.typeLabel')) + '</span><select id="kt-sel-type">' +
        optionsHTML(compat.map((t) => ({ value: t.key, label: T(t.labelKey) })), tp.key) + '</select></label>';
    }
    s += '<div class="kd-fields">';
    s += fieldRow(T('kt.width'), 'kt-sel-w', sel.width, 100, 2400, 10, 'mm');
    // S232: szybkie szerokości modułów (50/100 mm) + podpowiedź o przyciąganiu
    s += '<div class="kd-chips kt-qwidth" role="group" aria-label="' + esc(T('kt.widthQuick')) + '">' + [300, 450, 600, 800, 900].map((qw) =>
      '<button type="button" data-act="qwidth" data-id="' + esc(sel.item.id) + '" data-w="' + qw + '"' + (Math.round(sel.width) === qw ? ' class="active"' : '') + '>' + qw + '</button>').join('') + '</div>';
    if (tp.empty) s += '<div class="kd-note kt-hint kt-empty-hint" style="grid-column:1/-1">' + esc(T('kt.hint.empty')) + '</div>';
    const sg = suggestedHeights(run);
    if (!tp.counterOnly) {
      const maxH = tp.tall ? Math.max(900, lay.roomH) : (isUndercounter(tp) ? 820 : (tp.zone === 'wall' ? Math.max(200, lay.roomH - WALL_BASE_Y) : BASE_MAX_H));
      // S448/S459: szafki dolne (poza słupkami i sprzętem pod blatem) mają stałą wysokość 720 mm — blat na wysokości wg grubości blatu (sg.counterTop).
      const heightLocked = tp.zone === 'base' && !tp.tall && !isUndercounter(tp);
      s += fieldRow(T('kt.height'), 'kt-sel-h', sel.height, tp.tall ? 900 : (isUndercounter(tp) ? 600 : (tp.zone === 'wall' ? 150 : 300)), maxH, 10, 'mm', heightLocked ? ' readonly aria-readonly="true" style="opacity:.7;cursor:not-allowed" title="' + esc(tt('kt.hint.heightLocked', { top: sg.counterTop })) + '"' : '');
      if (heightLocked) s += '<div class="kd-note kt-hint kt-height-locked" style="grid-column:1/-1">' + esc(tt('kt.hint.heightLocked', { top: sg.counterTop })) + '</div>';
      s += fieldRow(T('kt.depth'), 'kt-sel-d', sel.depth, 150, 900, 10, 'mm');
      if (isCornerKind(tp.kind)) {
        const armB = cornerArmBOf(sel.item, tp);
        s += fieldRow(T('kt.armB'), 'kt-sel-armb', armB, cornerArmBMin(tp.kind), CORNER_ARM_MAX, 10, 'mm');
      }
      if (isCorner128Kind(tp.kind)) {
        // S277: narożna 128×60 — wybór mechanizmu (karuzela 3/4 / LeMans II / Magic Corner II) + opis działania
        const effMech = templates.normalizeCornerMechanism(sel.item.mech != null ? sel.item.mech : ((tp.params && tp.params.mech) || (templates.getTemplate(tp.kind) && templates.getTemplate(tp.kind).defaults.mech) || 'karuzela'));
        s += '<div class="kd-note kt-hint" style="grid-column:1/-1">' + esc(T(effMech === 'lemans' ? 'kt.mechHintLemans2' : (effMech === 'magic' ? 'kt.mechHintMagic2' : 'kt.mechHintKaruzela'))) + '</div>';
        s += '<label class="kd-field"><span>' + esc(T('kt.mech')) + '</span><select id="kt-sel-mech">' +
          optionsHTML([
            { value: 'karuzela', label: T('kt.mech.karuzela') },
            { value: 'lemans', label: T('kt.mech.lemans2') },
            { value: 'magic', label: T('kt.mech.magic2') }
          ], effMech) + '</select></label>';
      }
      if (tp.key === 'corner') {
        // S233c: jasny opis, że 900×900 to świadoma opcja (zajmuje róg 900×900)
        s += '<div class="kd-note kt-hint" style="grid-column:1/-1">' + esc(T('kt.corner900Note')) + '</div>';
      }
      if (tp.kind === 'szafka-narozna') {
        // S233/S641: mechanizm narożnej 900×900 (brak / karuzela 3/4 okrągła / LeMans / Magic Corner) + opis działania
        const curMech = templates.normalizeCornerMechanism(sel.item.mech);
        s += '<label class="kd-field"><span>' + esc(T('kt.mech')) + '</span><select id="kt-sel-mech">' +
          optionsHTML([
            { value: 'none', label: T('kt.mech.none') },
            { value: 'karuzela', label: T('kt.mech.karuzela') },
            { value: 'lemans', label: T('kt.mech.lemans') },
            { value: 'magic', label: T('kt.mech.magic') }
          ], curMech) + '</select></label>';
        const c9 = corner900Spec(curMech);
        if (c9) s += '<div class="kd-note kt-hint kt-mech900-hint" style="grid-column:1/-1">' + esc(T(c9.hintKey)) + '</div>';
      }
      if (tp.kind === 'szafka-slepy') {
        s += '<label class="kd-check"><input id="kt-sel-mask" type="checkbox"' + (sel.item.mask === true ? ' checked' : '') + '> <span>' + esc(T('kt.blindMask')) + '</span></label>';
      }
      // Podpowiedź: sugerowana wysokość (nie wymusza zmiany — tylko podaje sensowny zakres)
      if (tp.tall) s += '<div class="kd-note kt-hint" style="grid-column:1/-1">' + esc(tt('kt.hint.tall', { min: sg.tall.min, max: sg.tall.max, top: sg.tall.toCeiling })) + '</div>';
      else if (isUndercounter(tp)) s += '<div class="kd-note kt-hint" style="grid-column:1/-1">' + esc(tt('kt.hint.base', { top: sg.counterTop })) + '</div>';
      else if (tp.zone === 'wall') s += '<div class="kd-note kt-hint" style="grid-column:1/-1">' + esc(tt('kt.hint.wall', { min: sg.wall.min, max: sg.wall.max, top: sg.wall.toCeiling })) + '</div>';
      else s += '<div class="kd-note kt-hint" style="grid-column:1/-1">' + esc(tt('kt.hint.base', { top: sg.counterTop })) + '</div>';
    } else {
      s += '<div class="kd-note kt-hint">' + esc(tt('kt.hint.countertop', { top: sg.counterTop })) + '</div>';
    }
    const doorsCapable = !tp.counterOnly && (tp.front === 'doors' || tp.front === 'hood' || tp.front === 'sink' || tp.front === 'tall' || tp.front === 'larder');
    const liftCur = liftCapable(tp) ? normalizeLift(sel.item.lift) : '';
    if (doorsCapable && !liftCur) {
      const dv = String(itemDoors(sel.item, tp));
      s += '<label class="kd-field"><span>' + esc(T('kt.doors')) + '</span><select id="kt-sel-doors">' +
        [[0, T('kt.doors.0')], [1, T('kt.doors.1')], [2, T('kt.doors.2')]].map(([v, lb]) => '<option value="' + v + '"' + (dv === String(v) ? ' selected' : '') + '>' + esc(lb) + '</option>').join('') + '</select></label>';
    }
    // S237/S448/S459: styl frontu / profil frezu / wykończenie — nadpisanie dla zaznaczonej szafki (puste = „Jak w ciągu”).
    // Zwinięte domyślnie, żeby nie dublować widocznych etykiet ustawień ciągu („Styl frontów”, „Profil frezu”, „Wykończenie lakierem”);
    // przy aktywym nadpisaniu sekcja otwiera się sama, a etykiety pól mają dopisek „(ta szafka)”.
    const curDoorsCount = itemDoors(sel.item, tp);
    if (doorsCapable && !liftCur && !tp.glass) {
      if (curDoorsCount === 0) {
        s += '<div class="kd-note kt-hint kt-nodoors" style="grid-column:1/-1">' + esc(T('kt.noDoorsHint')) + '</div>';
      } else {
        const runFS = normalizeFrontStyle(run.frontStyle), runFP = normalizeFrontProfile(run.frontProfile), runFin = normalizeFinish(run.finish);
        const rawFS = sel.item.frontStyle || '', rawFP = sel.item.frontProfile || '', rawFin = sel.item.finish || '';
        const curFS = itemFrontStyle(sel.item, run), curFP = itemFrontProfile(sel.item, run);
        const hasOv = !!(rawFS || rawFP || rawFin);
        // S491: pole z aktywnym nadpisaniem = readonly + aria-readonly + plakietka (reset obok pola).
        const lockFS = rawFS ? OV_LOCK_ATTRS : '';
        const lockFP = rawFP ? OV_LOCK_ATTRS : '';
        const lockFin = rawFin ? OV_LOCK_ATTRS : '';
        const runTxt = T('kt.frontStyle.' + runFS) + (runFS === 'milled' ? ' · ' + T('kt.frontProfile.' + runFP) : '') + ' · ' + T('kt.finish.' + runFin);
        s += '<details class="kd-adv kd-front-ov-sec" style="grid-column:1/-1"' + (hasOv ? ' open' : '') + '><summary class="kd-sec-title">' + esc(T('kt.frontOverrideTitle')) + ' — ' + esc(tt('kt.inherit', { v: runTxt })) + '</summary><div class="kd-fields">';
        s += '<label class="kd-field"><span>' + esc(T('kt.frontStyleOverride')) + (rawFS ? ovBadge() : '') + '</span><select id="kt-sel-frontstyle"' + lockFS + '>' +
          optionsHTML([{ value: '', label: tt('kt.inherit', { v: T('kt.frontStyle.' + runFS) }) }].concat(FRONT_STYLES.map((v) => ({ value: v, label: T('kt.frontStyle.' + v) }))), rawFS) + '</select></label>' + ovResetBtn('kt-reset-frontstyle', 'front-reset', 'style', !!rawFS);
        if (curFS === 'milled') {
          s += '<label class="kd-field"><span>' + esc(T('kt.frontProfileOverride')) + (rawFP ? ovBadge() : '') + '</span><select id="kt-sel-frontprofile"' + lockFP + '>' +
            optionsHTML([{ value: '', label: tt('kt.inherit', { v: T('kt.frontProfile.' + runFP) }) }].concat(FRONT_PROFILES.map((v) => ({ value: v, label: T('kt.frontProfile.' + v) }))), rawFP) + '</select></label>' + ovResetBtn('kt-reset-frontprofile', 'front-reset', 'profile', !!rawFP);
        }
        s += '<label class="kd-field"><span>' + esc(T('kt.finishOverride')) + (rawFin ? ovBadge() : '') + '</span><select id="kt-sel-finish"' + lockFin + '>' +
          optionsHTML([{ value: '', label: tt('kt.inherit', { v: T('kt.finish.' + runFin) }) }].concat(FRONT_FINISHES.map((v) => ({ value: v, label: T('kt.finish.' + v) }))), rawFin) + '</select></label>' + ovResetBtn('kt-reset-finish', 'front-reset', 'finish', !!rawFin);
        const ovTxt = [];
        if (rawFS) ovTxt.push('styl — ' + tt('kt.sel.override', { v: T('kt.frontStyle.' + rawFS), run: T('kt.frontStyle.' + runFS) }));
        if (rawFin) ovTxt.push('wykończenie — ' + tt('kt.sel.override', { v: T('kt.finish.' + rawFin), run: T('kt.finish.' + runFin) }));
        if (ovTxt.length) s += '<div class="kd-note kt-hint kt-override" style="grid-column:1/-1">' + esc(T('kt.sel.overrides')) + ' ' + esc(ovTxt.join(' · ')) + '</div>';
        s += '<div class="kd-note kt-hint" style="grid-column:1/-1">' + esc(T('kt.frontHint')) + '</div>';
        s += '</div></details>';
      }
    }
    if (liftCapable(tp)) {
      s += '<label class="kd-field"><span>' + esc(T('kt.lift')) + '</span><select id="kt-sel-lift">' +
        optionsHTML([
          { value: '', label: T('kt.lift.none') },
          { value: 'hk', label: T('lift.hk') },
          { value: 'hl', label: T('lift.hl') },
          { value: 'hf', label: T('lift.hf') }
        ], liftCur) + '</select></label>';
      if (liftCur) {
        s += '<div class="kd-note kt-hint" style="grid-column:1/-1">' + esc(tt('kt.hint.lift', { type: liftCur.toUpperCase() })) + '</div>';
      }
    }
    if (tp.kind === 'szafka-pod-okap') {
      s += '<label class="kd-check"><input id="kt-sel-hood" type="checkbox"' + (sel.item.hood !== false ? ' checked' : '') + '> <span>' + esc(T('kt.hoodBuilt')) + '</span></label>';
      // S425: usunięty martwy checkbox „Pełna wysokość” — hoodFull od S193 nic nie zmienia (jeden rząd frontów).
    }
    if (tp.key === 'oven' || tp.key === 'hob') {
      s += '<label class="kd-check"><input id="kt-sel-agd" type="checkbox"' + (sel.item.agd !== false ? ' checked' : '') + '> <span>' + esc(T(tp.key === 'hob' ? 'kt.agdHob' : 'kt.agdOven')) + '</span></label>';
    }
    if (tp.ovenTower) {
      const curCfg = templates.normalizeTallOvenConfig(sel.item.agdConfig);
      s += '<label class="kd-field"><span>' + esc(T('kt.agdConfig')) + '</span><select id="kt-sel-agdconfig">' +
        optionsHTML(agdConfigOptions(sel.height, curCfg), curCfg) + '</select></label>';
      s += '<div class="kd-note kt-hint" style="grid-column:1/-1">' + esc(T('kt.agdConfigHint')) + '</div>';
      // S288: szuflady u dołu słupka (zamiast skrzydła/półki pod piekarnikiem)
      const curBD = Math.max(0, Math.min(2, Math.round(Number(sel.item.drawers) || 0)));
      s += '<label class="kd-field"><span>' + esc(T('kt.ovenTowerDrawers')) + '</span><select id="kt-sel-oventowerdrawers">' +
        optionsHTML([0, 1, 2].map((n) => ({ value: String(n), label: T('kt.ovenTowerDrawers.' + n) })), String(curBD)) + '</select></label>';
    }
    if (isSinkUnit(tp)) {
      const curSink = normalizeSinkType(sel.item.sinkType);
      s += '<label class="kd-check"><input id="kt-sel-sink" type="checkbox"' + (sel.item.sinkDecor !== false ? ' checked' : '') + '> <span>' + esc(T('kt.sinkDecor')) + '</span></label>';
      s += '<label class="kd-check"><input id="kt-sel-pipes" type="checkbox"' + (sel.item.sinkPipes === true ? ' checked' : '') + '> <span>' + esc(T('kt.sinkPipes')) + '</span></label>';
      s += '<label class="kd-check"><input id="kt-sel-drainer" type="checkbox"' + (sel.item.sinkDrainer === true ? ' checked' : '') + '> <span>' + esc(T('kt.sinkDrainer')) + '</span></label>';
      s += '<label class="kd-field"><span>' + esc(T('p.sinkType')) + '</span><select id="kt-sel-sinktype">' + SINK_TYPES.map((st) => '<option value="' + st.id + '"' + (curSink === st.id ? ' selected' : '') + '>' + esc(T(st.labelKey)) + '</option>').join('') + '</select></label>';
      if (curSink === 'ceramic') {
        const curCol = normalizeSinkColor(sel.item.sinkColor);
        s += '<label class="kd-field"><span>' + esc(T('p.sinkColor')) + '</span><select id="kt-sel-sinkcolor">' + Object.keys(SINK_COLORS).map((c) => '<option value="' + c + '"' + (curCol === c ? ' selected' : '') + '>' + esc(T('sink.color.' + c)) + '</option>').join('') + '</select></label>';
      }
      if (curSink === 'drainer') {
        const curSide = normalizeSinkDrainSide(sel.item.sinkDrainSide);
        s += '<label class="kd-field"><span>' + esc(T('p.sinkDrainSide')) + '</span><select id="kt-sel-sinkdrain">' + ['right', 'left'].map((sd) => '<option value="' + sd + '"' + (curSide === sd ? ' selected' : '') + '>' + esc(T('sink.side.' + sd)) + '</option>').join('') + '</select></label>';
      }
    }
    if (tp.kind === 'szafka-kosz') {
      const curWc = templates.normalizeWasteConfig(sel.item.wasteConfig || (tp.params && tp.params.wasteConfig));
      s += '<label class="kd-field"><span>' + esc(T('kt.wasteConfig')) + '</span><select id="kt-sel-wasteconfig">' +
        optionsHTML([
          { value: '2x30', label: T('kt.wasteConfig.2x30') },
          { value: '2x15', label: T('kt.wasteConfig.2x15') },
          { value: '3x15', label: T('kt.wasteConfig.3x15') }
        ], curWc) + '</select></label>';
    }
    if (tp.zone === 'wall') {
      s += '<label class="kd-check"><input id="kt-sel-reling" type="checkbox"' + (sel.item.wallReling === true ? ' checked' : '') + '> <span>' + esc(T('kt.wallReling')) + '</span></label>';
    }
    s += '</div>';
    if (tp.zone === 'wall' && sel.clipped) {
      s += '<div class="kd-note">' + esc(tt('kt.clippedNote', { nom: fmt(sel.height), eff: fmt(sel.effH) })) + '</div>';
    }
    s += '<div class="kd-btn-row">' +
      '<button type="button" data-act="left" data-id="' + esc(sel.item.id) + '">◀ ' + esc(T('kt.moveLeft')) + '</button>' +
      '<button type="button" data-act="right" data-id="' + esc(sel.item.id) + '">' + esc(T('kt.moveRight')) + ' ▶</button>' +
      '</div><div class="kd-btn-row">' +
      '<button type="button" data-act="dup" data-id="' + esc(sel.item.id) + '">⧉ ' + esc(T('kt.duplicate')) + '</button>' +
      '<button type="button" data-act="del" data-id="' + esc(sel.item.id) + '" class="danger">✕ ' + esc(T('kt.delete')) + '</button>' +
      '</div>';
  }
  s += '</div>';
  // Sugerowane wysokości (znormalizowane pod sufit pomieszczenia) — podpowiedź, nie wymuszenie.
  // S192: blok "Sugerowane wysokości" zwinięty (podpowiedź na życzenie, nie zajmuje 1/3 panelu).
  {
    const sg = suggestedHeights(run);
    s += '<details class="kd-adv kd-suggest-sec"><summary class="kd-sec-title">' + esc(T('kt.suggestTitle')) + '</summary>';
    s += '<div class="kd-note kt-suggest">' +
      '<div>' + esc(tt('kt.suggestBase', { h: sg.baseCarcass, plinth: sg.plinth, top: sg.counterThickness, counter: sg.counterTop })) + '</div>' +
      '<div>' + esc(tt('kt.suggestWall', { min: sg.wall.min, max: sg.wall.max, base: sg.wall.baseY, ceil: sg.ceiling, top: sg.wall.toCeiling })) + '</div>' +
      '<div>' + esc(tt('kt.suggestTall', { min: sg.tall.min, max: sg.tall.max, ceil: sg.ceiling, top: sg.tall.toCeiling })) + '</div>' +
      '</div>';
    s += '</details>';
  }
  // S228: ciągi kuchni (L / U / 4 ściany) - wybór, dodanie kolejnego, usunięcie bieżącego.
  {
    const runs = ensureKitchenRuns();
    s += '<div class="kd-sec-title">' + esc(T('kt.runsTitle')) + '</div>';
    s += '<div class="kd-fields">';
    const runLabel = (r, idx) => {
      const nm = isIslandRun(r) ? T('kt.runIsland') : (isPeninsulaRun(r) ? T('kt.runPeninsula') + ' · ' + T('room.wall.' + (r.attachWall || 'back')) : T('room.wall.' + r.wall));
      return (idx + 1) + '. ' + nm + ' (' + ((r.items || []).length) + ')';
    };
    const runOpts = runs.map((r, idx) => ({ value: r.id, label: runLabel(r, idx) }));
    s += '<label class="kd-field"><span>' + esc(T('kt.runsTitle')) + '</span><select id="kt-run-select">' + optionsHTML(runOpts, run.id) + '</select></label>';
    s += '<div class="kd-btn-row" style="grid-column:1/-1">';
    if (runs.filter((r) => KITCHEN_WALLS.indexOf(r.wall) >= 0).length < 4) s += '<button type="button" id="kt-add-run">' + esc(T('kt.addRun')) + '</button>';
    if (!runs.some((r) => isIslandRun(r))) s += '<button type="button" id="kt-add-island">' + esc(T('kt.addIsland')) + '</button>';
    if (!runs.some((r) => isPeninsulaRun(r))) s += '<button type="button" id="kt-add-peninsula">' + esc(T('kt.addPeninsula')) + '</button>';
    if (runs.length > 1) s += '<button type="button" id="kt-del-run" class="danger">' + esc(T('kt.delRun')) + '</button>';
    s += '</div>';
    s += '</div>';
  }
  // S232: podgląd całej kuchni (L/U) w 2D — wszystkie ciągi na planie, klik = przełączenie
  s += '<div class="kd-ov-sec"><div class="kd-sec-title">' + esc(T('kt.overviewTitle')) + '</div>' + buildRunsOverviewSVG(ensureKitchenRuns(), run.id) + '<div class="kd-note kt-hint">' + esc(T('kt.overviewHint')) + '</div></div>';
  s += '<div class="kd-sec-title">' + esc(T('kt.settings')) + '</div>';
  s += '<div class="kd-fields">';
  if (isIslandRun(run)) {
    // S236: panel wyspy — pozycja X/Z, obrót, głębokość, przedłużenie blatu (hokery), okap wyspowy.
    s += fieldRow(T('kt.islandX'), 'kt-island-x', run.x, -20000, 20000, 10, 'mm');
    s += fieldRow(T('kt.islandZ'), 'kt-island-z', run.z, -20000, 20000, 10, 'mm');
    s += '<label class="kd-field"><span>' + esc(T('kt.islandRotation')) + '</span><select id="kt-island-rot">' +
      optionsHTML(ISLAND_ROTATIONS.map((v) => ({ value: String(v), label: v + '°' })), String(run.rotation)) + '</select></label>';
    s += fieldRow(T('kt.islandLen'), 'kt-island-len', run.wallLength, 300, 20000, 10, 'mm');
    s += fieldRow(T('kt.islandRadius'), 'kt-island-radius', normalizeIslandCornerRadius(run.cornerRadius), 0, ISLAND_CORNER_RADIUS_MAX, 10, 'mm');
    s += '<label class="kd-field"><span>' + esc(T('kt.islandDepth')) + '</span><select id="kt-island-depth">' +
      optionsHTML(ISLAND_DEPTHS.map((v) => ({ value: String(v), label: v + ' mm' })), String(run.islandDepth)) + '</select></label>';
    s += '<label class="kd-field"><span>' + esc(T('kt.islandOverhang')) + '</span><select id="kt-island-overhang">' +
      optionsHTML(ISLAND_OVERHANGS.map((v) => ({ value: String(v), label: v === 0 ? T('kt.none') : v + ' mm' })), String(run.islandOverhang)) + '</select></label>';
    s += '<label class="kd-field"><span>' + esc(T('kt.islandHokers')) + '</span><select id="kt-island-hokers">' +
      optionsHTML([0, 1, 2, 3, 4].map((v) => ({ value: String(v), label: String(v) })), String(run.islandHokers)) + '</select></label>';
    s += '<label class="kd-check"><input id="kt-island-hood" type="checkbox"' + (run.islandHood ? ' checked' : '') + '> <span>' + esc(T('kt.islandHood')) + '</span></label>';
    if (run.islandHood) {
      s += '<label class="kd-field"><span>' + esc(T('kt.islandHoodWidth')) + '</span><select id="kt-island-hoodw">' +
        optionsHTML([600, 900, 1200].map((v) => ({ value: String(v), label: v + ' mm' })), String(Math.round(run.islandHoodWidth))) + '</select></label>';
      s += fieldRow(T('kt.islandHoodBottom'), 'kt-island-hoody', run.islandHoodBottom, 1200, 2200, 10, 'mm');
    }
  } else if (isPeninsulaRun(run)) {
    // S236: panel półwyspu — ściana bazowa, odsunięcie wzdłuż niej, głębokość, przedłużenie, hokery.
    s += '<label class="kd-field"><span>' + esc(T('kt.peninsulaWall')) + '</span><select id="kt-peninsula-wall">' +
      optionsHTML(['back', 'front', 'left', 'right'].map((w) => ({ value: w, label: T('room.wall.' + w) })), run.attachWall || 'back') + '</select></label>';
    s += fieldRow(T('kt.peninsulaOffset'), 'kt-peninsula-off', run.offset, 0, 30000, 10, 'mm');
    s += '<label class="kd-field"><span>' + esc(T('kt.islandDepth')) + '</span><select id="kt-island-depth">' +
      optionsHTML(ISLAND_DEPTHS.map((v) => ({ value: String(v), label: v + ' mm' })), String(run.islandDepth)) + '</select></label>';
    s += '<label class="kd-field"><span>' + esc(T('kt.islandOverhang')) + '</span><select id="kt-island-overhang">' +
      optionsHTML(ISLAND_OVERHANGS.map((v) => ({ value: String(v), label: v === 0 ? T('kt.none') : v + ' mm' })), String(run.islandOverhang)) + '</select></label>';
    s += '<label class="kd-field"><span>' + esc(T('kt.islandHokers')) + '</span><select id="kt-island-hokers">' +
      optionsHTML([0, 1, 2, 3, 4].map((v) => ({ value: String(v), label: String(v) })), String(run.islandHokers)) + '</select></label>';
    s += fieldRow(T('kt.islandRadius'), 'kt-island-radius', normalizeIslandCornerRadius(run.cornerRadius), 0, ISLAND_CORNER_RADIUS_MAX, 10, 'mm');
    s += '<div class="kd-note kt-hint" style="grid-column:1/-1">' + esc(T('kt.peninsulaHint')) + '</div>';
  } else {
    s += '<label class="kd-field"><span>' + esc(T('kt.wall')) + '</span><select id="kt-wall">' +
      optionsHTML(['back', 'front', 'left', 'right'].map((w) => ({ value: w, label: T('room.wall.' + w) })), run.wall) + '</select></label>';
    s += fieldRow(T('kt.wallLength'), 'kt-wall-len', run.wallLength, 300, 30000, 10, 'mm');
  }
  s += fieldRow(T('kt.ceiling'), 'kt-ceiling', run.ceilingHeight, 1800, 4500, 10, 'mm');
  s += '<div class="kd-field" style="grid-column:1/-1"><span>' + esc(T('kt.matAll')) + '</span><select id="kt-mat-all">' + optionsHTML(mats, run.material || run.bodyMaterial) + '</select><button type="button" class="mat-pick-btn" data-mat-pick="kt-mat-all">❤ ' + esc(T('mp.pick')) + '</button></div>';
  s += '<div class="kd-note kt-hint" style="grid-column:1/-1">' + esc(T('kt.matAllHint')) + '</div>';
  // S237: fronty ciągu — styl (płaski / shaker / MDF frezowany), profil frezu i wykończenie lakierem.
  s += '<label class="kd-field"><span>' + esc(T('kt.frontStyle')) + '</span><select id="kt-front-style">' +
    optionsHTML(FRONT_STYLES.map((v) => ({ value: v, label: T('kt.frontStyle.' + v) })), normalizeFrontStyle(run.frontStyle)) + '</select></label>';
  if (normalizeFrontStyle(run.frontStyle) === 'milled') {
    s += '<label class="kd-field"><span>' + esc(T('kt.frontProfile')) + '</span><select id="kt-front-profile">' +
      optionsHTML(FRONT_PROFILES.map((v) => ({ value: v, label: T('kt.frontProfile.' + v) })), normalizeFrontProfile(run.frontProfile)) + '</select></label>';
  }
  s += '<label class="kd-field"><span>' + esc(T('kt.finish')) + '</span><select id="kt-finish">' +
    optionsHTML(FRONT_FINISHES.map((v) => ({ value: v, label: T('kt.finish.' + v) })), normalizeFinish(run.finish)) + '</select></label>';
  s += '<div class="kd-note kt-hint kt-run-style-hint" style="grid-column:1/-1">' + esc(T('kt.run.styleHint')) + '</div>';
  s += '</div>';
  // S228: odsunięcie od narożnika w głównych polach (sekcja Pozycja) - nie trzeba rozwijać Zaawansowanych.
  if (!isFreeRun(run)) {
    s += '<div class="kd-sec-title">' + esc(T('kt.position')) + '</div>';
    s += '<div class="kd-fields">';
    s += fieldRow(T('kt.offset'), 'kt-offset', run.offset, 0, 20000, 10, 'mm');
    // S717: „Odsunięcie górnych” (upperOffset) tylko dla starych ciągów (legacy); nowe używają typu „Puste miejsce górne”.
    if (run.wallOrder !== 'ltr') s += fieldRow(T('kt.upperOffset'), 'kt-upper-offset', run.upperOffset, 0, 20000, 10, 'mm');
    s += '</div>';
  }
  // S234/S234c: blat — tryb L/U (komplet z łączeniami 90° albo kawałki), preset grubości i profil krawędzi.
  {
    const cm = counterMetrics(run);
    const preset = countertopPreset(run.blatPreset);
    s += '<div class="kd-sec-title">' + esc(T('kt.blatTitle')) + '</div>';
    s += '<div class="kd-fields kd-blat-fields">';
    if (!isFreeRun(run)) s += '<label class="kd-field"><span>' + esc(T('kt.blatMode')) + '</span><select id="kt-blat-mode">' +
      optionsHTML([{ value: 'monolith', label: T('kt.blatModeMonolith') }, { value: 'pieces', label: T('kt.blatModePieces') }], resolveBlatMode(run)) + '</select></label>';
    if (!isFreeRun(run)) s += '<label class="kd-field"><span>' + esc(T('kt.blatJoint')) + '</span><select id="kt-blat-joint">' +
      optionsHTML([{ value: 'butt', label: T('kt.blatJointButt') }, { value: 'miter', label: T('kt.blatJointMiter') }], resolveBlatJoint(run)) + '</select></label>';
    // S491: ręczna grubość = nadpisanie presetu → pola presetu i grubości readonly + aria-readonly + plakietka + reset.
    const blatCustom = !!run.blatThicknessCustom;
    const blatLock = blatCustom ? OV_LOCK_ATTRS : '';
    const blatBadge = blatCustom ? ovBadge() : '';
    s += '<label class="kd-field"><span>' + esc(T('kt.blatPreset')) + blatBadge + '</span><select id="kt-blat-preset"' + blatLock + '>' +
      optionsHTML(COUNTERTOP_PRESETS.map((p) => ({ value: p.id, label: T(p.labelKey) })), run.blatPreset) + '</select></label>';
    // S452: grubość blatu edytowalna do chwili nadpisania (6–80 mm); S491: po nadpisaniu readonly + reset.
    const freeMsg = tt('kt.blatThicknessFree', { preset: T(preset.labelKey), t: fmt(preset.thickness) });
    s += '<label class="kd-field"><span>' + esc(T('kt.blatThickness')) + blatBadge + '</span><input id="kt-blat-thickness" type="number" value="' + fmt(cm.thickness) + '" min="6" max="80" step="1" inputmode="decimal" enterkeyhint="done"' + blatLock + '></label>';
    s += '<div class="kd-note kt-hint kt-blat-free" style="grid-column:1/-1">' + (blatCustom ? '<span class="kt-override-badge kt-blat-badge kt-badge-override" data-override-badge="1">' + esc(T('kt.overrideBadge')) + '</span> ' : '') + esc(freeMsg) + ovResetBtn('kt-blat-reset', 'blat-reset', '', blatCustom) + '</div>';
    s += '<label class="kd-field"><span>' + esc(T('kt.blatEdge')) + '</span><select id="kt-blat-edge">' +
      optionsHTML(BLAT_EDGE_PROFILES.map((p) => ({ value: p.id, label: T(p.labelKey) })), run.blatEdge) + '</select></label>';
    s += '</div>';
    try {
      const allR = ensureKitchenRuns();
      if (allR.length > 1 && resolveBlatMode(run) === 'monolith') {
        const pl = buildCountertopPlan(allR, run, computeLayout(run));
        if (pl && (pl.shape === 'L' || pl.shape === 'U') && pl.joints && pl.joints.length) {
          const jtxt = pl.joints.map((j) => j.id).join(', ');
          const note = T('kt.blatNote').split('{shape}').join(pl.shape).split('{joints}').join(jtxt);
          s += '<div class="kd-note kt-blat-note" data-blat-shape="' + esc(pl.shape) + '" data-joints="' + esc(jtxt) + '">' + esc(note) + '</div>';
        }
      }
    } catch (e) {}
  }
  s += '<details class="kd-adv"><summary>' + esc(T('kd.adv')) + ' · ' + esc(T('kt.advDetail')) + '</summary>';
  s += '<div class="kd-fields">';
  s += '<label class="kd-check"><input id="kt-slope-on" type="checkbox"' + (run.slope.enabled ? ' checked' : '') + '> <span>' + esc(T('kt.slope')) + '</span></label>';
  const dis = run.slope.enabled ? '' : ' disabled';
  s += '<div class="kd-fields kd-two"><label class="kd-field"><span>' + esc(T('kt.slopeLow')) + ' (mm)</span><input id="kt-slope-low" type="number" value="' + fmt(run.slope.low) + '" min="0" max="4500" step="10"' + dis + ' inputmode="decimal" enterkeyhint="done"></label>' +
    '<label class="kd-field"><span>' + esc(T('kt.slopeHigh')) + ' (mm)</span><input id="kt-slope-high" type="number" value="' + fmt(run.slope.high) + '" min="0" max="4500" step="10"' + dis + ' inputmode="decimal" enterkeyhint="done"></label></div>';
  s += '<div class="kd-fields kd-two"><label class="kd-field"><span>' + esc(T('kt.slopeStart')) + ' (mm)</span><input id="kt-slope-start" type="number" value="' + fmt(run.slope.start || 0) + '" min="0" max="30000" step="10"' + dis + ' inputmode="decimal" enterkeyhint="done"></label>' +
    '<label class="kd-field"><span>' + esc(T('kt.slopeLen')) + ' (mm)</span><input id="kt-slope-len" type="number" value="' + fmt(run.slope.len || 0) + '" min="0" max="30000" step="10"' + dis + ' inputmode="decimal" enterkeyhint="done"></label></div>';
  s += '<label class="kd-field"><span>' + esc(T('kt.slopeSide')) + '</span><select id="kt-slope-side"' + dis + '>' +
    optionsHTML([{ value: 'left', label: T('kt.left') }, { value: 'right', label: T('kt.right') }], run.slope.side) + '</select></label>';
  s += '<div class="kd-note kt-hint kt-slope-hint" style="grid-column:1/-1">' + esc(T('kt.slopeHint')) + '</div>';
  // S448: usunięty duplikat kt-mat-body (applyRunMaterial ustawiał ten sam materiał co kt-mat-all); materiał blatu osobno.
  s += '<div class="kd-field"><span>' + esc(T('kt.matTop')) + '</span><select id="kt-mat-top">' + optionsHTML(mats, run.topMaterial) + '</select><button type="button" class="mat-pick-btn" data-mat-pick="kt-mat-top">❤ ' + esc(T('mp.pick')) + '</button></div>';
  s += '</div></details>';
  return s;
}

const statusHTML = shell.createStatusHTML((lay) => {
  const run = lay.run;
  const out = [];
  out.push('<span>' + esc(T('kt.lower')) + ': <b>' + fmt(lay.lowerLen) + '</b> mm</span>');
  out.push('<span>' + esc(T('kt.upper')) + ': <b>' + fmt(lay.upperLen) + '</b> mm</span>');
  out.push('<span>' + esc(T('kt.total')) + ': <b>' + fmt(lay.totalRun) + '</b> / ' + fmt(run.wallLength) + ' mm</span>');
  if (lay.overLimit) out.push('<span class="kd-warn">⚠ ' + esc(tt('kt.warn.over', { run: fmt(lay.totalRun), wall: fmt(run.wallLength) })) + '</span>');
  if (lay.warnTallOverlap) out.push('<span class="kd-warn">⚠ ' + esc(T('kt.warn.tallOverlap')) + '</span>');
  if (lay.clearance && !lay.clearance.ok) out.push('<span class="kd-warn kt-warn-aisle">⚠ ' + esc(tt('kt.warn.islandAisle', { gap: fmt(lay.clearance.minAisle), req: fmt(lay.clearance.required) })) + '</span>');
  const confSeen = new Set();
  (lay.openingConflicts || []).forEach((c) => {
    if (confSeen.has(c.itemId)) return;
    confSeen.add(c.itemId);
    out.push('<span class="kd-warn">⚠ ' + esc(tt(c.openingType === 'window' ? 'kt.warn.overWindow' : 'kt.warn.overDoor', { num: 'K' + c.num })) + '</span>');
  });
  if (kState.addNotice) out.push('<span class="kd-warn">⚠ ' + esc(T(kState.addNotice)) + '</span>');
  return out;
});

export function addBannerHTML() {
  if (!kState.mobileAddInfo || !isNarrowKitchenView()) return '';
  const tp = TYPE_MAP[kState.mobileAddInfo.typeKey];
  if (!tp) return '';
  return '<div class="kd-added-banner" role="status"><span class="kd-added-txt">✓ ' + esc(tt('kt.added', { name: T(tp.labelKey), w: fmt(kState.mobileAddInfo.width) })) + '</span>' +
    '<button type="button" id="kt-add-another" title="' + esc(T('kt.addAnother')) + '" aria-label="' + esc(T('kt.addAnother')) + '">＋</button></div>'; // S556: sam plus (ikona); pelna etykieta w aria-label/title
}

// S171: gorny pasek krokow na telefonie (krok 1 Dodaj -> krok 2 Ustaw wymiary -> krok 3 Wstaw na dole).
function mobileFlowHTML(run) {
  const step = kState.mobileTab === 'items' ? 1 : 2;
  const title = kState.mobileTab === 'items' ? T('kd.step1') : (kState.mobileTab === 'settings' ? T('kd.runSettings') : T('kd.step2'));
  const undoDis = runHistory.canUndo() ? '' : ' disabled';
  const redoDis = runHistory.canRedo() ? '' : ' disabled';
  return '<div class="kd-mflow">' +
    '<div class="kd-mflow-row">' +
    '<div class="kd-mflow-ttl"><span class="kd-mflow-kicker">' + esc(tt('kd.stepOf', { n: step })) + '</span><b>' + esc(title) + '</b></div>' +
    '<button type="button" id="kt-undo-m" class="kd-micon" title="' + esc(T('kt.undoTitle')) + '" aria-label="' + esc(T('kt.undo')) + '"' + undoDis + '><span class="kd-micon-i">↶</span><span class="kd-micon-t">' + esc(T('kt.undo')) + '</span></button>' +
    '<button type="button" id="kt-redo-m" class="kd-micon" title="' + esc(T('kt.redoTitle')) + '" aria-label="' + esc(T('kt.redo')) + '"' + redoDis + '><span class="kd-micon-i">↷</span><span class="kd-micon-t">' + esc(T('kt.redo')) + '</span></button>' +
    '<button type="button" class="kd-tab kd-mflow-gear' + (kState.mobileTab === 'settings' ? ' active' : '') + '" data-kdtab="settings" title="' + esc(T('kt.settings')) + '" aria-label="' + esc(T('kt.settings')) + '">⚙</button>' +
    '<button type="button" id="kt-mclose" class="kd-mclose" title="' + esc(T('kt.close')) + '" aria-label="' + esc(T('kt.close')) + '">✕</button>' +
    '</div>' +
    '<div class="kd-tabs" role="tablist">' +
    '<button type="button" class="kd-tab' + (kState.mobileTab === 'items' ? ' active' : '') + '" data-kdtab="items" role="tab"><span class="kd-tab-n">1</span><span class="kd-tab-l">' + esc(T('kd.step1Short')) + '</span></button>' +
    '<button type="button" class="kd-tab' + (kState.mobileTab === 'draw' ? ' active' : '') + '" data-kdtab="draw" role="tab"><span class="kd-tab-n">2</span><span class="kd-tab-l">' + esc(T('kd.step2Short')) + '</span></button>' +
    '<span class="kd-step-chip" aria-hidden="true"><span class="kd-tab-n">3</span><span class="kd-tab-l">' + esc(T('kd.step3Short')) + '</span></span>' +
    '</div></div>';
}

// S171: dolny panel (bottom sheet) — tap na szafke w elewacji, duze przyciski jak w grze.
function mobileSheetHTML(lay) {
  const sel = kState.selectedId ? lay.baseItems.concat(lay.wallItems).find((r) => r.item.id === kState.selectedId) : null;
  if (!sel) return '';
  const tp = sel.type;
  const it = sel.item;
  const wNow = Math.round(Number(sel.width) || 0);
  const anim = kState.sheetAnim ? ' kd-sheet-anim' : '';
  if (kState.sheetCollapsed) {
    return '<div class="kd-sheet kd-sheet-min' + anim + '" id="kd-sheet">' +
      '<button type="button" class="kd-sheet-minbtn" data-sheet-act="expand">' +
      '<span class="kt-num">K' + sel.num + '</span><b class="kd-sheet-name">' + esc(T(tp.shortKey || tp.labelKey)) + '</b><span class="kd-sheet-sum">' + fmt(wNow) + ' mm</span>' +
      '<span class="kd-sheet-fold-lbl">' + esc(T('kd.sheet.expand')) + ' ▴</span></button></div>';
  }
  const doorsCapable = !tp.counterOnly && (tp.front === 'doors' || tp.front === 'hood' || tp.front === 'sink' || tp.front === 'tall' || tp.front === 'larder');
  const liftCur = liftCapable(tp) ? normalizeLift(it.lift) : '';
  const dv = String(itemDoors(it, tp) || 2);
  let body = '';
  body += '<div class="kd-width-head"><span class="kd-sheet-label">' + esc(T('kt.width')) + '</span><span class="kd-steprow"><span class="kd-steprow-lbl">' + esc(T('kd.sheet.step')) + '</span>' +
    [50, 100].map((st) => '<button type="button" class="kd-chip' + (kState.mobileStep === st ? ' active' : '') + '" data-sheet-act="step" data-val="' + st + '">' + st + ' mm</button>').join('') + '</span></div>';
  body += '<div class="kd-width-row">' +
    '<button type="button" class="kd-big kd-wminus" data-sheet-act="w" data-d="-1" aria-label="' + esc(T('kd.sheet.narrow')) + '">−</button>' +
    '<label class="kd-wval"><input id="kt-sheet-w" type="number" value="' + fmt(wNow) + '" min="100" max="2400" step="10" inputmode="decimal" enterkeyhint="done" aria-label="' + esc(T('kt.width')) + '"><span>mm</span></label>' +
    '<button type="button" class="kd-big kd-wplus" data-sheet-act="w" data-d="1" aria-label="' + esc(T('kd.sheet.wide')) + '">＋</button>' +
    '</div>';
  if (doorsCapable && !liftCur) {
    body += '<div class="kd-docrow">' +
      [1, 2].map((n) => '<button type="button" class="kd-big kd-doorbtn' + (dv === String(n) ? ' active' : '') + '" data-sheet-act="doors" data-val="' + n + '">' + n + ' · ' + esc(T(n === 1 ? 'kd.sheet.door1' : 'kd.sheet.door2')) + '</button>').join('') + '</div>';
  }
  body += '<div class="kd-moverow">' +
    '<button type="button" class="kd-big" data-sheet-act="move" data-val="-1">◀ ' + esc(T('kt.moveLeft')) + '</button>' +
    '<button type="button" class="kd-big" data-sheet-act="move" data-val="1">' + esc(T('kt.moveRight')) + ' ▶</button>' +
    '</div>';
  body += '<button type="button" class="kd-big kd-delbtn" data-sheet-act="del">✕ ' + esc(T('kt.delete')) + '</button>';
  return '<div class="kd-sheet' + anim + '" id="kd-sheet" role="dialog" aria-label="' + esc(T('kt.selected')) + '">' +
    '<div class="kd-sheet-head"><span class="kt-num">K' + sel.num + '</span><b class="kd-sheet-name">' + esc(T(tp.labelKey)) + '</b><span class="kd-sheet-sum">' + fmt(wNow) + ' mm</span>' +
    '<button type="button" class="kd-sheet-fold" data-sheet-act="collapse">' + esc(T('kd.sheet.collapse')) + ' ▾</button></div>' +
    '<div class="kd-sheet-body">' + body + '</div></div>';
}

export function editorHTML(run, lay) {
  const undoDis = runHistory.canUndo() ? '' : ' disabled';
  const redoDis = runHistory.canRedo() ? '' : ' disabled';
  const narrow = isNarrowKitchenView();
  const sheet = (narrow && kState.mobileTab === 'draw' && kState.selectedId && kState.sheetOpen) ? mobileSheetHTML(lay) : '';
  const preActions = '<button type="button" id="kt-undo" class="kd-hist-btn" title="' + esc(T('kt.undoTitle')) + '" aria-label="' + esc(T('kt.undo')) + '"' + undoDis + '><span class="kd-hist-ico">↶</span><span class="kd-hist-label"> ' + esc(T('kt.undo')) + '</span></button>' +
    '<button type="button" id="kt-redo" class="kd-hist-btn" title="' + esc(T('kt.redoTitle')) + '" aria-label="' + esc(T('kt.redo')) + '"' + redoDis + '><span class="kd-hist-ico">↷</span><span class="kd-hist-label"> ' + esc(T('kt.redo')) + '</span></button>';
  const insertHTML = '<button type="button" id="kt-insert" class="primary"><span class="kd-ico">🏗</span>' + (narrow ? '<span class="kd-insert-step">3</span>' : '') + ' <span class="kd-insert-txt">' + esc(T('kt.insert')) + '</span></button>';
  const head = shell.editorHeadHTML({
    icon: '🍳', titleKey: 'kt.title', subtitleKey: 'kt.subtitle',
    preActions,
    extra: [{ id: 'kt-example', key: 'kt.example' }, { id: 'kt-clear', key: 'kt.clear' }, { id: 'kt-feedback', key: 'feedback.button', cls: 'kd-feedback', hidden: true }],
    svg: { id: 'kt-svg', titleKey: 'kt.exportSvg' },
    png: { id: 'kt-png', titleKey: 'kt.exportPng' },
    insertHTML,
    close: { id: 'kt-close', key: 'kt.close' }
  });
  return shell.editorPageHTML({
    head,
    tabs: mobileFlowHTML(run),
    mobileTab: kState.mobileTab,
    leftClass: 'kd-left',
    left: '<div class="kd-pal-sec"><div class="kd-sec-title">' + esc(T('kt.palette')) + '</div><div id="kd-palette">' + paletteHTML() + '</div>' +
      '<div class="kd-mpal-foot"><button type="button" id="kt-example-m">' + esc(T('kt.example')) + '</button><button type="button" id="kt-clear-m">' + esc(T('kt.clear')) + '</button></div></div>' +
      '<div class="kd-list-sec"><div class="kd-sec-title">' + esc(T('kt.items')) + '</div><div id="kd-list">' + listHTML(lay) + '</div></div>',
    centerClass: 'kd-center' + (sheet ? ' kd-has-sheet' : ''),
    center: addBannerHTML() +
      (kState.addNotice && narrow ? '<div class="kd-mtoast" role="alert">⚠ ' + esc(T(kState.addNotice)) + '</div>' : '') +
      '<div class="kd-mhint">' + esc(T('kd.hint.kitchen')) + '</div><div class="kd-canvas" id="kd-canvas">' + buildElevationSVG(lay) + '</div><div class="kd-hud" id="kt-hud" hidden></div>' + statusHTML(lay) + sheet,
    rightClass: 'kd-right', rightId: 'kd-side', right: sideHTML(run, lay)
  });
}

export function setItemDim(id, field, value) {
  const run = ensureKitchenRun();
  const it = run.items.find((x) => x.id === id);
  if (!it) return;
  const tp = TYPE_MAP[it.type]; if (!tp) return;
  let next;
  if (field === 'width') next = clampNum(value, tp.w, 100, 2400);
  else if (field === 'height') {
    const maxH = tp.tall ? 4500 : (tp.counterOnly ? 38 : (isUndercounter(tp) ? 820 : (tp.zone === 'wall' ? Math.max(200, Number(run.ceilingHeight) - WALL_BASE_Y) : BASE_MAX_H)));
    const minH = tp.tall ? 900 : (tp.counterOnly ? 38 : (isUndercounter(tp) ? 600 : (tp.zone === 'wall' ? 150 : 300)));
    next = clampNum(value, tp.h, minH, maxH);
  } else if (field === 'depth') next = clampNum(value, tp.d, 150, 900);
  if (next === undefined || it[field] === next) return;
  pushHistory();
  it[field] = next;
}

function planWallAdd(run, it) {
  const trial = Object.assign({}, run, { items: run.items.concat([it]) });
  const lay = computeLayout(trial);
  const placed = lay.wallItems[lay.wallItems.length - 1];
  if (!placed) return { ok: false, reason: 'no-space' };
  const wallLen = Math.max(0, Number(run.wallLength) || 0);
  if (wallLen > 0 && placed.x1 > wallLen + 0.5) return { ok: false, reason: 'no-space' };
  const hitTall = lay.baseItems.some((b) => b.tall && Math.min(b.x1, placed.x1) - Math.max(b.x0, placed.x0) > 1);
  if (hitTall) return { ok: false, reason: 'no-space' };
  return { ok: true, x0: placed.x0, x1: placed.x1 };
}

export function addItem(typeKey) {
  const run = ensureKitchenRun();
  const tp = TYPE_MAP[typeKey];
  if (!tp || !run) return { ok: false, reason: 'bad-type' };
  if (isFreeRun(run) && (tp.zone === 'wall' || tp.tall)) {
    // S236: wyspa/półwysep = tylko korpusy dolne (bez szafek górnych i słupków).
    kState.addNotice = 'kt.warn.noFreeUpper';
    if (isNarrowKitchenView()) { kState.mobileTab = 'draw'; kState.mobileAddInfo = null; kState.sheetOpen = false; kState.sheetCollapsed = false; }
    renderAll();
    return { ok: false, reason: 'free-run', type: typeKey };
  }
  const it = makeItem(typeKey);
  if (isFreeRun(run) && !tp.counterOnly) {
    const idep = normalizeIslandDepth(run.islandDepth, ISLAND_DEFAULT_DEPTH);
    it.depth = clampNum(idep, tp.d, 150, 1200);
  }
  if (tp.zone === 'wall') {
    // S139: nowa szafka wiszaca/okap nie moze trafic nad slupek ani przekroczyc sciany.
    const plan = planWallAdd(run, it);
    if (!plan.ok) {
      kState.addNotice = 'kt.warn.noWallSpace';
      if (isNarrowKitchenView()) { kState.mobileTab = 'draw'; kState.mobileAddInfo = null; kState.sheetOpen = false; kState.sheetCollapsed = false; }
      renderAll();
      return { ok: false, reason: plan.reason || 'no-space', type: typeKey };
    }
    kState.addNotice = null;
    pushHistory();
    run.items.push(it);
    kState.selectedId = it.id;
    afterAddOnMobile(it, tp);
    renderAll();
    return { ok: true, id: it.id, x0: plan.x0, x1: plan.x1 };
  }
  kState.addNotice = null;
  pushHistory();
  let idx = -1;
  for (let i = run.items.length - 1; i >= 0; i--) {
    const t2 = TYPE_MAP[run.items[i].type];
    if (t2 && t2.zone !== 'wall') { idx = i; break; }
  }
  run.items.splice(idx + 1, 0, it);
  kState.selectedId = it.id;
  afterAddOnMobile(it, tp);
  renderAll();
  return { ok: true, id: it.id };
}

// S425: typy, na które można przełączyć zaznaczoną szafkę w edytorze 2D (ta sama strefa, bez wariantów szerokości).
export function changeableTypes(item, run) {
  const tp = item && TYPE_MAP[item.type];
  if (!tp) return [];
  const free = isFreeRun(run);
  return visibleKitchenTypes(tp.zone).filter((t) => t.key === tp.key || (!!t.counterOnly === !!tp.counterOnly && !(free && t.tall)));
}
// S425: zmiana typu szafki (np. szuflady → szafka z drzwiami/półkami, cargo → szafka z półkami) — zachowuje wymiary i pozycję.
export function changeItemType(id, typeKey) {
  const run = ensureKitchenRun();
  const it = run && run.items.find((x) => x.id === id);
  const tp = TYPE_MAP[typeKey];
  const curTp = it && TYPE_MAP[it.type];
  if (!it || !tp || !curTp) return { ok: false, reason: 'bad-type' };
  if (it.type === typeKey) return { ok: false, reason: 'same' };
  if (tp.zone !== curTp.zone || !!tp.counterOnly !== !!curTp.counterOnly) return { ok: false, reason: 'zone' };
  if (isFreeRun(run) && (tp.zone === 'wall' || tp.tall)) return { ok: false, reason: 'free-run' };
  pushHistory();
  const next = makeItem(typeKey);
  const keep = { id: it.id, width: it.width, height: it.height, depth: it.depth, frontStyle: it.frontStyle, frontProfile: it.frontProfile, finish: it.finish, handleModel: it.handleModel, underLight: it.underLight, underLightType: it.underLightType };
  Object.keys(keep).forEach((k) => { if (keep[k] !== undefined) next[k] = keep[k]; });
  const dims = itemDims(next, run.ceilingHeight);
  next.width = dims.w; next.height = dims.h; next.depth = dims.d;
  run.items[run.items.indexOf(it)] = next;
  kState.selectedId = it.id;
  renderAll();
  return { ok: true, id: it.id, type: typeKey };
}
export function moveItem(id, dir) {
  const run = ensureKitchenRun();
  if (!run) return;
  const idx = run.items.findIndex((i) => i.id === id);
  if (idx < 0) return;
  const tp = TYPE_MAP[run.items[idx].type];
  if (!tp) return;
  let j = idx + dir;
  while (j >= 0 && j < run.items.length) {
    const tj = TYPE_MAP[run.items[j].type];
    if (tj && tj.zone === tp.zone) break;
    j += dir;
  }
  if (j < 0 || j >= run.items.length) return;
  pushHistory();
  const tmp = run.items[idx];
  run.items[idx] = run.items[j];
  run.items[j] = tmp;
  renderAll();
}

// Zmiana kolejności w obrębie strefy (base / wall): przeciągnięcie elementu przed/po inny.
export function reorderItem(dragId, targetId, after) {
  const run = ensureKitchenRun();
  if (!run || !dragId || !targetId || dragId === targetId) return false;
  const byId = new Map(run.items.map((it) => [it.id, it]));
  const dragIt = byId.get(dragId), targetIt = byId.get(targetId);
  if (!dragIt || !targetIt) return false;
  const dtp = TYPE_MAP[dragIt.type], ttp = TYPE_MAP[targetIt.type];
  if (!dtp || !ttp || dtp.zone !== ttp.zone) return false;
  const zone = dtp.zone;
  const slots = [], ids = [];
  run.items.forEach((it, idx) => { const tp = TYPE_MAP[it.type]; if (tp && tp.zone === zone) { slots.push(idx); ids.push(it.id); } });
  const from = ids.indexOf(dragId);
  if (from < 0) return false;
  ids.splice(from, 1);
  const ti = ids.indexOf(targetId);
  if (ti < 0) return false;
  ids.splice(after ? ti + 1 : ti, 0, dragId);
  let changed = false;
  slots.forEach((slot, k) => { if (run.items[slot] !== byId.get(ids[k])) changed = true; });
  if (!changed) return false;
  pushHistory();
  slots.forEach((slot, k) => { run.items[slot] = byId.get(ids[k]); });
  return true;
}

// S657: przeniesienie elementu do INNEGO ciągu kuchni (drag na rysunek/mini-plan innego ciągu).
// Element trafia po ostatnim elemencie tej samej strefy (dolne/górne) w ciągu docelowym; aktywny ciąg przełącza się na docelowy.
export function moveItemToRun(dragId, targetRunId) {
  if (!dragId || !targetRunId) return false;
  const runs = ensureKitchenRuns();
  const src = runs.find((r) => r && Array.isArray(r.items) && r.items.some((it) => it && it.id === dragId));
  const dst = runs.find((r) => r && r.id === targetRunId);
  if (!src || !dst || src === dst) return false;
  const from = src.items.findIndex((it) => it.id === dragId);
  if (from < 0) return false;
  const item = src.items[from];
  const tp = TYPE_MAP[item.type];
  if (!tp) return false;
  pushHistory();
  src.items.splice(from, 1);
  let ins = dst.items.length;
  let last = -1;
  dst.items.forEach((it, i) => { const t2 = TYPE_MAP[it && it.type]; if (t2 && t2.zone === tp.zone) last = i; });
  if (last >= 0) ins = last + 1;
  dst.items.splice(Math.max(0, Math.min(dst.items.length, ins)), 0, item);
  try { setActiveKitchenRun(dst.id); } catch (e) {}
  kState.selectedId = dragId; // po przełączeniu ciągu (setActiveKitchenRun zeruje zaznaczenie)
  return true;
}


export function clearDropMarks(list) {
  if (!list) return;
  list.querySelectorAll('.drop-before,.drop-after').forEach((el) => el.classList.remove('drop-before', 'drop-after'));
}
export function setDropMark(list, row, after) {
  clearDropMarks(list);
  if (row) row.classList.add(after ? 'drop-after' : 'drop-before');
}
export function rowFromPoint(list, x, y) {
  if (!list) return null;
  const el = (typeof document !== 'undefined' && document.elementFromPoint) ? document.elementFromPoint(x, y) : null;
  const row = el && el.closest ? el.closest('.kt-row') : null;
  return row && list.contains(row) ? row : null;
}
export function cleanupDrag(list) {
  kState.dragId = null; kState.dragZone = null; kState.dragBlocked = false; kState.dropTarget = null;
  if (list) {
    clearDropMarks(list);
    list.querySelectorAll('.dragging').forEach((el) => el.classList.remove('dragging'));
  }
}

export function duplicateItem(id) {
  const run = ensureKitchenRun();
  if (!run) return;
  const idx = run.items.findIndex((i) => i.id === id);
  if (idx < 0) return;
  pushHistory();
  const copy = Object.assign({}, run.items[idx], { id: store.newId('k') });
  run.items.splice(idx + 1, 0, copy);
  kState.selectedId = copy.id;
  renderAll();
}

export function deleteItem(id) {
  const run = ensureKitchenRun();
  if (!run) return;
  if (!run.items.some((i) => i.id === id)) return;
  pushHistory();
  run.items = run.items.filter((i) => i.id !== id);
  if (kState.selectedId === id) { kState.selectedId = null; kState.sheetOpen = false; kState.sheetCollapsed = false; kState.sheetAnim = false; }
  kState.addNotice = null;
  renderAll();
}

export const loadExample = shell.createLoadExample({
  ensure: ensureKitchenRun,
  apply: (run) => {
    const keys = ['base-door', 'drawers', 'sink', 'oven', 'cargo', 'wall-door', 'hood'];
    resetKitchenHistory();
    run.items = keys.map((k) => makeItem(k));
    // S719: dawne odsunięcie górnych 600 mm jako moduł „puste miejsce górne” na początku rzędu górnego.
    const emptyTop = makeItem('empty-top');
    emptyTop.width = 600;
    const firstWall = run.items.findIndex((it) => { const t = TYPE_MAP[it.type]; return t && t.zone === 'wall'; });
    run.items.splice(firstWall >= 0 ? firstWall : run.items.length, 0, emptyTop);
    run.wall = 'back';
    run.wallLength = wallInnerLen('back');
    run.offset = 0;
    run.upperOffset = 0;
    run.slope.enabled = false;
    run.slope.start = 0;
    run.slope.len = 0;
    run.slope.low = Math.max(1200, Number(run.ceilingHeight) - 900);
    run.slope.high = Number(run.ceilingHeight) || 2500;
    kState.selectedId = run.items[0].id;
    kState.mobileTab = isNarrowKitchenView() ? 'draw' : kState.mobileTab;
    kState.sheetOpen = false;
    kState.sheetCollapsed = false;
    kState.sheetAnim = false;
    kState.addNotice = null;
  },
  render: () => renderAll()
});

export function clearRun() {
  const run = ensureKitchenRun();
  if (!run) return;
  if (run.items.length) pushHistory();
  run.items = [];
  kState.selectedId = null;
  kState.sheetOpen = false;
  kState.sheetCollapsed = false;
  kState.sheetAnim = false;
  kState.addNotice = null;
  renderAll();
}

export function insertFromUI() {
  if (kState.inserting) return;
  kState.inserting = true;
  // S130: natychmiastowy wskaźnik zajętości + oddanie klatki, żeby spinner zdążył się namalować
  // przed budową sceny (kuchnia z otworami CSG potrafi zablokować główny wątek na kilkaset ms).
  showBusy(T('busy.kitchen.add'), { delay: 0 });
  const raf = (typeof requestAnimationFrame === 'function') ? requestAnimationFrame : (f) => setTimeout(f, 0);
  raf(() => setTimeout(() => {
    try {
      insertKitchenIntoProject();
    } catch (e) {
      console.error('kitchen insert', e);
    } finally {
      closeKitchen();
      // spinner zostaje do pierwszej klatki z kuchnią (kompilacja shaderów/materiałów),
      // dopiero potem chowamy overlay
      raf(() => setTimeout(() => { hideBusy(); kState.inserting = false; }, 0));
    }
  }, 0));
}

