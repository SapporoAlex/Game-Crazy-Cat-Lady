// Poop (litter tray + floor), the daily newspaper stack and the memorial garden graves.
import * as THREE from 'three';

const rnd = (a, b) => a + Math.random() * (b - a);

// ------------------------------------------------------------------ poop
const poopMat = new THREE.MeshStandardMaterial({ color: 0x5c3b1f, roughness: 0.5 });
const poopGeo = [0.032, 0.025, 0.017].map((r) => { const g = new THREE.SphereGeometry(r, 12, 8); g.scale(1.25, 0.72, 1); return g; });
export function makePoop(s = 1) {
  const g = new THREE.Group();
  poopGeo.forEach((geo, i) => { const m = new THREE.Mesh(geo, poopMat); m.position.set(i * 0.004, 0.016 + i * 0.019, -i * 0.003); m.rotation.y = i * 0.9; g.add(m); });
  g.scale.setScalar(s);
  return g;
}

export class Poops {
  constructor(scene, world) {
    this.scene = scene; this.world = world; this.tray = []; this.floor = []; this.max = 5;
  }
  get trayFull() { return this.tray.length >= this.max; }
  addTray() {
    if (this.trayFull) return false;
    const t = this.world.tray, m = makePoop(0.85);
    m.position.set(t.x + rnd(-0.13, 0.13), t.y, t.z + rnd(-0.2, 0.2)); m.rotation.y = rnd(0, 6);
    this.scene.add(m); this.tray.push(m);
    return true;
  }
  removeTray() { const m = this.tray.pop(); if (m) this.scene.remove(m); return !!m; }
  addFloor(x, z) {
    const m = makePoop(1); m.position.set(x, 0.0, z); m.rotation.y = rnd(0, 6);
    const stink = makeStink(); stink.position.y = 0.12; m.add(stink); m.userData.stink = stink;
    this.scene.add(m); const p = { x, z, mesh: m }; this.floor.push(p);
    return p;
  }
  removeFloor(p) { const i = this.floor.indexOf(p); if (i >= 0) { this.floor.splice(i, 1); this.scene.remove(p.mesh); } }
  insideCount() { return this.floor.filter((p) => this.world.inHouse(p.x, p.z)).length; }
  update(t) {
    for (const p of this.floor) { const s = p.mesh.userData.stink; s.position.y = 0.12 + Math.sin(t * 2 + p.x) * 0.02; s.material.opacity = 0.45 + Math.sin(t * 3 + p.z) * 0.2; }
  }
  clear() { while (this.tray.length) this.removeTray(); while (this.floor.length) this.removeFloor(this.floor[0]); }
  toJSON() { return { tray: this.tray.length, floor: this.floor.map((p) => [+p.x.toFixed(2), +p.z.toFixed(2)]) }; }
  load(d) { this.clear(); for (let i = 0; i < (d?.tray ?? 0); i++) this.addTray(); for (const [x, z] of d?.floor ?? []) this.addFloor(x, z); }
}
let stinkTex = null;
function makeStink() {
  if (!stinkTex) {
    const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d');
    g.strokeStyle = '#8fbf4f'; g.lineWidth = 4; g.lineCap = 'round';
    for (const x of [18, 32, 46]) { g.beginPath(); g.moveTo(x, 60); g.bezierCurveTo(x - 10, 45, x + 10, 30, x, 6); g.stroke(); }
    stinkTex = new THREE.CanvasTexture(c);
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: stinkTex, transparent: true, depthWrite: false }));
  s.scale.set(0.14, 0.14, 1); return s;
}

