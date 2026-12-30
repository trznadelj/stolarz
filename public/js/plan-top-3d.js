// S651: renderowanie podkładu rzutu — widok z góry (kamera ortograficzna top) z tej samej sceny 3D.
// Render tylko na żądanie: do mniejszego RT (dłuższy bok 1024 px, przezroczyste tło), odczyt pikseli do
// canvasu 2D i rysowanie w drawPlan pod schematem. Bramka dirty/cache w plan-top-render.js (S647).
import * as THREE from 'three';
import { topOverlayRefs, getSceneRevision } from './scene.js';
import { setTopOverlayRenderer } from './plan-top-render.js';

let rt = null, rtW = 0, rtH = 0;
let outCanvas = null, outCtx = null;

function ensureTarget(w, h) {
  if (rt && rtW === w && rtH === h) return rt;
  if (rt) { try { rt.dispose(); } catch (e) {} rt = null; }
  rt = new THREE.WebGLRenderTarget(w, h, {
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat, type: THREE.UnsignedByteType,
    depthBuffer: true, stencilBuffer: true, generateMipmaps: false
  });
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  rtW = w; rtH = h;
  return rt;
}

function renderTopOverlay(opts) {
  const refs = topOverlayRefs();
  const renderer = refs && refs.renderer, scene = refs && refs.scene;
  if (!renderer || !scene || !opts || !opts.bounds) return null;
  try { const gl = renderer.getContext && renderer.getContext(); if (gl && gl.isContextLost && gl.isContextLost()) return null; } catch (e) {}
  const b = opts.bounds, w = Math.max(64, Number(opts.rtWidth) || 64), h = Math.max(64, Number(opts.rtHeight) || 64);
  if (!(b.w > 0 && b.d > 0)) return null;
  const target = ensureTarget(w, h);
  // Kamera top: +X w prawo, +Z w dół (zgodnie z rzutem 2D: px rośnie z x, pz rośnie z z).
  const cam = new THREE.OrthographicCamera(-b.halfW, b.halfW, b.halfD, -b.halfD, 10, 200000);
  const camY = 60000;
  cam.position.set(b.cx, camY, b.cz);
  cam.up.set(0, 0, -1);
  cam.lookAt(b.cx, 0, b.cz);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
  // Na czas podkładu: ukryj pomocniki (siatka/osie/wymiary/otoczenie) i schowaj sufit (jak widok z góry w 3D).
  const hidden = [];
  const hide = (o) => { if (o && o.visible) { o.visible = false; hidden.push(o); } };
  hide(refs.gridHelper); hide(refs.axesGroup); hide(refs.dimensionGroup); hide(refs.exteriorGroup);
  const prevBg = scene.background, prevFog = scene.fog;
  scene.background = null; scene.fog = null;
  try { if (refs.updateRoomVisibility) refs.updateRoomVisibility({ x: b.cx, y: camY, z: b.cz }); } catch (e) {}
  const prevTarget = renderer.getRenderTarget();
  const prevAutoClear = renderer.autoClear;
  let prevClear = null, prevAlpha = 1, prevXR = null;
  try { prevClear = renderer.getClearColor(new THREE.Color()); prevAlpha = renderer.getClearAlpha(); } catch (e) {}
  try { if (renderer.xr) { prevXR = renderer.xr.enabled; renderer.xr.enabled = false; } } catch (e) {}
  let ok = false;
  try {
    renderer.setRenderTarget(target);
    renderer.autoClear = true;
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, true, true);
    renderer.render(scene, cam);
    const buf = new Uint8Array(w * h * 4);
    renderer.readRenderTargetPixels(target, 0, 0, w, h, buf);
    if (!outCanvas && typeof document !== 'undefined') {
      outCanvas = document.createElement('canvas');
      outCtx = outCanvas.getContext('2d');
    }
    if (outCanvas && outCtx) {
      if (outCanvas.width !== w || outCanvas.height !== h) { outCanvas.width = w; outCanvas.height = h; }
      const img = outCtx.createImageData(w, h);
      const dst = img.data, row = w * 4;
      for (let y = 0; y < h; y++) {
        const src = (h - 1 - y) * row; // flip Y: RT ma origin w lewym dolnym rogu
        dst.set(buf.subarray(src, src + row), y * row);
      }
      // kolor z framebuffera jest przemnożony przez alfa na półprzezroczystych krawędziach — odpakuj
      for (let i = 0; i < dst.length; i += 4) {
        const a = dst[i + 3];
        if (a > 0 && a < 255) { const k = 255 / a; dst[i] = Math.min(255, dst[i] * k); dst[i + 1] = Math.min(255, dst[i + 1] * k); dst[i + 2] = Math.min(255, dst[i + 2] * k); }
      }
      outCtx.putImageData(img, 0, 0);
      ok = true;
    }
  } catch (e) {
    ok = false;
  } finally {
    try { renderer.setRenderTarget(prevTarget); } catch (e) {}
    try { renderer.autoClear = prevAutoClear; } catch (e) {}
    if (prevClear) { try { renderer.setClearColor(prevClear, prevAlpha); } catch (e) {} }
    if (prevXR != null) { try { renderer.xr.enabled = prevXR; } catch (e) {} }
    scene.background = prevBg; scene.fog = prevFog;
    hidden.forEach((o) => { try { o.visible = true; } catch (e) {} });
    try { if (refs.updateRoomVisibility) refs.updateRoomVisibility(); } catch (e) {}
  }
  return ok ? outCanvas : null;
}

setTopOverlayRenderer(renderTopOverlay, () => { try { return getSceneRevision(); } catch (e) { return 0; } });
