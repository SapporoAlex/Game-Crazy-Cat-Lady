// Outside: back garden (flowers, birdbath, graves), side paths, front lawn, street and the house across the road.
import * as THREE from 'three';

export const LOT = { x0: -10, x1: 10, z0: -15, z1: 10.3 };
export const ROAD = { z0: 12.15, z1: 17.85, lanes: [13.6, 16.4] };
export const BIRDBATH = { x: -3.5, z: -10.6, y: 0.8, r: 0.42 };

const FLOWERS = ['FlowerR', 'FlowerY', 'FlowerP', 'FlowerW', 'FlowerB', 'FlowerO'];
const rnd = (a, b) => a + Math.random() * (b - a);

function flower(B, x, z, h = 0.3) {
  B.cyl(x, z, 0.008, 0, h, 'Stem', { seg: 5 });
  B.ell(x + 0.03, h * 0.45, z, 0.04, 0.012, 0.02, 'Plant', { seg: 6, ring: 4, rot: Math.random() * 3 });
  const m = FLOWERS[Math.floor(Math.random() * FLOWERS.length)];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    B.ell(x + Math.cos(a) * 0.03, h, z + Math.sin(a) * 0.03, 0.028, 0.01, 0.028, m, { seg: 6, ring: 4 });
  }
  B.ell(x, h + 0.006, z, 0.016, 0.012, 0.016, 'FlowerY', { seg: 6, ring: 4 });
}

