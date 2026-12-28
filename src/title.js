// The title screen: a slow, endless counterclockwise flight around the house with the roof lifted off.
// Out front the crazy cat lady stands on the porch holding her orange cat, beside a pile of newspapers as tall as she is;
// 30 cats potter about inside and a few roam the back garden, where one sneaks up and pounces whenever the
// birds come back to the birdbath (every 30–60 seconds).
import { menuMusic } from './audio.js';
import * as THREE from 'three';
import { CatModel } from './catModel.js';
import { makeLady, LADY_BLUE } from './lady.js';
import { HOUR } from './cat.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const INSIDE = 30, GARDEN = 4;
const ORBIT_R = 10, ORBIT_Y = 6.5, LAP = 150;      // metres from the centre, camera height, seconds per lap
const LADY = { x: 1.6, z: 6.5 };                  // on the porch right of the front door, facing the street
const CENTRE = new THREE.Vector3(0, 0, 0);        // the middle of the house

/** api: { G, scene, camera, addCat, held, setSound(on), soundOn(), updateTime(dt), updateFloaters(dt) } */
export function createTitle(api) {
  const { G, scene, camera } = api;
  let on = false, angle = 0, birdT = 6, stalkT = 0, stalker = null, t = 0;

  // ---- the lady, her cat and her newspapers (built on first use: the cat model needs its template loaded)
  let props = null, lady = null, puss = null;
  function build() {
    lady = makeLady(LADY_BLUE, 11);
    lady.g.position.set(LADY.x, 0.04, LADY.z);   // the porch step is 4 cm up
    lady.g.rotation.y = Math.PI;   // face the street (+z)
    lady.cradle(true);
    puss = new CatModel('orange');
    puss.setAge(5);
    puss.group.position.set(0.1, 0.2, -0.24);    // in her arms, against her chest
    puss.group.rotation.y = Math.PI / 2;         // lying across them
    puss.group.scale.setScalar(0.85);
    lady.up.add(puss.group);
    const pile = makePile(1.6);
    pile.position.set(0.32, 0.04, 6.32);   // on the porch step, against the wall left of the front door
    pile.rotation.y = 0.05;
    props = new THREE.Group(); props.add(lady.g, pile);
    scene.add(props);
  }

  function gardenPoint() {
    const W = G.world, bb = W.birdbath;
    for (let k = 0; k < 30; k++) {
      const p = { x: rnd(-6.5, 1.8), z: rnd(-11.8, -7.0) };
      if (W.free(p, 0.25, false) && Math.hypot(p.x - bb.x, p.z - bb.z) > 2.6) return p;
    }
    return null;
  }

  function keepContent(c) {
    // nobody gets hungry, sick, old or needs the tray while you're on the title screen
    c.hunger = 0; c.hungry = false; c.needPoop = false; c.sick = false; c.stress = 0; c.health = 100;
    c.pregnant = false; c.age = c.titleAge;
    if (c.garden) { c.energy = Math.max(c.energy, 6); if (c.sleeping) c.wake(true); }
    c.label.visible = false;
  }

  function start() {
    if (on || !G.world) return;
    on = true; G.title = true; t = 0; angle = 0; birdT = 6; stalker = null;
    api.setSound(false);   // the cats act it out silently; the theme tune plays instead
    menuMusic(true);
    const W = G.world;
    // a sunny late morning, doors shut, roof and ceiling lifted off so you can see in
    G.t = 10.5 * HOUR; G.hourAbs = undefined; api.updateTime(0);
    G.plants?.reset(G.t / (24 * HOUR));   // everything green on the title screen
    W.setDoor('front', false); W.setDoor('back', false);
    W.hideInMap.forEach((o) => (o.visible = false));
    G.player.pos.set(0, 0, 60); G.player.eye.set(0, 1.55, 60);   // well away: cats won't come to greet the camera
    api.held.visible = false;
    G.birds.timer = 1e9;
    for (let i = 0; i < INSIDE; i++) {
      const p = G.randomPoint('in'); if (!p) continue;
      const c = api.addCat({ x: p.x, z: p.z, silent: true, age: rnd(1.2, 13) });
      c.titleAge = c.age; c.hunger = 0; c.energy = rnd(3, 10); c.actT = rnd(0, 5);
    }
    for (let i = 0; i < GARDEN; i++) {
      const p = gardenPoint(); if (!p) continue;
      const c = api.addCat({ x: p.x, z: p.z, silent: true, age: rnd(2, 9) });
      c.titleAge = c.age; c.garden = true; c.energy = 9; c.actT = rnd(0, 4);
    }
    G.cats.forEach(keepContent);
    if (!props) build();
    props.visible = true;
  }

  function stop() {
    if (!on) return;
    on = false; G.title = false; if (props) props.visible = false;
    if (stalker) stalker.titleStalk = false;
    stalker = null;
    G.world.hideInMap.forEach((o) => (o.visible = true));
    camera.clearViewOffset();
    G.birds.timer = 6;
    api.held.visible = true;
    api.setSound(api.soundOn());
    menuMusic(false);
  }

  function update(dt) {
    if (!on) return;
    t += dt; G.time += dt;
    // camera: counterclockwise seen from above (front → east → back → west), always aimed at the house
    angle += dt * (Math.PI * 2) / LAP;
    camera.position.set(CENTRE.x + Math.sin(angle) * ORBIT_R, ORBIT_Y, CENTRE.z + Math.cos(angle) * ORBIT_R);
    camera.lookAt(CENTRE);
    // on wide screens shift the picture right, so the house sits beside the menu rather than behind it
    const w = innerWidth, h = innerHeight;
    if (w > h * 1.15) camera.setViewOffset(w, h, -w * 0.17, 0, w, h); else if (camera.view?.enabled) camera.clearViewOffset();

    for (const c of G.cats) { c.update(dt); keepContent(c); }
    G.birds.timer = 1e9;
    G.birds.update(dt, G);
    G.traffic.update(dt, G);
    api.updateFloaters(dt);

    // birds come back every 30–60 s; a few seconds after they land, a garden cat creeps up and pounces
    if (!G.birds.list.length) {
      birdT -= dt;
      if (birdT <= 0) { G.birds.spawn(); for (const b of G.birds.list) b.life = 999; birdT = rnd(20, 47); /* a visit lasts ~10 s, so they return every 30–60 s */ stalkT = rnd(2.5, 5); }
    } else if (!stalker && G.birds.landed().length) {
      stalkT -= dt;
      if (stalkT <= 0) {
        const bb = G.world.birdbath;
        const cands = G.cats.filter((c) => c.garden && !c.jump && !c.dead && c.act !== 'play').sort((a, b) => Math.hypot(a.x - bb.x, a.z - bb.z) - Math.hypot(b.x - bb.x, b.z - bb.z));
        for (const c of cands) {
          c.titleStalk = true; c.wake(true); c.endPlay?.();
          if (c.tryStalk()) { stalker = c; break; }
          c.titleStalk = false;
        }
        if (!stalker) stalkT = 1;
      }
    }
    if (stalker && stalker.act !== 'stalk' && !stalker.jump) { stalker.titleStalk = false; stalker = null; }

    // the lady breathes and looks about; her cat purrs
    lady.fig.position.y = Math.sin(t * 1.7) * 0.005;
    lady.head.rotation.y = Math.sin(t * 0.45) * 0.35;
    lady.head.rotation.x = Math.sin(t * 0.3) * 0.08 + 0.12;
    puss.update(dt, { mode: 'purrLie', speed: 0, look: null, pregnant: false, purr: 1 });
  }

  return { start, stop, update, gardenPoint, get on() { return on; } };
}

