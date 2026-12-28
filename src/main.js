import * as THREE from 'three';
import { Activities } from './activities.js';
import { createGfx } from './gfx.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { loadCatTemplate } from './catModel.js';
import { loadWorld } from './world.js';
import { Cat, HOUR, DAY, stageOf, ageMonths, makeIcon, getNextId, setNextId } from './cat.js';
import { COATS } from './fur.js';
import { Frames, Laptop, TV } from './media.js';
import { initTouch, stick, touchText } from './touch.js';
import { createTitle } from './title.js';
import { makeLady, LADY_BLUE, LADY_GREEN } from './lady.js';
import { Plants } from './plants.js';
import { LadyAI, CatCam, catTarget, nearCat, jumpTarget, LADY_NAMES, LADY_LOOKS } from './catplay.js';
import { Spook, moonPhase, moonIcon, isFullMoon } from './spook.js';
let touchUI = null;   // set up in the input section
import { initAudio, setSound, meow, hiss, purr, spray, pop, chime, rustle, thud, menuMusic, musicAllowed, hush } from './audio.js';
import { makeHand, makeScoop } from './hand.js';
import { Poops, Papers, Graves, headlineFor, gameDate, fmtDate, ageText } from './props.js';
import { Birds } from './birds.js';
import { loadPictures } from './jigsaw.js';
import { Critters } from './critters.js';
import { Traffic } from './traffic.js';
import { People, KID_ID, PASSER_ID } from './people.js';
import { openRoom, newRoomCode, cleanCode, inviteLink, roomFromURL, clearRoomFromURL } from './net.js';
import { nameTex } from './cat.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const SAVE_KEY = 'catowner3d.save.v1';

// ------------------------------------------------------------------ renderer / scene
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));   // touch devices drop to 1.5 (see touch setup)
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
let gfx = null;
scene.background = new THREE.Color(0x9ec8e8);
scene.fog = new THREE.Fog(0x9ec8e8, 45, 170);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.45;
const hemi = new THREE.HemisphereLight(0xfff3e0, 0x9a8870, 1.1);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0d8, 1.0); sun.position.set(-8, 14, 6); scene.add(sun);

const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 400);
scene.add(camera);
const MAP_C = { x: 0, z: 2.2 };
const mapCam = new THREE.OrthographicCamera(-8, 8, 7, -7, 0.1, 200);
mapCam.position.set(MAP_C.x, 80, MAP_C.z); mapCam.up.set(0, 0, -1); mapCam.lookAt(MAP_C.x, 0, MAP_C.z);

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  gfx?.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  const a = innerWidth / innerHeight, hh = Math.max(18, 15 / a);
  mapCam.top = hh; mapCam.bottom = -hh; mapCam.left = -hh * a; mapCam.right = hh * a;
  mapCam.updateProjectionMatrix();
}
gfx = createGfx(renderer, scene, camera, { sun, touch: matchMedia('(pointer: coarse)').matches });
addEventListener('resize', resize); resize();

// ------------------------------------------------------------------ game state
const G = {
  scene, cats: [], world: null, stats: { adopted: 0, born: 0, died: 0, high: 0, oldest: 0 },
  bowl: { food: 3, max: 5 }, bag: 2, hour: 8, day: 1, t: 8 * HOUR, isNight: false, time: 0,
  player: { pos: new THREE.Vector3(), yaw: 0, pitch: 0, eye: new THREE.Vector3(), bob: 0 },
  playing: false, paused: false, map: false, tool: 0, water: 100, matchSel: null, startDate: new Date().toISOString(),
  seat: null, lapCat: null, carried: null, tvSpot, watchingTV, putDownCat: putDownCatFor,
  cat: null, lady: { name: LADY_NAMES[0], look: 0, gone: 0 },   // the cat I'm playing (catplay.js), and who the old lady is
  net: null, others: [],   // co-op: the open room, and the other player (see the co-op section)
  toast, chime, spawnIcon, dust, randomPoint, takeFood, startFight, endFight, finishLove, addCat, startPlay, canGoOut, canStayOut,
};

// co-op state (the rest is in the co-op section)
const isHost = () => G.net?.role === 'host';
const isGuest = () => G.net?.role === 'guest';
let remoteCtx = null;   // set while the host carries out one of the guest's actions
let worldTick = false;  // set while the house itself is ticking (cats, the clock): its news goes to both players
let netFx = [];         // floating emoji to show the guest, sent with the next snapshot

function toast(msg, kind = '') {
  if (G.title) return;   // nothing to announce on the title screen
  if (remoteCtx?.quiet) return;   // their old lady pottering about on her own
  if (remoteCtx) { G.net?.send({ t: 'toast', msg, kind }); return; }   // the guest did this: tell them, not me
  if (worldTick && isHost()) G.net.send({ t: 'toast', msg, kind });     // news from the house: both players hear it
  if (touchUI?.on) msg = touchText(msg);
  const d = document.createElement('div'); d.className = 'toast ' + kind; d.textContent = msg;
  $('toasts').appendChild(d);
  if ($('toasts').children.length > 5) $('toasts').firstChild.remove();
  setTimeout(() => (d.style.opacity = 0), 4200); setTimeout(() => d.remove(), 4800);
}

