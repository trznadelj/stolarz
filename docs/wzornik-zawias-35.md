# Wzornik do zawiasów Ø35 (jig STL)

Model 3D do druku (STL) ułatwiający wiercenie i frezowanie pod zawiasy puszkowe Ø35.

- **Plik:** [public/stl/wzornik-zawias-35.stl](../public/stl/wzornik-zawias-35.stl)
- **Płyta:** 120 × 80 × 8 mm
- **Otwory:**
  - 1× Ø35 — kubek zawiasu (frez Forstnera / wiertło Ø35)
  - 2× Ø8 — kołki ustalające, rozstaw 48 mm
  - 2× Ø5 — śruby mocujące, rozstaw 44 mm
- **Pobranie w aplikacji:** instrukcja składania → krok „Drzwi / fronty” ma link „Pobierz wzornik do zawiasów (STL)”; link jest też w nagłówku instrukcji HTML (paczka produkcyjna) oraz w panelu pomocy.
- **Plik w repo:** `public/stl/wzornik-zawias-35.stl` (binarny STL, ok. 1,6 tys. trójkątów).

## Regeneracja

```bash
node scripts/gen-hinge-jig-stl.mjs
# opcjonalnie własna ścieżka:
node scripts/gen-hinge-jig-stl.mjs public/stl/wzornik-zawias-35.stl
```

Generator: `scripts/gen-hinge-jig-stl.mjs` (parametry w `JIG_SPEC`, korzysta z vendored Three.js `public/vendor/three/three.module.js`).

## Uwagi druku

- Drukuj płasko (płyta na stole), wypełnienie 30–40%, 4 obrysy.
- Otwory Ø8 i Ø5 można rozwiercić po wydruku wiertłem, jeśli drukarka je zawęzi.
- Sprawdź wymiary suwmiarką przed pierwszym użyciem — wzornik ma być prowadnicą, nie płyta konstrukcyjną.
