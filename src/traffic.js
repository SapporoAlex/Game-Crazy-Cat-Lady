// Cars driving along the street in front of the house. Cats wandering onto the road can get hit.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { honk } from './audio.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const COLORS = [0xd8433b, 0x3b6fd8, 0xf2f2ee, 0x2b2d33, 0x5fb36b, 0xf2c43c, 0x9aa3ad, 0xe27fb0];
const glass = new THREE.MeshStandardMaterial({ color: 0x1f2a38, roughness: 0.1, metalness: 0.4 });
const tire = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.9 });
const hub = new THREE.MeshStandardMaterial({ color: 0xcfd3d8, roughness: 0.3, metalness: 0.7 });
const head = new THREE.MeshStandardMaterial({ color: 0xffffee, emissive: 0xfff2c0, emissiveIntensity: 0.3 });
const tail = new THREE.MeshStandardMaterial({ color: 0xaa2222, emissive: 0xff2a2a, emissiveIntensity: 0.3 });

function makeCar() {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: COLORS[Math.floor(Math.random() * COLORS.length)], roughness: 0.35, metalness: 0.3 });
  const body = new THREE.Mesh(new RoundedBoxGeometry(3.8, 0.62, 1.66, 3, 0.18), paint); body.position.y = 0.55; g.add(body);
  const cab = new THREE.Mesh(new RoundedBoxGeometry(2.0, 0.6, 1.5, 3, 0.2), paint); cab.position.set(-0.25, 1.08, 0); g.add(cab);
  const win = new THREE.Mesh(new RoundedBoxGeometry(2.04, 0.42, 1.54, 2, 0.12), glass); win.position.set(-0.25, 1.1, 0); g.add(win);
  for (const [x, z] of [[1.2, 0.78], [1.2, -0.78], [-1.25, 0.78], [-1.25, -0.78]]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.22, 18), tire); w.rotation.x = Math.PI / 2; w.position.set(x, 0.34, z); g.add(w);
    const h = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.24, 12), hub); h.rotation.x = Math.PI / 2; h.position.set(x, 0.34, z); g.add(h);
  }
  for (const z of [0.55, -0.55]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.32), head); hl.position.set(1.9, 0.62, z); g.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.3), tail); tl.position.set(-1.9, 0.62, z); g.add(tl);
  }
  return g;
}

export class Traffic {
  constructor(scene, road) { this.scene = scene; this.road = road; this.cars = []; this.timer = 3; }

  spawn() {
    const dir = Math.random() < 0.5 ? 1 : -1;
    const mesh = makeCar();
    const car = { mesh, dir, z: dir > 0 ? this.road.lanes[0] : this.road.lanes[1], x: -dir * 45, v: rnd(7, 10), warned: new Set() };
    mesh.rotation.y = dir > 0 ? 0 : Math.PI;
    mesh.position.set(car.x, 0, car.z);
    this.scene.add(mesh); this.cars.push(car);
  }

  update(dt, G) {
    this.timer -= dt;
    if (this.timer <= 0) { this.spawn(); this.timer = G.isNight ? rnd(14, 30) : rnd(5, 14); }
    const lights = G.isNight ? 2.5 : 0.3;
    head.emissiveIntensity = lights; tail.emissiveIntensity = lights * 0.6;
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i];
      c.x += c.dir * c.v * dt;
      c.mesh.position.x = c.x;
      for (const k of c.mesh.children) if (k.geometry?.type === 'CylinderGeometry') k.rotation.y -= c.dir * c.v * dt / 0.34;
      for (const cat of G.cats) {
        if (cat.dead || cat.jump || cat.y > 0.3) continue;
        const ahead = (cat.x - c.x) * c.dir, dz = Math.abs(cat.z - c.z);
        if (dz < 1.05 && ahead > -2.0 && ahead < 2.0) { cat.hitByCar(c); continue; }
        // cats in the lane get one chance to notice an approaching car
        if (dz < 1.6 && ahead > 2 && ahead < 9 && !c.warned.has(cat)) {
          c.warned.add(cat);
          if (Math.hypot(G.player.pos.x - cat.x, G.player.pos.z - cat.z) < 14) honk();
          if (Math.random() < 0.6) cat.dodgeCar(c);
        }
      }
      if (Math.abs(c.x) > 50) { this.scene.remove(c.mesh); this.cars.splice(i, 1); }
    }
  }
  clear() { for (const c of this.cars) this.scene.remove(c.mesh); this.cars = []; }
}
