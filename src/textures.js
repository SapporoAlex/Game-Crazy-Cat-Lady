// Procedural PBR textures: colour, normal and roughness maps painted in code (nothing to download).
import * as THREE from 'three';

let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// tileable value noise: u, v in 0..1, f = whole number of cells across the tile
const lattice = new Float32Array(4096).map(() => rand());
const at = (x, y, s) => lattice[(x * 73 + y * 151 + s * 37) & 4095];
function noise(u, v, fx, fy = fx, s = 0) {
  const x = u * fx, y = v * fy, xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const x0 = ((xi % fx) + fx) % fx, x1 = (x0 + 1) % fx, y0 = ((yi % fy) + fy) % fy, y1 = (y0 + 1) % fy;
  const sx = xf * xf * (3 - 2 * xf), sy = yf * yf * (3 - 2 * yf);
  const a = at(x0, y0, s), b = at(x1, y0, s), c = at(x0, y1, s), d = at(x1, y1, s);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
const fbm = (u, v, f, o = 4, s = 0) => { let t = 0, a = 0.5; for (let i = 0; i < o; i++) { t += a * noise(u, v, f << i, f << i, s + i); a *= 0.5; } return t / (1 - 0.5 ** o); };

function canvasTexture(c, srgb) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}
const canvas = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

/** fn(u, v) -> [r, g, b, height, roughness]; returns { map, normalMap, roughnessMap } */
function pbr(size, fn, { bump = 2, repeat = 1 } = {}) {
  const col = canvas(size), nrm = canvas(size), rgh = canvas(size);
  const cg = col.getContext('2d'), ng = nrm.getContext('2d'), rg = rgh.getContext('2d');
  const ci = cg.createImageData(size, size), ni = ng.createImageData(size, size), ri = rg.createImageData(size, size);
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, p = fn(x / size, y / size);
    ci.data[i * 4] = p[0]; ci.data[i * 4 + 1] = p[1]; ci.data[i * 4 + 2] = p[2]; ci.data[i * 4 + 3] = 255;
    h[i] = p[3];
    const r = clamp(p[4] ?? 1) * 255;
    ri.data[i * 4] = ri.data[i * 4 + 1] = ri.data[i * 4 + 2] = r; ri.data[i * 4 + 3] = 255;
  }
  const H = (x, y) => h[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4;
    const dx = (H(x - 1, y) - H(x + 1, y)) * bump, dy = (H(x, y + 1) - H(x, y - 1)) * bump, l = Math.hypot(dx, dy, 1);
    ni.data[i] = (dx / l) * 127.5 + 127.5; ni.data[i + 1] = (dy / l) * 127.5 + 127.5; ni.data[i + 2] = (1 / l) * 127.5 + 127.5; ni.data[i + 3] = 255;
  }
  cg.putImageData(ci, 0, 0); ng.putImageData(ni, 0, 0); rg.putImageData(ri, 0, 0);
  const out = { map: canvasTexture(col, true), normalMap: canvasTexture(nrm), roughnessMap: canvasTexture(rgh) };
  for (const t of Object.values(out)) t.repeat.set(repeat, repeat);
  return out;
}
const grey = (v, h, r = 1) => [v, v, v, h, r];

