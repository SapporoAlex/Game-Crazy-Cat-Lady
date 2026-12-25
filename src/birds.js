// Little birds that visit the birdbath in daytime and fly off when a cat (or you) gets close.
import * as THREE from 'three';
import { chirp } from './audio.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const KINDS = [
  { body: 0x8a6a4a, belly: 0xe2563a, head: 0x6e5440 },   // robin
  { body: 0x4a78c8, belly: 0xf0e6d0, head: 0x3e63a8 },   // blue tit-ish
  { body: 0x9a8166, belly: 0xd9c8ae, head: 0x7a6650 },   // sparrow
  { body: 0xf2c63c, belly: 0xf7e08a, head: 0x2a2a2a },   // goldfinch-ish
];
const beakMat = new THREE.MeshStandardMaterial({ color: 0xf0a23a, roughness: 0.5 });
const eyeMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.2 });

function makeBird(kind) {
  const m = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 });
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const b = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), m(kind.body)); b.scale.set(0.045, 0.042, 0.07); body.add(b);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), m(kind.belly)); belly.scale.set(0.038, 0.035, 0.05); belly.position.set(0, -0.012, 0.018); body.add(belly);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 8), m(kind.head)); head.position.set(0, 0.035, 0.05); body.add(head);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.009, 0.026, 6), beakMat); beak.rotation.x = Math.PI / 2; beak.position.set(0, 0.032, 0.088); body.add(beak);
  for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.006, 6, 4), eyeMat); e.position.set(sx * 0.022, 0.044, 0.07); body.add(e); }
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.006, 0.06), m(kind.head)); tail.position.set(0, 0.01, -0.08); tail.rotation.x = -0.3; body.add(tail);
  const wings = [];
  for (const sx of [-1, 1]) {
    const piv = new THREE.Group(); piv.position.set(sx * 0.035, 0.012, 0); body.add(piv);
    const w = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.006, 0.055), m(kind.body)); w.position.x = sx * 0.035; piv.add(w);
    wings.push(piv);
  }
  g.userData = { body, wings, head };
  return g;
}

export class Birds {
  constructor(scene, bath, lawn) { this.scene = scene; this.bath = bath; this.lawn = lawn; this.list = []; this.timer = 6; this.lawnT = 3; }

  landed() { return this.list.filter((b) => b.state === 'perch'); }

  /** a cat has it: it's gone from the garden */
  take(b) { const i = this.list.indexOf(b); if (i >= 0) { this.list.splice(i, 1); this.scene.remove(b.mesh); } }

  /** a pair (or so) flies in, to the birdbath or (front) down onto the front lawn */
  spawn(front = false) {
    const n = front ? 2 + (Math.random() < 0.4 ? 1 : 0) : 1 + (Math.random() < 0.4 ? 1 : 0);
    const spot = front ? this.lawn?.() : null;
    if (front && !spot) return;
    for (let i = 0; i < n; i++) {
      const to = front ? new THREE.Vector3(spot.x + rnd(-0.8, 0.8), 0.045, spot.z + rnd(-0.5, 0.5)) : this.rimSpot();
      const mesh = makeBird(KINDS[Math.floor(Math.random() * KINDS.length)]);
      const a = rnd(0, Math.PI * 2), from = new THREE.Vector3(to.x + Math.cos(a) * 25, rnd(6, 10), to.z + Math.sin(a) * 25);
      const b = { mesh, state: 'in', t: 0, dur: rnd(3, 5), from, to, front, home: to.clone(), life: front ? rnd(30, 70) : rnd(18, 45), hopT: rnd(1, 3), flap: Math.random() * 6 };
      mesh.position.copy(from);
      this.scene.add(mesh); this.list.push(b);
    }
  }
  rimSpot(a = rnd(0, Math.PI * 2)) {
    const bb = this.bath;
    return new THREE.Vector3(bb.x + Math.cos(a) * (bb.r - 0.02), bb.y + 0.045, bb.z + Math.sin(a) * (bb.r - 0.02));
  }
  /** make birds near (x,z) fly away; returns how many left */
  scare(x, z, r = 3) {
    let n = 0;
    for (const b of this.list) if (b.state !== 'out' && Math.hypot(b.mesh.position.x - x, b.mesh.position.z - z) < r) { this.flyOff(b); n++; }
    return n;
  }
  flyOff(b) {
    b.state = 'out'; b.t = 0; b.dur = rnd(2.5, 4);
    b.from = b.mesh.position.clone();
    const a = rnd(0, Math.PI * 2); b.to = new THREE.Vector3(b.from.x + Math.cos(a) * 30, rnd(9, 14), b.from.z + Math.sin(a) * 30);
    chirp(1.3);
  }

