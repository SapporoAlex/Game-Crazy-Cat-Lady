// Building blocks for believable people: sculpted heads, strand hair, lofted limbs and clothes, jointed hands.
// Everything faces -z, like the camera at rotation 0. Used by lady.js and people.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { fabric } from './textures.js';

let weave = null;
const weaveMap = () => {
  if (!weave) { weave = fabric().normalMap; weave.repeat.set(7, 7); }
  return weave;
};
export const std = (color, roughness = 0.8, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
export const cloth = (color, extra = {}) => std(color, 0.92, { normalMap: weaveMap(), normalScale: new THREE.Vector2(0.8, 0.8), ...extra });
export const skinMat = (color) => std(color, 0.62);

export function add(parent, geo, mat, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o;
}
export function group(parent, x = 0, y = 0, z = 0) { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; }
const part = (g) => { g.userData.part = true; return g; };   // never moves on its own

// ------------------------------------------------------------------ lofted shapes
const catmull = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

/** a smooth tube through elliptical cross-sections [y, rx, rz, cz, cx]; folds = pleats in a skirt */
export function loft(sections, { seg = 28, sub = 4, folds = 0, depth = 0 } = {}) {
  const S = sections.map(([y, rx, rz = rx, cz = 0, cx = 0]) => [y, rx, rz, cz, cx]).sort((a, b) => a[0] - b[0]);
  const rings = [];
  const P = (i) => S[Math.max(0, Math.min(S.length - 1, i))];
  for (let i = 0; i < S.length - 1; i++) for (let k = 0; k < sub; k++) {
    const t = k / sub;
    rings.push([0, 1, 2, 3, 4].map((n) => catmull(P(i - 1)[n], P(i)[n], P(i + 1)[n], P(i + 2)[n], t)));
  }
  rings.push(S[S.length - 1]);
  // rounded-off ends
  const lo = rings[0], hi = rings[rings.length - 1];
  rings.unshift([lo[0] - Math.min(lo[1], lo[2]) * 0.3, lo[1] * 0.04, lo[2] * 0.04, lo[3], lo[4]]);
  rings.push([hi[0] + Math.min(hi[1], hi[2]) * 0.3, hi[1] * 0.04, hi[2] * 0.04, hi[3], hi[4]]);
  const pos = [], uv = [], idx = [], n = seg + 1, H0 = rings[0][0], H1 = rings[rings.length - 1][0];
  rings.forEach(([y, rx, rz, cz, cx]) => {
    const fold = folds ? depth * Math.max(0, (H1 - y) / (H1 - H0)) : 0;
    for (let j = 0; j <= seg; j++) {
      const th = (j / seg) * Math.PI * 2, f = 1 + fold * Math.sin(th * folds + Math.sin(th * 3) * 1.4);
      pos.push(cx + rx * f * Math.sin(th), y, cz + rz * f * Math.cos(th));
      uv.push(th * (rx + rz) / 2, y);
    }
  });
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < seg; j++) {
    const a = i * n + j, b = a + 1, c = a + n, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(idx);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  const N = g.attributes.normal, v = new THREE.Vector3();
  for (let i = 0; i < rings.length; i++) {   // no crease down the seam
    const a = i * n, b = a + seg;
    v.set(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize();
    N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z);
  }
  return g;
}

// ------------------------------------------------------------------ head
const gauss = (x, w) => Math.exp(-(x * x) / (w * w));
const RX = 0.079, RY = 0.112, RZ = 0.096, CY = 0.045;   // skull half-sizes and the height of its centre

/** point on the face/skull in direction (nx, ny, nz) from the centre of the head */
function skull(nx, ny, nz, o) {
  let x = nx * RX, y = ny * RY, z = nz * RZ;
  const front = Math.max(0, -nz);
  if (ny < 0) x *= 1 - (o.jaw ?? 0.3) * Math.pow(-ny, 2.2);                 // jaw narrows to the chin
  if (nz > 0 && ny < -0.15) z *= 1 - 0.5 * Math.min(1, (-ny - 0.15));      // nape of the neck
  if (nz < 0) z *= 0.95;
  const ax = Math.abs(x);
  z += front * 0.011 * gauss(ax - 0.031, 0.014) * gauss(y - 0.016, 0.012);  // eye sockets
  z -= front * 0.004 * gauss(ax - 0.028, 0.026) * gauss(y - 0.034, 0.008);  // brow
  z -= front * 0.0035 * gauss(ax - 0.042, 0.018) * gauss(y + 0.012, 0.018); // cheekbones
  // nose: bridge running down to a rounded tip and nostrils
  const bridge = y > -0.022 ? Math.max(0, Math.min(1, (0.022 - y) / 0.044)) : gauss(y + 0.022, 0.006);
  z -= front * (o.nose ?? 0.021) * bridge * gauss(x, 0.0075 + 0.004 * bridge);
  z -= front * 0.006 * gauss(ax - 0.01, 0.005) * gauss(y + 0.022, 0.006);
  z -= front * 0.0045 * gauss(x, 0.019) * (gauss(y + 0.043, 0.004) + gauss(y + 0.052, 0.0045));   // lips
  z += front * 0.003 * gauss(x, 0.021) * gauss(y + 0.0475, 0.002);          // the line between them
  z -= front * 0.008 * gauss(x, 0.022) * gauss(y + 0.085, 0.017);           // chin
  return [x, y + CY, z];
}

/** the triangles of a head where keep(nx, ny, nz) holds, pushed out a little: hairline, mask, beard, hat */
function shell(head, keep, off) {
  const p = head.geometry.attributes.position, N = head.geometry.attributes.normal, dir = head.dirs, idx = head.geometry.index.array, out = [], nrm = [];
  for (let i = 0; i < idx.length; i += 3) {
    const tri = [idx[i], idx[i + 1], idx[i + 2]];
    if (!tri.every((v) => keep(dir[v * 3], dir[v * 3 + 1], dir[v * 3 + 2]))) continue;
    for (const v of tri) {
      out.push(p.getX(v) + N.getX(v) * off, p.getY(v) + N.getY(v) * off, p.getZ(v) + N.getZ(v) * off);
      nrm.push(N.getX(v), N.getY(v), N.getZ(v));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  return g;
}

function headGeometry(o) {
  const g = new THREE.SphereGeometry(1, 120, 90), p = g.attributes.position, dirs = new Float32Array(p.array);
  const col = new Float32Array(p.count * 3);
  const skin = new THREE.Color(o.skin), lip = skin.clone().lerp(new THREE.Color(o.lips ?? 0xa84a52), 0.62), rose = skin.clone().lerp(new THREE.Color(0xc4554c), 0.45), shade = skin.clone().multiplyScalar(0.72), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = skull(dirs[i * 3], dirs[i * 3 + 1], dirs[i * 3 + 2], o);
    p.setXYZ(i, x, y, z);
    const h = y - CY, ax = Math.abs(x), f = z < 0 ? 1 : 0;
    c.copy(skin)
      .lerp(rose, f * 0.55 * gauss(ax - 0.043, 0.018) * gauss(h + 0.02, 0.018))
      .lerp(rose, f * 0.35 * gauss(x, 0.012) * gauss(h + 0.02, 0.01))
      .lerp(shade, f * 0.45 * gauss(ax - 0.031, 0.013) * gauss(h - 0.016, 0.01))
      .lerp(lip, f * Math.min(1, 1.3 * gauss(x * x * x * x, 0.021 ** 4) * gauss(h + 0.0475, 0.0075)))
      .lerp(shade, f * 0.6 * gauss(x, 0.02) * gauss(h + 0.0475, 0.0018));
    if (o.old) c.multiplyScalar(1 - 0.16 * f * (gauss(ax - 0.022, 0.003) * gauss(h + 0.038, 0.016) + gauss(h - 0.06, 0.0016) * gauss(x, 0.04) + gauss(h - 0.072, 0.0016) * gauss(x, 0.035) + gauss(ax - 0.052, 0.008) * gauss(h - 0.012, 0.0016)));
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return { geometry: g, dirs };
}

/** adds a face and skull to `parent`; returns helpers for hair and the like, and where the eyes are */
export function makeHead(parent, o) {
  const H = headGeometry(o);
  add(parent, H.geometry, std(0xffffff, 0.6, { vertexColors: true }));
  const P = H.geometry.attributes.position;
  const surfaceZ = (x, y) => { let best = 0, d = 1e9; for (let i = 0; i < P.count; i++) { if (P.getZ(i) > 0) continue; const e = (P.getX(i) - x) ** 2 + (P.getY(i) - y) ** 2; if (e < d) { d = e; best = P.getZ(i); } } return best; };
  const white = std(0xece7e2, 0.25), iris = std(o.eyes ?? 0x4a3222, 0.12), black = std(0x0b0808, 0.1), lid = skinMat(new THREE.Color(o.skin).multiplyScalar(0.9)), brow = std(o.brow ?? o.hair, 0.8);
  const ey = CY + 0.016, ez = surfaceZ(0.031, ey) + 0.0085, eyes = [];
  for (const s of [-1, 1]) {
    const x = s * 0.031;
    eyes.push(new THREE.Vector3(x, ey, ez - 0.012));
    add(parent, new THREE.SphereGeometry(0.0118, 16, 12), white, x, ey, ez).scale.set(1.12, 0.82, 1);
    add(parent, new THREE.SphereGeometry(0.0058, 14, 10), iris, x * 0.97, ey, ez - 0.0098).scale.z = 0.4;
    add(parent, new THREE.SphereGeometry(0.0027, 10, 8), black, x * 0.97, ey, ez - 0.0118).scale.z = 0.4;
    add(parent, new THREE.SphereGeometry(0.0022 * 0.4, 6, 4), std(0xffffff, 0.3, { emissive: 0xffffff }), x * 0.97 + 0.0018, ey + 0.0018, ez - 0.0126);
    // lids: upper and lower shells over the eyeball
    const up = add(parent, new THREE.SphereGeometry(0.0128, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.34), lid, x, ey, ez);
    up.scale.set(1.14, 0.92, 1.04); up.rotation.x = -0.34;
    const dn = add(parent, new THREE.SphereGeometry(0.0126, 16, 6, 0, Math.PI * 2, Math.PI * 0.74, Math.PI * 0.26), lid, x, ey, ez);
    dn.scale.set(1.14, 0.92, 1.04); dn.rotation.x = 0.28;
    // eyebrow
    const pts = [-0.018, -0.006, 0.006, 0.016].map((dx, i) => { const bx = x + s * dx, by = CY + 0.036 + [0, 0.0035, 0.004, 0.0005][i]; return new THREE.Vector3(bx, by, surfaceZ(bx, by) - 0.001); });
    add(parent, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, o.old ? 0.0013 : 0.0019, 6), brow);
    // ear
    const ear = part(group(parent, s * RX * 0.985, CY - 0.002, 0.006)); ear.rotation.y = s * 0.42;
    const sk = skinMat(o.skin);
    add(ear, new THREE.SphereGeometry(0.02, 14, 10), sk).scale.set(0.3, 1.25, 0.8);
    add(ear, new THREE.TorusGeometry(0.017, 0.0045, 8, 20, Math.PI * 1.6), sk, s * 0.005, 0.002, 0).rotation.set(0, Math.PI / 2, -Math.PI * 0.55);
  }
  return { eyes, surfaceZ, shell: (keep, off, mat) => add(parent, shell(H, keep, off), mat) };
}

// ------------------------------------------------------------------ hair
/** ribbons of hair grown over the scalp. style: short | long | wild | tail | bun */
export function makeHair(parent, head, { color, style = 'short', seed = 1, under: below = 1 }) {
  let s = (seed * 7919 + 11) % 2147483647; const rr = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const mat = std(color, 0.55, { side: THREE.DoubleSide });
  const under = std(new THREE.Color(color).multiplyScalar(0.8), 0.75);
  const scalp = (nx, ny, nz) => ny > -0.5 && (nz > 0.45 || ny > 0.12) && !(nz < -0.25 && ny < 0.66);
  head.shell((x, y, z) => scalp(x, y, z) && y <= below - z * 0.3, 0.0035, under);
  const N = { short: 1100, long: 1000, wild: 2000, tail: 800, bun: 700 }[style];
  const pos = [], nrm = [], idx = [];
  const C = new THREE.Vector3(0, CY, 0), p = new THREE.Vector3(), d = new THREE.Vector3(), n = new THREE.Vector3(), side = new THREE.Vector3(), flow = new THREE.Vector3();
  let made = 0;
  for (let tries = 0; made < N && tries < N * 4; tries++) {
    const u = rr() * 2 - 1, a = rr() * Math.PI * 2, q = Math.sqrt(1 - u * u), nx = Math.cos(a) * q, ny = u, nz = Math.sin(a) * q;
    if (!scalp(nx, ny, nz) || ny > below - nz * 0.3) continue;   // nothing poking through a hat
    made++;
    p.set(...skull(nx, ny, nz, {}));
    n.set(nx / RX, ny / RY, nz / RZ).normalize();
    p.addScaledVector(n, 0.003);
    const len = style === 'long' ? 0.14 + rr() * 0.12 : style === 'wild' ? 0.05 + rr() * 0.085 : style === 'short' ? 0.03 + rr() * 0.025 : 0.05 + rr() * 0.03;
    const segs = style === 'long' || style === 'wild' ? 8 : 4, ds = len / segs, w = 0.0016 + rr() * 0.0012, ph = rr() * 6.28;
    // which way it's combed
    if (style === 'short') flow.set(nx * 0.3, -0.5 + ny * 0.2, ny > 0.6 ? -0.9 : 0.4);
    else if (style === 'long') flow.set(Math.sign(nx || 1) * 0.5, -0.7, 0.55);
    else if (style === 'wild') flow.set(nx + (rr() - 0.5), ny * 0.6 + (rr() - 0.4), nz + (rr() - 0.5));
    else flow.set(-nx * 0.4, style === 'bun' ? 0.3 - ny : -0.2 - ny * 0.3, 1);
    flow.addScaledVector(n, -flow.dot(n)).normalize();
    d.copy(flow).addScaledVector(n, style === 'wild' ? 0.34 : 0.04).normalize();
    const base = pos.length / 3;
    for (let i = 0; i <= segs; i++) {
      n.copy(p).sub(C).set(n.x / RX ** 2, n.y / RY ** 2, n.z / RZ ** 2).normalize();
      side.crossVectors(d, n).normalize().multiplyScalar(w * (1 - (i / segs) * 0.85));
      pos.push(p.x - side.x, p.y - side.y, p.z - side.z, p.x + side.x, p.y + side.y, p.z + side.z);
      nrm.push(n.x, n.y, n.z, n.x, n.y, n.z);
      if (i < segs) { const k = base + i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      if (style === 'long') d.y -= 0.34;
      if (style === 'wild') { d.x += Math.sin(ph + i * 1.9) * 0.45; d.z += Math.cos(ph + i * 1.9) * 0.45; d.y -= 0.06; }
      d.normalize();
      p.addScaledVector(d, ds);
      // never back inside the head
      const ex = p.x / (RX * 1.05), ey = (p.y - CY) / (RY * 1.04), ez = p.z / (RZ * 1.05), k = Math.hypot(ex, ey, ez);
      if (k < 1) { p.x /= k; p.y = CY + (p.y - CY) / k; p.z /= k; }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(idx);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  add(parent, g, mat);
  if (style === 'bun') add(parent, new THREE.SphereGeometry(0.042, 24, 18), mat, 0, CY + 0.075, 0.08);
  if (style === 'tail') add(parent, loft([[-0.2, 0.006, 0.006, 0.135], [-0.1, 0.028, 0.024, 0.14], [0.01, 0.03, 0.026, 0.125], [0.06, 0.018, 0.018, 0.092]], { seg: 14, folds: 7, depth: 0.12 }), mat);
}

// ------------------------------------------------------------------ hands, arms, legs
/** a relaxed hand hanging from the wrist (at the group's origin); side -1 left, 1 right */
export function makeHandShape(parent, side, mat) {
  add(parent, loft([[-0.075, 0.014, 0.03], [-0.045, 0.0165, 0.036], [-0.012, 0.017, 0.028], [0.006, 0.019, 0.023]], { seg: 14, sub: 2 }), mat);
  [-0.022, -0.0075, 0.0075, 0.021].forEach((z, i) => {
    const len = [0.038, 0.045, 0.042, 0.031][i];
    const a = part(group(parent, 0, -0.07, z)); a.rotation.z = -side * 0.22;
    add(a, new THREE.CapsuleGeometry(0.0074, len * 0.5, 4, 8), mat, 0, -len * 0.25, 0);
    const b = part(group(a, 0, -len * 0.52, 0)); b.rotation.z = -side * 0.45;
    add(b, new THREE.CapsuleGeometry(0.0067, len * 0.42, 4, 8), mat, 0, -len * 0.24, 0);
  });
  const t = part(group(parent, -side * 0.006, -0.018, -0.028)); t.rotation.set(0.55, 0, -side * 0.12);
  add(t, new THREE.CapsuleGeometry(0.0095, 0.036, 4, 8), mat, 0, -0.022, 0);
}

/** make a joint bend by itself, depending on how far the limb above it has swung */
function hinge(joint, bend) {
  joint.updateMatrixWorld = function (force) { this.rotation.x = bend(this.parent.rotation.x); THREE.Object3D.prototype.updateMatrixWorld.call(this, force); };
}

/** an arm on the shoulder pivot `a`. Returns the forearm joint; the wrist is at y = -fore.wrist inside it */
export function makeArm(a, side, { upper = 0.22, fore = 0.2, r = 0.047, sleeve, forearm = sleeve, hand, cuff }) {
  add(a, loft([[0.022, r * 0.4], [-0.015, r * 0.88], [-upper * 0.55, r * 0.82], [-upper, r * 0.72]], { seg: 18 }), sleeve);
  const f = group(a, 0, -upper, 0);
  add(f, loft([[0.022, r * 0.66], [-fore * 0.28, r * 0.72], [-fore * 0.72, r * 0.56], [-fore, forearm === sleeve ? r * 0.55 : r * 0.42]], { seg: 18 }), forearm);
  if (cuff) add(f, new THREE.TorusGeometry(r * 0.55, 0.007, 8, 20), cuff, 0, -fore + 0.004, 0).rotation.x = Math.PI / 2;
  const h = part(group(f, 0, -fore - 0.004, 0));
  makeHandShape(h, side, hand);
  hinge(f, (x) => 0.14 + Math.max(0, x) * 0.42);
  f.wrist = fore;
  return f;
}

/** a leg on the hip pivot `l` (hip height 0.78), with a knee that bends as it swings back */
export function makeLeg(l, { thigh = 0.39, shin = 0.36, upper, lower = upper, shoe, sole }) {
  add(l, loft([[0.05, 0.07, 0.078], [-0.08, 0.075, 0.08], [-thigh * 0.65, 0.058, 0.06], [-thigh, 0.048, 0.05]], { seg: 20 }), upper);
  const k = group(l, 0, -thigh, 0);
  add(k, loft([[0.012, 0.048, 0.05], [-shin * 0.3, 0.049, 0.054, 0.008], [-shin * 0.72, 0.037, 0.038, 0.004], [-shin, lower === upper ? 0.042 : 0.03]], { seg: 20 }), lower);
  const foot = part(group(k, 0, -shin, 0));
  add(foot, new THREE.CapsuleGeometry(0.046, 0.12, 6, 16).rotateX(Math.PI / 2), shoe, 0, -0.004, -0.038).scale.set(1, 0.74, 1);
  add(foot, new THREE.CapsuleGeometry(0.048, 0.124, 2, 16).rotateX(Math.PI / 2), sole, 0, -0.027, -0.038).scale.set(1.02, 0.24, 1.01);
  hinge(k, (x) => -0.05 - Math.max(0, -x) * 1.1);
}

// ------------------------------------------------------------------ fewer draw calls
/** merge the meshes that share a material and a joint into one */
export function weld(root) {
  // small static groups (fingers, ears, feet) are folded into the joint that carries them
  const flatten = (g) => {
    for (const c of [...g.children]) {
      if (!c.isGroup) continue;
      flatten(c);
      if (!c.userData.part) continue;
      c.updateMatrix();
      for (const m of [...c.children]) { if (!m.isMesh) continue; m.updateMatrix(); m.applyMatrix4(c.matrix); g.add(m); }
      if (!c.children.length) g.remove(c);
    }
  };
  flatten(root);
  const groups = [];
  root.traverse((o) => { if (!o.isMesh) groups.push(o); });
  for (const g of groups) {
    const by = new Map();
    for (const m of g.children) if (m.isMesh && !m.userData.keep) (by.get(m.material) ?? by.set(m.material, []).get(m.material)).push(m);
    for (const [mat, list] of by) {
      if (list.length < 2) continue;
      const geos = list.map((m) => {
        m.updateMatrix();
        const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
        for (const k of Object.keys(geo.attributes)) if (!['position', 'normal'].concat(mat.vertexColors ? ['color'] : [], mat.normalMap ? ['uv'] : []).includes(k)) geo.deleteAttribute(k);
        if (mat.normalMap && !geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
        return geo.applyMatrix4(m.matrix);
      });
      list.forEach((m) => { g.remove(m); m.geometry.dispose(); });
      add(g, mergeGeometries(geos, false), mat);
    }
  }
}
