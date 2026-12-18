import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

function canvasTex(w, h, draw, repeat = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function woodTexture() {
  return canvasTex(512, 512, (g, w, h) => {
    const planks = 6, ph = h / planks;
    for (let i = 0; i < planks; i++) {
      const base = 170 + Math.random() * 25;
      g.fillStyle = `rgb(${base},${base * 0.72 | 0},${base * 0.46 | 0})`;
      g.fillRect(0, i * ph, w, ph);
      for (let k = 0; k < 40; k++) {
        g.strokeStyle = `rgba(90,55,25,${Math.random() * 0.12})`;
        g.beginPath();
        const y = i * ph + Math.random() * ph;
        g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + 4, w * 0.6, y - 4, w, y + Math.random() * 3);
        g.stroke();
      }
      const off = Math.random() * w;
      g.fillStyle = 'rgba(60,35,15,0.55)';
      g.fillRect(off, i * ph, 2, ph);
      g.fillStyle = 'rgba(50,30,12,0.6)';
      g.fillRect(0, i * ph, w, 2);
    }
  });
}

function tileTexture() {
  return canvasTex(256, 256, (g, w, h) => {
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
      g.fillStyle = (x + y) % 2 ? '#ffffff' : '#a85bb8';
      g.fillRect(x * w / 2, y * h / 2, w / 2, h / 2);
    }
    g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 2; g.strokeRect(0, 0, w, h);
  });
}

function grassTexture() {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#6fae56'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1800; i++) {
      g.fillStyle = `rgba(${50 + Math.random() * 40},${120 + Math.random() * 60},${40 + Math.random() * 30},0.5)`;
      g.fillRect(Math.random() * w, Math.random() * h, 2, 4);
    }
  });
}

