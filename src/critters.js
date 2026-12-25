// Rats, and the "presents" cats bring you. Rats turn up once the floor has been filthy for a couple of days,
// multiply while it stays that way, and cats hunt them. The host runs them; a co-op guest only draws them.
import * as THREE from 'three';
import { squeak } from './audio.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const FILTH = 5, DAYS = 2, MAX_RATS = 16;   // more than FILTH poops for DAYS mornings brings them in

const mat = (color, roughness = 0.85) => new THREE.MeshStandardMaterial({ color, roughness });
const M = { fur: mat(0x6e6660), belly: mat(0x9a918a), pink: mat(0xd89a9a, 0.6), eye: mat(0x0c0c0e, 0.2) };
const G_ = {
  ball: new THREE.SphereGeometry(1, 14, 10), nose: new THREE.ConeGeometry(1, 2, 10), eye: new THREE.SphereGeometry(1, 8, 6),
  tail: new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0.03, -0.09], [0.02, 0.012, -0.16], [-0.025, 0.01, -0.22], [0.01, 0.012, -0.28]].map((p) => new THREE.Vector3(...p))), 16, 0.007, 6),
};
const part = (parent, geo, m, x, y, z, sx, sy = sx, sz = sx) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = true; parent.add(o); return o; };

/** faces +z, feet at the origin; about 20 cm of rat and 20 of tail */
function makeRat() {
  const g = new THREE.Group();
  part(g, G_.ball, M.fur, 0, 0.055, 0, 0.055, 0.052, 0.1);
  part(g, G_.ball, M.belly, 0, 0.04, 0.01, 0.045, 0.035, 0.08);
  part(g, G_.ball, M.fur, 0, 0.065, 0.1, 0.038, 0.036, 0.048);
  part(g, G_.nose, M.fur, 0, 0.056, 0.15, 0.022, 0.02, 0.022).rotation.x = Math.PI / 2;
  part(g, G_.eye, M.pink, 0, 0.056, 0.172, 0.007);
  for (const s of [-1, 1]) {
    part(g, G_.ball, M.pink, s * 0.028, 0.103, 0.085, 0.022, 0.022, 0.006);
    part(g, G_.eye, M.eye, s * 0.025, 0.078, 0.128, 0.007);
    for (const z of [-0.05, 0.06]) part(g, G_.ball, M.pink, s * 0.042, 0.008, z, 0.012, 0.008, 0.02);
  }
  part(g, G_.tail, M.pink, 0, 0, 0, 1);
  return g;
}

/** a little bird, for when it's in a cat's mouth or on your floor */
function makeDeadBird() {
  const g = new THREE.Group(), body = mat(0x8a6a4a), belly = mat(0xe2563a);
  part(g, G_.ball, body, 0, 0.04, 0, 0.045, 0.04, 0.07);
  part(g, G_.ball, belly, 0, 0.028, 0.018, 0.038, 0.032, 0.05);
  part(g, G_.ball, body, 0, 0.045, 0.072, 0.03);
  part(g, G_.nose, mat(0xf0a23a, 0.5), 0, 0.045, 0.112, 0.009, 0.013, 0.009).rotation.x = Math.PI / 2;
  for (const s of [-1, 1]) part(g, G_.ball, body, s * 0.06, 0.012, -0.005, 0.055, 0.006, 0.035).rotation.y = s * 0.5;
  return g;
}

export const preyMesh = (kind) => (kind === 'rat' ? makeRat() : makeDeadBird());

export class Critters {
  /** api: { G, scene, toast, isGuest() } */
  constructor(api) { this.api = api; this.scene = api.scene; this.rats = []; this.gifts = []; this.clear(); }
  clear() {
    for (const o of [...this.rats, ...this.gifts]) this.scene.remove(o.mesh);
    this.rats = []; this.gifts = []; this.filth = 0; this.breedT = 0; this.nextId = 1; this.lastHour = null;
  }
  toJSON() { return { filth: this.filth, rats: this.rats.map((r) => [+r.x.toFixed(2), +r.z.toFixed(2)]), gifts: this.gifts.map((g) => [g.kind, +g.x.toFixed(2), +g.z.toFixed(2), g.from]) }; }
  load(d) {
    this.clear();
    this.filth = d?.filth ?? 0;
    for (const [x, z] of d?.rats ?? []) this.addRat({ x, z });
    for (const [kind, x, z, from] of d?.gifts ?? []) this.addGift(kind, x, z, from);
  }

  addRat(o = {}) {
    if (this.rats.length >= MAX_RATS) return null;
    const W = this.api.G.world, p = o.x === undefined ? this.api.G.randomPoint('in') : o;
    const mesh = makeRat(); this.scene.add(mesh);
    const r = { id: this.nextId++, mesh, x: p.x, z: p.z, yaw: rnd(0, 6.28), to: null, wait: rnd(0.2, 1.5), squeakT: rnd(1, 6), run: 0, ...o };
    if (!W.inHouse(r.x, r.z)) Object.assign(r, { x: 1, z: 3 });
    mesh.position.set(r.x, 0, r.z);
    this.rats.push(r);
    return r;
  }
  /** a cat got it */
  kill(r) { const i = this.rats.indexOf(r); if (i >= 0) { this.rats.splice(i, 1); this.scene.remove(r.mesh); } }

  addGift(kind, x, z, from = 'A cat', id) {
    const mesh = preyMesh(kind);
    mesh.position.set(x, kind === 'rat' ? 0.055 : 0.04, z); mesh.rotation.set(0, rnd(0, 6.28), Math.PI / 2);   // on its side
    this.scene.add(mesh);
    const g = { id: id ?? this.nextId++, kind, x, z, from, mesh };
    this.gifts.push(g);
    return g;
  }
  removeGift(g) { const i = this.gifts.indexOf(g); if (i >= 0) { this.gifts.splice(i, 1); this.scene.remove(g.mesh); } }

