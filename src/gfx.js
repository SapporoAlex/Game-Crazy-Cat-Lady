// The "nice looking" layer: sun shadows, ambient occlusion, bloom, colour grade, sky, grass and foliage.
// Drops to cheaper settings by itself on slow machines (or force it with ?gfx=low / ?gfx=high).
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { leafCard } from './textures.js';

const GradeShader = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
    void main(){
      vec4 t = texture2D(tDiffuse, vUv);
      vec3 c = t.rgb;
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(l), c, 1.07);                                   // a touch more colour
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.24);                   // gentle contrast
      c *= mix(vec3(0.97, 0.98, 1.03), vec3(1.03, 1.0, 0.965), smoothstep(0.1, 0.8, l));   // cool shadows, warm light
      vec2 d = vUv - 0.5;
      c *= 1.0 - dot(d, d) * 0.28;                                  // vignette
      c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;   // no banding in the sky
      gl_FragColor = vec4(c, t.a);
    }`,
};

// things that must not count as solid surfaces when working out ambient occlusion
class SoftAOPass extends GTAOPass {
  _overrideVisibility() {
    const cache = this._visibilityCache;
    this.scene.traverse((o) => {
      if (!o.visible) return;
      const m = o.material;
      if (o.isPoints || o.isLine || o.isSprite || o.userData.noAO || (m && !Array.isArray(m) && (m.transparent || m.userData.noAO))) { o.visible = false; cache.push(o); }
    });
  }
}

export function createGfx(renderer, scene, camera, { sun, touch = false }) {
  const forced = new URLSearchParams(location.search).get('gfx');
  let level = forced === 'low' || (touch && forced !== 'high') ? 1 : 2;   // 2 = everything, 1 = no AO, 0 = plain render

  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMappingExposure = 0.92;

  sun.castShadow = true;
  const S = sun.shadow;
  S.mapSize.setScalar(2048);
  Object.assign(S.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 140 });
  S.camera.updateProjectionMatrix();
  S.bias = -0.0003; S.normalBias = 0.025; S.radius = 2.5;
  sun.target.position.set(0, 0, 1); scene.add(sun.target);

  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 2 });
  const composer = new EffectComposer(renderer, target);
  const renderPass = new RenderPass(scene, camera);
  const ao = new SoftAOPass(scene, camera, 1, 1);
  ao.updateGtaoMaterial({ radius: 0.45, distanceExponent: 1.6, thickness: 0.6, scale: 1.25, samples: 12 });
  ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 12 });
  ao.blendIntensity = 0.9;
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.12, 0.35, 1.6);
  composer.addPass(renderPass); composer.addPass(ao); composer.addPass(bloom);
  composer.addPass(new OutputPass()); composer.addPass(new ShaderPass(GradeShader));

  function setSize(w, h) {
    // the soft effects don't need full Retina resolution; occlusion is worked out at half of that again
    const pr = Math.min(renderer.getPixelRatio(), 1.35);
    composer.setPixelRatio(pr);
    composer.setSize(w, h);
    ao.setSize(Math.ceil(w * pr / 2), Math.ceil(h * pr / 2));
  }

  // newly arrived models (cats, cars, people...) get shadows switched on
  function dress() {
    scene.traverse((o) => {
      if (!o.isMesh || o.userData.gfx) return;
      o.userData.gfx = true;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (m.isShaderMaterial || m.isMeshBasicMaterial) return;
      o.receiveShadow = true;
      if (!m.transparent && !m.userData.noCast && !o.userData.noCast) o.castShadow = true;
    });
  }

  let dressT = 0, slow = 0, frames = 0, last = performance.now();
  function measure() {
    const now = performance.now(), dt = now - last; last = now;
    if (forced || document.hidden || dt > 250) return;
    slow += dt; frames++;
    if (frames < 120) return;
    if (slow / frames > 40 && level > 0) {   // below 25 fps (some browsers cap at 30 anyway)
      level--;
      if (level === 0) { sun.shadow.mapSize.setScalar(1024); sun.shadow.map?.dispose(); sun.shadow.map = null; renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight, false); }
    }
    slow = 0; frames = 0;
  }

  function render(cam, { map = false } = {}) {
    measure();
    if (--dressT <= 0) { dressT = 20; dress(); }
    if (level === 0) { renderer.render(scene, cam); return; }
    renderPass.camera = cam;
    ao.enabled = level === 2 && !map;
    bloom.enabled = !map;
    composer.render();
  }

  return { render, setSize, dress, passes: { ao, bloom }, composer, get level() { return level; } };
}

// ------------------------------------------------------------------ sky
export function makeSky() {
  const U = { uSky: { value: new THREE.Color() }, uDay: { value: 1 }, uTime: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(190, 32, 20), new THREE.ShaderMaterial({
    uniforms: U, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uSky, uSun; uniform float uDay, uTime; varying vec3 vD;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      float fbm(vec2 p){ float t = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { t += a * n(p); p = p * 2.03 + 11.0; a *= 0.5; } return t; }
      void main(){
        vec3 d = normalize(vD);
        float up = clamp(d.y, 0.0, 1.0);
        vec3 zenith = uSky * vec3(0.42, 0.62, 0.92), horizon = mix(uSky, vec3(0.93, 0.95, 0.98), 0.45 * uDay);
        vec3 c = mix(horizon, zenith, pow(up, 0.55));
        float s = max(dot(d, normalize(uSun)), 0.0);
        c += vec3(1.0, 0.82, 0.55) * (pow(s, 900.0) * 6.0 + pow(s, 12.0) * 0.18) * uDay;
        vec2 p = d.xz / (d.y + 0.14) * 1.25 + vec2(uTime * 0.006, uTime * 0.002);
        float cl = smoothstep(0.5, 0.86, fbm(p)) * smoothstep(0.02, 0.2, d.y);
        vec3 lit = mix(uSky * 1.25 + 0.015, vec3(1.02, 1.0, 0.98), uDay) * (0.86 + 0.14 * fbm(p * 2.7 + 3.0));
        c = mix(c, lit, cl * (0.35 + 0.55 * uDay));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  sky.renderOrder = -10; sky.frustumCulled = false; sky.userData.noAO = true;
  sky.onBeforeRender = (r, s, cam) => { sky.position.copy(cam.position); sky.updateMatrixWorld(); U.uTime.value = performance.now() / 1000; };
  return { mesh: sky, uniforms: U };
}

// ------------------------------------------------------------------ leaves on trees, bushes and hedges
/** blobs: { x, y, z, rx, ry, rz, box, mat } collected while the static scene was built */
export function makeFoliage(blobs) {
  const geo = new THREE.PlaneGeometry(1, 1);
  const mat = new THREE.MeshStandardMaterial({ map: leafCard(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.75 });
  mat.userData.noAO = true;
  const spots = [];
  const rnd = (a, b) => a + Math.random() * (b - a);
  for (const b of blobs) {
    const hedge = b.mat !== 'Leaf';
    if (b.box) {
      const faces = [[b.ry * b.rz, 0], [b.ry * b.rz, 1], [b.rx * b.rz, 2], [b.rx * b.ry, 4], [b.rx * b.ry, 5]];
      for (const [area, f] of faces) for (let i = 0; i < area * 4 * 6; i++) {
        const p = [rnd(-b.rx, b.rx), rnd(-b.ry, b.ry), rnd(-b.rz, b.rz)], axis = f >> 1, sign = f & 1 ? -1 : 1;
        p[axis] = sign * [b.rx, b.ry, b.rz][axis];
        const nrm = [0, 0, 0]; nrm[axis] = sign;
        spots.push([b.x + p[0], b.y + p[1], b.z + p[2], ...nrm, rnd(0.28, 0.46)]);
      }
      continue;
    }
    const area = 4 * Math.PI * ((b.rx * b.ry + b.rx * b.rz + b.ry * b.rz) / 3);
    const size = hedge ? 0.24 : 0.52, count = Math.min(420, Math.ceil(area / (size * size) * 2.4));
    for (let i = 0; i < count; i++) {
      const u = rnd(-1, 1), a = rnd(0, Math.PI * 2), s = Math.sqrt(1 - u * u), d = [Math.cos(a) * s, u, Math.sin(a) * s], k = rnd(0.9, 1.12);
      spots.push([b.x + d[0] * b.rx * k, b.y + d[1] * b.ry * k, b.z + d[2] * b.rz * k, d[0] / b.rx, d[1] / b.ry, d[2] / b.rz, size * rnd(0.75, 1.3)]);
    }
  }
  const mesh = new THREE.InstancedMesh(geo, mat, spots.length);
  const o = new THREE.Object3D(), n = new THREE.Vector3(), col = new THREE.Color();
  spots.forEach(([x, y, z, nx, ny, nz, s], i) => {
    n.set(nx, ny, nz).normalize();
    o.position.set(x, Math.max(0.05, y), z);
    o.lookAt(x + n.x + rnd(-0.6, 0.6), y + n.y + rnd(-0.6, 0.6), z + n.z + rnd(-0.6, 0.6));
    o.rotateZ(rnd(0, 6.283)); o.scale.setScalar(s); o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
    mesh.setColorAt(i, col.setHSL(0.27 + rnd(-0.04, 0.03), 0.2, rnd(0.6, 0.95)));
  });
  mesh.userData.gfx = true; mesh.receiveShadow = true;
  return mesh;
}

// ------------------------------------------------------------------ lawn
export function makeGrass({ lot, bare }) {
  const blade = new THREE.BufferGeometry();
  // a tuft: three thin bent blades
  const pos = [], nrm = [], col = [];
  for (let k = 0; k < 3; k++) {
    const a = k * 2.1, ox = Math.cos(a) * 0.022, oz = Math.sin(a) * 0.022, wx = -Math.sin(a) * 0.006, wz = Math.cos(a) * 0.006;
    pos.push(ox - wx, 0, oz - wz, ox + wx, 0, oz + wz, ox * 2.4, 0.09 + k * 0.012, oz * 2.4);
    for (let i = 0; i < 3; i++) nrm.push(0, 1, 0);
    col.push(0.55, 0.55, 0.55, 0.55, 0.55, 0.55, 1.25, 1.25, 1.05);
  }
  blade.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  blade.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  blade.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 });
  mat.userData.noAO = true;
  // keep the normal pointing up on both faces, so blades are lit like the lawn under them
  mat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;'); };
  const spots = [], step = 0.11;
  for (let x = lot.x0 + 0.1; x < lot.x1 - 0.1; x += step) for (let z = lot.z0 + 0.1; z < lot.z1 - 0.1; z += step) {
    const px = x + (Math.random() - 0.5) * step, pz = z + (Math.random() - 0.5) * step;
    if (!bare.some(([x0, z0, x1, z1]) => px > x0 && px < x1 && pz > z0 && pz < z1)) spots.push([px, pz]);
  }
  const mesh = new THREE.InstancedMesh(blade, mat, spots.length);
  const o = new THREE.Object3D(), c = new THREE.Color();
  spots.forEach(([x, z], i) => {
    const patch = Math.sin(x * 1.3 + Math.sin(z * 0.8) * 2) * Math.sin(z * 1.1 + 2);
    o.position.set(x, -0.025, z); o.rotation.y = Math.random() * 6.283; o.scale.set(1, 0.6 + Math.random() * 0.7 + patch * 0.2, 1); o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
    mesh.setColorAt(i, c.setHSL(0.25 + patch * 0.025 + Math.random() * 0.02, 0.45, 0.25 + Math.random() * 0.08));
  });
  mesh.userData.gfx = true; mesh.receiveShadow = true;
  return mesh;
}
