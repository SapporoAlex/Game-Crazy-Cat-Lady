import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { loadCatTemplate } from './catModel.js';
import { loadWorld } from './world.js';
import { Cat, HOUR, DAY, stageOf, ageMonths, makeIcon } from './cat.js';
import { COATS } from './fur.js';
import { initAudio, setSound, meow, hiss, purr, spray, pop, chime } from './audio.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);

// ------------------------------------------------------------------ renderer / scene
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9ec8e8);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.45;
const hemi = new THREE.HemisphereLight(0xfff3e0, 0x9a8870, 1.1);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0d8, 1.0); sun.position.set(-8, 14, 6); scene.add(sun);

const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 300);
scene.add(camera);
const mapCam = new THREE.OrthographicCamera(-8, 8, 7, -7, 0.1, 100);
mapCam.position.set(0, 40, 0); mapCam.up.set(0, 0, -1); mapCam.lookAt(0, 0, 0);

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  const a = innerWidth / innerHeight, h = 7.4;
  const w = Math.max(h * a, 8.5 * 1.0);
  mapCam.left = -Math.max(w, 7.8 * a / a) ; mapCam.right = Math.max(w, 7.8); mapCam.top = h; mapCam.bottom = -h;
  if (a < 14 / 12) { mapCam.left = -7.6; mapCam.right = 7.6; mapCam.top = 7.6 / a; mapCam.bottom = -7.6 / a; }
  else { mapCam.top = 6.6; mapCam.bottom = -6.6; mapCam.left = -6.6 * a; mapCam.right = 6.6 * a; }
  mapCam.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

// ------------------------------------------------------------------ game state
const G = {
  scene, cats: [], world: null, stats: { adopted: 0, born: 0, died: 0, high: 0, oldest: 0 },
  bowl: { food: 3, max: 5 }, bag: 6, hour: 8, day: 1, t: 8 * HOUR, isNight: false,
  player: { pos: new THREE.Vector3(), yaw: 0, pitch: 0, eye: new THREE.Vector3(), bob: 0 },
  playing: false, paused: false, map: false, tool: 0, water: 100, matchSel: null,
  toast, chime, spawnIcon, dust, randomPoint, takeFood, startFight, endFight, finishLove, addCat,
};

function toast(msg, kind = '') {
  const d = document.createElement('div'); d.className = 'toast ' + kind; d.textContent = msg;
  $('toasts').appendChild(d);
  if ($('toasts').children.length > 5) $('toasts').firstChild.remove();
  setTimeout(() => (d.style.opacity = 0), 4200); setTimeout(() => d.remove(), 4800);
}

// floating emoji
const floaters = [];
function spawnIcon(cat, ch, size = 0.2) {
  const s = makeIcon(ch, size);
  s.position.set(cat.x + rnd(-0.1, 0.1), cat.y + 0.5 * cat.size + 0.2, cat.z + rnd(-0.1, 0.1));
  scene.add(s); floaters.push({ s, vy: 0.5 + Math.random() * 0.3, life: 1.4, t: 0 });
}
function dust(x, z) {
  for (let i = 0; i < 3; i++) {
    const s = makeIcon(Math.random() < 0.3 ? '💥' : '💨', 0.34);
    s.position.set(x + rnd(-0.18, 0.18), 0.2 + rnd(0, 0.2), z + rnd(-0.18, 0.18));
    scene.add(s); floaters.push({ s, vy: 0.2, life: 0.7, t: 0, grow: 1.5 });
  }
}
function updateFloaters(dt) {
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i]; f.t += dt; f.s.position.y += f.vy * dt;
    f.s.material.opacity = clamp(1 - (f.t / f.life) ** 2, 0, 1);
    if (f.grow) f.s.scale.multiplyScalar(1 + f.grow * dt);
    if (f.t > f.life) { scene.remove(f.s); f.s.material.dispose(); floaters.splice(i, 1); }
  }
}

function randomPoint(room) {
  const w = G.world;
  for (let k = 0; k < 20; k++) {
    const names = ['bed', 'kit', 'liv', 'liv'];
    const r = w.rooms[room || names[Math.floor(Math.random() * 4)]];
    const p = { x: rnd(r.x0 + 0.5, r.x1 - 0.5), z: rnd(r.z0 + 0.5, r.z1 - 0.5) };
    const t = { x: p.x, z: p.z };
    if (!w.collide(t, 0.2, true)) return p;
  }
  return { x: 0.5, z: 1.5 };
}
function takeFood() { G.bowl.food = Math.max(0, G.bowl.food - 1); G.world.setBowl(G.bowl.food); }

function addCat(o = {}) {
  const spawn = G.world.carrier;
  const c = new Cat(G, { x: o.x ?? spawn.x + rnd(-0.2, 0.2), z: o.z ?? spawn.z + rnd(-0.3, 0.3), ...o });
  G.cats.push(c);
  if (o.age == null) c.age = rnd(0.3, 3.5);
  if (!o.silent) { G.stats.adopted++; }
  return c;
}

