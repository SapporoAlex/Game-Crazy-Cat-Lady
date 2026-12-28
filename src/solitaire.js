// Klondike solitaire on the bedroom PC, in a mid-90s desktop style. The jacks, queens and kings are cats.
// The game is saved in this browser, so it carries on where you left it.
import { flick } from './audio.js';

const KEY = 'catowner3d.solitaire';
const W = 71, H = 96, COLS = 7, GAP = 12, LEFT = 14, TOP = 10, FACEDOWN = 4, FACEUP = 17;
const SUITS = ['S', 'H', 'D', 'C'], RED = { H: 1, D: 1 };
const RANK = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

// suit shapes drawn in a 20 x 20 box
const PIP = {
  H: '<path d="M10 18C4 13 1 10 1 6.3 1 3.4 3.2 2 5.4 2 7.4 2 9.1 3.2 10 5c.9-1.8 2.6-3 4.6-3C16.8 2 19 3.4 19 6.3 19 10 16 13 10 18z"/>',
  D: '<path d="M10 1L18 10 10 19 2 10z"/>',
  S: '<path d="M10 1C16 7 19 9.500 19 12.6c0 2.3-1.800 3.9-3.800 3.900-1.7 0-3-.700-4-2 .2 2 .9 3.200 2.300 4.500h-7c1.4-1.3 2.100-2.500 2.300-4.500-1 1.300-2.3 2-4 2C2.8 16.500 1 14.900 1 12.600 1 9.500 4 7 10 1z"/>',
  C: '<circle cx="10" cy="5.500" r="4.300"/><circle cx="5.2" cy="12" r="4.300"/><circle cx="14.8" cy="12" r="4.300"/><path d="M10 9c.3 5.500 1.200 8 3.200 10H6.800C8.800 17 9.7 14.500 10 9z"/>',
};
const colour = (s) => (RED[s] ? '#c4001a' : '#10101c');
const pip = (s, x, y, size, flip = false) => `<g transform="translate(${x} ${y}) ${flip ? 'rotate(180)' : ''} scale(${size / 20}) translate(-10 -10)" fill="${colour(s)}">${PIP[s]}</g>`;

