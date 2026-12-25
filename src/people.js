// People on the street: neighbours who walk past every day and turn their heads to look at you (spray one and they
// run off screaming), and a kitnapper, who turns up when a cat is out the front, and at least every 10 days anyway.
// Spray the kitnapper and they bolt across the road.
// The host runs all of this; a co-op guest only draws it (net / applyNet).
import * as THREE from 'three';
import { thud, meow, honk, scream } from './audio.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { add, group, std, cloth, skinMat, loft, makeHead, makeHair, makeArm, makeLeg, weld } from './human.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const NEAR = 11.45, FAR = 18.75, EDGE = 34;   // the two pavements, and how far off they appear and disappear
export const KID_ID = -7;                     // stands in for a cat's id when a co-op guest sprays the kitnapper
const STATES = ['walk', 'lurk', 'stalk', 'back', 'run', 'kerbwards', 'kerb', 'cross', 'off', 'dead'];
export const nextVisit = (day) => day + 4 + Math.floor(Math.random() * 6);   // never more than 10 days apart
export const PASSER_ID = -1000;               // the same trick as KID_ID, for neighbours: PASSER_ID - their id
const REST = 10 * 12;                          // seconds (10 game hours) before a cat outside can bring them back

const SKIN = [0xf6d3b8, 0xe8b48c, 0xc68a5e, 0x8d5a3a, 0x5f3d2a], HAIR = [0x2a1c14, 0x5a3a22, 0xb5793a, 0xe0c070, 0x8a8a90, 0xa33b22],
  TOPS = [0xd8574a, 0x4a7fd8, 0x55a868, 0xe6b23c, 0x8f63c9, 0xe88fb0, 0x4db6b0, 0xf0f0ea], LEGS = [0x2f3a5a, 0x3a3a40, 0x6b5a45, 0x4d6a8a, 0x7a3f55];

