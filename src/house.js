// The house: shell (walls, doors, windows, roof) and furnished rooms.
// Layout (x east, z south):  bedroom NW · kitchen NE (back door to the garden) · living room S (front door to the street).
import * as THREE from 'three';

export const H = 2.75, T = 0.16;
export const XMIN = -7, XMAX = 7, ZMIN = -6, ZMAX = 6, ZW = -0.5, XW = 0;

// openings: [centre, width, bottom, top, kind]
const W_N = [[-3.6, 1.6, 0.95, 2.05, 'window'], [1.1, 1.0, 0, 2.1, 'door'], [3.9, 1.5, 1.05, 2.05, 'window']];
const W_S = [[-4.2, 2.0, 0.8, 2.05, 'window'], [1.0, 1.0, 0, 2.1, 'door'], [4.6, 2.0, 0.8, 2.05, 'window']];
const W_W = [[-1.6, 1.2, 0.95, 2.05, 'window'], [4.9, 1.2, 0.95, 2.05, 'window']];
const W_E = [[-3.3, 1.2, 1.05, 2.05, 'window'], [2.6, 2.4, 0.5, 2.1, 'window']];
const D_H = [[-2.2, 1.1, 0, 2.1, 'door'], [3.6, 2.4, 0, 2.15, 'arch']];   // z = -0.5 (bedroom/kitchen | living)

export const DOORS = {
  front: { x: 1.0, z: ZMAX, hinge: 0.5, axis: 'x', openDir: 1 },   // swings inward (-z)
  back: { x: 1.1, z: ZMIN, hinge: 0.6, axis: 'x', openDir: -1 },   // swings inward (+z)
};

function wall(B, axis, fixed, a0, a1, openings, outward) {
  const ops = [...openings].sort((a, b) => a[0] - b[0]);
  let cur = a0;
  const bx = (c, w, d, y0, h, mat, bevel) => (axis === 'x' ? B.box(c, fixed, w, d, y0, h, mat, { bevel }) : B.box(fixed, c, d, w, y0, h, mat, { bevel }));
  const seg = (lo, hi, y0, y1) => { if (hi - lo > 0.001 && y1 - y0 > 0.001) bx((lo + hi) / 2, hi - lo, T, y0, y1 - y0, 'Wall', 0); };
  for (const [c, w, bot, top, kind] of ops) {
    const lo = c - w / 2, hi = c + w / 2;
    seg(cur, lo, 0, H);
    if (bot > 0) seg(lo, hi, 0, bot);
    if (top < H) seg(lo, hi, top, H);
    if (kind === 'window') {
      bx(c, w, 0.02, bot, top - bot, 'Glass', 0);
      bx(c, w + 0.04, T + 0.04, top - 0.03, 0.06, 'Frame', 0.005);
      bx(c, w + 0.08, T + 0.1, bot - 0.03, 0.06, 'Frame', 0.005);
      bx(c, 0.04, 0.05, bot, top - bot, 'Frame', 0.003);
      bx(lo, 0.05, T + 0.04, bot, top - bot, 'Frame', 0.003);
      bx(hi, 0.05, T + 0.04, bot, top - bot, 'Frame', 0.003);
      if (outward) {
        if (!(fixed === ZMIN && c > 0)) curtains(B, axis, fixed, c, w, bot, top, outward);   // not over the kitchen units
        const [nx, nz] = outward;
        B.windows.push({ x: axis === 'x' ? c : fixed, z: axis === 'x' ? fixed : c, nx, nz, sill: bot, w });
      }
    } else {
      const ft = 0.06;
      bx(lo, ft, T + 0.04, 0, top, 'WallTrim', 0.004);
      bx(hi, ft, T + 0.04, 0, top, 'WallTrim', 0.004);
      bx(c, w + ft, T + 0.04, top - ft, ft, 'WallTrim', 0.004);
    }
    cur = hi;
  }
  seg(cur, a1, 0, H);
  // colliders (doors and arches stay open; windows are solid)
  cur = a0;
  const sol = (lo, hi) => { if (hi - lo > 0.001) axis === 'x' ? B.solid((lo + hi) / 2, fixed, hi - lo, T, { name: 'wall' }) : B.solid(fixed, (lo + hi) / 2, T, hi - lo, { name: 'wall' }); };
  for (const [c, w, , , kind] of ops) {
    const lo = c - w / 2, hi = c + w / 2;
    sol(cur, lo);
    if (kind === 'window') sol(lo, hi);
    cur = hi;
  }
  sol(cur, a1);
}

// a rail with a gathered curtain each side, hung on the inside of an outside wall
function curtains(B, axis, fixed, c, w, bot, top, [nx, nz]) {
  const inward = -(axis === 'x' ? nz : nx), off = fixed + inward * (T / 2 + 0.07);
  const put = (a, y0, h, wd, depth, d, mat, bevel) => (axis === 'x' ? B.box(a, off + d, wd, depth, y0, h, mat, { bevel }) : B.box(off + d, a, depth, wd, y0, h, mat, { bevel }));
  const y1 = top + 0.12, y0 = Math.max(bot - 0.14, 0.84);   // sill length, clear of the furniture below
  put(c, y1, 0.025, w + 0.62, 0.025, 0, 'WoodDark', 0.008);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
    put(c + s * (w / 2 + 0.02 + i * 0.065), y0, y1 - y0, 0.08, 0.055, (i % 2) * 0.028 * inward, 'Curtain', 0.026);
  }
}