// floating emoji
const floaters = [];
function spawnIcon(cat, ch, size = 0.2) {
  if (isHost()) netFx.push(['i', cat.id, ch, size]);
  const s = makeIcon(ch, size);
  s.position.set(cat.x + rnd(-0.1, 0.1), cat.y + 0.5 * cat.size + 0.2, cat.z + rnd(-0.1, 0.1));
  scene.add(s); floaters.push({ s, vy: 0.5 + Math.random() * 0.3, life: 1.4, t: 0 });
}
function dust(x, z) {
  if (isHost()) netFx.push(['d', +x.toFixed(2), +z.toFixed(2)]);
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

const WEIGHTS = { in: [['bed', 1], ['kit', 1], ['liv', 2]], out: [['back', 4], ['front', 2.2], ['sideW', 0.7], ['sideE', 0.7], ['street', 1.1]] };
function randomPoint(kind = 'in') {
  if (G.title && kind === 'out') return title.gardenPoint();
  const W = G.world, list = WEIGHTS[kind] ?? [[kind, 1]];
  const total = list.reduce((s, [, w]) => s + w, 0);
  for (let k = 0; k < 6; k++) {
    let r = Math.random() * total, area = list[0][0];
    for (const [a, w] of list) { if ((r -= w) <= 0) { area = a; break; } }
    const p = W.randomIn(area);
    if (p) return p;
  }
  return kind === 'in' ? { x: 1, z: 3 } : { x: 1, z: -9 };
}
function takeFood() { G.bowl.food = Math.max(0, G.bowl.food - 1); G.world.setBowl(G.bowl.food); }
const playerInside = () => G.world.inHouse(G.player.pos.x, G.player.pos.z);
const anyDoorOpen = () => G.world.doorOpen('front') || G.world.doorOpen('back');
// cats head out only at night, through an open door, while you're outside too; once out they stay out while it's night and a door is open
function canGoOut() { return G.isNight && anyDoorOpen() && (!playerInside() || (G.cat && !G.cat.inside)); }
function canStayOut() { return G.title || anyDoorOpen(); }   // by day too: they play in the front yard (title screen: the garden cats stay in the garden)
/** the player is sitting down with the TV on, close enough to watch it */
function watchingTV() { const t = G.world.tv; return !!G.seat && G.tv.on && Math.hypot(G.seat.x - t.x, G.seat.z - t.z) < 6.5; }
/** a free spot on the rug in front of the TV for a cat to sit and watch */
function tvSpot(cat) {
  const w = G.world.tv.watch;
  for (let k = 0; k < 14; k++) {
    const q = { x: rnd(w.x0, w.x1), z: rnd(w.z0, w.z1) };
    if (!G.world.free(q, 0.2, true)) continue;
    if (G.cats.some((c) => c !== cat && (c.act === 'watchTV' || c.act === 'toTV') && c.tvAt && Math.hypot(c.tvAt.x - q.x, c.tvAt.z - q.z) < 0.45)) continue;
    return q;
  }
  return null;
}

function addCat(o = {}) {
  const spawn = G.world.carrier;
  const c = new Cat(G, { x: o.x ?? spawn.x + rnd(-0.2, 0.2), z: o.z ?? spawn.z + rnd(-0.3, 0.3), ...o });
  G.cats.push(c);
  if (o.age == null) c.age = rnd(0.3, 3.5);
  if (!o.silent) G.stats.adopted++;
  c.mapDot.visible = G.map;
  return c;
}

// ------------------------------------------------------------------ fights / play / love
const busy = (c) => c.dead || c.fighting || c.sick || c.sleeping || c.love || c.perch || c.jump || c.act === 'play' || c.act === 'poop' || c.act === 'carried' || c.caught;
function startFight(a, outdoor = false) {
  if (G.title) return false;
  const cands = G.cats.filter((c) => c !== a && !busy(c) && c.age > 1.5 && c.inside === a.inside && Math.hypot(c.x - a.x, c.z - a.z) < (outdoor ? 5 : 9));
  if (!cands.length) { if (!outdoor) a.stress = 6; return false; }
  cands.sort((p, q) => Math.hypot(p.x - a.x, p.z - a.z) - Math.hypot(q.x - a.x, q.z - a.z));
  const b = cands[0];
  for (const [x, y] of [[a, b], [b, a]]) {
    x.endPlay(); x.fighting = true; x.partner = y; x.fx = x.fz = undefined; x.wake(true); x.leavePerch();
    x.act = 'fight'; x.fightT = outdoor ? rnd(6, 11) : 999;
    x.stress = Math.max(x.stress, outdoor ? 5 : 8);
  }
  const near = Math.hypot(G.player.pos.x - a.x, G.player.pos.z - a.z) < 16;
  if (!outdoor || near) toast(`${outdoor ? 'Scrap outside!' : 'Fight!'} 💢 ${a.name} vs ${b.name} — grab the spray bottle (4)!`, 'bad');
  if (near) hiss(0.5, 0.8);
  return true;
}
function endFight(c, sprayed) {
  const o = c.partner;
  for (const x of [c, o]) {
    if (!x) continue;
    x.fighting = false; x.partner = null; x.fx = x.fz = undefined;
    if (x.health < 60) x.injured = true;
    x.afterFight?.();
    if (sprayed) { x.stress = 0; x.scare(4, (c.x + (o ? o.x : c.x)) / 2 + rnd(-0.3, 0.3), (c.z + (o ? o.z : c.z)) / 2 + rnd(-0.3, 0.3)); }
    else { x.stress = Math.min(x.stress, 3); x.act = 'idle'; x.actT = 2; x.idlePose = 'sit'; }
  }
}
function startPlay(a) {
  const cands = G.cats.filter((c) => c !== a && !busy(c) && !c.hungry && c.inside === a.inside && Math.hypot(c.x - a.x, c.z - a.z) < 5 && G.world.roomAt(c.x, c.z) === G.world.roomAt(a.x, a.z));
  if (!cands.length || busy(a)) return false;
  const b = cands[Math.floor(Math.random() * cands.length)]; if (b.ctl) return false;   // not while someone is playing as them
  const T = rnd(6, 11);
  for (const [x, y] of [[a, b], [b, a]]) { x.act = 'play'; x.playPartner = y; x.playT = T; x.lead = x === a; x.swapT = rnd(1.5, 3); x.playTgt = null; x.path = []; }
  return true;
}
function canBreed(a, b) {
  if (!a || !b || a === b) return 'Pick two different cats';
  if (a.sex === b.sex) return 'You need one boy and one girl';
  const f = a.sex === 'female' ? a : b, m = f === a ? b : a;
  for (const c of [f, m]) { if (c.dead) return 'Not possible'; if (!c.adult) return `${c.name} is too young`; if (c.sick) return `${c.name} is sick`; if (c.age > 16) return `${c.name} is too old`; }
  if (f.inside !== m.inside) return 'They need to be on the same side of the door';
  if (f.pregnant) return `${f.name} is already expecting`;
  if (f.cooldown > 0) return `${f.name} needs a rest after the last litter`;
  return null;
}
function breed(a, b) {
  const err = canBreed(a, b);
  if (err) { toast(err, 'warn'); return false; }
  for (const [x, y] of [[a, b], [b, a]]) { x.wake(true); x.endPlay(); x.leavePerch(); x.love = y; x.loveT = 0; x.act = 'love'; x.path = []; }
  toast(`${a.name} and ${b.name} are getting to know each other 💞`, 'good');
  return true;
}
// pink halo around every cat that could pair with the one picked by the Matchmaker
const glowTex = (() => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const g = cv.getContext('2d'), gr = g.createRadialGradient(64, 64, 8, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(cv);
})();
const ringTex = (() => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const g = cv.getContext('2d'), gr = g.createRadialGradient(64, 64, 30, 64, 64, 62);
  gr.addColorStop(0, 'rgba(255,92,170,0)'); gr.addColorStop(0.55, 'rgba(255,92,170,0.95)'); gr.addColorStop(1, 'rgba(255,92,170,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(cv);
})();
const glows = [];   // pooled halo + floor ring pairs, handed out each frame
function updateMatchGlow(time) {
  const a = G.tool === 4 && G.playing ? G.matchSel : null;
  if (a && (a.dead || !G.cats.includes(a))) G.matchSel = null;
  let n = 0;
  if (a) for (const c of G.cats) {
    if (c === a || canBreed(a, c) || !c.group.visible) continue;
    if (!glows[n]) {
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff5fae, transparent: true, depthWrite: false }));
      const ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2; halo.renderOrder = 0; ring.renderOrder = 1;
      G.scene.add(halo, ring); glows[n] = { halo, ring };
    }
    const { halo, ring } = glows[n++], k = Math.sin(time * 4 + c.id);
    // halo sits just behind the cat as seen from the camera, so the cat stays crisp in front of it
    const dx = c.x - camera.position.x, dz = c.z - camera.position.z, d = Math.hypot(dx, dz) || 1;
    halo.position.set(c.x + dx / d * 0.3, c.y + 0.24, c.z + dz / d * 0.3);
    halo.scale.setScalar(1.05 + k * 0.08); halo.material.opacity = 0.6 + k * 0.15;
    ring.position.set(c.x, c.y + 0.02, c.z); ring.scale.setScalar(0.85 + k * 0.06); ring.material.opacity = 0.85;
    halo.visible = ring.visible = true;
  }
  for (let i = n; i < glows.length; i++) glows[i].halo.visible = glows[i].ring.visible = false;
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
  { key: '6', icon: '🧹', name: 'Scoop' },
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
const hand = makeHand();
{
  const h = new THREE.Group(); h.add(hand);
  hand.rotation.set(0.35, 0.25, 0.05); hand.position.set(-0.05, 0.06, 0.02); hand.scale.setScalar(1.2);
  heldItems.push(h);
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
  sp.rotation.set(0.1, 0.25, 0); sp.scale.setScalar(0.7); heldItems.push(sp);
  // match-maker heart wand
  const w = new THREE.Group();
  const stick = mk(new THREE.CylinderGeometry(0.01, 0.01, 0.22, 8), 0xf6d35c, 0.3); w.add(stick);
  const sh = new THREE.Shape(); sh.moveTo(0, -0.04); sh.bezierCurveTo(-0.07, 0.02, -0.04, 0.08, 0, 0.04); sh.bezierCurveTo(0.04, 0.08, 0.07, 0.02, 0, -0.04);
  const heart = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.02, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.005, bevelSegments: 2 }), new THREE.MeshStandardMaterial({ color: 0xff4f8b, emissive: 0xff2f6b, emissiveIntensity: 0.4, roughness: 0.3 }));
  heart.position.set(0, 0.16, -0.01); w.add(heart); w.userData.heart = heart; w.rotation.set(0.5, 0, 0.1); heldItems.push(w);
  // litter scoop
  const sc = makeScoop(); sc.rotation.set(0.35, 0.3, 0); sc.position.set(-0.02, 0, 0); heldItems.push(sc);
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
  const o = new THREE.Vector3(0.18, -0.12, -0.55).applyMatrix4(camera.matrixWorld);
  for (let i = 0; i < n; i++) {
    const k = spIdx++ % SP_N;
    spPos[k * 3] = o.x; spPos[k * 3 + 1] = o.y; spPos[k * 3 + 2] = o.z;
    const s = 7 + Math.random() * 1.5;
    spVel[k * 3] = (dir.x + rnd(-0.05, 0.05)) * s; spVel[k * 3 + 1] = (dir.y + rnd(-0.03, 0.06) + 0.05) * s; spVel[k * 3 + 2] = (dir.z + rnd(-0.05, 0.05)) * s;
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
let lockFail = false, mouseDown = false, locked = false;
const panelOpen = () => !!cardCat || !!paperOpen || !!graveOpen || !!G.extras?.panelOpen;
function reqLock() {
  if (lockFail) { locked = true; return; }
  try { const r = canvas.requestPointerLock?.(); if (r && r.catch) r.catch(() => { lockFail = true; locked = true; }); } catch { lockFail = true; locked = true; }
}
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') { if (e.key === 'Enter') saveName(); if (e.key === 'Escape') closeCard(); return; }
  keys[e.code] = true;
  if (!G.playing) return;
  if (e.code === 'Escape' && panelOpen()) { closePanels(); return; }
  if (graveOpen && e.code === 'KeyE') { const g = graveOpen; closeGrave(); payRespects(g); return; }   // E, E: visit and pay respects
  if (panelOpen()) return;
  if (G.cat) {
    if (e.code === 'Space') e.preventDefault();
    if (e.repeat) return;
    if (e.code >= 'Digit1' && e.code <= 'Digit6') catKey(+e.code.slice(5) - 1);
    if (e.code === 'KeyE') interact();
    if (e.code === 'Space') catDo('jump', catCam.yaw);
    if (e.code === 'KeyQ') catDo('meow');
    if (e.code === 'KeyM') toggleMap();
    return;
  }
  if (e.code === 'KeyC') { const c = catAlongRay(3.6); if (c && !c.dead && !G.map) { playAsCat(c); return; } }
  if (e.code >= 'Digit1' && e.code <= 'Digit6') selectTool(+e.code.slice(5) - 1);
  if (G.seat && ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) { standUp(); return; }
  if (e.code === 'KeyE') interact();
  if (e.code === 'KeyQ') { if (G.carried) putDownCat(); else { const c = catAlongRay(2.8); if (c) pickUpCat(c); } }
  if (e.code === 'KeyR') { const f = lookedAtFrame(); if (f?.has) { G.frames.remove(f); toast('Photo taken down 🖼️'); } }
  if (e.code === 'KeyM') toggleMap();
});
addEventListener('keyup', (e) => (keys[e.code] = false));
addEventListener('wheel', (e) => { if (G.playing && locked && !panelOpen()) if (G.cat) catCam.zoom(e.deltaY); else selectTool(G.tool + (e.deltaY > 0 ? 1 : -1)); }, { passive: true });
document.addEventListener('mousemove', (e) => {
  if (!locked || !G.playing || panelOpen()) return;
  if (lockFail && !(e.buttons & 2) && !(e.buttons & 4)) return;
  if (G.cat) { catCam.look(e.movementX * 0.0022, e.movementY * 0.0022); return; }
  G.player.yaw -= e.movementX * 0.0022; G.player.pitch = clamp(G.player.pitch - e.movementY * 0.0022, -1.35, 1.35);
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('mousedown', (e) => {
  if (e.button === 2) return;
  if (!G.playing || G.paused) return;
  initAudio();
  if (G.map) { mapClick(e); return; }
  if (panelOpen()) return;
  if (!locked) { reqLock(); return; }
  mouseDown = true; primary(true);
});
addEventListener('mouseup', () => { mouseDown = false; plantSprayT = 0; });
document.addEventListener('pointerlockchange', () => {
  if (lockFail) return;
  locked = document.pointerLockElement === canvas;
  if (!locked && G.playing && !panelOpen() && !G.map && !G.paused && !G.quitting && !G.picking) pauseGame();
});
// ------------------------------------------------------------------ touch (phones / tablets)
touchUI = initTouch({
  canvas,
  isPlaying: () => G.playing && !G.paused,
  isBlocked: () => panelOpen() || G.map || G.paused,
  isMap: () => !!G.map,
  look(dx, dy) {
    if (!G.playing || panelOpen() || G.map) return;
    if (G.cat) { catCam.look(dx * 0.0055, dy * 0.0055); return; }
    G.player.yaw -= dx * 0.0055; G.player.pitch = clamp(G.player.pitch - dy * 0.0055, -1.35, 1.35);
  },
  useDown() { if (!G.playing || G.paused || G.map || panelOpen()) return; initAudio(); mouseDown = true; primary(true); },
  useUp() { mouseDown = false; plantSprayT = 0; },
  interact() { if (G.playing && !G.paused && !G.map && !panelOpen()) { initAudio(); interact(); } },
  interactHold() { if (!G.playing || panelOpen()) return; if (G.cat) { interact(); return; } const f = lookedAtFrame(); if (f?.has) { G.frames.remove(f); toast('Photo taken down 🖼️'); } else interact(); },
  lift() { if (!G.playing || G.paused || G.map || panelOpen()) return; if (G.cat) { catDo('jump', catCam.yaw); return; } if (G.carried) putDownCat(); else { const c = catAlongRay(2.8); if (c) pickUpCat(c); else toast('Look at a cat to pick them up'); } },
  map() { if (G.playing && !G.paused && !panelOpen()) toggleMap(); },
  pause() { if (G.playing && !G.paused) pauseGame(); },
  mapTap(x, y) { mapClick({ clientX: x, clientY: y }); },
  onEnable() {
    // no pointer lock on touch screens: the game runs in "always looking" mode
    lockFail = true; locked = true;
    if (document.pointerLockElement) document.exitPointerLock();
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); resize();
  },
});
function goFullscreen() {
  if (!touchUI.on || matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches) return;
  const el = document.documentElement;
  try { const r = (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el, { navigationUI: 'hide' }); r?.then?.(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => {}); } catch {}
}

function pauseGame() {
  $('btn-quit').textContent = isGuest() ? '🚪 Leave game' : '💾 Save & quit';
  G.paused = true; mouseDown = false; $('pause').classList.remove('hidden'); purr(false); spray(false); G.tv?.mute(); hush(true); menuMusic(true); saveGame(); }
function resumeGame() {
  G.paused = false; hush(false); menuMusic(false); $('pause').classList.add('hidden'); $('pause-title').textContent = 'Paused'; $('btn-resume').textContent = 'Resume';
  initAudio(); reqLock();
}

// ------------------------------------------------------------------ targeting
const ray = { o: new THREE.Vector3(), d: new THREE.Vector3() };
function aimRay() {
  if (remoteCtx) { ray.o.copy(remoteCtx.R.eye); ray.d.copy(remoteCtx.R.dir); return; }   // aiming with the guest's eyes
  camera.getWorldPosition(ray.o); camera.getWorldDirection(ray.d);
}
function catAlongRay(maxD = 3.4, widen = 0) {
  if (remoteCtx && remoteCtx.hint !== undefined) return remoteCtx.hint;   // the guest saw which cat they aimed at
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
/** distance along the aim ray to a point if the ray passes within r of it, else 0 */
function nearPoint(p, r, maxD = 3.2) {
  aimRay();
  const py = p.y ?? 0.2, vx = p.x - ray.o.x, vy = py - ray.o.y, vz = p.z - ray.o.z;
  const t = vx * ray.d.x + vy * ray.d.y + vz * ray.d.z;
  if (t < 0.15 || t > maxD) return 0;
  return Math.hypot(ray.o.x + ray.d.x * t - p.x, ray.o.y + ray.d.y * t - py, ray.o.z + ray.d.z * t - p.z) < r ? t : 0;
}
function lookedAtDoor() {
  let best = null, bt = 1e9;
  for (const [n, d] of Object.entries(G.world.doors)) {
    const t = nearPoint({ x: d.x, y: 1.1, z: d.z }, 0.75, 2.8);
    if (t && t < bt) { bt = t; best = n; }
  }
  return best;
}
function lookedAtPoop() {
  let best = null, bt = 1e9;
  for (const p of G.poops.floor) { const t = nearPoint({ x: p.x, y: 0.03, z: p.z }, 0.28, 3.4); if (t && t < bt) { bt = t; best = p; } }
  return best;
}
function lookedAtGrave() {
  for (const g of G.graves.list) if (nearPoint({ x: g.x, y: 0.1, z: g.z }, 0.25, 3.2)) return g;
  return null;
}
function lookedAtZombie(maxD = 4) {
  if (G.spook.dancing || G.spook.fading) return null;   // nothing to do but watch
  let best = null, bt = 1e9;
  for (const z of G.spook.zombies) { if (z.state === 'buried' || z.state === 'rise') continue; const t = nearPoint({ x: z.x, y: 0.28, z: z.z }, 0.36, maxD); if (t && t < bt) { bt = t; best = z; } }
  return best;
}
const lookedAtKid = (maxD = 4.6) => { const k = G.people.kid; return k && k.state !== 'dead' && (nearPoint({ x: k.x, y: 1.25, z: k.z }, 0.42, maxD) || nearPoint({ x: k.x, y: 0.7, z: k.z }, 0.42, maxD)) ? k : null; };
const lookedAtPasser = (maxD = 6) => G.people.list.find((p) => !p.flee && (nearPoint({ x: p.x, y: 1.25, z: p.z + p.off }, 0.42, maxD) || nearPoint({ x: p.x, y: 0.7, z: p.z + p.off }, 0.42, maxD)));
const lookedAtRat = (maxD = 4) => G.critters.rats.find((r) => nearPoint({ x: r.x, y: 0.06, z: r.z }, 0.3, maxD));
const RAT_SPRAY = -100000;   // as KID_ID: stands in for a cat's id when a co-op guest sprays a rat
const lookedAtPaper = () => G.papers.top && nearPoint({ x: G.world.paperSpot.x, y: G.papers.topY, z: G.world.paperSpot.z }, 0.35, 3.0);
const lookedAtTray = () => nearPoint(G.world.tray, 0.42, 3.2);
function lookedAtFrame() {
  let best = null, bt = 1e9;
  for (const f of G.frames.items) { const t = nearPoint(f, Math.max(f.w, f.h) * 0.6, 3.4); if (t && t < bt) { bt = t; best = f; } }
  return best;
}
const lookedAtTV = () => { const t = G.world.tv; return nearPoint(t, 0.72, G.seat ? 7 : 4.5); };
const ROOM_NAME = { bed: 'bedroom', kit: 'kitchen', liv: 'living room' };
const plantRoom = (p) => ROOM_NAME[G.world.roomAt(p.sp.x, p.sp.z)] ?? 'house';
function lookedAtPlant() {
  let best = null, bt = 1e9;
  for (const p of G.plants.list) {
    if (Math.hypot(p.sp.x - G.player.pos.x, p.sp.z - G.player.pos.z) > 2.6) continue;
    const t = nearPoint(G.plants.aim(p), Math.max(0.22, p.sp.r * 1.1), 3.0);
    if (t && t < bt) { bt = t; best = p; }
  }
  return best;
}
const daysAgo = (d) => (d < 1 ? 'today' : d < 2 ? 'yesterday' : `${Math.floor(d)} days ago`);
function onPlantChange(p, st) {
  if (st === 'brown') { toast(`🥀 The plant in the ${plantRoom(p)} is turning brown — give it some water!`, 'warn'); }
  else if (st === 'dead') { toast(`🍂 The plant in the ${plantRoom(p)} has died. Clear it away and plant a new one.`, 'bad'); }
}
function waterPlant(p) {
  const r = G.plants.use(p, G.t / DAY);
  if (r === 'revived') toast('💧 Watered — the plant should perk up again', 'good'); else toast('💧 Plant watered');
  pop(700);
}
/** E on a plant: clear away a dead one or plant a new cutting; living ones need the spray bottle */
function usePlant(p) {
  if (p.state === 'ok' || p.state === 'brown') {
    if (G.tool !== 3) { selectTool(3); toast('Water plants with the spray bottle 💦 — hold click on the plant'); }
    else toast('Hold click on the plant to spray it with water 💦');
    return;
  }
  heldAnim = 1;
  if (isGuest()) { sendAct({ a: 'plant', i: p.i }); return; }   // the host clears or plants it
  const r = G.plants.use(p, G.t / DAY);
  if (r === 'cleared') { toast('🍂 You clear away the dead plant · [E] again to plant a new cutting'); rustle(); }
  else if (r === 'planted') { toast('🌱 You plant a new cutting. Keep it watered — it takes about 4 weeks to grow back', 'good'); chime(); }
}
function lookedAtSeat() {
  if (G.seat) return null;
  let best = null, bt = 1e9;
  for (const st of G.world.seats) {
    if (Math.hypot(st.x - G.player.pos.x, st.z - G.player.pos.z) > 2.4) continue;
    const t = nearPoint({ x: st.x, y: st.y, z: st.z }, 0.38, 3.0);
    if (t && t < bt) { bt = t; best = st; }
  }
  return best;
}

// ------------------------------------------------------------------ picking up cats (one at a time)
function pickUpCat(c, force = false) {
  if (isGuest()) { sendAct({ a: 'pick', cat: c.id }); return; }
  if (c.dead) return;
  if (c.ctl) { toast(`${c.name} has a mind of their own right now (someone is playing as them)`); return; }
  if (force) { if (c.fighting) endFight(c, false); c.love = null; c.jump = null; c.scaredT = 0; c.sleeping = false; c.stress = Math.min(c.stress, 8); }
  else if (c.fighting || c.act === 'fight' || c.stress > 12 || c.scaredT > 0) {
    hiss(0.3, 0.4); spawnIcon(c, '💢'); c.affection = Math.max(0, c.affection - 1);
    toast(`${c.name} is too cross to be picked up right now`, 'warn'); return;
  }
  if (!force && (c.jump || c.love || c.act === 'poop' || c.act === 'eat')) { toast(`${c.name} is busy`); return; }
  if (G.lapCat === c) G.lapCat = null;
  c.releasePerch(); c.endPlay?.(); c.path = []; c.tvAt = null;
  c.act = 'carried'; c.carryT = 0; c.carrier = G.player;
  G.carried = c;
  meow(c.pitch() * 1.1, 0.25, 0.6); if (!remoteCtx) held.visible = false;
  toast(`You pick up ${c.name} 🐱 · look down to see them · [Q] put down`);
}
/** set the carried cat down where you're looking: on furniture if you aim at a cat spot, otherwise on the floor */
function putDownCatFor(wriggled, who) { return who?.remote ? asRemote(who, () => putDownCat(wriggled)) : putDownCat(wriggled); }
function putDownCat(wriggled = false) {
  if (isGuest()) { sendAct({ a: 'drop' }); return; }
  const c = G.carried;
  G.carried = null; if (!remoteCtx) held.visible = true;
  if (c) c.carrier = null;
  if (!c || c.act !== 'carried') return;
  const W = G.world, P = G.player.pos, inside = W.inHouse(P.x, P.z);
  c.carryT = 0;
  if (!wriggled) {
    let best = null, bt = 1e9;
    for (const p of W.perches) {
      if (p.occ || W.inHouse(p.x, p.z) !== inside) continue;
      const t = nearPoint({ x: p.x, y: p.y + 0.1, z: p.z }, 0.32, 2.6);
      if (t && t < bt) { bt = t; best = p; }
    }
    if (best) {
      c.perch = best; best.occ = c;
      c.x = best.x; c.z = best.z; c.y = best.y; c.yaw = best.yaw; c.prev = { x: c.x, z: c.z };
      c.act = 'perched'; c.actT = rnd(15, 40);
      return;
    }
  }
  // floor: where the aim ray meets the ground, no further than 1.8 m, and not through a wall
  aimRay();
  const fx = ray.d.x, fz = ray.d.z, fl = Math.hypot(fx, fz) || 1;
  let dist = ray.d.y < -0.05 ? Math.min(1.8, Math.hypot(ray.d.x, ray.d.z) * (ray.o.y / -ray.d.y)) : 0.7;
  if (wriggled) dist = 0.45;
  const clearTo = (q) => {
    if (!W.free(q, 0.18) || W.inHouse(q.x, q.z) !== inside) return false;
    const n = Math.ceil(Math.hypot(q.x - P.x, q.z - P.z) / 0.1);
    for (let i = 1; i < n; i++) { const k = i / n; if (!W.free({ x: P.x + (q.x - P.x) * k, z: P.z + (q.z - P.z) * k }, 0.08)) return false; }
    return true;
  };
  let q = null;
  for (let d = Math.max(0.35, dist); d >= 0.3 && !q; d -= 0.15) { const t = { x: P.x + (fx / fl) * d, z: P.z + (fz / fl) * d }; if (clearTo(t)) q = t; }
  if (!q) q = { x: P.x, z: P.z };
  c.x = q.x; c.z = q.z; c.y = 0; c.prev = { x: c.x, z: c.z };
  c.act = 'idle'; c.idlePose = 'sit'; c.actT = rnd(2, 4);
  if (wriggled) { toast(`${c.name} wriggles out of your arms`); thud(160, 0.15); }
}

// ------------------------------------------------------------------ sitting down
function sitOn(st) {
  const P = G.player;
  G.standAt = { x: P.pos.x, z: P.pos.z };
  G.seat = st;
  P.pos.set(st.x, 0, st.z);
  P.yaw = st.face + Math.PI; P.pitch = -0.12;
  closePanels();
  toast(`You sit on the ${st.name} · move or [E] to get up${G.tv.on ? '' : ' · [E] on the TV to switch it on'}`);
}
function standUp() {
  const P = G.player, st = G.seat;
  if (!st) return;
  G.seat = null;
  const a = G.standAt;
  const front = { x: st.x + Math.sin(st.face) * 0.6, z: st.z + Math.cos(st.face) * 0.6 };
  const to = a && G.world.free(a, 0.3) ? a : front;
  P.pos.set(to.x, 0, to.z);
  G.world.collide(P.pos, 0.3, false);
  if (G.lapCat) G.lapCat.leaveLap?.();
}
async function pickPhoto(f) {
  G.picking = true;
  const r = await G.frames.choose(f);
  G.picking = false;
  if (r === 'ok') { toast('Photo framed! 🖼️ (saved in this browser)', 'good'); chime(); }
  else if (r === 'full') toast('That photo is too big to save — browser storage is full. Try removing another photo ([R]).', 'bad');
  else if (r === 'bad') toast("Couldn't read that picture", 'bad');
  if (G.playing && !locked && !lockFail) toast('Click to keep playing');
}

// ------------------------------------------------------------------ actions
let petting = null, heldAnim = 0, scoopT = 0;
function useKibble(c) {
  if (nearPoint(G.world.bowl, 0.45)) {
    if (G.bowl.food >= G.bowl.max) toast('The bowl is full 🥣');
    else if (G.bag <= 0) toast('No kibble left in the bag! It refills each morning — one portion per cat.', 'warn');
    else { G.bag--; G.bowl.food++; G.world.setBowl(G.bowl.food); pop(500); toast('Bowl topped up 🥣', 'good'); }
  } else if (c && !c.dead) {
    if (c.hunger < 8) toast(`${c.name} isn't hungry`);
    else if (G.bag <= 0) toast('No kibble left in the bag!', 'warn');
    else { G.bag--; c.hunger = 0; c.hungry = false; c.stress = Math.max(0, c.stress - 3); c.health = Math.min(100, c.health + 8); c.affection = Math.min(100, c.affection + 5); spawnIcon(c, '😋'); pop(600); meow(c.pitch(), 0.3); }
  }
}
const lookedAtGift = () => G.critters.gifts.find((g) => nearPoint({ x: g.x, y: 0.05, z: g.z }, 0.3, 3.4));
function cleanGift(g) { G.critters.removeGift(g); scoopT = 0.7; pop(300); toast(`Dead ${g.kind} cleared away 🗑️`, 'good'); }
function useScoop() {
  const g = lookedAtGift();
  if (g) { cleanGift(g); return true; }
  const p = lookedAtPoop();
  if (p) { G.poops.removeFloor(p); scoopT = 0.7; pop(300); toast('Poop scooped up 💩→🗑️', 'good'); return true; }
  if (lookedAtTray()) {
    if (G.poops.removeTray()) { scoopT = 0.7; pop(340); toast(`Litter tray cleaned (${G.poops.tray.length}/${G.poops.max}) ✨`, 'good'); }
    else toast('The litter tray is already clean ✨');
    return true;
  }
  return false;
}
function primary() {
  if (G.cat && !remoteCtx) { catSwipe(); return; }
  const c = catAlongRay();
  const tool = G.tool;
  if (tool === 0) return;                     // pat handled in update (hold)
  heldAnim = 1;
  if (isGuest()) {                            // the host decides what happens; keep my matchmaker pick in step for the prompts
    if (tool === 3) return;
    if (tool === 4) G.matchSel = !c || G.matchSel ? null : c;
    sendAct({ a: 'use', tool, cat: c?.id ?? 0 });
    return;
  }
  if (tool === 1) { useKibble(c); return; }
  if (tool === 2) {
    if (!c || c.dead) return;
    if (!c.sick) { toast(`${c.name} isn't sick`); return; }
    c.sick = false; c.health = Math.min(100, c.health + 12); c.stress = Math.max(0, c.stress - 3); c.affection += 3;
    spawnIcon(c, '💖'); spawnIcon(c, '✨'); chime(); toast(`${c.name} feels much better! 💊`, 'good');
    if (c.act === 'sickLie') { c.act = 'idle'; c.actT = 2; c.idlePose = 'sit'; }
    return;
  }
  if (tool === 4) {
    if (!c) { G.matchSel = null; return; }
    if (!G.matchSel) {
      G.matchSel = c; spawnIcon(c, '💘'); pop(800);
      const n = G.cats.filter((o) => o !== c && !canBreed(c, o)).length;
      toast(n ? `Picked ${c.name}. Now pick a partner — ${n === 1 ? 'the glowing cat is' : `the ${n} glowing cats are`} a match 💗` : `Picked ${c.name}, but no cat can pair with them right now`, n ? '' : 'warn');
    }
    else { const a = G.matchSel; G.matchSel = null; breed(a, c); }
    return;
  }
  if (tool === 5) { if (!useScoop()) toast('Aim at a poop or the litter tray to scoop'); }
}

function toggleDoor(n) {
  const W = G.world, open = !W.doorOpen(n);
  W.setDoor(n, open); thud(open ? 160 : 120, 0.25);
  const lbl = n === 'front' ? 'Front door' : 'Back door';
  if (open && G.isNight) toast(`${lbl} open — at night, cats may slip outside 🌙`, 'warn');
  else if (open && n === 'front') toast('Front door open — the kittens can scamper out to play in the front yard 🐾');
  else toast(`${lbl} ${open ? 'opened' : 'closed'}`);
}
function adoptCat() {
  const alive = G.cats.filter((x) => !x.dead).length;
  if (alive >= 14) { toast('Your home is full! (max 14 cats)', 'warn'); return; }
  const n = addCat({});
  meow(1.5, 0.5, 0.8); chime();
  toast(`You adopted ${n.name}! 🐱`, 'good');
}
function pressTV() { G.tv.press(); toast(G.tv.on ? `📺 ${G.tv.channel.name}${G.tv.channel.nature ? ' — the cats love this one' : ''}` : '📺 TV off'); }
function interact() {
  if (G.map) return;
  if (G.cat) { catInteract(); return; }
  let c = catAlongRay(3.6);
  if (c && G.seat && lookedAtTV()) c = null;   // sitting and aiming at the TV: E is the remote (click still pats cats)
  if (lookedAtGift()) { heldAnim = 1; if (isGuest()) sendAct({ a: 'scoop' }); else useScoop(); return; }
  if (c) { openCard(c); return; }
  if (G.extras.interact()) return;
  const door = lookedAtDoor();
  if (door) { if (isGuest()) sendAct({ a: 'door', n: door }); else toggleDoor(door); return; }
  if (lookedAtPaper()) { openPaper(); return; }
  const g = lookedAtGrave();
  if (g) { openGrave(g); return; }
  if (nearPoint(G.world.carrier, 0.6, 3.5)) { if (isGuest()) sendAct({ a: 'adopt' }); else adoptCat(); return; }
  if (nearPoint(G.world.bowl, 0.5, 3.5)) { heldAnim = 1; if (isGuest()) sendAct({ a: 'bowl' }); else useKibble(null); return; }
  if (lookedAtTray() || lookedAtPoop()) { heldAnim = 1; if (isGuest()) sendAct({ a: 'scoop' }); else useScoop(); return; }
  if (lookedAtTV()) { if (isGuest()) sendAct({ a: 'tv' }); else pressTV(); return; }
  const pl = lookedAtPlant();
  if (pl) { usePlant(pl); return; }
  const f = lookedAtFrame();
  if (f) { pickPhoto(f); return; }
  const st = lookedAtSeat();
  if (st) { sitOn(st); return; }
  if (G.seat) standUp();
}

// ------------------------------------------------------------------ panels: cat card, newspaper, gravestone
let cardCat = null, paperOpen = null, graveOpen = null;
function openPanel(id) { $(id).classList.remove('hidden'); if (locked && !lockFail) document.exitPointerLock(); $('crosshair').classList.add('hidden'); mouseDown = false; }
function closePanelEl(id) {
  $(id).classList.add('hidden');
  if (G.playing && !G.map && !panelOpen()) { $('crosshair').classList.remove('hidden'); reqLock(); }
}
function closePanels() { G.extras?.closeGame(); if (cardCat) closeCard(); if (paperOpen) closePaper(); if (graveOpen) closeGrave(); }
function openCard(c) { cardCat = c; openPanel('card'); $('card-name').value = c.name; updateCard(); }
function closeCard() { if (!cardCat) return; cardCat = null; closePanelEl('card'); }
function saveName() { if (cardCat) { cardCat.setName($('card-name').value); if (isGuest()) sendAct({ a: 'rename', cat: cardCat.id, name: cardCat.name }); toast(`Name saved: ${cardCat.name} ✏️`, 'good'); pop(800); } }
$('card-save').onclick = saveName; $('card-close').onclick = closeCard;
$('card-be').onclick = () => { const c = cardCat; closeCard(); playAsCat(c); };
$('card-bury').onclick = () => { if (cardCat) { const c = cardCat; closeCard(); layToRest(c); } };
function bar(label, v, max, color) { return `<div class="bar"><label>${label}</label><div><b style="width:${clamp(v / max, 0, 1) * 100}%;background:${color}"></b></div></div>`; }
function kittenNames(c) {
  return (c.kittenIds ?? []).map((id) => G.cats.find((k) => k.id === id)?.name ?? G.graves.list.find((g) => g.id === id)?.name).filter(Boolean);
}
function updateCard() {
  const c = cardCat; if (!c) return;
  $('card-emoji').textContent = c.dead ? '🪦' : c.sex === 'male' ? '😺' : '😸';
  $('card-sub').textContent = `${c.sex === 'male' ? '♂ Boy' : '♀ Girl'} · ${COATS[c.coat].label} · ${c.stage} (${ageText(ageMonths(c.age))})`;
  $('card-bars').innerHTML = bar('Health', c.health, 100, '#5cc16e') + bar('Fullness', 36 - c.hunger, 36, '#f0a73a') + bar('Energy', c.energy, 10, '#5aa7ff') + bar('Calm', 12 - c.stress, 12, '#9a7be0') + bar('Love', c.affection, 100, '#ff7aa8');
  const st = [];
  if (c.dead) st.push(`Passed away: ${c.causeOfDeath}`);
  else {
    if (!c.inside) st.push('🌙 Outside');
    if (c.sick) st.push('🤒 Sick — needs medicine');
    if (c.hungry) st.push('🍖 Hungry');
    if (c.needPoop) st.push('💩 Needs the litter tray');
    if (c.fighting) st.push('💢 Fighting!');
    if (c.sleeping) st.push('💤 Sleeping');
    if (c.pregnant) st.push(`💗 Expecting (${Math.round(c.pregT / 2 * 100)}%)`);
    if (c.age > 12 && st.length < 2) st.push('🧓 Enjoying their golden years');
    if (!st.length) st.push('😊 Doing fine');
  }
  const kids = kittenNames(c);
  if (kids.length) st.push(`${c.sex === 'female' ? 'Mother' : 'Parent'} of ${kids.join(', ')}`);
  $('card-status').textContent = st.join(' · ');
  $('card-bury').classList.toggle('hidden', !c.dead); $('card-be').classList.toggle('hidden', c.dead || !!G.cat);
}
setInterval(() => cardCat && updateCard(), 300);

const graveCols = [];
function addGraveCollider(g) { const col = { n: 'grave', x0: g.x - 0.15, x1: g.x + 0.15, z0: g.z - 0.07, z1: g.z + 0.07, cat: true, top: 0.2 }; G.world.info.colliders.push(col); graveCols.push(col); }
function clearGraveColliders() { const cols = G.world.info.colliders; for (const c of graveCols) { const i = cols.indexOf(c); if (i >= 0) cols.splice(i, 1); } graveCols.length = 0; }
function layToRest(c) {
  if (isGuest()) { sendAct({ a: 'bury', cat: c.id }); return; }
  const rec = { id: c.id, name: c.name, sex: c.sex, months: ageMonths(c.age), cause: c.causeOfDeath || 'old age', day: c.deathDay || G.day, coat: c.coat };
  if (c.sex === 'female') { const kids = kittenNames(c); if (kids.length) rec.motherOf = kids; }
  const g = G.graves.add(rec); addGraveCollider(g);
  c.dispose(); G.cats.splice(G.cats.indexOf(c), 1);
  toast(`${c.name} was laid to rest in the garden 🕊️ — you can visit from the back door`, 'good');
  saveGame();
}

function openGrave(g) {
  graveOpen = g; openPanel('grave');
  $('grave-body').innerHTML = `<div class="g-paw">🐾</div><i>In loving memory of</i><h2>${esc(g.name)}</h2>
    <div>${g.lady ? '👵 Cat lady' : g.sex === 'male' ? '♂ Boy' : '♀ Girl'} · aged ${ageText(g.months)}</div>
    <div class="g-cause">Passed from ${esc(g.cause)}</div>
    ${g.motherOf?.length ? `<div>Mother of ${g.motherOf.map(esc).join(', ')}</div>` : ''}
    <div class="g-day">Laid to rest on day ${g.day}</div>${g.flower ? '<div class="g-day">🌹 Your rose is here</div>' : ''}`;
  $('grave-respect').classList.toggle('hidden', !G.spook.canRespect(g));
}
/** by day: leave a rose, which stays until the next morning (and see spook.js for full moons) */
function payRespects(g) {
  if (!g || !G.spook.canRespect(g)) return;
  if (isGuest()) { sendAct({ a: 'respect', i: G.graves.list.indexOf(g) }); return; }
  G.graves.setFlower(g, G.day);
  chime();
  toast(`🌹 You leave a rose and spend a quiet moment with ${g.name}${G.spook.fullTonight ? ' · the moon will be full tonight…' : ''}`, 'good');
  saveGame();
}
$('grave-respect').onclick = () => { const g = graveOpen; closeGrave(); payRespects(g); };
function closeGrave() { graveOpen = null; closePanelEl('grave'); }
$('grave-close').onclick = closeGrave;
const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

function greek(n, w = [40, 100]) { let s = ''; for (let i = 0; i < n; i++) s += `<span style="width:${rnd(w[0], w[1]) | 0}%"></span>`; return s; }
function openPaper() {
  const p = G.papers.top; if (!p) return;
  paperOpen = p; rustle(0.25, 0.5); openPanel('paper');
  const d = gameDate(G.startDate, p.day);
  const old = G.day - p.day;
  $('paper-date').textContent = `${fmtDate(d)} · Day ${p.day}${old > 0 ? ` (${old} day${old > 1 ? 's' : ''} old)` : ''}`;
  $('paper-head').textContent = headlineFor(p.day);
  $('paper-cols').innerHTML = `<div class="col"><div class="photo">${['🐈', '🐱', '😺', '🐈‍⬛', '😸'][p.day % 5]}</div>${greek(9)}</div><div class="col">${greek(16)}</div><div class="col">${greek(6)}<div class="sub"></div>${greek(9)}</div>`;
  $('paper-count').textContent = G.papers.stack.length > 1 ? `${G.papers.stack.length - 1} more on the doorstep` : '';
}
function closePaper() { paperOpen = null; closePanelEl('paper'); }
$('paper-back').onclick = () => { rustle(); closePaper(); };
$('paper-bin').onclick = () => { if (isGuest()) sendAct({ a: 'paper' }); G.papers.take(); rustle(0.2, 0.25); toast('Newspaper recycled ♻️'); closePaper(); };

// ------------------------------------------------------------------ map
function toggleMap() {
  G.map = !G.map;
  G.world.hideInMap.forEach((o) => (o.visible = !G.map));
  G.cats.forEach((c) => (c.mapDot.visible = G.map));
  $('crosshair').classList.toggle('hidden', G.map); $('prompt').classList.add('hidden');
  if (G.map) { if (locked && !lockFail) document.exitPointerLock(); toast('Map: click a cat to see their card. Press M to return.'); playerMarker.visible = true; }
  else { reqLock(); playerMarker.visible = false; }
}
function mapClick(e) {
  const v = new THREE.Vector3((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1, 0).unproject(mapCam);
  let best = null, bd = 1.0;
  for (const c of G.cats) { const d = Math.hypot(c.x - v.x, c.z - v.z); if (d < bd) { bd = d; best = c; } }
  if (best) openCard(best);
}
const playerMarker = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.0, 4), new THREE.MeshBasicMaterial({ color: 0xff3d7f }));
playerMarker.visible = false; playerMarker.position.y = 5; scene.add(playerMarker);

// ------------------------------------------------------------------ time
function updateTime(dt) {
  G.t += dt;
  const hourAbs = Math.floor(G.t / HOUR);
  if (hourAbs !== G.hourAbs) {
    const prev = G.hourAbs ?? hourAbs - 1; G.hourAbs = hourAbs;
    for (let h = prev + 1; h <= hourAbs; h++) {
      G.hour = h % 24;
      G.isNight = G.hour < 6 || G.hour >= 21;
      if (G.hour === 0) { G.day++; }
      if (G.hour === 6) dailyTick();
      if (G.hour === 21 && !G.spook?.night) toast('🌙 Night falls. Leave a door open and the cats may go out to explore…');
      for (const c of G.cats) c.hourly();
    }
  }
  G.hour = hourAbs % 24;
  G.isNight = G.hour < 6 || G.hour >= 21;
  const hr = (G.t / HOUR) % 24;
  const f = clamp(Math.sin(((hr - 6) / 24) * Math.PI * 2) * 1.6 + 0.35, 0.04, 1);
  G.world.setDaylight({ hemi, sun, scene, hr, f, phase: moonPhase(G.day, hr) });
}
function dailyTick() {
  const alive = G.cats.filter((c) => !c.dead).length;
  G.bag = alive;
  G.papers.deliver(G.day);
  G.cats.forEach((c) => c.daily());
  G.critters.daily();
  toast(`☀️ Day ${G.day} — kibble bag refilled with ${alive} portion${alive === 1 ? '' : 's'} (one per cat) · 📰 the paper's here`, 'good');
  if (isFullMoon(G.day)) toast('🌕 There will be a full moon tonight');
  saveGame();
}

// ------------------------------------------------------------------ player
function movePlayer(dt) {
  const P = G.player;
  let fw = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  let st = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  let sp = (keys.ShiftLeft || keys.ShiftRight ? 4.4 : 2.7);
  if (stick.x || stick.y) {
    if (G.seat && Math.hypot(stick.x, stick.y) > 0.5 && !panelOpen()) standUp();
    const m = Math.hypot(stick.x, stick.y);
    fw = stick.y / m; st = stick.x / m; sp = stick.run ? 4.4 : 2.7 * Math.min(1, m * 1.25);   // tilt = speed
  }
  const moving = (fw || st) && !panelOpen() && !G.map && !G.seat;
  if (moving) {
    const l = Math.hypot(fw, st), sx = Math.sin(P.yaw), cz = Math.cos(P.yaw);
    P.pos.x += (-sx * fw + cz * st) / l * sp * dt;
    P.pos.z += (-cz * fw - sx * st) / l * sp * dt;
    G.world.collide(P.pos, 0.3, false);
    P.bob += dt * sp * 2.4;
  }
  P.eye.set(P.pos.x, G.seat ? G.seat.y + 0.68 : 1.55 + (moving ? Math.sin(P.bob) * 0.025 : 0), P.pos.z);
  camera.position.copy(P.eye);
  const sh = G.spook?.shake ?? 0;   // a full-moon cat got your ankle
  camera.rotation.set(P.pitch + Math.sin(sh * 60) * sh * 0.05, P.yaw, Math.sin(sh * 47) * sh * 0.09, 'YXZ');
  playerMarker.position.set(P.pos.x, 5, P.pos.z); playerMarker.rotation.y = P.yaw + Math.PI / 4;
}

function updateHeld(dt, time) {
  heldAnim = Math.max(0, heldAnim - dt * 4);
  scoopT = Math.max(0, scoopT - dt);
  const bob = Math.sin(G.player.bob) * 0.006;
  const pat = G.tool === 0 && petting;
  held.position.set(0.3 + (pat ? -0.06 : 0), -0.27 + bob + (G.map ? -1 : 0) + (pat ? -0.04 + Math.sin(time * 9) * 0.02 : 0), -0.55 + (pat ? -0.14 + Math.sin(time * 4.5) * 0.06 : 0));
  held.rotation.x = heldAnim * 0.4 + (pat ? -0.15 : 0);
  if (G.tool === 0) hand.userData.setCurl(pat ? 0.3 + Math.sin(time * 9) * 0.18 : 0.12 + Math.sin(time * 1.3) * 0.03, pat ? 0.2 : 0);
  if (G.tool === 3) heldItems[3].userData.trig.rotation.x = (mouseDown && G.water > 0 ? 0.5 : 0);
  if (G.tool === 4) heldItems[4].userData.heart.rotation.y = time * 2;
  if (G.tool === 5) heldItems[5].userData.load.visible = scoopT > 0;
}

function updateTargeting() {
  const prompt = $('prompt'), ch = $('crosshair');
  if (G.map || panelOpen() || G.paused) { prompt.classList.add('hidden'); return; }
  if (G.cat) { const m = catPrompt(); prompt.innerHTML = touchUI?.on ? touchText(m) : m; prompt.classList.toggle('hidden', !m); return; }
  let c = catAlongRay(3.6);
  if (c && G.seat && lookedAtTV()) c = null;
  if (c && lookedAtGift()) c = null;   // the proud hunter sits right behind it
  let msg = '';
  const kid = lookedAtKid(9);
  if (kid && G.people.kid.state !== 'cross' && G.people.kid.state !== 'off') msg = `🦹 <b>Kitnapper</b>${kid.name ? ` · ${kid.state === 'run' ? 'has' : 'after'} ${esc(kid.name)}` : ''} · ${G.tool === 3 ? 'get close and hold click to spray!' : 'scare them off with the spray bottle (4)'}`;
  else if (c) {
    const tag = `${c.name}${c.dead ? ' 🪦' : ''}`;
    if (c === G.carried) msg = `Holding <b>${tag}</b> · hold click to pat · [Q] put down where you look`;
    else if (c.dead) msg = `<b>${tag}</b> · [E] open card to lay to rest`;
    else if (G.tool === 0) msg = `Hold click to pat <b>${tag}</b> · [E] details · [Q] pick up · [C] play as them`;
    else if (G.tool === 1) msg = c.hunger >= 8 ? `Click to hand-feed <b>${tag}</b>` : `${tag} isn't hungry`;
    else if (G.tool === 2) msg = c.sick ? `Click to give <b>${tag}</b> medicine` : `${tag} isn't sick · [E] details`;
    else if (G.tool === 3) msg = c.fighting ? `Spray <b>${tag}</b> to stop the fight!` : `Hold click to spray (cats don't like it)`;
    else if (G.tool === 4) msg = G.matchSel ? (G.matchSel === c ? `Pick a partner` : `Click to pair <b>${G.matchSel.name}</b> with <b>${tag}</b>`) : `Click to choose <b>${tag}</b> ${c.sex === 'male' ? '♂' : '♀'}`;
    else msg = `<b>${tag}</b> · [E] details`;
  } else {
    const door = lookedAtDoor(), g = lookedAtGrave(), poop = lookedAtPoop(), ex = G.extras.target();
    const gift = lookedAtGift();
    if (gift) msg = `🎁 A dead ${gift.kind}, a present from ${esc(gift.from)} · [E] clean it up`;
    else if (ex) msg = ex.msg;
    else if (door) msg = `[E] ${G.world.doorOpen(door) ? 'Close' : 'Open'} the ${door} door`;
    else if (poop) msg = G.tool === 5 ? 'Click to scoop the poop 💩' : '💩 Poop! Use the scoop (6) or [E]';
    else if (lookedAtPaper()) msg = `[E] Pick up the newspaper 📰${G.papers.stack.length > 1 ? ` (${G.papers.stack.length} stacked)` : ''}`;
    else if (lookedAtZombie()) msg = `🧟 <b>${esc(lookedAtZombie().name)}</b> · ${G.tool === 3 ? 'hold click to drive them back' : 'the spray bottle (4) drives them back'}`;
    else if (g) msg = `🪦 <b>${esc(g.name)}</b> · [E] read the gravestone${G.spook.canRespect(g) ? ' and pay respects' : ''}`;
    else if (G.tool === 3 && lookedAtPasser()) msg = 'Hold click to give the neighbour a soaking 💦';
    else if (lookedAtRat()) msg = `🐀 A rat! ${G.tool === 3 ? 'Hold click to chase it off' : 'Your cats will hunt it — and clean up the floor'}`;
    else if (nearPoint(G.world.bowl, 0.5, 3.5)) msg = G.tool === 1 ? `Click to fill the bowl (${G.bowl.food}/${G.bowl.max}) · bag ${G.bag}` : `[E] fill the food bowl (${G.bowl.food}/${G.bowl.max})`;
    else if (lookedAtTray()) msg = `Litter tray ${G.poops.tray.length}/${G.poops.max} · ${G.tool === 5 ? 'click' : '[E]'} to scoop`;
    else if (nearPoint(G.world.carrier, 0.6, 3.5)) msg = '[E] Adopt a new cat 🐱';
    else if (lookedAtTV()) msg = `📺 [E] ${G.tv.nextLabel()}`;
    else {
      const f = lookedAtFrame(), st = lookedAtSeat(), pl = lookedAtPlant();
      if (pl) {
        const now = G.t / DAY, grow = pl.growth < 1 ? ` · growing (${Math.round(pl.growth * 100)}%)` : '';
        msg = pl.state === 'dead' ? '🍂 The plant has died · [E] clear it away'
          : pl.state === 'empty' ? '🌱 Empty pot · [E] plant a new cutting'
          : pl.state === 'brown' ? `🥀 The plant is brown and wilting! · ${G.tool === 3 ? 'hold click to water it' : 'water it with the spray bottle (4)'}${grow}`
          : `🪴 ${G.tool === 3 ? 'Hold click to water the plant' : 'Plant · water it with the spray bottle (4)'} · last watered ${daysAgo(now - pl.watered)}${grow}`;
      }
      else if (f) msg = f.has ? '🖼️ [E] Change the photo · [R] take it down' : '🖼️ [E] Put one of your photos in this frame';
      else if (st) msg = `[E] Sit on the ${st.name}`;
      else if (G.seat && G.spook.dancing) msg = '';
      else if (G.seat) msg = 'Sitting · move or [E] to get up';
    }
  }
  prompt.innerHTML = touchUI?.on ? touchText(msg) : msg; prompt.classList.toggle('hidden', !msg);
  ch.classList.toggle('on', !!msg);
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
    else if (!c.inside) list.push([c, '🌙', 'is outside', '']);
  }
  const box = $('alerts'); box.innerHTML = '';
  { const k = G.people.kid; if (k?.name) { const d = document.createElement('div'); d.className = 'alert bad'; d.textContent = `🦹 Kitnapper ${k.state === 'run' ? 'has' : 'after'} ${k.name}!`; box.appendChild(d); } }
  for (const [k, text] of G.extras.alerts()) { const d = document.createElement('div'); d.className = 'alert ' + k; d.textContent = text; box.appendChild(d); }
  if (G.critters.rats.length) { const d = document.createElement('div'); d.className = 'alert bad'; d.textContent = `🐀 ${G.critters.rats.length} rat${G.critters.rats.length > 1 ? 's' : ''} in the house!`; box.appendChild(d); }
  if (G.poops.trayFull) { const d = document.createElement('div'); d.className = 'alert warn'; d.textContent = '💩 Litter tray is full'; box.appendChild(d); }
  for (const [st, txt, k] of [['brown', '🥀 needs water', 'warn'], ['dead', '🍂 has died', 'bad']]) {
    const ps = G.plants.list.filter((p) => p.state === st);
    if (ps.length) { const d = document.createElement('div'); d.className = 'alert ' + k; d.textContent = ps.length === 1 ? `${txt.slice(0, 2)} The ${plantRoom(ps[0])} plant ${txt.slice(3)}` : `${txt.slice(0, 2)} ${ps.length} plants ${st === 'brown' ? 'need water' : 'have died'}`; box.appendChild(d); }
  }
  list.slice(0, 7).forEach(([c, ic, txt, k]) => {
    const d = document.createElement('div'); d.className = 'alert ' + k; d.textContent = `${ic} ${c.name} ${txt}`;
    d.onclick = () => openCard(c); box.appendChild(d);
  });
}
// ------------------------------------------------------------------ the kitnapper (see people.js)
/** into the sack: the cat leaves the house's books until it's freed, or gone for good */
function sackCat(c) {
  if (cardCat === c) closeCard();
  for (const P of [G, ...G.others]) if (P.matchSel === c) P.matchSel = null;
  if (c.fighting) endFight(c, false);
  if (c.love) { c.love.love = null; c.love = null; }
  c.releasePerch(); c.endPlay(); Object.assign(c, { jump: null, y: 0, path: [], tvAt: null, sleeping: false, ctl: null, act: 'idle', actT: 1 });
  G.cats.splice(G.cats.indexOf(c), 1); c.group.visible = false;
}
function unsackCat(c, x, z) {
  Object.assign(c, { x, z, y: 0, prev: { x, z }, act: 'idle' }); c.group.visible = true;
  G.cats.push(c); c.scare(2, x + 0.3, z); spawnIcon(c, '💗', 0.3);
}
/** a good fright for the kitnapper does the whole house good */
function catsRejoice() {
  for (const c of [...G.cats]) {
    if (c.dead) continue;
    Object.assign(c, { health: 100, hunger: 0, energy: 10, stress: 0, affection: 100, sick: false, injured: false, hungry: false });
    spawnIcon(c, '💗', 0.26);
  }
  chime(); toast('💗 Your hero! All your cats are healthy, full, rested and happy', 'good');
  saveGame();
}
/** the report waits until the TV is on and somebody is in the house to see it */
function breakingNews(guest) {
  if (guest || !G.people.news || !G.tv.on || G.tv.rep >= 0 || G.tv.staticT > 0) return;
  if (![G.cat ?? G.player.pos, ...G.others.map((o) => o.pos)].some((p) => G.world.inHouse(p.x, p.z))) return;
  if (G.tv.report()) { worldTick = true; toast('📺 Breaking news on the TV!'); worldTick = false; }
}
function updateHud() {
  const hh = String(G.hour).padStart(2, '0'), mm = String(Math.floor(((G.t / HOUR) % 1) * 6) * 10).padStart(2, '0');
  $('clock').textContent = `${G.isNight ? moonIcon(G.day, (G.t / HOUR) % 24) : '☀️'} Day ${G.day} · ${hh}:${mm}`;
  const alive = G.cats.filter((c) => !c.dead).length;
  G.stats.high = Math.max(G.stats.high, alive);
  G.cats.forEach((c) => { if (!c.dead) G.stats.oldest = Math.max(G.stats.oldest, c.age); });
  $('catcount').textContent = `🐱 ${alive}`;
  $('food').textContent = `🥣 Bowl ${G.bowl.food}/${G.bowl.max} · Bag ${G.bag}`;
  $('litter').textContent = `💩 Tray ${G.poops.tray.length}/${G.poops.max}${G.poops.floor.length ? ` · ${G.poops.floor.length} on floor` : ''}`;
  const me = G.cat;
  $('water').textContent = me ? `🐾 ${me.name} · ❤️ ${Math.max(0, Math.round(me.health))} · 🍖 ${Math.round(clamp(1 - me.hunger / 36, 0, 1) * 100)}% · ⚡ ${Math.round(clamp(me.energy / 10, 0, 1) * 100)}%` : `💧 ${Math.round(G.water)}%`;
}