/** a person, built from the same pieces as the cat lady: faces -z, feet at the origin. The same seed always makes the same person. */
export function makePerson(seed, kid = false, o = {}) {
  let s = seed | 0;   // mulberry32: neighbouring seeds give unrelated people
  const rr = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, pk = (a) => a[Math.floor(rr() * a.length)];
  const tone = o.tone ?? (kid ? 0xe6b89a : pk(SKIN)), hairColor = o.hair ?? pk(HAIR), skirt = o.skirt ?? (!kid && rr() < 0.35), wide = 0.95 + rr() * 0.14;
  const g = new THREE.Group(), fig = group(g);
  g.scale.setScalar(kid ? 1.08 : 0.98 + rr() * 0.13);
  const skin = skinMat(tone), dark = cloth(0x1c1c22), white = cloth(0xf0efe9),
    top = kid ? white : cloth(new THREE.Color(o.top ?? pk(TOPS)).multiplyScalar(0.8)), leg = kid ? dark : cloth(pk(LEGS), { side: THREE.DoubleSide }),
    shoe = std(skirt ? 0x5a2f33 : pk([0x2a2420, 0x4a342a, 0xd8d4cc, 0x1c1c22]), 0.45), sole = std(0x26221f, 0.9);

  const legs = [-0.08, 0.08].map((x) => {
    const l = group(fig, x * wide, 0.78, 0);
    makeLeg(l, { upper: leg, lower: skirt ? skin : leg, shoe, sole });
    return l;
  });
  if (skirt) add(fig, loft([[0.44, 0.2 * wide, 0.17], [0.62, 0.17 * wide, 0.13], [0.78, 0.14 * wide, 0.102], [0.84, 0.122 * wide, 0.09]], { seg: 64, folds: 11, depth: 0.08 }), leg);
  else add(fig, loft([[0.69, 0.07, 0.07], [0.74, 0.135 * wide, 0.096], [0.8, 0.136 * wide, 0.098], [0.84, 0.124 * wide, 0.09]], { seg: 28 }), leg);

  const up = group(fig, 0, 0.78, 0);
  const body = [[0.0, 0.128, 0.092], [0.08, 0.12, 0.086], [0.17, 0.118, 0.087], [0.29, 0.14, 0.104, -0.008], [0.39, 0.17, 0.106, -0.004], [0.47, 0.184, 0.09, 0.004], [0.515, 0.14, 0.07, 0.01], [0.548, 0.055, 0.052, 0.006]].map(([y, rx, rz, cz = 0]) => [y, rx * wide, rz * wide, cz]);
  add(up, loft(body, { seg: 40 }), top);
  if (!skirt && !kid) add(up, new THREE.TorusGeometry(0.122, 0.01, 8, 32), std(0x3a2a1c, 0.5), 0, 0.03, 0).rotation.x = Math.PI / 2, up.children[up.children.length - 1].scale.set(wide, 0.73 * wide, 1);
  add(up, new THREE.TorusGeometry(0.047, 0.009, 8, 28), top, 0, 0.545, 0.006).rotation.x = Math.PI / 2 - 0.1;   // neckline
  if (kid) for (let i = 0; i < 4; i++) {   // burglar stripes
    const y = 0.08 + i * 0.11, at = (h) => { let k = 0; while (k < body.length - 2 && body[k + 1][0] < h) k++; const a = body[k], b = body[k + 1], t = (h - a[0]) / (b[0] - a[0]); return [h, a[1] + (b[1] - a[1]) * t + 0.006, a[2] + (b[2] - a[2]) * t + 0.006, a[3] + (b[3] - a[3]) * t]; };
    add(up, loft([at(y), at(y + 0.025), at(y + 0.05)], { seg: 40 }), dark);
  }
  add(up, loft([[0.51, 0.056], [0.57, 0.046, 0.047], [0.66, 0.047]], { seg: 20 }), skin);

  const arms = [-1, 1].map((sx) => {
    const a = group(up, sx * 0.176 * wide, 0.452, 0.004);
    const rest = group(a); rest.rotation.z = sx * 0.05; rest.userData.part = false;
    const short = !kid && seed % 3 === 0;
    makeArm(rest, sx, { upper: 0.24, fore: 0.22, r: 0.05, sleeve: top, forearm: short ? skin : top, hand: kid ? dark : skin });
    return a;
  });

  const head = group(up, 0, 0.664, 0);
  head.scale.setScalar(1.07);
  const face = makeHead(head, { skin: tone, hair: hairColor, eyes: pk([0x3a2618, 0x3a2618, 0x4a6278, 0x55603a]), jaw: skirt ? 0.34 : 0.24, nose: 0.018 + rr() * 0.007, lips: skirt ? 0xb0404c : 0x9a5a52 });
  const style = kid ? 9 : o.style ?? Math.floor(rr() * 5);
  if (kid) {   // the mask and a beanie
    face.shell((x, y, z) => z < 0.15 && y > -0.08 && y < 0.4 && !(z < 0 && ((Math.abs(x) - 0.39) / 0.2) ** 2 + ((y - 0.14) / 0.14) ** 2 < 1), 0.0035, dark);
    face.shell((x, y, z) => y > 0.46 - z * 0.3, 0.008, dark);
  } else if (style < 4) {
    makeHair(head, face, { color: hairColor, style: ['short', 'long', 'bun', 'tail'][style], seed });
    if (!skirt && style === 0 && o.style === undefined && rr() < 0.5) face.shell((x, y, z) => z < 0 && y < -0.56 + Math.abs(x) * 0.35, 0.0035, std(new THREE.Color(hairColor).lerp(new THREE.Color(tone), 0.25), 0.95));   // beard
  } else {   // a cap
    const c = cloth(new THREE.Color(pk(TOPS)).multiplyScalar(0.75));
    makeHair(head, face, { color: hairColor, style: 'short', seed, under: 0.4 });
    face.shell((x, y, z) => y > 0.4 - z * 0.3, 0.012, c);
    add(head, new THREE.CylinderGeometry(0.064, 0.064, 0.007, 24), c, 0, 0.106, -0.103).scale.set(1, 1, 0.9);
  }
  let sack = null;
  if (kid) {   // over the shoulder
    sack = group(up, 0.1, 0.3, 0.24);
    const hessian = cloth(0xa88a5c);
    add(sack, loft([[-0.2, 0.1, 0.08], [-0.13, 0.175, 0.155], [0.0, 0.17, 0.15], [0.12, 0.11, 0.1], [0.2, 0.04, 0.04], [0.23, 0.035, 0.035], [0.27, 0.055, 0.045]], { seg: 32, folds: 7, depth: 0.1 }), hessian);
    add(sack, new THREE.TorusGeometry(0.042, 0.008, 8, 24), std(0x6a4a2a, 1), 0, 0.212, 0).rotation.x = Math.PI / 2;
  } else if (o.style === undefined && rr() < 0.5) {   // a bag
    const b = std(new THREE.Color(pk(TOPS)).multiplyScalar(0.55), 0.45);
    add(arms[1], new RoundedBoxGeometry(0.07, 0.18, 0.24, 4, 0.03), b, 0.05, -0.57, -0.03);
    add(arms[1], new THREE.TorusGeometry(0.055, 0.006, 8, 20, Math.PI), b, 0.05, -0.48, -0.03).rotation.y = Math.PI / 2;
  }
  weld(g);
  return { g, fig, up, head, arms, legs, sack, walk: 0, look: 0, tilt: 0, last: null };
}
function dispose(scene, A) { scene.remove(A.g); A.g.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); }

