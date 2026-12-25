# Model danych projektu

Opis na podstawie kodu: `public/js/store.js`, `public/js/project-schema.js`, `public/js/rooms-data.js`, `public/js/templates*.js`, `public/js/measurement.js`. Jednostki: **mm**, kąty w `transform.*` w **radianach** (stopnie tylko w UI; `group.assembly.rotation` i `planBg.rot` w stopniach).

Schemat projektu ma wersję `PROJECT_SCHEMA_VERSION` (obecnie **2**, `public/js/project-schema.js`, pole `version`, `schema: "stolarz-project"`). Zapis: `store.serializeProject()` → `project-schema.serializeProject`; odczyt: `store.applyProjectData(data)` → `project-schema.normalizeProject`.

## Projekt (korzeń)

```json
{
  "schema": "stolarz-project",
  "version": 2,
  "name": "Kuchnia",
  "units": "mm",
  "materials": [
    { "id": "m-white18", "name": "Biała", "thickness": 18, "kind": "plain",
      "color": "#f2f1ec", "price": 36, "category": "uni" }
  ],
  "elements": [ /* patrz niżej */ ],
  "hardware": [ /* pozycje okuć: { id, type, ... } */ ],
  "groups": [
    { "id": "g123", "name": "Szafka",
      "memberIds": ["e1", "e2", "e3"],
      "assembly": { "kind": "szafka", "params": { "width": 600, "height": 720 },
                    "origin": { "x": 0, "y": 0, "z": 0 }, "rotation": 0 } }
  ],
  "room": { "width": 3000, "height": 2500, "depth": 4000 },
  "showRoom": true,
  "wallColor": "#e9e3d6",
  "floorColor": "#b07a45",
  "floorType": "planks",
  "floorPreset": "",
  "wallBand": { "enabled": false, "height": 1200, "color": "#a8c8d8" },
  "baseboard": { "enabled": true, "height": 80, "color": "#e8e2d6" },
  "ceilingLight": { "enabled": false, "variant": "perimeter", "color": "warm", "brightness": 75 },
  "slope": 0,
  "slopeAngle": 40,
  "sun": { "enabled": true, "north": 0, "hour": 12, "day": 172 },
  "lampBrightness": 1,
  "openings": [ /* patrz niżej */ ],
  "planWalls": [ { "x1": -1500, "z1": -2000, "x2": 1500, "z2": -2000, "t": 120, "h": 2500 } ],
  "planStairs": [],
  "planLabels": [ { "x": 0, "z": 0, "name": "Salon" } ],
  "planBg": null,
  "layers": {
    "panels": { "visible": true, "selectable": true },
    "doors":  { "visible": true, "selectable": true },
    "joints": { "visible": false, "selectable": true },
    "decor":  { "visible": true, "selectable": true }
  },
  "measurement": { /* karta pomiaru, measurement.js */ },
  "versioning": { "version": 1, "status": "draft", "author": "", "createdAt": "", "updatedAt": "",
                  "approvedAt": null, "approvedBy": null, "hash": "", "history": [] },
  "cabinetConfig": { /* ostatni stan kreatora korpusu, opcjonalne */ },
  "kitchenRun": { /* dane biegu kuchennego, opcjonalne */ },
  "wardrobeRun": { /* dane szafy, opcjonalne */ }
}
```

`project-schema.js` przy odczycie: odrzuca nieznane pola najwyższego poziomu (allowlista `KNOWN_FIELDS`), usuwa niebezpieczne klucze (`__proto__`, `constructor`, `prototype`) w całym drzewie, uzupełnia brakujące pola domyślne, migruje elementy (brak `transform` → domyślny/czerpany z pól `x/y/z/rx/ry/rz`; `type: "decoration"` → `"decor"`).

## Element (`elements[]`)

Wspólne pola:

| Pole | Typ | Opis |
|---|---|---|
| `id` | string | unikalny identyfikator (`store.newId()`) |
| `type` | string | `panel`, `door`, `drawer`, `board`, `shelf`, `rail`, `leg`, `bar`, `appliance`, `model`, `decor`, łącznik (`confirmat`, `eccentric`, `through`), ... |
| `name` | string | nazwa widoczna w UI/BOM (z i18n) |
| `transform` | object | `{ x, y, z, rx, ry, rz }` — mm i **radiany** (Euler XYZ, obrót wokół Y = `ry`) |
| `width`, `height`, `depth`, `thickness` | number (mm) | wymiary; płyty mają `thickness`, szuflady dodatkowo `frontThickness`, `boardThickness`, `bottomThickness` |
| `materialId` | string | id z `project.materials` (np. `m-white18`) |
| `grain` | 0 \| 90 | kierunek usłojenia (0 poziomo, 90 pionowo) |
| `edgeBanding` | object | `{ top, bottom, left, right }` — bool, oklejanie krawędzi (płyty/drzwi) |
| `groupId` | string (opcjonalnie) | przynależność do `groups[]` (mebel jako zestaw) |
| `frontGrain` | 0 \| 90 | (szuflady) usłojenie frontu |

