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
const grassMat = new THREE.MeshStandardMaterial({ color: 0x5aa04a, roughness: 1 });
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
function graveTexture(r) {
  const W = 256, Hh = 320, c = document.createElement('canvas'); c.width = W; c.height = Hh; const g = c.getContext('2d');
  // rounded-top stone face
  g.fillStyle = '#b9bcc2'; g.beginPath(); g.moveTo(0, Hh); g.lineTo(0, 110); g.arc(128, 110, 128, Math.PI, 0); g.lineTo(W, Hh); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(70,72,80,0.5)'; g.lineWidth = 5; g.beginPath(); g.moveTo(14, Hh); g.lineTo(14, 112); g.arc(128, 112, 114, Math.PI, 0); g.lineTo(242, Hh); g.stroke();
  g.fillStyle = '#3c3f48'; g.textAlign = 'center';
  g.font = '28px serif'; g.fillText('🐾', 128, 54);
  g.font = 'italic 15px Georgia, serif'; g.fillText('In loving memory of', 128, 82);
  g.font = 'bold 36px Georgia, serif'; g.fillText(r.name, 128, 122, 220);
  g.font = '17px Georgia, serif';
  g.fillText(`${r.sex === 'male' ? '♂ Boy' : '♀ Girl'} · aged ${ageText(r.months)}`, 128, 152, 225);
  let y = 180;
  g.font = 'italic 16px Georgia, serif';
  for (const l of wrap(g, `Passed from ${r.cause}`, 210)) { g.fillText(l, 128, y); y += 20; }
  if (r.motherOf?.length) {
    g.font = '15px Georgia, serif'; y += 4;
    const names = r.motherOf.length > 6 ? r.motherOf.slice(0, 6).join(', ') + ` & ${r.motherOf.length - 6} more` : r.motherOf.join(', ');
    for (const l of wrap(g, `Mother of ${names}`, 215).slice(0, 4)) { g.fillText(l, 128, y); y += 19; }
  }
  g.font = '13px Georgia, serif'; g.fillStyle = '#555'; g.fillText(`Day ${r.day}`, 128, Hh - 14);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function makeGrave(r) {
  const g = new THREE.Group();
  const w = 0.5, h = 0.42, d = 0.1;
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, 0.2), stoneMat); base.position.y = 0.04; g.add(base);
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneMat); body.position.y = 0.08 + h / 2; g.add(body);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(w / 2, w / 2, d, 24, 1, false, -Math.PI / 2, Math.PI), stoneMat);
  top.rotation.set(-Math.PI / 2, 0, 0); top.position.y = 0.08 + h; g.add(top);   // arch points up
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.98, (h + w / 2) * 0.98), new THREE.MeshStandardMaterial({ map: graveTexture(r), transparent: true, roughness: 0.8 }));
  face.position.set(0, 0.08 + (h + w / 2) / 2, d / 2 + 0.002); g.add(face);
  const mound = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), moundMat); mound.scale.set(0.3, 0.07, 0.42); mound.position.set(0, 0, -0.5); g.add(mound);
  const grass = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), grassMat); grass.scale.set(0.26, 0.075, 0.36); grass.position.set(0, 0.004, -0.5); g.add(grass);
  for (let i = 0; i < 5; i++) {
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), flowerMats[(i + r.name.length) % flowerMats.length]);
    f.position.set(rnd(-0.18, 0.18), 0.075, -0.5 + rnd(-0.25, 0.25)); f.scale.y = 0.5; g.add(f);
  }
  return g;
}
export class Graves {
  constructor(scene, slots) { this.scene = scene; this.slots = slots; this.list = []; }
  slotFor(i) {
    if (i < this.slots.length) return this.slots[i];
    const k = i - this.slots.length;   // overflow: rows in the west half of the garden
    return { x: -8.0 + (k % 4) * 1.1, z: -8.0 - Math.floor(k / 4) * 1.25 };
  }
  add(r) {
    const s = this.slotFor(this.list.length), m = makeGrave(r);
    m.position.set(s.x, 0, s.z);
    this.scene.add(m);
    const g = { ...r, x: s.x, z: s.z, mesh: m };
    this.list.push(g);
    return g;
  }
  clear() { for (const g of this.list) this.scene.remove(g.mesh); this.list = []; }
  toJSON() { return this.list.map(({ mesh, x, z, ...r }) => r); }
  load(arr) { this.clear(); for (const r of arr ?? []) this.add(r); }
}