export class People {
  /** api: { G, scene, toast, take(cat), give(cat, x, z), lost(cat), scaredOff() } */
  constructor(api) { this.api = api; this.list = []; this.kid = null; this.clear(); }
  clear() {
    for (const p of [...this.list, this.kid]) if (p) dispose(this.api.scene, p.A);
    this.list = []; this.kid = null; this.timer = 5; this.nextId = 1; this.next = nextVisit(1); this.at = rnd(9, 19); this.news = 0; this.outT = 0; this.cool = 0;
  }
  // a visit cut short by leaving the game still counts as to come
  toJSON() { return { next: this.kid && !this.kid.done ? this.api.G.day : this.next, news: this.news }; }
  load(d) { this.next = Math.min(d?.next ?? nextVisit(this.api.G.day), this.api.G.day + 9); this.news = d?.news ?? 0; this.cool = this.api.G.t; }
  get hr() { return (this.api.G.t / 12) % 24; }
  /** the cat in the sack, if there is one (it isn't in G.cats meanwhile) */
  get loot() { return this.kid?.loot ?? null; }

  // ------------------------------------------------------------ the neighbours
  addPasser(o = {}) {
    const dir = o.dir ?? (Math.random() < 0.5 ? 1 : -1), far = Math.random() < 0.25;
    const p = { id: this.nextId++, seed: Math.floor(rnd(1, 99999)), x: -dir * EDGE, z: (far ? FAR : NEAR) + rnd(-0.12, 0.2), dir, v: rnd(1.15, 1.7), off: 0, ...o };
    p.yaw = -p.dir * Math.PI / 2;
    p.A = makePerson(p.seed); this.api.scene.add(p.A.g); this.list.push(p);
    return p;
  }
  stepPasser(p, dt) {
    const { G } = this.api;
    p.x += p.dir * p.v * dt;
    if (p.flee) return Math.abs(p.x) <= EDGE;
    // step aside for anyone standing in the way
    let want = 0;
    for (const q of [G.player, ...G.others, ...this.list, this.kid]) {
      if (!q || q === p || q.dead) continue;
      const x = q.pos?.x ?? q.x, z = q.pos?.z ?? q.z, ahead = (x - p.x) * p.dir;
      if (ahead > -0.5 && ahead < 2.2 && Math.abs(z - p.z) < 0.62) want = z > p.z ? -0.7 : 0.7;
    }
    if (p.z < 15) want = clamp(p.z + want, 10.85, 12) - p.z;
    p.off += clamp(want - p.off, -dt * 1.4, dt * 1.4);
    return Math.abs(p.x) <= EDGE;
  }

  /** a neighbour gets a faceful of water and legs it. True if it did something */
  splash(p, fromX) {
    if (!p || p.flee) return false;
    p.flee = true; p.dir = p.x >= fromX ? 1 : -1; p.v = rnd(4.2, 5); p.yaw = -p.dir * Math.PI / 2;
    scream(0.8 + (p.seed % 7) / 12);
    this.api.toast(['😱 "AAAGH! You mad old bat!"', '😱 "Help! She\'s got a water bottle!"', '😱 "Not the hair! NOT THE HAIR!"'][p.seed % 3], 'warn');
    return true;
  }

