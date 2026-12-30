// S421: miniatura karty „Parter — dom” — czytelny plan parteru (SVG) zamiast szarej ikony PNG.
// Rysuje ściany (PARTER_WALL_DEFS via parterWallSegments), nadproża w terakocie, schody i nazwy pokoi.
export function parterPlanThumb(labels, stairsDefs, wallSegments) {
  const W = 11450, Dp = 8950;
  const seg = wallSegments().map((w) => '<line x1="' + Math.round(w.x1) + '" y1="' + Math.round(w.z1) + '" x2="' + Math.round(w.x2) + '" y2="' + Math.round(w.z2) + '" stroke="' + (w.lintel ? '#b5643c' : '#5b5348') + '" stroke-width="' + (w.lintel ? 70 : 150) + '" stroke-linecap="square" />').join('');
  const stairs = stairsDefs.map((x) => '<rect x="' + x.x1 + '" y="' + x.z1 + '" width="' + (x.x2 - x.x1) + '" height="' + (x.z2 - x.z1) + '" fill="#d8c7ae" />').join('');
  const names = labels.filter((l, i, a) => l.name !== 'Schody' && a.findIndex((x) => x.name === l.name) === i);
  const texts = names.map((l) => { const big = l.name === 'Salon' || l.name === 'Kuchnia'; return '<text x="' + l.x + '" y="' + l.z + '" font-size="' + (big ? 640 : 470) + '" font-weight="' + (big ? 700 : 500) + '" fill="#6b6257" text-anchor="middle" dominant-baseline="middle">' + l.name + '</text>'; }).join('');
  return '<svg class="room-thumb room-thumb--plan" viewBox="-6500 -4875 13000 9750" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Parter — plan">' + '<rect x="-6500" y="-4875" width="13000" height="9750" fill="#f1ece2" />' + '<rect x="' + (-W / 2) + '" y="' + (-Dp / 2) + '" width="' + W + '" height="' + Dp + '" fill="#e6dccb" />' + stairs + seg + texts + '</svg>';
}
