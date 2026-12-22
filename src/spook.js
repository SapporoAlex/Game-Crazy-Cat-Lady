// The full-moon night.
// The moon goes through all its phases every 7 days and is full on the nights of day 7, 14, 21...
// If you paid your respects at a grave that day (a rose is left on it), fog rolls in after dark, the lights flicker
// out, a tune starts up, and every cat in the memorial garden climbs out and goes for you and your cats.
// You can't be hurt; your cats lose some health in the scraps, but never their lives. Sit on the garden bench and they line up and dance until morning instead.
// Everything follows from the clock and the roses, so it carries on after a reload and is the same for both players.
import * as THREE from 'three';
import { CatModel } from './catModel.js';
import { COATS, furMaterial, undeadFade } from './fur.js';
import { HOUR, nameTex } from './cat.js';
import { makeLady } from './lady.js';
import { LADY_LOOKS } from './catplay.js';
import { spookTune, howl, thunder, creak, buzz, meow, hiss, thud, TUNE_BPM } from './audio.js';

export const MOON_DAYS = 7;
const MAX_ZOMBIES = 20;
// hours of the night (after midnight counts on from 24)
const FOG_IN = 20.5, FOG_FULL = 22, FLICKER = 21.4, DARK = 21.9, TUNE = 22.05, RISE = 22.3, SUNRISE = 29.7, GONE = 30.1;
const BENCH = { x: -0.6, z: -12.86 };
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const hash = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

// ------------------------------------------------------------------ the moon
/** 0 = full, 0.5 = new, and back to full a week later */
export const moonPhase = (day, hr) => { const p = (((day - 1 + hr / 24) / MOON_DAYS) % 1 + 1) % 1; return p < 0.045 || p > 0.955 ? 0 : p; };   // full all night long
export const nightOf = (day, hr) => (hr < 12 ? day - 1 : day);   // the small hours belong to the evening before
export const isFullMoon = (night) => night > 0 && night % MOON_DAYS === 0;
export const moonIcon = (day, hr) => ['🌕', '🌖', '🌗', '🌘', '🌑', '🌒', '🌓', '🌔'][Math.round(moonPhase(day, hr) * 8) % 8];

// ------------------------------------------------------------------ looks
const glowTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 1, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,240,120,1)'); r.addColorStop(0.25, 'rgba(255,205,30,0.55)'); r.addColorStop(1, 'rgba(255,170,0,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
})();
const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffd91a, toneMapped: false, fog: false });
const eyeGlow = new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });

/** red leather with a black yoke, hem and zip; cut out of the cat's own body, so it fits and moves with it */
function jacketMat(part) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.34, metalness: 0.05, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uFade = undeadFade;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vJ; varying vec3 vJN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvJ = position; vJN = normal; transformed += normal * 0.012;');
    const cut = { body: 'if (vJ.z < -0.085 || vJ.z > 0.185) discard; black = vJ.z > 0.12 || vJ.z < -0.062 || (vJN.y < 0.0 && abs(vJ.x) < 0.007) || abs(abs(vJ.x) - 0.045) < 0.004 && vJN.y < 0.0;',
      up: 'black = vJ.y > -0.012 || vJ.y < -0.112;', low: 'if (vJ.y < -0.036) discard; black = vJ.y < -0.018;' }[part];
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vJ; varying vec3 vJN; uniform float uFade;')
      .replace('#include <color_fragment>', `bool black = false; ${cut}
        if (uFade < 1.0 && fract(sin(dot(floor(vJ * 260.0), vec3(12.9, 78.2, 37.7))) * 43758.5) > uFade) discard;
        diffuseColor.rgb = black ? vec3(0.012, 0.012, 0.016) : vec3(0.62, 0.012, 0.02);`);
  };
  m.customProgramCacheKey = () => 'jacket-' + part;
  return m;
}
let jackets = null;
function wearJacket(model) {
  jackets ??= { body: jacketMat('body'), up: jacketMat('up'), low: jacketMat('low') };
  for (const [name, part] of [['Body', 'body'], ['LegUpFL', 'up'], ['LegUpFR', 'up'], ['LegLowFL', 'low'], ['LegLowFR', 'low']]) {
    const src = model.n[name]; if (!src?.isMesh) continue;
    src.add(new THREE.Mesh(src.geometry, jackets[part]));
  }
}

