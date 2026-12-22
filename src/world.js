import * as THREE from 'three';
import { Builder } from './build.js';
import { buildHouse, DOORS, H, XMIN, XMAX, ZMIN, ZMAX } from './house.js';
import { buildYard, LOT, ROAD, BIRDBATH } from './yard.js';

// ------------------------------------------------------------------ textures
function canvasTex(w, h, draw, repeat = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function woodTexture() {
  return canvasTex(512, 512, (g, w, h) => {
    const planks = 6, ph = h / planks;
    for (let i = 0; i < planks; i++) {
      const base = 170 + Math.random() * 25;
      g.fillStyle = `rgb(${base},${base * 0.72 | 0},${base * 0.46 | 0})`; g.fillRect(0, i * ph, w, ph);
      for (let k = 0; k < 40; k++) {
        g.strokeStyle = `rgba(90,55,25,${Math.random() * 0.12})`; g.beginPath();
        const y = i * ph + Math.random() * ph;
        g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + 4, w * 0.6, y - 4, w, y + Math.random() * 3); g.stroke();
      }
      g.fillStyle = 'rgba(60,35,15,0.55)'; g.fillRect(Math.random() * w, i * ph, 2, ph);
      g.fillStyle = 'rgba(50,30,12,0.6)'; g.fillRect(0, i * ph, w, 2);
    }
  });
}
function tileTexture() {
  return canvasTex(256, 256, (g, w, h) => {
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) { g.fillStyle = (x + y) % 2 ? '#ffffff' : '#c9a6d6'; g.fillRect(x * w / 2, y * h / 2, w / 2, h / 2); }
    g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 2; g.strokeRect(0, 0, w, h);
  });
}
function noiseTex(base, spots, n = 1800, size = 3) {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < n; i++) { g.fillStyle = spots[i % spots.length]; g.fillRect(Math.random() * w, Math.random() * h, size * Math.random() + 1, size * Math.random() + 1); }
  });
}
function grassTexture() {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#6fae56'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1800; i++) {
      g.fillStyle = `rgba(${50 + Math.random() * 40},${120 + Math.random() * 60},${40 + Math.random() * 30},0.5)`;
      g.fillRect(Math.random() * w, Math.random() * h, 2, 4);
    }
  });
}
function roofTexture() {
  return canvasTex(256, 256, (g, w, h) => {
    const rows = 8, rh = h / rows;
    for (let r = 0; r < rows; r++) for (let k = -1; k < 6; k++) {
      const v = 95 + Math.random() * 30;
      g.fillStyle = `rgb(${v + 50},${v * 0.55 | 0},${v * 0.45 | 0})`;
      g.fillRect(k * 48 + (r % 2) * 24, r * rh, 46, rh - 2);
    }
  });
}
function brickTexture() {
  return canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#d8cfc4'; g.fillRect(0, 0, w, h);
    for (let r = 0; r < 8; r++) for (let k = -1; k < 4; k++) { g.fillStyle = `hsl(10,${45 + Math.random() * 15}%,${36 + Math.random() * 10}%)`; g.fillRect(k * 40 + (r % 2) * 20, r * 16 + 1, 38, 14); }
  });
}

