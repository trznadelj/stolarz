// kitchen.js — dedykowany edytor ciągu kuchennego 2D (elewacja "na płasko" z wymiarami)
// oraz generowanie prawdziwych grup mebli do projektu 3D.
// S439: fasada publicznego API — implementacja podzielona na podmoduły w ./kitchen/*.js
// (czyste przeniesienie kodu monolitu, bez zmian zachowania).
export {
  PLINTH_H, TOP_THICK, TOP_CENTER_Y, TOP_BOTTOM, TOP_TOP, WALL_BASE_Y, WALL_T, BASE_MAX_H, TOP_DEPTH,
  CORNER_ARM_DEFAULT, CORNER_ARM_MIN, CORNER_ARM_MAX, CORNER_ARM128_DEFAULT, BLIND_ARM_DEFAULT, BLIND_ARM_MIN,
  KITCHEN_SNAP_MM, ELEV_PAD, ISLAND_DEFAULT_DEPTH, ISLAND_DEPTHS, ISLAND_OVERHANGS, ISLAND_ROTATIONS,
  ISLAND_MIN_AISLE, ISLAND_HOKER_MAX, ISLAND_CORNER_RADIUS_MAX, ISLAND_WALL, PENINSULA_WALL,
  COUNTERTOP_PRESETS, BLAT_EDGE_PROFILES, BLAT_MODES,
  isIslandRun, isPeninsulaRun, isFreeRun, normalizeIslandRotation, normalizeIslandDepth, normalizeIslandOverhang,
  islandTopDepth, normalizeIslandCornerRadius, counterMetrics, resolveBlatMode, resolveBlatJoint,
  blatPresetChangeNeeded, setRunBlatSettings, KITCHEN_TYPES, isSinkUnit
} from './kitchen/kitchen-core.js';
export {
  KITCHEN_HISTORY_LIMIT, createKitchenHistory, resetKitchenHistory, canKitchenUndo, canKitchenRedo,
  kitchenHistorySizes, undoKitchen, redoKitchen, handleKitchenHistoryKeydown
} from './kitchen/kitchen-history.js';
export {
  setKitchenRun, CORNER_SIDES, applyCornerCountertopPlan, buildCountertopPlan, ensureKitchenRuns, ensureKitchenRun,
  getKitchenRun, getKitchenRuns, setActiveKitchenRun, addIslandRun, addPeninsulaRun, addKitchenRun,
  removeRunGroups, removeActiveKitchenRun, applyRunMaterial, buildRunsOverviewSVG
} from './kitchen/kitchen-runs.js';
export {
  CORNER128_KINDS, isCorner128Kind, isCornerKind, AUTO_CORNER_KEY, makeCornerItem, corner128DoorSide
} from './kitchen/kitchen-corner.js';
export {
  tallShelfCount, suggestedHeights, AGD_CONFIG_STORAGE_KEY, AGD_CONFIG_VALUES, loadLastAgdConfig,
  rememberAgdConfig, agdConfigOptions
} from './kitchen/kitchen-items.js';
export {
  computeLayout, runOpenings, openingConflicts, snapKitchenMm, resizeItemWidth, normalizePaletteText,
  paletteHaystack, paletteMatch, filterKitchenTypes, visibleKitchenTypes
} from './kitchen/kitchen-layout.js';
export {
  itemDoors, itemLift, liftCapable, itemFrontStyle, itemFrontProfile, itemFinish, itemGlassFront,
  counterCutoutsFor, buildElevationSVG, exportSVGString, elevationPNGDataURL, downloadElevationSVG,
  downloadElevationPNG
} from './kitchen/kitchen-elevation.js';
export { runGeom, islandClearance, insertKitchenIntoProject } from './kitchen/kitchen-project.js';
export {
  isNarrowKitchenView, KT_ICON, ktIconHTML, addItem, changeableTypes, changeItemType, reorderItem, insertFromUI
} from './kitchen/kitchen-ui.js';
export {
  handleKitchenKeydown, renderAll, openKitchen, closeKitchen, initKitchen
} from './kitchen/kitchen-editor.js';