// ------------------------------------------------------------------ newspaper
export const CAT_FACTS = [
  'Cats Sleep Up To 16 Hours A Day, Experts Yawn',
  'Purring Found To Happen At 25 To 150 Hertz',
  'A Group Of Kittens Is Officially Called A "Kindle"',
  'Cats Have 32 Muscles In Each Ear',
  'Whiskers Are Roughly As Wide As The Cat, Study Finds',
  'Cats Cannot Taste Sweetness, Sugar Industry Unmoved',
  'Cat Nose Prints As Unique As Human Fingerprints',
  'Adult Cats Meow Mostly At Humans, Not Each Other',
  'A Cat Can Jump Up To Six Times Its Own Length',
  'Cats Spend Up To A Third Of Waking Hours Grooming',
  'Slow Blink Confirmed As Feline "I Love You"',
  'Cats Walk Like Camels And Giraffes, Scientists Say',
  'Most Cats Have Five Toes In Front, Four At The Back',
  'Kittens Begin Dreaming At About One Week Old',
  'A Cat\'s Heart Beats Nearly Twice As Fast As Yours',
  'Cats Can Rotate Their Ears 180 Degrees',
  'Black Cats Considered Lucky In Britain And Japan',
  'Orange Cats Overwhelmingly Male, Census Reveals',
  'Cats See Six Times Better Than Us In The Dark',
  'Collarbone-Free Cats Fit Through Head-Sized Gaps',
  'Cats Sweat Only Through Their Paw Pads',
  'Ancient Egyptians Shaved Eyebrows To Mourn Their Cats',
  'Kneading Linked To Happy Kitten Memories',
  'Cats Have A Third Eyelid Called The Haw',
  'Tail Held High Means A Friendly Hello, Experts Agree',
  'Cats Can Make Around 100 Different Sounds',
  'Calico Cats Are Almost Always Female',
  'A Cat\'s Rough Tongue Is Covered In Tiny Hooks',
  'Cats Land On Their Feet Thanks To The "Righting Reflex"',
  'Headbutts Are Cats Marking You As Family',
  'Cats Prefer Their Water Bowl Away From Their Food',
  'House Cats Share 95.6% Of Their DNA With Tigers',
  'Kittens Are Born With Blue Eyes',
  'Cats Chirp At Birds They Cannot Reach',
  'Local Cat Knocks Cup Off Table "Just To See"',
  'Cardboard Box Sales Soar Among Feline Population',
  'Cats Recognise Their Owner\'s Voice, Choose To Ignore It',
  'The Oldest Known Cat Lived To 38 Years',
  'A Cat\'s Whiskers Can Sense Tiny Air Currents',
  'Cats Bring Gifts Because They Think You Cannot Hunt',
];
export const headlineFor = (day) => CAT_FACTS[(day * 7 + 3) % CAT_FACTS.length];
export function gameDate(startISO, day) {
  const d = new Date(startISO); d.setDate(d.getDate() + day - 1); return d;
}
export const fmtDate = (d) => d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

let paperTex = null;
function paperTexture() {
  if (paperTex) return paperTex;
  const c = document.createElement('canvas'); c.width = 256; c.height = 192; const g = c.getContext('2d');
  g.fillStyle = '#efebe0'; g.fillRect(0, 0, 256, 192);
  g.fillStyle = '#222'; g.font = 'bold 26px Georgia, serif'; g.textAlign = 'center'; g.fillText('The Daily Purr', 128, 34);
  g.fillRect(14, 44, 228, 2);
  g.font = 'bold 15px Georgia, serif'; g.fillText('CATS IN THE NEWS', 128, 66);
  g.fillStyle = '#9a968c';
  for (let y = 80; y < 182; y += 8) { g.fillRect(14, y, 108, 4); g.fillRect(134, y, 108, 4); }
  paperTex = new THREE.CanvasTexture(c); paperTex.colorSpace = THREE.SRGBColorSpace;
  return paperTex;
}
const paperSide = new THREE.MeshStandardMaterial({ color: 0xe6e1d4, roughness: 0.9 });
const bandMat = new THREE.MeshStandardMaterial({ color: 0xd94a4a, roughness: 0.6 });
function makePaper() {
  const g = new THREE.Group();
  const top = new THREE.MeshStandardMaterial({ map: paperTexture(), roughness: 0.9 });
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.032, 0.24), [paperSide, paperSide, top, paperSide, paperSide, paperSide]);
  b.position.y = 0.016; g.add(b);
  const band = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.035, 0.245), bandMat); band.position.set(0.06, 0.016, 0); g.add(band);
  return g;
}