// ------------------------------------------------------------------ the dance (original steps; one routine is 32 beats)
/** where a dancer is on this beat: { pose, side, fwd, up, turn } relative to their spot in the line-up */
export function danceStep(beat) {
  const b = ((beat % 32) + 32) % 32, part = Math.floor(b / 8), q = b % 8, n = Math.floor(q), fr = q - n;
  const hit = smooth(0, 0.34, fr), odd = n % 2, dip = Math.sin(Math.min(1, fr * 1.6) * Math.PI);
  const pose = {   // up on the back legs, front paws out in front
    bodyPitch: -1.3, bodyY: 0.135 - 0.018 * dip, bodyRoll: 0, headX: 1.12, headY: 0, headZ: 0, huL: 1.2, huR: 1.2, hlL: 0.12 + 0.12 * dip, hlR: 0.12 + 0.12 * dip,
    fuL: 0.02, fuR: 0.02, flL: 0, flR: 0, armL: 0, armR: 0, legScaleF: 1.18, tailBase: 0.75, tailCurl: 0.12, tailSway: 0.5, tailSwaySpeed: 6, pupil: 0.4, eyes: 1, earZ: 0.2, puff: 0,
  };
  const o = { pose, side: 0, fwd: 0, up: 0, turn: 0 };
  const lift = (leg, k) => { pose['hu' + leg] -= 0.75 * k; pose['hl' + leg] += 0.9 * k; };
  if (part === 0) {            // the shuffle: three steps over, three steps back, head snapping from side to side
    const k = q < 4 ? n + hit : 8 - n - hit;
    o.side = (clamp(k, 0, 4) - 2) * 0.13;
    pose.fuL = odd ? -0.45 : 0.1; pose.fuR = odd ? 0.1 : -0.45;
    pose.headZ = odd ? 0.45 : -0.45; pose.bodyRoll = odd ? 0.12 : -0.12;
    lift(odd ? 'L' : 'R', dip);
  } else if (part === 1) {     // claws: both paws up, raking two beats to each side
    const s = Math.floor(q / 2) % 2 ? -1 : 1;
    pose.fuL = pose.fuR = -0.85 - (odd ? 0.35 : 0); pose.flL = pose.flR = odd ? -0.7 : -0.15;
    pose.armL = pose.armR = s * (0.75 + (odd ? 0.2 : 0)); pose.bodyRoll = s * -0.42; pose.headY = s * -0.3; pose.headZ = s * 0.25;
    o.side = s * 0.09; lift(s > 0 ? 'L' : 'R', odd ? 0 : dip * 0.6);
  } else if (part === 2) {     // a slow turn on the spot, a quarter at a time, with a hop
    const quarter = Math.floor(q / 2) + (odd ? 1 : hit);
    o.turn = quarter * Math.PI / 2; o.up = odd ? 0 : dip * 0.09;
    pose.fuL = pose.fuR = odd ? -0.3 : -1.25; pose.armL = odd ? 0.35 : 0.1; pose.armR = odd ? -0.35 : -0.1;
    pose.bodyRoll = odd ? 0.2 * Math.sin(fr * Math.PI * 2) : 0;
  } else {                     // march to the front, paws overhead, then shimmy back
    if (q < 4) { o.fwd = (n + hit) * 0.11; pose.fuL = odd ? -1.5 : -0.2; pose.fuR = odd ? -0.2 : -1.5; lift(odd ? 'L' : 'R', dip); pose.headZ = odd ? -0.3 : 0.3; }
    else { o.fwd = 0.44 - (n - 4 + fr) * 0.11; pose.fuL = pose.fuR = -1.55; pose.armL = 0.28; pose.armR = -0.28; pose.bodyRoll = 0.34 * Math.sin(fr * Math.PI * 4); pose.headX = 0.95; pose.bodyY -= 0.012; }
  }
  return o;
}
/** places in the line-up: a wedge pointing at the bench, the first cat you lost at the tip */
function danceSpots(n) {
  const out = [];
  for (let row = 0; out.length < n; row++) {
    const k = Math.min(row + 1, 5);
    for (let i = 0; i < k && out.length < n; i++) out.push({ x: BENCH.x + (i - (k - 1) / 2) * 0.92 + (row >= 5 && row % 2 ? 0.46 : 0), z: BENCH.z + 2.05 + row * 0.72 });
  }
  return out;
}