// ------------------------------------------------------------------ playing as a cat (see catplay.js)
// G.cat is the cat I'm playing; G.player is then the old lady, minding the house on her own.
// Host: moves the cat itself. Co-op guest: sends the steering and the actions, and the host moves the cat.
const catCam = new CatCam(G, camera);
const CAT_ACTS = [
  { icon: '😾', name: 'Fight', do: 'fight' }, { icon: '💞', name: 'Mate', do: 'mate' }, { icon: '💩', name: 'Poop', do: 'poop' },
  { icon: '💤', name: 'Sleep', do: 'sleep' }, { icon: '🧶', name: 'Play', do: 'play' }, { icon: '😺', name: 'Meow', do: 'meow' },
];
const catBar = document.createElement('div'); catBar.style.display = 'contents'; catBar.hidden = true; $('toolbar').appendChild(catBar);
CAT_ACTS.forEach((t, i) => {
  const d = document.createElement('div'); d.className = 'slot'; d.innerHTML = `<i>${i + 1}</i>${t.icon}<span>${t.name}</span>`;
  d.onclick = () => catKey(i); catBar.appendChild(d); t.el = d;
});
function showCatBar(on) {
  TOOLS.forEach((t) => (t.el.style.display = on ? 'none' : '')); CAT_ACTS.forEach((t) => (t.el.style.display = on ? '' : 'none')); catBar.hidden = !on;
  held.visible = !on && !G.carried; $('crosshair').style.display = on ? 'none' : '';
  const L = $('t-lift'); if (L) L.innerHTML = on ? '⤴️<span>Jump</span>' : '🐱<span>Lift</span>';
}
showCatBar(false);