export class Papers {
  constructor(scene, spot) { this.scene = scene; this.spot = spot; this.stack = []; }
  deliver(day) {
    const m = makePaper(), i = this.stack.length;
    m.position.set(this.spot.x + rnd(-0.04, 0.04), this.spot.y + i * 0.033, this.spot.z + rnd(-0.04, 0.04));
    m.rotation.y = rnd(-0.5, 0.5);
    m.visible = i < 60;
    this.scene.add(m); this.stack.push({ day, mesh: m });
  }
  get top() { return this.stack[this.stack.length - 1] ?? null; }
  get topY() { return this.spot.y + Math.min(this.stack.length, 60) * 0.033; }
  take() { const p = this.stack.pop(); if (p) this.scene.remove(p.mesh); return p; }
  clear() { while (this.stack.length) this.take(); }
  toJSON() { return this.stack.map((p) => p.day); }
  load(days) { this.clear(); for (const d of days ?? []) this.deliver(d); }
}

// ------------------------------------------------------------------ graves
const stoneMat = new THREE.MeshStandardMaterial({ color: 0xa9acb2, roughness: 0.85 });
const moundMat = new THREE.MeshStandardMaterial({ color: 0x5f4630, roughness: 1 });
const flowerMats = [0xf27fc2, 0xffd23f, 0xfbfbfb, 0x9b7bff].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 }));
export function ageText(months) {
  const y = Math.floor(months / 12), m = months % 12;
  if (y === 0) return `${m} month${m === 1 ? '' : 's'}`;
  return `${y} year${y === 1 ? '' : 's'}${m ? ` ${m} mo` : ''}`;
}
function wrap(g, text, maxW) {
  const words = text.split(' '), lines = []; let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (g.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; }
  if (cur) lines.push(cur);
  return lines;
}
// small stone face: paw, name and age. The full inscription is in the gravestone panel (E).
function graveTexture(r, shape) {
  const W = 192, Hh = 192, c = document.createElement('canvas'); c.width = W; c.height = Hh; const g = c.getContext('2d');
  g.fillStyle = '#c3c6cc';
  if (shape === 'arch') { g.beginPath(); g.moveTo(0, Hh); g.lineTo(0, 96); g.arc(96, 96, 96, Math.PI, 0); g.lineTo(W, Hh); g.closePath(); g.fill(); }
  else { g.beginPath(); g.ellipse(96, 96, 96, 96, 0, 0, Math.PI * 2); g.fill(); }
  g.fillStyle = '#3c3f48'; g.textAlign = 'center';
  g.font = '30px serif'; g.fillText('🐾', 96, shape === 'arch' ? 58 : 62);
  g.font = 'bold 38px Georgia, serif'; g.fillText(r.name, 96, 108, 170);
  g.font = '20px Georgia, serif'; g.fillText(`${r.sex === 'male' ? '♂' : '♀'} ${ageText(r.months)}`, 96, 138, 170);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
const SMALL = 0.17;   // face height of a headstone in metres
function makeGrave(r) {
  const g = new THREE.Group();
  // alternate between a little arched headstone and a flat pebble lying in the grass
  const shape = (r.id ?? r.name.length) % 2 ? 'pebble' : 'arch';
  const faceMat = new THREE.MeshStandardMaterial({ map: graveTexture(r, shape), transparent: true, roughness: 0.8 });
  if (shape === 'arch') {
    const w = 0.22, h = SMALL - w / 2, d = 0.045;
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.025, 0.09), stoneMat); base.position.y = 0.012; g.add(base);
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneMat); body.position.y = 0.025 + h / 2; g.add(body);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(w / 2, w / 2, d, 20, 1, false, -Math.PI / 2, Math.PI), stoneMat);
    top.rotation.set(-Math.PI / 2, 0, 0); top.position.y = 0.025 + h; g.add(top);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.96, (h + w / 2) * 0.96), faceMat);
    face.position.set(0, 0.025 + (h + w / 2) / 2, d / 2 + 0.002); g.add(face);
    g.rotation.z = rnd(-0.05, 0.05);
  } else {
    const st = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), stoneMat); st.scale.set(0.14, 0.05, 0.12); st.position.y = 0.02; g.add(st);
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.105, 24), faceMat);
    face.rotation.x = -Math.PI / 2 + 0.35; face.position.set(0, 0.068, 0.0); g.add(face);   // tipped towards you
  }
  // a little patch of soil behind the stone, with a few flowers on it
  const mound = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), moundMat); mound.scale.set(0.11, 0.022, 0.15); mound.position.set(0, 0, -0.2); g.add(mound);
  for (let i = 0; i < 3; i++) {
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6), flowerMats[(i + r.name.length) % flowerMats.length]);
    f.position.set(rnd(-0.06, 0.06), 0.022, -0.2 + rnd(-0.08, 0.08)); f.scale.y = 0.6; g.add(f);
  }
  return g;
}
// a red rose left when you pay your respects
const roseMat = new THREE.MeshStandardMaterial({ color: 0xd3122f, roughness: 0.55, emissive: 0x5a0010, emissiveIntensity: 0.35 });
const stemMat = new THREE.MeshStandardMaterial({ color: 0x2f7d3a, roughness: 0.8 });
function makeRose() {
  const g = new THREE.Group();
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.006, 0.2, 6), stemMat); stem.position.y = 0.1; g.add(stem);
  for (const [y, a] of [[0.07, 0.4], [0.12, 3.4]]) {
    const l = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), stemMat); l.scale.set(0.032, 0.006, 0.014);
    l.position.set(Math.cos(a) * 0.028, y, Math.sin(a) * 0.028); l.rotation.set(0, -a, 0.5); g.add(l);
  }
  const bud = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 10), roseMat); bud.position.y = 0.215; g.add(bud);
  for (let i = 0; i < 8; i++) {   // two rings of petals
    const a = i * 0.785 * 2 + (i > 3 ? 0.785 : 0), r = i > 3 ? 0.026 : 0.017;
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), roseMat); p.scale.set(1, 1.1, 0.4);
    p.position.set(Math.cos(a) * r, i > 3 ? 0.207 : 0.221, Math.sin(a) * r); p.rotation.y = Math.PI / 2 - a; g.add(p);
  }
  g.position.set(0.06, 0, 0.12); g.rotation.set(0.12, 0.3, -0.16);
  return g;
}
export class Graves {
  constructor(scene, slots) { this.scene = scene; this.slots = slots; this.list = []; }
  slotFor(i) {
    if (i < this.slots.length) return this.slots[i];
    const k = i - this.slots.length;   // overflow: rows in the west half of the garden
    return { x: -8.3 + (k % 6) * 0.6, z: -8.0 - Math.floor(k / 6) * 0.7 };
  }
  add(r) {
    const s = this.slotFor(this.list.length), m = makeGrave(r);
    m.position.set(s.x, 0, s.z);
    this.scene.add(m);
    const g = { ...r, x: s.x, z: s.z, mesh: m };
    this.list.push(g);
    if (g.flower) this.setFlower(g, g.flower);
    return g;
  }
  /** leave a rose on a grave on this day (0 takes it away) */
  setFlower(g, day) {
    if (day) { g.flower = day; if (!g.rose) { g.rose = makeRose(); g.mesh.add(g.rose); } }
    else { delete g.flower; if (g.rose) { g.mesh.remove(g.rose); delete g.rose; } }
  }
  /** the first cat you lost */
  get first() { return this.list.filter((g) => !g.lady).reduce((a, g) => (!a || g.day < a.day ? g : a), null); }
  clear() { for (const g of this.list) this.scene.remove(g.mesh); this.list = []; }
  toJSON() { return this.list.map(({ mesh, rose, x, z, ...r }) => r); }
  load(arr) { this.clear(); for (const r of arr ?? []) this.add(r); }
}