// ------------------------------------------------------------------ one risen cat
class Zombie {
  constructor(S, grave, gi, lead) {
    this.S = S; this.G = S.G; this.gi = gi; this.id = 1e6 + gi; this.name = grave.name; this.undead = true; this.lead = lead;
    this.x = grave.x; this.z = grave.z - 0.16; this.y = -0.75; this.yaw = 0;
    this.dead = false; this.health = 100; this.stress = 0; this.fighting = false; this.partner = null; this.act = '';
    this.state = 'buried'; this.t = 0; this.wait = 0; this.path = []; this.repath = 0; this.target = null; this.targetT = 0; this.speed = 0; this.hitT = 0;
    this.voice = rnd(0.42, 0.6); this.moanT = rnd(2, 9); this.walk = rnd(1.35, 1.75); this.stuckT = 0; this.last = { x: this.x, z: this.z };
    this.build(grave, lead);
    this.group.visible = false;
    S.scene.add(this.group);
  }
  build(grave, lead) {
    const gi = this.gi, m = this.model = new CatModel(COATS[grave.coat] ? grave.coat : 'grey');
    m.setGrow(clamp((grave.months ?? 24) / 15, 0.12, 1));
    for (const f of m.furList) f.mesh.material = furMaterial(m.coatName, f.shell, 0, true);
    this.bits = [];   // whiskers, nose, pads: too small to dissolve, so they just go
    for (const s of ['L', 'R']) {
      for (const p of ['Iris', 'Glint']) m.n[p + s].material = eyeMat;
      const g = new THREE.Sprite(eyeGlow); g.position.z = 0.03; g.scale.setScalar(0.105); m.n['Eye' + s].add(g); this.bits.push(g);
    }
    for (const n of ['Whiskers', 'Nose', 'Mouth', 'EyeL', 'EyeR', 'PadFL', 'PadFR', 'PadHL', 'PadHR', 'EarInL', 'EarInR']) if (m.n[n]) this.bits.push(m.n[n]);
    m.n[hash(gi + 3) > 0.5 ? 'EarL' : 'EarR'].scale.set(0.9, 0.55, 0.9);   // one chewed ear
    if (lead) wearJacket(m);
    this.group = m.group;
    this.label = new THREE.Sprite(new THREE.SpriteMaterial({ map: nameTex(this.name), transparent: true, depthWrite: false, depthTest: false }));
    this.label.scale.set(0.5, 0.125, 1); this.label.renderOrder = 21; this.label.visible = false; this.group.add(this.label);
  }
  dispose() { this.S.scene.remove(this.group); this.label.material.map.dispose(); this.label.material.dispose(); }
  get arm() { return 0.18; }   // how far off it fights
  near(p) { return Math.hypot(p.x - this.x, p.z - this.z); }

  // the parts of a cat the fight code in main.js expects
  scare(t, fx, fz) {
    this.quitFight();
    if (this.state === 'buried' || this.state === 'rise' || this.S.dancing) return;
    const a = Math.atan2(this.x - fx, this.z - fz) + rnd(-0.5, 0.5);
    this.state = 'reel'; this.t = t * 0.6; this.path = [{ x: this.x + Math.sin(a) * 3, z: this.z + Math.cos(a) * 3 }];
    hiss(0.25, 0.4);
  }
  quitFight() { const c = this.partner; if (c && c.partner === this) this.G.endFight(c, false); this.partner = null; this.fighting = false; }

  turnTo(a, dt, k = 8) { let d = a - this.yaw; while (d > Math.PI) d -= 6.283; while (d < -Math.PI) d += 6.283; this.yaw += d * Math.min(1, dt * k); }
  step(dt, sp) {
    const p = this.path[0]; if (!p) return true;
    const dx = p.x - this.x, dz = p.z - this.z, d = Math.hypot(dx, dz), W = this.G.world, px = this.x, pz = this.z;
    if (d < 0.12) { this.path.shift(); return !this.path.length; }
    this.turnTo(Math.atan2(dx, dz), dt);
    const m = Math.min(d, sp * dt); this.x += dx / d * m; this.z += dz / d * m; this.speed = sp;
    W.collide(this, 0.17, true);
    if (W.inHouse(px, pz) !== W.inHouse(this.x, this.z) && !W.passable({ x: px, z: pz }, this)) { this.x = px; this.z = pz; }
    this.stuckT += dt;
    if (this.stuckT > 1) { if (Math.hypot(this.x - this.last.x, this.z - this.last.z) < 0.12) this.path = []; this.stuckT = 0; this.last = { x: this.x, z: this.z }; }
    return false;
  }
  goTo(q) {
    const p = this.G.world.path(this, q);
    if (p) this.path = p; else { this.path = []; this.S.burstDoors(); }   // nothing keeps them out
  }

  pickTarget() {
    const G = this.G, cats = G.cats.filter((c) => !c.dead && !c.sick && !c.fighting && !c.love && c.act !== 'carried' && c.z < 10 && !this.S.zombies.some((z) => z !== this && z.target === c));
    this.targetT = rnd(7, 13);
    if (!cats.length || Math.random() < 0.22) { const ps = this.S.players(); this.target = ps[Math.floor(Math.random() * ps.length)]; this.prey = 'player'; }
    else { cats.sort((a, b) => this.near(a) - this.near(b)); this.target = cats[Math.min(cats.length - 1, Math.floor(Math.random() * 2))]; this.prey = 'cat'; }
    this.repath = 0;
  }
  engage(c) {
    c.endPlay(); c.wake(true); c.path = []; c.tvAt = null;
    c.fighting = true; c.partner = this; c.fx = c.fz = undefined; c.act = 'fight'; c.fightT = 999;
    this.partner = c; this.fighting = true; this.state = 'fight'; this.t = rnd(9, 17);
    this.S.G.spawnIcon(c, '😱');
  }