export function woodFloor() {
  const rows = 12, joints = [...Array(rows)].map(() => [rand(), rand()]), tone = [...Array(rows * 3)].map(() => rand());
  return pbr(1024, (u, v) => {
    const row = Math.floor(v * rows), fv = v * rows - row;
    const [a, b] = joints[row], p = Math.min(a, b), q = Math.max(a, b);
    const seg = u < p ? 0 : u < q ? 1 : 0;
    const t = tone[row * 3 + seg];
    const wob = fbm(u, v, 2, 2, 1) * 1.4;
    const grain = noise(u, fv / rows + wob * 0.012 + t, 6, 220, 2) * 0.6 + noise(u, v + wob * 0.006, 24, 500, 3) * 0.4;
    const figure = Math.pow(Math.abs(Math.sin((v * rows * 3 + fbm(u, v, 2, 2, row & 7) * 3) * Math.PI)), 8);
    const gap = Math.min(fv, 1 - fv) / rows, jd = Math.min(Math.abs(u - a), Math.abs(u - b));
    const seam = 1 - Math.min(smooth(0, 0.0016, gap), smooth(0, 0.0014, jd));
    const k = (0.86 + t * 0.24) * (0.87 + grain * 0.25 - figure * 0.07) * (1 - seam * 0.55);
    return [182 * k, 128 * k, 80 * k, grain * 0.15 - seam * 1.2, 0.34 + grain * 0.16 + seam * 0.4];
  }, { bump: 1.6 });
}

export function tileFloor() {
  return pbr(512, (u, v) => {
    const n = 4, cx = Math.floor(u * n), cy = Math.floor(v * n), fx = u * n - cx, fy = v * n - cy;
    const edge = Math.min(fx, 1 - fx, fy, 1 - fy), grout = 1 - smooth(0.006, 0.02, edge);
    const light = (cx + cy) % 2 === 0;
    const vein = Math.pow(1 - Math.abs(Math.sin((u * 3 + v * 2 + fbm(u, v, 5, 5, 4) * 2.6) * Math.PI)), 14);
    const cloud = fbm(u, v, 6, 4, 5);
    let c = light ? [236, 231, 222] : [108, 126, 122];
    c = c.map((x) => x * (0.9 + cloud * 0.18) + vein * (light ? -34 : 60));
    if (grout) c = c.map((x, i) => x + ([168, 162, 152][i] - x) * grout);
    return [c[0], c[1], c[2], smooth(0, 0.05, edge) - grout * 0.6, 0.12 + grout * 0.7 + cloud * 0.06];
  }, { bump: 2.2 });
}

/** neutral woven cloth; the material colour tints it */
export function fabric() {
  return pbr(256, (u, v) => {
    const n = 64, a = Math.sin(u * n * Math.PI), b = Math.sin(v * n * Math.PI);
    const over = (Math.floor(u * n) + Math.floor(v * n)) % 2 === 0;
    const h = over ? Math.abs(a) : Math.abs(b);
    const fuzz = noise(u, v, 128, 128, 6), mottled = fbm(u, v, 4, 4, 7);
    return grey(196 + h * 26 + fuzz * 34 + mottled * 26 - 14, h * 0.8 + fuzz * 0.5, 0.95);
  }, { bump: 1.3 });
}

/** neutral furniture wood grain */
export function grain() {
  return pbr(512, (u, v) => {
    const wob = fbm(u, v, 3, 4, 8);
    const ring = Math.pow(Math.abs(Math.sin((v * 14 + wob * 6) * Math.PI)), 0.35);
    const fine = noise(u, v + wob * 0.05, 10, 320, 9);
    const k = 0.72 + ring * 0.2 + fine * 0.18;
    return grey(255 * clamp(k), fine * 0.3 + ring * 0.2, 0.55 + fine * 0.3);
  }, { bump: 1 });
}

export function plaster() {
  return pbr(512, (u, v) => {
    const a = fbm(u, v, 24, 4, 10), b = noise(u, v, 256, 256, 11);
    return grey(236 + a * 18, a * 1.6 + b * 0.35, 0.95);
  }, { bump: 0.9 });
}

/** pitted neutral surface for stone, concrete, soil */
export function stone() {
  return pbr(512, (u, v) => {
    const a = fbm(u, v, 8, 5, 12), b = noise(u, v, 180, 180, 13), pit = smooth(0.78, 0.9, noise(u, v, 90, 90, 14));
    return grey(190 + a * 70 + b * 22 - pit * 50 - 10, a * 2 + b * 0.5 - pit, 0.9);
  }, { bump: 1.4 });
}