const ladyAI = new LadyAI({
  G, toast, guest: isGuest,
  icon: (ch) => { const P = G.player; spawnIcon({ id: 0, x: P.pos.x, y: 1.2, z: P.pos.z, size: 1 }, ch, 0.3); },
  fillBowl() {
    if (isGuest()) { sendAct({ a: 'bowl' }); return; }
    if (G.bag > 0 && G.bowl.food < G.bowl.max) { G.bag--; G.bowl.food++; G.world.setBowl(G.bowl.food); }
  },
  scoopFloor(p) { if (isGuest()) sendAct({ a: 'scoop' }); else G.poops.removeFloor(p); },
  scoopTray() { if (isGuest()) sendAct({ a: 'scoop' }); else G.poops.removeTray(); },
  pressTV() { if (isGuest()) sendAct({ a: 'tv' }); else G.tv.press(); },
  cleanMess(m) { G.extras.clean(m, true); },
  setDoor(n, open) { if (isGuest()) { if (G.world.doorOpen(n) !== open) sendAct({ a: 'door', n }); G.world.setDoor(n, open); } else { G.world.setDoor(n, open); thud(open ? 160 : 120, 0.2); } },
  caught() {
    const c = G.cat, L = G.lady.name; if (!c) return;
    leaveCat(`👵 Gotcha! ${L} scoops up ${c.name} — you're ${L} again`, 'warn');
    if (isGuest()) sendAct({ a: 'pick', cat: c.id, force: 1 }); else pickUpCat(c, true);
  },
  hit(car) {
    const P = G.player, L = G.lady;
    thud(70, 0.6); hiss(0.2, 0.2); G.seat = null;
    P.dead = true; P.angry = false; ladyAI.reset(); P.pos.set(clamp(P.pos.x + car.dir * 1.6, -15, 15), 0, car.z < 15 ? 11.0 : 18.9);
    L.day = G.day;
    toast(`🚗 ${L.name} was hit by a car… she's gone. Lay her to rest (E beside her), then adopt a new cat lady at the carrier box in the living room`, 'bad');
    saveGame();
  },
});

