// Things to do around the house: ornaments the cats knock over (and you sweep up), the jigsaw table, solitaire on
// the PC, the telephone, dinner for a guest, the grandson's visits, the robot vacuum, a ball of wool and parcels.
// Everything here is silent. In co-op it all runs for the host only; a guest can still play the jigsaw and solitaire.
import * as THREE from 'three';
import { makePerson } from './people.js';
import { Solitaire } from './solitaire.js';
import { Jigsaw } from './jigsaw.js';
import { crash, whirr, giggle } from './audio.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

const mats = {};
const std = (c, r = 0.6, extra) => (mats[c + '|' + r + (extra ? JSON.stringify(extra) : '')] ??= new THREE.MeshStandardMaterial({ color: c, roughness: r, ...extra }));
function mesh(parent, geo, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; }
const group = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
const cyl = (r, h, r2 = r, seg = 20, open = false) => new THREE.CylinderGeometry(r2, r, h, seg, 1, open);
const ball = (r, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h);
const lathe = (pts) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 24);

// ------------------------------------------------------------------ ornaments
// where each one stands: the surface height y, and the name of the cat spot beside it
const ITEMS = [
  { id: 'vase', name: 'vase of flowers', x: 5.55, y: 0.8, z: 5.7, perch: 'sideboard', bits: 0x3a8fb0, spill: 0x9fd8ff },
  { id: 'glass', name: 'glass of milk', x: -4.75, y: 0.39, z: 2.25, perch: 'coffee', bits: 0xd8f0ff, spill: 0xfbfaf2 },
  { id: 'mug', name: 'mug of tea', x: 4.1, y: 0.94, z: -2.95, perch: 'island', bits: 0xd8574a, spill: 0x9a6530 },
  { id: 'jar', name: 'jar of sweets', x: 2.95, y: 0.77, z: 2.2, perch: 'table', bits: 0xd8f0ff, sweets: true },
  { id: 'china', name: 'china cat', x: -1.85, y: 0.9, z: -5.72, perch: 'dresser', bits: 0xf4f2ee },
  { id: 'photo', name: 'framed photograph', x: -6.72, y: 0.52, z: -2.08, perch: 'nightstand', bits: 0xd8b25a },
  { id: 'teapot', name: 'teapot', x: 3.05, y: 0.94, z: -5.68, perch: 'counterN1', bits: 0x4a7fd8, spill: 0x9a6530 },
  { id: 'globe', name: 'snow globe', x: -4.15, y: 0.77, z: -5.55, perch: 'desk', bits: 0xd8f0ff, spill: 0xcfe8ff },
];
function buildItem(id) {
  const g = new THREE.Group(), glass = std(0xcfeaff, 0.05, { transparent: true, opacity: 0.35, depthWrite: false });
  if (id === 'vase') {
    mesh(g, lathe([[0, 0], [0.05, 0.004], [0.085, 0.07], [0.07, 0.13], [0.035, 0.18], [0.05, 0.22]]), std(0x3a8fb0, 0.15, { side: THREE.DoubleSide }));
    for (let i = 0; i < 5; i++) { const a = i * 1.3, x = Math.cos(a) * 0.06, z = Math.sin(a) * 0.06, y = 0.3 + (i % 3) * 0.035; mesh(g, cyl(0.004, 0.16), std(0x3a7a34), x * 0.5, 0.24, z * 0.5).rotation.set(z * 4, 0, -x * 4); mesh(g, ball(0.028), std(pick([0xe8566a, 0xf7c93a, 0xe878b8, 0xffffff]), 0.5), x, y, z); mesh(g, ball(0.01), std(0xf7c93a), x, y + 0.025, z); }
  } else if (id === 'glass') {
    mesh(g, cyl(0.032, 0.11, 0.042, 20, true), glass, 0, 0.055);
    mesh(g, cyl(0.031, 0.075, 0.038), std(0xfbfaf2, 0.3), 0, 0.04);
  } else if (id === 'mug') {
    mesh(g, cyl(0.04, 0.09), std(0xd8574a, 0.2), 0, 0.045);
    mesh(g, cyl(0.035, 0.004), std(0x9a6530, 0.15), 0, 0.09);
    mesh(g, new THREE.TorusGeometry(0.026, 0.007, 8, 20), std(0xd8574a, 0.2), 0.048, 0.046);
  } else if (id === 'jar') {
    mesh(g, cyl(0.065, 0.15), glass, 0, 0.075);
    mesh(g, cyl(0.05, 0.025), std(0xb8463e, 0.4), 0, 0.162);
    for (let i = 0; i < 22; i++) mesh(g, ball(0.018, 8, 6), std(pick([0xe8566a, 0xf7c93a, 0x58b868, 0x4a9ae0, 0xb86ad8]), 0.25), rnd(-0.04, 0.04), 0.02 + (i / 22) * 0.1, rnd(-0.04, 0.04));
  } else if (id === 'china') {
    const w = std(0xf4f2ee, 0.08), b = std(0x2a4a9a, 0.2);
    mesh(g, ball(0.055, 18, 14), w, 0, 0.065).scale.set(0.9, 1.2, 0.85);
    mesh(g, ball(0.038, 18, 14), w, 0, 0.158);
    for (const s of [-1, 1]) { mesh(g, new THREE.ConeGeometry(0.016, 0.034, 8), w, s * 0.022, 0.193); mesh(g, ball(0.006), b, s * 0.014, 0.165, 0.034); mesh(g, ball(0.02), w, s * 0.026, 0.018, 0.035); }
    mesh(g, new THREE.TorusGeometry(0.033, 0.006, 8, 24), b, 0, 0.127).rotation.x = Math.PI / 2;
    mesh(g, new THREE.TorusGeometry(0.05, 0.011, 8, 20, 4), w, 0.01, 0.014, 0).rotation.x = Math.PI / 2;
  } else if (id === 'photo') {
    const f = group(g); f.rotation.set(-0.12, Math.PI / 2, 0, 'YXZ');
    mesh(f, new THREE.BoxGeometry(0.17, 0.21, 0.016), std(0xd8b25a, 0.25, { metalness: 0.7 }), 0, 0.105);
    mesh(f, new THREE.PlaneGeometry(0.13, 0.17), std(0xc9b496, 0.8), 0, 0.105, 0.0095);
    mesh(f, ball(0.028), std(0x6a5038, 0.9), 0, 0.125, 0.008).scale.z = 0.15;
    mesh(f, ball(0.045), std(0x5a4230, 0.9), 0, 0.06, 0.008).scale.set(1, 0.8, 0.1);
  } else if (id === 'teapot') {
    const m = std(0x4a7fd8, 0.15);
    mesh(g, ball(0.085, 24, 18), m, 0, 0.075).scale.y = 0.85;
    mesh(g, ball(0.02), m, 0, 0.158);
    mesh(g, cyl(0.02, 0.11, 0.01), m, 0.1, 0.095).rotation.z = -0.8;
    mesh(g, new THREE.TorusGeometry(0.045, 0.011, 8, 24), m, -0.085, 0.08);
    for (let i = 0; i < 8; i++) mesh(g, ball(0.009), std(0xf4f2ee, 0.2), Math.cos(i * 0.785) * 0.083, 0.08, Math.sin(i * 0.785) * 0.083);
  } else {
    mesh(g, cyl(0.06, 0.04, 0.05), std(0x6a402a, 0.4), 0, 0.02);
    mesh(g, ball(0.06, 24, 18), glass, 0, 0.09);
    mesh(g, new THREE.ConeGeometry(0.025, 0.06, 8), std(0x2c6a34, 0.7), 0, 0.078);
    for (let i = 0; i < 14; i++) mesh(g, ball(0.004, 6, 4), std(0xffffff, 0.3), rnd(-0.035, 0.035), rnd(0.06, 0.12), rnd(-0.035, 0.035));
  }
  return g;
}
const shardGeo = new THREE.TetrahedronGeometry(1, 0);
function buildMess(def, seed) {
  let s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const g = new THREE.Group();
  if (def.spill) {
    const sh = new THREE.Shape();
    for (let i = 0; i <= 14; i++) { const a = (i / 14) * 6.283, d = 0.14 + r() * 0.12, p = [Math.cos(a) * d, Math.sin(a) * d]; if (i) sh.lineTo(...p); else sh.moveTo(...p); }
    const m = mesh(g, new THREE.ShapeGeometry(sh), std(def.spill, 0.02, { transparent: true, opacity: 0.8, depthWrite: false, metalness: 0.2 }), 0, 0.006);
    m.rotation.x = -Math.PI / 2;
  }
  for (let i = 0; i < 16; i++) {
    const a = r() * 6.283, d = 0.03 + r() * 0.3, m = mesh(g, shardGeo, std(def.bits, 0.15, { flatShading: true }), Math.cos(a) * d, 0.012, Math.sin(a) * d);
    m.scale.set(0.012 + r() * 0.028, 0.006 + r() * 0.01, 0.012 + r() * 0.03); m.rotation.set(r(), r() * 6, r());
  }
  if (def.sweets) for (let i = 0; i < 22; i++) { const a = r() * 6.283, d = r() * 0.5; mesh(g, ball(0.019, 8, 6), std([0xe8566a, 0xf7c93a, 0x58b868, 0x4a9ae0, 0xb86ad8][i % 5], 0.25), Math.cos(a) * d, 0.019, Math.sin(a) * d); }
  if (def.id === 'vase') for (let i = 0; i < 5; i++) { const a = r() * 6.283; mesh(g, ball(0.028), std([0xe8566a, 0xf7c93a, 0xe878b8, 0xffffff][i % 4], 0.5), Math.cos(a) * 0.22, 0.02, Math.sin(a) * 0.22).scale.y = 0.6; mesh(g, cyl(0.004, 0.18), std(0x3a7a34), Math.cos(a) * 0.14, 0.012, Math.sin(a) * 0.14).rotation.set(Math.PI / 2, 0, a); }
  if (def.id === 'photo') mesh(g, new THREE.BoxGeometry(0.17, 0.016, 0.21), std(0xd8b25a, 0.3), 0, 0.012).rotation.y = r() * 6;
  return g;
}