// ---- the court: three cats, drawn for this game
const COATS = { S: ['#4a4a52', '#2e2e36', '#8b8b96'], H: ['#e8933c', '#b8621c', '#fbe3c4'], D: ['#e9dcc4', '#8a6a4c', '#fff8ea'], C: ['#9a9aa4', '#5c5c68', '#e4e4ea'] };
function courtCat(rank, suit) {
  const [fur, dark, pale] = COATS[suit], robe = RED[suit] ? '#c4001a' : '#1c2a8c', gold = '#f2c200';
  const eye = suit === 'D' ? '#3b76c4' : suit === 'S' ? '#d8c21e' : '#3c8a34';
  let s = `<rect x="11" y="13" width="49" height="70" fill="#fff3b0" stroke="#000" stroke-width=".8"/>`;
  // robe and collar
  s += `<path d="M13 82c1-19 9-27 22.500-27S57 63 58 82z" fill="${robe}" stroke="#000" stroke-width=".8"/>`;
  s += `<path d="M31 57l4.500 25 4.500-25z" fill="${gold}" stroke="#000" stroke-width=".6"/>`;
  if (rank === 13) s += `<path d="M18 63c5 7 11 9 17.500 9s12.500-2 17.500-9l-3-5c-4 4-9 6-14.500 6s-10.500-2-14.500-6z" fill="#fff" stroke="#000" stroke-width=".6"/>${[23, 30, 41, 48].map((x, i) => `<circle cx="${x}" cy="${i === 1 || i === 2 ? 68 : 66}" r="1" fill="#000"/>`).join('')}`;
  else if (rank === 12) s += [22, 26.5, 31, 35.5, 40, 44.5, 49].map((x, i) => `<circle cx="${x}" cy="${62 + 3.5 * Math.sin((i / 6) * Math.PI)}" r="2.100" fill="#fff" stroke="#555" stroke-width=".5"/>`).join('');
  else s += `<path d="M19 59l6 9 4-7 6 9 6-9 4 7 6-9-8-4H27z" fill="#2f9a4a" stroke="#000" stroke-width=".6"/>`;
  // head
  s += `<path d="M20 40L19 22l11 8zM51 40l1-18-11 8z" fill="${fur}" stroke="#000" stroke-width=".8"/><path d="M22 35l-.8-9 6 4.500zM49 35l.8-9-6 4.500z" fill="#f0a0a8"/>`;
  s += `<ellipse cx="35.500" cy="43" rx="17.500" ry="14.500" fill="${fur}" stroke="#000" stroke-width=".8"/>`;
  s += `<path d="M31 29.500l1.500 6M35.500 28.800v7M40 29.500l-1.500 6" stroke="${dark}" stroke-width="1.600" fill="none"/>`;
  s += `<ellipse cx="35.500" cy="50" rx="9" ry="6" fill="${pale}"/>`;
  for (const x of [28.5, 42.5]) {
    s += `<ellipse cx="${x}" cy="41.500" rx="3.800" ry="${rank === 12 ? 3.4 : 3.8}" fill="${eye}" stroke="#000" stroke-width=".7"/><ellipse cx="${x}" cy="41.500" rx="1.200" ry="3" fill="#000"/><circle cx="${x + 1}" cy="40" r=".9" fill="#fff"/>`;
    if (rank === 12) s += `<path d="M${x - 4} 39l-2.500-2M${x} 37.800v-2.500M${x + 4} 39l2.500-2" stroke="#000" stroke-width=".8"/>`;
  }
  s += `<path d="M33.500 47h4l-2 2.300z" fill="#e0607a" stroke="#000" stroke-width=".4"/><path d="M35.500 49.300v1.700m0 0c-1 2-3.500 2-4.500.4m4.5-.4c1 2 3.500 2 4.500.4" fill="none" stroke="#000" stroke-width=".7"/>`;
  s += `<path d="M27 48l-12-2M27 50.500l-11 2M44 48l12-2M44 50.500l11 2" stroke="#000" stroke-width=".55"/>`;
  if (rank === 13) s += `<path d="M23 29l-1-13 7 7 6.500-9 6.500 9 7-7-1 13c-8-3.500-17-3.500-25 0z" fill="${gold}" stroke="#000" stroke-width=".8"/><circle cx="35.500" cy="23" r="2" fill="#c4001a"/><circle cx="28" cy="25" r="1.300" fill="#1c2a8c"/><circle cx="43" cy="25" r="1.300" fill="#1c2a8c"/>`;
  else if (rank === 12) s += `<path d="M26 29c1-6 4-7 5-3 1-9 8-9 9 0 1-4 4-3 5 3-6-2.500-13-2.500-19 0z" fill="${gold}" stroke="#000" stroke-width=".7"/><circle cx="35.500" cy="23.500" r="2" fill="#e878b8" stroke="#000" stroke-width=".4"/>`;
  else s += `<path d="M24 31c-2-9-7-11-10-7 7 0 7 6 10 7zm23 0c2-9 7-11 10-7-7 0-7 6-10 7z" fill="${robe}" stroke="#000" stroke-width=".7"/><path d="M24 31c2-10 7-15 11.500-15S45 21 47 31c-8-3-15-3-23 0z" fill="#2f9a4a" stroke="#000" stroke-width=".7"/><circle cx="14" cy="24" r="2.200" fill="${gold}" stroke="#000" stroke-width=".5"/><circle cx="57" cy="24" r="2.200" fill="${gold}" stroke="#000" stroke-width=".5"/><circle cx="35.500" cy="15.500" r="2.200" fill="${gold}" stroke="#000" stroke-width=".5"/>`;
  return s;
}

