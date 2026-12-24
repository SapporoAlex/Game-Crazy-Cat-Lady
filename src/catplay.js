// Playing as a cat.
// While you're a cat, the old lady stays in the game as G.player: the AI below moves her about, so the cats, the cars,
// the full-moon cats and a co-op friend treat her just as before. The camera follows your cat instead (G.cat).
// The cat itself is steered in cat.js (cat.ctl holds the input). In co-op the host moves every cat; each player's own
// computer runs their own old lady.
import * as THREE from 'three';
import { thud, hiss } from './audio.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };

export const LADY_NAMES = ['Edith', 'Mabel', 'Agnes', 'Doris', 'Ethel', 'Hilda', 'Winifred', 'Gertrude', 'Beryl', 'Olga'];
export const LADY_LOOKS = [0xa6d4f2, 0xf2c4dc, 0xd9c8f5, 0xf7dfa0, 0xbfe6d2, 0xf5bfa8];

// ------------------------------------------------------------------ the old lady on her own
const WALK = 1.35, CHASE = 3.0, CATCH = 0.68;
export class LadyAI {
  /** api: { G, toast, guest(), send(act), fillBowl(), scoopFloor(p), scoopTray(), pressTV(), setDoor(n, open), icon(ch), caught(), hit(car) } */
  constructor(api) { this.api = api; this.reset(); }
  reset() { this.state = 'think'; this.t = 1; this.path = []; this.task = null; this.stuckT = 0; this.last = null; this.tries = 0; this.stun = 0; this.repath = 0; this.held = 0; this.opened = null; this.walk = 0; }
  get P() { return this.api.G.player; }
  get angry() { return this.state === 'chase'; }
  begin() { this.reset(); if (this.api.G.seat) { this.state = 'tv'; this.t = rnd(10, 25); } }

