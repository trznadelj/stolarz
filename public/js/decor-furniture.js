// S599: ruchome dekoracje (stół, krzesła, sofy, fotele) — elementy dekoracyjne, nie meble do produkcji.
// Nie wchodzą do BOM, rozkroju, wyciągu płyt, listy okuć, instrukcji składania ani paczki produkcyjnej.
export const DECOR_FURNITURE_APPLIANCES = ['table', 'chair', 'sofa', 'sofa2', 'sofa3', 'armchair'];
export function isDecorFurniture(el) {
  if (!el) return false;
  if (el.decorFurniture === true) return true;
  if (el.type === 'model' || el.type === 'decor' || el.type === 'decoration') return true;
  return el.type === 'appliance' && DECOR_FURNITURE_APPLIANCES.indexOf(el.appliance) >= 0;
}