// ------------------------------------------------------------------ fights / love
function startFight(a) {
  const cands = G.cats.filter((c) => c !== a && !c.dead && !c.fighting && !c.sick && !c.sleeping && c.age > 1.5 && !c.love);
  if (!cands.length) { a.stress = 6; return; }
  cands.sort((p, q) => Math.hypot(p.x - a.x, p.z - a.z) - Math.hypot(q.x - a.x, q.z - a.z));
  const b = cands[0];
  for (const [x, y] of [[a, b], [b, a]]) {
    x.fighting = true; x.partner = y; x.act = 'fight'; x.fx = x.fz = undefined; x.wake(true); x.leavePerch();
    if (x.act !== 'jump') x.act = 'fight';
    x.stress = Math.max(x.stress, 8);
  }
  toast(`Fight! 💢 ${a.name} vs ${b.name} — grab the spray bottle (4)!`, 'bad');
  hiss(0.5, 0.8);
}
function endFight(c, sprayed) {
  const o = c.partner;
  for (const x of [c, o]) {
    if (!x) continue;
    x.fighting = false; x.partner = null; x.fx = x.fz = undefined;
    if (x.health < 60) x.injured = true;
    if (sprayed) { x.stress = 0; x.scare(4, (c.x + (o ? o.x : c.x)) / 2 + rnd(-0.3, 0.3), (c.z + (o ? o.z : c.z)) / 2 + rnd(-0.3, 0.3)); }
    else { x.act = 'idle'; x.actT = 2; x.idlePose = 'sit'; }
  }
}
function canBreed(a, b) {
  if (!a || !b || a === b) return 'Pick two different cats';
  if (a.sex === b.sex) return 'You need one boy and one girl';
  const f = a.sex === 'female' ? a : b, m = f === a ? b : a;
  for (const c of [f, m]) { if (c.dead) return 'Not possible'; if (!c.adult) return `${c.name} is too young`; if (c.sick) return `${c.name} is sick`; if (c.age > 16) return `${c.name} is too old`; }
  if (f.pregnant) return `${f.name} is already expecting`;
  if (f.cooldown > 0) return `${f.name} needs a rest after the last litter`;
  return null;
}
function breed(a, b) {
  const err = canBreed(a, b);
  if (err) { toast(err, 'warn'); return false; }
  for (const [x, y] of [[a, b], [b, a]]) { x.wake(true); x.leavePerch(); x.love = y; x.loveT = 0; x.act = 'love'; x.path = []; }
  toast(`${a.name} and ${b.name} are getting to know each other 💞`, 'good');
  return true;
}
function finishLove(f, m) {
  for (const x of [f, m]) { x.love = null; x.loveT = 0; x.act = 'idle'; x.actT = 3; x.idlePose = 'loaf'; }
  if (Math.random() < 0.9) f.conceive(m); else toast(`${f.name} and ${m.name} aren't quite ready yet. Try again later.`, 'warn');
  chime();
}

// ------------------------------------------------------------------ tools
const TOOLS = [
  { key: '1', icon: '🖐️', name: 'Pat' },
  { key: '2', icon: '🥣', name: 'Kibble' },
  { key: '3', icon: '💊', name: 'Medicine' },
  { key: '4', icon: '🔫', name: 'Spray' },
  { key: '5', icon: '💞', name: 'Match' },
];
TOOLS.forEach((t, i) => {
  const d = document.createElement('div'); d.className = 'slot'; d.innerHTML = `<i>${t.key}</i>${t.icon}<span>${t.name}</span>`;
  d.onclick = () => selectTool(i); $('toolbar').appendChild(d); t.el = d;
});
function selectTool(i) {
  G.tool = (i + TOOLS.length) % TOOLS.length;
  TOOLS.forEach((t, k) => t.el.classList.toggle('sel', k === G.tool));
  G.matchSel = null; showHeld();
}

