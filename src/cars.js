// Street cars: a saloon, a hatchback and an SUV, shaped from side profiles. They face +x, about 3.8 m by 1.66 m.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const std = (color, roughness, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
const glass = std(0x0e1822, 0.03, { metalness: 0.35, transparent: true, opacity: 0.9, envMapIntensity: 6, depthWrite: false });
const rubber = std(0x17171a, 0.9), trim = std(0x1c1d21, 0.55), alloy = std(0xd4d8de, 0.28, { metalness: 0.9 }), chrome = std(0xf0f2f5, 0.1, { metalness: 1 }),
  seat = std(0x2a2a30, 0.9), plate = std(0xf2f2ea, 0.5), driverSkin = std(0xc99574, 0.7), driverTop = std(0x46586e, 0.9);
const head = std(0xf4f6f8, 0.08, { emissive: 0xfff2c0, emissiveIntensity: 0.3, metalness: 0.3 });
const tail = std(0x8e1418, 0.15, { emissive: 0xff2a2a, emissiveIntensity: 0.3 });
export function carLights(k) { head.emissiveIntensity = k; tail.emissiveIntensity = k * 0.6; }

// outlines (x forward, y up): belt = top of the painted body, roof = the glasshouse from screen base to rear base
const STYLES = [
  { belt: [[1.9, 0.56], [1.84, 0.75], [1.55, 0.83], [0.88, 0.93], [-1.18, 0.97], [-1.8, 0.94], [-1.9, 0.82]], roof: [[0.9, 0.92], [0.3, 1.39], [-0.1, 1.45], [-0.75, 1.42], [-1.33, 0.96]], pillar: -0.34 },
  { belt: [[1.9, 0.56], [1.83, 0.76], [1.5, 0.85], [0.95, 0.94], [-1.6, 1.0], [-1.86, 0.96], [-1.9, 0.82]], roof: [[0.97, 0.93], [0.38, 1.42], [-0.1, 1.49], [-1.4, 1.45], [-1.82, 0.98]], pillar: -0.38 },
  { belt: [[1.9, 0.66], [1.86, 0.9], [1.6, 0.98], [0.9, 1.07], [-1.7, 1.12], [-1.88, 1.08], [-1.9, 0.9]], roof: [[0.93, 1.06], [0.5, 1.6], [0.1, 1.68], [-1.55, 1.66], [-1.84, 1.1]], pillar: -0.42 },
];
const AXLE = 1.23, WR = 0.34;

/** extrude a side outline across the car's width, with rounded edges; squeeze(y) narrows it higher up */
function slab(shape, width, bevel, squeeze) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 5, curveSegments: 20, steps: 1 });
  g.translate(0, 0, -(width - bevel * 2) / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    // nose and tail are a little narrower than the middle
    p.setZ(i, p.getZ(i) * (1 - 0.1 * Math.pow(Math.abs(x) / 1.9, 6)) * (squeeze ? squeeze(y) : 1 - 0.06 * Math.max(0, 0.5 - y)));
  }
  g.computeVertexNormals();
  return g;
}

