// Tiny static-scene builder: boxes / cylinders / ellipsoids are baked into one merged mesh per material.
// Game coordinates: x east, y up, z south.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);

// project each triangle along its dominant axis, so texture size is the same on every object
function boxUV(geo, s) {
  const p = geo.attributes.position, uv = geo.attributes.uv;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    n.copy(c).sub(b).cross(a.clone().sub(b));
    const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
    [a, b, c].forEach((v, k) => {
      if (ax >= ay && ax >= az) uv.setXY(i + k, v.z * s, v.y * s);
      else if (ay >= az) uv.setXY(i + k, v.x * s, -v.z * s);
      else uv.setXY(i + k, v.x * s, v.y * s);
    });
  }
}

export class Builder {
  constructor(mats) {
    this.mats = mats;
    this.geos = {};          // key "mat|layer" -> geometries
    this.colliders = [];
    this.perches = [];
    this.lights = [];
    this.windows = [];
    this.extra = {};
    this.uvScale = {};       // materials textured by world position (texture repeats per metre)
    this.foliage = [];       // bushes, crowns and hedges that get real leaves
  }

  put(geo, mat, x, y, z, ry = 0, layer = '') {
    if (!this.mats[mat]) throw new Error('missing material ' + mat);
    _e.set(0, ry, 0); _q.setFromEuler(_e); _p.set(x, y, z);
    geo.applyMatrix4(_m.compose(_p, _q, _s));
    if (geo.index) geo = geo.toNonIndexed();
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const s = this.uvScale[mat];
    if (s) boxUV(geo, s);
    (this.geos[mat + '|' + layer] ??= []).push(geo);
  }

  /** axis box centred (x,z), footprint w (x) by d (z), from y0 with height h */
  box(x, z, w, d, y0, h, mat, o = {}) {
    if (mat === 'Hedge') this.foliage.push({ x, y: y0 + h / 2, z, rx: w / 2, ry: h / 2, rz: d / 2, box: true, mat });
    const bev = o.bevel ?? 0.012;
    const r = Math.min(bev, Math.min(w, d, h) * 0.45);
    const g = r > 0.002 ? new RoundedBoxGeometry(w, h, d, o.segs ?? 2, r) : new THREE.BoxGeometry(w, h, d);
    this.put(g, mat, x, y0 + h / 2, z, o.rot ?? 0, o.layer);
  }
  /** cylinder, r = bottom radius, r2 = top radius */
  cyl(x, z, r, y0, h, mat, o = {}) {
    this.put(new THREE.CylinderGeometry(o.r2 ?? r, r, h, o.seg ?? 24), mat, x, y0 + h / 2, z, 0, o.layer);
  }
  ell(x, y, z, rx, ry, rz, mat, o = {}) {
    if (mat === 'Leaf' || mat === 'Hedge') { this.foliage.push({ x, y, z, rx, ry, rz, mat }); rx *= 0.86; ry *= 0.86; rz *= 0.86; }
    const g = new THREE.SphereGeometry(1, o.seg ?? 16, o.ring ?? 10); g.scale(rx, ry, rz);
    this.put(g, mat, x, y, z, o.rot ?? 0, o.layer);
  }
  /** horizontal quad with world-space uv; down = faces downward */
  quad(x0, z0, x1, z1, y, mat, s = 1, o = {}) {
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0);
    g.rotateX(o.down ? Math.PI / 2 : -Math.PI / 2);
    g.translate((x0 + x1) / 2, y, (z0 + z1) / 2);
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) * s, -p.getZ(i) * s);
    this.put(g, mat, 0, 0, 0, 0, o.layer);
  }
  raw(geo, mat, layer = '') { this.put(geo, mat, 0, 0, 0, 0, layer); }

  solid(x, z, w, d, o = {}) {
    const rot = o.rot ?? 0, c = Math.abs(Math.cos(rot)), s = Math.abs(Math.sin(rot));
    const ew = w * c + d * s, ed = w * s + d * c;
    const col = { n: o.name ?? '', x0: x - ew / 2, x1: x + ew / 2, z0: z - ed / 2, z1: z + ed / 2, cat: !!o.cat, top: o.top ?? 1, tall: o.top === undefined };
    if (o.door) col.door = o.door;
    this.colliders.push(col);
    return col;
  }
  furn(name, x, z, w, d, y0, h, mat, o = {}) {
    this.box(x, z, w, d, y0, h, mat, o);
    if (o.collide !== false) this.solid(x, z, w, d, { rot: o.rot, cat: o.cat, top: y0 + h, name });
  }
  perch(n, x, y, z, kind = 'sit', yaw = 0, r = 0.25) { this.perches.push({ n, x, y, z, kind, yaw, r }); }
  light(x, y, z, color, i, d, group = 'in') { this.lights.push({ x, y, z, color, i, d, group }); }

  build() {
    const g = new THREE.Group();
    for (const [key, arr] of Object.entries(this.geos)) {
      const [mat, layer] = key.split('|');
      const mesh = new THREE.Mesh(mergeGeometries(arr, false), this.mats[mat]);
      mesh.name = mat; mesh.userData.layer = layer;
      g.add(mesh);
    }
    return g;
  }
}