// held items (children of camera)
const held = new THREE.Group(); camera.add(held); held.position.set(0.3, -0.27, -0.55);
const mk = (geo, color, rough = 0.6) => new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: rough }));
const heldItems = [];
{
  // hand (glove)
  const h = new THREE.Group();
  const palm = mk(new THREE.BoxGeometry(0.1, 0.03, 0.11), 0xffffff); palm.geometry.translate(0, 0, 0);
  h.add(palm);
  for (let i = 0; i < 4; i++) { const f = mk(new THREE.CapsuleGeometry(0.0115, 0.07, 4, 8), 0xffffff); f.rotation.x = Math.PI / 2; f.position.set(-0.039 + i * 0.026, 0, -0.1); h.add(f); }
  const th = mk(new THREE.CapsuleGeometry(0.013, 0.05, 4, 8), 0xffffff); th.rotation.set(Math.PI / 2, 0, -0.8); th.position.set(0.07, 0, -0.03); h.add(th);
  const cuff = mk(new THREE.CylinderGeometry(0.05, 0.055, 0.08, 16), 0xff7aa8); cuff.rotation.x = Math.PI / 2; cuff.position.z = 0.1; h.add(cuff);
  h.rotation.set(-0.5, 0.2, 0); h.scale.setScalar(0.5); heldItems.push(h);
  // scoop of kibble
  const s = new THREE.Group();
  const bowl = mk(new THREE.SphereGeometry(0.07, 16, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), 0x6bb7ff); bowl.rotation.x = Math.PI; s.add(bowl);
  const handle = mk(new THREE.CylinderGeometry(0.014, 0.014, 0.2, 8), 0x6bb7ff); handle.rotation.x = Math.PI / 2; handle.position.z = 0.12; s.add(handle);
  for (let i = 0; i < 14; i++) { const k = mk(new THREE.IcosahedronGeometry(0.014, 0), 0x8a5a2b); k.position.set(rnd(-0.04, 0.04), rnd(0, 0.025), rnd(-0.04, 0.04)); s.add(k); }
  s.rotation.set(0.25, 0.3, 0); s.scale.setScalar(0.8); heldItems.push(s);
  // medicine bottle
  const m = new THREE.Group();
  const b = mk(new THREE.CylinderGeometry(0.04, 0.04, 0.12, 16), 0xffa53a, 0.3); m.add(b);
  const cap = mk(new THREE.CylinderGeometry(0.043, 0.043, 0.03, 16), 0xffffff); cap.position.y = 0.075; m.add(cap);
  const lab = mk(new THREE.CylinderGeometry(0.0415, 0.0415, 0.06, 16), 0xffffff); m.add(lab);
  const cross = mk(new THREE.BoxGeometry(0.03, 0.01, 0.0), 0xe5576b); cross.position.set(0, 0, 0.042); m.add(cross);
  m.rotation.set(0.3, -0.5, 0.2); m.scale.setScalar(0.8); heldItems.push(m);
  // spray bottle
  const sp = new THREE.Group();
  const body = mk(new THREE.CylinderGeometry(0.04, 0.045, 0.16, 16), 0x7fd6ff, 0.2); body.material.transparent = true; body.material.opacity = 0.8; sp.add(body);
  const head = mk(new THREE.BoxGeometry(0.05, 0.05, 0.12), 0xffffff); head.position.set(0, 0.11, -0.03); sp.add(head);
  const nozzle = mk(new THREE.CylinderGeometry(0.012, 0.016, 0.04, 8), 0xff7aa8); nozzle.rotation.x = Math.PI / 2; nozzle.position.set(0, 0.115, -0.1); sp.add(nozzle);
  const trig = mk(new THREE.BoxGeometry(0.014, 0.05, 0.02), 0xff7aa8); trig.position.set(0, 0.07, 0.02); sp.add(trig); sp.userData.trig = trig;
  sp.userData.nozzle = nozzle; sp.rotation.set(0.1, 0.25, 0); sp.scale.setScalar(0.7); heldItems.push(sp);
  // match-maker heart wand
  const w = new THREE.Group();
  const stick = mk(new THREE.CylinderGeometry(0.01, 0.01, 0.22, 8), 0xf6d35c, 0.3); w.add(stick);
  const sh = new THREE.Shape(); sh.moveTo(0, -0.04); sh.bezierCurveTo(-0.07, 0.02, -0.04, 0.08, 0, 0.04); sh.bezierCurveTo(0.04, 0.08, 0.07, 0.02, 0, -0.04);
  const heart = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.02, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.005, bevelSegments: 2 }), new THREE.MeshStandardMaterial({ color: 0xff4f8b, emissive: 0xff2f6b, emissiveIntensity: 0.4, roughness: 0.3 }));
  heart.position.set(0, 0.16, -0.01); w.add(heart); w.userData.heart = heart; w.rotation.set(0.5, 0, 0.1); heldItems.push(w);
}
heldItems.forEach((h) => { h.visible = false; held.add(h); });
function showHeld() { heldItems.forEach((h, i) => (h.visible = i === G.tool)); }