const cache = new Map();
function geometries(kind) {
  if (cache.has(kind)) return cache.get(kind);
  const S = STYLES[kind], beltY = S.roof[0][1];
  const body = new THREE.Shape();
  body.moveTo(-1.9, 0.42); body.quadraticCurveTo(-1.9, 0.27, -1.72, 0.27);
  for (const x of [-AXLE, AXLE]) { body.lineTo(x - 0.42, 0.27); body.absarc(x, WR, 0.42, Math.PI + 0.17, -0.17, true); }
  body.lineTo(1.72, 0.27); body.quadraticCurveTo(1.9, 0.27, 1.9, 0.42);
  S.belt.forEach(([x, y]) => body.lineTo(x, y));
  body.closePath();
  const tumble = (y) => 1 - 0.24 * Math.max(0, y - beltY) / 0.6;
  const house = new THREE.Shape();
  S.roof.forEach(([x, y], i) => (i ? house.lineTo(x, y) : house.moveTo(x, y)));
  house.closePath();
  // painted roof: a thin cap following the top of the glass
  const [, b, c, d] = S.roof;
  const cap = new THREE.Shape();
  cap.moveTo(b[0] + 0.02, b[1] - 0.025); cap.quadraticCurveTo(c[0], c[1] + 0.035, d[0] - 0.02, d[1] - 0.005);
  cap.lineTo(d[0], d[1] - 0.06); cap.quadraticCurveTo(c[0], c[1] - 0.04, b[0], b[1] - 0.085); cap.closePath();

  // pillars run up the outside of the glass
  const pillars = [];
  const bar = (x0, y0, x1, y1, w) => {
    for (const s of [-1, 1]) {
      const curve = new THREE.LineCurve3(new THREE.Vector3(x0, y0, s * 0.735 * tumble(y0)), new THREE.Vector3(x1, y1, s * 0.735 * tumble(y1)));
      pillars.push(new THREE.TubeGeometry(curve, 1, w, 6));
    }
  };
  const [a, , , , e] = S.roof;
  bar(a[0], a[1], b[0], b[1], 0.027); bar(d[0], d[1], e[0], e[1], 0.042); bar(S.pillar, beltY, S.pillar - 0.03, c[1] - 0.04, 0.032); bar(b[0], b[1], d[0], d[1], 0.024);
  const G = {
    body: slab(body, 1.66, 0.12),
    glass: slab(house, 1.48, 0.07, tumble),
    cap: slab(cap, 1.46, 0.05, tumble),
    pillars: mergeGeometries(pillars),
    beltY,
  };
  cache.set(kind, G);
  return G;
}

// one wheel: tyre, dished alloy with five twin spokes, and a hub
let wheelGeo = null;
function wheelGeometries() {
  if (wheelGeo) return wheelGeo;
  const tyre = new THREE.LatheGeometry([[0.215, -0.1], [0.3, -0.115], [0.333, -0.09], [0.34, -0.05], [0.34, 0.05], [0.333, 0.09], [0.3, 0.115], [0.215, 0.1]].map(([r, y]) => new THREE.Vector2(r, y)), 36).rotateX(Math.PI / 2);
  const metal = [new THREE.TorusGeometry(0.215, 0.016, 8, 36).translate(0, 0, 0.098), new THREE.CylinderGeometry(0.06, 0.07, 0.04, 16).rotateX(Math.PI / 2).translate(0, 0, 0.09)];
  for (let i = 0; i < 5; i++) for (const off of [-0.13, 0.13]) metal.push(new THREE.BoxGeometry(0.022, 0.17, 0.022).translate(0, 0.128, 0.082).rotateZ(i * Math.PI * 0.4 + off));
  const back = new THREE.CircleGeometry(0.215, 32).translate(0, 0, 0.055);
  wheelGeo = { tyre, metal: mergeGeometries(metal.map((g) => g.toNonIndexed())), back };
  return wheelGeo;
}

