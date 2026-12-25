# public/vendor — biblioteki trzecie (vendored)

Kod jest kopiowany do repozytorium, żeby aplikacja działała bez CDN i offline.
Nie modyfikuj plików vendored — aktualizuj przez podmianę całości z wydania upstream i dopisz wersję tutaj oraz w `THIRD_PARTY_NOTICES.md`.

| Katalog | Co zawiera | Wersja | Źródło | Licencja |
|---|---|---|---|---|
| `three/` | three.js rdzeń (`three.module.js`) | r160 | https://github.com/mrdoob/three.js (npm `three@0.160.0`) | MIT |
| `three/addons/` | addony three.js: `controls/` (OrbitControls), `environments/` (RoomEnvironment), `exporters/` (GLTFExporter), `libs/draco/gltf/` (dekoder Draco: `draco_decoder.js`, `draco_decoder.wasm`, `draco_wasm_wrapper.js`), `lights/RectAreaLightUniformsLib.js`, `loaders/` (GLTFLoader, DRACOLoader, RGBELoader), `math/`, `postprocessing/` (EffectComposer, RenderPass, ShaderPass, OutputPass, SSAOPass...), `shaders/`, `utils/SkeletonUtils.js` i in. | r160 | j.w. | MIT (Draco: Apache-2.0) |
| `three-mesh-bvh/` | przyspieszanie raycastu (BVH) | 0.7.3 | https://github.com/gkjohnson/three-mesh-bvh | MIT |
| `three-bvh-csg/` | operacje bool (CSG) na siatkach | 0.0.16 | https://github.com/gkjohnson/three-bvh-csg | MIT |
| `three-gpu-pathtracer/` | path tracing na GPU (tryb ray tracing) | 0.0.20 | https://github.com/gkjohnson/three-gpu-pathtracer | MIT |
| `transformers/` | @huggingface/transformers + onnxruntime-web WASM (lokalny LLM w przeglądarce) | 3.8.1 | https://github.com/huggingface/transformers.js | Apache-2.0 |

Szczegóły licencji i znaków towarowych: [../../THIRD_PARTY_NOTICES.md](../../THIRD_PARTY_NOTICES.md).
Mapowanie modułów w testach Node (loader): `scripts/tests/loader.mjs`.