  update(dt) {
    const G = this.G, S = this.S;
    this.speed = 0;
    if (this.state !== 'buried' && this.state !== 'rise' && S.fading) this.quitFight();
    switch (this.state) {
      case 'buried': if ((this.wait -= dt) <= 0) { this.state = 'rise'; this.t = 0; thud(70, 0.2); G.dust(this.x, this.z); } break;
      case 'rise': {
        this.t += dt; const k = smooth(0, 2.8, this.t);
        this.y = lerp(-0.75, 0, k); this.x += Math.sin(this.t * 31) * 0.0012;
        if (k >= 1) { this.y = 0; this.state = 'hunt'; this.target = null; }
        break;
      }
      case 'hunt': {
        if (S.dancing) { this.state = 'line'; this.t = 0; this.path = []; this.repath = 0; break; }
        const c = this.target;
        this.targetT -= dt; this.repath -= dt;
        if (!c || this.targetT <= 0 || (this.prey === 'cat' && (c.dead || c.fighting || c.act === 'carried' || !G.cats.includes(c)))) { this.pickTarget(); break; }
        const q = this.prey === 'player' ? c.pos : c.perch ? { x: c.perch.ax, z: c.perch.az } : c, d = this.near(q);
        if (this.prey === 'player' && d < 0.85) { this.state = 'swipe'; this.t = rnd(3.5, 7); this.hitT = 0.35; break; }
        if (this.prey === 'cat' && d < 0.75) {
          if (c.jump) break;
          if (c.act === 'lap') { c.leaveLap(); break; }
          if (c.perch) { c.wake(true); c.leavePerch(); break; }   // down it comes
          this.engage(c); break;
        }
        if (this.repath <= 0) { this.repath = rnd(0.6, 1.1); this.goTo(q); }
        this.step(dt, this.walk * (d < 2.5 ? 1.35 : 1));
        break;
      }
      case 'swipe': {   // batting at your ankles
        const P = this.target?.pos; this.t -= dt; this.hitT -= dt;
        if (S.dancing || !P || this.t <= 0) { this.state = 'hunt'; this.target = null; break; }
        const d = this.near(P);
        if (d > 1.3) { this.state = 'hunt'; this.targetT = Math.max(this.targetT, 4); this.repath = 0; break; }
        this.turnTo(Math.atan2(P.x - this.x, P.z - this.z), dt, 10);
        if (d < 0.6) { this.x += (this.x - P.x) / (d || 1) * (0.6 - d) * 0.3; this.z += (this.z - P.z) / (d || 1) * (0.6 - d) * 0.3; G.world.collide(this, 0.17, true); }
        if (this.hitT <= 0) { this.hitT = rnd(0.8, 1.5); S.hit(this, this.target); }
        break;
      }
      case 'fight': {
        const c = this.partner; this.t -= dt;
        if (!c || c.partner !== this || !c.fighting || c.dead) { this.partner = null; this.fighting = false; this.state = 'hunt'; this.target = null; break; }
        if (S.dancing || this.t <= 0) { this.quitFight(); this.state = 'hunt'; this.target = null; break; }
        const d = this.near(c);
        if (d > 0.8 || c.fx === undefined) { this.path = [{ x: c.x, z: c.z }]; this.step(dt, 2.1); }
        else {
          const a = c.fightAng + Math.PI, r = this.arm + 0.07 * Math.sin(c.fightAng * 3);
          this.x += (c.fx + Math.cos(a) * r - this.x) * Math.min(1, dt * 8); this.z += (c.fz + Math.sin(a) * r - this.z) * Math.min(1, dt * 8);
          G.world.collide(this, 0.17, true);
          this.turnTo(Math.atan2(c.x - this.x, c.z - this.z), dt, 10);
        }
        break;
      }
      case 'reel': this.t -= dt; if (this.t <= 0 || this.step(dt, 2.6)) { this.state = 'hunt'; this.target = null; } break;
      case 'line': {   // shuffling out to a place in the line-up
        const s = this.spot, d = this.near(s); this.t += dt; this.repath -= dt;
        if (d < 0.14) { this.state = 'dance'; break; }
        if (this.t > 16) { const k = Math.min(1, 2.4 * dt / d); this.x += (s.x - this.x) * k; this.z += (s.z - this.z) * k; this.turnTo(Math.atan2(s.x - this.x, s.z - this.z), dt); this.speed = 2; break; }   // held up: they are ghosts, after all
        if (this.repath <= 0 && (!this.path.length || this.repath < -2.5)) { this.repath = 0.8; this.goTo(s); }
        this.step(dt, 2.3);
        break;
      }
      case 'dance': this.x = this.spot.x; this.z = this.spot.z; this.y = 0; break;
    }
    this.moanT -= dt;
    if (this.moanT <= 0 && this.state !== 'buried') { this.moanT = rnd(7, 18); const d = this.near(G.cat ?? G.player.pos); if (d < 11 && this.state !== 'dance') meow(this.voice, clamp(0.45 - d / 26, 0.04, 0.35), 2.2); }
    this.draw(dt);
  }