const SPOTS = {
  2: [[1, 0], [1, 4]], 3: [[1, 0], [1, 2], [1, 4]], 4: [[0, 0], [2, 0], [0, 4], [2, 4]], 5: [[0, 0], [2, 0], [1, 2], [0, 4], [2, 4]],
  6: [[0, 0], [2, 0], [0, 2], [2, 2], [0, 4], [2, 4]], 7: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2], [0, 4], [2, 4]],
  8: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2], [1, 3], [0, 4], [2, 4]], 9: [[0, 0], [2, 0], [0, 1.33], [2, 1.33], [1, 2], [0, 2.67], [2, 2.67], [0, 4], [2, 4]],
  10: [[0, 0], [2, 0], [1, .67], [0, 1.33], [2, 1.33], [0, 2.67], [2, 2.67], [1, 3.33], [0, 4], [2, 4]],
};
const faces = {};
function faceSVG(card) {
  const id = card.s + card.r;
  if (faces[id]) return faces[id];
  const { s, r } = card;
  const corner = `<text x="6.500" y="12" font-family="'Times New Roman',serif" font-size="${r === 10 ? 11 : 13}" font-weight="700" text-anchor="middle" fill="${colour(s)}" ${r === 10 ? 'letter-spacing="-1"' : ''}>${RANK[r]}</text>${pip(s, 6.5, 19, 9)}`;
  let body;
  if (r > 10) body = courtCat(r, s) + pip(s, 53, 76, 10);
  else if (r === 1) {   // an ace with cat ears
    body = pip(s, 35.5, 50, 34) + `<path d="M22 36l1-11 9 7zM49 36l-1-11-9 7z" fill="${colour(s)}"/>`;
  } else body = SPOTS[r].map(([cx, cy]) => pip(s, 22 + cx * 13.5, 19 + cy * 14.5, 12, cy > 2)).join('');
  const corners = r > 10 ? `${corner}<g transform="rotate(180 35.5 48)">${corner}</g>` : `${corner}<g transform="rotate(180 35.5 48)">${corner}</g>`;
  return (faces[id] = `<svg viewBox="0 0 71 96" width="71" height="96"><rect x=".5" y=".5" width="70" height="95" rx="4" fill="#fff" stroke="#000"/>${body}${corners}</svg>`);
}
const paw = (x, y, a) => `<g transform="translate(${x} ${y}) rotate(${a})" fill="#8fd0ff"><ellipse cy="2" rx="3.600" ry="3"/><circle cx="-4" cy="-2" r="1.500"/><circle cx="-1.400" cy="-4" r="1.500"/><circle cx="1.6" cy="-4" r="1.500"/><circle cx="4" cy="-2" r="1.500"/></g>`;
const BACK = `<svg viewBox="0 0 71 96" width="71" height="96"><rect x=".5" y=".5" width="70" height="95" rx="4" fill="#fff" stroke="#000"/><rect x="4" y="4" width="63" height="88" fill="#10207a"/>${[[14, 15, -20], [56, 15, 20], [35, 27, 0], [14, 81, 200], [56, 81, 160], [35, 70, 180]].map(([x, y, a]) => paw(x, y, a)).join('')}<path d="M24 46l-1-13 9 6h7l9-6-1 13c3 9-4 16-11.500 16S21 55 24 46z" fill="#f2b04a" stroke="#000" stroke-width=".8"/><circle cx="30.500" cy="48" r="2" fill="#000"/><circle cx="40.500" cy="48" r="2" fill="#000"/><path d="M34 52.500h3l-1.500 2z" fill="#c4001a"/><path d="M28 53l-9-1m9 3l-8 3m23-5l9-1m-9 3l8 3" stroke="#fff" stroke-width=".6"/></svg>`;

const el = (tag, cls, parent, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; parent?.appendChild(e); return e; };

