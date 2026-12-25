# public/js

Moduły ES frontendu (`import`/`export`). Plik `package.json` w tym katalogu zawiera tylko `{"type":"module"}` — dzięki temu Node (testy w `scripts/tests/`, skrypty) importuje te pliki jako ESM, mimo że główny `package.json` repo ma `"type": "commonjs"`. **Nie usuwaj tego pliku.**

Nowy moduł: `public/js/<nazwa>.js`, czysty (bez DOM/three.js, jeśli ma być testowany w `npm test`), importowany z `app.js` lub innego modułu. Opis architektury: [../../docs/ARCHITECTURE.md](../../docs/ARCHITECTURE.md).