  draw(dt) {
    const m = this.model, g = this.group, st = this.state, k = undeadFade.value;
    g.visible = st !== 'buried' && k > 0.01;
    if (!g.visible) return;
    let mode = 'stand', pose = { pupil: 0.4, headX: 0.22, headZ: 0.2 * Math.sin(m.t * 1.3 + this.gi), earZ: 0.35, tailBase: -0.2, bodyRoll: 0.05 * Math.sin(m.t * 2.1) }, snap = 0, x = this.x, y = this.y, z = this.z, yaw = this.yaw;
    if (st === 'rise') { pose = { ...danceStep(0).pose, fuL: -1.3 + 0.5 * Math.sin(m.t * 7), fuR: -1.3 + 0.5 * Math.sin(m.t * 7 + 2), headZ: 0.3 * Math.sin(m.t * 5) }; snap = 12; }
    else if (st === 'dance') {
      const d = danceStep(this.S.beat()); pose = d.pose; snap = 17;
      // they face the bench (-z)
      x -= d.side; z -= d.fwd; y += d.up; this.turnTo(Math.PI + d.turn, dt, 16); yaw = this.yaw;
    }
    else if (st === 'fight') { mode = 'fight'; pose = { pupil: 0.4 }; }
    else if (st === 'swipe') { mode = 'fight'; const s = Math.sin(m.t * 9); pose = { pupil: 0.4, bodyPitch: -0.75, bodyY: 0.06, huL: 0.7, huR: 0.7, fuL: -0.5 + s, fuR: -0.5 - s, headX: 0.5 }; }
    else if (this.speed > 0.05) mode = 'walk';
    m.update(dt, { mode, speed: this.speed, pose, snap });
    g.position.set(x, y, z); g.rotation.y = yaw;
    // limping
    if (mode === 'walk') g.rotation.z = Math.sin(m.phase) * 0.07; else g.rotation.z = 0;
    for (const b of this.bits) if (b.visible !== k > 0.45) b.visible = k > 0.45;
    const P = this.G.cat ?? this.G.player.pos, W = this.G.world;
    this.label.position.y = 0.55 * m.model.scale.x + (st === 'dance' || st === 'rise' ? 0.42 : 0.2);
    this.label.visible = !this.S.dancing && st !== 'rise' && k > 0.6 && Math.hypot(P.x - this.x, P.z - this.z) < 7 && W.inHouse(P.x, P.z) === W.inHouse(this.x, this.z);
  }
}

/** an old lady from the memorial garden: same night, same moves, on two legs */
class ZombieLady extends Zombie {
  get arm() { return 0.42; }
  build(grave) {
    const L = this.L = makeLady(LADY_LOOKS[(grave.look ?? 0) % LADY_LOOKS.length], 7 + (grave.look ?? 0) * 5);
    this.group = L.g; this.voice = 0.32; this.walk = rnd(1.05, 1.3); this.anim = 0; this.pose = null; this.mats = new Set();
    L.g.traverse((o) => { if (o.isMesh) this.mats.add(o.material); });
    for (const m of this.mats) {   // drained and mouldy
      const l = m.color.r * 0.3 + m.color.g * 0.5 + m.color.b * 0.2;
      m.color.lerp(new THREE.Color(l * 0.55 + 0.03, l * 0.72 + 0.05, l * 0.5 + 0.03), 0.78); m.transparent = true;
    }
    for (const sx of [-0.042, 0.042]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), eyeMat); e.position.set(sx, 0.06, -0.108); L.head.add(e);
      const g = new THREE.Sprite(eyeGlow); g.position.set(sx, 0.06, -0.14); g.scale.setScalar(0.15); L.head.add(g); (this.eyes ??= []).push(e, g);
    }
    this.label = new THREE.Sprite(new THREE.SpriteMaterial({ map: nameTex(this.name), transparent: true, depthWrite: false, depthTest: false }));
    this.label.scale.set(0.64, 0.16, 1); this.label.renderOrder = 21; this.label.position.y = 1.85; this.group.add(this.label);
  }
  draw(dt) {
    const L = this.L, st = this.state, k = undeadFade.value, g = this.group;
    g.visible = st !== 'buried' && k > 0.01; if (!g.visible) return;
    this.anim += dt * (this.speed > 0.05 ? 2 + this.speed * 2.6 : 1.6);
    const s = Math.sin(this.anim), T = { lean: 0.22, side: 0.05 * s, aL: 1.35 + 0.1 * s, aR: 1.25 - 0.1 * s, zL: 0, zR: 0, hx: 0.1, hz: 0.18 * Math.sin(this.anim * 0.6), bob: Math.abs(s) * 0.02 };
    let x = this.x, y = this.y * 2.4, z = this.z, yaw = this.yaw, snap = 8;   // she's deeper down than a cat
    if (st === 'rise') { T.aL = 2.7 + 0.3 * Math.sin(this.anim * 3); T.aR = 2.7 + 0.3 * Math.sin(this.anim * 3 + 2); T.lean = 0; }
    else if (st === 'dance') {
      const d = danceStep(this.S.beat()), p = d.pose; snap = 17;
      x -= d.side * 1.6; z -= d.fwd; y += d.up; this.turnTo(Math.PI + d.turn, dt, 16); yaw = this.yaw;
      Object.assign(T, { lean: 0.05, side: p.bodyRoll * 0.7, aL: 0.5 - p.fuL * 1.5, aR: 0.5 - p.fuR * 1.5, zL: p.armL * 0.7, zR: p.armR * 0.7, hx: 0, hz: p.headZ, bob: (0.135 - p.bodyY) * -2 });
    } else if (st === 'fight' || st === 'swipe') { const q = Math.sin(performance.now() / 95); T.lean = 0.75; T.aL = 1.5 + q * 0.7; T.aR = 1.5 - q * 0.7; }
    this.pose ??= { ...T }; const f = 1 - Math.exp(-dt * snap), c = this.pose; for (const n in T) c[n] += (T[n] - c[n]) * f;
    L.up.rotation.set(-c.lean, 0, c.side); L.arms[0].rotation.set(c.aL, 0, c.zL); L.arms[1].rotation.set(c.aR, 0, c.zR); L.head.rotation.set(-c.hx, 0, c.hz); L.fig.position.y = c.bob; L.fig.rotation.z = c.side * 0.4;
    g.position.set(x, y, z); g.rotation.y = yaw + Math.PI;
    for (const m of this.mats) m.opacity = k;
    for (const e of this.eyes) e.visible = k > 0.45;
    const P = this.G.cat ?? this.G.player.pos, W = this.G.world;
    this.label.visible = !this.S.dancing && st !== 'rise' && k > 0.6 && Math.hypot(P.x - this.x, P.z - this.z) < 7 && W.inHouse(P.x, P.z) === W.inHouse(this.x, this.z);
  }
}
const riser = (S, g, i, lead) => new (g.lady ? ZombieLady : Zombie)(S, g, i, lead);

