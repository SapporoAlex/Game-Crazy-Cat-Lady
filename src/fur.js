import * as THREE from 'three';

// Coat definitions: base/stripe/belly colours + eye colour
export const COATS = {
  white:  { base: [0.92, 0.91, 0.88], stripe: [0.8, 0.78, 0.74], belly: [1, 0.98, 0.96], stripeAmt: 0.0,  eyes: 0x4aa8ff, label: 'White' },
  black:  { base: [0.045, 0.045, 0.055], stripe: [0.02, 0.02, 0.025], belly: [0.09, 0.09, 0.1], stripeAmt: 0.25, eyes: 0xd8d020, label: 'Black' },
  brown:  { base: [0.36, 0.22, 0.12], stripe: [0.13, 0.075, 0.04], belly: [0.62, 0.46, 0.3], stripeAmt: 1.0,  eyes: 0x6bbf3a, label: 'Brown tabby' },
  orange: { base: [0.9, 0.46, 0.14], stripe: [0.68, 0.27, 0.06], belly: [0.99, 0.8, 0.55], stripeAmt: 1.0,  eyes: 0xe0a21c, label: 'Orange tabby' },
  grey:   { base: [0.42, 0.45, 0.5], stripe: [0.34, 0.36, 0.41], belly: [0.55, 0.57, 0.61], stripeAmt: 0.15, eyes: 0x3fbf6a, label: 'Grey' },
  greytabby: { base: [0.56, 0.56, 0.56], stripe: [0.2, 0.2, 0.21], belly: [0.85, 0.84, 0.82], stripeAmt: 1.0, eyes: 0xd9b030, label: 'Grey tabby' },
  yellow: { base: [0.94, 0.8, 0.46], stripe: [0.82, 0.62, 0.3], belly: [1, 0.93, 0.74], stripeAmt: 0.55, eyes: 0x4cc46a, label: 'Golden' },
};

export const SHELLS = 16;
const FUR_LEN = 0.0085;

const cache = new Map();
/** full-moon cats dissolve together at sunrise: 1 = solid, 0 = gone */
export const undeadFade = { value: 1 };
const solid = { value: 1 };

function applyFurShader(mat, uniforms) {
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        uniform float uShell; uniform float uLen;
        varying vec3 vFPos; varying vec3 vFNorm;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vFPos = position; vFNorm = normal;
        // hairs stand out from the skin, then lie back and down the way a cat's coat does
        transformed += (normal * uShell + vec3(0.0, -0.45, -0.8) * uShell * uShell) * uLen;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uShell; uniform vec3 uBase; uniform vec3 uStripe; uniform vec3 uBelly;
        uniform float uStripeAmt; uniform float uDens; uniform float uFlat; uniform float uGray; uniform float uRot; uniform float uFade;
        varying vec3 vFPos; varying vec3 vFNorm;
        float h31(vec3 p){ p = fract(p*0.3183099+.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
        float vn(vec3 x){
          vec3 i = floor(x); vec3 f = fract(x); f = f*f*(3.0-2.0*f);
          return mix(mix(mix(h31(i+vec3(0,0,0)),h31(i+vec3(1,0,0)),f.x), mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
                     mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x), mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec3 p = vFPos;
          if (uFade < 1.0 && h31(floor(vFPos * 260.0) + 3.7) > uFade) discard;
          float rot = uRot > 0.0 ? smoothstep(0.52, 0.66, vn(p * 24.0 + 5.0)) * uRot : 0.0;
          // strands are stretched along the lie of the coat
          vec3 q = vec3(p.x, p.y - p.z * 0.25, p.z * 0.62) * uDens;
          vec3 cell = floor(q);
          float hh = h31(cell);
          if (uShell > 0.001) {
            float lenv = 0.45 + 0.55 * hh;
            if (uShell > lenv || rot > 0.5) discard;
            vec3 fr = fract(q) - 0.5;
            if (length(fr) * 2.0 > 1.38 - uShell * 0.72) discard;
          }
          float n = vn(p * 55.0);
          float c = p.z + p.y * 0.7;
          float s = sin(c * 95.0 + n * 3.2 + vn(p*18.0) * 4.0);
          float stripe = smoothstep(0.35, 0.65, s * 0.5 + 0.5) * uStripeAmt;
          float spine = smoothstep(0.55, 0.9, vFNorm.y) * smoothstep(0.012, 0.0, abs(p.x)) * 0.0;
          stripe = clamp(stripe * smoothstep(-0.55, 0.15, vFNorm.y), 0.0, 1.0);
          vec3 col = mix(uBase, uStripe, stripe);
          col = mix(col, uBelly, smoothstep(0.05, -0.6, vFNorm.y));
          if (uGray > 0.0) {
            float sp = smoothstep(0.35, 0.7, vn(p * 38.0) + uGray * 0.35);
            float face = smoothstep(0.02, 0.1, p.z) ;
            col = mix(col, vec3(0.78, 0.77, 0.75), clamp(uGray * sp * (0.45 + 0.4 * (1.0 - smoothstep(-0.2, 0.4, vFNorm.y))), 0.0, 0.85));
          }
          if (uRot > 0.0) {   // drained of colour, with bald greenish patches
            float lum = dot(col, vec3(0.3, 0.5, 0.2));
            col = mix(col, vec3(lum * 0.72 + 0.1, lum * 0.85 + 0.14, lum * 0.7 + 0.1), 0.72);
            col = mix(col, vec3(0.33, 0.38, 0.24) * (0.75 + 0.5 * n), rot);
          }
          col *= mix(0.92 + 0.16 * hh, 1.0, uFlat);
          col *= 0.9 + 0.2 * vn(p * 130.0);                        // clumps of fur
          col *= mix(0.76, 1.12, smoothstep(0.0, 1.0, uShell));    // darker down at the skin
          diffuseColor.rgb = pow(col, vec3(2.2));
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        // light catching the fuzz around the outline
        totalEmissiveRadiance += diffuseColor.rgb * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.5) * 0.22 * uShell;`);
  };
  mat.customProgramCacheKey = () => 'fur-shell';
}

export function furMaterial(coatName, shell, gray = 0, undead = false) {
  const flat = shell === 'flat';
  if (flat) shell = 0;
  const key = coatName + ':' + shell + (flat ? 'f' : '') + ':g' + gray + (undead ? ':z' : '');
  if (cache.has(key)) return cache.get(key);
  const c = COATS[coatName];
  const uniforms = {
    uShell: { value: shell / SHELLS },
    uLen: { value: FUR_LEN },
    uBase: { value: new THREE.Vector3(...c.base) },
    uStripe: { value: new THREE.Vector3(...c.stripe) },
    uBelly: { value: new THREE.Vector3(...c.belly) },
    uStripeAmt: { value: c.stripeAmt },
    uDens: { value: 640 },
    uFlat: { value: flat ? 1 : 0 },
    uGray: { value: gray },
    uRot: { value: undead ? 1 : 0 },
    uFade: undead ? undeadFade : solid,
  };
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0 });
  applyFurShader(m, uniforms);
  if (shell > 0) m.userData.noCast = m.userData.noAO = true;
  cache.set(key, m);
  return m;
}
