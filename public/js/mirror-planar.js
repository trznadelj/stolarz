// S407: lustro płaskie (planar reflection) — odbicie z kamery lustrzanej renderowane do tekstury
// i próbkowane projekcyjnie na tafli. W przeciwieństwie do CubeCamera (envMap) skala odbicia zmienia się
// z odległością obserwatora (poprawna paralaksa). Zawiera czystą matematykę (testowalną w Node) + menedżer Three.js.
import * as THREE from 'three';

// Pozycja / cel / góra wirtualnej kamery odbitej względem płaszczyzny lustra (normalna wskazuje na pokój).
export function mirrorVirtualPose(camPos, camQuat, mirrorPos, mirrorNormal) {
  const view = mirrorPos.clone().sub(camPos);
  if (view.dot(mirrorNormal) > 0) return null; // kamera po tylnej stronie lustra
  const position = view.clone().reflect(mirrorNormal).negate().add(mirrorPos);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camQuat).reflect(mirrorNormal);
  const lookAt = new THREE.Vector3(0, 0, -1).applyQuaternion(camQuat).add(camPos);
  const target = mirrorPos.clone().sub(lookAt).reflect(mirrorNormal).negate().add(mirrorPos);
  return { position, target, up };
}

const MIRROR_VERT = [
  'uniform mat4 textureMatrix;',
  'varying vec4 vUv;',
  'void main() {',
  '  vUv = textureMatrix * vec4( position, 1.0 );',
  '  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );',
  '}'
].join('\n');

const MIRROR_FRAG = [
  'uniform sampler2D tDiffuse;',
  'uniform vec3 tint;',
  'uniform float uHasMap;',
  'varying vec4 vUv;',
  'void main() {',
  '  vec4 base = texture2DProj( tDiffuse, vUv );',
  '  vec3 col = mix( vec3( 0.78, 0.80, 0.84 ), base.rgb * tint, uHasMap );',
  '  gl_FragColor = vec4( col, 1.0 );',
  '  #include <tonemapping_fragment>',
  '  #include <colorspace_fragment>',
  '}'
].join('\n');

function makeMirrorMaterial() {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: null },
      textureMatrix: { value: new THREE.Matrix4() },
      tint: { value: new THREE.Color(0xf2f4f7) },
      uHasMap: { value: 0 }
    },
    vertexShader: MIRROR_VERT,
    fragmentShader: MIRROR_FRAG
  });
  mat.userData.isMirror = true;
  return mat;
}