  /** the cat you're playing just clawed her */
  scratched() {
    const G = this.api.G;
    if (this.P.dead) return;
    if (G.seat) this.stand();
    hiss(0.3, 0.3); thud(150, 0.2); this.api.icon('💢');
    if (!this.angry) this.api.toast(`👵 "Ouch! Come here, you little rascal!" ${G.lady.name} is after you — run!`, 'bad');
    this.state = 'chase'; this.t = 30; this.stun = 1.1; this.path = []; this.repath = 0; this.held = 0; this.tries = 0;
  }
  sit(st) {
    const G = this.api.G, P = this.P;
    G.standAt = { x: P.pos.x, z: P.pos.z }; G.seat = st; P.pos.set(st.x, 0, st.z); P.yaw = st.face + Math.PI; P.pitch = -0.12;
  }
  stand() {
    const G = this.api.G, P = this.P, st = G.seat, a = G.standAt; if (!st) return;
    G.seat = null;
    const to = a && G.world.free(a, 0.3, true) ? a : { x: st.x + Math.sin(st.face) * 0.6, z: st.z + Math.cos(st.face) * 0.6 };
    P.pos.set(to.x, 0, to.z); G.world.collide(P.pos, 0.3, false);
    if (G.lapCat) G.lapCat.leaveLap?.();
  }
  faceTo(x, y, z, dt, k = 8) {
    const P = this.P, dx = x - P.pos.x, dz = z - P.pos.z;
    P.yaw += wrap(Math.atan2(-dx, -dz) - P.yaw) * Math.min(1, dt * k);
    P.pitch = Math.atan2(y - 1.55, Math.hypot(dx, dz) || 0.1);
  }
  go(x, z) { const p = this.api.G.world.path(this.P.pos, { x, z }, 'lady'); this.path = p ?? []; return !!p; }
  /** walk the path; true when there */
  follow(dt, sp) {
    const P = this.P, W = this.api.G.world, q = this.path[0];
    if (!q) return true;
    const dx = q.x - P.pos.x, dz = q.z - P.pos.z, d = Math.hypot(dx, dz);
    if (d < (this.path.length > 1 ? 0.22 : 0.12)) { this.path.shift(); return !this.path.length; }
    P.yaw += wrap(Math.atan2(-dx, -dz) - P.yaw) * Math.min(1, dt * 9); P.pitch = -0.08;
    const m = Math.min(d, sp * dt); P.pos.x += dx / d * m; P.pos.z += dz / d * m;
    for (const [n, D] of Object.entries(W.doors)) if (!D.open && Math.hypot(P.pos.x - D.x, P.pos.z - D.z) < 0.95) { this.api.setDoor(n, true); this.opened = n; }
    W.collide(P.pos, 0.3, false);
    this.stuckT += dt;
    if (this.stuckT > 1) {
      if (this.last && Math.hypot(P.pos.x - this.last.x, P.pos.z - this.last.z) < 0.15) { this.path = []; this.tries++; this.repath = 0; }
      this.last = { x: P.pos.x, z: P.pos.z }; this.stuckT = 0;
    }
    return false;
  }
  think() {
    const { G } = this.api, W = G.world, P = this.P, jobs = [];
    const lot = W.lot, poop = G.poops.floor.filter((p) => p.z < lot.z1 - 0.3 && Math.abs(p.x) < lot.x1 - 0.4)
      .sort((a, b) => Math.hypot(a.x - P.pos.x, a.z - P.pos.z) - Math.hypot(b.x - P.pos.x, b.z - P.pos.z))[0];
    if (poop) jobs.push({ kind: 'poop', p: poop, x: poop.x, z: poop.z, y: 0.03 });
    if (G.poops.tray.length) jobs.push({ kind: 'tray', x: W.tray.x, z: W.tray.z, y: W.tray.y, ax: W.tray.ax, az: W.tray.az });
    if (G.bowl.food < G.bowl.max && G.bag > 0) jobs.push({ kind: 'bowl', x: W.bowl.x, z: W.bowl.z, y: W.bowl.y, ax: W.bowl.ax, az: W.bowl.az });
    for (const m of G.extras?.messes ?? []) jobs.push({ kind: 'mess', m, x: m.x, z: m.z, y: 0.03 });
    if (jobs.length && this.tries < 3) {
      const j = this.task = jobs[Math.floor(Math.random() * jobs.length)];
      if (G.seat) this.stand();
      if (this.go(j.ax ?? j.x, j.az ?? j.z)) { this.state = 'toJob'; return; }
      this.tries++;
    }
    this.tries = 0;
    if (G.seat) { this.state = 'tv'; this.t = rnd(12, 25); return; }
    const seats = W.seats.filter((s) => W.inHouse(s.x, s.z) && Math.hypot(s.x - W.tv.x, s.z - W.tv.z) < 6 && Math.sin(s.face) * (W.tv.x - s.x) + Math.cos(s.face) * (W.tv.z - s.z) > 0
      && !(G.others ?? []).some((o) => Math.hypot(o.pos.x - s.x, o.pos.z - s.z) < 0.4));
    const s = this.task = seats[Math.floor(Math.random() * seats.length)];
    if (s && this.go(s.x + Math.sin(s.face) * 0.55, s.z + Math.cos(s.face) * 0.55)) this.state = 'toTV'; else this.t = 2;
  }
  update(dt, cat) {
    const { G } = this.api, P = this.P, W = G.world;
    P.eye.set(P.pos.x, G.seat ? G.seat.y + 0.68 : 1.55, P.pos.z);
    if (P.dead) return;
    this.t -= dt;
    // cars don't stop for her when she isn't looking where she's going
    for (const c of G.traffic.cars) if (c.v > 2 && Math.abs(P.pos.x - c.x) < 2.1 && Math.abs(P.pos.z - c.z) < 1.05) { this.api.hit(c); return; }
    // she shuts the door behind her once she's back inside
    if (this.opened && !this.angry && W.inHouse(P.pos.x, P.pos.z)) { const D = W.doors[this.opened]; if (Math.hypot(P.pos.x - D.x, P.pos.z - D.z) > 1.2) { if (D.open && !G.cats.some((c) => Math.hypot(c.x - D.x, c.z - D.z) < 0.6)) this.api.setDoor(this.opened, false); this.opened = null; } }
    P.tool = this.state === 'job' || this.state === 'toJob' ? (this.task?.kind === 'bowl' ? 1 : 5) : 0;
    switch (this.state) {
      case 'think': if (this.t <= 0) this.think(); break;
      case 'toJob': case 'job': {
        const j = this.task, d = Math.hypot(j.x - P.pos.x, j.z - P.pos.z);
        if (j.kind === 'poop' && !G.poops.floor.includes(j.p) && this.state === 'toJob') { const same = G.poops.floor.find((q) => Math.hypot(q.x - j.x, q.z - j.z) < 0.05); if (same) j.p = same; else { this.state = 'think'; this.t = 0.5; break; } }
        if (this.state === 'toJob') {
          const there = this.follow(dt, WALK);
          if (d < 0.95 || (there && d < 1.5)) { this.state = 'job'; this.t = 0.9; this.path = []; }
          else if (there) { this.state = 'think'; this.t = 0.5; this.tries++; }
          break;
        }
        this.faceTo(j.x, j.y, j.z, dt);
        if (this.t > 0) break;
        this.tries = 0;
        if (j.kind === 'mess') { this.api.cleanMess(j.m); this.state = 'think'; this.t = rnd(0.8, 1.6); }
        else if (j.kind === 'poop') { this.api.scoopFloor(j.p); this.state = 'think'; this.t = rnd(0.8, 1.6); }
        else if (j.kind === 'tray') { this.api.scoopTray(); this.t = 0.9; if (G.poops.tray.length <= (this.api.guest() ? 1 : 0)) { this.state = 'think'; this.t = rnd(1, 2); } }
        else { this.api.fillBowl(); this.t = 0.8; if (G.bowl.food >= G.bowl.max - (this.api.guest() ? 1 : 0) || G.bag <= (this.api.guest() ? 1 : 0)) { this.state = 'think'; this.t = rnd(1, 2); } }
        break;
      }
      case 'toTV':
        if (this.follow(dt, WALK)) {
          const s = this.task;
          if (Math.hypot(P.pos.x - s.x, P.pos.z - s.z) < 1.3) { this.sit(s); if (!G.tv.on) this.api.pressTV(); this.state = 'tv'; this.t = rnd(18, 35); }
          else { this.state = 'think'; this.t = 1; }
        }
        break;
      case 'tv': if (this.t <= 0) this.think(); break;
      case 'chase': {
        if (!cat || cat.dead) { this.state = 'think'; this.t = 1; break; }
        const d = Math.hypot(cat.x - P.pos.x, cat.z - P.pos.z);
        this.faceTo(cat.x, cat.y + 0.2, cat.z, dt, 6);
        if ((this.stun -= dt) > 0) break;
        if (this.t <= 0) { this.state = 'think'; this.t = 2.5; this.path = []; this.api.toast(`👵 ${G.lady.name} is out of breath and gives up the chase`); break; }
        const reach = W.inHouse(cat.x, cat.z) === W.inHouse(P.pos.x, P.pos.z) || d < 0.5;
        this.held = d < CATCH && reach && cat.y < 1.5 && !cat.jump ? this.held + dt : 0;
        if (this.held > 0.18) { this.state = 'think'; this.t = 1; this.api.caught(); return; }
        this.repath -= dt;
        const q = cat.perch ? { x: cat.perch.ax, z: cat.perch.az } : cat;
        if (this.repath <= 0) { this.repath = 0.35; this.go(q.x, q.z); if (cat.perch && d < 0.95 && !cat.jump) this.held = 1; }
        if (d > CATCH * 0.8) this.follow(dt, CHASE * (this.t > 22 ? 1 : 0.9));
        break;
      }
    }
    P.eye.set(P.pos.x, G.seat ? G.seat.y + 0.68 : 1.55, P.pos.z);
  }
}