function chair(B, x, z, face, mat) {
  // face: direction the sitter looks, as yaw (atan2(dx,dz))
  const fx = Math.sin(face), fz = Math.cos(face);
  B.box(x, z, 0.42, 0.42, 0.42, 0.05, mat, { rot: face, bevel: 0.015 });
  B.box(x - fx * 0.19, z - fz * 0.19, 0.42, 0.04, 0.45, 0.42, mat, { rot: face, bevel: 0.015 });
  for (const [dx, dz] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) B.box(x + dx, z + dz, 0.04, 0.04, 0, 0.42, 'Metal', { bevel: 0.003 });
  B.solid(x, z, 0.44, 0.44, { cat: true, top: 0.5, name: 'chair' });
  seat(B, x, z, 0.47, face, 'chair');
}

// a flat rug or a painting, with the texture stretched over it once
function rug(B, geo, mat, x, y, z) { geo.rotateX(-Math.PI / 2); B.put(geo, mat, x, y, z); }
function picture(B, mat, x, y, z, w, h, ry) { B.put(new THREE.PlaneGeometry(w, h), mat, x, y, z, ry); }

// somewhere the player can sit: y = seat height, face = yaw the sitter looks along
function seat(B, x, z, y, face, name) { (B.extra.seats ??= []).push({ x, z, y, face, name }); }
// a wall picture the player can put their own photo into (plane faces yaw ry)
function frame(B, id, x, y, z, w, h, ry) { (B.extra.frames ??= []).push({ id, x, y, z, w, h, ry }); }

// a potted plant: the pot and soil are baked in; the leaves are live (plants.js) so they can wilt, die and regrow
function plant(B, x, z, r, h, leaves, y0 = 0) {
  B.cyl(x, z, r, y0, h, 'Pot', { r2: r * 0.78 });
  B.cyl(x, z, r * 0.9, y0 + h - 0.02, 0.03, 'Soil');
  (B.extra.plants ??= []).push({ x, z, r, soil: y0 + h + 0.01, leaves });
}