export function buildCar(colour, kind) {
  const g = new THREE.Group(), G = geometries(kind);
  const paint = new THREE.MeshPhysicalMaterial({ color: colour, roughness: 0.32, metalness: 0.45, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.3 });
  const add = (geo, mat, x = 0, y = 0, z = 0, parent = g) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); parent.add(o); return o; };
  const box = (w, h, d, mat, x, y, z, r = 0.02) => add(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.2, h / 2.2, d / 2.2)), mat, x, y, z);
  add(G.body, paint); add(G.glass, glass).renderOrder = 2; add(G.cap, paint); add(G.pillars, paint);
  // inside: seats, dashboard and whoever's driving
  const low = G.beltY - 0.04;
  const [screenBase, , , , rearBase] = STYLES[kind].roof;
  box(screenBase[0] - rearBase[0], 0.03, 1.36, trim, (screenBase[0] + rearBase[0]) / 2, G.beltY + 0.035, 0, 0.01);   // the dark of the cabin
  for (const z of [-0.33, 0.33]) for (const x of [-0.12, -0.95]) box(0.14, 0.42, 0.42, seat, x - 0.1, low + 0.12, z, 0.06);
  box(0.25, 0.1, 1.3, trim, 0.68, low + 0.03, 0);
  add(new THREE.CapsuleGeometry(0.13, 0.18, 6, 16), driverTop, 0, low + 0.1, 0.34).scale.set(0.8, 1, 1.25);
  add(new THREE.SphereGeometry(0.11, 20, 16), driverSkin, 0.04, low + 0.34, 0.34).scale.set(0.95, 1.12, 0.9);
  add(new THREE.SphereGeometry(0.115, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), trim, 0.02, low + 0.37, 0.34).rotation.z = 0.35;
  add(new THREE.TorusGeometry(0.13, 0.017, 8, 28), trim, 0.42, low + 0.08, 0.34).rotation.set(0, Math.PI / 2, 0);

  // nose and tail
  const front = G.beltY - 0.92;   // the SUV's face sits higher
  for (const z of [-0.55, 0.55]) {
    box(0.07, 0.11, 0.34, head, 1.865, 0.66 + front, z, 0.03);
    box(0.07, 0.13, 0.32, tail, -1.87, 0.76 + front, z, 0.03);
  }
  box(0.06, 0.15, 0.6, trim, 1.875, 0.62 + front, 0);
  for (const y of [0.585, 0.625, 0.665]) box(0.03, 0.012, 0.56, chrome, 1.905, y + front, 0, 0.004);
  box(0.1, 0.14, 1.36, trim, 1.855, 0.4, 0, 0.05); box(0.1, 0.14, 1.36, trim, -1.855, 0.4, 0, 0.05);
  box(0.02, 0.1, 0.36, plate, 1.912, 0.43, 0, 0.004); box(0.02, 0.1, 0.36, plate, -1.912, 0.5, 0, 0.004);
  // sides: sill, door gaps, handles, mirrors, window line
  for (const s of [-1, 1]) {
    box(1.56, 0.1, 0.04, trim, 0, 0.31, s * 0.8);
    for (const x of [0.86, S_pillar(kind), -1.02]) box(0.012, G.beltY - 0.46, 0.008, trim, x, (G.beltY + 0.34) / 2, s * 0.829, 0.002);
    for (const x of [0.06, -0.82]) box(0.15, 0.028, 0.03, chrome, x, G.beltY - 0.13, s * 0.836, 0.012);
    box(2.2, 0.022, 0.02, chrome, -0.2, G.beltY + 0.008, s * 0.748, 0.008);
    box(0.06, 0.04, 0.14, trim, 0.8, G.beltY + 0.03, s * 0.83);
    box(0.13, 0.12, 0.2, paint, 0.78, G.beltY + 0.09, s * 0.93, 0.05);
    box(0.01, 0.085, 0.16, chrome, 0.71, G.beltY + 0.09, s * 0.93, 0.004);
  }
  // wheels: each one spins about its own axle
  const W = wheelGeometries(), wheels = [];
  for (const x of [AXLE, -AXLE]) for (const s of [-1, 1]) {
    const hold = new THREE.Group(); hold.position.set(x, WR, s * 0.72); hold.rotation.y = s > 0 ? 0 : Math.PI; g.add(hold);
    const w = new THREE.Group(); hold.add(w);
    add(W.tyre, rubber, 0, 0, 0, w); add(W.metal, alloy, 0, 0, 0, w); add(W.back, trim, 0, 0, 0, w);
    wheels.push(s > 0 ? w : { rotation: { set z(v) { w.rotation.z = -v; }, get z() { return -w.rotation.z; } } });
    box(0.8, 0.34, 0.05, trim, x, 0.52, s * 0.52);   // inside the arch
  }
  g.userData.wheels = wheels;
  return g;
}
const S_pillar = (kind) => STYLES[kind].pillar;
