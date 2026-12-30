// Wspólne funkcje pomocnicze (formatowanie i escape) dla generatorów tekstu
// (DXF, SVG, CNC, rysunki techniczne) — bez zależności od three.js.
//
// Moduły drilling.js, cnc.js, working-drawing.js korzystają z tych samych reguł:
// ASCII-fold polskich znaków, escape XML/HTML/SVG oraz deterministyczne zaokrąglanie
// wymiarów — dzięki temu zapis maszynowy i rysunki są spójne i powtarzalne.

// ASCII-fold polskich znaków (dla nazw plików, etykiet DXF i formatów maszynowych bez Unicode).
export function asciiFold(s) {
  return String(s == null ? '' : s)
    .replace(/ą/g, 'a').replace(/ć/g, 'c').replace(/ę/g, 'e').replace(/ł/g, 'l').replace(/ń/g, 'n').replace(/ó/g, 'o').replace(/ś/g, 's').replace(/ź/g, 'z').replace(/ż/g, 'z')
    .replace(/Ą/g, 'A').replace(/Ć/g, 'C').replace(/Ę/g, 'E').replace(/Ł/g, 'L').replace(/Ń/g, 'N').replace(/Ó/g, 'O').replace(/Ś/g, 'S').replace(/Ź/g, 'Z').replace(/Ż/g, 'Z');
}

// Escape XML/HTML/SVG: & < > " (bezpieczne dla treści tekstowej i wartości atrybutów).
export function escXml(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// Zaokrąglenie do stałej liczby miejsc po przecinku — deterministyczny, maszynowy zapis.
export function fmt(v, decimals) {
  const f = Math.pow(10, decimals);
  return String(Math.round((Number(v) || 0) * f) / f);
}
// 1 miejsce po przecinku (mm z dokładnością do 0.1).
export function fmt1(v) { return fmt(v, 1); }
// 2 miejsca po przecinku (mm z dokładnością do 0.01).
export function fmt2(v) { return fmt(v, 2); }
// 0 miejsc po przecinku (wymiary całkowite w mm).
export function fmt0(v) { return fmt(v, 0); }
// 4 miejsca po przecinku (eksport OBJ — współrzędne i materiały).
export function fmt4(v) { return fmt(v, 4); }