export function marble() {
  return pbr(512, (u, v) => {
    const w = fbm(u, v, 4, 5, 15);
    const vein = Math.pow(1 - Math.abs(Math.sin((u * 2 + v + w * 3) * Math.PI)), 9);
    const k = 0.93 + fbm(u, v, 8, 4, 16) * 0.1 - vein * 0.3;
    return [238 * k, 234 * k, 228 * k, 0, 0.18];
  }, { bump: 0 });
}

export function brushed() {
  return pbr(256, (u, v) => { const a = noise(u, v, 3, 200, 17); return grey(230 + a * 25, a * 0.3, 0.7 + a * 0.6); }, { bump: 0.6 });
}

export function brick() {
  const tone = [...Array(64)].map(() => rand());
  return pbr(512, (u, v) => {
    const rows = 8, r = Math.floor(v * rows), x = u * 4 + (r % 2) * 0.5, k = Math.floor(x) % 4;
    const fx = x - Math.floor(x), fy = v * rows - r, t = tone[(r * 4 + k) & 63];
    const m = 1 - Math.min(smooth(0.015, 0.045, Math.min(fx, 1 - fx)), smooth(0.05, 0.13, Math.min(fy, 1 - fy)));
    const g = fbm(u, v, 24, 4, 18);
    const brickC = [150 + t * 50, 66 + t * 24, 48 + t * 14].map((c) => c * (0.75 + g * 0.5));
    const mortar = [196, 188, 174].map((c) => c * (0.85 + g * 0.3));
    const c = brickC.map((x, i) => x + (mortar[i] - x) * m);
    return [c[0], c[1], c[2], (1 - m) * 2 + g, 0.9];
  }, { bump: 1.5 });
}

export function shingles(rgb = [128, 62, 50]) {
  const tone = [...Array(128)].map(() => rand());
  return pbr(512, (u, v) => {
    const rows = 10, r = Math.floor(v * rows), x = u * 8 + (r % 2) * 0.5, k = Math.floor(x) % 8;
    const fx = x - Math.floor(x), fy = v * rows - r, t = tone[(r * 8 + k) & 127];
    const gap = 1 - smooth(0.02, 0.06, Math.min(fx, 1 - fx)), lip = fy, g = fbm(u, v, 32, 3, 19);
    const s = (0.72 + t * 0.45) * (0.7 + lip * 0.35) * (0.85 + g * 0.3) * (1 - gap * 0.45);
    return [rgb[0] * s, rgb[1] * s, rgb[2] * s, lip * 3 - gap * 2 + g, 0.85];
  }, { bump: 1.6 });
}

export function ground(base, specks, count = 90) {
  const rgb = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
  const B = rgb(base), S = specks.map(rgb);
  return pbr(512, (u, v) => {
    const a = fbm(u, v, 6, 5, 20), n = noise(u, v, count, count, 21), i = Math.floor(noise(u, v, count, count, 22) * S.length);
    const t = smooth(0.55, 0.75, n), s = S[Math.min(i, S.length - 1)], k = 0.82 + a * 0.36;
    return [(B[0] + (s[0] - B[0]) * t) * k, (B[1] + (s[1] - B[1]) * t) * k, (B[2] + (s[2] - B[2]) * t) * k, n * 1.2 + a, 0.95];
  }, { bump: 1.4 });
}

