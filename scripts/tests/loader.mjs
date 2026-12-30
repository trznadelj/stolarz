// Loader ESM dla testów czystych: mapuje 'three' na vendored three,
// a scene.js (importowany przez templates.js) na lekki stub.
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.resolve(HERE, '../../public');
const PUBLIC_URL = pathToFileURL(PUBLIC).href;
const THREE_URL = pathToFileURL(path.join(PUBLIC, 'vendor/three/three.module.js')).href;
const ADDONS_URL = pathToFileURL(path.join(PUBLIC, 'vendor/three/addons')).href + '/';
const SCENE_STUB_URL = pathToFileURL(path.join(HERE, 'stubs/scene-stub.mjs')).href;
const AR_SCENE_STUB_URL = pathToFileURL(path.join(HERE, 'stubs/scene-ar-stub.mjs')).href;

export async function resolve(specifier, context, nextResolve) {
  if (specifier === 'three') return { url: THREE_URL, shortCircuit: true };
  if (specifier === 'three-bvh-csg') return { url: pathToFileURL(path.join(PUBLIC, 'vendor/three-bvh-csg/index.js')).href, shortCircuit: true };
  if (specifier === 'three-mesh-bvh') return { url: pathToFileURL(path.join(PUBLIC, 'vendor/three-mesh-bvh/index.js')).href, shortCircuit: true };
  if (specifier.startsWith('three/addons/')) {
    return { url: ADDONS_URL + specifier.slice('three/addons/'.length), shortCircuit: true };
  }
  const kitchenSub = specifier === '../scene.js' && context.parentURL && /\/public\/js\/kitchen\/[^/]+$/.test(context.parentURL);
  if ((specifier === './scene.js' || kitchenSub) && context.parentURL && (kitchenSub || context.parentURL.endsWith('/public/js/templates.js') || context.parentURL.endsWith('/public/js/drc.js') || context.parentURL.endsWith('/public/js/kitchen.js') || context.parentURL.endsWith('/public/js/auto-contact.js'))) {
    return { url: SCENE_STUB_URL, shortCircuit: true };
  }
  if (specifier === './scene.js' && context.parentURL && context.parentURL.endsWith('/public/js/ar.js')) {
    return { url: AR_SCENE_STUB_URL, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}

export async function load(url, context, nextLoad) {
  // pliki .js w public/ traktujemy zawsze jako ESM (root package.json ma type=commonjs)
  if (url.startsWith(PUBLIC_URL) && /\.m?js$/.test(new URL(url).pathname)) {
    const source = await readFile(fileURLToPath(url), 'utf8');
    return { format: 'module', source, shortCircuit: true };
  }
  return nextLoad(url, context);
}