// ------------------------------------------------------------------ the camera behind your cat
export class CatCam {
  constructor(G, camera) { this.G = G; this.camera = camera; this.yaw = 0; this.pitch = -0.3; this.dist = 1.9; this.d = 1.2; this.y = 0.3; this.tip = 0; }
  start(cat) { this.yaw = cat.yaw + Math.PI; this.pitch = -0.3; this.d = 0.9; this.y = cat.y + 0.34; }
  look(dx, dy) { this.yaw -= dx; this.pitch = clamp(this.pitch - dy, -1.2, 0.35); }
  zoom(s) { this.dist = clamp(this.dist * (s > 0 ? 1.12 : 0.89), 0.9, 4); }
  update(dt, cat) {
    this.y += (cat.y + 0.2 + 0.18 * cat.size - this.y) * Math.min(1, dt * 10);
    // backed into a corner? look down on the cat from higher up instead
    let want = 0, best = -1;
    for (const t of [0, -0.3, -0.6, -0.9, -1.2]) { const r = this.room(cat, Math.max(-1.35, this.pitch + t)); if (r > best + 0.15) { best = r; want = t; } if (r >= Math.min(1.0, this.dist)) break; }
    this.tip += (want - this.tip) * Math.min(1, dt * 6);
    const pitch = Math.max(-1.35, this.pitch + this.tip), far = this.room(cat, pitch), cp = Math.cos(pitch);
    const fx = cat.x, fz = cat.z, dx = -Math.sin(this.yaw) * cp, dy = Math.sin(pitch), dz = -Math.cos(this.yaw) * cp;
    this.d = far < this.d ? far : this.d + (far - this.d) * Math.min(1, dt * 5);
    this.camera.position.set(fx - dx * this.d, this.y - dy * this.d, fz - dz * this.d);
    this.camera.rotation.set(pitch, this.yaw, 0, 'YXZ');
    cat.group.visible = this.d > 0.32;
  }
  /** how far back the camera can go at this angle before something is in the way */
  room(cat, pitch) {
    const W = this.G.world, cp = Math.cos(pitch), dx = -Math.sin(this.yaw) * cp, dy = Math.sin(pitch), dz = -Math.cos(this.yaw) * cp, inside = W.inHouse(cat.x, cat.z);
    for (let s = 0.25; s <= this.dist; s += 0.06) {
      const y = this.y - dy * s;
      if (y < 0.1 || (inside && y > W.H - 0.15) || this.blocked(cat.x - dx * s, y, cat.z - dz * s, cat)) return Math.max(0.25, s - 0.1);
    }
    return this.dist;
  }
  blocked(x, y, z, cat) {
    const m = 0.09;
    for (const c of this.G.world.info.colliders) {
      if (c.door && this.G.world.doors[c.door].open) continue;
      if (!c.tall && cat.y > 0.1 && cat.x > c.x0 - 0.1 && cat.x < c.x1 + 0.1 && cat.z > c.z0 - 0.1 && cat.z < c.z1 + 0.1) continue;   // the thing the cat is sitting on
      if (x > c.x0 - m && x < c.x1 + m && z > c.z0 - m && z < c.z1 + m && (c.tall || y < c.top + 0.05)) return true;
    }
    return false;
  }
}