// ------------------------------------------------------------------ painted (2D canvas) textures
export function rug(field, border, accent, { round = false } = {}) {
  const c = canvas(1024), g = c.getContext('2d'), S = 1024, M = S / 2;
  const hex = (n) => '#' + n.toString(16).padStart(6, '0');
  g.fillStyle = hex(field); g.fillRect(0, 0, S, S);
  const medallion = (x, y, r, n) => {
    for (let k = 4; k >= 1; k--) {
      g.fillStyle = hex(k % 2 ? accent : border); g.beginPath();
      for (let i = 0; i <= n * 2; i++) { const a = (i / (n * 2)) * Math.PI * 2, rr = r * (k / 4) * (i % 2 ? 0.78 : 1); g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
      g.fill();
    }
  };
  if (round) {
    [[500, border], [455, accent], [440, field], [330, border], [300, field]].forEach(([r, col]) => { g.fillStyle = hex(col); g.beginPath(); g.arc(M, M, r, 0, 7); g.fill(); });
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; medallion(M + Math.cos(a) * 385, M + Math.sin(a) * 385, 40, 6); }
    medallion(M, M, 220, 12);
  } else {
    [[0, border], [46, accent], [62, field], [130, accent], [146, border], [170, field]].forEach(([d, col]) => { g.fillStyle = hex(col); g.fillRect(d, d, S - 2 * d, S - 2 * d); });
    for (let i = 0; i < 12; i++) { const t = 62 + 34 + i * 76; medallion(t, 96, 30, 4); medallion(t, S - 96, 30, 4); medallion(96, t, 30, 4); medallion(S - 96, t, 30, 4); }
    medallion(M, M, 230, 10);
    for (const [x, y] of [[260, 260], [764, 260], [260, 764], [764, 764]]) medallion(x, y, 90, 6);
  }
  // wool pile
  for (let i = 0; i < 26000; i++) { g.fillStyle = rand() < 0.5 ? 'rgba(255,255,255,0.09)' : 'rgba(30,10,10,0.11)'; g.fillRect(rand() * S, rand() * S, 3, 3); }
  const t = canvasTexture(c, true); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}

export function painting(kind) {
  const c = canvas(384, 256), g = c.getContext('2d');
  const skies = [['#27406e', '#f3b27a'], ['#8fc3e8', '#eef3dd'], ['#3b2d55', '#e98d8a'], ['#6fa9b8', '#f6e3b4']][kind % 4];
  const sky = g.createLinearGradient(0, 0, 0, 190); sky.addColorStop(0, skies[0]); sky.addColorStop(1, skies[1]);
  g.fillStyle = sky; g.fillRect(0, 0, 384, 256);
  g.fillStyle = 'rgba(255,244,214,0.9)'; g.beginPath(); g.arc(90 + kind * 70, 80, 24, 0, 7); g.fill();
  const hills = ['#587268', '#3f5a4a', '#2c3f33'];
  hills.forEach((col, i) => {
    g.fillStyle = col; g.beginPath(); g.moveTo(0, 256);
    for (let x = 0; x <= 384; x += 8) g.lineTo(x, 150 + i * 34 + Math.sin(x * 0.015 * (i + 1) + kind * 2 + i * 4) * 22);
    g.lineTo(384, 256); g.fill();
  });
  for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(${rand() * 255 | 0},${rand() * 200 | 0},${rand() * 160 | 0},0.07)`; g.fillRect(rand() * 384, rand() * 256, 8, 3); }
  const t = canvasTexture(c, true); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}

/** a sprig of leaves on transparent ground, for foliage cards */
export function leafCard() {
  const c = canvas(256), g = c.getContext('2d');
  for (let i = 0; i < 70; i++) {
    const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * 100, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d;
    const len = 18 + rand() * 16, l = 24 + rand() * 30;
    g.save(); g.translate(x, y); g.rotate(a + rand() * 1.2 - 0.6);
    g.fillStyle = `hsl(${88 + rand() * 40},${42 + rand() * 22}%,${l}%)`;
    g.beginPath(); g.moveTo(-len, 0); g.quadraticCurveTo(0, -len * 0.62, len, 0); g.quadraticCurveTo(0, len * 0.62, -len, 0); g.fill();
    g.strokeStyle = `hsla(90,45%,${l + 18}%,0.8)`; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-len, 0); g.lineTo(len * 0.8, 0); g.stroke();
    g.restore();
  }
  const t = canvasTexture(c, true); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}
