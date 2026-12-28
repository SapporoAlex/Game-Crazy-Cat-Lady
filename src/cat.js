import * as THREE from 'three';
import { CatModel } from './catModel.js';
import { preyMesh } from './critters.js';
import { COATS } from './fur.js';
import { meow, hiss, thud, yowl, flap } from './audio.js';

export const HOUR = 12;         // real seconds per game hour
export const DAY = HOUR * 24;   // 288 s per game day
export const NAMES = ['Pirka', 'Mochi', 'Freja', 'Odin', 'Zeus', 'Loki', 'Thor', 'Anko', 'Gombei', 'Luna', 'Bella', 'Oliver', 'Milo', 'Nala', 'Simba', 'Cleo', 'Tiger', 'Pumpkin', 'Whiskers', 'Biscuit', 'Muffin', 'Sushi', 'Tofu', 'Kiki', 'Momo', 'Nori', 'Haru', 'Yuki', 'Sora', 'Coco', 'Mittens', 'Shadow', 'Ginger', 'Oreo', 'Pepper', 'Maple', 'Waffles', 'Noodle', 'Pickles', 'Bean', 'Daisy', 'Willow', 'Jasper', 'Salem', 'Felix', 'Ziggy', 'Peaches', 'Taro', 'Miso',
  'Catpool', 'Katrina', 'Alex', 'Davis', 'Naoki', 'Andrew', 'Jack', 'Minty', 'Hammy'];
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const stageOf = (age) => (age < 2 ? 'Kitten' : age < 5 ? 'Young cat' : age < 12 ? 'Adult' : age < 16 ? 'Senior' : 'Elderly');
export const ageMonths = (age) => Math.round(age * 3); // flavour: 1 day ~ 3 months

// ---- sprite helpers
const spriteCache = {};
function emojiTex(ch) {
  if (spriteCache[ch]) return spriteCache[ch];
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'); g.font = '96px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch, 64, 70);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return (spriteCache[ch] = t);
}
export function makeIcon(ch, size = 0.22) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTex(ch), transparent: true, depthWrite: false, depthTest: false }));
  s.scale.set(size, size, 1); s.renderOrder = 20; return s;
}
export function nameTex(name) {
  const c = document.createElement('canvas'); c.width = 384; c.height = 96;
  const g = c.getContext('2d');
  g.font = 'bold 54px "Trebuchet MS", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const w = Math.min(370, g.measureText(name).width + 40);
  g.fillStyle = 'rgba(30,20,50,0.62)'; g.beginPath(); g.roundRect(192 - w / 2, 12, w, 72, 36); g.fill();
  g.fillStyle = '#fff'; g.fillText(name, 192, 50, 340);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const shadowTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
})();

/** you, plus a co-op friend if one is here */
const players = (G) => (G.others?.length ? [G.player, ...G.others] : [G.player]);

let nextId = 1;
export const getNextId = () => nextId;
export const setNextId = (n) => { nextId = Math.max(nextId, n); };

// fields that are saved / restored
// a steered cat (cat.ctl, see catplay.js) drops back to the player's control from any of these
const STEER = new Set(['deliver', 'idle', 'walk', 'greet', 'toBowl', 'toPerch', 'toTray', 'toWindow', 'goSleep', 'toTV', 'toLap', 'watchTV', 'sickLie', 'stalk', 'flee']);
const FIGHT_HURT = 4.2;   // health a cat loses per game hour of fighting
const SAVED = ['id', 'name', 'sex', 'coat', 'age', 'health', 'hunger', 'energy', 'stress', 'affection', 'sick', 'hungry', 'sleeping', 'dead', 'injured',
  'pregnant', 'pregT', 'cooldown', 'fatherId', 'causeOfDeath', 'motherId', 'kittens', 'kittenIds', 'yaw', 'needPoop', 'poopHour', 'poopedToday', 'deathDay', 'baseSpeed', 'caught'];