/** become this cat */
function playAsCat(c) {
  if (!c || G.cat) return;
  if (c.dead) return;
  if (c.fighting || c.love || c.jump || c.ctl) { toast(`${c.name} is busy — try again in a moment`, 'warn'); return; }
  if (G.carried === c && isGuest()) { sendAct({ a: 'drop' }); }
  else if (G.carried) putDownCat();
  closePanels();
  if (isGuest()) sendAct({ a: 'be', cat: c.id }); else takeCat(c, 'h');
  enterCat(c);
  toast(`🐾 You are ${c.name}! WASD walk · Shift run · Space jump · E use · click to swipe. Look at ${G.lady.name} up close to be her again`, 'good');
}
/** the local half: camera, toolbar, and the old lady starts looking after herself */
function enterCat(c) {
  const P = G.player;
  G.cat = c; G.matchSel = null; petting = null; mouseDown = false;
  if (!P.avatar) { P.avatar = makeAvatar(ladyLabel(), isGuest() ? LADY_GREEN : LADY_LOOKS[G.lady.look % LADY_LOOKS.length], 7 + G.lady.look * 5); P.seen = false; }
  P.npc = true; ladyAI.begin(); catCam.start(c); showCatBar(true);
}
/** host: a player ('h' me, 'g' my guest) takes hold of a cat */
function takeCat(c, owner) {
  if (c.act === 'lap' || c.act === 'toLap') c.leaveLap(); else c.endPlay();
  if (c.sleeping) { c.sleeping = false; if (c.act === 'asleep' || c.act === 'goSleep') c.act = 'idle'; }
  c.tvAt = null; c.path = []; c.ctl = { owner, mx: 0, mz: 0, run: false };
}
function dropCat(c) { if (!c) return; c.ctl = null; c.group.visible = true; if (c.act === 'ctl') { c.act = 'idle'; c.idlePose = 'sit'; c.actT = 2; } }
/** back to the old lady */
function leaveCat(msg, kind = '') {
  const c = G.cat, P = G.player; if (!c) return;
  if (isGuest()) { sendAct({ a: 'unbe' }); c.group.visible = true; } else dropCat(c);
  G.cat = null; P.npc = false; P.angry = false; P.avatar?.dispose(); P.avatar = null; P.tool = 0;
  ladyAI.reset(); showCatBar(false); showHeld();
  P.pitch = clamp(P.pitch, -0.6, 0.3);
  if (msg) toast(msg, kind);
}
/** forget all of it (new game, title screen) */
function resetCatPlay() {
  G.cats.forEach((c) => (c.ctl = null));
  const P = G.player; P.avatar?.dispose(); P.avatar = null; P.npc = P.dead = P.angry = false;
  G.cat = null; G.lady = { name: LADY_NAMES[0], look: 0, gone: 0 }; ladyAI.reset(); showCatBar(false);
}
/** a gravestone for an old lady; she lies among the cats */
function buryLady(L) {
  const g = G.graves.add({ id: getNextId(), lady: true, look: L.look | 0, name: String(L.name).slice(0, 16), sex: 'female', months: 12 * (71 + (String(L.name).length * 7) % 19), cause: 'a car accident', day: L.day || G.day });
  setNextId(getNextId() + 1); addGraveCollider(g);
  saveGame();
}
const ladyLabel = () => (G.net && playerName() !== 'Player' ? playerName() : G.lady.name);
function layLadyToRest(quiet = false) {
  const L = G.lady, P = G.player; if (!P.dead || L.buried) return;
  L.buried = true; P.avatar.g.visible = false; P.pos.set(0, 0, -60);
  if (isGuest()) sendAct({ a: 'buryLady', L: { name: ladyLabel(), look: L.look, day: L.day } }); else buryLady({ ...L, name: ladyLabel() });
  if (!quiet) toast(`${L.name} was laid to rest in the garden 🕊️ — adopt a new cat lady at the carrier box in the living room`, 'good');
  saveGame();
}
function adoptLady() {
  const P = G.player, S = G.world.spawn; if (!P.dead) return;
  layLadyToRest(true);
  const n = (G.lady.gone ?? 0) + 1;
  G.lady = { name: LADY_NAMES[n % LADY_NAMES.length], look: n % LADY_LOOKS.length, gone: n };
  P.dead = false; P.pos.set(S.x - 0.6, 0, S.z); P.yaw = S.yaw; P.pitch = -0.08; G.seat = null;
  leaveCat(`📦 You adopted a cat lady! Welcome home, ${G.lady.name} 👵`, 'good'); chime();
  saveGame();
}
/** the cat I was playing has died */
function catLost() {
  const c = G.cat, L = G.lady.name, taken = !c.dead;
  if (!G.player.dead) { leaveCat(taken ? `🦹 ${c.name} is in the sack! You're ${L} again — grab the spray bottle (4) and get after them!` : `🪦 ${c.name} is gone… you're ${L} again`, 'bad'); return; }
  const next = G.cats.filter((o) => !o.dead && !o.ctl).sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z))[0];
  if (!next) { toast('The house is empty… but word gets around, and someone new moves in', 'warn'); adoptLady(); return; }
  if (isGuest()) { sendAct({ a: 'unbe' }); sendAct({ a: 'be', cat: next.id }); } else { dropCat(c); if (next.fighting) endFight(next, false); next.love = null; takeCat(next, 'h'); }
  c.group.visible = true; G.cat = next; catCam.start(next);
  toast(`🐾 You are ${next.name} now`, 'warn');
}

/** carry out something the cat does (on the host; R is set when it's the guest's cat) */
function doCat(c, what, n) {
  const W = G.world, k = c.ctl; if (!k || c.dead) return;
  if (what === 'meow') { meow(c.pitch(), 0.5, c.age < 2 ? 0.7 : 1); spawnIcon(c, '🎵'); return; }
  if (c.jump || c.act === 'carried') return;
  if (what === 'sleep') {
    if (c.sleeping) { if (c.energy <= 1.5) toast(`${c.name} is too tired to get up yet`); c.stirAwake(); return; }
    if (c.fighting || c.love || c.act === 'poop' || c.act === 'eat') return;
    c.fallAsleep(); toast(`${c.name} curls up for a nap 💤 · move to get up`); return;
  }
  if (what === 'fight') {
    k.swipeT = 0.35; hiss(0.25, 0.25);
    const o = c.partner;
    if (c.fighting && o) {   // land one: a few good swipes and they've had enough
      dust((c.x + o.x) / 2, (c.z + o.z) / 2);
      if (o.undead) return;
      o.health = Math.max(1, o.health - 1.2); k.hits = (k.hits ?? 0) + 1;
      if (k.hits >= 6) { k.hits = 0; endFight(c, false); o.scare(3, c.x, c.z); toast(`${c.name} won! ${o.name} runs off`, 'good'); }
      return;
    }
    const t = nearCat(G, c); if (!t || c.act !== 'ctl') return;
    if (t.fighting) return;
    for (const [x, y] of [[c, t], [t, c]]) { x.endPlay(); x.wake(true); if (x !== c) { x.love = null; x.leavePerch(); } x.jump = null; x.y = 0; x.path = []; x.fighting = true; x.partner = y; x.fx = x.fz = undefined; x.act = 'fight'; x.fightT = 14; x.stress = Math.max(x.stress, 5); }
    k.hits = 0; hiss(0.5, 0.8); toast(`💢 ${c.name} vs ${t.name}! Keep clicking to swipe · run away to break it off`, 'bad');
    return;
  }
  if (c.fighting || c.love || c.sleeping) return;
  if (what === 'jump') {
    if (c.act !== 'ctl' && c.act !== 'perched' && c.act !== 'lap') return;
    if (c.act === 'lap') { c.leaveLap(); return; }
    const st = !remoteCtx && G.seat;   // she's sitting down: her lap is the best seat in the house
    if (st && G.lapCat?.act === 'toLap') G.lapCat.leaveLap();   // first come, first served
    if (st && catTarget(G, c, n ?? 0)?.kind === 'lady' && !G.lapCat && c.act === 'ctl' && Math.hypot(st.x - c.x, st.z - c.z) < 1.3) { const s = c.lapSpots(); G.lapCat = c; c.lapFrom = { x: c.x, z: c.z }; c.startJump(s.lap.x, s.lap.y, s.lap.z, 'lap', 0.25); return; }
    const t = jumpTarget(G, c, n ?? c.yaw + Math.PI);
    if (t?.perch) { c.releasePerch(); c.perch = t.perch; t.perch.occ = c; c.startJump(t.perch.x, t.perch.y, t.perch.z, 'perched'); return; }
    if (t?.win) { const w = t.win; c.releasePerch(); c.win = c.inside ? { ...w, in: w.out } : w; c.startJump(w.x, w.sill + 0.02, w.z, 'winSill', 0.3); return; }
    if (c.perch) { c.leavePerch(); return; }
    // just a hop
    const q = { x: c.x + Math.sin(c.yaw) * 0.55, z: c.z + Math.cos(c.yaw) * 0.55 }, ok = c.steering && W.free(q, 0.2) && W.inHouse(q.x, q.z) === c.inside && !(c.x < -10 || c.x > 10);
    c.startJump(ok ? q.x : c.x, 0, ok ? q.z : c.z, 'idle', 0.4); return;
  }
  if (c.act !== 'ctl') { if (c.perch) toast('Hop down first (Space)'); return; }
  if (what === 'bowl') {
    if (G.bowl.food <= 0) { toast('The bowl is empty… meow at someone about it 🥣'); return; }
    if (c.hunger < 5) { toast(`${c.name} is full`); return; }
    c.yaw = Math.atan2(W.bowl.x - c.x, W.bowl.z - c.z); c.act = 'eat'; c.eatT = 3; return;
  }
  if (what === 'poop' || what === 'tray') {
    if (G.time < (k.poopAt ?? 0)) { toast(`${c.name} doesn't need to go right now`); return; }
    k.poopAt = G.time + 30;
    if (what === 'tray' && !G.poops.trayFull) { const t = W.tray; c.startJump(t.x, t.y - 0.02, t.z, 'trayPoop', 0.15); return; }
    c.startPoop(false); return;
  }
  if (what === 'mate') {
    const t = nearCat(G, c, 1.6, (o) => !canBreed(c, o)) ?? nearCat(G, c, 1.6);
    if (!t) { toast('Get closer to another cat first 💞'); return; }
    if (t.fighting || t.ctl || t.jump) { toast(`${t.name} is busy`); return; }
    breed(c, t); return;
  }
  if (what === 'play') { if (!startPlay(c)) toast('Nobody nearby wants to play right now'); return; }
}
/** me, as a cat: do it here, or ask the host to */
function catDo(what, n) {
  const c = G.cat; if (!c) return;
  if (isGuest()) { if (what === 'meow') meow(c.pitch(), 0.5); sendAct({ a: 'cat', do: what, n }); } else doCat(c, what, n);
}
function catKey(i) { if (!G.cat || G.paused || panelOpen() || !G.playing) return; const a = CAT_ACTS[i].do; if (a === 'fight') catSwipe(); else catDo(a); }
/** claws out: the old lady if she's in reach, otherwise the nearest cat */
function catSwipe() {
  const c = G.cat, P = G.player; if (!c || c.dead || c.sleeping || c.jump) return;
  if (G.time < (catSwipe.at ?? 0)) return; catSwipe.at = G.time + 0.28;
  const d = Math.hypot(P.pos.x - c.x, P.pos.z - c.z), t = catTarget(G, c, catCam.yaw);
  if (!P.dead && !c.fighting && !c.perch && d < 1.05 && (t?.kind === 'lady' || !nearCat(G, c, 0.9))) {
    if (c.ctl) c.ctl.swipeT = 0.35; else sendAct({ a: 'cat', do: 'swipe' });
    ladyAI.scratched(); return;
  }
  catDo('fight');
}
function catInteract() {
  const c = G.cat, t = catTarget(G, c, catCam.yaw); if (c.sleeping) return;
  const thing = G.extras.catThing(c); if (thing && (!t || t.kind === 'lady')) { thing.use(); return; }
  if (!t) return;
  switch (t.kind) {
    case 'lady': leaveCat(`👵 You're ${G.lady.name} again`, 'good'); break;
    case 'body': layLadyToRest(); break;
    case 'carrier': adoptLady(); break;
    case 'door': if (isGuest()) sendAct({ a: 'door', n: t.n }); else toggleDoor(t.n); break;
    case 'deadCat': layToRest(t.cat); break;
    default: catDo(t.kind);
  }
}
function catPrompt() {
  const c = G.cat, L = esc(G.lady.name);
  if (c.sleeping) return `💤 ${esc(c.name)} is asleep · ${c.energy <= 1.5 ? 'too tired to get up yet' : 'move to wake up'}`;
  if (c.fighting) return '💢 Click to swipe · run away to break it off';
  const t = catTarget(G, c, catCam.yaw), at = c.act === 'ctl' || !c.ctl;
  const thing = G.extras.catThing(c);
  if (thing && (!t || t.kind === 'lady')) return thing.msg;
  if (t?.kind === 'lady') return `👵 <b>${L}</b>${ladyAI.angry ? ' is after you!' : ''} · [E] be ${L} again · click to scratch her${G.seat && G.lapCat?.act !== 'lap' && !isGuest() ? ' · [Space] sit on her lap' : ''}`;
  if (t?.kind === 'body') return `🪦 <b>${L}</b> · [E] lay her to rest`;
  if (t?.kind === 'carrier') return '📦 [E] Adopt a cat lady 👵';
  if (t?.kind === 'bowl') return `[E] Eat (${G.bowl.food}/${G.bowl.max} in the bowl)`;
  if (t?.kind === 'tray') return G.poops.trayFull ? 'The litter tray is full · [E] go next to it' : '[E] Use the litter tray';
  if (t?.kind === 'door') return `[E] Push the ${t.n} door ${G.world.doorOpen(t.n) ? 'shut' : 'open'}`;
  if (t?.kind === 'deadCat') return `<b>${esc(t.cat.name)}</b> 🪦 · [E] lay to rest`;
  const j = at || c.perch ? jumpTarget(G, c, catCam.yaw) : null;
  if (j?.win) return `[Space] Climb ${c.inside ? 'out of' : 'in through'} the window`;
  if (j?.perch) return '[Space] Jump up';
  if (G.people.kid?.name === c.name && G.people.kid.state === 'stalk') return '🦹 The kitnapper is after you! Run indoors!';
  if (ladyAI.angry) return `🏃 ${L} is chasing you!`;
  if (c.needPoop) return '💩 You need to go · find the litter tray, or press 3';
  if (c.hungry) return '🍖 You\'re hungry · find the bowl in the kitchen';
  return c.perch ? '[Space] Hop down' : '';
}
/** every frame while I'm a cat */
function updateCatPlay(dt) {
  const c = G.cat;
  if (!G.cats.includes(c) || c.dead) { catLost(); return; }
  let fw = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0), st = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0), run = !!(keys.ShiftLeft || keys.ShiftRight);
  if (stick.x || stick.y) { fw = stick.y; st = stick.x; run = stick.run; }
  if (panelOpen() || G.map) fw = st = 0;
  const l = Math.max(1, Math.hypot(fw, st)), s = Math.sin(catCam.yaw), k = Math.cos(catCam.yaw);
  const mx = (-s * fw + k * st) / l, mz = (-k * fw - s * st) / l;
  if (isGuest()) G.catMove = [+mx.toFixed(2), +mz.toFixed(2), run ? 1 : 0]; else if (c.ctl) Object.assign(c.ctl, { mx, mz, run });
  ladyAI.update(dt, c);
  if (G.cat) G.player.angry = ladyAI.angry;
}
function placeCamera(dt) {
  if (!G.cat) return;
  catCam.update(dt, G.cat);
  playerMarker.position.set(G.cat.x, 5, G.cat.z); playerMarker.rotation.y = catCam.yaw + Math.PI / 4;
}