Pola specyficzne (zależne od `type`):

- **panel**: `width, height, thickness, materialId, grain, edgeBanding`;
- **door**: jak panel + `hingeCount, hingeSide ("left"|"right"), hingeModel, hingeType, handle, handleModel`;
- **drawer**: `width, height, depth, frontThickness, boardThickness, bottomThickness, runner, connector, handle, handleModel`;
- **appliance** (sprzęt proceduralny/AGD): `appliance` (np. `"faucet"`, `"hoodbuilt"`, `"hanger-rail"`, `"waste-bin"`), `width, height, depth`, opcjonalnie `sinkType`, `sinkColor`, `faucetType`, `faucetMount`, `faucetColor`, `grilleType`, `art`, `color`, `frame`, `lightKit`;
- **model** (dekoracja GLB): `model` (nazwa pliku w `public/models/`, np. `"kot.glb"`), `width, height, depth`, `flat` (dywan/płaskie), `hanging` (wisi pod sufitem), `rot: { rx, ry, rz }` (radiany), `lightOn`, `light`, `lightKind`, `lightSensor`, `lightPsu`, `lightDimmer`, `catWalk`, `open`/`curtainOpen`, `art`/`frame`/`matte`/`image`/`imageAspect`, `sinkType`/`sinkColor`/`sinkDrainSide`, `faucet*`;
- **decor**: alias dekoracji (starsze projekty; `layerOfElement` traktuje `decor`/`decoration`/`model`/`appliance` jako warstwę `decor`);
- **łączniki** (`confirmat`, `eccentric`, `through`): tylko `id, type, name, transform`, opcjonalnie `variant`;
- elementy mobilne okucia: `lightKit: { light, lightKind, lightSensor, lightPsu, lightDimmer }` (oświetlenie meblowe), `kitchenRun` (powiązanie z biegiem kuchennym).

Przykłady:

```json
{ "id": "e-panel1", "type": "panel", "name": "Płyta", "width": 600, "height": 400, "thickness": 18,
  "materialId": "m-white18", "grain": 0,
  "edgeBanding": { "top": true, "bottom": true, "left": false, "right": false },
  "transform": { "x": 0, "y": 300, "z": 0, "rx": 0, "ry": 0, "rz": 0 }, "groupId": "g1" }

{ "id": "e-door1", "type": "door", "name": "Drzwi", "width": 500, "height": 700, "thickness": 18,
  "materialId": "m-white18", "grain": 0, "hingeCount": 2, "hingeSide": "left",
  "hingeModel": "blum-clip", "hingeType": "cup", "handle": true, "handleModel": "bar-128-black",
  "edgeBanding": { "top": false, "bottom": false, "left": false, "right": true },
  "transform": { "x": 0, "y": 350, "z": 150, "rx": 0, "ry": 0, "rz": 0 } }

{ "id": "e-drawer1", "type": "drawer", "name": "Szuflada", "width": 500, "height": 150, "depth": 400,
  "frontThickness": 18, "boardThickness": 18, "bottomThickness": 16, "runner": "lm-rolkowa",
  "connector": "confirmat", "handle": true, "handleModel": "bar-128-black",
  "materialId": "m-white18", "grain": 0, "frontGrain": 0,
  "transform": { "x": 0, "y": 600, "z": 0, "rx": 0, "ry": 0, "rz": 0 } }

{ "id": "e-model1", "type": "model", "model": "kot.glb", "name": "Kot",
  "materialId": "m-white18", "width": 200, "height": 200, "depth": 200, "grain": 0,
  "flat": false, "hanging": false, "rot": null, "catWalk": true,
  "transform": { "x": -150, "y": 0, "z": -650, "rx": 0, "ry": 1.5707963267948966, "rz": 0 } }

{ "id": "e-appl1", "type": "appliance", "appliance": "faucet", "name": "Bateria",
  "materialId": "m-white18", "width": 60, "height": 300, "depth": 180, "grain": 0,
  "faucetType": "high-arc", "faucetMount": "deck",
  "transform": { "x": 0, "y": 900, "z": -800, "rx": 0, "ry": 0, "rz": 0 } }
```

## Pomieszczenie, otwory, ściany rzutu