export function createMirrorSystem(deps) {
  const d = deps || {};
  const entries = [];
  let virtualCam = null;
  let clipBias = 0.003;

  function register(root) {
    if (!root || !root.traverse) return;
    // usuń nieaktualne wpisy (po przebudowie elementów)
    for (let i = entries.length - 1; i >= 0; i--) {
      if (!entries[i].mesh || !entries[i].mesh.parent) {
        if (entries[i].rt) { try { entries[i].rt.dispose(); } catch (e) {} }
        entries.splice(i, 1);
      }
    }
    root.traverse((o) => {
      if (!o || !o.isMesh) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const src = mats.find((m) => m && m.userData && m.userData.isMirror);
      if (!src) return;
      if (entries.some((e) => e.mesh === o)) return;
      const mat = makeMirrorMaterial();
      o.material = mat;
      entries.push({ mesh: o, mat, rt: null, cam: new THREE.PerspectiveCamera() });
    });
  }

  function update() {
    const renderer = d.getRenderer && d.getRenderer();
    const scene = d.getScene && d.getScene();
    const camera = d.getCamera && d.getCamera();
    if (!renderer || !scene || !camera || !entries.length) return false;
    if (d.isDisabled && d.isDisabled()) return false;
    scene.updateMatrixWorld(true);
    if (!virtualCam) virtualCam = new THREE.PerspectiveCamera();
    const size = renderer.getDrawingBufferSize ? renderer.getDrawingBufferSize(new THREE.Vector2()) : new THREE.Vector2(1024, 768);
    const rw = Math.max(256, Math.min(1024, Math.round(size.x * 0.5)));
    const rh = Math.max(256, Math.min(1024, Math.round(size.y * 0.5)));
    const camPos = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld);
    const camQuat = new THREE.Quaternion().setFromRotationMatrix(camera.matrixWorld);
    const vis = entries.map((e) => e.mesh.visible);
    entries.forEach((e) => { e.mesh.visible = false; });
    const prevTarget = renderer.getRenderTarget ? renderer.getRenderTarget() : null;
    const prevAutoClear = renderer.autoClear;
    let rendered = false;
    for (let ei = 0; ei < entries.length; ei++) {
      const entry = entries[ei];
      const mesh = entry.mesh;
      if (!mesh || !mesh.parent || !vis[ei]) continue;
      mesh.updateWorldMatrix(true, false);
      const geo = mesh.geometry;
      if (geo && !geo.boundingBox && geo.computeBoundingBox) geo.computeBoundingBox();
      const bb = geo && geo.boundingBox;
      const localPlane = bb ? new THREE.Vector3((bb.min.x + bb.max.x) / 2, (bb.min.y + bb.max.y) / 2, bb.max.z) : new THREE.Vector3();
      const mirrorPos = localPlane.applyMatrix4(mesh.matrixWorld);
      const normal = new THREE.Vector3(0, 0, 1).transformDirection(mesh.matrixWorld).normalize();
      const pose = mirrorVirtualPose(camPos, camQuat, mirrorPos, normal);
      if (!pose) continue;
      const vcam = entry.cam;
      vcam.position.copy(pose.position);
      vcam.up.copy(pose.up);
      vcam.lookAt(pose.target);
      vcam.near = camera.near; vcam.far = camera.far;
      vcam.fov = camera.fov; vcam.aspect = camera.aspect;
      vcam.zoom = camera.zoom || 1;
      vcam.projectionMatrix.copy(camera.projectionMatrix);
      vcam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
      vcam.matrixWorldInverse.copy(vcam.matrixWorld).invert();
      vcam.updateMatrixWorld(true);
      // ukośne obcinanie blisko płaszczyzny lustra (żeby ściana za lustrem nie zasłaniała odbicia)
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, mirrorPos).applyMatrix4(vcam.matrixWorldInverse);
      const clip = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      const pm = vcam.projectionMatrix;
      const q = new THREE.Vector4();
      q.x = (Math.sign(clip.x) + pm.elements[8]) / pm.elements[0];
      q.y = (Math.sign(clip.y) + pm.elements[9]) / pm.elements[5];
      q.z = -1.0;
      q.w = (1.0 + pm.elements[10]) / pm.elements[14];
      clip.multiplyScalar(2.0 / clip.dot(q));
      pm.elements[2] = clip.x;
      pm.elements[6] = clip.y;
      pm.elements[10] = clip.z + 1.0 - clipBias;
      pm.elements[14] = clip.w;
      vcam.projectionMatrixInverse.copy(pm).invert();
      // macierz projekcyjna UV: lokalne wierzchołki tafli -> współrzędne ekranu wirtualnej kamery
      const tm = entry.mat.uniforms.textureMatrix.value;
      tm.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
      tm.multiply(pm);
      tm.multiply(vcam.matrixWorldInverse);
      tm.multiply(mesh.matrixWorld);
      if (!entry.rt || entry.rt.width !== rw || entry.rt.height !== rh) {
        if (entry.rt) { try { entry.rt.dispose(); } catch (e) {} }
        entry.rt = new THREE.WebGLRenderTarget(rw, rh, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true, stencilBuffer: false });
      }
      renderer.autoClear = true;
      renderer.setRenderTarget(entry.rt);
      renderer.render(scene, vcam);
      entry.mat.uniforms.tDiffuse.value = entry.rt.texture;
      entry.mat.uniforms.uHasMap.value = 1;
      rendered = true;
    }
    entries.forEach((e, i) => { e.mesh.visible = vis[i]; });
    renderer.autoClear = prevAutoClear;
    if (renderer.setRenderTarget) renderer.setRenderTarget(prevTarget);
    return rendered;
  }

  return { register, update, entries: () => entries };
}