// water spray particles
const SP_N = 120;
const spGeo = new THREE.BufferGeometry();
const spPos = new Float32Array(SP_N * 3), spVel = new Float32Array(SP_N * 3), spLife = new Float32Array(SP_N);
spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
const spPts = new THREE.Points(spGeo, new THREE.PointsMaterial({ color: 0xbfe9ff, size: 0.06, transparent: true, opacity: 0.85, depthWrite: false }));
spPts.frustumCulled = false; scene.add(spPts);
spPos.fill(-999);
let spIdx = 0;
function emitSpray(dt) {
  const n = Math.ceil(dt * 90);
  const dir = new THREE.Vector3(); camera.getWorldDirection(dir);
  const right = new THREE.Vector3().crossVectors(dir, camera.up).normalize();
  const o = new THREE.Vector3(0.18, -0.12, -0.55).applyMatrix4(camera.matrixWorld);
  for (let i = 0; i < n; i++) {
    const k = spIdx++ % SP_N;
    spPos[k * 3] = o.x; spPos[k * 3 + 1] = o.y; spPos[k * 3 + 2] = o.z;
    const sp = 7 + Math.random() * 1.5;
    spVel[k * 3] = (dir.x + rnd(-0.05, 0.05)) * sp; spVel[k * 3 + 1] = (dir.y + rnd(-0.03, 0.06) + 0.05) * sp; spVel[k * 3 + 2] = (dir.z + rnd(-0.05, 0.05)) * sp;
    spLife[k] = 0.55;
  }
}
function updateSpray(dt) {
  for (let k = 0; k < SP_N; k++) {
    if (spLife[k] <= 0) { spPos[k * 3 + 1] = -999; continue; }
    spLife[k] -= dt; spVel[k * 3 + 1] -= 9 * dt;
    spPos[k * 3] += spVel[k * 3] * dt; spPos[k * 3 + 1] += spVel[k * 3 + 1] * dt; spPos[k * 3 + 2] += spVel[k * 3 + 2] * dt;
    if (spPos[k * 3 + 1] < 0.01) spLife[k] = 0;
  }
  spGeo.attributes.position.needsUpdate = true;
}

