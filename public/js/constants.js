// S201: wspólne stałe domenowe (zamrożone). Używaj zamiast powtarzać magiczne stringi.
// Moduł czysty — bez DOM/three.js.

export const ELEMENT_TYPES = Object.freeze({
  PANEL: 'panel',
  DOOR: 'door',
  DRAWER: 'drawer',
  APPLIANCE: 'appliance',
  MODEL: 'model',
  DECOR: 'decor',
  DECORATION: 'decoration'
});

export const CONNECTOR_TYPES = Object.freeze(['confirmat', 'eccentric', 'through']);

export const MATERIAL_KINDS = Object.freeze({
  PLAIN: 'plain',
  WOOD: 'wood',
  GLASS: 'glass',
  MIRROR: 'mirror'
});

export const FLOOR_TYPES = Object.freeze({
  PLANKS: 'planks',
  TILES: 'tiles',
  MICROCEMENT: 'microcement'
});

export const WORK_MODES = Object.freeze({
  PLAN: 'plan',
  CONSTRUCTION: 'construction',
  FURNITURE: 'furniture',
  PRESENTATION: 'presentation'
});

export const WALL_SIDES = Object.freeze(['back', 'front', 'left', 'right']);