// ------------------------------------------------------------------ what your cat can reach
/** the thing in front of the cat that E would use: { kind, label, ... } or null */
export function catTarget(G, cat, yaw) {
  if (!cat || cat.dead || cat.jump) return null;
  const W = G.world, fx = -Math.sin(yaw), fz = -Math.cos(yaw), list = [];
  const add = (kind, x, z, reach, o = {}) => {
    const dx = x - cat.x, dz = z - cat.z, d = Math.hypot(dx, dz); if (d > reach) return;
    const cos = d < 0.3 ? 1 : (dx * fx + dz * fz) / d; if (cos < 0.35) return;   // roughly where you're looking
    if (kind !== 'door' && W.inHouse(x, z) !== cat.inside) return;
    list.push({ kind, d: d - cos * 0.5 - (o.pri ?? 0), ...o });
  };
  const P = G.player;
  add(P.dead ? 'body' : 'lady', P.pos.x, P.pos.z, P.dead ? 1.5 : 1.6, { pri: 0.3 });
  add('bowl', W.bowl.x, W.bowl.z, 0.85);
  add('tray', W.tray.x, W.tray.z, 0.95);
  if (P.dead) add('carrier', W.carrier.x, W.carrier.z + 0.4, 1.5);
  for (const [n, D] of Object.entries(W.doors)) add('door', D.x, D.z, 1.1, { n });
  for (const c of G.cats) if (c !== cat && c.dead) add('deadCat', c.x, c.z, 0.9, { cat: c });
  list.sort((a, b) => a.d - b.d);
  return list[0] ?? null;
}
/** the nearest other living cat, in front if possible */
export function nearCat(G, cat, reach = 1.2, ok = () => true) {
  let best = null, bs = 1e9;
  for (const c of G.cats) {
    if (c === cat || c.dead || c.act === 'carried' || c.inside !== cat.inside || !ok(c)) continue;
    const dx = c.x - cat.x, dz = c.z - cat.z, d = Math.hypot(dx, dz); if (d > reach || Math.abs(c.y - cat.y) > 1) continue;
    const s = d - 0.4 * (dx * Math.sin(cat.yaw) + dz * Math.cos(cat.yaw)) / (d || 1);
    if (s < bs) { bs = s; best = c; }
  }
  return best;
}
/** where Space takes you: { perch } | { win } | null (a plain hop). dir: where you're looking */
export function jumpTarget(G, cat, yaw) {
  const W = G.world, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  let best = null, bs = 1e9;
  const from = cat.perch;
  for (const p of W.perches) {
    if (p.occ || p === from || W.inHouse(p.x, p.z) !== cat.inside || !cat.canReach(p) || p.y - cat.y > 1.95) continue;
    const dx = p.x - cat.x, dz = p.z - cat.z, d = Math.hypot(dx, dz); if (d > (from ? 2.1 : 1.5) || d < 0.05) continue;
    const cos = (dx * fx + dz * fz) / d; if (cos < 0.6) continue;
    if (!clearLine(W, cat, p)) continue;
    const s = d - cos * 0.6; if (s < bs) { bs = s; best = { perch: p }; }
  }
  for (const w of W.winEntries) {
    const a = cat.inside ? w.in : w.out, d = Math.hypot(a.x - cat.x, a.z - cat.z); if (d > 1.0) continue;
    const dx = w.x - cat.x, dz = w.z - cat.z, l = Math.hypot(dx, dz) || 1, cos = (dx * fx + dz * fz) / l; if (cos < 0.6) continue;
    const s = l - cos * 0.6; if (s < bs) { bs = s; best = { win: w }; }
  }
  return best;
}
/** no wall between two spots (furniture is fine) */
function clearLine(W, a, b) {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1), ra = W.roomAt(a.x, a.z);
  if (W.roomAt(b.x, b.z) === ra) return true;
  for (let i = 0; i <= n; i++) { const x = a.x + (b.x - a.x) * i / n, z = a.z + (b.z - a.z) * i / n; for (const c of W.info.colliders) if (c.tall && !c.door && x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1) return false; }
  return true;
}