// ------------------------------------------------------------------ fixed spots
const STOVE = { x: 6.65, y: 0.95, z: -2.25 }, FRIDGE = { x: 6.1, y: 1.1, z: -5.3 }, PHONE = { x: 3.75, y: 0.86, z: 5.66 };
const PUZZLE = { x: -1.3, y: 0.66, z: 3.1 }, PLATE = { x: 3.2, y: 0.78, z: 2.62 }, CHAIR = { x: 3.2, z: 3.16 };
const PORCH = { x: 1.0, z: 7.0 }, GATE = { x: 1.0, z: 9.6 }, DOCK = { x: 5.9, z: 0.1 }, PARCEL = { x: 2.25, z: 4.55 };

/** walk a character made by makePerson; returns true on arrival */
function walk(who, W, dt, speed) {
  const q = who.path?.[0];
  if (!q) return true;
  const dx = q.x - who.x, dz = q.z - who.z, d = Math.hypot(dx, dz);
  if (d < 0.14) { who.path.shift(); return !who.path.length; }
  who.yaw += wrap(Math.atan2(-dx, -dz) - who.yaw) * Math.min(1, dt * 9);
  const m = Math.min(d, speed * dt);
  who.x += (dx / d) * m; who.z += (dz / d) * m; who.phase = (who.phase ?? 0) + dt * (3 + speed * 3.2);
  who.moving = speed;
  return false;
}
function pose(who, sitting = false) {
  const A = who.A, sw = who.moving ? Math.sin(who.phase) : 0;
  A.g.position.set(who.x, 0, who.z); A.g.rotation.y = who.yaw;
  A.fig.position.y = sitting ? (who.sitY ?? -0.28) : Math.abs(sw) * 0.03;
  A.legs.forEach((l, i) => (l.rotation.x = sitting ? 1.45 : sw * (i ? -0.55 : 0.55)));
  A.arms.forEach((a, i) => (a.rotation.x = sitting ? 0.55 : sw * (i ? 0.4 : -0.4)));
  who.moving = 0;
}
function goTo(who, W, to) { who.path = W.path(who, to, 'lady') ?? [{ x: to.x, z: to.z }]; who.walkT = 0; }

export class Activities {
  /** api: { G, scene, camera, hands, toast, nearPoint, icon, isGuest, openPanel(), closePanel() } */
  constructor(api) {
    this.api = api; const scene = api.scene, W = api.G.world;
    this.items = ITEMS.map((def) => { const obj = buildItem(def.id); obj.position.set(def.x, def.y, def.z); scene.add(obj); return { def, obj, state: 'ok', perch: W.perches.find((p) => p.n === def.perch) }; });
    this.messes = []; this.falling = [];
    const closed = () => this.closeGame();
    this.solitaire = new Solitaire(closed);
    this.tableTex = null;
    this.jigsaw = new Jigsaw(closed, () => { if (this.tableTex) this.tableTex.needsUpdate = true; });
    this.jigsaw.onShoo = () => this.shoo();
    this.jigsaw.onComplete = () => { this.api.toast('🧩 The jigsaw is finished! Your cats come to admire it… a bit too closely', 'good'); this.cheer(8); this.puzzleT = Math.min(this.puzzleT, rnd(6, 14)); };
    this.tableTex = new THREE.CanvasTexture(this.jigsaw.table); this.tableTex.colorSpace = THREE.SRGBColorSpace; this.tableTex.anisotropy = 4;
    mesh(scene, new THREE.PlaneGeometry(0.92, 0.62), new THREE.MeshStandardMaterial({ map: this.tableTex, roughness: 0.7 }), PUZZLE.x, 0.615, PUZZLE.z).rotation.x = -Math.PI / 2;
    this.build();
    this.clear();
  }

