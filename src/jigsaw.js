// The jigsaw on the living-room table: a 24-piece picture of cats, painted here in code.
// Drag the loose pieces into the frame; they click into place when close. A cat on the table may knock some out again.

const PW = 480, PH = 320, COLS = 6, ROWS = 4, CW = PW / COLS, CH = PH / ROWS, TAB = 20;
const BW = 900, BH = 440, FX = 24, FY = 60, SNAP = 20;   // the board, and where the frame sits on it

function rng(seed) { let s = seed * 2654435761 >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** picture number n: a window sill with three cats; the sky, wall and coats change each time */
export function paintPicture(n) {
  const c = document.createElement('canvas'); c.width = PW; c.height = PH;
  const g = c.getContext('2d'), r = rng(n + 7), pick = (a) => a[Math.floor(r() * a.length)];
  const sky = pick([['#6db7f2', '#cfeaff'], ['#f59a6a', '#ffe0a8'], ['#1d2660', '#6a5aa8'], ['#8fd0c8', '#fdf3d0']]), night = sky[0] === '#1d2660';
  const wall = pick(['#c9707c', '#5f8f8a', '#d9a441', '#7a6aa8']);
  const oval = (x, y, rx, ry, col, a = 0) => { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, rx, ry, a, 0, 6.29); g.fill(); };
  g.fillStyle = wall; g.fillRect(0, 0, PW, PH);
  g.fillStyle = 'rgba(255,255,255,.14)'; for (let x = 0; x < PW; x += 34) g.fillRect(x, 0, 14, PH);
  const gr = g.createLinearGradient(0, 20, 0, 220); gr.addColorStop(0, sky[0]); gr.addColorStop(1, sky[1]);
  g.fillStyle = gr; g.fillRect(70, 20, 340, 210);
  oval(130 + r() * 220, 65, 26, 26, night ? '#f4f1d0' : '#fff2a0');
  if (night) for (let i = 0; i < 60; i++) oval(75 + r() * 330, 25 + r() * 120, 1.5, 1.5, '#fff');
  else for (let i = 0; i < 4; i++) { const x = 100 + r() * 280, y = 50 + r() * 70; for (let k = -1; k <= 1; k++) oval(x + k * 20, y - (k ? 0 : 8), 22, 14, 'rgba(255,255,255,.85)'); }
  oval(150, 250, 150, 80, '#4f9a48'); oval(370, 262, 140, 74, '#3f8040');
  for (let i = 0; i < 26; i++) oval(80 + r() * 320, 195 + r() * 30, 4, 4, pick(['#ff7aa8', '#ffe35a', '#fff', '#8fb4ff']));
  g.strokeStyle = '#f6f1e6'; g.lineWidth = 12; g.strokeRect(70, 20, 340, 210); g.lineWidth = 6; g.beginPath(); g.moveTo(240, 20); g.lineTo(240, 230); g.stroke();
  for (const [x, w] of [[44, 46], [390, 46]]) { g.fillStyle = '#e9d9b8'; g.fillRect(x, 8, w, 236); g.fillStyle = 'rgba(120,80,40,.25)'; for (let k = 6; k < w; k += 12) g.fillRect(x + k, 8, 4, 236); }
  g.fillStyle = '#8a5a34'; g.fillRect(30, 232, 420, 24); g.fillStyle = '#a9744a'; g.fillRect(30, 232, 420, 7);
  const coats = [['#e8933c', '#b8621c'], ['#4a4a52', '#2c2c34'], ['#efe2c8', '#a98a68'], ['#9a9aa4', '#62626e'], ['#fbfbf7', '#e8a04a'], ['#7a5236', '#4c3020']];
  [[130, 1.0], [250, 0.76], [360, 0.92]].forEach(([x, s], i) => {
    const [fur, dark] = coats.splice(Math.floor(r() * coats.length), 1)[0], y = 236, asleep = i === 1 && r() < 0.6;
    g.strokeStyle = fur; g.lineWidth = 14 * s; g.lineCap = 'round'; g.beginPath(); g.moveTo(x + 30 * s, y - 8); g.bezierCurveTo(x + 68 * s, y + 4, x + 50 * s, y + 50, x + 66 * s, y + 52); g.stroke();
    oval(x, y - 40 * s, 40 * s, 42 * s, fur);
    oval(x, y - 26 * s, 20 * s, 26 * s, 'rgba(255,255,255,.55)');
    for (const k of [-1, 1]) { g.fillStyle = fur; g.beginPath(); g.moveTo(x + k * 34 * s, y - 100 * s); g.lineTo(x + k * 32 * s, y - 138 * s); g.lineTo(x + k * 8 * s, y - 116 * s); g.fill(); oval(x + k * 26 * s, y - 117 * s, 5 * s, 9 * s, '#f0a0a8', k * -0.6); oval(x + k * 15 * s, y - 5, 13 * s, 8 * s, '#fbf3e6'); }
    oval(x, y - 92 * s, 36 * s, 31 * s, fur);
    g.strokeStyle = dark; g.lineWidth = 4 * s; for (const k of [-1, 0, 1]) { g.beginPath(); g.moveTo(x + k * 9 * s, y - 121 * s); g.lineTo(x + k * 7 * s, y - 108 * s); g.stroke(); }
    oval(x, y - 80 * s, 17 * s, 11 * s, '#fbf3e6');
    for (const k of [-1, 1]) {
      if (asleep) { g.strokeStyle = '#222'; g.lineWidth = 2; g.beginPath(); g.arc(x + k * 14 * s, y - 96 * s, 6 * s, 0.3, 2.8); g.stroke(); }
      else { oval(x + k * 14 * s, y - 95 * s, 8 * s, 9 * s, pick(['#7ac04a', '#f2c230', '#58a8e8'])); oval(x + k * 14 * s, y - 95 * s, 3 * s, 7.5 * s, '#14141c'); oval(x + k * 14 * s + 3, y - 99 * s, 2.2, 2.2, '#fff'); }
      g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 1.2; for (const d of [-4, 4]) { g.beginPath(); g.moveTo(x + k * 14 * s, y - 80 * s); g.lineTo(x + k * 48 * s, y - (80 - d) * s); g.stroke(); }
    }
    oval(x, y - 85 * s, 4 * s, 3 * s, '#e0607a');
    if (i === 0) { g.strokeStyle = '#d0283c'; g.lineWidth = 6; g.beginPath(); g.arc(x, y - 92 * s, 33 * s, 0.6, 2.5); g.stroke(); oval(x, y - 58 * s, 6, 6, '#f2c200'); }
  });
  // on the floor: yarn, a fish bowl, a plant
  const yarn = pick(['#e5576b', '#4a9ae0', '#8ac04a']); oval(90, 292, 24, 24, yarn);
  g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 2; for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(90, 292, 22, k, k + 1.6); g.stroke(); }
  g.strokeStyle = yarn; g.lineWidth = 3; g.beginPath(); g.moveTo(100, 312); g.bezierCurveTo(150, 330, 160, 270, 215, 300); g.stroke();
  oval(330, 292, 36, 28, 'rgba(200,235,255,.85)'); oval(326, 296, 14, 8, '#ff8c2a'); g.fillStyle = '#ff8c2a'; g.beginPath(); g.moveTo(338, 296); g.lineTo(352, 286); g.lineTo(352, 306); g.fill(); oval(320, 294, 2, 2, '#000');
  g.fillStyle = '#b4694a'; g.fillRect(410, 278, 40, 36); for (let k = 0; k < 7; k++) oval(430 + (r() - 0.5) * 44, 266 + (r() - 0.5) * 30, 7, 17, '#2f7a3a', (r() - 0.5) * 2);
  return c;
}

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
function piecePath(col, row, h, v) {
  const p = new Path2D(), x = TAB, y = TAB;
  p.moveTo(x, y);
  edge(p, x, y, x + CW, y, row ? -h[row - 1][col] : 0);
  edge(p, x + CW, y, x + CW, y + CH, col < COLS - 1 ? v[row][col] : 0);
  edge(p, x + CW, y + CH, x, y + CH, row < ROWS - 1 ? h[row][col] : 0);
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
    this.table = document.createElement('canvas'); this.table.width = PW; this.table.height = PH;   // what the table top shows
    this.cv.addEventListener('pointerdown', (e) => this.down(e));
    addEventListener('pointermove', (e) => this.move(e));
    addEventListener('pointerup', () => this.up());
    addEventListener('pointercancel', () => this.up());
    this.start(1);
  }

  /** build picture n and its pieces; state = saved piece positions */
  start(n, state) {
    this.n = n; this.drag = null; this.paw = null;
    this.picture = paintPicture(n);
    const r = rng(n * 31 + 5), flip = () => (r() < 0.5 ? 1 : -1);
    const h = Array.from({ length: ROWS - 1 }, () => Array.from({ length: COLS }, flip)), v = Array.from({ length: ROWS }, () => Array.from({ length: COLS - 1 }, flip));
    this.pieces = [];
    for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
      const path = piecePath(col, row, h, v), img = document.createElement('canvas');
      img.width = CW + TAB * 2; img.height = CH + TAB * 2;
      const g = img.getContext('2d');
      g.save(); g.clip(path); g.drawImage(this.picture, TAB - col * CW, TAB - row * CH); g.restore();
      g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 1.5; g.stroke(path);
      g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 1; g.translate(1, 1); g.stroke(path);
      this.pieces.push({ i: row * COLS + col, img, path, hx: FX + col * CW - TAB, hy: FY + row * CH - TAB, x: 0, y: 0, done: false });
    }
    this.pieces.forEach((p, i) => {
      const s = state?.[i];
      if (s) { p.done = !!s[2]; p.x = p.done ? p.hx : s[0]; p.y = p.done ? p.hy : s[1]; }
      else this.scatter(p, r);
    });
    this.order = [...this.pieces].sort(() => r() - 0.5);
    this.paintTable(); this.draw();
  }
  scatter(p, r = Math.random) { p.done = false; p.x = FX + PW + 4 + r() * (BW - FX - PW - CW - TAB * 2 - 8); p.y = 4 + r() * (BH - CH - TAB * 2 - 8); }
  get placed() { return this.pieces.filter((p) => p.done).length; }
  get complete() { return this.placed === this.pieces.length; }
  toJSON() { return { n: this.n, p: this.pieces.map((p) => [Math.round(p.x), Math.round(p.y), p.done ? 1 : 0]) }; }
  load(d) { this.start(d?.n ?? 1, d?.p); }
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
    this.paintTable(); this.draw();
    return n;
  }

  /** a paw creeps in towards a placed piece; strike(piece) is called if nobody taps it in time */
  reach(coat, strike) {
    const placed = this.pieces.filter((p) => p.done);
    if (this.paw || !placed.length) return;
    const piece = placed[Math.floor(Math.random() * placed.length)];
    const to = { x: piece.hx + TAB + CW / 2, y: piece.hy + TAB + CH / 2 };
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
    const g = this.table.getContext('2d');
    g.fillStyle = '#b98a5c'; g.fillRect(0, 0, PW, PH);
    g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 4; g.strokeRect(2, 2, PW - 4, PH - 4);
    for (const p of this.pieces) if (p.done) g.drawImage(p.img, p.hx - FX, p.hy - FY);
    // loose pieces lie about the edges
    for (const p of this.pieces) if (!p.done && p.i % 2 === 0) { g.save(); g.translate(30 + ((p.i * 137) % 420), 30 + ((p.i * 89) % 260)); g.rotate(p.i * 1.7); g.drawImage(p.img, -p.img.width / 2, -p.img.height / 2); g.restore(); }
    this.onChange?.();
  }

  draw() {
    const g = this.g;
    g.clearRect(0, 0, BW, BH);
    g.fillStyle = '#3f7d68'; g.fillRect(0, 0, BW, BH);
    g.fillStyle = '#2f6050'; g.fillRect(FX, FY, PW, PH);
    g.globalAlpha = 0.18; g.drawImage(this.picture, FX, FY); g.globalAlpha = 1;
    g.strokeStyle = '#e8d8b0'; g.lineWidth = 4; g.strokeRect(FX - 2, FY - 2, PW + 4, PH + 4);
    g.drawImage(this.picture, 24, 4, 72, 48); g.strokeStyle = '#fff'; g.lineWidth = 1; g.strokeRect(24, 4, 72, 48);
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
    p.x = Math.max(-TAB, Math.min(BW - CW - TAB, q.x - this.drag.ox)); p.y = Math.max(-TAB, Math.min(BH - CH - TAB, q.y - this.drag.oy));
    this.draw();
  }
  up() {
    if (!this.drag) return;
    const p = this.drag.p; this.drag = null;
    if (Math.hypot(p.x - p.hx, p.y - p.hy) < SNAP) {
      p.x = p.hx; p.y = p.hy; p.done = true;
      if (this.complete) this.onComplete?.();
    }
    this.paintTable(); this.draw();
  }

  show() { this.open = true; this.root.classList.remove('hidden'); this.draw(); }
  hide() { if (!this.open) return; this.open = false; this.drag = null; this.paw = null; this.root.classList.add('hidden'); }
}
