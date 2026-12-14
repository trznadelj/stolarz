// Pozycja i barwa słońca na podstawie kierunku geograficznego, daty i godziny.
// Uproszczony model słoneczny (deklinacja + kąt godzinowy), szerokość geogr. ~52° (Warszawa).
export function sunInfo(state) {
  const s = state || {};
  const day = s.day || 172;                 // 1..365
  const hour = s.hour != null ? s.hour : 12; // 0..24
  const north = s.north || 0;                // obrót pokoju względem północy (stopnie)
  const lat = 52 * Math.PI / 180;
  const decl = 23.44 * Math.sin((2 * Math.PI / 365) * (day - 81)) * Math.PI / 180;
  const hourAngle = (hour - 12) * 15 * Math.PI / 180;
  const sinAlt = Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(hourAngle);
  const alt = Math.asin(Math.max(-1, Math.min(1, sinAlt)));
  let az = 0;
  if (Math.abs(Math.cos(alt)) > 1e-4) {
    const cosAz = (Math.sin(decl) - Math.sin(lat) * sinAlt) / (Math.cos(lat) * Math.cos(alt));
    az = Math.acos(Math.max(-1, Math.min(1, cosAz))) * (hour <= 12 ? -1 : 1);
  }
  // kierunek słońca w układzie świata (Y do góry, +Z = północ przed obrotem pokoju)
  const dx = Math.cos(alt) * Math.sin(az);
  const dz = Math.cos(alt) * Math.cos(az);
  const n = north * Math.PI / 180;
  const cos = Math.cos(n), sin = Math.sin(n);
  const dir = { x: dx * cos - dz * sin, y: Math.sin(alt), z: dx * sin + dz * cos };
  const dayFactor = Math.max(0, Math.min(1, Math.sin(alt)));
  return {
    dir,
    altitude: alt,
    dayFactor,
    intensity: dayFactor * 3.2,
    color: alt > 0.35 ? 0xfff2d8 : (alt > 0 ? 0xffc080 : 0x223344)
  };
}