// ------------------------------------------------------------------ main loop
let lastT = performance.now(), sprayHitT = 0, plantSprayT = 0, saveT = 20;
function frame(now) {
  const dt = Math.max(0, Math.min((now - lastT) / 1000, 0.05)); lastT = now;   // never step backwards
  if (G.world) {
    const guest = isGuest();
    if (G.playing && !G.paused) {
      G.time += dt;
      if (guest) guestTime(dt);
      else { worldTick = true; updateTime(dt); worldTick = false; }
      if (G.cat) updateCatPlay(dt);
      if (!G.cat) movePlayer(dt);
      G.world.updateDoors(dt);
      petting = null;
      let sprayCat = null;
      if (locked && mouseDown && !panelOpen() && !G.map && !G.cat) {
        if (G.tool === 0) {
          const c = catAlongRay(3.0);
          if (c && !c.dead) { if (!guest) c.pat(dt); petting = c; }   // a guest's pats are sent to the host
        } else if (G.tool === 3 && G.water > 0) {
          emitSpray(dt); G.water = Math.max(0, G.water - 22 * dt); spray(true);
          sprayHitT -= dt;
          const kid = lookedAtKid();
          if (kid) { sprayCat = { id: KID_ID }; if (!guest) { worldTick = true; G.people.sprayed(); worldTick = false; } }
          const tm = !guest && !kid && G.extras.kid; if (tm && nearPoint({ x: tm.x, y: 0.7, z: tm.z }, 0.45, 3.6)) G.extras.sprayKid();
          const c = kid ? null : catAlongRay(4.2, 0.12);
          const zo = c || kid ? null : lookedAtZombie(4.2);
          if (zo) sprayCat = zo;
          if (!kid && !c && !zo) {
            const who = lookedAtPasser(), rat = who ? null : lookedAtRat();
            if (who) { sprayCat = { id: PASSER_ID - who.id }; if (!guest) { worldTick = true; G.people.splash(who, G.player.pos.x); worldTick = false; } }
            if (rat) { sprayCat = { id: RAT_SPRAY - rat.id }; if (!guest) G.critters.spook(rat, G.player.pos.x, G.player.pos.z); }
          }
          if (zo && !guest && sprayHitT <= 0) { sprayHitT = 0.5; sprayZombie(zo); }
          if (c && !c.dead) sprayCat = c;
          if (c && !c.dead && sprayHitT <= 0 && !guest) { sprayHitT = 0.5; sprayHit(c); }
          // a good spritz waters a plant
          const pl = c || kid ? null : lookedAtPlant();
          if (pl && (pl.state === 'ok' || pl.state === 'brown')) {
            plantSprayT += dt;
            if (plantSprayT >= 0.5) { plantSprayT = -1e9; if (guest) sendAct({ a: 'water', i: pl.i }); else waterPlant(pl); }   // once per press
          }
        } else spray(false);
      } else { spray(false); G.water = Math.min(100, G.water + 6 * dt); }
      if (!(G.tool === 3 && mouseDown)) spray(false);
      purr(!!petting);
      if (guest) {
        for (const c of G.cats) c.puppet(dt);
        G.carried = G.cats.find((c) => c.cb === 'g' && c.act === 'carried') ?? null;   // the host put a cat in my arms
        held.visible = !G.carried;
        guestSend(dt, petting, sprayCat);
      } else {
        worldTick = true;
        for (const c of G.cats) c.update(dt);
        worldTick = false;
        hostRemoteHolds(dt);
      }
      if (G.carried && G.carried.act !== 'carried') { G.carried = null; held.visible = true; }   // died, sprayed...
      G.extras.update(dt, G.time);
      worldTick = !guest; G.spook.update(dt); worldTick = false;
      worldTick = !guest;
      G.birds.update(dt, G);
      G.critters.update(dt, guest);
      G.traffic.update(dt, G, guest);
      G.people.update(dt, guest); breakingNews(guest);
      if (!G.seat && !G.cat) G.traffic.push(G.player.pos);
      worldTick = false;
      placeCamera(dt); if (G.cat) held.visible = false;
      { const P = G.cat ? new THREE.Vector3(G.cat.x, 0, G.cat.z) : G.player.pos, L = G.world.laptop, room = G.world.roomAt(P.x, P.z);
        G.laptop.update(dt, room === 'bed' && Math.hypot(P.x - L.x, P.z - L.z) < 7);
        G.tv.update(dt, P, room === 'liv'); }
      G.poops.update(G.time);
      worldTick = !guest; G.plants.update(G.t / DAY, guest ? null : onPlantChange); worldTick = false;   // the host's plants are the real ones
      updateFloaters(dt); updateSpray(dt); updateHeld(dt, G.time);
      updateTargeting(); updateAlerts(dt); updateHud(); updateMatchGlow(G.time);
      touchUI.show(!panelOpen());
      saveT -= dt; if (saveT <= 0) { saveT = 20; saveGame(); }
    }
    else { G.spook.quiet(); if (G.title) title.update(dt); }
    if (G.others.length || G.player.avatar) updateAvatars(dt);
    if (isHost()) hostSend(dt);
    gfx.render(G.map ? mapCam : camera, { map: G.map });
  }
  requestAnimationFrame(frame);
}

// ------------------------------------------------------------------ co-op (two players, peer to peer: see net.js)
// The host runs the house as usual and sends snapshots; the guest runs no cat AI, sends what they do, and never saves.
const NAME_KEY = 'catowner3d.name';
let netT = 0, netSlowT = 0, netPoseT = 0, lastSlow = {};
const playerName = () => ($('coop-name').value.trim() || localStorage.getItem(NAME_KEY) || 'Player').slice(0, 14);

/** run fn as if the guest (R) were the one playing: their aim, tool, arms and matchmaker pick */
function asRemote(R, fn, hint, quiet = false) {
  const saved = { player: G.player, carried: G.carried, tool: G.tool, matchSel: G.matchSel, seat: G.seat };
  remoteCtx = { R, hint, quiet };
  Object.assign(G, { player: R, carried: R.carried, tool: R.tool, matchSel: R.matchSel, seat: null });
  try { return fn(); } finally {
    R.carried = G.carried; R.matchSel = G.matchSel;
    Object.assign(G, saved); remoteCtx = null;
  }
}

// ---- the other player's body: a little old lady in a pastel dress with wild grey hair (host: blue, guest: green)
// (the same lady as on the title screen: src/lady.js)
function makeAvatar(name, color, seed = color === LADY_BLUE ? 11 : 23) {
  const std = (c, r = 0.8) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
  const mesh = (geo, m, x, y, z, parent) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); parent.add(o); return o; };
  const L = makeLady(color, seed);
  const tool = L.hand;   // the right hand holds the current tool
  const tools = [
    null,
    (() => { const s = mesh(new THREE.SphereGeometry(0.05, 10, 6, 0, 6.3, Math.PI / 2, Math.PI / 2), std(0x6bb7ff), 0, 0, -0.05, tool); s.rotation.x = Math.PI; return s; })(),   // kibble scoop
    mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.09, 10), std(0xffa53a, 0.3), 0, 0, -0.03, tool),   // medicine
    mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.13, 10), std(0x7fd6ff, 0.2), 0, 0.02, -0.03, tool),   // spray bottle
    mesh(new THREE.SphereGeometry(0.04, 10, 8), std(0xff4f8b, 0.3), 0, 0.12, -0.03, tool),   // matchmaker heart
    mesh(new THREE.BoxGeometry(0.08, 0.02, 0.12), std(0xf6d35c), 0, 0, -0.08, tool),   // litter scoop
  ];
  tools.forEach((t) => t && (t.visible = false));
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: nameTex(name), transparent: true, depthWrite: false, depthTest: false }));
  tag.scale.set(0.64, 0.16, 1); tag.position.y = 1.0; tag.renderOrder = 21; L.up.add(tag);
  scene.add(L.g);
  return { ...L, tools, walk: 0, last: null, dispose() { scene.remove(L.g); } };
}
/** someone else in the house: on the host it's the guest (with arms, a tool, a matchmaker pick); on the guest it's the host */
function makeOther(name, remote) {
  const P = {
    remote, name, pos: new THREE.Vector3(), eye: new THREE.Vector3(0, 1.55, 0), dir: new THREE.Vector3(0, 0, -1), yaw: 0, pitch: 0,
    tool: 0, carried: null, matchSel: null, pat: 0, spray: 0, sprayHitT: 0, avatar: makeAvatar(name, remote ? LADY_GREEN : LADY_BLUE), seen: false,
  };
  return P;
}
function setPose(P, p) {
  const [x, ey, z, yaw, pitch, fl = 0] = p;
  P.dead = fl === 1; P.npc = fl > 1; P.angry = fl === 3;
  P.pos.set(x, 0, z); P.eye.set(x, ey, z); P.yaw = yaw; P.pitch = pitch;
  P.dir.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
}
const myPose = () => { const P = G.player; return [+P.pos.x.toFixed(3), +P.eye.y.toFixed(3), +P.pos.z.toFixed(3), +P.yaw.toFixed(3), +P.pitch.toFixed(3), P.dead ? 1 : P.npc ? (P.angry ? 3 : 2) : 0]; };
function updateAvatars(dt) {
  for (const P of G.player.avatar ? [...G.others, G.player] : G.others) {
    if (P === G.player && (G.lady.buried || (P.dead && P.pos.z < -50))) { P.avatar.g.visible = false; continue; }
    const g = P.avatar.g, k = P.seen ? Math.min(1, dt * 12) : 1; P.seen = true;
    g.position.x += (P.pos.x - g.position.x) * k; g.position.z += (P.pos.z - g.position.z) * k;
    let da = P.yaw - g.rotation.y; while (da > Math.PI) da -= 6.283; while (da < -Math.PI) da += 6.283;
    g.rotation.y += da * k;
    const A = P.avatar, seated = P.eye.y < 1.35;   // a seated player's eyes are lower
    // walking: how far she moved this frame
    const moved = A.last ? Math.hypot(g.position.x - A.last.x, g.position.z - A.last.z) : 0;
    A.last = { x: g.position.x, z: g.position.z };
    const speed = dt > 0 ? moved / dt : 0, walking = speed > 0.3 && !seated;
    A.walk += dt * (walking ? 2.2 + speed * 2.4 : 0);
    const sw = walking ? Math.sin(A.walk) : 0;
    A.stand.visible = !seated; A.sit.visible = seated;
    A.up.position.y = seated ? 0.74 + (P.eye.y - 1.55) + 0.05 : 0.74;
    A.up.rotation.x = seated ? 0.08 : 0;
    A.fig.position.y = walking ? Math.abs(Math.sin(A.walk)) * 0.03 : 0;
    A.fig.rotation.z = sw * 0.04;
    A.head.rotation.x = clamp(P.pitch * 0.6, -0.5, 0.5);
    // arms: swing while walking, both forward when carrying a cat, the right one raised a little to hold a tool
    const carrying = G.cats.some((c) => c.act === 'carried' && (c.carrier === P || (isGuest() && P !== G.player && c.cb === 'h')));
    const tool = carrying ? 0 : P.tool;
    A.tools.forEach((t, i) => t && (t.visible = i === tool));
    A.arms[0].rotation.x = carrying ? 0.9 : seated ? 0.5 : sw * 0.35;
    A.arms[1].rotation.x = carrying ? 0.9 : tool ? 0.7 : seated ? 0.5 : -sw * 0.35;
    if (P.angry) { A.arms[0].rotation.x = 1.35 + sw * 0.25; A.arms[1].rotation.x = 1.35 - sw * 0.25; A.up.rotation.x = -0.18; }   // after that cat!
    A.fig.rotation.x = P.dead ? Math.PI / 2 : 0;   // flat on her back
    if (P.dead) { A.fig.position.y = 0.17; A.stand.visible = true; A.sit.visible = false; A.up.position.y = 0.74; A.up.rotation.x = 0; A.arms[0].rotation.x = A.arms[1].rotation.x = 0; }
    g.visible = !G.map && g.position.z > -40;
  }
}
function removeOthers() {
  for (const c of G.cats) if (c.ctl?.owner === 'g') dropCat(c);
  for (const P of G.others) {
    P.avatar.dispose();
    const c = P.carried;   // the guest had a cat in their arms: set it down where they stood
    if (c && c.act === 'carried' && c.carrier === P) { c.carrier = null; c.x = P.pos.x; c.z = P.pos.z; c.y = 0; c.prev = { x: c.x, z: c.z }; c.act = 'idle'; c.idlePose = 'sit'; c.actT = 2; }
  }
  G.others = [];
}

// ---- guest -> host
function sendAct(m) { G.net?.send({ t: 'act', p: myPose(), ...m }); }