export class Solitaire {
  constructor(onClose) {
    this.onClose = onClose; this.open = false; this.drag = null; this.history = [];
    const root = this.root = el('div', 'w95 hidden', document.body);
    root.id = 'solitaire';
    const win = this.win = el('div', 'w95-win', root);
    const title = el('div', 'w95-title', win, '<span>🂱 Solitaire</span><div><button tabindex="-1">_</button><button tabindex="-1">□</button><button data-x title="Close (Esc)">✕</button></div>');
    title.querySelector('[data-x]').onclick = () => onClose();
    const menu = el('div', 'w95-menu', win);
    const item = (label, fn) => { const b = el('button', '', menu, label); b.onclick = fn; return b; };
    item('<u>D</u>eal', () => this.deal());
    item('<u>U</u>ndo', () => this.undo());
    this.drawBtn = item('', () => { this.s.draw = this.s.draw === 1 ? 3 : 1; this.deal(); });
    item('E<u>x</u>it', () => onClose());
    this.board = el('div', 'w95-board', win);
    this.fx = el('canvas', 'w95-fx', this.board);
    const status = el('div', 'w95-status', win);
    this.scoreEl = el('span', '', status); this.timeEl = el('span', '', status);
    const bar = el('div', 'w95-taskbar', root);
    el('button', 'w95-start', bar, '🐾 <b>Start</b>');
    el('button', 'w95-task', bar, 'Solitaire');
    this.noteEl = el('div', 'w95-note', bar);
    this.clockEl = el('div', 'w95-clock', bar);
    addEventListener('resize', () => this.open && this.fit());
    this.board.addEventListener('pointerdown', (e) => this.down(e));
    addEventListener('pointermove', (e) => this.move(e));
    addEventListener('pointerup', (e) => this.up(e));
    addEventListener('pointercancel', () => { if (this.drag) { this.drag = null; this.render(); } });
    this.board.addEventListener('dblclick', (e) => this.dbl(e));
    this.load();
  }

