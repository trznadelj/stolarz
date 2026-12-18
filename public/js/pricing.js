// Źródło cen — jeden obiekt ze wszystkimi cenami i stawkami.
export const PRICES = {
  laborRate: 90,       // zł/h
  laborPerPanel: 0.15, // h na element
  marginPct: 25,       // marża na ofercie (%)
  vatPct: 23,          // VAT (%)
  hardware: { confirmat: 0.3, eccentric: 0.8, suspension: 6.0, cargo: 180 },
  hinges: [
    { id: 'blum-clip', name: 'Blum Clip top 110°', price: 4.5 },
    { id: 'hafele-110', name: 'Häfele 110°', price: 3.2 },
    { id: 'generic', name: 'Standardowy', price: 2.0 }
  ]
};

export function hingeModel(id) {
  return PRICES.hinges.find((h) => h.id === id) || PRICES.hinges[0];
}
