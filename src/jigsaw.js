// The jigsaw on the living-room table: three pictures, 24 or 25 pieces each.
// Drag the loose pieces into the frame; they click into place when close. A cat on the table may knock some out again.
import { BASE } from './media.js';
import { flick, chime } from './audio.js';

const TAB = 20;
const BW = 900, BH = 440, FX = 24, FY = 60, SNAP = 20;   // the board, and where the frame sits on it
const AREA_W = 480, AREA_H = 320;                        // room for a landscape picture (also the size of the table top)

// the pictures, each cut to its own shape so nothing is cropped off (files in public/puzzles)
const PICTURES = [
  { file: 'catrix.webp', w: 340, h: 372, cols: 5, rows: 5 },
  { file: 'horse.webp', w: 480, h: 320, cols: 6, rows: 4 },
  { file: 'zombies.webp', w: 480, h: 270, cols: 6, rows: 4 },
];
/** call once, and wait for it, before making a Jigsaw */
export function loadPictures() {
  return Promise.all(PICTURES.map((p) => new Promise((done) => {
    p.img = new Image(); p.img.onload = p.img.onerror = done; p.img.src = BASE + 'puzzles/' + p.file;
  })));
}

function rng(seed) { let s = seed * 2654435761 >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// a cat's paw that reaches into the board before it swipes: [fur, stripes] per coat
const PAWS = { white: ['#f4f2ec', '#d8d4ca'], black: ['#34343c', '#15151a'], brown: ['#8a5c38', '#52341f'], orange: ['#ee9838', '#bb6418'], grey: ['#8f949f', '#666b76'], greytabby: ['#a6a6a6', '#4c4c4c'], yellow: ['#f3d287', '#d3a94e'] };
const REACH = 2.6, TAP = 80;   // seconds from the edge to the swipe; how near a tap has to be (board pixels)

/** one edge of a piece: straight (dir 0) or with a knob out (+1) / hole in (-1) */
function edge(p, x0, y0, x1, y1, dir) {
  if (!dir) { p.lineTo(x1, y1); return; }
  const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy), nx = (dy / len) * dir, ny = (-dx / len) * dir;
  const at = (t, o) => [x0 + dx * t + nx * o * TAB, y0 + dy * t + ny * o * TAB];
  p.lineTo(...at(0.36, 0));
  p.bezierCurveTo(...at(0.44, 0.1), ...at(0.28, 0.95), ...at(0.5, 0.95));
  p.bezierCurveTo(...at(0.72, 0.95), ...at(0.56, 0.1), ...at(0.64, 0));
  p.lineTo(x1, y1);
}
function piecePath(col, row, h, v, { w, h: ph, cols, rows }) {
  const p = new Path2D(), x = TAB, y = TAB, CW = w / cols, CH = ph / rows;
  p.moveTo(x, y);
  edge(p, x, y, x + CW, y, row ? -h[row - 1][col] : 0);
  edge(p, x + CW, y, x + CW, y + CH, col < cols - 1 ? v[row][col] : 0);
  edge(p, x + CW, y + CH, x, y + CH, row < rows - 1 ? h[row][col] : 0);
  edge(p, x, y + CH, x, y, col ? -v[row][col - 1] : 0);
  p.closePath();
  return p;
}

export class Jigsaw {
  constructor(onClose, onChange) {
    this.onClose = onClose; this.onChange = onChange; this.open = false; this.drag = null; this.paw = null;
    const root = this.root = document.createElement('div');
    root.id = 'jigsaw'; root.className = 'overlay hidden';
    root.innerHTML = `<div class="panel jig"><div class="jig-head"><b>🧩 Jigsaw</b><span></span><button data-s class="shoo hidden"></button><button data-n>New picture</button><button data-x class="primary">Leave it (Esc)</button></div><canvas width="${BW}" height="${BH}"></canvas></div>`;
    document.body.appendChild(root);
    this.count = root.querySelector('span'); this.cv = root.querySelector('canvas'); this.g = this.cv.getContext('2d');
    root.querySelector('[data-x]').onclick = () => onClose();
    root.querySelector('[data-n]').onclick = () => { this.start(this.n + 1); this.draw(); };
    this.shooBtn = root.querySelector('[data-s]');
    this.shooBtn.onclick = () => this.onShoo?.();
    this.table = document.createElement('canvas'); this.table.width = AREA_W; this.table.height = AREA_H;   // what the table top shows
    this.cv.addEventListener('pointerdown', (e) => this.down(e));
    addEventListener('pointermove', (e) => this.move(e));
    addEventListener('pointerup', () => this.up());
    addEventListener('pointercancel', () => this.up());
    this.start(1);
  }