export function buildHouse(B) {
  // ---------------------------------------------------------------- floors, ceiling
  B.quad(XMIN, ZMIN, XW, ZW, 0, 'FloorWood', 0.5);
  B.quad(XW, ZMIN, XMAX, ZW, 0, 'FloorTile', 1.0);
  B.quad(XMIN, ZW, XMAX, ZMAX, 0, 'FloorWood', 0.5);
  B.quad(XMIN, ZMIN, XMAX, ZMAX, H, 'Ceiling', 1, { down: true, layer: 'roof' });

  // ---------------------------------------------------------------- walls
  wall(B, 'x', ZMIN, XMIN - T / 2, XMAX + T / 2, W_N, [0, -1]);
  wall(B, 'x', ZMAX, XMIN - T / 2, XMAX + T / 2, W_S, [0, 1]);
  wall(B, 'z', XMIN, ZMIN, ZMAX, W_W, [-1, 0]);
  wall(B, 'z', XMAX, ZMIN, ZMAX, W_E, [1, 0]);
  wall(B, 'x', ZW, XMIN, XMAX, D_H, null);
  wall(B, 'z', XW, ZMIN, ZW, [], null);
  // door colliders (removed while open)
  B.solid(DOORS.front.x, ZMAX, 1.0, 0.2, { name: 'door', door: 'front' });
  B.solid(DOORS.back.x, ZMIN, 1.0, 0.2, { name: 'door', door: 'back' });
  // thresholds
  B.box(DOORS.front.x, ZMAX, 1.0, T + 0.06, 0, 0.012, 'WoodDark', { bevel: 0 });
  B.box(DOORS.back.x, ZMIN, 1.0, T + 0.06, 0, 0.012, 'WoodDark', { bevel: 0 });

  // ---------------------------------------------------------------- roof
  roof(B);

  // ================================================================ BEDROOM (x -7..0, z -6..-0.5)
  // bed: headboard on the west wall, foot pointing east
  const bx = -5.75, bz = -3.4;
  B.furn('BedFrame', bx, bz, 2.2, 1.7, 0.12, 0.28, 'WoodDark', { bevel: 0.03 });
  for (const [dx, dz] of [[-1.0, -0.78], [1.0, -0.78], [-1.0, 0.78], [1.0, 0.78]]) B.box(bx + dx, bz + dz, 0.08, 0.08, 0, 0.14, 'WoodDark');
  B.box(-6.88, bz, 0.12, 1.8, 0.1, 1.0, 'WoodDark', { bevel: 0.03 });
  B.box(bx + 0.02, bz, 2.08, 1.58, 0.38, 0.22, 'White', { bevel: 0.07, segs: 3 });
  B.box(bx + 0.62, bz, 1.25, 1.64, 0.46, 0.17, 'Teal', { bevel: 0.07, segs: 3 });
  B.box(bx, bz, 0.2, 1.64, 0.58, 0.1, 'Rose', { bevel: 0.04, segs: 3 });
  B.box(-6.45, bz - 0.42, 0.38, 0.62, 0.6, 0.14, 'Cushion2', { bevel: 0.06, segs: 3 });
  B.box(-6.45, bz + 0.42, 0.38, 0.62, 0.6, 0.14, 'White', { bevel: 0.06, segs: 3 });
  B.perch('bed', -5.2, 0.63, bz + 0.3, 'sleep', -1.2, 0.5);
  B.perch('bedFoot', -4.95, 0.63, bz - 0.45, 'sit', 1.6, 0.3);
  B.perch('bedPillow', -6.4, 0.74, bz - 0.4, 'sleep', 1.4, 0.2);
  // nightstands + lamp
  for (const nz of [bz - 1.2, bz + 1.2]) {
    B.furn('Nightstand', -6.7, nz, 0.45, 0.5, 0, 0.52, 'Wood', { bevel: 0.02 });
    B.box(-6.47, nz, 0.02, 0.4, 0.28, 0.16, 'WoodDark', { bevel: 0.005 });
  }
  B.cyl(-6.7, bz - 1.2, 0.07, 0.52, 0.04, 'Metal');
  B.cyl(-6.7, bz - 1.2, 0.012, 0.56, 0.2, 'Metal');
  B.cyl(-6.7, bz - 1.2, 0.14, 0.74, 0.2, 'LampShade', { r2: 0.09 });
  B.light(-6.6, 1.0, bz - 1.2, 0xffd9a0, 1.4, 5);
  B.perch('nightstand', -6.7, 0.52, bz + 1.2, 'sit', 1.6, 0.18);
  // art above the bed
  B.box(-6.92, bz, 0.03, 0.9, 1.45, 0.6, 'Frame', { bevel: 0.01 });
  picture(B, 'Art0', -6.889, 1.75, bz, 0.78, 0.48, Math.PI / 2);
  frame(B, 'bed', -6.885, 1.75, bz, 0.78, 0.48, Math.PI / 2);
  // desk under the north window, looking out over the garden
  const dx0 = -3.6, dz0 = -5.6;
  B.box(dx0, dz0, 1.5, 0.65, 0.72, 0.05, 'WoodLight', { bevel: 0.01 });
  for (const [ox, oz] of [[-0.7, -0.28], [0.7, -0.28], [-0.7, 0.28], [0.7, 0.28]]) B.box(dx0 + ox, dz0 + oz, 0.05, 0.05, 0, 0.72, 'Metal', { bevel: 0.005 });
  B.solid(dx0, dz0, 1.5, 0.65, { cat: true, top: 0.77, name: 'desk' });
  B.box(dx0 - 0.25, dz0 + 0.05, 0.34, 0.24, 0.77, 0.015, 'Metal', { bevel: 0.004 });
  B.box(dx0 - 0.25, dz0 - 0.07, 0.34, 0.012, 0.78, 0.22, 'Screen', { bevel: 0.004 });
  B.extra.laptop = { x: dx0 - 0.25, y: 0.89, z: dz0 - 0.0625, w: 0.31, h: 0.19, ry: 0 };
  plant(B, dx0 + 0.55, dz0 - 0.1, 0.07, 0.1, 5, 0.77);
  B.cyl(dx0, dz0 + 0.75, 0.22, 0.44, 0.05, 'Teal');
  B.cyl(dx0, dz0 + 0.75, 0.03, 0, 0.44, 'Metal');
  B.solid(dx0, dz0 + 0.75, 0.4, 0.4, { cat: true, top: 0.5, name: 'chair' });
  seat(B, dx0, dz0 + 0.75, 0.49, Math.PI, 'desk chair');
  B.perch('desk', dx0 + 0.15, 0.77, dz0 + 0.05, 'sit', Math.PI, 0.3);
  // dresser + mirror on the north wall
  B.furn('Dresser', -1.5, -5.73, 1.3, 0.5, 0, 0.9, 'WoodLight', { bevel: 0.02 });
  for (let i = 0; i < 3; i++) B.box(-1.5, -5.47, 1.1, 0.02, 0.12 + i * 0.26, 0.2, 'Wood', { bevel: 0.005 });
  B.box(-1.5, -5.93, 0.8, 0.03, 1.15, 0.8, 'Mirror', { bevel: 0.01 });
  B.perch('dresser', -1.25, 0.9, -5.73, 'sit', 0, 0.22);
  // wardrobe on the east wall
  B.furn('Wardrobe', -0.45, -4.4, 0.7, 1.7, 0, 2.15, 'Cabinet', { bevel: 0.02 });
  B.box(-0.81, -4.4, 0.02, 0.02, 0.05, 2.0, 'Wood', { bevel: 0 });
  B.box(-0.82, -4.5, 0.03, 0.04, 1.0, 0.1, 'Metal'); B.box(-0.82, -4.3, 0.03, 0.04, 1.0, 0.1, 'Metal');
  B.perch('wardrobe', -0.45, 2.15, -4.6, 'sleep', -1.6, 0.25);
  // bookshelf on the south wall
  B.furn('Bookshelf', -5.4, -0.75, 1.3, 0.34, 0, 1.9, 'Wood', { bevel: 0.015 });
  for (const y of [0.38, 0.78, 1.18, 1.58]) B.box(-5.4, -0.76, 1.26, 0.32, y, 0.03, 'WoodDark', { bevel: 0 });
  const bk = ['Book1', 'Book2', 'Book3', 'Book4'];
  [0.41, 0.81, 1.21].forEach((y, r) => {
    let xx = -5.95;
    for (let k = 0; k < 7; k++) {
      const w = 0.05 + ((k * 7 + r * 3) % 4) * 0.012, h = 0.2 + ((k * 5 + r) % 3) * 0.04;
      B.box(xx + w / 2, -0.78, w, 0.22, y, h, bk[(k + r) % 4], { bevel: 0.004 });
      xx += w + 0.006;
    }
  });
  B.perch('bookshelf', -5.4, 1.9, -0.75, 'sleep', Math.PI, 0.25);
  // rug, cat bed, litter tray
  B.cyl(-4.0, -3.3, 1.35, 0, 0.015, 'Rose', { seg: 48 });
  rug(B, new THREE.CircleGeometry(1.34, 64), 'RugBed', -4.0, 0.017, -3.3);
  B.cyl(-1.6, -2.5, 0.38, 0, 0.16, 'Rope', { seg: 32 });
  B.cyl(-1.6, -2.5, 0.3, 0.05, 0.13, 'Rose', { seg: 32 });
  B.perch('catbed', -1.6, 0.12, -2.5, 'sleep', 2.0, 0.15);
  B.box(-0.5, -1.05, 0.48, 0.62, 0, 0.13, 'Tray', { bevel: 0.03 });
  B.box(-0.5, -1.05, 0.4, 0.54, 0.02, 0.12, 'Litter', { bevel: 0.01 });
  B.box(-0.12, -1.05, 0.04, 0.5, 0.0, 0.01, 'Mat', { bevel: 0 });
  B.extra.tray = { x: -0.5, y: 0.14, z: -1.05, ax: -1.1, az: -1.05, yaw: Math.PI / 2 };
  B.light(-3.5, 2.4, -3.2, 0xfff0d8, 1.4, 9);
  B.cyl(-3.5, -3.2, 0.22, H - 0.04, 0.04, 'Light', { layer: 'roof' });

  // ================================================================ KITCHEN (x 0..7, z -6..-0.5)
  // north counter run with the sink under the window
  B.furn('CounterN', 3.725, -5.65, 3.75, 0.62, 0, 0.9, 'Cabinet', { bevel: 0.015 });
  B.box(3.725, -5.65, 3.81, 0.66, 0.9, 0.04, 'Counter', { bevel: 0.01 });
  for (let xx = 2.1; xx < 5.5; xx += 0.5) {
    B.box(xx, -5.33, 0.46, 0.02, 0.08, 0.74, 'White', { bevel: 0.01 });
    B.box(xx + 0.16, -5.31, 0.02, 0.02, 0.7, 0.1, 'Metal', { bevel: 0 });
  }
  B.box(3.9, -5.65, 0.7, 0.42, 0.885, 0.06, 'Metal', { bevel: 0.01 });
  for (let i = 0; i < 25; i++) for (let j = 0; j < 2; j++) {
    const x = 1.93 + i * 0.15 + (j % 2) * 0.07;
    if (x < 3.1 || x > 4.7) B.box(x, -5.91, 0.142, 0.012, 0.95 + j * 0.076, 0.07, 'Tile', { bevel: 0.004 });
  }
  for (const px of [2.9, 3.9]) {
    B.cyl(px, -3.2, 0.006, 2.02, H - 2.02, 'Black', { seg: 6 });
    B.cyl(px, -3.2, 0.16, 1.86, 0.17, 'Black', { r2: 0.05 });
    B.ell(px, 1.87, -3.2, 0.06, 0.05, 0.06, 'Light');
  }
  B.cyl(3.9, -5.9, 0.018, 0.94, 0.3, 'Metal');
  B.box(3.9, -5.8, 0.025, 0.2, 1.22, 0.025, 'Metal', { bevel: 0 });
  B.box(2.45, -5.82, 1.2, 0.34, 1.55, 0.8, 'Cabinet', { bevel: 0.015 });
  B.box(5.175, -5.82, 0.85, 0.34, 1.55, 0.8, 'Cabinet', { bevel: 0.015 });
  plant(B, 2.0, -5.75, 0.06, 0.1, 5, 0.94);
  B.perch('counterN1', 2.6, 0.94, -5.62, 'sit', 0, 0.22);
  B.perch('counterN2', 5.0, 0.94, -5.62, 'sit', 0, 0.22);
  // fridge in the corner
  B.furn('Fridge', 6.45, -5.55, 0.8, 0.78, 0, 1.95, 'Fridge', { bevel: 0.03 });
  B.box(6.45, -5.15, 0.78, 0.015, 1.3, 0.02, 'Black', { bevel: 0 });
  B.box(6.1, -5.15, 0.03, 0.04, 1.4, 0.4, 'Metal', { bevel: 0.005 });
  B.box(6.1, -5.15, 0.03, 0.04, 0.8, 0.4, 'Metal', { bevel: 0.005 });
  B.perch('fridge', 6.45, 1.95, -5.55, 'sleep', 0, 0.25);
  // east counter with the stove
  B.furn('CounterE', 6.65, -3.15, 0.62, 3.1, 0, 0.9, 'Cabinet', { bevel: 0.015 });
  B.box(6.65, -3.15, 0.66, 3.16, 0.9, 0.04, 'Counter', { bevel: 0.01 });
  for (let zz = -4.4; zz < -1.7; zz += 0.5) B.box(6.33, zz, 0.02, 0.46, 0.08, 0.74, 'White', { bevel: 0.01 });
  B.box(6.65, -2.25, 0.62, 0.64, 0.9, 0.035, 'Black', { bevel: 0.005 });
  for (const [ox, oz] of [[-0.14, -0.15], [0.14, -0.15], [-0.14, 0.15], [0.14, 0.15]]) B.cyl(6.65 + ox, -2.25 + oz, 0.075, 0.935, 0.012, 'Metal');
  B.box(6.75, -2.25, 0.4, 0.7, 1.45, 0.18, 'Metal', { bevel: 0.01 });
  B.box(6.88, -2.25, 0.12, 0.2, 1.63, 1.1, 'Metal', { bevel: 0.01 });
  B.perch('counterE', 6.62, 0.94, -3.9, 'sit', -Math.PI / 2, 0.22);
  B.perch('counterE2', 6.62, 0.94, -3.0, 'sleep', -Math.PI / 2, 0.22);
  // island with stools
  B.furn('Island', 3.4, -3.2, 1.8, 0.85, 0, 0.9, 'Cabinet', { bevel: 0.015 });
  B.box(3.4, -3.15, 1.96, 1.0, 0.9, 0.04, 'Counter', { bevel: 0.01 });
  B.cyl(3.15, -3.25, 0.15, 0.94, 0.08, 'Yellow', { r2: 0.19 });
  B.ell(3.12, 1.03, -3.25, 0.05, 0.05, 0.05, 'Red'); B.ell(3.2, 1.03, -3.2, 0.05, 0.05, 0.05, 'Plant');
  for (const sx of [2.9, 3.9]) {
    B.cyl(sx, -2.4, 0.17, 0.62, 0.06, 'Orange');
    B.cyl(sx, -2.4, 0.025, 0, 0.62, 'Metal');
    B.cyl(sx, -2.4, 0.16, 0, 0.02, 'Metal');
    B.solid(sx, -2.4, 0.34, 0.34, { cat: true, top: 0.68, name: 'stool' });
    seat(B, sx, -2.4, 0.68, Math.PI, 'stool');
  }
  B.perch('island', 3.85, 0.94, -3.15, 'sit', Math.PI, 0.3);
  B.perch('stool', 2.9, 0.68, -2.4, 'sit', Math.PI, 0.14);
  // feeding station on the west wall
  B.box(0.45, -2.97, 0.6, 0.95, 0, 0.012, 'Mat', { bevel: 0.006 });
  B.cyl(0.38, -2.75, 0.13, 0.012, 0.06, 'Bowl', { r2: 0.16 });
  B.cyl(0.38, -3.2, 0.12, 0.012, 0.06, 'White', { r2: 0.15 });
  B.cyl(0.38, -3.2, 0.11, 0.06, 0.005, 'Water');
  B.extra.bowl = { x: 0.38, y: 0.072, z: -2.75, ax: 0.85, az: -2.75, yaw: -Math.PI / 2 };
  // bin, kitchen clock, plant by the arch
  B.cyl(0.4, -0.95, 0.2, 0, 0.5, 'Metal', { r2: 0.17 });
  B.solid(0.4, -0.95, 0.42, 0.42, { name: 'bin' });
  B.cyl(0.1, -4.6, 0.17, 1.85, 0.03, 'White'); // clock face (rotated look is fine from afar)
  B.box(0.1, -4.6, 0.04, 0.3, 1.85, 0.3, 'White', { bevel: 0.1 });
  B.box(0.13, -4.6, 0.01, 0.02, 1.99, 0.1, 'Black', { bevel: 0 });
  plant(B, 6.45, -0.95, 0.24, 0.4, 7);
  B.solid(6.45, -0.95, 0.5, 0.5, { name: 'plant' });
  B.light(3.5, 2.4, -3.2, 0xfff6e8, 1.6, 9);
  B.cyl(3.5, -3.2, 0.22, H - 0.04, 0.04, 'Light', { layer: 'roof' });

  // ================================================================ LIVING ROOM (x -7..7, z -0.5..6)
  // lounge: TV on the west wall, sofa facing it
  B.box(-4.2, 2.6, 3.4, 3.6, 0, 0.015, 'Blue', { bevel: 0.005 });
  rug(B, new THREE.PlaneGeometry(3.32, 3.52), 'RugLiving', -4.2, 0.017, 2.6);
  B.furn('TVUnit', -6.75, 2.6, 0.4, 1.9, 0, 0.5, 'WoodDark', { bevel: 0.015 });
  B.box(-6.78, 2.6, 0.12, 0.3, 0.5, 0.12, 'Black', { bevel: 0.01 });
  B.box(-6.8, 2.6, 0.05, 1.3, 0.62, 0.74, 'Screen', { bevel: 0.01 });
  B.extra.tv = { x: -6.772, y: 0.99, z: 2.6, w: 1.22, h: 0.68, ry: Math.PI / 2, watch: { x0: -6.2, x1: -5.25, z0: 1.55, z1: 3.65 } };
  B.perch('tvunit', -6.75, 0.5, 1.95, 'sit', Math.PI / 2, 0.18);
  const sx = -3.0, sz = 2.6;
  B.furn('SofaBase', sx, sz, 0.95, 2.5, 0.12, 0.3, 'SofaGreenDark', { bevel: 0.05, segs: 3 });
  B.box(sx + 0.36, sz, 0.28, 2.5, 0.12, 0.85, 'SofaGreen', { bevel: 0.08, segs: 3 });
  B.box(sx, sz - 1.2, 0.95, 0.26, 0.12, 0.55, 'SofaGreen', { bevel: 0.08, segs: 3 });
  B.box(sx, sz + 1.2, 0.95, 0.26, 0.12, 0.55, 'SofaGreen', { bevel: 0.08, segs: 3 });
  for (let i = 0; i < 3; i++) B.box(sx - 0.08, sz - 0.76 + i * 0.76, 0.7, 0.72, 0.42, 0.14, 'SofaGreen', { bevel: 0.05, segs: 3 });
  B.box(sx + 0.15, sz - 0.9, 0.14, 0.4, 0.58, 0.38, 'Cushion1', { bevel: 0.05, rot: 0.25, segs: 3 });
  B.box(sx + 0.15, sz + 0.9, 0.14, 0.4, 0.58, 0.38, 'Cushion2', { bevel: 0.05, rot: -0.25, segs: 3 });
  B.perch('sofaL', sx - 0.1, 0.58, sz - 0.6, 'sleep', -Math.PI / 2, 0.3);
  B.perch('sofaR', sx - 0.1, 0.58, sz + 0.6, 'sit', -Math.PI / 2, 0.3);
  B.perch('sofaBack', sx + 0.38, 0.98, sz + 0.1, 'sleep', 0, 0.2);
  for (let i = 0; i < 3; i++) seat(B, sx - 0.08, sz - 0.76 + i * 0.76, 0.56, -Math.PI / 2, 'sofa');
  // coffee table
  B.box(-4.6, 2.6, 0.65, 1.15, 0.34, 0.05, 'White', { bevel: 0.015 });
  for (const [ox, oz] of [[-0.27, -0.5], [0.27, -0.5], [-0.27, 0.5], [0.27, 0.5]]) B.box(-4.6 + ox, 2.6 + oz, 0.05, 0.05, 0, 0.34, 'Metal', { bevel: 0.003 });
  B.solid(-4.6, 2.6, 0.65, 1.15, { cat: true, top: 0.4, name: 'coffee' });
  B.box(-4.6, 2.4, 0.2, 0.28, 0.39, 0.012, 'Red', { bevel: 0.002, rot: 0.3 });
  B.cyl(-4.55, 2.95, 0.04, 0.39, 0.09, 'Cushion2');
  B.perch('coffee', -4.6, 0.4, 2.75, 'sit', Math.PI / 2, 0.25);
  // armchair angled towards the TV
  const ax = -5.0, az = 5.0, af = Math.atan2(-6.75 - ax, 2.6 - az), afx = Math.sin(af), afz = Math.cos(af);
  B.furn('ArmBase', ax, az, 0.95, 0.9, 0.1, 0.32, 'Orange', { rot: af, bevel: 0.05, segs: 3 });
  B.box(ax - afx * 0.32, az - afz * 0.32, 0.95, 0.28, 0.1, 0.85, 'Orange', { rot: af, bevel: 0.07, segs: 3 });
  B.box(ax - afz * 0.42, az + afx * 0.42, 0.24, 0.9, 0.1, 0.55, 'Orange', { rot: af, bevel: 0.07, segs: 3 });
  B.box(ax + afz * 0.42, az - afx * 0.42, 0.24, 0.9, 0.1, 0.55, 'Orange', { rot: af, bevel: 0.07, segs: 3 });
  B.box(ax + afx * 0.04, az + afz * 0.04, 0.6, 0.62, 0.42, 0.12, 'Cushion2', { rot: af, bevel: 0.05, segs: 3 });
  B.perch('armchair', ax + afx * 0.05, 0.55, az + afz * 0.05, 'sleep', af, 0.25);
  seat(B, ax + afx * 0.05, az + afz * 0.05, 0.54, af, 'armchair');
  // floor lamp by the sofa
  B.cyl(-3.0, 4.35, 0.18, 0, 0.03, 'Metal');
  B.cyl(-3.0, 4.35, 0.015, 0.03, 1.5, 'Metal');
  B.cyl(-3.0, 4.35, 0.25, 1.5, 0.3, 'LampShade', { r2: 0.15 });
  B.solid(-3.0, 4.35, 0.4, 0.4, { name: 'floorlamp' });
  // cat tree in the corner + scratch post
  const tx = -6.3, tz = 0.3;
  B.cyl(tx, tz, 0.4, 0, 0.1, 'Carpet');
  B.cyl(tx, tz, 0.09, 0.1, 1.5, 'Rope');
  B.cyl(tx, tz, 0.36, 0.55, 0.07, 'Carpet');
  B.cyl(tx, tz, 0.3, 1.2, 0.07, 'Carpet');
  B.cyl(tx, tz, 0.34, 1.62, 0.07, 'Carpet');
  B.box(tx, tz, 0.48, 0.48, 0.62, 0.55, 'Wood', { bevel: 0.02 });
  B.cyl(tx + 0.25, tz, 0.12, 0.7, 0.03, 'Black', { seg: 16 });
  B.ell(tx + 0.38, 1.35, tz + 0.2, 0.05, 0.05, 0.05, 'Red');
  B.solid(tx, tz, 0.8, 0.8, { name: 'catTree' });
  B.perch('treeTop', tx, 1.7, tz, 'sleep', 1.2, 0.26);
  B.perch('treeMid', tx, 1.27, tz, 'sit', 0.2, 0.22);
  B.box(-0.9, 0.25, 0.5, 0.5, 0, 0.06, 'Carpet', { bevel: 0.01 });
  B.cyl(-0.9, 0.25, 0.07, 0.06, 0.7, 'Rope');
  B.box(-0.9, 0.25, 0.4, 0.4, 0.76, 0.05, 'Carpet', { bevel: 0.01 });
  B.solid(-0.9, 0.25, 0.5, 0.5, { name: 'scratch' });
  B.perch('scratch', -0.9, 0.81, 0.25, 'sit', 0, 0.16);
  // dining corner near the kitchen arch
  const dtx = 3.6, dtz = 2.4;
  B.box(dtx, dtz, 1.5, 0.9, 0.72, 0.05, 'WoodLight', { bevel: 0.015 });
  for (const [ox, oz] of [[-0.68, -0.38], [0.68, -0.38], [-0.68, 0.38], [0.68, 0.38]]) B.box(dtx + ox, dtz + oz, 0.06, 0.06, 0, 0.72, 'Wood', { bevel: 0.005 });
  B.solid(dtx, dtz, 1.5, 0.9, { cat: true, top: 0.77, name: 'table' });
  B.cyl(dtx + 0.3, dtz, 0.06, 0.77, 0.16, 'Glass');
  B.ell(dtx + 0.3, 0.98, dtz, 0.08, 0.08, 0.08, 'Pink');
  B.perch('table', dtx - 0.2, 0.77, dtz, 'sit', 0, 0.4);
  for (const [cx, cz, f] of [[dtx - 0.4, dtz - 0.78, 0], [dtx + 0.4, dtz - 0.78, 0], [dtx - 0.4, dtz + 0.78, Math.PI], [dtx + 0.4, dtz + 0.78, Math.PI]]) chair(B, cx, cz, f, 'Orange');
  B.perch('chair', dtx + 0.4, 0.5, dtz + 0.78, 'sleep', Math.PI, 0.16);
  // window seat on the east wall
  B.furn('WinSeat', 6.6, 2.6, 0.7, 2.5, 0, 0.45, 'WoodLight', { bevel: 0.02 });
  B.box(6.6, 2.6, 0.64, 2.4, 0.45, 0.1, 'Teal', { bevel: 0.04, segs: 3 });
  B.perch('winseat1', 6.55, 0.58, 1.9, 'sleep', Math.PI / 2, 0.3);
  B.perch('winseat2', 6.55, 0.58, 3.3, 'sit', Math.PI / 2, 0.3);
  seat(B, 6.5, 2.0, 0.55, -Math.PI / 2, 'window seat'); seat(B, 6.5, 3.2, 0.55, -Math.PI / 2, 'window seat');
  // sideboard under the south-east window, plant in the corner
  B.furn('Sideboard', 4.6, 5.72, 2.2, 0.45, 0, 0.8, 'WoodDark', { bevel: 0.02 });
  for (let i = 0; i < 4; i++) B.box(3.78 + i * 0.55, 5.48, 0.5, 0.02, 0.08, 0.64, 'Wood', { bevel: 0.008 });
  B.box(4.0, 5.75, 0.3, 0.2, 0.8, 0.12, 'Book2', { bevel: 0.01 });
  B.ell(4.45, 0.92, 5.74, 0.09, 0.12, 0.09, 'Teal'); B.cyl(4.45, 5.74, 0.035, 1.02, 0.09, 'Teal', { r2: 0.05 });
  B.ell(4.68, 0.87, 5.74, 0.07, 0.07, 0.07, 'Pot'); B.cyl(4.68, 5.74, 0.03, 0.92, 0.05, 'Pot', { r2: 0.04 });
  B.perch('sideboard', 5.1, 0.8, 5.72, 'sit', Math.PI, 0.25);
  plant(B, 6.4, 5.45, 0.28, 0.5, 9);
  B.solid(6.4, 5.45, 0.6, 0.6, { name: 'plant' });
  plant(B, -6.4, 5.45, 0.26, 0.45, 8);
  B.solid(-6.4, 5.45, 0.58, 0.58, { name: 'plant' });
  // entrance: doormat, bench, adoption carrier
  B.box(DOORS.front.x, 5.45, 1.1, 0.7, 0, 0.012, 'Red', { bevel: 0.004 });
  B.furn('Bench', 2.45, 5.75, 1.0, 0.38, 0, 0.45, 'WoodLight', { bevel: 0.02 });
  B.box(2.2, 5.75, 0.25, 0.14, 0.45, 0.1, 'Book3', { bevel: 0.02 });
  B.perch('bench', 2.7, 0.45, 5.75, 'sit', Math.PI, 0.18);
  seat(B, 2.35, 5.72, 0.45, Math.PI, 'bench');
  B.box(-0.7, 5.6, 0.8, 0.55, 0, 0.32, 'Blue', { bevel: 0.04 });
  B.box(-0.7, 5.6, 0.83, 0.58, 0.32, 0.05, 'White', { bevel: 0.02 });
  B.box(-0.7, 5.31, 0.5, 0.02, 0.06, 0.22, 'Black', { bevel: 0 });
  B.box(-0.7, 5.6, 0.3, 0.05, 0.37, 0.06, 'Metal', { bevel: 0.01 });
  B.solid(-0.7, 5.6, 0.85, 0.6, { name: 'carrier' });
  B.extra.carrier = { x: -0.7, y: 0.2, z: 5.0 };
  // jigsaw table with a chair
  const jx = -1.3, jz = 3.1;
  B.box(jx, jz, 1.04, 0.74, 0.56, 0.05, 'WoodLight', { bevel: 0.015 });
  for (const [ox, oz] of [[-0.45, -0.3], [0.45, -0.3], [-0.45, 0.3], [0.45, 0.3]]) B.box(jx + ox, jz + oz, 0.05, 0.05, 0, 0.56, 'Wood', { bevel: 0.005 });
  B.solid(jx, jz, 1.04, 0.74, { cat: true, top: 0.62, name: 'puzzle' });
  B.perch('puzzle', jx + 0.15, 0.62, jz, 'sit', 0, 0.3);
  chair(B, jx, jz + 0.72, Math.PI, 'Teal');
  // wall art
  B.box(-4.5, -0.42, 0.9, 0.03, 1.45, 0.6, 'Frame', { bevel: 0.01 });
  picture(B, 'Art1', -4.5, 1.75, -0.389, 0.78, 0.48, 0);
  frame(B, 'lounge', -4.5, 1.75, -0.385, 0.78, 0.48, 0);
  B.box(-1.6, 5.92, 0.7, 0.03, 1.4, 0.5, 'Frame', { bevel: 0.01 });
  picture(B, 'Art2', -1.6, 1.65, 5.889, 0.6, 0.4, Math.PI);
  frame(B, 'hall', -1.6, 1.65, 5.885, 0.6, 0.4, Math.PI);
  B.box(1.9, -0.42, 0.6, 0.03, 1.5, 0.45, 'Frame', { bevel: 0.01 });
  picture(B, 'Art3', 1.9, 1.725, -0.389, 0.5, 0.35, 0);
  frame(B, 'dining', 1.9, 1.725, -0.385, 0.5, 0.35, 0);
  for (const [lx, lz, i] of [[-4.3, 2.6, 1.6], [3.6, 2.4, 1.4], [0.9, 4.4, 1.2]]) {
    B.light(lx, 2.4, lz, 0xfff3e0, i, 9);
    B.cyl(lx, lz, 0.22, H - 0.04, 0.04, 'Light', { layer: 'roof' });
  }

  B.extra.spawn = { x: 1.0, z: 4.4, yaw: 0 };
}