// a wobbly pile of folded newspapers, about h metres tall
function makePile(h) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 180;
  const g = cv.getContext('2d');
  g.fillStyle = '#f1eee4'; g.fillRect(0, 0, 256, 180);
  g.fillStyle = '#2b2b2b'; g.font = 'bold 26px Georgia, serif'; g.fillText('The Daily Purr', 30, 34);
  g.fillRect(14, 44, 228, 3);
  g.fillStyle = '#9a9a9a';
  for (let col = 0; col < 3; col++) for (let r = 0; r < 12; r++) g.fillRect(16 + col * 78, 58 + r * 9.5, 68 - (r % 4 === 3 ? 20 : 0), 4);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const top = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 });
  const side = new THREE.MeshStandardMaterial({ color: 0xe6e1d3, roughness: 0.95 });
  const geo = new THREE.BoxGeometry(0.42, 0.026, 0.3);
  const n = Math.round(h / 0.027), mats = [side, side, top, side, side, side];
  const group = new THREE.Group();
  let x = 0, z = 0;
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(geo, mats);
    x += rnd(-0.008, 0.009); z += rnd(-0.008, 0.008);   // drifts a little as it goes up
    m.position.set(x + rnd(-0.015, 0.015), 0.013 + i * 0.027, z + rnd(-0.015, 0.015));
    m.rotation.y = rnd(-0.2, 0.2);
    m.castShadow = m.receiveShadow = true;
    // the odd yellowed old one
    if (Math.random() < 0.15) m.material = [side, side, top, side, side, side].map((mm, k) => (k === 2 ? mm : new THREE.MeshStandardMaterial({ color: 0xd9cfa8, roughness: 0.95 })));
    group.add(m);
  }
  // string tied round the bottom bundle
  const twine = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.006, 4, 24), new THREE.MeshStandardMaterial({ color: 0xb08850 }));
  twine.rotation.x = Math.PI / 2; twine.scale.set(1, 0.75, 1); twine.position.y = 0.2; group.add(twine);
  return group;
}