  update(dt, G) {
    const day = G.hour >= 5 && G.hour < 21;
    this.timer -= dt;
    if (day && this.timer <= 0) { if (this.list.filter((b) => !b.front).length < 3) this.spawn(); this.timer = rnd(15, 35); }
    this.lawnT -= dt;
    if (day && !G.title && this.lawnT <= 0) { if (this.list.filter((b) => b.front).length < 6) this.spawn(true); this.lawnT = rnd(6, 14); }
    const P = G.player.pos;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const b = this.list[i], m = b.mesh, u = m.userData;
      b.flap += dt * (b.state === 'perch' ? 0 : 38);
      const flapA = b.state === 'perch' ? 0.1 : Math.sin(b.flap) * 1.1;
      u.wings[0].rotation.z = flapA; u.wings[1].rotation.z = -flapA;
      if (b.state === 'in' || b.state === 'out') {
        b.t += dt; const k = Math.min(1, b.t / b.dur), e = b.state === 'in' ? 1 - (1 - k) ** 2 : k * k;
        const prev = m.position.clone();
        m.position.lerpVectors(b.from, b.to, e);
        m.position.y += Math.sin(k * Math.PI) * (b.state === 'in' ? 1.5 : 0.5);
        const d = m.position.clone().sub(prev);
        if (d.lengthSq() > 1e-8) m.rotation.y = Math.atan2(d.x, d.z);
        if (k >= 1) {
          if (b.state === 'in') { b.state = 'perch'; chirp(1); m.rotation.y = b.front ? rnd(0, 6.28) : Math.atan2(this.bath.x - m.position.x, this.bath.z - m.position.z) + Math.PI; }
          else { this.scene.remove(m); this.list.splice(i, 1); continue; }
        }
      } else if (b.state === 'perch') {
        b.life -= dt; b.hopT -= dt;
        // drink / look around
        u.body.rotation.x = Math.max(0, Math.sin(G.time * 2 + i * 2)) ** 8 * 0.7;
        if (b.hopT <= 0) {
          b.hopT = rnd(1.5, 4);
          const a = Math.atan2(m.position.z - this.bath.z, m.position.x - this.bath.x) + rnd(-0.7, 0.7);
          b.from = m.position.clone(); b.to = b.front ? new THREE.Vector3(b.home.x + rnd(-0.5, 0.5), 0.045, b.home.z + rnd(-0.35, 0.35)) : this.rimSpot(a); b.hop = 0;
          if (Math.random() < 0.3) chirp(rnd(0.9, 1.2));
        }
        if (b.hop != null) {
          b.hop += dt * 3; const k = Math.min(1, b.hop);
          m.position.lerpVectors(b.from, b.to, k); m.position.y += Math.sin(k * Math.PI) * 0.06;
          m.rotation.y = b.front ? Math.atan2(b.to.x - b.from.x, b.to.z - b.from.z) : Math.atan2(this.bath.x - m.position.x, this.bath.z - m.position.z) + Math.PI + Math.sin(G.time + i) * 0.6;
          if (k >= 1) b.hop = null;
        }
        if (b.life <= 0 || !day) this.flyOff(b);
        // danger: cats (closer if they're stalking) or the player
        if (Math.hypot(P.x - m.position.x, P.z - m.position.z) < 1.6) this.flyOff(b);
        else for (const c of G.cats) {
          if (c.dead || (G.title && c.act !== 'stalk')) continue;   // title screen: only the cued stalker gets close
          const d = Math.hypot(c.x - m.position.x, c.z - m.position.z);
          if (d < (c.act === 'stalk' || c.act === 'jump' ? (b.front ? 0.5 : 0.8) : b.front ? 1.0 : 1.9)) { this.flyOff(b); break; }
        }
      }
    }
  }
  clear() { for (const b of this.list) this.scene.remove(b.mesh); this.list = []; }
}