  load() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(KEY)); } catch {}
    if (s?.tableau) this.s = s; else { this.s = { draw: 1, wins: 0 }; this.deal(); }
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.s)); } catch {} }

  deal() {
    cancelAnimationFrame(this.anim);
    const deck = [];
    for (const s of SUITS) for (let r = 1; r <= 13; r++) deck.push({ s, r });
    for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
    const tableau = [];
    for (let c = 0; c < COLS; c++) { const col = deck.splice(0, c + 1).map((k) => ({ ...k, up: false })); col[c].up = true; tableau.push(col); }
    Object.assign(this.s, { tableau, stock: deck.map((k) => ({ ...k, up: false })), waste: [], found: [[], [], [], []], score: 0, time: 0, won: false, started: false });
    this.history = []; this.drag = null; this.save(); this.render();
  }

  snapshot() { const { tableau, stock, waste, found, score } = this.s; this.history.push(JSON.stringify({ tableau, stock, waste, found, score })); if (this.history.length > 200) this.history.shift(); this.s.started = true; }
  undo() { if (this.s.won || !this.history.length) return; Object.assign(this.s, JSON.parse(this.history.pop())); this.save(); this.render(); }

  show() {
    this.open = true; this.root.classList.remove('hidden'); this.note('');
    this.fit(); this.render();
    this.timer = setInterval(() => { if (this.s.started && !this.s.won) this.s.time++; this.status(); }, 1000);
    if (this.s.won) this.deal();
  }
  hide() { if (!this.open) return; this.open = false; this.drag = null; this.root.classList.add('hidden'); clearInterval(this.timer); cancelAnimationFrame(this.anim); this.save(); }
  fit() { this.scale = Math.min((innerWidth - 16) / 600, (innerHeight - 44) / 500, 2); this.win.style.transform = `translate(-50%,-50%) scale(${this.scale})`; }
  /** house news shown in the taskbar while you play */
  note(text) { this.noteEl.textContent = text; }
  status() {
    this.scoreEl.textContent = `Score: ${this.s.score}`; this.timeEl.textContent = `Time: ${this.s.time}${this.s.wins ? ` · Won: ${this.s.wins}` : ''}`;
    const d = new Date(); this.clockEl.textContent = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  // ---- layout
  colX(c) { return LEFT + c * (W + GAP); }
  layout() {
    const out = [], s = this.s;
    s.stock.forEach((c, i) => out.push({ c, x: this.colX(0) + Math.floor(i / 8) * 2, y: TOP + Math.floor(i / 8), pile: 'stock', i }));
    const fan = Math.min(s.waste.length, s.draw);
    s.waste.forEach((c, i) => { const k = Math.max(0, i - (s.waste.length - fan)); out.push({ c: { ...c, up: true }, x: this.colX(1) + k * 15, y: TOP, pile: 'waste', i }); });
    s.found.forEach((p, f) => p.forEach((c, i) => out.push({ c: { ...c, up: true }, x: this.colX(3 + f), y: TOP, pile: 'found', f, i })));
    s.tableau.forEach((col, t) => {
      let y = TOP + H + 14;
      const up = col.filter((c) => c.up).length, step = up > 1 ? Math.min(FACEUP, 210 / (up - 1)) : FACEUP;
      col.forEach((c, i) => { out.push({ c, x: this.colX(t), y, pile: 'tab', t, i }); y += c.up ? step : FACEDOWN; });
    });
    return out;
  }
  render() {
    for (const n of [...this.board.children]) if (n !== this.fx) n.remove();
    const slot = (x, y, html = '') => { const d = el('div', 'w95-slot', this.board, html); d.style.left = x + 'px'; d.style.top = y + 'px'; return d; };
    slot(this.colX(0), TOP, '<b>↻</b>');
    for (let f = 0; f < 4; f++) slot(this.colX(3 + f), TOP, 'A');
    for (let t = 0; t < COLS; t++) slot(this.colX(t), TOP + H + 14);
    this.items = this.layout();
    for (const it of this.items) {
      const d = el('div', 'w95-card', this.board, it.c.up ? faceSVG(it.c) : BACK);
      d.style.left = it.x + 'px'; d.style.top = it.y + 'px'; it.el = d; d.item = it;
    }
    this.drawBtn.innerHTML = `Draw: ${this.s.draw}`;
    this.fx.classList.toggle('on', false);
    this.status();
  }

  // ---- rules
  canFound(card, f) { const p = this.s.found[f]; return p.length ? p[p.length - 1].s === card.s && p[p.length - 1].r === card.r - 1 : card.r === 1; }
  canTab(card, t) { const col = this.s.tableau[t]; if (!col.length) return card.r === 13; const top = col[col.length - 1]; return top.up && !RED[top.s] !== !RED[card.s] && top.r === card.r + 1; }
  /** the cards a grab on this item would carry, or null */
  grabbable(it) {
    const s = this.s;
    if (it.pile === 'waste') return it.i === s.waste.length - 1 ? [it] : null;
    if (it.pile === 'found') return it.i === s.found[it.f].length - 1 ? [it] : null;
    if (it.pile === 'tab' && it.c.up) return this.items.filter((o) => o.pile === 'tab' && o.t === it.t && o.i >= it.i);
    return null;
  }
  take(it, n) {
    const s = this.s;
    if (it.pile === 'waste') return s.waste.splice(-1);
    if (it.pile === 'found') return s.found[it.f].splice(-1);
    const moved = s.tableau[it.t].splice(it.i, n);
    const top = s.tableau[it.t][s.tableau[it.t].length - 1];
    if (top && !top.up) { top.up = true; s.score += 5; }
    return moved;
  }
  place(it, n, dest) {
    this.snapshot();
    const cards = this.take(it, n).map((c) => ({ s: c.s, r: c.r, up: true }));
    if (dest.f !== undefined) { this.s.found[dest.f].push(...cards); this.s.score += 10; }
    else { this.s.tableau[dest.t].push(...cards); if (it.pile === 'waste') this.s.score += 5; if (it.pile === 'found') this.s.score -= 15; }
    flick(0.4); this.save(); this.render(); this.checkWin();
  }
  flipStock() {
    this.snapshot();
    const s = this.s;
    if (s.stock.length) for (let k = 0; k < s.draw && s.stock.length; k++) s.waste.push({ ...s.stock.pop(), up: true });
    else if (s.waste.length) { s.stock = s.waste.reverse().map((c) => ({ ...c, up: false })); s.waste = []; s.score = Math.max(0, s.score - 20); }
    flick(0.35); this.save(); this.render();
  }

  // ---- input (screen pixels are divided by the window's scale)
  point(e) { const r = this.board.getBoundingClientRect(); return { x: (e.clientX - r.left) / this.scale, y: (e.clientY - r.top) / this.scale }; }
  down(e) {
    if (e.button || this.s.won) { if (this.s.won) this.deal(); return; }
    e.preventDefault();
    const p = this.point(e), it = e.target.closest('.w95-card')?.item;
    if (it?.pile === 'stock' || (!it && p.x < this.colX(1) && p.y < TOP + H)) { this.flipStock(); return; }
    if (!it) return;
    const group = this.grabbable(it);
    if (!group) return;
    group.forEach((g, k) => (g.el.style.zIndex = 100 + k));
    this.drag = { it, group, ox: p.x - it.x, oy: p.y - it.y, sx: p.x, sy: p.y, moved: false };
  }
  move(e) {
    const d = this.drag; if (!d) return;
    const p = this.point(e);
    if (Math.hypot(p.x - d.sx, p.y - d.sy) > 3) d.moved = true;
    d.x = p.x - d.ox; d.y = p.y - d.oy;
    d.group.forEach((g) => { g.el.style.left = d.x + (g.x - d.it.x) + 'px'; g.el.style.top = d.y + (g.y - d.it.y) + 'px'; });
  }
  up() {
    const d = this.drag; if (!d) return;
    this.drag = null;
    if (!d.moved) { this.render(); this.tap(d.it); return; }
    const cx = d.x + W / 2, cy = d.y + H / 2, card = d.it.c;
    let best = null, bd = 80;
    if (d.group.length === 1) for (let f = 0; f < 4; f++) {
      const dist = Math.hypot(cx - (this.colX(3 + f) + W / 2), cy - (TOP + H / 2));
      if (dist < bd && this.canFound(card, f) && !(d.it.pile === 'found' && d.it.f === f)) { bd = dist; best = { f }; }
    }
    for (let t = 0; t < COLS; t++) {
      if (d.it.pile === 'tab' && d.it.t === t) continue;
      const col = this.items.filter((o) => o.pile === 'tab' && o.t === t), last = col[col.length - 1];
      const tx = this.colX(t) + W / 2, ty = (last ? last.y : TOP + H + 14) + H / 2, dist = Math.hypot(cx - tx, cy - ty);
      if (dist < bd && this.canTab(card, t)) { bd = dist; best = { t }; }
    }
    if (best) this.place(d.it, d.group.length, best); else this.render();
  }
  /** a click without dragging: double-click (or double tap) sends a card home */
  tap(it) {
    const now = performance.now(), id = it.c.s + it.c.r;
    if (this.last?.id === id && now - this.last.at < 420) { this.last = null; this.home(it); }
    else this.last = { id, at: now };
  }
  dbl() {}
  home(it) {
    const group = this.grabbable(this.items.find((o) => o.c.s === it.c.s && o.c.r === it.c.r));
    if (!group || group.length !== 1 || group[0].pile === 'found') return;
    for (let f = 0; f < 4; f++) if (this.canFound(it.c, f)) { this.place(group[0], 1, { f }); return; }
  }

  checkWin() {
    if (this.s.found.every((p) => p.length === 13) && !this.s.won) { this.s.won = true; this.s.wins = (this.s.wins ?? 0) + 1; this.save(); this.status(); this.cascade(); }
  }
  /** the classic bouncing-cards finale */
  cascade() {
    const cv = this.fx, w = (cv.width = this.board.clientWidth), h = (cv.height = this.board.clientHeight), g = cv.getContext('2d');
    cv.classList.add('on');
    const queue = [];
    for (let r = 13; r >= 1; r--) this.s.found.forEach((p, f) => queue.push({ card: p[r - 1], x: this.colX(3 + f), y: TOP }));
    let cur = null, img = null;
    const step = () => {
      if (!cur) {
        const n = queue.shift(); if (!n) return;
        flick(0.25);
        img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(faceSVG(n.card).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '));
        cur = { ...n, vx: (Math.random() < 0.5 ? -1 : 1) * (1.5 + Math.random() * 3), vy: -Math.random() * 6 };
      }
      if (img.complete) {
        for (let k = 0; k < 2; k++) {
          cur.vy += 0.45; cur.x += cur.vx; cur.y += cur.vy;
          if (cur.y > h - H) { cur.y = h - H; cur.vy *= -0.8; }
          g.drawImage(img, cur.x, cur.y, W, H);
        }
        if (cur.x < -W || cur.x > w) cur = null;
      }
      this.anim = requestAnimationFrame(step);
    };
    step();
  }
}