// ------------------------------------------------------------------ input
const keys = {};
let lockFail = false;
function reqLock() {
  if (lockFail) { locked = true; return; }
  try { const r = canvas.requestPointerLock?.(); if (r && r.catch) r.catch(() => { lockFail = true; locked = true; }); } catch { lockFail = true; locked = true; }
}
let mouseDown = false, locked = false;
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') { if (e.key === 'Enter') saveName(); if (e.key === 'Escape') closeCard(); return; }
  keys[e.code] = true;
  if (!G.playing) return;
  if (e.code >= 'Digit1' && e.code <= 'Digit5') selectTool(+e.code.slice(5) - 1);
  if (e.code === 'KeyE') interact();
  if (e.code === 'KeyM') toggleMap();
  if (e.code === 'Escape' && cardCat) closeCard();
});
addEventListener('keyup', (e) => (keys[e.code] = false));
addEventListener('wheel', (e) => { if (G.playing && locked) selectTool(G.tool + (e.deltaY > 0 ? 1 : -1)); }, { passive: true });
document.addEventListener('mousemove', (e) => {
  if (!locked || !G.playing) return;
  if (lockFail && !(e.buttons & 2) && !(e.buttons & 4)) return;
  G.player.yaw -= e.movementX * 0.0022; G.player.pitch = clamp(G.player.pitch - e.movementY * 0.0022, -1.35, 1.35);
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('mousedown', (e) => {
  if (e.button === 2) return;
  if (!G.playing || G.paused) return;
  initAudio();
  if (G.map) { mapClick(e); return; }
  if (cardCat) return;
  if (!locked) { reqLock(); return; }
  mouseDown = true; primary(true);
});
addEventListener('mouseup', () => { mouseDown = false; });
document.addEventListener('pointerlockchange', () => {
  if (lockFail) return;
  locked = document.pointerLockElement === canvas;
  if (!locked && G.playing && !cardCat && !G.map && !G.paused && !G.quitting) pauseGame();
});
function pauseGame() { G.paused = true; mouseDown = false; $('pause').classList.remove('hidden'); purr(false); spray(false); }
function resumeGame() { G.paused = false; $('pause').classList.add('hidden'); reqLock(); }

// ------------------------------------------------------------------ targeting
const ray = { o: new THREE.Vector3(), d: new THREE.Vector3() };
function aimRay() {
  const cam = G.map ? mapCam : camera;
  camera.getWorldPosition(ray.o); camera.getWorldDirection(ray.d);
}
function catAlongRay(maxD = 3.4, widen = 0) {
  aimRay();
  let best = null, bt = 1e9;
  for (const c of G.cats) {
    const cy = c.y + 0.2 * c.size, r = 0.17 + 0.17 * c.size + widen;
    const vx = c.x - ray.o.x, vy = cy - ray.o.y, vz = c.z - ray.o.z;
    const t = vx * ray.d.x + vy * ray.d.y + vz * ray.d.z;
    if (t < 0.15 || t > maxD) continue;
    const px = ray.o.x + ray.d.x * t - c.x, py = ray.o.y + ray.d.y * t - cy, pz = ray.o.z + ray.d.z * t - c.z;
    if (Math.hypot(px, py, pz) < r && t < bt) { bt = t; best = c; }
  }
  return best;
}
function nearPoint(p, r, maxD = 3.2) {
  aimRay();
  const vx = p.x - ray.o.x, vy = (p.y ?? 0.2) - ray.o.y, vz = p.z - ray.o.z;
  const t = vx * ray.d.x + vy * ray.d.y + vz * ray.d.z;
  if (t < 0.15 || t > maxD) return false;
  return Math.hypot(ray.o.x + ray.d.x * t - p.x, ray.o.y + ray.d.y * t - (p.y ?? 0.2), ray.o.z + ray.d.z * t - p.z) < r;
}

// ------------------------------------------------------------------ actions
let petting = null, actCool = 0;
function primary(down) {
  const c = catAlongRay();
  const tool = G.tool;
  if (tool === 0) return;                     // pat handled in update (hold)
  if (tool === 1) {
    if (nearPoint(G.world.bowl, 0.45)) {
      if (G.bowl.food >= G.bowl.max) toast('The bowl is full 🥣');
      else if (G.bag <= 0) toast('No kibble left in the bag! It restocks each day.', 'warn');
      else { G.bag--; G.bowl.food++; G.world.setBowl(G.bowl.food); pop(500); toast('Bowl topped up 🥣', 'good'); }
    } else if (c) {
      if (c.dead) return;
      if (c.hunger < 8) { toast(`${c.name} isn't hungry`); }
      else if (G.bag <= 0) toast('No kibble left in the bag!', 'warn');
      else { G.bag--; c.hunger = 0; c.hungry = false; c.stress = Math.max(0, c.stress - 3); c.health = Math.min(100, c.health + 8); c.affection = Math.min(100, c.affection + 5); spawnIcon(c, '😋'); pop(600); meow(c.pitch(), 0.3); }
    }
    heldAnim = 1; return;
  }
  if (tool === 2) {
    heldAnim = 1;
    if (!c || c.dead) return;
    if (!c.sick) { toast(`${c.name} isn't sick`); return; }
    c.sick = false; c.health = Math.min(100, c.health + 12); c.stress = Math.max(0, c.stress - 3); c.affection += 3;
    spawnIcon(c, '💖'); spawnIcon(c, '✨'); chime(); toast(`${c.name} feels much better! 💊`, 'good');
    if (c.act === 'sickLie') { c.act = 'idle'; c.actT = 2; c.idlePose = 'sit'; }
    return;
  }
  if (tool === 4) {
    if (!c) { G.matchSel = null; return; }
    if (!G.matchSel) { G.matchSel = c; spawnIcon(c, '💘'); toast(`Picked ${c.name}. Now pick a partner.`); pop(800); }
    else { const a = G.matchSel; G.matchSel = null; breed(a, c); }
  }
}
let heldAnim = 0;

function interact() {
  if (G.map) return;
  const c = catAlongRay(3.6);
  if (c) { openCard(c); return; }
  if (nearPoint(G.world.carrier, 0.6, 3.5)) {
    const alive = G.cats.filter((x) => !x.dead).length;
    if (alive >= 14) { toast('Your home is full! (max 14 cats)', 'warn'); return; }
    const n = addCat({});
    n.group.visible = true; meow(1.5, 0.5, 0.8); chime();
    toast(`You adopted ${n.name}! 🐱`, 'good'); return;
  }
  if (nearPoint(G.world.bowl, 0.5, 3.5)) { const t = G.tool; G.tool = 1; primary(true); G.tool = t; }
}

// ------------------------------------------------------------------ cat card
let cardCat = null;
function openCard(c) {
  cardCat = c; $('card').classList.remove('hidden'); if (locked) document.exitPointerLock();
  $('card-name').value = c.name; updateCard(true);
  $('crosshair').classList.add('hidden');
}
function closeCard() {
  if (!cardCat) return;
  cardCat = null; $('card').classList.add('hidden');
  if (G.playing && !G.map) { $('crosshair').classList.remove('hidden'); reqLock(); }
}
function saveName() { if (cardCat) { cardCat.setName($('card-name').value); toast(`Name saved: ${cardCat.name} ✏️`, 'good'); pop(800); } }
$('card-save').onclick = saveName; $('card-close').onclick = closeCard;
$('card-bury').onclick = () => {
  if (!cardCat) return; const c = cardCat; closeCard();
  c.dispose(); G.cats.splice(G.cats.indexOf(c), 1); toast(`${c.name} was laid to rest 🕊️`);
};
function bar(label, v, max, color) { return `<div class="bar"><label>${label}</label><div><b style="width:${clamp(v / max, 0, 1) * 100}%;background:${color}"></b></div></div>`; }
function updateCard(first) {
  const c = cardCat; if (!c) return;
  $('card-emoji').textContent = c.dead ? '🪦' : c.sex === 'male' ? '😺' : '😸';
  const coat = COATS[c.coat].label;
  $('card-sub').textContent = `${c.sex === 'male' ? '♂ Boy' : '♀ Girl'} · ${coat} · ${c.stage} (${ageMonths(c.age)} months)`;
  $('card-bars').innerHTML = bar('Health', c.health, 100, '#5cc16e') + bar('Fullness', 36 - c.hunger, 36, '#f0a73a') + bar('Energy', c.energy, 10, '#5aa7ff') + bar('Calm', 12 - c.stress, 12, '#9a7be0') + bar('Love', c.affection, 100, '#ff7aa8');
  const st = [];
  if (c.dead) st.push(`Passed away: ${c.causeOfDeath}`);
  else {
    if (c.sick) st.push('🤒 Sick — needs medicine');
    if (c.hungry) st.push('🍖 Hungry');
    if (c.fighting) st.push('💢 Fighting!');
    if (c.sleeping) st.push('💤 Sleeping');
    if (c.pregnant) st.push(`💗 Expecting (${Math.round(c.pregT / 2 * 100)}%)`);
    if (c.age > 12 && !st.length) st.push('🧓 Enjoying their golden years');
    if (!st.length) st.push('😊 Doing fine');
  }
  $('card-status').textContent = st.join(' · ');
  $('card-bury').classList.toggle('hidden', !c.dead);
}
setInterval(() => cardCat && updateCard(), 300);

// ------------------------------------------------------------------ map
function toggleMap() {
  G.map = !G.map;
  G.world.ceiling.visible = !G.map; G.world.hideInMap.forEach((o) => (o.visible = !G.map));
  $('crosshair').classList.toggle('hidden', G.map); $('prompt').classList.add('hidden');
  if (G.map) { if (locked) document.exitPointerLock(); toast('Map: click a cat to see their card. Press M to return.'); playerMarker.visible = true; }
  else { reqLock(); playerMarker.visible = false; }
}
function mapClick(e) {
  const v = new THREE.Vector3((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1, 0).unproject(mapCam);
  let best = null, bd = 0.9;
  for (const c of G.cats) { const d = Math.hypot(c.x - v.x, c.z - v.z); if (d < bd) { bd = d; best = c; } }
  if (best) openCard(best);
}
const playerMarker = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.7, 4), new THREE.MeshBasicMaterial({ color: 0xff3d7f }));
playerMarker.visible = false; playerMarker.position.y = 3; scene.add(playerMarker);

// ------------------------------------------------------------------ main update
function updateTime(dt) {
  G.t += dt;
  const hourAbs = Math.floor(G.t / HOUR);
  if (hourAbs !== G.hourAbs) {
    const prev = G.hourAbs ?? hourAbs - 1; G.hourAbs = hourAbs;
    for (let h = prev + 1; h <= hourAbs; h++) {
      G.hour = h % 24;
      if (G.hour === 0) { G.day++; dailyTick(); }
      G.isNight = G.hour < 6 || G.hour >= 21;
      for (const c of G.cats) c.hourly();
    }
  }
  G.hour = hourAbs % 24;
  const hr = (G.t / HOUR) % 24;
  // daylight
  const f = clamp(Math.sin(((hr - 6) / 24) * Math.PI * 2) * 1.6 + 0.35, 0.12, 1);
  hemi.intensity = 0.35 + 0.85 * f; sun.intensity = 1.2 * f;
  scene.background.setRGB(0.1 + 0.52 * f, 0.15 + 0.6 * f, 0.3 + 0.55 * f);
  G.world.lights.forEach((l) => (l.intensity = l.userData.base * (1.15 - 0.45 * f)));
  scene.environmentIntensity = 0.12 + 0.35 * f;
}
function dailyTick() {
  G.bag = Math.min(20, G.bag + 3);
  if (G.bowl.food < G.bowl.max) { G.bowl.food++; G.world.setBowl(G.bowl.food); }
  G.cats.forEach((c) => c.daily());
  toast(`☀️ Day ${G.day} — the kibble bag was restocked`, 'good');
}

function movePlayer(dt) {
  const P = G.player;
  const fw = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  const st = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  const sp = (keys.ShiftLeft || keys.ShiftRight ? 4.4 : 2.7);
  const moving = (fw || st) && !cardCat && !G.map;
  if (moving) {
    const l = Math.hypot(fw, st);
    const sx = Math.sin(P.yaw), cz = Math.cos(P.yaw);
    // forward = (-sin yaw, -cos yaw)
    P.pos.x += (-sx * fw + cz * st) / l * sp * dt;
    P.pos.z += (-cz * fw - sx * st) / l * sp * dt;
    G.world.collide(P.pos, 0.3, false);
    P.bob += dt * sp * 2.4;
  }
  P.eye.set(P.pos.x, 1.55 + (moving ? Math.sin(P.bob) * 0.025 : 0), P.pos.z);
  camera.position.copy(P.eye);
  camera.rotation.set(P.pitch, P.yaw, 0, 'YXZ');
  playerMarker.position.set(P.pos.x, 3, P.pos.z); playerMarker.rotation.y = P.yaw + Math.PI / 4;
}

function updateHeld(dt, time) {
  const h = heldItems[G.tool];
  heldAnim = Math.max(0, heldAnim - dt * 4);
  const bob = Math.sin(G.player.bob) * 0.006;
  held.position.set(0.3, -0.27 + bob + (G.map ? -1 : 0), -0.55 + (G.tool === 0 && petting ? -0.12 + Math.sin(time * 9) * 0.05 : 0));
  held.rotation.x = heldAnim * 0.4;
  if (G.tool === 3) {
    const t = heldItems[3].userData.trig; t.rotation.x = (mouseDown && G.water > 0 ? 0.5 : 0);
  }
  if (G.tool === 4) heldItems[4].userData.heart.rotation.y = time * 2;
}

function updateTargeting() {
  const prompt = $('prompt'), ch = $('crosshair');
  if (G.map || cardCat || G.paused) { prompt.classList.add('hidden'); return; }
  const c = catAlongRay(3.6);
  let msg = '', on = false;
  if (c) {
    on = true;
    const tag = `${c.name}${c.dead ? ' 🪦' : ''}`;
    if (c.dead) msg = `<b>${tag}</b> · [E] open card to lay to rest`;
    else if (G.tool === 0) msg = `Hold click to pat <b>${tag}</b> · [E] details & rename`;
    else if (G.tool === 1) msg = c.hunger >= 8 ? `Click to hand-feed <b>${tag}</b>` : `${tag} isn't hungry`;
    else if (G.tool === 2) msg = c.sick ? `Click to give <b>${tag}</b> medicine` : `${tag} isn't sick · [E] details`;
    else if (G.tool === 3) msg = c.fighting ? `Spray <b>${tag}</b> to stop the fight!` : `Hold click to spray (cats don't like it)`;
    else msg = G.matchSel ? (G.matchSel === c ? `Pick a partner` : `Click to pair <b>${G.matchSel.name}</b> with <b>${tag}</b>`) : `Click to choose <b>${tag}</b> ${c.sex === 'male' ? '♂' : '♀'}`;
  } else if (nearPoint(G.world.bowl, 0.5, 3.5)) { on = true; msg = G.tool === 1 ? `Click to fill the bowl (${G.bowl.food}/${G.bowl.max}) · bag ${G.bag}` : `[E] fill the food bowl (${G.bowl.food}/${G.bowl.max})`; }
  else if (nearPoint(G.world.carrier, 0.6, 3.5)) { on = true; msg = '[E] Adopt a new cat 🐱'; }
  prompt.innerHTML = msg; prompt.classList.toggle('hidden', !msg);
  ch.classList.toggle('on', on);
}

let alertT = 0;
function updateAlerts(dt) {
  alertT -= dt; if (alertT > 0) return; alertT = 0.5;
  const list = [];
  for (const c of G.cats) {
    if (c.dead) { list.push([c, '🪦', 'passed away', 'warn']); continue; }
    if (c.fighting) list.push([c, '💢', 'fighting!', 'bad']);
    else if (c.sick) list.push([c, '🤒', 'is sick', 'bad']);
    else if (c.hungry) list.push([c, '🍖', 'is hungry', 'warn']);
    else if (c.health < 40) list.push([c, '🩹', 'is unwell', 'warn']);
    else if (c.age > 14 && c.age < 15) {}
  }
  const box = $('alerts'); box.innerHTML = '';
  list.slice(0, 7).forEach(([c, ic, txt, k]) => {
    const d = document.createElement('div'); d.className = 'alert ' + k; d.textContent = `${ic} ${c.name} ${txt}`;
    d.onclick = () => openCard(c); box.appendChild(d);
  });
}
function updateHud() {
  const hh = String(G.hour).padStart(2, '0'), mm = String(Math.floor(((G.t / HOUR) % 1) * 6) * 10).padStart(2, '0');
  $('clock').textContent = `${G.isNight ? '🌙' : '☀️'} Day ${G.day} · ${hh}:${mm}`;
  const alive = G.cats.filter((c) => !c.dead).length;
  G.stats.high = Math.max(G.stats.high, alive);
  G.cats.forEach((c) => { if (!c.dead) G.stats.oldest = Math.max(G.stats.oldest, c.age); });
  $('catcount').textContent = `🐱 ${alive}`;
  $('food').textContent = `🥣 Bowl ${G.bowl.food}/${G.bowl.max} · Bag ${G.bag}`;
  $('water').textContent = `💧 ${Math.round(G.water)}%`;
}

let lastT = performance.now(), time = 0, sprayHitT = 0;
function frame(now) {
  const dt = Math.min((now - lastT) / 1000, 0.05); lastT = now; time += dt;
  if (G.world) {
    if (G.playing && !G.paused) {
      updateTime(dt);
      movePlayer(dt);
      // tools holding
      petting = null;
      const wantPurr = [];
      if (locked && mouseDown && !cardCat && !G.map) {
        if (G.tool === 0) {
          const c = catAlongRay(3.0);
          if (c && !c.dead) { c.pat(dt); petting = c; }
        } else if (G.tool === 3 && G.water > 0) {
          emitSpray(dt); G.water = Math.max(0, G.water - 22 * dt); spray(true);
          sprayHitT -= dt;
          const c = catAlongRay(4.2, 0.12);
          if (c && !c.dead && sprayHitT <= 0) {
            sprayHitT = 0.5;
            if (c.fighting) { const n = c.name, p = c.partner; endFight(c, true); toast(`Fight broken up! 💦`, 'good'); chime(); }
            else { c.scare(3, G.player.pos.x, G.player.pos.z); c.affection = Math.max(0, c.affection - 6); c.stress += 2; spawnIcon(c, '💦'); meow(c.pitch() * 1.4, 0.4, 0.6); }
          }
        } else spray(false);
      } else { spray(false); G.water = Math.min(100, G.water + 6 * dt); }
      if (!(G.tool === 3 && mouseDown)) spray(false);
      purr(!!petting);
      for (const c of G.cats) c.update(dt);
      updateFloaters(dt); updateSpray(dt); updateHeld(dt, time);
      updateTargeting(); updateAlerts(dt); updateHud();
    }
    const cam = G.map ? mapCam : camera;
    renderer.render(scene, cam);
  }
  requestAnimationFrame(frame);
}

// ------------------------------------------------------------------ boot / menus
async function boot() {
  await loadCatTemplate();
  G.world = await loadWorld(scene);
  G.world.setBowl(G.bowl.food);
  selectTool(0);
  window.__G = G; // debug hook
  requestAnimationFrame(frame);
}
function startGame() {
  initAudio();
  $('menu').classList.add('hidden'); $('gameover').classList.add('hidden');
  ['hud', 'alerts', 'crosshair', 'toolbar'].forEach((i) => $(i).classList.remove('hidden'));
  G.cats.forEach((c) => c.dispose()); G.cats = [];
  Object.assign(G.stats, { adopted: 0, born: 0, died: 0, high: 0, oldest: 0 });
  Object.assign(G, { bowl: { food: 3, max: 5 }, bag: 6, t: 8 * HOUR, hourAbs: undefined, day: 1, water: 100, paused: false, map: false, quitting: false });
  G.world.setBowl(3); G.world.ceiling.visible = true;
  const s = G.world.spawn;
  G.player.pos.set(s.x, 0, s.z); G.player.yaw = Math.PI * 0; G.player.pitch = -0.05;
  G.playing = true;
  const a = addCat({ x: 0, z: 2.0, sex: 'female', age: 6 }), b = addCat({ x: -2, z: 1.5, sex: 'male', age: 5 });
  a.age = 6; b.age = 5; G.stats.adopted = 2;
  toast('Welcome home! Say hi to your cats 🐱 — press E on a cat to name it', 'good');
  reqLock();
}
function endGame() {
  G.quitting = true; G.playing = false; G.paused = false; purr(false); spray(false);
  if (document.pointerLockElement) document.exitPointerLock();
  ['hud', 'alerts', 'crosshair', 'toolbar', 'prompt'].forEach((i) => $(i).classList.add('hidden'));
  closeCard(); $('card').classList.add('hidden'); $('pause').classList.add('hidden');
  const s = G.stats, score = s.oldest * 2 + s.high * 5 + s.born * 2 - s.died * 3;
  const rating = score < 10 ? 'Kitten Sitter' : score < 30 ? 'Cat Friend' : score < 60 ? 'Cat Whisperer' : 'Cat Legend';
  $('stats').innerHTML = `🏆 Rating: <b>${rating}</b><br>🐱 Most cats at once: ${s.high}<br>🧓 Oldest cat: ${(s.oldest).toFixed(1)} days (~${ageMonths(s.oldest)} months)<br>📦 Cats adopted: ${s.adopted}<br>🍼 Kittens born: ${s.born}<br>🪦 Cats lost: ${s.died}<br>📅 Days played: ${G.day}`;
  $('gameover').classList.remove('hidden');
}
$('btn-play').onclick = startGame;
$('btn-how').onclick = () => { $('how').classList.remove('hidden'); $('menu-main').classList.add('hidden'); };
$('btn-back').onclick = () => { $('how').classList.add('hidden'); $('menu-main').classList.remove('hidden'); };
$('btn-resume').onclick = resumeGame;
$('btn-quit').onclick = endGame;
$('btn-again').onclick = () => { $('gameover').classList.add('hidden'); $('menu').classList.remove('hidden'); };
let snd = true; $('btn-sound').onclick = () => { snd = !snd; setSound(snd); $('btn-sound').textContent = 'Sound: ' + (snd ? 'on' : 'off'); };

boot().catch((e) => { console.error(e); document.body.insertAdjacentHTML('beforeend', `<pre style="position:fixed;top:0;background:#fff;color:#c00;z-index:99">${e.stack}</pre>`); });