// wall paint: per-room colours inside, cream siding with a stone base outside
function wallMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix * vec4(position,1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 c;
        bool ext = vWP.x < -7.02 || vWP.x > 7.02 || vWP.z < -6.02 || vWP.z > 6.02 || vWP.y > 2.76;
        if (ext) {
          c = vec3(0.96, 0.89, 0.72);
          float line = smoothstep(0.0, 0.025, fract(vWP.y / 0.2)) * smoothstep(1.0, 0.94, fract(vWP.y / 0.2));
          c *= 0.86 + 0.14 * line;
          if (vWP.y < 0.32) c = vec3(0.6, 0.58, 0.56);
        } else {
          if (vWP.z < -0.45) { c = vWP.x < 0.05 ? vec3(0.99,0.93,0.78) : vec3(0.86,0.8,0.96); }
          else c = vec3(0.72,0.86,0.97);
          float board = smoothstep(0.14, 0.12, vWP.y);
          float rail = smoothstep(0.015, 0.0, abs(vWP.y - 0.95)) * 0.15;
          c = mix(c, vec3(1.0), board);
          c *= 1.0 - rail;
        }
        diffuseColor.rgb = pow(c, vec3(2.2));`);
  };
  return m;
}

function makeMaterials() {
  const S = (color, roughness = 0.7, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
  const E = (color, emissive, ei = 1, roughness = 0.6) => new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: ei, roughness });
  const wood = woodTexture();
  const roof = roofTexture(); roof.repeat.set(1, 1);
  const brick = brickTexture();
  const tex = (t, rough, rep = [1, 1]) => { t.repeat.set(...rep); return new THREE.MeshStandardMaterial({ map: t, roughness: rough }); };
  return {
    Wall: wallMaterial(), WallTrim: S(0xffffff, 0.6), Ceiling: S(0xfffaf2, 0.95),
    FloorWood: new THREE.MeshStandardMaterial({ map: wood, roughness: 0.5 }), FloorTile: new THREE.MeshStandardMaterial({ map: tileTexture(), roughness: 0.25 }),
    Glass: new THREE.MeshPhysicalMaterial({ color: 0xcfeaff, roughness: 0.02, transparent: true, opacity: 0.18, depthWrite: false }),
    Mirror: S(0xdfe8ef, 0.05, { metalness: 0.9 }),
    Frame: S(0xffffff, 0.5), Wood: S(0x8a5a36, 0.6), WoodDark: S(0x5b3523, 0.55), WoodLight: S(0xd9b384, 0.6), White: S(0xf6f6f2, 0.5),
    Metal: S(0xc9ced6, 0.3, { metalness: 0.8 }), Black: S(0x1d1d22, 0.5), SofaGreen: S(0x7fb23a, 0.9), SofaGreenDark: S(0x679329, 0.9),
    Cushion1: S(0xf28b82, 0.9), Cushion2: S(0xfbd46b, 0.9), Blue: S(0x5a96dc, 0.95), BlueDark: S(0x3a6fb5, 0.95), Rose: S(0xe9a0b4, 0.95),
    Teal: S(0x4fb0aa, 0.9), Orange: S(0xe8883a, 0.9), Red: S(0xc4453b, 0.7), Purple: S(0x9b52a8, 0.8), Plant: S(0x3f9a4b, 0.8), Pot: S(0xb4694a, 0.8),
    Soil: S(0x4a3424, 1.0), Rope: S(0xd8c08a, 1.0), Carpet: S(0xe7dcc9, 1.0), Pink: S(0xf3a6b8, 0.9), Yellow: S(0xf6d35c, 0.8), Bowl: S(0xf2b84b, 0.4),
    Water: S(0x8fd3ff, 0.1), LampShade: E(0xfff0c8, 0xffe2a8, 1.2, 0.8), Light: E(0xfff6e0, 0xfff2d0, 1.8, 0.5), Screen: E(0x0a1220, 0x274a7a, 0.6, 0.15),
    Book1: S(0xb23a48), Book2: S(0x3b6ea5), Book3: S(0xe0b13c), Book4: S(0x5c9a5b), Stone: S(0xa7a9ad, 0.85), Fridge: S(0xe9edf2, 0.35, { metalness: 0.2 }),
    Counter: S(0xf1eee8, 0.4), Cabinet: S(0xe9dfd0, 0.55), Door: S(0x7a4a30, 0.55), Mat: S(0xf49ac1, 0.95),
    Tray: S(0x6cc4b8, 0.45), Litter: S(0xd9ccb0, 1.0),
    Roof: new THREE.MeshStandardMaterial({ map: roof, roughness: 0.85, side: THREE.DoubleSide }),
    Brick: new THREE.MeshStandardMaterial({ map: brick, roughness: 0.9 }),
    Concrete: tex(noiseTex('#c9c6c0', ['rgba(0,0,0,0.05)', 'rgba(255,255,255,0.08)']), 0.95, [1, 1]),
    Paving: tex(noiseTex('#bdb3a3', ['rgba(0,0,0,0.07)', 'rgba(255,255,255,0.08)']), 0.9),
    Gravel: tex(noiseTex('#b7ad9c', ['#9a8f7f', '#d8cfbf', '#8a8174'], 4000, 2), 1.0),
    Asphalt: tex(noiseTex('#4a4c50', ['#3d3f43', '#5a5c60'], 3000, 2), 0.95),
    Curb: S(0xb9b6b0, 0.9), LineWhite: S(0xf4f4f0, 0.6), LineYellow: S(0xf2c43c, 0.6),
    Fence: S(0xb98a5e, 0.85), FenceDark: S(0x6e4f36, 0.8), Picket: S(0xfbfbf6, 0.6), Hedge: S(0x3f8a3e, 0.95), Leaf: S(0x4d9a4e, 0.9), Trunk: S(0x6b4a2f, 0.9),
    Moss: S(0x5c9a48, 1.0), Stem: S(0x3e8a3a, 0.9), Mailbox: S(0x3a6fb5, 0.4),
    FlowerR: S(0xe8414a, 0.7), FlowerY: S(0xffd23f, 0.7), FlowerP: S(0xf27fc2, 0.7), FlowerW: S(0xfbfbfb, 0.7), FlowerB: S(0x6f8cff, 0.7), FlowerO: S(0xff9a3c, 0.7),
    LampHead: E(0xfff6d8, 0xffd690, 0.2, 0.4),
    NeighborWall: S(0xc6dbe8, 0.9), NeighborWall2: S(0xf0d6c8, 0.9), NeighborRoof: S(0x55606e, 0.85), NeighborWin: E(0x2b3b52, 0xffc874, 0.0, 0.2),
  };
}

// ------------------------------------------------------------------ zones & navigation
const inHouse = (x, z) => x >= XMIN && x <= XMAX && z >= ZMIN && z <= ZMAX;
function roomAt(x, z) {
  if (inHouse(x, z)) return z < -0.5 ? (x < 0 ? 'bed' : 'kit') : 'liv';
  if (z < ZMIN) return 'back';
  if (z > ZMAX) return 'front';
  return x < 0 ? 'sideW' : 'sideE';
}
export const INDOOR = ['bed', 'kit', 'liv'];
// sampling rectangles for random points
const AREAS = {
  bed: { x0: -7, x1: 0, z0: -6, z1: -0.5 }, kit: { x0: 0, x1: 7, z0: -6, z1: -0.5 }, liv: { x0: -7, x1: 7, z0: -0.5, z1: 6 },
  back: { x0: -9.3, x1: 9.3, z0: -13.3, z1: -6.6 }, sideW: { x0: -9.5, x1: -7.4, z0: -5.8, z1: 5.8 }, sideE: { x0: 7.4, x1: 9.5, z0: -5.8, z1: 5.8 },
  front: { x0: -9.5, x1: 9.5, z0: 6.5, z1: 10.0 }, street: { x0: -13, x1: 13, z0: 10.7, z1: 19.4 },
};

export async function loadWorld(scene) {
  const mats = makeMaterials();
  const B = new Builder(mats);
  buildHouse(B);
  buildYard(B);
  const house = B.build();
  scene.add(house);
  const info = { colliders: B.colliders, perches: B.perches, lights: B.lights, windows: B.windows, ...B.extra };

  let ceiling = null;
  const hideInMap = [];
  house.traverse((o) => { if (o.isMesh && o.userData.layer === 'roof') { hideInMap.push(o); if (o.name === 'Ceiling') ceiling = o; } });

  // ground + sky
  const gt = grassTexture(); gt.repeat.set(80, 80);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ map: gt, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.03;
  scene.add(ground);
  const starGeo = new THREE.BufferGeometry(), sp = [];
  for (let i = 0; i < 900; i++) {
    const u = Math.random() * Math.PI * 2, v = Math.acos(Math.random() * 0.95);
    sp.push(Math.cos(u) * Math.sin(v) * 160, Math.cos(v) * 160, Math.sin(u) * Math.sin(v) * 160);
  }
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.4, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
  scene.add(stars);
  // the moon: lit from one side according to its phase (0 = full, 0.5 = new)
  const moonU = { uPhase: { value: 0 }, uSky: { value: new THREE.Color() } };
  const moon = new THREE.Mesh(new THREE.SphereGeometry(7, 40, 28), new THREE.ShaderMaterial({
    uniforms: moonU,
    vertexShader: 'varying vec3 vN; varying vec3 vP; varying vec3 vF; void main(){ vN = normalMatrix * normal; vP = normal; vF = -(modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uPhase; uniform vec3 uSky; varying vec3 vN; varying vec3 vP; varying vec3 vF;
      float h(vec3 p){ p = fract(p * 0.318 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float vn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
      void main(){
        float a = uPhase * 6.28318;
        vec3 F = normalize(vF), R = normalize(cross(vec3(0.0, 1.0, 0.0), F));   // as seen from here, wherever it is in view
        float lit = smoothstep(-0.04, 0.12, dot(normalize(vN), F * cos(a) - R * sin(a)));
        float seas = smoothstep(0.45, 0.7, vn(vP * 2.4 + 4.0) * 0.7 + vn(vP * 7.0) * 0.3);
        vec3 c = vec3(1.0, 0.97, 0.86) * (1.0 - 0.26 * seas);
        gl_FragColor = vec4(mix(uSky + vec3(0.012, 0.014, 0.02), c, lit), 1.0);
        #include <colorspace_fragment>
      }` }));
  scene.add(moon);
  const haloC = document.createElement('canvas'); haloC.width = haloC.height = 128;
  { const g = haloC.getContext('2d'), gr = g.createRadialGradient(64, 64, 12, 64, 64, 64); gr.addColorStop(0, 'rgba(205,220,255,0.75)'); gr.addColorStop(0.35, 'rgba(160,185,255,0.2)'); gr.addColorStop(1, 'rgba(140,170,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); }
  const moonHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(haloC), transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  moonHalo.scale.setScalar(52); scene.add(moonHalo);

  // lights
  const pls = [];
  for (const l of info.lights) {
    const p = new THREE.PointLight(l.color, l.i * 9, l.d * 1.4, 1.6);
    p.position.set(l.x, l.y, l.z);
    p.userData.base = l.i * 9; p.userData.group = l.group;
    scene.add(p); pls.push(p);
  }

  // doors (animated leaves)
  const doors = {};
  for (const [name, d] of Object.entries(DOORS)) {
    const pivot = new THREE.Group(); pivot.position.set(d.hinge, 0, d.z);
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.98, 2.08, 0.05), mats.Door); leaf.position.set(0.5, 1.05, 0);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.7, 0.07), mats.WoodDark); panel.position.set(0.5, 1.45, 0);
    const panel2 = panel.clone(); panel2.position.y = 0.6;
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), mats.Metal); knob.position.set(0.88, 1.0, 0); knob.scale.z = 3.2;
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.3, 0.075), mats.Glass); win.position.set(0.5, 1.75, 0);
    pivot.add(leaf, panel, panel2, knob, win);
    scene.add(pivot);
    doors[name] = { ...d, open: false, ang: 0, pivot, col: info.colliders.find((c) => c.door === name) };
  }
  const doorOpen = (n) => doors[n].open;
  function setDoor(n, open) { doors[n].open = open; }
  function updateDoors(dt) {
    for (const d of Object.values(doors)) {
      const target = d.open ? (Math.PI / 2) * d.openDir : 0;
      d.ang += (target - d.ang) * Math.min(1, dt * 6);
      d.pivot.rotation.y = d.ang;
    }
  }

  // kibble in the bowl (up to 5 portions)
  const kibbleMat = new THREE.MeshStandardMaterial({ color: 0x8a5a2b, roughness: 0.7 });
  const kibble = [], kg = new THREE.Group();
  kg.position.set(info.bowl.x, info.bowl.y, info.bowl.z); scene.add(kg);
  const kgeo = new THREE.IcosahedronGeometry(0.017, 0);
  for (let i = 0; i < 40; i++) {
    const m = new THREE.Mesh(kgeo, kibbleMat);
    const r = Math.sqrt(Math.random()) * 0.1, a = Math.random() * 6.283, lvl = Math.floor(i / 8);
    m.position.set(Math.cos(a) * r * (1 - lvl * 0.12), 0.01 + lvl * 0.012 + Math.random() * 0.01, Math.sin(a) * r * (1 - lvl * 0.12));
    m.rotation.set(Math.random() * 3, Math.random() * 3, 0); m.userData.level = lvl + 1;
    kg.add(m); kibble.push(m);
  }
  const setBowl = (n) => kibble.forEach((m) => (m.visible = m.userData.level <= n));

  // ---------------------------------------------------------------- collision
  const cols = info.colliders;
  function clampBounds(pos, r, who) {
    if (who === 'player') {
      // the lot, and through the gate the street: both pavements, and a little way past the house each side (same as the cats)
      const mx = pos.z > LOT.z1 ? 15.5 : LOT.x1 - 0.12 - r;
      pos.x = Math.max(-mx, Math.min(mx, pos.x));
      pos.z = Math.max(LOT.z0 + 0.12 + r, Math.min(19.5, pos.z));
    } else {
      pos.x = Math.max(-15.5, Math.min(15.5, pos.x));
      pos.z = Math.max(LOT.z0 + 0.1 + r, Math.min(19.5, pos.z));
    }
  }
  /** push pos out of colliders. who: 'player' | 'cat'. skipCat: cats ignore cat:true colliders */
  function collide(pos, r, isCat) {
    clampBounds(pos, r, isCat ? 'cat' : 'player');
    let hit = false;
    for (let it = 0; it < 2; it++) {
      for (const c of cols) {
        if (isCat && c.cat) continue;
        if (c.door && doors[c.door].open) continue;
        const cx = Math.max(c.x0, Math.min(pos.x, c.x1)), cz = Math.max(c.z0, Math.min(pos.z, c.z1));
        const dx = pos.x - cx, dz = pos.z - cz, d2 = dx * dx + dz * dz;
        if (d2 < r * r) {
          hit = true;
          if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (r - d) / d; pos.x += dx * k; pos.z += dz * k; }
          else {
            const l = pos.x - c.x0, rr = c.x1 - pos.x, t = pos.z - c.z0, bt = c.z1 - pos.z, m = Math.min(l, rr, t, bt);
            if (m === l) pos.x = c.x0 - r; else if (m === rr) pos.x = c.x1 + r; else if (m === t) pos.z = c.z0 - r; else pos.z = c.z1 + r;
          }
        }
      }
    }
    return hit;
  }
  function free(p, r, strict = false) {
    for (const c of cols) {
      if (!strict && c.cat) continue;
      if (c.door) continue;
      const cx = Math.max(c.x0, Math.min(p.x, c.x1)), cz = Math.max(c.z0, Math.min(p.z, c.z1));
      if ((p.x - cx) ** 2 + (p.z - cz) ** 2 < r * r) return false;
    }
    return true;
  }
  /** may a walking cat cross between inside and outside here? (only through an open door) */
  function passable(a, b) {
    for (const d of Object.values(doors)) {
      if (!d.open) continue;
      for (const p of [a, b]) if (Math.abs(p.x - d.x) < 0.5 && Math.abs(p.z - d.z) < 0.6) return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- navigation
  // grid A* over the whole walkable area (cells blocked by walls, fences, furniture; closed doors block too)
  const GX0 = -15.75, GZ0 = -15.25, CS = 0.25, NX = 126, NZ = 140;
  const makeGrid = (CR, person) => {
  const blocked = new Uint8Array(NX * NZ), doorCells = { front: [], back: [] };
  for (let iz = 0; iz < NZ; iz++) for (let ix = 0; ix < NX; ix++) {
    const x = GX0 + (ix + 0.5) * CS, z = GZ0 + (iz + 0.5) * CS;
    for (const c of cols) {
      if (c.cat && !person) continue;
      if (c.door && person) continue;   // she opens doors as she goes
      const cx = Math.max(c.x0, Math.min(x, c.x1)), cz = Math.max(c.z0, Math.min(z, c.z1));
      if ((x - cx) ** 2 + (z - cz) ** 2 < CR * CR) { if (c.door) doorCells[c.door].push(iz * NX + ix); else blocked[iz * NX + ix] = 1; break; }
    }
  }
  return { blocked, doorCells, person };
  };
  const catGrid = makeGrid(0.17, false), personGrid = makeGrid(0.27, true);
  let grid = catGrid;
  const cellOf = (x, z) => [Math.floor((x - GX0) / CS), Math.floor((z - GZ0) / CS)];
  const isBlocked = (ix, iz) => {
    if (ix < 0 || iz < 0 || ix >= NX || iz >= NZ) return true;
    const k = iz * NX + ix;
    if (grid.blocked[k]) return true;
    for (const n of ['front', 'back']) if (!doors[n].open && grid.doorCells[n].includes(k)) return true;
    return false;
  };
  function nearestOpen(ix, iz) {
    if (!isBlocked(ix, iz)) return [ix, iz];
    for (let r = 1; r <= 3; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (!isBlocked(ix + dx, iz + dz)) return [ix + dx, iz + dz];
    return null;
  }
  function lineFree(ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.1);
    for (let i = 1; i < n; i++) { const [cx, cz] = cellOf(ax + (bx - ax) * i / n, az + (bz - az) * i / n); if (isBlocked(cx, cz)) return false; }
    return true;
  }
  const gScore = new Float32Array(NX * NZ), came = new Int32Array(NX * NZ), stamp = new Uint32Array(NX * NZ), closed = new Uint32Array(NX * NZ);
  let run = 0;
  /** who: 'cat' or 'lady' */
  function path(from, to, who = 'cat') {
    grid = who === 'lady' ? personGrid : catGrid;
    try { return findPath(from, to); } finally { grid = catGrid; }
  }
  function findPath(from, to) {
    const s = nearestOpen(...cellOf(from.x, from.z)), g = nearestOpen(...cellOf(to.x, to.z));
    if (!s || !g) return null;
    if (lineFree(from.x, from.z, to.x, to.z)) return [{ x: to.x, z: to.z }];
    run++;
    const sk = s[1] * NX + s[0], gk = g[1] * NX + g[0];
    const heap = [], push = (k, f) => { heap.push([f, k]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    const h = (k) => { const x = k % NX, z = (k / NX) | 0, dx = Math.abs(x - g[0]), dz = Math.abs(z - g[1]); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
    stamp[sk] = run; gScore[sk] = 0; came[sk] = -1; push(sk, h(sk));
    let found = false, steps = 0;
    while (heap.length && steps++ < 30000) {
      const [, k] = pop();
      if (closed[k] === run) continue;
      closed[k] = run;
      if (k === gk) { found = true; break; }
      const x = k % NX, z = (k / NX) | 0;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue;
        const nx = x + dx, nz = z + dz;
        if (isBlocked(nx, nz)) continue;
        if (dx && dz && (isBlocked(x + dx, z) || isBlocked(x, z + dz))) continue;
        const nk = nz * NX + nx, ng = gScore[k] + (dx && dz ? 1.414 : 1);
        if (stamp[nk] !== run || ng < gScore[nk]) { stamp[nk] = run; gScore[nk] = ng; came[nk] = k; push(nk, ng + h(nk)); }
      }
    }
    if (!found) return null;
    const cells = [];
    for (let k = gk; k !== -1; k = came[k]) cells.push({ x: GX0 + ((k % NX) + 0.5) * CS, z: GZ0 + (((k / NX) | 0) + 0.5) * CS });
    cells.reverse();
    cells[cells.length - 1] = { x: to.x, z: to.z };
    // string-pull: keep only the corners we need
    const out = [];
    let cur = { x: from.x, z: from.z }, i = 0;
    while (i < cells.length) {
      let j = cells.length - 1;
      while (j > i && !lineFree(cur.x, cur.z, cells[j].x, cells[j].z)) j--;
      out.push(cells[j]); cur = cells[j]; i = j + 1;
    }
    return out;
  }
  function randomIn(area, r = 0.2) {
    const a = AREAS[area];
    for (let k = 0; k < 30; k++) {
      const p = { x: a.x0 + 0.4 + Math.random() * (a.x1 - a.x0 - 0.8), z: a.z0 + 0.4 + Math.random() * (a.z1 - a.z0 - 0.8) };
      if (free(p, r, true)) return p;
    }
    return null;
  }

  // perches: find a floor spot next to each one to jump from
  const nearestFree = (x, z, room, strict) => {
    for (let rad = 0.22; rad <= 1.5; rad += 0.07) {
      for (let k = 0; k < 24; k++) {
        const a = (k / 24) * Math.PI * 2, q = { x: x + Math.cos(a) * rad, z: z + Math.sin(a) * rad };
        if (roomAt(q.x, q.z) !== room) continue;
        if (free(q, 0.2, strict)) return q;
      }
    }
    return null;
  };
  for (const p of info.perches) {
    const room = roomAt(p.x, p.z);
    const q = nearestFree(p.x, p.z, room, true) || nearestFree(p.x, p.z, room, false) || { x: p.x, z: p.z };
    p.ax = q.x; p.az = q.z; p.room = room;
  }
  // windows cats can climb through from outside
  const winEntries = [];
  for (const w of info.windows) {
    const out = { x: w.x + w.nx * 0.65, z: w.z + w.nz * 0.65 };
    if (!free(out, 0.2)) continue;
    let ins = null;
    for (let d = 0.5; d < 1.6 && !ins; d += 0.1) { const q = { x: w.x - w.nx * d, z: w.z - w.nz * d }; if (free(q, 0.2, true)) ins = q; }
    if (ins) winEntries.push({ ...w, out, in: ins, zone: roomAt(out.x, out.z) });
  }

  // ---------------------------------------------------------------- daylight
  const sunDir = new THREE.Vector3();
  function setDaylight({ hemi, sun, scene: sc, hr, f, phase = 0 }) {
    const a = ((hr - 6) / 12) * Math.PI;                 // 6:00 east horizon -> 18:00 west
    sunDir.set(Math.cos(a) * 40, Math.sin(a) * 45 + 3, -12);
    sun.position.copy(sunDir);
    moon.position.set(-Math.cos(a) * 120, Math.max(18, -Math.sin(a) * 110), -60);
    moon.visible = moonHalo.visible = f < 0.35;
    const lit = (1 + Math.cos(phase * Math.PI * 2)) / 2;   // how much of the moon is bright
    moonU.uPhase.value = phase;
    const dusk = Math.max(0, 1 - Math.abs(f - 0.3) * 4);  // orange tint at dusk/dawn
    const night = 1 - f;
    sc.background.setRGB(0.03 + 0.5 * f + 0.35 * dusk, 0.05 + 0.62 * f + 0.1 * dusk, 0.13 + 0.72 * f - 0.05 * dusk);
    if (sc.fog) sc.fog.color.copy(sc.background);
    moonU.uSky.value.copy(sc.background);
    moonHalo.position.copy(moon.position).multiplyScalar(1.03); moonHalo.material.opacity = lit * lit * Math.min(1, (0.35 - f) * 5);
    stars.material.opacity = Math.max(0, (0.55 - f) * 2);
    sun.color.setRGB(1, 0.86 + 0.14 * f - 0.2 * dusk, 0.75 + 0.25 * f - 0.3 * dusk);
    sun.intensity = 1.25 * Math.max(0, f - 0.12) + 0.08;
    if (f < 0.1) { sun.position.copy(moon.position); sun.color.setRGB(0.62, 0.74, 1); sun.intensity = 0.06 + 0.2 * lit; }   // moonlight
    hemi.intensity = 0.12 + 0.95 * f;
    hemi.color.setRGB(0.55 + 0.45 * f, 0.6 + 0.35 * f, 0.85 + 0.03 * f);
    sc.environmentIntensity = 0.06 + 0.38 * f;
    for (const l of pls) {
      if (l.userData.group === 'in') l.intensity = l.userData.base * (1.25 - 0.55 * f);
      else l.intensity = l.userData.base * Math.max(0, Math.min(1, (0.5 - f) * 3));
    }
    mats.LampHead.emissiveIntensity = 0.2 + 2.5 * Math.max(0, Math.min(1, (0.5 - f) * 3));
    mats.NeighborWin.emissiveIntensity = 1.4 * Math.max(0, Math.min(1, (0.55 - f) * 3));
    mats.Glass.opacity = 0.18 + 0.12 * night;
  }

  return {
    frames: info.frames ?? [], seats: info.seats ?? [], plants: info.plants ?? [], laptop: info.laptop, tv: info.tv,
    house, info, mats, ceiling, hideInMap, lights: pls, setBowl, roomAt, inHouse, path, collide, free, passable, randomIn,
    doors, doorOpen, setDoor, updateDoors, setDaylight, winEntries, AREAS,
    perches: info.perches, bowl: info.bowl, tray: info.tray, carrier: info.carrier, spawn: info.spawn,
    paperSpot: info.paperSpot, graveSlots: info.graveSlots, birdbath: BIRDBATH, road: ROAD, lot: LOT, H,
  };
}