  // ------------------------------------------------------------ the kitnapper
  startKid(o = {}) {
    const dir = Math.random() < 0.5 ? 1 : -1;
    const A = makePerson(4, true); this.api.scene.add(A.g);
    this.kid = { state: 'walk', x: -dir * (o.from ?? 24), z: NEAR, dir, yaw: -dir * Math.PI / 2, path: [], t: 0, repath: 0, held: 0, loot: null, target: null, name: '', lurked: false, done: false, giveUp: 0, A, ...o };
    this.api.toast('🦹 Somebody in a mask is creeping down the street with a sack… are all your cats indoors?', 'warn');
    return this.kid;
  }
  endKid() {
    const k = this.kid; if (!k) return;
    if (!k.done) this.planNext();
    dispose(this.api.scene, k.A); this.kid = null;
  }
  planNext() { if (this.kid) this.kid.done = true; this.next = nextVisit(this.api.G.day); this.at = rnd(9, 19); this.cool = this.api.G.t + REST; }
  /** a cat they could steal: outside, not in someone's arms or on their lap, and not hidden behind the house */
  sees(c) {
    const k = this.kid, W = this.api.G.world;
    if (!c || c.dead || c.inside || c.act === 'carried' || c.act === 'lap' || c.act === 'winSill' || !this.api.G.cats.includes(c)) return false;
    const d = Math.hypot(c.x - k.x, c.z - k.z); if (d > 22) return false;
    for (let s = 0.4; s < d - 0.2; s += 0.4) if (W.inHouse(k.x + (c.x - k.x) * s / d, k.z + (c.z - k.z) * s / d)) return false;
    return true;
  }
  spot() {
    const k = this.kid;
    if (Math.abs(k.x) > 15) return null;
    return this.api.G.cats.filter((c) => this.sees(c)).sort((a, b) => Math.hypot(a.x - k.x, a.z - k.z) - Math.hypot(b.x - k.x, b.z - k.z))[0] ?? null;
  }
  /** follow k.path; true once it's done */
  follow(dt, v) {
    const k = this.kid, W = this.api.G.world;
    let left = v * dt;
    while (k.path.length && left > 0) {
      const q = k.path[0], dx = q.x - k.x, dz = q.z - k.z, d = Math.hypot(dx, dz);
      if (d > 0.02) this.face(dx, dz, dt);
      if (d <= left + 0.05) { k.x = q.x; k.z = q.z; left -= d; k.path.shift(); } else { k.x += dx / d * left; k.z += dz / d * left; left = 0; }
    }
    if (k.z < 10.6) { const p = { x: k.x, z: k.z }; W.collide(p, 0.26, false); k.x = p.x; k.z = p.z; }
    return !k.path.length;
  }
  face(dx, dz, dt, rate = 9) { const k = this.kid; k.yaw += clamp(wrap(Math.atan2(-dx, -dz) - k.yaw), -rate * dt, rate * dt); }
  /** out through the gate and onto the pavement */
  toStreet(x, z) {
    const k = this.kid, W = this.api.G.world;
    return [...(k.z < 10.7 ? [...(W.path(k, { x: 1, z: 11.2 }, 'lady') ?? [{ x: 1, z: 9.6 }]), { x: 1, z: 11.2 }] : []), { x, z }];
  }
  /** a jet of water in the face. True if it did something */
  sprayed() {
    const k = this.kid, { G, toast } = this.api;
    if (!k || !['walk', 'lurk', 'stalk', 'back', 'run'].includes(k.state) || Math.abs(k.x) > 20) return false;
    const c = k.loot; k.loot = null; k.target = null; k.name = '';
    this.planNext();
    if (c) this.api.give(c, k.x, k.z);
    k.fated = Math.random() < 0.45;   // looks both ways, or doesn't
    k.path = this.toStreet(clamp(k.z < 10.7 ? 1 : k.x, -14, 14), 11.75); k.state = 'kerbwards';
    toast(c ? `💦 Got them! The kitnapper drops the sack and ${c.name} jumps out!` : '💦 Got them! The kitnapper is running for it!', 'good');
    this.api.scaredOff();
    this.news = G.day;
    return true;
  }
  stepKid(dt) {
    const k = this.kid, { G, toast } = this.api, W = G.world;
    k.t += dt;
    switch (k.state) {
      case 'walk': {
        k.x += k.dir * (Math.abs(k.x) > 14 ? 1.7 : 0.85) * dt; k.z += clamp(NEAR - k.z, -dt, dt); this.face(k.dir, 0, dt, 5);
        if (Math.abs(k.x) > EDGE && k.x * k.dir > 0) { this.endKid(); return; }
        if (!k.lurked && (1 - k.x) * k.dir < 0.1) { k.lurked = true; k.state = 'lurk'; k.t = 0; }
        this.hunt(); break;
      }
      case 'lurk':   // a good long look over the gate
        this.face(Math.sin(k.t * 0.7) * 0.8, -1, dt, 3);
        if (k.t > 25) { k.state = 'walk'; k.t = 0; }
        this.hunt(); break;
      case 'stalk': {
        const c = k.target;
        if (!this.sees(c) && !(G.cats.includes(c) && !c.dead && !c.inside && c.act !== 'carried' && c.act !== 'lap' && (k.lost = (k.lost ?? 0) + dt) < 3)) { this.giveUp(c); break; }
        if (this.sees(c)) k.lost = 0;
        if (k.t > 40) { k.giveUp = 1; this.giveUp(c); break; }
        const at = c.perch ? { x: c.perch.ax, z: c.perch.az } : c, d = Math.hypot(at.x - k.x, at.z - k.z);
        k.repath -= dt;
        if (k.repath <= 0) { k.repath = 0.4; k.path = (W.path(k, at, 'lady') ?? []).slice(1); if (k.path.length < 2 || d < 1) k.path = [{ x: at.x, z: at.z }]; }
        if (d > 0.5) this.follow(dt, 2.2); else this.face(c.x - k.x, c.z - k.z, dt);
        k.held = d < 0.7 && c.y < 1.6 ? k.held + dt : 0;
        if (k.held > 0.45) {
          k.loot = c; k.name = c.name; k.target = null; this.api.take(c);
          meow(c.pitch() * 1.3, 0.6, 0.6); thud(120, 0.25);
          toast(`🚨 The kitnapper has stuffed ${c.name} into the sack! Spray them before they get away!`, 'bad');
          k.state = 'run'; k.t = 0; k.path = this.toStreet((k.x < 0 ? -1 : 1) * EDGE, NEAR);
        }
        break;
      }
      case 'back': if (this.follow(dt, 1.8)) { k.state = 'walk'; k.t = 0; } if (!k.giveUp) this.hunt(); break;
      case 'run':
        k.loot.x = k.x; k.loot.z = k.z; k.loot.group.visible = false;
        if (Math.random() < dt * 0.5) meow(k.loot.pitch() * 1.2, 0.25, 0.6);
        if (this.follow(dt, 2.9)) { const c = k.loot; k.loot = null; this.planNext(); this.api.lost(c); this.endKid(); return; }
        break;
      case 'kerbwards': if (this.follow(dt, 4)) { k.state = 'kerb'; k.t = 0; } break;
      case 'kerb': {   // a look back at you, a look at the road…
        this.face(k.t % 1 < 0.5 ? 1 : -1, 0.8, dt, 12);
        const cars = G.traffic.cars.map((c) => ({ c, gap: (k.x - c.x) * c.dir, v: c.v, need: c.v * (c.z - k.z) / 4.2 })).filter((q) => q.gap > -2 && q.v > 3);
        if (k.fated) {
          if (!k.called) { k.called = true; if (!cars.some((q) => q.gap > q.need + 1 && q.gap < 40)) G.traffic.spawn(k.x); }
          if (cars.some((q) => Math.abs(q.gap - q.need) < 0.7) || k.t > 8) k.state = 'cross';
        } else if ((k.t > 0.7 && !cars.some((q) => q.gap < q.need + 9 && q.gap > q.need - 5)) || k.t > 6) k.state = 'cross';
        if (k.state === 'cross') { k.t = 0; k.path = [{ x: k.x, z: FAR }]; }
        break;
      }
      case 'cross': case 'off':
        for (const c of G.traffic.cars) if (c.v > 2 && Math.abs(k.x - c.x) < 2.1 && Math.abs(k.z - c.z) < 1.0) {
          honk(); thud(70, 0.6);
          k.x = clamp(k.x + c.dir * 1.8, -20, 20); k.z = c.z < 15 ? 11.3 : 18.8; k.yaw = -c.dir * Math.PI / 2; k.state = 'dead'; k.dead = true; k.t = 0; k.path = [];
          toast('🚗 The kitnapper ran out in front of a car… they won\'t be stealing any more cats', 'warn'); return;
        }
        if (this.follow(dt, 4.2)) {
          if (k.state === 'off') { this.endKid(); return; }
          k.state = 'off'; k.path = [{ x: (k.x < 0 ? -1 : 1) * EDGE, z: FAR }];
          toast('🏃 The kitnapper is away down the street without a single cat', 'good');
        }
        break;
      case 'dead': if (k.t > 60) this.endKid(); break;
    }
  }
  hunt() {
    const k = this.kid, c = this.spot(); if (!c || k.giveUp) return;
    k.target = c; k.name = c.name; k.state = 'stalk'; k.t = 0; k.repath = 0; k.held = 0; k.lost = 0;
    this.api.toast(`🚨 A kitnapper is after ${c.name}! Spray them with the water bottle (4), or get ${c.name} indoors!`, 'bad');
  }
  giveUp(c) {
    const k = this.kid; k.target = null; k.name = '';
    if (c && !c.dead && !k.giveUp) this.api.toast(`😮‍💨 The kitnapper has lost sight of ${c.name}`, 'good');
    k.state = 'back'; k.path = this.toStreet(k.z < 10.7 ? 1 : k.x, NEAR); k.lurked = true;
  }