// ------------------------------------------------------------------ mist on the ground
function makeMist(scene) {
  const u = { uT: { value: 0 }, uFront: { value: -30 }, uK: { value: 0 } }, g = new THREE.Group(), N = 9;
  const geo = new THREE.PlaneGeometry(70, 60); geo.rotateX(-Math.PI / 2);
  for (let i = 0; i < N; i++) {
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...u, uL: { value: i / (N - 1) } },
      vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform float uT, uFront, uK, uL; varying vec3 vW;
        float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1,0)), f.x), mix(h(i + vec2(0,1)), h(i + vec2(1,1)), f.x), f.y); }
        void main(){
          vec2 p = vW.xz * 0.42 + vec2(uT * 0.1, uT * 0.05) + uL * vec2(1.7, 3.1);
          float d = n(p) * 0.55 + n(p * 2.3 - uT * 0.07) * 0.3 + n(p * 5.1 + uT * 0.05) * 0.15;
          float a = smoothstep(0.28 + uL * 0.3, 0.8, d) * (0.37 - 0.21 * uL);
          a *= smoothstep(0.0, 8.0, uFront - vW.z + n(vW.xz * 0.3) * 5.0);          // rolls in from the back fence
          vec2 q = max(abs(vW.xz) - vec2(6.95, 5.95), 0.0);                          // indoors only wisps creep across the floor
          a *= mix(uL < 0.3 ? 0.35 : 0.0, 1.0, smoothstep(0.0, 0.25, length(q)));
          float c = distance(cameraPosition, vW); a *= smoothstep(0.3, 1.6, c) * (1.0 - smoothstep(18.0, 30.0, c));
          gl_FragColor = vec4(mix(vec3(0.16, 0.21, 0.32), vec3(0.4, 0.48, 0.62), d), a * uK);
        }` }));
    m.position.set(0, 0.04 + i * 0.085, -2); m.renderOrder = 3 + i; g.add(m);
  }
  g.visible = false; scene.add(g);
  return { g, u };
}

// ------------------------------------------------------------------ the night itself
/** api: { G, scene, hemi, sun, isGuest(), toast(msg, kind), hitGuest(name), onDance() } */
export class Spook {
  constructor(api) {
    this.api = api; this.G = api.G; this.scene = api.scene;
    this.zombies = []; this.mist = makeMist(api.scene); this.tune = null; this.danceNight = 0; this.shake = 0; this.fading = false; this.fogK = 0;
    this.reset();
  }
  reset() {
    for (const z of this.zombies ?? []) z.dispose();
    this.zombies = []; this.night = 0; this.said = {}; this.doorT = 0; this.lampWas = 1; this.shake = 0; this.fading = false; undeadFade.value = 1;
    this.tune?.stop(); this.tune = null; this.mist.g.visible = false; this.rows = null;
    if (this.scene.fog) { this.scene.fog.near = 45; this.scene.fog.far = 170; }
    const M = this.G.world?.mats; if (M) { M.LampShade.emissiveIntensity = 1.2; M.Light.emissiveIntensity = 1.8; M.Light.color.setHex(0xfff6e0); }
  }
  load(d) { this.danceNight = d?.dance ?? 0; }
  toJSON() { return { dance: this.danceNight }; }

  get hr() { return (this.G.t / HOUR) % 24; }
  /** respects can be paid in daylight, once per grave per day */
  canRespect(g) { const h = this.hr; return h >= 7 && h < FOG_IN && g.flower !== this.G.day; }
  get fullTonight() { return isFullMoon(nightOf(this.G.day, this.hr)); }
  /** is this the night? (full moon, and a rose was left that day) */
  haunted() { const n = nightOf(this.G.day, this.hr); return isFullMoon(n) && this.G.graves.list.some((g) => g.flower === n) ? n : 0; }
  get dancing() { return this.night > 0 && this.danceNight === this.night; }
  players() { return [this.G.player, ...(this.G.others ?? [])].filter((P) => !P.dead); }
  onBench() { return (!this.G.cat && this.G.seat?.name) === 'garden bench' || (this.G.others ?? []).some((P) => P.eye.y < 1.35 && Math.abs(P.pos.x - BENCH.x) < 0.9 && Math.abs(P.pos.z - BENCH.z) < 0.5); }
  /** the music's beat; the clock's if there's no sound */
  beat() {
    const b = this.tune?.beat() ?? 0;
    if (b > 0 && b !== this.lastB) { this.lastB = b; this.lastT = this.G.time; this.off = b - this.G.time * TUNE_BPM / 60; return b; }
    return this.G.time * TUNE_BPM / 60 + (this.off ?? 0);
  }
  once(k, fn) { if (!this.said[k]) { this.said[k] = 1; fn(); } }
  quiet() { this.tune?.setVolume(0); }

  burstDoors() {
    if (this.doorT > 0) return;
    this.doorT = 2;
    const W = this.G.world, d = !W.doorOpen('back') ? 'back' : !W.doorOpen('front') ? 'front' : null;
    if (d) { W.setDoor(d, true); creak(0.16); thud(80, 0.35); this.api.toast(`🚪 The ${d} door creaks open by itself…`, 'warn'); }
  }
  hit(z, P) {
    hiss(0.3, 0.3); thud(150, 0.18);
    if (P.remote) this.api.hitGuest(z.name); else this.struck(z.name);
  }
  struck(name) { if (this.G.cat) return; this.shake = 0.35; this.once('ankle', () => this.api.toast(`🧟 ${name} is clawing at your ankles! It can't hurt you — the spray bottle (4) keeps them off for a bit`, 'bad')); }

  update(dt) {
    const G = this.G, W = G.world, guest = this.api.isGuest(), h = this.hr, nh = h < 12 ? h + 24 : h;
    // yesterday's roses are gone the next morning
    if (!guest && h >= 7) for (const g of G.graves.list) if (g.flower && g.flower < G.day) G.graves.setFlower(g, 0);
    const n = nh >= FOG_IN && nh < GONE ? this.haunted() : 0;
    if (n !== this.night) { const was = this.night; this.reset(); this.night = n; if (was && !n) this.api.toast('🌅 The sun is up, the lights are back on… and the graves are quiet again', 'good'); }
    this.shake = Math.max(0, this.shake - dt);
    if (!n) return;
    this.doorT -= dt;

    // fog, then the lights
    this.fogK = smooth(FOG_IN, FOG_FULL, nh) * (1 - smooth(SUNRISE, GONE, nh));
    const dark = smooth(FLICKER, DARK, nh) * (1 - smooth(SUNRISE, GONE, nh));
    let lamp = 1;
    if (nh >= FLICKER && nh < DARK) lamp = hash(Math.floor(G.t * 11)) > 0.25 + dark * 0.65 ? 1 : 0.06;
    else if (nh >= DARK && nh < SUNRISE + 0.12) lamp = 0;
    else if (nh >= SUNRISE + 0.12) lamp = hash(Math.floor(G.t * 9)) > dark ? 1 : 0.1;
    if (lamp !== this.lampWas) { if (nh < SUNRISE) buzz(lamp ? 0.05 : 0.08); this.lampWas = lamp; }
    this.light(dark, lamp);
    this.mist.g.visible = this.fogK > 0.01; this.mist.u.uT.value = G.time; this.mist.u.uK.value = Math.min(1, this.fogK * 2);
    this.mist.u.uFront.value = lerp(-24, 42, this.fogK);

    if (nh < FOG_FULL) this.once('fog', () => { howl(); this.api.toast('🌕 A full moon… and a thick fog is rolling in over the garden', 'warn'); });
    if (nh >= DARK) this.once('dark', () => {
      if (nh < DARK + 0.4) { thunder(); this.api.toast('💡 The lights flicker… and go out', 'bad'); }
      if (!guest && G.tv.on) G.tv.setPower(false);
    });
    const music = nh >= TUNE && nh < GONE;
    if (music && !this.tune) this.tune = spookTune();
    this.tune?.setVolume(music ? 0.9 * (1 - smooth(SUNRISE, GONE - 0.05, nh)) : 0);

    this.fading = nh >= SUNRISE;
    undeadFade.value = 1 - smooth(SUNRISE, GONE - 0.05, nh);
    if (guest) { this.puppets(dt); return; }

    if (nh >= RISE) this.once('rise', () => {
      const list = G.graves.list.map((g, i) => [g, i]), first = G.graves.first;
      const chosen = [list.find(([g]) => g === first), ...list.filter(([g]) => g !== first).slice(-(MAX_ZOMBIES - 1))].filter(Boolean).sort((a, b) => !!a[0].lady - !!b[0].lady),   // the tall ones dance at the back
        spots = danceSpots(chosen.length);
      this.zombies = chosen.map(([g, i], k) => { const z = riser(this, g, i, g === first); z.spot = spots[k]; z.wait = k * Math.min(0.7, 7 / chosen.length); return z; });
      this.api.toast(this.zombies.length === 1 ? `🧟 The ground is moving… ${this.zombies[0].name} is climbing out of the grave!` : `🧟 The ground is moving… all ${this.zombies.length} of them are climbing out of their graves!`, 'bad');
      howl(0.2); this.riseAt = G.time;
    });
    if (nh >= RISE + 0.35 && !this.fading) this.once('door', () => { if (!W.doorOpen('back')) this.burstDoors(); });
    if (this.zombies.length && !this.fading) {
      for (const c of G.cats) if (!c.dead) c.energy = Math.max(c.energy, 4);   // nobody sleeps through this
      if (!this.dancing && this.onBench()) {
        this.danceNight = n;
        this.api.toast('🕺 You take a seat… and the whole graveyard falls into line. They\'ll dance until morning', 'good');
        for (const z of this.zombies) z.quitFight();
        this.api.onDance?.();
      }
      if (!this.dancing && G.time - this.riseAt > 20) this.once('hint', () => this.api.toast('🌕 The risen cats keep glancing at the garden bench, as if waiting for an audience…'));
    }
    for (const z of this.zombies) z.update(dt);
  }

  /** laid over the usual night light (world.js setDaylight runs first) */
  light(dark, lamp) {
    const { hemi, sun, scene } = this.api, W = this.G.world, F = this.fogK;
    for (const l of W.lights) l.intensity *= l.userData.group === 'street' ? 1 - 0.75 * dark : lamp;
    W.mats.NeighborWin.emissiveIntensity *= lamp; W.mats.LampHead.emissiveIntensity *= 1 - 0.75 * dark;
    W.mats.LampShade.emissiveIntensity = 1.2 * lamp; W.mats.Light.emissiveIntensity = 1.8 * lamp;
    W.mats.Light.color.setHex(0xfff6e0).multiplyScalar(lerp(0.25, 1, lamp));
    sun.intensity += 1.0 * dark; hemi.intensity += 0.1 * dark; scene.environmentIntensity *= 1 - 0.6 * dark;
    hemi.color.lerp(new THREE.Color(0.5, 0.66, 1), dark * 0.8);
    scene.background.lerp(new THREE.Color(0.018, 0.03, 0.062), F);
    scene.fog.color.copy(scene.background).lerp(new THREE.Color(0.075, 0.105, 0.17), F * 0.85);
    scene.fog.near = lerp(45, 1.5, F); scene.fog.far = lerp(170, 23, F);
  }

  // ---- co-op: the host sends where everyone is, the guest just draws them
  net() { return this.zombies.map((z) => [z.gi, +z.x.toFixed(2), +z.y.toFixed(2), +z.z.toFixed(2), +z.yaw.toFixed(2), z.state, +z.speed.toFixed(1)]); }
  applyNet(rows, dance) { this.rows = rows; if (dance) this.danceNight = dance; }
  puppets(dt) {
    const G = this.G, first = G.graves.first, spots = danceSpots(this.rows?.length ?? 0);
    (this.rows ?? []).forEach(([gi, x, y, z, yaw, state, speed], k) => {
      let o = this.zombies.find((q) => q.gi === gi);
      if (!o) { const g = G.graves.list[gi]; if (!g) return; o = riser(this, g, gi, g === first); o.x = x; o.y = y; o.z = z; this.zombies.push(o); }
      o.spot = spots[k]; o.state = state; o.speed = speed;
      const m = Math.min(1, dt * 12); o.x += (x - o.x) * m; o.y += (y - o.y) * m; o.z += (z - o.z) * m;
      if (state !== 'dance') o.turnTo(yaw, dt, 12);
    });
    for (const o of this.zombies) o.draw(dt);
  }
}
