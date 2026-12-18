import * as THREE from 'three';
import { CatModel } from './catModel.js';
import { COATS } from './fur.js';
import { meow, hiss } from './audio.js';

export const HOUR = 6;          // real seconds per game hour
export const DAY = HOUR * 24;   // 144 s per game day
export const NAMES = ['Pirka', 'Mochi', 'Freja', 'Odin', 'Zeus', 'Loki', 'Thor', 'Anko', 'Gombei', 'Luna', 'Bella', 'Oliver', 'Milo', 'Nala', 'Simba', 'Cleo', 'Tiger', 'Pumpkin', 'Whiskers', 'Biscuit', 'Muffin', 'Sushi', 'Tofu', 'Kiki', 'Momo', 'Nori', 'Haru', 'Yuki', 'Sora', 'Coco', 'Mittens', 'Shadow', 'Ginger', 'Oreo', 'Pepper', 'Maple', 'Waffles', 'Noodle', 'Pickles', 'Bean', 'Daisy', 'Willow', 'Jasper', 'Salem', 'Felix', 'Garfield', 'Ziggy', 'Peaches', 'Taro', 'Miso'];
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
function nameTex(name) {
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

let nextId = 1;

export class Cat {
  constructor(G, o = {}) {
    this.G = G;
    this.id = nextId++;
    this.sex = o.sex ?? (Math.random() < 0.5 ? 'male' : 'female');
    this.coat = o.coat ?? pick(Object.keys(COATS));
    this.name = o.name ?? pick(NAMES);
    this.age = o.age ?? rnd(3, 8);
    this.health = 100; this.hunger = rnd(0, 12); this.energy = rnd(5, 10); this.stress = 0; this.affection = rnd(35, 65);
    this.sick = false; this.hungry = false; this.sleeping = false; this.dead = false; this.injured = false;
    this.fighting = false; this.partner = null; this.scaredT = 0; this.patT = 0;
    this.pregnant = false; this.pregT = 0; this.cooldown = 0; this.litterFather = null;
    this.causeOfDeath = ''; this.mother = o.mother ?? null; this.kittens = 0;
    this.x = o.x ?? 0; this.z = o.z ?? 0; this.y = 0; this.yaw = rnd(0, 6.28);
    this.act = 'idle'; this.actT = rnd(1, 4); this.path = []; this.mode = 'stand'; this.speed = 0;
    this.perch = null; this.jump = null; this.idlePose = 'stand'; this.stuckT = 0; this.lastPos = { x: this.x, z: this.z };
    this.eatT = 0; this.love = null; this.loveT = 0; this.fightAng = Math.random() * 6; this.hissT = 0; this.mewT = rnd(5, 20);
    this.baseSpeed = rnd(0.85, 1.1);

    this.model = new CatModel(this.coat);
    this.group = this.model.group;
    this.model.setAge(this.age);
    // blob shadow
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
    this.shadow.rotation.x = -Math.PI / 2; this.shadow.position.y = 0.012; this.shadow.renderOrder = 1;
    this.group.add(this.shadow);
    this.label = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, depthTest: false }));
    this.label.renderOrder = 21; this.group.add(this.label); this.setName(this.name);
    this.icon = null; this.iconCh = '';
    G.scene.add(this.group);
    this.syncTransform();
  }

  get stage() { return stageOf(this.age); }
  get adult() { return this.age >= 4 && !this.dead; }
  get size() { return this.model.model.scale.x; }
  get pos() { return { x: this.x, z: this.z }; }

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
    this.label.position.set(0, 0.55 * s + 0.2, 0);
  }

  // ------------------------------------------------------------ hourly / daily simulation
  hourly() {
    if (this.dead) return;
    const G = this.G;
    const old = this.age > 16;
    // energy
    if (!this.sleeping) {
      this.energy -= old ? rnd(1, 4) : rnd(0.5, 2.2);
      if (G.isNight && Math.random() < 0.35) this.energy -= 2;
      if (this.energy <= 1) this.fallAsleep();
    } else {
      this.energy += rnd(1, 3);
      this.health = Math.min(100, this.health + 3);
      if (this.energy > 8 && !(G.isNight && Math.random() < 0.6)) this.wake();
    }
    // hunger
    if (!this.sleeping) {
      this.hunger += rnd(0.8, 2.2) * (this.age < 2 ? 1.4 : 1);
      if (this.hunger > 30) {
        if (!this.hungry) { this.hungry = true; this.wake(true); G.toast(`${this.name} is hungry 🍖`, 'warn'); meow(this.pitch(), 0.6); }
        this.health -= 1.5; this.stress += 0.6;
      }
      if (this.hunger > 60) this.health -= 3;
    }
    if (this.hungry || (this.energy < 5 && !this.sleeping)) this.stress += rnd(0.3, 1.2);
    // calm down / affection decay
    if (!this.sleeping && this.stress > 0 && !this.hungry) this.stress -= 0.5 + (this.affection > 60 ? 0.5 : 0);
    this.affection = Math.max(0, this.affection - 0.6);
    if (this.affection < 15) this.stress += 0.4;
    // fighting
    if (this.fighting) {
      this.health -= rnd(1.5, 3.5); this.stress -= 2; this.energy -= 1;
      if (this.stress < 4) G.endFight(this, false);
    } else if (this.stress > 10 && !this.sleeping && !this.sick && this.age > 1.5 && Math.random() < 0.5) {
      G.startFight(this);
    }
    // sickness
    if (this.sick) {
      this.health -= rnd(2, 4);
      if (Math.random() < 0.12) { this.sick = false; G.toast(`${this.name} got better on their own`, 'good'); }
    } else if (this.stress > 5 && Math.random() < 0.18) {
      this.sick = true; this.wake(true); this.health -= 8;
      G.toast(`${this.name} is sick 🤒 — use the medicine!`, 'bad'); meow(this.pitch() * 0.8, 0.5, 1.4);
    } else if (this.age > 14 && Math.random() < 0.05) {
      this.sick = true; this.wake(true); G.toast(`${this.name} is feeling unwell 🤒`, 'bad');
    }
    // death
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
    // natural mating: cohabiting adult male + female
    if (this.sex === 'female' && this.adult && !this.pregnant && this.cooldown <= 0 && Math.random() < 0.07) {
      const m = this.G.cats.find((c) => c.sex === 'male' && c.adult && !c.sick);
      if (m) this.conceive(m);
    }
  }

  conceive(father) {
    this.pregnant = true; this.pregT = 0; this.litterFather = father;
    this.G.toast(`${this.name} is expecting! 💗`, 'good');
  }

  giveBirth() {
    this.pregnant = false; this.pregT = 0; this.cooldown = 2;
    const n = 1 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) {
      const f = this.litterFather;
      const coat = Math.random() < 0.65 ? (Math.random() < 0.5 || !f ? this.coat : f.coat) : pick(Object.keys(COATS));
      this.G.addCat({ coat, age: 0, x: this.x + rnd(-0.2, 0.2), z: this.z + rnd(-0.2, 0.2), mother: this, silent: true });
    }
    this.kittens += n;
    this.G.stats.born += n;
    this.G.toast(`${this.name} gave birth to ${n} kitten${n > 1 ? 's' : ''}! 🍼`, 'good');
    this.G.chime();
  }

  die(cause) {
    if (this.dead) return;
    this.dead = true; this.causeOfDeath = cause; this.sleeping = false; this.fighting = false;
    if (this.partner) this.G.endFight(this, false);
    this.releasePerch();
    this.act = 'dead'; this.G.stats.died++;
    this.G.toast(`${this.name} passed away (${cause}) 🪦`, 'bad');
  }

  fallAsleep() { this.sleeping = true; this.stress = Math.max(0, this.stress - 1); this.act = 'goSleep'; this.path = []; this.actT = 0; }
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
    if (this.fighting) return true;
    return true;
  }

  scare(t, fromX, fromZ) {
    if (this.dead) return;
    this.scaredT = Math.max(this.scaredT, t);
    this.wake(true); this.leavePerch();
    this.act = 'flee'; this.path = [];
    const a = Math.atan2(this.z - fromZ, this.x - fromX) + rnd(-0.6, 0.6);
    const tx = this.x + Math.cos(a) * 4, tz = this.z + Math.sin(a) * 4;
    this.fleeTo = this.G.randomPoint(this.G.world.roomAt(tx, tz) || 'liv');
    this.path = this.G.world.path(this, this.fleeTo);
  }

  releasePerch() { if (this.perch) { this.perch.occ = null; this.perch = null; } }
  leavePerch() {
    if (this.perch) {
      const p = this.perch; p.occ = null; this.perch = null;
      const a = rnd(0, 6.28), nx = p.x + Math.cos(a) * 0.75, nz = p.z + Math.sin(a) * 0.75;
      const t = { x: nx, z: nz };
      this.G.world.collide(t, 0.17, true);
      this.jump = { t: 0, d: 0.5, fx: this.x, fy: this.y, fz: this.z, tx: t.x, ty: 0, tz: t.z };
      this.act = 'jump'; this.afterJump = 'idle';
    }
  }

  // ------------------------------------------------------------ AI
  goTo(x, z, act = 'walk') { this.path = this.G.world.path(this, { x, z }); this.act = act; this.stuckT = 0; }

  decide() {
    const G = this.G;
    if (this.dead) { this.act = 'dead'; return; }
    if (this.sick) { this.act = 'sickLie'; this.actT = 5; return; }
    if (this.hungry && G.bowl.food > 0) {
      const b = G.world.bowl; this.goTo(b.x, b.z + 0.42, 'toBowl'); return;
    }
    if (this.hungry) { this.act = 'idle'; this.idlePose = 'stand'; this.actT = rnd(2, 4); this.mewT -= 2; return; }
    if (this.sleeping) {
      const kind = Math.random() < 0.75 ? 'sleep' : null;
      const free = G.world.perches.filter((p) => !p.occ && (p.kind === 'sleep' || p.kind === 'sit') && (this.age > 1.2 || p.y < 0.8));
      if (kind && free.length) {
        const p = pick(free); p.occ = this; this.perch = p; this.goTo(p.x, p.z, 'toPerch'); return;
      }
      this.act = 'asleep'; this.actT = 999; return;
    }
    // greeting player
    const dp = Math.hypot(G.player.pos.x - this.x, G.player.pos.z - this.z);
    if (this.affection > 55 && dp < 6 && dp > 1.1 && Math.random() < 0.35 && this.age > 1) {
      this.goTo(G.player.pos.x + rnd(-0.4, 0.4), G.player.pos.z + rnd(-0.4, 0.4), 'greet'); return;
    }
    const r = Math.random();
    if (r < 0.4) { const p = G.randomPoint(); this.goTo(p.x, p.z, 'walk'); }
    else if (r < 0.55) {
      const free = G.world.perches.filter((q) => !q.occ && (this.age > 1.2 || q.y < 0.8));
      if (free.length) { const p = pick(free); p.occ = this; this.perch = p; this.goTo(p.x, p.z, 'toPerch'); }
    } else {
      this.act = 'idle'; this.idlePose = pick(['stand', 'sit', 'sit', 'loaf']); this.actT = rnd(3, 9);
    }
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
    const climbing = this.perch && Math.hypot(this.perch.x - this.x, this.perch.z - this.z) < 1.1;
    const hit = this.G.world.collide(this, 0.17, true, !!climbing);
    if (d < (this.path.length === 1 ? doneDist : 0.3)) this.path.shift();
    // stuck detector
    this.stuckT += dt;
    if (this.stuckT > 1.2) {
      if (Math.hypot(this.x - this.lastPos.x, this.z - this.lastPos.z) < 0.15) { this.path = []; this.stuckT = 0; return 'stuck'; }
      this.lastPos = { x: this.x, z: this.z }; this.stuckT = 0;
    }
    return !this.path.length;
  }

  update(dt) {
    const G = this.G, old = this.model.old;
    this.age += dt / DAY;
    this.model.setAge(this.age);
    this.patT = Math.max(0, this.patT - dt);
    this.speed = 0;
    this.actT -= dt;
    this.mewT -= dt;
    let mode = 'stand', speedAnim = 0;
    const spd = this.baseSpeed * (1 - 0.5 * old) * (this.age < 2 ? 1.15 : 1);

    // pregnancy
    if (this.pregnant && !this.dead) {
      this.pregT += dt / DAY;
      if (this.pregT >= 2) this.giveBirth();
    }
    if (this.scaredT > 0) { this.scaredT -= dt; }

    switch (this.act) {
      case 'dead': mode = 'dead'; break;
      case 'sickLie': mode = this.patT > 0 ? 'purrLie' : 'sick'; if (!this.sick) { this.act = 'idle'; this.actT = 1; } break;
      case 'idle': {
        mode = this.patT > 0 ? (this.idlePose === 'loaf' ? 'purrLie' : 'purr') : this.idlePose;
        if (this.patT <= 0 && this.actT <= 0) this.decide();
        if (this.hungry && G.bowl.food > 0 && this.patT <= 0) this.decide();
        break;
      }
      case 'walk': case 'greet': case 'toBowl': case 'toPerch': case 'goSleep': {
        if (this.act === 'goSleep') { this.decide(); break; }
        if (this.patT > 0) { mode = 'purr'; break; }
        const r = this.follow(dt, spd);
        mode = 'walk'; speedAnim = spd;
        if (r === 'stuck') { this.act = 'idle'; this.actT = 0.5; this.releasePerch(); mode = 'stand'; speedAnim = 0; }
        else if (r === true) this.arrive();
        break;
      }
      case 'flee': {
        const r = this.follow(dt, spd * 3.2);
        mode = 'scared'; speedAnim = spd * 3.2;
        if (r === true || r === 'stuck' || this.scaredT <= 0) { this.scaredT = Math.max(this.scaredT, 0); if (this.scaredT <= 0 || r) { this.act = 'idle'; this.actT = 1.5; this.idlePose = 'sit'; } }
        break;
      }
      case 'jump': {
        const j = this.jump; j.t += dt; const k = clamp(j.t / j.d, 0, 1), e = k * k * (3 - 2 * k);
        this.x = j.fx + (j.tx - j.fx) * e; this.z = j.fz + (j.tz - j.fz) * e;
        this.y = j.fy + (j.ty - j.fy) * e + Math.sin(k * Math.PI) * 0.28;
        this.yaw += (Math.atan2(j.tx - j.fx, j.tz - j.fz) - this.yaw) * Math.min(1, dt * 8) * (Math.hypot(j.tx - j.fx, j.tz - j.fz) > 0.05 ? 1 : 0);
        mode = 'stretch';
        if (k >= 1) {
          this.y = j.ty; this.jump = null;
          if (this.afterJump === 'perched') { this.act = 'perched'; this.actT = this.sleeping ? 999 : rnd(15, 40); this.yaw = this.perch.yaw; }
          else { this.act = 'idle'; this.actT = 1; this.idlePose = 'sit'; }
        }
        break;
      }
      case 'perched': {
        const p = this.perch;
        if (!p) { this.act = 'idle'; break; }
        if (this.sleeping) mode = this.patT > 0 ? 'purrLie' : (this.perch.kind === 'sit' ? 'loaf' : 'sleep');
        else mode = this.patT > 0 ? 'purrLie' : (p.kind === 'sit' ? 'sit' : 'loaf');
        if (this.hungry && G.bowl.food > 0) { this.leavePerch(); }
        else if (!this.sleeping && this.actT <= 0 && this.patT <= 0) this.leavePerch();
        break;
      }
      case 'asleep': {
        mode = this.patT > 0 ? 'purrLie' : 'sleep';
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

    // being patted overrides some motion-less poses visually
    // separation from other cats / player
    for (const c of G.cats) {
      if (c === this || c.dead || this.jump || this.perch) continue;
      const dx = this.x - c.x, dz = this.z - c.z, d = Math.hypot(dx, dz);
      if (d < 0.3 && d > 0.001 && !c.perch && this.act !== 'fight') { this.x += (dx / d) * (0.3 - d) * 0.4; this.z += (dz / d) * (0.3 - d) * 0.4; }
    }
    if (!this.perch && !this.jump && !this.dead) {
      const dx = this.x - G.player.pos.x, dz = this.z - G.player.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.5 && d > 0.001 && this.patT <= 0 && this.act !== 'fight') { this.x += (dx / d) * (0.5 - d) * 0.35; this.z += (dz / d) * (0.5 - d) * 0.35; G.world.collide(this, 0.17, true); }
    }

    // purr / meow
    this.mode = mode;
    if (this.patT > 0 && Math.random() < dt * 0.4) G.spawnIcon(this, Math.random() < 0.7 ? '❤️' : '💕');
    if (this.mewT <= 0) {
      this.mewT = rnd(10, 30);
      if (!this.sleeping && !this.dead) {
        const near = Math.hypot(G.player.pos.x - this.x, G.player.pos.z - this.z);
        if (near < 8) meow(this.pitch(), clamp(0.5 - near / 18, 0.05, 0.4) * (this.hungry ? 1.5 : 1), this.age < 2 ? 0.7 : 1);
      }
    }

    // look at player
    let look = null;
    const dp = Math.hypot(G.player.pos.x - this.x, G.player.pos.z - this.z);
    if (!this.sleeping && !this.dead && dp < 4.5 && this.affection > 25) look = G.player.eye;
    this.model.update(dt, { mode, speed: speedAnim, look, pregnant: this.pregnant, purr: this.patT > 0 ? 1 : 0 });
    this.syncTransform();
    this.updateIcon();
  }

  arrive() {
    const G = this.G;
    switch (this.act) {
      case 'toBowl': {
        const b = G.world.bowl;
        this.yaw = Math.PI;
        if (this.hungry && G.bowl.food > 0) { this.act = 'eat'; this.eatT = 3; } else { this.act = 'idle'; this.actT = 2; }
        break;
      }
      case 'toPerch': {
        const p = this.perch;
        if (!p) { this.act = 'idle'; this.actT = 1; break; }
        this.jump = { t: 0, d: 0.55, fx: this.x, fy: this.y, fz: this.z, tx: p.x, ty: p.y, tz: p.z };
        this.act = 'jump'; this.afterJump = 'perched';
        break;
      }
      case 'greet': {
        this.act = 'idle'; this.idlePose = 'sit'; this.actT = rnd(4, 8);
        if (this.age > 1) meow(this.pitch(), 0.3);
        break;
      }
      default: this.act = 'idle'; this.idlePose = pick(['stand', 'sit', 'stand']); this.actT = rnd(2, 6);
    }
  }

  updateFight(dt) {
    const o = this.partner;
    if (!o || o.dead || !this.fighting) { this.fighting = false; this.act = 'idle'; this.actT = 1; return 'stand'; }
    const G = this.G;
    // meet at midpoint then circle/lunge
    const mx = (this.x + o.x) / 2, mz = (this.z + o.z) / 2, d = Math.hypot(o.x - this.x, o.z - this.z);
    this.fightAng += dt * 2.4 * (this.id < o.id ? 1 : 1);
    const lead = this.id < o.id;
    if (d > 0.7) {
      this.path = [{ x: o.x, z: o.z }]; this.follow(dt, 2.0); this.speed = 2.0;
    } else {
      const a = this.fightAng + (lead ? 0 : Math.PI), r = 0.16 + 0.07 * Math.sin(this.fightAng * 3);
      const cx = this.fx ?? (this.fx = mx), cz = this.fz ?? (this.fz = mz);
      this.x += (cx + Math.cos(a) * r - this.x) * Math.min(1, dt * 8);
      this.z += (cz + Math.sin(a) * r - this.z) * Math.min(1, dt * 8);
      this.yaw += (Math.atan2(o.x - this.x, o.z - this.z) - this.yaw) * Math.min(1, dt * 10);
      this.speed = 0;
      this.hissT -= dt;
      if (this.hissT <= 0 && lead) {
        this.hissT = rnd(0.8, 1.8);
        const dd = Math.hypot(G.player.pos.x - this.x, G.player.pos.z - this.z);
        if (Math.random() < 0.5) hiss(clamp(0.5 - dd / 16, 0.05, 0.5), 0.5); else meow(this.pitch() * 1.3, clamp(0.7 - dd / 14, 0.05, 0.6), 0.6);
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
    else if (this.sleeping) ch = '💤';
    else if (this.act === 'love') ch = '💞';
    else if (this.pregnant) ch = '💗';
    if (ch !== this.iconCh) {
      if (this.icon) { this.group.remove(this.icon); this.icon = null; }
      this.iconCh = ch;
      if (ch) { this.icon = makeIcon(ch, 0.2); this.group.add(this.icon); }
    }
    if (this.icon) {
      this.icon.position.set(0, 0.55 * this.size + 0.42 + Math.sin(performance.now() / 300 + this.id) * 0.02, 0);
      this.icon.visible = true;
    }
    this.label.visible = true;
  }

  dispose() {
    this.releasePerch();
    this.G.scene.remove(this.group);
  }
}