- `room`: `{ width, height, depth }` w mm (domyślnie 3000 × 2500 × 4000). Dodatkowo globalnie: `slope` (mm skosu), `slopeAngle` (stopnie), `sun` (`{ enabled, north, hour, day }`).
- `wallBand`: `{ enabled, height, color, bottom?, walls?: ["back"], spans?: { back: [x1, x2] } }` — pas płytek/kafelków (kuchnia: `bottom: 859`, `height: 1450`).
- `baseboard`: `{ enabled, height, color }`.
- `ceilingLight`: `{ enabled, variant: "perimeter"|"line", color: "warm"|"white", brightness: 0..100 }`.
- `floorType`: `"planks" | "tiles" | "microcement"`; `floorPreset`: id presetu z `floor-library.js`, `"custom"` lub `""`.
- `openings[]` (okna/drzwi w ścianach pokoju):

```json
{ "id": "o1", "type": "window", "wall": "back", "pos": 0.5, "open": 0,
  "w": 1200, "h": 1300, "sill": 900, "winType": "double" }
```

`type`: `"window" | "door"`; `wall`: `back|front|left|right`; `pos`: 0..1 (pozycja wzdłuż ściany), `open`: 0..1 (uchylenie), `w/h/sill` w mm; opcjonalnie `winType`, `doorType`, `hingeSide`, `dir` itd.

- `planWalls[]`: `{ x1, z1, x2, z2, t?, h?, lintel?, ... }` — ściany działowe (mm); `lintel` = nadproże.
- `planStairs[]`: `{ x1, z1, x2, z2 }`; `planLabels[]`: `{ x, z, name }`.
- `planBg`: `{ image (data URL/URL), w, h, scale (mm/px), cx, cz, rot (stopnie), opacity, visible, name }` lub `null`.

## Dekoracje w danych przykładowych (`rooms-data.js`)

`ROOM_FURNISH[name]` — lista pozycji: meble jako `{ kind, x, z, y?, ry, material?, overrides? }` (generowane przez `templates.generateFor`), dekoracje jako:

| Pole | Typ | Opis |
|---|---|---|
| `dec` | string | id z `decorations.DECORATIONS` (np. `telewizor`, `dywan`, `sofa-3`, `kot`, `obraz`, `lampka-salonowa`, `gniazdko`) |
| `x`, `z` | mm | pozycja na podłodze |
| `y` | mm | wysokość (np. nad blatem, obraz na ścianie) |
| `ry` | stopnie | obrót wokół Y (przeliczany na radiany przy tworzeniu elementu) |
| `w`, `h`, `d` | mm | nadpisanie rozmiaru |
| `catWalk` | bool | kot chodzi po meblach (animacja `cat-walk.js`) |
| `sinkType`, `sinkColor`, `sinkDrainSide` | string | zlew — typ/kolor/odpływ |
| `faucetType`, `faucetColor`, `faucetMount` | string | bateria |
| `art`, `frame`, `matte`, `color`, `image`, `imageAspect` | string/bool | obrazy, kolory, własne zdjęcie |
| `lightOn`, `open`, `curtainOpen` | bool | stan lampy/zasłony/okna |

`SAMPLE_STYLE` / `MIESZKANIE_STYLE`: `{ wall, floor, type, band?, ceilingLight? }`. `ROOM_OPENINGS`: `{ [nazwa]: [{ type, wall, pos, w, h, sill }] }`. `ROOM_KITCHEN_RUN`: dane biegu kuchennego. `PARTER_*` / `MIESZKANIE_*`: ściany, drzwi, schody, otwory, nazwy i umeblowanie większych układów.

## Szablon mebla (`public/js/templates/<id>.js`)

```js
export const kind = 'szafka';          // unikalny id szablonu
export const icon = '🗄️';
export function label() { return tr('tpl.cabinet'); }  // tekst z i18n (para PL/EN)
export const defaults = {              // parametry generatora
  materialId: null, width: 600, height: 720, depth: 300, thickness: 18,
  shelfCount: 1, doors: 1, drawers: 0, connectionTop: 'eccentric', ...
};
```

Szablon rejestruje się importem w `templates.js`; `templates.generateFor(kind, params)` zwraca listę elementów, a `app.js`/kreator pakuje je w grupę `groups[]` z `assembly: { kind, params, origin, rotation }`.

## Wersjonowanie schematu

- `PROJECT_SCHEMA_VERSION` = 2 (S201). `emptyState()` i `serializeProject()` stemplują tę wersję.
- Migracja v1 → v2: uzupełnienie `transform`, `edgeBanding`, `type: "decoration" → "decor"`, domyślne `room`/`sun`/`layers`/`planWalls`.
- Projekty z nowszą wersją niż znana są zachowywane z własnym numerem wersji (zgodność w przód) — nieznane pola najwyższego poziomu i tak są odrzucane przy normalizacji.
- Nowe pole projektu dodawaj do `KNOWN_FIELDS` w `project-schema.js`, do `serializeProject`/`applyProjectData` w `store.js` i opisz w tym pliku.