  // ------------------------------------------------------------ every frame
  update(dt, guest) {
    const { G } = this.api, hr = this.hr;
    if (!guest) {
      this.timer -= dt;
      if (this.timer <= 0) { this.timer = rnd(12, 34); if (hr > 7 && hr < 20.5 && this.list.length < 4) this.addPasser(); }
      for (let i = this.list.length - 1; i >= 0; i--) if (!this.stepPasser(this.list[i], dt)) { dispose(this.api.scene, this.list[i].A); this.list.splice(i, 1); }
      // a cat out the front brings them round; otherwise they call by at least every 10 days (never on a night when the graves open)
      const out = G.cats.some((c) => !c.dead && !c.inside && c.z > 6 && c.act !== 'carried' && c.act !== 'lap');
      this.outT = out ? this.outT + dt : 0;
      if (!this.kid && !G.spook.night && hr >= 7 && hr < 23.5) {
        if (this.outT > 12 && G.t >= this.cool) this.startKid({ from: 17 });
        else if (G.day > this.next || G.day === this.next && hr >= this.at) this.startKid();
      }
      if (this.kid) this.stepKid(dt);
      if (this.news && G.day > this.news + 1) this.news = 0;   // old news
    } else for (const p of [...this.list, this.kid]) if (p?.net) { const f = Math.min(1, dt * 9); p.x += (p.net[0] - p.x) * f; p.z += (p.net[1] - p.z) * f; p.yaw += wrap(p.net[2] - p.yaw) * f; }
    const you = G.cat ? { x: G.cat.x, y: G.cat.y + 0.25, z: G.cat.z } : G.player.eye;
    for (const p of this.list) this.pose(p, dt, you);
    if (this.kid) this.poseKid(dt, you);
  }
  /** legs, arms, and the head turning to follow `you` (each player sees them looking at them) */
  pose(p, dt, you, look = true) {
    const A = p.A, z = p.z + (p.off ?? 0);
    const sp = A.last && dt > 0 ? Math.min(6, Math.hypot(p.x - A.last.x, z - A.last.z) / dt) : 0; A.last = { x: p.x, z };
    A.g.position.set(p.x, 0, z); A.g.rotation.y = p.yaw; A.g.visible = !G_map(this);
    A.walk += dt * sp * 3.6; const sw = Math.sin(A.walk) * Math.min(1, sp / 1.2) * (sp > 2.5 ? 0.85 : 0.5);
    A.legs[0].rotation.x = sw; A.legs[1].rotation.x = -sw; A.arms[0].rotation.x = -sw * 0.8; A.arms[1].rotation.x = sw * 0.8;
    A.fig.position.y = Math.abs(Math.cos(A.walk)) * 0.025 * Math.min(1, sp);
    const dx = you.x - p.x, dz = you.z - z, d = Math.hypot(dx, dz), rel = wrap(Math.atan2(-dx, -dz) - p.yaw);
    const on = look && d < 13 && Math.abs(rel) < 2.3;
    const f = Math.min(1, dt * 4);
    if (p.flee) { A.arms[0].rotation.x = 2.7 + Math.sin(A.walk * 1.7) * 0.4; A.arms[1].rotation.x = 2.7 - Math.sin(A.walk * 1.7) * 0.4; }
    A.look += ((on ? clamp(rel, -1.55, 1.55) : 0) - A.look) * f; A.tilt += ((on ? clamp(Math.atan2(you.y - 1.5, d), -0.6, 0.4) : 0) - A.tilt) * f;
    A.up.rotation.y = A.look * 0.2; A.head.rotation.set(A.tilt, A.look * 0.8, 0, 'YXZ');
  }
  poseKid(dt, you) {
    const k = this.kid, A = k.A, s = k.state;
    this.pose(k, dt, you, s === 'kerb' || s === 'run' || s === 'kerbwards');
    const sneaky = s === 'walk' || s === 'stalk' || s === 'back' || s === 'lurk';
    A.up.rotation.x = s === 'dead' ? 0 : sneaky ? -0.3 : -0.12;
    if (s === 'walk' || s === 'lurk') { A.head.rotation.y = Math.sin(this.api.G.time * 1.3) * 0.9; }
    if (s === 'stalk') { A.arms[0].rotation.x = A.arms[1].rotation.x = 1.3; } else if (s !== 'dead') A.arms[1].rotation.x = -0.5;   // hands out / holding the sack
    const full = s === 'run', wob = full ? Math.sin(this.api.G.time * 17) * 0.09 : 0;
    A.sack.visible = s !== 'dead'; A.sack.scale.setScalar(full ? 1.45 + wob : 0.8); A.sack.rotation.z = wob * 2;
    A.fig.rotation.x = s === 'dead' ? -Math.PI / 2 : 0; if (s === 'dead') { A.fig.position.y = 0.17; A.arms[0].rotation.x = A.arms[1].rotation.x = 0; A.up.rotation.y = 0; A.head.rotation.set(0, 0, 0); }
  }

