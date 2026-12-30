# Lokalne tekstury PBR (S730)

Zestawy 1K (1024×1024) WebP — prawdziwe skany **CC0**, używane przez `public/js/pbr-sets.js` (leniwe ładowanie w `materialFor`; fallback: Kronospan / proceduralny PBR, gdy plików brak lub offline).

| Zestaw (folder) | Źródło | Licencja | Mapy |
|---|---|---|---|
| `oak-veneer-01` | Poly Haven — [oak_veneer_01](https://polyhaven.com/a/oak_veneer_01) | CC0 (polyhaven.com/license) | albedo, normal (GL), roughness |
| `oak-veneer-02` | Poly Haven — [oak_veneer_02](https://polyhaven.com/a/oak_veneer_02) | CC0 | albedo, normal (GL), roughness |
| `black-walnut` | Poly Haven — [black_walnut_veneer_02](https://polyhaven.com/a/black_walnut_veneer_02) | CC0 | albedo, normal (GL), roughness |
| `terrazzo` | Poly Haven — [terrazzo_tiles](https://polyhaven.com/a/terrazzo_tiles) | CC0 | albedo, normal (GL), roughness |
| `travertine` | ambientCG — [Travertine009](https://ambientcg.com/a/Travertine009) | CC0 (docs.ambientcg.com/license) | albedo, normal (GL), roughness |
| `brass` | ambientCG — [Metal048A](https://ambientcg.com/a/Metal048A) | CC0 | albedo, normal (GL), roughness, metalness |

**Konwersja:** źródła 1K JPG (Poly Haven `jpg/1k`, ambientCG `1K-JPG.zip`) → 1024 px WebP, jakość 0,84 (canvas → `toDataURL('image/webp')`). Suma: 19 plików, ~1,56 MB.

**Mapowanie materiałów (Stolarz → zestaw):** `m-sonoma18` → oak-veneer-01, `m-oak-natural18` → oak-veneer-02, `m-walnut18`/`m-wenge18` (tint) → black-walnut, `m-travertine18`/`m-travertine-honed18`/`m-travertine-slab10` → travertine, `m-terrazzo18`/`m-terrazzo-light18` (tint) → terrazzo, `m-brass18` → brass.

**Color space:** albedo = sRGB (`THREE.SRGBColorSpace`), normal/roughness/metalness = linear (`THREE.NoColorSpace`). Wrap: `RepeatWrapping`; repeat = wymiar elementu / `repeatMm` (konfiguracja w `pbr-sets.js`).

**Tryby (S732, po ocenie Krytyka S731):**
- **domyślnie** — lokalne PBR **tylko dla trawertynu** (`m-travertine18`, `m-travertine-honed18`, `m-travertine-slab10`); pozostałe materiały (dąb, orzech/wenge, lastryko, mosiądz) wracają do starego łańcucha (Kronospan / mikrostruktura / procedura) — pliki zostają w repo;
- `?pbrtex=1` w URL albo `localStorage.setItem('stolarz_pbrtex','1')` — PBR dla **wszystkich** skonfigurowanych materiałów (testy/porównania);
- `?pbrtex=0` / `localStorage.setItem('stolarz_pbrtex','0')` — wyłącza lokalne PBR całkowicie (stary pipeline).
