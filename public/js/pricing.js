// Źródło cen — jeden obiekt ze wszystkimi cenami i stawkami.
export const PRICES = {
  laborRate: 90,       // zł/h
  laborPerPanel: 0.15, // h na element
  marginPct: 25,       // marża na ofercie (%)
  vatPct: 23,          // VAT (%)
  hardware: { confirmat: 0.3, eccentric: 0.8, suspension: 6.0, cargo: 180 },
  // Orientacyjne ceny materiałów i akcesoriów do listy zakupów (DIY), netto w zł.
  shop: {
    edgeTapePerM: 2.4,   // okleina PVC 0.8 mm, zł/mb
    glue: 24,            // klej do obrzeży 250 ml, zł/szt.
    dowel: 0.18,         // kołek drewniany 8×30 mm, zł/szt.
    leg: 12,             // nóżka meblowa regulowana, zł/szt.
    backPerM2: 42,       // plecy HDF/MDF 3 mm (gdy brak ceny materiału), zł/m²
    tapeRoll: 14         // taśma montażowa dwustronna, rolka
  },
  hinges: [
    { id: 'blum-clip', name: 'Blum Clip top 110°', price: 4.5 },
    { id: 'hafele-110', name: 'Häfele 110°', price: 3.2 },
    { id: 'generic', name: 'Standardowy', price: 2.0 }
  ]
};

export function hingeModel(id) {
  return PRICES.hinges.find((h) => h.id === id) || PRICES.hinges[0];
}