// gable roof over the house, ridge running east-west
function roof(B) {
  const ov = 0.45, x0 = XMIN - ov, x1 = XMAX + ov, z0 = ZMIN - ov, z1 = ZMAX + ov, y0 = H - 0.02, ridge = H + 2.1, th = 0.12;
  const slope = (za, zb) => {
    const pos = [], uv = [];
    const quad = (a, b, c, d) => { pos.push(...a, ...b, ...c, ...a, ...c, ...d); };
    const A = [x0, y0, za], Bp = [x1, y0, za], C = [x1, ridge, zb], D = [x0, ridge, zb];
    quad(A, Bp, C, D); quad(A, D, C, Bp);
    const At = A.map((v, i) => (i === 1 ? v - th : v)), Bt = Bp.map((v, i) => (i === 1 ? v - th : v));
    quad(At, Bt, Bp, A); quad(At, A, Bp, Bt);          // fascia board
    for (let i = 0; i < pos.length; i += 3) uv.push(pos[i] * 0.8, (pos[i + 1] - y0) * 1.6 + Math.abs(pos[i + 2]) * 0.2);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    return g;
  };
  B.raw(slope(z0, 0), 'Roof', 'roof');
  B.raw(slope(z1, 0), 'Roof', 'roof');
  // gable ends (siding)
  const yz = (z) => y0 + (ridge - y0) * (1 - Math.abs(z) / (ZMAX + ov));
  for (const [xx, ry] of [[XMIN - T / 2 - 0.001, -Math.PI / 2], [XMAX + T / 2 + 0.001, Math.PI / 2]]) {
    const s = new THREE.Shape();
    s.moveTo(-6, H); s.lineTo(6, H); s.lineTo(6, yz(6)); s.lineTo(0, ridge - 0.04); s.lineTo(-6, yz(-6)); s.closePath();
    const g = new THREE.ShapeGeometry(s); g.rotateY(ry); g.translate(xx, 0, 0);
    B.raw(g, 'Wall', 'roof');
  }
  // chimney
  B.box(-4.2, -2.2, 0.7, 0.7, H + 0.8, 1.9, 'Brick', { bevel: 0.01, layer: 'roof' });
  B.box(-4.2, -2.2, 0.82, 0.82, H + 2.66, 0.1, 'Concrete', { bevel: 0.01, layer: 'roof' });
}