  build() {
    const scene = this.api.scene;
    // telephone, a proper old one with a curly handset
    const p = group(scene, PHONE.x, 0.8, PHONE.z), red = std(0xb02c2c, 0.18);
    mesh(p, lathe([[0, 0], [0.11, 0], [0.105, 0.03], [0.065, 0.08], [0, 0.085]]), red);
    mesh(p, cyl(0.045, 0.01), std(0xf4f2ee, 0.3), 0, 0.07, -0.062).rotation.x = -0.9;
    for (let i = 0; i < 8; i++) mesh(p, ball(0.008, 8, 6), std(0x222228, 0.3), Math.cos(i * 0.72) * 0.03, 0.07 + Math.sin(i * 0.72) * 0.02, -0.07 - Math.sin(i * 0.72) * 0.016);
    for (const s of [-1, 1]) { mesh(p, cyl(0.012, 0.04), red, s * 0.07, 0.095); mesh(p, ball(0.034), red, s * 0.11, 0.128).scale.set(1, 0.75, 1); }
    mesh(p, cyl(0.014, 0.2), red, 0, 0.128).rotation.z = Math.PI / 2;
    // a pot and pan lid on the stove
    const pot = this.pot = group(scene, STOVE.x, STOVE.y, STOVE.z), steel = std(0xb8bec8, 0.3, { metalness: 0.85 });
    mesh(pot, cyl(0.12, 0.14, 0.13, 28, true), std(0xc0463a, 0.25, { side: THREE.DoubleSide }), 0, 0.07);
    this.stew = mesh(pot, cyl(0.12, 0.01), new THREE.MeshStandardMaterial({ color: 0xc8782a, roughness: 0.4 }), 0, 0.11);
    for (const s of [-1, 1]) mesh(pot, new THREE.TorusGeometry(0.028, 0.008, 8, 16), steel, 0, 0.11, s * 0.14);
    this.steam = Array.from({ length: 8 }, () => mesh(scene, ball(0.04, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })));
    // shopping from the fridge, waiting by the stove
    const veg = this.veg = group(scene, 6.62, 0.94, -2.95);
    mesh(veg, new THREE.ConeGeometry(0.025, 0.16, 10), std(0xf0842a), 0, 0.025, -0.06).rotation.x = Math.PI / 2; mesh(veg, ball(0.045), std(0xd8b25a), 0.02, 0.045, 0.06); mesh(veg, ball(0.038), std(0xc8323a, 0.3), -0.05, 0.038, 0.02); mesh(veg, ball(0.035), std(0x58a848), 0.06, 0.035, -0.02);
    // the plate
    const plate = this.plate = group(scene, PLATE.x, PLATE.y, PLATE.z);
    mesh(plate, cyl(0.11, 0.018, 0.14, 32), std(0xf6f4ef, 0.1), 0, 0.009);
    const food = this.food = group(plate, 0, 0.02, 0);
    mesh(food, ball(0.07), std(0xc8782a, 0.45), -0.02).scale.y = 0.4; mesh(food, ball(0.04), std(0xf4e6b0), 0.06, 0.008, 0.03).scale.y = 0.6; for (let i = 0; i < 7; i++) mesh(food, ball(0.014), std(0x58a848), 0.04 + rnd(-0.03, 0.03), 0.012, -0.05 + rnd(-0.025, 0.025));
    for (const s of [-1, 1]) mesh(plate, new THREE.BoxGeometry(0.016, 0.006, 0.19), steel, s * 0.19, 0.004);
    // robot vacuum
    const v = this.vac = { x: DOCK.x, z: DOCK.z, yaw: -2, on: false, turn: 0, rider: null };
    v.g = group(scene, v.x, 0, v.z);
    mesh(v.g, cyl(0.21, 0.07, 0.19, 32), std(0x3a3f4a, 0.25, { metalness: 0.4 }), 0, 0.045);
    mesh(v.g, cyl(0.12, 0.012, 0.11, 32), std(0x9aa4b8, 0.2, { metalness: 0.7 }), 0, 0.085);
    v.lamp = mesh(v.g, ball(0.015), new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0x000000 }), 0, 0.093, 0.15);
    v.perch = { n: 'vac', x: v.x, y: 0.092, z: v.z, ax: v.x, az: v.z, yaw: 0, kind: 'sit', occ: null };
    // ball of wool
    const y = this.yarn = { x: -2.0, z: 1.4, vx: 0, vz: 0, cool: 0 };
    y.g = group(scene, y.x, 0.07, y.z);
    y.ball = group(y.g);
    mesh(y.ball, ball(0.068, 20, 14), std(0xd85a86, 0.95));
    for (let i = 0; i < 6; i++) mesh(y.ball, new THREE.TorusGeometry(0.068, 0.006, 6, 28), std(0xe87aa0, 0.95)).rotation.set(i * 1.1, i * 0.7, 0);
    // a parcel, then the box it came in
    const par = this.parcel = { state: 'none', perch: { n: 'box', x: PARCEL.x, y: 0.05, z: PARCEL.z, ax: PARCEL.x - 0.45, az: PARCEL.z - 0.35, yaw: -2.4, kind: 'sleep', occ: null } };
    const card = std(0xb8895a, 0.95), tape = std(0xd8c8a0, 0.4);
    par.closed = group(scene, PARCEL.x, 0, PARCEL.z); par.closed.rotation.y = 0.3;
    mesh(par.closed, new THREE.BoxGeometry(0.46, 0.3, 0.42), card, 0, 0.15);
    mesh(par.closed, new THREE.BoxGeometry(0.07, 0.305, 0.425), tape, 0, 0.152); mesh(par.closed, new THREE.BoxGeometry(0.465, 0.302, 0.06), tape, 0, 0.151);
    par.open = group(scene, PARCEL.x, 0, PARCEL.z); par.open.rotation.y = 0.3;
    mesh(par.open, new THREE.BoxGeometry(0.46, 0.02, 0.42), card, 0, 0.012);
    for (const [bx, bz, w, d, fx, fz] of [[0.225, 0, 0.012, 0.42, 1, 0], [-0.225, 0, 0.012, 0.42, -1, 0], [0, 0.205, 0.46, 0.012, 0, 1], [0, -0.205, 0.46, 0.012, 0, -1]]) {
      mesh(par.open, new THREE.BoxGeometry(w, 0.19, d), card, bx, 0.115, bz);
      mesh(par.open, new THREE.BoxGeometry(fx ? 0.14 : 0.44, 0.01, fz ? 0.14 : 0.4), card, bx + fx * 0.06, 0.19, bz + fz * 0.06).rotation.set(fz * 0.45, 0, -fx * 0.45);
    }
    // the dustpan and brush you sweep with
    const br = this.broom = group(this.api.camera, 0.18, -0.34, -0.55), wood = std(0x9a6840, 0.6);
    mesh(br, cyl(0.014, 0.3), wood, 0, 0.1, 0).rotation.x = 0.7;
    mesh(br, new THREE.BoxGeometry(0.15, 0.035, 0.05), wood, 0, -0.01, -0.1);
    mesh(br, new THREE.BoxGeometry(0.14, 0.07, 0.03), std(0xe3b75a, 1), 0, -0.06, -0.1);
    mesh(br, new THREE.BoxGeometry(0.2, 0.012, 0.15), std(0x4a8f8a, 0.3), -0.2, -0.08, -0.14);
    br.visible = false;
  }

  // ------------------------------------------------------------ state
  clear() {
    this.closeGame();
    for (const it of this.items) { it.state = 'ok'; it.obj.visible = true; it.obj.position.set(it.def.x, it.def.y, it.def.z); it.obj.rotation.set(0, 0, 0); }
    for (const m of this.messes) this.api.scene.remove(m.obj);
    this.messes = []; this.falling = []; this.sweeping = null; this.broom.visible = false;
    this.endDinner(); this.endKid();
    Object.assign(this.vac, { x: DOCK.x, z: DOCK.z, yaw: -2, on: false, rider: null }); this.vac.perch.occ = null;
    whirr(false);
    Object.assign(this.yarn, { x: -2.0, z: 1.4, vx: 0, vz: 0 });
    this.parcel.state = 'none'; this.parcel.perch.occ = null;
    this.nextDinner = 3; this.nextKid = 5; this.nextParcel = 2; this.mischiefT = 20; this.puzzleT = 15; this.pawT = 4; this.comingT = 0; this.wasPlaying = false; this.lastDay = null; this.lastHour = null;
    this.jigsaw.load(null);
    this.sync();
  }
  toJSON() {
    return {
      broken: this.items.filter((i) => i.state !== 'ok').map((i) => i.def.id),
      messes: this.messes.map((m) => [m.def.id, +m.x.toFixed(2), +m.z.toFixed(2)]),
      jigsaw: this.jigsaw.toJSON(), next: [this.nextDinner, this.nextKid, this.nextParcel], parcel: this.parcel.state,
      kid: this.kid ? this.kid.until : 0,
    };
  }
  load(d) {
    this.clear();
    if (!d) return;
    for (const id of d.broken ?? []) { const it = this.items.find((i) => i.def.id === id); if (it) { it.state = 'gone'; it.obj.visible = false; } }
    for (const [id, x, z] of d.messes ?? []) this.addMess(ITEMS.find((i) => i.id === id), x, z);
    this.jigsaw.load(d.jigsaw);
    [this.nextDinner, this.nextKid, this.nextParcel] = d.next ?? [3, 5, 2];
    this.parcel.state = d.parcel ?? 'none';
    if (d.kid) this.startKid(d.kid, true);
    this.sync();
  }
  sync() { this.parcel.closed.visible = this.parcel.state === 'closed'; this.parcel.open.visible = this.parcel.state === 'open'; }
  get G() { return this.api.G; }

  // ------------------------------------------------------------ mini games
  get panelOpen() { return this.solitaire.open || this.jigsaw.open; }
  openGame(game) { game.show(); this.api.openPanel(); }
  closeGame() {
    if (!this.panelOpen) return;
    this.solitaire.hide(); this.jigsaw.hide(); this.api.closePanel();
  }

  cheer(n) { for (const c of this.G.cats) if (!c.dead) { c.affection = Math.min(100, c.affection + n); c.stress = Math.max(0, c.stress - n / 2); this.api.icon(c, '💗'); } }

  // ------------------------------------------------------------ breaking and sweeping
  /** a paw (or a small hand) sends an ornament to the floor */
  knock(it, who) {
    if (it.state !== 'ok') return false;
    it.state = 'falling';
    const p = it.perch, d = it.def;
    // land on the floor on the open side of the furniture
    let dx = (p?.ax ?? d.x) - d.x, dz = (p?.az ?? d.z) - d.z; const l = Math.hypot(dx, dz) || 1;
    const k = Math.min(l, 0.75);
    this.falling.push({ it, t: 0, fx: d.x, fz: d.z, tx: d.x + (dx / l) * k, tz: d.z + (dz / l) * k });
    const ear = this.G.cat ?? this.G.player.pos;
    crash(Math.max(0.12, 0.6 - Math.hypot(ear.x - d.x, ear.z - d.z) / 20));
    this.api.toast(`💥 ${who} knocked over the ${d.name}!`, 'warn');
    return true;
  }
  addMess(def, x, z) {
    const obj = buildMess(def, Math.floor(rnd(1, 9999))); obj.position.set(x, 0.019, z); this.api.scene.add(obj);
    this.messes.push({ def, x, z, obj });
  }
  /** instant = the old lady tidying by herself while you're a cat */
  clean(m, instant = false) {
    if (!this.messes.includes(m) || (this.sweeping && !instant)) return;
    if (instant) { this.removeMess(m); return; }
    this.sweeping = { m, t: 1.6 };
  }
  removeMess(m) {
    this.api.scene.remove(m.obj); this.messes.splice(this.messes.indexOf(m), 1);
    this.api.toast(`🧹 All swept up. You'll put out another ${m.def.name} tomorrow`, 'good');
  }
  mischief(dt) {
    const G = this.G;
    // a cat sitting beside an ornament can't help themself
    for (const it of this.items) {
      if (it.state !== 'ok' || !it.perch) continue;
      const c = it.perch.occ;
      if (!c || c.ctl || c.dead || c.act !== 'perched' || c.sleeping) { it.tease = 0; continue; }
      it.tease = (it.tease ?? 0) + dt;
      c.yaw += wrap(Math.atan2(it.def.x - c.x, it.def.z - c.z) - c.yaw) * Math.min(1, dt * 3);
      if (it.tease > 2.5 && it.tease - dt <= 2.5) this.api.icon(c, '👀');
      if (it.tease > 6 && Math.random() < dt * 0.12) { c.swipeT = 0.45; this.knock(it, c.name); it.tease = 0; }
    }
    // now and then one goes looking
    if ((this.mischiefT -= dt) > 0) return;
    this.mischiefT = rnd(35, 70);
    const it = pick(this.items.filter((i) => i.state === 'ok' && i.perch && !i.perch.occ));
    const c = pick(G.cats.filter((c) => !c.dead && !c.ctl && !c.sleeping && !c.sick && !c.hungry && c.act === 'idle' && c.inside));
    if (it && c && this.messes.length < 3) c.goPerch((p) => p === it.perch);
  }
  get puzzleSpot() { return this.G.world.perches.find((p) => p.n === 'puzzle'); }
  /** the cat on the jigsaw table, if there is one */
  get puzzleVisitor() { const c = this.puzzleSpot?.occ; return c && !c.dead && c.act === 'perched' ? c : null; }
  /** a cat to come and ruin the jigsaw. While you're doing it, anybody will do: asleep, hungry or out in the garden */
  jigsawCat(playing) {
    const ok = this.G.cats.filter((c) => !c.dead && !c.ctl && !c.fighting && !c.love && !c.jump && !c.caught && !['carried', 'lap', 'poop'].includes(c.act) && c.canReach(this.puzzleSpot));
    const keen = ok.filter((c) => !c.sick && !c.sleeping && !c.hungry && c.inside);
    if (!playing) return pick(keen.filter((c) => !c.perch)) ?? pick(keen);
    const P = this.G.player.pos, near = (list) => list.sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0];
    return near(keen) ?? near(ok.filter((c) => !c.sick && c.inside)) ?? near(ok);
  }
  /** the jigsaw is irresistible: once you've placed a piece, a cat will be along to ruin it, finished picture or not */
  puzzleCat(dt) {
    const table = this.puzzleSpot, G = this.G, J = this.jigsaw;
    if (!table) return;
    const playing = J.open;
    if (playing && !this.wasPlaying) this.puzzleT = Math.min(this.puzzleT, rnd(6, 10));   // you sit down; they notice
    this.wasPlaying = playing;
    const coming = table.occ && table.occ.act !== 'perched' ? table.occ : null;
    if (coming) {
      // while you're playing they don't dawdle (or get distracted on the way)
      this.comingT += dt;
      if (playing && this.comingT > 4 && !coming.jump) {
        Object.assign(coming, { x: table.ax, z: table.az, y: 0, prev: { x: table.ax, z: table.az }, path: [], sleeping: false });
        coming.startJump(table.x, table.y, table.z, 'perched'); this.comingT = 0;
      }
    } else this.comingT = 0;
    if (!table.occ && J.placed > 0 && (this.puzzleT -= dt) <= 0) {
      const c = this.jigsawCat(playing);
      if (!c) this.puzzleT = 2;
      else {
        if (c.sleeping) c.wake();
        c.sleeping = false; c.endPlay(); c.tvAt = null;
        if (c.perch) { c.leavePerch(); this.puzzleT = 1.5; }   // down off that one first
        else if (c.goPerch((p) => p === table)) this.puzzleT = rnd(15, 30);
        else if (playing) { table.occ = c; c.perch = table; c.path = []; c.act = 'toPerch'; this.puzzleT = rnd(15, 30); }   // no way through: they find one
        else this.puzzleT = 4;
        if (table.occ === c) c.nosy = true;
      }
    }
    const c = this.puzzleVisitor;
    J.tick(dt);   // a paw already on the board finishes its move, or backs away
    if (!c || c.ctl || !J.placed) { if (J.paw?.state === 'reach') J.paw.state = 'back'; this.pawT = 4; J.visitor(c?.name ?? null); return; }
    if (c.sleeping) { if (!playing) { J.visitor(c.name); return; } c.wake(); c.sleeping = false; }
    if (this.pawT === 4) { this.api.icon(c, '👀'); this.api.toast(`🧩 ${c.name} is on your jigsaw… shoo them off!`, 'warn'); if (playing) this.pawT = 1.5; }
    this.jigsaw.visitor(c.name);
    c.actT = Math.max(c.actT, 3);   // they're not leaving on their own while there's still something to wreck
    if (J.paw || (this.pawT -= dt) > 0) return;
    this.pawT = rnd(2.5, 5);
    const k = () => (Math.random() < 0.18 ? J.pieces.length : 2 + Math.floor(Math.random() * 5));
    // while you're looking at the puzzle you get to see it coming, and can tap the paw
    if (J.open) J.reach(c.coat ?? c.model?.coatName, (piece) => this.wreck(c, k(), piece));
    else this.wreck(c, k());
  }
  wreck(c, k, first) {
    const all = k >= this.jigsaw.placed, n = this.jigsaw.disturb(k, first);
    if (!n) return;
    c.swipeT = 0.45;
    this.api.toast(all ? `😾 ${c.name} has destroyed the whole jigsaw!` : `🧩 ${c.name} swiped ${n} piece${n > 1 ? 's' : ''} out of the jigsaw!`, all ? 'bad' : 'warn');
    if (all) this.shoo();
  }
  /** off the table with you */
  shoo() {
    const c = this.puzzleVisitor; if (!c) return;
    c.scare(2.5, PUZZLE.x, PUZZLE.z); this.api.icon(c, '💨'); this.puzzleT = this.jigsaw.open ? rnd(9, 16) : rnd(25, 50);
    this.jigsaw.visitor(null);
  }

  // ------------------------------------------------------------ dinner for a guest
  invite() {
    if (this.dinner) return;
    const seed = 1000 + this.G.day * 17;
    const who = { A: makePerson(seed), x: GATE.x, z: GATE.z, yaw: 0, path: [{ ...PORCH }], name: pick(['Margaret', 'Harold', 'Dorothy', 'Stanley', 'Peggy', 'Walter', 'Maureen', 'Arthur']) };
    this.api.scene.add(who.A.g); pose(who);
    this.dinner = { who, state: 'arriving', food: 'none', t: 0, cook: 0 };
    this.api.toast(`🍲 ${who.name} is coming for dinner! Fetch ingredients from the fridge and get cooking`, 'good');
  }
  endDinner() {
    const d = this.dinner; this.dinner = null;
    if (d) this.api.scene.remove(d.who.A.g);
    if (this.pot) { this.pot.visible = this.veg.visible = this.plate.visible = false; for (const s of this.steam) s.material.opacity = 0; }
  }
  letIn() {
    const d = this.dinner, W = this.G.world;
    if (!d || d.state !== 'waiting') return;
    W.setDoor('front', true);
    d.state = 'coming'; d.who.path = [{ x: 1.0, z: 6.0 }, { x: 1.0, z: 5.0 }];
    this.api.toast(`👋 "Lovely to see you, dear!" ${d.who.name} comes in`);
  }
  updateDinner(dt) {
    const d = this.dinner; if (!d) return;
    const G = this.G, W = G.world, who = d.who;
    d.t += dt;
    const arrived = walk(who, W, dt, 1.0);
    if (d.state === 'arriving' && arrived) { d.state = 'waiting'; who.yaw = 0; this.api.toast(`🚪 ${who.name} is at the front door — let them in`, 'good'); }
    else if (d.state === 'coming' && arrived) { d.state = 'toChair'; goTo(who, W, { x: CHAIR.x + 0.6, z: CHAIR.z + 0.15 }); }
    else if (d.state === 'toChair') {
      if (arrived || (who.walkT += dt) > 12) { d.state = 'seated'; who.x = CHAIR.x; who.z = CHAIR.z; who.yaw = 0; who.path = []; d.t = 0; if (W.doorOpen('front')) W.setDoor('front', false); if (d.food !== 'served') this.api.toast(`${who.name}: "Something smells… well, I can't wait!"`); }
    } else if (d.state === 'seated') {
      if (d.food === 'served') {
        if (Math.random() < dt * 0.3) this.api.icon({ x: who.x, y: 1.1, z: who.z, size: 0.5 }, pick(['😋', '🍲', '💬']));
        this.food.scale.setScalar(Math.max(0.05, 1 - d.t / 22));
        // somebody else fancies that dinner
        const thief = !d.stolen && G.cats.find((c) => !c.dead && c.perch?.n === 'table' && c.act === 'perched');
        if (thief && d.t > 4) { d.stolen = true; thief.hunger = 0; thief.hungry = false; this.api.icon(thief, '😋'); this.api.toast(`😼 ${thief.name} pinched a mouthful off ${who.name}'s plate!`, 'warn'); }
        if (d.t > 22) this.goodbye(true);
      } else if (G.hour >= 23 || d.t > 420) this.goodbye(false);
    } else if (d.state === 'leaving') {
      if (W.inHouse(who.x, who.z) && who.z > 4) W.setDoor('front', true);
      if (arrived || (who.walkT += dt) > 20) { W.setDoor('front', false); this.endDinner(); return; }
    }
    if (d.state === 'waiting' && d.t > 240) this.goodbye(false);
    pose(who, d.state === 'seated');
    // the cooking
    if (d.food === 'cooking') {
      d.cook += dt;
      if (d.cook > 10 && d.cook - dt <= 10) this.api.toast('🍲 Dinner is ready — take it off the stove before it burns!', 'good');
      if (d.cook > 28) { d.food = 'burnt'; this.api.toast('🔥 Dinner is burnt! Throw it out and start again', 'bad'); }
    }
  }
  goodbye(fed) {
    const d = this.dinner, who = d.who, W = this.G.world;
    if (fed) { this.G.bag += 3; this.cheer(12); this.api.toast(`💐 ${who.name}: "That was wonderful!" They brought you 3 portions of kibble as a thank you`, 'good'); }
    else this.api.toast(`😕 ${who.name}: "Perhaps another time, then." They leave hungry`, 'warn');
    this.plate.visible = false; d.food = 'gone';
    const inside = W.inHouse(who.x, who.z);
    d.state = 'leaving'; who.walkT = 0;
    if (inside) { who.x += 0.6; goTo(who, W, { x: 1.0, z: 5.0 }); who.path.push({ x: 1.0, z: 6.0 }, { ...PORCH }, { ...GATE }); }
    else who.path = [{ ...GATE }];
  }
  cookAction(spot) {
    const d = this.dinner;
    if (!d || d.state === 'leaving') { this.api.toast(spot === 'stove' ? 'Nothing to cook — ring a friend on the telephone first ☎️' : 'Plenty of food. Nobody to cook it for, though'); return; }
    if (spot === 'fridge') {
      if (d.food === 'none') { d.food = 'bought'; this.veg.visible = true; this.api.toast('🥕 You set the ingredients out by the stove', 'good'); }
    } else if (spot === 'stove') {
      if (d.food === 'none') this.api.toast('Get the ingredients from the fridge first 🥕');
      else if (d.food === 'bought') { d.food = 'cooking'; d.cook = 0; this.veg.visible = false; this.pot.visible = true; this.api.toast('🍳 The stew is on. Give it a little while…'); }
      else if (d.food === 'cooking') { if (d.cook < 10) this.api.toast('Not done yet'); else { d.food = 'cooked'; this.pot.visible = false; this.api.toast('🍲 Cooked to perfection. Carry it to the dining table', 'good'); } }
      else if (d.food === 'burnt') { d.food = 'none'; this.pot.visible = false; this.api.toast('🗑️ Into the bin it goes. Back to the fridge…'); }
    } else if (spot === 'table') {
      if (d.food !== 'cooked') return;
      if (d.state !== 'seated') { this.api.toast(`Wait until ${d.who.name} is at the table`); return; }
      d.food = 'served'; d.t = 0; this.plate.visible = true; this.food.scale.setScalar(1); this.api.toast(`🍽️ Dinner is served!`, 'good');
    }
  }
  updateSteam(time) {
    const d = this.dinner, on = d && (d.food === 'cooking' || d.food === 'burnt'), burnt = d?.food === 'burnt';
    this.stew.material.color.set(burnt ? 0x14100c : 0xc8782a);
    this.steam.forEach((s, i) => {
      const k = (time * (burnt ? 0.35 : 0.55) + i / this.steam.length) % 1;
      s.position.set(STOVE.x + Math.sin(i * 2.3 + time) * 0.05, STOVE.y + 0.14 + k * 0.45, STOVE.z + Math.cos(i * 1.7 + time) * 0.05);
      s.scale.setScalar(0.5 + k * 1.4);
      s.material.color.set(burnt ? 0x333333 : 0xffffff);
      s.material.opacity = on ? (1 - k) * (burnt ? 0.6 : d.cook > 10 ? 0.35 : 0.18) : 0;
    });
  }

  // ------------------------------------------------------------ the grandson
  startKid(until = this.G.day + 2, already = false) {
    if (this.kid) return;
    const A = makePerson(77, false, { skirt: false, style: 0, top: 0xe6503c, tone: 0xf0c6a4, hair: 0xb5793a });
    A.g.scale.setScalar(0.66); A.head.scale.setScalar(1.45);
    this.api.scene.add(A.g);
    const from = already ? { x: -1.0, z: 1.2 } : GATE;
    this.kid = { A, x: from.x, z: from.z, yaw: 0, path: already ? [] : [{ ...PORCH }, { x: 1.0, z: 5.0 }], state: already ? 'think' : 'arrive', t: 2, until, sitY: -0.36, calm: 0 };
    pose(this.kid);
    if (!already) { this.G.world.setDoor('front', true); this.api.toast('👦 Your grandson Timmy has come to stay for a few days. The cats are not pleased', 'warn'); }
  }
  endKid() { if (this.kid) this.api.scene.remove(this.kid.A.g); this.kid = null; }
  updateKid(dt) {
    const k = this.kid; if (!k) return;
    const G = this.G, W = G.world, night = G.hour >= 21 || G.hour < 7;
    k.t -= dt; k.calm -= dt;
    const running = k.state === 'chase' || k.state === 'flee';
    const arrived = walk(k, W, dt, running ? 2.3 : 1.25);
    if (!arrived && (k.walkT = (k.walkT ?? 0) + dt) > 14) k.path = [];
    for (const [n, D] of Object.entries(W.doors)) if (!D.open && k.path.length && Math.hypot(k.x - D.x, k.z - D.z) < 0.9) W.setDoor(n, true);
    let sit = false;
    switch (k.state) {
      case 'arrive': if (arrived || !k.path.length) { W.setDoor('front', false); k.state = 'think'; k.t = 1; } break;
      case 'flee': if (arrived || k.t <= 0) { k.state = 'think'; k.t = 1; } break;
      case 'chase': {
        const c = k.target;
        if (!c || c.dead || k.t <= 0 || !c.inside) { k.state = 'think'; k.t = 1; break; }
        if ((k.repath = (k.repath ?? 0) - dt) <= 0) { k.repath = 0.5; goTo(k, W, c); }
        if (dist(k, c) < 0.85 && c.y < 1.2 && !c.jump) {
          c.scare(3, k.x, k.z); c.stress = Math.min(30, c.stress + 2.5); c.affection = Math.max(0, c.affection - 2);
          this.api.icon(c, '🙀'); this.api.toast(pick([`👦 Timmy grabbed ${c.name}'s tail!`, `👦 "BOO!" Timmy made ${c.name} leap out of their fur`, `👦 Timmy tried to put a sock on ${c.name}`]), 'warn');
          k.state = 'think'; k.t = 3;
        }
        break;
      }
      case 'smash':
        if (arrived || !k.path.length) { const it = k.target; if (dist(k, { x: it.def.x, z: it.def.z }) < 1.6) this.knock(it, 'Timmy'); k.state = 'think'; k.t = 2.5; }
        break;
      case 'calm': case 'sleep':
        sit = k.path.length === 0;
        if (k.state === 'sleep') { if (sit) { k.x = -3.08; k.z = 2.6; k.yaw = Math.PI / 2; k.sitY = -0.12; if (Math.random() < dt * 0.4) this.api.icon({ x: k.x, y: 0.9, z: k.z, size: 0.4 }, '💤'); } if (!night) { k.state = 'think'; k.t = 1; k.x = -3.9; k.sitY = -0.36; } }
        else if (k.calm <= 0) { k.state = 'think'; k.t = 1; }
        break;
      default: {   // think
        if (k.t > 0) break;
        if (G.day >= k.until && G.hour >= 10 && G.hour < 21) { k.state = 'leave'; goTo(k, W, { x: 1.0, z: 5.0 }); k.path.push({ x: 1.0, z: 6.0 }, { ...PORCH }, { ...GATE }); W.setDoor('front', true); this.api.toast('👦 "Bye Gran! Bye cats!" Timmy\'s going home. The house sighs with relief', 'good'); break; }
        if (night) { k.state = 'sleep'; goTo(k, W, { x: -3.9, z: 2.6 }); break; }
        const r = Math.random(), cat = pick(G.cats.filter((c) => !c.dead && c.inside && !c.ctl && c.y < 0.7)), it = pick(this.items.filter((i) => i.state === 'ok' && i.perch));
        if (r < 0.45 && cat) { giggle(); k.state = 'chase'; k.target = cat; k.t = 9; k.repath = 0; }
        else if (r < 0.6 && it && this.messes.length < 3) { k.state = 'smash'; k.target = it; goTo(k, W, { x: it.perch.ax, z: it.perch.az }); }
        else { const q = W.randomIn(pick(['liv', 'liv', 'kit', 'bed']), 0.35); if (q) goTo(k, W, q); k.t = rnd(3, 7); }
      }
      case 'leave':
        if (k.state === 'leave' && (arrived || !k.path.length)) { W.setDoor('front', false); this.endKid(); this.nextKid = G.day + 4 + Math.floor(Math.random() * 4); return; }
    }
    pose(k, sit);
  }
  biscuit() {
    const k = this.kid; if (!k || k.state === 'leave' || k.state === 'arrive') return;
    k.state = 'calm'; k.calm = 35; k.path = []; this.api.icon({ x: k.x, y: 1.0, z: k.z, size: 0.4 }, '🍪');
    this.api.toast('🍪 "Thanks Gran!" Timmy sits quietly with a biscuit', 'good');
  }
  sprayKid() {
    const k = this.kid; if (!k || k.state === 'flee' || k.state === 'leave' || k.state === 'arrive') return;
    const P = this.G.player.pos, a = Math.atan2(k.x - P.x, k.z - P.z);
    const W = this.G.world, to = { x: k.x + Math.sin(a) * 3, z: k.z + Math.cos(a) * 3 };
    goTo(k, W, W.inHouse(to.x, to.z) && W.free(to, 0.35, true) ? to : W.randomIn('liv', 0.35) ?? k);
    k.state = 'flee'; k.t = 5; this.api.icon({ x: k.x, y: 1.0, z: k.z, size: 0.4 }, '💦');
    this.api.toast('💦 "Not the water, Gran!" Timmy runs off giggling');
  }

  // ------------------------------------------------------------ vacuum, wool, parcel
  updateVac(dt, host) {
    const v = this.vac, W = this.G.world;
    const home = dist(v, DOCK) < 0.25;
    if (v.on) {
      if (v.turn > 0) { v.turn -= dt; v.yaw += dt * 2.6 * v.dir; }
      else {
        const p = { x: v.x + Math.sin(v.yaw) * 0.4 * dt, z: v.z + Math.cos(v.yaw) * 0.4 * dt };
        const hit = W.collide(p, 0.23, false) || !W.inHouse(p.x, p.z);
        if (W.inHouse(p.x, p.z)) { v.x = p.x; v.z = p.z; }
        if (hit) { v.turn = rnd(0.5, 1.7); v.dir = Math.random() < 0.5 ? -1 : 1; }
      }
    }
    v.g.position.set(v.x, 0, v.z); v.g.rotation.y = v.yaw;
    const ear = this.G.cat ?? this.G.player.pos, near = 1 - Math.hypot(ear.x - v.x, ear.z - v.z) / 10;
    whirr(v.on && near > 0, 0.16 * near);
    v.lamp.material.emissive.set(v.on ? 0x39ff6a : home ? 0x2060ff : 0x000000);
    Object.assign(v.perch, { x: v.x, z: v.z, ax: v.x - Math.sin(v.yaw) * 0.45, az: v.z - Math.cos(v.yaw) * 0.45 });
    if (!host) return;
    // cats can't resist a ride
    let c = v.perch.occ;
    if (c && (c.perch !== v.perch || c.dead)) c = v.perch.occ = null;
    if (c) { if (c.act === 'perched') { c.x = v.x; c.z = v.z; c.y = v.perch.y; c.yaw = v.yaw; c.prev = { x: c.x, z: c.z }; c.syncTransform(); } return; }
    if (!v.on) return;
    const rider = this.G.cats.find((o) => !o.dead && !o.ctl && !o.sleeping && o.act === 'idle' && o.age > 1.5 && dist(o, v) < 1.5);
    if (rider && Math.random() < dt * 0.9) {
      v.perch.occ = rider; rider.perch = v.perch; rider.startJump(v.x, v.perch.y, v.z, 'perched', 0.22);
      this.api.toast(`🤖 ${rider.name} is riding the robot vacuum!`, 'good');
    }
  }
  updateYarn(dt, host) {
    const y = this.yarn, W = this.G.world;
    y.cool -= dt;
    const push = (from, power) => { const dx = y.x - from.x, dz = y.z - from.z, d = Math.hypot(dx, dz) || 1; y.vx = (dx / d) * power + rnd(-0.3, 0.3); y.vz = (dz / d) * power + rnd(-0.3, 0.3); y.cool = 0.5; };
    if (y.cool <= 0 && dist(this.G.player.pos, y) < 0.42) push(this.G.player.pos, 1.8);
    if (host) for (const c of this.G.cats) {
      if (c.dead || c.y > 0.2) continue;
      const d = dist(c, y);
      if (y.cool <= 0 && d < 0.3) { push(c, 1.3); c.swipeT = 0.35; c.affection = Math.min(100, c.affection + 1); c.stress = Math.max(0, c.stress - 1); }
      else if (c.act === 'idle' && !c.ctl && !c.sleeping && d < 2.2 && c.age < 8 && Math.random() < dt * 0.12) { c.act = 'walk'; c.path = [{ x: y.x, z: y.z }]; }
    }
    const sp = Math.hypot(y.vx, y.vz);
    if (sp > 0.02) {
      const p = { x: y.x + y.vx * dt, z: y.z + y.vz * dt }, was = { ...p };
      W.collide(p, 0.07, false);
      if (Math.abs(p.x - was.x) > 1e-4) y.vx *= -0.6; if (Math.abs(p.z - was.z) > 1e-4) y.vz *= -0.6;
      y.ball.rotation.x += (p.z - y.z) / 0.068; y.ball.rotation.z -= (p.x - y.x) / 0.068;
      y.x = p.x; y.z = p.z;
      const f = Math.exp(-dt * 1.3); y.vx *= f; y.vz *= f;
    }
    y.g.position.set(y.x, 0.069, y.z);
  }
  openParcel() {
    const p = this.parcel; if (p.state !== 'closed') return;
    p.state = 'open'; this.sync();
    const gift = pick(['kibble', 'catnip', 'wool']);
    if (gift === 'kibble') { this.G.bag += 4; this.api.toast('📦 Inside: a sample sack of kibble (4 portions)! The cats want the box', 'good'); }
    else if (gift === 'catnip') { this.cheer(10); this.api.toast('📦 Inside: catnip mice! Everybody goes a bit silly. The cats also want the box', 'good'); }
    else { Object.assign(this.yarn, { x: p.perch.ax, z: p.perch.az, vx: -1.5, vz: -1 }); this.api.toast('📦 Inside: nothing but your own ball of wool?! Still, the cats want the box', 'good'); }
  }
  updateParcel(dt) {
    const p = this.parcel; if (p.state !== 'open') return;
    const perch = p.perch;
    if (perch.occ && (perch.occ.perch !== perch || perch.occ.dead)) perch.occ = null;
    if (perch.occ || Math.random() > dt * 0.25) return;
    const c = this.G.cats.find((o) => !o.dead && !o.ctl && !o.sleeping && o.act === 'idle' && dist(o, perch) < 3 && o.inside);
    if (!c) return;
    perch.occ = c; c.perch = perch;
    if (!c.goTo(perch.ax, perch.az, 'toPerch')) c.releasePerch();
  }

  // ------------------------------------------------------------ each frame
  update(dt, time) {
    const G = this.G, host = !this.api.isGuest();
    for (const f of [...this.falling]) {
      f.t += dt / 0.55;
      const t = Math.min(1, f.t), o = f.it.obj;
      o.position.set(f.fx + (f.tx - f.fx) * t, f.it.def.y * (1 - t * t), f.fz + (f.tz - f.fz) * t);
      o.rotation.set(t * 3.4, 0, t * 2.1);
      if (t >= 1) { this.falling.splice(this.falling.indexOf(f), 1); o.visible = false; f.it.state = 'gone'; this.addMess(f.it.def, f.tx, f.tz); for (const c of G.cats) if (!c.dead && dist(c, { x: f.tx, z: f.tz }) < 1.6) c.scare(1.5, f.tx, f.tz); }
    }
    this.broom.visible = !!this.sweeping;
    if (this.sweeping) {
      const s = this.sweeping; s.t -= dt;
      this.broom.position.x = 0.18 + Math.sin(time * 11) * 0.09; this.broom.rotation.z = Math.sin(time * 11) * 0.25;
      s.m.obj.scale.setScalar(clamp(s.t / 1.6, 0.05, 1));
      this.api.hands.visible = false;
      if (s.t <= 0) { this.sweeping = null; this.api.hands.visible = !G.carried && !G.cat; if (this.messes.includes(s.m)) this.removeMess(s.m); }
    }
    this.updateVac(dt, host);
    this.updateYarn(dt, host);
    if (this.solitaire.open) { const a = G.cats.find((c) => !c.dead && (c.fighting || c.sick || c.hungry)); this.solitaire.note(a ? `🐱 ${a.name} ${a.fighting ? 'is fighting!' : a.sick ? 'is sick' : 'is hungry'}` : this.dinner?.food === 'cooking' && this.dinner.cook > 10 ? '🍲 Dinner is ready!' : this.dinner?.state === 'waiting' ? '🚪 Someone is at the door' : ''); }
    if (!host) return;
    this.schedule();
    this.mischief(dt);
    this.puzzleCat(dt);
    this.updateDinner(dt);
    this.updateSteam(time);
    this.updateKid(dt);
    this.updateParcel(dt);
  }
  schedule() {
    const G = this.G;
    if (this.lastHour === G.hour) return;
    const first = this.lastHour === null; this.lastHour = G.hour;
    if (first) { this.lastDay = G.day; return; }
    if (G.hour === 7) {
      for (const it of this.items) if (it.state === 'gone' && !this.messes.some((m) => m.def === it.def)) { it.state = 'ok'; it.obj.visible = true; it.obj.position.set(it.def.x, it.def.y, it.def.z); it.obj.rotation.set(0, 0, 0); }
      if (this.parcel.state === 'open' && !this.parcel.perch.occ && G.day > this.nextParcel - 2) { this.parcel.state = 'none'; this.sync(); }
    }
    if (G.hour === 9 && this.parcel.state === 'none' && G.day >= this.nextParcel) { this.parcel.state = 'closed'; this.nextParcel = G.day + 3; this.sync(); this.api.toast('📦 A parcel has arrived — it\'s just inside the front door', 'good'); }
    if (G.hour === 11 && !this.kid && G.day >= this.nextKid) this.startKid();
    if (G.hour === 17 && !this.dinner && G.day >= this.nextDinner) { this.nextDinner = G.day + 3 + Math.floor(Math.random() * 3); this.invite(); }
  }
  /** things to show in the alert list */
  alerts() {
    const out = [], d = this.dinner;
    if (this.messes.length) out.push(['warn', `🧹 ${this.messes.length === 1 ? `Broken ${this.messes[0].def.name}` : `${this.messes.length} messes`} to sweep up`]);
    if (d && d.state !== 'leaving') {
      const next = { none: 'get ingredients from the fridge', bought: 'put them on the stove', cooking: d.cook > 10 ? 'take it off the stove!' : 'cooking…', cooked: 'serve it at the table', burnt: 'burnt! throw it out', served: 'enjoying dinner' }[d.food];
      out.push([d.food === 'burnt' || (d.food === 'cooking' && d.cook > 10) ? 'bad' : '', `🍲 ${d.who.name}: ${d.state === 'waiting' ? 'at the front door' : next ?? ''}`]);
    }
    if (this.puzzleVisitor && this.jigsaw.placed) out.push(['bad', `🧩 ${this.puzzleVisitor.name} is on your jigsaw!`]);
    if (this.kid) out.push(['', `👦 Timmy is staying until day ${this.kid.until}`]);
    return out;
  }

  // ------------------------------------------------------------ aiming and using
  /** what the crosshair is on: { msg, use() } or null */
  target() {
    const G = this.G, near = this.api.nearPoint, host = !this.api.isGuest();
    const at = (p, r, reach = 2.8) => near(p, r, reach);
    const L = G.world.laptop;
    if (at(L, 0.24, 2.4)) return { msg: '🖥️ [E] Play solitaire on the computer', use: () => this.openGame(this.solitaire) };
    if (at(PUZZLE, 0.42, 2.8) && !this.puzzleVisitor) return { msg: `🧩 [E] ${this.jigsaw.complete ? 'Admire the jigsaw' : `Do the jigsaw (${this.jigsaw.placed}/${this.jigsaw.pieces.length})`}`, use: () => this.openGame(this.jigsaw) };
    if (!host) return null;
    if (this.puzzleVisitor && at(PUZZLE, 0.42, 2.8)) return { msg: `🧩 [E] Shoo ${this.puzzleVisitor.name} off the jigsaw`, use: () => this.shoo() };
    for (const m of this.messes) if (at({ x: m.x, y: 0.04, z: m.z }, 0.34, 3.4)) return { msg: `🧹 [E] Sweep up the broken ${m.def.name}`, use: () => this.clean(m) };
    const d = this.dinner;
    if (d && d.state === 'waiting' && (at({ x: d.who.x, y: 1.2, z: d.who.z }, 0.55, 4) || at({ x: 1.0, y: 1.1, z: 6 }, 0.6, 3))) return { msg: `🚪 [E] Let ${d.who.name} in`, use: () => this.letIn() };
    const k = this.kid;
    if (k && (at({ x: k.x, y: 0.85, z: k.z }, 0.3, 2.8) || at({ x: k.x, y: 0.5, z: k.z }, 0.3, 2.8))) return { msg: k.state === 'calm' ? '👦 Timmy is being good. For now' : '👦 [E] Give Timmy a biscuit · or spray him (4)', use: () => this.biscuit() };
    if (at(PHONE, 0.2, 2.6)) return { msg: d || k ? '☎️ [E] Telephone' : '☎️ [E] Ring a friend for dinner', use: () => this.phone() };
    if (d?.food === 'cooked' && at(PLATE, 0.45, 3)) return { msg: '🍽️ [E] Serve dinner', use: () => this.cookAction('table') };
    if (at(STOVE, 0.34, 2.8)) return { msg: `🍳 [E] ${!d ? 'Stove' : d.food === 'bought' ? 'Start cooking' : d.food === 'cooking' ? (d.cook > 10 ? 'Take dinner off the stove' : 'Stir (nearly there…)') : d.food === 'burnt' ? 'Throw out the burnt dinner' : 'Stove'}`, use: () => this.cookAction('stove') };
    if (d?.food === 'none' && at(FRIDGE, 0.5, 2.8)) return { msg: '🥕 [E] Get ingredients from the fridge', use: () => this.cookAction('fridge') };
    if (this.parcel.state === 'closed' && at({ x: PARCEL.x, y: 0.18, z: PARCEL.z }, 0.34, 3)) return { msg: '📦 [E] Open the parcel', use: () => this.openParcel() };
    if (at({ x: this.vac.x, y: 0.06, z: this.vac.z }, 0.26, 3)) return { msg: `🤖 [E] Switch the robot vacuum ${this.vac.on ? 'off' : 'on'}`, use: () => { this.vac.on = !this.vac.on; this.api.toast(this.vac.on ? '🤖 The robot vacuum trundles off' : '🤖 Robot vacuum off'); } };
    if (at({ x: this.yarn.x, y: 0.07, z: this.yarn.z }, 0.2, 2.6)) return { msg: '🧶 [E] Roll the ball of wool', use: () => { const P = G.player, fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw); Object.assign(this.yarn, { vx: fx * 2.6, vz: fz * 2.6, cool: 0.8 }); } };
    for (const it of this.items) if (it.state === 'ok' && at({ x: it.def.x, y: it.def.y + 0.08, z: it.def.z }, 0.13, 2.4)) return { msg: `Your ${it.def.name}. Best keep an eye on it…`, use: () => this.api.toast(`You straighten the ${it.def.name} fondly`) };
    return null;
  }
  interact() { const t = this.target(); if (!t) return false; t.use(); return true; }
  phone() {
    // dinner first; otherwise the grandson
    if (this.dinner && this.kid) this.api.toast('☎️ You have quite enough company already');
    else if (!this.dinner && this.G.hour >= 8 && this.G.hour < 21) this.invite();
    else if (!this.kid && this.G.hour >= 7 && this.G.hour < 20) this.startKid();
    else this.api.toast('☎️ Nobody answers. Try again during the day');
  }

  // ------------------------------------------------------------ being a cat
  /** the ornament or thing the cat you're playing could paw at */
  catThing(c) {
    if (this.api.isGuest()) return null;
    const it = this.items.find((i) => i.state === 'ok' && dist(c, i.def) < 0.85 && Math.abs(c.y - i.def.y) < 0.35);
    if (it) return { msg: `[E] Push the ${it.def.name} off 😼`, use: () => { c.swipeT = 0.45; if (c.ctl) c.ctl.swipeT = 0.35; this.knock(it, c.name); } };
    if (c.perch?.n === 'puzzle' && this.jigsaw.placed) return { msg: '[E] Wreck the jigsaw 😼', use: () => { if (c.ctl) c.ctl.swipeT = 0.35; this.wreck(c, 6); } };
    return null;
  }
}
