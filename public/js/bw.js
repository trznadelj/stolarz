// Tryb czarno-bialy (szkic techniczny): konwersja na jasnosc + Sobel (atrament) + delikatne szrafowanie.
// Pass dodawany w scene.js po OutputPass; wlaczany przez store.bwMode.
import * as THREE from 'three';

export const BwShader = {
  uniforms: {
    tDiffuse: { value: null },
    texelSize: { value: new THREE.Vector2(1 / 1920, 1 / 1080) },
    strength: { value: 1.0 }
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec2 texelSize;
    uniform float strength;
    varying vec2 vUv;
    float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
    float L(vec2 off) { return luma(texture2D(tDiffuse, vUv + off * texelSize).rgb); }
    void main() {
      vec3 src = texture2D(tDiffuse, vUv).rgb;
      float l = luma(src);
      float tl = L(vec2(-1.0, -1.0)), tc = L(vec2(0.0, -1.0)), tr = L(vec2(1.0, -1.0));
      float ml = L(vec2(-1.0, 0.0)), mr = L(vec2(1.0, 0.0));
      float bl = L(vec2(-1.0, 1.0)), bc = L(vec2(0.0, 1.0)), br = L(vec2(1.0, 1.0));
      float gx = -tl - 2.0 * ml - bl + tr + 2.0 * mr + br;
      float gy = -tl - 2.0 * tc - tr + bl + 2.0 * bc + br;
      float edge = clamp(length(vec2(gx, gy)) * 2.6, 0.0, 1.0);
      // jasne scianki (papier), ciemniejsze cienie
      float base = mix(0.08, 0.99, smoothstep(0.03, 0.55, l));
      // delikatne szrafowanie w ciemniejszych polach
      float hatch = 0.5 + 0.5 * sin((vUv.x * 760.0 + vUv.y * 760.0) * 3.14159);
      float hatchAmt = (1.0 - smoothstep(0.10, 0.42, l)) * 0.45;
      base = mix(base, base * (0.70 + 0.22 * hatch), hatchAmt);
      // atrament: krawedzie (Sobel) + bardzo ciemne obszary (linie/kontury)
      float dark = 1.0 - smoothstep(0.012, 0.085, l);
      float ink = max(smoothstep(0.20, 0.52, edge), dark * 0.9);
      float v = mix(base, 0.02, clamp(ink * 1.3, 0.0, 1.0));
      v = smoothstep(0.02, 0.9, v);
      v = clamp(v * 1.05, 0.0, 1.0);
      vec3 bw = vec3(v);
      gl_FragColor = vec4(mix(src, bw, clamp(strength, 0.0, 1.0)), 1.0);
    }
  `
};