  /** build picture n and its pieces; state = saved piece positions */
  start(n, state) {
    this.n = n; this.drag = null; this.paw = null;
    const P = this.pic = PICTURES[(n - 1) % PICTURES.length], { cols, rows, w: pw, h: ph } = P;
    const cw = this.cw = pw / cols, ch = this.ch = ph / rows;
    this.fx = FX + (AREA_W - pw) / 2; this.fy = FY + Math.max(0, AREA_H - ph) / 2;
    this.picture = document.createElement('canvas'); this.picture.width = pw; this.picture.height = ph;
    this.picture.getContext('2d').drawImage(P.img, 0, 0, pw, ph);
    const r = rng(n * 31 + 5), flip = () => (r() < 0.5 ? 1 : -1);
    const h = Array.from({ length: rows - 1 }, () => Array.from({ length: cols }, flip)), v = Array.from({ length: rows }, () => Array.from({ length: cols - 1 }, flip));
    this.pieces = [];
    for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
      const path = piecePath(col, row, h, v, P), img = document.createElement('canvas');
      img.width = Math.ceil(cw) + TAB * 2; img.height = Math.ceil(ch) + TAB * 2;
      const g = img.getContext('2d');
      g.save(); g.clip(path); g.drawImage(this.picture, TAB - col * cw, TAB - row * ch); g.restore();
      g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 1.5; g.stroke(path);
      g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 1; g.translate(1, 1); g.stroke(path);
      this.pieces.push({ i: row * cols + col, img, path, hx: this.fx + col * cw - TAB, hy: this.fy + row * ch - TAB, x: 0, y: 0, done: false });
    }
    this.pieces.forEach((p, i) => {
      const s = state?.[i];
      if (s) { p.done = !!s[2]; p.x = p.done ? p.hx : s[0]; p.y = p.done ? p.hy : s[1]; }
      else this.scatter(p, r);
    });
    this.order = [...this.pieces].sort(() => r() - 0.5);
    this.paintTable(); this.draw();
  }
  scatter(p, r = Math.random) { p.done = false; p.x = FX + AREA_W + 4 + r() * (BW - FX - AREA_W - this.cw - TAB * 2 - 8); p.y = 4 + r() * (BH - this.ch - TAB * 2 - 8); }
  get placed() { return this.pieces.filter((p) => p.done).length; }
  get complete() { return this.placed === this.pieces.length; }
  toJSON() { return { v: 2, n: this.n, p: this.pieces.map((p) => [Math.round(p.x), Math.round(p.y), p.done ? 1 : 0]) }; }
  load(d) { this.start(d?.n ?? 1, d?.v === 2 ? d.p : undefined); }   // older saves were cut differently
  /** a cat on the table: offer to shoo them */
  visitor(name) {
    if (name === this.visiting) return;
    this.visiting = name;
    this.shooBtn.classList.toggle('hidden', !name);
    this.shooBtn.textContent = `🐾 Shoo ${name ?? ''}!`;
  }
  /** a paw through the puzzle: knocks out up to k placed pieces, finished picture or not */
  disturb(k = 4, first = null) {
    const placed = this.pieces.filter((p) => p.done);
    if (!placed.length) return 0;
    if (this.drag) this.drag = null;
    let n = 0;
    for (; n < k && placed.length; n++) { const i = !n && placed.includes(first) ? placed.indexOf(first) : Math.floor(Math.random() * placed.length), p = placed.splice(i, 1)[0]; this.scatter(p); this.order.push(this.order.splice(this.order.indexOf(p), 1)[0]); }
    if (this.open) for (let i = 0; i < Math.min(n, 8); i++) setTimeout(() => flick(0.3), i * 40);
    this.paintTable(); this.draw();
    return n;
  }

  /** a paw creeps in towards a placed piece; strike(piece) is called if nobody taps it in time */
  reach(coat, strike) {
    const placed = this.pieces.filter((p) => p.done);
    if (this.paw || !placed.length) return;
    const piece = placed[Math.floor(Math.random() * placed.length)];
    const to = { x: piece.hx + TAB + this.cw / 2, y: piece.hy + TAB + this.ch / 2 };
    // in from whichever edge is nearest: left, top or bottom (the loose pieces are on the right)
    const from = [{ d: to.x, x: -90, y: to.y + 60 }, { d: to.y, x: to.x - 60, y: -90 }, { d: BH - to.y, x: to.x + 60, y: BH + 90 }].sort((a, b) => a.d - b.d)[0];
    this.paw = { piece, to, from, t: 0, k: 0, coat: PAWS[coat] ?? PAWS.grey, strike, state: 'reach' };
    this.draw();
  }

  /** move the paw along; dt in seconds */
  tick(dt) {
    const w = this.paw;
    if (!w) return;
    w.t += dt;
    if (w.state === 'reach') {
      w.k = Math.min(1, w.t / REACH);
      if (w.k >= 1) { w.state = 'swipe'; w.t = 0; w.strike(w.piece); }
    } else if (w.state === 'swipe') { if (w.t > 0.5) { w.state = 'back'; w.t = 0; } }
    else { w.k -= dt * (w.state === 'shooed' ? 3.5 : 2); if (w.k <= 0) this.paw = null; }
    this.draw();
  }

  /** where the pads are now */
  pawTip() {
    const w = this.paw, e = 1 - (1 - w.k) ** 2;
    let x = w.from.x + (w.to.x - w.from.x) * e, y = w.from.y + (w.to.y - w.from.y) * e;
    if (w.state === 'reach') { x += Math.sin(w.t * 11) * 4; y += Math.cos(w.t * 9) * 4; }
    if (w.state === 'swipe') x += Math.sin(w.t * 26) * 55 * (1 - w.t * 2);
    return { x, y };
  }

  drawPaw(g) {
    const w = this.paw, tip = this.pawTip(), [fur, dark] = w.coat, a = Math.atan2(w.to.y - w.from.y, w.to.x - w.from.x);
    const oval = (x, y, rx, ry, col) => { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 6.29); g.fill(); };
    if (w.state === 'reach') {   // a ring closing on the piece they're after: the time you have left
      const pulse = 0.5 + 0.5 * Math.sin(w.t * 10);
      g.strokeStyle = `rgba(255,80,100,${0.6 + 0.4 * pulse})`; g.lineWidth = 5; g.beginPath(); g.arc(w.to.x, w.to.y, 52 + (1 - w.k) * 60, 0, 6.29); g.stroke();
    }
    g.save(); g.translate(tip.x, tip.y); g.rotate(a);   // +x points the way the paw is going
    g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 16; g.shadowOffsetY = 10;
    g.strokeStyle = fur; g.lineCap = 'round'; g.lineWidth = 62; g.beginPath(); g.moveTo(-600, 0); g.lineTo(-20, 0); g.stroke();
    g.shadowColor = 'transparent';
    g.strokeStyle = dark; g.lineWidth = 9; for (let x = -100; x > -460; x -= 42) { g.beginPath(); g.moveTo(x, -26); g.quadraticCurveTo(x + 14, 0, x, 26); g.stroke(); }
    oval(0, 0, 46, 42, fur);
    for (const y of [-30, -10, 10, 30]) {
      const x = Math.abs(y) > 20 ? 26 : 40;
      g.fillStyle = '#fff6e8'; g.beginPath(); g.moveTo(x + 8, y - 4); g.quadraticCurveTo(x + 26, y - 2, x + 25, y + 7); g.lineTo(x + 8, y + 4); g.fill();   // claws
      oval(x, y, 14, 12, fur); oval(x + 2, y, 7, 6, '#f29bac');
    }
    oval(-8, 0, 19, 22, '#f29bac');
    g.restore();
    const label = w.state === 'shooed' ? 'Shoo! 💨' : w.state === 'reach' ? '👆 Tap the paw!' : '';
    if (!label) return;
    g.font = 'bold 34px "Trebuchet MS", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const x = Math.max(140, Math.min(BW - 140, w.to.x)), y = w.to.y > BH / 2 ? w.to.y - 110 : w.to.y + 110;
    g.lineWidth = 7; g.lineJoin = 'round'; g.strokeStyle = '#4a2163'; g.strokeText(label, x, y); g.fillStyle = '#fff'; g.fillText(label, x, y);
  }

  paintTable() {
    const g = this.table.getContext('2d'), { w: pw, h: ph } = this.pic;
    const k = Math.min(AREA_W / pw, AREA_H / ph), ox = (AREA_W - pw * k) / 2, oy = (AREA_H - ph * k) / 2;
    g.fillStyle = '#b98a5c'; g.fillRect(0, 0, AREA_W, AREA_H);
    g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 4; g.strokeRect(2, 2, AREA_W - 4, AREA_H - 4);
    for (const p of this.pieces) if (p.done) g.drawImage(p.img, ox + (p.hx - this.fx) * k, oy + (p.hy - this.fy) * k, p.img.width * k, p.img.height * k);
    // loose pieces lie about the edges
    for (const p of this.pieces) if (!p.done && p.i % 2 === 0) { g.save(); g.translate(30 + ((p.i * 137) % 420), 30 + ((p.i * 89) % 260)); g.rotate(p.i * 1.7); g.drawImage(p.img, -p.img.width / 2, -p.img.height / 2); g.restore(); }
    this.onChange?.();
  }

  draw() {
    const g = this.g;
    g.clearRect(0, 0, BW, BH);
    g.fillStyle = '#3f7d68'; g.fillRect(0, 0, BW, BH);
    const { fx, fy } = this, { w: pw, h: ph } = this.pic, k = Math.min(72 / pw, 50 / ph);
    g.fillStyle = '#2f6050'; g.fillRect(fx, fy, pw, ph);
    g.globalAlpha = 0.18; g.drawImage(this.picture, fx, fy); g.globalAlpha = 1;
    g.strokeStyle = '#e8d8b0'; g.lineWidth = 4; g.strokeRect(fx - 2, fy - 2, pw + 4, ph + 4);
    g.drawImage(this.picture, 24, 4, pw * k, ph * k); g.strokeStyle = '#fff'; g.lineWidth = 1; g.strokeRect(24, 4, pw * k, ph * k);
    for (const p of this.order) if (p.done) g.drawImage(p.img, p.x, p.y);
    for (const p of this.order) if (!p.done) { g.save(); g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 8; g.shadowOffsetY = 3; g.drawImage(p.img, p.x, p.y); g.restore(); }
    if (this.paw) this.drawPaw(g);
    this.count.textContent = this.complete ? '🎉 Finished! It looks lovely.' : `${this.placed} / ${this.pieces.length} pieces`;
  }

  point(e) { const r = this.cv.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * BW, y: ((e.clientY - r.top) / r.height) * BH }; }
  down(e) {
    if (e.button) return;
    e.preventDefault();
    const q = this.point(e), w = this.paw;
    if (w && w.state !== 'shooed') {   // on the pads, or anywhere along the leg
      const tip = this.pawTip(), dx = w.from.x - tip.x, dy = w.from.y - tip.y, k = Math.max(0, Math.min(1, ((q.x - tip.x) * dx + (q.y - tip.y) * dy) / (dx * dx + dy * dy || 1)));
      if (Math.hypot(q.x - tip.x - dx * k, q.y - tip.y - dy * k) < TAP) { w.state = 'shooed'; this.onShoo?.(); this.draw(); return; }
    }
    for (let i = this.order.length - 1; i >= 0; i--) {
      const p = this.order[i];
      if (p.done || !this.g.isPointInPath(p.path, q.x - p.x, q.y - p.y)) continue;
      this.order.splice(i, 1); this.order.push(p);
      this.drag = { p, ox: q.x - p.x, oy: q.y - p.y };
      return;
    }
  }
  move(e) {
    if (!this.drag || !this.open) return;
    const q = this.point(e), p = this.drag.p;
    p.x = Math.max(-TAB, Math.min(BW - this.cw - TAB, q.x - this.drag.ox)); p.y = Math.max(-TAB, Math.min(BH - this.ch - TAB, q.y - this.drag.oy));
    this.draw();
  }
  up() {
    if (!this.drag) return;
    const p = this.drag.p; this.drag = null;
    if (Math.hypot(p.x - p.hx, p.y - p.hy) < SNAP) {
      p.x = p.hx; p.y = p.hy; p.done = true;
      flick(0.45);
      if (this.complete) { chime(); this.onComplete?.(); }
    }
    this.paintTable(); this.draw();
  }

  show() { this.open = true; this.root.classList.remove('hidden'); this.draw(); }
  hide() { if (!this.open) return; this.open = false; this.drag = null; this.paw = null; this.root.classList.add('hidden'); }
}