  /** each morning: has the floor been filthy? */
  daily() {
    const G = this.api.G, filthy = G.poops.floor.length > FILTH;
    this.filth = filthy ? this.filth + 1 : 0;
    if (filthy && this.filth >= DAYS && !this.rats.length) {
      this.addRat(); this.addRat();
      this.api.toast('🐀 You hear squeaking… all that mess has brought rats into the house!', 'bad');
    } else if (!filthy && this.rats.length) {   // nothing to eat: some move on
      for (const r of this.rats.slice(0, Math.ceil(this.rats.length / 3))) this.kill(r);
    }
  }

  /** a jet of water sends one running */
  spook(r, fx, fz) {
    const a = Math.atan2(r.x - fx, r.z - fz) + rnd(-0.6, 0.6);
    r.to = { x: r.x + Math.sin(a) * 2, z: r.z + Math.cos(a) * 2 }; r.run = 1.2; r.wait = 0;
  }

  step(r, dt) {
    const W = this.api.G.world, P = this.api.G.player.pos;
    r.run = Math.max(0, r.run - dt);
    if (!r.run && Math.hypot(P.x - r.x, P.z - r.z) < 0.8) this.spook(r, P.x, P.z);
    if (!r.to) {
      if ((r.wait -= dt) > 0) return;
      for (let k = 0; k < 8 && !r.to; k++) {
        const a = rnd(0, 6.28), d = rnd(0.5, 1.8), q = { x: r.x + Math.sin(a) * d, z: r.z + Math.cos(a) * d };
        if (W.inHouse(q.x, q.z) && W.roomAt(q.x, q.z) === W.roomAt(r.x, r.z) && W.free(q, 0.1, false)) r.to = q;
      }
      // now and then off to another room
      if (Math.random() < 0.08) { const p = W.path(r, this.api.G.randomPoint('in')); if (p) { r.path = p; r.to = r.path.shift(); } }
      if (!r.to) { r.wait = 0.5; return; }
    }
    const dx = r.to.x - r.x, dz = r.to.z - r.z, d = Math.hypot(dx, dz), v = (r.run ? 2.3 : 0.9) * dt, px = r.x, pz = r.z;
    if (d <= v + 0.05) { r.to = r.path?.shift() ?? null; if (!r.to) r.wait = rnd(0.4, 2.2); return; }
    r.yaw = Math.atan2(dx, dz); r.x += dx / d * v; r.z += dz / d * v;
    W.collide(r, 0.08, true);
    if (!W.inHouse(r.x, r.z) || Math.hypot(r.x - px, r.z - pz) < v * 0.3) { r.x = px; r.z = pz; r.to = null; r.path = null; r.wait = 0.3; }
  }

  update(dt, guest) {
    const G = this.api.G;
    if (!guest) {
      // while the mess stays, every few game hours there are more of them
      if (G.hour !== this.lastHour) {
        this.lastHour = G.hour;
        if (this.rats.length && G.poops.floor.length > FILTH && ++this.breedT >= 4) {
          this.breedT = 0;
          const n = this.rats.length, more = Math.min(MAX_RATS - n, Math.ceil(n / 3));
          for (let i = 0; i < more; i++) { const m = this.rats[Math.floor(Math.random() * n)]; this.addRat({ x: m.x, z: m.z }); }
          if (more > 0) this.api.toast(`🐀 The rats are multiplying — ${this.rats.length} of them now! Clean up that floor`, 'bad');
        }
      }
      for (const r of this.rats) this.step(r, dt);
    }
    const E = G.cat ?? G.player.pos;
    for (const r of this.rats) {
      if (guest && r.net) { const f = Math.min(1, dt * 12); r.x += (r.net[0] - r.x) * f; r.z += (r.net[1] - r.z) * f; r.yaw = r.net[2]; }
      r.mesh.position.set(r.x, r.to ? Math.abs(Math.sin(G.time * 28 + r.id)) * 0.012 : 0, r.z);
      r.mesh.rotation.y = r.yaw;
      if ((r.squeakT -= dt) <= 0) {
        r.squeakT = rnd(3, 9);
        const d = Math.hypot(E.x - r.x, E.z - r.z);
        if (d < 8) squeak(Math.max(0.03, 0.3 - d / 30));
      }
    }
  }

  // ------------------------------------------------------------ co-op
  net() {
    const f = (v) => +v.toFixed(2);
    return { r: this.rats.map((r) => [r.id, f(r.x), f(r.z), f(r.yaw)]), g: this.gifts.map((g) => [g.id, g.kind, f(g.x), f(g.z), g.from]) };
  }
  applyNet(m) {
    if (!m) return;
    for (const [id, x, z, yaw] of m.r) {
      let r = this.rats.find((q) => q.id === id);
      if (!r) { r = this.addRat({ id, x, z }); if (!r) continue; }
      r.net = [x, z, yaw]; r.to = Math.hypot(x - r.x, z - r.z) > 0.02 ? r.net : null;
    }
    for (const r of [...this.rats]) if (!m.r.some((q) => q[0] === r.id)) this.kill(r);
    for (const [id, kind, x, z, from] of m.g) if (!this.gifts.some((g) => g.id === id)) this.addGift(kind, x, z, from, id);
    for (const g of [...this.gifts]) if (!m.g.some((q) => q[0] === g.id)) this.removeGift(g);
  }
}
