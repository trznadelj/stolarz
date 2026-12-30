// S447: zmiana typu/układu szafki w trybie Mebel — konwersja zestawu na inny wariant szablonu
// z zachowaniem wymiarów, położenia, obrotu, materiałów i uchwytów (jak changeItemType w 2D kuchni).
import * as store from './store.js';
import { getTemplate, generateFor, rotateElements } from './templates.js';

export const CABINET_TYPE_KINDS = Object.freeze(['szafka', 'komoda', 'komoda-d', 'komoda-mix', 'regal', 'rtv', 'nocna', 'slupek', 'szafa']);

// Rodzaje, na które można przełączyć dany zestaw (puste, gdy szafka nie podlega zmianie typu).
export function cabinetTypeOptions(groupId) {
  const grp = store.getGroup(groupId);
  if (!grp || !grp.assembly || grp.kitchenRun) return [];
  const kind = grp.assembly.kind;
  return CABINET_TYPE_KINDS.indexOf(kind) >= 0 ? CABINET_TYPE_KINDS.slice() : [];
}

export function canChangeCabinetType(groupId) { return cabinetTypeOptions(groupId).length > 0; }

export function changeAssemblyKind(groupId, newKind) {
  const grp = store.getGroup(groupId);
  if (!grp || !grp.assembly || grp.kitchenRun) return false;
  const oldKind = grp.assembly.kind;
  if (CABINET_TYPE_KINDS.indexOf(oldKind) < 0 || CABINET_TYPE_KINDS.indexOf(newKind) < 0) return false;
  if (oldKind === newKind) return false;
  const tpl = getTemplate(newKind);
  if (!tpl) return false;
  const oldParams = grp.assembly.params || {};
  const oldDefaults = (getTemplate(oldKind) && getTemplate(oldKind).defaults) || {};
  const oldEls = store.state.elements.filter((e) => e.groupId === groupId);
  store.pushUndo();
  const params = Object.assign({}, tpl.defaults);
  // Zachowaj wymiary, materiały, styl frontów, uchwyty i ustawienia konstrukcyjne.
  const keepKeys = [
    'width', 'height', 'depth', 'thickness', 'materialId', 'doorMaterialId', 'handleModel',
    'frontStyle', 'frontProfile', 'finish', 'hingeModel', 'doorOpenDir', 'doorMount', 'drawerMount',
    'connectionTop', 'connectionBottom', 'backType', 'backMount', 'topOverlap', 'drawerThickness', 'legs', 'legsOn'
  ];
  const alwaysKeep = ['width', 'height', 'depth', 'thickness']; // wymiary zawsze zachowujemy
  keepKeys.forEach((k) => {
    if (oldParams[k] === undefined) return;
    // S458/S464: nie przenoś wartości będącej tylko domyślną starego szablonu (np. drawerMount 'inset' z nocnej
    // albo connectionTop 'confirmat' z komody — szafka ma domyślnie 'eccentric'). Wybór użytkownika (inny niż
    // default starego szablonu) nadal przechodzi; nowy szablon używa wtedy swojej domyślnej wartości.
    if (alwaysKeep.indexOf(k) < 0 && oldDefaults[k] !== undefined && oldParams[k] === oldDefaults[k]) return;
    params[k] = oldParams[k];
  });
  if (!params.materialId) {
    const matEl = oldEls.find((e) => (e.type === 'panel' || e.type === 'door') && e.materialId);
    if (matEl) params.materialId = matEl.materialId;
  }
  const fronts = oldEls.filter((e) => e.type === 'door' || e.type === 'drawer');
  const handleFromEl = (oldEls.find((e) => e.handleModel && (e.type === 'door' || e.type === 'drawer')) || {}).handleModel;
  const hm = oldParams.handleModel || handleFromEl;
  if (hm) params.handleModel = hm;
  const handlesOff = fronts.length > 0 && fronts.every((e) => e.handle === false);
  const origin = grp.assembly.origin || { x: 0, y: 0, z: 0 };
  const rot = grp.assembly.rotation || 0;
  const doorStates = oldEls.filter((e) => e.type === 'door').map((d) => d.open || 0);
  const drawerStates = oldEls.filter((e) => e.type === 'drawer').map((d) => d.open || 0);
  store.state.elements = store.state.elements.filter((e) => e.groupId !== groupId);
  const els = generateFor(newKind, params);
  if (rot) rotateElements(els, rot);
  let di = 0;
  let ddi = 0;
  els.forEach((e) => {
    e.groupId = groupId;
    e.transform.x += origin.x;
    e.transform.y += origin.y;
    e.transform.z += origin.z;
    if (e.type === 'door' || e.type === 'drawer') {
      if (hm && e.handle !== false) e.handleModel = e.handleModel || hm;
      if (handlesOff) e.handle = false;
    }
    if (e.type === 'door' && di < doorStates.length) { const st = doorStates[di++]; e.open = st; e._open = st; }
    if (e.type === 'drawer' && ddi < drawerStates.length) { const st = drawerStates[ddi++]; e.open = st; e._open = st; }
  });
  store.state.elements = store.state.elements.concat(els);
  grp.memberIds = els.map((e) => e.id);
  grp.name = tpl.label();
  grp.assembly.kind = newKind;
  grp.assembly.params = params;
  store.setSelectedId(els[0] ? els[0].id : null);
  store.setMultiSelect([]);
  store.hooks.afterStateChange();
  return true;
}