export class Cat {
  constructor(G, o = {}) {
    this.G = G;
    this.id = o.id ?? nextId++;
    if (o.id) setNextId(o.id + 1);
    this.sex = o.sex ?? (Math.random() < 0.5 ? 'male' : 'female');
    this.coat = o.coat ?? pick(Object.keys(COATS));
    this.name = o.name ?? pick(NAMES);
    this.age = o.age ?? rnd(3, 8);
    this.health = 100; this.hunger = rnd(0, 12); this.energy = rnd(5, 10); this.stress = 0; this.affection = rnd(35, 65);
    this.sick = false; this.hungry = false; this.sleeping = false; this.dead = false; this.injured = false;
    this.fighting = false; this.partner = null; this.scaredT = 0; this.patT = 0; this.fightT = 0;
    this.pregnant = false; this.pregT = 0; this.cooldown = 0; this.litterFather = null; this.fatherId = null;
    this.causeOfDeath = ''; this.deathDay = 0; this.motherId = o.mother?.id ?? o.motherId ?? null; this.kittens = 0; this.kittenIds = [];
    this.needPoop = false; this.poopHour = Math.floor(rnd(0, 24)); this.poopedToday = false;
    this.x = o.x ?? 0; this.z = o.z ?? 0; this.y = 0; this.yaw = rnd(0, 6.28);
    this.prev = { x: this.x, z: this.z };
    this.act = 'idle'; this.actT = rnd(1, 4); this.path = []; this.mode = 'stand'; this.speed = 0;
    this.perch = null; this.jump = null; this.idlePose = 'stand'; this.stuckT = 0; this.lastPos = { x: this.x, z: this.z };
    this.eatT = 0; this.love = null; this.loveT = 0; this.fightAng = Math.random() * 6; this.hissT = 0; this.mewT = rnd(5, 20);
    this.baseSpeed = rnd(0.85, 1.1);
    this.playPartner = null; this.playT = 0; this.lead = false; this.playTgt = null; this.swapT = 0;
    this.win = null; this.stalkBird = null; this.stalkRat = null; this.poopT = 0;
    this.caught = null; this.mouth = null; this.deliverT = 0;   // what's in their mouth, for you

    this.model = new CatModel(this.coat);
    this.group = this.model.group;
    this.model.setAge(this.age);
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
    this.shadow.rotation.x = -Math.PI / 2; this.shadow.position.y = 0.012; this.shadow.renderOrder = 1;
    this.group.add(this.shadow);
    this.label = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, depthTest: false }));
    this.label.renderOrder = 21; this.group.add(this.label); this.setName(this.name);
    this.icon = null; this.iconCh = '';
    this.mapDot = makeIcon('🐱', 0.8); this.mapDot.visible = false; this.group.add(this.mapDot);
    G.scene.add(this.group);
    this.syncTransform();
  }

  // ------------------------------------------------------------ save / restore
  toJSON() {
    const o = {};
    for (const k of SAVED) o[k] = this[k];
    o.fatherId = this.litterFather?.id ?? this.fatherId;
    const p = this.perch;
    o.x = +(p ? p.ax : this.x).toFixed(3); o.z = +(p ? p.az : this.z).toFixed(3);
    if (this.jump && this.win) { o.x = this.win.in.x; o.z = this.win.in.z; }
    if (this.act === 'lap' && this.lapFrom) { o.x = this.lapFrom.x; o.z = this.lapFrom.z; }
    if (this.act === 'carried') { o.x = this.G.player.pos.x; o.z = this.G.player.pos.z; }
    return o;
  }
  static restore(G, d) {
    const c = new Cat(G, { id: d.id, sex: d.sex, coat: d.coat, name: d.name, age: d.age, x: d.x, z: d.z });
    for (const k of SAVED) if (d[k] !== undefined) c[k] = d[k];
    c.model.setAge(c.age);
    c.setName(c.name);
    c.act = c.dead ? 'dead' : 'idle'; c.actT = rnd(0.3, 1.5);
    c.prev = { x: c.x, z: c.z };
    c.syncTransform();
    return c;
  }

  get stage() { return stageOf(this.age); }
  get adult() { return this.age >= 4 && !this.dead; }
  get size() { return this.model.model.scale.x; }
  get pos() { return { x: this.x, z: this.z }; }
  get inside() { return this.G.world.inHouse(this.x, this.z); }
  get mother() { return this.G.cats.find((c) => c.id === this.motherId) ?? null; }

  setName(n) {
    this.name = n.trim().slice(0, 16) || 'Cat';
    this.label.material.map?.dispose();
    this.label.material.map = nameTex(this.name);
    this.label.material.needsUpdate = true;
    this.label.scale.set(0.5, 0.125, 1);
  }

  syncTransform() {
    this.group.position.set(this.x, this.y, this.z);
    this.group.rotation.y = this.yaw;
    const s = this.size;
    this.shadow.scale.setScalar(0.62 * s);
    this.shadow.position.y = 0.012 - this.y + (this.perch || this.jump || this.netPJ ? this.y : 0);
    this.label.position.set(0, 0.55 * s + 0.2, 0);
    this.mapDot.position.set(0, 6 - this.y, 0);
  }

  // ------------------------------------------------------------ hourly / daily simulation
  hourly() {
    if (this.dead) return;
    const G = this.G;
    const old = this.age > 16;
    if (!this.sleeping) {
      this.energy -= (old ? rnd(1, 4) : rnd(0.5, 2.2)) * (this.ctl ? 0.4 : 1);   // more stamina while someone is playing as them
      if (this.energy <= 1) this.fallAsleep();
    } else {
      this.energy += rnd(1, 3) * (this.ctl ? 2 : 1);
      this.health = Math.min(100, this.health + 3);
      // cats are night owls: they nap through the afternoon and are up and about after dark
      if (this.energy > 8 && !(!G.isNight && G.hour >= 13 && G.hour < 18 && Math.random() < 0.5)) this.wake();
      else if (this.energy > 5 && G.canGoOut() && this.age > 1.5 && Math.random() < 0.6) this.wake();
    }
    if (!this.sleeping) {
      this.hunger += rnd(0.8, 2.2) * (this.age < 2 ? 1.4 : 1);
      if (this.hunger > 30) {
        if (!this.hungry) { this.hungry = true; this.wake(true); G.toast(`${this.name} is hungry 🍖`, 'warn'); meow(this.pitch(), 0.6); }
        this.health -= 1.5; this.stress += 0.6;
      }
      if (this.hunger > 60) this.health -= 3;
    }
    if (this.hungry || (this.energy < 5 && !this.sleeping)) this.stress += rnd(0.3, 1.2);
    // poop time (once a day)
    if (G.hour === this.poopHour && !this.poopedToday && !this.needPoop && this.age > 0.4) { this.needPoop = true; if (this.sleeping && Math.random() < 0.7) this.wake(true); }
    // poop lying around the house stresses everyone
    if (this.inside) this.stress += Math.min(1.5, G.poops.insideCount() * 0.15);
    if (!this.sleeping && this.stress > 0 && !this.hungry) this.stress -= 0.5 + (this.affection > 60 ? 0.5 : 0);
    this.affection = Math.max(0, this.affection - 0.6);
    if (this.affection < 15) this.stress += 0.4;
    if (this.fighting) {
      if (!this.partner?.undead) {   // (health goes down in updateFight, moment by moment)
        this.stress -= 2; this.energy -= 1;
        if (this.stress < 4) G.endFight(this, false);
      }
    } else if (this.stress > 10 && !this.ctl && !this.sleeping && !this.sick && this.age > 1.5 && Math.random() < 0.5) {
      G.startFight(this);
    }
    if (this.sick) {
      this.health -= rnd(2, 4);
      if (Math.random() < 0.12) { this.sick = false; G.toast(`${this.name} got better on their own`, 'good'); }
    } else if (this.stress > 8 && Math.random() < 0.08) {
      this.sick = true; this.wake(true); this.health -= 8;
      G.toast(`${this.name} is sick 🤒 — use the medicine!`, 'bad'); meow(this.pitch() * 0.8, 0.5, 1.4);
    } else if (this.age > 14 && Math.random() < 0.03) {
      this.sick = true; this.wake(true); G.toast(`${this.name} is feeling unwell 🤒`, 'bad');
    }
    if (this.health <= 0) {
      this.die(this.hunger > 50 ? 'starvation' : this.sick ? 'sickness' : this.injured ? 'injuries from fighting' : 'poor health');
    } else if (this.age > 16 && Math.random() < 0.03 + (this.age - 16) * 0.025) {
      this.die('old age');
    }
    if (this.health > 100) this.health = 100;
    this.energy = clamp(this.energy, 0, 12);
    this.stress = clamp(this.stress, 0, 30);
  }

  daily() {
    if (this.dead) return;
    if (this.cooldown > 0) this.cooldown--;
    this.poopedToday = false; this.poopHour = Math.floor(rnd(0, 24));
    if (this.sex === 'female' && this.adult && !this.pregnant && this.cooldown <= 0 && Math.random() < 0.07) {
      const m = this.G.cats.find((c) => c.sex === 'male' && c.adult && !c.sick);
      if (m) this.conceive(m);
    }
  }

  conceive(father) {
    this.pregnant = true; this.pregT = 0; this.litterFather = father; this.fatherId = father.id;
    this.G.toast(`${this.name} is expecting! 💗`, 'good');
  }

  giveBirth() {
    this.pregnant = false; this.pregT = 0; this.cooldown = 2;
    const n = 1 + Math.floor(Math.random() * 4);
    const f = this.litterFather ?? this.G.cats.find((c) => c.id === this.fatherId);
    for (let i = 0; i < n; i++) {
      const coat = Math.random() < 0.65 ? (Math.random() < 0.5 || !f ? this.coat : f.coat) : pick(Object.keys(COATS));
      const k = this.G.addCat({ coat, age: 0, x: this.x + rnd(-0.2, 0.2), z: this.z + rnd(-0.2, 0.2), mother: this, silent: true });
      this.kittenIds.push(k.id);
    }
    this.kittens += n;
    this.G.stats.born += n;
    this.G.toast(`${this.name} gave birth to ${n} kitten${n > 1 ? 's' : ''}! 🍼`, 'good');
    this.G.chime();
  }

  die(cause) {
    if (this.dead) return;
    this.dead = true; this.causeOfDeath = cause; this.deathDay = this.G.day; this.sleeping = false; this.fighting = false;
    this.hungry = false; this.sick = false; this.needPoop = false;
    if (this.partner) this.G.endFight(this, false);
    this.endPlay();
    this.releasePerch();
    if (this.y > 0 && !this.jump) this.y = 0;
    this.jump = null;
    this.act = 'dead'; this.G.stats.died++;
    this.G.toast(`${this.name} passed away (${cause}) 🪦`, 'bad');
  }

  hitByCar(car) {
    if (this.dead) return;
    this.die('a car accident');
    this.G.carHit?.(this);
    thud(90, 0.5); meow(this.pitch() * 1.5, 0.6, 0.4);
    // thrown to the kerb
    this.x = clamp(this.x + car.dir * 1.5, -15, 15);
    this.z = car.z < 15 ? 11.0 : 18.9;
    this.y = 0; this.prev = { x: this.x, z: this.z };
  }
  dodgeCar(car) {
    if (this.dead || this.fighting || this.ctl) return;
    const toZ = car.z < 15 ? 11.1 : 18.9;
    this.scaredT = 2.5; this.wake(true); this.endPlay(); this.leavePerch();
    this.act = 'flee'; this.path = [{ x: this.x + car.dir * 0.8, z: toZ }];
    this.G.spawnIcon(this, '❗');
  }

  fallAsleep() { if (this.act === 'carried') { this.sleeping = true; return; }   // dozes off in your arms
    if (this.ctl) { this.sleeping = true; this.endPlay(); if (!this.perch && !this.jump && this.act !== 'lap') this.act = 'asleep'; return; }   // curls up right there
    this.sleeping = true; this.stress = Math.max(0, this.stress - 1); this.act = 'goSleep'; this.path = []; this.actT = 0; this.endPlay(); }
  wake(force) {
    if (!this.sleeping && !force) return;
    this.sleeping = false;
    if (this.act === 'goSleep' || this.act === 'asleep' || this.act === 'perched') this.leavePerch();
    if (this.act === 'goSleep' || this.act === 'asleep') { this.act = 'idle'; this.actT = 1; }
  }

  pitch() { return this.age < 2 ? 1.6 : this.age > 14 ? 0.8 : this.sex === 'male' ? 0.88 : 1.05; }

  // ------------------------------------------------------------ interactions
  pat(dt) {
    if (this.dead) return false;
    this.patT = 0.5;
    this.affection = Math.min(100, this.affection + 9 * dt);
    this.stress = Math.max(0, this.stress - 1.2 * dt);
    return true;
  }

  scare(t, fromX, fromZ) {
    if (this.dead) return;
    const G = this.G, W = G.world;
    this.scaredT = Math.max(this.scaredT, this.ctl ? Math.min(t, 1.2) : t);
    this.wake(true); this.leavePerch(); this.endPlay();
    const inside = this.inside;
    let target = null;
    for (let k = 0; k < 10 && !target; k++) {
      const a = Math.atan2(this.z - fromZ, this.x - fromX) + rnd(-0.8, 0.8), d = rnd(2, 4);
      const q = { x: this.x + Math.cos(a) * d, z: this.z + Math.sin(a) * d };
      if (W.inHouse(q.x, q.z) === inside && W.free(q, 0.2, true) && W.path(this, q)) target = q;
    }
    target ??= G.randomPoint(inside ? 'in' : 'out');
    this.path = W.path(this, target) ?? [];
    this.act = this.jump ? 'jump' : 'flee';
    if (this.jump) this.afterJump = 'flee';
  }

  releasePerch() { this.nosy = false; if (this.perch) { this.perch.occ = null; this.perch = null; } }
  leavePerch() {
    if (this.perch) {
      const p = this.perch; p.occ = null; this.perch = null; this.nosy = false;
      this.startJump(p.ax, 0, p.az, 'idle');
    }
  }
  startJump(tx, ty, tz, after, h) {
    const dy = Math.abs(ty - this.y), dist = Math.hypot(tx - this.x, tz - this.z);
    this.jump = { t: 0, d: 0.35 + dy * 0.2 + dist * 0.12, fx: this.x, fy: this.y, fz: this.z, tx, ty, tz, h: h ?? (0.18 + dy * 0.25) };
    this.act = 'jump'; this.afterJump = after;
  }
  canReach(p) {
    const old = this.model.old;
    if (this.age < 1.2 && p.y > 0.8) return false;
    if (old > 0.5 && p.y > 0.65) return false;
    if (p.y > 1.5 && (this.age < 2 || old > 0.2)) return false;
    return true;
  }
  goPerch(filter) {
    const free = this.G.world.perches.filter((p) => !p.occ && this.canReach(p) && (!filter || filter(p)));
    if (!free.length) return false;
    const p = pick(free); p.occ = this; this.perch = p;
    if (!this.goTo(p.ax, p.az, 'toPerch')) { this.releasePerch(); return false; }
    return true;
  }

  // ------------------------------------------------------------ AI
  goTo(x, z, act = 'walk') {
    const p = this.G.world.path(this, { x, z });
    if (!p) return false;
    this.path = p; this.act = act; this.stuckT = 0; return true;
  }

  goHome() {
    const G = this.G, W = G.world;
    if (W.doorOpen('front') || W.doorOpen('back')) {
      const p = G.randomPoint('in');
      if (p && this.goTo(p.x, p.z, 'walk')) return true;
    }
    // no open door: climb in through the nearest window
    const wins = [...W.winEntries].sort((a, b) => Math.hypot(a.out.x - this.x, a.out.z - this.z) - Math.hypot(b.out.x - this.x, b.out.z - this.z));
    for (const w of wins) if (this.goTo(w.out.x, w.out.z, 'toWindow')) { this.win = w; return true; }
    return false;
  }

  tryStalk() {
    if (this.G.title && !this.titleStalk) return false;   // on the title screen the pounces are cued (title.js)
    if (this.age < 0.5 || this.caught) return false;
    let best = null, rat = null, bd = 9;
    const inside = this.inside;
    for (const b of this.G.birds.landed()) { const d = Math.hypot(b.mesh.position.x - this.x, b.mesh.position.z - this.z); if (d < bd && !inside) { bd = d; best = b; } }
    for (const r of this.G.critters?.rats ?? []) { const d = Math.hypot(r.x - this.x, r.z - this.z); if (d < bd && inside) { bd = d; rat = r; best = null; } }
    if (!best && !rat) return false;
    this.stalkBird = best; this.stalkRat = rat; this.act = 'stalk'; this.path = []; this.stalkT = 0; return true;
  }

  /** the pounce lands on it, or it gets away */
  pounce(bx, bz) {
    const G = this.G, bird = this.stalkBird, rat = this.stalkRat;
    const skill = this.age < 1.2 ? 0.25 : this.age > 14 ? 0.12 : 0.45;
    const got = !G.title && Math.random() < skill + (rat ? 0.15 : 0);
    const a = Math.atan2(bx - this.x, bz - this.z);
    let t = { x: bx - Math.sin(a) * (got ? 0.1 : 0.45), z: bz - Math.cos(a) * (got ? 0.1 : 0.45) };
    if (rat) { if (got) G.critters.kill(rat); else G.critters.spook(rat, this.x, this.z); }
    else { if (got) { G.birds.take(bird); flap(); } G.birds.scare(bx, bz, 3); }
    G.spawnIcon(this, got ? '😼' : '❗');
    if (got) { this.caught = rat ? 'rat' : 'bird'; this.deliverT = 0; G.toast(`${this.name} caught a ${this.caught}! ${rat ? '🐀' : '🐦'}`, 'warn'); }
    else if (bird && Math.hypot(G.player.pos.x - this.x, G.player.pos.z - this.z) < 12) G.toast(`${this.name} pounced at the birds! 🐦`);
    this.stalkBird = this.stalkRat = null;
    this.startJump(t.x, 0, t.z, 'pounced', rat ? 0.25 : 0.55);
  }

  /** carry it indoors and lay it at your feet; returns the animation to play */
  deliver(dt, spd) {
    const G = this.G, W = G.world, P = G.player;
    if (!this.caught) { this.act = 'idle'; this.actT = 1; return 'stand'; }
    this.deliverT += dt;
    const home = !G.player.dead && W.inHouse(P.pos.x, P.pos.z);
    let to = home ? { x: P.pos.x - Math.sin(P.yaw) * 0.75, z: P.pos.z - Math.cos(P.yaw) * 0.75 } : { x: 1, z: 4.9 };   // you're out: just inside the front door
    if (home && (!W.inHouse(to.x, to.z) || !W.free(to, 0.15, true))) to = { x: P.pos.x, z: P.pos.z };
    const d = Math.hypot(to.x - this.x, to.z - this.z);
    const there = this.inside && (d < 0.3 || (home && Math.hypot(P.pos.x - this.x, P.pos.z - this.z) < 0.85));
    if (there || this.deliverT > 60) {
      if (!this.inside) { this.x = 1; this.z = 4.9; this.prev = { x: 1, z: 4.9 }; }   // hopelessly shut out
      const front = { x: this.x + Math.sin(this.yaw) * 0.25, z: this.z + Math.cos(this.yaw) * 0.25 };
      G.critters.addGift(this.caught, front.x, front.z, this.name);
      G.toast(`🎁 ${this.name} has brought you a present… a dead ${this.caught}. [E] to clean it up`, 'warn');
      this.caught = null; this.path = []; this.act = 'idle'; this.idlePose = 'sit'; this.actT = 6; this.affection = Math.min(100, this.affection + 4);
      return 'sit';
    }
    this.repathT = (this.repathT ?? 0) - dt;
    if (this.repathT <= 0 || !this.path.length) {
      this.repathT = 0.8;
      const p = W.path(this, to);
      if (p) this.path = p;
      else if (!this.inside && this.goHome()) return 'walk';   // doors shut: in through a window, then carry on
      else this.path = [to];
    }
    this.follow(dt, spd * 1.5); this.speed = spd * 1.5;
    return 'walk';
  }

  updateMouth() {
    if (!this.caught) { if (this.mouth) { this.group.remove(this.mouth); this.mouth = null; } return; }
    if (!this.mouth) { this.mouth = preyMesh(this.caught); this.mouth.rotation.set(0, Math.PI / 2, 0.5); this.group.add(this.mouth); }
    const s = this.size, lips = this.model.n.Mouth;
    // held crosswise in the mouth, following the head
    lips.geometry.boundingBox ?? lips.geometry.computeBoundingBox();
    this.group.updateWorldMatrix(true, true);
    this.group.worldToLocal(lips.localToWorld(lips.geometry.boundingBox.getCenter(this.mouth.position)));
    this.mouth.position.z += 0.025 * s; this.mouth.position.y -= 0.035 * s;
    this.mouth.scale.setScalar(Math.max(0.6, Math.min(1, s)));
  }

  // ---- your lap (the player is sitting down)
  lapSpots() {
    const st = this.G.seat, fx = Math.sin(st.face), fz = Math.cos(st.face);
    // on your knees, a little to the left so the TV stays in view
    return { app: { x: st.x + fx * 0.6, z: st.z + fz * 0.6 }, lap: { x: st.x + fx * 0.36 + fz * 0.17, y: st.y + 0.1, z: st.z + fz * 0.36 - fx * 0.17 } };
  }
  goLap() {
    const G = this.G, W = G.world, s = this.lapSpots(), st = G.seat;
    let a = s.app;
    if (!W.free(a, 0.2)) {
      const sx = Math.cos(st.face) * 0.55, sz = -Math.sin(st.face) * 0.55;
      a = [{ x: s.app.x + sx, z: s.app.z + sz }, { x: s.app.x - sx, z: s.app.z - sz }].find((q) => W.free(q, 0.2)) ?? s.app;
    }
    G.lapCat = this;
    if (this.goTo(a.x, a.z, 'toLap')) return true;
    G.lapCat = null; return false;
  }
  leaveLap() {
    const G = this.G;
    if (G.lapCat === this) G.lapCat = null;
    if (this.act === 'lap') { const f = this.lapFrom ?? { x: this.x, z: this.z }; this.startJump(f.x, 0, f.z, 'idle'); }
    else if (this.act === 'toLap') { this.act = 'idle'; this.actT = 1; this.path = []; }
  }

  startPoop(inTray) {
    this.act = 'poop'; this.poopT = 3.5; this.poopInTray = inTray; this.path = [];
  }

  decide() {
    const G = this.G, W = G.world;
    if (this.dead) { this.act = 'dead'; return; }
    if (this.sick) { this.act = 'sickLie'; this.actT = 5; return; }
    const inside = this.inside;
    if (this.caught) { this.act = 'deliver'; this.path = []; this.repathT = 0; return; }
    // nature calls
    if (this.needPoop) {
      if (inside && !G.poops.trayFull && this.goTo(W.tray.ax, W.tray.az, 'toTray')) return;
      this.startPoop(false); return;
    }
    // outside: head home when hungry, tired, in daylight or when the doors are shut
    if (!inside) {
      const wantHome = this.hungry || this.sleeping || !G.canStayOut() || this.energy < 2.5;
      if (wantHome) {
        if (!this.hungry && Math.random() < 0.5 && this.tryStalk()) return;
        if (this.goHome()) return;
        this.act = 'idle'; this.idlePose = 'sit'; this.actT = 2; return;
      }
    }
    // the front yard by day: kittens and youngsters love it, whenever the front door is open
    const young = this.age > 0.3 && this.age < 6, yard = !G.isNight && !G.title && W.doorOpen('front');
    if (yard && !this.hungry && !this.sleeping) {
      if (!inside) {
        const q = Math.random();
        if (q < 0.3 && this.tryStalk()) return;
        if (q < 0.65 && G.startPlay(this)) return;
        if (q < 0.9) { const p = W.randomIn('front'); if (p && this.goTo(p.x, p.z, 'walk')) return; }
        this.act = 'idle'; this.idlePose = pick(['stand', 'sit']); this.actT = rnd(1.5, 3.5); return;
      }
      if (Math.random() < (young ? 0.65 : 0.12)) { const p = W.randomIn('front'); if (p && this.goTo(p.x, p.z, 'walk')) return; }
    }
    // a rat in the house is not to be ignored
    if (inside && !this.sleeping && G.critters?.rats.length && Math.random() < 0.75 && this.tryStalk()) return;
    if (this.hungry && G.bowl.food > 0) { if (this.goTo(W.bowl.ax + rnd(-0.1, 0.1), W.bowl.az + rnd(-0.15, 0.15), 'toBowl')) return; }
    if (this.hungry) { this.act = 'idle'; this.idlePose = 'stand'; this.actT = rnd(2, 4); this.mewT -= 2; return; }
    if (this.sleeping) {
      if (Math.random() < 0.8 && this.goPerch((p) => p.kind === 'sleep' || p.kind === 'sit')) return;
      this.act = 'asleep'; this.actT = 999; return;
    }
    // say hi to the player (only if they're on the same side of the walls)
    const P = G.player.pos, dp = G.player.dead ? 99 : Math.hypot(P.x - this.x, P.z - this.z);
    if (this.affection > 55 && dp < 6 && dp > 1.1 && Math.random() < 0.35 && this.age > 1 && W.inHouse(P.x, P.z) === inside) {
      if (this.goTo(P.x + rnd(-0.4, 0.4), P.z + rnd(-0.4, 0.4), 'greet')) return;
    }
    const r = Math.random();
    if (!inside) {
      // night-time strolls: wander, chase birds, play, scuffle
      if (r < 0.1 && this.tryStalk()) return;
      if (r < 0.22 && G.startPlay(this)) return;
      if (r < 0.28 && this.age > 1.5 && G.startFight(this, true)) return;
      if (r < 0.7) { const p = G.randomPoint('out'); if (p && this.goTo(p.x, p.z, 'walk')) return; }
      this.act = 'idle'; this.idlePose = pick(['stand', 'sit', 'loaf']); this.actT = rnd(3, 7); return;
    }
    // you've settled down in front of the TV: one friendly cat comes for a lap
    if (G.watchingTV() && !G.lapCat && this.age >= 2 && this.affection > 25 && r < 0.5 && this.goLap()) return;
    // a nature documentary draws the grown-up cats (not kittens, youngsters or old-timers)
    if (G.tv?.nature && this.stage === 'Adult' && r < 0.7) { const q = G.tvSpot(this); if (q && this.goTo(q.x, q.z, 'toTV')) { this.tvAt = q; return; } }
    if (G.isNight && G.canGoOut() && this.age > 1.5 && r < 0.65) { const p = G.randomPoint('out'); if (p && this.goTo(p.x, p.z, 'walk')) return; }
    if (r < 0.08 + (this.age < 4 ? 0.1 : 0) && G.startPlay(this)) return;
    if (r < 0.45) { const p = G.randomPoint('in'); if (p && this.goTo(p.x, p.z, 'walk')) return; }
    if (r < 0.72 && this.goPerch()) return;
    this.act = 'idle'; this.idlePose = pick(['stand', 'sit', 'sit', 'loaf']); this.actT = rnd(3, 9);
  }

  moveToward(tx, tz, sp, dt) {
    const dx = tx - this.x, dz = tz - this.z, d = Math.hypot(dx, dz);
    if (d < 0.001) return 0;
    const want = Math.atan2(dx, dz);
    let da = want - this.yaw; while (da > Math.PI) da -= 6.283; while (da < -Math.PI) da += 6.283;
    this.yaw += clamp(da, -9 * dt, 9 * dt);
    const f = Math.max(0, Math.cos(da));
    const step = Math.min(d, sp * dt * (f > 0.4 ? f : 0));
    this.x += (dx / d) * step; this.z += (dz / d) * step;
    return d;
  }

  follow(dt, sp, doneDist = 0.12) {
    if (!this.path.length) return true;
    const t = this.path[0];
    const d = this.moveToward(t.x, t.z, sp, dt);
    this.speed = sp;
    this.G.world.collide(this, 0.17, true);
    if (d < (this.path.length === 1 ? doneDist : 0.3)) this.path.shift();
    this.stuckT += dt;
    if (this.stuckT > 1.2) {
      if (Math.hypot(this.x - this.lastPos.x, this.z - this.lastPos.z) < 0.15) { this.path = []; this.stuckT = 0; return 'stuck'; }
      this.lastPos = { x: this.x, z: this.z }; this.stuckT = 0;
    }
    return !this.path.length;
  }

  // ------------------------------------------------------------ played by you (or a co-op friend): see catplay.js
  get steering() { return !!this.ctl && Math.hypot(this.ctl.mx, this.ctl.mz) > 0.3; }
  stirAwake() {
    if (this.energy <= 1.5) return;   // too tired to get up yet
    this.sleeping = false; if (this.act === 'asleep') this.act = 'ctl';
  }
  steer(dt) {
    const c = this.ctl, m = Math.min(1, Math.hypot(c.mx, c.mz));
    this.y = 0;
    if (m < 0.1) {
      c.still = (c.still ?? 0) + dt;
      return { mode: this.patT > 0 ? 'purr' : c.still > 4 ? (this.sick ? 'sick' : 'sit') : 'stand', speed: 0 };
    }
    c.still = 0;
    const sp = (c.run ? 3.9 : 1.7) * (1 - 0.4 * this.model.old) * (this.sick ? 0.6 : 1) * (this.age < 1.5 ? 0.85 : 1) * m;
    const l = Math.hypot(c.mx, c.mz), dx = c.mx / l, dz = c.mz / l;
    let da = Math.atan2(dx, dz) - this.yaw; while (da > Math.PI) da -= 6.283; while (da < -Math.PI) da += 6.283;
    this.yaw += da * Math.min(1, dt * 12);
    this.x += dx * sp * dt; this.z += dz * sp * dt;
    this.G.world.collide(this, 0.17, true);
    this.speed = sp;
    return { mode: 'walk', speed: sp };
  }

  endPlay() {
    const o = this.playPartner;
    this.playPartner = null;
    if (this.act === 'play') { this.act = 'idle'; this.actT = rnd(1, 3); this.idlePose = 'sit'; }
    if (o && o.playPartner === this) o.endPlay();
  }

  update(dt) {
    const G = this.G, W = G.world, old = this.model.old;
    this.age += dt / DAY;
    this.model.setAge(this.age);
    this.patT = Math.max(0, this.patT - dt);
    this.speed = 0;
    this.actT -= dt;
    this.mewT -= dt;
    let mode = 'stand', speedAnim = 0;
    const spd = this.baseSpeed * (1 - 0.5 * old) * (this.age < 2 ? 1.15 : 1);

    if (this.pregnant && !this.dead) { this.pregT += dt / DAY; if (this.pregT >= 2) this.giveBirth(); }
    if (this.scaredT > 0) this.scaredT -= dt;

    if (this.ctl) {
      if (STEER.has(this.act) && !(this.act === 'flee' && this.scaredT > 0)) { this.act = 'ctl'; this.path = []; this.releasePerch(); }
      this.ctl.swipeT = Math.max(0, (this.ctl.swipeT ?? 0) - dt);
    }
    switch (this.act) {
      case 'ctl': { const r = this.steer(dt); mode = r.mode; speedAnim = r.speed; break; }
      case 'dead': mode = 'dead'; break;
      case 'sickLie': mode = this.patT > 0 ? 'purrLie' : 'sick'; if (!this.sick) { this.act = 'idle'; this.actT = 1; } break;
      case 'idle': {
        mode = this.patT > 0 ? (this.idlePose === 'loaf' ? 'purrLie' : 'purr') : this.idlePose;
        if (this.patT <= 0 && (this.actT <= 0 || (this.hungry && G.bowl.food > 0 && this.inside) || this.needPoop)) this.decide();
        break;
      }
      case 'walk': case 'greet': case 'toBowl': case 'toPerch': case 'toTray': case 'toWindow': case 'goSleep': case 'toTV': case 'toLap': {
        if (this.act === 'goSleep') { this.decide(); break; }
        if (this.patT > 0) { mode = 'purr'; break; }
        const r = this.follow(dt, spd * (this.act === 'toWindow' && this.hungry ? 1.4 : 1));
        mode = 'walk'; speedAnim = spd;
        if (r === 'stuck') { this.act = 'idle'; this.actT = 0.5; this.releasePerch(); mode = 'stand'; speedAnim = 0; }
        else if (r === true) this.arrive();
        break;
      }
      case 'flee': {
        const r = this.follow(dt, spd * 3.2);
        mode = 'scared'; speedAnim = spd * 3.2;
        if (r === true || r === 'stuck' || this.scaredT <= 0) { this.act = 'idle'; this.actT = 1.5; this.idlePose = 'sit'; }
        break;
      }
      case 'jump': {
        const j = this.jump;
        if (!j) { this.act = 'idle'; break; }
        j.t += dt; const k = clamp(j.t / j.d, 0, 1), e = k * k * (3 - 2 * k);
        this.x = j.fx + (j.tx - j.fx) * e; this.z = j.fz + (j.tz - j.fz) * e;
        this.y = j.fy + (j.ty - j.fy) * e + Math.sin(k * Math.PI) * j.h;
        if (Math.hypot(j.tx - j.fx, j.tz - j.fz) > 0.05) {
          let da = Math.atan2(j.tx - j.fx, j.tz - j.fz) - this.yaw; while (da > Math.PI) da -= 6.283; while (da < -Math.PI) da += 6.283;
          this.yaw += da * Math.min(1, dt * 10);
        }
        mode = 'stretch';
        if (k >= 1) { this.y = j.ty; this.jump = null; this.landed(); }
        break;
      }
      case 'sill': {   // sitting in the window, about to hop inside
        mode = 'sit';
        if (this.actT <= 0) { const w = this.win; this.startJump(w.in.x, 0, w.in.z, 'inside', 0.25); }
        break;
      }
      case 'perched': {
        const p = this.perch;
        if (!p) { this.act = 'idle'; break; }
        if (this.sleeping) mode = this.patT > 0 ? 'purrLie' : (p.kind === 'sit' ? 'loaf' : 'sleep');
        else mode = this.patT > 0 ? 'purrLie' : (p.kind === 'sit' ? 'sit' : 'loaf');
        if (this.ctl) { if (this.sleeping && this.steering) this.stirAwake(); }
        else if (!this.nosy && ((this.hungry && G.bowl.food > 0) || this.needPoop)) this.leavePerch();   // nosy: after your jigsaw, dinner can wait
        else if (!this.sleeping && this.patT <= 0 && (this.actT <= 0 || (G.tv?.nature && this.stage === 'Adult' && Math.random() < dt * 0.08) || (G.critters?.rats.length && !this.nosy && Math.random() < dt * 0.12) || (!this.nosy && G.canGoOut() && this.age > 1.5 && Math.random() < dt * 0.15))) this.leavePerch();
        break;
      }
      case 'carried': {
        // in your arms, just below your view: lean back and look down to see them
        mode = this.patT > 0 ? 'purrLie' : (this.sleeping ? 'sleep' : 'loaf');
        const P = this.carrier ?? G.player, fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw);
        this.x = P.eye.x + fx * 0.5; this.z = P.eye.z + fz * 0.5; this.y = P.eye.y - 0.42;
        this.yaw = P.yaw - Math.PI / 2;
        this.carryT += dt;
        if (this.patT > 0) { this.affection = Math.min(100, this.affection + dt * 0.04); this.stress = Math.max(0, this.stress - dt * 0.05); }
        // cats only put up with being held for so long (less if they don't know you well, or need something)
        const limit = this.hungry || this.needPoop ? 4 : this.affection > 50 ? 45 : 20;
        if (this.carryT > limit && this.patT <= 0) G.putDownCat?.(true, this.carrier);
        break;
      }
      case 'watchTV': {
        mode = this.patT > 0 ? 'purrLie' : this.idlePose;
        this.stress = Math.max(0, this.stress - dt * 0.05);
        this.watchT -= dt;
        const tv = G.world.tv;
        this.yaw = Math.atan2(tv.x - this.x, tv.z - this.z);
        if (Math.random() < dt * 0.04) G.spawnIcon(this, pick(['📺', '🐦', '✨']), 0.14);
        if (this.hungry || this.needPoop || this.sleeping || !G.tv.nature || this.watchT <= 0) { this.act = 'idle'; this.actT = rnd(1, 3); this.tvAt = null; }
        break;
      }
      case 'lap': {
        mode = this.patT > 0 ? 'purrLie' : 'loaf';
        this.stress = Math.max(0, this.stress - dt * 0.08); this.affection = Math.min(100, this.affection + dt * 0.03);
        this.lapT -= dt;
        if (!G.seat || G.lapCat !== this || (this.ctl ? this.steering && this.actT <= 0 : this.hungry || this.needPoop || this.lapT <= 0)) this.leaveLap();
        break;
      }
      case 'asleep': {
        mode = this.patT > 0 ? 'purrLie' : 'sleep';
        if (this.steering) this.stirAwake();
        if (!this.sleeping) { this.act = 'idle'; this.actT = 1; }
        break;
      }
      case 'eat': {
        mode = 'eat'; this.eatT -= dt;
        if (this.eatT <= 0) {
          if (G.bowl.food > 0) {
            G.takeFood(); this.hunger = 0; this.hungry = false; this.stress = Math.max(0, this.stress - 4);
            this.health = Math.min(100, this.health + 10); this.affection += 2;
            G.spawnIcon(this, '😋');
          }
          this.act = 'idle'; this.idlePose = 'sit'; this.actT = rnd(3, 6);
        }
        break;
      }
      case 'poop': {
        mode = 'sit'; this.poopT -= dt;
        if (this.poopT <= 0) {
          this.needPoop = false; this.poopedToday = true;
          if (this.poopInTray && G.poops.addTray()) {
            G.spawnIcon(this, '✨');
            const t = W.tray; this.startJump(t.ax, 0, t.az, 'idle');
          } else {
            G.poops.addFloor(this.x - Math.sin(this.yaw) * 0.18, this.z - Math.cos(this.yaw) * 0.18);
            if (this.inside) G.toast(`${this.name} pooped on the floor 💩${G.poops.trayFull ? ' — the litter tray is full!' : ''}`, 'warn');
            this.act = 'idle'; this.actT = rnd(1, 3); this.idlePose = 'stand';
          }
        }
        break;
      }
      case 'stalk': {
        const b = this.stalkBird, rat = this.stalkRat;
        this.stalkT = (this.stalkT ?? 0) + dt;
        const gone = rat ? !G.critters.rats.includes(rat) : !b || b.state !== 'perch';
        if (gone || this.stalkT > 14 || this.hungry && this.inside && !rat) { this.act = 'idle'; this.actT = rnd(1, 2); this.idlePose = 'sit'; break; }
        const bx = rat ? rat.x : b.mesh.position.x, bz = rat ? rat.z : b.mesh.position.z, d = Math.hypot(bx - this.x, bz - this.z);
        if (d > (rat ? 0.9 : 1.45)) {
          this.path = [{ x: bx, z: bz }];
          const v = spd * (rat && d > 2 ? 1.5 : rat ? 0.9 : 0.4);
          const r = this.follow(dt, v);
          mode = d > 2 && rat ? 'walk' : 'stalk'; speedAnim = v;
          if (r === 'stuck') { this.act = 'idle'; this.actT = 1; }
        } else this.pounce(bx, bz);
        break;
      }
      case 'deliver': mode = this.deliver(dt, spd); speedAnim = this.speed; break;
      case 'play': mode = this.updatePlay(dt, spd); speedAnim = this.speed; break;
      case 'fight': mode = this.updateFight(dt); speedAnim = this.speed; break;
      case 'love': {
        const o = this.love;
        if (!o || o.dead || !o.love) { this.act = 'idle'; this.love = null; break; }
        const d = Math.hypot(o.x - this.x, o.z - this.z);
        if (d > 0.45 && this.loveT <= 0) {
          this.path = [{ x: o.x, z: o.z }]; this.follow(dt, spd * 1.2); mode = 'walk'; speedAnim = spd * 1.2;
        } else {
          this.loveT += dt; mode = 'purr';
          this.yaw += (Math.atan2(o.x - this.x, o.z - this.z) - this.yaw) * Math.min(1, dt * 5);
          if (Math.random() < dt * 1.5) G.spawnIcon(this, '❤️');
          if (this.loveT > 5 && this.sex === 'female') G.finishLove(this, o);
        }
        break;
      }
    }

    // separation from other cats / player
    if (!this.jump && !this.perch && !this.dead && this.act !== 'lap' && this.act !== 'carried') {
      let pushed = false;
      for (const c of G.cats) {
        if (c === this || c.dead || c.perch || c.jump) continue;
        const dx = this.x - c.x, dz = this.z - c.z, d = Math.hypot(dx, dz);
        if (d < 0.3 && d > 0.001 && this.act !== 'fight' && this.act !== 'play') { this.x += (dx / d) * (0.3 - d) * 0.4; this.z += (dz / d) * (0.3 - d) * 0.4; pushed = true; }
      }
      for (const pl of players(G)) {   // you (and a co-op friend) gently push cats out of the way
        const P = pl.pos, dx = this.x - P.x, dz = this.z - P.z, d = Math.hypot(dx, dz);
        if (d < 0.5 && d > 0.001 && this.patT <= 0 && this.act !== 'fight') { this.x += (dx / d) * (0.5 - d) * 0.35; this.z += (dz / d) * (0.5 - d) * 0.35; pushed = true; }
      }
      if (pushed) W.collide(this, 0.17, true);
      // never slip through an outside wall: inside <-> outside only through an open door (or a window jump)
      if (W.inHouse(this.prev.x, this.prev.z) !== W.inHouse(this.x, this.z) && !W.passable(this.prev, this)) { this.x = this.prev.x; this.z = this.prev.z; }
    }
    this.prev.x = this.x; this.prev.z = this.z;

    if (this.swipeT > 0) { this.swipeT -= dt; mode = 'fight'; }   // pawing at something
    if (this.ctl?.swipeT > 0 && !this.perch) mode = 'fight';
    this.mode = mode;
    if (this.patT > 0 && Math.random() < dt * 0.4) G.spawnIcon(this, Math.random() < 0.7 ? '❤️' : '💕');
    if (this.mewT <= 0) {
      this.mewT = rnd(10, 30);
      if (!this.sleeping && !this.dead) {
        const E = G.cat ?? G.player.pos, near = Math.hypot(E.x - this.x, E.z - this.z);
        if (near < 8 && !this.ctl) meow(this.pitch(), clamp(0.5 - near / 18, 0.05, 0.4) * (this.hungry ? 1.5 : 1), this.age < 2 ? 0.7 : 1);
      }
    }

    if (this.dead) this.caught = null;
    this.speedAnim = speedAnim;
    this.model.update(dt, { mode, speed: speedAnim, look: this.lookTarget(), pregnant: this.pregnant, purr: this.patT > 0 ? 1 : 0 });
    this.syncTransform();
    this.updateMouth();
    this.updateIcon();
  }

  /** the nearest player's eyes, if they're close and this cat likes people */
  lookTarget() {
    if (this.sleeping || this.dead || this.affection <= 25) return null;
    let best = null, bd = 4.5;
    for (const pl of players(this.G)) { const d = Math.hypot(pl.pos.x - this.x, pl.pos.z - this.z); if (d < bd) { bd = d; best = pl.eye; } }
    return best;
  }

  // ------------------------------------------------------------ co-op
  /** host: the moving parts, sent ~10 times a second */
  netFast() {
    const cb = this.act === 'carried' ? (this.carrier?.remote ? 'g' : 'h') : '';
    return [this.id, +this.x.toFixed(3), +this.y.toFixed(3), +this.z.toFixed(3), +this.yaw.toFixed(3), this.mode, +(this.speedAnim || 0).toFixed(2),
      this.act, this.patT > 0 ? 1 : 0, this.scaredT > 0 ? 1 : 0, this.fighting ? 1 : 0, cb, this.perch || this.jump ? 1 : 0];
  }
  /** guest: take the host's moving parts */
  applyFast(a) {
    [, this.tx, this.ty, this.tz, this.tyaw, this.mode, this.speedAnim, this.act] = a;
    this.patT = a[8] ? 0.5 : 0; this.scaredT = a[9] ? 1 : 0; this.fighting = !!a[10]; this.cb = a[11]; this.netPJ = !!a[12];
  }
  /** guest: take the host's slower-changing fields (needs, name, age...) */
  applySaved(d) {
    for (const k of SAVED) {
      if (k === 'id' || k === 'yaw' || d[k] === undefined) continue;
      if (k === 'name') { if (d.name !== this.name) this.setName(d.name); continue; }
      this[k] = d[k];
    }
  }
  /** guest: no AI here, just glide to where the host says this cat is and play its animation */
  puppet(dt) {
    const G = this.G;
    if (this.cb === 'g') {   // in my own arms: follow my camera without any network lag
      const P = G.player, fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw);
      this.x = P.eye.x + fx * 0.5; this.z = P.eye.z + fz * 0.5; this.y = P.eye.y - 0.42; this.yaw = P.yaw - Math.PI / 2;
    } else if (this.tx !== undefined) {
      const far = Math.hypot(this.tx - this.x, this.tz - this.z) > 2.5, k = far ? 1 : Math.min(1, dt * 12);
      this.x += (this.tx - this.x) * k; this.y += (this.ty - this.y) * k; this.z += (this.tz - this.z) * k;
      let da = this.tyaw - this.yaw; while (da > Math.PI) da -= 6.283; while (da < -Math.PI) da += 6.283;
      this.yaw += da * k;
    }
    this.model.setAge(this.age);
    this.updateMouth();
    this.mewT -= dt;
    if (this.mewT <= 0) {
      this.mewT = rnd(10, 30);
      const E = G.cat ?? G.player.pos, near = Math.hypot(E.x - this.x, E.z - this.z);
      if (!this.sleeping && G.cat !== this && !this.dead && near < 8) meow(this.pitch(), clamp(0.5 - near / 18, 0.05, 0.4) * (this.hungry ? 1.5 : 1), this.age < 2 ? 0.7 : 1);
    }
    this.model.update(dt, { mode: this.mode || 'stand', speed: this.speedAnim || 0, look: this.lookTarget(), pregnant: this.pregnant, purr: this.patT > 0 ? 1 : 0 });
    this.syncTransform();
    this.updateIcon();
  }

  landed() {
    const G = this.G;
    switch (this.afterJump) {
      case 'perched':
        this.act = 'perched'; this.actT = this.sleeping ? 999 : rnd(15, 40);
        if (this.perch) this.yaw = this.perch.yaw;
        break;
      case 'winSill': this.act = 'sill'; this.actT = 0.6; break;
      case 'inside': this.act = 'idle'; this.actT = 0.8; this.idlePose = 'sit'; this.win = null; break;
      case 'trayPoop': this.startPoop(true); break;
      case 'pounced': this.act = 'idle'; this.actT = this.caught ? 1 : rnd(1.5, 3); this.idlePose = 'sit'; G.world.collide(this, 0.17, true); break;
      case 'flee': this.act = 'flee'; break;
      case 'lap': this.act = 'lap'; this.lapT = rnd(40, 100); if (G.seat) this.yaw = G.seat.face; G.spawnIcon(this, '💕'); break;
      default: this.act = 'idle'; this.actT = 1; this.idlePose = 'sit'; this.y = 0;
    }
  }

  arrive() {
    const G = this.G, W = G.world;
    switch (this.act) {
      case 'toBowl':
        this.yaw = W.bowl.yaw;
        if (this.hungry && G.bowl.food > 0) { this.act = 'eat'; this.eatT = 3; } else { this.act = 'idle'; this.actT = 2; }
        break;
      case 'toPerch': {
        const p = this.perch;
        if (!p) { this.act = 'idle'; this.actT = 1; break; }
        this.startJump(p.x, p.y, p.z, 'perched');
        break;
      }
      case 'toTray': {
        const t = W.tray;
        if (G.poops.trayFull) { this.startPoop(false); break; }
        this.startJump(t.x, t.y - 0.02, t.z, 'trayPoop', 0.15);
        break;
      }
      case 'toWindow': {
        const w = this.win;
        if (!w) { this.act = 'idle'; break; }
        this.startJump(w.x, w.sill + 0.02, w.z, 'winSill', 0.3);
        break;
      }
      case 'toTV':
        if (G.tv.nature) {
          this.act = 'watchTV'; this.watchT = rnd(25, 60); this.idlePose = pick(['sit', 'loaf', 'loaf']);
          this.yaw = Math.atan2(W.tv.x - this.x, W.tv.z - this.z);
        } else { this.act = 'idle'; this.actT = 1; this.tvAt = null; }
        break;
      case 'toLap':
        if (G.seat && G.lapCat === this) { const s = this.lapSpots(); this.lapFrom = { x: this.x, z: this.z }; this.startJump(s.lap.x, s.lap.y, s.lap.z, 'lap', 0.25); }
        else { if (G.lapCat === this) G.lapCat = null; this.act = 'idle'; this.actT = 1; }
        break;
      case 'greet':
        this.act = 'idle'; this.idlePose = 'sit'; this.actT = rnd(4, 8);
        if (this.age > 1) meow(this.pitch(), 0.3);
        break;
      default: this.act = 'idle'; this.idlePose = pick(['stand', 'sit', 'stand']); this.actT = rnd(2, 6);
    }
  }

  updatePlay(dt, spd) {
    const o = this.playPartner, W = this.G.world;
    this.playT -= dt;
    if (this.steering && this.playT < 8) this.playT = 0;   // you've had enough
    if (!o || o.dead || o.act !== 'play' || this.playT <= 0) { this.endPlay(); return 'sit'; }
    if (Math.random() < dt * 0.8) this.G.spawnIcon(this, pick(['💫', '✨', '🎾']), 0.16);
    if (this.lead) {
      this.swapT -= dt;
      if (this.swapT <= 0) { this.lead = false; o.lead = true; o.swapT = rnd(1.5, 3); o.playTgt = null; }
      if (!this.playTgt || Math.hypot(this.playTgt.x - this.x, this.playTgt.z - this.z) < 0.2) {
        const inside = this.inside;
        for (let k = 0; k < 8; k++) {
          const a = rnd(0, 6.28), d = rnd(0.8, 1.8), q = { x: this.x + Math.cos(a) * d, z: this.z + Math.sin(a) * d };
          if (W.inHouse(q.x, q.z) === inside && W.roomAt(q.x, q.z) === W.roomAt(this.x, this.z) && W.free(q, 0.2, true)) { this.playTgt = q; break; }
        }
        if (!this.playTgt) this.playTgt = { x: o.x, z: o.z };
      }
      this.path = [this.playTgt];
      const r = this.follow(dt, spd * 2.0); if (r === 'stuck') this.playTgt = null;
      this.speed = spd * 2.0;
      return 'walk';
    }
    const d = Math.hypot(o.x - this.x, o.z - this.z);
    if (d > 0.38) { this.path = [{ x: o.x, z: o.z }]; this.follow(dt, spd * 2.2); this.speed = spd * 2.2; return 'walk'; }
    this.yaw += (Math.atan2(o.x - this.x, o.z - this.z) - this.yaw) * Math.min(1, dt * 8);
    this.speed = 0;
    return 'stretch';
  }

  /** wounds can go bad: the longer the fight, the likelier the cat gets sick */
  afterFight() {
    const p = Math.min(0.35, 0.05 + (this.fightH ?? 0) * 0.05); this.fightH = 0;
    if (this.dead || this.sick || Math.random() >= p) return;
    this.sick = true;
    this.G.toast(`${this.name} got sick from the scratches 🤒 — use the medicine!`, 'bad');
  }
  updateFight(dt) {
    const o = this.partner;
    if (!o || o.dead || !this.fighting) { this.fighting = false; this.act = 'idle'; this.actT = 1; return 'stand'; }
    const G = this.G;
    this.fightT -= dt;
    if (this.ctl) { this.ctl.breakT = this.steering ? (this.ctl.breakT ?? 0) + dt : 0; if (this.ctl.breakT > 0.6) { this.ctl.breakT = 0; G.endFight(this, false); return 'stand'; } }   // run for it
    if (this.fightT <= 0) { G.endFight(this, false); return 'stand'; }
    const mx = (this.x + o.x) / 2, mz = (this.z + o.z) / 2, d = Math.hypot(o.x - this.x, o.z - this.z);
    // scratches and bites: about 4 health per game hour. Full-moon cats (spook.js) wear them down but never finish them off
    const hurt = FIGHT_HURT * dt / HOUR;
    if (!o.undead) this.health -= hurt; else if (this.health > 15) this.health = Math.max(15, this.health - hurt);
    this.fightH = (this.fightH ?? 0) + (o.undead ? 0.4 : 1) * dt / HOUR;   // longer fight, more likely to fall ill: afterFight()
    this.fightAng += dt * 2.4;
    const lead = this.id < o.id;
    if (d > 0.7) {
      this.path = [{ x: o.x, z: o.z }]; this.follow(dt, 2.0); this.speed = 2.0;
    } else {
      const a = this.fightAng + (lead ? 0 : Math.PI), r = 0.16 + 0.07 * Math.sin(this.fightAng * 3);
      const cx = this.fx ?? (this.fx = mx), cz = this.fz ?? (this.fz = mz);
      this.x += (cx + Math.cos(a) * r - this.x) * Math.min(1, dt * 8);
      this.z += (cz + Math.sin(a) * r - this.z) * Math.min(1, dt * 8);
      this.G.world.collide(this, 0.17, true);
      this.yaw += (Math.atan2(o.x - this.x, o.z - this.z) - this.yaw) * Math.min(1, dt * 10);
      this.speed = 0;
      this.hissT -= dt;
      if (this.hissT <= 0 && lead) {
        this.hissT = rnd(0.8, 1.8);
        const E = G.cat ?? G.player.pos, dd = Math.hypot(E.x - this.x, E.z - this.z);
        if (Math.random() < 0.5) hiss(clamp(0.5 - dd / 16, 0.02, 0.5), 0.5); else yowl(this.pitch(), clamp(0.7 - dd / 14, 0.02, 0.6));
        G.dust(mx, mz);
      }
    }
    return 'fight';
  }

  updateIcon() {
    let ch = '';
    if (this.dead) ch = '🪦';
    else if (this.fighting) ch = '💢';
    else if (this.sick) ch = '🤒';
    else if (this.hungry) ch = '🍖';
    else if (this.scaredT > 0 && this.act === 'flee') ch = '❗';
    else if (this.act === 'poop') ch = '💩';
    else if (this.sleeping) ch = '💤';
    else if (this.act === 'love') ch = '💞';
    else if (this.pregnant) ch = '💗';
    if (ch !== this.iconCh) {
      if (this.icon) { this.group.remove(this.icon); this.icon = null; }
      this.iconCh = ch;
      if (ch) { this.icon = makeIcon(ch, 0.2); this.group.add(this.icon); }
    }
    if (this.icon) this.icon.position.set(0, 0.55 * this.size + 0.42 + Math.sin(performance.now() / 300 + this.id) * 0.02, 0);
    // name tags only for nearby cats on the player's side of the walls
    const P = this.G.cat ?? this.G.player.pos, W = this.G.world;
    const sameSide = W.inHouse(P.x, P.z) === this.inside && (!this.inside || W.roomAt(P.x, P.z) === W.roomAt(this.x, this.z) || Math.hypot(P.x - this.x, P.z - this.z) < 3);
    this.label.visible = sameSide && Math.hypot(P.x - this.x, P.z - this.z) < 9 && this.act !== 'carried' && this.G.cat !== this;
    if (this.icon) this.icon.visible = this.label.visible || this.dead || this.fighting;
  }

  dispose() {
    this.releasePerch();
    this.endPlay();
    this.G.scene.remove(this.group);
  }
}