function hostMsg(m) {
  let R = G.others[0];
  if (m.t === 'hello') {
    if (!R) { R = makeOther(String(m.name || 'Friend').slice(0, 14), true); G.others.push(R); }
    G.net.send({ t: 'init', name: playerName(), state: gameData() });
    lastSlow = {};
    toast(`${R.name} joined your home! 👋`, 'good'); chime();
    coopStatus(`✅ ${R.name} is here`);
    return;
  }
  if (!R) return;
  if (m.t === 'pose') { setPose(R, m.p); R.tool = m.tool; R.pat = m.pat; R.spray = m.spray; if (m.cm) { const c = G.cats.find((x) => x.ctl?.owner === 'g'); if (c) [c.ctl.mx, c.ctl.mz, c.ctl.run] = m.cm; } return; }
  if (m.t === 'bye') { guestLeft(); return; }
  if (m.t !== 'act' || !G.playing) return;
  if (m.p) setPose(R, m.p);
  const cat = m.cat ? G.cats.find((c) => c.id === m.cat) ?? null : null;
  const hint = 'cat' in m ? cat : undefined;
  switch (m.a) {
    case 'use': R.tool = m.tool; asRemote(R, primary, hint); break;
    case 'door': if (G.world.doors[m.n]) asRemote(R, () => toggleDoor(m.n)); break;
    case 'adopt': asRemote(R, adoptCat); break;
    case 'bowl': asRemote(R, () => useKibble(null), null, R.npc); break;
    case 'scoop': asRemote(R, useScoop, undefined, R.npc); break;
    case 'tv': asRemote(R, pressTV, undefined, R.npc); break;
    case 'pick': if (cat && !R.carried && cat.act !== 'carried') { if (m.force && cat.ctl?.owner === 'g') dropCat(cat); asRemote(R, () => pickUpCat(cat, !!m.force)); } break;
    case 'be': if (cat && !cat.dead && !cat.ctl && !cat.fighting && !cat.love && cat.act !== 'carried') takeCat(cat, 'g'); else G.net.send({ t: 'nocat' }); break;
    case 'unbe': dropCat(G.cats.find((x) => x.ctl?.owner === 'g')); break;
    case 'cat': { const c = G.cats.find((x) => x.ctl?.owner === 'g'); if (c) { if (m.do === 'swipe') c.ctl.swipeT = 0.35; else asRemote(R, () => doCat(c, String(m.do), m.n)); } break; }
    case 'buryLady': if (m.L) buryLady(m.L); break;
    case 'drop': if (R.carried) asRemote(R, () => putDownCat()); break;
    case 'rename': if (cat) cat.setName(String(m.name ?? '')); break;
    case 'bury': if (cat?.dead) asRemote(R, () => layToRest(cat)); break;
    case 'paper': if (G.papers.top) G.papers.take(); break;
    case 'respect': { const g = G.graves.list[m.i]; if (g) asRemote(R, () => payRespects(g)); break; }
    case 'water': { const p = G.plants.list[m.i]; if (p && (p.state === 'ok' || p.state === 'brown')) asRemote(R, () => waterPlant(p)); break; }
    case 'plant': { const p = G.plants.list[m.i]; if (p && (p.state === 'dead' || p.state === 'empty')) asRemote(R, () => usePlant(p)); break; }
  }
  netSlowT = 0;   // show the result straight away
}
/** host, every frame: the guest's held-down actions (patting, spraying) */
function hostRemoteHolds(dt) {
  for (const R of G.others) {
    if (R.carried && R.carried.act !== 'carried') R.carried = null;
    if (R.pat) { const c = G.cats.find((x) => x.id === R.pat); if (c && !c.dead && Math.hypot(c.x - R.pos.x, c.z - R.pos.z) < 3.5) c.pat(dt); }
    R.sprayHitT -= dt;
    if (R.spray && R.sprayHitT <= 0) {
      if (R.spray === KID_ID) { const k = G.people.kid; R.sprayHitT = 0.5; if (k && Math.hypot(k.x - R.pos.x, k.z - R.pos.z) < 5.5) { worldTick = true; G.people.sprayed(); worldTick = false; } continue; }
      if (R.spray <= RAT_SPRAY) { const r = G.critters.rats.find((x) => x.id === RAT_SPRAY - R.spray); if (r) G.critters.spook(r, R.pos.x, R.pos.z); continue; }
      if (R.spray <= PASSER_ID) { const p = G.people.list.find((x) => x.id === PASSER_ID - R.spray); if (p && Math.hypot(p.x - R.pos.x, p.z - R.pos.z) < 7) { worldTick = true; G.people.splash(p, R.pos.x); worldTick = false; } continue; }
      const zo = G.spook.zombies.find((x) => x.id === R.spray);
      if (zo) { R.sprayHitT = 0.5; zo.scare(4, R.pos.x, R.pos.z); continue; }
      const c = G.cats.find((x) => x.id === R.spray);
      if (c && !c.dead && Math.hypot(c.x - R.pos.x, c.z - R.pos.z) < 5) { R.sprayHitT = 0.5; asRemote(R, () => sprayHit(c)); }
    }
  }
}
function sprayZombie(z) { if (z.partner) { const c = z.partner; endFight(c, false); } z.scare(4, G.player.pos.x, G.player.pos.z); }
function sprayHit(c) {
  if (c.fighting) { endFight(c, true); toast('Fight broken up! 💦', 'good'); chime(); }
  else { c.scare(3, G.player.pos.x, G.player.pos.z); c.affection = Math.max(0, c.affection - 6); c.stress += 2; spawnIcon(c, '💦'); meow(c.pitch() * 1.4, 0.4, 0.6); }
}
/** host: snapshots ~10 times a second (the slower-changing parts twice a second) */
function hostSend(dt) {
  if (!G.net.connected || !G.others.length) { netFx = []; return; }
  netT -= dt; netSlowT -= dt;
  if (netT > 0) return;
  netT = 0.1;
  G.net.send({
    t: 'snap', time: +G.t.toFixed(2), day: G.day, paused: G.paused || !G.playing, bowl: G.bowl.food, bag: G.bag,
    doors: [G.world.doorOpen('front'), G.world.doorOpen('back')], tv: [G.tv.on, G.tv.ch, G.tv.rep >= 0 ? +G.tv.rep.toFixed(1) : -1], hp: myPose(), ht: G.tool,
    cats: G.cats.map((c) => c.netFast()), fx: netFx, z: G.spook.net(), zd: G.spook.danceNight, car: G.traffic.net(), pp: G.people.net(), cr: G.critters.net(),
  });
  netFx = [];
  if (netSlowT <= 0) {
    netSlowT = 0.5;
    G.net.send({ t: 'slow', cats: G.cats.map((c) => c.toJSON()), poops: G.poops.toJSON(), papers: G.papers.toJSON(), graves: G.graves.toJSON(), plants: G.plants.toJSON(), stats: G.stats });
  }
}
function guestLeft() {
  const n = G.others[0]?.name ?? 'Your friend';
  removeOthers();
  if (G.playing) toast(`${n} left — you carry on 🏠`, 'warn');
  coopStatus(`⏳ ${n} left · waiting for a friend…`);
}

// ---- host -> guest
function guestMsg(m) {
  if (m.t === 'init') { startGuest(m); return; }
  if (m.t === 'bye') { endGuest('The host has closed their game.'); return; }
  if (!G.playing) return;
  if (m.t === 'toast') toast(m.msg, m.kind);
  else if (m.t === 'nocat') { if (G.cat && !G.player.dead) leaveCat('That cat is busy — try again in a moment', 'warn'); }
  else if (m.t === 'snap') applySnap(m);
  else if (m.t === 'slow') applySlow(m);
}
function applySnap(m) {
  if (Math.abs(G.t - m.time) > 1.5) G.t = m.time; else G.t += (m.time - G.t) * 0.3;
  G.day = m.day;
  if (m.paused !== G.hostPaused) { G.hostPaused = m.paused; if (m.paused) toast(`${G.others[0]?.name ?? 'The host'} paused the game ⏸`); }
  if (m.bowl !== G.bowl.food) { G.bowl.food = m.bowl; G.world.setBowl(m.bowl); }
  G.bag = m.bag;
  ['front', 'back'].forEach((n, i) => { if (G.world.doorOpen(n) !== m.doors[i]) G.world.setDoor(n, m.doors[i]); });
  const [on, ch, rep = -1] = m.tv;
  if (on !== G.tv.on || (on && ch !== G.tv.ch)) {
    if (!on) G.tv.setPower(false);
    else { G.tv.ch = Math.min(ch, G.tv.channels.length - 1); if (G.tv.on) { G.tv.staticT = 0.5; G.tv.startVideo(); } else G.tv.setPower(true); }
  }
  if (on && rep >= 0 && rep < 12 && G.tv.rep < 0) { G.tv.report(); G.tv.rep = rep; }
  if (G.others[0]) { setPose(G.others[0], m.hp); G.others[0].tool = m.ht ?? 0; }
  for (const a of m.cats) G.cats.find((c) => c.id === a[0])?.applyFast(a);
  G.spook.applyNet(m.z, m.zd); G.traffic.applyNet(m.car); G.people.applyNet(m.pp); G.critters.applyNet(m.cr);
  for (const f of m.fx ?? []) {
    if (f[0] === 'i') { const c = G.cats.find((x) => x.id === f[1]); if (c) spawnIcon(c, f[2], f[3]); }
    else if (f[0] === 'd') dust(f[1], f[2]);
    else if (f[0] === 's') G.spook.struck(f[1]);
  }
}
function applySlow(m) {
  const ids = new Set(m.cats.map((d) => d.id));
  for (const c of [...G.cats]) {
    if (ids.has(c.id)) continue;
    if (cardCat === c) closeCard();
    if (G.matchSel === c) G.matchSel = null;
    c.dispose(); G.cats.splice(G.cats.indexOf(c), 1);
  }
  for (const d of m.cats) {
    const c = G.cats.find((x) => x.id === d.id);
    if (c) c.applySaved(d);
    else { const n = Cat.restore(G, d); n.mapDot.visible = G.map; G.cats.push(n); }
  }
  Object.assign(G.stats, m.stats);
  const same = (k, v) => { const j = JSON.stringify(v); if (lastSlow[k] === j) return true; lastSlow[k] = j; return false; };
  if (!same('poops', m.poops)) G.poops.load(m.poops);
  if (!same('papers', m.papers)) { G.papers.load(m.papers); if (paperOpen && !G.papers.top) closePaper(); }
  if (m.plants && !same('plants', m.plants)) G.plants.load(m.plants, G.t / DAY);
  if (!same('graves', m.graves)) { G.graves.load(m.graves); clearGraveColliders(); G.graves.list.forEach(addGraveCollider); }
}
/** guest, every frame: send where I am and what I'm holding down (~15 times a second) */
function guestSend(dt, petting, sprayCat) {
  netPoseT -= dt;
  if (netPoseT > 0 || !G.net.connected) return;
  netPoseT = 1 / 15;
  G.net.send({ t: 'pose', p: myPose(), tool: G.tool, pat: petting?.id ?? 0, spray: sprayCat?.id ?? 0, ...(G.cat ? { cm: G.catMove } : {}) });
}
function guestTime(dt) {
  if (!G.hostPaused) G.t += dt;
  G.hour = Math.floor(G.t / HOUR) % 24;
  G.isNight = G.hour < 6 || G.hour >= 21;
  const hr = (G.t / HOUR) % 24;
  G.world.setDaylight({ hemi, sun, scene, hr, f: clamp(Math.sin(((hr - 6) / 24) * Math.PI * 2) * 1.6 + 0.35, 0.04, 1), phase: moonPhase(G.day, hr) });
}

// ---- starting, leaving, status
let coopText = '';
function coopStatus(text = coopText) {
  coopText = text;
  const via = G.net?.connected && G.net.via ? ` · ${G.net.via === 'direct' ? 'direct link' : 'via relay server'}` : '';
  $('coop-status').textContent = text + via;
  $('pause-coop-status').textContent = text + via;
  $('coop-chip').classList.toggle('hidden', !G.net);
}
/** what the connection is doing, so a failure can be pinned down: meeting servers reachable and the route in use */
function coopDiag() {
  const n = G.net; if (!n?.diag) { $('coop-diag').textContent = $('joining-diag').textContent = ''; return; }
  const d = n.diag();
  const txt = `Meeting servers: Nostr ${d.relays} · MQTT ${d.brokers}${d.via ? ` · connected ${d.via === 'direct' ? 'directly' : 'through a relay server'}` : ''}`;
  $('coop-diag').textContent = txt; $('joining-diag').textContent = txt;
}
setInterval(coopDiag, 1000);
function showInvite() {
  const code = G.net.code, link = inviteLink(code);
  $('coop-chip-code').textContent = code;
  $('pause-coop').classList.remove('hidden');
  $('invite-link').value = link; $('invite-code').textContent = code;
  $('invite-row').classList.toggle('hidden', !isHost());
}
async function shareInvite() {
  if (!isHost()) return;
  const url = inviteLink(G.net.code);
  if (touchUI?.on && navigator.share) { try { await navigator.share({ title: 'Crazy Cat Lady', text: 'Come and look after the cats with me! 🐱', url }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); toast('Invite link copied — send it to a friend 🔗', 'good'); }
  catch { $('invite-link').select(); toast('Select the link and copy it', 'warn'); }
}
async function hostGame() {
  localStorage.setItem(NAME_KEY, playerName());
  const s = readSave();
  if (G.net) await leaveRoom();
  startGame(s, { lock: false });
  const code = newRoomCode();
  try {
    G.net = await openRoom('host', code, {
      onMsg: hostMsg,
      onJoin: () => coopStatus('🤝 Connecting…'),
      onLeave: guestLeft,
      onError: (e) => console.warn('co-op', e),
      onDiag: () => coopStatus(),
    });
  } catch (e) {
    console.error(e); toast('Co-op needs an internet connection — playing alone for now', 'bad'); return;
  }
  showInvite();
  coopStatus('⏳ Waiting for a friend…');
  pauseGame();   // the pause screen shows the invite link, with the mouse free to copy it
  if (document.pointerLockElement) document.exitPointerLock();
}
async function joinGame(code) {
  code = cleanCode(code);
  if (!code) { $('coop-msg').textContent = 'Type the code your friend sent you.'; return; }
  localStorage.setItem(NAME_KEY, playerName());
  if (G.net) await leaveRoom();
  showMenuPart('joining');
  $('joining-text').textContent = `Looking for game ${code}…`;
  let gaveUp = false;
  const giveUp = setTimeout(() => { gaveUp = true; if (!G.playing) { const d = G.net?.diag?.(); leaveRoom(); backToCoopMenu(`Couldn't join game ${code}. Check the code and that the host still has the game open (and its computer awake).${d ? ` Meeting servers reached from this computer: Nostr ${d.relays}, MQTT ${d.brokers}${d.relays.startsWith('0/') && d.brokers.startsWith('0/') ? ' — this network seems to block them all (some school, office and hotel networks do).' : '.'}` : ''}`); } }, 25000);
  try {
    G.net = await openRoom('guest', code, {
      onMsg: guestMsg,
      onJoin: () => { $('joining-text').textContent = 'Found it! Saying hello…'; G.net.send({ t: 'hello', name: playerName() }); },
      onLeave: () => endGuest('The host left the game.'),
      onDiag: () => coopStatus(),
      onError: (e) => console.warn('co-op', e),
    });
    G.net.giveUp = giveUp;
  } catch (e) { clearTimeout(giveUp); console.error(e); backToCoopMenu('Couldn\'t start co-op — are you online?'); }
  if (gaveUp) leaveRoom();
}
function startGuest(m) {
  clearTimeout(G.net.giveUp);
  if (G.playing) return;
  const host = makeOther(String(m.name || 'Host').slice(0, 14), false);
  startGame(m.state, { guest: true });
  G.others = [host]; G.hostPaused = false; lastSlow = {};
  showInvite();
  coopStatus(`✅ At ${host.name}'s home`);
  toast(`You're at ${host.name}'s home! Everything you do happens in their game 🐾`, 'good');
  // waiting for a click (pointer lock and sound both need one)
  pauseGame(); $('pause-title').textContent = `Joined ${host.name}'s game`; $('btn-resume').textContent = 'Start playing';
}
async function leaveRoom() {
  const n = G.net; if (!n) return;
  G.net = null;
  n.send({ t: 'bye' });
  clearTimeout(n.giveUp);
  await new Promise((r) => setTimeout(r, 150));   // let the goodbye go out
  n.close();
  removeOthers();
  $('coop-chip').classList.add('hidden'); $('pause-coop').classList.add('hidden');
}
/** guest: back to the menu (host left, or I left). My own save was never touched. */
function endGuest(msg) {
  if (!isGuest()) return;
  const wasPlaying = G.playing;
  leaveRoom();
  clearRoomFromURL();
  if (wasPlaying) {
    G.quitting = true; G.playing = false; G.paused = false; purr(false); spray(false); G.tv?.mute();
    if (document.pointerLockElement) document.exitPointerLock();
    ['hud', 'alerts', 'crosshair', 'toolbar', 'prompt'].forEach((i) => $(i).classList.add('hidden'));
    touchUI.show(false); closePanels(); $('pause').classList.add('hidden'); $('gameover').classList.add('hidden');
    resetWorld(); title.start();
  }
  backToCoopMenu(msg);
}
function showMenuPart(part) {
  $('menu').classList.remove('hidden');
  for (const id of ['menu-main', 'how', 'coop', 'joining']) $(id).classList.toggle('hidden', id !== part);
}
function backToCoopMenu(msg = '') {
  refreshMenu(); showMenuPart('coop');
  $('coop-msg').textContent = msg;
}
$('btn-coop').onclick = () => { showMenuPart('coop'); $('coop-msg').textContent = ''; };
$('coop-back').onclick = () => showMenuPart('menu-main');
$('btn-host').onclick = hostGame;
$('btn-join').onclick = () => joinGame($('coop-code').value);
$('coop-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') joinGame($('coop-code').value); });
$('joining-cancel').onclick = () => { leaveRoom(); clearRoomFromURL(); backToCoopMenu(''); };
$('invite-copy').onclick = shareInvite;
$('coop-chip').onclick = shareInvite;
$('coop-name').value = localStorage.getItem(NAME_KEY) || '';
addEventListener('pagehide', () => G.net?.send({ t: 'bye' }));