function bed(B, x0, z0, x1, z1, step = 0.32) {
  B.box((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, -0.03, 0.06, 'Soil', { bevel: 0 });
  for (const [cx, cz, w, d] of [[(x0 + x1) / 2, z0, x1 - x0 + 0.1, 0.05], [(x0 + x1) / 2, z1, x1 - x0 + 0.1, 0.05], [x0, (z0 + z1) / 2, 0.05, z1 - z0], [x1, (z0 + z1) / 2, 0.05, z1 - z0]])
    B.box(cx, cz, w, d, -0.03, 0.12, 'WoodDark', { bevel: 0 });
  for (let x = x0 + 0.18; x < x1 - 0.1; x += step) for (let z = z0 + 0.2; z < z1 - 0.1; z += step) {
    if (Math.random() < 0.8) flower(B, x + rnd(-0.08, 0.08), z + rnd(-0.08, 0.08), rnd(0.2, 0.42));
  }
}

function tree(B, x, z, s = 1, collide = true) {
  B.cyl(x, z, 0.22 * s, 0, 2.4 * s, 'Trunk', { r2: 0.15 * s, seg: 10 });
  B.ell(x, 3.3 * s, z, 1.5 * s, 1.3 * s, 1.5 * s, 'Leaf', { seg: 10, ring: 7 });
  B.ell(x + 0.6 * s, 2.8 * s, z + 0.3 * s, 0.9 * s, 0.8 * s, 0.9 * s, 'Leaf', { seg: 10, ring: 7 });
  B.ell(x - 0.5 * s, 3.9 * s, z - 0.2 * s, 0.9 * s, 0.8 * s, 0.9 * s, 'Leaf', { seg: 10, ring: 7 });
  if (collide) B.solid(x, z, 0.5 * s, 0.5 * s, { name: 'tree' });
}

function boardFence(B, axis, fixed, a0, a1, h = 1.6) {
  const len = a1 - a0, c = (a0 + a1) / 2;
  if (axis === 'x') B.box(c, fixed, len, 0.05, 0, h, 'Fence', { bevel: 0 }); else B.box(fixed, c, 0.05, len, 0, h, 'Fence', { bevel: 0 });
  for (let a = a0; a <= a1 + 0.01; a += 2) {
    if (axis === 'x') B.box(a, fixed, 0.1, 0.1, 0, h + 0.08, 'FenceDark', { bevel: 0.01 }); else B.box(fixed, a, 0.1, 0.1, 0, h + 0.08, 'FenceDark', { bevel: 0.01 });
  }
  if (axis === 'x') B.box(c, fixed, len, 0.09, h - 0.06, 0.06, 'FenceDark', { bevel: 0 }); else B.box(fixed, c, 0.09, len, h - 0.06, 0.06, 'FenceDark', { bevel: 0 });
  if (axis === 'x') B.solid(c, fixed, len, 0.14, { name: 'fence' }); else B.solid(fixed, c, 0.14, len, { name: 'fence' });
}

function picketRun(B, z, x0, x1) {
  for (let x = x0 + 0.06; x < x1; x += 0.16) {
    B.box(x, z, 0.08, 0.03, 0, 0.78, 'Picket', { bevel: 0.01 });
    B.box(x, z, 0.057, 0.031, 0.75, 0.06, 'Picket', { bevel: 0.0, rot: 0 });
  }
  B.box((x0 + x1) / 2, z + 0.03, x1 - x0, 0.03, 0.18, 0.07, 'Picket', { bevel: 0 });
  B.box((x0 + x1) / 2, z + 0.03, x1 - x0, 0.03, 0.56, 0.07, 'Picket', { bevel: 0 });
}

function house(B, cx, cz, w, d, wallMat, roofMat, doorMat) {
  const h = 2.8;
  B.box(cx, cz, w, d, 0, h, wallMat, { bevel: 0.02 });
  B.box(cx, cz, w + 0.1, d + 0.1, 0, 0.3, 'Concrete', { bevel: 0.01 });
  // roof (ridge along x)
  const pos = [], ov = 0.4, x0 = cx - w / 2 - ov, x1 = cx + w / 2 + ov, za = cz - d / 2 - ov, zb = cz + d / 2 + ov, r = h + 1.8;
  const q = (a, b, c, e) => pos.push(...a, ...b, ...c, ...a, ...c, ...e, ...a, ...c, ...b, ...a, ...e, ...c);
  q([x0, h, za], [x1, h, za], [x1, r, cz], [x0, r, cz]);
  q([x0, h, zb], [x0, r, cz], [x1, r, cz], [x1, h, zb]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  B.raw(g, roofMat);
  // gable ends
  for (const sx of [-1, 1]) {
    const s = new THREE.Shape(); s.moveTo(-d / 2, h); s.lineTo(d / 2, h); s.lineTo(0, r - 0.05); s.closePath();
    const gg = new THREE.ShapeGeometry(s); gg.rotateY(sx * Math.PI / 2); gg.translate(cx + sx * (w / 2 + 0.001), 0, cz);
    B.raw(gg, wallMat);
    const gb = new THREE.ShapeGeometry(s); gb.rotateY(-sx * Math.PI / 2); gb.translate(cx + sx * (w / 2 - 0.001), 0, cz);
    B.raw(gb, wallMat);
  }
  // street-facing door + windows (north side, facing our house)
  const fz = cz - d / 2 - 0.02;
  B.box(cx, fz, 1.0, 0.06, 0, 2.1, doorMat, { bevel: 0.01 });
  B.box(cx, fz - 0.4, 1.6, 0.8, -0.03, 0.06, 'Concrete', { bevel: 0.01 });
  for (const ox of [-w * 0.3, w * 0.3]) {
    B.box(cx + ox, fz, 1.5, 0.06, 0.9, 1.15, 'NeighborWin', { bevel: 0 });
    B.box(cx + ox, fz - 0.02, 1.62, 0.04, 0.84, 0.06, 'Picket', { bevel: 0 });
    B.box(cx + ox, fz - 0.02, 1.62, 0.04, 2.05, 0.06, 'Picket', { bevel: 0 });
    B.box(cx + ox, fz - 0.03, 0.05, 0.04, 0.9, 1.15, 'Picket', { bevel: 0 });
  }
}

export function buildYard(B) {
  // ------------------------------------------------------------ front
  B.box(1.0, 6.55, 1.8, 1.0, -0.03, 0.04, 'Concrete', { bevel: 0.01 });       // porch step
  B.box(1.1, -6.55, 1.8, 1.0, -0.03, 0.04, 'Concrete', { bevel: 0.01 });      // back step
  for (let z = 7.35; z < 10.1; z += 0.62) B.box(1.0 + rnd(-0.03, 0.03), z, 1.1, 0.54, -0.03, 0.035, 'Paving', { bevel: 0.01 });
  // bushes under the front windows, flower strip along the house
  for (const bx of [-4.2, 4.6]) {
    B.ell(bx, 0.36, 6.6, 1.05, 0.48, 0.42, 'Hedge', { seg: 14, ring: 8 });
    B.ell(bx - 0.6, 0.3, 6.65, 0.5, 0.38, 0.38, 'Hedge', { seg: 12, ring: 8 });
    B.ell(bx + 0.6, 0.3, 6.65, 0.5, 0.38, 0.38, 'Hedge', { seg: 12, ring: 8 });
    B.solid(bx, 6.6, 2.4, 0.8, { cat: true, name: 'bush' });
  }
  bed(B, -6.8, 6.2, -5.4, 6.9);
  bed(B, 2.0, 6.2, 3.3, 6.9);
  tree(B, -7.2, 8.6, 1.0);
  // mailbox by the gate
  B.box(2.1, 10.05, 0.08, 0.08, 0, 1.05, 'FenceDark', { bevel: 0.01 });
  B.box(2.1, 10.05, 0.25, 0.45, 1.0, 0.24, 'Mailbox', { bevel: 0.06 });
  B.box(2.25, 9.95, 0.02, 0.05, 1.12, 0.2, 'Red', { bevel: 0 });
  B.solid(2.1, 10.05, 0.3, 0.45, { name: 'mailbox', cat: true });
  // picket fence with the gate standing open onto the street
  picketRun(B, LOT.z1, LOT.x0, 0.45);
  picketRun(B, LOT.z1, 1.55, LOT.x1);
  for (let z = LOT.z1 - 0.12; z > LOT.z1 - 1.1; z -= 0.13) B.box(0.42, z, 0.03, 0.09, 0.05, 0.85, 'Picket', { bevel: 0.01 });
  for (const y of [0.2, 0.62]) B.box(0.39, LOT.z1 - 0.55, 0.03, 1.05, y, 0.07, 'Picket', { bevel: 0 });
  B.solid(0.4, LOT.z1 - 0.55, 0.06, 1.05, { cat: true, name: 'gate' });
  for (const gx of [0.42, 1.58]) B.box(gx, LOT.z1, 0.1, 0.1, 0, 1.0, 'Picket', { bevel: 0.02 });
  B.solid(-4.79, LOT.z1, 10.42, 0.1, { cat: true, name: 'picket' });
  B.solid(5.79, LOT.z1, 8.42, 0.1, { cat: true, name: 'picket' });

  // ------------------------------------------------------------ sides: gravel paths to the front
  for (const sx of [-8.6, 8.6]) {
    B.box(sx, 0, 1.3, 13.6, -0.03, 0.035, 'Gravel', { bevel: 0 });
    for (let z = -6.4; z < 6.5; z += 1.6) B.ell(sx + Math.sign(sx) * 0.95, 0.12, z, 0.25, 0.18, 0.25, 'Hedge', { seg: 8, ring: 6 });
  }
  B.box(-8.6, 6.95, 1.3, 1.2, -0.03, 0.035, 'Gravel', { bevel: 0 });
  B.box(8.6, 6.95, 1.3, 1.2, -0.03, 0.035, 'Gravel', { bevel: 0 });

  // ------------------------------------------------------------ fences around the lot (+ neighbours' hedges)
  boardFence(B, 'z', LOT.x0, LOT.z0, LOT.z1);
  boardFence(B, 'z', LOT.x1, LOT.z0, LOT.z1);
  boardFence(B, 'x', LOT.z0, LOT.x0, LOT.x1);
  for (const sx of [-1, 1]) {
    const c = sx * 12.2;
    B.box(c, -2.4, 4.2, 25.6, 0, 1.9, 'Hedge', { bevel: 0.25, segs: 3 });
    B.solid(c, -2.4, 4.4, 25.6, { name: 'hedge' });
    B.solid(sx * 15.2, -2.35, 1.8, 25.5, { name: 'hedge' });   // nobody goes round the back of the neighbours'
  }

  // ------------------------------------------------------------ back garden
  B.box(1.1, -7.35, 3.2, 1.6, -0.03, 0.035, 'Paving', { bevel: 0.01 });          // patio
  const stones = (fx, fz, tx, tz) => {
    const n = Math.round(Math.hypot(tx - fx, tz - fz) / 0.75);
    for (let i = 1; i <= n; i++) B.cyl(fx + (tx - fx) * i / n + rnd(-0.06, 0.06), fz + (tz - fz) * i / n + rnd(-0.06, 0.06), 0.27, -0.03, 0.035, 'Paving', { seg: 10 });
  };
  stones(1.1, -8.1, BIRDBATH.x + 0.6, BIRDBATH.z + 0.6);
  stones(1.6, -8.1, 4.3, -8.4);
  bed(B, -9.6, -14.6, 9.6, -13.6);                     // along the back fence
  bed(B, -9.6, -13.4, -8.7, -7.2);                     // along the west fence
  bed(B, 8.9, -8.2, 9.6, -6.6);
  // birdbath
  const bb = BIRDBATH;
  B.cyl(bb.x, bb.z, 0.28, 0, 0.08, 'Stone', { seg: 16 });
  B.cyl(bb.x, bb.z, 0.09, 0.08, 0.6, 'Stone', { r2: 0.07, seg: 14 });
  B.cyl(bb.x, bb.z, 0.16, 0.66, 0.08, 'Stone', { r2: 0.44, seg: 24 });
  B.cyl(bb.x, bb.z, bb.r + 0.03, 0.74, 0.05, 'Stone', { seg: 28 });
  B.cyl(bb.x, bb.z, bb.r - 0.03, 0.76, 0.03, 'Water', { seg: 28 });
  B.solid(bb.x, bb.z, 0.6, 0.6, { name: 'birdbath' });
  // bench facing the house, a tree, little lantern by the graves
  B.box(-0.6, -12.9, 1.5, 0.45, 0.42, 0.05, 'Wood', { bevel: 0.01 });
  B.box(-0.6, -13.12, 1.5, 0.05, 0.47, 0.45, 'Wood', { bevel: 0.01 });
  for (const ox of [-0.65, 0.65]) B.box(-0.6 + ox, -12.9, 0.06, 0.4, 0, 0.42, 'FenceDark', { bevel: 0.01 });
  B.solid(-0.6, -12.95, 1.5, 0.55, { name: 'gbench', cat: true });
  for (const ox of [-0.45, 0, 0.45]) (B.extra.seats ??= []).push({ x: -0.6 + ox, z: -12.86, y: 0.47, face: 0, name: 'garden bench' });   // sit facing the house
  tree(B, -7.0, -12.3, 1.15);
  tree(B, 7.2, -7.6, 0.8);
  // memorial garden border (graves go here)
  B.box(5.35, -10.9, 6.9, 5.4, -0.03, 0.032, 'Moss', { bevel: 0 });
  for (let x = 1.95; x <= 8.8; x += 0.5) { B.ell(x, 0.08, -8.2, 0.12, 0.1, 0.12, 'Hedge', { seg: 8, ring: 5 }); }
  B.extra.graveSlots = [];
  // small stones in neat rows: 10 across, 6 deep
  for (let r = 0; r < 6; r++) for (let c = 0; c < 10; c++) B.extra.graveSlots.push({ x: 2.45 + c * 0.64, z: -8.9 - r * 0.78 });
  B.box(1.95, -13.4, 0.1, 0.1, 0, 0.9, 'FenceDark', { bevel: 0.01 });
  B.box(1.95, -13.4, 0.2, 0.2, 0.9, 0.22, 'LampHead', { bevel: 0.02 });

  // ------------------------------------------------------------ street
  B.box(0, 11.2, 140, 1.6, -0.03, 0.05, 'Concrete', { bevel: 0 });
  B.box(0, 12.08, 140, 0.16, -0.03, 0.08, 'Curb', { bevel: 0 });
  B.box(0, 15, 140, ROAD.z1 - ROAD.z0, -0.035, 0.012, 'Asphalt', { bevel: 0 });
  for (let x = -70; x < 70; x += 3.5) B.box(x, 15, 1.6, 0.12, -0.023, 0.004, 'LineYellow', { bevel: 0 });
  B.box(0, 12.35, 140, 0.1, -0.023, 0.004, 'LineWhite', { bevel: 0 });
  B.box(0, 17.65, 140, 0.1, -0.023, 0.004, 'LineWhite', { bevel: 0 });
  B.box(0, 17.92, 140, 0.16, -0.03, 0.08, 'Curb', { bevel: 0 });
  B.box(0, 18.8, 140, 1.6, -0.03, 0.05, 'Concrete', { bevel: 0 });
  for (const lx of [-6.0, 7.5]) {
    B.cyl(lx, 11.0, 0.07, 0, 3.3, 'FenceDark', { r2: 0.05, seg: 10 });
    B.box(lx, 11.3, 0.12, 0.7, 3.2, 0.08, 'FenceDark', { bevel: 0.01 });
    B.box(lx, 11.6, 0.3, 0.4, 3.05, 0.15, 'LampHead', { bevel: 0.03 });
    B.light(lx, 2.9, 11.6, 0xffd59a, 2.4, 14, 'street');
  }

  // ------------------------------------------------------------ across the street
  house(B, 0, 25.5, 11, 7, 'NeighborWall', 'NeighborRoof', 'Door');
  house(B, -17, 26, 9, 7, 'NeighborWall2', 'Roof', 'WoodDark');
  house(B, 17, 26, 9, 7, 'NeighborWall', 'Roof', 'Door');
  for (let z = 20.1; z < 22; z += 0.62) B.box(0, z, 1.1, 0.54, -0.03, 0.03, 'Paving', { bevel: 0.01 });
  picketRun(B, 19.9, -9, -0.6); picketRun(B, 19.9, 0.6, 9);
  tree(B, -7, 22.5, 1.1, false); tree(B, 6.5, 23, 0.9, false); tree(B, -26, 23, 1.2, false); tree(B, 26, 22, 1.1, false);

  // ------------------------------------------------------------ trees beyond the fences
  const ring = [[-14, -18], [-6, -19], [3, -20], [11, -18], [16, -12], [-17, -9], [17, 0], [-16, 4], [-20, -2], [20, -6], [-24, 10], [22, 9], [0, -25], [-12, -26], [13, -27], [27, -18], [-28, -16]];
  ring.forEach(([x, z], i) => tree(B, x, z, 0.9 + (i % 4) * 0.15, false));

  B.extra.paperSpot = { x: 1.5, y: 0.01, z: 6.75 };
  B.light(1.0, 2.35, 6.3, 0xffc98a, 1.0, 5, 'porch');
  B.light(1.1, 2.35, -6.3, 0xffc98a, 1.0, 5, 'porch');
  B.box(1.65, 6.12, 0.12, 0.1, 2.15, 0.22, 'LampHead', { bevel: 0.02 });
  B.box(0.55, -6.12, 0.12, 0.1, 2.15, 0.22, 'LampHead', { bevel: 0.02 });
}
