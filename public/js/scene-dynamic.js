// S647: dynamiczne obiekty sceny + bramka renderu (bez przerabiania statyki w klatkach animacji).
// Lista dynamiczna jest czasowa: drzwi/szuflady sa statyczne dopoki nie trwa ich animacja (open/_open),
// kot liczy sie gdy chodzi/pokazuje sie w Prezentacji, oslony okien gdy sie podnosza/rozsuwaja, TV (ticker) gdy aktywny.
export const DYNAMIC_APPLIANCES = ['roller', 'blinds', 'curtains', 'cargo-basket', 'waste-bin', 'carousel', 'lemans', 'lemans2', 'magic-corner', 'magic-front', 'magic2-rear', 'magic2-front', 'wow-cat'];
export function isDynamicElement(el) {
  if (!el || !el.type) return false;
  if (el.type === 'door' || el.type === 'drawer') return true;
  if (el.liftPart || el.liftStrut || el.tvNews) return true;
  if (el.catWalk) return true;
  const a = el.appliance || '';
  if (DYNAMIC_APPLIANCES.indexOf(a) >= 0) return true;
  if (el.type === 'model' && /(^|-)cat($|-)|kot/i.test(el.model || '')) return true;
  return false;
}
// Czy obiekt jest AKTYWNY w tej chwili (rusza sie / animuje) — statyczne drzwi zamkniete nie sa aktywne.
export function isActiveDynamic(el, presenting) {
  if (!isDynamicElement(el)) return false;
  if (el.type === 'door' || el.type === 'drawer') return Math.abs(Number(el.open) || 0) > 0.001 || Math.abs(Number(el._open) || 0) > 0.001;
  if (el.appliance === 'roller' || el.appliance === 'blinds') return Math.abs(Number(el.open) || 0) > 0.001 || Math.abs(Number(el._open) || 0) > 0.001;
  if (el.appliance === 'curtains') return !!el.curtainOpen || Math.abs(Number(el._curtain) || 0) > 0.001;
  if (el.liftPart || el.liftStrut) return !!el.open || Math.abs(Number(el._liftOpen) || 0) > 0.002;
  if (el.tvNews) return true;
  if (el.appliance === 'wow-cat' || el.catWalk || (el.type === 'model' && /(^|-)cat($|-)|kot/i.test(el.model || ''))) return !!(presenting && el.catWalk) || !!el._catActive;
  if (['cargo-basket', 'waste-bin', 'carousel', 'lemans', 'lemans2', 'magic-corner', 'magic-front', 'magic2-rear', 'magic2-front'].indexOf(el.appliance) >= 0) return Math.abs(Number(el._open) || 0) > 0.001 || !!el.open;
  return false;
}
export function createSceneDynamics() {
  let ids = new Set(); let dirty = true; let rev = 0; let lastCam = ''; let lastSize = ''; let lastDynSig = ''; let updateCount = 0;
  function cameraSig(camera) {
    try { if (!camera) return ''; camera.updateMatrixWorld(); return camera.matrixWorld.elements.map((v) => Number(v).toFixed(3)).join(','); } catch (e) { return ''; }
  }
  function sizeSig(renderer) {
    try { const c = renderer && renderer.domElement; return c ? (c.width + 'x' + c.height + ':' + (renderer.getPixelRatio ? renderer.getPixelRatio() : 1)) : ''; } catch (e) { return ''; }
  }
  return {
    rebuild(elements) { ids = new Set(); (elements || []).forEach((el) => { if (isDynamicElement(el)) ids.add(el.id); }); dirty = true; rev++; return ids.size; },
    isDynamic(el) { return !!(el && (ids.has(el.id) || isDynamicElement(el))); }, // fallback: obiekty spoza rebuild (testy/nowe elementy) klasyfikowane na zywo
    list() { return Array.from(ids); },
    active(elements, presenting) { const out = []; (elements || []).forEach((el) => { if (isActiveDynamic(el, presenting)) out.push(el.id); }); return out; },
    markDirty() { dirty = true; rev++; },
    touch() { updateCount++; },
    get updateCount() { return updateCount; },
    get revision() { return rev; }, // S651: licznik zmian sceny (bramka podkładu rzutu)
    shouldRender(camera, renderer, opts) {
      const o = opts || {};
      const cam = cameraSig(camera), sz = sizeSig(renderer);
      const activeList = o.elements ? this.active(o.elements, !!o.presenting) : (o.active || []);
      const dynSig = activeList.slice().sort().join(',');
      const changed = dirty || !!o.moving || !!o.force || cam !== lastCam || sz !== lastSize || dynSig !== lastDynSig;
      if (changed) { dirty = false; lastCam = cam; lastSize = sz; lastDynSig = dynSig; }
      return changed;
    },
    reset() { dirty = true; rev++; lastCam = ''; lastSize = ''; lastDynSig = ''; },
    info() { return { dynamicCount: ids.size, dirty, lastCam, lastSize: lastSize, lastDynSig }; }
  };
}
