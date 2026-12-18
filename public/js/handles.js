// Katalog uchwytów meblowych (odpowiedniki dostępne w Leroy Merlin): gałki, uchwyty łukowe, profile krawędziowe.
// type: 'none' | 'knob' | 'bar' | 'profile'; finish: kolor (hex) do renderu 3D; len: rozstaw/ długość [mm]; price: zł/szt.
export const HANDLES = [
  { id: 'none', name: 'Brak uchwytu', type: 'none', finish: 0x000000, price: 0 },
  { id: 'knob-black', name: 'Gałka okrągła czarna 30 mm', type: 'knob', finish: 0x1c1d20, size: 30, price: 9.9 },
  { id: 'knob-steel', name: 'Gałka okrągła inox 30 mm', type: 'knob', finish: 0xb9bec4, size: 30, price: 11.9 },
  { id: 'knob-wood', name: 'Gałka drewniana 35 mm', type: 'knob', finish: 0xc9a06a, size: 35, price: 12.9 },
  { id: 'bar-128-black', name: 'Uchwyt łukowy czarny 128 mm', type: 'bar', finish: 0x1c1d20, len: 128, price: 14.9 },
  { id: 'bar-160-steel', name: 'Uchwyt łukowy inox 160 mm', type: 'bar', finish: 0xb9bec4, len: 160, price: 18.9 },
  { id: 'bar-192-black', name: 'Uchwyt łukowy czarny 192 mm', type: 'bar', finish: 0x1c1d20, len: 192, price: 21.9 },
  { id: 'bar-128-oak', name: 'Uchwyt łukowy dąb 128 mm', type: 'bar', finish: 0xc9a06a, len: 128, price: 19.9 },
  { id: 'profile-alu', name: 'Uchwyt profilowy aluminiowy (krawędziowy)', type: 'profile', finish: 0xc7ccd2, price: 24.9 },
  { id: 'profile-black', name: 'Uchwyt profilowy czarny (krawędziowy)', type: 'profile', finish: 0x23262b, price: 26.9 }
];

export const DEFAULT_HANDLE = 'bar-128-black';

export function handleById(id) {
  return HANDLES.find((h) => h.id === id) || HANDLES.find((h) => h.id === DEFAULT_HANDLE) || HANDLES[1];
}

export function handleSpecFor(el) {
  if (el && el.handle === false) return handleById('none');
  return handleById(el && el.handleModel);
}