// ------------------------------------------------------------------ save / load
function saveGame() {
  if (!G.playing || !G.world || isGuest()) return;   // a co-op guest never touches their own save
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(gameData())); } catch (e) { console.warn('save failed', e); }
}
function gameData() {
  const P = G.player;
  return {
    v: 1, savedAt: Date.now(), hr: G.t / HOUR, day: G.day, bowl: G.bowl.food, bag: G.bag, water: G.water, stats: G.stats, startDate: G.startDate,
    player: { x: +P.pos.x.toFixed(2), z: +P.pos.z.toFixed(2), yaw: +P.yaw.toFixed(3), pitch: +P.pitch.toFixed(3) },
    doors: { front: G.world.doorOpen('front'), back: G.world.doorOpen('back') },
    cats: [...G.cats, ...(G.people.loot ? [G.people.loot] : [])].map((c) => c.toJSON()), nextId: getNextId(), people: G.people.toJSON(),
    poops: G.poops.toJSON(), papers: G.papers.toJSON(), graves: G.graves.toJSON(), tv: G.tv.toJSON(), plants: G.plants.toJSON(), spook: G.spook.toJSON(),
    extras: G.extras.toJSON(), critters: G.critters.toJSON(), lady: { ...G.lady, dead: !!P.dead }, playing: G.cat && !isGuest() ? G.cat.id : 0,
  };
}
function readSave() { try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); return s?.v === 1 ? s : null; } catch { return null; } }
addEventListener('pagehide', saveGame);
document.addEventListener('visibilitychange', () => { if (document.hidden) saveGame(); });

// ------------------------------------------------------------------ boot / menus
async function boot() {
  await Promise.all([loadCatTemplate(), loadPictures()]);
  G.world = await loadWorld(scene);
  G.poops = new Poops(scene, G.world);
  G.papers = new Papers(scene, G.world.paperSpot);
  G.graves = new Graves(scene, G.world.graveSlots);
  G.birds = new Birds(scene, G.world.birdbath, () => G.world.randomIn('front'));
  G.critters = new Critters({ G, scene, toast });
  G.traffic = new Traffic(scene, G.world.road);
  G.frames = new Frames(scene, G.world.frames);
  G.laptop = new Laptop(scene, G.world.laptop);
  G.tv = new TV(scene, G.world.tv);
  G.tv.onReport = () => { G.people.news = 0; };
  G.people = new People({
    G, scene, toast, take: sackCat, give: unsackCat, scaredOff: catsRejoice,
    lost(c) { G.stats.stolen = (G.stats.stolen ?? 0) + 1; c.dispose(); toast(`😿 The kitnapper got away with ${c.name}… you won't see them again`, 'bad'); saveGame(); },
  });
  G.plants = new Plants(scene, G.world.plants);
  G.extras = new Activities({
    G, scene, camera, hands: held, toast, nearPoint, isGuest, icon: spawnIcon,
    openPanel() { if (locked && !lockFail) document.exitPointerLock(); $('crosshair').classList.add('hidden'); $('prompt').classList.add('hidden'); mouseDown = false; for (const k of Object.keys(keys)) keys[k] = false; },
    closePanel() { if (G.playing && !G.map && !G.paused && !panelOpen()) { $('crosshair').classList.remove('hidden'); reqLock(); } },
  });
  G.spook = new Spook({
    G, scene, hemi, sun, isGuest, toast,
    hitGuest: (name) => netFx.push(['s', name]),
  });
  G.world.setBowl(G.bowl.food);
  selectTool(0);
  updateTime(0);
  window.__G = G; G.debug = { gfx, hold: (on) => { mouseDown = on; locked = true; }, hand, camera, movePlayer, frame: (t) => frame(t), title: () => title, openCard, layToRest, openPaper, openGrave, saveGame, playAsCat, catKey, catDo, catInteract, catSwipe, catCam, ladyAI, catTarget: () => catTarget(G, G.cat, catCam.yaw), jumpTarget: () => jumpTarget(G, G.cat, catCam.yaw), catPrompt }; // debug hook
  refreshMenu();
  title.start();
  requestAnimationFrame(frame);
  const room = roomFromURL();
  if (room) { $('coop-code').value = room; joinGame(room); }   // opened from an invite link: straight in
}
// the animated title screen (see title.js)
const title = createTitle({
  G, scene, camera, addCat, held, updateTime, updateFloaters: (dt) => updateFloaters(dt),
  setSound, soundOn: () => snd,
});
function refreshMenu() {
  showMenuPart('menu-main');
  const s = readSave();
  $('btn-continue').classList.toggle('hidden', !s);
  $('btn-play').textContent = s ? 'New game' : 'Play';
  $('btn-play').classList.toggle('primary', !s);
  if (s) $('save-info').textContent = `Saved game: day ${s.day} · ${s.cats.filter((c) => !c.dead).length} cats · ${new Date(s.savedAt).toLocaleString()}`;
  $('save-info').classList.toggle('hidden', !s);
}
function resetWorld() {
  removeOthers(); resetCatPlay();
  G.cats.forEach((c) => c.dispose()); G.cats = [];
  G.seat = null; G.lapCat = null; G.carried = null; held.visible = true;
  for (const p of G.world.perches) p.occ = null;
  G.poops.clear(); G.papers.clear(); G.graves.clear(); clearGraveColliders(); G.birds.clear(); G.critters.clear(); G.traffic.clear(); G.people.loot?.dispose(); G.people.clear(); G.spook.reset(); G.spook.load(null); G.extras.clear();
  floaters.forEach((f) => scene.remove(f.s)); floaters.length = 0;
}
function startGame(save = null, { guest = false, lock = !guest } = {}) {
  initAudio(); hush(false); menuMusic(false);
  $('menu').classList.add('hidden'); $('gameover').classList.add('hidden');
  ['hud', 'alerts', 'crosshair', 'toolbar'].forEach((i) => $(i).classList.remove('hidden'));
  goFullscreen(); touchUI.show(true);
  title.stop();
  resetWorld();
  Object.assign(G, { paused: false, map: false, quitting: false, hourAbs: undefined, time: 0 });
  G.world.hideInMap.forEach((o) => (o.visible = true));
  const W = G.world;
  if (save) {
    Object.assign(G.stats, { stolen: 0 }, save.stats);
    Object.assign(G, { t: (save.hr ?? save.t / 6) * HOUR, day: save.day, bag: save.bag, water: save.water ?? 100, startDate: save.startDate ?? new Date().toISOString() });
    G.bowl = { food: save.bowl, max: 5 };
    G.hourAbs = Math.floor(G.t / HOUR);
    setNextId(save.nextId ?? 1);
    for (const d of save.cats) G.cats.push(Cat.restore(G, d));
    G.poops.load(save.poops); G.papers.load(save.papers); G.graves.load(save.graves);
    G.graves.list.forEach(addGraveCollider);
    G.tv.load(save.tv);
    G.plants.load(save.plants, G.t / DAY);
    G.spook.load(save.spook); G.people.load(save.people); G.critters.load(save.critters);
    G.extras.load(save.extras);
    W.setDoor('front', !!save.doors?.front); W.setDoor('back', !!save.doors?.back);
    G.player.pos.set(save.player.x, 0, save.player.z); G.player.yaw = save.player.yaw; G.player.pitch = save.player.pitch;
    if (guest) { const s = W.spawn; G.player.pos.set(s.x, 0, s.z); G.player.yaw = s.yaw; G.player.pitch = -0.05; }   // a co-op guest arrives at the gate
    if (!guest && save.lady) {
      const { dead, ...L } = save.lady; G.lady = L; G.player.dead = !!dead;
      const c = G.cats.find((x) => x.id === save.playing && !x.dead) ?? (dead ? G.cats.find((x) => !x.dead) : null);
      if (c) { takeCat(c, 'h'); enterCat(c); if (L.buried) G.player.avatar.g.visible = false; }
      else if (dead) { G.player.avatar = makeAvatar(L.name); adoptLady(); }
    }
    G.playing = true;
    if (!guest) toast(`Welcome back! Day ${G.day} 🐾`, 'good');
  } else {
    Object.assign(G.stats, { adopted: 0, born: 0, died: 0, stolen: 0, high: 0, oldest: 0 });
    Object.assign(G, { bowl: { food: 3, max: 5 }, bag: 2, t: 8 * HOUR, day: 1, water: 100, startDate: new Date().toISOString() });
    W.setDoor('front', false); W.setDoor('back', false);
    G.tv.load(null);
    G.plants.reset(G.t / DAY);
    const s = W.spawn;
    G.player.pos.set(s.x, 0, s.z); G.player.yaw = s.yaw; G.player.pitch = -0.05;
    G.playing = true;
    const a = addCat({ x: -1.5, z: 2.6, sex: 'female', age: 6, silent: true }), b = addCat({ x: 0.5, z: 2.0, sex: 'male', age: 5, silent: true });
    a.age = 6; b.age = 5; G.stats.adopted = 2;
    G.papers.deliver(1);
    toast('Welcome home! Say hi to your cats 🐱 — press E on a cat to name it', 'good');
    saveGame();
  }
  G.world.setBowl(G.bowl.food);
  updateTime(0);
  if (G.cat) placeCamera(0); else movePlayer(0); updateHud();   // place the camera now, in case the game starts paused (co-op)
  if (lock) reqLock();
}
function statsHTML() {
  const s = G.stats, score = s.oldest * 2 + s.high * 5 + s.born * 2 - (s.died + (s.stolen ?? 0)) * 3;
  const rating = score < 10 ? 'Kitten Sitter' : score < 30 ? 'Cat Friend' : score < 60 ? 'Cat Whisperer' : 'Cat Legend';
  const alive = G.cats.filter((c) => !c.dead).length;
  return `🏆 Rating: <b>${rating}</b><br>🐱 Cats now: ${alive} · most at once: ${s.high}<br>🧓 Oldest cat: ${(s.oldest).toFixed(1)} days (~${ageText(ageMonths(s.oldest))})<br>📦 Cats adopted: ${s.adopted}<br>🍼 Kittens born: ${s.born}<br>🪦 Cats lost: ${s.died}${s.stolen ? `<br>🦹 Cats stolen: ${s.stolen}` : ''}<br>📅 Days played: ${G.day}`;
}
/** stats from the pause menu: the game stays paused underneath */
function showStats() {
  $('stats').innerHTML = statsHTML();
  $('pause').classList.add('hidden'); $('gameover').classList.remove('hidden');
}
/** save, leave the house and go back to the title screen (Continue picks up from here) */
function saveAndQuit() {
  if (isGuest()) { endGuest(''); return; }
  if (G.net) leaveRoom();
  saveGame();
  G.quitting = true; G.playing = false; G.paused = false; G.matchSel = null; purr(false); spray(false); G.tv?.mute();
  if (document.pointerLockElement) document.exitPointerLock();
  ['hud', 'alerts', 'crosshair', 'toolbar', 'prompt'].forEach((i) => $(i).classList.add('hidden'));
  touchUI.show(false);
  closePanels(); $('pause').classList.add('hidden'); $('gameover').classList.add('hidden');
  $('menu').classList.remove('hidden'); refreshMenu();
  resetWorld(); title.start();
}
$('btn-play').onclick = () => { if (readSave() && !confirm('Start a new game? Your saved game will be replaced.')) return; localStorage.removeItem(SAVE_KEY); startGame(); };
$('btn-continue').onclick = () => { const s = readSave(); if (s) startGame(s); };
$('btn-how').onclick = () => { $('how').classList.remove('hidden'); $('menu-main').classList.add('hidden'); };
$('btn-back').onclick = () => { $('how').classList.add('hidden'); $('menu-main').classList.remove('hidden'); };
$('btn-resume').onclick = resumeGame;
$('btn-quit').onclick = saveAndQuit;
$('btn-stats').onclick = showStats;
$('btn-again').onclick = () => { $('gameover').classList.add('hidden'); $('pause').classList.remove('hidden'); };
let snd = true; $('btn-sound').onclick = () => { snd = !snd; if (!G.title) setSound(snd); musicAllowed(snd); for (const b of [$('btn-sound'), $('btn-menu-sound')]) b.textContent = 'Sound: ' + (snd ? 'on' : 'off'); };
$('btn-menu-sound').onclick = $('btn-sound').onclick;

boot().catch((e) => { console.error(e); document.body.insertAdjacentHTML('beforeend', `<pre style="position:fixed;top:0;background:#fff;color:#c00;z-index:99">${e.stack}</pre>`); });

// ------------------------------------------------------------------ installable app
// The Install button shows unless the game is already running as an installed app. Chrome and Edge (desktop and
// Android) open their own install dialog; other browsers get short instructions for their own menu.
let installEvt = window.__installEvt ?? null;
const runningInstalled = () => matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone === true;
function installHelp() {
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (ios) return 'On iPhone or iPad: tap <b>Share</b> (the square with an arrow), then <b>Add to Home Screen</b>.';
  if (/Android/.test(ua)) return /Firefox/.test(ua) ? 'In Firefox: open the <b>⋮</b> menu, then <b>Install</b> (or <b>Add to Home screen</b>).' : 'Open the browser\'s <b>⋮</b> menu, then <b>Install app</b> or <b>Add to Home screen</b>.';
  if (/Edg\//.test(ua)) return 'In Edge: open the <b>…</b> menu → <b>Apps</b> → <b>Install this site as an app</b>. Already installed? Open it from your Start menu.';
  if (/Firefox/.test(ua)) return 'Firefox on computers can\'t install web apps. Open the game in Chrome or Edge to install it.';
  if (/Safari/.test(ua) && !/Chrome|Chromium/.test(ua)) return 'In Safari on a Mac: <b>File</b> → <b>Add to Dock</b>.';
  return 'Click the <b>install icon</b> at the right end of the address bar, or open the <b>⋮</b> menu → <b>Cast, save and share</b> → <b>Install page as app</b>. Already installed? Open it from your apps.';
}
function refreshInstall() { $('btn-install').classList.toggle('hidden', runningInstalled()); }
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; });
addEventListener('appinstalled', () => { installEvt = null; $('install-help').classList.add('hidden'); toast('Installed! Find Crazy Cat Lady on your home screen 🐾', 'good'); });
$('btn-install').onclick = async () => {
  if (installEvt) {
    const e = installEvt; installEvt = null;
    e.prompt(); await e.userChoice.catch(() => {});
    return;
  }
  const h = $('install-help'); h.innerHTML = installHelp(); h.classList.toggle('hidden');
};
refreshInstall();
// the service worker isn't used by the dev server (it would get in the way of hot reload)
if ('serviceWorker' in navigator && !(import.meta.env && import.meta.env.DEV)) {
  const reg = () => navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('service worker', e));
  if (document.readyState === 'complete') reg(); else addEventListener('load', reg);
}