// wall paint per room (by world position) + baseboard
function wallMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix * vec4(position,1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 c;
        if (vWP.z < -0.45) { c = vWP.x < 0.05 ? vec3(0.99,0.93,0.78) : vec3(0.86,0.8,0.96); }
        else c = vec3(0.72,0.86,0.97);
        if (vWP.x < -6.8 || vWP.x > 6.8 || vWP.z < -5.9 || vWP.z > 5.9) c *= 0.98;
        float board = smoothstep(0.14, 0.12, vWP.y);
        float rail = smoothstep(0.015, 0.0, abs(vWP.y - 0.95)) * 0.15;
        c = mix(c, vec3(1.0), board);
        c *= 1.0 - rail;
        diffuseColor.rgb = pow(c, vec3(2.2));`);
  };
  return m;
}

export async function loadWorld(scene) {
  const loader = new GLTFLoader();
  const [gltf, info] = await Promise.all([
    loader.loadAsync(import.meta.env.BASE_URL + 'models/house.glb'),
    fetch(import.meta.env.BASE_URL + 'models/house.json').then((r) => r.json()),
  ]);
  const house = gltf.scene;

  const wood = woodTexture(); wood.repeat.set(1, 1);
  const tile = tileTexture();
  const wallMat = wallMaterial();
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0xcfeaff, roughness: 0.02, metalness: 0, transparent: true, opacity: 0.18, depthWrite: false,
  });
  let ceiling = null;
  const hideInMap = [];
  house.traverse((o) => {
    if (!o.isMesh) return;
    const mn = o.material.name;
    o.castShadow = false; o.receiveShadow = false;
    if (mn === 'FloorWood') o.material = new THREE.MeshStandardMaterial({ map: wood, roughness: 0.5 });
    else if (mn === 'FloorTile') o.material = new THREE.MeshStandardMaterial({ map: tile, roughness: 0.25 });
    else if (mn === 'Wall') o.material = wallMat;
    else if (mn === 'Glass') o.material = glass;
    else if (mn === 'Ceiling') { ceiling = o; o.material.side = THREE.FrontSide; }
    if (o.name.startsWith('CeilLight')) hideInMap.push(o);
    o.material.envMapIntensity = 0.5;
  });
  scene.add(house);

  // outdoors
  const gt = grassTexture(); gt.repeat.set(40, 40);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ map: gt, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.03;
  scene.add(ground);
  // simple trees outside
  const trunk = new THREE.MeshStandardMaterial({ color: 0x6b4a2f }), leaf = new THREE.MeshStandardMaterial({ color: 0x4d9a4e, roughness: 0.9 });
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + Math.sin(i * 3.1) * 0.2, d = 14 + (i * 7 % 9);
    const x = Math.cos(a) * d * 1.3, z = Math.sin(a) * d;
    const t = new THREE.Group();
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 2.4, 8), trunk); tr.position.y = 1.2; t.add(tr);
    const cr = new THREE.Mesh(new THREE.IcosahedronGeometry(1.7 + (i % 3) * 0.3, 1), leaf); cr.position.y = 3.6; t.add(cr);
    t.position.set(x, 0, z); scene.add(t);
  }

  // lights
  const pls = [];
  for (const l of info.lights) {
    const p = new THREE.PointLight(l.color, l.i * 9, l.d * 1.4, 1.6);
    p.position.set(l.x, l.y, l.z);
    p.userData.base = l.i * 9;
    scene.add(p); pls.push(p);
  }

  // kibble in bowl (up to 5 portions)
  const kibbleMat = new THREE.MeshStandardMaterial({ color: 0x8a5a2b, roughness: 0.7 });
  const kibble = [];
  const kg = new THREE.Group();
  kg.position.set(info.bowl.x, info.bowl.y, info.bowl.z);
  scene.add(kg);
  const geo = new THREE.IcosahedronGeometry(0.017, 0);
  for (let i = 0; i < 40; i++) {
    const m = new THREE.Mesh(geo, kibbleMat);
    const r = Math.sqrt(Math.random()) * 0.1, a = Math.random() * 6.283, lvl = Math.floor(i / 8);
    m.position.set(Math.cos(a) * r * (1 - lvl * 0.12), 0.01 + lvl * 0.012 + Math.random() * 0.01, Math.sin(a) * r * (1 - lvl * 0.12));
    m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
    m.userData.level = Math.floor(i / 8) + 1;
    kg.add(m); kibble.push(m);
  }
  const setBowl = (n) => kibble.forEach((m) => (m.visible = m.userData.level <= n));

  const rooms = {
    bed: { x0: -7, x1: 0, z0: -6, z1: -0.5 },
    kit: { x0: 0, x1: 7, z0: -6, z1: -0.5 },
    liv: { x0: -7, x1: 7, z0: -0.5, z1: 6 },
  };
  const roomAt = (x, z) => (z < -0.5 ? (x < 0 ? 'bed' : 'kit') : 'liv');
  // doors: [roomA, roomB, pointA(in A), pointB(in B)]
  const doors = [
    ['bed', 'liv', [-3.5, -1.2], [-3.5, 0.2]],
    ['kit', 'liv', [3.5, -1.2], [3.5, 0.2]],
    ['bed', 'kit', [-0.7, -3.0], [0.7, -3.0]],
  ];
  function path(from, to) {
    const ra = roomAt(from.x, from.z), rb = roomAt(to.x, to.z);
    if (ra === rb) return [to];
    // BFS over 3 rooms
    const q = [[ra, []]], seen = new Set([ra]);
    while (q.length) {
      const [r, p] = q.shift();
      if (r === rb) return [...p.map(([x, z]) => ({ x, z })), to];
      for (const [a, b, pa, pb] of doors) {
        let n = null, pts = null;
        if (a === r) { n = b; pts = [pa, pb]; } else if (b === r) { n = a; pts = [pb, pa]; }
        if (n && !seen.has(n)) { seen.add(n); q.push([n, [...p, ...pts]]); }
      }
    }
    return [to];
  }

  const cols = info.colliders;
  function collide(pos, r, isCat, ignore = false) {
    const b = info.bounds;
    pos.x = Math.max(b[0] + 0.1 + r, Math.min(b[2] - 0.1 - r, pos.x));
    pos.z = Math.max(b[1] + 0.1 + r, Math.min(b[3] - 0.1 - r, pos.z));
    if (ignore) return false;
    let hit = false;
    for (let it = 0; it < 2; it++) {
      for (const c of cols) {
        if (isCat && c.cat) continue;
        const cx = Math.max(c.x0, Math.min(pos.x, c.x1)), cz = Math.max(c.z0, Math.min(pos.z, c.z1));
        let dx = pos.x - cx, dz = pos.z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 < r * r) {
          hit = true;
          if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (r - d) / d; pos.x += dx * k; pos.z += dz * k; }
          else {
            const l = pos.x - c.x0, rr = c.x1 - pos.x, t = pos.z - c.z0, bt = c.z1 - pos.z, m = Math.min(l, rr, t, bt);
            if (m === l) pos.x = c.x0 - r; else if (m === rr) pos.x = c.x1 + r; else if (m === t) pos.z = c.z0 - r; else pos.z = c.z1 + r;
          }
        }
      }
    }
    return hit;
  }

  return { house, info, ceiling, hideInMap, lights: pls, setBowl, rooms, roomAt, path, collide, perches: info.perches, bowl: info.bowl, carrier: info.carrier, spawn: info.spawn };
}