  // ------------------------------------------------------------ co-op
  net() {
    const k = this.kid, f = (v) => +v.toFixed(2);
    return { p: this.list.map((p) => [p.id, p.seed, p.dir, f(p.x), f(p.z + p.off), p.flee ? 1 : 0]), k: k ? [STATES.indexOf(k.state), f(k.x), f(k.z), f(k.yaw), k.name] : 0 };
  }
  applyNet(m) {
    if (!m) return;
    for (const [id, seed, dir, x, z, flee] of m.p) {
      const p = this.list.find((q) => q.id === id) ?? this.addPasser({ id, seed, dir, x, z });
      if (flee && !p.flee) { p.flee = true; p.yaw = -dir * Math.PI / 2; scream(0.8 + (seed % 7) / 12); }
      p.net = [x, z, p.yaw];
    }
    for (let i = this.list.length - 1; i >= 0; i--) if (!m.p.some((r) => r[0] === this.list[i].id)) { dispose(this.api.scene, this.list[i].A); this.list.splice(i, 1); }
    if (!m.k) { if (this.kid) { dispose(this.api.scene, this.kid.A); this.kid = null; } return; }
    const [s, x, z, yaw, name] = m.k;
    if (!this.kid) { const A = makePerson(4, true); this.api.scene.add(A.g); this.kid = { x, z, yaw, A }; }
    Object.assign(this.kid, { state: STATES[s], net: [x, z, yaw], name, dead: STATES[s] === 'dead' });
  }
}
const G_map = (P) => P.api.G.map;
